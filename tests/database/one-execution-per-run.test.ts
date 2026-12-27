import type { PGlite } from '@electric-sql/pglite';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { asUser, complete, database, USER_A } from './harness.ts';
import { nowIso, privileged, seedRun } from './support/cue-fixtures.ts';

// HIST-07: a protocol has at most one execution session; repeating it needs a
// freshly validated protocol. Local synthetic fixtures only. The two-session
// race is covered in protocol-execution-concurrency.pg.test.ts.

const FINISHING_COMMANDS = [
  { kind: 'complete-step', stepId: 'step-1' },
  { kind: 'complete-step', stepId: 'step-2' },
  { kind: 'complete' },
];

const STATES = {
  in_progress: [],
  paused: [{ kind: 'pause' }],
  completed: FINISHING_COMMANDS,
  abandoned: [{ kind: 'abandon', reason: 'synthetic stop' }],
};

function startArgs(runId: string, executionId: string = crypto.randomUUID()) {
  return [crypto.randomUUID(), executionId, runId, nowIso()];
}

async function start(db: PGlite, args: unknown[]) {
  return (await db.query<{ result: { executionId: string; status: string } }>(
    'select public.start_protocol_execution($1,$2,$3,$4::timestamptz) result', args,
  )).rows[0].result;
}

async function apply(db: PGlite, executionId: string, commands: readonly unknown[]) {
  for (const [revision, command] of commands.entries()) {
    await db.query('select public.apply_protocol_execution_command($1,$2,$3,$4::jsonb,$5::timestamptz)',
      [crypto.randomUUID(), executionId, revision, JSON.stringify(command), nowIso()]);
  }
}

async function counts(db: PGlite) {
  return (await privileged<{ executions: number; events: number; receipts: number }>(db, `
    select (select count(*)::int from public.protocol_executions) executions,
           (select count(*)::int from public.protocol_execution_events) events,
           (select count(*)::int from strandcue_private.protocol_execution_operations) receipts
  `)).rows[0];
}

describe('one execution per recommendation run', () => {
  let db: PGlite;
  beforeAll(async () => { db = await database(); }, 120_000);
  beforeEach(async () => {
    await asUser(db, USER_A);
    await complete(db);
  });
  afterEach(async () => {
    await db.exec('set session authorization postgres');
    await db.exec('delete from public.profiles');
  });
  afterAll(async () => { await db?.close(); });

  it.each(Object.entries(STATES))(
    'refuses a second execution while the first is %s and writes nothing',
    async (status, commands) => {
      const runId = await seedRun(db, USER_A);
      const executionId = crypto.randomUUID();
      await start(db, startArgs(runId, executionId));
      await apply(db, executionId, commands);
      expect((await privileged<{ status: string }>(db,
        'select status from public.protocol_executions where execution_id=$1', [executionId])).rows[0].status).toBe(status);
      const before = await counts(db);

      await expect(start(db, startArgs(runId))).rejects.toThrow('run-already-executed');

      expect(await counts(db)).toEqual(before);
    },
  );

  it.each(Object.entries(STATES))(
    'still replays the original start receipt after the execution is %s',
    async (_status, commands) => {
      const runId = await seedRun(db, USER_A);
      const executionId = crypto.randomUUID();
      const args = startArgs(runId, executionId);
      const receipt = await start(db, args);
      await apply(db, executionId, commands);
      const before = await counts(db);

      expect(await start(db, args)).toEqual(receipt);

      expect(await counts(db)).toEqual(before);
    },
  );

  it('keeps execution-conflict for a new operation reusing the same execution id', async () => {
    const runId = await seedRun(db, USER_A);
    const executionId = crypto.randomUUID();
    await start(db, startArgs(runId, executionId));

    await expect(start(db, startArgs(runId, executionId))).rejects.toThrow('execution-conflict');
  });

  it('starts a freshly generated run after the previous one was abandoned', async () => {
    const executionId = crypto.randomUUID();
    await start(db, startArgs(await seedRun(db, USER_A), executionId));
    await apply(db, executionId, STATES.abandoned);

    await expect(start(db, startArgs(await seedRun(db, USER_A)))).resolves.toMatchObject({ status: 'in_progress' });
  });
});
