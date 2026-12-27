#!/usr/bin/env node
/**
 * J-01 recovery L3 scenario driver (disposable local backend, synthetic content).
 *
 * Exercises the J-01 execution-recovery properties over REAL authenticated HTTP
 * against a local disposable Supabase stack (Kong + GoTrue + PostgREST + served
 * Today Edge function), with a loopback proxy that can (a) drop the HTTP response
 * AFTER the server committed the mutation, and (b) simulate offline.
 *
 * Evidence levels proven here (L3):
 *  - committed execution mutation followed by lost HTTP response
 *  - retry using the ORIGINAL operation ID records exactly once
 *  - Cue Check response loss + retry creates no duplicate records
 *  - offline, reconnect and expired-session recovery
 *  - owner switching without exposing another owner's records
 *  - Today Edge over real authenticated HTTP (candidate imports unchanged)
 *
 * This is LOCAL SYNTHETIC evidence. It never closes signed-device J-01 rows and
 * never touches hosted environments. All content is the test-only synthetic
 * journey fixture (synthetic version ids, .invalid URLs).
 *
 * Env (credentials via process env only; loopback origins only):
 *   STRANDCUE_J01_KONG_URL        e.g. http://127.0.0.1:58321
 *   STRANDCUE_J01_PUBLISHABLE_KEY local publishable key
 *   STRANDCUE_J01_SECRET_KEY      local secret key
 *   STRANDCUE_J01_DB_URL          local postgres DSN (loopback only)
 *   STRANDCUE_J01_JWT_SECRET      local JWT secret, for the expired-token probe
 *   STRANDCUE_J01_PROXY_PORT      loopback proxy port (default 58331)
 *   STRANDCUE_J01_CONTROL_DIR     directory for proxy-control.json (default ./proxy-control)
 *   STRANDCUE_J01_EVIDENCE_DIR    directory for evidence output (default ./evidence)
 *
 * Usage: node scripts/j01-recovery-l3-driver.mjs
 */

import { createClient } from '@supabase/supabase-js';
import pg from 'pg';
import { Buffer } from 'node:buffer';
import { createServer, request as httpRequire } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID, createHmac } from 'node:crypto';

const { Client: PgClient } = pg;

// ─── Target validation (loopback only; no hosted target is ever accepted) ───

function loopbackOrigin(value, what) {
  let url;
  try { url = new URL(value); } catch { throw new Error(`${what}: expected a URL`); }
  if (url.protocol !== 'http:' || !['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname)
    || url.username || url.password || url.pathname !== '/') {
    throw new Error(`${what}: expected a loopback origin without credentials`);
  }
  return url;
}

const kong = loopbackOrigin(process.env.STRANDCUE_J01_KONG_URL ?? '', 'STRANDCUE_J01_KONG_URL');
const publishableKey = (process.env.STRANDCUE_J01_PUBLISHABLE_KEY ?? '').trim();
const secretKey = (process.env.STRANDCUE_J01_SECRET_KEY ?? '').trim();
const dbUrl = process.env.STRANDCUE_J01_DB_URL ?? '';
if (!publishableKey || !secretKey || !dbUrl) {
  throw new Error('Missing STRANDCUE_J01_PUBLISHABLE_KEY / STRANDCUE_J01_SECRET_KEY / STRANDCUE_J01_DB_URL');
}
// The driver writes fixtures through this DSN, so it must be local too.
{
  const dsn = new URL(dbUrl);
  if (!['127.0.0.1', '[::1]', 'localhost'].includes(dsn.hostname) || dsn.searchParams.has('host')) {
    throw new Error('STRANDCUE_J01_DB_URL: expected a loopback database');
  }
}
const proxyPort = Number(process.env.STRANDCUE_J01_PROXY_PORT ?? '58331');
const controlDir = resolve(process.env.STRANDCUE_J01_CONTROL_DIR ?? join(process.cwd(), 'proxy-control'));
const evidenceDir = resolve(process.env.STRANDCUE_J01_EVIDENCE_DIR ?? join(process.cwd(), 'evidence'));
mkdirSync(controlDir, { recursive: true });
mkdirSync(evidenceDir, { recursive: true });
const controlPath = join(controlDir, 'proxy-control.json');
const proxyOrigin = loopbackOrigin(`http://127.0.0.1:${proxyPort}`, 'proxy port');

function writeControl(control) { writeFileSync(controlPath, JSON.stringify(control)); }
function readControl() {
  try { return JSON.parse(readFileSync(controlPath, 'utf8')); } catch { return { mode: 'normal', dropNonce: null }; }
}
writeControl({ mode: 'normal', dropNonce: null });

// ─── Response-loss / offline proxy ──────────────────────────────────────────
// Forwards to Kong. When a request carries `x-j01-drop-response: <nonce>` and
// the control file's dropNonce matches, the upstream response is awaited (the
// server mutation COMMITS) and then the socket is destroyed WITHOUT writing the
// response — the client sees a lost response after a committed mutation.
// mode=offline destroys every connection immediately (simulated network loss).

const proxyLog = [];
const proxy = createServer((req, res) => {
  const control = readControl();
  if (control.mode === 'offline') {
    proxyLog.push({ at: new Date().toISOString(), method: req.method, path: req.url, outcome: 'offline-destroy' });
    res.destroy();
    return;
  }
  const dropNonce = req.headers['x-j01-drop-response'];
  const shouldDrop = Boolean(dropNonce) && control.dropNonce === dropNonce;
  const headers = { ...req.headers };
  delete headers['x-j01-drop-response'];
  headers.host = kong.host;
  const upstream = httpRequire({
    hostname: kong.hostname,
    port: kong.port,
    method: req.method,
    path: req.url,
    headers,
  }, upRes => {
    const chunks = [];
    upRes.on('data', c => chunks.push(c));
    upRes.on('end', () => {
      if (shouldDrop) {
        // Server committed; response is lost on purpose.
        proxyLog.push({ at: new Date().toISOString(), method: req.method, path: req.url, outcome: 'dropped-after-commit', upstreamStatus: upRes.statusCode });
        res.destroy();
        return;
      }
      proxyLog.push({ at: new Date().toISOString(), method: req.method, path: req.url, outcome: 'forwarded', upstreamStatus: upRes.statusCode });
      res.writeHead(upRes.statusCode, upRes.headers);
      res.end(Buffer.concat(chunks));
    });
  });
  upstream.on('error', err => {
    proxyLog.push({ at: new Date().toISOString(), method: req.method, path: req.url, outcome: 'upstream-error', error: String(err.message) });
    if (!res.headersSent) res.writeHead(502);
    res.end();
  });
  req.pipe(upstream);
});

await new Promise(r => proxy.listen(proxyPort, '127.0.0.1', r));

// ─── Clients ────────────────────────────────────────────────────────────────

const db = new PgClient({ connectionString: dbUrl });
await db.connect();

const admin = createClient(kong.origin, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
const createdUserIds = [];

function proxyClient(token) {
  return createClient(proxyOrigin.origin, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
      fetch: (input, init) => fetch(input, { ...init, redirect: 'error' }),
    },
  });
}
// A client whose every request carries the drop nonce; the proxy strips the
// nonce header before forwarding, so the server never sees it.
function proxyClientDrop(token, nonce) {
  return createClient(proxyOrigin.origin, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: { Authorization: `Bearer ${token}`, 'x-j01-drop-response': nonce },
      fetch: (input, init) => fetch(input, { ...init, redirect: 'error' }),
    },
  });
}
const directClient = (key) => createClient(kong.origin, key, { auth: { persistSession: false, autoRefreshToken: false } });

async function counts() {
  const q = async sql => Number((await db.query(sql)).rows[0].count);
  return {
    authUsers: await q(`select count(*) from auth.users where email like 'j01-recovery-%'`),
    recommendationRuns: await q(`select count(*) from public.recommendation_runs r join auth.users u on u.id=r.user_id where u.email like 'j01-recovery-%'`),
    protocolExecutions: await q(`select count(*) from public.protocol_executions e join auth.users u on u.id=e.user_id where u.email like 'j01-recovery-%'`),
    protocolExecutionEvents: await q(`select count(*) from public.protocol_execution_events e join auth.users u on u.id=e.user_id where u.email like 'j01-recovery-%'`),
    cueChecks: await q(`select count(*) from public.cue_checks c join auth.users u on u.id=c.user_id where u.email like 'j01-recovery-%'`),
  };
}

// ─── Evidence recording ─────────────────────────────────────────────────────

const evidence = { run: `j01-recovery-l3-${new Date().toISOString()}`, scenarios: [] };
function record(scenario, level, outcome, details) {
  evidence.scenarios.push({ scenario, evidenceLevel: level, outcome, utc: new Date().toISOString(), details });
  console.error(`[scenario] ${scenario}: ${outcome}`);
}

// Synthetic journey version ids (test fixture constants; clearly synthetic).
const SHAMPOO_VERSION_ID = '66666666-6666-4666-8666-666666666666';
const CONDITIONER_VERSION_ID = '77777777-7777-4777-8777-777777777777';

async function seedOwner(label) {
  const suffix = randomUUID().replaceAll('-', '').slice(0, 8);
  const email = `j01-recovery-${label}-${suffix}@example.test`;
  const password = `Local-only-${suffix}-Aa1!`;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const ownerId = created.data.user.id;
  createdUserIds.push(ownerId);
  const direct = directClient(publishableKey);
  const signed = await direct.auth.signInWithPassword({ email, password });
  if (signed.error || !signed.data.session) throw signed.error ?? new Error('no session');
  const token = signed.data.session.access_token;
  const scoped = proxyClient(token);
  const completion = await scoped.rpc('complete_account', { p_username: `j01rec_${label}_${suffix}`, p_eligible: true, p_agreed: true });
  if (completion.error) throw completion.error;
  return { ownerId, email, password, token, scoped, direct, suffix };
}

async function seedPassportAndShelf(owner) {
  const patch = {
    naturalPattern: 'coily', strandDiameter: 'fine', density: 'medium',
    concerns: ['dryness'], goals: ['shine'], budgetPreference: 'best-value',
  };
  const set = await owner.scoped.rpc('mutate_passport', {
    p_operation_id: randomUUID(), p_expected_revision: 0, p_kind: 'baseline',
    p_effective_date: { precision: 'day', value: '2026-01-01' },
    p_patch: patch, p_corrects_id: null, p_correction_reason: null,
  });
  if (set.error) throw set.error;
  const brandId = randomUUID();
  const shampooProductId = randomUUID();
  const conditionerProductId = randomUUID();
  // Brand names are slug-unique; make each run's synthetic brand distinct.
  const brandTag = `j01rec${owner.suffix}`;
  await db.query('insert into public.brands(id, name) values ($1, $2) on conflict (id) do nothing',
    [brandId, `J01 Recovery Synthetic ${brandTag}`]);
  await db.query(
    'insert into public.products(id, brand_id, name, category) values ($1,$2,$3,$4),($5,$2,$6,$7) on conflict (id) do nothing',
    [shampooProductId, brandId, 'J01 Recovery Shampoo', 'shampoo', conditionerProductId, 'J01 Recovery Conditioner', 'conditioner'],
  );
  // The synthetic version ids are shared fixture constants; an earlier run on
  // this disposable stack may already own them. Keep whichever mapping exists.
  await db.query(
    'insert into public.product_versions(id, product_id) values ($1,$2),($3,$4) on conflict (id) do nothing',
    [SHAMPOO_VERSION_ID, shampooProductId, CONDITIONER_VERSION_ID, conditionerProductId],
  );
  for (const [versionId, name, category] of [
    [SHAMPOO_VERSION_ID, 'J01 Recovery Shampoo', 'shampoo'],
    [CONDITIONER_VERSION_ID, 'J01 Recovery Conditioner', 'conditioner'],
  ]) {
    const userProductId = randomUUID();
    const added = await owner.scoped.rpc('shelf_add', {
      p_operation_id: randomUUID(), p_user_product_id: userProductId,
      p_version_id: null, p_manual_brand: null, p_manual_name: name, p_manual_category: category,
      p_availability: 'available', p_notes: null,
      p_effective_date: { precision: 'day', value: '2026-01-01' },
    });
    if (added.error) throw added.error;
    const matched = await owner.scoped.rpc('shelf_match', {
      p_operation_id: randomUUID(), p_user_product_id: userProductId,
      p_expected_revision: added.data?.revision ?? 1, p_version_id: versionId, p_confirmed: true,
    });
    if (matched.error) throw matched.error;
  }
}

async function edgeToday(token, requestId) {
  const res = await fetch(`${proxyOrigin.origin}/functions/v1/today-guidance`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      apikey: publishableKey,
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ requestId, goalId: 'basic_wash' }),
    redirect: 'error',
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

// supabase-js v2 surfaces transport failures (connection destroyed, socket
// reset, offline) as a RESOLVED { data: null, error } carrying the raw
// TypeError, not as a thrown rejection. RPC-level refusals come back as
// Postgrest-style error objects (string code/message). This discriminator
// tells "the client lost the response" apart from "the server refused".
function transportFailure(res) {
  if (res == null || res.data !== null || !res.error) return false;
  const e = res.error;
  // instanceof alone can miss cross-realm TypeErrors surfaced by the fetch
  // implementation; name/message matching covers them without accepting
  // RPC-level refusals (plain { message, code } objects).
  return e instanceof TypeError || e.name === 'TypeError'
    || /fetch failed|terminated|ECONNRESET|ECONNREFUSED|socket hang up/i.test(String(e.message ?? ''));
}

const results = { pass: true };
try {
  // ── Scenario 0: Today Edge over real authenticated HTTP ──────────────────
  const owner = await seedOwner('a');
  await seedPassportAndShelf(owner);
  const requestId = randomUUID();
  const edge = await edgeToday(owner.token, requestId);
  record('S0-today-edge-authenticated-http', 'L3',
    edge.status === 200 && edge.body?.status === 'ready' ? 'PASS' : 'FAIL',
    { httpStatus: edge.status, planStatus: edge.body?.status, bundleId: edge.body?.bundleId, receiptStatus: edge.body?.receipt?.status, stepCount: edge.body?.decision?.steps?.length });
  if (!(edge.status === 200 && edge.body?.status === 'ready')) { results.pass = false; throw new Error('Edge not ready'); }

  // Owner client must not be able to persist a ready run itself.
  const blocked = await owner.scoped.rpc('record_recommendation_run', {
    p_request_id: randomUUID(), p_input_fingerprint: edge.body.inputFingerprint,
    p_as_of: edge.body.asOf, p_engine_version: edge.body.engineVersion,
    p_bundle_id: edge.body.bundleId, p_bundle_version: edge.body.bundleVersion,
    p_status: 'ready', p_input: JSON.stringify(edge.body.input), p_decision: JSON.stringify(edge.body.decision),
  });
  const blockedOk = Boolean(blocked.error) && /executable-status-forbidden/.test(String(blocked.error?.message ?? blocked.error?.code ?? ''));
  record('S0b-owner-cannot-persist-ready-run', 'L3', blockedOk ? 'PASS' : 'FAIL', { errorCode: blocked.error?.code ?? null });
  if (!blockedOk) results.pass = false;

  // ── Scenario 1: committed execution mutation + lost response, retry same op id ──
  // Exactly-once replay semantics: the retry must resend the IDENTICAL command
  // (same operation id AND same payload). A same-id-different-payload call is
  // correctly refused as operation-conflict (recorded separately as S1c).
  const opStart = randomUUID();
  const executionId = randomUUID();
  const startArgs = {
    p_operation_id: opStart, p_execution_id: executionId,
    p_recommendation_run_id: requestId, p_started_at: new Date().toISOString(),
  };
  writeControl({ mode: 'normal', dropNonce: 'drop-1' });
  let lostSeen = false;
  let dropProbe = 'not-run';
  try {
    const dropRes = await proxyClientDrop(owner.token, 'drop-1').rpc('start_protocol_execution', startArgs);
    lostSeen = transportFailure(dropRes);
    dropProbe = `resolved transportFailure=${lostSeen} error=${dropRes.error ? `${dropRes.error.name ?? ''}: ${String(dropRes.error.message ?? dropRes.error.code)}` : 'null'}`;
  } catch (err) {
    lostSeen = true;
    dropProbe = `rejected ${String(err?.name ?? '')}: ${String(err?.message ?? err).slice(0, 200)}`;
  }
  const committedAfterLoss = (await db.query(
    'select status from public.protocol_executions where execution_id=$1', [executionId])).rows;
  record('S1a-committed-mutation-lost-response', 'L3',
    lostSeen && committedAfterLoss.length === 1 ? 'PASS' : 'FAIL',
    { clientLostResponse: lostSeen, dropProbe, executionsCommitted: committedAfterLoss.length, status: committedAfterLoss[0]?.status ?? null, droppedAfterCommit: proxyLog.some(l => l.outcome === 'dropped-after-commit'), droppedPaths: proxyLog.filter(l => l.outcome === 'dropped-after-commit').map(l => l.path) });
  if (!(lostSeen && committedAfterLoss.length === 1)) results.pass = false;

  writeControl({ mode: 'normal', dropNonce: null });
  const retry = await owner.scoped.rpc('start_protocol_execution', startArgs);
  const executionsForRun = (await db.query(
    'select count(*)::int n from public.protocol_executions where recommendation_run_id=$1', [requestId])).rows[0].n;
  const retryOk = !retry.error && (retry.data?.executionId === executionId) && executionsForRun === 1;
  record('S1b-retry-original-operation-id-exactly-once', 'L3', retryOk ? 'PASS' : 'FAIL',
    { replayedExecutionId: retry.data?.executionId ?? null, sameExecution: retry.data?.executionId === executionId, executionsForRun, receiptStatus: retry.data?.status ?? null, retryError: retry.error?.message ?? null });
  if (!retryOk) results.pass = false;

  // S1c: same operation id with a DIFFERENT payload must be refused (no silent overwrite).
  const conflict = await owner.scoped.rpc('start_protocol_execution', {
    ...startArgs, p_execution_id: randomUUID(),
  });
  const conflictRefused = Boolean(conflict.error) && /operation-conflict|conflict|replay|duplicate/i.test(String(conflict.error?.message ?? conflict.error?.code ?? ''));
  const executionsAfterConflict = (await db.query(
    'select count(*)::int n from public.protocol_executions where recommendation_run_id=$1', [requestId])).rows[0].n;
  record('S1c-same-op-id-different-payload-refused', 'L3', (conflictRefused && executionsAfterConflict === 1) ? 'PASS' : 'FAIL',
    { errorCode: conflict.error?.code ?? null, errorMessage: conflict.error?.message ?? null, executionsForRun: executionsAfterConflict });
  if (!(conflictRefused && executionsAfterConflict === 1)) results.pass = false;

  // ── Scenario 2: step completion with lost response, retry identical command ──
  const steps = edge.body.decision.steps;
  const opStep1 = randomUUID();
  const step1Args = {
    p_operation_id: opStep1, p_execution_id: executionId, p_expected_revision: 0,
    p_command: { kind: 'complete-step', stepId: steps[0].stepId }, p_at: new Date().toISOString(),
  };
  writeControl({ mode: 'normal', dropNonce: 'drop-2' });
  let stepLost = false;
  try {
    const stepRes = await proxyClientDrop(owner.token, 'drop-2').rpc('apply_protocol_execution_command', step1Args);
    stepLost = transportFailure(stepRes);
  } catch { stepLost = true; }
  writeControl({ mode: 'normal', dropNonce: null });
  const eventsBeforeRetry = (await db.query(
    `select count(*)::int n from public.protocol_execution_events
      where execution_id=$1 and kind='command'`, [executionId])).rows[0].n;
  const stepRetry = await owner.scoped.rpc('apply_protocol_execution_command', step1Args);
  const stepEvents = (await db.query(
    `select count(*)::int n from public.protocol_execution_events
      where execution_id=$1 and kind='command'`, [executionId])).rows[0].n;
  const stepOk = stepLost && eventsBeforeRetry === 1 && !stepRetry.error && stepEvents === 1;
  record('S2-step-completion-lost-response-retry-exactly-once', 'L3', stepOk ? 'PASS' : 'FAIL',
    { clientLostResponse: stepLost, committedBeforeRetry: eventsBeforeRetry, commandEvents: stepEvents, retryError: stepRetry.error?.message ?? null, retryStatus: stepRetry.data?.status ?? null, retryRevision: stepRetry.data?.revision ?? null });
  if (!stepOk) results.pass = false;

  // ── Scenario 3: complete remaining steps, finish; Cue Check loss + retry ──
  let revision = stepRetry.data?.revision ?? 1;
  for (let i = 1; i < steps.length; i++) {
    const more = await owner.scoped.rpc('apply_protocol_execution_command', {
      p_operation_id: randomUUID(), p_execution_id: executionId, p_expected_revision: revision,
      p_command: { kind: 'complete-step', stepId: steps[i].stepId }, p_at: new Date().toISOString(),
    });
    if (more.error) throw more.error;
    revision = more.data?.revision ?? revision + 1;
  }
  const finish = await owner.scoped.rpc('apply_protocol_execution_command', {
    p_operation_id: randomUUID(), p_execution_id: executionId, p_expected_revision: revision,
    p_command: { kind: 'complete' }, p_at: new Date().toISOString(),
  });
  if (finish.error) throw finish.error;
  const opCue = randomUUID();
  const cueArgs = {
    p_operation_id: opCue, p_execution_id: executionId,
    p_observation: { timing: 'immediate', observedAt: new Date().toISOString(), overallResult: 'better', notes: 'synthetic recovery cue' },
  };
  writeControl({ mode: 'normal', dropNonce: 'drop-3' });
  let cueLost = false;
  try {
    const cueRes = await proxyClientDrop(owner.token, 'drop-3').rpc('record_cue_check', cueArgs);
    cueLost = transportFailure(cueRes);
  } catch { cueLost = true; }
  writeControl({ mode: 'normal', dropNonce: null });
  const cueRowsBeforeRetry = (await db.query(
    'select count(*)::int n from public.cue_checks where execution_id=$1', [executionId])).rows[0].n;
  const cueRetry = await owner.scoped.rpc('record_cue_check', cueArgs);
  const cueRows = (await db.query(
    'select count(*)::int n from public.cue_checks where execution_id=$1', [executionId])).rows[0].n;
  const cueOk = cueLost && cueRowsBeforeRetry === 1 && cueRows === 1 && !cueRetry.error;
  record('S3-cue-check-lost-response-retry-no-duplicates', 'L3', cueOk ? 'PASS' : 'FAIL',
    { clientLostResponse: cueLost, committedBeforeRetry: cueRowsBeforeRetry, cueCheckRows: cueRows, retryError: cueRetry.error?.message ?? null, finishStatus: finish.data?.status ?? null });
  if (!cueOk) results.pass = false;

  // ── Scenario 4: offline, reconnect, expired-session recovery ─────────────
  const ownerRows = async () => JSON.stringify((await db.query(
    `select (select jsonb_agg(to_jsonb(e) order by e.execution_id) from public.protocol_executions e where e.user_id=$1) executions,
            (select jsonb_agg(to_jsonb(v) order by v.execution_id, v.sequence) from public.protocol_execution_events v where v.user_id=$1) events,
            (select jsonb_agg(to_jsonb(c) order by c.record_id) from public.cue_checks c where c.user_id=$1) cue_checks`,
    [owner.ownerId])).rows[0]);
  const rowsBeforeOffline = await ownerRows();
  writeControl({ mode: 'offline' });
  let offlineProbe = 'not-run';
  let offlineFailed = false;
  try {
    const offlineRes = await owner.scoped.rpc('get_passport', { p_as_of: '2026-12-01' });
    offlineFailed = transportFailure(offlineRes);
    offlineProbe = `resolved transportFailure=${offlineFailed} error=${offlineRes.error ? `${offlineRes.error.name ?? ''}: ${String(offlineRes.error.message ?? offlineRes.error.code)}` : 'null'}`;
  } catch (err) {
    offlineFailed = true;
    offlineProbe = `rejected ${String(err?.name ?? '')}: ${String(err?.message ?? err).slice(0, 200)}`;
  }
  const noFabrication = offlineFailed;
  writeControl({ mode: 'normal', dropNonce: null });
  const online = await owner.scoped.rpc('get_passport', { p_as_of: '2026-12-01' });
  const stateIntact = !online.error && Boolean(online.data) && (await ownerRows()) === rowsBeforeOffline;
  record('S4a-offline-reconnect-recovery', 'L3', (noFabrication && stateIntact) ? 'PASS' : 'FAIL',
    { offlineRequestFailed: offlineFailed, offlineProbe, reconnectOk: !online.error, stateIntact, offlineDestroys: proxyLog.filter(l => l.outcome === 'offline-destroy').length });
  if (!(noFabrication && stateIntact)) results.pass = false;

  // Expired session: a properly signed but EXPIRED access token must be denied
  // (GoTrue access tokens are stateless JWTs; global sign-out revokes refresh,
  // recorded here as fact, not as the denial criterion). Re-sign-in must then
  // recover the intact execution.
  const jwtSecret = process.env.STRANDCUE_J01_JWT_SECRET ?? '';
  let expiredProbe = 'no-secret';
  let expiredDenied = false;
  if (jwtSecret) {
    const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
    const nowSec = Math.floor(Date.now() / 1000);
    const head = b64({ alg: 'HS256', typ: 'JWT' });
    const payload = b64({ iss: 'localhost', sub: owner.ownerId, role: 'authenticated', iat: nowSec - 7200, exp: nowSec - 3600 });
    const sig = createHmac('sha256', jwtSecret).update(`${head}.${payload}`).digest('base64url');
    try {
      const expiredRes = await proxyClient(`${head}.${payload}.${sig}`).rpc('get_passport', { p_as_of: '2026-12-01' });
      expiredProbe = `resolved error=${expiredRes.error ? String(expiredRes.error.message ?? expiredRes.error.code) : 'null'}`;
      expiredDenied = /jwt expired/i.test(String(expiredRes.error?.message ?? ''));
    } catch (err) {
      expiredProbe = `rejected ${String(err?.name ?? '')}: ${String(err?.message ?? err).slice(0, 200)}`;
    }
  }
  const signedOut = await admin.auth.admin.signOut(owner.token, 'global');
  let oldTokenAfterSignOut = 'not-probed';
  try {
    const probeRes = await owner.scoped.rpc('get_passport', { p_as_of: '2026-12-01' });
    oldTokenAfterSignOut = probeRes.error ? 'denied' : 'accepted-until-expiry';
  } catch { oldTokenAfterSignOut = 'denied'; }
  const reSigned = await owner.direct.auth.signInWithPassword({ email: owner.email, password: owner.password });
  const newToken = reSigned.data?.session?.access_token ?? null;
  const cueRecordId = (await db.query(
    'select record_id from public.cue_checks where execution_id=$1 limit 1', [executionId])).rows[0]?.record_id ?? null;
  const recovered = newToken && cueRecordId
    ? await proxyClient(newToken).rpc('get_cue_check', { p_record_id: cueRecordId })
    : { error: new Error('no re-signin or no cue record') };
  const recoveredOk = Boolean(recovered.data) && recovered.data?.executionId === executionId;
  record('S4b-expired-session-denied-then-recover', 'L3',
    (expiredDenied && recoveredOk) ? 'PASS' : 'FAIL',
    { expiredTokenDenied: expiredDenied, expiredProbe, globalSignOutOk: signedOut.error === null, oldTokenAfterSignOut, reSignInOk: Boolean(newToken), executionRecovered: recoveredOk, cueCheckLinked: recovered.data?.executionId === executionId });
  if (!(expiredDenied && recoveredOk)) results.pass = false;

  // ── Scenario 5: owner switching without exposing another owner's records ─
  const other = await seedOwner('b');
  const aBefore = await ownerRows();
  const attacks = [];
  const refusal = /not-found|not-owned|permission denied/i;
  const attack = (name, res) => attacks.push({
    attack: name, denied: refusal.test(String(res.error?.message ?? '')),
    errorCode: res.error?.code ?? null, errorMessage: res.error?.message ?? null,
  });
  const emptyRead = (name, res) => attacks.push({
    attack: name, denied: !res.error && Array.isArray(res.data) && res.data.length === 0,
    errorCode: res.error?.code ?? null, rows: res.data?.length ?? null,
  });
  emptyRead('read-A-execution', await other.scoped.from('protocol_executions').select('*').eq('execution_id', executionId));
  emptyRead('read-A-execution-events', await other.scoped.from('protocol_execution_events').select('*').eq('execution_id', executionId));
  emptyRead('read-A-run', await other.scoped.from('recommendation_runs').select('*').eq('request_id', requestId));
  emptyRead('read-A-cue-check', await other.scoped.from('cue_checks').select('*').eq('record_id', cueRecordId));
  attack('get-A-cue-check', await other.scoped.rpc('get_cue_check', { p_record_id: cueRecordId }));
  attack('record-cue-check-on-A-execution', await other.scoped.rpc('record_cue_check', { ...cueArgs, p_operation_id: randomUUID() }));
  attack('correct-A-cue-check', await other.scoped.rpc('correct_cue_check', {
    p_operation_id: randomUUID(), p_record_id: cueRecordId, p_expected_revision: 1,
    p_observation: cueArgs.p_observation, p_reason: 'foreign attempt',
  }));
  attack('apply-command-on-A-execution', await other.scoped.rpc('apply_protocol_execution_command', {
    p_operation_id: randomUUID(), p_execution_id: executionId, p_expected_revision: revision + 1,
    p_command: { kind: 'abandon', reason: 'foreign attempt' }, p_at: new Date().toISOString(),
  }));
  attack('start-from-A-run', await other.scoped.rpc('start_protocol_execution', {
    p_operation_id: randomUUID(), p_execution_id: randomUUID(),
    p_recommendation_run_id: requestId, p_started_at: new Date().toISOString(),
  }));
  const aUnchanged = (await ownerRows()) === aBefore;
  const bOwn = (await db.query(
    'select count(*)::int n from public.protocol_executions where user_id=$1', [other.ownerId])).rows[0].n;
  const isolationOk = attacks.every(x => x.denied) && aUnchanged && bOwn === 0;
  record('S5-owner-switch-isolation', 'L3', isolationOk ? 'PASS' : 'FAIL',
    { attacks, aStateUnchanged: aUnchanged, bExecutions: bOwn });
  if (!isolationOk) results.pass = false;

  // ── Final counts ──────────────────────────────────────────────────────────
  evidence.finalCounts = await counts();
  evidence.proxyLog = proxyLog;
} catch (err) {
  results.pass = false;
  evidence.fatal = String(err?.message ?? err);
} finally {
  evidence.proxyLog = proxyLog;
  writeControl({ mode: 'normal', dropNonce: null });
  proxy.close();
  await db.end().catch(() => {});
  // Best-effort cleanup of synthetic users (disposable stack; zero-residual discipline).
  for (const id of createdUserIds) {
    await admin.auth.admin.deleteUser(id).catch(() => {});
  }
}

evidence.success = results.pass;
const outPath = join(evidenceDir, 'l3-scenarios.json');
writeFileSync(outPath, JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({
  success: results.pass,
  evidenceFile: outPath,
  scenarios: evidence.scenarios.map(s => ({ scenario: s.scenario, outcome: s.outcome })),
}, null, 2));
process.exit(results.pass ? 0 : 1);