/**
 * Domain-only `use_less_often` emission — synthetic fixtures only.
 * No UI/server/persistence wiring, no owner-facing frequency copy.
 */
import { describe, expect, it } from 'vitest';

import { evaluateRoutineAudit } from './evaluate.ts';
import {
  toRoutineAuditInput,
  validateAuditResult,
  type UseLessOftenOutcome,
} from './types.ts';
import { compareUsageToFrequencyRule } from './frequency-window.ts';
import {
  buildTrustedProductUsage,
  projectTrustedProductUsage,
  TrustedProductUsageSchema,
  type TrustedUsageInputResult,
} from './usage-input.ts';
import { CareEventSchema, type CareEvent } from '../care-events.ts';
import type { PreparedGuidanceInput, ReviewedGuidanceBundle } from '../guidance/types.ts';
import type { RecommendationRule } from '../recommendations/types.ts';

const VERSION = '22222222-2222-4222-8222-222222222222';
const SHELF_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OWNER = '10000000-0000-4000-8000-000000000001';
const OTHER_OWNER = '20000000-0000-4000-8000-000000000002';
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

function frequencyRule(overrides: Partial<RecommendationRule> = {}): RecommendationRule {
  return {
    ruleId: 'rule-frequency',
    versionId: 'v1',
    status: 'published',
    strength: 'hard',
    condition: { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' },
    effects: [
      {
        kind: 'frequency',
        unit: 'calendar_time',
        max: 2,
        window: WINDOW,
      },
      { kind: 'require_capability', capability: 'cleanse' },
    ],
    reason: 'Synthetic hard frequency rule.',
    evidenceIds: ['ev-rule'],
    ...overrides,
  };
}

function bundle(overrides: Partial<ReviewedGuidanceBundle> = {}): ReviewedGuidanceBundle {
  return {
    bundleId: 'bundle-use-less',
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
    rules: [frequencyRule()],
    marketData: { market: 'ZA', currency: 'ZAR' },
    ...overrides,
  };
}

function usage(count: number): TrustedUsageInputResult {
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
    })],
    diagnostics: [],
  };
}

function applicationEvent(eventId: string, value: string, lifecycle = 'active'): CareEvent {
  // Only activity-recorded events can be corrected/voided, and they carry
  // calendar precision — both are part of the canonical care-event contract.
  const nonActive = lifecycle !== 'active';
  return CareEventSchema.parse({
    eventId,
    date: nonActive ? { precision: 'day', value: value.slice(0, 10) } : { precision: 'exact', value },
    provenance: nonActive ? 'activity-recorded' : 'execution-confirmed',
    lifecycle,
    source: nonActive
      ? { recordId: 'activity-1', revision: 1, stepId: null, position: null, runId: null }
      : { recordId: 'exec-1', revision: null, stepId: `step-${eventId}`, position: 1, runId: 'run-1' },
    kind: 'application',
    application: {
      product: { identity: 'known', productId: SHELF_ID, productVersionId: VERSION },
      zones: [],
    },
  });
}

function emitted(p = prepared(), b = bundle(), u = usage(3)) {
  const result = evaluateRoutineAudit(toRoutineAuditInput(p, b), u);
  return {
    result,
    outcomes: result.outcomes.filter((o): o is UseLessOftenOutcome => o.kind === 'use_less_often'),
  };
}

describe('domain-only use_less_often', () => {
  it('emits a validated outcome with structured unit, maximum, window and count', () => {
    const { result, outcomes } = emitted();
    expect(outcomes).toHaveLength(1);
    const outcome = outcomes[0];
    expect(outcome.ownerItemId).toBe(SHELF_ID);
    expect(outcome.versionId).toBe(VERSION);
    expect(outcome.unit).toBe('calendar_time');
    expect(outcome.maximum).toBe(2);
    expect(outcome.observedCount).toBe(3);
    expect(outcome.windowStart).toBe(START);
    expect(outcome.windowEnd).toBe(END);
    expect(outcome.provenance.ruleId).toBe('rule-frequency');
    expect(outcome.provenance.ruleVersionId).toBe('v1');
    expect(outcome.provenance.factPath).toBe('goal');
    expect(outcome.provenance.evidenceIds).toContain('ev-rule');
    expect(JSON.stringify(outcome)).not.toContain('recommendedFrequency');
    expect(result.internalDiagnostics.some(d => d.code === 'MARKET_DATA_MISSING')).toBe(false);
  });

  it('does not emit when count equals or is below the maximum', () => {
    expect(emitted(prepared(), bundle(), usage(2)).outcomes).toHaveLength(0);
    expect(emitted(prepared(), bundle(), usage(1)).outcomes).toHaveLength(0);
  });

  it('does not emit for an advisory rule', () => {
    const advisory = bundle({ rules: [frequencyRule({ strength: 'advisory' })] });
    expect(emitted(prepared(), advisory).outcomes).toHaveLength(0);
  });

  it('does not emit for corrected or voided events', () => {
    const derived = projectTrustedProductUsage({
      events: [
        applicationEvent('void-1', '2026-11-02T10:00:00.000Z', 'voided'),
        applicationEvent('void-2', '2026-11-03T10:00:00.000Z', 'voided'),
      ],
      prepared: prepared(),
      window: { unit: 'calendar_time', ...WINDOW },
    });
    expect(derived.observations).toHaveLength(0);
    expect(emitted(prepared(), bundle(), derived).outcomes).toHaveLength(0);
  });

  it('does not emit for a foreign-owner usage source', () => {
    const foreign = buildTrustedProductUsage({
      ownerId: OWNER,
      sources: [{ provenance: 'execution-confirmed', ownerId: OTHER_OWNER, execution: undefined, care: [] } as never],
      prepared: prepared(),
      window: { unit: 'calendar_time', ...WINDOW },
    });
    expect(foreign.diagnostics.some(d => d.code === 'OWNER_MISMATCH')).toBe(true);
    expect(emitted(prepared(), bundle(), foreign).outcomes).toHaveLength(0);
  });

  it('does not emit for a manual or stale product', () => {
    const manual = prepared({ products: [{ ...prepared().products[0], identity: 'manual', versionId: null }] });
    const stale = prepared({ products: [{ ...prepared().products[0], versionId: '99999999-9999-4999-8999-999999999999' }] });
    expect(emitted(manual).outcomes).toHaveLength(0);
    expect(emitted(stale).outcomes).toHaveLength(0);
  });

  it('does not emit for conflicting rules or an unknown condition', () => {
    const second = frequencyRule({ ruleId: 'rule-frequency-second' });
    expect(emitted(prepared(), bundle({ rules: [second, frequencyRule()] })).outcomes).toHaveLength(0);
    const unknown = bundle({
      rules: [frequencyRule({ condition: { kind: 'fact_equals', fact: 'missing_fact', value: 'x' } })],
    });
    expect(emitted(prepared(), unknown).outcomes).toHaveLength(0);
  });

  it('does not emit with missing rule or binding evidence', () => {
    expect(emitted(prepared(), bundle({ rules: [frequencyRule({ evidenceIds: [] })] })).outcomes).toHaveLength(0);
    const noBindingEvidence = bundle({
      capabilities: [{ ...bundle().capabilities[0], evidenceIds: [] }],
    });
    expect(emitted(prepared(), noBindingEvidence).outcomes).toHaveLength(0);
  });

  it('does not emit for an unsupported unit', () => {
    const unsupported = bundle({
      rules: [frequencyRule({
        effects: [{ kind: 'frequency', unit: 'shampoo_session', max: 2, window: WINDOW }, { kind: 'require_capability', capability: 'cleanse' }],
      })],
    });
    expect(emitted(prepared(), unsupported).outcomes).toHaveLength(0);
  });

  it('counts same-window boundary events and emits only when over the maximum', () => {
    const boundary = projectTrustedProductUsage({
      events: [
        applicationEvent('edge-start', START),
        applicationEvent('edge-end', END),
      ],
      prepared: prepared(),
      window: { unit: 'calendar_time', ...WINDOW },
    });
    expect(boundary.observations[0].observedCount).toBe(2);
    expect(emitted(prepared(), bundle(), boundary).outcomes).toHaveLength(0);
    const over = bundle({ rules: [frequencyRule({
      effects: [{ kind: 'frequency', unit: 'calendar_time', max: 1, window: WINDOW }, { kind: 'require_capability', capability: 'cleanse' }],
    })] });
    expect(emitted(prepared(), over, boundary).outcomes).toHaveLength(1);
  });

  it('downgrades forged outcomes at the independent validation boundary', () => {
    const p = prepared();
    const b = bundle();
    const u = usage(3);
    const source = toRoutineAuditInput(p, b);
    const valid = emitted(p, b, u).outcomes[0];
    const comparison = compareUsageToFrequencyRule({ prepared: p, bundle: b, usage: u });
    const cp = comparison.provenance;
    const claim = {
      state: comparison.state,
      observedCount: comparison.observedCount,
      maximum: comparison.maximum,
      ruleId: cp.ruleId,
      ruleVersionId: cp.ruleVersionId,
      ownerItemId: cp.ownerItemId,
      versionId: cp.versionId,
      unit: cp.unit,
      windowStart: cp.windowStart,
      windowEnd: cp.windowEnd,
    };

    expect(validateAuditResult([valid], source, claim).validatedOutcomes).toHaveLength(1);
    // Without the trusted comparison, the directive claim cannot stand.
    expect(validateAuditResult([valid], source).validatedOutcomes).toHaveLength(0);

    const wrongCapability = { ...valid, capability: 'unrelated-capability' };
    expect(validateAuditResult([wrongCapability], source, claim).validatedOutcomes).toHaveLength(0);

    const inflated = { ...valid, observedCount: 99 };
    expect(validateAuditResult([inflated], source, claim).validatedOutcomes).toHaveLength(0);
  });

  it('preserves keep and insufficient behavior and deterministic ordering', () => {
    const keepOnly = bundle({
      rules: [{
        ruleId: 'rule-keep-only',
        versionId: 'v1',
        status: 'published',
        strength: 'hard',
        condition: { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' },
        effects: [{ kind: 'require_capability', capability: 'cleanse' }],
        reason: 'Synthetic keep rule.',
        evidenceIds: ['ev-rule'],
      }],
    });
    const keepResult = evaluateRoutineAudit(toRoutineAuditInput(prepared(), keepOnly), usage(9));
    expect(keepResult.outcomes.some(o => o.kind === 'keep')).toBe(true);
    expect(keepResult.outcomes.some(o => o.kind === 'use_less_often')).toBe(false);
    const insufficient = evaluateRoutineAudit(toRoutineAuditInput(prepared(), null), usage(9));
    expect(insufficient.outcomes.every(o => o.kind === 'insufficient_verified_information')).toBe(true);
    const first = emitted(prepared(), bundle(), usage(3)).result;
    const second = emitted(prepared(), bundle(), usage(3)).result;
    expect(JSON.stringify(second.outcomes)).toBe(JSON.stringify(first.outcomes));
  });
});
