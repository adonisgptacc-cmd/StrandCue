import type { PGlite } from '@electric-sql/pglite';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { asUser, complete, database, USER_A } from './harness.ts';

/**
 * Deletion can be cancelled for thirty days. Nothing may be purged inside
 * that window, or the promise of cancellation is worth only as long as the
 * next scheduled worker run.
 */
async function requestDeletion(db: PGlite) {
  await asUser(db, USER_A);
  await complete(db);
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({
    sub: USER_A, role: 'authenticated', email: `${USER_A}@example.test`,
    is_anonymous: false, amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
  })]);
  await db.query('select public.deletion_request($1, $2)', [crypto.randomUUID(), 'leaving']);
}

async function requestedAgo(db: PGlite, age: string) {
  await db.exec('set session authorization postgres');
  await db.query('update public.deletion_tombstones set deleted_at = now() - $1::interval', [age]);
}

async function claim(db: PGlite) {
  await db.exec('set session authorization postgres');
  return (await db.query<{ result: unknown }>('select public.deletion_worker_claim($1) result', [crypto.randomUUID()])).rows[0].result;
}

async function profileCount(db: PGlite) {
  await db.exec('set session authorization postgres');
  return (await db.query('select * from public.profiles')).rows.length;
}

describe('account deletion cancellation window', () => {
  let db: PGlite;
  beforeAll(async () => { db = await database(); }, 120_000);
  afterEach(async () => {
    await db.exec('set session authorization postgres');
    await db.exec('delete from public.profiles');
    await db.exec('delete from public.deletion_tombstones');
    await db.exec('delete from strandcue_private.deletion_lifecycle_events');
  });
  afterAll(async () => { await db?.close(); });

  it('leaves a fresh request unclaimed so it can still be cancelled', async () => {
    await requestDeletion(db);
    expect(await claim(db)).toBeNull();
    expect(await profileCount(db)).toBe(1);
  });

  it('still waits one minute before the window closes', async () => {
    await requestDeletion(db);
    await requestedAgo(db, '29 days 23 hours 59 minutes');
    expect(await claim(db)).toBeNull();
    expect(await profileCount(db)).toBe(1);
  });

  it('claims and purges once thirty days have passed', async () => {
    await requestDeletion(db);
    await requestedAgo(db, '30 days');
    expect(await claim(db)).toMatchObject({ userId: USER_A });
    expect(await profileCount(db)).toBe(0);
  });
});
