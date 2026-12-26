import type { PGlite } from '@electric-sql/pglite';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  mapServerMessage,
  PROGRAMME_ERROR_COPY,
  PROGRAMME_SERVER_CODES,
  ProgrammeError,
  toProgrammeFailure,
} from '../../apps/mobile/src/programme-errors.ts';
import { programmeBlockedReason } from '../../apps/mobile/src/programme-state.ts';
import { asUser, complete, database, USER_A, USER_B } from './harness.ts';
import { failureOf, privileged } from './support/cue-fixtures.ts';
import {
  UNVERIFIED_VERSION_ID,
  changeProgramme,
  enrolProgramme,
  getProgramme,
  nextIdentity,
  programmeCounts,
  publishedRule,
  ruleFixture,
  seedExecutionCare,
  seedProgrammeCatalogue,
  seedRulePublication,
  type CareSpec,
} from './support/programme-fixtures.ts';

/**
 * J-03 local RPC negative-path proof. Every row is synthetic and lives only in
 * an in-memory PGlite database created for this file and closed afterwards;
 * no hosted project, real product, published rule or device is involved.
 * The tests assert both the persisted/read state and the mobile error boundary.
 */

const START = { precision: 'exact' as const, value: '2026-09-01T08:00:00.000Z' };
const APP_AT = '2026-09-02T08:00:00.000Z';
const careSpecs = (washes: number): CareSpec[] => [
  { kind: 'application', at: APP_AT, session: 'app' },
  ...['2026-09-05T08:00:00.000Z', '2026-09-08T08:00:00.000Z'].slice(0, washes)
    .map((at, index): CareSpec => ({ kind: 'wash', at, session: `wash-${index + 1}` })),
];

let db: PGlite;

beforeAll(async () => {
  db = await database();
  await seedProgrammeCatalogue(db);
}, 120_000);
beforeEach(async () => { await asUser(db, USER_A); await complete(db, 'user_a'); });
afterEach(async () => {
  await db.exec('set session authorization postgres');
  await db.exec('delete from public.profiles');
  await db.exec('delete from public.consent_records');
});
afterAll(async () => { await db?.close(); });

async function enrolledWithApplication() {
  const { identity } = await publishedRule(db);
  const seeded = await seedExecutionCare(db, USER_A, careSpecs(1));
  await asUser(db, USER_A);
  const record = await enrolProgramme(db, {
    ruleId: identity.ruleId, startDate: START,
    selectedApplicationEventId: seeded.find(item => item.kind === 'application')!.eventId,
  });
  return record;
}

function safeOwnerCopy(code: ReturnType<typeof mapServerMessage>, source: 'enrol' | 'detail') {
  expect(PROGRAMME_SERVER_CODES).toContain(code);
  const failure = toProgrammeFailure(new ProgrammeError(code), source);
  expect(failure.code).toBe(code);
  expect(failure.message).toBe(PROGRAMME_ERROR_COPY[code]);
  expect(failure.message).not.toMatch(/sha256|artifact|rule-fixture|public\.|strandcue_private|create |insert /i);
  return failure;
}

describe('J-03 RPC negative paths — disposable database', () => {
  it('an unverified product cannot acquire a due state or executable programme', async () => {
    const identity = nextIdentity();
    await seedRulePublication(db, {
      identity,
      rule: { ...ruleFixture(identity), productVersionId: UNVERIFIED_VERSION_ID },
    });
    const record = await enrolProgramme(db, {
      ruleId: identity.ruleId, versionId: UNVERIFIED_VERSION_ID, startDate: START,
    });
    const detail = await getProgramme(db, record.enrolmentId);

    expect(detail.evaluation).toMatchObject({ state: 'not_started', dueStatus: 'needs_input' });
    expect(detail.evaluation.count).toBeUndefined();
    expect(detail.evaluation.missing.map((item: { code: string }) => item.code)).toContain('product-unverified');
    expect(programmeBlockedReason(detail.evaluation)).toBe('product-mismatch');
    expect(detail.completed).toBeNull();
    expect(await programmeCounts(db)).toEqual({ heads: 1, events: 1, receipts: 1 });
  });

  it('a missing or draft reviewed rule leaves no row and maps to honest owner copy', async () => {
    const missing = await failureOf(() => enrolProgramme(db, { ruleId: 'no-such-rule' }));
    expect(missing.message).toMatch(/rule-content-pending/);
    expect(safeOwnerCopy(mapServerMessage(missing.message), 'enrol').message)
      .toContain('not available yet');

    const draft = nextIdentity();
    await seedRulePublication(db, { identity: draft, state: 'draft' });
    const refused = await failureOf(() => enrolProgramme(db, { ruleId: draft.ruleId }));
    expect(refused.message).toMatch(/rule-content-pending/);
    expect(await programmeCounts(db)).toEqual({ heads: 0, events: 0, receipts: 0 });
  });

  it('a foreign owner cannot read or change another owner’s programme', async () => {
    const record = await enrolledWithApplication();
    await asUser(db, USER_B);
    await complete(db, 'user_b');
    await asUser(db, USER_B);

    const read = await failureOf(() => getProgramme(db, record.enrolmentId));
    expect(read.message).toMatch(/programme-not-found/);
    expect(JSON.stringify(read)).not.toContain(record.enrolmentId);
    expect(safeOwnerCopy(mapServerMessage(read.message), 'detail').message)
      .toContain('could not find');

    const changed = await failureOf(() => changeProgramme(db, {
      enrolmentId: record.enrolmentId, expectedRevision: 1,
      command: { kind: 'pause', pausedAt: '2026-09-09T00:00:00.000Z', reasonCode: 'travel' },
    }));
    expect(changed.message).toMatch(/programme-not-found/);

    await asUser(db, USER_A);
    const own = await getProgramme(db, record.enrolmentId);
    expect(own.revision).toBe(record.revision);
    expect(own.paused).toBeNull();
    expect(own.evaluation).toMatchObject({ count: 1, dueStatus: 'not_due' });
  });

  it('a stale expected revision cannot change state and maps to retry-safe copy', async () => {
    const record = await enrolledWithApplication();
    const conflict = await failureOf(() => changeProgramme(db, {
      enrolmentId: record.enrolmentId, expectedRevision: 0,
      command: { kind: 'pause', pausedAt: '2026-09-09T00:00:00.000Z', reasonCode: 'travel' },
    }));
    expect(conflict.message).toMatch(/revision-conflict/);
    const failure = safeOwnerCopy(mapServerMessage(conflict.message), 'enrol');
    expect(failure.message).toContain('changed on another session');

    const own = await getProgramme(db, record.enrolmentId);
    expect(own.revision).toBe(record.revision);
    expect(own.paused).toBeNull();
  });

  it('a corrected or backdated event recomputes an active programme without a false due status', async () => {
    const { identity } = await publishedRule(db);
    const seeded = await seedExecutionCare(db, USER_A, careSpecs(2));
    await asUser(db, USER_A);
    const record = await enrolProgramme(db, { ruleId: identity.ruleId, startDate: START });
    const before = await getProgramme(db, record.enrolmentId);
    expect(before.evaluation).toMatchObject({ count: 2, dueStatus: 'eligible' });

    // Backdate the confirmed wash instants in the trusted executions themselves,
    // so the canonical ledger still sees a classification for every confirmed step.
    for (const item of seeded.filter(entry => entry.kind === 'wash')) {
      await privileged(db,
        `update public.protocol_executions
            set execution = jsonb_set(execution, '{steps,0,confirmedAt}', $1::jsonb)
          where execution_id = $2`,
        [JSON.stringify('2026-08-25T08:00:00.000Z'), item.executionId]);
    }
    await asUser(db, USER_A);
    const after = await getProgramme(db, record.enrolmentId);

    expect(after.evaluation.count).toBe(0);
    expect(after.evaluation.dueStatus).toBe('not_due');
    expect(after.revision).toBe(record.revision);
    expect(after.evaluation.missing).toEqual([]);
  });
});
