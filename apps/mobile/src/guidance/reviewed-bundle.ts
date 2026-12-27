import { ReviewedGuidanceBundleSchema } from '../../../../packages/domain/src/index.ts';
import type { ReviewedGuidanceBundle } from '../../../../packages/domain/src/index.ts';

/**
 * The production reviewed-content registry.
 *
 * Version `2`, the reviewed-content contract. It publishes one wash pair and
 * one rule, from the records Lynnette Adonis (author) and Marion Adonis
 * (independent reviewer) signed on 26 December 2026:
 * `docs/product/research/review-packs/2026-12-26-basic-wash/`.
 *
 * Published content is immutable. Withdraw or supersede it under
 * `docs/runbooks/guidance-content-publication.md`; never edit it in place.
 */
export const CURRENT_REVIEWED_BUNDLE: ReviewedGuidanceBundle = ReviewedGuidanceBundleSchema.parse({
  bundleId: 'today-core-guidance',
  version: '2',
  status: 'published',
  reviewedAt: '2026-12-26T10:13:00.000Z',
  reviewedBy: 'Marion Adonis',
  authoredBy: 'Lynnette Adonis',
  evidenceRegistryId: 'basic-wash-evidence',
  evidenceRegistryVersion: '2',
  goals: [
    {
      id: 'basic_wash',
      label: 'Basic wash',
      requiredProfileFacts: ['pattern'],
    },
  ],
  capabilities: [
    {
      kind: 'product',
      versionId: '40a9cc3e-0d0d-4a53-9a53-0c2f0c240533',
      displayName: 'Garnier Ultimate Blends Banana Hair Food Shampoo',
      verifiedCapabilities: ['cleanse'],
      evidenceIds: ['bw-label-shampoo-c240533'],
      status: 'published',
      reviewedAt: '2026-12-26T10:12:00.000Z',
      reviewedBy: 'Marion Adonis',
      authoredBy: 'Lynnette Adonis',
    },
    {
      kind: 'product',
      versionId: '6ae2cd7a-2d89-5d16-a07d-36ca44139c59',
      displayName: 'Garnier Ultimate Blends Banana Hair Food Conditioner',
      verifiedCapabilities: ['condition'],
      evidenceIds: ['bw-label-conditioner-c239429'],
      status: 'published',
      reviewedAt: '2026-12-26T10:12:00.000Z',
      reviewedBy: 'Marion Adonis',
      authoredBy: 'Lynnette Adonis',
    },
  ],
  rules: [
    {
      ruleId: 'basic-wash-cleanse-condition',
      versionId: '1',
      status: 'published',
      strength: 'hard',
      condition: { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' },
      effects: [
        { kind: 'require_capability', capability: 'cleanse' },
        { kind: 'require_capability', capability: 'condition' },
        { kind: 'order_before', before: 'cleanse', after: 'condition' },
      ],
      reason: 'A basic wash cleanses first and then conditions; no tool is required.',
      evidenceIds: ['bw-order-aad-healthy-hair'],
    },
  ],
});
