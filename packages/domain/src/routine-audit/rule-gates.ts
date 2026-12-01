/**
 * Single source of truth for the `missing_category` rule gates. Both the
 * emitter and the fail-closed validator derive rule state here, so a forged
 * outcome cannot be accepted in a state where the emitter would refuse.
 */
import { collectEffects } from '../recommendations/apply-effects.ts';
import { evaluateRules } from '../recommendations/evaluate-rules.ts';
import { conditionMentionsGoal } from './goal-relevance.ts';
import { buildRecommendationContext } from './audit-context.ts';
import { isGuidanceCapability } from '../guidance/capability-vocabulary.ts';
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

/** An applied, published, hard, evidenced dependency declaration. */
export interface AppliedDependency {
  readonly ruleId: string;
  readonly versionId: string;
  readonly dependentProductVersionId: string;
  readonly companionCapability: string;
  readonly evidenceIds: readonly string[];
}

/**
 * Single source of truth for the `missing_prerequisite` rule gates, used by
 * both the emitter and the fail-closed validator. A forged outcome cannot be
 * accepted for a rule that was advisory, inapplicable, goal-irrelevant,
 * non-directive, unknown, conflicting or lacking evidence.
 */
export interface MissingPrerequisiteRuleState {
  readonly dependencies: readonly AppliedDependency[];
  readonly appliedRuleKeys: readonly string[];
  /** Applied rule keys whose condition actually mentions the audited goal. */
  readonly goalRelevantRuleKeys: readonly string[];
  /** Dependency rules that did not apply in this context (global gate). */
  readonly notAppliedRuleIds: readonly string[];
  /** Dependency rules irrelevant to the audited goal (global gate). */
  readonly nonGoalRelevantRuleIds: readonly string[];
  readonly unknownRuleIds: readonly string[];
  readonly conflictRuleIds: readonly string[];
  readonly declarationRuleIds: readonly string[];
}

const EMPTY_PREREQUISITE: MissingPrerequisiteRuleState = {
  dependencies: [],
  appliedRuleKeys: [],
  goalRelevantRuleKeys: [],
  notAppliedRuleIds: [],
  nonGoalRelevantRuleIds: [],
  unknownRuleIds: [],
  conflictRuleIds: [],
  declarationRuleIds: [],
};

export function deriveMissingPrerequisiteRuleState(input: RoutineAuditInput): MissingPrerequisiteRuleState {
  const { bundle } = input;
  if (bundle === null || bundle.status !== 'published') return EMPTY_PREREQUISITE;

  const dependencies: AppliedDependency[] = [];
  const seen = new Set<string>();
  for (const rule of bundle.rules) {
    if (rule.status !== 'published' || rule.strength !== 'hard') continue;
    if (rule.evidenceIds.length === 0) continue;
    // A dependency declaration only-authorises a directive when the rule
    // actually requires that companion capability. An unrelated effect cannot
    // be repurposed into a product-level absence claim.
    for (const dep of rule.dependencies ?? []) {
      if (!isGuidanceCapability(dep.companionCapability)) continue;
      if (!rule.effects.some(effect =>
        effect.kind === 'require_capability' && effect.capability === dep.companionCapability)) continue;
      const key = `${rule.ruleId}\u0000${rule.versionId}\u0000${dep.dependentProductVersionId}\u0000${dep.companionCapability}`;
      if (seen.has(key)) continue;
      seen.add(key);
      dependencies.push({
        ruleId: rule.ruleId,
        versionId: rule.versionId,
        dependentProductVersionId: dep.dependentProductVersionId,
        companionCapability: dep.companionCapability,
        evidenceIds: [...rule.evidenceIds],
      });
    }
  }
  if (dependencies.length === 0) return EMPTY_PREREQUISITE;

  const evaluation = evaluateRules(buildRecommendationContext(input));
  const appliedKeys = new Set(evaluation.applied.map(entry => ruleKey(entry.ruleId, entry.versionId)));
  const unknownKeys = new Set(evaluation.unknown.map(entry => ruleKey(entry.ruleId, entry.versionId)));
  const conflictRuleIds = Array.from(new Set(
    collectEffects(evaluation, bundle.rules).conflicts
      .flatMap(conflict => conflict.ruleRefs.map(ref => ref.split('@')[0])),
  )).sort();

  const goalRelevantRuleKeys = evaluation.applied
    .filter(entry => {
      const rule = bundle.rules.find(candidate =>
        candidate.ruleId === entry.ruleId && candidate.versionId === entry.versionId);
      return rule !== undefined && conditionMentionsGoal(rule.condition, input.prepared.goal.id);
    })
    .map(entry => ruleKey(entry.ruleId, entry.versionId));

  const goalRelevantKeys = new Set(goalRelevantRuleKeys);

  return {
    dependencies,
    appliedRuleKeys: [...appliedKeys],
    goalRelevantRuleKeys,
    notAppliedRuleIds: Array.from(new Set(
      dependencies
        .filter(dep => !appliedKeys.has(ruleKey(dep.ruleId, dep.versionId)))
        .map(dep => dep.ruleId),
    )).sort(),
    nonGoalRelevantRuleIds: Array.from(new Set(
      dependencies
        .filter(dep => !goalRelevantKeys.has(ruleKey(dep.ruleId, dep.versionId)))
        .map(dep => dep.ruleId),
    )).sort(),
    unknownRuleIds: Array.from(new Set(
      dependencies
        .filter(dep => unknownKeys.has(ruleKey(dep.ruleId, dep.versionId)))
        .map(dep => dep.ruleId),
    )).sort(),
    conflictRuleIds,
    declarationRuleIds: Array.from(new Set(dependencies.map(dep => dep.ruleId))).sort(),
  };
}
