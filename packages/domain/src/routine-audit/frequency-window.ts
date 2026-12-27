/**
 * Pure rule-side frequency comparison for Routine Audit.
 *
 * Consumes the trusted usage observations from `usage-input.ts` (never a second
 * ledger) and an applied published frequency rule. Returns a structured
 * internal result with provenance and explicit insufficient/unsupported
 * states. It emits no audit outcome and produces no owner-facing copy.
 */
import type { PreparedGuidanceInput, ReviewedGuidanceBundle } from '../guidance/types.ts';
import type { RecommendationRule } from '../recommendations/types.ts';
import { evaluateRules } from '../recommendations/evaluate-rules.ts';

import { buildRecommendationContext } from './evaluate.ts';
import { conditionMentionsGoal } from './goal-relevance.ts';
import { toRoutineAuditInput } from './types.ts';
import type { TrustedUsageInputResult, TrustedProductUsage } from './usage-input.ts';

export type FrequencyComparisonState =
  | 'exceeds_maximum'
  | 'not_exceeded'
  | 'insufficient'
  | 'unsupported';

export interface FrequencyComparisonProvenance {
  readonly goalId: string;
  readonly ruleId: string | null;
  readonly ruleVersionId: string | null;
  readonly effectIndex: number | null;
  readonly ownerItemId: string | null;
  readonly versionId: string | null;
  readonly capability: string | null;
  readonly unit: string | null;
  readonly windowStart: string | null;
  readonly windowEnd: string | null;
  readonly factPath: string | null;
  readonly ruleEvidenceIds: readonly string[];
  readonly bindingEvidenceIds: readonly string[];
}

export interface FrequencyComparisonResult {
  readonly state: FrequencyComparisonState;
  readonly observedCount: number | null;
  readonly maximum: number | null;
  /** Internal machine codes only; never owner-facing copy. */
  readonly reasons: readonly string[];
  readonly provenance: FrequencyComparisonProvenance;
}

function emptyProvenance(goalId: string): FrequencyComparisonProvenance {
  return {
    goalId,
    ruleId: null,
    ruleVersionId: null,
    effectIndex: null,
    ownerItemId: null,
    versionId: null,
    capability: null,
    unit: null,
    windowStart: null,
    windowEnd: null,
    factPath: null,
    ruleEvidenceIds: [],
    bindingEvidenceIds: [],
  };
}

function result(
  state: FrequencyComparisonState,
  reasons: readonly string[],
  provenance: FrequencyComparisonProvenance,
  observedCount: number | null = null,
  maximum: number | null = null,
): FrequencyComparisonResult {
  return { state, reasons, provenance, observedCount, maximum };
}

/**
 * Compare one trusted observation to one applicable published frequency rule.
 * All gates are fail-closed: any ambiguity or missing evidence returns
 * `insufficient` (or `unsupported` for a deliberately unsupported unit).
 */
export function compareUsageToFrequencyRule(args: {
  readonly prepared: PreparedGuidanceInput;
  readonly bundle: ReviewedGuidanceBundle | null;
  readonly usage: TrustedUsageInputResult;
}): FrequencyComparisonResult {
  const goalId = args.prepared.goal.id;
  const base = emptyProvenance(goalId);

  // Any source-level imperfection means the observation is not fully trusted.
  if (args.usage.diagnostics.length > 0) {
    return result('insufficient', ['USAGE_DIAGNOSTICS_PRESENT'], base);
  }
  if (args.usage.observations.length !== 1) {
    return result('insufficient', ['OBSERVATION_NOT_UNAMBIGUOUS'], base);
  }
  const observation: TrustedProductUsage = args.usage.observations[0];
  if (observation.precision !== 'exact' || observation.source !== 'canonical-care-event') {
    return result('insufficient', ['OBSERVATION_NOT_TRUSTED'], base);
  }

  if (args.bundle === null || args.bundle.status !== 'published') {
    return result('insufficient', ['BUNDLE_NOT_PUBLISHED'], base);
  }
  const bundle = args.bundle;

  const context = buildRecommendationContext(toRoutineAuditInput(args.prepared, bundle));
  const { applied, unknown } = evaluateRules(context);
  if (unknown.some(entry => bundle.rules.some(rule =>
    rule.ruleId === entry.ruleId && rule.versionId === entry.versionId
    && rule.effects.some(effect => effect.kind === 'frequency'),
  ))) {
    return result('insufficient', ['UNKNOWN_CONDITION'], base);
  }

  const candidates: { rule: RecommendationRule; effectIndex: number }[] = [];
  for (const entry of applied) {
    const rule = bundle.rules.find(item =>
      item.ruleId === entry.ruleId && item.versionId === entry.versionId);
    if (rule === undefined || rule.status !== 'published') continue;
    if (rule.evidenceIds.length === 0) continue;
    if (!conditionMentionsGoal(rule.condition, goalId)) continue;
    rule.effects.forEach((effect, effectIndex) => {
      if (effect.kind === 'frequency') candidates.push({ rule, effectIndex });
    });
  }
  candidates.sort((left, right) =>
    left.rule.ruleId.localeCompare(right.rule.ruleId)
    || left.rule.versionId.localeCompare(right.rule.versionId)
    || left.effectIndex - right.effectIndex,
  );
  if (candidates.length === 0) {
    return result('insufficient', ['NO_APPLICABLE_FREQUENCY_RULE'], base);
  }
  if (candidates.length > 1) {
    return result('insufficient', ['CONFLICTING_FREQUENCY_BOUNDS'], base);
  }

  const { rule, effectIndex } = candidates[0];
  // Policy resolved from existing contracts: only a hard rule produces
  // directive bounds. Advisory frequency effects become advisory notes in
  // apply-effects.ts, never a bound, so they cannot support an overuse claim.
  if (rule.strength !== 'hard') {
    return result('insufficient', ['RULE_STRENGTH_ADVISORY'], {
      ...base,
      ruleId: rule.ruleId,
      ruleVersionId: rule.versionId,
      effectIndex,
      ruleEvidenceIds: [...rule.evidenceIds],
    });
  }
  const effect = rule.effects[effectIndex];
  if (effect.kind !== 'frequency') {
    return result('insufficient', ['NOT_A_FREQUENCY_EFFECT'], base);
  }
  if (effect.unit === 'shampoo_session' || observation.unit === 'shampoo_session') {
    const provenance = {
      ...base,
      ruleId: rule.ruleId,
      ruleVersionId: rule.versionId,
      effectIndex,
      unit: effect.unit,
      factPath: 'goal',
      ruleEvidenceIds: [...rule.evidenceIds],
    };
    return result('unsupported', ['SHAMPOO_SESSION_UNSUPPORTED'], provenance);
  }
  if (effect.max === undefined) {
    return result('insufficient', ['MISSING_MAXIMUM'], {
      ...base, ruleId: rule.ruleId, ruleVersionId: rule.versionId, effectIndex,
      ruleEvidenceIds: [...rule.evidenceIds],
    });
  }
  if (effect.window === undefined) {
    return result('insufficient', ['MISSING_WINDOW'], {
      ...base, ruleId: rule.ruleId, ruleVersionId: rule.versionId, effectIndex,
      ruleEvidenceIds: [...rule.evidenceIds],
    });
  }
  if (observation.unit !== effect.unit) {
    return result('insufficient', ['UNIT_MISMATCH'], {
      ...base, ruleId: rule.ruleId, ruleVersionId: rule.versionId, effectIndex,
      unit: effect.unit, ruleEvidenceIds: [...rule.evidenceIds],
    });
  }
  if (Date.parse(observation.windowStart) !== Date.parse(effect.window.start)
    || Date.parse(observation.windowEnd) !== Date.parse(effect.window.end)) {
    return result('insufficient', ['WINDOW_MISMATCH'], {
      ...base, ruleId: rule.ruleId, ruleVersionId: rule.versionId, effectIndex,
      unit: effect.unit,
      windowStart: effect.window.start,
      windowEnd: effect.window.end,
      ruleEvidenceIds: [...rule.evidenceIds],
    });
  }

  const capabilityEffect = rule.effects.find(item => item.kind === 'require_capability');
  if (capabilityEffect === undefined || capabilityEffect.kind !== 'require_capability') {
    return result('insufficient', ['NO_CAPABILITY_BINDING'], {
      ...base, ruleId: rule.ruleId, ruleVersionId: rule.versionId, effectIndex,
      unit: effect.unit, ruleEvidenceIds: [...rule.evidenceIds],
    });
  }
  const capability = capabilityEffect.capability;
  const owned = args.prepared.products.find(item => item.ownerItemId === observation.ownerItemId);
  if (owned === undefined || owned.identity !== 'exact' || owned.review !== 'reviewed'
    || owned.versionId === null || owned.versionId !== observation.versionId
    || !owned.verifiedCapabilities.includes(capability)) {
    return result('insufficient', ['PRODUCT_NOT_EXACT'], {
      ...base, ruleId: rule.ruleId, ruleVersionId: rule.versionId, effectIndex,
      ownerItemId: observation.ownerItemId, versionId: observation.versionId,
      capability, factPath: 'goal', ruleEvidenceIds: [...rule.evidenceIds],
    });
  }
  const binding = bundle.capabilities.find(item =>
    item.kind === 'product' && item.versionId === observation.versionId);
  if (binding === undefined || binding.status !== 'published'
    || binding.evidenceIds.length === 0
    || !binding.verifiedCapabilities.includes(capability)) {
    return result('insufficient', ['BINDING_NOT_VERIFIED'], {
      ...base, ruleId: rule.ruleId, ruleVersionId: rule.versionId, effectIndex,
      ownerItemId: observation.ownerItemId, versionId: observation.versionId,
      capability, factPath: 'goal', ruleEvidenceIds: [...rule.evidenceIds],
    });
  }

  const provenance: FrequencyComparisonProvenance = {
    goalId,
    ruleId: rule.ruleId,
    ruleVersionId: rule.versionId,
    effectIndex,
    ownerItemId: observation.ownerItemId,
    versionId: observation.versionId,
    capability,
    unit: effect.unit,
    windowStart: effect.window.start,
    windowEnd: effect.window.end,
    factPath: 'goal',
    ruleEvidenceIds: [...rule.evidenceIds],
    bindingEvidenceIds: [...binding.evidenceIds],
  };
  const exceeds = observation.observedCount > effect.max;
  return result(
    exceeds ? 'exceeds_maximum' : 'not_exceeded',
    [exceeds ? 'OBSERVED_COUNT_EXCEEDS_MAXIMUM' : 'OBSERVED_COUNT_WITHIN_MAXIMUM'],
    provenance,
    observation.observedCount,
    effect.max,
  );
}
