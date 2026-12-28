// Opt-in, disposable numeric-loopback PostgreSQL only. No hosted targets.
//
// Two- and three-session proof for the safety stop. Each contended case first
// observes the exact waiting and blocking sessions, so a pass cannot come from
// sequential calls. Without a configured database the suite is skipped; a skip
// is never a concurrency pass.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { refusalReason } from '../helpers/local-postgres-target';
type PgClient = import('pg').Client;
type PgConstructor = new (config: { connectionString: string }) => PgClient;
const dsn = process.env.STRANDCUE_PG_DSN ?? '';
const refusal = refusalReason(dsn);
const suite = refusal === null ? describe : describe.skip;
if (refusal) console.warn(`[safety-stop-concurrency.pg] SKIP: ${refusal}`);

suite('real-Postgres safety stop races', () => {
  let admin: PgClient;
  let Client: PgConstructor;
  let wasEnabled = false;
  const ownerId = crypto.randomUUID();
  const opened: PgClient[] = [];
  const pids = new Map<PgClient, number>();

  const newClient = async () => {
    const client = new Client({ connectionString: dsn });
    await client.connect();
    await client.query("set statement_timeout = '10000'");
    return client;
  };
  const asOwner = async (client: PgClient) => {
    await client.query('reset role');
    await client.query("select set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claims', $2, false)",
      [ownerId, JSON.stringify({ sub: ownerId, role: 'authenticated', email: 'pgproof@example.test', is_anonymous: false })]);
    await client.query('set role authenticated');
  };
  /** A second signed-in device, closed after the test. */
  const session = async () => {
    const client = await newClient();
    opened.push(client);
    await asOwner(client);
    pids.set(client, (await client.query<{ pid: number }>('select pg_backend_pid() pid')).rows[0].pid);
    return client;
  };
  /** Starts a statement without waiting for it; the outcome never rejects unobserved. */
  const send = (client: PgClient, sql: string, args: unknown[]) => {
    const outcome = client.query(sql, args);
    void outcome.catch(() => undefined);
    return outcome;
  };
  const observeBlocking = async (waiting: PgClient, blocker: PgClient) => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const { rows } = await admin.query<{ wait_event_type: string; blockers: number[] }>(
        'select wait_event_type, pg_blocking_pids(pid) blockers from pg_stat_activity where pid=$1', [pids.get(waiting)]);
      if (rows[0]?.wait_event_type === 'Lock' && rows[0].blockers.includes(pids.get(blocker)!)) return;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('The waiting session was not blocked by the expected session');
  };

  const decision = (id: string) => JSON.stringify({ status: 'ready', requestId: id, steps: [{ stepId: 'synthetic-1',
    position: 1, action: 'Synthetic test', productId: null, productVersionId: null, toolId: null,
    toolVersionId: null, waitSeconds: null, rinse: null, reasons: ['fixture'] }] });
  const seedRun = async (client = admin) => {
    const id = crypto.randomUUID();
    await asOwner(client);
    await client.query('reset role');
    await client.query('set role strandcue_mutator');
    try {
      await client.query(`select strandcue_private.record_trusted_run($1,$2,now(),'synthetic','pgproof-synthetic','1','ready',$3::jsonb,$4::jsonb)`,
        [id, 'd'.repeat(64), JSON.stringify({ requestId: id, goal: 'basic_wash' }), decision(id)]);
    } finally { await client.query('reset role'); }
    return id;
  };
  const startSql = 'select public.start_protocol_execution($1::uuid,$2::uuid,$3::uuid,now()) result';
  const startArgs = (runId: string, executionId: string) => [crypto.randomUUID(), executionId, runId];
  const seedPlan = async () => {
    const executionId = crypto.randomUUID();
    const runId = await seedRun();
    await asOwner(admin);
    await admin.query(startSql, startArgs(runId, executionId));
    await admin.query('reset role');
    return executionId;
  };
  const confirmSql = `select public.apply_protocol_execution_command($1::uuid,$2::uuid,0,
    '{"kind":"complete-step","stepId":"synthetic-1"}'::jsonb,now()) result`;
  const stopSql = "select public.record_safety_stop($1::uuid,'plan',now()) result";
  const liftSql = 'select public.lift_safety_stops($1::uuid,$2::integer) result';
  const operation = () => [crypto.randomUUID()];
  const liftArgs = (seen = 0) => [crypto.randomUUID(), seen];

  const plan = async (executionId: string) => (await admin.query<{ status: string; step: string }>(
    `select status, execution #>> '{steps,0,state}' step from public.protocol_executions
      where user_id=$1 and execution_id=$2`, [ownerId, executionId])).rows[0];
  const live = async () => (await admin.query<{ n: number }>(`select count(*)::int n from public.protocol_executions
    where user_id=$1 and status in ('in_progress','paused')`, [ownerId])).rows[0].n;
  const openReports = async () => (await admin.query<{ n: number }>(`select count(*)::int n from public.safety_reports
    where user_id=$1 and lifted_at is null`, [ownerId])).rows[0].n;

  beforeAll(async () => {
    ({ Client } = await import('pg'));
    admin = await newClient();
    await admin.query('insert into auth.users(id,email_confirmed_at) values($1,now())', [ownerId]);
    await asOwner(admin);
    await admin.query('select public.complete_account($1,true,true)', [`pgproof_${ownerId.replaceAll('-', '').slice(0, 12)}`]);
    await admin.query('reset role');
    wasEnabled = (await admin.query<{ enabled: boolean }>('select enabled from strandcue_private.safety_stop_settings')).rows[0].enabled;
    await admin.query('update strandcue_private.safety_stop_settings set enabled=true');
  });
  afterEach(async () => {
    // Closing a session rolls its transaction back and releases its locks.
    await Promise.all(opened.splice(0).map((client) => client.end()));
    await admin.query('reset role');
    await admin.query('delete from public.safety_reports where user_id=$1', [ownerId]);
    await admin.query('delete from public.protocol_executions where user_id=$1', [ownerId]);
    await admin.query('delete from public.consent_records where user_id=$1 and purpose=$2', [ownerId, 'safety_report_details']);
  });
  afterAll(async () => {
    if (!admin) return;
    try {
      await admin.query('reset role');
      await admin.query('update strandcue_private.safety_stop_settings set enabled=$1', [wasEnabled]);
      await admin.query('delete from auth.users where id=$1', [ownerId]);
      const { rows } = await admin.query<{ n: number }>(`select (
        (select count(*) from public.profiles where user_id=$1) +
        (select count(*) from public.safety_reports where user_id=$1) +
        (select count(*) from strandcue_private.safety_lift_operations where user_id=$1) +
        (select count(*) from public.protocol_executions where user_id=$1))::int n`, [ownerId]);
      expect(rows[0].n).toBe(0);
    } finally { await admin.end(); }
  });

  it('a start racing a stop never leaves a live execution (start first)', async () => {
    const executionId = crypto.randomUUID();
    const runId = await seedRun();
    const starter = await session(), stopper = await session();
    await starter.query('begin');
    await starter.query(startSql, startArgs(runId, executionId));
    const stop = send(stopper, stopSql, operation());
    await observeBlocking(stopper, starter);
    await starter.query('commit');
    await stop;
    expect(await plan(executionId)).toMatchObject({ status: 'abandoned' });
    expect(await live()).toBe(0);
  });

  it('a start racing a stop never leaves a live execution (stop first)', async () => {
    const runId = await seedRun();
    const starter = await session(), stopper = await session();
    await stopper.query('begin');
    await stopper.query(stopSql, operation());
    const start = send(starter, startSql, startArgs(runId, crypto.randomUUID()));
    await observeBlocking(starter, stopper);
    await stopper.query('commit');
    await expect(start).rejects.toThrow(/safety-stop-open/);
    expect(await live()).toBe(0);
  });

  it('a step confirm racing a stop does not deadlock (confirm first)', async () => {
    const executionId = await seedPlan();
    const confirmer = await session(), stopper = await session();
    await confirmer.query('begin');
    await confirmer.query(confirmSql, [crypto.randomUUID(), executionId]);
    const stop = send(stopper, stopSql, operation());
    await observeBlocking(stopper, confirmer);
    await confirmer.query('commit');
    await stop;
    expect(await plan(executionId)).toEqual({ status: 'abandoned', step: 'confirmed' });
  });

  it('a step confirm racing a stop does not deadlock (stop first)', async () => {
    const executionId = await seedPlan();
    const confirmer = await session(), stopper = await session();
    await stopper.query('begin');
    await stopper.query(stopSql, operation());
    const confirm = send(confirmer, confirmSql, [crypto.randomUUID(), executionId]);
    await observeBlocking(confirmer, stopper);
    await stopper.query('commit');
    // The waiting confirm finds the plan changed underneath it.
    await expect(confirm).rejects.toThrow(/revision-conflict/);
    expect(await plan(executionId)).toEqual({ status: 'abandoned', step: 'pending' });
  });

  // No report is open here: the lift is the first the server hears of the stop.
  it('a start racing a lift is ended when it comes first', async () => {
    const executionId = crypto.randomUUID();
    const runId = await seedRun();
    const starter = await session(), lifter = await session();
    await starter.query('begin');
    await starter.query(startSql, startArgs(runId, executionId));
    const lift = send(lifter, liftSql, liftArgs());
    await observeBlocking(lifter, starter);
    await starter.query('commit');
    await lift;
    expect(await plan(executionId)).toMatchObject({ status: 'abandoned' });
  });

  it('a start racing a lift is refused when it comes second, but a new plan starts', async () => {
    const executionId = crypto.randomUUID();
    const runId = await seedRun();
    const starter = await session(), lifter = await session();
    await lifter.query('begin');
    await lifter.query(liftSql, liftArgs());
    const start = send(starter, startSql, startArgs(runId, executionId));
    await observeBlocking(starter, lifter);
    await lifter.query('commit');
    await expect(start).rejects.toThrow(/source-changed/);
    expect(await live()).toBe(0);
    await starter.query(startSql, startArgs(await seedRun(), executionId));
    expect(await plan(executionId)).toMatchObject({ status: 'in_progress' });
  });

  it('a plan saved while a lift was waiting cannot be started after it', async () => {
    const saver = await session(), lifter = await session();
    // The lift's transaction is the older one, so its start time proves nothing.
    await lifter.query('begin');
    await lifter.query('select now()');
    await saver.query('begin');
    const runId = await seedRun(saver);
    const lift = send(lifter, liftSql, liftArgs());
    await observeBlocking(lifter, saver);
    await saver.query('commit');
    await lift;
    await lifter.query('commit');
    await expect(lifter.query(startSql, startArgs(runId, crypto.randomUUID()))).rejects.toThrow(/source-changed/);
  });

  it('a step confirm racing a lift does not deadlock (confirm first)', async () => {
    const executionId = await seedPlan();
    const confirmer = await session(), lifter = await session();
    await confirmer.query('begin');
    await confirmer.query(confirmSql, [crypto.randomUUID(), executionId]);
    const lift = send(lifter, liftSql, liftArgs());
    await observeBlocking(lifter, confirmer);
    await confirmer.query('commit');
    await lift;
    expect(await plan(executionId)).toEqual({ status: 'abandoned', step: 'confirmed' });
  });

  it('a step confirm racing a lift does not deadlock (lift first)', async () => {
    const executionId = await seedPlan();
    const confirmer = await session(), lifter = await session();
    await lifter.query('begin');
    await lifter.query(liftSql, liftArgs());
    const confirm = send(confirmer, confirmSql, [crypto.randomUUID(), executionId]);
    await observeBlocking(confirmer, lifter);
    await lifter.query('commit');
    await expect(confirm).rejects.toThrow(/revision-conflict/);
    expect(await plan(executionId)).toEqual({ status: 'abandoned', step: 'pending' });
  });

  it.each(['stop', 'lift'])('a stop and a lift from two devices do not deadlock (%s first)', async (first) => {
    const executionId = await seedPlan();
    const holder = await session(), waiter = await session();
    const stop = [stopSql, operation()] as const, lift = [liftSql, liftArgs()] as const;
    const [one, two] = first === 'stop' ? [stop, lift] : [lift, stop];
    await holder.query('begin');
    await holder.query(one[0], [...one[1]]);
    const second = send(waiter, two[0], [...two[1]]);
    await observeBlocking(waiter, holder);
    await holder.query('commit');
    if (first === 'stop') await expect(second).rejects.toThrow(/safety-stop-changed/);
    else await second;
    expect(await plan(executionId)).toMatchObject({ status: 'abandoned' });
    expect(await openReports()).toBe(1);
  });

  it.each(['report', 'lift'])('a lift that saw one report never closes a second one racing it (%s first)', async (first) => {
    const reporter = await session(), lifter = await session();
    await reporter.query(stopSql, operation());
    const newer = operation();
    const [holder, waiter] = first === 'report' ? [reporter, lifter] : [lifter, reporter];
    await holder.query('begin');
    let second: Promise<unknown>;
    if (first === 'report') {
      await reporter.query(stopSql, newer);
      second = send(lifter, liftSql, liftArgs(1));
    } else {
      await lifter.query(liftSql, liftArgs(1));
      second = send(reporter, stopSql, newer);
    }
    await observeBlocking(waiter, holder);
    await holder.query('commit');
    if (first === 'report') await expect(second).rejects.toThrow(/safety-stop-changed/);
    else await second;
    const { rows } = await admin.query('select lifted_at from public.safety_reports where user_id=$1 and operation_id=$2',
      [ownerId, newer[0]]);
    expect(rows).toEqual([{ lifted_at: null }]);
    expect(await openReports()).toBe(first === 'report' ? 2 : 1);
  });

  it('confirming a plan that started while the stop was waiting does not deadlock', async () => {
    const executionId = crypto.randomUUID();
    const runId = await seedRun();
    const starter = await session(), stopper = await session(), confirmer = await session(), holder = await session();
    // An unrelated write under the shared guard keeps the stop waiting for it.
    await holder.query('reset role');
    await holder.query('begin');
    await holder.query("select pg_advisory_xact_lock_shared(hashtext('safety-stop'), hashtext($1::text))", [ownerId]);
    await starter.query('begin');
    await starter.query(startSql, startArgs(runId, executionId));
    const stop = send(stopper, stopSql, operation());
    await observeBlocking(stopper, starter);
    await starter.query('commit');
    await observeBlocking(stopper, holder);
    const confirm = send(confirmer, confirmSql, [crypto.randomUUID(), executionId]);
    await observeBlocking(confirmer, stopper);
    await holder.query('commit');
    await stop;
    await expect(confirm).rejects.toThrow(/revision-conflict|execution-terminal|safety-stop-open/);
    expect(await plan(executionId)).toEqual({ status: 'abandoned', step: 'pending' });
  });

  it.each(['save', 'withdraw'])('a details save racing a consent withdrawal keeps nothing (%s first)', async (first) => {
    const saver = await session(), withdrawer = await session();
    const consentSql = "select public.consent_set($1::uuid,'safety_report_details',$2)";
    await saver.query(consentSql, [crypto.randomUUID(), true]);
    const reportId = (await saver.query<{ result: { reportId: string } }>(stopSql, operation())).rows[0].result.reportId;
    const saveArgs = [reportId];
    const saveSql = "select public.save_safety_stop_details($1::uuid,array['swelling'],null,null)";
    const holder = first === 'save' ? saver : withdrawer;
    await holder.query('begin');
    let other: Promise<unknown>;
    if (first === 'save') {
      await saver.query(saveSql, saveArgs);
      other = send(withdrawer, consentSql, [crypto.randomUUID(), false]);
      await observeBlocking(withdrawer, saver);
    } else {
      await withdrawer.query(consentSql, [crypto.randomUUID(), false]);
      other = send(saver, saveSql, saveArgs);
      await observeBlocking(saver, withdrawer);
    }
    await holder.query('commit');
    if (first === 'save') await other;
    else await expect(other).rejects.toThrow(/consent-required/);
    const { rows } = await admin.query('select signs from public.safety_reports where id=$1', [reportId]);
    expect(rows).toEqual([{ signs: null }]);
  });

  it.each(['stop', 'lift'])('the Today service saving a run does not deadlock with a %s', async (kind) => {
    const service = await session(), device = await session(), holder = await session();
    if (kind === 'lift') {
      await asOwner(admin);
      await admin.query(stopSql, operation());
      await admin.query('reset role');
    }
    // Hold the run insert between its profile lock and the safety guard.
    await holder.query('reset role');
    await holder.query('begin');
    await holder.query('select 1 from strandcue_private.guidance_source_revisions where user_id=$1 for update', [ownerId]);
    const { rows } = await admin.query<{ revision: string }>(
      'select revision::text from strandcue_private.guidance_source_revisions where user_id=$1', [ownerId]);
    const id = crypto.randomUUID();
    await service.query('reset role');
    await service.query("select set_config('request.jwt.claim.sub','',false), set_config('request.jwt.claims','{\"role\":\"service_role\"}',false)");
    await service.query('set role service_role');
    const run = send(service, `select public.record_server_recommendation_run($1::uuid,$2::uuid,$3,now(),'synthetic',
      'pgproof-synthetic','1','ready',$4::jsonb,$5::jsonb,$6::bigint)`,
    [ownerId, id, 'e'.repeat(64), JSON.stringify({ requestId: id, goal: 'basic_wash' }), decision(id), rows[0]?.revision ?? 0]);
    await observeBlocking(service, holder);
    const change = kind === 'stop' ? send(device, stopSql, operation()) : send(device, liftSql, liftArgs(1));
    await observeBlocking(device, service);
    await holder.query('commit');
    await change;
    // The run holds the profile first, so it is judged by the state before the change.
    if (kind === 'stop') await run;
    else await expect(run).rejects.toThrow(/safety-stop-open/);
    expect(await openReports()).toBe(kind === 'stop' ? 1 : 0);
  });
});
