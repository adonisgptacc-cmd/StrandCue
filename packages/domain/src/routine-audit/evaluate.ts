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
  KeepOutcome,
  RoutineAuditOutcome,
} from './types.ts';
import {
  InsufficientVerifiedInformationOutcomeSchema,
  KeepOutcomeSchema,
  validateAuditResult,
} from './types.ts';
import {
  InsufficientVerifiedCopy,
  buildSummary,
  GapCategoryLabel,
} from './copy.ts';
import { evaluateRules } from '../recommendations/evaluate-rules.ts';
import type { RecommendationContext } from '../recommendations/types.ts';
import { conditionMentionsGoal } from './goal-relevance.ts';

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
function buildRecommendationContext(input: RoutineAuditInput, goalOverride?: string): RecommendationContext {
  const { prepared, bundle } = input;
  return {
    requestId: 'audit-eval',
    asOf: bundle?.reviewedAt ?? '1970-01-01T00:00:00Z',
    goal: prepared.goal.id,
    // The trusted prepared goal is authoritative. Without this override a
    // passport fact named `goal` could shadow it inside the rule engine.
    profileFacts: {
      ...prepared.passport.facts,
      ...(goalOverride === undefined ? {} : { goal: goalOverride }),
    },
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
 * Pure `keep` evaluator. Emits an outcome only when every gate holds:
 * published bundle, an applied and published goal-specific rule with a
 * `require_capability` effect and evidence, an exact-version owned product
 * whose prepared capabilities and exact published binding both verify that
 * capability with evidence. Every other path fails closed with no `keep`.
 *
 * The decision never depends on the product's name, barcode text, ingredients
 * or marketing copy. The owner-recorded name is copied only as a label.
 */
export function evaluateKeep(input: RoutineAuditInput): readonly KeepOutcome[] {
  const { prepared, bundle } = input;
  if (bundle === null || bundle.status !== 'published') return [];

  // Force the trusted prepared goal so rule applicability and goal relevance
  // agree, even if a passport fact named `goal` would otherwise shadow it.
  const context = buildRecommendationContext(input, prepared.goal.id);
  const { applied } = evaluateRules(context);
  const keeps: KeepOutcome[] = [];
  const seen = new Set<string>();

  for (const evaluation of applied) {
    const rule = bundle.rules.find(
      entry => entry.ruleId === evaluation.ruleId && entry.versionId === evaluation.versionId,
    );
    if (rule === undefined || rule.status !== 'published') continue;
    if (!conditionMentionsGoal(rule.condition, prepared.goal.id)) continue;
    if (rule.evidenceIds.length === 0) continue;

    for (const effect of rule.effects) {
      if (effect.kind !== 'require_capability') continue;
      const requiredCapability = effect.capability;

      for (const product of prepared.products) {
        if (product.identity !== 'exact' || product.versionId === null) continue;
        if (product.review !== 'reviewed' || product.satisfiesExactCapability !== true) continue;
        if (!product.verifiedCapabilities.includes(requiredCapability)) continue;

        const binding = hasExactReviewedBinding(product, bundle, 'product');
        if (!binding.exact || binding.capability === null) continue;
        if (binding.capability.status !== 'published') continue;
        if (binding.capability.evidenceIds.length === 0) continue;
        if (!binding.capability.verifiedCapabilities.includes(requiredCapability)) continue;

        // One keep per (owner item, capability). evaluateRules already orders
        // applied rules by ruleId/version, so duplicates resolve deterministically.
        const key = `${product.ownerItemId}\u0000${requiredCapability}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const evidenceIds = Array.from(new Set([
          ...rule.evidenceIds,
          ...binding.capability.evidenceIds,
        ])).sort();

        keeps.push(KeepOutcomeSchema.parse({
          kind: 'keep',
          ownerItemId: product.ownerItemId,
          versionId: product.versionId,
          productName: product.name,
          capability: requiredCapability,
          goalId: prepared.goal.id,
          provenance: {
            ruleId: rule.ruleId,
            ruleVersionId: rule.versionId,
            factPath: 'goal',
            ownerItemId: product.ownerItemId,
            versionId: product.versionId,
            evidenceIds,
          },
          reason: `Reviewed guidance requires ${requiredCapability} for ${prepared.goal.label}; this exact product version verifies it.`,
        }));
      }
    }
  }

  return keeps.sort((left, right) =>
    left.ownerItemId.localeCompare(right.ownerItemId)
    || (left.versionId ?? '').localeCompare(right.versionId ?? '')
    || JSON.stringify(left.provenance).localeCompare(JSON.stringify(right.provenance)),
  );
}

export interface RoutineAuditEvaluationResult {
  /** Neutral owner copy from the unchanged gap evaluator. */
  ownerCopy: InsufficientVerifiedResult['ownerCopy'];
  /** Internal diagnostics from the unchanged gap evaluator. */
  internalDiagnostics: readonly InternalDiagnostic[];
  /** All outcomes after the fail-closed validation boundary. */
  outcomes: readonly RoutineAuditOutcome[];
}

/**
 * Composes the unchanged insufficient-only evaluator with the narrow `keep`
 * slice. Every emitted outcome passes through `validateAuditResult`; any that
 * cannot be substantiated is downgraded to insufficient_verified_information.
 * No UI, server or persistence behavior is changed by this function.
 */
export function evaluateRoutineAudit(input: RoutineAuditInput): RoutineAuditEvaluationResult {
  const gaps = evaluateInsufficientVerified(input);
  const keeps = evaluateKeep(input);
  const validation = validateAuditResult([...keeps, ...gaps.outcomes], input);
  return {
    ownerCopy: gaps.ownerCopy,
    internalDiagnostics: gaps.internalDiagnostics,
    outcomes: [...validation.validatedOutcomes, ...validation.downgradedOutcomes],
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