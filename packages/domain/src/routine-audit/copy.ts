/**
 * Neutral owner-facing copy for Routine Audit.
 * 
 * These messages contain NO product names, rule IDs, evidence IDs, version IDs,
 * validator strings, or any internal diagnostic identifiers.
 * They are category-level, neutral, and actionable only in the sense of
 * directing the owner to the relevant section of the app (My Hair, My Shelf, My Tools).
 * 
 * Internal diagnostics (rule IDs, evidence IDs, versions, bundle status) are
 * handled separately and NEVER appear in these strings.
 */

export const InsufficientVerifiedCopy = {
  /** No reviewed bundle available at all. */
  BUNDLE_NULL: 'No reviewed content is available.',

  /** Bundle exists but is not published. */
  BUNDLE_DRAFT: 'Reviewed content is not yet published.',
  BUNDLE_WITHDRAWN: 'Reviewed content has been withdrawn.',

  /** Product identity is manual or version is null. */
  PRODUCT_MANUAL: 'Product version cannot be verified.',

  /** Capability exists in bundle but no evidence supports it. */
  CAPABILITY_NO_EVIDENCE: 'Missing evidence for capability.',

  /** No owned product satisfies a capability required by a reviewed rule. */
  CAPABILITY_NOT_SATISFIED: 'No owned product satisfies a required capability.',

  /** Product version exists but capability entry missing from bundle. */
  CAPABILITY_MISSING: 'Missing verified capability.',

  /** Capability exists but was withdrawn. */
  CAPABILITY_WITHDRAWN: 'Verified capability has been withdrawn.',

  /** Product version in owner record doesn't match bundle. */
  VERSION_MISMATCH: 'Product version mismatch.',

  /** Rule version cited doesn't match published bundle. */
  RULE_VERSION_MISMATCH: 'Rule version mismatch.',

  /** Referenced rule not found in bundle. */
  RULE_MISSING: 'Referenced rule not found in reviewed content.',

  /** Rule exists but was withdrawn. */
  RULE_WITHDRAWN: 'Referenced rule has been withdrawn.',

  /** A published rule's condition could not be determined from available facts. */
  RULE_CONDITION_UNKNOWN: 'A reviewed rule could not be evaluated.',

  /** Market data required but not available. */
  MARKET_DATA_MISSING: 'Market data unavailable for comparison.',

  /** Tool heat method not recorded. */
  TOOL_HEAT_METHOD_MISSING: 'Tool heat method unverified.',

  /** Tool temperature not recorded. */
  TOOL_TEMPERATURE_MISSING: 'Tool temperature unverified.',

  /** Reserved: owner isolation is enforced by the trusted input boundary; not emitted in this slice. */
  OWNER_SWITCH: 'No reviewed content available for this account.',

  /** Generic fallback. */
  UNKNOWN: 'Unable to verify this item with current reviewed content.',

  /** No gaps found — no verification gaps identified. */
  NO_GAPS: 'No verification gaps identified.',
} as const;

/**
 * Category labels for grouping gaps in owner copy.
 * Used to group multiple similar gaps under one heading.
 */
export const GapCategoryLabel = {
  bundle: 'Reviewed content',
  product: 'Product verification',
  tool: 'Tool verification',
  rule: 'Rule binding',
  market: 'Market data',
  evidence: 'Evidence',
} as const;

/**
 * Build a neutral summary message from gap categories.
 * Input: array of gap categories present.
 * Output: single neutral sentence.
 */
export function buildSummary(categories: readonly (keyof typeof GapCategoryLabel)[]): string {
  if (categories.length === 0) {
    return InsufficientVerifiedCopy.NO_GAPS;
  }
  if (categories.length === 1) {
    return `Some items need attention in ${GapCategoryLabel[categories[0]]}.`;
  }
  const labels = categories.map(c => GapCategoryLabel[c]);
  const last = labels.pop()!;
  return `Some items need attention in ${labels.join(', ')} and ${last}.`;
}

/**
 * Build neutral item-level message for a specific gap.
 * Never includes product names, rule IDs, evidence IDs, or versions.
 */
export function buildItemMessage(kind: keyof typeof InsufficientVerifiedCopy): string {
  return InsufficientVerifiedCopy[kind];
}