import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';

import { asUser, database, UNVERIFIED, USER_A, USER_B } from './harness.ts';

// The versions the server records are the effective dates of the published pages.
const PRIVACY_NOTICE_VERSION = '2026-12-26';
const TERMS_VERSION = '2026-10-08';

let db: PGlite;

async function complete(username: string, agreed: boolean) {
  return db.query<{ result: Record<string, unknown> }>(
    'select public.complete_account($1,$2,$3) result', [username, true, agreed]);
}

async function profileCount(owner = USER_A) {
  await db.exec('set session authorization postgres');
  const result = await db.query<{ count: number }>(
    'select count(*)::integer count from public.profiles where user_id=$1::uuid', [owner]);
  return result.rows[0]?.count ?? 0;
}

describe('verified account agreement', () => {
  beforeAll(async () => { db = await database(); }, 60_000);
  afterAll(async () => { await db?.close(); });

  it.each([['privacy', PRIVACY_NOTICE_VERSION], ['terms', TERMS_VERSION]])(
    'records the effective date of the published %s page', async (page, version) => {
      const html = await readFile(`website/public/${page}/index.html`, 'utf8');
      expect(html).toContain(`Effective date: <time datetime="${version}">`);
    });

  it('closes the old account completion signature before any profile is created', async () => {
    const privilege = await db.query<{ executable: boolean }>(`select
      has_function_privilege('authenticated',
        'strandcue_private.complete_account(text,boolean)', 'EXECUTE') executable`);
    expect(privilege.rows[0]?.executable).toBe(false);
    await asUser(db, USER_B);
    await expect(db.query('select public.complete_account($1,$2)', ['alice_b', true]))
      .rejects.toThrow();
    expect(await profileCount(USER_B)).toBe(0);
  });

  it('requires explicit agreement before writing a profile or consent', async () => {
    await asUser(db, USER_A);
    await expect(complete('alice_a', false)).rejects.toThrow(/agreement-required/);
    expect(await profileCount()).toBe(0);
    const result = await db.query<{ count: number }>(
      'select count(*)::integer count from public.consent_records where user_id=$1::uuid', [USER_A]);
    expect(result.rows[0]?.count).toBe(0);
  });

  it('creates one server-versioned consent record with the verified profile', async () => {
    await asUser(db, USER_A);
    const result = await complete('alice_a', true);
    expect(result.rows[0]?.result).toMatchObject({ userId: USER_A, username: 'alice_a' });
    await db.exec('set session authorization postgres');
    const records = await db.query<{
      purpose: string; granted: boolean; privacy_notice_version: string; terms_version: string;
    }>(`select purpose,granted,privacy_notice_version,terms_version
      from public.consent_records where user_id=$1::uuid`, [USER_A]);
    expect(records.rows).toEqual([{
      purpose: 'hair_passport_processing', granted: true,
      privacy_notice_version: PRIVACY_NOTICE_VERSION, terms_version: TERMS_VERSION,
    }]);
    expect(await profileCount()).toBe(1);
  });

  it('does not append another initial record for a successful retry', async () => {
    await asUser(db, USER_A);
    await complete('alice_a', true);
    await complete('alice_a', true);
    await db.exec('set session authorization postgres');
    const result = await db.query<{ count: number }>(`select count(*)::integer count
      from public.consent_records where user_id=$1::uuid and purpose='hair_passport_processing'`, [USER_A]);
    expect(result.rows[0]?.count).toBe(1);
  });

  it('rolls back profile and passport when the consent append fails', async () => {
    await db.exec('set session authorization postgres');
    await db.exec(`create function strandcue_private.reject_agreement_test()
      returns trigger language plpgsql as $$ begin
        if new.user_id='${USER_B}'::uuid then raise exception 'forced-consent-failure'; end if;
        return new;
      end $$;
      create trigger reject_agreement_test before insert on public.consent_records
        for each row execute function strandcue_private.reject_agreement_test();`);
    try {
      await asUser(db, USER_B);
      await expect(complete('alice_b', true)).rejects.toThrow(/forced-consent-failure/);
      await db.exec('set session authorization postgres');
      const state = await db.query<{ profiles: number; passports: number; consents: number }>(
        `select
          (select count(*)::integer from public.profiles where user_id=$1::uuid) profiles,
          (select count(*)::integer from public.hair_passports where user_id=$1::uuid) passports,
          (select count(*)::integer from public.consent_records where user_id=$1::uuid) consents`,
        [USER_B]);
      expect(state.rows[0]).toEqual({ profiles: 0, passports: 0, consents: 0 });
    } finally {
      await db.exec('set session authorization postgres');
      await db.exec('drop trigger reject_agreement_test on public.consent_records; drop function strandcue_private.reject_agreement_test()');
    }
  });

  it('rejects an unverified session and hides another owner record', async () => {
    await asUser(db, UNVERIFIED);
    await expect(complete('unverified_a', true)).rejects.toThrow(/email-not-verified/);
    await asUser(db, USER_A);
    await complete('alice_a', true);
    await asUser(db, USER_B);
    const result = await db.query('select * from public.consent_records');
    expect(result.rows).toEqual([]);
  });
});
