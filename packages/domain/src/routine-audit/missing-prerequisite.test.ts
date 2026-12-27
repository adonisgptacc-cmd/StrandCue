/**
 * Domain-only `missing_prerequisite` outcome — synthetic fixtures only.
 *
 * Emits only when a published hard rule with evidence binds to exactly one
 * exact reviewed owned dependent product/version AND a complete owner-scoped
 * Shelf read proves no verified owned item supplies the required companion
 * capability. Distinct from the goal-level `missing_category` outcome.
 * No Today/Edge exposure, persistence, product advice or publication.
 */
import { describe, expect, it } from 'vitest';

import { evaluateRoutineAudit } from './evaluate.ts';
import {
  toRoutineAuditInput,
  type MissingPrerequisiteOutcome,
  type RoutineAuditInput,
  type RoutineAuditOutcome,
  validateAuditResult,
} from './types.ts';
import type { PreparedGuidanceInput, ReviewedGuidanceBundle } from '../guidance/types.ts';
import type { RecommendationRule } from '../recommendations/types.ts';

const COMPANION_CAP = 'condition';
const DEP_VERSION = '33333333-3333-4333-8333-333333333333';
const COMP_VERSION = '44444444-4444-4444-8444-444444444444';
const DEP_SHELF_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const DEP_SHELF_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const COMP_SHELF_A = 'cccccccc-cccc-4ccc-8cc-cccccccccccc';
const RULE_VERSION = 'rule-v1';
const RULE_EVIDENCE = 'ev-rule-prerequisite';
const BINDING_EVIDENCE = 'ev-binding-prerequisite';
const COMP_BINDING_EVIDENCE = 'ev-binding-companion';

function dependentShelfItem(overrides: Partial<{
  ownerItemId: string;
  versionId: string | null;
  identity: 'exact' | 'manual';
  review: 'reviewed' | 'withdrawn' | 'not_reviewed' | 'not_applicable';
  verifiedCapabilities: string[];
  satisfiesExactCapability: boolean;
}> = {}): PreparedGuidanceInput['products'][number] {
  return {
    ownerItemId: overrides.ownerItemId ?? DEP_SHELF_A,
    name: 'Synthetic dependent product',
    identity: overrides.identity ?? 'exact',
    versionId: overrides.versionId === undefined ? DEP_VERSION : overrides.versionId,
    review: overrides.review ?? 'reviewed',
    verifiedCapabilities: overrides.verifiedCapabilities ?? ['cleanse'],
    satisfiesExactCapability: overrides.satisfiesExactCapability ?? true,
  };
}

function companionShelfItem(ownerItemId = COMP_SHELF_A) {
  return {
    ownerItemId,
    name: 'Synthetic reviewed companion',
    identity: 'exact' as const,
    versionId: COMP_VERSION,
    review: 'reviewed' as const,
    verifiedCapabilities: [COMPANION_CAP],
    satisfiesExactCapability: true,
  };
}

let ruleCounter = 0;

function rule(overrides: Partial<RecommendationRule> = {}): RecommendationRule {
  ruleCounter += 1;
  return {
    ruleId: `rule-require-companion-${ruleCounter}`,
    versionId: RULE_VERSION,
    status: 'published',
    strength: 'hard',
    condition: { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' },
    effects: [{ kind: 'require_capability', capability: COMPANION_CAP }],
    dependencies: [{ dependentProductVersionId: DEP_VERSION, companionCapability: COMPANION_CAP }],
    reason: 'Synthetic rule: dependent product requires companion capability.',
    evidenceIds: [RULE_EVIDENCE],
    ...overrides,
  };
}

function bundle(overrides: Partial<ReviewedGuidanceBundle> = {}): ReviewedGuidanceBundle {
  return {
    bundleId: 'bundle-prerequisite',
    version: '1',
    status: 'published',
    reviewedAt: '2026-01-01T00:00:00Z',
    reviewedBy: 'synthetic-reviewer',
    authoredBy: 'synthetic-author',
    goals: [{ id: 'basic_wash', label: 'Basic Wash', requiredProfileFacts: [] }],
    capabilities: [{
      kind: 'product',
      versionId: DEP_VERSION,
      displayName: 'Reviewed dependent',
      verifiedCapabilities: ['cleanse'],
      evidenceIds: [BINDING_EVIDENCE],
      status: 'published',
      reviewedAt: '2026-01-01T00:00:00Z',
      reviewedBy: 'synthetic-reviewer',
      authoredBy: 'synthetic-author',
    }, {
      kind: 'product',
      versionId: COMP_VERSION,
      displayName: 'Reviewed companion',
      verifiedCapabilities: [COMPANION_CAP],
      evidenceIds: [COMP_BINDING_EVIDENCE],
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

function prepared(overrides: Partial<{
  products: PreparedGuidanceInput['products'];
  completeness: PreparedGuidanceInput['completeness'];
}> = {}): PreparedGuidanceInput {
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
    products: [],
    tools: [],
    completeness: {
      passport: 'complete', services: 'complete', activities: 'complete',
      products: 'complete', tools: 'complete',
    },
    ...overrides,
  };
}

function makeInput(overrides: Partial<{
  prepared: PreparedGuidanceInput;
  bundle: ReviewedGuidanceBundle | null;
}> = {}) {
  return toRoutineAuditInput(
    overrides.prepared ?? prepared(),
    overrides.bundle !== undefined ? overrides.bundle : bundle(),
  );
}

function prerequisite(outcome: RoutineAuditOutcome): MissingPrerequisiteOutcome | undefined {
  return outcome.kind === 'missing_prerequisite' ? outcome : undefined;
}

function blocked(outcome: RoutineAuditOutcome): boolean {
  return outcome.kind === 'insufficient_verified_information';
}

function validPrerequisiteCase() {
  const prep = prepared({ products: [dependentShelfItem()] });
  const reviewedBundle = bundle();
  const input = makeInput({ prepared: prep, bundle: reviewedBundle });
  const emitted = evaluateRoutineAudit(input).outcomes.map(prerequisite).filter(Boolean);
  expect(emitted).toHaveLength(1);
  return { outcome: emitted[0]!, input, prep, reviewedBundle };
}

/**
 * The published binding verifies the companion, but the owner's prepared
 * shelf record omits it. Coverage is undetermined, not absent.
 */
function bindingVerifiesCompanionButPreparedOmitsIt(reviewedBundle: ReviewedGuidanceBundle): ReviewedGuidanceBundle {
  return {
    ...reviewedBundle,
    capabilities: reviewedBundle.capabilities.map(capability =>
      capability.versionId === DEP_VERSION
        ? { ...capability, verifiedCapabilities: ['cleanse', COMPANION_CAP] }
        : capability),
  };
}

function requireUnrelatedCapability(reviewedBundle: ReviewedGuidanceBundle): ReviewedGuidanceBundle {
  return {
    ...reviewedBundle,
    rules: reviewedBundle.rules.map(rule => ({
      ...rule,
      effects: [{ kind: 'require_capability' as const, capability: 'moisturise' }],
    })),
  };
}

function assertAllValid(outcomes: readonly RoutineAuditOutcome[], input: RoutineAuditInput) {
  const validation = validateAuditResult(outcomes, input);
  expect(validation.downgradedOutcomes).toHaveLength(0);
  expect(validation.validatedOutcomes).toHaveLength(outcomes.length);
}

describe('missing_prerequisite — domain-only outcome', () => {
  it('emits one outcome when an applied published hard rule binds a dependent product and no owned product covers the companion', () => {
    const inp = makeInput({ prepared: prepared({ products: [dependentShelfItem()] }) });
    const result = evaluateRoutineAudit(inp);
    const emitted = result.outcomes.map(prerequisite).filter(Boolean);
    expect(emitted).toHaveLength(1);
    const p = emitted[0]!;
    expect(p.requiredCapability).toBe(COMPANION_CAP);
    expect(p.requiringRuleId).toMatch(/^rule-require-companion-\d+$/);
    expect(p.provenance.ruleId).toMatch(/^rule-require-companion-\d+$/);
    expect(p.provenance.ruleVersionId).toBe(RULE_VERSION);
    expect(p.provenance.ownerItemId).toBe(DEP_SHELF_A);
    expect(p.provenance.versionId).toBe(DEP_VERSION);
    expect([...(p.provenance.evidenceIds ?? [])].sort()).toEqual([BINDING_EVIDENCE, RULE_EVIDENCE].sort());
    assertAllValid(result.outcomes, inp);
  });

  it('does not emit when an owned product covers the companion capability', () => {
    const inp = makeInput({ prepared: prepared({ products: [dependentShelfItem(), companionShelfItem()] }) });
    const result = evaluateRoutineAudit(inp);
    expect(result.outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
  });

  it('does not emit for a manual dependent product', () => {
    const inp = makeInput({ prepared: prepared({ products: [dependentShelfItem({ identity: 'manual', versionId: null, verifiedCapabilities: [] })] }) });
    const result = evaluateRoutineAudit(inp);
    expect(result.outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
    expect(result.outcomes.filter(blocked).length).toBeGreaterThan(0);
  });

  it('does not emit for a null-version dependent product', () => {
    const inp = makeInput({ prepared: prepared({ products: [dependentShelfItem({ versionId: null })] }) });
    const result = evaluateRoutineAudit(inp);
    expect(result.outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
    expect(result.outcomes.filter(blocked).length).toBeGreaterThan(0);
  });

  it('does not emit when the Shelf read is incomplete', () => {
    for (const state of ['missing', 'truncated', 'failed'] as const) {
      const inp = makeInput({ prepared: prepared({ products: [], completeness: { ...prepared().completeness, products: state } }) });
      const result = evaluateRoutineAudit(inp);
      expect(result.outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
      expect(result.outcomes.filter(blocked).length).toBeGreaterThan(0);
    }
  });

  it('does not emit when two owned copies of the dependent version exist (ambiguous)', () => {
    const inp = makeInput({ prepared: prepared({ products: [dependentShelfItem({ ownerItemId: DEP_SHELF_A }), dependentShelfItem({ ownerItemId: DEP_SHELF_B })] }) });
    const result = evaluateRoutineAudit(inp);
    expect(result.outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
    expect(result.outcomes.filter(blocked).length).toBeGreaterThan(0);
  });

  it('does not emit for an advisory rule', () => {
    const inp = makeInput({
      prepared: prepared({ products: [dependentShelfItem()] }),
      bundle: bundle({ rules: [rule({ strength: 'advisory' })] }),
    });
    const result = evaluateRoutineAudit(inp);
    expect(result.outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
  });

  it('does not emit for a dependency rule with no require_capability effect', () => {
    const inp = makeInput({
      prepared: prepared({ products: [dependentShelfItem()] }),
      bundle: bundle({ rules: [rule({ effects: [{ kind: 'prefer_capability', capability: COMPANION_CAP }] })] }),
    });
    const result = evaluateRoutineAudit(inp);
    expect(result.outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
  });

  it('does not emit for an applied rule that is not relevant to the goal', () => {
    const inp = makeInput({
      prepared: prepared({ products: [dependentShelfItem()] }),
      bundle: bundle({ rules: [rule({ condition: { kind: 'fact_equals', fact: 'pattern', value: 'curly' } })] }),
    });
    const result = evaluateRoutineAudit(inp);
    expect(result.outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
    expect(result.outcomes.filter(blocked).length).toBeGreaterThan(0);
  });

  it('does not emit for a rule with an unknown condition', () => {
    const inp = makeInput({
      prepared: prepared({ products: [dependentShelfItem()] }),
      bundle: bundle({ rules: [rule({ condition: { kind: 'fact_equals', fact: 'unreviewed_fact', value: 'x' } })] }),
    });
    const result = evaluateRoutineAudit(inp);
    expect(result.outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
    expect(result.outcomes.filter(blocked).length).toBeGreaterThan(0);
  });

  it('does not emit for an inapplicable rule', () => {
    const inp = makeInput({
      prepared: prepared({ products: [dependentShelfItem()] }),
      bundle: bundle({ rules: [rule({ condition: { kind: 'fact_equals', fact: 'goal', value: 'other_goal' } })] }),
    });
    const result = evaluateRoutineAudit(inp);
    expect(result.outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
  });

  it('does not emit when rule or binding lacks evidence', () => {
    const inp1 = makeInput({
      prepared: prepared({ products: [dependentShelfItem()] }),
      bundle: bundle({ rules: [rule({ evidenceIds: [] })] }),
    });
    expect(evaluateRoutineAudit(inp1).outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);

    const inp2 = makeInput({
      prepared: prepared({ products: [dependentShelfItem()] }),
      bundle: bundle({ capabilities: [{ ...bundle().capabilities[0], evidenceIds: [] }] }),
    });
    expect(evaluateRoutineAudit(inp2).outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
  });

  it('does not emit when the bundle is null/draft/withdrawn', () => {
    for (const status of ['draft', 'withdrawn'] as const) {
      const inp = makeInput({ prepared: prepared({ products: [dependentShelfItem()] }), bundle: bundle({ status }) });
      expect(evaluateRoutineAudit(inp).outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
    }
    const inp = makeInput({ prepared: prepared({ products: [dependentShelfItem()] }), bundle: null });
    expect(evaluateRoutineAudit(inp).outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
  });

  it('does not emit for a non-reviewed dependent product', () => {
    const inp = makeInput({ prepared: prepared({ products: [dependentShelfItem({ review: 'not_reviewed' })] }) });
    const result = evaluateRoutineAudit(inp);
    expect(result.outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
    expect(result.outcomes.filter(blocked).length).toBeGreaterThan(0);
  });

  it('does not emit when the dependent product binding is not published', () => {
    const inp = makeInput({
      prepared: prepared({ products: [dependentShelfItem()] }),
      bundle: bundle({ capabilities: [{ ...bundle().capabilities[0], status: 'withdrawn' }] }),
    });
    const result = evaluateRoutineAudit(inp);
    expect(result.outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
    expect(result.outcomes.filter(blocked).length).toBeGreaterThan(0);
  });

  it('does not emit when the dependent product binding lacks evidence', () => {
    const inp = makeInput({
      prepared: prepared({ products: [dependentShelfItem()] }),
      bundle: bundle({ capabilities: [{ ...bundle().capabilities[0], evidenceIds: [] }] }),
    });
    const result = evaluateRoutineAudit(inp);
    expect(result.outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
    expect(result.outcomes.filter(blocked).length).toBeGreaterThan(0);
  });

  it('does not emit when no owned product matches the dependent version (absent owner)', () => {
    const inp = makeInput({ prepared: prepared({ products: [companionShelfItem()] }) });
    const result = evaluateRoutineAudit(inp);
    expect(result.outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
    expect(result.outcomes.filter(blocked).length).toBeGreaterThan(0);
  });

  it('rejects a forged missing_prerequisite outcome', () => {
    const { outcome, input } = validPrerequisiteCase();
    const forged = {
      ...outcome,
      provenance: { ...outcome.provenance, ruleId: 'nonexistent-rule' },
    } as MissingPrerequisiteOutcome;
    const validation = validateAuditResult([forged], input);
    expect(validation.downgradedOutcomes).toHaveLength(1);
    expect(validation.validatedOutcomes).toHaveLength(0);
  });

  it('rejects a forged missing_prerequisite that cites invented evidence', () => {
    const { outcome, input } = validPrerequisiteCase();
    const forged = {
      ...outcome,
      provenance: { ...outcome.provenance, evidenceIds: ['ev-invented'] },
    } as MissingPrerequisiteOutcome;
    const validation = validateAuditResult([forged], input);
    expect(validation.downgradedOutcomes).toHaveLength(1);
    expect(validation.validatedOutcomes).toHaveLength(0);
  });

  it('rejects a forged missing_prerequisite that cites no evidence', () => {
    const { outcome, input } = validPrerequisiteCase();
    const forged = {
      ...outcome,
      provenance: { ...outcome.provenance, evidenceIds: [] },
    } as MissingPrerequisiteOutcome;
    const validation = validateAuditResult([forged], input);
    expect(validation.downgradedOutcomes).toHaveLength(1);
    expect(validation.validatedOutcomes).toHaveLength(0);
  });

  it('rejects a forged missing_prerequisite when an owned product covers the companion', () => {
    const { outcome, reviewedBundle } = validPrerequisiteCase();
    const input = makeInput({
      prepared: prepared({ products: [dependentShelfItem(), companionShelfItem()] }),
      bundle: reviewedBundle,
    });
    const validation = validateAuditResult([outcome], input);
    expect(validation.downgradedOutcomes).toHaveLength(1);
    expect(validation.validatedOutcomes).toHaveLength(0);
  });

  it('rejects a forged missing_prerequisite for a non-reviewed dependent product', () => {
    const { outcome, reviewedBundle } = validPrerequisiteCase();
    const input = makeInput({
      prepared: prepared({ products: [dependentShelfItem({ review: 'not_reviewed' })] }),
      bundle: reviewedBundle,
    });
    const validation = validateAuditResult([outcome], input);
    expect(validation.downgradedOutcomes).toHaveLength(1);
    expect(validation.validatedOutcomes).toHaveLength(0);
  });

  it('rejects a forged missing_prerequisite with mismatched provenance owner/version', () => {
    const { outcome, input } = validPrerequisiteCase();
    const forged = {
      ...outcome,
      provenance: {
        ...outcome.provenance,
        ownerItemId: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
        versionId: 'unknown-version',
      },
    } as MissingPrerequisiteOutcome;
    const validation = validateAuditResult([forged], input);
    expect(validation.downgradedOutcomes).toHaveLength(1);
    expect(validation.validatedOutcomes).toHaveLength(0);
  });

  it('refuses and downgrades when a second dependency rule is inapplicable', () => {
    const { outcome, reviewedBundle } = validPrerequisiteCase();
    const input = makeInput({
      prepared: prepared({ products: [dependentShelfItem()] }),
      bundle: bundle({
        rules: [
          ...reviewedBundle.rules,
          rule({ condition: { kind: 'fact_equals', fact: 'goal', value: 'other_goal' } }),
        ],
      }),
    });
    const result = evaluateRoutineAudit(input);
    expect(result.outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
    expect(result.outcomes.filter(blocked).length).toBeGreaterThan(0);
    const validation = validateAuditResult([outcome], input);
    expect(validation.downgradedOutcomes).toHaveLength(1);
    expect(validation.validatedOutcomes).toHaveLength(0);
  });

  it('does not emit when the binding verifies the companion but the prepared product omits it', () => {
    const { reviewedBundle } = validPrerequisiteCase();
    const input = makeInput({
      prepared: prepared({ products: [dependentShelfItem()] }),
      bundle: bindingVerifiesCompanionButPreparedOmitsIt(reviewedBundle),
    });
    const result = evaluateRoutineAudit(input);
    expect(result.outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
    expect(result.outcomes.filter(blocked).length).toBeGreaterThan(0);
  });

  it('downgrades a forged missing_prerequisite when prepared and published capabilities disagree', () => {
    const { outcome, reviewedBundle } = validPrerequisiteCase();
    const input = makeInput({
      prepared: prepared({ products: [dependentShelfItem()] }),
      bundle: bindingVerifiesCompanionButPreparedOmitsIt(reviewedBundle),
    });
    const validation = validateAuditResult([outcome], input);
    expect(validation.downgradedOutcomes).toHaveLength(1);
    expect(validation.validatedOutcomes).toHaveLength(0);
  });

  it('does not emit when the declared companion is not a require_capability effect of the rule', () => {
    const { reviewedBundle } = validPrerequisiteCase();
    const input = makeInput({
      prepared: prepared({ products: [dependentShelfItem()] }),
      bundle: requireUnrelatedCapability(reviewedBundle),
    });
    expect(evaluateRoutineAudit(input).outcomes.map(prerequisite).filter(Boolean)).toHaveLength(0);
  });

  it('downgrades a forged missing_prerequisite when the companion effect is unrelated', () => {
    const { outcome, reviewedBundle } = validPrerequisiteCase();
    const input = makeInput({
      prepared: prepared({ products: [dependentShelfItem()] }),
      bundle: requireUnrelatedCapability(reviewedBundle),
    });
    const validation = validateAuditResult([outcome], input);
    expect(validation.downgradedOutcomes).toHaveLength(1);
    expect(validation.validatedOutcomes).toHaveLength(0);
  });
});
