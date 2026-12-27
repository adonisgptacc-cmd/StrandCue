import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Client as PgClient } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLocalSupabaseFetch, readLocalSupabaseTestConfig } from '../../scripts/local-supabase-test-target.ts';

// Opt-in disposable wire-level boundary proof. Requires STRANDCUE_SUPABASE_API_TEST=1, a disposable
// numeric-loopback API origin, local keys, and an EXPLICIT PostgreSQL DSN (no hardcoded host, DSN or
// password) in STRANDCUE_LOCAL_DB_URL taken from the freshly created disposable stack. When the gate is
// not enabled the suite is skipped (a skip is not a pass); when enabled, identity cannot be established
// or the DSN is missing/invalid, the suite REFUSES to run and fails.
const config = readLocalSupabaseTestConfig(process.env);
const enabled = config !== null;
const describeLocal = enabled ? describe : describe.skip;

const DB_DSN_ENV = 'STRANDCUE_LOCAL_DB_URL';
const IDENTITY_TABLE = 'public.strandcue_wire_identity_marker';
const LOOPBACK_HOSTS = ['127.0.0.1', '[::1]'];

/** Require an explicit disposable PostgreSQL DSN; never default, never target hosted. */
function requireDisposableDbDsn(env: NodeJS.ProcessEnv): string {
  const raw = env[DB_DSN_ENV]?.trim();
  if (!raw) {
    throw new Error(`Explicit disposable database DSN required in ${DB_DSN_ENV}; no default DSN or password is provided`);
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`${DB_DSN_ENV} is not a valid URL DSN`);
  }
  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    throw new Error(`${DB_DSN_ENV} must be a PostgreSQL DSN`);
  }
  if (!LOOPBACK_HOSTS.includes(parsed.hostname)) {
    throw new Error(`${DB_DSN_ENV} must target a disposable numeric-loopback database, got ${parsed.hostname}`);
  }
  return raw;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

describeLocal('J-03 treatment-programme wire-level boundary with two synthetic owners', () => {
  const url = config?.url ?? '';
  const publishableKey = config?.publishableKey ?? '';
  const secretKey = config?.secretKey ?? '';
  const suffix = crypto.randomUUID().replaceAll('-', '').slice(0, 8);
  const password = `Local-only-${suffix}-Aa1!`;

  const options = () => ({
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: createLocalSupabaseFetch(url) },
  });

  let admin: SupabaseClient;
  let pg: PgClient;
  let userA: SupabaseClient;
  let userB: SupabaseClient;
  let userAId = '';

  // Fixture IDs tracked exactly; nothing is discovered by email pattern.
  let brandId = '';
  let productId = '';
  let productVersionId = '';
  let ruleId = '';
  let artefactId = '';
  let unknownVersionId: string | null = null;
  let draftArtifactId: string | null = null;
  // The owner-A programme created through authenticated HTTP RPC.
  let ownerAProgrammeId = '';

  // Exactly the two user IDs created by this test, for exact cleanup and residual verification.
  const createdUserIds: string[] = [];
  // Programme IDs created by this test (owner A), for residual verification.
  const programmeIds: string[] = [];

  // True only after shared-instance identity is proven; cleanup never mutates before it.
  let identityVerified = false;
  // Captured proof-of-instance facts for the run record.
  let stackIdentity: Record<string, unknown> | null = null;

  const createUser = async (label: string) => {
    const email = `strandcue-j03-${label}-${suffix}@example.test`;
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error) throw error;

    // Track the created ID immediately so partial-setup cleanup deletes exactly what was created,
    // even if subsequent steps (e.g. sign-in) fail. No email-pattern discovery.
    const id = data.user.id;
    if (!id) throw new Error('Auth created a user without an id');
    createdUserIds.push(id);

    const client = createClient(url, publishableKey, options());
    const signIn = await client.auth.signInWithPassword({ email, password });
    if (signIn.error) throw signIn.error;
    return { client, id };
  };

  /**
   * Prove the API origin and the database DSN name the SAME instance before any test-data mutation.
   * Two independent health checks are insufficient. We plant a random project-specific marker in a
   * scratch table over the privileged DB connection, expose it read-only, read it back over BOTH the
   * direct DB connection AND the Supabase HTTP API, require identical markers, then drop the scratch
   * table (failures are surfaced, never swallowed). The scratch canary is verification scaffolding
   * created and removed as part of this check; no test data is touched. Identity that cannot be
   * established refuses the run.
   */
  async function verifySharedInstanceMarker(pgClient: PgClient, api: SupabaseClient, apiUrl: string, dbDsn: string): Promise<void> {
    const marker = `strandcue-wire-${crypto.randomUUID()}`;

    // Database-side facts from the same session that will be used for fixtures.
    const facts = await pgClient.query<{ db: string; db_user: string; server_addr: string | null; server_port: number | null; system_identifier: string }>(
      `select current_database() as db, current_user as db_user,
              inet_server_addr()::text as server_addr, inet_server_port() as server_port,
              (select system_identifier::text from pg_control_system()) as system_identifier`
    );
    const dbFacts = facts.rows[0];
    if (!dbFacts || !dbFacts.db || !dbFacts.system_identifier) {
      throw new Error('Cannot establish database identity: missing database facts');
    }

    // Require API origin and DB target to be disposable loopback numeric addresses.
    const apiOrigin = new URL(apiUrl);
    if (!LOOPBACK_HOSTS.includes(apiOrigin.hostname)) throw new Error('API origin is not disposable loopback');
    const dbUrl = new URL(dbDsn);
    if (!LOOPBACK_HOSTS.includes(dbUrl.hostname)) throw new Error('DB target is not disposable loopback');

    let scratchCreated = false;
    try {
      // Create a fresh scratch table; refuse if a same-named table already exists; drop only what we create.
      await pgClient.query(`create table ${IDENTITY_TABLE} (id integer primary key, marker text not null)`);
      scratchCreated = true;
      await pgClient.query(`insert into ${IDENTITY_TABLE} (id, marker) values (1, $1)`, [marker]);
      // Minimal grant; only the service-role client reads it back.
      await pgClient.query(`grant select on ${IDENTITY_TABLE} to service_role`);
      await pgClient.query(`notify pgrst, 'reload schema'`);

      // Direct DB read-back.
      const viaDb = await pgClient.query<{ marker: string }>(`select marker from ${IDENTITY_TABLE} where id = 1`);
      const dbMarker = viaDb.rows[0]?.marker;
      if (dbMarker !== marker) throw new Error('Shared marker not readable on the direct DB connection');

      // Same marker read back through the Supabase HTTP API (PostgREST -> same DB).
      let apiMarker: string | undefined;
      let lastError: string | undefined;
      for (let attempt = 0; attempt < 20; attempt++) {
        const res = await api.from('strandcue_wire_identity_marker').select('marker').eq('id', 1).maybeSingle();
        if (res.error) { lastError = res.error.message; }
        else { apiMarker = (res.data as { marker?: string } | null)?.marker; if (apiMarker === marker) break; lastError = 'marker mismatch'; }
        await sleep(150);
      }
      if (apiMarker !== marker) {
        throw new Error(`Shared marker not readable through the API; API and DB are not proven to be the same instance (${lastError ?? 'no data'})`);
      }
    } finally {
      // Drop scratch (only what we created) and surface any cleanup error; do not swallow.
      if (scratchCreated) {
        await pgClient.query(`drop table if exists ${IDENTITY_TABLE}`);
        // Refresh schema cache after removing scratch.
        await pgClient.query(`notify pgrst, 'reload schema'`);
      }
    }

    // Identity is established ONLY after both endpoints match AND scratch is removed without error.
    identityVerified = true;
    stackIdentity = {
      apiOrigin: apiOrigin.origin,
      dbHost: dbUrl.hostname,
      dbPort: dbUrl.port,
      dbName: dbFacts.db,
      dbUser: dbFacts.db_user,
      dbServerAddr: dbFacts.server_addr,
      dbServerPort: dbFacts.server_port,
      postgresSystemIdentifier: dbFacts.system_identifier,
    };
    // Emit observed identity facts for the run record (no secrets).
    console.info(`WIRE_IDENTITY ${JSON.stringify(stackIdentity)}`);
  }

  beforeAll(async () => {
    if (!url || !publishableKey || !secretKey) {
      throw new Error('Local Supabase URL, publishable key and secret key are required');
    }

    // Require an explicit DB DSN from the freshly created disposable stack; no hardcoded DSN/password.
    const dbDsn = requireDisposableDbDsn(process.env);

    admin = createClient(url, secretKey, options()) as SupabaseClient;

    pg = new PgClient({ connectionString: dbDsn });
    await pg.connect();

    // Verify API + DB name the same instance BEFORE any mutation. Refuse otherwise.
    await verifySharedInstanceMarker(pg, admin, url, dbDsn);

    // Only after identity is proven: seed synthetic catalogue/rule fixtures (no supported public creation path).
    brandId = crypto.randomUUID();
    productId = crypto.randomUUID();
    productVersionId = crypto.randomUUID();
    ruleId = 'j03-rule-' + suffix;
    artefactId = 'j03-artifact-' + suffix;

    await pg.query(
      'INSERT INTO public.brands(id, name) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [brandId, `J03 Fixture Brand ${suffix}`]
    );
    await pg.query(
      'INSERT INTO public.products(id, brand_id, name, category, market) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING',
      [productId, brandId, 'J03 Fixture Treatment', 'bond/protein treatment', 'ZA']
    );
    await pg.query(
      'INSERT INTO public.product_versions(id, product_id, variant, market, structured_directions, lifecycle) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING',
      [productVersionId, productId, null, 'ZA', '{}', 'active']
    );
    await pg.query(
      'INSERT INTO public.product_verification_events(version_id, reviewer, reviewed_fields, status, reason) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING',
      [productVersionId, 'j03-fixture-verifier', ['identity'], 'verified', 'synthetic fixture']
    );

    const rule = {
      ruleId,
      ruleVersion: '1',
      productId,
      productVersionId,
      unit: 'wash',
      applicationWashCounts: false,
      range: { minimum: 2, maximum: 4 },
      transitionPolicy: { initialPhaseLimit: 1, reassessmentThreshold: 3, maintenanceThreshold: 5 },
      resumptionRule: { ruleId: 'resume-fixture', ruleVersion: '1', policy: 'resume_from_pause' },
    };
    const ruleJson = JSON.stringify(rule);
    // Digest is bound to canonical jsonb text by the table CHECK; compute it in SQL from the stored value.
    await pg.query(
      `INSERT INTO strandcue_private.programme_rule_publications(artifact_id, artifact_version, content_digest, rule, state, authored_by, reviewed_by, reviewed_at, published_at)
       SELECT $1, $2, 'sha256:' || encode(sha256(convert_to(r::text, 'UTF8')), 'hex'), r, $3, $4, $5, $6, $7
       FROM (SELECT $8::jsonb r) x ON CONFLICT DO NOTHING`,
      [artefactId, '1', 'published', 'J03 Fixture Author', 'J03 Fixture Reviewer', new Date().toISOString(), new Date().toISOString(), ruleJson]
    );

    // Create exactly two synthetic owners; their exact IDs are tracked inside createUser for cleanup.
    const a = await createUser('a');
    userA = a.client;
    userAId = a.id;

    const b = await createUser('b');
    userB = b.client;

    for (const [client, username] of [[userA, 'j03_a_' + suffix], [userB, 'j03_b_' + suffix]] as const) {
      const completion = await client.rpc('complete_account', { p_username: username, p_eligible: true, p_agreed: true });
      if (completion.error) throw completion.error;
    }

    // Create the owner-A programme through AUTHENTICATED HTTP RPC (no direct SQL insert).
    const operationId = crypto.randomUUID();
    const enrol = await userA.rpc('enrol_programme', {
      p_operation_id: operationId,
      p_product_id: productId,
      p_product_version_id: productVersionId,
      p_rule_id: ruleId,
      p_rule_version: '1',
      p_start_date: { precision: 'exact', value: '2026-11-01T08:00:00.000Z' },
      p_selected_application_event_id: null,
    });
    expect(enrol.error).toBeNull();
    expect(enrol.data).toMatchObject({ enrolmentId: expect.any(String) });
    ownerAProgrammeId = (enrol.data as { enrolmentId: string }).enrolmentId;
    programmeIds.push(ownerAProgrammeId);
  }, 60_000);

  afterAll(async () => {
    const cleanupErrors: Error[] = [];
    const attempt = async (label: string, fn: () => Promise<void>) => {
      try { await fn(); }
      catch (err) { cleanupErrors.push(new Error(`${label}: ${(err as Error).message}`)); }
    };

    const pgClient = pg;

    // Never mutate during cleanup unless identity was verified before any mutation.
    if (identityVerified && pgClient) {
      // Delete exactly the two user IDs created by this test; no email-pattern discovery.
      // User deletion cascades profiles + owned programme rows.
      for (const id of createdUserIds) {
        await attempt(`delete user ${id}`, async () => {
          const result = await admin.auth.admin.deleteUser(id);
          if (result.error) throw new Error(result.error.message);
        });
      }

      // Remove created catalogue fixtures in FK-safe order.
      if (draftArtifactId) {
        await attempt('delete draft rule publication', async () => {
          await pgClient.query('DELETE FROM strandcue_private.programme_rule_publications WHERE artifact_id = $1 AND state = $2', [draftArtifactId, 'draft']);
        });
      }
      if (unknownVersionId) {
        await attempt('delete unknown product version', async () => {
          await pgClient.query('DELETE FROM public.product_versions WHERE id = $1', [unknownVersionId]);
        });
      }
      await attempt('delete product verification events', async () => {
        await pgClient.query('DELETE FROM public.product_verification_events WHERE version_id = $1', [productVersionId]);
      });
      await attempt('delete product version', async () => {
        await pgClient.query('DELETE FROM public.product_versions WHERE id = $1', [productVersionId]);
      });
      await attempt('delete product', async () => {
        await pgClient.query('DELETE FROM public.products WHERE id = $1', [productId]);
      });
      await attempt('delete brand', async () => {
        await pgClient.query('DELETE FROM public.brands WHERE id = $1', [brandId]);
      });
      if (artefactId) {
        await attempt('remove published rule publication fixture', async () => {
          // Published rows are schema-immutable; remove our exact test-created row on a disposable stack.
          // Set replica inside try; always restore; never swallow.
          try {
            await pgClient.query('SET session_replication_role = replica');
            await pgClient.query('DELETE FROM strandcue_private.programme_rule_publications WHERE artifact_id = $1 AND artifact_version = $2', [artefactId, '1']);
          } finally {
            await pgClient.query('SET session_replication_role = DEFAULT');
          }
        });
      }

      // Fail visibly if any residual fixture rows remain. Never swallow.
      await attempt('verify no residual fixture rows', async () => {
        const residuals: string[] = [];

        if (createdUserIds.length > 0) {
          const users = await pgClient.query('SELECT id FROM auth.users WHERE id = ANY($1::uuid[])', [createdUserIds]);
          if (users.rows.length > 0) residuals.push(`auth.users=${users.rows.length}`);
          const profiles = await pgClient.query('SELECT user_id FROM public.profiles WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
          if (profiles.rows.length > 0) residuals.push(`public.profiles=${profiles.rows.length}`);
          const passports = await pgClient.query('SELECT 1 FROM public.hair_passports WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
          if (passports.rows.length > 0) residuals.push(`public.hair_passports=${passports.rows.length}`);
          const owned = await pgClient.query('SELECT 1 FROM public.treatment_programmes WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
          if (owned.rows.length > 0) residuals.push(`public.treatment_programmes(user)=${owned.rows.length}`);
          const events = await pgClient.query('SELECT 1 FROM public.treatment_programme_events WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
          if (events.rows.length > 0) residuals.push(`public.treatment_programme_events(user)=${events.rows.length}`);
          const ops = await pgClient.query('SELECT 1 FROM strandcue_private.treatment_programme_operations WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
          if (ops.rows.length > 0) residuals.push(`strandcue_private.treatment_programme_operations=${ops.rows.length}`);
        }
        if (programmeIds.length > 0) {
          const progs = await pgClient.query('SELECT 1 FROM public.treatment_programmes WHERE enrolment_id = ANY($1::uuid[])', [programmeIds]);
          if (progs.rows.length > 0) residuals.push(`public.treatment_programmes(enrolment)=${progs.rows.length}`);
          const evs = await pgClient.query('SELECT 1 FROM public.treatment_programme_events WHERE enrolment_id = ANY($1::uuid[])', [programmeIds]);
          if (evs.rows.length > 0) residuals.push(`public.treatment_programme_events(enrolment)=${evs.rows.length}`);
        }
        // No residual rows; cleanup works from partial setup. We delete only tracked IDs.

        const brand = await pgClient.query('SELECT 1 FROM public.brands WHERE id = $1', [brandId]);
        if (brand.rows.length > 0) residuals.push('public.brands=1');
        const product = await pgClient.query('SELECT 1 FROM public.products WHERE id = $1', [productId]);
        if (product.rows.length > 0) residuals.push('public.products=1');
        const version = await pgClient.query('SELECT 1 FROM public.product_versions WHERE id = $1', [productVersionId]);
        if (version.rows.length > 0) residuals.push('public.product_versions=1');
        const vevent = await pgClient.query('SELECT 1 FROM public.product_verification_events WHERE version_id = $1', [productVersionId]);
        if (vevent.rows.length > 0) residuals.push('public.product_verification_events=1');
        if (unknownVersionId) {
          const uv = await pgClient.query('SELECT 1 FROM public.product_versions WHERE id = $1', [unknownVersionId]);
          if (uv.rows.length > 0) residuals.push('public.product_versions(unknown)=1');
        }
        if (draftArtifactId) {
          const draft = await pgClient.query('SELECT 1 FROM strandcue_private.programme_rule_publications WHERE artifact_id = $1', [draftArtifactId]);
          if (draft.rows.length > 0) residuals.push('programme_rule_publications(draft)=1');
        }
        if (artefactId) {
          const ruleRow = await pgClient.query('SELECT 1 FROM strandcue_private.programme_rule_publications WHERE artifact_id = $1', [artefactId]);
          if (ruleRow.rows.length > 0) residuals.push('programme_rule_publications=1');
        }
        const marker = await pgClient.query(`SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'strandcue_wire_identity_marker'`);
        if (marker.rows.length > 0) residuals.push('identity marker table=1');

        if (residuals.length > 0) throw new Error(`Residual fixture rows remain: ${residuals.join(', ')}`);
      });
    }

    // Close DB; surface close errors.
    if (pgClient) {
      try { await pgClient.end(); }
      catch (err) { cleanupErrors.push(new Error(`close pg: ${(err as Error).message}`)); }
    }

    if (cleanupErrors.length > 0) {
      throw new AggregateError(cleanupErrors, `Cleanup failed with ${cleanupErrors.length} error(s): ${cleanupErrors.map(e => e.message).join('; ')}`);
    }
  });

  // ---- J-03 wire-level: owner isolation and programme lifecycle ----

  it('owner A can read its programme', async () => {
    const pid = ownerAProgrammeId;
    const detail = await userA.rpc('get_programme', { p_enrolment_id: pid });
    expect(detail.error).toBeNull();
    expect(detail.data).toMatchObject({
      enrolmentId: pid,
      productId,
      productVersionId,
      ruleId,
      ruleVersion: '1',
      status: 'active',
      revision: 1,
    });
    expect(['initial', 'not_started']).toContain(detail.data.evaluation.state);
    expect(['not_due', 'needs_input']).toContain(detail.data.evaluation.dueStatus);
    expect(detail.data.evaluation.unit).toBe('wash');
  });

  it('owner B cannot read owner A programme', async () => {
    const pid = ownerAProgrammeId;
    const read = await userB.rpc('get_programme', { p_enrolment_id: pid });
    expect(read.error).toMatchObject({ code: /42501|programme-not-found/ });
    expect(JSON.stringify(read.error)).not.toContain(pid);
  });

  it('owner B cannot change owner A programme', async () => {
    const pid = ownerAProgrammeId;
    const change = await userB.rpc('change_programme', {
      p_operation_id: crypto.randomUUID(),
      p_enrolment_id: pid,
      p_expected_revision: 1,
      p_command: { kind: 'pause', pausedAt: '2026-11-10T08:00:00.000Z', reasonCode: 'travel' },
    });
    expect(change.error).toMatchObject({ code: /42501|programme-not-found/ });
    expect(JSON.stringify(change.error)).not.toContain(pid);

    const detail = await userA.rpc('get_programme', { p_enrolment_id: pid });
    expect(detail.error).toBeNull();
    expect(detail.data).toMatchObject({ enrolmentId: pid, revision: 1, status: 'active' });
  });

  it('stale revision returns safe conflict behavior', async () => {
    const pid = ownerAProgrammeId;
    const staleChange = await userA.rpc('change_programme', {
      p_operation_id: crypto.randomUUID(),
      p_enrolment_id: pid,
      p_expected_revision: 0,
      p_command: { kind: 'pause', pausedAt: '2026-11-10T08:00:00.000Z', reasonCode: 'travel' },
    });
    expect(staleChange.error).toMatchObject({ code: /23505|40001/ });
    expect(staleChange.error?.message).toMatch(/revision-conflict/i);

    const detail = await userA.rpc('get_programme', { p_enrolment_id: pid });
    expect(detail.error).toBeNull();
    expect(detail.data).toMatchObject({ revision: 1, status: 'active' });
  });

  it('unknown product cannot acquire executable programme state', async () => {
    unknownVersionId = crypto.randomUUID();
    await pg.query(
      'INSERT INTO public.product_versions(id, product_id, variant, market, structured_directions, lifecycle) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING',
      [unknownVersionId, productId, 'Unknown Variant', 'ZA', '{}', 'active']
    );

    const operationId = crypto.randomUUID();
    const enrol = await userA.rpc('enrol_programme', {
      p_operation_id: operationId,
      p_product_id: productId,
      p_product_version_id: unknownVersionId,
      p_rule_id: ruleId,
      p_rule_version: '1',
      p_start_date: { precision: 'exact', value: '2026-11-01T08:00:00.000Z' },
      p_selected_application_event_id: null,
    });
    expect(enrol.error).toMatchObject({ code: /42501|22023/ });
    expect(enrol.error?.message).toMatch(/product-unverified|product-mismatch/i);
  });

  it('draft rule cannot be used for enrolment', async () => {
    const draftRuleId = `draft-rule-${suffix}`;
    draftArtifactId = `draft-artifact-${suffix}`;
    const draftRule = {
      ruleId: draftRuleId,
      ruleVersion: '1',
      productId,
      productVersionId,
      unit: 'wash',
      applicationWashCounts: false,
      range: { minimum: 2, maximum: 4 },
      transitionPolicy: { initialPhaseLimit: 1, reassessmentThreshold: 3, maintenanceThreshold: 5 },
    };
    const draftRuleJson = JSON.stringify(draftRule);
    await pg.query(
      `INSERT INTO strandcue_private.programme_rule_publications(artifact_id, artifact_version, content_digest, rule, state, authored_by, reviewed_by, reviewed_at, published_at)
       SELECT $1, $2, 'sha256:' || encode(sha256(convert_to(r::text, 'UTF8')), 'hex'), r, $3, $4, $5, $6, $7
       FROM (SELECT $8::jsonb r) x ON CONFLICT DO NOTHING`,
      [draftArtifactId, '1', 'draft', 'J03 Draft Author', 'J03 Draft Reviewer', new Date().toISOString(), null, draftRuleJson]
    );

    const operationId = crypto.randomUUID();
    const enrol = await userA.rpc('enrol_programme', {
      p_operation_id: operationId,
      p_product_id: productId,
      p_product_version_id: productVersionId,
      p_rule_id: draftRuleId,
      p_rule_version: '1',
      p_start_date: { precision: 'exact', value: '2026-11-01T08:00:00.000Z' },
      p_selected_application_event_id: null,
    });
    expect(enrol.error).toMatchObject({ code: /42501|22023/ });
    expect(enrol.error?.message).toMatch(/rule-content-pending|rule-publication-mismatch/i);
  });

  it('owner A can list only their own programmes', async () => {
    const pid = ownerAProgrammeId;
    // The owner-A programme was created through authenticated HTTP RPC (not direct SQL); tracked ID.
    expect(pid).not.toBe('');

    const listA = await userA.rpc('list_programmes', { p_limit: 10, p_cursor: null });
    expect(listA.error).toBeNull();
    const dataA = listA.data as { items?: { enrolmentId?: string; userId?: string }[] } | { enrolmentId?: string; userId?: string }[];
    const itemsA = Array.isArray(dataA) ? dataA : dataA.items ?? [];
    const enrolmentIdsA = itemsA.map(prog => String(prog.enrolmentId));

    // The owner-A programme ID appears in A's list...
    expect(enrolmentIdsA).toContain(pid);
    // ...and every returned row is scoped to A.
    for (const prog of itemsA) {
      if (prog.userId !== undefined) expect(prog.userId).toBe(userAId);
    }

    const listB = await userB.rpc('list_programmes', { p_limit: 10, p_cursor: null });
    expect(listB.error).toBeNull();
    const dataB = listB.data as { items?: { enrolmentId?: string }[] } | { enrolmentId?: string }[];
    const itemsB = Array.isArray(dataB) ? dataB : dataB.items ?? [];
    const enrolmentIdsB = itemsB.map(prog => String(prog.enrolmentId));

    // ...and NOT in B's list; B has no owned programmes.
    expect(enrolmentIdsB).not.toContain(pid);
    expect(itemsB.length).toEqual(0);
  });

  // ---- J-03 wire-level: HTTP error boundary ----

  it('anonymous caller receives 401/403 on all programme endpoints', async () => {
    const anonymous = createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: createLocalSupabaseFetch(url) } });
    const operationId = crypto.randomUUID();
    const pid = ownerAProgrammeId;

    const enrol = await anonymous.rpc('enrol_programme', {
      p_operation_id: operationId,
      p_product_id: productId,
      p_product_version_id: productVersionId,
      p_rule_id: ruleId,
      p_rule_version: '1',
      p_start_date: { precision: 'exact', value: '2026-11-01T08:00:00.000Z' },
      p_selected_application_event_id: null,
    });
    expect(enrol.error?.code).toMatch(/42501|PGRST301/);

    const list = await anonymous.rpc('list_programmes', { p_limit: 10, p_cursor: null });
    expect(list.error?.code).toMatch(/42501|PGRST301/);

    const get = await anonymous.rpc('get_programme', { p_enrolment_id: pid });
    expect(get.error?.code).toMatch(/42501|PGRST301/);

    const change = await anonymous.rpc('change_programme', {
      p_operation_id: crypto.randomUUID(),
      p_enrolment_id: pid,
      p_expected_revision: 1,
      p_command: { kind: 'pause', pausedAt: '2026-11-10T08:00:00.000Z', reasonCode: 'travel' },
    });
    expect(change.error?.code).toMatch(/42501|PGRST301/);
  });

  it('expired or invalid JWT receives 42501/PGRST301', async () => {
    const localFetch = createLocalSupabaseFetch(url);
    const expiredClient = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async (input, init) => {
          const headers = new Headers(init?.headers);
          headers.set('Authorization', 'Bearer expired-token');
          return localFetch(input, { ...init, headers });
        },
      },
    });

    const result = await expiredClient.rpc('list_programmes', { p_limit: 10, p_cursor: null });
    expect(result.error?.code).toMatch(/42501|PGRST301/);
  });
});
