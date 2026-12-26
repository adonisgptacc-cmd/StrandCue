/**
 * Shared, pure rule context for every Routine Audit evaluator and for the
 * validation boundary. Keeping this here avoids an evaluate.ts <-> types.ts
 * cycle and guarantees that emitters and validator see identical rule state.
 */
import type { RecommendationContext } from '../recommendations/types.ts';
import type { RoutineAuditInput } from './types.ts';

export function buildRecommendationContext(input: RoutineAuditInput): RecommendationContext {
  const { prepared, bundle } = input;
  return {
    requestId: 'audit-eval',
    asOf: bundle?.reviewedAt ?? '1970-01-01T00:00:00Z',
    goal: prepared.goal.id,
    // The trusted prepared goal is authoritative for BOTH evaluators. Without
    // this forced fact a passport `goal` would shadow it inside the rule
    // engine, making the insufficient and keep evaluators disagree on whether
    // the same rule applies.
    profileFacts: {
      ...prepared.passport.facts,
      goal: prepared.goal.id,
    },
    products: prepared.products.map(p => ({
      productId: p.ownerItemId,
      versionId: p.versionId ?? 'unknown',
      name: p.name,
      owned: true,
      available: p.identity === 'exact' && p.versionId !== null,
      verifiedCapabilities: [...p.verifiedCapabilities],
      unknownCapabilities: [],
    })),
    tools: prepared.tools.map(t => ({
      toolId: t.ownerItemId,
      versionId: t.versionId ?? 'unknown',
      name: t.name,
      available: t.identity === 'exact' && t.versionId !== null,
      verifiedCapabilities: [...t.verifiedCapabilities],
    })),
    historyFacts: {},
    environmentFacts: {},
    rules: bundle?.rules ? [...bundle.rules] : [],
  };
}
