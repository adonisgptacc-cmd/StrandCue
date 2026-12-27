import type { CapabilityReviewMatrix } from '../../../../packages/domain/src/index.ts';

/**
 * The claim-to-capability review matrix this build executes against.
 *
 * It mirrors `docs/product/evidence/basic-wash-v1/capability-review.json`
 * exactly and is updated with it. Two decisions are approved (the photographed
 * shampoo to `cleanse`, the conditioner to `condition`). The web-only shampoo
 * version stays a draft. An approval here publishes nothing on its own.
 *
 * As with the evidence registry, the artifact is handed on unvalidated and is
 * checked once inside the publication gate.
 */
export const CHECKED_IN_CAPABILITY_REVIEW: CapabilityReviewMatrix = {
  reviewId: 'basic-wash-v1-capability-review',
  version: '2',
  rows: [
    {
      kind: 'product',
      versionId: '96759932-6d87-56c2-8165-8f95260447f4',
      capability: 'cleanse',
      supportingEvidenceIds: [
        '1304be5a-122f-5032-b84d-b40451174344',
        '985e618b-9e69-5dbf-ab0e-238533dd9740',
      ],
      contradictedByEvidenceIds: [],
      decision: 'draft',
      rationale: 'Draft only: the manufacturer directions for this exact shampoo version say to squeeze, lather and rinse thoroughly, which describes a rinse-off cleansing use; nothing is decided until independent human review.',
      authoredBy: 'task-07-draft-research',
      reviewedBy: null,
      reviewedAt: null,
    },
    {
      kind: 'product',
      versionId: '6ae2cd7a-2d89-5d16-a07d-36ca44139c59',
      capability: 'condition',
      supportingEvidenceIds: [
        'bw-label-conditioner-c239429',
      ],
      contradictedByEvidenceIds: [],
      decision: 'approved',
      rationale: 'the product is sold as a conditioner and the label says to rinse it out.',
      authoredBy: 'Lynnette Adonis',
      reviewedBy: 'Marion Adonis',
      reviewedAt: '2026-12-26T12:12:00+02:00',
    },
    {
      kind: 'product',
      versionId: '40a9cc3e-0d0d-4a53-9a53-0c2f0c240533',
      capability: 'cleanse',
      supportingEvidenceIds: [
        'bw-label-shampoo-c240533',
      ],
      contradictedByEvidenceIds: [],
      decision: 'approved',
      rationale: 'the label says to lather and rinse, and the product is sold as a shampoo.',
      authoredBy: 'Lynnette Adonis',
      reviewedBy: 'Marion Adonis',
      reviewedAt: '2026-12-26T12:12:00+02:00',
    },
  ],
};
