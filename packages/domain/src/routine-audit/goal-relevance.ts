import type { RecommendationCondition } from '../recommendations/types.ts';

/**
 * A rule is relevant to a goal only if its condition actually mentions that
 * goal with the goal id. Rules that merely happen to apply through unrelated
 * profile facts cannot substantiate a goal-specific actionable outcome.
 *
 * Shared by the evaluator and the provenance validator so both apply the same
 * test to the same claim.
 */
export function conditionMentionsGoal(
  condition: RecommendationCondition,
  goalId: string,
): boolean {
  switch (condition.kind) {
    case 'fact_equals':
      return condition.fact === 'goal' && condition.value === goalId;
    case 'fact_in':
      return condition.fact === 'goal' && condition.values.includes(goalId);
    case 'capability_available':
      return false;
    case 'not':
      // An exclusion can never be positive evidence of goal relevance.
      // Treating `not(goal=current)` as relevant would be backwards.
      return false;
    case 'all':
    case 'any':
      return condition.conditions.some(child => conditionMentionsGoal(child, goalId));
  }
}
