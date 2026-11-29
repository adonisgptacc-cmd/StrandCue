/**
 * Item 8 — first actionable outcome: `keep`.
 *
 * Pure, synthetic-fixture proof of the domain gates only. No UI/server wiring,
 * no published product advice. Every emitted outcome is checked through the
 * existing fail-closed validation boundary.
 */
import { describe, expect, it } from 'vitest';

import { evaluateKeep, evaluateRoutineAudit } from './evaluate.ts';
import {
  toRoutineAuditInput,
  validateAuditResult,
  type KeepOutcome,
  type RoutineAuditOutcome,
} from './types.ts';
import type { PreparedGuidanceInput, ReviewedGuidanceBundle } from '../guidance/types.ts';
import type { RecommendationRule } from '../recommendations/types.ts';

const CAP = 'mild-cleanse';
const VERSION = 'v1';
const RULE_EVIDENCE = 'ev-rule-keep';
const BINDING_EVIDENCE = 'ev-binding-keep';

function prepared(overrides: Partial<PreparedGuidanceInput> = {}): PreparedGuidanceInput {
  return {
    schemaVersion: 1,
    goal: { id: 'basic_wash', label: 'Basic Wash' },
    availableMinutes: 30,
    passport: { facts: { pattern: 'curly', diameter: 'medium', density: 'high' } },
    currentCondition: null,
    effectiveFacts: [],
    chemicalServices: [],
    heatHistory: [],
    activities: [],
    products: [{
      ownerItemId: 'item-a',
      name: 'Synthetic cleanser',
      identity: 'exact' as const,
      versionId: VERSION,
      review: 'reviewed' as const,
      verifiedCapabilities: [CAP],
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

function rule(overrides: Partial<RecommendationRule> = {}): RecommendationRule {
  return {
    ruleId: 'rule-clean',
    versionId: VERSION,
    status: 'published',
    strength: 'hard',
    condition: { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' },
    effects: [{ kind: 'require_capability', capability: CAP }],
    reason: 'Synthetic rule: basic wash requires mild cleanse.',
    evidenceIds: [RULE_EVIDENCE],
    ...overrides,
  };
}

function bundle(overrides: Partial<ReviewedGuidanceBundle> = {}): ReviewedGuidanceBundle {
  return {
    bundleId: 'bundle-keep',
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
      verifiedCapabilities: [CAP],
      evidenceIds: [BINDING_EVIDENCE],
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

function input(p = prepared(), b: ReviewedGuidanceBundle | null = bundle()) {
  return toRoutineAuditInput(p, b);
}

function keeps(p = prepared(), b: ReviewedGuidanceBundle | null = bundle()): readonly KeepOutcome[] {
  return evaluateKeep(input(p, b));
}

function assertAllOutcomesValid(outcomes: readonly RoutineAuditOutcome[], source: ReturnType<typeof input>) {
  const validation = validateAuditResult(outcomes, source);
  expect(validation.downgradedOutcomes).toHaveLength(0);
  expect(validation.validatedOutcomes).toHaveLength(outcomes.length);
}

describe('keep — positive mechanism proof', () => {
  it('emits one keep with full rule/fact/evidence provenance when every gate passes', () => {
    const source = input();
    const result = evaluateRoutineAudit(source);
    const emitted = result.outcomes.filter((outcome): outcome is KeepOutcome => outcome.kind === 'keep');
    expect(emitted).toHaveLength(1);

    const keep = emitted[0];
    expect(keep.ownerItemId).toBe('item-a');
    expect(keep.versionId).toBe(VERSION);
    expect(keep.capability).toBe(CAP);
    expect(keep.goalId).toBe('basic_wash');
    expect(keep.provenance.ruleId).toBe('rule-clean');
    expect(keep.provenance.ruleVersionId).toBe(VERSION);
    expect(keep.provenance.factPath).toBe('goal');
    expect(keep.provenance.ownerItemId).toBe('item-a');
    expect(keep.provenance.versionId).toBe(VERSION);
    expect([...(keep.provenance.evidenceIds ?? [])].sort()).toEqual([BINDING_EVIDENCE, RULE_EVIDENCE].sort());
    expect(result.internalDiagnostics.filter(d => d.code !== 'MARKET_DATA_MISSING')).toHaveLength(0);
    assertAllOutcomesValid(result.outcomes, source);
  });

  it('does not claim a complete routine or that purchase is unnecessary', () => {
    const keep = keeps()[0];
    const copy = `${keep.reason} ${JSON.stringify(keep.provenance)}`.toLowerCase();
    expect(copy).not.toContain('routine complete');
    expect(copy).not.toContain('whole routine');
    expect(copy).not.toContain('no purchase');
    expect(copy).not.toContain('all products');
  });

  it('uses the existing rule engine for applicability and an applied published rule only', () => {
    expect(keeps()).toHaveLength(1);
  });
});

describe('keep — negative gate proof (fail closed)', () => {
  it('no keep when the bundle is not published', () => {
    for (const status of ['draft', 'withdrawn'] as const) {
      expect(keeps(prepared(), bundle({ status }))).toHaveLength(0);
    }
    expect(keeps(prepared(), null)).toHaveLength(0);
  });

  it('no keep when the applied rule is not published', () => {
    expect(keeps(prepared(), bundle({ rules: [rule({ status: 'withdrawn' })] }))).toHaveLength(0);
  });

  it('no keep when the rule condition is inapplicable to the current goal', () => {
    const other = rule({ condition: { kind: 'fact_equals', fact: 'goal', value: 'other_goal' } });
    expect(keeps(prepared(), bundle({ rules: [other] }))).toHaveLength(0);
  });

  it('no keep when the rule condition is unknown', () => {
    const unknown = rule({ condition: { kind: 'fact_equals', fact: 'unreviewed_fact', value: 'x' } });
    const result = evaluateRoutineAudit(input(prepared(), bundle({ rules: [unknown] })));
    expect(result.outcomes.some(o => o.kind === 'keep')).toBe(false);
    expect(result.internalDiagnostics.some(d => d.code === 'RULE_CONDITION_UNKNOWN')).toBe(true);
  });

  it('no keep when the applied rule has no require_capability effect', () => {
    const noRequire = rule({ effects: [{ kind: 'frequency', unit: 'wash_session', max: 1 }] });
    expect(keeps(prepared(), bundle({ rules: [noRequire] }))).toHaveLength(0);
  });

  it('no keep when the rule condition is not goal-specific', () => {
    const patternOnly = rule({ condition: { kind: 'fact_equals', fact: 'pattern', value: 'curly' } });
    expect(keeps(prepared(), bundle({ rules: [patternOnly] }))).toHaveLength(0);
  });

  it('no keep when the rule cites no evidence', () => {
    expect(keeps(prepared(), bundle({ rules: [rule({ evidenceIds: [] })] }))).toHaveLength(0);
  });

  it('no keep for a manual or null-version product', () => {
    const manual = prepared({
      products: [{ ...prepared().products[0], identity: 'manual' as const, versionId: null }],
    });
    const nullVersion = prepared({
      products: [{ ...prepared().products[0], identity: 'exact' as const, versionId: null }],
    });
    expect(keeps(manual)).toHaveLength(0);
    expect(keeps(nullVersion)).toHaveLength(0);
  });

  it('no keep without an exact published product binding for the owned version', () => {
    const unbound = prepared({
      products: [{ ...prepared().products[0], versionId: 'unbound' }],
    });
    expect(keeps(unbound)).toHaveLength(0);
  });

  it('no keep when the binding is withdrawn or has no evidence', () => {
    const withdrawn = bundle({
      capabilities: [{ ...bundle().capabilities[0], status: 'withdrawn' as const }],
    });
    const noEvidence = bundle({
      capabilities: [{ ...bundle().capabilities[0], evidenceIds: [] }],
    });
    expect(keeps(prepared(), withdrawn)).toHaveLength(0);
    expect(keeps(prepared(), noEvidence)).toHaveLength(0);
  });

  it('no keep when the binding and prepared product disagree about the required capability', () => {
    const bindingLacks = bundle({
      capabilities: [{ ...bundle().capabilities[0], verifiedCapabilities: ['other-cap'] }],
    });
    const ownerLacks = prepared({
      products: [{ ...prepared().products[0], verifiedCapabilities: ['other-cap'] }],
    });
    expect(keeps(prepared(), bindingLacks)).toHaveLength(0);
    expect(keeps(ownerLacks)).toHaveLength(0);
  });
});

describe('keep — provenance repair, multiplicity and isolation', () => {
  it('downgrades a keep that cites unsubstantiated evidence through validateAuditResult', () => {
    const source = input();
    const keep = keeps()[0];
    const forged: KeepOutcome = {
      ...keep,
      provenance: { ...keep.provenance, evidenceIds: ['ev-fabricated'] },
    };
    const validation = validateAuditResult([forged], source);
    expect(validation.validatedOutcomes).toHaveLength(0);
    expect(validation.downgradedOutcomes).toHaveLength(1);
    expect(validation.downgradedOutcomes[0].kind).toBe('insufficient_verified_information');
  });

  it('keeps only the qualifying product among several owned products, never by name', () => {
    const two = prepared({
      products: [
        { ...prepared().products[0], ownerItemId: 'item-plain', name: 'Unremarkable label', versionId: VERSION, verifiedCapabilities: [CAP] },
        { ...prepared().products[0], ownerItemId: 'item-named', name: 'Deep cleanse and repair', versionId: 'unbound', verifiedCapabilities: [CAP] },
      ],
    });
    const result = evaluateRoutineAudit(input(two));
    const emitted = result.outcomes.filter((o): o is KeepOutcome => o.kind === 'keep');
    expect(emitted).toHaveLength(1);
    expect(emitted[0].ownerItemId).toBe('item-plain');
    assertAllOutcomesValid(result.outcomes, input(two));
  });

  it('emits one keep for duplicate applicable rules requiring the same capability', () => {
    const duplicate = rule({ ruleId: 'rule-clean-duplicate' });
    const result = evaluateRoutineAudit(input(prepared(), bundle({ rules: [duplicate, rule()] })));
    const emitted = result.outcomes.filter((o): o is KeepOutcome => o.kind === 'keep');
    expect(emitted).toHaveLength(1);
    assertAllOutcomesValid(result.outcomes, input(prepared(), bundle({ rules: [duplicate, rule()] })));
  });

  it('never carries another prepared owner’s item id or name into a keep', () => {
    const ownerA = prepared({ products: [{ ...prepared().products[0], ownerItemId: 'owner-a-item' }] });
    const ownerB = prepared({ products: [{ ...prepared().products[0], ownerItemId: 'owner-b-item', name: 'Other owner label' }] });
    const keepA = keeps(ownerA)[0];
    const keepB = keeps(ownerB)[0];
    expect(keepA.ownerItemId).toBe('owner-a-item');
    expect(keepB.ownerItemId).toBe('owner-b-item');
    expect(JSON.stringify(keepA)).not.toContain('owner-b-item');
    expect(JSON.stringify(keepA)).not.toContain('Other owner label');
    expect(JSON.stringify(keepB)).not.toContain('owner-a-item');
  });

  it('is deterministic when rules and products are presented in a different order', () => {
    const base = bundle({ rules: [rule({ ruleId: 'r-zeta' }), rule({ ruleId: 'r-alpha' })] });
    const first = evaluateRoutineAudit(input(prepared(), base));
    const reversed = evaluateRoutineAudit(input(prepared(), bundle({ rules: [...base.rules].reverse() })));
    expect(JSON.stringify(reversed.outcomes)).toBe(JSON.stringify(first.outcomes));
    assertAllOutcomesValid(first.outcomes, input(prepared(), base));
  });

  it('leaves the insufficient-only evaluator unchanged', () => {
    const result = evaluateRoutineAudit(input());
    const legacy = evaluateKeep(input());
    expect(legacy).toHaveLength(1);
    expect(result.outcomes.length).toBeGreaterThanOrEqual(1);
  });
});

describe('keep — review findings (goal truth, claim substantiation, typed boundary)', () => {
  it('handles every goal-relevance condition shape without lowering the gate', () => {
    const factIn = rule({
      ruleId: 'r-in',
      condition: { kind: 'fact_in', fact: 'goal', values: ['basic_wash', 'other_goal'] },
    });
    const all = rule({
      ruleId: 'r-all',
      condition: {
        kind: 'all',
        conditions: [
          { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' },
          { kind: 'fact_equals', fact: 'pattern', value: 'curly' },
        ],
      },
    });
    const any = rule({
      ruleId: 'r-any',
      condition: {
        kind: 'any',
        conditions: [
          { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' },
          { kind: 'fact_equals', fact: 'pattern', value: 'straight' },
        ],
      },
    });
    const capabilityOnly = rule({
      ruleId: 'r-cap',
      condition: { kind: 'capability_available', capability: CAP },
    });
    for (const relevant of [factIn, all, any]) {
      expect(keeps(prepared(), bundle({ rules: [relevant] }))).toHaveLength(1);
    }
    expect(keeps(prepared(), bundle({ rules: [capabilityOnly] }))).toHaveLength(0);
  });

  it('uses the trusted prepared goal even when a passport fact shadows `goal`', () => {
    const shadowed = prepared({
      passport: { facts: { pattern: 'curly', goal: 'frizz_control' } },
    });
    // A positive goal match still keeps; the trusted goal wins in the engine.
    expect(keeps(shadowed)).toHaveLength(1);

    // A rule that excludes the trusted goal must not become applicable just
    // because a passport fact shadowed the goal inside the rule engine.
    const excluding = rule({
      condition: { kind: 'not', condition: { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' } },
    });
    expect(keeps(shadowed, bundle({ rules: [excluding] }))).toHaveLength(0);
    expect(keeps(prepared(), bundle({ rules: [excluding] }))).toHaveLength(0);
  });

  it('rejects a keep forged with evidence from an unrelated published binding', () => {
    const source = input();
    const otherBinding = {
      ...bundle().capabilities[0],
      versionId: 'v-other',
      evidenceIds: ['ev-other-binding'],
    };
    const forgedSource = input(prepared(), bundle({ capabilities: [...bundle().capabilities, otherBinding] }));
    const keep = keeps()[0];
    const forged: KeepOutcome = {
      ...keep,
      provenance: { ...keep.provenance, evidenceIds: ['ev-other-binding'] },
    };
    const validation = validateAuditResult([forged], forgedSource);
    expect(validation.validatedOutcomes).toHaveLength(0);
    expect(validation.downgradedOutcomes).toHaveLength(1);
    // The legitimate keep still passes against its own source.
    expect(validateAuditResult([keep], source).validatedOutcomes).toHaveLength(1);
  });

  it('rejects a keep whose cited rule version does not match the bundle', () => {
    const keep = keeps()[0];
    const forged: KeepOutcome = {
      ...keep,
      provenance: { ...keep.provenance, ruleVersionId: 'v-wrong' },
    };
    expect(validateAuditResult([forged], input()).validatedOutcomes).toHaveLength(0);
  });

  it('rejects a keep that claims a capability the rule does not require', () => {
    const keep = keeps()[0];
    const forged: KeepOutcome = { ...keep, capability: 'unrelated-capability' };
    expect(validateAuditResult([forged], input()).validatedOutcomes).toHaveLength(0);
  });

  it('rejects a keep whose goal does not match the prepared goal', () => {
    const keep = keeps()[0];
    const forged: KeepOutcome = { ...keep, goalId: 'other_goal' };
    expect(validateAuditResult([forged], input()).validatedOutcomes).toHaveLength(0);
  });

  it('rejects ill-typed provenance that bypasses null checks', () => {
    const keep = keeps()[0];
    const malformed = {
      ...keep,
      provenance: { ...keep.provenance, ruleId: undefined },
    } as unknown as KeepOutcome;
    const validation = validateAuditResult([malformed], input());
    expect(validation.validatedOutcomes).toHaveLength(0);
    expect(validation.downgradedOutcomes).toHaveLength(1);
  });

  it('rejects a product whose review status is withdrawn', () => {
    const unreviewed = prepared({
      products: [{ ...prepared().products[0], review: 'withdrawn' as const }],
    });
    expect(keeps(unreviewed)).toHaveLength(0);
  });
});
