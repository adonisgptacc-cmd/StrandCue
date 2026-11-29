/**
 * Item 8 Task 3: advisory-only Routine Audit on the Today guidance pipeline.
 *
 * Every fixture here is synthetic. These tests prove that the narrow
 * `insufficient_verified_information` audit is attached to a trusted ready
 * preparation without changing a protocol decision, an eligibility gate, a
 * fingerprint, a receipt or an existing fail-closed status — and that no
 * private identifier or internal diagnostic crosses the advisory boundary.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

import {
  generateTodayGuidanceFromDependencies,
  isClientPersistableGuidanceResult,
} from '../../apps/mobile/src/guidance/today-guidance-core';
import type {
  TodayGuidanceDependencies,
  TodayGuidanceRequest,
} from '../../apps/mobile/src/guidance/today-guidance-core';
import {
  generateProtocol as realGenerateProtocol,
  validatePublishedBundle,
  type GuidanceSnapshot,
  type RecommendationRule,
  type ReviewedGuidanceBundle,
} from '../../packages/domain/src/index';

vi.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  CryptoEncoding: { HEX: 'hex' },
  digestStringAsync: async (algorithm: string, text: string) =>
    createHash('sha256').update(text, 'utf8').digest('hex'),
  randomUUID: () => '00000000-0000-4000-8000-000000000000',
}));
vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
vi.mock('expo-secure-store', () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'whenUnlockedThisDeviceOnly',
}));

// Failure injection for the advisory builder. The wrapped implementation is
// the real one by default, so every other test still exercises the domain.
const auditFailure = vi.hoisted(() => ({ shouldThrow: false }));
vi.mock('../../apps/mobile/src/guidance/today-guidance-audit.ts', async importOriginal => {
  const actual = await importOriginal<typeof import('../../apps/mobile/src/guidance/today-guidance-audit.ts')>();
  return {
    ...actual,
    buildGuidanceAuditAdvisory: (...args: Parameters<typeof actual.buildGuidanceAuditAdvisory>) => {
      if (auditFailure.shouldThrow) throw new Error('advisory builder exploded');
      return actual.buildGuidanceAuditAdvisory(...args);
    },
  };
});

const AS_OF = '2026-11-28T09:00:00.000Z';
const REVIEWED_AT = '2026-11-01T00:00:00.000Z';
const CAP = 'cleanse';
const PRODUCT_VERSION = '22222222-2222-4222-8222-222222222222';
const VERSION_EVIDENCE = 'fixture-evidence-version';
const RULE_EVIDENCE = 'fixture-evidence-rule';

function evidenceRecord(overrides: Record<string, unknown> = {}) {
  return {
    evidenceId: VERSION_EVIDENCE,
    sourceType: 'independent_testing',
    trustTier: 'T3',
    title: 'Synthetic independent test report recorded for this fixture only',
    sourceUrl: 'https://strandcue.invalid/fixtures/independent-test',
    archivedUrl: null,
    publisher: 'Synthetic fixture publisher',
    market: 'ZA',
    versionIds: [PRODUCT_VERSION],
    claim: 'Synthetic fixture claim about this exact catalogue version.',
    limitations: 'Synthetic fixture limitations; establishes nothing outside this test.',
    checkedAt: REVIEWED_AT,
    authoredBy: 'I. Fixture-Author',
    reviewedAt: REVIEWED_AT,
    reviewedBy: 'I. Fixture-Reviewer',
    status: 'reviewed',
    ...overrides,
  };
}

function evidenceRegistry() {
  return {
    registryId: 'fixture-evidence-registry',
    version: '1',
    records: [
      evidenceRecord(),
      evidenceRecord({
        evidenceId: RULE_EVIDENCE,
        title: 'Synthetic guidance source recorded for this fixture only',
        sourceUrl: 'https://strandcue.invalid/fixtures/order',
        versionIds: [],
        claim: 'Synthetic fixture claim about the order of a wash.',
      }),
    ],
  };
}

function capabilityReview() {
  return {
    reviewId: 'fixture-capability-review',
    version: '1',
    rows: [
      {
        kind: 'product',
        versionId: PRODUCT_VERSION,
        capability: CAP,
        supportingEvidenceIds: [VERSION_EVIDENCE],
        contradictedByEvidenceIds: [],
        decision: 'approved',
        rationale: 'Synthetic fixture rationale recorded for this decision.',
        authoredBy: 'I. Fixture-Row-Author',
        reviewedBy: 'I. Fixture-Row-Reviewer',
        reviewedAt: REVIEWED_AT,
      },
    ],
  };
}

function snapshot(overrides: Partial<GuidanceSnapshot> = {}): GuidanceSnapshot {
  return {
    ownerId: 'owner-a',
    asOf: AS_OF,
    loadedAt: AS_OF,
    passportFacts: { naturalPattern: 'curly' },
    services: [],
    activities: [],
    products: [
      {
        ownerItemId: 'owner-a-product',
        versionId: PRODUCT_VERSION,
        name: 'Owned shampoo',
        availability: 'available',
        revision: 3,
      },
    ],
    tools: [],
    completeness: {
      passport: 'complete',
      services: 'complete',
      activities: 'complete',
      products: 'complete',
      tools: 'complete',
    },
    ...overrides,
  };
}

const WASH_RULE: RecommendationRule = {
  ruleId: 'rule-wash',
  versionId: '1',
  status: 'published',
  strength: 'hard',
  condition: { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' },
  effects: [{ kind: 'require_capability', capability: CAP }],
  reason: 'Synthetic wash rule.',
  evidenceIds: [RULE_EVIDENCE],
};

function publishedBundle(overrides: Partial<ReviewedGuidanceBundle> = {}): ReviewedGuidanceBundle {
  return {
    bundleId: 'bundle-synthetic',
    version: '2',
    status: 'published',
    reviewedAt: REVIEWED_AT,
    reviewedBy: 'I. Fixture-Approver',
    authoredBy: 'I. Fixture-Compiler',
    evidenceRegistryId: 'fixture-evidence-registry',
    evidenceRegistryVersion: '1',
    goals: [{ id: 'basic_wash', label: 'Basic wash', requiredProfileFacts: ['naturalPattern'] }],
    capabilities: [
      {
        kind: 'product',
        versionId: PRODUCT_VERSION,
        displayName: 'Synthetic product',
        verifiedCapabilities: [CAP],
        evidenceIds: [VERSION_EVIDENCE],
        status: 'published',
        reviewedAt: REVIEWED_AT,
        reviewedBy: 'I. Fixture-Entry-Reviewer',
        authoredBy: 'I. Fixture-Entry-Author',
      },
    ],
    rules: [WASH_RULE],
    ...overrides,
  };
}

interface Harness {
  readonly dependencies: TodayGuidanceDependencies;
  readonly loadSnapshot: ReturnType<typeof vi.fn>;
}

function harness(options: {
  bundle?: ReviewedGuidanceBundle;
  snapshot?: GuidanceSnapshot;
  loadSnapshot?: (ownerId: string) => Promise<GuidanceSnapshot>;
} = {}): Harness {
  const bundle = options.bundle ?? publishedBundle();
  const loadSnapshot = vi.fn(
    options.loadSnapshot ?? (async () => options.snapshot ?? snapshot()),
  );
  return {
    loadSnapshot,
    dependencies: {
      loadSnapshot,
      generateProtocol: (context: unknown) => realGenerateProtocol(context),
      currentBundle: () => bundle,
      evidenceRegistry,
      capabilityReview,
      validateBundle: (input, registry, review) =>
        validatePublishedBundle(input, registry, review, AS_OF),
      hashText: text => createHash('sha256').update(text, 'utf8').digest('hex'),
    },
  };
}

function request(overrides: Partial<TodayGuidanceRequest> = {}): TodayGuidanceRequest {
  return {
    ownerId: 'owner-a',
    goalId: 'basic_wash',
    requestId: 'request-1',
    asOf: AS_OF,
    loadedAt: AS_OF,
    ...overrides,
  };
}

type Advisory = {
  readonly outcomeKinds: readonly string[];
  readonly ownerCopy: { readonly summary: string; readonly items: readonly string[]; readonly categories: readonly string[] };
  readonly gapCount: number;
};

function advisoryOf(result: object): Advisory {
  expect(result).toHaveProperty('audit');
  return (result as { audit: Advisory }).audit;
}

describe('advisory routine audit on the Today pipeline', () => {
  it('attaches a neutral advisory audit to a ready preparation', async () => {
    const { dependencies } = harness();
    const result = await generateTodayGuidanceFromDependencies(request(), dependencies);
    expect(result.status).toBe('ready');

    const advisory = advisoryOf(result);
    expect(advisory.outcomeKinds).toEqual(['insufficient_verified_information']);
    expect(advisory.ownerCopy.summary).toBe('No verification gaps identified.');
    expect(advisory.gapCount).toBe(0);
    expect(advisory).not.toHaveProperty('internalDiagnostics');

    const serialized = JSON.stringify(advisory);
    for (const identifier of ['owner-a-product', PRODUCT_VERSION, 'rule-wash', VERSION_EVIDENCE, RULE_EVIDENCE]) {
      expect(serialized).not.toContain(identifier);
    }
  });

  it('reports a gap when a published require-capability rule has an unknown condition', async () => {
    const bundle = publishedBundle({
      rules: [
        {
          ...WASH_RULE,
          ruleId: 'rule-unknown-condition',
          condition: { kind: 'fact_equals', fact: 'not_recorded_fact', value: 'yes' },
        },
      ],
    });
    const result = await generateTodayGuidanceFromDependencies(request(), harness({ bundle }).dependencies);

    const advisory = advisoryOf(result);
    expect(advisory.ownerCopy.items).toContain('A reviewed rule could not be evaluated.');
    expect(advisory.ownerCopy.summary).not.toBe('No verification gaps identified.');
    expect(advisory.gapCount).toBeGreaterThan(0);
    expect(JSON.stringify(advisory)).not.toContain('rule-unknown-condition');
  });

  it('reports a gap when no owned product provides a rule-required capability', async () => {
    const bundle = publishedBundle({
      rules: [
        {
          ...WASH_RULE,
          ruleId: 'rule-requires-condition',
          effects: [{ kind: 'require_capability', capability: 'condition' }],
        },
      ],
    });
    const result = await generateTodayGuidanceFromDependencies(request(), harness({ bundle }).dependencies);

    const advisory = advisoryOf(result);
    expect(advisory.ownerCopy.items).toContain('No owned product satisfies a required capability.');
    expect(advisory.gapCount).toBeGreaterThan(0);
  });

  it('does not report a gap for a genuinely inapplicable rule', async () => {
    const bundle = publishedBundle({
      rules: [
        {
          ...WASH_RULE,
          ruleId: 'rule-inapplicable',
          condition: { kind: 'fact_equals', fact: 'naturalPattern', value: 'straight' },
        },
      ],
    });
    const result = await generateTodayGuidanceFromDependencies(request(), harness({ bundle }).dependencies);

    const advisory = advisoryOf(result);
    expect(advisory.ownerCopy.summary).toBe('No verification gaps identified.');
    expect(advisory.ownerCopy.items).toEqual([]);
    expect(advisory.gapCount).toBe(0);
  });

  it('attaches no audit to a failed source read or an unpublished bundle', async () => {
    const failed = harness();
    failed.loadSnapshot.mockRejectedValue(new Error('offline'));
    const sourceError = await generateTodayGuidanceFromDependencies(request(), failed.dependencies);
    expect(sourceError.status).toBe('source_error');
    expect(sourceError).not.toHaveProperty('audit');

    const draft = harness({
      bundle: publishedBundle({ status: 'draft', capabilities: [], rules: [] }),
    });
    const contentPending = await generateTodayGuidanceFromDependencies(request(), draft.dependencies);
    expect(contentPending.status).toBe('content_pending');
    expect(contentPending).not.toHaveProperty('audit');
  });

  it('does not carry one owner’s audit into another owner’s result', async () => {
    const manualSnapshot = snapshot({
      ownerId: 'owner-manual',
      products: [
        {
          ownerItemId: 'owner-manual-product',
          versionId: null,
          name: 'Hand-saved shampoo',
          availability: 'available',
          revision: 1,
        },
      ],
    });
    const exactSnapshot = snapshot({
      ownerId: 'owner-exact',
      products: [
        {
          ownerItemId: 'owner-exact-product',
          versionId: PRODUCT_VERSION,
          name: 'Matched shampoo',
          availability: 'available',
          revision: 2,
        },
      ],
    });
    const { dependencies } = harness({
      loadSnapshot: async ownerId => (ownerId === 'owner-manual' ? manualSnapshot : exactSnapshot),
    });

    const first = await generateTodayGuidanceFromDependencies(request({ ownerId: 'owner-manual' }), dependencies);
    const second = await generateTodayGuidanceFromDependencies(request({ ownerId: 'owner-exact' }), dependencies);

    const firstAudit = advisoryOf(first);
    const secondAudit = advisoryOf(second);
    expect(firstAudit.ownerCopy.items).toContain('Product version cannot be verified.');
    expect(secondAudit.ownerCopy.items).not.toContain('Product version cannot be verified.');
    expect(secondAudit.gapCount).toBe(0);
    expect(firstAudit).not.toBe(secondAudit);
    expect(JSON.stringify(secondAudit)).not.toContain('owner-manual-product');
    expect(JSON.stringify(secondAudit)).not.toContain('owner-manual');
  });

  it('attaches the advisory to every decision built from a trusted ready preparation', async () => {
    const statuses = ['ready', 'needs_input', 'rule_conflict', 'unsupported'] as const;
    for (const status of statuses) {
      const { dependencies } = harness();
      const result = await generateTodayGuidanceFromDependencies(request(), {
        ...dependencies,
        generateProtocol: context => ({ ...realGenerateProtocol(context), status }),
      });
      expect(result.status).toBe(status);

      const advisory = advisoryOf(result);
      expect(advisory.outcomeKinds).toEqual(['insufficient_verified_information']);
      expect(advisory.ownerCopy.summary).toBe('No verification gaps identified.');
      expect(advisory).not.toHaveProperty('internalDiagnostics');
      // The advisory never changes the existing persistability gate.
      expect(isClientPersistableGuidanceResult(result)).toBe(status !== 'ready');
    }
  });

  it('attaches no audit when preparation needs owner setup', async () => {
    const { dependencies } = harness({ snapshot: snapshot({ passportFacts: {} }) });
    const result = await generateTodayGuidanceFromDependencies(request(), dependencies);
    expect(result.status).toBe('needs_setup');
    expect(result).not.toHaveProperty('audit');
  });

  it('is deterministic including the advisory', async () => {
    const { dependencies } = harness();
    const first = await generateTodayGuidanceFromDependencies(request(), dependencies);
    const second = await generateTodayGuidanceFromDependencies(request(), dependencies);
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });

  it('keeps the protocol result when the advisory builder fails', async () => {
    auditFailure.shouldThrow = true;
    try {
      const { dependencies } = harness();
      const result = await generateTodayGuidanceFromDependencies(request(), dependencies);

      // The decision and its trusted identity survive unchanged.
      expect(result.status).toBe('ready');
      expect(isClientPersistableGuidanceResult(result)).toBe(false);
      expect(result).toHaveProperty('decision');
      expect(result).toHaveProperty('inputFingerprint');
      expect(result).not.toHaveProperty('audit');

      // No error text, diagnostic or private identifier is surfaced.
      expect(JSON.stringify(result)).not.toContain('advisory builder exploded');
      expect(JSON.stringify(result)).not.toContain('internalDiagnostics');
    } finally {
      auditFailure.shouldThrow = false;
    }
  });

  it('still rethrows an abort even when the advisory would fail', async () => {
    const abort = new Error('aborted');
    abort.name = 'AbortError';
    const { dependencies, loadSnapshot } = harness();
    loadSnapshot.mockRejectedValue(abort);
    auditFailure.shouldThrow = true;
    try {
      await expect(generateTodayGuidanceFromDependencies(request(), dependencies)).rejects.toThrow('aborted');
    } finally {
      auditFailure.shouldThrow = false;
    }
  });

  it('leaves the client-persistable gate unchanged whether or not an advisory is present', () => {
    const withoutAdvisory = { status: 'ready' } as never;
    const withAdvisory = {
      status: 'ready',
      audit: {
        outcomeKinds: ['insufficient_verified_information'],
        ownerCopy: { summary: 'No verification gaps identified.', items: [], categories: [] },
        gapCount: 0,
      },
    } as never;
    expect(isClientPersistableGuidanceResult(withoutAdvisory)).toBe(false);
    expect(isClientPersistableGuidanceResult(withAdvisory)).toBe(false);
  });
});
