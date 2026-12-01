/**
 * Pure `missing_prerequisite` evaluator. Emits only when a published hard
 * rule with evidence binds to exactly one exact reviewed owned dependent
 * product/version AND a complete owner-scoped Shelf read proves no verified
 * owned item supplies the required companion capability.
 *
 * Distinct from the goal-level `missing_category` outcome: a general
 * `require_capability` rule and an absent Shelf category are not enough to
 * claim that an owned product needs a companion. Advisory rules never become
 * directives. Manual, unverified, stale or contradictory products leave
 * coverage undetermined and produce insufficient_verified_information instead
 * of an absence claim. Nothing is inferred from names, barcodes, ingredients
 * or marketing copy.
 */
import { deriveMissingPrerequisiteRuleState } from './rule-gates.ts';
import { coversCategory, isCompleteOwnerShelf } from './shelf-coverage.ts';
import {
  InsufficientVerifiedInformationOutcomeSchema,
  MissingPrerequisiteOutcomeSchema,
  type InsufficientVerifiedInformationOutcome,
  type MissingPrerequisiteOutcome,
  type RoutineAuditInput,
} from './types.ts';

const SHELF_FACT_PATH = 'shelf.products.complete';
const SHELF_UNCERTAIN = 'SHELF_CAPABILITY_UNDETERMINED';
const GOAL_MISMATCH = 'RULE_GOAL_MISMATCH';

export interface MissingPrerequisiteEvaluation {
  readonly outcomes: readonly MissingPrerequisiteOutcome[];
  readonly blocked: readonly InsufficientVerifiedInformationOutcome[];
}

const NONE: MissingPrerequisiteEvaluation = { outcomes: [], blocked: [] };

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
    reason: 'Unverified: the owner Shelf did not establish that the required companion capability is absent.',
  });
}

export function evaluateMissingPrerequisite(input: RoutineAuditInput): MissingPrerequisiteEvaluation {
  const { prepared, bundle } = input;
  if (bundle === null || bundle.status !== 'published') return NONE;

  // Rule gates come from the same derivation the validator uses, so a forged
  // outcome can never be accepted in a state the emitter would refuse.
  const state = deriveMissingPrerequisiteRuleState(input);
  const { dependencies, notAppliedRuleIds, nonGoalRelevantRuleIds, unknownRuleIds, conflictRuleIds, declarationRuleIds } = state;
  if (dependencies.length === 0 && unknownRuleIds.length === 0) return NONE;

  if (conflictRuleIds.length > 0) {
    return { outcomes: [], blocked: [blockedOutcome('RULE_CONFLICT', declarationRuleIds)] };
  }
  if (unknownRuleIds.length > 0) {
    return { outcomes: [], blocked: [blockedOutcome('RULE_CONDITION_UNKNOWN', unknownRuleIds)] };
  }
  if (notAppliedRuleIds.length > 0) {
    return { outcomes: [], blocked: [blockedOutcome('RULE_NOT_APPLIED', declarationRuleIds)] };
  }
  if (nonGoalRelevantRuleIds.length > 0) {
    return { outcomes: [], blocked: [blockedOutcome(GOAL_MISMATCH, declarationRuleIds)] };
  }
  if (!isCompleteOwnerShelf(input, bundle)) {
    return { outcomes: [], blocked: [blockedOutcome(SHELF_UNCERTAIN, declarationRuleIds)] };
  }

  const outcomes: MissingPrerequisiteOutcome[] = [];
  const blocked: InsufficientVerifiedInformationOutcome[] = [];

  for (const dep of dependencies) {
    // Find owned products matching the dependent product version.
    const exactMatches = prepared.products.filter(p => p.versionId === dep.dependentProductVersionId);

    // Absent or uncertain owner: there is no exact reviewed owned dependent
    // product to bind, so an absence claim must downgrade to blocked.
    if (exactMatches.length !== 1) {
      blocked.push(blockedOutcome(SHELF_UNCERTAIN, [dep.ruleId]));
      continue;
    }

    const product = exactMatches[0];

    // Manual or null-version products cannot be bound → blocked.
    if (product.identity !== 'exact' || product.versionId === null) {
      blocked.push(blockedOutcome(SHELF_UNCERTAIN, [dep.ruleId]));
      continue;
    }

    // Review status required.
    if (product.review !== 'reviewed' || product.satisfiesExactCapability !== true) {
      blocked.push(blockedOutcome(SHELF_UNCERTAIN, [dep.ruleId]));
      continue;
    }

    // Binding must be published with evidence.
    const binding = bundle.capabilities.find(
      entry => entry.kind === 'product' && entry.versionId === product.versionId,
    );
    if (!binding || binding.status !== 'published' || binding.evidenceIds.length === 0) {
      blocked.push(blockedOutcome(SHELF_UNCERTAIN, [dep.ruleId]));
      continue;
    }

    // No owned product covers the required companion capability.
    if (prepared.products.some(p => coversCategory(p, dep.companionCapability, bundle))) continue;

    outcomes.push(MissingPrerequisiteOutcomeSchema.parse({
      kind: 'missing_prerequisite',
      requiredCapability: dep.companionCapability,
      requiringRuleId: dep.ruleId,
      dependentOwnerItemId: product.ownerItemId,
      dependentVersionId: product.versionId,
      provenance: {
        ruleId: dep.ruleId,
        ruleVersionId: dep.versionId,
        factPath: SHELF_FACT_PATH,
        ownerItemId: product.ownerItemId,
        versionId: product.versionId,
        evidenceIds: Array.from(new Set([...dep.evidenceIds, ...binding.evidenceIds])).sort(),
      },
      reason: `Reviewed guidance requires ${dep.companionCapability} for ${prepared.goal.label}; no owned product in the complete shelf verifies it.`,
    }));
  }

  return {
    outcomes: outcomes.sort((left, right) =>
      left.requiredCapability.localeCompare(right.requiredCapability)
      || (left.dependentOwnerItemId ?? '').localeCompare(right.dependentOwnerItemId ?? '')),
    blocked,
  };
}
