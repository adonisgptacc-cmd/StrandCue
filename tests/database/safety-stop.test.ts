import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';

import {
  SafetySignSchema, SafetyStopStateSchema, SafetySurfaceSchema,
} from '../../packages/domain/src/index.ts';
import { asUser, complete, database, UNVERIFIED, USER_A, USER_B } from './harness.ts';

let db: PGlite;

async function record(operationId: string = crypto.randomUUID(), surface = 'check_in',
  reportedAt = new Date().toISOString()) {
  return (await db.query<{ result: any }>(
    'select public.record_safety_stop($1,$2,$3::timestamptz) result',
    [operationId, surface, reportedAt],
  )).rows[0]!.result;
}

/** Lifts with the number of reports there are now, unless told another. */
async function lift(operationId: string = crypto.randomUUID(), seen?: number | null) {
  const { rows } = await db.query<{ result: any }>('select public.lift_safety_stops($1,$2) result',
    [operationId, seen === undefined ? (await state()).reports : seen]);
  // The test database's clock counts whole milliseconds: let it move on, so
  // that what comes next is not stamped at the same moment as this lift.
  await new Promise(resolve => setTimeout(resolve, 5));
  return rows[0]!.result;
}

async function state() {
  const result = (await db.query<{ result: unknown }>(
    'select public.get_safety_stop_state() result')).rows[0]!.result;
  return SafetyStopStateSchema.parse(result);
}

async function asPostgres(sql: string, params: unknown[] = []) {
  await db.exec('set session authorization postgres');
  return (await db.query<any>(sql, params)).rows;
}

const setEnabled = (enabled: boolean) =>
  asPostgres('update strandcue_private.safety_stop_settings set enabled=$1', [enabled]);

describe('safety stop: record and lift', () => {
  beforeAll(async () => {
    db = await database();
    await asUser(db, USER_A);
    await complete(db, 'alice_a');
    await asUser(db, USER_B);
    await complete(db, 'alice_b');
  }, 60_000);
  beforeEach(async () => {
    await asPostgres('delete from public.safety_reports');
    await asPostgres('delete from strandcue_private.safety_lift_operations');
    await asPostgres('delete from public.deletion_tombstones');
    await asPostgres("update public.profiles set account_status='active'");
    await setEnabled(true);
    await asUser(db, USER_A);
  });
  afterAll(async () => { await db?.close(); });

  it('names exactly the reviewed signs and surfaces', () => {
    expect(SafetySignSchema.options).toEqual(['severe-burning', 'swelling',
      'breathing-difficulty', 'eye-exposure', 'open-wound', 'sudden-patchy-loss']);
    expect(SafetySurfaceSchema.options).toEqual(['check_in', 'plan', 'cue_check']);
  });

  it('ships switched off, with exactly one settings row', async () => {
    const fresh = await database();
    try {
      const rows = await fresh.query('select enabled from strandcue_private.safety_stop_settings');
      expect(rows.rows).toEqual([{ enabled: false }]);
    } finally {
      await fresh.close();
    }
  }, 60_000);

  it('refuses to record while switched off', async () => {
    await setEnabled(false);
    await asUser(db, USER_A);
    await expect(record()).rejects.toThrow(/safety-stop-disabled/);
    expect(await state()).toEqual({ enabled: false, open: false, openSince: null, lastLiftedAt: null, reports: 0 });
  });

  it('still reads and lifts an open stop after being switched off', async () => {
    await record();
    await setEnabled(false);
    await asUser(db, USER_A);
    expect(await state()).toMatchObject({ enabled: false, open: true });
    expect(await lift()).toMatchObject({ lifted: 1, state: { open: false } });
  });

  it('records once per operation id', async () => {
    const operationId = crypto.randomUUID();
    const first = await record(operationId);
    const second = await record(operationId);
    expect(second.reportId).toBe(first.reportId);
    expect(SafetyStopStateSchema.parse(first.state)).toMatchObject({ enabled: true, open: true });
    expect(first.state.openSince).not.toBeNull();
    const rows = await asPostgres('select id from public.safety_reports');
    expect(rows).toEqual([{ id: first.reportId }]);
  });

  it('accepts each surface, without details, and no other', async () => {
    for (const surface of SafetySurfaceSchema.options) await record(crypto.randomUUID(), surface);
    await expect(record(crypto.randomUUID(), 'settings')).rejects.toThrow(/invalid-operation/);
    const rows = await asPostgres(`select surface,signs,execution_id,user_product_id,
      product_version_id,lifted_at from public.safety_reports order by surface`);
    expect(rows.map((row) => row.surface)).toEqual(['check_in', 'cue_check', 'plan']);
    for (const row of rows) {
      expect(row).toMatchObject({ signs: null, execution_id: null, user_product_id: null,
        product_version_id: null, lifted_at: null });
    }
  });

  it('a second report is accepted and one lift closes both', async () => {
    await record(crypto.randomUUID(), 'check_in', '2026-01-02T00:00:00Z');
    const second = await record(crypto.randomUUID(), 'plan', '2026-01-03T00:00:00Z');
    expect(Date.parse(second.state.openSince)).toBe(Date.parse('2026-01-02T00:00:00Z'));
    const result = await lift();
    expect(result).toEqual({ lifted: 2, state: { enabled: true, open: false, openSince: null,
      lastLiftedAt: expect.any(String), reports: 2 } });
  });

  it('counts every report, lifted or not, and says which call added one', async () => {
    const operationId = crypto.randomUUID();
    expect(await record(operationId)).toMatchObject({ added: true, state: { reports: 1 } });
    expect(await record(operationId)).toMatchObject({ added: false, state: { reports: 1 } });
    expect(await lift()).toMatchObject({ state: { open: false, reports: 1 } });
    expect(await record(operationId)).toMatchObject({ added: false, state: { open: false, reports: 1 } });
    expect(await record()).toMatchObject({ added: true, state: { open: true, reports: 2 } });
    expect((await state()).reports).toBe(2);
    await asUser(db, USER_B);
    expect((await state()).reports).toBe(0);
  });

  it('a lift that did not see the newest report is refused and changes nothing', async () => {
    const operationId = crypto.randomUUID();
    const seen = (await record()).state.reports;
    await record();
    for (const wrong of [seen, 0, 3]) {
      await expect(lift(operationId, wrong)).rejects.toMatchObject({ message: 'safety-stop-changed', code: 'P0001' });
    }
    expect(await state()).toMatchObject({ open: true, lastLiftedAt: null, reports: 2 });
    expect(await asPostgres('select id from public.safety_reports where lifted_at is null')).toHaveLength(2);
    expect(await asPostgres('select 1 from strandcue_private.safety_lift_operations')).toEqual([]);
    await asUser(db, USER_A);
    // Nothing was saved for the operation, so it can still be used.
    expect(await lift(operationId, 2)).toMatchObject({ lifted: 2, state: { open: false, reports: 2 } });
  });

  it('refuses a lift that does not say what it saw', async () => {
    await record();
    for (const seen of [null, -1]) {
      await expect(lift(crypto.randomUUID(), seen)).rejects.toMatchObject({ message: 'invalid-operation', code: '22023' });
    }
    expect(await state()).toMatchObject({ open: true });
  });

  it('has no lift that skips the count', async () => {
    const rows = await asPostgres(`select pg_get_function_identity_arguments(oid) args from pg_proc
      where proname='lift_safety_stops'`);
    expect(rows).toEqual(Array(2).fill({ args: 'p_operation_id uuid, p_seen_reports integer' }));
  });

  it('tells every device when the last lift was', async () => {
    expect((await record()).state.lastLiftedAt).toBeNull();
    const first = (await lift()).state.lastLiftedAt;
    const [row] = await asPostgres('select lifted_at from public.safety_reports');
    expect(Date.parse(first)).toBe(row.lifted_at.getTime());
    await asUser(db, USER_A);
    expect((await state()).lastLiftedAt).toBe(first);
    expect((await record()).state.lastLiftedAt).toBe(first);
    const second = (await lift()).state.lastLiftedAt;
    expect(Date.parse(second)).toBeGreaterThan(Date.parse(first));
    // A lift counts even when the server had no stop to close.
    const third = (await lift()).state.lastLiftedAt;
    expect(Date.parse(third)).toBeGreaterThan(Date.parse(second));
    await asUser(db, USER_B);
    expect((await state()).lastLiftedAt).toBeNull();
  });

  it('a replayed lift does not close a later stop', async () => {
    const operationId = crypto.randomUUID();
    await record();
    expect((await lift(operationId)).lifted).toBe(1);
    await record();
    for (const seen of [0, 1, 2]) {
      expect(await lift(operationId, seen)).toMatchObject({ lifted: 1, state: { open: true, reports: 2 } });
    }
  });

  it('clamps a future reported_at to now', async () => {
    await record(crypto.randomUUID(), 'check_in', '2100-01-01T00:00:00Z');
    const [row] = await asPostgres('select reported_at <= now() clamped from public.safety_reports');
    expect(row).toEqual({ clamped: true });
  });

  it('refuses a reported_at that is not a real time', async () => {
    for (const value of ['-infinity', 'infinity']) {
      await expect(record(crypto.randomUUID(), 'check_in', value)).rejects.toThrow(/invalid-operation/);
    }
    expect(await asPostgres('select id from public.safety_reports')).toEqual([]);
  });

  it('another owner reads nothing and lifts nothing', async () => {
    await record();
    expect((await db.query('select id from public.safety_reports')).rows).toHaveLength(1);
    await asUser(db, USER_B);
    expect((await db.query('select * from public.safety_reports')).rows).toEqual([]);
    expect(await state()).toMatchObject({ open: false });
    expect((await lift()).lifted).toBe(0);
    await asUser(db, USER_A);
    expect(await state()).toMatchObject({ open: true });
  });

  it('direct insert and update are denied', async () => {
    await record();
    await expect(db.query(`insert into public.safety_reports(user_id,operation_id,reported_at,surface)
      values($1,$2,now(),'plan')`, [USER_A, crypto.randomUUID()])).rejects.toThrow(/permission denied/);
    await expect(db.query('update public.safety_reports set lifted_at=now()'))
      .rejects.toThrow(/permission denied/);
    await expect(db.query('delete from public.safety_reports')).rejects.toThrow(/permission denied/);
    await expect(db.query('update strandcue_private.safety_stop_settings set enabled=false'))
      .rejects.toThrow(/permission denied/);
  });

  it('an unverified or deleting account is refused', async () => {
    const calls = [record, () => lift(crypto.randomUUID(), 0), state];
    await asUser(db, UNVERIFIED);
    for (const call of calls) await expect(call()).rejects.toThrow(/account-not-active/);
    await asPostgres("update public.profiles set account_status='deleting' where user_id=$1", [USER_A]);
    await asUser(db, USER_A);
    for (const call of calls) await expect(call()).rejects.toThrow(/account-not-active/);
    expect((await db.query('select * from public.safety_reports')).rows).toEqual([]);
  });

  it('refuses anonymous callers', async () => {
    await asUser(db, null);
    await expect(record()).rejects.toThrow(/permission denied/);
    await expect(lift(crypto.randomUUID(), 0)).rejects.toThrow(/permission denied/);
    await expect(state()).rejects.toThrow(/permission denied/);
  });
});
