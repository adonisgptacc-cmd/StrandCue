import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { asUser, complete, database, USER_A, USER_B } from './harness.ts';
import {
  correctCue, decisionFixture, failureOf, nowIso, privileged, recordCue, seedCompletedExecution, seedRun,
} from './support/cue-fixtures.ts';
import { seedSyntheticHeatCapabilityRegistry } from './support/heat-capability-fixtures.ts';
import { seedSyntheticHeatRule } from './support/heat-publication-fixtures.ts';
import { changeProgramme, enrolProgramme, publishedRule, seedProgrammeCatalogue } from './support/programme-fixtures.ts';

const HEAT_RULE_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const REFUSED = { message: 'safety-stop-open', code: '42501' };

let db: PGlite;
let heatDigest: string;

/**
 * An open report on its own, without the ending of plans that recording does.
 * It leaves plans live, so the guards are what refuses each write.
 */
async function openReportOnly(owner = USER_A) {
  await privileged(db, `insert into public.safety_reports(user_id,operation_id,reported_at,surface)
    values($1,$2,now(),'check_in')`, [owner, crypto.randomUUID()], owner);
}

const recordStop = async (operationId: string = crypto.randomUUID()) => (await db.query<{ result: any }>(
  "select public.record_safety_stop($1,'plan',now()) result", [operationId])).rows[0]!.result;

const lift = async (operationId: string = crypto.randomUUID()) => (await db.query<{ result: any }>(
  'select public.lift_safety_stops($1) result', [operationId])).rows[0]!.result;

async function recordServerRun(owner = USER_A) {
  const id = crypto.randomUUID();
  const { rows } = await privileged<{ revision: string }>(db,
    `select coalesce((select revision from strandcue_private.guidance_source_revisions
      where user_id=$1),0)::text revision`, [owner], owner);
  // The Today service has no signed-in owner: the guard must use the row's owner.
  await asUser(db, null);
  await db.exec('set session authorization postgres');
  await db.exec('set session authorization service_role');
  try {
    await db.query(`select public.record_server_recommendation_run(
      $1::uuid,$2::uuid,$3,now(),'synthetic','bundle-synthetic','1','ready',$4::jsonb,$5::jsonb,$6::bigint)`,
    [owner, id, 'e'.repeat(64), JSON.stringify({ requestId: id, goal: 'basic_wash' }),
      JSON.stringify(decisionFixture(id)), rows[0]!.revision]);
  } finally {
    await asUser(db, owner);
  }
  return id;
}

async function startRun(runId: string) {
  const executionId = crypto.randomUUID();
  await db.query('select public.start_protocol_execution($1,$2,$3,$4::timestamptz)',
    [crypto.randomUUID(), executionId, runId, nowIso()]);
  return executionId;
}
const startPlan = async () => startRun(await seedRun(db, USER_A));

const command = async (executionId: string, revision: number, value: unknown) => (await db.query<{ result: any }>(
  'select public.apply_protocol_execution_command($1,$2,$3,$4::jsonb,$5::timestamptz) result',
  [crypto.randomUUID(), executionId, revision, JSON.stringify(value), nowIso()])).rows[0]!.result;

const confirm = { kind: 'complete-step', stepId: 'step-1' };

const assessHeat = (operationId: string = crypto.randomUUID()) => db.query<{ result: any }>(
  'select public.create_heat_coach_assessment($1,$2,$3,$4::jsonb) result',
  [operationId, HEAT_RULE_ID, heatDigest, JSON.stringify({
    method: { state: 'unknown' }, temperature: { state: 'unknown' }, setting: { state: 'unknown' },
    passes: { state: 'unknown' }, durationMinutes: { state: 'unknown' }, zones: [],
  })]);

const executions = async () => (await privileged<any>(db,
  `select execution_id, status, revision, execution from public.protocol_executions
    where user_id=$1 order by created_at`, [USER_A])).rows;

describe('safety stop: guidance is refused', () => {
  beforeAll(async () => {
    db = await database();
    await seedProgrammeCatalogue(db);
    const query = (sql: string, params: unknown[] = []) => db.query<Record<string, unknown>>(sql, params);
    const registry = await seedSyntheticHeatCapabilityRegistry(query);
    heatDigest = (await seedSyntheticHeatRule(query, HEAT_RULE_ID, {
      schemaVersion: 1, publicationId: HEAT_RULE_ID, ruleVersion: '1.0.0', lifecycle: 'reviewed',
      validFrom: '2026-01-01T00:00:00.000Z', validUntil: null, requiredProductCapability: 'heat-protection',
      allowedMethods: ['heated-air'],
      limits: { temperatures: [{ unit: 'C', maximum: 180 }, { unit: 'F', maximum: 356 }], namedSettings: [],
        maximumPasses: 2, maximumDurationMinutes: 20 },
      necessityRules: [], hardRestrictions: [], alternatives: [], reasonCode: 'reviewed_limit',
      copyKey: 'heat.reviewed_limit',
    }, registry)).contentDigest;
  }, 120_000);
  beforeEach(async () => {
    await db.exec('set session authorization postgres');
    await db.exec('delete from public.profiles');
    await db.exec('delete from public.consent_records');
    await db.exec('update strandcue_private.safety_stop_settings set enabled=true');
    await asUser(db, USER_B);
    await complete(db, 'user_b');
    await asUser(db, USER_A);
    await complete(db, 'user_a');
  });
  afterAll(async () => { await db?.close(); });

  it('refuses a server-written recommendation run', async () => {
    await openReportOnly();
    expect(await failureOf(() => recordServerRun())).toEqual(REFUSED);
    // Another owner is unaffected.
    await recordServerRun(USER_B);
  });

  it('refuses starting a plan made before the stop', async () => {
    const runId = await seedRun(db, USER_A);
    await openReportOnly();
    expect(await failureOf(() => startRun(runId))).toEqual(REFUSED);
    expect(await executions()).toEqual([]);
  });

  it('refuses confirming a step, adding an extra, resuming and completing', async () => {
    const running = await startPlan();
    const paused = await startPlan();
    await command(paused, 0, { kind: 'pause' });
    const finished = await startPlan();
    await command(finished, 0, confirm);
    await command(finished, 1, { kind: 'complete-step', stepId: 'step-2' });
    const shelfItemId = crypto.randomUUID();
    await privileged(db, `insert into public.user_products(id,owner,manual_name,availability,revision)
      values($1,$2,'Own hair oil','available',0)`, [shelfItemId, USER_A]);
    await openReportOnly();
    expect(await failureOf(() => command(running, 0, confirm))).toEqual(REFUSED);
    expect(await failureOf(() => command(running, 0,
      { kind: 'add-extra', item: { shelfItemId }, reason: 'dry ends' }))).toEqual(REFUSED);
    expect(await failureOf(() => command(paused, 1, { kind: 'resume' }))).toEqual(REFUSED);
    expect(await failureOf(() => command(finished, 2, { kind: 'complete' }))).toEqual(REFUSED);
  });

  it('pause and abandon still work', async () => {
    const executionId = await startPlan();
    await openReportOnly();
    expect((await command(executionId, 0, { kind: 'pause' })).status).toBe('paused');
    expect((await command(executionId, 1, { kind: 'abandon', reason: 'stopping' })).status).toBe('abandoned');
  });

  it('refuses a Heat Coach assessment', async () => {
    await openReportOnly();
    expect(await failureOf(() => assessHeat())).toEqual(REFUSED);
  });

  it('refuses repeating an earlier Heat Coach assessment, but replays a retry', async () => {
    const operationId = crypto.randomUUID();
    const first = (await assessHeat(operationId)).rows[0]!.result;
    // Without a stop, the same request converges on the stored assessment.
    expect((await assessHeat()).rows[0]!.result.assessmentId).toBe(first.assessmentId);
    await openReportOnly();
    expect(await failureOf(() => assessHeat())).toEqual(REFUSED);
    expect((await assessHeat(operationId)).rows[0]!.result.assessmentId).toBe(first.assessmentId);
  });

  it('refuses enrolling in or advancing a programme, but not leaving one', async () => {
    const { identity } = await publishedRule(db);
    const enrolment = await enrolProgramme(db, { ruleId: identity.ruleId });
    const other = (await publishedRule(db)).identity;
    await openReportOnly();
    expect(await failureOf(() => enrolProgramme(db, { ruleId: other.ruleId }))).toEqual(REFUSED);
    expect(await failureOf(() => changeProgramme(db, { enrolmentId: enrolment.enrolmentId, expectedRevision: 1,
      command: { kind: 'pause', pausedAt: nowIso(), reasonCode: 'reaction' } }))).toEqual(REFUSED);
    await changeProgramme(db, { enrolmentId: enrolment.enrolmentId, expectedRevision: 1, command: { kind: 'abandon' } });
  });

  it('recording ends a running and a paused execution and keeps confirmed steps', async () => {
    const done = (await seedCompletedExecution(db)).executionId;
    const running = await startPlan();
    await command(running, 0, confirm);
    const paused = await startPlan();
    await command(paused, 0, { kind: 'pause' });
    await asUser(db, USER_B);
    const otherOwners = await startRun(await seedRun(db, USER_B));
    await asUser(db, USER_A);

    await recordStop();

    const rows = await executions();
    const byId = (id: string) => rows.find((row) => row.execution_id === id);
    expect(byId(done).status).toBe('completed');
    for (const [id, revision] of [[running, 2], [paused, 2]] as const) {
      expect(byId(id)).toMatchObject({ status: 'abandoned', revision,
        execution: { status: 'abandoned', closeReason: 'safety-stop' } });
    }
    expect(byId(running).execution.steps.map((step: any) => step.state)).toEqual(['confirmed', 'pending']);
    const { rows: events } = await privileged(db, `select command from public.protocol_execution_events
      where execution_id=$1 order by sequence desc limit 1`, [running]);
    expect(events).toEqual([{ command: { kind: 'abandon', reason: 'safety-stop' } }]);
    const { rows: others } = await privileged(db,
      'select status from public.protocol_executions where execution_id=$1', [otherOwners]);
    expect(others).toEqual([{ status: 'in_progress' }]);
    // The plan is already ended, so the existing terminal check answers first.
    await expect(command(running, 2, confirm)).rejects.toThrow(/execution-terminal/);
  });

  it.each(['abandon', 'stop'])('a plan at its event limit can still be ended by %s', async (kind) => {
    const executionId = await startPlan();
    await privileged(db, `insert into public.protocol_execution_events(user_id,execution_id,sequence,kind,command,revision)
      select $1,$2,n,'command','{"kind":"pause"}',0 from generate_series(2,500) n`, [USER_A, executionId]);
    await expect(command(executionId, 0, { kind: 'pause' })).rejects.toThrow(/too-many-events/);
    if (kind === 'stop') await recordStop();
    else await command(executionId, 0, { kind: 'abandon', reason: 'stopping' });
    expect(await executions()).toMatchObject([{ status: 'abandoned', revision: 1 }]);
    const { rows } = await privileged(db, `select max(sequence) last from public.protocol_execution_events
      where execution_id=$1`, [executionId]);
    expect(rows).toEqual([{ last: 501 }]);
  });

  it.each(['abandon', 'stop'])('a plan at its size limit can still be ended by %s', async (kind) => {
    const executionId = await startPlan();
    await privileged(db, `update public.protocol_executions set execution=jsonb_set(execution,
      '{steps,0,planned,action}', to_jsonb((execution #>> '{steps,0,planned,action}')
        || repeat('x', 262144 - octet_length(execution::text)))) where execution_id=$1`, [executionId]);
    await expect(command(executionId, 0, confirm)).rejects.toThrow(/protocol_executions_execution_check/);
    if (kind === 'stop') await recordStop();
    // The longest reason a command accepts, in its largest stored form.
    else await command(executionId, 0, { kind: 'abandon', reason: '\u0001'.repeat(2048) });
    expect(await executions()).toMatchObject([{ status: 'abandoned' }]);
  });

  it('an operator can still place a hold on a plan', async () => {
    const executionId = await startPlan();
    await openReportOnly();
    await privileged(db, 'update public.protocol_executions set legal_hold=true where execution_id=$1', [executionId]);
    expect(await failureOf(() => command(executionId, 0, confirm))).toEqual(REFUSED);
  });

  it('pins the search path of every privileged function', async () => {
    const { rows } = await privileged<{ name: string; config: string[] }>(db, `select proname name, proconfig config
      from pg_proc where pronamespace='strandcue_private'::regnamespace and prosecdef and proname in
        ('safety_stop_require_owner','get_safety_stop_state','record_safety_stop','lift_safety_stops',
         'refuse_during_safety_stop','lock_for_safety_stop','end_plans_for_safety_stop')`);
    expect(rows).toHaveLength(7);
    for (const row of rows) expect(row).toEqual({ name: row.name, config: ['search_path=pg_catalog, pg_temp'] });
  });

  it('cue checks can still be recorded and corrected', async () => {
    const { executionId } = await seedCompletedExecution(db);
    await recordStop();
    const cue = await recordCue(db, { executionId });
    await correctCue(db, { recordId: cue.recordId });
  });

  it('everything works again after lifting', async () => {
    const { identity } = await publishedRule(db);
    await recordStop();
    expect(await failureOf(() => recordServerRun())).toEqual(REFUSED);
    await lift();
    const executionId = await startRun(await recordServerRun());
    await command(executionId, 0, confirm);
    await assessHeat();
    await enrolProgramme(db, { ruleId: identity.ruleId });
  });

  it('a lifted stop does not revive the ended execution', async () => {
    const executionId = await startPlan();
    await recordStop();
    await lift();
    await expect(command(executionId, 1, { kind: 'resume' })).rejects.toThrow(/execution-terminal/);
    expect(await executions()).toMatchObject([{ status: 'abandoned' }]);
  });

  // A device can hold a stop the server never took: its record was damaged, or
  // reporting was switched off. Its lift is then the first the server hears.
  it.each(['nothing was reported', 'reporting is switched off'])('lifting ends running and paused plans when %s', async (reason) => {
    const running = await startPlan();
    await command(running, 0, confirm);
    const paused = await startPlan();
    await command(paused, 0, { kind: 'pause' });
    const others = await (async () => {
      await asUser(db, USER_B);
      const id = await startRun(await seedRun(db, USER_B));
      await asUser(db, USER_A);
      return id;
    })();
    if (reason === 'reporting is switched off') {
      await privileged(db, 'update strandcue_private.safety_stop_settings set enabled=false');
      expect(await failureOf(() => recordStop())).toMatchObject({ message: 'safety-stop-disabled' });
    }
    expect(await lift()).toMatchObject({ lifted: 0, state: { open: false } });
    const ended = await executions();
    expect(ended.map(row => row.status)).toEqual(['abandoned', 'abandoned']);
    for (const row of ended) expect(row.execution.closeReason).toBe('safety-stop');
    // What was already confirmed stays.
    expect(ended.find(row => row.execution_id === running).execution.steps[0].state).toBe('confirmed');
    const { rows } = await privileged<any>(db,
      'select status from public.protocol_executions where execution_id=$1', [others]);
    expect(rows).toEqual([{ status: 'in_progress' }]);
  });

  it('lifting an open stop ends a plan that is still live beside it', async () => {
    await startPlan();
    await openReportOnly();
    expect(await lift()).toMatchObject({ lifted: 1, state: { open: false } });
    expect(await executions()).toMatchObject([{ status: 'abandoned' }]);
  });

  it('a retried lift does not end a plan started since', async () => {
    const operationId = crypto.randomUUID();
    await recordStop();
    await lift(operationId);
    await startPlan();
    expect(await lift(operationId)).toMatchObject({ lifted: 1 });
    expect(await executions()).toMatchObject([{ status: 'in_progress' }]);
  });

  it('lifting leaves a completed plan and its cue checks alone', async () => {
    const { executionId } = await seedCompletedExecution(db);
    const cue = await recordCue(db, { executionId });
    await lift();
    expect(await executions()).toMatchObject([{ status: 'completed' }]);
    await correctCue(db, { recordId: cue.recordId });
  });

  it('a retried report after lifting does not end a newer plan', async () => {
    const operationId = crypto.randomUUID();
    await recordStop(operationId);
    await lift();
    await startPlan();
    await recordStop(operationId);
    expect(await executions()).toMatchObject([{ status: 'in_progress' }]);
  });
});
