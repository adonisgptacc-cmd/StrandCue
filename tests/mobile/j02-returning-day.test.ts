import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

import {
  applyExecutionCommand,
  CueCheckRecordSchema,
  generateProtocol,
  normalizeCueCheckInput,
  startProtocolExecution,
  summarizePersonalOutcomes,
  validatePublishedBundle,
  type GuidanceSnapshot,
  type ProtocolDecision,
  type ReviewedGuidanceBundle,
} from '../../packages/domain/src/index.ts';
import { generateTodayGuidance } from '../../apps/mobile/src/guidance/today-guidance-service.ts';
import type {
  TodayGuidanceDependencies,
  TodayGuidanceRequest,
} from '../../apps/mobile/src/guidance/today-guidance-service.ts';

vi.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  CryptoEncoding: { HEX: 'hex' },
  digestStringAsync: async (_algorithm: string, text: string) =>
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
vi.mock('../../apps/mobile/src/guidance/guidance-snapshot', () => ({ loadGuidanceSnapshot: vi.fn() }));

const AS_OF = '2026-11-26T09:00:00.000Z';
const LOADED_AT = '2026-11-26T09:00:05.000Z';
const REVIEWED_AT = '2026-11-01T00:00:00.000Z';
const CAP = 'cleanse';
const PRODUCT_VERSION = '11111111-1111-4111-8111-111111111111';
const REGISTRY_ID = 'fixture-evidence-registry';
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
    registryId: REGISTRY_ID,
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
        authoredBy: 'I. Row-Author',
        reviewedBy: 'I. Row-Reviewer',
        reviewedAt: REVIEWED_AT,
      },
    ],
  };
}

function publishedBundle(overrides: Partial<ReviewedGuidanceBundle> = {}): ReviewedGuidanceBundle {
  return {
    bundleId: 'bundle-synthetic-j02',
    version: '2',
    status: 'published',
    reviewedAt: REVIEWED_AT,
    reviewedBy: 'I. Bundle-Approver',
    authoredBy: 'I. Bundle-Compiler',
    evidenceRegistryId: REGISTRY_ID,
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
        reviewedBy: 'I. Entry-Reviewer',
        authoredBy: 'I. Entry-Author',
      },
    ],
    rules: [
      {
        ruleId: 'rule-wash',
        versionId: '1',
        status: 'published',
        strength: 'hard',
        condition: { kind: 'fact_equals', fact: 'goal', value: 'basic_wash' },
        effects: [{ kind: 'require_capability', capability: CAP }],
        reason: 'Synthetic wash rule.',
        evidenceIds: [RULE_EVIDENCE],
      },
    ],
    ...overrides,
  };
}

function draftBundle(): ReviewedGuidanceBundle {
  return { ...publishedBundle(), status: 'draft', capabilities: [], rules: [] };
}

function snapshot(overrides: Partial<GuidanceSnapshot> = {}): GuidanceSnapshot {
  return {
    ownerId: 'owner-a',
    asOf: AS_OF,
    loadedAt: LOADED_AT,
    passportFacts: { naturalPattern: 'curly' },
    services: [],
    activities: [],
    products: [
      {
        ownerItemId: 'owner-product-1',
        versionId: PRODUCT_VERSION,
        name: 'Synthetic owned shampoo',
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

function harness(options: {
  bundle?: ReviewedGuidanceBundle;
  snapshotValue?: GuidanceSnapshot;
  failFirstLoad?: boolean;
} = {}) {
  const bundle = options.bundle ?? publishedBundle();
  let calls = 0;
  const loadSnapshot = vi.fn(async () => {
    calls += 1;
    if (options.failFirstLoad && calls === 1) throw new Error('synthetic transient source failure');
    return options.snapshotValue ?? snapshot();
  });
  const generateProtocolSpy = vi.fn((context: unknown) => generateProtocol(context));
  const dependencies: TodayGuidanceDependencies = {
    loadSnapshot,
    generateProtocol: generateProtocolSpy,
    currentBundle: () => bundle,
    evidenceRegistry,
    capabilityReview,
    validateBundle: (input, registry, review) => validatePublishedBundle(input, registry, review, AS_OF),
    hashText: text => createHash('sha256').update(text, 'utf8').digest('hex'),
  };
  return { dependencies, loadSnapshot, generateProtocolSpy };
}

function request(overrides: Partial<TodayGuidanceRequest> = {}): TodayGuidanceRequest {
  return {
    ownerId: 'owner-a',
    goalId: 'basic_wash',
    requestId: 'request-j02',
    asOf: AS_OF,
    loadedAt: LOADED_AT,
    ...overrides,
  };
}

const CHANGED_CONTEXT = {
  observedAt: AS_OF,
  concerns: ['dryness'],
  goal: 'basic_wash',
  availableMinutes: 20,
};

describe('J-02 returning wash/styling day — synthetic service integration', () => {
  it('carries changed context into an eligible route without storing it', async () => {
    const { dependencies } = harness();
    const first = await generateTodayGuidance(request(), dependencies);
    // Same requestId on both calls, so a fingerprint difference can only come
    // from the changed context rather than from the request identity.
    const returning = await generateTodayGuidance(
      request({ currentCondition: CHANGED_CONTEXT, now: AS_OF }),
      dependencies,
    );

    expect(first.status).toBe('ready');
    expect(returning.status).toBe('ready');
    if (returning.status !== 'ready') return;
    expect(returning.decision.steps.length).toBeGreaterThan(0);
    expect(returning.input.environmentFacts['current.goal']).toBe('basic_wash');
    expect(returning.input.environmentFacts['current.observedAt']).toBe(AS_OF);
    expect(returning.input.environmentFacts['current.availableMinutes']).toBe(20);
    expect(returning.input.environmentFacts['current.concerns.dryness']).toBe(true);
    expect(returning.inputFingerprint).not.toBe(first.status === 'ready' ? first.inputFingerprint : '');
    // The temporary check-in never becomes a stored Passport/service source.
    expect(returning.input.profileFacts).toEqual(first.status === 'ready' ? first.input.profileFacts : {});
  });

  it('fails closed on a transient source read and succeeds on a later independent call', async () => {
    const { dependencies, generateProtocolSpy } = harness({ failFirstLoad: true });
    const failed = await generateTodayGuidance(request(), dependencies);
    expect(failed.status).toBe('source_error');
    expect(generateProtocolSpy).not.toHaveBeenCalled();

    const retried = await generateTodayGuidance(request({ requestId: 'request-j02-retry' }), dependencies);
    expect(retried.status).toBe('ready');
    expect(generateProtocolSpy).toHaveBeenCalledTimes(1);
  });

  it('keeps production guidance content_pending with no instruction when content is not reviewed', async () => {
    const { dependencies, generateProtocolSpy } = harness({ bundle: draftBundle() });
    const result = await generateTodayGuidance(
      request({ currentCondition: CHANGED_CONTEXT, now: AS_OF }),
      dependencies,
    );
    expect(result).toEqual({ status: 'content_pending' });
    expect(generateProtocolSpy).not.toHaveBeenCalled();
  });
});

describe('J-02 execution deviation and optional later check-in — synthetic domain integration', () => {
  const decision = {
    status: 'ready',
    requestId: 'run-j02',
    confidence: 'high',
    noPurchaseNeeded: true,
    steps: [
      { stepId: 'step-1', position: 1, action: 'apply', productId: null, productVersionId: null, toolId: null, toolVersionId: null, waitSeconds: null, rinse: null, reasons: ['synthetic'] },
      { stepId: 'step-2', position: 2, action: 'wait', productId: null, productVersionId: null, toolId: null, toolVersionId: null, waitSeconds: 300, rinse: null, reasons: ['synthetic'] },
    ],
    omissions: [],
    alternatives: [],
    missingInputs: [],
    audit: { requestId: 'run-j02', engineVersion: '1', evaluatedRules: [], conflicts: [], rankedCandidates: [], rejectedCandidates: [], restrictions: [], missingInputs: [] },
  } as unknown as ProtocolDecision;

  it('records a modified step as a deviation without rewriting the planned step, then accepts a later check-in', () => {
    let execution = startProtocolExecution({
      executionId: 'exec-j02',
      decision,
      startedAt: '2026-11-26T09:00:00.000Z',
    });
    execution = applyExecutionCommand(
      execution,
      { kind: 'modify-step', stepId: 'step-2', reason: 'short on time', detail: 'wait cut to 60s' },
      { at: '2026-11-26T09:02:00.000Z' },
    );
    expect(execution.steps[1]?.state).toBe('modified');
    expect(execution.steps[1]?.deviation).toEqual({
      kind: 'modify',
      reason: 'short on time',
      detail: 'wait cut to 60s',
    });
    expect(execution.steps[1]?.planned).toEqual(decision.steps[1]);

    const laterInput = normalizeCueCheckInput(
      {
        timing: 'delayed',
        observedAt: '2026-11-26T09:30:00.000Z',
        dryness: 'less',
      },
      new Date('2026-11-26T10:00:00.000Z'),
    );
    const record = CueCheckRecordSchema.parse({
      recordId: '77777777-7777-4777-8777-000000000001',
      executionId: execution.executionId,
      recommendationRunId: 'run-j02',
      goal: 'basic_wash',
      revision: 1,
      lifecycle: 'active',
      ...laterInput,
    });
    expect(record.timing).toBe('delayed');
    const summaries = summarizePersonalOutcomes([record], { goal: 'basic_wash' });
    expect(summaries.length).toBe(1);
    expect(summaries[0]?.observation).toBe('dryness');
    expect(summaries[0]?.evidence).toBe('insufficient');
    expect(summaries[0]?.wording).toBe(
      'Not enough comparable answers yet to show a pattern about dryness.',
    );
    expect(JSON.stringify(summaries)).not.toMatch(/caused|proved|best option|rank /i);
  });
});
