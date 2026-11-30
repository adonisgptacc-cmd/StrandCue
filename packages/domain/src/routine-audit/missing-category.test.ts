/**
 * Domain-only `missing_category` emission — synthetic fixtures only.
 *
 * The category must be established by an applied, published, goal-relevant
 * hard require_capability rule, and absence must be proven from a complete
 * owner-scoped Shelf read. No UI/server/persistence wiring, no purchase copy.
 */
import { describe, expect, it } from 'vitest';

import { evaluateRoutineAudit } from './evaluate.ts';
import {
  MissingCategoryOutcomeSchema,
  toRoutineAuditInput,
  validateAuditResult,
  type InsufficientVerifiedInformationOutcome,
  type MissingCategoryOutcome,
  type RoutineAuditOutcome,
} from './types.ts';
import type { PreparedGuidanceInput, ReviewedGuidanceBundle } from '../guidance/types.ts';
import type { RecommendationRule } from '../recommendations/types.ts';

const CAP = 'condition';
const OTHER_CAP = 'cleanse';
const PRODUCT_VERSION = '33333333-3333-4333-8333-333333333333';
const RULE_VERSION = 'rule-v1';
const SHELF_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SHELF_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const RULE_EVIDENCE = 'ev-rule-missing-category';
const BINDING_EVIDENCE = 'ev-binding-missing-category';
const BLOCKED_CODE = 'SHELF_CAPABILITY_UNDETERMINED';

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
    products: [],
    tools: [],
    completeness: {
      passport: 'complete', services: 'complete', activities: 'complete',
      products: 'complete', tools: 'complete',
    },
    ...overrides,
  };
}

function coveringProduct(ownerItemId = SHELF_A) {
  return {
    ownerItemId,
    name: 'Synthetic reviewed conditioner',
    identity: 'exact' as const,
    versionId: PRODUCT_VERSION,
    review: 'reviewed' as const,
    verifiedCapabilities: [CAP],
    satisfiesExactCapability: true,
  };
}

function rule(overrides: Partial<RecommendationRule> = {}): RecommendationRule {
  return {
    ruleId: 'rule-require-condition',
    versionId: RULE_VERSION,
    status: 'published',
    strength: 'hard',
    condition: { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' },
    effects: [{ kind: 'require_capability', capability: CAP }],
    reason: 'Synthetic rule: basic wash requires a conditioning step.',
    evidenceIds: [RULE_EVIDENCE],
    ...overrides,
  };
}

function bundle(overrides: Partial<ReviewedGuidanceBundle> = {}): ReviewedGuidanceBundle {
  return {
    bundleId: 'bundle-missing-category',
    version: '1',
    status: 'published',
    reviewedAt: '2026-01-01T00:00:00Z',
    reviewedBy: 'synthetic-reviewer',
    authoredBy: 'synthetic-author',
    goals: [{ id: 'basic_wash', label: 'Basic Wash', requiredProfileFacts: [] }],
    capabilities: [{
      kind: 'product',
      versionId: PRODUCT_VERSION,
      displayName: 'Reviewed catalogue label',
      verifiedCapabilities: [CAP, OTHER_CAP],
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

function source(p = prepared(), b: ReviewedGuidanceBundle | null = bundle()) {
  return toRoutineAuditInput(p, b);
}

function run(p = prepared(), b: ReviewedGuidanceBundle | null = bundle()) {
  const input = source(p, b);
  const result = evaluateRoutineAudit(input);
  return { input, result };
}

function missing(result: ReturnType<typeof evaluateRoutineAudit>): readonly MissingCategoryOutcome[] {
  return result.outcomes.filter((outcome): outcome is MissingCategoryOutcome => outcome.kind === 'missing_category');
}

function blocked(
  result: ReturnType<typeof evaluateRoutineAudit>,
  code = BLOCKED_CODE,
): readonly InsufficientVerifiedInformationOutcome[] {
  return result.outcomes.filter(
    (outcome): outcome is InsufficientVerifiedInformationOutcome =>
      outcome.kind === 'insufficient_verified_information' && outcome.missingFacts.includes(code),
  );
}

function assertAllValid(outcomes: readonly RoutineAuditOutcome[], input: ReturnType<typeof source>) {
  const validation = validateAuditResult(outcomes, input);
  expect(validation.downgradedOutcomes).toHaveLength(0);
  expect(validation.validatedOutcomes).toHaveLength(outcomes.length);
}

describe('missing_category — positive mechanism proof', () => {
  it('emits one outcome with honest rule, version, fact and evidence provenance for a genuinely absent category', () => {
    const { input, result } = run();
    const emitted = missing(result);
    expect(emitted).toHaveLength(1);

    const outcome = emitted[0];
    expect(outcome.missingCategory).toBe(CAP);
    expect(outcome.requiringRuleIds).toEqual([rule().ruleId]);
    expect(outcome.goalId).toBe('basic_wash');
    expect(outcome.provenance.ruleId).toBe(rule().ruleId);
    expect(outcome.provenance.ruleVersionId).toBe(RULE_VERSION);
    expect(outcome.provenance.factPath).toBe('shelf.products.complete');
    expect(outcome.provenance.ownerItemId).toBe(null);
    expect([...(outcome.provenance.evidenceIds ?? [])].sort()).toEqual([RULE_EVIDENCE]);

    const copy = `${outcome.reason} ${JSON.stringify(outcome.provenance)}`.toLowerCase();
    expect(copy).not.toContain('buy');
    expect(copy).not.toContain('purchase');
    expect(copy).not.toContain('recommend');
    expect(copy).not.toContain('routine complete');
    assertAllValid(result.outcomes, input);
  });

  it('proves absence from an empty but complete owner-scoped Shelf', () => {
    const { result } = run(prepared({ products: [] }));
    expect(prepared().completeness.products).toBe('complete');
    expect(missing(result)).toHaveLength(1);
  });

  it('does not emit when an exact reviewed owned product covers the category', () => {
    const { result } = run(prepared({ products: [coveringProduct()] }));
    expect(missing(result)).toHaveLength(0);
  });
});

describe('missing_category — uncertain coverage fails closed', () => {
  it('returns insufficient_verified_information instead of missing_category for a manual product', () => {
    const manual = { ...coveringProduct(), identity: 'manual' as const, versionId: null, verifiedCapabilities: [] };
    const { result } = run(prepared({ products: [manual] }));
    expect(missing(result)).toHaveLength(0);
    expect(blocked(result).length).toBeGreaterThan(0);
  });

  it('returns insufficient_verified_information for unverified, stale and missing-capability products', () => {
    const variants = [
      { ...coveringProduct(), review: 'not_reviewed' as const },
      { ...coveringProduct(), review: 'withdrawn' as const },
      { ...coveringProduct(), versionId: 'stale-version' },
      { ...coveringProduct(), verifiedCapabilities: [] },
    ];
    for (const product of variants) {
      const { result } = run(prepared({ products: [product] }));
      expect(missing(result)).toHaveLength(0);
      expect(blocked(result).length).toBeGreaterThan(0);
    }
  });

  it('does not claim absence when prepared and published capabilities disagree', () => {
    const emptyBinding = bundle({
      capabilities: [{ ...bundle().capabilities[0], verifiedCapabilities: [] }],
    });
    const withEmptyBinding = prepared({ products: [coveringProduct()] });
    const narrowBinding = bundle({
      capabilities: [{ ...bundle().capabilities[0], verifiedCapabilities: [CAP] }],
    });
    const preparedExtra = prepared({
      products: [{ ...coveringProduct(), verifiedCapabilities: [CAP, OTHER_CAP] }],
    });

    expect(missing(run(withEmptyBinding, emptyBinding).result)).toHaveLength(0);
    expect(blocked(run(withEmptyBinding, emptyBinding).result).length).toBeGreaterThan(0);
    expect(missing(run(preparedExtra, narrowBinding).result)).toHaveLength(0);
    expect(blocked(run(preparedExtra, narrowBinding).result).length).toBeGreaterThan(0);
  });

  it('does not claim absence when the Shelf read is incomplete', () => {
    for (const state of ['missing', 'truncated', 'failed'] as const) {
      const { result } = run(prepared({
        products: [],
        completeness: { ...prepared().completeness, products: state },
      }));
      expect(missing(result)).toHaveLength(0);
      expect(blocked(result).length).toBeGreaterThan(0);
    }
  });

  it('does not claim absence when owner identity on a shelf record is uncertain', () => {
    const duplicate = { ...coveringProduct(), verifiedCapabilities: [] };
    const { result } = run(prepared({ products: [duplicate, { ...duplicate }] }));
    expect(missing(result)).toHaveLength(0);
    expect(blocked(result).length).toBeGreaterThan(0);
  });
});

describe('missing_category — rule gates fail closed', () => {
  it('never turns an advisory rule into a directive', () => {
    const { result } = run(prepared(), bundle({ rules: [rule({ strength: 'advisory' })] }));
    expect(missing(result)).toHaveLength(0);
  });

  it('does not emit for an unknown rule condition', () => {
    const unknown = rule({ condition: { kind: 'fact_equals', fact: 'unreviewed_fact', value: 'x' } });
    const { result } = run(prepared(), bundle({ rules: [unknown] }));
    expect(missing(result)).toHaveLength(0);
    expect(blocked(result, 'RULE_CONDITION_UNKNOWN').length).toBeGreaterThan(0);
  });

  it('does not emit for an inapplicable rule', () => {
    const otherGoal = rule({ condition: { kind: 'fact_equals', fact: 'goal', value: 'other_goal' } });
    const { result } = run(prepared(), bundle({ rules: [otherGoal] }));
    expect(missing(result)).toHaveLength(0);
  });

  it('does not emit for a rule with no evidence or a withdrawn bundle', () => {
    expect(missing(run(prepared(), bundle({ rules: [rule({ evidenceIds: [] })] })).result)).toHaveLength(0);
    for (const status of ['draft', 'withdrawn'] as const) {
      expect(missing(run(prepared(), bundle({ status })).result)).toHaveLength(0);
    }
    expect(missing(run(prepared(), null).result)).toHaveLength(0);
  });

  it('does not emit when ordering rules conflict', () => {
    const excluding = rule({
      ruleId: 'rule-exclude-condition',
      effects: [{ kind: 'exclude_capability', capability: CAP }],
    });
    const { result } = run(prepared(), bundle({ rules: [rule(), excluding] }));
    expect(missing(result)).toHaveLength(0);
    expect(blocked(result, 'RULE_CONFLICT').length).toBeGreaterThan(0);
  });
});

describe('missing_category — boundary and determinism', () => {
  it('follows the exact owner-scoped Shelf and does not leak across an owner switch', () => {
    const empty = prepared({ products: [] });
    const covered = prepared({ products: [coveringProduct(SHELF_B)] });
    expect(missing(run(empty).result)).toHaveLength(1);
    expect(missing(run(covered).result)).toHaveLength(0);

    // Swapping only the shelf contents swaps the decision: it follows the
    // owner-scoped records, not a cached or global category state.
    const swappedA = prepared({ products: [coveringProduct(SHELF_A)] });
    const swappedB = prepared({ products: [] });
    expect(missing(run(swappedA).result)).toHaveLength(0);
    expect(missing(run(swappedB).result)).toHaveLength(1);
  });

  it('orders multiple missing categories deterministically and is repeatable', () => {
    const secondRule = rule({
      ruleId: 'rule-require-cleanse',
      effects: [{ kind: 'require_capability', capability: OTHER_CAP }],
    });
    const sourceInput = source(prepared(), bundle({ rules: [secondRule, rule()] }));
    const first = evaluateRoutineAudit(sourceInput);
    const second = evaluateRoutineAudit(sourceInput);

    expect(missing(first).map(outcome => outcome.missingCategory)).toEqual([OTHER_CAP, CAP]);
    expect(JSON.stringify(first.outcomes)).toBe(JSON.stringify(second.outcomes));
    assertAllValid(first.outcomes, sourceInput);
  });

  it('downgrades a forged missing_category with unknown rule provenance', () => {
    const valid = missing(run().result)[0];
    expect(valid).toBeDefined();
    const forged = {
      ...valid,
      requiringRuleIds: ['not-a-published-rule'],
      provenance: { ...valid.provenance, ruleId: 'not-a-published-rule' },
    };
    const sourceInput = source();
    const validation = validateAuditResult([forged], sourceInput);
    expect(validation.downgradedOutcomes).toHaveLength(1);
    expect(validation.downgradedOutcomes[0].kind).toBe('insufficient_verified_information');
    expect(validation.validatedOutcomes).toHaveLength(0);
  });

  it('downgrades a forged outcome when a rule mentions the goal but did not apply', () => {
    const valid = missing(run().result)[0];
    expect(valid).toBeDefined();
    const inapplicable = rule({
      condition: { kind: 'all', conditions: [
        { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' },
        { kind: 'fact_equals', fact: 'pattern', value: 'straight' },
      ] },
    });
    const adversarial = source(
      prepared({ passport: { facts: { pattern: 'curly' } } }),
      bundle({ rules: [inapplicable] }),
    );
    const validation = validateAuditResult([valid], adversarial);
    expect(validation.downgradedOutcomes).toHaveLength(1);
    expect(validation.validatedOutcomes).toHaveLength(0);
  });

  it('downgrades a forged outcome under conflicting or unknown rule gates', () => {
    const valid = missing(run().result)[0];
    expect(valid).toBeDefined();
    const excluding = rule({
      ruleId: 'rule-exclude-condition',
      effects: [{ kind: 'exclude_capability', capability: CAP }],
    });
    const conflictInput = source(prepared(), bundle({ rules: [rule(), excluding] }));
    const unknownInput = source(prepared(), bundle({ rules: [rule({
      condition: { kind: 'fact_equals', fact: 'unreviewed_fact', value: 'x' },
    })] }));
    expect(validateAuditResult([valid], conflictInput).downgradedOutcomes).toHaveLength(1);
    expect(validateAuditResult([valid], unknownInput).downgradedOutcomes).toHaveLength(1);
  });

  it('requires an honest goal and evidence binding in the contract', () => {
    const valid = missing(run().result)[0];
    expect(valid).toBeDefined();
    const withoutGoal = {
      kind: valid.kind,
      missingCategory: valid.missingCategory,
      requiringRuleIds: valid.requiringRuleIds,
      provenance: valid.provenance,
      reason: valid.reason,
    };
    expect(() => MissingCategoryOutcomeSchema.parse(withoutGoal)).toThrow();
    expect(() => MissingCategoryOutcomeSchema.parse({
      ...valid,
      provenance: { ...valid.provenance, evidenceIds: [] },
    })).not.toThrow(); // shape is honest; the validator rejects empty evidence below
    expect(validateAuditResult([{ ...valid, provenance: { ...valid.provenance, evidenceIds: [] } }], source()).downgradedOutcomes)
      .toHaveLength(1);
  });
});
