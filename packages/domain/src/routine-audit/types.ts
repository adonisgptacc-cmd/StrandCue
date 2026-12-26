/**
 * Routine Audit domain contracts.
 *
 * Implements RA-01..RA-06 from the canonical product specification §7.11.
 * Consumes PreparedGuidanceInput + ReviewedGuidanceBundle from the guidance
 * pipeline and produces audit outcomes with exact fact/rule provenance.
 * Actionable outcomes require non-null provenance matching their claim.
 * Contextual validation: every outcome must be traceable to a published bundle,
 * exact owned version, and specific published rule/fact/evidence IDs it cites.
 * A null, draft or withdrawn bundle permits ONLY insufficient_verified_information.
 */

import { z } from 'zod';
import type { PreparedGuidanceInput, ReviewedGuidanceBundle } from '../guidance/types.ts';
import { ReviewedGuidanceBundleSchema } from '../guidance/schemas.ts';
import { FactValueSchema } from '../recommendations/schemas.ts';
import { conditionMentionsGoal } from './goal-relevance.ts';
import { coversCategory, isCategoryCoverageDetermined, isCompleteOwnerShelf } from './shelf-coverage.ts';
import { deriveMissingCategoryRuleState, deriveMissingPrerequisiteRuleState, ruleKey } from './rule-gates.ts';

/**
 * The nine canonical audit outcome kinds from RA-01.
 * These are the only allowed outcomes; no universal score or fit percentage.
 */
export const RoutineAuditOutcomeKindSchema = z.enum([
  'keep',
  'use_less_often',
  'change_order',
  'functional_duplicate',
  'unsupported_combination',
  'missing_prerequisite',
  'missing_category',
  'no_purchase_needed',
  'insufficient_verified_information',
]);

export type RoutineAuditOutcomeKind = z.infer<typeof RoutineAuditOutcomeKindSchema>;

/**
 * Traceability reference to an exact fact or rule that produced an outcome.
 * Required for RA-02: "Show which exact facts/rules produced each outcome."
 * Actionable outcomes require specific non-null fields per their claim.
 */
export const AuditProvenanceSchema = z.object({
  /** The rule ID that contributed to this outcome. Required for rule-driven outcomes. */
  ruleId: z.string().nullable(),
  /** The version ID of the rule. Required when ruleId is present. */
  ruleVersionId: z.string().nullable(),
  /** The fact path/key in the input that contributed (e.g., "passport.facts.pattern"). */
  factPath: z.string().nullable(),
  /** The ownerItemId this outcome relates to (the owner's shelf record). */
  ownerItemId: z.string().nullable(),
  /** The product version ID from the reviewed bundle, if applicable. */
  versionId: z.string().nullable(),
  /** Evidence IDs from the reviewed bundle that substantiate this outcome. */
  evidenceIds: z.array(z.string()).optional(),
});

export type AuditProvenance = z.infer<typeof AuditProvenanceSchema>;

/**
 * Payload for the `keep` outcome.
 * Product is appropriate for the current goal and context.
 * Requires provenance showing either:
 * - A ruleId + factPath (e.g., require_capability rule satisfied), OR
 * - A verified capability from a reviewed product version
 */
export const KeepOutcomeSchema = z.object({
  kind: z.literal('keep'),
  ownerItemId: z.string(),
  versionId: z.string().nullable(),
  productName: z.string(),
  /** The capability the cited rule requires and the exact binding verifies.
   * Required in practice: validateOutcomeProvenance rejects a keep without it. */
  capability: z.string().optional(),
  /** The trusted goal the cited rule is relevant to.
   * Required in practice: validateOutcomeProvenance rejects a keep without it. */
  goalId: z.string().optional(),
  provenance: AuditProvenanceSchema.refine(
    (p) => p.ruleId !== null || p.factPath !== null,
    { message: 'keep outcome requires ruleId or factPath provenance' }
  ),
  /** Why this product is kept (e.g., "satisfies mild-cleanse requirement for basic_wash via rule-xyz"). */
  reason: z.string(),
});

/**
 * Payload for the `use_less_often` outcome.
 * Product is appropriate but frequency should be reduced based on rules/evidence.
 * Requires a frequency ruleId.
 */
/**
 * A structured claim, not free text: unit, exact window, maximum and observed
 * count must be carried explicitly so the outcome can be re-validated against
 * the rule and the trusted observation. The former `recommendedFrequency:
 * string` could not express any of them honestly.
 */
export const UseLessOftenOutcomeSchema = z.object({
  kind: z.literal('use_less_often'),
  ownerItemId: z.string(),
  versionId: z.string().nullable(),
  productName: z.string(),
  capability: z.string(),
  goalId: z.string(),
  unit: z.enum(['application', 'shampoo_session', 'wash_session', 'calendar_time']),
  windowStart: z.iso.datetime({ offset: true }),
  windowEnd: z.iso.datetime({ offset: true }),
  maximum: z.number().int().nonnegative(),
  observedCount: z.number().int().positive(),
  provenance: AuditProvenanceSchema.refine(
    (p) => p.ruleId !== null,
    { message: 'use_less_often outcome requires ruleId provenance (frequency rule)' }
  ),
  reason: z.string(),
}).strict();

/**
 * Payload for the `change_order` outcome.
 * Product's position in the routine should change based on ordering rules.
 * Requires non-empty orderingRuleIds.
 */
export const ChangeOrderOutcomeSchema = z.object({
  kind: z.literal('change_order'),
  ownerItemId: z.string(),
  versionId: z.string().nullable(),
  productName: z.string(),
  provenance: AuditProvenanceSchema.refine(
    (p) => p.ruleId !== null,
    { message: 'change_order outcome requires ruleId provenance (ordering rule)' }
  ),
  /** Current position vs recommended position. */
  currentPosition: z.number().int().nonnegative(),
  recommendedPosition: z.number().int().nonnegative(),
  /** The rule(s) requiring this ordering. Must be non-empty. */
  orderingRuleIds: z.array(z.string()).min(1),
  reason: z.string(),
});

/**
 * Payload for the `functional_duplicate` outcome.
 * Two or more products have identical verified directions/claims for the goal.
 * Requires provenance showing the shared capability and the rule that defines it.
 */
export const FunctionalDuplicateOutcomeSchema = z.object({
  kind: z.literal('functional_duplicate'),
  ownerItemId: z.string(),
  versionId: z.string().nullable(),
  productName: z.string(),
  /** The other product(s) that duplicate this one's function. Must be non-empty. */
  duplicates: z.array(z.object({
    ownerItemId: z.string(),
    versionId: z.string().nullable(),
    productName: z.string(),
  })).min(1),
  provenance: AuditProvenanceSchema.refine(
    (p) => p.ruleId !== null || p.factPath !== null,
    { message: 'functional_duplicate outcome requires ruleId or factPath provenance (shared capability rule)' }
  ),
  /** The shared capability/category that makes them duplicates. */
  sharedCapability: z.string(),
  reason: z.string(),
});

/**
 * Payload for the `unsupported_combination` outcome.
 * Product cannot be used in combination with another owned product per rules.
 * Requires conflictRuleId.
 */
export const UnsupportedCombinationOutcomeSchema = z.object({
  kind: z.literal('unsupported_combination'),
  ownerItemId: z.string(),
  versionId: z.string().nullable(),
  productName: z.string(),
  provenance: AuditProvenanceSchema.refine(
    (p) => p.ruleId !== null,
    { message: 'unsupported_combination outcome requires ruleId provenance (incompatibility rule)' }
  ),
  /** The conflicting product's ownerItemId. */
  conflictingOwnerItemId: z.string(),
  conflictingVersionId: z.string().nullable(),
  conflictingProductName: z.string(),
  /** The rule that identifies this incompatibility. Must be non-empty. */
  conflictRuleId: z.string().min(1),
  reason: z.string(),
});

/**
 * Payload for the `missing_prerequisite` outcome.
 * A required companion product/category is absent from the shelf.
 * Requires requiringRuleId.
 */
export const MissingPrerequisiteOutcomeSchema = z.object({
  kind: z.literal('missing_prerequisite'),
  /** The capability/category that is required but not satisfied. */
  requiredCapability: z.string(),
  provenance: AuditProvenanceSchema.refine(
    (p) => p.ruleId !== null,
    { message: 'missing_prerequisite outcome requires ruleId provenance (requiring rule)' }
  ),
  /** The rule that requires this capability. Must be non-empty. */
  requiringRuleId: z.string().min(1),
  /** The product that would need this prerequisite, if applicable. */
  dependentOwnerItemId: z.string().nullable(),
  dependentVersionId: z.string().nullable(),
  reason: z.string(),
});

/**
 * Payload for the `missing_category` outcome.
 * No product covers a required routine step category.
 * Requires non-empty requiringRuleIds.
 */
export const MissingCategoryOutcomeSchema = z.object({
  kind: z.literal('missing_category'),
  /** The routine step category that has no covering product. */
  missingCategory: z.string(),
  /** The trusted goal the requiring rules were applied for. Required for goal-relevance validation. */
  goalId: z.string(),
  provenance: AuditProvenanceSchema.refine(
    (p) => p.ruleId !== null,
    { message: 'missing_category outcome requires ruleId provenance (requiring rule)' }
  ),
  /** The rule(s) that require this category. Must be non-empty. */
  requiringRuleIds: z.array(z.string()).min(1),
  reason: z.string(),
});

/**
 * Payload for the `no_purchase_needed` outcome.
 * All required categories are covered by owned products with verified directions.
 * This is a summary-level outcome, not per-product.
 * Requires provenance showing which rules/capabilities are satisfied.
 */
export const NoPurchaseNeededOutcomeSchema = z.object({
  kind: z.literal('no_purchase_needed'),
  provenance: AuditProvenanceSchema.refine(
    (p) => p.ruleId !== null || p.factPath !== null,
    { message: 'no_purchase_needed outcome requires ruleId or factPath provenance (satisfied rules/capabilities)' }
  ),
  /** The goal this applies to. */
  goal: z.string(),
  /** All required capabilities are satisfied by owned products. */
  satisfiedCapabilities: z.array(z.string()).min(1),
  reason: z.string(),
});

/**
 * Payload for the `insufficient_verified_information` outcome.
 * Fail-closed: any required fact is missing or unverified for a product.
 * Requires blockedRuleIds non-empty.
 */
export const InsufficientVerifiedInformationOutcomeSchema = z.object({
  kind: z.literal('insufficient_verified_information'),
  ownerItemId: z.string().nullable(),
  versionId: z.string().nullable(),
  productName: z.string().nullable(),
  provenance: AuditProvenanceSchema.refine(
    (p) => p.ruleId !== null || p.factPath !== null,
    { message: 'insufficient_verified_information outcome requires ruleId or factPath provenance (blocked rule/fact)' }
  ),
  /** The specific missing/unverified facts. Must be non-empty. */
  missingFacts: z.array(z.string()).min(1),
  /** The rule(s) that needed these facts. Must be non-empty. */
  blockedRuleIds: z.array(z.string()).min(1),
  reason: z.string(),
});

/**
 * Discriminated union of all nine outcome kinds with their payloads.
 * RA-01: "Audit outcomes are keep, use less often, change order, functional duplicate,
 * unsupported combination, missing prerequisite/category, no purchase needed and
 * insufficient verified information."
 * Using strict() to reject unknown fields (no universal score or fit percentage).
 */
export const RoutineAuditOutcomeSchema = z.discriminatedUnion('kind', [
  KeepOutcomeSchema.strict(),
  UseLessOftenOutcomeSchema.strict(),
  ChangeOrderOutcomeSchema.strict(),
  FunctionalDuplicateOutcomeSchema.strict(),
  UnsupportedCombinationOutcomeSchema.strict(),
  MissingPrerequisiteOutcomeSchema.strict(),
  MissingCategoryOutcomeSchema.strict(),
  NoPurchaseNeededOutcomeSchema.strict(),
  InsufficientVerifiedInformationOutcomeSchema.strict(),
]);

export type RoutineAuditOutcome = z.infer<typeof RoutineAuditOutcomeSchema>;

// Individual outcome type exports for consumers
export type KeepOutcome = z.infer<typeof KeepOutcomeSchema>;
export type UseLessOftenOutcome = z.infer<typeof UseLessOftenOutcomeSchema>;
export type ChangeOrderOutcome = z.infer<typeof ChangeOrderOutcomeSchema>;
export type FunctionalDuplicateOutcome = z.infer<typeof FunctionalDuplicateOutcomeSchema>;
export type UnsupportedCombinationOutcome = z.infer<typeof UnsupportedCombinationOutcomeSchema>;
export type MissingPrerequisiteOutcome = z.infer<typeof MissingPrerequisiteOutcomeSchema>;
export type MissingCategoryOutcome = z.infer<typeof MissingCategoryOutcomeSchema>;
export type NoPurchaseNeededOutcome = z.infer<typeof NoPurchaseNeededOutcomeSchema>;
export type InsufficientVerifiedInformationOutcome = z.infer<typeof InsufficientVerifiedInformationOutcomeSchema>;

/**
 * Contextual validation boundary: checks an outcome against its input.
 * Verifies that every actionable outcome cites a published bundle, exact owned version,
 * and specific published rule/fact/evidence IDs it references.
 * Returns validation issues if the outcome cannot be substantiated.
 */
export const OutcomeValidationIssueSchema = z.object({
  /** The outcome kind that failed validation. */
  outcomeKind: RoutineAuditOutcomeKindSchema,
  /** The ownerItemId of the product/tool in question. */
  ownerItemId: z.string(),
  /** Human-readable validation failure reason. */
  reason: z.string(),
  /** Whether this makes the outcome unrepresentable (vs just a warning). */
  fatal: z.boolean(),
});

export type OutcomeValidationIssue = z.infer<typeof OutcomeValidationIssueSchema>;

/**
 * Validates a single outcome against the audit input (prepared + bundle).
 * Returns issues: fatal = outcome must be downgraded to insufficient_verified_information.
 * Non-fatal = warnings about missing market data, etc.
 */
/**
 * Trusted comparison evidence required to substantiate a `use_less_often`
 * claim. Without it the fail-closed validator downgrades that outcome.
 */
export interface FrequencyClaimEvidence {
  readonly state: string;
  readonly observedCount: number | null;
  readonly maximum: number | null;
  readonly ruleId: string | null;
  readonly ruleVersionId: string | null;
  readonly ownerItemId: string | null;
  readonly versionId: string | null;
  readonly unit: string | null;
  readonly windowStart: string | null;
  readonly windowEnd: string | null;
}

export function validateOutcomeProvenance(
  outcome: RoutineAuditOutcome,
  input: RoutineAuditInput,
  frequencyClaim?: FrequencyClaimEvidence,
): OutcomeValidationIssue[] {
  const issues: OutcomeValidationIssue[] = [];
  const { bundle, prepared } = input;

  // Ill-typed or contract-violating objects cannot bypass the checks below.
  const contractCheck = RoutineAuditOutcomeSchema.safeParse(outcome);
  if (!contractCheck.success) {
    return [{
      outcomeKind: 'insufficient_verified_information',
      ownerItemId: 'unknown',
      reason: `Outcome does not conform to the canonical audit contract: ${contractCheck.error.issues[0]?.message ?? 'invalid outcome'}`,
      fatal: true,
    }];
  }

  // Helper: find product in prepared input by ownerItemId
  const findProduct = (ownerItemId: string) => [
    ...prepared.products,
    ...prepared.tools,
  ].find(p => p.ownerItemId === ownerItemId);

  // Helper: check if bundle is usable (published, not draft/withdrawn)
  const bundleUsable = bundle !== null && bundle.status === 'published';

  // Helper: find capability entry in bundle by versionId
  const findCapability = (versionId: string | null) =>
    versionId ? bundle?.capabilities.find(c => c.versionId === versionId) : null;

  // Helper: find rule in bundle by ruleId
  const findRule = (ruleId: string) =>
    bundle?.rules.find(r => r.ruleId === ruleId);

  // Helper: verify product version matches bundle
  const verifyProductVersion = (ownerItemId: string, versionId: string | null) => {
    const product = findProduct(ownerItemId);
    if (!product) return false;
    if (versionId === null) return product.identity === 'manual';
    return product.versionId === versionId && product.identity === 'exact';
  };

  const provenance = (() => {
    switch (outcome.kind) {
      case 'keep': return outcome.provenance;
      case 'use_less_often': return outcome.provenance;
      case 'change_order': return outcome.provenance;
      case 'functional_duplicate': return outcome.provenance;
      case 'unsupported_combination': return outcome.provenance;
      case 'missing_prerequisite': return outcome.provenance;
      case 'missing_category': return outcome.provenance;
      case 'no_purchase_needed': return outcome.provenance;
      case 'insufficient_verified_information': return outcome.provenance;
    }
  })();

  const ownerItemId = (() => {
    switch (outcome.kind) {
      case 'keep': return outcome.ownerItemId;
      case 'use_less_often': return outcome.ownerItemId;
      case 'change_order': return outcome.ownerItemId;
      case 'functional_duplicate': return outcome.ownerItemId;
      case 'unsupported_combination': return outcome.ownerItemId;
      case 'missing_prerequisite': return outcome.dependentOwnerItemId;
      case 'missing_category': return null;
      case 'no_purchase_needed': return null;
      case 'insufficient_verified_information': return outcome.ownerItemId;
    }
  })();

  // 1. Bundle must be published for ANY actionable outcome
  const isActionable = outcome.kind !== 'insufficient_verified_information';
  if (isActionable) {
    if (bundle === null) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'No reviewed bundle available — cannot substantiate actionable outcome',
        fatal: true,
      });
    } else if (bundle.status !== 'published') {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: `Bundle status is '${bundle.status}' (must be 'published')`,
        fatal: true,
      });
    }
  }

  // 2. If bundle is not usable, ONLY insufficient_verified_information allowed
  if (!bundleUsable && isActionable) {
    issues.push({
      outcomeKind: outcome.kind,
      ownerItemId: ownerItemId ?? 'unknown',
      reason: 'Actionable outcome requires published bundle; only insufficient_verified_information permitted',
      fatal: true,
    });
  }

  // 3. Validate rule references exist in bundle with matching versions
  // Skip rule validation for insufficient_verified_information entirely
  // (these outcomes are the fallback when verification fails; their blockedRuleIds are diagnostic codes, not rule IDs)
  const ruleIdsToCheck: string[] = [];
  const shouldValidateRules = outcome.kind !== 'insufficient_verified_information';
  
  if (shouldValidateRules) {
    switch (outcome.kind) {
      case 'keep':
      case 'use_less_often':
      case 'change_order':
      case 'functional_duplicate':
      case 'unsupported_combination':
      case 'missing_prerequisite':
      case 'missing_category':
      case 'no_purchase_needed':
        if (provenance.ruleId) ruleIdsToCheck.push(provenance.ruleId);
        break;
    }
    if (outcome.kind === 'change_order') {
      ruleIdsToCheck.push(...outcome.orderingRuleIds);
    }
    if (outcome.kind === 'missing_category') {
      ruleIdsToCheck.push(...outcome.requiringRuleIds);
    }
    if (outcome.kind === 'missing_prerequisite') {
      ruleIdsToCheck.push(outcome.requiringRuleId);
    }
    if (outcome.kind === 'unsupported_combination') {
      ruleIdsToCheck.push(outcome.conflictRuleId);
    }

    for (const ruleId of ruleIdsToCheck) {
      const rule = findRule(ruleId);
      if (!rule) {
        issues.push({
          outcomeKind: outcome.kind,
          ownerItemId: ownerItemId ?? 'unknown',
          reason: `Referenced rule '${ruleId}' not found in bundle`,
          fatal: true,
        });
      } else if (rule.status !== 'published') {
        issues.push({
          outcomeKind: outcome.kind,
          ownerItemId: ownerItemId ?? 'unknown',
          reason: `Referenced rule '${ruleId}' has status '${rule.status}' (must be 'published')`,
          fatal: true,
        });
      } else {
        // Check rule version matches if specified in provenance
        const provenanceRuleVersionId = provenance.ruleVersionId;
        if (provenanceRuleVersionId !== null && rule.versionId !== provenanceRuleVersionId) {
          issues.push({
            outcomeKind: outcome.kind,
            ownerItemId: ownerItemId ?? 'unknown',
            reason: `Rule version mismatch: cited '${provenanceRuleVersionId}', bundle has '${rule.versionId}'`,
            fatal: true,
          });
        }
      }
    }
  }

  // 4. Validate product version matches bundle capability (for product outcomes)
  // Reject manual/null-version products unless explicit reviewed binding proves them.
  const productOutcomeKinds = ['keep', 'use_less_often', 'change_order', 'functional_duplicate', 'unsupported_combination'];
  if (productOutcomeKinds.includes(outcome.kind)) {
    const productOwnerItemId = (() => {
      switch (outcome.kind) {
        case 'keep': return outcome.ownerItemId;
        case 'use_less_often': return outcome.ownerItemId;
        case 'change_order': return outcome.ownerItemId;
        case 'functional_duplicate': return outcome.ownerItemId;
        case 'unsupported_combination': return outcome.ownerItemId;
        default: return null;
      }
    })();
    const versionId = (() => {
      switch (outcome.kind) {
        case 'keep': return outcome.versionId;
        case 'use_less_often': return outcome.versionId;
        case 'change_order': return outcome.versionId;
        case 'functional_duplicate': return outcome.versionId;
        case 'unsupported_combination': return outcome.versionId;
        default: return null;
      }
    })();

    if (productOwnerItemId) {
      const product = findProduct(productOwnerItemId);
      const isManual = product?.identity === 'manual' || versionId === null;
      
      // Reject manual/null-version products unless explicit reviewed binding proves them
      if (isManual) {
        issues.push({
          outcomeKind: outcome.kind,
          ownerItemId: productOwnerItemId,
          reason: 'Manual or null-version product cannot satisfy actionable outcome without reviewed bundle binding',
          fatal: true,
        });
      } else if (!verifyProductVersion(productOwnerItemId, versionId)) {
        issues.push({
          outcomeKind: outcome.kind,
          ownerItemId: productOwnerItemId,
          reason: `Product version mismatch: ownerItemId '${productOwnerItemId}' version '${versionId ?? 'manual'}' does not match reviewed bundle`,
          fatal: true,
        });
      } else if (versionId !== null) {
        // Verify capability exists in bundle
        const cap = findCapability(versionId);
        if (!cap) {
          issues.push({
            outcomeKind: outcome.kind,
            ownerItemId: productOwnerItemId,
            reason: `No reviewed capability entry for versionId '${versionId}' in bundle`,
            fatal: true,
          });
        } else if (cap.status !== 'published') {
          issues.push({
            outcomeKind: outcome.kind,
            ownerItemId: productOwnerItemId,
            reason: `Capability for versionId '${versionId}' has status '${cap.status}' (must be 'published')`,
            fatal: true,
          });
        }
      }
    }
  }

  // 5. Validate functional_duplicate duplicates exist and match
  if (outcome.kind === 'functional_duplicate') {
    for (const dup of outcome.duplicates) {
      const dupProduct = findProduct(dup.ownerItemId);
      if (!dupProduct) {
        issues.push({
          outcomeKind: outcome.kind,
          ownerItemId: dup.ownerItemId,
          reason: `Duplicate product ownerItemId '${dup.ownerItemId}' not found in prepared input`,
          fatal: true,
        });
      } else if (dup.versionId !== null && dupProduct.versionId !== dup.versionId) {
        issues.push({
          outcomeKind: outcome.kind,
          ownerItemId: dup.ownerItemId,
          reason: `Duplicate version mismatch: expected '${dup.versionId}', found '${dupProduct.versionId}'`,
          fatal: true,
        });
      }
      if (dup.versionId !== null) {
        const cap = findCapability(dup.versionId);
        if (!cap || cap.status !== 'published') {
          issues.push({
            outcomeKind: outcome.kind,
            ownerItemId: dup.ownerItemId,
            reason: `Duplicate versionId '${dup.versionId}' lacks published capability in bundle`,
            fatal: true,
          });
        }
      }
    }
  }

  // 6. Validate unsupported_combination conflicting product
  if (outcome.kind === 'unsupported_combination') {
    const conflictProduct = findProduct(outcome.conflictingOwnerItemId);
    if (!conflictProduct) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: outcome.conflictingOwnerItemId,
        reason: `Conflicting product ownerItemId '${outcome.conflictingOwnerItemId}' not found in prepared input`,
        fatal: true,
      });
    }
  }

  // 7. Market data — unavailable (not just warning) for market-specific outcomes
  // RA-03/RA-04 require trusted market data for price/availability comparison.
  // If marketData is absent, market-specific outcomes cannot be substantiated.
  if (isActionable && bundle?.marketData === undefined) {
    // For outcomes that implicitly claim market-specific comparison (no_purchase_needed,
    // functional_duplicate with price consideration), this is fatal.
    // For others, we note it as a limitation but don't block the outcome itself.
    const marketSensitiveKinds = ['no_purchase_needed', 'functional_duplicate'];
    if (marketSensitiveKinds.includes(outcome.kind)) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'Market-specific comparison unavailable: bundle lacks marketData (price/availability)',
        fatal: true,
      });
    } else {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'Market data unavailable: price/availability comparison not substantiated',
        fatal: false,
      });
    }
  }

  // 3b. `keep` is the first actionable outcome, so the validator must
  // substantiate the whole claim, not just the shape of its identifiers:
  // a goal-relevant published rule version requiring the claimed capability,
  // an exact reviewed owned product that verifies it, and evidence attached
  // to that rule and that exact published product binding. Nothing is inferred
  // from product names, barcode text, ingredients or marketing copy.
  if (outcome.kind === 'keep') {
    if (provenance.ruleId == null || provenance.ruleVersionId == null || provenance.factPath == null) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'keep outcome requires rule, rule version and fact provenance',
        fatal: true,
      });
    }
    if (outcome.goalId !== prepared.goal.id) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'keep outcome goal does not match the prepared goal',
        fatal: true,
      });
    }
    const ruleId = provenance.ruleId;
    const ruleVersionId = provenance.ruleVersionId;
    const keepRule = ruleId != null && ruleVersionId != null
      ? bundle?.rules.find(r => r.ruleId === ruleId && r.versionId === ruleVersionId)
      : undefined;
    if (keepRule === undefined || keepRule.status !== 'published') {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'keep rule is not a published rule version in the bundle',
        fatal: true,
      });
    } else {
      const requiresCapability = keepRule.effects.some(
        effect => effect.kind === 'require_capability' && effect.capability === outcome.capability,
      );
      if (!requiresCapability) {
        issues.push({
          outcomeKind: outcome.kind,
          ownerItemId: ownerItemId ?? 'unknown',
          reason: 'keep rule does not require the claimed capability',
          fatal: true,
        });
      }
      if (outcome.goalId === undefined || !conditionMentionsGoal(keepRule.condition, outcome.goalId)) {
        issues.push({
          outcomeKind: outcome.kind,
          ownerItemId: ownerItemId ?? 'unknown',
          reason: 'keep rule is not relevant to the claimed goal',
          fatal: true,
        });
      }
    }
    const keepProduct = findProduct(outcome.ownerItemId);
    if (keepProduct === undefined || keepProduct.identity !== 'exact'
      || keepProduct.versionId !== outcome.versionId
      || keepProduct.review !== 'reviewed'
      || outcome.capability === undefined
      || !keepProduct.verifiedCapabilities.includes(outcome.capability)) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'keep product does not exactly verify the claimed capability',
        fatal: true,
      });
    }
    const keepBinding = bundle?.capabilities.find(
      entry => entry.versionId === outcome.versionId && entry.kind === 'product',
    );
    if (keepBinding === undefined || keepBinding.status !== 'published'
      || keepBinding.evidenceIds.length === 0
      || outcome.capability === undefined
      || !keepBinding.verifiedCapabilities.includes(outcome.capability)) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'keep binding does not publish the claimed capability with evidence',
        fatal: true,
      });
    }
    const cited = provenance.evidenceIds ?? [];
    if (cited.length === 0) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'keep outcome cites no evidence IDs',
        fatal: true,
      });
    } else {
      const allowed = new Set<string>([
        ...(keepRule?.evidenceIds ?? []),
        ...(keepBinding?.status === 'published' ? keepBinding.evidenceIds : []),
      ]);
      for (const id of cited) {
        if (!allowed.has(id)) {
          issues.push({
            outcomeKind: outcome.kind,
            ownerItemId: ownerItemId ?? 'unknown',
            reason: `Cited evidence '${id}' is not attached to the published rule or product binding`,
            fatal: true,
          });
        }
      }
    }
  }

  // 3c. `use_less_often` is a directive frequency claim. The validator must
  // substantiate the whole structured claim: a published hard rule, exact
  // goal/window/unit/maximum agreement, an exact reviewed product and binding,
  // cited evidence, and an observed count strictly above the maximum.
  if (outcome.kind === 'use_less_often') {
    const ruleId = provenance.ruleId;
    const ruleVersionId = provenance.ruleVersionId;
    const useRule = ruleId !== null && ruleVersionId !== null
      ? bundle?.rules.find(entry => entry.ruleId === ruleId && entry.versionId === ruleVersionId)
      : undefined;
    if (useRule === undefined || useRule.status !== 'published') {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'use_less_often rule is not a published rule version in the bundle',
        fatal: true,
      });
    } else {
      if (useRule.strength !== 'hard') {
        issues.push({
          outcomeKind: outcome.kind,
          ownerItemId: ownerItemId ?? 'unknown',
          reason: 'An advisory rule cannot substantiate use_less_often',
          fatal: true,
        });
      }
      if (outcome.goalId !== prepared.goal.id
        || !conditionMentionsGoal(useRule.condition, outcome.goalId)) {
        issues.push({
          outcomeKind: outcome.kind,
          ownerItemId: ownerItemId ?? 'unknown',
          reason: 'use_less_often rule is not relevant to the prepared goal',
          fatal: true,
        });
      }
      const frequency = useRule.effects.find(effect => effect.kind === 'frequency');
      const window = frequency?.kind === 'frequency' ? frequency.window : undefined;
      if (frequency === undefined || frequency.kind !== 'frequency'
        || frequency.max === undefined
        || frequency.max !== outcome.maximum
        || frequency.unit !== outcome.unit
        || window === undefined
        || Date.parse(window.start) !== Date.parse(outcome.windowStart)
        || Date.parse(window.end) !== Date.parse(outcome.windowEnd)) {
        issues.push({
          outcomeKind: outcome.kind,
          ownerItemId: ownerItemId ?? 'unknown',
          reason: 'use_less_often does not match the published frequency bound, unit and window',
          fatal: true,
        });
      }
      if (!useRule.effects.some(effect =>
        effect.kind === 'require_capability' && effect.capability === outcome.capability)) {
        issues.push({
          outcomeKind: outcome.kind,
          ownerItemId: ownerItemId ?? 'unknown',
          reason: 'use_less_often rule does not require the claimed capability',
          fatal: true,
        });
      }
    }

    const useProduct = findProduct(outcome.ownerItemId);
    if (useProduct === undefined || useProduct.identity !== 'exact'
      || useProduct.review !== 'reviewed'
      || useProduct.versionId !== outcome.versionId
      || !useProduct.verifiedCapabilities.includes(outcome.capability)) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'use_less_often product is not an exact reviewed owned version with the claimed capability',
        fatal: true,
      });
    }
    const useBinding = bundle?.capabilities.find(entry =>
      entry.kind === 'product' && entry.versionId === outcome.versionId);
    if (useBinding === undefined || useBinding.status !== 'published'
      || useBinding.evidenceIds.length === 0
      || !useBinding.verifiedCapabilities.includes(outcome.capability)) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'use_less_often binding does not publish the claimed capability with evidence',
        fatal: true,
      });
    }

    const cited = provenance.evidenceIds ?? [];
    if (cited.length === 0) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'use_less_often outcome cites no evidence IDs',
        fatal: true,
      });
    } else {
      const allowed = new Set<string>([
        ...(useRule?.evidenceIds ?? []),
        ...(useBinding?.status === 'published' ? useBinding.evidenceIds : []),
      ]);
      for (const id of cited) {
        if (!allowed.has(id)) {
          issues.push({
            outcomeKind: outcome.kind,
            ownerItemId: ownerItemId ?? 'unknown',
            reason: `Cited evidence '${id}' is not attached to the published frequency rule or binding`,
            fatal: true,
          });
        }
      }
    }

    if (outcome.observedCount <= outcome.maximum) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'Observed count does not exceed the published maximum',
        fatal: true,
      });
    }

    // The count and rule applicability are not reconstructible from the
    // outcome alone. Without the trusted comparison evidence the fail-closed
    // boundary refuses the directive claim outright.
    if (frequencyClaim === undefined || frequencyClaim.state !== 'exceeds_maximum'
      || frequencyClaim.observedCount !== outcome.observedCount
      || frequencyClaim.maximum !== outcome.maximum
      || frequencyClaim.ruleId !== outcome.provenance.ruleId
      || frequencyClaim.ruleVersionId !== outcome.provenance.ruleVersionId
      || frequencyClaim.ownerItemId !== outcome.ownerItemId
      || frequencyClaim.versionId !== outcome.versionId
      || frequencyClaim.unit !== outcome.unit
      || frequencyClaim.windowStart === null
      || frequencyClaim.windowEnd === null
      || Date.parse(frequencyClaim.windowStart) !== Date.parse(outcome.windowStart)
      || Date.parse(frequencyClaim.windowEnd) !== Date.parse(outcome.windowEnd)) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'use_less_often is not substantiated by the trusted frequency comparison',
        fatal: true,
      });
    }
  }

  // 3d. `missing_category` is a directive absence claim. The same rule-gate
  // derivation used by the emitter must apply here: a forged outcome cannot be
  // accepted when a rule did not apply, its condition is unknown, hard effects
  // conflict, the Shelf is incomplete, capabilities disagree, or a product
  // covers the category.
  if (outcome.kind === 'missing_category') {
    const ruleId = provenance.ruleId;
    const ruleVersionId = provenance.ruleVersionId;
    const ruleState = deriveMissingCategoryRuleState(input);
    const requirements = ruleState.requirements.filter(requirement =>
      requirement.capability === outcome.missingCategory);

    if (ruleId === null || ruleVersionId === null
      || provenance.factPath !== 'shelf.products.complete') {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: 'unknown',
        reason: 'missing_category requires rule, rule version and complete-shelf fact provenance',
        fatal: true,
      });
    }
    if (outcome.goalId !== prepared.goal.id) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: 'unknown',
        reason: 'missing_category goal does not match the prepared goal',
        fatal: true,
      });
    }
    if (ruleState.conflictRuleIds.length > 0) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: 'unknown',
        reason: 'Conflicting hard rules prevent a missing_category claim',
        fatal: true,
      });
    }
    if (ruleState.unknownRequireRuleIds.length > 0) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: 'unknown',
        reason: 'An unknown rule condition prevents a missing_category claim',
        fatal: true,
      });
    }

    for (const id of new Set<string>([ruleId ?? '', ...outcome.requiringRuleIds])) {
      const matching = requirements.filter(requirement => requirement.ruleId === id);
      const version = id === ruleId ? ruleVersionId : matching[0]?.versionId;
      if (matching.length === 0 || version == null
        || !ruleState.appliedRuleKeys.includes(ruleKey(id, version))) {
        issues.push({
          outcomeKind: outcome.kind,
          ownerItemId: 'unknown',
          reason: `missing_category rule '${id}' is not an applied, evidenced hard rule for the claimed category`,
          fatal: true,
        });
      }
    }

    if (bundle === null || !isCompleteOwnerShelf(input, bundle)) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: 'unknown',
        reason: 'missing_category Shelf read is incomplete or owner capabilities are undetermined',
        fatal: true,
      });
    } else if (prepared.products.some(product =>
      !isCategoryCoverageDetermined(product, outcome.missingCategory, bundle))) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: 'unknown',
        reason: 'Owned product capability disagrees with its published binding; coverage is undetermined',
        fatal: true,
      });
    } else if (prepared.products.some(product => coversCategory(product, outcome.missingCategory, bundle))) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: 'unknown',
        reason: 'An owned product covers the claimed missing category',
        fatal: true,
      });
    }

    const cited = provenance.evidenceIds ?? [];
    if (cited.length === 0) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: 'unknown',
        reason: 'missing_category outcome cites no evidence IDs',
        fatal: true,
      });
    } else {
      const allowed = new Set<string>(requirements.flatMap(requirement => requirement.evidenceIds));
      for (const id of cited) {
        if (!allowed.has(id)) {
          issues.push({
            outcomeKind: outcome.kind,
            ownerItemId: 'unknown',
            reason: `Cited evidence '${id}' is not attached to the published requiring rules`,
            fatal: true,
          });
        }
      }
    }
  }

  // 3e. `missing_prerequisite` is a product-level directive absence claim.
  // The same derivation the emitter uses must independently prove every gate:
  // an applied, goal-relevant, hard, evidenced directive dependency (with no
  // conflicting, unknown or inapplicable dependency rules), one exact reviewed
  // owned dependent product with a published binding, a complete determinate
  // Shelf, no owned product covering the companion, and only evidence from those
  // proven rules.
  if (outcome.kind === 'missing_prerequisite') {
    const ruleId = provenance.ruleId;
    const ruleVersionId = provenance.ruleVersionId;
    const ownerItemId = outcome.dependentOwnerItemId;
    const versionId = outcome.dependentVersionId;
    const state = deriveMissingPrerequisiteRuleState(input);

    if (ruleId === null || ruleVersionId === null
      || provenance.factPath !== 'shelf.products.complete'
      || ruleId !== outcome.requiringRuleId
      || ownerItemId === null || versionId === null
      || provenance.ownerItemId !== ownerItemId || provenance.versionId !== versionId) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'missing_prerequisite requires applied-rule, complete-shelf and exact owned-product provenance',
        fatal: true,
      });
    }
    if (state.conflictRuleIds.length > 0) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'Conflicting hard rules prevent a missing_prerequisite claim',
        fatal: true,
      });
    }
    if (state.unknownRuleIds.length > 0) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'An unknown rule condition prevents a missing_prerequisite claim',
        fatal: true,
      });
    }
    if (state.notAppliedRuleIds.length > 0) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'An inapplicable dependency rule prevents a missing_prerequisite claim',
        fatal: true,
      });
    }
    if (state.nonGoalRelevantRuleIds.length > 0) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'A dependency rule not relevant to the audited goal prevents a missing_prerequisite claim',
        fatal: true,
      });
    }

    const dependency = state.dependencies.find(dep =>
      dep.ruleId === outcome.requiringRuleId
      && dep.versionId === ruleVersionId
      && dep.dependentProductVersionId === versionId
      && dep.companionCapability === outcome.requiredCapability);
    if (dependency === undefined
      || !state.appliedRuleKeys.includes(ruleKey(outcome.requiringRuleId, ruleVersionId ?? ''))) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: `missing_prerequisite rule '${outcome.requiringRuleId}' is not an applied, evidenced hard dependency for the claimed capability`,
        fatal: true,
      });
    }
    if (!state.goalRelevantRuleKeys.includes(ruleKey(outcome.requiringRuleId, ruleVersionId ?? ''))) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: `missing_prerequisite rule '${outcome.requiringRuleId}' is not relevant to the audited goal`,
        fatal: true,
      });
    }

    if (bundle === null || !isCompleteOwnerShelf(input, bundle)) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'missing_prerequisite Shelf read is incomplete or owner capabilities are undetermined',
        fatal: true,
      });
    } else if (ownerItemId !== null && versionId !== null) {
      const matches = prepared.products.filter(product => product.versionId === versionId);
      const product = matches.length === 1 ? matches[0] : undefined;
      if (product === undefined
        || product.ownerItemId !== ownerItemId
        || product.identity !== 'exact'
        || product.versionId === null
        || product.review !== 'reviewed'
        || product.satisfiesExactCapability !== true) {
        issues.push({
          outcomeKind: outcome.kind,
          ownerItemId,
          reason: 'The dependent product is not one unique exact reviewed owned product/version',
          fatal: true,
        });
      }
      const binding = bundle.capabilities.find(entry =>
        entry.kind === 'product' && entry.versionId === versionId);
      if (binding === undefined || binding.status !== 'published' || binding.evidenceIds.length === 0) {
        issues.push({
          outcomeKind: outcome.kind,
          ownerItemId,
          reason: 'The dependent product has no published binding with evidence',
          fatal: true,
        });
      }
      if (prepared.products.some(candidate => coversCategory(candidate, outcome.requiredCapability, bundle))) {
        issues.push({
          outcomeKind: outcome.kind,
          ownerItemId,
          reason: 'An owned product covers the required companion capability',
          fatal: true,
        });
      }
    }

    const cited = provenance.evidenceIds ?? [];
    if (cited.length === 0) {
      issues.push({
        outcomeKind: outcome.kind,
        ownerItemId: ownerItemId ?? 'unknown',
        reason: 'missing_prerequisite outcome cites no evidence IDs',
        fatal: true,
      });
    } else {
      const allowed = new Set<string>(dependency?.evidenceIds ?? []);
      if (versionId !== null) {
        const binding = bundle?.capabilities.find(entry =>
          entry.kind === 'product' && entry.versionId === versionId);
        for (const id of binding?.evidenceIds ?? []) allowed.add(id);
      }
      for (const id of cited) {
        if (!allowed.has(id)) {
          issues.push({
            outcomeKind: outcome.kind,
            ownerItemId: ownerItemId ?? 'unknown',
            reason: `Cited evidence '${id}' is not attached to the requiring rule or dependent binding`,
            fatal: true,
          });
        }
      }
    }
  }

  return issues;
}

/**
 * Public fail-closed API: validates outcomes and returns only substantiated ones.
 * 
 * For each outcome:
 * - If zero fatal validation issues: include as-is.
 * - If fatal issues exist: downgrade to `insufficient_verified_information` with
 *   the validation reasons as `missingFacts` and `blockedRuleIds`.
 * - Market-specific outcomes (no_purchase_needed, functional_duplicate) are
 *   downgraded when marketData is absent.
 * 
 * This is the ONLY public boundary Task 2 should use. Callers do not need to
 * inspect validation issues — the result is already fail-closed.
 * 
 * @param outcomes Raw outcomes from the evaluator (may be unsubstantiated)
 * @param input Audit input (prepared + bundle)
 * @returns Fail-closed outcomes ready for presentation
 */
export function validateAndDowngradeOutcomes(
  outcomes: readonly RoutineAuditOutcome[],
  input: RoutineAuditInput,
  frequencyClaim?: FrequencyClaimEvidence,
): RoutineAuditOutcome[] {
  return outcomes.map(outcome => {
    const issues = validateOutcomeProvenance(outcome, input, frequencyClaim);
    const fatalIssues = issues.filter(i => i.fatal);
    
    if (fatalIssues.length === 0) {
      return outcome;
    }
    
    // Downgrade to insufficient_verified_information
    const ownerItemId = (() => {
      switch (outcome.kind) {
        case 'keep': return outcome.ownerItemId;
        case 'use_less_often': return outcome.ownerItemId;
        case 'change_order': return outcome.ownerItemId;
        case 'functional_duplicate': return outcome.ownerItemId;
        case 'unsupported_combination': return outcome.ownerItemId;
        case 'missing_prerequisite': return outcome.dependentOwnerItemId;
        case 'missing_category': return null;
        case 'no_purchase_needed': return null;
        case 'insufficient_verified_information': return outcome.ownerItemId;
      }
    })();
    
    const versionId = (() => {
      switch (outcome.kind) {
        case 'keep': return outcome.versionId;
        case 'use_less_often': return outcome.versionId;
        case 'change_order': return outcome.versionId;
        case 'functional_duplicate': return outcome.versionId;
        case 'unsupported_combination': return outcome.versionId;
        case 'missing_prerequisite': return outcome.dependentVersionId;
        case 'missing_category': return null;
        case 'no_purchase_needed': return null;
        case 'insufficient_verified_information': return outcome.versionId;
      }
    })();
    
    const productName = (() => {
      switch (outcome.kind) {
        case 'keep': return outcome.productName;
        case 'use_less_often': return outcome.productName;
        case 'change_order': return outcome.productName;
        case 'functional_duplicate': return outcome.productName;
        case 'unsupported_combination': return outcome.productName;
        case 'missing_prerequisite': return null;
        case 'missing_category': return null;
        case 'no_purchase_needed': return null;
        case 'insufficient_verified_information': return outcome.productName;
      }
    })();
    
    const provenance = (() => {
      switch (outcome.kind) {
        case 'keep': return outcome.provenance;
        case 'use_less_often': return outcome.provenance;
        case 'change_order': return outcome.provenance;
        case 'functional_duplicate': return outcome.provenance;
        case 'unsupported_combination': return outcome.provenance;
        case 'missing_prerequisite': return outcome.provenance;
        case 'missing_category': return outcome.provenance;
        case 'no_purchase_needed': return outcome.provenance;
        case 'insufficient_verified_information': return outcome.provenance;
      }
    })();
    
    const missingFacts = fatalIssues.map(i => i.reason);
    const blockedRuleIds = fatalIssues
      .map(i => {
        // Extract rule IDs from fatal issue reasons where possible
        const match = i.reason.match(/rule['\s]([a-zA-Z0-9_-]+)/i);
        return match ? match[1] : null;
      })
      .filter((r): r is string => r !== null);
    
    return {
      kind: 'insufficient_verified_information',
      ownerItemId,
      versionId,
      productName,
      provenance,
      missingFacts,
      blockedRuleIds: blockedRuleIds.length > 0 ? blockedRuleIds : ['validation_failed'],
      reason: `Downgraded from ${outcome.kind}: ${fatalIssues.map(i => i.reason).join('; ')}`,
    } satisfies InsufficientVerifiedInformationOutcome;
  });
}

/**
 * Check if an outcome claims market-specific comparison.
 * Used to gate market-dependent outcomes when marketData is absent.
 */
export function isMarketSensitiveOutcome(outcome: RoutineAuditOutcome): boolean {
  return ['no_purchase_needed', 'functional_duplicate'].includes(outcome.kind);
}

/**
 * Result of the fail-closed validation pass.
 */
export interface ValidatedAuditResult {
  /** Outcomes that passed validation (zero fatal issues). */
  validatedOutcomes: RoutineAuditOutcome[];
  /** Outcomes that were downgraded to insufficient_verified_information. */
  downgradedOutcomes: RoutineAuditOutcome[];
  /** Whether any market-sensitive outcomes were blocked by missing market data. */
  marketDataMissing: boolean;
}

/**
 * Convenience function: run validation and downgrade, return structured result.
 * This is the primary public API for Task 2.
 */
export function validateAuditResult(
  outcomes: readonly RoutineAuditOutcome[],
  input: RoutineAuditInput,
  frequencyClaim?: FrequencyClaimEvidence,
): ValidatedAuditResult {
  const validatedOutcomes: RoutineAuditOutcome[] = [];
  const downgradedOutcomes: RoutineAuditOutcome[] = [];
  let marketDataMissing = false;
  
  for (const outcome of outcomes) {
    const issues = validateOutcomeProvenance(outcome, input, frequencyClaim);
    const fatalIssues = issues.filter(i => i.fatal);
    const hasMarketFatal = issues.some(i => 
      i.reason.includes('Market-specific comparison unavailable') && i.fatal
    );
    
    if (fatalIssues.length === 0) {
      validatedOutcomes.push(outcome);
    } else {
      const downgraded = validateAndDowngradeOutcomes([outcome], input, frequencyClaim)[0];
      downgradedOutcomes.push(downgraded);
    }
    
    if (hasMarketFatal) {
      marketDataMissing = true;
    }
  }
  
  return { validatedOutcomes, downgradedOutcomes, marketDataMissing };
}

/**
 * Input for routine audit: PreparedGuidanceInput plus the reviewed bundle
 * containing rules, evidence, capabilities, and market data needed for
 * actionable outcomes with provenance.
 * RA-03: "Product comparison must be person-, goal-, version- and market-specific."
 * RA-04: "Comparison distinguishes verified directions, evidence, formulation inference,
 * community outcomes, personal outcomes, price and availability."
 * Uses the EXISTING ReviewedGuidanceBundleSchema — not a copy.
 */
export const RoutineAuditInputSchema = z.object({
  /** The prepared guidance input (person, goal, products, tools, history, condition). */
  prepared: z.object({
    /** The goal being audited. */
    goal: z.object({
      id: z.string(),
      label: z.string(),
    }),
    /** Available minutes for the routine. */
    availableMinutes: z.number().int().nonnegative().nullable(),
    /** Passport baseline facts. */
    passport: z.object({
      facts: z.record(z.string(), FactValueSchema),
    }),
    /** Temporary current condition check-in. */
    currentCondition: z.nullable(z.object({
      observedAt: z.string(),
      concerns: z.array(z.string()).readonly(),
      explicitNone: z.boolean(),
      zones: z.array(z.object({
        region: z.string(),
        segment: z.string(),
      })).readonly(),
      zoneConcerns: z.array(z.object({
        zone: z.object({
          region: z.string(),
          segment: z.string(),
        }),
        concerns: z.array(z.string()).readonly(),
      })).readonly(),
    })),
    /** Effective facts (damage, heat) where baseline and check-in meet. */
    effectiveFacts: z.array(z.object({
      dimension: z.enum(['damage', 'heat']),
      baseline: z.object({
        state: z.enum(['recorded', 'unknown', 'not_recorded']),
        value: FactValueSchema,
      }),
      current: z.enum(['reported', 'none', 'not_answered']),
      effective: z.enum(['current', 'baseline', 'not_recorded']),
      overridden: z.boolean(),
    })).readonly(),
    /** Chemical services history. */
    chemicalServices: z.array(z.object({
      serviceId: z.string(),
      presence: z.enum(['present', 'not-present', 'unknown']),
      effectiveStart: z.nullable(z.object({
        date: z.string(),
        precision: z.enum(['exact_day', 'exact_month', 'exact_year', 'unknown']),
      })),
      zones: z.array(z.object({
        region: z.string(),
        segment: z.string(),
      })).readonly(),
    })).readonly(),
    /** Heat history from services. */
    heatHistory: z.array(z.object({
      serviceId: z.string(),
      method: z.string(),
      temperatureC: z.number().nullable(),
      passes: z.number().nullable(),
      durationMinutes: z.number().nullable(),
      source: z.string(),
      zones: z.array(z.object({
        region: z.string(),
        segment: z.string(),
      })).readonly(),
    })).readonly(),
    /** Activity history (washes, styling). */
    activities: z.array(z.object({
      activityId: z.string(),
      kind: z.enum(['wash', 'styling', 'other']).nullable(),
      precision: z.enum(['exact_day', 'exact_month', 'exact_year', 'unknown']).nullable(),
    })).readonly(),
    /** Available owned products. */
    products: z.array(z.object({
      ownerItemId: z.string(),
      name: z.string(),
      identity: z.enum(['exact', 'manual']),
      versionId: z.string().nullable(),
      review: z.enum(['reviewed', 'withdrawn', 'not_reviewed', 'not_applicable']),
      verifiedCapabilities: z.array(z.string()).readonly(),
      satisfiesExactCapability: z.boolean(),
    })).readonly(),
    /** Available owned tools. */
    tools: z.array(z.object({
      ownerItemId: z.string(),
      name: z.string(),
      identity: z.enum(['exact', 'manual']),
      versionId: z.string().nullable(),
      review: z.enum(['reviewed', 'withdrawn', 'not_reviewed', 'not_applicable']),
      verifiedCapabilities: z.array(z.string()).readonly(),
      satisfiesExactCapability: z.boolean(),
      ownerFacts: z.object({
        wattageWatts: z.number().nullable(),
        adjustableTemp: z.enum(['yes', 'no', 'unknown', 'not_answered']),
        settings: z.object({
          state: z.enum(['not_answered', 'unknown', 'recorded']),
          recordedTemperatures: z.array(z.object({
            label: z.string(),
            value: z.number(),
            unit: z.enum(['C', 'F']),
          })).readonly(),
        }),
        heatMethods: z.object({
          state: z.enum(['not_answered', 'unknown', 'recorded']),
          methods: z.array(z.string()).readonly(),
        }),
      }),
    })).readonly(),
    /** Completeness of each source. */
    completeness: z.record(z.string(), z.enum(['complete', 'missing', 'truncated', 'failed'])),
    /** Trusted owner-scoped product dependency bindings. */
    productDependencies: z.array(z.object({
      dependentOwnerItemId: z.string(),
      dependentVersionId: z.string(),
      companionCapability: z.string(),
      requiringRuleId: z.string(),
      requiringRuleVersionId: z.string(),
    })).readonly(),
  }),
  /** Reviewed guidance bundle: rules, evidence, capabilities.
   * Uses the canonical ReviewedGuidanceBundleSchema.
   * When unavailable (null), draft, or withdrawn — only insufficient_verified_information outcomes permitted.
   */
  bundle: z.nullable(ReviewedGuidanceBundleSchema),
});

export type RoutineAuditInput = z.infer<typeof RoutineAuditInputSchema>;

/**
 * Result of a routine audit: array of outcomes plus summary counts.
 * Summary counts and noPurchaseNeeded MUST agree with outcomes array.
 * Contextual validation issues are reported separately.
 */
export const RoutineAuditResultSchema = z.object({
  /** All individual outcomes produced by the audit. */
  outcomes: z.array(RoutineAuditOutcomeSchema),
  /** Summary counts per outcome kind. Must match outcomes array. */
  summary: z.object({
    keep: z.number().int().nonnegative(),
    use_less_often: z.number().int().nonnegative(),
    change_order: z.number().int().nonnegative(),
    functional_duplicate: z.number().int().nonnegative(),
    unsupported_combination: z.number().int().nonnegative(),
    missing_prerequisite: z.number().int().nonnegative(),
    missing_category: z.number().int().nonnegative(),
    no_purchase_needed: z.number().int().nonnegative(),
    insufficient_verified_information: z.number().int().nonnegative(),
  }),
  /** True when no_purchase_needed outcome is present (RA-02, RA-06). */
  noPurchaseNeeded: z.boolean(),
  /** Contextual validation issues: fatal issues mean outcomes must be downgraded. */
  validationIssues: z.array(OutcomeValidationIssueSchema),
}).refine(
  (result) => {
    // Verify summary counts match outcomes
    const counts = result.outcomes.reduce((acc, o) => {
      acc[o.kind] = (acc[o.kind] ?? 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    const summary = result.summary;
    const expectedCounts = {
      keep: counts.keep ?? 0,
      use_less_often: counts.use_less_often ?? 0,
      change_order: counts.change_order ?? 0,
      functional_duplicate: counts.functional_duplicate ?? 0,
      unsupported_combination: counts.unsupported_combination ?? 0,
      missing_prerequisite: counts.missing_prerequisite ?? 0,
      missing_category: counts.missing_category ?? 0,
      no_purchase_needed: counts.no_purchase_needed ?? 0,
      insufficient_verified_information: counts.insufficient_verified_information ?? 0,
    };
    
    return JSON.stringify(summary) === JSON.stringify(expectedCounts);
  },
  { message: 'summary counts must match outcomes array' }
).refine(
  (result) => {
    // Verify noPurchaseNeeded flag matches presence of no_purchase_needed outcome
    const hasNoPurchaseNeeded = result.outcomes.some(o => o.kind === 'no_purchase_needed');
    return result.noPurchaseNeeded === hasNoPurchaseNeeded;
  },
  { message: 'noPurchaseNeeded flag must match presence of no_purchase_needed outcome' }
);

export type RoutineAuditResult = z.infer<typeof RoutineAuditResultSchema>;

/**
 * Type mapping from RecommendationEffect kinds to audit outcome kinds.
 * Not every RecommendationEffect maps to an audit outcome; only those that
 * carry verifiable rule provenance for an owned product's role in the routine.
 * 
 * - require_capability → keep / missing_prerequisite / missing_category
 * - exclude_capability → unsupported_combination / keep (when avoided)
 * - order_before / order_after → change_order
 * - wait / rinse → keep (as verified direction)
 * - frequency → use_less_often / keep
 * - activation → keep / missing_prerequisite
 * - heat_restriction → keep / unsupported_combination
 * - prefer_capability → keep (advisory, not hard outcome)
 * - assessed_heat_action → keep (verified heat step)
 */
export const RoutineAuditRuleEffectKindSchema = z.enum([
  'require_capability',
  'exclude_capability',
  'order_before',
  'order_after',
  'wait',
  'rinse',
  'frequency',
  'activation',
  'heat_restriction',
  'prefer_capability',
  'assessed_heat_action',
]);

export type RoutineAuditRuleEffectKind = z.infer<typeof RoutineAuditRuleEffectKindSchema>;

/**
 * Convert a PreparedGuidanceInput + ReviewedGuidanceBundle to RoutineAuditInput.
 * Uses the EXISTING ReviewedGuidanceBundleSchema — not a copy.
 * Passes bundle through as-is; validation enforces fail-closed (only insufficient_verified_information
 * permitted when bundle is null, draft, or withdrawn).
 * Converts readonly arrays to mutable for schema compatibility.
 * Uses type assertions to bridge readonly/mutable and literal/wider type gaps between
 * the TypeScript interfaces and the Zod schema's inferred types.
 * The schema is the runtime authority; these assertions are safe because the schema
 * validates the structure at runtime.
 */
export function toRoutineAuditInput(
  prepared: PreparedGuidanceInput,
  bundle: ReviewedGuidanceBundle | null
): RoutineAuditInput {
  const preparedInput = {
    goal: prepared.goal,
    availableMinutes: prepared.availableMinutes,
    passport: prepared.passport,
    currentCondition: prepared.currentCondition,
    effectiveFacts: prepared.effectiveFacts as RoutineAuditInput['prepared']['effectiveFacts'],
    chemicalServices: prepared.chemicalServices as RoutineAuditInput['prepared']['chemicalServices'],
    heatHistory: prepared.heatHistory as RoutineAuditInput['prepared']['heatHistory'],
    activities: prepared.activities as RoutineAuditInput['prepared']['activities'],
    products: prepared.products as RoutineAuditInput['prepared']['products'],
    tools: prepared.tools as RoutineAuditInput['prepared']['tools'],
    completeness: prepared.completeness,
    productDependencies: prepared.productDependencies ?? [],
  };

  // Convert bundle readonly arrays to mutable for schema compatibility.
  // The schema is the runtime authority; these assertions bridge the gap between
  // the TypeScript interfaces (readonly, wider types) and the schema's inferred types
  // (mutable, literal types). Runtime validation by the schema ensures correctness.
  const bundleInput = (() => {
    if (bundle === null) return null;
    return {
      bundleId: bundle.bundleId,
      version: bundle.version,
      status: bundle.status,
      reviewedAt: bundle.reviewedAt,
      reviewedBy: bundle.reviewedBy,
      authoredBy: bundle.authoredBy,
      evidenceRegistryId: bundle.evidenceRegistryId,
      evidenceRegistryVersion: bundle.evidenceRegistryVersion,
      goals: bundle.goals.map(g => ({
        id: g.id,
        label: g.label,
        requiredProfileFacts: [...g.requiredProfileFacts],
      })),
      capabilities: bundle.capabilities.map(c => ({
        kind: c.kind,
        versionId: c.versionId,
        displayName: c.displayName,
        verifiedCapabilities: [...c.verifiedCapabilities],
        evidenceIds: [...c.evidenceIds],
        status: c.status,
        reviewedAt: c.reviewedAt,
        reviewedBy: c.reviewedBy,
        authoredBy: c.authoredBy,
      })),
      rules: bundle.rules.map(r => ({
        ruleId: r.ruleId,
        versionId: r.versionId,
        status: r.status,
        strength: r.strength,
        condition: r.condition,
        effects: r.effects,
        reason: r.reason,
        evidenceIds: [...r.evidenceIds],
        dependencies: r.dependencies,
      })),
      marketData: bundle.marketData,
    };
  })() as RoutineAuditInput['bundle'];

  // Pass bundle through as-is; validation enforces fail-closed
  return { prepared: preparedInput, bundle: bundleInput };
}