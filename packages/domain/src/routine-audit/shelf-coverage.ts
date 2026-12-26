/**
 * Shared, pure Shelf-coverage facts for the `missing_category` gate.
 *
 * Coverage is decided only from exact reviewed bindings in the published
 * bundle and the owner's prepared shelf records. Nothing is inferred from a
 * product name, barcode text, ingredient list or marketing copy.
 */
import type { RoutineAuditInput } from './types.ts';

export type OwnerProduct = RoutineAuditInput['prepared']['products'][number];
export type PublishedBundle = NonNullable<RoutineAuditInput['bundle']>;

function bindingFor(product: OwnerProduct, bundle: PublishedBundle) {
  if (product.versionId === null) return undefined;
  return bundle.capabilities.find(entry =>
    entry.kind === 'product' && entry.versionId === product.versionId);
}

/**
 * True only when a product's capability is determined by an exact reviewed
 * version with a published binding that carries evidence. Manual, unverified,
 * stale and capability-less products remain possible cover and are therefore
 * reported as undetermined, never as "does not cover".
 */
export function isDeterminateOwnerProduct(product: OwnerProduct, bundle: PublishedBundle): boolean {
  if (product.identity !== 'exact' || product.versionId === null) return false;
  if (product.review !== 'reviewed' || product.satisfiesExactCapability !== true) return false;
  if (product.verifiedCapabilities.length === 0) return false;
  const binding = bindingFor(product, bundle);
  if (binding === undefined || binding.status !== 'published' || binding.evidenceIds.length === 0) return false;
  if (binding.verifiedCapabilities.length === 0) return false;
  // Any disagreement between the prepared record and the published binding —
  // in either direction — leaves coverage undetermined. A capability the
  // binding verifies but the prepared record omits is not proof of absence.
  return product.verifiedCapabilities.every(capability => binding.verifiedCapabilities.includes(capability))
    && binding.verifiedCapabilities.every(capability => product.verifiedCapabilities.includes(capability));
}

/**
 * A complete, owner-scoped Shelf read: the source is complete, every record
 * has a unique non-empty owner id, and every capability is determinate.
 * Absence cannot be claimed unless all three hold.
 */
export function isCompleteOwnerShelf(input: RoutineAuditInput, bundle: PublishedBundle): boolean {
  if (input.prepared.completeness.products !== 'complete') return false;
  const ids = input.prepared.products.map(product => product.ownerItemId);
  if (ids.some(id => typeof id !== 'string' || id.trim().length === 0)) return false;
  if (new Set(ids).size !== ids.length) return false;
  return input.prepared.products.every(product => isDeterminateOwnerProduct(product, bundle));
}

export function coversCategory(product: OwnerProduct, category: string, bundle: PublishedBundle): boolean {
  if (!isDeterminateOwnerProduct(product, bundle)) return false;
  if (!product.verifiedCapabilities.includes(category)) return false;
  const binding = bindingFor(product, bundle);
  return binding !== undefined && binding.verifiedCapabilities.includes(category);
}

/**
 * True only when the prepared record and the published binding agree about
 * this category. A disagreement leaves coverage undetermined, so absence
 * cannot be asserted for that category.
 */
export function isCategoryCoverageDetermined(
  product: OwnerProduct,
  category: string,
  bundle: PublishedBundle,
): boolean {
  if (!isDeterminateOwnerProduct(product, bundle)) return false;
  const binding = bindingFor(product, bundle);
  if (binding === undefined) return false;
  return product.verifiedCapabilities.includes(category)
    === binding.verifiedCapabilities.includes(category);
}
