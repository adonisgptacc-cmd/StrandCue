/**
 * Single source of truth for the `missing_category` rule gates. Both the
 * emitter and the fail-closed validator derive rule state here, so a forged
 * outcome cannot be accepted in a state where the emitter would refuse.
 */
import { collectEffects } from '../recommendations/apply-effects.ts';
import { evaluateRules } from '../recommendations/evaluate-rules.ts';
import { conditionMentionsGoal } from './goal-relevance.ts';
import { buildRecommendationContext } from './audit-context.ts';
import type { RoutineAuditInput } from './types.ts';

export interface AppliedRequirement {
  readonly ruleId: string;
  readonly versionId: string;
  readonly capability: string;
  readonly evidenceIds: readonly string[];
}

export interface MissingCategoryRuleState {
  /** Applied, published, hard, evidenced, goal-relevant require_capability effects. */
  readonly requirements: readonly AppliedRequirement[];
  /** ruleId@versionId keys of every applied rule, including non-require rules. */
  readonly appliedRuleKeys: readonly string[];
  /** Published hard require-capability rules whose condition is unknown. */
  readonly unknownRequireRuleIds: readonly string[];
  /** Rule IDs on either side of any hard effect conflict. */
  readonly conflictRuleIds: readonly string[];
}

const EMPTY: MissingCategoryRuleState = {
  requirements: [],
  appliedRuleKeys: [],
  unknownRequireRuleIds: [],
  conflictRuleIds: [],
};

export function ruleKey(ruleId: string, versionId: string): string {
  return `${ruleId}@${versionId}`;
}

function isHardEvidencedRequirement(rule: {
  readonly status: string;
  readonly strength: string;
  readonly evidenceIds: readonly string[];
  readonly effects: readonly { readonly kind: string }[];
}): boolean {
  return rule.status === 'published'
    && rule.strength === 'hard'
    && rule.evidenceIds.length > 0
    && rule.effects.some(effect => effect.kind === 'require_capability');
}

export function deriveMissingCategoryRuleState(input: RoutineAuditInput): MissingCategoryRuleState {
  const { bundle, prepared } = input;
  if (bundle === null || bundle.status !== 'published') return EMPTY;

  const evaluation = evaluateRules(buildRecommendationContext(input));
  const requirements: AppliedRequirement[] = [];
  const seen = new Set<string>();

  for (const entry of evaluation.applied) {
    const rule = bundle.rules.find(candidate =>
      candidate.ruleId === entry.ruleId && candidate.versionId === entry.versionId);
    if (rule === undefined || !isHardEvidencedRequirement(rule)) continue;
    if (!conditionMentionsGoal(rule.condition, prepared.goal.id)) continue;

    for (const effect of rule.effects) {
      if (effect.kind !== 'require_capability') continue;
      const key = `${rule.ruleId}\u0000${rule.versionId}\u0000${effect.capability}`;
      if (seen.has(key)) continue;
      seen.add(key);
      requirements.push({
        ruleId: rule.ruleId,
        versionId: rule.versionId,
        capability: effect.capability,
        evidenceIds: [...rule.evidenceIds],
      });
    }
  }

  const unknownRequireRuleIds: string[] = [];
  for (const entry of evaluation.unknown) {
    const rule = bundle.rules.find(candidate =>
      candidate.ruleId === entry.ruleId && candidate.versionId === entry.versionId);
    if (rule === undefined || !isHardEvidencedRequirement(rule)) continue;
    unknownRequireRuleIds.push(rule.ruleId);
  }

  const conflictRuleIds = Array.from(new Set(
    collectEffects(evaluation, bundle.rules).conflicts
      .flatMap(conflict => conflict.ruleRefs.map(ref => ref.split('@')[0])),
  ));

  return {
    requirements,
    appliedRuleKeys: evaluation.applied.map(entry => ruleKey(entry.ruleId, entry.versionId)),
    unknownRequireRuleIds: Array.from(new Set(unknownRequireRuleIds)).sort(),
    conflictRuleIds: conflictRuleIds.sort(),
  };
}
