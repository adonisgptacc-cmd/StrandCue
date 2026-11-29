/**
 * Rule-side frequency window + pure overuse comparison — synthetic only.
 * No outcome emission, no owner-facing copy.
 */
import { describe, expect, it } from 'vitest';

import { compareUsageToFrequencyRule } from '../../packages/domain/src/routine-audit/frequency-window.ts';
import {
  projectTrustedProductUsage,
  type TrustedUsageInputResult,
  type TrustedUsageWindow,
} from '../../packages/domain/src/routine-audit/usage-input.ts';
import {
  TrustedProductUsageSchema,
} from '../../packages/domain/src/routine-audit/usage-input.ts';
import {
  CareEventSchema,
  type CareEvent,
} from '../../packages/domain/src/care-events.ts';
import type { PreparedGuidanceInput, ReviewedGuidanceBundle } from '../../packages/domain/src/guidance/types.ts';
import type { FrequencyEffect, RecommendationRule } from '../../packages/domain/src/recommendations/types.ts';

const VERSION = '22222222-2222-4222-8222-222222222222';
const SHELF_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const START = '2026-11-01T00:00:00.000Z';
const END = '2026-11-30T23:59:59.999Z';
const WINDOW = { start: START, end: END };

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

function frequencyEffect(overrides: Partial<FrequencyEffect> = {}): FrequencyEffect {
  return {
    kind: 'frequency',
    unit: 'calendar_time',
    max: 2,
    window: WINDOW,
    ...overrides,
  } as FrequencyEffect;
}

function rule(overrides: Partial<RecommendationRule> = {}): RecommendationRule {
  return {
    ruleId: 'rule-frequency',
    versionId: 'v1',
    status: 'published',
    strength: 'hard',
    condition: { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' },
    effects: [frequencyEffect(), { kind: 'require_capability', capability: 'cleanse' }],
    reason: 'Synthetic frequency rule.',
    evidenceIds: ['ev-rule'],
    ...overrides,
  };
}

function bundle(overrides: Partial<ReviewedGuidanceBundle> = {}): ReviewedGuidanceBundle {
  return {
    bundleId: 'bundle-frequency',
    version: '1',
    status: 'published',
    reviewedAt: '2026-01-01T00:00:00Z',
    reviewedBy: 'synthetic-reviewer',
    authoredBy: 'synthetic-author',
    goals: [{ id: 'basic_wash', label: 'Basic Wash', requiredProfileFacts: [] }],
    capabilities: [{
      kind: 'product',
      versionId: VERSION,
      displayName: 'Reviewed catalogue label',
      verifiedCapabilities: ['cleanse'],
      evidenceIds: ['ev-binding'],
      status: 'published',
      reviewedAt: '2026-01-01T00:00:00Z',
      reviewedBy: 'synthetic-reviewer',
      authoredBy: 'synthetic-author',
    }],
    rules: [rule()],
    marketData: { market: 'ZA', currency: 'ZAR' },
    ...overrides,
  };
}

function usage(count: number, overrides: Record<string, unknown> = {}): TrustedUsageInputResult {
  return {
    observations: [TrustedProductUsageSchema.parse({
      ownerItemId: SHELF_ID,
      versionId: VERSION,
      unit: 'calendar_time',
      windowStart: START,
      windowEnd: END,
      observedCount: count,
      source: 'canonical-care-event',
      precision: 'exact',
      ...overrides,
    })],
    diagnostics: [],
  };
}

function applicationEvent(eventId: string, value: string): CareEvent {
  return CareEventSchema.parse({
    eventId,
    date: { precision: 'exact', value },
    provenance: 'execution-confirmed',
    lifecycle: 'active',
    source: { recordId: 'exec-1', revision: null, stepId: `step-${eventId}`, position: 1, runId: 'run-1' },
    kind: 'application',
    application: {
      product: { identity: 'known', productId: SHELF_ID, productVersionId: VERSION },
      zones: [],
    },
  });
}

function compare(p = prepared(), b = bundle(), u = usage(3)) {
  return compareUsageToFrequencyRule({ prepared: p, bundle: b, usage: u });
}

describe('rule-side frequency window', () => {
  it('reports exceeds_maximum with honest provenance when count is strictly above max', () => {
    const result = compare();
    expect(result.state).toBe('exceeds_maximum');
    expect(result.observedCount).toBe(3);
    expect(result.maximum).toBe(2);
    expect(result.provenance.ruleId).toBe('rule-frequency');
    expect(result.provenance.ruleVersionId).toBe('v1');
    expect(result.provenance.ownerItemId).toBe(SHELF_ID);
    expect(result.provenance.versionId).toBe(VERSION);
    expect(result.provenance.goalId).toBe('basic_wash');
    expect(result.provenance.ruleEvidenceIds).toEqual(['ev-rule']);
    expect(result.provenance.bindingEvidenceIds).toEqual(['ev-binding']);
  });

  it('does not report overuse when count equals or is below the maximum', () => {
    expect(compare(prepared(), bundle(), usage(2)).state).toBe('not_exceeded');
    expect(compare(prepared(), bundle(), usage(1)).state).toBe('not_exceeded');
  });

  it('fails closed when the rule has no maximum', () => {
    const noMax = bundle({ rules: [rule({ effects: [frequencyEffect({ max: undefined, min: 1 })] })] });
    expect(compare(prepared(), noMax).state).toBe('insufficient');
  });

  it('fails closed when the rule has no window', () => {
    const noWindow = bundle({
      rules: [rule({ effects: [frequencyEffect({ window: undefined })] })],
    });
    expect(compare(prepared(), noWindow).state).toBe('insufficient');
  });

  it('fails closed on an observation window mismatch, including a one-millisecond shift', () => {
    const shifted = usage(3, { windowStart: '2026-11-01T00:00:00.001Z' });
    expect(compare(prepared(), bundle(), shifted).state).toBe('insufficient');
  });

  it('fails closed on a unit mismatch and on shampoo_session', () => {
    const wash = usage(3, { unit: 'wash_session' });
    expect(compare(prepared(), bundle(), wash).state).toBe('insufficient');
    const unsupportedRule = bundle({
      rules: [rule({ effects: [frequencyEffect({ unit: 'shampoo_session' })] })],
    });
    expect(compare(prepared(), unsupportedRule).state).toBe('unsupported');
  });

  it('fails closed when the rule condition is unknown or inapplicable', () => {
    const unknown = bundle({
      rules: [rule({ condition: { kind: 'fact_equals', fact: 'missing_fact', value: 'x' } })],
    });
    expect(compare(prepared(), unknown).state).toBe('insufficient');
    const inapplicable = bundle({
      rules: [rule({ condition: { kind: 'fact_equals', fact: 'goal', value: 'other_goal' } })],
    });
    expect(compare(prepared(), inapplicable).state).toBe('insufficient');
  });

  it('fails closed for a non-published rule and for missing rule or binding evidence', () => {
    const notPublished = bundle({ rules: [rule({ status: 'withdrawn' })] });
    expect(compare(prepared(), notPublished).state).toBe('insufficient');
    const noRuleEvidence = bundle({ rules: [rule({ evidenceIds: [] })] });
    expect(compare(prepared(), noRuleEvidence).state).toBe('insufficient');
    const noBindingEvidence = bundle({
      capabilities: [{ ...bundle().capabilities[0], evidenceIds: [] }],
    });
    expect(compare(prepared(), noBindingEvidence).state).toBe('insufficient');
  });

  it('fails closed for a manual or stale owned product', () => {
    const manual = prepared({
      products: [{ ...prepared().products[0], identity: 'manual', versionId: null }],
    });
    expect(compare(manual).state).toBe('insufficient');
    const stale = prepared({
      products: [{ ...prepared().products[0], versionId: '99999999-9999-4999-8999-999999999999' }],
    });
    expect(compare(stale).state).toBe('insufficient');
  });

  it('fails closed on mixed units and on incomplete or non-owner usage diagnostics', () => {
    const base = usage(3);
    const mixed: TrustedUsageInputResult = {
      observations: [
        ...base.observations,
        TrustedProductUsageSchema.parse({ ...base.observations[0], unit: 'wash_session' }),
      ],
      diagnostics: [],
    };
    expect(compare(prepared(), bundle(), mixed).state).toBe('insufficient');
    const incomplete: TrustedUsageInputResult = {
      observations: [],
      diagnostics: [{ code: 'ACTIVITIES_INCOMPLETE', detail: 'partial', eventIds: [], ownerItemIds: [] }],
    };
    expect(compare(prepared(), bundle(), incomplete).state).toBe('insufficient');
  });

  it('counts events exactly at both window edges and excludes one millisecond outside', () => {
    const window: TrustedUsageWindow = { unit: 'calendar_time', ...WINDOW };
    const derived = projectTrustedProductUsage({
      events: [
        applicationEvent('at-start', '2026-11-01T00:00:00.000Z'),
        applicationEvent('at-end', '2026-11-30T23:59:59.999Z'),
        applicationEvent('before', '2026-10-31T23:59:59.999Z'),
        applicationEvent('after', '2026-12-01T00:00:00.000Z'),
      ],
      prepared: prepared(),
      window,
    });
    expect(derived.observations[0].observedCount).toBe(2);
    expect(compare(prepared(), bundle(), derived).state).toBe('not_exceeded');
  });

  it('is deterministic when multiple published rules are supplied in a different order', () => {
    const second = rule({ ruleId: 'rule-frequency-second', effects: [frequencyEffect({ max: 9 })] });
    const b = bundle({ rules: [second, rule()] });
    const first = compare(prepared(), b);
    const reversed = compare(prepared(), bundle({ rules: [rule(), second] }));
    expect(JSON.stringify(reversed)).toBe(JSON.stringify(first));
  });
});
