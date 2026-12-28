import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';

import { asUser, complete, database, UNVERIFIED, USER_A, USER_B } from './harness.ts';

const DAY = JSON.stringify({ precision: 'day', value: '2026-01-01' });
const VERSION = 'b0000000-0000-4000-8000-000000000002';
const PURPOSE = 'safety_report_details';

let db: PGlite;

async function asPostgres(sql: string, params: unknown[] = []) {
  await db.exec('set session authorization postgres');
  return (await db.query<any>(sql, params)).rows;
}

/** Runs a query as the migration role and returns to the given owner. */
async function peek(sql: string, owner = USER_A) {
  const rows = await asPostgres(sql);
  await asUser(db, owner);
  return rows;
}

async function freshAuth(userId: string) {
  await asUser(db, userId);
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({
    sub: userId, role: 'authenticated', email: `${userId}@example.test`, is_anonymous: false,
    amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }],
  })]);
}

const consent = async (granted: boolean, operationId: string = crypto.randomUUID()) =>
  (await db.query<any>('select public.consent_set($1,$2,$3) result',
    [operationId, PURPOSE, granted])).rows[0].result;

const report = async (surface = 'check_in') =>
  (await db.query<any>('select public.record_safety_stop($1,$2,now()) result',
    [crypto.randomUUID(), surface])).rows[0].result.reportId as string;

const save = async (reportId: string, signs: unknown, productId: string | null = null,
  executionId: string | null = null) =>
  (await db.query<any>('select public.save_safety_stop_details($1,$2::text[],$3,$4) result',
    [reportId, signs, productId, executionId])).rows[0].result;

const stored = (reportId: string) => peek(`select signs,user_product_id,product_version_id,
  execution_id,lifted_at from public.safety_reports where id='${reportId}'`).then((rows) => rows[0]);

const EMPTY = { signs: null, user_product_id: null, product_version_id: null, execution_id: null };

/** A shelf item linked to a catalogue version, as the owner's shelf row. */
async function shelfItem(owner: string) {
  const id = crypto.randomUUID();
  await asUser(db, owner);
  await db.query(`select public.shelf_add($1,$2,null,'Brand','Name','shampoo','available',null,$3::jsonb)`,
    [crypto.randomUUID(), id, DAY]);
  await asPostgres('update public.user_products set version_id=$2 where id=$1', [id, VERSION]);
  await asUser(db, owner);
  return id;
}

/** A started plan, made the way the Today service and the app make one. */
async function plan(owner: string) {
  const runId = crypto.randomUUID();
  const executionId = crypto.randomUUID();
  const decision = { status: 'ready', requestId: runId, steps: [{ stepId: 'step-1', position: 1,
    action: 'Test action', productId: null, productVersionId: null, toolId: null, toolVersionId: null,
    waitSeconds: null, rinse: null, reasons: ['test reason'] }] };
  await asPostgres(`select set_config('request.jwt.claim.sub',$1,false)`, [owner]);
  await db.exec('set session authorization strandcue_mutator');
  await db.query(`select strandcue_private.record_trusted_run($1,$2,now(),'1','bundle-synthetic','1','ready',$3::jsonb,$4::jsonb)`,
    [runId, 'd'.repeat(64), JSON.stringify({ requestId: runId, goal: 'basic_wash' }), JSON.stringify(decision)]);
  await asUser(db, owner);
  await db.query('select public.start_protocol_execution($1,$2,$3,now())',
    [crypto.randomUUID(), executionId, runId]);
  return executionId;
}

async function exported(format: 'json' | 'csv', operationId: string = crypto.randomUUID()) {
  await freshAuth(USER_A);
  const receipt = (await db.query<any>('select public.export_request($1,$2) result',
    [operationId, format])).rows[0].result;
  const document = (await db.query<any>('select public.export_download($1) result',
    [receipt.jobId])).rows[0].result.document;
  return { receipt, document };
}

describe('safety stop: consented report details', () => {
  beforeAll(async () => {
    db = await database();
    await db.exec(`
      insert into public.brands(id,name) values ('b0000000-0000-4000-8000-000000000000','Synthetic');
      insert into public.products(id,brand_id,name,category,market) values
        ('b0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000000','Synthetic Shampoo','shampoo','ZA');
      insert into public.product_versions(id,product_id,market,structured_directions,lifecycle) values
        ('${VERSION}','b0000000-0000-4000-8000-000000000001','ZA','{}','active');
    `);
    await asUser(db, USER_A);
    await complete(db, 'alice_a');
    await asUser(db, USER_B);
    await complete(db, 'alice_b');
  }, 60_000);
  beforeEach(async () => {
    await asPostgres('delete from public.safety_reports');
    await asPostgres('delete from public.protocol_executions');
    await asPostgres(`delete from public.consent_records where purpose='${PURPOSE}'`);
    await asPostgres('update strandcue_private.safety_stop_settings set enabled=true');
    await asUser(db, USER_A);
  });
  afterAll(async () => { await db?.close(); });

  it('refuses details without granted consent and leaves the report unchanged', async () => {
    const id = await report();
    await expect(save(id, ['swelling'])).rejects.toThrow(/consent-required/);
    await consent(true);
    await consent(false);
    await expect(save(id, ['swelling'])).rejects.toThrow(/consent-required/);
    expect(await stored(id)).toMatchObject(EMPTY);
  });

  it('stores signs, product, version and plan', async () => {
    const product = await shelfItem(USER_A);
    const execution = await plan(USER_A);
    const id = await report('plan');
    await consent(true);
    expect(await save(id, ['swelling', 'open-wound'], product, execution)).toEqual({ reportId: id });
    expect(await stored(id)).toEqual({ signs: ['swelling', 'open-wound'], user_product_id: product,
      product_version_id: VERSION, execution_id: execution, lifted_at: null });
    // A later save replaces every detail.
    await save(id, ['eye-exposure']);
    expect(await stored(id)).toMatchObject({ ...EMPTY, signs: ['eye-exposure'] });
  });

  it.each([
    ['an unknown sign', ['swelling', 'itching']],
    ['an empty list', []],
    ['no list', null],
    ['a repeated sign', ['swelling', 'swelling']],
    ['a null sign', ['swelling', null]],
    ['a nested list', [['swelling']]],
  ])('refuses %s', async (_name, signs) => {
    const id = await report();
    await consent(true);
    await expect(save(id, signs)).rejects.toThrow(/invalid-sign/);
    expect(await stored(id)).toMatchObject(EMPTY);
  });

  it("refuses another owner's report, product or plan", async () => {
    const product = await shelfItem(USER_B);
    const execution = await plan(USER_B);
    const foreign = await report();
    await asUser(db, USER_A);
    const id = await report();
    await consent(true);
    await expect(save(foreign, ['swelling'])).rejects.toThrow(/report-not-found/);
    await expect(save(id, ['swelling'], product)).rejects.toThrow(/unknown-shelf-item/);
    await expect(save(id, ['swelling'], null, execution)).rejects.toThrow(/execution-not-found/);
    expect(await stored(id)).toMatchObject(EMPTY);
    expect(await stored(foreign)).toMatchObject(EMPTY);
  });

  it('is refused to anonymous, unverified and direct writers', async () => {
    const id = await report();
    await expect(db.query(`update public.safety_reports set signs='{swelling}'`))
      .rejects.toThrow(/permission denied/);
    await asUser(db, UNVERIFIED);
    await expect(save(id, ['swelling'])).rejects.toThrow(/account-not-active/);
    await asUser(db, null);
    await expect(save(id, ['swelling'])).rejects.toThrow(/permission denied/);
  });

  it('withdrawal clears the details of every report and leaves stops as they were', async () => {
    const product = await shelfItem(USER_A);
    const execution = await plan(USER_A);
    await consent(true);
    const lifted = await report('plan');
    await save(lifted, ['swelling'], product, execution);
    await db.query('select public.lift_safety_stops($1,1)', [crypto.randomUUID()]);
    const open = await report();
    await save(open, ['open-wound'], product);
    await asUser(db, USER_B);
    await consent(true);
    const theirs = await report();
    await save(theirs, ['swelling']);
    await asUser(db, USER_A);
    const before = [await stored(lifted), await stored(open)];

    const operationId = crypto.randomUUID();
    await consent(false, operationId);
    expect(await stored(lifted)).toEqual({ ...EMPTY, lifted_at: before[0].lifted_at });
    expect(before[0].lifted_at).not.toBeNull();
    expect(await stored(open)).toEqual({ ...EMPTY, lifted_at: null });
    expect(await stored(theirs)).toMatchObject({ signs: ['swelling'] });

    // Replaying that withdrawal does not clear details saved under a later grant.
    await consent(true);
    await save(open, ['swelling']);
    await consent(false, operationId);
    expect(await stored(open)).toMatchObject({ signs: ['swelling'] });
  });

  it('withdrawing another purpose clears nothing', async () => {
    const id = await report();
    await consent(true);
    await save(id, ['swelling']);
    await db.query(`select public.consent_set($1,'product_analytics',false)`, [crypto.randomUUID()]);
    expect(await stored(id)).toMatchObject({ signs: ['swelling'] });
  });

  it("exports the owner's reports in both shapes and replays unchanged", async () => {
    const product = await shelfItem(USER_A);
    await asUser(db, USER_B);
    await consent(true);
    const theirs = await report();
    await save(theirs, ['eye-exposure']);
    await asUser(db, USER_A);
    await consent(true);
    const without = await exported('json');
    const id = await report('cue_check');
    await save(id, ['swelling', 'open-wound'], product);

    const jsonOperation = crypto.randomUUID();
    const json = await exported('json', jsonOperation);
    expect(json.document.schemaVersions).toMatchObject({ export: 10, safetyReports: 1 });
    expect(json.document.safetyReports).toEqual([expect.objectContaining({
      id, surface: 'cue_check', signs: ['swelling', 'open-wound'], user_product_id: product,
      product_version_id: VERSION, execution_id: null, lifted_at: null,
    })]);
    expect(json.receipt.recordCount).toBe(without.receipt.recordCount + 1);
    expect(JSON.stringify(json.document)).not.toContain(theirs);
    expect(JSON.stringify(json.document)).not.toContain(USER_B);
    expect(JSON.stringify(json.document.safetyReports)).not.toContain('operation_id');

    const csvOperation = crypto.randomUUID();
    const csv = await exported('csv', csvOperation);
    const lines = csv.document.files['safety_reports.csv'].split('\n');
    expect(lines[0]).toBe('id,user_id,reported_at,surface,execution_id,signs,user_product_id,product_version_id,lifted_at');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('"{swelling,open-wound}"');
    expect(csv.document.files['schema_versions.csv']).toContain('export,10');
    expect(csv.document.files['schema_versions.csv']).toContain('safetyReports,1');
    expect(JSON.stringify(csv.document)).not.toContain(theirs);
    expect(csv.receipt.recordCount).toBe(json.receipt.recordCount);

    // An issued export never changes, even after the details are withdrawn.
    await asUser(db, USER_A);
    await consent(false);
    for (const [format, operationId, first] of [
      ['json', jsonOperation, json], ['csv', csvOperation, csv],
    ] as const) {
      const replay = await exported(format, operationId);
      expect(replay).toEqual(first);
    }
  });

  it('refuses an export that the safety reports push past the size limit', async () => {
    await asUser(db, USER_A);
    const { document } = await exported('json');
    const room = JSON.stringify(document).length;
    await asPostgres(`create or replace function strandcue_private.get_max_export_size_bytes()
      returns bigint language sql security definer set search_path='' as 'select ${room * 2}::bigint'`);
    try {
      await asPostgres(`insert into public.safety_reports(user_id,operation_id,reported_at,surface)
        select $1,gen_random_uuid(),now(),'plan' from generate_series(1,200)`, [USER_A]);
      await expect(exported('json')).rejects.toThrow(/payload-too-large/);
    } finally {
      await asPostgres(`create or replace function strandcue_private.get_max_export_size_bytes()
        returns bigint language sql security definer set search_path='' as
        $$ select coalesce((select (value->>0)::bigint from public.strandcue_config
          where key = 'max_export_size_mb'),50) * 1024 * 1024 $$`);
    }
  });

  it('account purge removes reports and lift receipts', async () => {
    await consent(true);
    const id = await report();
    await save(id, ['swelling']);
    await db.query('select public.lift_safety_stops($1,1)', [crypto.randomUUID()]);
    const count = `select
      (select count(*) from public.safety_reports where user_id='${USER_A}')::int reports,
      (select count(*) from strandcue_private.safety_lift_operations where user_id='${USER_A}')::int lifts`;
    expect((await peek(count))[0]).toEqual({ reports: 1, lifts: expect.any(Number) });
    expect((await peek(count))[0].lifts).toBeGreaterThan(0);
    await freshAuth(USER_A);
    await db.query(`select public.deletion_request($1,'leaving')`, [crypto.randomUUID()]);
    await asPostgres("update public.deletion_tombstones set deleted_at = now() - interval '31 days'");
    await db.query('select public.deletion_purge()');
    expect((await asPostgres(count))[0]).toEqual({ reports: 0, lifts: 0 });
  });
});
