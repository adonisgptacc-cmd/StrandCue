/**
 * Pure `missing_category` evaluator. Emits only when an applied, published,
 * goal-relevant hard require_capability rule with evidence establishes a
 * category AND a complete owner-scoped Shelf proves no owned product covers it.
 *
 * Rule gates are derived from `rule-gates.ts`, the same module the validator
 * uses, so emitter and validator cannot disagree. Advisory rules never become
 * directives. Manual, unverified, stale, contradictory or capability-less
 * products leave coverage undetermined and produce
 * insufficient_verified_information instead of an absence claim. Nothing is
 * inferred from names, barcodes, ingredients or marketing copy.
 */
import { deriveMissingCategoryRuleState, ruleKey, type AppliedRequirement } from './rule-gates.ts';
import {
  coversCategory,
  isCategoryCoverageDetermined,
  isCompleteOwnerShelf,
} from './shelf-coverage.ts';
import {
  InsufficientVerifiedInformationOutcomeSchema,
  MissingCategoryOutcomeSchema,
  type InsufficientVerifiedInformationOutcome,
  type MissingCategoryOutcome,
  type RoutineAuditInput,
} from './types.ts';

const SHELF_FACT_PATH = 'shelf.products.complete';
const SHELF_UNCERTAIN = 'SHELF_CAPABILITY_UNDETERMINED';

export interface MissingCategoryEvaluation {
  readonly outcomes: readonly MissingCategoryOutcome[];
  readonly blocked: readonly InsufficientVerifiedInformationOutcome[];
}

const NONE: MissingCategoryEvaluation = { outcomes: [], blocked: [] };

function blockedOutcome(code: string, ruleIds: readonly string[]): InsufficientVerifiedInformationOutcome {
  return InsufficientVerifiedInformationOutcomeSchema.parse({
    kind: 'insufficient_verified_information',
    ownerItemId: null,
    versionId: null,
    productName: null,
    provenance: {
      ruleId: null,
      ruleVersionId: null,
      factPath: code,
      ownerItemId: null,
      versionId: null,
    },
    missingFacts: [code],
    blockedRuleIds: ruleIds.length > 0 ? [...ruleIds].sort() : ['diagnostic'],
    reason: 'Unverified: the owner Shelf did not establish that the required category is absent.',
  });
}

export function evaluateMissingCategory(input: RoutineAuditInput): MissingCategoryEvaluation {
  const { prepared, bundle } = input;
  if (bundle === null || bundle.status !== 'published') return NONE;

  const state = deriveMissingCategoryRuleState(input);
  const { requirements, appliedRuleKeys, unknownRequireRuleIds, conflictRuleIds } = state;
  if (requirements.length === 0 && unknownRequireRuleIds.length === 0) return NONE;

  const allRuleIds = Array.from(new Set([
    ...requirements.map(requirement => requirement.ruleId),
    ...unknownRequireRuleIds,
    ...conflictRuleIds,
  ])).sort();

  if (conflictRuleIds.length > 0) {
    return { outcomes: [], blocked: [blockedOutcome('RULE_CONFLICT', allRuleIds)] };
  }
  if (unknownRequireRuleIds.length > 0) {
    return { outcomes: [], blocked: [blockedOutcome('RULE_CONDITION_UNKNOWN', allRuleIds)] };
  }
  if (requirements.some(requirement =>
    !appliedRuleKeys.includes(ruleKey(requirement.ruleId, requirement.versionId)))) {
    return { outcomes: [], blocked: [blockedOutcome('RULE_NOT_APPLIED', allRuleIds)] };
  }
  if (!isCompleteOwnerShelf(input, bundle)) {
    return { outcomes: [], blocked: [blockedOutcome(SHELF_UNCERTAIN, allRuleIds)] };
  }
  if (requirements.some(requirement =>
    prepared.products.some(product =>
      !isCategoryCoverageDetermined(product, requirement.capability, bundle)))) {
    return { outcomes: [], blocked: [blockedOutcome(SHELF_UNCERTAIN, allRuleIds)] };
  }

  const byCategory = new Map<string, AppliedRequirement[]>();
  for (const requirement of requirements) {
    const existing = byCategory.get(requirement.capability) ?? [];
    existing.push(requirement);
    byCategory.set(requirement.capability, existing);
  }

  const outcomes: MissingCategoryOutcome[] = [];
  for (const [category, requiring] of byCategory) {
    if (prepared.products.some(product => coversCategory(product, category, bundle))) continue;

    const ordered = [...requiring].sort((left, right) =>
      left.ruleId.localeCompare(right.ruleId)
      || left.versionId.localeCompare(right.versionId));
    const primary = ordered[0];
    const parsed = MissingCategoryOutcomeSchema.safeParse({
      kind: 'missing_category',
      missingCategory: category,
      goalId: prepared.goal.id,
      requiringRuleIds: ordered.map(requirement => requirement.ruleId),
      provenance: {
        ruleId: primary.ruleId,
        ruleVersionId: primary.versionId,
        factPath: SHELF_FACT_PATH,
        ownerItemId: null,
        versionId: null,
        evidenceIds: Array.from(new Set(ordered.flatMap(requirement => requirement.evidenceIds))).sort(),
      },
      reason: `Reviewed guidance requires ${category} for ${prepared.goal.label}; no owned product in the complete shelf verifies it.`,
    });
    if (parsed.success) outcomes.push(parsed.data);
  }

  return {
    outcomes: outcomes.sort((left, right) =>
      left.missingCategory.localeCompare(right.missingCategory)
      || JSON.stringify(left.requiringRuleIds).localeCompare(JSON.stringify(right.requiringRuleIds))),
    blocked: [],
  };
}
