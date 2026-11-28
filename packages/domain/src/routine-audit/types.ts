/**
 * Routine Audit domain contracts.
 *
 * Implements RA-01..RA-06 from the canonical product specification §7.11.
 * Consumes PreparedGuidanceInput + ReviewedGuidanceBundle from the guidance
 * pipeline and produces audit outcomes with exact fact/rule provenance.
 * Actionable outcomes require non-null provenance matching their claim.
 */

import { z } from 'zod';
import type { FactValue } from '../recommendations/types.ts';
import { FactValueSchema } from '../recommendations/schemas.ts';
import type { PreparedGuidanceInput } from '../guidance/types.ts';
import type { ReviewedGuidanceBundle } from '../guidance/types.ts';
import type { RecommendationRule } from '../recommendations/types.ts';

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
  /** The product ID this outcome relates to, if applicable. */
  productId: z.string().nullable(),
  /** The product version ID, if applicable. */
  productVersionId: z.string().nullable(),
});

export type AuditProvenance = z.infer<typeof AuditProvenanceSchema>;

/**
 * Validated FactValue: string | number | boolean | null.
 * Replaces z.custom<FactValue>() with runtime validation.
 * Imported from recommendations/schemas.ts for consistency.
 */
export { FactValueSchema } from '../recommendations/schemas.ts';

/**
 * Payload for the `keep` outcome.
 * Product is appropriate for the current goal and context.
 * Requires provenance showing either:
 * - A ruleId + factPath (e.g., require_capability rule satisfied), OR
 * - A verified capability from a reviewed product version
 */
export const KeepOutcomeSchema = z.object({
  kind: z.literal('keep'),
  productId: z.string(),
  productVersionId: z.string().nullable(),
  productName: z.string(),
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
export const UseLessOftenOutcomeSchema = z.object({
  kind: z.literal('use_less_often'),
  productId: z.string(),
  productVersionId: z.string().nullable(),
  productName: z.string(),
  provenance: AuditProvenanceSchema.refine(
    (p) => p.ruleId !== null,
    { message: 'use_less_often outcome requires ruleId provenance (frequency rule)' }
  ),
  /** The recommended frequency bound from rules (e.g., "at most 2 per wash_session"). */
  recommendedFrequency: z.string(),
  reason: z.string(),
});

/**
 * Payload for the `change_order` outcome.
 * Product's position in the routine should change based on ordering rules.
 * Requires non-empty orderingRuleIds.
 */
export const ChangeOrderOutcomeSchema = z.object({
  kind: z.literal('change_order'),
  productId: z.string(),
  productVersionId: z.string().nullable(),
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
  productId: z.string(),
  productVersionId: z.string().nullable(),
  productName: z.string(),
  /** The other product(s) that duplicate this one's function. Must be non-empty. */
  duplicates: z.array(z.object({
    productId: z.string(),
    productVersionId: z.string().nullable(),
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
  productId: z.string(),
  productVersionId: z.string().nullable(),
  productName: z.string(),
  provenance: AuditProvenanceSchema.refine(
    (p) => p.ruleId !== null,
    { message: 'unsupported_combination outcome requires ruleId provenance (incompatibility rule)' }
  ),
  /** The conflicting product. */
  conflictingProductId: z.string(),
  conflictingProductVersionId: z.string().nullable(),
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
  dependentProductId: z.string().nullable(),
  dependentProductVersionId: z.string().nullable(),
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
  productId: z.string().nullable(),
  productVersionId: z.string().nullable(),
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

/**
 * Input for routine audit: PreparedGuidanceInput plus the reviewed bundle
 * containing rules, evidence, capabilities, and market data needed for
 * actionable outcomes with provenance.
 * RA-03: "Product comparison must be person-, goal-, version- and market-specific."
 * RA-04: "Comparison distinguishes verified directions, evidence, formulation inference,
 * community outcomes, personal outcomes, price and availability."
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
  }),
  /** Reviewed guidance bundle: rules, evidence, capabilities, market data.
   * Required for actionable outcomes with provenance. When unavailable,
   * only insufficient_verified_information outcomes can be produced.
   */
  bundle: z.nullable(z.object({
    bundleId: z.string(),
    version: z.string(),
    status: z.enum(['published', 'withdrawn']),
    reviewedAt: z.string(),
    reviewedBy: z.string(),
    goals: z.array(z.object({
      id: z.string(),
      label: z.string(),
      requiredProfileFacts: z.array(z.string()),
    })).min(1),
    capabilities: z.array(z.object({
      kind: z.enum(['product', 'tool']),
      versionId: z.string(),
      displayName: z.string(),
      verifiedCapabilities: z.array(z.string()),
      evidenceIds: z.array(z.string()),
      status: z.enum(['published', 'withdrawn']),
      reviewedAt: z.string(),
      reviewedBy: z.string(),
      authoredBy: z.string().optional(),
    })),
    rules: z.array(z.object({
      ruleId: z.string(),
      versionId: z.string(),
      status: z.enum(['published', 'withdrawn']),
      strength: z.enum(['hard', 'advisory']),
      condition: z.unknown(), // RecommendationCondition - validated elsewhere
      effects: z.array(z.unknown()), // RecommendationEffect - validated elsewhere
      reason: z.string(),
      evidenceIds: z.array(z.string()),
    })),
    // Market-specific data (price, availability) - optional for first slice
    marketData: z.object({
      market: z.string(),
      currency: z.string(),
      priceByProductVersion: z.record(z.string(), z.number()).optional(),
      availabilityByProductVersion: z.record(z.string(), z.enum(['available', 'unavailable', 'unknown'])).optional(),
    }).optional(),
  })),
});

export type RoutineAuditInput = z.infer<typeof RoutineAuditInputSchema>;

/**
 * Result of a routine audit: array of outcomes plus summary counts.
 * Summary counts and noPurchaseNeeded MUST agree with outcomes array.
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
 * When bundle is null (unavailable), only insufficient_verified_information outcomes
 * can be produced by the evaluator.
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
  };

  // Handle bundle conversion - explicitly construct the shape the schema expects
  const bundleInput: RoutineAuditInput['bundle'] = (() => {
    if (bundle === null || bundle.status === 'draft') return null;
    // Map ReviewedGuidanceBundle to the schema's expected shape
    return {
      bundleId: bundle.bundleId,
      version: bundle.version,
      status: bundle.status as 'published' | 'withdrawn',
      reviewedAt: bundle.reviewedAt,
      reviewedBy: bundle.reviewedBy,
      goals: bundle.goals.map(g => ({ id: g.id, label: g.label, requiredProfileFacts: [...g.requiredProfileFacts] })),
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
        status: r.status as 'published' | 'withdrawn',
        strength: r.strength as 'hard' | 'advisory',
        condition: r.condition,
        effects: [...r.effects] as unknown[],
        reason: r.reason,
        evidenceIds: [...r.evidenceIds],
      })),
      marketData: undefined,
    };
  })();

  return { prepared: preparedInput, bundle: bundleInput };
}