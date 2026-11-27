import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Client as PgClient } from 'pg';
import { createHash } from 'crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLocalSupabaseFetch, readLocalSupabaseTestConfig } from '../../scripts/local-supabase-test-target.ts';

const config = readLocalSupabaseTestConfig(process.env);
const enabled = config !== null;
const describeLocal = enabled ? describe : describe.skip;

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
  let userAId: string;
  let userBId: string;
  let ruleId: string;
  let productId: string;
  let productVersionId: string;
  let programmeId: string;

  const createUser = async (label: string) => {
    const email = `strandcue-j03-${label}-${suffix}@example.test`;
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error) throw error;

    const client = createClient(url, publishableKey, options());
    const signIn = await client.auth.signInWithPassword({ email, password });
    if (signIn.error) throw signIn.error;
    return { client, id: data.user.id };
  };

  beforeAll(async () => {
    if (!url || !publishableKey || !secretKey) {
      throw new Error('Local Supabase URL, publishable key and secret key are required');
    }

    admin = createClient(url, secretKey, options()) as SupabaseClient;

    pg = new PgClient({
      connectionString: 'postgresql://postgres:postgres@127.0.0.1:55322/postgres',
    });
    await pg.connect();

    const brandId = crypto.randomUUID();
    productId = crypto.randomUUID();
    productVersionId = crypto.randomUUID();
    ruleId = 'j03-rule-' + suffix;

    await pg.query(
      "INSERT INTO public.brands(id, name) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [brandId, `J03 Fixture Brand ${suffix}`]
    );
    await pg.query(
      "INSERT INTO public.products(id, brand_id, name, category, market) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING",
      [productId, brandId, 'J03 Fixture Treatment', 'bond/protein treatment', 'ZA']
    );
    await pg.query(
      `INSERT INTO public.product_versions(id, product_id, variant, market, structured_directions, lifecycle) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
      [productVersionId, productId, null, 'ZA', '{}', 'active']
    );
    await pg.query(
      `INSERT INTO public.product_verification_events(version_id, reviewer, reviewed_fields, status, reason) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
      [productVersionId, 'j03-fixture-verifier', ['identity'], 'verified', 'synthetic fixture']
    );

    ruleId = 'j03-rule-' + suffix;
    const artefactId = 'j03-artifact-' + suffix;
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
    const contentDigest = 'sha256:' + createHash('sha256').update(ruleJson).digest('hex');
    await pg.query(
      `INSERT INTO strandcue_private.programme_rule_publications(artifact_id, artifact_version, content_digest, rule, state, authored_by, reviewed_by, reviewed_at, published_at)
       SELECT $1, $2, 'sha256:' || encode(sha256(convert_to(r::text, 'UTF8')), 'hex'), r, $3, $4, $5, $6, $7
       FROM (SELECT $8::jsonb r) x ON CONFLICT DO NOTHING`,
      [artefactId, '1', 'published', 'J03 Fixture Author', 'J03 Fixture Reviewer', new Date().toISOString(), new Date().toISOString(), ruleJson]
    );

    const a = await createUser('a');
    const b = await createUser('b');
    userA = a.client;
    userAId = a.id;
    userB = b.client;
    userBId = b.id;

    for (const [client, username] of [[userA, 'j03_a_' + suffix], [userB, 'j03_b_' + suffix]]) {
      const completion = await client.rpc('complete_account', { p_username: username, p_eligible: true });
      if (completion.error) throw completion.error;
    }

    programmeId = crypto.randomUUID();
    const operationId = crypto.randomUUID();
    await pg.query(
      `INSERT INTO public.treatment_programmes(enrolment_id, user_id, product_id, product_version_id, rule_id, rule_version, artifact_id, artifact_version, content_digest, start_precision, start_value, status, revision, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'exact', $10, 'active', 1, $11, $11) ON CONFLICT DO NOTHING`,
      [
        programmeId,
        userAId,
        productId,
        productVersionId,
        ruleId,
        '1',
        artefactId,
        '1',
        'sha256:' + createHash('sha256').update(JSON.stringify(rule)).digest('hex'),
        '2026-11-01T08:00:00.000Z',
        '2026-11-01T08:00:00.000Z'
      ]
    );
    await pg.query(
      `INSERT INTO strandcue_private.treatment_programme_operations(user_id, operation_id, payload, result)
       VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
      [userAId, operationId, JSON.stringify({ kind: 'enrol', productId, productVersionId, ruleId, ruleVersion: '1' }), JSON.stringify({ enrolmentId: programmeId, status: 'active', revision: 1 })]
    );
  }, 60_000);

  afterAll(async () => {
    try {
      if (pg) await pg.end();
    } catch {
      // ignore
    }
    if (!admin) return;
    const { data: users } = await admin.auth.admin.listUsers();
    const j03Users = users.users.filter(u => u.email?.includes('j03-') && u.email?.endsWith('@example.test'));
    for (const user of j03Users) {
      const result = await admin.auth.admin.deleteUser(user.id);
      if (result.error) console.warn('Cleanup warning:', result.error);
    }
  });

  const opts = () => ({
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: createLocalSupabaseFetch(url) },
  });

  describe('J-03 wire-level: owner isolation and programme lifecycle', () => {
    it('owner A can read its programme', async () => {
      const detail = await userA.rpc('get_programme', { p_enrolment_id: programmeId });
      expect(detail.error).toBeNull();
      expect(detail.data).toMatchObject({
        enrolmentId: programmeId,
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
      const read = await userB.rpc('get_programme', { p_enrolment_id: programmeId });
      expect(read.error).toMatchObject({ code: /42501|programme-not-found/ });
      expect(JSON.stringify(read.error)).not.toContain(programmeId);
    });

    it('owner B cannot change owner A programme', async () => {
      const change = await userB.rpc('change_programme', {
        p_operation_id: crypto.randomUUID(),
        p_enrolment_id: programmeId,
        p_expected_revision: 1,
        p_command: { kind: 'pause', pausedAt: '2026-11-10T08:00:00.000Z', reasonCode: 'travel' },
      });
      expect(change.error).toMatchObject({ code: /42501|programme-not-found/ });
      expect(JSON.stringify(change.error)).not.toContain(programmeId);

      const detail = await userA.rpc('get_programme', { p_enrolment_id: programmeId });
      expect(detail.error).toBeNull();
      expect(detail.data).toMatchObject({
        enrolmentId: programmeId,
        revision: 1,
        status: 'active',
      });
    });

    it('stale revision returns safe conflict behavior', async () => {
      const staleChange = await userA.rpc('change_programme', {
        p_operation_id: crypto.randomUUID(),
        p_enrolment_id: programmeId,
        p_expected_revision: 0,
        p_command: { kind: 'pause', pausedAt: '2026-11-10T08:00:00.000Z', reasonCode: 'travel' },
      });
      expect(staleChange.error).toMatchObject({ code: /23505|40001/ });
      expect(staleChange.error?.message).toMatch(/revision-conflict/i);

      const detail = await userA.rpc('get_programme', { p_enrolment_id: programmeId });
      expect(detail.error).toBeNull();
      expect(detail.data).toMatchObject({ revision: 1, status: 'active' });
    });

    it('unknown product cannot acquire executable programme state', async () => {
      await userA.rpc('change_programme', {
        p_operation_id: crypto.randomUUID(),
        p_enrolment_id: programmeId,
        p_expected_revision: 1,
        p_command: { kind: 'abandon' },
      });

      const unknownVersionId = crypto.randomUUID();
      await pg.query(
        `INSERT INTO public.product_versions(id, product_id, variant, market, structured_directions, lifecycle) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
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
      await userA.rpc('change_programme', {
        p_operation_id: crypto.randomUUID(),
        p_enrolment_id: programmeId,
        p_expected_revision: 1,
        p_command: { kind: 'abandon' },
      });

      const draftRuleId = `draft-rule-${suffix}`;
      const draftArtifactId = `draft-artifact-${suffix}`;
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
      // Enrol a new programme via RPC to verify the list path
      const enrol = await userA.rpc('enrol_programme', {
        p_operation_id: crypto.randomUUID(),
        p_product_id: productId,
        p_product_version_id: productVersionId,
        p_rule_id: ruleId,
        p_rule_version: '1',
        p_start_date: { precision: 'exact', value: '2026-11-02T08:00:00.000Z' },
        p_selected_application_event_id: null,
      });
      expect(enrol.error).toBeNull();
      const { data: enrolment } = enrol.data as { enrolmentId: string };

      const listA = await userA.rpc('list_programmes', { p_limit: 10, p_cursor: null });
      expect(listA.error).toBeNull();
      expect(listA.data).toBeDefined();
      const dataA = listA.data;
      const headsA = Array.isArray(dataA) ? dataA : listA.data.heads ?? [];
      for (const prog of headsA) {
        expect(prog).toMatchObject({ userId: userAId });
      }

      const listB = await userB.rpc('list_programmes', { p_limit: 10, p_cursor: null });
      expect(listB.error).toBeNull();
      const dataB = listB.data;
      const headsB = Array.isArray(dataB) ? dataB : listB.data.heads ?? [];
      expect(headsB.length).toEqual(0);
    });
  });

  describe('J-03 wire-level: HTTP error boundary', () => {
    it('anonymous caller receives 401/403 on all programme endpoints', async () => {
      const anonymous = createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
      const operationId = crypto.randomUUID();

      const enrol = await anonymous.rpc('enrol_programme', {
        p_operation_id: operationId,
        p_product_id: productId,
        p_product_version_id: productVersionId,
        p_rule_id: ruleId,
        p_rule_version: '1',
        p_start_date: { precision: 'exact', value: '2026-11-01T08:00:00.000Z' },
      });
      expect(enrol.error?.code).toMatch(/42501|PGRST301/);

      const list = await anonymous.rpc('list_programmes', { p_limit: 10, p_cursor: null });
      expect(list.error?.code).toMatch(/42501|PGRST301/);
    });

    it('expired or invalid JWT receives 401', async () => {
      const expiredClient = createClient(url, publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: {
          fetch: async (input, init) => {
            const headers = new Headers(init?.headers);
            headers.set('Authorization', 'Bearer expired-token');
            return fetch(input, { ...init, headers });
          },
        },
      });

      const result = await expiredClient.rpc('list_programmes', { p_limit: 10, p_cursor: null });
      expect(result.error?.code).toMatch(/42501|PGRST301/);
    });
  });
});