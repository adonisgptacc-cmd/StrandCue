/**
 * Goal-context alignment between the two Routine Audit evaluators.
 *
 * Synthetic fixtures only. The trusted prepared goal must decide rule
 * applicability for both the insufficient-information evaluator and the keep
 * evaluator; a passport fact named `goal` must never create a divergence.
 */
import { describe, expect, it } from 'vitest';

import {
  evaluateInsufficientVerified,
  evaluateKeep,
  evaluateRoutineAudit,
} from './evaluate.ts';
import { toRoutineAuditInput } from './types.ts';
import type { PreparedGuidanceInput, ReviewedGuidanceBundle } from '../guidance/types.ts';
import type { RecommendationRule } from '../recommendations/types.ts';

const CAP = 'mild-cleanse';
const VERSION = 'v1';
const TRUSTED_GOAL = 'basic_wash';
const CONFLICTING_GOAL = 'frizz_control';

function prepared(options: {
  passportGoal?: string;
  ownsCapability?: boolean;
} = {}): PreparedGuidanceInput {
  return {
    schemaVersion: 1,
    goal: { id: TRUSTED_GOAL, label: 'Basic Wash' },
    availableMinutes: 30,
    passport: {
      facts: {
        pattern: 'curly',
        ...(options.passportGoal === undefined ? {} : { goal: options.passportGoal }),
      },
    },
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
      verifiedCapabilities: options.ownsCapability === false ? [] : [CAP],
      satisfiesExactCapability: true,
    }],
    tools: [],
    completeness: {
      passport: 'complete', services: 'complete', activities: 'complete',
      products: 'complete', tools: 'complete',
    },
  };
}

function rule(condition: RecommendationRule['condition'], id = 'rule-clean'): RecommendationRule {
  return {
    ruleId: id,
    versionId: VERSION,
    status: 'published',
    strength: 'hard',
    condition,
    effects: [{ kind: 'require_capability', capability: CAP }],
    reason: 'Synthetic rule for applicability alignment.',
    evidenceIds: ['ev-rule'],
  };
}

function bundle(rules: readonly RecommendationRule[]): ReviewedGuidanceBundle {
  return {
    bundleId: 'bundle-alignment',
    version: '1',
    status: 'published',
    reviewedAt: '2026-01-01T00:00:00Z',
    reviewedBy: 'synthetic-reviewer',
    authoredBy: 'synthetic-author',
    goals: [{ id: TRUSTED_GOAL, label: 'Basic Wash', requiredProfileFacts: [] }],
    capabilities: [{
      kind: 'product',
      versionId: VERSION,
      displayName: 'Reviewed catalogue label',
      verifiedCapabilities: [CAP],
      evidenceIds: ['ev-binding'],
      status: 'published',
      reviewedAt: '2026-01-01T00:00:00Z',
      reviewedBy: 'synthetic-reviewer',
      authoredBy: 'synthetic-author',
    }],
    rules: [...rules],
    marketData: { market: 'ZA', currency: 'ZAR' },
  };
}

const goalEquals = (value: string): RecommendationRule['condition'] =>
  ({ kind: 'fact_equals', fact: 'goal', value });

function gapsFor(p: PreparedGuidanceInput, rules: readonly RecommendationRule[]) {
  return evaluateInsufficientVerified(toRoutineAuditInput(p, bundle(rules)));
}

function keepsFor(p: PreparedGuidanceInput, rules: readonly RecommendationRule[]) {
  return evaluateKeep(toRoutineAuditInput(p, bundle(rules)));
}

describe('goal-context alignment of rule applicability', () => {
  it('a conflicting passport goal cannot hide a gap for a rule relevant to the trusted goal', () => {
    const p = prepared({ passportGoal: CONFLICTING_GOAL, ownsCapability: false });
    const rules = [goalEquals(TRUSTED_GOAL)].map(c => rule(c));
    const gaps = gapsFor(p, rules);
    expect(gaps.internalDiagnostics.some(d => d.code === 'CAPABILITY_NOT_SATISFIED')).toBe(true);
    expect(keepsFor(p, rules)).toHaveLength(0);
  });

  it('a conflicting passport goal cannot create a gap for a rule irrelevant to the trusted goal', () => {
    const p = prepared({ passportGoal: CONFLICTING_GOAL, ownsCapability: false });
    const rules = [goalEquals(CONFLICTING_GOAL)].map(c => rule(c));
    const gaps = gapsFor(p, rules);
    expect(gaps.internalDiagnostics.some(d => d.code === 'CAPABILITY_NOT_SATISFIED')).toBe(false);
    expect(keepsFor(p, rules)).toHaveLength(0);
  });

  it('not(goal=trusted) does not become applicable under a conflicting passport goal', () => {
    const p = prepared({ passportGoal: CONFLICTING_GOAL, ownsCapability: false });
    const rules = [{ kind: 'not' as const, condition: goalEquals(TRUSTED_GOAL) }]
      .map(c => rule(c));
    const gaps = gapsFor(p, rules);
    expect(gaps.internalDiagnostics.some(d => d.code === 'CAPABILITY_NOT_SATISFIED')).toBe(false);
    expect(keepsFor(p, rules)).toHaveLength(0);
  });

  it('unknown conditions stay fail-closed in both evaluators', () => {
    const p = prepared({ passportGoal: CONFLICTING_GOAL });
    const rules = [{ kind: 'fact_equals' as const, fact: 'unreviewed_fact', value: 'x' }]
      .map(c => rule(c));
    const gaps = gapsFor(p, rules);
    expect(gaps.internalDiagnostics.some(d => d.code === 'RULE_CONDITION_UNKNOWN')).toBe(true);
    expect(keepsFor(p, rules)).toHaveLength(0);
  });

  it('an inapplicable condition produces no keep and no capability gap', () => {
    const p = prepared({ passportGoal: CONFLICTING_GOAL, ownsCapability: false });
    const rules = [goalEquals('some_other_goal')].map(c => rule(c));
    const gaps = gapsFor(p, rules);
    expect(gaps.internalDiagnostics.some(d => d.code === 'CAPABILITY_NOT_SATISFIED')).toBe(false);
    expect(keepsFor(p, rules)).toHaveLength(0);
  });

  it('the composed result is deterministic under a conflicting passport goal', () => {
    const p = prepared({ passportGoal: CONFLICTING_GOAL, ownsCapability: false });
    const rules = [goalEquals(TRUSTED_GOAL)].map(c => rule(c));
    const first = evaluateRoutineAudit(toRoutineAuditInput(p, bundle(rules)));
    const second = evaluateRoutineAudit(toRoutineAuditInput(p, bundle(rules)));
    expect(JSON.stringify(second.outcomes)).toBe(JSON.stringify(first.outcomes));
    expect(JSON.stringify(second.internalDiagnostics)).toBe(JSON.stringify(first.internalDiagnostics));
  });
});
