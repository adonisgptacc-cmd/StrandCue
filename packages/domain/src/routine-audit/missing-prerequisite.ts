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
import { collectEffects } from '../recommendations/apply-effects.ts';
import { evaluateRules } from '../recommendations/evaluate-rules.ts';
import { buildRecommendationContext } from './audit-context.ts';
import { isGuidanceCapability } from '../guidance/capability-vocabulary.ts';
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

  // Collect all dependency declarations from published hard rules with evidence.
  const dependencyDecls: {
    ruleId: string;
    versionId: string;
    dependentProductVersionId: string;
    companionCapability: string;
    evidenceIds: readonly string[];
  }[] = [];

  for (const rule of bundle.rules) {
    if (rule.status !== 'published' || rule.strength !== 'hard' || rule.evidenceIds.length === 0) continue;
    for (const dep of rule.dependencies ?? []) {
      if (!isGuidanceCapability(dep.companionCapability)) continue;
      dependencyDecls.push({
        ruleId: rule.ruleId,
        versionId: rule.versionId,
        dependentProductVersionId: dep.dependentProductVersionId,
        companionCapability: dep.companionCapability,
        evidenceIds: rule.evidenceIds,
      });
    }
  }

  if (dependencyDecls.length === 0) return NONE;

  // Evaluate rule applicability with the existing rule evaluator.
  const context = buildRecommendationContext(input);
  const evaluation = evaluateRules(context);
  const appliedKeys = new Set(evaluation.applied.map(e => `${e.ruleId}@${e.versionId}`));
  const unknownKeys = new Set(evaluation.unknown.map(e => `${e.ruleId}@${e.versionId}`));

  // Conflict detection for fail-closed handling of conflicting rules.
  const conflicts = collectEffects(evaluation, bundle.rules).conflicts;
  const conflictRuleIds = new Set(conflicts.flatMap(c => c.ruleRefs.map(r => r.split('@')[0])));

  const allRuleIds = Array.from(new Set(dependencyDecls.map(d => d.ruleId))).sort();

  if (conflictRuleIds.size > 0) {
    return { outcomes: [], blocked: [blockedOutcome('RULE_CONFLICT', allRuleIds)] };
  }
  const unknownDepRuleIds = dependencyDecls.filter(d => unknownKeys.has(`${d.ruleId}@${d.versionId}`));
  if (unknownDepRuleIds.length > 0) {
    return { outcomes: [], blocked: [blockedOutcome('RULE_CONDITION_UNKNOWN', unknownDepRuleIds.map(d => d.ruleId))] };
  }
  const notAppliedDepRuleIds = dependencyDecls.filter(d => !appliedKeys.has(`${d.ruleId}@${d.versionId}`));
  if (notAppliedDepRuleIds.length > 0) {
    return { outcomes: [], blocked: [blockedOutcome('RULE_NOT_APPLIED', notAppliedDepRuleIds.map(d => d.ruleId))] };
  }
  if (!isCompleteOwnerShelf(input, bundle)) {
    return { outcomes: [], blocked: [blockedOutcome(SHELF_UNCERTAIN, allRuleIds)] };
  }

  const outcomes: MissingPrerequisiteOutcome[] = [];
  const blocked: InsufficientVerifiedInformationOutcome[] = [];

  for (const dep of dependencyDecls) {
    // Find owned products matching the dependent product version.
    const exactMatches = prepared.products.filter(p => p.versionId === dep.dependentProductVersionId);

    // Products with null version could potentially match but can't be verified.
    const unknownVersionProducts = prepared.products.filter(p => p.versionId === null);

    if (exactMatches.length === 0 && unknownVersionProducts.length > 0) {
      // An owned product with unknown version exists - can't determine if it's
      // the dependent version → coverage is undetermined → blocked.
      blocked.push(blockedOutcome(SHELF_UNCERTAIN, [dep.ruleId]));
      continue;
    }

    if (exactMatches.length === 0) {
      // No owned product matches the dependent version at all → missing prerequisite.
      outcomes.push(MissingPrerequisiteOutcomeSchema.parse({
        kind: 'missing_prerequisite',
        requiredCapability: dep.companionCapability,
        requiringRuleId: dep.ruleId,
        dependentOwnerItemId: null,
        dependentVersionId: null,
        provenance: {
          ruleId: dep.ruleId,
          ruleVersionId: dep.versionId,
          factPath: SHELF_FACT_PATH,
          ownerItemId: null,
          versionId: null,
          evidenceIds: dep.evidenceIds,
        },
        reason: `Reviewed guidance requires ${dep.companionCapability} for ${prepared.goal.label}; no owned product matches the dependent version ${dep.dependentProductVersionId}.`,
      }));
      continue;
    }

    if (exactMatches.length > 1) {
      // Multiple owned copies of the same version → ambiguous → blocked.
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
          evidenceIds: dep.evidenceIds,
        },
        reason: `Reviewed guidance requires ${dep.companionCapability} for ${prepared.goal.label}; dependent product ${product.ownerItemId} is not reviewed.`,
      }));
      continue;
    }

    // Binding must be published with evidence.
    const binding = bundle.capabilities.find(
      entry => entry.kind === 'product' && entry.versionId === product.versionId,
    );
    if (!binding || binding.status !== 'published' || binding.evidenceIds.length === 0) {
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
          evidenceIds: dep.evidenceIds,
        },
        reason: `Reviewed guidance requires ${dep.companionCapability} for ${prepared.goal.label}; dependent product ${product.ownerItemId} has no published binding with evidence.`,
      }));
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
