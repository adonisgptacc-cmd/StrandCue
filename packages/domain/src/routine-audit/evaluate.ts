/**
 * Routine Audit narrow evaluator — `insufficient_verified_information` slice.
 * 
 * Pure deterministic function that identifies missing/unverified inputs and
 * emits neutral, identifier-free owner copy. Does NOT emit actionable
 * outcomes (keep, use_less_often, etc.) — those require separate reviewed tests.
 * 
 * Internal diagnostics (rule IDs, evidence IDs, versions, bundle status) are
 * separated from owner-facing copy and never leaked into user-facing text.
 */

import type {
  RoutineAuditInput,
  InsufficientVerifiedInformationOutcome,
} from './types.ts';
import {
  InsufficientVerifiedInformationOutcomeSchema,
} from './types.ts';
import {
  InsufficientVerifiedCopy,
  buildSummary,
  GapCategoryLabel,
} from './copy.ts';
import { evaluateRules } from '../recommendations/evaluate-rules.ts';
import type { RecommendationContext } from '../recommendations/types.ts';

/**
 * Internal diagnostic entry — never shown to owner.
 * Contains exact identifiers for audit trail and debugging.
 */
export interface InternalDiagnostic {
  /** Category of the gap. */
  category: 'bundle' | 'product' | 'tool' | 'rule' | 'market' | 'evidence';
  /** Machine-readable reason code. */
  code: string;
  /** Human-readable detail for debugging (NOT for owner). */
  detail: string;
  /** Related rule IDs, if any. */
  ruleIds: readonly string[];
  /** Related evidence IDs, if any. */
  evidenceIds: readonly string[];
  /** Related product ownerItemIds, if any. */
  ownerItemIds: readonly string[];
  /** Related product versionIds, if any. */
  versionIds: readonly (string | null)[];
}

/**
 * Result of the narrow evaluator.
 */
export interface InsufficientVerifiedResult {
  /** Neutral owner-facing copy — safe to display directly. */
  ownerCopy: {
    /** Summary sentence grouping gaps by category. */
    summary: string;
    /** Per-gap neutral messages (no identifiers). */
    items: readonly string[];
    /** Categories present (for UI grouping). */
    categories: readonly (keyof typeof GapCategoryLabel)[];
  };
  /** Internal diagnostics — for audit trail, debugging, logging. NEVER shown to owner. */
  internalDiagnostics: readonly InternalDiagnostic[];
  /** The formal outcomes array (all `insufficient_verified_information`). */
  outcomes: readonly InsufficientVerifiedInformationOutcome[];
}

/**
 * Check if a bundle is usable (published, not null/draft/withdrawn).
 */
function isBundleUsable(bundle: RoutineAuditInput['bundle']): boolean {
  return bundle !== null && bundle.status === 'published';
}

/**
 * Check if a product has an exact reviewed binding.
 * Matches by versionId AND kind (product/tool).
 */
function hasExactReviewedBinding(
  product: RoutineAuditInput['prepared']['products'][0] | RoutineAuditInput['prepared']['tools'][0],
  bundle: NonNullable<RoutineAuditInput['bundle']>,
  kind: 'product' | 'tool'
): { exact: boolean; versionId: string | null; capability: NonNullable<typeof bundle.capabilities>[number] | null } {
  if (product.identity !== 'exact' || product.versionId === null) {
    return { exact: false, versionId: product.versionId, capability: null };
  }
  const capability = bundle.capabilities.find(c => c.versionId === product.versionId && c.kind === kind);
  return { exact: true, versionId: product.versionId, capability: capability ?? null };
}

/**
 * Create an insufficient_verified_information outcome that satisfies the schema.
 * The schema requires ruleId or factPath in provenance, and non-empty missingFacts/blockedRuleIds.
 * Diagnostic outcomes have no reviewed rule provenance: ruleId is null,
 * factPath carries the diagnostic code as honest fact-path traceability.
 */
function makeInsufficientOutcome(
  code: string,
  ownerItemId: string | null,
  versionId: string | null,
  ruleIds: readonly string[] = []
): InsufficientVerifiedInformationOutcome {
  return InsufficientVerifiedInformationOutcomeSchema.parse({
    kind: 'insufficient_verified_information',
    ownerItemId,
    versionId,
    productName: null,
    provenance: {
      ruleId: null, // Diagnostic outcomes have no reviewed rule provenance
      ruleVersionId: null,
      factPath: code, // Diagnostic code as honest fact-path traceability
      ownerItemId: null,
      versionId: null,
    },
    missingFacts: [code],
    blockedRuleIds: ruleIds.length > 0 ? ruleIds : ['diagnostic'],
    reason: `Unverified: ${InsufficientVerifiedCopy[code as keyof typeof InsufficientVerifiedCopy] ?? InsufficientVerifiedCopy.UNKNOWN}`,
  });
}

/**
 * Build a minimal RecommendationContext from RoutineAuditInput for rule applicability evaluation.
 * Uses prepared products/tools as candidates (available when exact-bound with published capability).
 * Rules come from the bundle; goal/profile facts come from prepared input.
 */
function buildRecommendationContext(input: RoutineAuditInput): RecommendationContext {
  const { prepared, bundle } = input;
  return {
    requestId: 'audit-eval',
    asOf: bundle?.reviewedAt ?? '1970-01-01T00:00:00Z',
    goal: prepared.goal.id,
    profileFacts: { ...prepared.passport.facts },
    products: prepared.products.map(p => ({
      productId: p.ownerItemId,
      versionId: p.versionId ?? 'unknown',
      name: p.name,
      owned: true,
      available: p.identity === 'exact' && p.versionId !== null,
      verifiedCapabilities: [...p.verifiedCapabilities],
      unknownCapabilities: [],
    })),
    tools: prepared.tools.map(t => ({
      toolId: t.ownerItemId,
      versionId: t.versionId ?? 'unknown',
      name: t.name,
      available: t.identity === 'exact' && t.versionId !== null,
      verifiedCapabilities: [...t.verifiedCapabilities],
    })),
    historyFacts: {},
    environmentFacts: {},
    rules: bundle?.rules ? [...bundle.rules] : [],
  };
}

/**
 * Main evaluator — produces ONLY insufficient_verified_information outcomes.
 */
export function evaluateInsufficientVerified(input: RoutineAuditInput): InsufficientVerifiedResult {
  const { prepared, bundle } = input;
  const diagnostics: InternalDiagnostic[] = [];

  // Helper to add a diagnostic
  function addDiag(
    category: InternalDiagnostic['category'],
    code: string,
    detail: string,
    options: {
      ruleIds?: readonly string[];
      evidenceIds?: readonly string[];
      ownerItemIds?: readonly string[];
      versionIds?: readonly (string | null)[];
    } = {}
  ) {
    diagnostics.push({
      category,
      code,
      detail,
      ruleIds: options.ruleIds ?? [],
      evidenceIds: options.evidenceIds ?? [],
      ownerItemIds: options.ownerItemIds ?? [],
      versionIds: options.versionIds ?? [],
    });
  }

  // 1. Bundle-level checks
  if (bundle === null) {
    addDiag('bundle', 'BUNDLE_NULL', 'No reviewed bundle provided', {});
  } else if (bundle.status !== 'published') {
    addDiag('bundle', `BUNDLE_${bundle.status.toUpperCase()}`, `Bundle status is ${bundle.status}`, {});
  }

  // If bundle not usable, all products/tools are unverified
  const bundleUsable = isBundleUsable(bundle);

  // 2. Product checks (only if bundle usable)
  if (bundleUsable && bundle) {
    for (const product of prepared.products) {
      const binding = hasExactReviewedBinding(product, bundle, 'product');
      
      if (!binding.exact) {
        // Manual or null-version product
        addDiag('product', 'PRODUCT_MANUAL', `Product ${product.ownerItemId} has no exact reviewed binding`, {
          ownerItemIds: [product.ownerItemId],
          versionIds: [product.versionId],
        });
      } else if (binding.capability === null) {
        // Exact version but no capability entry in bundle
        addDiag('product', 'CAPABILITY_MISSING', `No capability entry for version ${binding.versionId}`, {
          ownerItemIds: [product.ownerItemId],
          versionIds: [binding.versionId],
        });
      } else if (binding.capability.status !== 'published') {
        // Capability exists but withdrawn
        addDiag('product', 'CAPABILITY_WITHDRAWN', `Capability for version ${binding.versionId} is ${binding.capability.status}`, {
          ownerItemIds: [product.ownerItemId],
          versionIds: [binding.versionId],
          evidenceIds: binding.capability.evidenceIds,
        });
      } else if (binding.capability.evidenceIds.length === 0) {
        // Capability published but no evidence
        addDiag('evidence', 'CAPABILITY_NO_EVIDENCE', `Capability for version ${binding.versionId} has no evidence`, {
          ownerItemIds: [product.ownerItemId],
          versionIds: [binding.versionId],
          evidenceIds: [],
        });
      }
    }

    // 3. Tool checks
    for (const tool of prepared.tools) {
      const binding = hasExactReviewedBinding(tool, bundle, 'tool');
      
      if (!binding.exact) {
        addDiag('tool', 'TOOL_MANUAL', `Tool ${tool.ownerItemId} has no exact reviewed binding`, {
          ownerItemIds: [tool.ownerItemId],
          versionIds: [tool.versionId],
        });
      } else if (binding.capability === null) {
        addDiag('tool', 'CAPABILITY_MISSING', `No capability entry for tool version ${binding.versionId}`, {
          ownerItemIds: [tool.ownerItemId],
          versionIds: [binding.versionId],
        });
      } else if (binding.capability.status !== 'published') {
        addDiag('tool', 'CAPABILITY_WITHDRAWN', `Tool capability for version ${binding.versionId} is ${binding.capability.status}`, {
          ownerItemIds: [tool.ownerItemId],
          versionIds: [binding.versionId],
          evidenceIds: binding.capability.evidenceIds,
        });
      } else if (binding.capability.evidenceIds.length === 0) {
        addDiag('evidence', 'CAPABILITY_NO_EVIDENCE', `Tool capability for version ${binding.versionId} has no evidence`, {
          ownerItemIds: [tool.ownerItemId],
          versionIds: [binding.versionId],
          evidenceIds: [],
        });
      }

      // Tool-specific: heat methods — only for heating tools
      const heatingCapabilities = new Set(['heated_air', 'direct_contact', 'hooded_heat', 'steam']);
      const isHeatingTool = binding.capability?.verifiedCapabilities?.some(c => heatingCapabilities.has(c)) ?? false;

      if (isHeatingTool) {
        if (tool.ownerFacts.heatMethods.state !== 'recorded' || tool.ownerFacts.heatMethods.methods.length === 0) {
          addDiag('tool', 'TOOL_HEAT_METHOD_MISSING', `Tool ${tool.ownerItemId} heat method not recorded`, {
            ownerItemIds: [tool.ownerItemId],
          });
        }

        // Tool-specific: temperature
        if (tool.ownerFacts.settings.state !== 'recorded' || tool.ownerFacts.settings.recordedTemperatures.length === 0) {
          addDiag('tool', 'TOOL_TEMPERATURE_MISSING', `Tool ${tool.ownerItemId} temperature not recorded`, {
            ownerItemIds: [tool.ownerItemId],
          });
        }
      }
    }

    // 4. Rule checks (only if bundle usable)
    // Check all rules referenced by products' capabilities
    const capabilityRuleIds = new Set<string>();
    for (const cap of bundle.capabilities) {
      if (cap.status === 'published') {
        // Find rules that reference ANY verified capability in this entry (regardless of rule status)
        for (const rule of bundle.rules) {
          for (const effect of rule.effects) {
            if (effect.kind === 'require_capability' && cap.verifiedCapabilities.includes(effect.capability)) {
              capabilityRuleIds.add(rule.ruleId);
            }
          }
        }
      }
    }

    // For each capability rule, verify rule version and evidence
    for (const ruleId of capabilityRuleIds) {
      const rule = bundle.rules.find(r => r.ruleId === ruleId);
      if (!rule) {
        addDiag('rule', 'RULE_MISSING', `Rule ${ruleId} referenced by capability not found in bundle`, {
          ruleIds: [ruleId],
        });
        continue;
      }
      if (rule.status !== 'published') {
        addDiag('rule', 'RULE_WITHDRAWN', `Rule ${ruleId} is ${rule.status}`, {
          ruleIds: [ruleId],
          evidenceIds: rule.evidenceIds,
        });
        continue;
      }
      // Evidence check
      if (rule.evidenceIds.length === 0) {
        addDiag('evidence', 'RULE_NO_EVIDENCE', `Rule ${ruleId} has no evidence`, {
          ruleIds: [ruleId],
          evidenceIds: [],
        });
      }
    }

    // 4b. Owned-capability check: verify each capability required by an
    // applicable published rule is actually held by an exact-bound owned product
    // AND verified in the published binding. Rule applicability is evaluated
    // using the existing rule machinery (evaluateRules).
    const context = buildRecommendationContext(input);
    const { applied, unknown: unknownRules } = evaluateRules(context);

    // Fail-closed: a published rule with a require_capability effect whose
    // condition cannot be determined must not be silently omitted. Emit a
    // diagnostic so the zero-gap message cannot appear. notApplicable rules
    // are intentionally excluded (they are genuinely inapplicable).
    for (const evalEntry of unknownRules) {
      const rule = bundle.rules.find(r => r.ruleId === evalEntry.ruleId && r.versionId === evalEntry.versionId);
      if (!rule || rule.status !== 'published') continue;
      const hasRequireCapability = rule.effects.some(effect => effect.kind === 'require_capability');
      if (!hasRequireCapability) continue;
      addDiag('rule', 'RULE_CONDITION_UNKNOWN', `Rule ${rule.ruleId} condition undeterminable; missing facts: ${evalEntry.missingFacts.join(', ')}`, {
        ruleIds: [rule.ruleId],
        evidenceIds: [...rule.evidenceIds],
      });
    }

    // Collect all capabilities required by applied rules (deduplicated)
    const requiredCapabilityRules = new Map<string, string[]>();
    for (const evalEntry of applied) {
      const rule = bundle.rules.find(r => r.ruleId === evalEntry.ruleId && r.versionId === evalEntry.versionId);
      if (!rule) continue;
      for (const effect of rule.effects) {
        if (effect.kind === 'require_capability') {
          const existing = requiredCapabilityRules.get(effect.capability) ?? [];
          if (!existing.includes(rule.ruleId)) {
            existing.push(rule.ruleId);
          }
          requiredCapabilityRules.set(effect.capability, existing);
        }
      }
    }

    // For each required capability, check if any exact-bound owned product with
    // published capability + evidence satisfies it (published binding must also verify it)
    for (const [requiredCap, ruleIds] of requiredCapabilityRules) {
      const satisfiedByOwnedProduct = prepared.products.some(product => {
        const binding = hasExactReviewedBinding(product, bundle, 'product');
        return binding.exact &&
          binding.capability !== null &&
          binding.capability.status === 'published' &&
          binding.capability.evidenceIds.length > 0 &&
          binding.capability.verifiedCapabilities.includes(requiredCap) &&
          product.verifiedCapabilities.includes(requiredCap);
      });
      if (!satisfiedByOwnedProduct) {
        addDiag('product', 'CAPABILITY_NOT_SATISFIED', `No owned product satisfies required capability '${requiredCap}'`, {
          ruleIds,
        });
      }
    }
  }

  // 5. Market data checks (for market-sensitive gaps) - INTERNAL ONLY
  if (bundle && bundle.marketData === undefined) {
    addDiag('market', 'MARKET_DATA_MISSING', 'Market data not available for market-sensitive comparison', {
      ruleIds: [],
      evidenceIds: [],
      ownerItemIds: [],
      versionIds: [],
    });
  }

  // 6. Build owner copy from diagnostics
  // Exclude internal-only diagnostics (MARKET_DATA_MISSING) from owner copy
  const ownerDiagnostics = diagnostics.filter(d => d.code !== 'MARKET_DATA_MISSING');
  const categoryArray = Array.from(new Set(
    ownerDiagnostics.map(d => d.category)
  )) as (keyof typeof GapCategoryLabel)[];

  const ownerCopy = {
    summary: categoryArray.length === 0 ? InsufficientVerifiedCopy.NO_GAPS : buildSummary(categoryArray),
    items: ownerDiagnostics.map(d => InsufficientVerifiedCopy[d.code as keyof typeof InsufficientVerifiedCopy] ?? InsufficientVerifiedCopy.UNKNOWN),
    categories: Array.from(new Set(ownerDiagnostics.map(d => d.category))) as (keyof typeof GapCategoryLabel)[],
  };

  // Build formal outcomes (all insufficient_verified_information)
  // If no diagnostics, return NO outcomes (empty array) — not an insufficient outcome
  const outcomesList = diagnostics.map(diag => 
    makeInsufficientOutcome(diag.code, diag.ownerItemIds[0] ?? null, diag.versionIds[0] ?? null, diag.ruleIds)
  );

  return {
    ownerCopy,
    internalDiagnostics: diagnostics,
    outcomes: outcomesList,
  };
}

/**
 * Re-export buildSummary for tests
 */
export { buildSummary } from './copy.ts';

/**
 * Re-export InsufficientVerifiedCopy for tests
 */
export { InsufficientVerifiedCopy, GapCategoryLabel } from './copy.ts';