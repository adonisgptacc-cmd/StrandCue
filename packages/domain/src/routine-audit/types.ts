/**
 * Routine Audit domain contracts.
 *
 * Implements RA-01..RA-06 from the canonical product specification §7.11.
 * Consumes PreparedGuidanceInput from the guidance pipeline and produces
 * audit outcomes with exact fact/rule provenance.
 */

import { z } from 'zod';
import type { FactValue } from '../recommendations/types.ts';
import type { PreparedGuidanceInput } from '../guidance/types.ts';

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
 */
export const AuditProvenanceSchema = z.object({
  /** The rule ID that contributed to this outcome, if applicable. */
  ruleId: z.string().nullable(),
  /** The version ID of the rule. */
  ruleVersionId: z.string().nullable(),
  /** The fact path/key in the input that contributed (e.g., "passport.facts.pattern"). */
  factPath: z.string().nullable(),
  /** The product ID this outcome relates to, if applicable. */
  productId: z.string().nullable(),
  /** The product version ID, if applicable. */
  productVersionId: z.string().nullable(),
});

export type AuditProvenance = z.infer<typeof AuditProvenanceSchema>;

/**
 * Payload for the `keep` outcome.
 * Product is appropriate for the current goal and context.
 */
export const KeepOutcomeSchema = z.object({
  kind: z.literal('keep'),
  productId: z.string(),
  productVersionId: z.string().nullable(),
  productName: z.string(),
  provenance: AuditProvenanceSchema,
  /** Why this product is kept (e.g., "satisfies mild-cleanse requirement for basic_wash"). */
  reason: z.string(),
});

/**
 * Payload for the `use_less_often` outcome.
 * Product is appropriate but frequency should be reduced based on rules/evidence.
 */
export const UseLessOftenOutcomeSchema = z.object({
  kind: z.literal('use_less_often'),
  productId: z.string(),
  productVersionId: z.string().nullable(),
  productName: z.string(),
  provenance: AuditProvenanceSchema,
  /** The recommended frequency bound from rules (e.g., "at most 2 per wash_session"). */
  recommendedFrequency: z.string(),
  reason: z.string(),
});

/**
 * Payload for the `change_order` outcome.
 * Product's position in the routine should change based on ordering rules.
 */
export const ChangeOrderOutcomeSchema = z.object({
  kind: z.literal('change_order'),
  productId: z.string(),
  productVersionId: z.string().nullable(),
  productName: z.string(),
  provenance: AuditProvenanceSchema,
  /** Current position vs recommended position. */
  currentPosition: z.number().int().nonnegative(),
  recommendedPosition: z.number().int().nonnegative(),
  /** The rule(s) requiring this ordering. */
  orderingRuleIds: z.array(z.string()),
  reason: z.string(),
});

/**
 * Payload for the `functional_duplicate` outcome.
 * Two or more products have identical verified directions/claims for the goal.
 */
export const FunctionalDuplicateOutcomeSchema = z.object({
  kind: z.literal('functional_duplicate'),
  productId: z.string(),
  productVersionId: z.string().nullable(),
  productName: z.string(),
  /** The other product(s) that duplicate this one's function. */
  duplicates: z.array(z.object({
    productId: z.string(),
    productVersionId: z.string().nullable(),
    productName: z.string(),
  })),
  provenance: AuditProvenanceSchema,
  /** The shared capability/category that makes them duplicates. */
  sharedCapability: z.string(),
  reason: z.string(),
});

/**
 * Payload for the `unsupported_combination` outcome.
 * Product cannot be used in combination with another owned product per rules.
 */
export const UnsupportedCombinationOutcomeSchema = z.object({
  kind: z.literal('unsupported_combination'),
  productId: z.string(),
  productVersionId: z.string().nullable(),
  productName: z.string(),
  provenance: AuditProvenanceSchema,
  /** The conflicting product. */
  conflictingProductId: z.string(),
  conflictingProductVersionId: z.string().nullable(),
  conflictingProductName: z.string(),
  /** The rule that identifies this incompatibility. */
  conflictRuleId: z.string(),
  reason: z.string(),
});

/**
 * Payload for the `missing_prerequisite` outcome.
 * A required companion product/category is absent from the shelf.
 */
export const MissingPrerequisiteOutcomeSchema = z.object({
  kind: z.literal('missing_prerequisite'),
  /** The capability/category that is required but not satisfied. */
  requiredCapability: z.string(),
  provenance: AuditProvenanceSchema,
  /** The rule that requires this capability. */
  requiringRuleId: z.string(),
  /** The product that would need this prerequisite, if applicable. */
  dependentProductId: z.string().nullable(),
  dependentProductVersionId: z.string().nullable(),
  reason: z.string(),
});

/**
 * Payload for the `missing_category` outcome.
 * No product covers a required routine step category.
 */
export const MissingCategoryOutcomeSchema = z.object({
  kind: z.literal('missing_category'),
  /** The routine step category that has no covering product. */
  missingCategory: z.string(),
  provenance: AuditProvenanceSchema,
  /** The rule(s) that require this category. */
  requiringRuleIds: z.array(z.string()),
  reason: z.string(),
});

/**
 * Payload for the `no_purchase_needed` outcome.
 * All required categories are covered by owned products with verified directions.
 * This is a summary-level outcome, not per-product.
 */
export const NoPurchaseNeededOutcomeSchema = z.object({
  kind: z.literal('no_purchase_needed'),
  provenance: AuditProvenanceSchema,
  /** The goal this applies to. */
  goal: z.string(),
  /** All required capabilities are satisfied by owned products. */
  satisfiedCapabilities: z.array(z.string()),
  reason: z.string(),
});

/**
 * Payload for the `insufficient_verified_information` outcome.
 * Fail-closed: any required fact is missing or unverified for a product.
 */
export const InsufficientVerifiedInformationOutcomeSchema = z.object({
  kind: z.literal('insufficient_verified_information'),
  productId: z.string().nullable(),
  productVersionId: z.string().nullable(),
  productName: z.string().nullable(),
  provenance: AuditProvenanceSchema,
  /** The specific missing/unverified facts. */
  missingFacts: z.array(z.string()),
  /** The rule(s) that needed these facts. */
  blockedRuleIds: z.array(z.string()),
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

/**
 * Input for routine audit: a subset of PreparedGuidanceInput needed for audit.
 * RA-03: "Product comparison must be person-, goal-, version- and market-specific."
 * Uses PreparedGuidanceInput context.
 * Uses .readonly() to accept readonly arrays from PreparedGuidanceInput.
 */
export const RoutineAuditInputSchema = z.object({
  /** The goal being audited. */
  goal: z.object({
    id: z.string(),
    label: z.string(),
  }),
  /** Available minutes for the routine. */
  availableMinutes: z.number().int().nonnegative().nullable(),
  /** Passport baseline facts. */
  passport: z.object({
    facts: z.record(z.string(), z.custom<FactValue>()),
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
      value: z.custom<FactValue>(),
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
});

export type RoutineAuditInput = z.infer<typeof RoutineAuditInputSchema>;

/**
 * Result of a routine audit: array of outcomes plus summary counts.
 */
export const RoutineAuditResultSchema = z.object({
  /** All individual outcomes produced by the audit. */
  outcomes: z.array(RoutineAuditOutcomeSchema),
  /** Summary counts per outcome kind. */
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
});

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
 * - assessed_heat_action → keep (verified heat step)
 * - assessed_heat_action → keep (verified heat step)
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
 * Convert a PreparedGuidanceInput to RoutineAuditInput.
 * This extracts the subset needed for audit.
 * Casts readonly arrays to mutable for Zod schema compatibility.
 */
export function toRoutineAuditInput(input: PreparedGuidanceInput): RoutineAuditInput {
  return {
    goal: input.goal,
    availableMinutes: input.availableMinutes,
    passport: input.passport,
    currentCondition: input.currentCondition,
    effectiveFacts: input.effectiveFacts as RoutineAuditInput['effectiveFacts'],
    chemicalServices: input.chemicalServices as RoutineAuditInput['chemicalServices'],
    heatHistory: input.heatHistory as RoutineAuditInput['heatHistory'],
    activities: input.activities as RoutineAuditInput['activities'],
    products: input.products as RoutineAuditInput['products'],
    tools: input.tools as RoutineAuditInput['tools'],
    completeness: input.completeness,
  };
}