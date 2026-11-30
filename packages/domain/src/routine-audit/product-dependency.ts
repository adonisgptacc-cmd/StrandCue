/**
 * Trusted product dependency binding — pure, deterministic, owner-scoped.
 *
 * Binds a published rule's declared dependency (dependent product version +
 * required companion capability) to exact owned Shelf items from a trusted
 * prepared input. No missing_prerequisite emitter, no owner-facing copy, no
 * persistence, no Today/Edge wiring.
 *
 * Version-scoped only: the rule identifies a reviewed dependent product
 * version and a companion capability. Ownership is established by the trusted
 * owner-scoped `PreparedGuidanceInput` — there is no bare ownerId parameter
 * alongside unscoped items.
 *
 * Fail-closed: ambiguous matches (multiple owned copies of one version),
 * manual/null versions, withdrawn bindings, missing evidence, and
 * unrecognized companion capabilities all produce no binding. Rule condition
 * applicability is deliberately not checked here — that gate is deferred.
 */
import type { PreparedOwnerItem, PreparedProductDependency, ReviewedGuidanceBundle } from '../guidance/types.ts';
import { isGuidanceCapability } from '../guidance/capability-vocabulary.ts';

/**
 * Bind each published rule's declared dependencies to exact owned Shelf items.
 * Returns one binding per matching owned product. Deterministic ordering.
 *
 * `products` is the owner-scoped prepared Shelf products array. Ownership is
 * established by this trusted input alone — there is no bare ownerId
 * parameter alongside unscoped items.
 */
export function bindProductDependencies(
  bundle: ReviewedGuidanceBundle | null,
  products: readonly PreparedOwnerItem[],
): PreparedProductDependency[] {
  if (bundle === null || bundle.status !== 'published') return [];

  const bindings: PreparedProductDependency[] = [];

  for (const rule of bundle.rules) {
    if (rule.status !== 'published') continue;
    const deps = rule.dependencies;
    if (!deps || deps.length === 0) continue;

    for (const dep of deps) {
      // Companion capability must be in the closed guidance vocabulary.
      if (!isGuidanceCapability(dep.companionCapability)) continue;

      // Find owned shelf items matching the dependent product version.
      const matches = products.filter(
        product => product.versionId === dep.dependentProductVersionId,
      );

      // Ambiguous (two owned copies of one version) or no match → fail closed.
      if (matches.length !== 1) continue;

      const product = matches[0];

      // Manual or null-version products cannot be bound.
      if (product.identity !== 'exact' || product.versionId === null) continue;

      // Review status and exact capability satisfaction required.
      if (product.review !== 'reviewed' || product.satisfiesExactCapability !== true) continue;

      // Binding must be published with evidence. The companion capability
      // check is done by the caller (e.g. missing_prerequisite verifies that
      // no owned product covers the companion capability).
      const binding = bundle.capabilities.find(
        entry => entry.kind === 'product' && entry.versionId === product.versionId,
      );
      if (!binding || binding.status !== 'published' || binding.evidenceIds.length === 0) continue;

      bindings.push({
        dependentOwnerItemId: product.ownerItemId,
        dependentVersionId: product.versionId,
        companionCapability: dep.companionCapability,
        requiringRuleId: rule.ruleId,
        requiringRuleVersionId: rule.versionId,
        evidenceIds: Array.from(new Set([...rule.evidenceIds, ...binding.evidenceIds])).sort(),
      });
    }
  }

  return bindings.sort((left, right) =>
    left.dependentOwnerItemId.localeCompare(right.dependentOwnerItemId)
    || left.requiringRuleId.localeCompare(right.requiringRuleId)
    || left.companionCapability.localeCompare(right.companionCapability),
  );
}
