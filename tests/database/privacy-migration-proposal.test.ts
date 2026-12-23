import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cp, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { asUser, complete, database, USER_A, USER_B } from './harness.ts';

// Tests the unapproved SQL in docs/ against disposable databases only. After
// approval the SQL moves to supabase/migrations/ and applyProposal goes away.
const PACKAGE = 'docs/verification/2026-12-23-privacy-migration';
const applyFile = async (db: PGlite, name: string) => {
  await db.exec('set session authorization postgres');
  await db.exec(await readFile(join(PACKAGE, name), 'utf8'));
};

async function freshAuth(db: PGlite, userId: string) {
  await asUser(db, userId);
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({
    sub: userId, role: 'authenticated', email: `${userId}@example.test`, is_anonymous: false,
    amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
  })]);
}
const exportRequest = (db: PGlite, format: string, operationId: string = crypto.randomUUID()) =>
  db.query('select public.export_request($1, $2) result', [operationId, format]);
async function asAdmin<Row>(db: PGlite, sql: string) {
  await db.exec('set session authorization postgres');
  return (await db.query<Row>(sql)).rows;
}
const setLimit = (db: PGlite, mb: number) => asAdmin(db,
  `update public.strandcue_config set value = '["${mb}"]' where key = 'max_export_size_mb'`);
// About 5 MB of JSON that compresses to well under 1 MB.
const bulk = (db: PGlite) => asAdmin(db, `insert into public.consent_records(user_id, purpose, granted)
  select '${USER_A}', 'product_analytics', true from generate_series(1, 20000)`);
const seedChildren = async (db: PGlite) => {
  for (const [table, extra, value] of [['activity_products', '', ''], ['activity_tools', '', ''],
    ['activity_heat_events', ', method, wet_dry_state', ", 'dryer', 'dry'"]]) {
    await asAdmin(db, `insert into public.${table}(owner, activity_id${extra})
      values ('${USER_A}', gen_random_uuid()${value})`);
  }
};
const CHILD_TABLES = ['activity_products', 'activity_tools', 'activity_heat_events'];
const childPolicies = (db: PGlite) => asAdmin<{ tablename: string; qual: string }>(db,
  `select tablename, qual from pg_policies where tablename in ('${CHILD_TABLES.join("','")}')
     and cmd = 'SELECT' order by 1`);
const deletePrivileges = (db: PGlite) => asAdmin<{ jobs: boolean; operations: boolean }>(db,
  `select has_table_privilege('strandcue_mutator', 'public.export_jobs', 'DELETE') jobs,
     has_table_privilege('strandcue_mutator', 'strandcue_private.export_operations', 'DELETE') operations`);

describe('privacy migration proposal', () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await database();
    await applyFile(db, 'proposed-migration.sql');
  }, 60_000);
  beforeEach(async () => {
    await asAdmin(db, 'delete from public.profiles');
    await asAdmin(db, 'delete from public.consent_records');
    await asAdmin(db, 'delete from public.deletion_tombstones');
    await asAdmin(db, `insert into public.strandcue_config(key, value) values ('max_export_size_mb', '["50"]')
      on conflict (key) do update set value = excluded.value`);
    await asUser(db, USER_A);
  });
  afterAll(async () => { await db?.close(); });

  it.each(['json', 'csv'])('limits %s exports by serialized bytes and leaves no rows behind', async format => {
    await complete(db);
    await bulk(db);
    await setLimit(db, 1);
    await freshAuth(db, USER_A);
    await expect(exportRequest(db, format)).rejects.toThrow(/payload-too-large/);
    expect(await asAdmin(db, 'select id from public.export_jobs')).toEqual([]);
    expect(await asAdmin(db, 'select operation_id from strandcue_private.export_operations')).toEqual([]);
  });

  it.each(['json', 'csv'])('allows a %s export under the limit, and replays it', async format => {
    await complete(db);
    await freshAuth(db, USER_A);
    const operation = crypto.randomUUID();
    const first = await exportRequest(db, format, operation);
    expect((await exportRequest(db, format, operation)).rows).toEqual(first.rows);
  });

  it('falls back to 50 MB when the config row is missing', async () => {
    await asAdmin(db, `delete from public.strandcue_config where key = 'max_export_size_mb'`);
    expect(await asAdmin<{ bytes: string | number }>(db,
      'select strandcue_private.get_max_export_size_bytes() bytes')).toEqual([{ bytes: 52428800 }]);
  });

  it('removes the delete grants the old cleanup needed', async () => {
    expect(await deletePrivileges(db)).toEqual([{ jobs: false, operations: false }]);
  });

  it('requires an active account on every owner read policy except consent and tombstones', async () => {
    const open = await asAdmin<{ tablename: string }>(db,
      `select distinct tablename from pg_policies where schemaname = 'public'
         and 'authenticated' = any(roles) and cmd in ('SELECT', 'ALL')
         and qual <> 'true' and qual not like '%account_status%' order by 1`);
    expect(open.map(row => row.tablename)).toEqual(['consent_records', 'deletion_tombstones']);
  });

  it('hides activity child rows while deleting and returns them after cancel', async () => {
    await complete(db);
    await asAdmin(db, `set session_replication_role = replica`);
    // Foreign keys are off for these three fixture rows only.
    await seedChildren(db);
    await asAdmin(db, `set session_replication_role = origin`);
    const counts = async () => {
      const result: number[] = [];
      for (const table of CHILD_TABLES) result.push((await db.query(`select 1 from public.${table}`)).rows.length);
      return result;
    };
    await freshAuth(db, USER_B);
    expect(await counts()).toEqual([0, 0, 0]);
    await freshAuth(db, USER_A);
    expect(await counts()).toEqual([1, 1, 1]);
    await db.query(`select public.deletion_request($1, 'leaving')`, [crypto.randomUUID()]);
    expect(await counts()).toEqual([0, 0, 0]);
    expect((await db.query('select 1 from public.deletion_tombstones')).rows).toHaveLength(1);
    await db.query('select public.deletion_cancel()');
    expect(await counts()).toEqual([1, 1, 1]);
  });

  it('rolls back to the current definitions', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'strandcue-proposal-'));
    try {
      await cp('supabase/migrations', directory, { recursive: true });
      await cp(join(PACKAGE, 'proposed-migration.sql'), join(directory, '90000000000000_proposal.sql'));
      await cp(join(PACKAGE, 'rollback.sql'), join(directory, '90000000000001_rollback.sql'));
      const before = await database();
      const after = await database(directory);
      try {
        expect(await childPolicies(after)).toEqual(await childPolicies(before));
        expect(await deletePrivileges(after)).toEqual(await deletePrivileges(before));
        const source = `select prosrc from pg_proc where proname in ('request_export', 'get_max_export_size_bytes') order by proname`;
        const normalised = async (target: PGlite) => (await asAdmin<{ prosrc: string }>(target, source))
          .map(row => row.prosrc.replace(/\r/g, ''));
        expect(await normalised(after)).toEqual(await normalised(before));
      } finally { await before.close(); await after.close(); }
    } finally { await rm(directory, { recursive: true, force: true }); }
  }, 120_000);

  // Hosted migrations do not run as a superuser. Same setup as migration.test.ts.
  it('applies and rolls back as a non-superuser migration administrator', async () => {
    const admin = new PGlite();
    try {
      await admin.exec(`
        create role anon nologin;
        create role authenticated nologin;
        create role service_role nologin;
        create role migration_admin login createrole;
        grant create on database postgres to migration_admin;
        grant all on schema public to migration_admin with grant option;
        create schema auth authorization migration_admin;
        set session authorization migration_admin;
        create table auth.users(id uuid primary key, email_confirmed_at timestamptz);
        create function auth.uid() returns uuid language sql stable as $$
          select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
        $$;
        reset session authorization;
      `);
      const files = (await readdir('supabase/migrations')).filter(name => name.endsWith('.sql')).sort()
        .map(name => join('supabase/migrations', name));
      for (const file of [...files, join(PACKAGE, 'proposed-migration.sql'), join(PACKAGE, 'rollback.sql')]) {
        // The catalogue seed is data under forced RLS, so the owner context applies it.
        const role = file.includes('basic_wash_catalogue_seed') ? 'postgres' : 'migration_admin';
        await admin.exec(`set session authorization ${role}`);
        await admin.exec(await readFile(file, 'utf8'));
      }
      await admin.exec('reset session authorization');
      // The helper reads a forced-RLS table as its owner; a hidden row would
      // silently fall back to 50 MB.
      await admin.exec(`update public.strandcue_config set value = '["7"]' where key = 'max_export_size_mb'`);
      await admin.exec(await readFile(join(PACKAGE, 'proposed-migration.sql'), 'utf8').then(
        sql => `set session authorization migration_admin; ${sql}; set session authorization migration_admin;`));
      expect((await admin.query('select strandcue_private.get_max_export_size_bytes() bytes')).rows)
        .toEqual([{ bytes: 7 * 1024 * 1024 }]);
      await admin.exec('reset session authorization');
      expect((await admin.query(`select pg_has_role('migration_admin', 'strandcue_mutator', 'SET') can_set,
        has_schema_privilege('strandcue_mutator', 'strandcue_private', 'CREATE') can_create`)).rows)
        .toEqual([{ can_set: false, can_create: false }]);
    } finally { await admin.close(); }
  }, 120_000);
});
