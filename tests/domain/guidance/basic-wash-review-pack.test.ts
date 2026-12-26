import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { GuidanceEvidenceRegistrySchema } from '../../../packages/domain/src/guidance/evidence-schemas.ts';
import { validatePublishedBundle } from '../../../packages/domain/src/guidance/reviewed-content.ts';
import { isCapabilityReviewRow } from '../../../packages/domain/src/guidance/validate-capability-review.ts';

// The draft sign-off pack. These tests approve nothing: they check that the
// records are well formed, that the gate refuses them as drafts, and that
// reviewer answers are the only thing missing. Reviewer names below are
// invented for the simulation and never leave this file.
const PACK = 'docs/product/research/review-packs/2026-12-26-basic-wash/draft-records.json';
const PHOTOS = 'docs/product/research/physical-labels/2026-12-20-product-review';
const NOW = '2027-01-15T00:00:00.000Z';
const SIGNED = '2027-01-02T00:00:00.000Z';

type Row = Record<string, unknown> & { kind: string; versionId: string; capability: string };
type Evidence = Record<string, unknown> & { evidenceId: string; sourceUrl: string; market: string };
const pack = JSON.parse(readFileSync(PACK, 'utf8')) as {
  evidence: Evidence[];
  capabilityRows: Row[];
  ruleEvidenceIds: string[];
};

function publish(evidence: Evidence[], rows: Row[]) {
  return validatePublishedBundle(
    {
      bundleId: 'today-core-guidance',
      version: '2',
      status: 'published',
      reviewedAt: SIGNED,
      reviewedBy: 'Simulated Second Person',
      authoredBy: 'Simulated First Person',
      evidenceRegistryId: 'basic-wash-evidence',
      evidenceRegistryVersion: '2',
      goals: [{ id: 'basic_wash', label: 'Basic wash', requiredProfileFacts: ['pattern'] }],
      capabilities: rows.map(row => ({
        kind: row.kind,
        versionId: row.versionId,
        displayName: 'Simulated entry',
        authoredBy: 'Simulated First Person',
        verifiedCapabilities: [row.capability],
        evidenceIds: row.supportingEvidenceIds,
        status: 'published',
        reviewedAt: SIGNED,
        reviewedBy: 'Simulated Second Person',
      })),
      rules: [
        {
          ruleId: 'basic-wash-cleanse-condition',
          versionId: '2',
          status: 'published',
          strength: 'hard',
          condition: { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' },
          effects: [
            { kind: 'require_capability', capability: 'cleanse' },
            { kind: 'require_capability', capability: 'condition' },
            { kind: 'order_before', before: 'cleanse', after: 'condition' },
          ],
          reason: 'A basic wash cleanses first and then conditions; no tool is required.',
          evidenceIds: pack.ruleEvidenceIds,
        },
      ],
    },
    { registryId: 'basic-wash-evidence', version: '2', records: evidence },
    { rows },
    NOW,
  );
}

const review = { reviewedBy: 'Simulated Second Person', reviewedAt: SIGNED };
const signedEvidence = () => pack.evidence.map(record => ({ ...record, ...review, status: 'reviewed' }));
const signedRows = () => pack.capabilityRows.map(row => ({ ...row, ...review, decision: 'approved' }));

describe('basic wash sign-off pack (draft)', () => {
  it('holds readable records that claim no review', () => {
    expect(
      GuidanceEvidenceRegistrySchema.safeParse({ registryId: 'x', version: '1', records: pack.evidence }).success,
    ).toBe(true);
    expect(pack.capabilityRows.every(isCapabilityReviewRow)).toBe(true);
    expect(pack.evidence.every(record => record.status === 'draft' && record.reviewedBy === null)).toBe(true);
    expect(pack.capabilityRows.every(row => row.decision === 'draft' && row.reviewedBy === null)).toBe(true);
  });

  it('points label evidence at the committed photos', () => {
    const hashes = readdirSync(PHOTOS)
      .filter(name => name.endsWith('.jpeg'))
      .map(name => `urn:sha256:${createHash('sha256').update(readFileSync(`${PHOTOS}/${name}`)).digest('hex')}`);
    const cited = pack.evidence.map(record => record.sourceUrl).filter(url => url.startsWith('urn:'));
    expect(cited).toHaveLength(2);
    for (const url of cited) expect(hashes).toContain(url);
  });

  it('cannot publish while the records are drafts', () => {
    expect(() => publish(pack.evidence, pack.capabilityRows)).toThrow(/only|draft/);
  });

  it('cannot publish until the reviewers accept the order source for South Africa', () => {
    expect(() => publish(signedEvidence(), signedRows())).toThrow(/market 'unknown'/);
  });

  it('publishes once every line is approved, so nothing else is missing', () => {
    const evidence = signedEvidence().map(record => ({ ...record, market: 'ZA' }));
    expect(publish(evidence, signedRows()).capabilities).toHaveLength(2);
  });
});

describe('basic wash records approved by both reviewers', () => {
  const approved = JSON.parse(
    readFileSync(PACK.replace('draft-records', 'approved-records'), 'utf8'),
  ) as typeof pack;

  it('changes only the review fields, and the market of the order source, from what was signed', () => {
    const unsigned = (record: Record<string, unknown>) => {
      const { authoredBy, reviewedBy, reviewedAt, status, decision, rationale, market, ...claim } = record;
      return claim;
    };
    expect(approved.evidence.map(unsigned)).toEqual(pack.evidence.map(unsigned));
    expect(approved.capabilityRows.map(unsigned)).toEqual(pack.capabilityRows.map(unsigned));
    expect(approved.ruleEvidenceIds).toEqual(pack.ruleEvidenceIds);
  });

  it('passes the publication gate with the two named people', () => {
    expect(publish(approved.evidence, approved.capabilityRows).capabilities).toHaveLength(2);
  });
});
