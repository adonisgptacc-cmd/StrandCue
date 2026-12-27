/**
 * Trusted usage-input contract for Routine Audit — synthetic fixtures only.
 *
 * This slice derives per-product usage observations from canonical care events.
 * It does NOT compare them to a rule maximum and does NOT emit `use_less_often`.
 */
import { describe, expect, it } from 'vitest';

import {
  buildTrustedProductUsage,
  projectTrustedProductUsage,
  type TrustedUsageWindow,
} from '../../packages/domain/src/routine-audit/usage-input.ts';
import {
  CareEventSchema,
  type CareEvent,
} from '../../packages/domain/src/care-events.ts';
import type { PreparedGuidanceInput } from '../../packages/domain/src/guidance/types.ts';

const OWNER = '10000000-0000-4000-8000-000000000001';
const OTHER_OWNER = '20000000-0000-4000-8000-000000000002';
const SHELF_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const VERSION = '22222222-2222-4222-8222-222222222222';
const START = '2026-11-01T00:00:00.000Z';
const END = '2026-11-30T23:59:59.999Z';

const window: TrustedUsageWindow = {
  unit: 'calendar_time',
  start: START,
  end: END,
};

function prepared(overrides: Partial<PreparedGuidanceInput> = {}): PreparedGuidanceInput {
  return {
    schemaVersion: 1,
    goal: { id: 'basic_wash', label: 'Basic Wash' },
    availableMinutes: 30,
    passport: { facts: { pattern: 'curly' } },
    currentCondition: null,
    effectiveFacts: [],
    chemicalServices: [],
    heatHistory: [],
    activities: [],
    products: [{
      ownerItemId: SHELF_ID,
      name: 'Owner recorded name',
      identity: 'exact',
      versionId: VERSION,
      review: 'reviewed',
      verifiedCapabilities: ['cleanse'],
      satisfiesExactCapability: true,
    }],
    tools: [],
    completeness: {
      passport: 'complete', services: 'complete', activities: 'complete',
      products: 'complete', tools: 'complete',
    },
    ...overrides,
  };
}

function applicationEvent(overrides: Record<string, unknown> = {}): CareEvent {
  return CareEventSchema.parse({
    eventId: `evt-${Math.random().toString(36).slice(2)}`,
    date: { precision: 'exact', value: '2026-11-05T10:00:00.000Z' },
    provenance: 'execution-confirmed',
    lifecycle: 'active',
    source: { recordId: 'exec-1', revision: null, stepId: 'step-1', position: 1, runId: 'run-1' },
    kind: 'application',
    application: {
      product: { identity: 'known', productId: SHELF_ID, productVersionId: VERSION },
      zones: [],
    },
    ...overrides,
  });
}

function activityEvent(overrides: Record<string, unknown> = {}): CareEvent {
  return CareEventSchema.parse({
    eventId: `evt-${Math.random().toString(36).slice(2)}`,
    // Activity-recorded events carry calendar precision, never an instant.
    date: { precision: 'day', value: '2026-11-06' },
    provenance: 'activity-recorded',
    lifecycle: 'active',
    source: { recordId: 'activity-1', revision: 1, stepId: null, position: null, runId: null },
    kind: 'application',
    application: {
      product: { identity: 'known', productId: SHELF_ID, productVersionId: VERSION },
      zones: [],
    },
    ...overrides,
  });
}

describe('trusted usage-input contract', () => {
  it('counts exact confirmed applications for the exact owned version in a calendar window', () => {
    const events = [
      applicationEvent({ eventId: 'evt-1', date: { precision: 'exact', value: '2026-11-02T09:00:00.000Z' } }),
      applicationEvent({ eventId: 'evt-2', date: { precision: 'exact', value: '2026-11-20T09:00:00.000Z' } }),
      activityEvent({ eventId: 'evt-3', date: { precision: 'day', value: '2026-11-21' } }),
    ];
    const result = projectTrustedProductUsage({ events, prepared: prepared(), window });
    expect(result.observations).toEqual([{
      ownerItemId: SHELF_ID,
      versionId: VERSION,
      unit: 'calendar_time',
      windowStart: START,
      windowEnd: END,
      observedCount: 2,
      source: 'canonical-care-event',
      precision: 'exact',
    }]);
    // The activity-recorded event has calendar precision, so it cannot enter
    // an exact-instant window; it is excluded rather than approximated.
    expect(result.diagnostics.map(d => d.code)).toEqual(['DATE_INEXACT']);
  });

  it('excludes corrected and voided events and reports why', () => {
    const events = [
      activityEvent({ eventId: 'evt-corrected', lifecycle: 'corrected' }),
      activityEvent({ eventId: 'evt-voided', lifecycle: 'voided' }),
    ];
    const result = projectTrustedProductUsage({ events, prepared: prepared(), window });
    expect(result.observations).toHaveLength(0);
    expect(result.diagnostics.map(d => d.code).sort()).toEqual(['EVENT_NOT_ACTIVE', 'EVENT_NOT_ACTIVE']);
  });

  it('excludes unknown product identity', () => {
    const events = [applicationEvent({
      application: { product: { identity: 'unknown' }, zones: [] },
    })];
    const result = projectTrustedProductUsage({ events, prepared: prepared(), window });
    expect(result.observations).toHaveLength(0);
    expect(result.diagnostics.some(d => d.code === 'PRODUCT_IDENTITY_UNKNOWN')).toBe(true);
  });

  it('excludes manual products and stale versions', () => {
    const manual = prepared({
      products: [{ ...prepared().products[0], identity: 'manual', versionId: null }],
    });
    const stale = prepared({
      products: [{ ...prepared().products[0], versionId: '99999999-9999-4999-8999-999999999999' }],
    });
    const events = [applicationEvent()];
    expect(projectTrustedProductUsage({ events, prepared: manual, window }).diagnostics
      .some(d => d.code === 'PRODUCT_NOT_EXACT')).toBe(true);
    expect(projectTrustedProductUsage({ events, prepared: stale, window }).diagnostics
      .some(d => d.code === 'VERSION_MISMATCH')).toBe(true);
  });

  it('excludes inexact dates', () => {
    const events = [
      applicationEvent({ date: { precision: 'unknown', value: null } }),
      activityEvent({ eventId: 'evt-day' }),
    ];
    const result = projectTrustedProductUsage({ events, prepared: prepared(), window });
    expect(result.observations).toHaveLength(0);
    expect(result.diagnostics.filter(d => d.code === 'DATE_INEXACT')).toHaveLength(2);
  });

  it('emits nothing when the activity source read was incomplete', () => {
    const incomplete = prepared({
      completeness: { ...prepared().completeness, activities: 'truncated' },
    });
    const result = projectTrustedProductUsage({
      events: [applicationEvent()], prepared: incomplete, window,
    });
    expect(result.observations).toHaveLength(0);
    expect(result.diagnostics.some(d => d.code === 'ACTIVITIES_INCOMPLETE')).toBe(true);
  });

  it('does not derive a unit the canonical ledger cannot substantiate', () => {
    const unsupported: TrustedUsageWindow = { ...window, unit: 'shampoo_session' };
    const result = projectTrustedProductUsage({
      events: [applicationEvent()], prepared: prepared(), window: unsupported,
    });
    expect(result.observations).toHaveLength(0);
    expect(result.diagnostics.some(d => d.code === 'UNIT_NOT_DERIVABLE')).toBe(true);
  });

  it('produces deterministic output when events arrive in a different order', () => {
    const events = [
      applicationEvent({ eventId: 'evt-b' }),
      applicationEvent({ eventId: 'evt-a' }),
    ];
    const first = projectTrustedProductUsage({ events, prepared: prepared(), window });
    const second = projectTrustedProductUsage({
      events: [...events].reverse(), prepared: prepared(), window,
    });
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });

  it('is byte-identical with tied diagnostics when events are shuffled', () => {
    const events = [
      activityEvent({ eventId: 'evt-z', lifecycle: 'voided' }),
      activityEvent({ eventId: 'evt-a', lifecycle: 'voided' }),
      applicationEvent({
        eventId: 'evt-u',
        application: { product: { identity: 'unknown' }, zones: [] },
      }),
    ];
    const first = projectTrustedProductUsage({ events, prepared: prepared(), window });
    const second = projectTrustedProductUsage({
      events: [...events].reverse(), prepared: prepared(), window,
    });
    expect(first.diagnostics.length).toBeGreaterThan(1);
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });

  it('cannot express overuse or a recommendation', () => {
    const result = projectTrustedProductUsage({
      events: [applicationEvent(), applicationEvent()], prepared: prepared(), window,
    });
    expect(Object.keys(result).sort()).toEqual(['diagnostics', 'observations']);
    expect(JSON.stringify(result)).not.toContain('use_less_often');
    expect(JSON.stringify(result)).not.toContain('recommendedFrequency');
  });

  it('refuses sources belonging to another owner', () => {
    const source = {
      provenance: 'execution-confirmed' as const,
      ownerId: OTHER_OWNER,
      execution: undefined,
      care: [],
    };
    const result = buildTrustedProductUsage({
      ownerId: OWNER,
      sources: [source as never],
      prepared: prepared(),
      window,
    });
    expect(result.observations).toHaveLength(0);
    expect(result.diagnostics.some(d => d.code === 'OWNER_MISMATCH')).toBe(true);
  });
});
