/**
 * Test-only synthetic exact shampoo and conditioner versions for the
 * basic-wash journey integration test.
 *
 * Every version id below is synthetic and labelled as a fixture: they stand
 * in for catalogue rows that do not exist in this repository. Nothing here is
 * production content, and nothing here may move into a production file.
 * Production remains fail-closed with zero approved mappings until a human
 * approval gate records real ones.
 *
 * The route is the existing typed DSL only: `cleanse` (shampoo) is required,
 * `condition` (conditioner) is required, and `cleanse` is ordered before
 * `condition`. No tool is required.
 */

export const SHAMPOO_VERSION_ID = '66666666-6666-4666-8666-666666666666';
export const CONDITIONER_VERSION_ID = '77777777-7777-4777-8777-777777777777';

export const SHAMPOO_OWNER_ITEM_ID = 'journey-owner-shampoo-1';
export const CONDITIONER_OWNER_ITEM_ID = 'journey-owner-conditioner-1';
export const WRONG_VERSION_ID = '88888888-8888-4888-8888-888888888888';

const REVIEWED_AT = '2026-10-01T00:00:00.000Z';

export const SHAMPOO_EVIDENCE_ID = 'journey-evidence-shampoo-cleanse';
export const CONDITIONER_EVIDENCE_ID = 'journey-evidence-conditioner-condition';
export const ORDER_EVIDENCE_ID = 'journey-evidence-basic-wash-order';

export const JOURNEY_REGISTRY_ID = 'journey-basic-wash-evidence-registry';
export const JOURNEY_REVIEW_ID = 'journey-basic-wash-capability-review';
export const JOURNEY_BUNDLE_ID = 'journey-basic-wash-bundle';

/** One reviewed evidence record about one exact journey version. */
export function journeyEvidenceRecord(overrides: Record<string, unknown> = {}) {
  return {
    evidenceId: SHAMPOO_EVIDENCE_ID,
    sourceType: 'independent_testing',
    trustTier: 'T3',
    title: 'Synthetic independent test report recorded for this journey only',
    sourceUrl: 'https://strandcue.invalid/fixtures/journey-basic-wash-shampoo',
    archivedUrl: null,
    publisher: 'Synthetic journey publisher',
    market: 'ZA',
    versionIds: [SHAMPOO_VERSION_ID],
    claim: 'Synthetic journey claim about this exact shampoo version.',
    limitations: 'Synthetic journey limitations; establishes nothing outside this test.',
    checkedAt: REVIEWED_AT,
    authoredBy: 'I. Journey-Evidence-Author',
    reviewedAt: REVIEWED_AT,
    reviewedBy: 'I. Journey-Evidence-Reviewer',
    status: 'reviewed',
    ...overrides,
  } as const;
}

export function journeyEvidenceRegistry(overrides: Record<string, unknown> = {}) {
  return {
    registryId: JOURNEY_REGISTRY_ID,
    version: '1',
    records: [
      journeyEvidenceRecord(),
      journeyEvidenceRecord({
        evidenceId: CONDITIONER_EVIDENCE_ID,
        title: 'Synthetic independent test report for the journey conditioner version',
        sourceUrl: 'https://strandcue.invalid/fixtures/journey-basic-wash-conditioner',
        versionIds: [CONDITIONER_VERSION_ID],
      }),
      journeyEvidenceRecord({
        evidenceId: ORDER_EVIDENCE_ID,
        title: 'Synthetic guidance source recorded for this journey only',
        sourceUrl: 'https://strandcue.invalid/fixtures/journey-basic-wash-order',
        // A washing-order claim is not a claim about one catalogue version.
        versionIds: [],
        claim: 'Synthetic journey claim about the order of a wash.',
      }),
    ],
    ...overrides,
  } as const;
}

export function journeyReviewRow(overrides: Record<string, unknown> = {}) {
  return {
    kind: 'product' as const,
    versionId: SHAMPOO_VERSION_ID,
    capability: 'cleanse' as const,
    supportingEvidenceIds: [SHAMPOO_EVIDENCE_ID],
    contradictedByEvidenceIds: [],
    decision: 'approved' as const,
    rationale: 'Synthetic journey rationale recorded for this decision.',
    authoredBy: 'I. Journey-Row-Author',
    reviewedBy: 'I. Journey-Row-Reviewer',
    reviewedAt: REVIEWED_AT,
    ...overrides,
  } as const;
}

export function journeyCapabilityReview(overrides: Record<string, unknown> = {}) {
  return {
    reviewId: JOURNEY_REVIEW_ID,
    version: '1',
    rows: [
      journeyReviewRow(),
      journeyReviewRow({
        versionId: CONDITIONER_VERSION_ID,
        capability: 'condition',
        supportingEvidenceIds: [CONDITIONER_EVIDENCE_ID],
      }),
    ],
    ...overrides,
  } as const;
}

/** The journey basic_wash rule, written in the existing typed DSL only. */
export const JOURNEY_BASIC_WASH_RULE = {
  ruleId: 'journey-basic-wash-cleanse-condition',
  versionId: '1',
  status: 'published' as const,
  strength: 'hard' as const,
  condition: { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' },
  effects: [
    { kind: 'require_capability', capability: 'cleanse' },
    { kind: 'require_capability', capability: 'condition' },
    { kind: 'order_before', before: 'cleanse', after: 'condition' },
  ],
  reason: 'A basic wash cleanses first and then conditions; no tool is required.',
  evidenceIds: [ORDER_EVIDENCE_ID],
} as const;

/** A version `2` published bundle for the journey test only. */
export function journeyPublishedBundle(overrides: Record<string, unknown> = {}) {
  return {
    bundleId: JOURNEY_BUNDLE_ID,
    version: '2' as const,
    status: 'published' as const,
    reviewedAt: REVIEWED_AT,
    reviewedBy: 'I. Journey-Bundle-Reviewer',
    authoredBy: 'I. Journey-Bundle-Author',
    evidenceRegistryId: JOURNEY_REGISTRY_ID,
    evidenceRegistryVersion: '1',
    goals: [{ id: 'basic_wash', label: 'Basic wash', requiredProfileFacts: ['pattern'] }],
    capabilities: [
      {
        kind: 'product' as const,
        versionId: SHAMPOO_VERSION_ID,
        displayName: 'Synthetic journey shampoo',
        verifiedCapabilities: ['cleanse'],
        evidenceIds: [SHAMPOO_EVIDENCE_ID],
        status: 'published' as const,
        reviewedAt: REVIEWED_AT,
        reviewedBy: 'I. Journey-Entry-Reviewer',
        authoredBy: 'I. Journey-Entry-Author',
      },
      {
        kind: 'product' as const,
        versionId: CONDITIONER_VERSION_ID,
        displayName: 'Synthetic journey conditioner',
        verifiedCapabilities: ['condition'],
        evidenceIds: [CONDITIONER_EVIDENCE_ID],
        status: 'published' as const,
        reviewedAt: REVIEWED_AT,
        reviewedBy: 'I. Journey-Entry-Reviewer-2',
        authoredBy: 'I. Journey-Entry-Author-2',
      },
    ],
    rules: [JOURNEY_BASIC_WASH_RULE],
    ...overrides,
  } as const;
}

/** Same exact-version inputs as `journeyPublishedBundle`, only the status is draft.
 * Test content stays out of the production bundle. */
export function journeyDraftBundle(overrides: Record<string, unknown> = {}) {
  return {
    ...journeyPublishedBundle(),
    status: 'draft' as const,
    ...overrides,
  } as const;
}

export function journeySnapshot(overrides: Record<string, unknown> = {}) {
  return {
    ownerId: 'journey-owner-1',
    asOf: '2026-10-11T09:00:00.000Z',
    loadedAt: '2026-10-11T09:00:05.000Z',
    passportFacts: {},
    services: [],
    activities: [],
    products: [
      {
        ownerItemId: SHAMPOO_OWNER_ITEM_ID,
        versionId: SHAMPOO_VERSION_ID,
        name: 'Journey shampoo',
        availability: 'available' as const,
        revision: 3,
      },
      {
        ownerItemId: CONDITIONER_OWNER_ITEM_ID,
        versionId: CONDITIONER_VERSION_ID,
        name: 'Journey conditioner',
        availability: 'available' as const,
        revision: 3,
      },
    ],
    tools: [],
    completeness: {
      passport: 'complete' as const,
      services: 'complete' as const,
      activities: 'complete' as const,
      products: 'complete' as const,
      tools: 'complete' as const,
    },
    ...overrides,
  } as const;
}
