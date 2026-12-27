/**
 * Domain-only dependency binding application — synthetic fixtures only.
 *
 * `evaluateDependencyBindings` re-derives `bindProductDependencies` from the
 * trusted owner-scoped prepared input (never trusting a caller-supplied
 * `productDependencies` array), then evaluates each bound rule's applicability
 * with the existing rule evaluator. Only applicable, published,
 * evidence-backed bindings are carried into the derived Routine Audit input.
 * Unknown, conflicting, advisory or inapplicable rules are recorded as
 * internal fail-closed diagnostics and never become a prerequisite claim.
 * No missing_prerequisite emitter, no owner-facing copy, no persistence, no
 * Today/Edge wiring.
 */
import { describe, expect, it } from 'vitest';

import { evaluateDependencyBindings } from './dependency-bindings.ts';
import {
  toRoutineAuditInput,
  type RoutineAuditInput,
} from './types.ts';
import type { PreparedGuidanceInput, ReviewedGuidanceBundle } from '../guidance/types.ts';
import type { RecommendationRule } from '../recommendations/types.ts';

const VERSION = '33333333-3333-4333-8333-333333333333';
const SHELF_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SHELF_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const RULE_VERSION = 'rule-v1';
const RULE_EVIDENCE = 'ev-rule-dependency';
const BINDING_EVIDENCE = 'ev-binding-dependency';

function shelfItem(overrides: Partial<{
  ownerItemId: string;
  versionId: string | null;
  identity: 'exact' | 'manual';
  review: 'reviewed' | 'withdrawn' | 'not_reviewed' | 'not_applicable';
  verifiedCapabilities: string[];
  satisfiesExactCapability: boolean;
}> = {}): PreparedGuidanceInput['products'][number] {
  return {
    ownerItemId: overrides.ownerItemId ?? SHELF_A,
    name: 'Synthetic reviewed product',
    identity: overrides.identity ?? 'exact',
    versionId: overrides.versionId ?? VERSION,
    review: overrides.review ?? 'reviewed',
    verifiedCapabilities: overrides.verifiedCapabilities ?? ['cleanse'],
    satisfiesExactCapability: overrides.satisfiesExactCapability ?? true,
  };
}

function rule(overrides: Partial<RecommendationRule> = {}): RecommendationRule {
  return {
    ruleId: 'rule-require-companion',
    versionId: RULE_VERSION,
    status: 'published',
    strength: 'hard',
    condition: { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' },
    effects: [{ kind: 'require_capability', capability: 'condition' }],
    dependencies: [{ dependentProductVersionId: VERSION, companionCapability: 'condition' }],
    reason: 'Synthetic rule: basic wash requires condition companion.',
    evidenceIds: [RULE_EVIDENCE],
    ...overrides,
  };
}

function bundle(overrides: Partial<ReviewedGuidanceBundle> = {}): ReviewedGuidanceBundle {
  return {
    bundleId: 'bundle-dependency',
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
      verifiedCapabilities: ['cleanse', 'condition'],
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

function prepared(overrides: Partial<{
  products: PreparedGuidanceInput['products'];
  completeness: PreparedGuidanceInput['completeness'];
  productDependencies: PreparedGuidanceInput['productDependencies'];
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
    productDependencies: [],
    ...overrides,
  };
}

function makeInput(overrides: Partial<{
  prepared: PreparedGuidanceInput;
  bundle: ReviewedGuidanceBundle | null;
}> = {}): RoutineAuditInput {
  return toRoutineAuditInput(
    overrides.prepared ?? prepared(),
    overrides.bundle ?? bundle(),
  );
}

describe('evaluateDependencyBindings — re-derives and filters bindings', () => {
  it('carries one exact applicable binding into the derived input', () => {
    const { input, diagnostics, bindings } = evaluateDependencyBindings(
      makeInput({ prepared: prepared({ products: [shelfItem()] }) }),
    );
    expect(bindings).toHaveLength(1);
    expect(bindings[0].dependentOwnerItemId).toBe(SHELF_A);
    expect(bindings[0].dependentVersionId).toBe(VERSION);
    expect(bindings[0].companionCapability).toBe('condition');
    expect(input.prepared.productDependencies).toHaveLength(1);
    expect(input.prepared.productDependencies[0]).toEqual(bindings[0]);
    expect(diagnostics).toHaveLength(0);
  });

  it('does not trust a caller-supplied productDependencies array', () => {
    const forged = {
      dependentOwnerItemId: 'forged-owner',
      dependentVersionId: VERSION,
      companionCapability: 'condition',
      requiringRuleId: 'rule-require-companion',
      requiringRuleVersionId: RULE_VERSION,
      evidenceIds: [],
    };
    const { input } = evaluateDependencyBindings(
      makeInput({
        prepared: prepared({ products: [], productDependencies: [forged] }),
      }),
    );
    expect(input.prepared.productDependencies).toHaveLength(0);
  });

  it('fails closed on two owned copies of one version (ambiguous)', () => {
    const { input, diagnostics, bindings } = evaluateDependencyBindings(
      makeInput({
        prepared: prepared({
          products: [shelfItem({ ownerItemId: SHELF_A }), shelfItem({ ownerItemId: SHELF_B })],
        }),
      }),
    );
    expect(bindings).toHaveLength(0);
    expect(input.prepared.productDependencies).toHaveLength(0);
    expect(diagnostics.some(d => d.category === 'rule' && d.code === 'RULE_DEPENDENCY_AMBIGUOUS')).toBe(true);
  });

  it('does not bind when no owned product matches the dependent version', () => {
    const { input, bindings } = evaluateDependencyBindings(
      makeInput({ prepared: prepared({ products: [] }) }),
    );
    expect(bindings).toHaveLength(0);
    expect(input.prepared.productDependencies).toHaveLength(0);
  });

  it('does not bind a manual or stale item', () => {
    const manual = prepared({
      products: [shelfItem({ identity: 'manual', versionId: null, verifiedCapabilities: [] })],
    });
    const stale = prepared({
      products: [shelfItem({ versionId: 'stale-version' })],
    });
    for (const p of [manual, stale]) {
      const { bindings } = evaluateDependencyBindings(makeInput({ prepared: p }));
      expect(bindings).toHaveLength(0);
    }
  });

  it('does not bind when the rule or binding lacks evidence', () => {
    const noRuleEvidence = makeInput({
      prepared: prepared({ products: [shelfItem()] }),
      bundle: bundle({ rules: [rule({ evidenceIds: [] })] }),
    });
    const noBindingEvidence = makeInput({
      prepared: prepared({ products: [shelfItem()] }),
      bundle: bundle({
        capabilities: [{ ...bundle().capabilities[0], evidenceIds: [] }],
      }),
    });
    for (const inp of [noRuleEvidence, noBindingEvidence]) {
      const { bindings } = evaluateDependencyBindings(inp);
      expect(bindings).toHaveLength(0);
    }
  });

  it('excludes a binding whose rule condition is unknown', () => {
    const unknownCondition = rule({
      condition: { kind: 'fact_equals', fact: 'unreviewed_fact', value: 'x' },
    });
    const { input, diagnostics, bindings } = evaluateDependencyBindings(
      makeInput({
        prepared: prepared({ products: [shelfItem()] }),
        bundle: bundle({ rules: [unknownCondition] }),
      }),
    );
    expect(bindings).toHaveLength(0);
    expect(input.prepared.productDependencies).toHaveLength(0);
    expect(diagnostics.some(d => d.category === 'rule' && d.code === 'RULE_CONDITION_UNKNOWN')).toBe(true);
  });

  it('excludes a binding whose rule condition is inapplicable to the goal', () => {
    const otherGoal = rule({
      condition: { kind: 'fact_equals', fact: 'goal', value: 'other_goal' },
    });
    const { input, bindings } = evaluateDependencyBindings(
      makeInput({
        prepared: prepared({ products: [shelfItem()] }),
        bundle: bundle({ rules: [otherGoal] }),
      }),
    );
    expect(bindings).toHaveLength(0);
    expect(input.prepared.productDependencies).toHaveLength(0);
  });

  it('excludes a binding whose rule is withdrawn', () => {
    const withdrawn = rule({ status: 'withdrawn' });
    const { input, bindings } = evaluateDependencyBindings(
      makeInput({
        prepared: prepared({ products: [shelfItem()] }),
        bundle: bundle({ rules: [withdrawn] }),
      }),
    );
    expect(bindings).toHaveLength(0);
    expect(input.prepared.productDependencies).toHaveLength(0);
  });

  it('excludes a binding whose rule is advisory strength', () => {
    const advisory = rule({ strength: 'advisory' });
    const { input, bindings } = evaluateDependencyBindings(
      makeInput({
        prepared: prepared({ products: [shelfItem()] }),
        bundle: bundle({ rules: [advisory] }),
      }),
    );
    expect(bindings).toHaveLength(0);
    expect(input.prepared.productDependencies).toHaveLength(0);
  });

  it('does not change the guidance decision when no dependencies exist', () => {
    const base = makeInput({ prepared: prepared({ products: [] }) });
    const { input: derived } = evaluateDependencyBindings(base);
    expect(derived.prepared.productDependencies).toHaveLength(0);
    expect(derived.prepared.products).toEqual(base.prepared.products);
    expect(derived.bundle).toBe(base.bundle);
  });

  it('excludes a binding when the rule declares no dependencies', () => {
    const noDeps = rule({ dependencies: [] });
    const { input, diagnostics, bindings } = evaluateDependencyBindings(
      makeInput({
        prepared: prepared({ products: [shelfItem()] }),
        bundle: bundle({ rules: [noDeps] }),
      }),
    );
    expect(bindings).toHaveLength(0);
    expect(input.prepared.productDependencies).toHaveLength(0);
    expect(diagnostics).toHaveLength(0);
  });

  it('excludes a binding whose rule conflicts with another applicable rule', () => {
    const conflicting = rule({
      ruleId: 'rule-exclude-condition',
      effects: [{ kind: 'exclude_capability', capability: 'condition' }],
      dependencies: [{ dependentProductVersionId: VERSION, companionCapability: 'condition' }],
    });
    const { input, diagnostics, bindings } = evaluateDependencyBindings(
      makeInput({
        prepared: prepared({ products: [shelfItem()] }),
        bundle: bundle({ rules: [rule(), conflicting] }),
      }),
    );
    expect(bindings).toHaveLength(0);
    expect(input.prepared.productDependencies).toHaveLength(0);
    expect(diagnostics.some(d => d.category === 'rule' && d.code === 'RULE_DEPENDENCY_CONFLICT')).toBe(true);
  });

  it('does not record ambiguity when there is exactly one owned copy', () => {
    const { diagnostics } = evaluateDependencyBindings(
      makeInput({ prepared: prepared({ products: [shelfItem()] }) }),
    );
    expect(diagnostics.some(d => d.code === 'RULE_DEPENDENCY_AMBIGUOUS')).toBe(false);
  });
});
