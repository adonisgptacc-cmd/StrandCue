import type { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { asUser, complete, database, USER_A, USER_B } from './harness.ts';
import {
  applyExecutionCommand,
  type ExecutionCommand,
} from '../../packages/domain/src/protocol-execution.ts';

const EXECUTION_ID = '44444444-4444-4444-8444-444444444444';
const RUN_ID = '55555555-5555-4555-8555-555555555555';
// Fixed instants are kept only for the removed-signature probe below (which
// never reaches the clock). Live starts/transitions default to the current
// time because Task 7 bounds caller timestamps to a documented skew window
// around server now(): a frozen 2026-10-13 instant is outside that window.
const LEGACY_AT = '2026-10-13T09:05:00.000Z';

/** Fresh caller timestamp inside the skew window (server now). */
function nowIso(): string {
  return new Date().toISOString();
}

function stepFixture(stepId: string, position: number) {
  return {
    stepId,
    position,
    action: `Test action ${position}`,
    productId: null,
    productVersionId: null,
    toolId: null,
    toolVersionId: null,
    waitSeconds: null,
    rinse: null,
    reasons: ['test reason'],
  };
}

function decisionFixture(requestId: string, statuses = 'ready', stepCount = 2) {
  return {
    status: statuses,
    requestId,
    steps: Array.from({ length: stepCount }, (_, index) =>
      stepFixture(`step-${index + 1}`, index + 1),
    ),
  };
}

async function recordRun(
  db: PGlite,
  overrides: { requestId?: string; decision?: unknown; status?: string } = {},
) {
  const requestId = overrides.requestId ?? RUN_ID;
  const decision = overrides.decision ?? decisionFixture(requestId);
  // SC-001: ready decisions are executable, so the authenticated public RPC
  // no longer persists them. The harness seeds through the dedicated
  // trusted-writer path as strandcue_mutator; the request identity still
  // comes from request.jwt.claim.sub, so rows stay owned by USER_A.
  // SC-002: the trusted path marks rows trusted=true; see seedUntrustedReady
  // for the pre-Task-2 shape (trusted=false).
  await db.exec('set session authorization postgres');
  await db.exec('set session authorization strandcue_mutator');
  try {
    return (
      await db.query<{ result: any }>(
        `select strandcue_private.record_trusted_run($1,$2,$3::timestamptz,$4,$5,$6,$7,$8::jsonb,$9::jsonb) result`,
        [
          requestId,
          'd'.repeat(64),
          '2026-10-13T08:00:00.000Z',
          '1',
          'bundle-synthetic',
          '1',
          overrides.status ?? 'ready',
          JSON.stringify({ requestId, goal: 'basic_wash' }),
          JSON.stringify(decision),
        ],
      )
    ).rows[0].result;
  } finally {
    await asUser(db, USER_A);
  }
}

/**
 * Seeds a ready row shaped exactly like a pre-Task-2 public-path write:
 * status='ready' but trusted=false (the column default; the old public path
 * never sets it). Inserted as postgres, bypassing RLS the way the old
 * permissive RPC did for the owning user.
 */
async function seedUntrustedReady(
  db: PGlite,
  overrides: { requestId?: string; decision?: unknown } = {},
) {
  const requestId = overrides.requestId ?? RUN_ID;
  const decision = overrides.decision ?? decisionFixture(requestId);
  await db.exec('set session authorization postgres');
  try {
    await db.query(
      `insert into public.recommendation_runs(
         user_id, request_id, input_fingerprint, as_of, engine_version,
         bundle_id, bundle_version, status, input, decision)
       values ($1,$2,$3::text,$4::timestamptz,$5,$6,$7,'ready',$8::jsonb,$9::jsonb)`,
      [
        USER_A,
        requestId,
        'd'.repeat(64),
        '2026-10-13T08:00:00.000Z',
        '1',
        'bundle-synthetic',
        '1',
        JSON.stringify({ requestId, goal: 'basic_wash' }),
        JSON.stringify(decision),
      ],
    );
  } finally {
    await asUser(db, USER_A);
  }
}

async function start(
  db: PGlite,
  overrides: {
    operationId?: string;
    executionId?: string;
    runId?: string;
    startedAt?: string;
  } = {},
) {
  // SC-002: the caller supplies only owned-run identity plus bounded
  // operation metadata. There is no decision argument: the snapshot derives
  // solely from the stored trusted decision.
  return (
    await db.query<{ result: any }>(
      `select public.start_protocol_execution($1,$2,$3,$4::timestamptz) result`,
      [
        overrides.operationId ?? crypto.randomUUID(),
        overrides.executionId ?? EXECUTION_ID,
        overrides.runId ?? RUN_ID,
        overrides.startedAt ?? nowIso(),
      ],
    )
  ).rows[0].result;
}

async function transition(
  db: PGlite,
  options: {
    operationId?: string;
    executionId?: string;
    expectedRevision?: number;
    command?: unknown;
    at?: string;
  } = {},
) {
  // SC-003: the transition RPC carries only the bounded command. There is
  // no result snapshot at any layer; the server constructs the execution.
  return (
    await db.query<{ result: any }>(
      `select public.apply_protocol_execution_command($1,$2,$3,$4::jsonb,$5::timestamptz) result`,
      [
        options.operationId ?? crypto.randomUUID(),
        options.executionId ?? EXECUTION_ID,
        options.expectedRevision ?? 0,
        JSON.stringify(options.command ?? { kind: 'pause' }),
        options.at ?? nowIso(),
      ],
    )
  ).rows[0].result;
}

function startedExecution(result: any) {
  return result.execution;
}

// SC-004: deterministic catalogue identities from the reviewed seed
// (20261012184009_basic_wash_catalogue_seed.sql). Both versions are
// lifecycle='active'; neither id is inferred — they are read from the seed.
const SHAMPOO_PRODUCT_ID = '2bc26c97-9e88-552c-9bf0-173dc44e4636';
const SHAMPOO_VERSION_ID = '96759932-6d87-56c2-8165-8f95260447f4';
const SHELF_DAY = { precision: 'day', value: '2026-10-13' };

async function shelfAdd(
  db: PGlite,
  options: {
    userProductId?: string;
    versionId?: string | null;
    manualName?: string | null;
    availability?: string;
  } = {},
) {
  const userProductId = options.userProductId ?? crypto.randomUUID();
  const versionId = options.versionId === undefined ? SHAMPOO_VERSION_ID : options.versionId;
  const added = (
    await db.query<{ result: any }>(
      `select public.shelf_add($1,$2,null,$3,$4,$5,$6,$7,$8::jsonb) result`,
      [
        crypto.randomUUID(),
        userProductId,
        'House Brand',
        options.manualName === undefined ? 'Gentle Shampoo' : options.manualName,
        'shampoo',
        options.availability ?? 'available',
        null,
        JSON.stringify(SHELF_DAY),
      ],
    )
  ).rows[0].result;
  // A catalogue link is only ever made through the confirmed match path:
  // the boundary refuses a version id when a product is added, because an
  // unconfirmed link could back a "verified" substitution.
  if (versionId === null) return { userProductId, receipt: added };
  const receipt = (
    await db.query<{ result: any }>(
      `select public.shelf_match($1,$2,$3,$4,true) result`,
      [crypto.randomUUID(), userProductId, added.revision, versionId],
    )
  ).rows[0].result;
  return { userProductId, receipt };
}

async function shelfArchive(db: PGlite, userProductId: string, expectedRevision: number) {
  return (
    await db.query<{ result: any }>(`select public.shelf_archive($1,$2,$3) result`, [
      crypto.randomUUID(),
      userProductId,
      expectedRevision,
    ])
  ).rows[0].result;
}

/**
 * Canonical form for server-vs-preview parity: everything must match
 * byte-for-byte except the server-owned `updatedAt`, and timestamps are
 * compared as instants (PostgreSQL renders `+00:00` where the client sent
 * `Z` for the same instant).
 */
function normalized(execution: any) {
  const { updatedAt: _serverOwned, ...rest } = execution;
  void _serverOwned;
  return JSON.parse(
    JSON.stringify(rest, (_key, value) =>
      typeof value === 'string' && !Number.isNaN(Date.parse(value)) && /[T]/.test(value)
        ? new Date(value).getTime()
        : value,
    ),
  );
}

async function listExecutionRows(db: PGlite): Promise<any[]> {
  await db.exec('set session authorization postgres');
  const rows = (await db.query('select * from public.protocol_executions')).rows;
  await asUser(db, USER_A);
  return rows;
}

async function listEventRows(db: PGlite): Promise<any[]> {
  await db.exec('set session authorization postgres');
  const rows = (
    await db.query('select * from public.protocol_execution_events order by sequence')
  ).rows;
  await asUser(db, USER_A);
  return rows;
}

async function getActive(db: PGlite) {
  return (await db.query<{ result: any }>('select public.get_active_protocol_execution() result'))
    .rows[0].result;
}

async function listHistory(db: PGlite, limit = 25, cursor: unknown = null) {
  return (
    await db.query<{ result: any }>('select public.list_protocol_executions($1,$2::jsonb) result', [
      limit,
      JSON.stringify(cursor),
    ])
  ).rows[0].result;
}

describe('protocol executions owner-isolated idempotent persistence', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await database();
  }, 60_000);
  beforeEach(async () => {
    await asUser(db, USER_A);
  });
  afterEach(async () => {
    await db.exec('set session authorization postgres');
    await db.exec('truncate public.profiles cascade');
    await db.exec('delete from public.protocol_executions');
    await db.exec('delete from public.protocol_execution_events');
    await db.exec('delete from strandcue_private.protocol_execution_operations');
    await db.exec('delete from public.recommendation_runs');
  });
  afterAll(async () => {
    await db?.close();
  });

  it('starts an execution owned by the authenticated caller', async () => {
    await complete(db);
    await recordRun(db);
    const result = await start(db);
    expect(result).toMatchObject({
      executionId: EXECUTION_ID,
      recommendationRunId: RUN_ID,
      status: 'in_progress',
      revision: 0,
    });
    const rows = await listExecutionRows(db);
    expect(rows).toHaveLength(1);
    expect(rows[0].user_id).toBe(USER_A);
    expect(startedExecution(result)).toMatchObject({
      executionId: EXECUTION_ID,
      status: 'in_progress',
    });
    expect(startedExecution(result).steps).toHaveLength(2);
  });

  it('takes the owner from auth.uid and never from an argument', async () => {
    const signatures = (
      await db.query<{ args: string }>(
        `select pg_get_function_arguments(oid) args from pg_proc
         where proname in ('start_protocol_execution','apply_protocol_execution_command',
           'get_active_protocol_execution','list_protocol_executions')
           and pronamespace = 'public'::regnamespace`,
      )
    ).rows.map(row => row.args);
    expect(signatures).toHaveLength(4);
    for (const signature of signatures) expect(signature).not.toMatch(/owner|user_id/i);
  });

  it('refuses to start against a run owned by another owner without writing rows', async () => {
    await complete(db);
    await asUser(db, USER_B);
    await complete(db, 'user_b');
    const runId = crypto.randomUUID();
    await recordRun(db, { requestId: runId });
    await asUser(db, USER_A);
    await expect(start(db, { runId })).rejects.toThrow(/run-not-owned/i);
    expect(await listExecutionRows(db)).toEqual([]);
    expect(await listEventRows(db)).toEqual([]);
  });

  it('requires a stored ready decision with at least one step', async () => {
    await complete(db);
    // A non-ready stored run refuses even though the caller asks correctly.
    await recordRun(db, { status: 'needs_input', decision: decisionFixture(RUN_ID, 'needs_input') });
    await expect(start(db)).rejects.toThrow(/not-ready-decision/i);
    expect(await listExecutionRows(db)).toEqual([]);
    await db.exec('set session authorization postgres');
    await db.exec('delete from public.recommendation_runs');
    await db.exec('delete from strandcue_private.protocol_execution_operations');
    await asUser(db, USER_A);
    // A stored ready decision with no steps refuses with empty-plan.
    await recordRun(db, { decision: decisionFixture(RUN_ID, 'ready', 0) });
    await expect(start(db)).rejects.toThrow(/empty-plan/i);
    expect(await listExecutionRows(db)).toEqual([]);
  });

  it('exposes no caller-supplied decision on the start RPC', async () => {
    await db.exec('set session authorization postgres');
    const rows = (
      await db.query<{ args: string }>(
        `select pg_get_function_arguments(oid) args from pg_proc
          where proname = 'start_protocol_execution'
            and pronamespace = 'public'::regnamespace`,
      )
    ).rows;
    await asUser(db, USER_A);
    expect(rows).toHaveLength(1);
    expect(rows[0].args).not.toMatch(/decision/i);
    expect(rows[0].args).toMatch(/p_operation_id/);
    expect(rows[0].args).toMatch(/p_execution_id/);
    expect(rows[0].args).toMatch(/p_recommendation_run_id/);
    expect(rows[0].args).toMatch(/p_started_at/);
  });

  it('derives the initial snapshot solely from the stored trusted decision', async () => {
    await complete(db);
    const stored = {
      status: 'ready',
      requestId: RUN_ID,
      steps: [
        { ...stepFixture('stored-step-1', 1), action: 'Stored action one' },
        { ...stepFixture('stored-step-2', 2), action: 'Stored action two' },
      ],
    };
    await recordRun(db, { decision: stored });
    const result = await start(db);
    expect(result.execution.steps.map((step: any) => step.stepId)).toEqual([
      'stored-step-1',
      'stored-step-2',
    ]);
    expect(result.execution.steps[0].planned.action).toBe('Stored action one');
    const rows = await listExecutionRows(db);
    expect(rows[0].decision).toEqual(stored);
  });

  it('refuses a ready run minted outside the trusted path', async () => {
    await complete(db);
    await seedUntrustedReady(db);
    await expect(start(db)).rejects.toThrow(/untrusted-decision/i);
    expect(await listExecutionRows(db)).toEqual([]);
    expect(await listEventRows(db)).toEqual([]);
  });

  it('refuses a missing run without writing rows', async () => {
    await complete(db);
    await expect(start(db, { runId: crypto.randomUUID() })).rejects.toThrow(/run-not-owned/i);
    expect(await listExecutionRows(db)).toEqual([]);
    expect(await listEventRows(db)).toEqual([]);
  });

  it('refuses a start when the owning account is deleted or blocked', async () => {
    await complete(db);
    await recordRun(db);
    await db.exec('set session authorization postgres');
    await db.exec(`update public.profiles set account_status = 'deleting' where user_id = '${USER_A}'`);
    await asUser(db, USER_A);
    await expect(start(db)).rejects.toThrow(/account-not-active/i);
    expect(await listExecutionRows(db)).toEqual([]);
  });
  it('requires a stored decision of object shape', async () => {
    await complete(db);
    await recordRun(db, { decision: { status: 'ready', steps: 'not-an-array' } });
    await expect(start(db)).rejects.toThrow(/malformed-protocol/i);
    expect(await listExecutionRows(db)).toEqual([]);
  });

  it('requires well-formed stored steps', async () => {
    await complete(db);
    const badSteps = [
      { status: 'ready', requestId: RUN_ID, steps: [{ position: 1 }] },
      { status: 'ready', requestId: RUN_ID, steps: [{ stepId: 'step-1', position: 'first' }] },
      { status: 'ready', requestId: RUN_ID, steps: [{ stepId: 'step-1', position: 0 }] },
      { status: 'ready', requestId: RUN_ID, steps: ['step-1'] },
    ];
    for (const decision of badSteps) {
      const runId = crypto.randomUUID();
      await recordRun(db, { requestId: runId, decision: { ...decision, requestId: runId } });
      await expect(start(db, { runId })).rejects.toThrow(/malformed-protocol/i);
      expect((await listExecutionRows(db)).filter(row => row.recommendation_run_id === runId)).toEqual(
        [],
      );
    }
    expect(await listExecutionRows(db)).toEqual([]);
  });

  it('requires an active account to start or transition', async () => {
    await expect(start(db)).rejects.toThrow(/account-not-active/i);
    await complete(db);
    await recordRun(db);
    const result = await start(db);
    expect(result.revision).toBe(0);
    await db.exec('set session authorization postgres');
    await db.exec(`update public.profiles set account_status = 'deleting' where user_id = '${USER_A}'`);
    await asUser(db, USER_A);
    await expect(transition(db)).rejects.toThrow(/account-not-active/i);
    await expect(getActive(db)).rejects.toThrow(/account-not-active/i);
  });

  it('denies anonymous callers on every RPC', async () => {
    await asUser(db, null);
    await expect(start(db)).rejects.toThrow(/authentication|permission denied/i);
    await expect(transition(db)).rejects.toThrow(/authentication|permission denied/i);
    await expect(getActive(db)).rejects.toThrow(/authentication|permission denied/i);
    await expect(listHistory(db)).rejects.toThrow(/authentication|permission denied/i);
  });

  it('hides another owner executions from reads', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    await asUser(db, USER_B);
    await complete(db, 'user_b');
    expect(await getActive(db)).toBeNull();
    expect((await listHistory(db)).items).toEqual([]);
  });

  it('refuses cross-owner transitions without touching rows', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    const before = await listExecutionRows(db);
    await asUser(db, USER_B);
    await complete(db, 'user_b');
    await expect(transition(db)).rejects.toThrow(/execution-not-found|run-not-owned/i);
    await asUser(db, USER_A);
    expect(await listExecutionRows(db)).toEqual(before);
    expect((await listEventRows(db)).map(row => row.sequence)).toEqual([1]);
  });

  it('returns the same result for an identical operation retry without new rows or events', async () => {
    await complete(db);
    await recordRun(db);
    const operationId = crypto.randomUUID();
    // Retries resend the stored timestamp (the dispatcher never re-reads
    // the clock), so both calls share one startedAt exactly like a real
    // retry; only then is the request byte-identical and replayable.
    const startedAt = nowIso();
    const first = await start(db, { operationId, startedAt });
    const second = await start(db, { operationId, startedAt });
    expect(second).toEqual(first);
    expect(await listExecutionRows(db)).toHaveLength(1);
    expect(await listEventRows(db)).toHaveLength(1);
  });

  it('replays an identical transition without duplicating events', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    const operationId = crypto.randomUUID();
    const command = { kind: 'complete-step', stepId: 'step-1' };
    const at = nowIso();
    const first = await transition(db, { operationId, command, at });
    const second = await transition(db, { operationId, command, at });
    expect(second).toEqual(first);
    expect(first).toMatchObject({ revision: 1 });
    expect(first.execution.steps.find((step: any) => step.stepId === 'step-1')).toMatchObject({
      state: 'confirmed',
    });
    expect(await listEventRows(db)).toHaveLength(2);
  });

  it('fails a reused operation id with a different payload', async () => {
    await complete(db);
    await recordRun(db);
    const operationId = crypto.randomUUID();
    await start(db, { operationId });
    // The replay check compares the stored request before any skew logic
    // runs, so a reused id with differing content conflicts even though the
    // differing timestamp below is itself outside the skew window.
    await expect(start(db, { operationId, startedAt: '2026-10-13T10:00:00.000Z' })).rejects.toThrow(
      /operation-conflict/i,
    );
    expect(await listExecutionRows(db)).toHaveLength(1);
  });

  it('rejects a stale expected revision without overwriting', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    await transition(db, { command: { kind: 'complete-step', stepId: 'step-1' } });
    // A still-legal command on the next step with a stale revision must hit the
    // guarded update predicate, not a legality gate.
    await expect(
      transition(db, {
        expectedRevision: 0,
        command: { kind: 'complete-step', stepId: 'step-2' },
      }),
    ).rejects.toThrow(/revision-conflict/i);
    const rows = await listExecutionRows(db);
    expect(rows[0].revision).toBe(1);
    expect(rows[0].execution.steps[0]).toMatchObject({ state: 'confirmed' });
    expect(rows[0].execution.steps[1]).toMatchObject({ state: 'pending' });
  });

  it('enforces status legality for pause, resume, and terminal commands', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    await transition(db);
    await expect(
      transition(db, { expectedRevision: 1, command: { kind: 'pause' } }),
    ).rejects.toThrow(/invalid-status-transition/i);
    const afterResume = await transition(db, {
      expectedRevision: 1,
      command: { kind: 'resume' },
    });
    expect(afterResume).toMatchObject({ revision: 2 });
    await expect(
      transition(db, {
        expectedRevision: 2,
        command: { kind: 'complete' },
      }),
    ).rejects.toThrow(/pending-steps-remain/i);
  });

  it('rejects step commands while paused and every command once terminal', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    await transition(db);
    await expect(
      transition(db, {
        expectedRevision: 1,
        command: { kind: 'complete-step', stepId: 'step-1' },
      }),
    ).rejects.toThrow(/execution-not-active/i);
    await transition(db, {
      expectedRevision: 1,
      command: { kind: 'abandon', reason: 'owner stopped' },
    });
    await expect(
      transition(db, {
        expectedRevision: 2,
        command: { kind: 'pause' },
      }),
    ).rejects.toThrow(/execution-terminal/i);
  });

  it('rejects unknown steps, resolved steps, and unknown commands', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    await expect(
      transition(db, {
        command: { kind: 'complete-step', stepId: 'step-99' },
      }),
    ).rejects.toThrow(/unknown-step/i);
    await transition(db, { command: { kind: 'complete-step', stepId: 'step-1' } });
    await expect(
      transition(db, {
        expectedRevision: 1,
        command: { kind: 'complete-step', stepId: 'step-1' },
      }),
    ).rejects.toThrow(/step-already-resolved/i);
    await expect(
      transition(db, {
        expectedRevision: 1,
        command: { kind: 'celebrate' },
      }),
    ).rejects.toThrow(/unknown-command/i);
  });

  it('appends events in order and forbids direct rewrites', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    await transition(db, {
      command: { kind: 'complete-step', stepId: 'step-1' },
    });
    const events = await listEventRows(db);
    expect(events.map(row => row.sequence)).toEqual([1, 2]);
    expect(events[0]).toMatchObject({ user_id: USER_A, kind: 'started' });
    expect(events[1].command).toMatchObject({ kind: 'complete-step', stepId: 'step-1' });
    await asUser(db, USER_A);
    await expect(db.exec(`update public.protocol_execution_events set kind = 'rewritten'`))
      .rejects.toThrow(/permission denied|row-level security/i);
    await expect(db.exec(`delete from public.protocol_execution_events`)).rejects.toThrow(
      /permission denied|row-level security/i,
    );
    await expect(
      db.exec(
        `insert into public.protocol_executions(user_id, execution_id, recommendation_run_id, decision, execution, revision, status)
         values ('${USER_A}','${crypto.randomUUID()}','${RUN_ID}','{}'::jsonb,'{}'::jsonb,0,'in_progress')`,
      ),
    ).rejects.toThrow(/permission denied|row-level security/i);
  });

  it('keeps stored decision bytes immutable across transitions', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    const before = (await listExecutionRows(db))[0].decision;
    await transition(db, {
      command: { kind: 'complete-step', stepId: 'step-1' },
    });
    const after = (await listExecutionRows(db))[0];
    expect(after.decision).toEqual(before);
    expect(after.decision).toMatchObject({ status: 'ready', requestId: RUN_ID });
    await asUser(db, USER_A);
    await expect(
      db.exec(`update public.protocol_executions set decision = '{}'::jsonb`),
    ).rejects.toThrow(/permission denied|row-level security/i);
    await expect(db.exec(`delete from public.protocol_executions`)).rejects.toThrow(
      /permission denied|row-level security/i,
    );
  });

  it('reads the active execution and lists history newest first', async () => {
    await complete(db);
    await recordRun(db);
    expect(await getActive(db)).toBeNull();
    const started = await start(db);
    expect(await getActive(db)).toMatchObject({ executionId: EXECUTION_ID, revision: 0 });
    const secondExecution = '66666666-6666-4666-8666-666666666666';
    const secondRun = crypto.randomUUID();
    await recordRun(db, { requestId: secondRun, decision: decisionFixture(secondRun) });
    await start(db, { executionId: secondExecution, runId: secondRun });
    const history = await listHistory(db);
    expect(history.items.map((item: any) => item.executionId)).toEqual([
      secondExecution,
      EXECUTION_ID,
    ]);
    expect(history.items[0]).toMatchObject({ status: 'in_progress', revision: 0 });
    expect(started.execution.steps[0].planned).toMatchObject({ stepId: 'step-1', position: 1 });
  });

  it('returns null from read-active once the execution is terminal', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    await transition(db);
    await transition(db, {
      expectedRevision: 1,
      command: { kind: 'abandon', reason: 'owner stopped' },
    });
    expect(await getActive(db)).toBeNull();
    expect((await listHistory(db)).items).toHaveLength(1);
  });

  it('hides executions of a deleting owner from reads', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    await db.exec('set session authorization postgres');
    await db.exec(`update public.profiles set account_status = 'deleting' where user_id = '${USER_A}'`);
    await asUser(db, USER_A);
    await expect(getActive(db)).rejects.toThrow(/account-not-active/i);
    await expect(listHistory(db)).rejects.toThrow(/account-not-active/i);
  });

  it('protects every table with forced row level security', async () => {
    await db.exec('set session authorization postgres');
    const unprotected = await db.query(
      `select relname from pg_class
       where relname in ('protocol_executions','protocol_execution_events','protocol_execution_operations')
         and (not relrowsecurity or not relforcerowsecurity)`,
    );
    expect(unprotected.rows).toEqual([]);
    await asUser(db, USER_A);
  });

  it('grants execution to authenticated but never to anon or PUBLIC', async () => {
    await db.exec('set session authorization postgres');
    const rows = await db.query<{ name: string; grantee: string }>(
      `select p.proname name, coalesce(r.rolname, 'PUBLIC') grantee
       from pg_proc p, aclexplode(p.proacl) x
       left join pg_roles r on r.oid = x.grantee
       where p.proname in ('start_protocol_execution','apply_protocol_execution_command',
         'get_active_protocol_execution','list_protocol_executions')
         and p.pronamespace = 'public'::regnamespace
         and x.privilege_type = 'EXECUTE'`,
    );
    const byFunction = new Map<string, string[]>();
    for (const row of rows.rows) {
      byFunction.set(row.name, [...(byFunction.get(row.name) ?? []), row.grantee]);
    }
    expect([...byFunction.keys()].sort()).toEqual([
      'apply_protocol_execution_command',
      'get_active_protocol_execution',
      'list_protocol_executions',
      'start_protocol_execution',
    ]);
    for (const grantees of byFunction.values()) {
      expect(grantees).toContain('authenticated');
      expect(grantees).not.toContain('anon');
      expect(grantees).not.toContain('PUBLIC');
    }
    await asUser(db, USER_A);
  });

  it('keeps service-role maintenance narrow and owner-confined', async () => {
    await db.exec('set session authorization postgres');
    const policies = await db.query<{ policyname: string; roles: string[]; qual: string; with_check: string }>(
      `select policyname, roles, qual, with_check from pg_policies
       where (schemaname = 'public'
         and tablename in ('protocol_executions','protocol_execution_events'))
         or (schemaname = 'strandcue_private' and tablename = 'protocol_execution_operations')`,
    );
    expect(policies.rows.length).toBeGreaterThan(0);
    for (const policy of policies.rows) {
      for (const role of policy.roles) {
        expect(['authenticated', 'strandcue_mutator']).toContain(role);
      }
      expect(policy.roles).not.toContain('service_role');
      expect(policy.roles).not.toContain('anon');
      expect(policy.roles).not.toContain('PUBLIC');
      const confinement = `${policy.qual ?? ''} ${policy.with_check ?? ''}`;
      expect(confinement).toMatch(/request_uid/);
    }
    const grants = await db.query<{ table: string; grantee: string; privilege: string }>(
      `select table_schema || '.' || table_name "table", grantee, privilege_type privilege
       from information_schema.role_table_grants
       where table_schema = 'public'
         and table_name in ('protocol_executions','protocol_execution_events')
         and grantee in ('authenticated','anon','PUBLIC','service_role')`,
    );
    for (const grant of grants.rows) {
      expect(grant.grantee).toBe('authenticated');
      expect(grant.privilege).toBe('SELECT');
    }
    expect(grants.rows.length).toBeGreaterThan(0);
    await asUser(db, USER_A);
  });

  it('exposes no result snapshot on the transition RPC (SC-003 closed)', async () => {
    await db.exec('set session authorization postgres');
    const rows = (
      await db.query<{ name: string; args: string }>(
        `select p.proname name, pg_get_function_arguments(p.oid) args from pg_proc p
          where p.proname in ('apply_protocol_execution_command','apply_execution_command')`,
      )
    ).rows;
    await asUser(db, USER_A);
    const signatures = rows.map(row => `${row.name}(${row.args})`);
    expect(signatures).toHaveLength(2);
    for (const signature of signatures) {
      expect(signature).not.toMatch(/p_result/i);
    }
    expect(signatures).toContainEqual(
      expect.stringMatching(/^apply_protocol_execution_command\(.*p_operation_id.*p_execution_id.*p_expected_revision.*p_command.*p_at.*\)$/),
    );
    // The old 6-argument result-carrying forms are gone at both layers.
    await expect(
      db.query('select public.apply_protocol_execution_command($1,$2,$3,$4::jsonb,$5::timestamptz,$6::jsonb)',
        [crypto.randomUUID(), EXECUTION_ID, 0, '{}', LEGACY_AT, '{}']),
    ).rejects.toThrow(/does not exist|no function/i);
  });

  it('constructs the next snapshot on the server with server-owned updatedAt', async () => {
    await complete(db);
    await recordRun(db);
    const started = await start(db);
    const at = nowIso();
    const receipt = await transition(db, { at, command: { kind: 'pause' } });
    expect(receipt).toMatchObject({ status: 'paused', revision: 1 });
    expect(receipt.execution.steps).toEqual(started.execution.steps);
    expect(Object.keys(receipt.execution).sort()).toEqual(
      ['closeReason', 'executionId', 'finishedAt', 'recommendationRunId', 'startedAt', 'status', 'steps', 'updatedAt'],
    );
    // updatedAt is server-owned: the caller-sent `at` is never copied there.
    expect(receipt.execution.updatedAt).not.toBe(at);
    expect(Number.isNaN(Date.parse(receipt.execution.updatedAt))).toBe(false);
    const rows = await listExecutionRows(db);
    expect(rows[0].execution).toEqual(receipt.execution);
    expect(new Date(receipt.updatedAt).getTime()).toBe(
      new Date(rows[0].updated_at).getTime(),
    );
  });

  it('matches the domain preview for every legal state x command pair', async () => {
    await complete(db);
    await recordRun(db);
    // SC-004: substitute-step is intentionally absent from byte-parity. The
    // server verifies the named shelf item against the owner shelf and
    // constructs a verified replacement (shelf + product + version ids plus
    // recorded availability) that the offline domain preview cannot know, so
    // preview and receipt necessarily differ there. Substitution is covered
    // by the dedicated verification tests below instead.
    const legal: { command: unknown }[] = [
      { command: { kind: 'complete-step', stepId: 'step-1' } },
      { command: { kind: 'skip-step', stepId: 'step-1', reason: 'owner skipped' } },
      { command: { kind: 'modify-step', stepId: 'step-1', reason: 'owner changed', detail: 'less water' } },
      { command: { kind: 'pause' } },
      { command: { kind: 'abandon', reason: 'owner stopped' } },
    ];
    for (const { command } of legal) {
      const executionId = crypto.randomUUID();
      const at = nowIso();
      const started = await start(db, { executionId, startedAt: at });
      const preview = applyExecutionCommand(started.execution, command as ExecutionCommand, { at });
      const receipt = await transition(db, { executionId, command, at });
      expect(normalized(receipt.execution)).toEqual(normalized(preview));
      expect(receipt).toMatchObject({ status: preview.status, revision: 1 });
      await db.exec('set session authorization postgres');
      await db.exec('delete from public.protocol_execution_events');
      await db.exec('delete from public.protocol_executions');
      await db.exec('delete from strandcue_private.protocol_execution_operations');
      await asUser(db, USER_A);
    }
  });

  it('matches the domain preview across multi-step and paused sequences', async () => {
    await complete(db);
    await recordRun(db);
    const executionId = crypto.randomUUID();
    let expected = (await start(db, { executionId })).execution;
    let revision = 0;
    const sequence: unknown[] = [
      { kind: 'complete-step', stepId: 'step-1' },
      { kind: 'pause' },
      { kind: 'resume' },
      { kind: 'skip-step', stepId: 'step-2', reason: 'owner skipped' },
      { kind: 'complete' },
    ];
    for (const command of sequence) {
      const at = nowIso();
      expected = applyExecutionCommand(expected, command as ExecutionCommand, { at });
      const receipt = await transition(db, { executionId, expectedRevision: revision, command, at });
      revision += 1;
      expect(normalized(receipt.execution)).toEqual(normalized(expected));
      expect(receipt).toMatchObject({ status: expected.status, revision });
    }
    const events = await listEventRows(db);
    expect(events.map(row => row.sequence)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('agrees with the domain on illegal state x command pairs (both fail closed)', async () => {
    await complete(db);
    await recordRun(db);
    const executionId = crypto.randomUUID();
    const started = (await start(db, { executionId })).execution;
    const paused = applyExecutionCommand(started, { kind: 'pause' }, { at: nowIso() });
    const cases: { base: unknown; command: unknown; pattern: RegExp }[] = [
      { base: started, command: { kind: 'resume' }, pattern: /invalid-status-transition/i },
      { base: started, command: { kind: 'complete' }, pattern: /pending-steps-remain/i },
      { base: paused, command: { kind: 'pause' }, pattern: /invalid-status-transition/i },
      { base: paused, command: { kind: 'complete-step', stepId: 'step-1' }, pattern: /execution-not-active/i },
      { base: paused, command: { kind: 'complete' }, pattern: /invalid-status-transition/i },
    ];
    for (const { base, command, pattern } of cases) {
      expect(() => applyExecutionCommand(base as any, command as ExecutionCommand, { at: nowIso() })).toThrow();
      const id = crypto.randomUUID();
      // Each execution needs its own run: a run starts at most once.
      const runId = crypto.randomUUID();
      await recordRun(db, { requestId: runId });
      let revision = 0;
      let status = (await start(db, { executionId: id, runId })).status;
      if ((base as any).status === 'paused') {
        const pausedReceipt = await transition(db, { executionId: id, command: { kind: 'pause' } });
        status = pausedReceipt.status;
        revision = 1;
      }
      expect(status).toBe((base as any).status);
      await expect(
        transition(db, { executionId: id, expectedRevision: revision, command }),
      ).rejects.toThrow(pattern);
      await db.exec('set session authorization postgres');
      await db.exec(`delete from public.protocol_execution_events where execution_id = '${id}'`);
      await db.exec(`delete from public.protocol_executions where execution_id = '${id}'`);
      await db.exec('delete from strandcue_private.protocol_execution_operations');
      await asUser(db, USER_A);
    }
  });

  it('rejects unknown top-level command keys with invalid-command', async () => {
    await complete(db);
    await recordRun(db);
    const started = await start(db);
    const smuggled = {
      kind: 'pause',
      result: { ...started.execution, status: 'paused', forgedKey: 'attacker-controlled' },
    };
    const malformed: [unknown, RegExp][] = [
      [smuggled, /invalid-command/i],
      [{ kind: 'pause', extra: true }, /invalid-command/i],
      [{ kind: 'pause', stepId: 'step-1' }, /invalid-command/i],
      [{ kind: 'complete-step' }, /invalid-command/i],
      [{ kind: 'complete-step', stepId: 'step-1', reason: 'not allowed here' }, /invalid-command/i],
      [{ kind: 'skip-step', stepId: 'step-1' }, /invalid-command/i],
      [{ kind: 'substitute-step', stepId: 'step-1', reason: 'x' }, /invalid-command/i],
      [{ kind: 'modify-step', stepId: 'step-1', reason: 'x' }, /invalid-command/i],
      [{ kind: 'abandon' }, /invalid-command/i],
      [{ kind: 'complete', reason: 'x' }, /invalid-command/i],
      ['"pause"', /invalid-command/i],
      // No kind at all is outside the transition allowlist.
      [{ stepId: 'step-1' }, /unknown-command/i],
    ];
    for (const [command, pattern] of malformed) {
      await expect(transition(db, { command })).rejects.toThrow(pattern);
    }
    const rows = await listExecutionRows(db);
    expect(rows[0].revision).toBe(0);
    expect(rows[0].execution).toEqual(started.execution);
    expect(await listEventRows(db)).toHaveLength(1);
  });

  it('rejects oversize deviation text with text-too-large at the 2 KiB boundary', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    const over = 'r'.repeat(2049);
    await expect(
      transition(db, { command: { kind: 'skip-step', stepId: 'step-1', reason: over } }),
    ).rejects.toThrow(/text-too-large/i);
    await expect(
      transition(db, {
        command: { kind: 'modify-step', stepId: 'step-1', reason: 'owner changed', detail: over },
      }),
    ).rejects.toThrow(/text-too-large/i);
    const boundary = 'r'.repeat(2048);
    const receipt = await transition(db, {
      command: { kind: 'skip-step', stepId: 'step-1', reason: boundary },
    });
    expect(receipt).toMatchObject({ revision: 1 });
    expect(
      receipt.execution.steps.find((step: any) => step.stepId === 'step-1').deviation,
    ).toEqual({ kind: 'skip', reason: boundary });
  });

  it('rejects malformed substitute replacements without touching rows', async () => {
    await complete(db);
    await recordRun(db);
    const started = await start(db);
    const { userProductId } = await shelfAdd(db);
    const base = { kind: 'substitute-step', stepId: 'step-1', reason: 'owner swapped' };
    // The old free-form shape (self-asserted `owned: true` over arbitrary
    // product ids) is a shape migration, not a silent reinterpret: every
    // variant fails with invalid-command, including `owned: false` (which
    // used to raise unowned-substitution under the old contract).
    const malformed: unknown[] = [
      { ...base, replacement: { productId: 'p', productVersionId: 'v', owned: true } },
      { ...base, replacement: { productId: 'p', productVersionId: 'v', owned: false } },
      { ...base, replacement: { productId: 'p', productVersionId: 'v' } },
      { ...base, replacement: { productId: 'p', productVersionId: 'v', owned: true, extra: 1 } },
      { ...base, replacement: { shelfItemId: userProductId, owned: true } },
      { ...base, replacement: {} },
      { ...base, replacement: { shelfItemId: 'not-a-uuid' } },
      { ...base, replacement: { shelfItemId: '' } },
      { ...base, replacement: { shelfItemId: null } },
      { ...base, replacement: 'prod-owned' },
      { ...base, reason: '   ' },
      { ...base, reason: 'owner swapped', detail: 'not allowed here' },
    ];
    for (const command of malformed) {
      await expect(transition(db, { command })).rejects.toThrow(/invalid-command/i);
    }
    const rows = await listExecutionRows(db);
    expect(rows[0].revision).toBe(0);
    expect(rows[0].execution).toEqual(started.execution);
    expect(await listEventRows(db)).toHaveLength(1);
  });

  it('keeps owner, run, and protocol identities from the stored row', async () => {
    await complete(db);
    await recordRun(db);
    const startedAt = nowIso();
    const started = await start(db, { startedAt });
    const { userProductId } = await shelfAdd(db);
    const receipt = await transition(db, {
      command: {
        kind: 'substitute-step',
        stepId: 'step-1',
        reason: 'owner swapped',
        replacement: { shelfItemId: userProductId },
      },
    });
    expect(receipt.execution).toMatchObject({
      executionId: EXECUTION_ID,
      recommendationRunId: RUN_ID,
    });
    // startedAt renders in the session zone; compare as an instant.
    expect(new Date(receipt.execution.startedAt).getTime()).toBe(new Date(startedAt).getTime());
    expect(receipt.execution.steps[0].planned).toEqual(started.execution.steps[0].planned);
    expect(receipt.execution.steps[0]).toMatchObject({
      state: 'substituted',
      deviation: {
        kind: 'substitute',
        reason: 'owner swapped',
        replacement: {
          shelfItemId: userProductId,
          productId: SHAMPOO_PRODUCT_ID,
          productVersionId: SHAMPOO_VERSION_ID,
          availability: 'available',
          owned: true,
        },
      },
    });
    expect(receipt.execution.steps[1]).toEqual(started.execution.steps[1]);
  });

  it('stores the bounded command (never a snapshot) in the event row', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    const command = { kind: 'modify-step', stepId: 'step-1', reason: 'owner changed', detail: 'less water' };
    await transition(db, { command });
    const events = await listEventRows(db);
    expect(events).toHaveLength(2);
    expect(events[1].command).toEqual(command);
    expect(events[1]).toMatchObject({ kind: 'command', revision: 1 });
  });

  it('replays an identical bounded command but conflicts on a differing one', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    const operationId = crypto.randomUUID();
    const command = { kind: 'pause' };
    const at = nowIso();
    const first = await transition(db, { operationId, command, at });
    const second = await transition(db, { operationId, command, at });
    expect(second).toEqual(first);
    expect(await listEventRows(db)).toHaveLength(2);
    await expect(
      transition(db, { operationId, command: { kind: 'resume' } }),
    ).rejects.toThrow(/operation-conflict/i);
    expect(await listEventRows(db)).toHaveLength(2);
  });

  it('rejects empty deviation text and empty step ids', async () => {
    await complete(db);
    await recordRun(db);
    const started = await start(db);
    await expect(
      transition(db, { command: { kind: 'skip-step', stepId: 'step-1', reason: '' } }),
    ).rejects.toThrow(/invalid-command/i);
    await expect(
      transition(db, { command: { kind: 'complete-step', stepId: '' } }),
    ).rejects.toThrow(/invalid-command/i);
    await expect(
      transition(db, { command: { kind: 'abandon', reason: '' } }),
    ).rejects.toThrow(/invalid-command/i);
    expect((await listExecutionRows(db))[0].execution).toEqual(started.execution);
  });

  it('limits mutator table grants to the writes the core performs', async () => {
    await db.exec('set session authorization postgres');
    const privileges = async (schema: string, table: string) =>
      (
        await db.query<{ privilege_type: string }>(
          `select privilege_type from information_schema.role_table_grants
           where grantee = 'strandcue_mutator' and table_schema = $1 and table_name = $2
           order by 1`,
          [schema, table],
        )
      ).rows.map(row => row.privilege_type);
    expect(await privileges('public', 'protocol_executions')).toEqual([
      'INSERT',
      'SELECT',
      'UPDATE',
    ]);
    expect(await privileges('public', 'protocol_execution_events')).toEqual(['INSERT', 'SELECT']);
    expect(await privileges('strandcue_private', 'protocol_execution_operations')).toEqual([
      'INSERT',
      'SELECT',
    ]);
    const commands = await db.query<{ tablename: string; cmd: string }>(
      `select tablename, cmd from pg_policies where schemaname = 'public'
       and tablename in ('protocol_executions','protocol_execution_events')`,
    );
    const byTable = new Map<string, string[]>();
    for (const row of commands.rows) {
      byTable.set(row.tablename, [...(byTable.get(row.tablename) ?? []), row.cmd]);
    }
    expect(byTable.get('protocol_executions')).not.toContain('ALL');
    expect(byTable.get('protocol_executions')).not.toContain('DELETE');
    expect(byTable.get('protocol_execution_events')).not.toContain('UPDATE');
    expect(byTable.get('protocol_execution_events')).not.toContain('DELETE');
    expect(byTable.get('protocol_execution_events')).not.toContain('ALL');
    await asUser(db, USER_A);
  });

  it('refuses decision rewrites at the database while allowing legitimate updates', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    await db.exec('set session authorization postgres');
    await expect(
      db.query(`update public.protocol_executions set decision = '{}'::jsonb`),
    ).rejects.toThrow(/decision-immutable/i);
    await db.query(`update public.protocol_executions set status = 'paused'`);
    const rows = (
      await db.query<{ status: string; decision: any }>(
        'select status, decision from public.protocol_executions',
      )
    ).rows;
    expect(rows[0].status).toBe('paused');
    expect(rows[0].decision).toMatchObject({ status: 'ready' });
    await asUser(db, USER_A);
  });

  it('guards the revision predicate inside the transition update', async () => {
    const sql = await readFile(
      'supabase/migrations/20261014194531_protocol_transition_server_constructed.sql',
      'utf8',
    );
    expect(sql).toMatch(/and revision = p_expected_revision/);
  });

  it('pages history through cursors to a terminal null', async () => {
    await complete(db);
    const ids = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    for (const executionId of ids) {
      const runId = crypto.randomUUID();
      await recordRun(db, { requestId: runId });
      await start(db, { executionId, runId });
    }
    const first = await listHistory(db, 2);
    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).not.toBeNull();
    const second = await listHistory(db, 2, first.nextCursor);
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    const seen = [...first.items, ...second.items]
      .map((item: any) => item.executionId)
      .sort();
    expect(seen).toEqual([...ids].sort());
  });

  it('states run-ownership verification as before any execution write', async () => {
    const sql = await readFile(
      'supabase/migrations/20261013175703_protocol_executions.sql',
      'utf8',
    );
    expect(sql).toMatch(/any execution write/);
    expect(sql).not.toMatch(/row is touched/);
  });

  it('verifies substitutions against the owner shelf inside the definer core', async () => {
    // SC-004: the Task-4 core carried the replacement through unverified and
    // its migration header defers supply verification to this task. The new
    // migration resolves that deferral: the ownership lookup (with an owner
    // predicate, re-checked inside the definer) plus the three stable
    // rejection codes must all be present, and the migration must add no new
    // grants — the core reuses the existing mutator SELECT grants.
    // Pinned to the Task-6 file by name (not "latest"): Task 7 appends a
    // later bounds/integrity migration, so "latest" no longer names this one.
    const sql = await readFile(
      'supabase/migrations/20261014203908_protocol_substitute_shelf_verified.sql',
      'utf8',
    );
    expect(sql).toMatch(/from public\.user_products\s+where id = \S+ and owner = /i);
    expect(sql).toMatch(/from public\.product_versions\s+where id = /i);
    expect(sql).toMatch(/unknown-shelf-item/);
    expect(sql).toMatch(/archived-shelf-item/);
    expect(sql).toMatch(/unknown-product-version/);
    const code = sql
      .split('\n')
      .filter(line => !line.trimStart().startsWith('--'))
      .join('\n');
    expect(code).not.toMatch(/grant\s+(select|insert|update|delete|execute|all)\b/i);
    expect(code).not.toMatch(/revoke\s+all\s+on/i);
  });

  it('grants the definer core no new table access for shelf verification', async () => {
    await db.exec('set session authorization postgres');
    try {
      const privileges = async (table: string) =>
        (
          await db.query<{ privilege_type: string }>(
            `select privilege_type from information_schema.role_table_grants
             where grantee = 'strandcue_mutator' and table_schema = 'public' and table_name = $1
             order by 1`,
            [table],
          )
        ).rows.map(row => row.privilege_type);
      // Pre-existing grants only: SELECT (+INSERT for the shelf RPC path) on
      // the shelf table, SELECT-only on the catalogue versions table.
      expect(await privileges('user_products')).toEqual(['INSERT', 'SELECT']);
      expect(await privileges('product_versions')).toEqual(['SELECT']);
    } finally {
      await asUser(db, USER_A);
    }
  });

  it('persists verified shelf and version ids for an owned available item', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    const { userProductId } = await shelfAdd(db);
    const receipt = await transition(db, {
      command: {
        kind: 'substitute-step',
        stepId: 'step-1',
        reason: 'owner swapped',
        replacement: { shelfItemId: userProductId },
      },
    });
    expect(receipt).toMatchObject({ revision: 1 });
    expect(receipt.execution.steps[0]).toMatchObject({
      state: 'substituted',
      deviation: {
        kind: 'substitute',
        reason: 'owner swapped',
        replacement: {
          shelfItemId: userProductId,
          productId: SHAMPOO_PRODUCT_ID,
          productVersionId: SHAMPOO_VERSION_ID,
          availability: 'available',
          // `owned: true` in a stored deviation is now verified proof from
          // the owner-shelf lookup, not a carried-through caller claim.
          owned: true,
        },
      },
    });
    const events = await listEventRows(db);
    expect(events).toHaveLength(2);
    expect(events[1].command).toMatchObject({ replacement: { shelfItemId: userProductId } });
  });

  it('allows an out_of_stock item while recording its availability', async () => {
    // Ruling: out_of_stock is still owned, so it substitutes with the
    // availability recorded in the deviation. Archived (gone) fails below.
    //
    // The write path no longer records the legacy state: the writable
    // states are available | low | empty | archived. The row below is a
    // legacy row, written the way the rows written before that contract
    // still carry it, and the substitution path still reads it.
    await complete(db);
    await recordRun(db);
    await start(db);
    const userProductId = crypto.randomUUID();
    await db.exec('set session authorization postgres');
    await db.query(
      `insert into public.user_products(id, owner, version_id, manual_name, availability, matched, matched_at, match_confirmed, revision)
       values ($1, $2, $3, 'Gentle Shampoo', 'out_of_stock', true, now(), true, 0)`,
      [userProductId, USER_A, SHAMPOO_VERSION_ID],
    );
    await asUser(db, USER_A);
    const receipt = await transition(db, {
      command: {
        kind: 'substitute-step',
        stepId: 'step-1',
        reason: 'owner swapped',
        replacement: { shelfItemId: userProductId },
      },
    });
    expect(receipt).toMatchObject({ revision: 1 });
    expect(receipt.execution.steps[0].deviation).toMatchObject({
      replacement: { shelfItemId: userProductId, availability: 'out_of_stock', owned: true },
    });
  });

  it('fails closed on an unknown shelf item without touching rows', async () => {
    await complete(db);
    await recordRun(db);
    const started = await start(db);
    await expect(
      transition(db, {
        command: {
          kind: 'substitute-step',
          stepId: 'step-1',
          reason: 'owner swapped',
          replacement: { shelfItemId: crypto.randomUUID() },
        },
      }),
    ).rejects.toThrow(/unknown-shelf-item/i);
    const rows = await listExecutionRows(db);
    expect(rows[0].revision).toBe(0);
    expect(rows[0].execution).toEqual(started.execution);
    expect(await listEventRows(db)).toHaveLength(1);
  });

  it('fails closed on another owner shelf item with the unknown code (no enumeration)', async () => {
    await complete(db);
    await recordRun(db);
    const started = await start(db);
    await asUser(db, USER_B);
    await complete(db, 'user_b');
    const { userProductId: foreignItem } = await shelfAdd(db);
    await asUser(db, USER_A);
    // Same stable code as a nonexistent id: the failure reveals nothing
    // about whether the item exists under another owner.
    await expect(
      transition(db, {
        command: {
          kind: 'substitute-step',
          stepId: 'step-1',
          reason: 'owner swapped',
          replacement: { shelfItemId: foreignItem },
        },
      }),
    ).rejects.toThrow(/unknown-shelf-item/i);
    const rows = await listExecutionRows(db);
    expect(rows[0].revision).toBe(0);
    expect(rows[0].execution).toEqual(started.execution);
    expect(await listEventRows(db)).toHaveLength(1);
  });

  it('fails closed on an archived shelf item without touching rows', async () => {
    await complete(db);
    await recordRun(db);
    const started = await start(db);
    const added = await shelfAdd(db);
    await shelfArchive(db, added.userProductId, added.receipt.revision);
    await expect(
      transition(db, {
        command: {
          kind: 'substitute-step',
          stepId: 'step-1',
          reason: 'owner swapped',
          replacement: { shelfItemId: added.userProductId },
        },
      }),
    ).rejects.toThrow(/archived-shelf-item/i);
    const rows = await listExecutionRows(db);
    expect(rows[0].revision).toBe(0);
    expect(rows[0].execution).toEqual(started.execution);
    expect(await listEventRows(db)).toHaveLength(1);
  });

  it('fails closed on a shelf item with no catalogue version', async () => {
    await complete(db);
    await recordRun(db);
    const started = await start(db);
    const { userProductId } = await shelfAdd(db, { versionId: null, manualName: 'Handwritten balm' });
    await expect(
      transition(db, {
        command: {
          kind: 'substitute-step',
          stepId: 'step-1',
          reason: 'owner swapped',
          replacement: { shelfItemId: userProductId },
        },
      }),
    ).rejects.toThrow(/unknown-product-version/i);
    const rows = await listExecutionRows(db);
    expect(rows[0].revision).toBe(0);
    expect(rows[0].execution).toEqual(started.execution);
    expect(await listEventRows(db)).toHaveLength(1);
  });

  it('fails closed when the referenced version row is gone', async () => {
    await complete(db);
    await recordRun(db);
    const started = await start(db);
    // RESTRICT normally makes this unreachable (a referenced version cannot
    // be removed), so the row is planted with FK triggers disabled as
    // postgres, then triggers are re-enabled in a finally: the core must
    // still fail closed on the missing version.
    const userProductId = crypto.randomUUID();
    const ghostVersion = crypto.randomUUID();
    await db.exec('set session authorization postgres');
    try {
      await db.exec('alter table public.user_products disable trigger all');
      await db.query(
        `insert into public.user_products(id, owner, version_id, manual_name, availability, revision)
         values ($1, $2, $3, 'Ghost linked', 'available', 0)`,
        [userProductId, USER_A, ghostVersion],
      );
    } finally {
      await db.exec('alter table public.user_products enable trigger all');
      await asUser(db, USER_A);
    }
    await expect(
      transition(db, {
        command: {
          kind: 'substitute-step',
          stepId: 'step-1',
          reason: 'owner swapped',
          replacement: { shelfItemId: userProductId },
        },
      }),
    ).rejects.toThrow(/unknown-product-version/i);
    const rows = await listExecutionRows(db);
    expect(rows[0].revision).toBe(0);
    expect(rows[0].execution).toEqual(started.execution);
    expect(await listEventRows(db)).toHaveLength(1);
  });

  // ---- Task 7 (DB-002): the operation reservation lock ----
  //
  // Both cores reserve (user_id, operation_id) with a transaction-scoped
  // advisory lock BEFORE the replay SELECT, so a concurrent retry of the
  // same operation blocks until the winner commits and then replays the
  // committed receipt instead of colliding on the operations primary key
  // with a raw 23505. PGlite runs a single backend, so two sessions cannot
  // block against each other here; these tests prove the lock is actually
  // held (RED without the reservation) and that concurrent same-op callers
  // converge on one receipt and one row/event set.

  it('holds a transaction-scoped reservation lock for the operation during start', async () => {
    await complete(db);
    await recordRun(db);
    const operationId = crypto.randomUUID();
    await asUser(db, USER_A);
    await db.exec('BEGIN');
    try {
      await start(db, { operationId });
      // Same backend, so the role switch below changes nothing about which
      // locks are visible: pg_locks is backend-scoped, not role-scoped.
      await db.exec('set session authorization postgres');
      const locks = (
        await db.query<{ classid: number; objid: string }>(
          `select classid::integer classid, objid::bigint::text objid from pg_locks
           where locktype = 'advisory' and pid = pg_backend_pid()`,
        )
      ).rows;
      const expectedClass = (
        await db.query<{ k: number }>(`select hashtext('protocol-execution-op') k`)
      ).rows[0].k;
      const expectedObj = (
        await db.query<{ k: number }>(`select hashtext($1) k`, [`${USER_A}:${operationId}`])
      ).rows[0].k;
      const unsigned = (n: number) => (n >>> 0).toString();
      expect(
        locks.filter(
          row => row.classid === expectedClass && row.objid === unsigned(expectedObj),
        ),
      ).toHaveLength(1);
    } finally {
      await db.exec('ROLLBACK');
      await asUser(db, USER_A);
    }
  });

  it('holds a transaction-scoped reservation lock for the operation during transition', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    const operationId = crypto.randomUUID();
    await asUser(db, USER_A);
    await db.exec('BEGIN');
    try {
      await transition(db, { operationId, command: { kind: 'pause' } });
      await db.exec('set session authorization postgres');
      const locks = (
        await db.query<{ classid: number; objid: string }>(
          `select classid::integer classid, objid::bigint::text objid from pg_locks
           where locktype = 'advisory' and pid = pg_backend_pid()`,
        )
      ).rows;
      const expectedClass = (
        await db.query<{ k: number }>(`select hashtext('protocol-execution-op') k`)
      ).rows[0].k;
      const expectedObj = (
        await db.query<{ k: number }>(`select hashtext($1) k`, [`${USER_A}:${operationId}`])
      ).rows[0].k;
      const unsigned = (n: number) => (n >>> 0).toString();
      expect(
        locks.filter(
          row => row.classid === expectedClass && row.objid === unsigned(expectedObj),
        ),
      ).toHaveLength(1);
    } finally {
      await db.exec('ROLLBACK');
      await asUser(db, USER_A);
    }
  });

  it('replays a concurrently retried start to both callers with one execution row', async () => {
    await complete(db);
    await recordRun(db);
    const operationId = crypto.randomUUID();
    // Two in-flight callers sharing one operation id AND the one stored
    // timestamp (retries never re-read the clock). PGlite serializes the
    // two RPCs on its single backend; on real Postgres the reservation lock
    // makes the loser wait for the winner's commit and then replay it. In
    // both cases both callers must see the winner's receipt and exactly one
    // execution row plus its single started event.
    const startedAt = nowIso();
    const [first, second] = await Promise.all([
      start(db, { operationId, startedAt }),
      start(db, { operationId, startedAt }),
    ]);
    expect(second).toEqual(first);
    expect(await listExecutionRows(db)).toHaveLength(1);
    expect(await listEventRows(db)).toHaveLength(1);
  });

  it('replays a concurrently retried transition to both callers with one event', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    const operationId = crypto.randomUUID();
    const command = { kind: 'pause' };
    const at = nowIso();
    const [first, second] = await Promise.all([
      transition(db, { operationId, command, at }),
      transition(db, { operationId, command, at }),
    ]);
    expect(second).toEqual(first);
    expect(first).toMatchObject({ revision: 1 });
    expect(await listEventRows(db)).toHaveLength(2);
  });

  // ---- Task 7 (DB-004): caller timestamps inside a documented skew window ----
  //
  // p_started_at / p_at are claimed event times. They must sit inside
  // +5 minutes / -24 hours around server now() (see the migration header
  // for the rationale). Server receipt times (events.recorded_at,
  // operations.created_at, executions.created_at/updated_at) stay
  // server-owned. The skew check sits after the idempotent replay
  // early-return, so retrying a previously accepted operation still replays
  // even after its timestamp has aged out of the window.

  it('rejects a start far outside the skew window without writing rows', async () => {
    await complete(db);
    await recordRun(db);
    await expect(
      start(db, { startedAt: '2099-06-01T00:00:00.000Z' }),
    ).rejects.toThrow(/timestamp-out-of-range/i);
    await expect(
      start(db, {
        executionId: crypto.randomUUID(),
        startedAt: '1999-06-01T00:00:00.000Z',
      }),
    ).rejects.toThrow(/timestamp-out-of-range/i);
    expect(await listExecutionRows(db)).toEqual([]);
    expect(await listEventRows(db)).toEqual([]);
  });

  it('rejects a transition far outside the skew window without touching rows', async () => {
    await complete(db);
    await recordRun(db);
    const started = await start(db);
    await expect(
      transition(db, { command: { kind: 'pause' }, at: '2099-06-01T00:00:00.000Z' }),
    ).rejects.toThrow(/timestamp-out-of-range/i);
    await expect(
      transition(db, { command: { kind: 'pause' }, at: '1999-06-01T00:00:00.000Z' }),
    ).rejects.toThrow(/timestamp-out-of-range/i);
    const rows = await listExecutionRows(db);
    expect(rows[0].revision).toBe(0);
    expect(rows[0].execution).toEqual(started.execution);
    expect(await listEventRows(db)).toHaveLength(1);
  });

  it('accepts timestamps at the skew boundary and rejects just past it', async () => {
    await complete(db);
    const minutes = (n: number) => new Date(Date.now() + n * 60_000).toISOString();
    const hours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();
    // Each accepted start needs a fresh owned run (FK) and execution id.
    const freshStart = async (startedAt: string) => {
      const runId = crypto.randomUUID();
      await recordRun(db, { requestId: runId, decision: decisionFixture(runId) });
      return start(db, { executionId: crypto.randomUUID(), runId, startedAt });
    };
    await freshStart(minutes(4));
    await freshStart(hours(-23));
    await expect(freshStart(minutes(10))).rejects.toThrow(/timestamp-out-of-range/i);
    await expect(freshStart(hours(-25))).rejects.toThrow(/timestamp-out-of-range/i);
    expect(await listExecutionRows(db)).toHaveLength(2);
  });

  it('keeps server receipt times server-owned while the caller time is skew-bounded', async () => {
    await complete(db);
    await recordRun(db);
    const startedAt = nowIso();
    const receipt = await start(db, { startedAt });
    const executions = await listExecutionRows(db);
    const events = await listEventRows(db);
    await db.exec('set session authorization postgres');
    const ops = (
      await db.query<{ created_at: string }>(
        'select created_at from strandcue_private.protocol_execution_operations',
      )
    ).rows;
    await asUser(db, USER_A);
    // The claimed startedAt is preserved in the snapshot; every receipt
    // timestamp is stamped by the server clock instead.
    expect(new Date(receipt.execution.startedAt).getTime()).toBe(new Date(startedAt).getTime());
    expect(events[0].recorded_at).toBeDefined();
    expect(ops[0].created_at).toBeDefined();
    expect(new Date(events[0].recorded_at).getTime()).toBeGreaterThanOrEqual(
      new Date(startedAt).getTime() - 5 * 60_000,
    );
    expect(executions[0].created_at).toBeDefined();
    expect(executions[0].updated_at).toBeDefined();
  });

  // ---- Task 7 (DB-001): per-owner and per-execution bounds ----

  it('caps non-terminal executions per owner and frees the slot on abandon', async () => {
    await complete(db);
    const ids: { runId: string; executionId: string }[] = [];
    for (let index = 0; index < 10; index += 1) {
      const runId = crypto.randomUUID();
      const executionId = crypto.randomUUID();
      await recordRun(db, { requestId: runId, decision: decisionFixture(runId) });
      await start(db, { executionId, runId });
      ids.push({ runId, executionId });
    }
    expect(await listExecutionRows(db)).toHaveLength(10);
    const overflowRun = crypto.randomUUID();
    await recordRun(db, { requestId: overflowRun, decision: decisionFixture(overflowRun) });
    await expect(
      start(db, { executionId: crypto.randomUUID(), runId: overflowRun }),
    ).rejects.toThrow(/too-many-active-executions/i);
    expect(await listExecutionRows(db)).toHaveLength(10);
    // A terminal execution no longer occupies a slot: abandoning the first
    // execution lets the previously rejected start through.
    await transition(db, {
      executionId: ids[0].executionId,
      command: { kind: 'abandon', reason: 'owner stopped' },
    });
    const admitted = await start(db, { executionId: crypto.randomUUID(), runId: overflowRun });
    expect(admitted).toMatchObject({ revision: 0, status: 'in_progress' });
  });

  it('caps total events per execution at the documented sequence bound', async () => {
    await complete(db);
    await recordRun(db);
    const executionId = crypto.randomUUID();
    await start(db, { executionId });
    // The start wrote sequence 1; plant 2..499 as postgres so the next
    // legal command writes exactly the 500th event (boundary: accepted).
    await db.exec('set session authorization postgres');
    await db.query(
      `insert into public.protocol_execution_events(user_id, execution_id, sequence, kind, command, revision)
       select $1, $2, generate_series(2, 499), 'command', '{}'::jsonb, 0`,
      [USER_A, executionId],
    );
    await asUser(db, USER_A);
    const paused = await transition(db, { executionId, command: { kind: 'pause' } });
    expect(paused).toMatchObject({ revision: 1 });
    expect(await listEventRows(db)).toHaveLength(500);
    // The 501st event is refused with a stable code; the stored row is
    // untouched and no event is appended.
    await expect(
      transition(db, { executionId, expectedRevision: 1, command: { kind: 'resume' } }),
    ).rejects.toThrow(/too-many-events/i);
    const rows = await listExecutionRows(db);
    expect(rows[0].revision).toBe(1);
    expect(rows[0].status).toBe('paused');
    expect(await listEventRows(db)).toHaveLength(500);
  });

  it('caps steps per execution with a stable code at the boundary', async () => {
    await complete(db);
    const steps = (count: number, requestId: string) =>
      Array.from({ length: count }, (_, index) => stepFixture(`step-${index + 1}`, index + 1));
    const wide = crypto.randomUUID();
    await recordRun(db, {
      requestId: wide,
      decision: { status: 'ready', requestId: wide, steps: steps(200, wide) },
    });
    const admitted = await start(db, { executionId: crypto.randomUUID(), runId: wide });
    expect(admitted.execution.steps).toHaveLength(200);
    const over = crypto.randomUUID();
    await recordRun(db, {
      requestId: over,
      decision: { status: 'ready', requestId: over, steps: steps(201, over) },
    });
    await expect(
      start(db, { executionId: crypto.randomUUID(), runId: over }),
    ).rejects.toThrow(/too-many-steps/i);
    expect(
      (await listExecutionRows(db)).filter(row => row.recommendation_run_id === over),
    ).toEqual([]);
  });

  it('caps idempotency-ledger and event payloads that the cores never bound', async () => {
    await complete(db);
    await recordRun(db);
    const executionId = crypto.randomUUID();
    await start(db, { executionId });
    await db.exec('set session authorization postgres');
    try {
      // The 512 KiB ledger bound is 2x the largest single bounded field, so
      // no legitimate receipt can trip it; a 600 KiB planted row must fail.
      await expect(
        db.query(
          `insert into strandcue_private.protocol_execution_operations(user_id, operation_id, request, result)
           values ($1, $2, to_jsonb(repeat('x', 600000)), '{}'::jsonb)`,
          [USER_A, crypto.randomUUID()],
        ),
      ).rejects.toThrow(/check|too large|payload/i);
      await expect(
        db.query(
          `insert into public.protocol_execution_events(user_id, execution_id, sequence, kind, command, revision)
           values ($1, $2, 999, 'command', to_jsonb(repeat('y', 300000)), 0)`,
          [USER_A, executionId],
        ),
      ).rejects.toThrow(/check|too large|payload/i);
    } finally {
      await asUser(db, USER_A);
    }
  });

  // ---- Task 7 (DB-003): executions reference runs, events reference executions ----

  it('refuses orphan executions and orphan events at the database', async () => {
    await complete(db);
    await recordRun(db);
    await db.exec('set session authorization postgres');
    try {
      await expect(
        db.query(
          `insert into public.protocol_executions(user_id, execution_id, recommendation_run_id, decision, execution, revision, status)
           values ($1, $2, $3, '{}'::jsonb, '{}'::jsonb, 0, 'in_progress')`,
          [USER_A, crypto.randomUUID(), crypto.randomUUID()],
        ),
      ).rejects.toThrow(/foreign key/i);
      const executionId = crypto.randomUUID();
      await expect(
        db.query(
          `insert into public.protocol_execution_events(user_id, execution_id, sequence, kind, command, revision)
           values ($1, $2, 1, 'started', '{}'::jsonb, 0)`,
          [USER_A, executionId],
        ),
      ).rejects.toThrow(/foreign key/i);
    } finally {
      await asUser(db, USER_A);
    }
    expect(await listExecutionRows(db)).toEqual([]);
    expect(await listEventRows(db)).toEqual([]);
  });

  it('refuses an execution that names another owner run at the database', async () => {
    await complete(db);
    await recordRun(db);
    await asUser(db, USER_B);
    await complete(db, 'user_b');
    await asUser(db, USER_A);
    await db.exec('set session authorization postgres');
    try {
      // The run exists but under (USER_A, RUN_ID): the composite key
      // (USER_B, RUN_ID) matches nothing, so the insert fails even though
      // both the owner profile and the run row exist independently.
      await expect(
        db.query(
          `insert into public.protocol_executions(user_id, execution_id, recommendation_run_id, decision, execution, revision, status)
           values ($1, $2, $3, '{}'::jsonb, '{}'::jsonb, 0, 'in_progress')`,
          [USER_B, crypto.randomUUID(), RUN_ID],
        ),
      ).rejects.toThrow(/foreign key/i);
    } finally {
      await asUser(db, USER_A);
    }
  });

  it('purges the whole execution chain when the owning profile is deleted', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    await transition(db, { command: { kind: 'complete-step', stepId: 'step-1' } });
    expect(await listExecutionRows(db)).toHaveLength(1);
    expect(await listEventRows(db)).toHaveLength(2);
    await db.exec('set session authorization postgres');
    try {
      await db.exec(`delete from public.profiles where user_id = '${USER_A}'`);
      const remaining = async (sql: string) => (await db.query(sql)).rows;
      expect(await remaining('select * from public.protocol_executions')).toEqual([]);
      expect(await remaining('select * from public.protocol_execution_events')).toEqual([]);
      expect(
        await remaining('select * from strandcue_private.protocol_execution_operations'),
      ).toEqual([]);
      expect(await remaining('select * from public.recommendation_runs')).toEqual([]);
    } finally {
      await asUser(db, USER_A);
    }
  });

  // ---- Task 7 (Task-4 minor): `complete` forces closeReason null ----

  it('forces closeReason null on complete even when the stored row carries one', async () => {
    await complete(db);
    await recordRun(db, { decision: decisionFixture(RUN_ID, 'ready', 1) });
    const executionId = crypto.randomUUID();
    // Plant an in_progress row whose snapshot (all steps resolved) admits
    // `complete` but carries a stale closeReason no core would write today.
    // Reachable only by direct maintenance writes; the migrated core must
    // still normalize it to null like the domain does.
    const planted = {
      executionId,
      recommendationRunId: RUN_ID,
      startedAt: nowIso(),
      updatedAt: nowIso(),
      status: 'in_progress',
      steps: [
        {
          stepId: 'step-1',
          position: 1,
          planned: stepFixture('step-1', 1),
          state: 'confirmed',
          confirmedAt: nowIso(),
          deviation: null,
        },
      ],
      finishedAt: null,
      closeReason: 'leftover',
    };
    await db.exec('set session authorization postgres');
    try {
      await db.query(
        `insert into public.protocol_executions(user_id, execution_id, recommendation_run_id, decision, execution, revision, status)
         values ($1, $2, $3, $4::jsonb, $5::jsonb, 0, 'in_progress')`,
        [USER_A, executionId, RUN_ID, JSON.stringify(decisionFixture(RUN_ID, 'ready', 1)), JSON.stringify(planted)],
      );
    } finally {
      await asUser(db, USER_A);
    }
    const receipt = await transition(db, { executionId, command: { kind: 'complete' } });
    expect(receipt).toMatchObject({ status: 'completed', revision: 1 });
    expect(receipt.execution.closeReason).toBeNull();
  });

  it('grants the definer core no new table access and opens no new write paths', async () => {
    await db.exec('set session authorization postgres');
    try {
      const privileges = async (schema: string, table: string) =>
        (
          await db.query<{ privilege_type: string }>(
            `select privilege_type from information_schema.role_table_grants
             where grantee = 'strandcue_mutator' and table_schema = $1 and table_name = $2
             order by 1`,
            [schema, table],
          )
        ).rows.map(row => row.privilege_type);
      expect(await privileges('public', 'protocol_executions')).toEqual([
        'INSERT',
        'SELECT',
        'UPDATE',
      ]);
      expect(await privileges('public', 'protocol_execution_events')).toEqual(['INSERT', 'SELECT']);
      expect(await privileges('strandcue_private', 'protocol_execution_operations')).toEqual([
        'INSERT',
        'SELECT',
      ]);
      // Authenticated keeps exactly one read policy per table and no write
      // policy anywhere on the chain; foreign keys add integrity, not reads.
      const writePolicies = (
        await db.query<{ policyname: string }>(
          `select policyname from pg_policies
           where ((schemaname = 'public'
             and tablename in ('protocol_executions', 'protocol_execution_events'))
             or (schemaname = 'strandcue_private' and tablename = 'protocol_execution_operations'))
             and roles = '{authenticated}' and cmd <> 'SELECT'`,
        )
      ).rows;
      expect(writePolicies).toEqual([]);
      const anonGrants = (
        await db.query(
          `select table_schema || '.' || table_name "table" from information_schema.role_table_grants
           where table_schema in ('public', 'strandcue_private')
             and table_name in ('protocol_executions', 'protocol_execution_events', 'protocol_execution_operations')
             and grantee in ('anon', 'PUBLIC', 'service_role')`,
        )
      ).rows;
      expect(anonGrants).toEqual([]);
    } finally {
      await asUser(db, USER_A);
    }
  });

  async function changes(executionId = EXECUTION_ID) {
    return (await db.query<{ result: any }>('select public.get_execution_changes($1) result', [executionId]))
      .rows[0].result;
  }
  async function withdraw(effectiveAt: string) {
    await db.exec('set session authorization postgres');
    await db.query(
      `insert into strandcue_private.guidance_withdrawals(bundle_id, bundle_version, effective_at)
       values ('bundle-synthetic', '1', $1::timestamptz)`, [effectiveAt]);
    await asUser(db, USER_A);
  }
  async function withdrawn(runId = RUN_ID) {
    return (await db.query<{ result: boolean }>('select public.is_guidance_run_withdrawn($1) result', [runId]))
      .rows[0].result;
  }
  async function clearWithdrawals() {
    await db.exec('set session authorization postgres');
    await db.exec('delete from strandcue_private.guidance_withdrawals');
    await asUser(db, USER_A);
  }

  it('records an extra use without changing the plan and keeps it through later commands', async () => {
    await complete(db);
    await recordRun(db);
    const started = await start(db);
    const { userProductId } = await shelfAdd(db, { versionId: null, manualName: 'Own hair oil' });
    const operationId = crypto.randomUUID();
    const command = { kind: 'add-extra', item: { shelfItemId: userProductId }, reason: 'ends felt dry' };
    const at = nowIso();
    const first = await transition(db, { operationId, command, at });
    expect(first.execution.extras).toEqual([expect.objectContaining({
      shelfItemId: userProductId, productId: null, productVersionId: null,
      itemName: 'Own hair oil', reason: 'ends felt dry',
    })]);
    expect(first.execution.steps).toEqual(started.execution.steps);
    // A retry of the same operation replays; nothing is added twice.
    expect(await transition(db, { operationId, command, at })).toEqual(first);
    const paused = await transition(db, { expectedRevision: 1, command: { kind: 'pause' } });
    expect(paused.execution.extras).toHaveLength(1);
    await expect(transition(db, { expectedRevision: 2, command })).rejects.toThrow(/execution-not-active/);
  });

  it('refuses an extra use of an item the caller does not own', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    await expect(transition(db, {
      command: { kind: 'add-extra', item: { shelfItemId: crypto.randomUUID() }, reason: 'x' },
    })).rejects.toThrow(/unknown-shelf-item/);
    expect((await listExecutionRows(db))[0].revision).toBe(0);
  });

  it('reads what differed from the plan, for the owner only, without product identity', async () => {
    await complete(db);
    await recordRun(db);
    await start(db);
    const { userProductId } = await shelfAdd(db, { versionId: null, manualName: 'Own hair oil' });
    expect(await changes()).toEqual([]);
    await transition(db, { command: { kind: 'skip-step', stepId: 'step-2', reason: 'ran out' } });
    await transition(db, { expectedRevision: 1, command: {
      kind: 'modify-step', stepId: 'step-1', reason: 'hard water', detail: 'used more' } });
    await transition(db, { expectedRevision: 2, command: {
      kind: 'add-extra', item: { shelfItemId: userProductId }, reason: 'ends felt dry' } });
    expect(await changes()).toEqual([
      { kind: 'modify', position: 1, reason: 'hard water', detail: 'used more' },
      { kind: 'skip', position: 2, reason: 'ran out', detail: null },
      { kind: 'extra', position: null, reason: 'ends felt dry', detail: null },
    ]);
    await asUser(db, USER_B);
    await expect(changes()).rejects.toThrow(/execution-not-found/);
  });

  it('refuses to start or continue a plan whose content was withdrawn, keeping what was confirmed', async () => {
    await complete(db);
    await recordRun(db);
    const operationId = crypto.randomUUID();
    const startedAt = nowIso();
    await start(db);
    const confirmAt = nowIso();
    const confirmed = await transition(db, {
      operationId, command: { kind: 'complete-step', stepId: 'step-1' }, at: confirmAt });
    expect(await withdrawn()).toBe(false);
    try {
      await withdraw('infinity');
      expect(await withdrawn()).toBe(true);
      // A command that committed before the withdrawal still replays.
      expect(await transition(db, {
        operationId, command: { kind: 'complete-step', stepId: 'step-1' }, at: confirmAt })).toEqual(confirmed);
      await expect(transition(db, { expectedRevision: 1, command: { kind: 'complete-step', stepId: 'step-2' } }))
        .rejects.toThrow(/content-withdrawn/);
      expect((await listExecutionRows(db))[0].execution).toEqual(confirmed.execution);
      await transition(db, { expectedRevision: 1, command: { kind: 'pause' } });
      await expect(transition(db, { expectedRevision: 2, command: { kind: 'resume' } }))
        .rejects.toThrow(/content-withdrawn/);
      const stopped = await transition(db, { expectedRevision: 2, command: { kind: 'abandon', reason: 'withdrawn' } });
      expect(stopped.execution.steps[0].state).toBe('confirmed');
      const second = '66666666-6666-4666-8666-666666666666';
      await recordRun(db, { requestId: second });
      await expect(start(db, { runId: second, executionId: crypto.randomUUID(), startedAt }))
        .rejects.toThrow(/content-withdrawn/);
      expect(await listExecutionRows(db)).toHaveLength(1);
      await asUser(db, USER_B);
      expect(await withdrawn()).toBe(false);
    } finally {
      await clearWithdrawals();
    }
  });

  it('leaves a plan prepared after a material change usable', async () => {
    await complete(db);
    await withdraw(new Date(Date.now() - 60_000).toISOString());
    try {
      await recordRun(db);
      await expect(start(db)).resolves.toBeTruthy();
      expect(await withdrawn()).toBe(false);
    } finally {
      await clearWithdrawals();
    }
  });
});
