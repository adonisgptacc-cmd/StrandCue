/**
 * Trusted dependency binding application — pure, deterministic, owner-scoped.
 *
 * Re-derives `bindProductDependencies` from the trusted owner-scoped prepared
 * input (never trusting a caller-supplied `productDependencies` array), then
 * evaluates each bound rule's applicability with the existing rule evaluator.
 * Only applicable, published, evidence-backed bindings are carried into the
 * derived Routine Audit input. Unknown, conflicting, advisory or inapplicable
 * rules are recorded as internal fail-closed diagnostics and never become a
 * prerequisite claim.
 *
 * Keeps binding data separate from protocol generation: nothing here touches
 * the guidance decision, input fingerprint, trusted receipt, Start eligibility,
 * persistence or existing Today copy. No missing_prerequisite emitter, no
 * owner-facing copy, no persistence, no Today/Edge wiring.
 */
import { collectEffects } from '../recommendations/apply-effects.ts';
import { evaluateRules } from '../recommendations/evaluate-rules.ts';
import { bindProductDependencies } from './product-dependency.ts';
import { buildRecommendationContext } from './audit-context.ts';
import type { RoutineAuditInput } from './types.ts';
import type { InternalDiagnostic } from './evaluate.ts';
import type { PreparedProductDependency } from '../guidance/types.ts';

export interface DependencyBindingResult {
  /** Input with re-derived, applicability-filtered productDependencies. */
  input: RoutineAuditInput;
  /** Applicable, published, evidence-backed bindings carried into the input. */
  bindings: PreparedProductDependency[];
  /** Internal fail-closed diagnostics for rejected bindings (never owner-facing). */
  diagnostics: readonly InternalDiagnostic[];
}

const RULE_CONDITION_UNKNOWN = 'RULE_CONDITION_UNKNOWN';
const RULE_NOT_APPLIED = 'RULE_DEPENDENCY_NOT_APPLIED';
const RULE_ADVISORY = 'RULE_DEPENDENCY_ADVISORY';
const RULE_CONFLICT = 'RULE_DEPENDENCY_CONFLICT';
const RULE_AMBIGUOUS = 'RULE_DEPENDENCY_AMBIGUOUS';

export function evaluateDependencyBindings(input: RoutineAuditInput): DependencyBindingResult {
  const { prepared, bundle } = input;

  // Re-derive bindings from the trusted owner-scoped prepared input. The
  // caller-supplied productDependencies array is intentionally ignored — it
  // must not be trusted without re-derivation against the Shelf and bundle.
  const bindings = bindProductDependencies(bundle, prepared.products);

  // Evaluate rule applicability with the existing rule evaluator.
  const context = buildRecommendationContext(input);
  const evaluation = evaluateRules(context);
  const unknownKeys = new Set(evaluation.unknown.map(e => `${e.ruleId}@${e.versionId}`));
  const notApplicableKeys = new Set(evaluation.notApplicable.map(e => `${e.ruleId}@${e.versionId}`));

  // Conflict detection for fail-closed handling of conflicting rules.
  const conflicts = collectEffects(evaluation, bundle?.rules ?? []).conflicts;
  const conflictRuleIds = new Set(conflicts.flatMap(c => c.ruleRefs.map(r => r.split('@')[0])));

  // Detect ambiguity: multiple owned copies of a version that has a declared
  // dependency. bindProductDependencies already fails closed (returns no
  // binding), but we record the diagnostic so the ambiguity is visible.
  const ambiguousVersions = new Set<string>();
  for (const product of prepared.products) {
    if (!product.versionId) continue;
    const sameVersionCount = prepared.products.filter(p => p.versionId === product.versionId).length;
    if (sameVersionCount > 1) {
      const hasDependency = bundle?.rules.some(r =>
        (r.dependencies ?? []).some(d => d.dependentProductVersionId === product.versionId),
      );
      if (hasDependency) ambiguousVersions.add(product.versionId);
    }
  }

  const diagnostics: InternalDiagnostic[] = [];
  const applicable: PreparedProductDependency[] = [];

  for (const binding of bindings) {
    const ruleKey = `${binding.requiringRuleId}@${binding.requiringRuleVersionId}`;
    const rule = bundle?.rules.find(
      r => r.ruleId === binding.requiringRuleId && r.versionId === binding.requiringRuleVersionId,
    );

    // Rule must exist and be published.
    if (!rule || rule.status !== 'published') {
      diagnostics.push({
        category: 'rule',
        code: 'RULE_DEPENDENCY_NOT_PUBLISHED',
        detail: `Dependency rule ${binding.requiringRuleId} is not published`,
        ruleIds: [binding.requiringRuleId],
        evidenceIds: [],
        ownerItemIds: [binding.dependentOwnerItemId],
        versionIds: [binding.dependentVersionId],
      });
      continue;
    }

    // Advisory rules must not become prerequisite claims.
    if (rule.strength !== 'hard') {
      diagnostics.push({
        category: 'rule',
        code: RULE_ADVISORY,
        detail: `Dependency rule ${rule.ruleId} is advisory, not hard`,
        ruleIds: [rule.ruleId],
        evidenceIds: rule.evidenceIds,
        ownerItemIds: [binding.dependentOwnerItemId],
        versionIds: [binding.dependentVersionId],
      });
      continue;
    }

    // Rule must carry evidence.
    if (rule.evidenceIds.length === 0) {
      diagnostics.push({
        category: 'evidence',
        code: 'RULE_DEPENDENCY_NO_EVIDENCE',
        detail: `Dependency rule ${rule.ruleId} has no evidence`,
        ruleIds: [rule.ruleId],
        evidenceIds: [],
        ownerItemIds: [binding.dependentOwnerItemId],
        versionIds: [binding.dependentVersionId],
      });
      continue;
    }

    // Rule condition must be applied (not unknown / inapplicable).
    if (unknownKeys.has(ruleKey)) {
      diagnostics.push({
        category: 'rule',
        code: RULE_CONDITION_UNKNOWN,
        detail: `Dependency rule ${rule.ruleId} condition is undeterminable`,
        ruleIds: [rule.ruleId],
        evidenceIds: rule.evidenceIds,
        ownerItemIds: [binding.dependentOwnerItemId],
        versionIds: [binding.dependentVersionId],
      });
      continue;
    }
    if (notApplicableKeys.has(ruleKey)) {
      diagnostics.push({
        category: 'rule',
        code: RULE_NOT_APPLIED,
        detail: `Dependency rule ${rule.ruleId} condition is not applicable`,
        ruleIds: [rule.ruleId],
        evidenceIds: rule.evidenceIds,
        ownerItemIds: [binding.dependentOwnerItemId],
        versionIds: [binding.dependentVersionId],
      });
      continue;
    }

    // Rule must not be involved in a conflict.
    if (conflictRuleIds.has(rule.ruleId)) {
      diagnostics.push({
        category: 'rule',
        code: RULE_CONFLICT,
        detail: `Dependency rule ${rule.ruleId} is involved in a rule conflict`,
        ruleIds: [rule.ruleId],
        evidenceIds: rule.evidenceIds,
        ownerItemIds: [binding.dependentOwnerItemId],
        versionIds: [binding.dependentVersionId],
      });
      continue;
    }

    applicable.push(binding);
  }

  // Record ambiguity diagnostics for versions with multiple owned copies that
  // have a declared dependency (bindProductDependencies already returns no
  // binding, but the ambiguity itself is visible here).
  for (const versionId of ambiguousVersions) {
    const ruleIds = bundle?.rules
      .filter(r => (r.dependencies ?? []).some(d => d.dependentProductVersionId === versionId))
      .map(r => r.ruleId) ?? [];
    diagnostics.push({
      category: 'rule',
      code: RULE_AMBIGUOUS,
      detail: `Multiple owned copies of version ${versionId}; dependency ambiguous`,
      ruleIds,
      evidenceIds: [],
      ownerItemIds: prepared.products.filter(p => p.versionId === versionId).map(p => p.ownerItemId),
      versionIds: [versionId],
    });
  }

  // Carry only applicable bindings into the derived Routine Audit input.
  const derivedInput: RoutineAuditInput = {
    ...input,
    prepared: {
      ...prepared,
      productDependencies: applicable,
    },
  };

  return {
    input: derivedInput,
    bindings: applicable,
    diagnostics,
  };
}
