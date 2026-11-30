/**
 * Domain-only product dependency binding — synthetic fixtures only.
 *
 * `bindProductDependencies` binds a published rule's declared dependency
 * (dependent product version + required companion capability) to exact owned
 * Shelf items. No missing_prerequisite emitter, no owner-facing copy, no
 * persistence, no Today/Edge wiring.
 */
import { describe, expect, it } from 'vitest';

import { bindProductDependencies } from './product-dependency.ts';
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

function rule(
  overrides: Partial<RecommendationRule> = {},
): RecommendationRule {
  return {
    ruleId: 'rule-require-companion',
    versionId: RULE_VERSION,
    status: 'published',
    strength: 'hard',
    condition: { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' },
    effects: [{ kind: 'require_capability', capability: 'condition' }],
    dependencies: [
      { dependentProductVersionId: VERSION, companionCapability: 'condition' },
    ],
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

describe('bindProductDependencies — version-scoped dependency binding', () => {
  it('binds one valid version-scoped dependency to one exact owned product', () => {
    const input = prepared({
      products: [shelfItem()],
    });
    const bindings = bindProductDependencies(bundle(), input.products);
    expect(bindings).toHaveLength(1);
    expect(bindings[0].dependentOwnerItemId).toBe(SHELF_A);
    expect(bindings[0].dependentVersionId).toBe(VERSION);
    expect(bindings[0].companionCapability).toBe('condition');
    expect(bindings[0].requiringRuleId).toBe('rule-require-companion');
    expect(bindings[0].requiringRuleVersionId).toBe(RULE_VERSION);
  });

  it('does not bind when no owned product matches the dependent version', () => {
    const input = prepared({ products: [] });
    const bindings = bindProductDependencies(bundle(), input.products);
    expect(bindings).toHaveLength(0);
  });

  it('rejects ambiguous match: two owned copies of one reviewed version', () => {
    const input = prepared({
      products: [shelfItem({ ownerItemId: SHELF_A }), shelfItem({ ownerItemId: SHELF_B })],
    });
    const bindings = bindProductDependencies(bundle(), input.products);
    expect(bindings).toHaveLength(0);
  });

  it('does not bind a manual product', () => {
    const input = prepared({
      products: [shelfItem({ identity: 'manual', versionId: null, verifiedCapabilities: [] })],
    });
    const bindings = bindProductDependencies(bundle(), input.products);
    expect(bindings).toHaveLength(0);
  });

  it('does not bind a null-version product', () => {
    const input = prepared({
      products: [{ ...shelfItem(), versionId: null }],
    });
    const bindings = bindProductDependencies(bundle(), input.products);
    expect(bindings).toHaveLength(0);
  });

  it('does not bind a withdrawn binding', () => {
    const input = prepared({ products: [shelfItem()] });
    const withdrawnBundle = bundle({
      capabilities: [{ ...bundle().capabilities[0], status: 'withdrawn' }],
    });
    const bindings = bindProductDependencies(withdrawnBundle, input.products);
    expect(bindings).toHaveLength(0);
  });

  it('does not bind a binding with no evidence', () => {
    const input = prepared({ products: [shelfItem()] });
    const noEvidenceBundle = bundle({
      capabilities: [{ ...bundle().capabilities[0], evidenceIds: [] }],
    });
    const bindings = bindProductDependencies(noEvidenceBundle, input.products);
    expect(bindings).toHaveLength(0);
  });

  it('rejects an unknown (non-guidance-vocabulary) companion capability', () => {
    const input = prepared({ products: [shelfItem()] });
    const badCapabilityBundle = bundle({
      rules: [rule({
        dependencies: [{ dependentProductVersionId: VERSION, companionCapability: 'not-a-real-capability' }],
      })],
    });
    const bindings = bindProductDependencies(badCapabilityBundle, input.products);
    expect(bindings).toHaveLength(0);
  });

  it('stays empty when the rule has no dependencies', () => {
    const input = prepared({ products: [shelfItem()] });
    const noDepsBundle = bundle({ rules: [rule({ dependencies: [] })] });
    const bindings = bindProductDependencies(noDepsBundle, input.products);
    expect(bindings).toHaveLength(0);
  });

  it('stays empty when the bundle is not published', () => {
    const input = prepared({ products: [shelfItem()] });
    for (const status of ['draft', 'withdrawn'] as const) {
      const bindings = bindProductDependencies(bundle({ status }), input.products);
      expect(bindings).toHaveLength(0);
    }
    expect(bindProductDependencies(null as any, input.products)).toHaveLength(0);
  });

  it('binds when the binding does not verify the companion capability (checked later)', () => {
    const input = prepared({ products: [shelfItem()] });
    const narrowBindingBundle = bundle({
      capabilities: [{
        ...bundle().capabilities[0],
        verifiedCapabilities: ['cleanse'], // binding verifies cleanse, not condition
      }],
    });
    const bindings = bindProductDependencies(narrowBindingBundle, input.products);
    expect(bindings).toHaveLength(1); // bindProductDependencies doesn't check capability match
  });
});
