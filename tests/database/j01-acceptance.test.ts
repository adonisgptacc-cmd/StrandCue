import type { PGlite } from '@electric-sql/pglite';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { ProtocolExecution } from '../../packages/domain/src/protocol-execution.ts';
import { asUser, complete, database, USER_A, USER_B, UNVERIFIED } from './harness.ts';
import { cueCounts, nowIso, observation, privileged, recordCue, seedRun } from './support/cue-fixtures.ts';

// Local synthetic composition proof only. The trusted run is a setup fixture,
// not reviewed product content. Calls below are real migrated SQL RPCs, not
// transport/device proof. Privileged reads inspect counts; attacks run as B.
interface ExecutionReceipt {
  readonly executionId: string;
  readonly recommendationRunId: string;
  readonly status: string;
  readonly revision: number;
  readonly execution: ProtocolExecution;
}

interface ActiveBundle {
  readonly execution: ExecutionReceipt;
  readonly storedDecision: unknown;
  readonly run: { readonly decision: unknown };
}

async function start(db: PGlite, runId: string, executionId: string) {
  return (await db.query<{ result: ExecutionReceipt }>(
    'select public.start_protocol_execution($1,$2,$3,$4::timestamptz) result',
    [crypto.randomUUID(), executionId, runId, nowIso()],
  )).rows[0].result;
}

function commandArgs(executionId: string, revision: number, command: unknown) {
  return [crypto.randomUUID(), executionId, revision, JSON.stringify(command), nowIso()];
}

async function apply(db: PGlite, args: unknown[]) {
  return (await db.query<{ result: ExecutionReceipt }>(
    'select public.apply_protocol_execution_command($1,$2,$3,$4::jsonb,$5::timestamptz) result', args,
  )).rows[0].result;
}

async function active(db: PGlite) {
  return (await db.query<{ result: ActiveBundle | null }>(
    'select public.get_active_execution_with_decision() result',
  )).rows[0].result;
}

async function executionCounts(db: PGlite) {
  return (await privileged<{ executions: number; events: number; receipts: number }>(db, `
    select (select count(*)::int from public.protocol_executions) executions,
           (select count(*)::int from public.protocol_execution_events) events,
           (select count(*)::int from strandcue_private.protocol_execution_operations) receipts
  `)).rows[0];
}

async function cueDetail(db: PGlite, recordId: string) {
  return (await db.query<{ result: unknown }>(
    'select public.get_cue_check($1) result', [recordId],
  )).rows[0].result;
}

async function storedChain(db: PGlite, runId: string, executionId: string) {
  return {
    run: (await db.query('select * from public.recommendation_runs where request_id=$1', [runId])).rows,
    execution: (await db.query('select * from public.protocol_executions where execution_id=$1', [executionId])).rows,
  };
}

async function finish(db: PGlite, executionId: string, revision: number) {
  const second = await apply(db, commandArgs(executionId, revision, { kind: 'complete-step', stepId: 'step-2' }));
  return apply(db, commandArgs(executionId, second.revision, { kind: 'complete' }));
}

describe('J-01 local database composition (not signed-device acceptance)', () => {
  let db: PGlite;
  beforeAll(async () => { db = await database(); }, 120_000);
  beforeEach(async () => {
    await asUser(db, USER_A);
    await complete(db);
    await asUser(db, USER_B);
    await complete(db, 'user_b');
    await asUser(db, USER_A);
  });
  afterEach(async () => {
    await db.exec('set session authorization postgres');
    await db.exec('delete from public.profiles');
  });
  afterAll(async () => { await db?.close(); });

  it('J01-05/06/12/13/15: resumes confirmed progress and replays step/Cue Check saves once across an owner switch', async () => {
    const runId = await seedRun(db, USER_A);
    const executionId = crypto.randomUUID();
    const started = await start(db, runId, executionId);
    const stepArgs = commandArgs(executionId, 0, { kind: 'complete-step', stepId: 'step-1' });
    // Server has committed; pretend the caller did not receive the result.
    // Keep the first receipt only as the test oracle for an identical replay.
    const committed = await apply(db, stepArgs);
    const countsAfterCommit = await executionCounts(db);
    expect(await apply(db, stepArgs)).toEqual(committed);
    expect(await executionCounts(db)).toEqual(countsAfterCommit);
    await expect(recordCue(db, { executionId })).rejects.toThrow(/execution-not-terminal/i);
    expect(await cueCounts(db)).toEqual({ checks: 0, revisions: 0, receipts: 0 });
    const paused = await apply(db, commandArgs(executionId, committed.revision, { kind: 'pause' }));

    await asUser(db, USER_B);
    await expect(active(db)).resolves.toBeNull();
    await expect(apply(db, commandArgs(executionId, paused.revision, { kind: 'resume' })))
      .rejects.toThrow(/execution-not-found|run-not-owned/i);
    await asUser(db, USER_A);
    const restored = await active(db);
    expect(restored?.execution).toMatchObject({ executionId, recommendationRunId: runId, status: 'paused', revision: 2 });
    expect(restored?.execution.execution.steps.map(step => step.state)).toEqual(['confirmed', 'pending']);
    expect(restored?.execution.execution).toEqual(paused.execution);
    expect(restored?.storedDecision).toEqual(restored?.run.decision);
    expect(restored?.execution.execution.steps.map(step => step.planned)).toEqual(started.execution.steps.map(step => step.planned));

    const resumed = await apply(db, commandArgs(executionId, paused.revision, { kind: 'resume' }));
    const completed = await finish(db, executionId, resumed.revision);
    expect(completed.status).toBe('completed');
    await expect(active(db)).resolves.toBeNull();
    const cueArgs = { executionId, operationId: crypto.randomUUID(), observation: observation({ dryness: 'unknown' }) };
    const committedCue = await recordCue(db, cueArgs);
    expect(await recordCue(db, cueArgs)).toEqual(committedCue);
    expect(await cueCounts(db)).toEqual({ checks: 1, revisions: 1, receipts: 1 });
    expect(committedCue).toMatchObject({ executionId, recommendationRunId: runId, executionStatus: 'completed' });
    expect(committedCue.confirmedSteps.map((step: { stepId: string }) => step.stepId)).toEqual(['step-1', 'step-2']);
    expect(committedCue.observation).toEqual(cueArgs.observation);
    expect(committedCue.observation).not.toHaveProperty('frizz');
    expect(await cueDetail(db, committedCue.recordId)).toMatchObject(committedCue);
  });

  it('J01-06/16: another owner cannot read or amend the completed execution/check-in chain', async () => {
    const runId = await seedRun(db, USER_A);
    const executionId = crypto.randomUUID();
    await start(db, runId, executionId);
    const first = await apply(db, commandArgs(executionId, 0, { kind: 'complete-step', stepId: 'step-1' }));
    const completed = await finish(db, executionId, first.revision);
    const cueArgs = { executionId, operationId: crypto.randomUUID(), observation: observation({ notes: 'Owner A test observation' }) };
    const cue = await recordCue(db, cueArgs);
    const original = await cueDetail(db, cue.recordId);
    const originalChain = await storedChain(db, runId, executionId);
    expect(originalChain.run).toHaveLength(1);
    expect(originalChain.execution).toHaveLength(1);
    const before = { execution: await executionCounts(db), cue: await cueCounts(db) };

    await asUser(db, USER_B);
    for (const [table, column, id] of [
      ['recommendation_runs', 'request_id', runId],
      ['protocol_executions', 'execution_id', executionId],
      ['protocol_execution_events', 'execution_id', executionId],
      ['cue_checks', 'record_id', cue.recordId],
      ['cue_check_revisions', 'record_id', cue.recordId],
    ]) {
      // Identifiers come from this fixed test table list, never user input.
      expect((await db.query(`select * from public.${table} where ${column}=$1`, [id])).rows).toEqual([]);
    }
    await expect(cueDetail(db, cue.recordId)).rejects.toThrow(/not-found/i);
    await expect(recordCue(db, cueArgs)).rejects.toThrow(/execution-not-found/i);
    await expect(start(db, runId, crypto.randomUUID())).rejects.toThrow(/run-not-found|run-not-owned/i);
    await expect(apply(db, commandArgs(executionId, completed.revision, { kind: 'abandon', reason: 'foreign attempt' })))
      .rejects.toThrow(/execution-not-found|run-not-owned/i);
    await expect(db.query('select public.correct_cue_check($1,$2,$3,$4::jsonb,$5)',
      [crypto.randomUUID(), cue.recordId, 1, JSON.stringify(observation()), 'foreign attempt']))
      .rejects.toThrow(/not-found/i);

    await asUser(db, USER_A);
    expect(await storedChain(db, runId, executionId)).toEqual(originalChain);
    expect(await cueDetail(db, cue.recordId)).toEqual(original);
    expect({ execution: await executionCounts(db), cue: await cueCounts(db) }).toEqual(before);
    await expect(active(db)).resolves.toBeNull();
  });

  it('J01-13c cold restart restores the same execution id and in-flight progress', async () => {
    const runId = await seedRun(db, USER_A);
    const executionId = crypto.randomUUID();
    const started = await start(db, runId, executionId);
    const first = await apply(db, commandArgs(executionId, 0, { kind: 'complete-step', stepId: 'step-1' }));
    const paused = await apply(db, commandArgs(executionId, first.revision, { kind: 'pause' }));

    // A cold restart is a fresh aggregate read with no in-memory handle carried over.
    const restored = await active(db);
    expect(restored?.execution).toMatchObject({
      executionId,
      recommendationRunId: runId,
      status: 'paused',
      revision: 2,
    });
    expect(restored?.execution.execution.steps.map(step => step.state)).toEqual(['confirmed', 'pending']);
    expect(restored?.execution.execution.steps.map(step => step.planned)).toEqual(
      started.execution.steps.map(step => step.planned),
    );

    // Resume from the restored state and finish: same execution id, no duplicated step.
    const resumed = await apply(db, commandArgs(executionId, paused.revision, { kind: 'resume' }));
    const completed = await finish(db, executionId, resumed.revision);
    expect(completed.status).toBe('completed');
    await expect(active(db)).resolves.toBeNull();
  });

  it('J01-05c a completed execution cannot be mutated', async () => {
    const runId = await seedRun(db, USER_A);
    const executionId = crypto.randomUUID();
    await start(db, runId, executionId);
    const first = await apply(db, commandArgs(executionId, 0, { kind: 'complete-step', stepId: 'step-1' }));
    const completed = await finish(db, executionId, first.revision);
    expect(completed.status).toBe('completed');

    const countsBefore = await executionCounts(db);

    // Every further mutation on the terminal execution is rejected.
    await expect(apply(db, commandArgs(executionId, completed.revision, { kind: 'abandon', reason: 'after completion' })))
      .rejects.toThrow(/execution-terminal|execution-not-active|run-not-owned/i);
    await expect(apply(db, commandArgs(executionId, completed.revision, { kind: 'complete-step', stepId: 'step-2' })))
      .rejects.toThrow(/execution-terminal|execution-not-active|run-not-owned/i);

    // Counts are unchanged: no duplicate history, no second execution.
    expect(await executionCounts(db)).toEqual(countsBefore);
    await expect(active(db)).resolves.toBeNull();
  });

  // Known defect, recorded and not fixed here: start_protocol_execution refuses a
  // repeated execution id but not a second execution of an already completed run.
  // This pins the current behaviour and turns red once the server refuses it.
  it('J01-05d KNOWN DEFECT: a completed run can be started a second time', async () => {
    const runId = await seedRun(db, USER_A);
    const executionId = crypto.randomUUID();
    await start(db, runId, executionId);
    const first = await apply(db, commandArgs(executionId, 0, { kind: 'complete-step', stepId: 'step-1' }));
    await finish(db, executionId, first.revision);

    await expect(start(db, runId, crypto.randomUUID())).resolves.toMatchObject({
      recommendationRunId: runId,
      status: 'in_progress',
    });
  });

  it('J01-11c an unverified or anonymous session cannot read or mutate; the owner session recovers', async () => {
    const runId = await seedRun(db, USER_A);
    const executionId = crypto.randomUUID();
    await start(db, runId, executionId);
    await apply(db, commandArgs(executionId, 0, { kind: 'complete-step', stepId: 'step-1' }));

    // Unverified account: read is denied, no mutation. Token expiry is not modelled here.
    await asUser(db, UNVERIFIED);
    await expect(active(db)).rejects.toThrow(/account-not-active|not-found|execution-not-found/);
    await expect(apply(db, commandArgs(executionId, 1, { kind: 'resume' })))
      .rejects.toThrow(/account-not-active|execution-not-found|run-not-owned|not-found/);

    // Anonymous session: same denial.
    await asUser(db, null);
    await expect(active(db)).rejects.toThrow(/permission denied|not-found/);

    // Reconnect as the owner: execution and progress are intact.
    await asUser(db, USER_A);
    const restored = await active(db);
    expect(restored?.execution).toMatchObject({ executionId, recommendationRunId: runId, status: 'in_progress' });
    expect(restored?.execution.execution.steps.map(step => step.state)).toEqual(['confirmed', 'pending']);
    const countsAfter = await executionCounts(db);
    expect(countsAfter.executions).toBe(1);
  });
});
