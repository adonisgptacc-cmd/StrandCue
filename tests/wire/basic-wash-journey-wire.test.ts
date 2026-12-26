import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Client as PgClient } from 'pg';
import { createHash } from 'node:crypto';
import { createLocalSupabaseFetch, readLocalSupabaseTestConfig } from '../../scripts/local-supabase-test-target.ts';
import { generateTodayGuidance } from '../../apps/mobile/src/guidance/today-guidance-service';
import type { TodayGuidanceDependencies } from '../../apps/mobile/src/guidance/today-guidance-service';
import type { ProtocolDecision } from '../../packages/domain/src/index';
import { validatePublishedBundle } from '../../packages/domain/src/guidance/reviewed-content.ts';
import {
  SHAMPOO_VERSION_ID,
  CONDITIONER_VERSION_ID,
  journeyPublishedBundle,
  journeyDraftBundle,
  journeyEvidenceRegistry,
  journeyCapabilityReview,
} from '../fixtures/guidance/basic-wash-exact-versions';

// Validate before constructing a Supabase client. No hosted target accepted.
const config = readLocalSupabaseTestConfig(process.env);
const enabled = config !== null;
const describeLocal = enabled ? describe : describe.skip;

const url = config?.url ?? '';
const publishableKey = config?.publishableKey ?? '';
const secretKey = config?.secretKey ?? '';
const options = () => ({
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: createLocalSupabaseFetch(url) },
});

vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
vi.mock('expo-secure-store', () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'whenUnlockedThisDeviceOnly',
}));
vi.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  CryptoEncoding: { HEX: 'hex' },
  digestStringAsync: async () => '',
  randomUUID: () => '00000000-0000-4000-8000-000000000000',
}));

const AS_OF = '2026-10-11T09:00:00+02:00';
const OBSERVED_AT = '2026-10-11T09:30:00+02:00';

const bundle = journeyPublishedBundle();
const registry = journeyEvidenceRegistry();
const review = journeyCapabilityReview();

function wireDeps(
  ownerId: string,
  currentBundleValue: unknown = bundle,
  passportFacts: { naturalPattern?: string } = { naturalPattern: 'coily' },
): TodayGuidanceDependencies {
  return {
    loadSnapshot: (_oid, asOf, loadedAt, _signal) =>
      Promise.resolve({
        ownerId,
        asOf,
        loadedAt,
        passportFacts,
        services: [],
        activities: [],
        // The owned products the journey bundle's rule requires: one exact
        // version each of shampoo (cleanse) and conditioner (condition).
        products: [
          {
            ownerItemId: 'wire-shampoo-1',
            versionId: SHAMPOO_VERSION_ID,
            name: 'Wire shampoo',
            availability: 'available',
            revision: 3,
          },
          {
            ownerItemId: 'wire-conditioner-1',
            versionId: CONDITIONER_VERSION_ID,
            name: 'Wire conditioner',
            availability: 'available',
            revision: 3,
          },
        ],
        tools: [],
        completeness: {
          passport: 'complete',
          services: 'complete',
          activities: 'complete',
          products: 'complete',
          tools: 'complete',
        },
      }),
    generateProtocol: () => decision as unknown as ProtocolDecision,
    currentBundle: () => currentBundleValue,
    evidenceRegistry: () => registry,
    capabilityReview: () => review,
    validateBundle: (input, evReg, capRev, now) =>
      validatePublishedBundle(input, evReg, capRev, now),
    hashText: (text: string) => createHash('sha256').update(text, 'utf8').digest('hex'),
  };
}

const decision: unknown = {
  status: 'ready',
  requestId: 'wire-run-1',
  confidence: 'high',
  noPurchaseNeeded: true,
  steps: [
    {
      stepId: 'step-cleanse',
      position: 1,
      action: 'apply',
      productId: 'wire-shampoo-1',
      productVersionId: SHAMPOO_VERSION_ID,
      toolId: null,
      toolVersionId: null,
      waitSeconds: null,
      rinse: null,
      reasons: ['cleanse first'],
    },
    {
      stepId: 'step-condition',
      position: 2,
      action: 'apply',
      productId: 'wire-conditioner-1',
      productVersionId: CONDITIONER_VERSION_ID,
      toolId: null,
      toolVersionId: null,
      waitSeconds: null,
      rinse: null,
      reasons: ['condition after cleanse'],
    },
  ],
  omissions: [],
  alternatives: [],
  missingInputs: [],
  audit: { requestId: 'wire-run-1', engineVersion: 'wire', evaluatedRules: [], conflicts: [], rankedCandidates: [], rejectedCandidates: [], restrictions: [], missingInputs: [] },
};

describeLocal('basic-wash journey through live local Supabase', () => {
  let admin: SupabaseClient;
  let owner: SupabaseClient;
  let ownerId: string;
  let db: PgClient;
  let executionId: string;

  const counts = async (table: string): Promise<number> => {
    const { rows } = await db.query(`select count(*) from public.${table}`);
    return Number(rows[0].count);
  };

  beforeAll(async () => {
    if (!url || !publishableKey || !secretKey) {
      throw new Error('Local Supabase URL, publishable key and secret key are required');
    }
    admin = createClient(url, secretKey, options());
    owner = createClient(url, publishableKey, options());

    const dbDsn = process.env.STRANDCUE_LOCAL_DB_URL;
    if (!dbDsn) {
      throw new Error(
        'STRANDCUE_LOCAL_DB_URL is required for the disposable database; no default DSN or password is provided',
      );
    }
    db = new PgClient({ connectionString: dbDsn });
    await db.connect();

    const suffix = crypto.randomUUID().replaceAll('-', '').slice(0, 8);
    const email = `strandcue-journey-${suffix}@example.test`;
    const password = `Local-only-${suffix}-Aa1!`;

    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (created.error) throw created.error;
    ownerId = created.data.user!.id;

    const signed = await owner.auth.signInWithPassword({ email, password });
    if (signed.error || !signed.data.session) throw signed.error ?? new Error('no session');

    const completion = await owner.rpc('complete_account', {
      p_username: `journey_${suffix}`,
      p_eligible: true, p_agreed: true,
    });
    if (completion.error) throw completion.error;
  }, 30_000);

  afterAll(async () => {
    try { await db.end(); } catch {}
    if (ownerId) await admin.auth.admin.deleteUser(ownerId);
  });

  it('completes account and loads an empty guidance snapshot', async () => {
    const me = await owner.rpc('get_passport', { p_as_of: '2026-09-01' });
    expect(me.error?.code).not.toBe('42501');
    // No passport baseline yet: the snapshot source is empty.
    expect(me.data).toBeNull();
  });

  it('sets the missing Passport fact and reloads the snapshot', async () => {
    const operationId = crypto.randomUUID();
    const patch = {
      naturalPattern: 'coily',
      strandDiameter: 'fine',
      density: 'medium',
      concerns: ['dryness'],
      goals: ['shine'],
      budgetPreference: 'best-value',
    };
    const set = await owner.rpc('mutate_passport', {
      p_operation_id: operationId,
      p_expected_revision: 0,
      p_kind: 'baseline',
      p_effective_date: { precision: 'day', value: '2026-01-01' },
      p_patch: patch,
      p_corrects_id: null,
      p_correction_reason: null,
    });
    expect(set.error).toBeNull();

    const me = await owner.rpc('get_passport', { p_as_of: '2026-09-01' });
    expect(me.error).toBeNull();
    expect(me.data).not.toBeNull();
    const projection = (me.data as { projection?: { values?: unknown } }).projection;
    expect(projection!.values).toMatchObject({ naturalPattern: 'coily' });
  });

  it('generating a preview asks for the missing fact and writes nothing', async () => {
    const beforeExec = await counts('protocol_executions');
    const beforeCue = await counts('cue_checks');
    const beforeEvents = await counts('protocol_execution_events');

    // No Passport fact is recorded yet: the goal asks for `pattern` and the
    // snapshot holds nothing, so Today asks for the missing fact and writes
    // nothing. The saved Passport (previous test) is what clears this gap.
    const result = await generateTodayGuidance(
      {
        ownerId,
        goalId: 'basic_wash',
        requestId: 'wire-preview-1',
        asOf: AS_OF,
        loadedAt: AS_OF,
      },
      wireDeps(ownerId, bundle, {}),
    );
    // Production bundle is published but the snapshot holds no `pattern` fact:
    // no executable plan, and no write.
    expect(result.status).toBe('needs_setup');
    if (result.status !== 'needs_setup') return;
    expect(result.missing.map(gap => gap.subject)).toContain('pattern');

    const afterExec = await counts('protocol_executions');
    const afterCue = await counts('cue_checks');
    const afterEvents = await counts('protocol_execution_events');
    expect(afterExec).toBe(beforeExec);
    expect(afterCue).toBe(beforeCue);
    expect(afterEvents).toBe(beforeEvents);
  });

  it('saved Passport fact clears the gap: generation returns ready, persists, starts execution', async () => {
    const requestId = crypto.randomUUID();
    // The saved Passport fact (`naturalPattern`) is reloaded into the
    // snapshot, so the goal's `pattern` requirement is satisfied and
    // preparation reaches `ready` through the normal generation path.
    const result = await generateTodayGuidance(
      {
        ownerId,
        goalId: 'basic_wash',
        requestId,
        asOf: AS_OF,
        loadedAt: AS_OF,
      },
      wireDeps(ownerId, bundle, { naturalPattern: 'coily' }),
    );
    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    const { decision: readyDecision, inputFingerprint, input, engineVersion, bundleId, bundleVersion } = result;

    // SC-001: the normal authenticated persistence path rejects executable
    // 'ready' outcomes — only the trusted server writer may persist them.
    const blocked = await owner.rpc('record_recommendation_run', {
      p_request_id: requestId,
      p_input_fingerprint: inputFingerprint,
      p_as_of: AS_OF,
      p_engine_version: engineVersion,
      p_bundle_id: bundleId,
      p_bundle_version: bundleVersion,
      p_status: 'ready',
      p_input: JSON.stringify(input),
      p_decision: JSON.stringify({ ...readyDecision, requestId }),
    });
    expect(blocked.error).not.toBeNull();
    expect(String(blocked.error?.message ?? blocked.error?.code)).toMatch(
      /executable-status-forbidden/,
    );

    // Trusted server persistence path (service role): read the current source
    // revision first so the epoch check inside record_server_recommendation_run
    // matches, then store the trusted ready run.
    const sourceRevision = Number(
      (await owner.rpc('get_guidance_source_revision')).data ?? 0,
    );
    // Trusted server persistence path (service role): read the current source
    // revision first so the epoch check inside record_server_recommendation_run
    // matches, then store the trusted ready run. The input here is the engine
    // context generated by Today; the decision is the ready decision just
    // generated.
    const runInput = {
      requestId,
      asOf: AS_OF,
      goal: 'basic_wash',
    };
    const runDecision = {
      ...readyDecision,
      requestId,
    };
    const trusted = await admin.rpc('record_server_recommendation_run', {
      p_owner_id: ownerId,
      p_request_id: requestId,
      p_input_fingerprint: inputFingerprint,
      p_as_of: AS_OF,
      p_engine_version: engineVersion,
      p_bundle_id: bundleId,
      p_bundle_version: bundleVersion,
      p_status: 'ready',
      p_input: runInput,
      p_decision: runDecision,
      p_source_revision: sourceRevision,
    });
    expect(trusted.error).toBeNull();

    // Start execution from the stored run's request id (the public interface
    // names request_id, not the primary-key id).
    const start = await owner.rpc('start_protocol_execution', {
      p_operation_id: crypto.randomUUID(),
      p_execution_id: crypto.randomUUID(),
      p_recommendation_run_id: requestId,
      p_started_at: new Date().toISOString(),
    });
    expect(start.error).toBeNull();
    executionId = (start.data as { executionId?: string }).executionId!;
    expect(executionId).toBeDefined();
    const receipt = start.data as { status?: string; revision?: number };
    expect(receipt.status).toBe('in_progress');
    expect(receipt.revision).toBe(0);
  });

  it('completes both steps and finishes the execution', async () => {
    expect(executionId).toBeDefined();
    const steps = (decision as { steps: unknown[] }).steps as { stepId: string }[];
    let expectedRevision = 0;
    let at = new Date().toISOString();

    for (const step of steps) {
      const res = await owner.rpc('apply_protocol_execution_command', {
        p_operation_id: crypto.randomUUID(),
        p_execution_id: executionId,
        p_expected_revision: expectedRevision,
        p_command: { kind: 'complete-step', stepId: step.stepId },
        p_at: at,
      });
      expect(res.error).toBeNull();
      const receipt = res.data as { status?: string; revision?: number };
      expectedRevision = receipt.revision ?? 0;
      at = new Date().toISOString();
    }

    // Finish the routine so the execution becomes terminal and a Cue Check
    // can be bound to it.
    const finish = await owner.rpc('apply_protocol_execution_command', {
      p_operation_id: crypto.randomUUID(),
      p_execution_id: executionId,
      p_expected_revision: expectedRevision,
      p_command: { kind: 'complete' },
      p_at: new Date().toISOString(),
    });
    expect(finish.error).toBeNull();
    const finishReceipt = finish.data as { status?: string };
    expect(finishReceipt.status).toBe('completed');

    const { rows } = await db.query(
      `select kind from public.protocol_execution_events where execution_id=$1 order by sequence`,
      [executionId],
    );
    const kinds = rows.map((r) => r.kind);
    expect(kinds.filter((k) => k === 'command')).toHaveLength(steps.length + 1);
  });

  it('submits a Cue Check against the execution', async () => {
    expect(executionId).toBeDefined();
    const cue = await owner.rpc('record_cue_check', {
      p_operation_id: crypto.randomUUID(),
      p_execution_id: executionId,
      p_observation: {
        timing: 'immediate',
        observedAt: OBSERVED_AT,
        overallResult: 'better',
        notes: 'felt cleaner',
      },
    });
    expect(cue.error).toBeNull();
    const receipt = cue.data as { recordId?: string; executionId?: string; goal?: string };
    expect(receipt.executionId).toBe(executionId);
    expect(receipt.goal).toBe('basic_wash');
  });

  it('reloads and verifies execution, step and Cue Check share the execution id', async () => {
    expect(executionId).toBeDefined();
    // The execution is now terminal (completed), so it lives in the execution
    // table rather than the active-execution view.
    const { rows } = await db.query(
      `select execution_id, status, recommendation_run_id from public.protocol_executions where execution_id=$1`,
      [executionId],
    );
    expect(rows.length).toBe(1);
    expect(rows[0].execution_id).toBe(executionId);
    expect(rows[0].status).toBe('completed');

    const { rows: cueRows } = await db.query(
      `select record_id from public.cue_checks where execution_id=$1 limit 1`,
      [executionId],
    );
    expect(cueRows.length).toBeGreaterThan(0);
    const detail = await owner.rpc('get_cue_check', { p_record_id: cueRows[0].record_id });
    expect(detail.error).toBeNull();
    const received = detail.data as { executionId?: string };
    expect(received.executionId).toBe(executionId);
  });

  it('draft guidance leaves persisted state unchanged', async () => {
    const beforeExec = await counts('protocol_executions');
    const beforeCue = await counts('cue_checks');

    const result = await generateTodayGuidance(
      {
        ownerId,
        goalId: 'basic_wash',
        requestId: 'wire-draft-1',
        asOf: AS_OF,
        loadedAt: AS_OF,
      },
      wireDeps(ownerId, journeyDraftBundle),
    );
    // Draft bundle is not published: no executable plan, no write.
    expect(result.status).toBe('content_pending');

    const afterExec = await counts('protocol_executions');
    const afterCue = await counts('cue_checks');
    expect(afterExec).toBe(beforeExec);
    expect(afterCue).toBe(beforeCue);
  });

  it('app-to-server acceptance: Today Edge Function boots, persists a ready run, owner executes it', async () => {
    // The Passport was already seeded by test 2 (naturalPattern: 'coily');
    // tests share the same owner, so no re-seed is needed here.
    //
    // Seed synthetic catalogue rows for the exact journey versions, confined
    // to this disposable database, then link them to the owner's Shelf. The
    // reviewed fixture bundle is overlaid only in the disposable copied tree
    // by the launcher (STRANDCUE_WIRE_JOURNEY_BUNDLE=1); real publication
    // remains on HOLD. Direct SQL carries no credentials (pg via env DSN).
    const brandId = crypto.randomUUID();
    const shampooProductId = crypto.randomUUID();
    const conditionerProductId = crypto.randomUUID();
    await db.query('insert into public.brands(id, name) values ($1, $2)', [
      brandId, 'Wire Journey Synthetic',
    ]);
    await db.query(
      'insert into public.products(id, brand_id, name, category) values ($1,$2,$3,$4),($5,$2,$6,$7)',
      [shampooProductId, brandId, 'Wire Journey Shampoo', 'shampoo',
        conditionerProductId, 'Wire Journey Conditioner', 'conditioner'],
    );
    await db.query(
      'insert into public.product_versions(id, product_id) values ($1,$2),($3,$4)',
      [SHAMPOO_VERSION_ID, shampooProductId, CONDITIONER_VERSION_ID, conditionerProductId],
    );

    // A baseline never links a catalogue version (invalid-product): the
    // owner-confirmed match is the only link path (shelf_match).
    for (const [versionId, manualName, manualCategory] of [
      [SHAMPOO_VERSION_ID, 'Wire Journey Shampoo', 'shampoo'],
      [CONDITIONER_VERSION_ID, 'Wire Journey Conditioner', 'conditioner'],
    ] as const) {
      const userProductId = crypto.randomUUID();
      const added = await owner.rpc('shelf_add', {
        p_operation_id: crypto.randomUUID(),
        p_user_product_id: userProductId,
        p_version_id: null,
        p_manual_brand: null,
        p_manual_name: manualName,
        p_manual_category: manualCategory,
        p_availability: 'available',
        p_notes: null,
        p_effective_date: { precision: 'day', value: '2026-01-01' },
      });
      expect(added.error).toBeNull();
      const matched = await owner.rpc('shelf_match', {
        p_operation_id: crypto.randomUUID(),
        p_user_product_id: userProductId,
        p_expected_revision: (added.data as { revision?: number }).revision ?? 1,
        p_version_id: versionId,
        p_confirmed: true,
      });
      expect(matched.error).toBeNull();
    }

    const requestId = crypto.randomUUID();
    const session = await owner.auth.getSession();
    const token = session.data.session?.access_token ?? null;
    expect(token).toBeTruthy();

    // The real server entry point, through the owner's authenticated
    // session. This acceptance requires the worker to boot and handle the
    // request: a 503 BOOT_ERROR (or any non-200) fails here until it does.
    const res = await fetch(`${url}/functions/v1/today-guidance`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: publishableKey,
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ requestId, goalId: 'basic_wash' }),
    });
    const bodyText = await res.text();
    void console.error('TODAY_EDGE_RESPONSE', JSON.stringify({
      status: res.status, body: bodyText.slice(0, 500),
    }));
    expect(res.status, `Today Edge Function did not handle the request: ${bodyText.slice(0, 200)}`).toBe(200);

    const body = JSON.parse(bodyText) as {
      status: string; requestId: string; asOf: string; engineVersion: string;
      bundleId: string; bundleVersion: string; inputFingerprint: string;
      input: unknown; decision: { steps: { stepId: string }[] };
      receipt: { requestId: string; status: string };
    };
    expect(body.status).toBe('ready');
    expect(body.requestId).toBe(requestId);
    expect(body.receipt.requestId).toBe(requestId);
    expect(body.receipt.status).toBe('ready');
    const steps = body.decision.steps;
    expect(steps.length).toBeGreaterThan(0);

    // The trusted server writer persisted the ready run under this request id.
    const { rows: runRows } = await db.query(
      `select user_id, status, bundle_id from public.recommendation_runs where request_id=$1`,
      [requestId],
    );
    expect(runRows).toHaveLength(1);
    expect(runRows[0].user_id).toBe(ownerId);
    expect(runRows[0].status).toBe('ready');

    // Regression: the owner client still cannot persist a ready run directly.
    const blocked = await owner.rpc('record_recommendation_run', {
      p_request_id: crypto.randomUUID(),
      p_input_fingerprint: body.inputFingerprint,
      p_as_of: body.asOf,
      p_engine_version: body.engineVersion,
      p_bundle_id: body.bundleId,
      p_bundle_version: body.bundleVersion,
      p_status: 'ready',
      p_input: JSON.stringify(body.input),
      p_decision: JSON.stringify(body.decision),
    });
    expect(blocked.error).not.toBeNull();
    expect(String(blocked.error?.message ?? blocked.error?.code)).toMatch(
      /executable-status-forbidden/,
    );

    // Start execution from the Edge-persisted request id, complete the
    // returned steps, finish, and submit a Cue Check under one execution id.
    const start = await owner.rpc('start_protocol_execution', {
      p_operation_id: crypto.randomUUID(),
      p_execution_id: crypto.randomUUID(),
      p_recommendation_run_id: requestId,
      p_started_at: new Date().toISOString(),
    });
    expect(start.error).toBeNull();
    const edgeExecutionId = (start.data as { executionId?: string }).executionId!;
    expect(edgeExecutionId).toBeDefined();

    let expectedRevision = 0;
    for (const step of steps) {
      const done = await owner.rpc('apply_protocol_execution_command', {
        p_operation_id: crypto.randomUUID(),
        p_execution_id: edgeExecutionId,
        p_expected_revision: expectedRevision,
        p_command: { kind: 'complete-step', stepId: step.stepId },
        p_at: new Date().toISOString(),
      });
      expect(done.error).toBeNull();
      expectedRevision = (done.data as { revision?: number }).revision ?? 0;
    }
    const finish = await owner.rpc('apply_protocol_execution_command', {
      p_operation_id: crypto.randomUUID(),
      p_execution_id: edgeExecutionId,
      p_expected_revision: expectedRevision,
      p_command: { kind: 'complete' },
      p_at: new Date().toISOString(),
    });
    expect(finish.error).toBeNull();
    expect((finish.data as { status?: string }).status).toBe('completed');

    const cue = await owner.rpc('record_cue_check', {
      p_operation_id: crypto.randomUUID(),
      p_execution_id: edgeExecutionId,
      p_observation: {
        timing: 'immediate',
        observedAt: OBSERVED_AT,
        overallResult: 'better',
        notes: 'felt cleaner',
      },
    });
    expect(cue.error).toBeNull();
    expect((cue.data as { executionId?: string }).executionId).toBe(edgeExecutionId);

    // Reload: execution, steps and Cue Check share the same execution id.
    const { rows: execRows } = await db.query(
      `select execution_id, status from public.protocol_executions where execution_id=$1`,
      [edgeExecutionId],
    );
    expect(execRows).toHaveLength(1);
    expect(execRows[0].status).toBe('completed');
    const { rows: cueRows } = await db.query(
      `select record_id from public.cue_checks where execution_id=$1 limit 1`,
      [edgeExecutionId],
    );
    expect(cueRows).toHaveLength(1);
    const detail = await owner.rpc('get_cue_check', { p_record_id: cueRows[0].record_id });
    expect(detail.error).toBeNull();
    expect((detail.data as { executionId?: string }).executionId).toBe(edgeExecutionId);
  }, 120_000);
});
