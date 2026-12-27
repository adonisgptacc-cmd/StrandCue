import { createHash } from 'node:crypto';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import { generateTodayGuidance } from '../../apps/mobile/src/guidance/today-guidance-service';
import type { TodayGuidanceDependencies, TodayGuidanceRequest } from '../../apps/mobile/src/guidance/today-guidance-service';
import { recordCueCheck } from '../../apps/mobile/src/cue-check-api';
// Import from direct source files so the client mock (needed for recordCueCheck)
// does not break the domain barrel's `export *` re-exports under vitest.
import { generateProtocol } from '../../packages/domain/src/recommendations/engine.ts';
import { validatePublishedBundle } from '../../packages/domain/src/guidance/reviewed-content.ts';
import {
  startProtocolExecution as domainStartProtocolExecution,
  applyExecutionCommand,
  executionEvents,
  type ProtocolExecution,
} from '../../packages/domain/src/protocol-execution.ts';
import type { ProtocolDecision } from '../../packages/domain/src/recommendations/types.ts';

import {
  SHAMPOO_VERSION_ID,
  CONDITIONER_VERSION_ID,
  WRONG_VERSION_ID,
  SHAMPOO_OWNER_ITEM_ID,
  CONDITIONER_OWNER_ITEM_ID,
  journeyPublishedBundle,
  journeyDraftBundle,
  journeyEvidenceRegistry,
  journeyCapabilityReview,
  journeySnapshot,
} from '../fixtures/guidance/basic-wash-exact-versions';

const rpcMock = vi.hoisted(() => vi.fn());
const loadSnapshotMock = vi.hoisted(() => vi.fn());

vi.mock('../../apps/mobile/src/client', () => ({
  get supabase() {
    return { rpc: rpcMock };
  },
}));
vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
vi.mock('expo-secure-store', () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'whenUnlockedThisDeviceOnly',
}));
vi.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  CryptoEncoding: { HEX: 'hex' },
  digestStringAsync: async (_algorithm: string, text: string) =>
    createHash('sha256').update(text, 'utf8').digest('hex'),
  randomUUID: () => '00000000-0000-4000-8000-000000000000',
}));
vi.mock('../../apps/mobile/src/guidance/guidance-snapshot', () => ({
  loadGuidanceSnapshot: loadSnapshotMock,
}));

const AS_OF = '2026-10-11T09:00:00.000Z';
const LOADED_AT = '2026-10-11T09:00:05.000Z';
const EXECUTION_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const STARTED_AT = '2026-10-11T09:00:00.000Z';
const OBSERVED_AT = '2026-10-11T09:30:00+02:00';

const bundle = journeyPublishedBundle();
const registry = journeyEvidenceRegistry();
const review = journeyCapabilityReview();

/** A receipt-shaped object that parses against `CueCheckReceiptSchema`. */
const cueReceiptData = {
  recordId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  executionId: EXECUTION_ID,
  recommendationRunId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  goal: 'basic_wash',
  timing: 'immediate',
  lifecycle: 'active',
  revision: 1,
  observedAt: OBSERVED_AT,
  receivedAt: '2026-10-11T10:00:00.000000+00:00',
  observation: { timing: 'immediate', observedAt: OBSERVED_AT, overallResult: 'better', notes: 'felt cleaner' },
  confirmedSteps: [],
  executionStatus: 'completed',
  createdAt: '2026-10-11T10:00:00.000000+00:00',
  updatedAt: '2026-10-11T10:00:00.000000+00:00',
} as const;

function deps(overrides: Partial<TodayGuidanceDependencies> = {}): TodayGuidanceDependencies {
  return {
    loadSnapshot: loadSnapshotMock,
    generateProtocol,
    currentBundle: () => bundle,
    evidenceRegistry: () => registry,
    capabilityReview: () => review,
    validateBundle: (input, evReg, capRev, now) =>
      validatePublishedBundle(input, evReg, capRev, now),
    hashText: (text: string) => createHash('sha256').update(text, 'utf8').digest('hex'),
    ...overrides,
  };
}

function request(overrides: Partial<TodayGuidanceRequest> = {}): TodayGuidanceRequest {
  return {
    ownerId: 'journey-owner-1',
    goalId: 'basic_wash',
    requestId: 'journey-request-1',
    asOf: AS_OF,
    loadedAt: LOADED_AT,
    ...overrides,
  };
}

function completeSnapshot(overrides: Record<string, unknown> = {}) {
  return journeySnapshot({ passportFacts: { pattern: 'coily' }, ...overrides });
}

beforeEach(() => {
  vi.clearAllMocks();
  rpcMock.mockReset();
  loadSnapshotMock.mockReset();
});

describe('basic-wash journey through Today', () => {
  it('asks for the missing required passport fact by name', async () => {
    loadSnapshotMock.mockResolvedValue(journeySnapshot());
    const result = await generateTodayGuidance(request(), deps());
    expect(result.status).toBe('needs_setup');
    if (result.status !== 'needs_setup') return;
    expect(result.missing.map(g => g.kind)).toContain('hair_profile');
    const patternGap = result.missing.find(g => g.subject === 'pattern');
    expect(patternGap).toBeDefined();
    expect(patternGap?.destination).toBe('my_hair');
    expect(patternGap?.state).toBe('missing');
  });

  it('previews the route and its reasons once the missing fact is supplied', async () => {
    loadSnapshotMock.mockResolvedValue(completeSnapshot());
    const result = await generateTodayGuidance(request(), deps());
    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    const decision = result.decision as ProtocolDecision;
    expect(decision.status).toBe('ready');
    expect(decision.steps.length).toBe(2);
    expect(decision.steps[0].action).toBe('apply');
    expect(decision.steps[0].productId).toBe(SHAMPOO_OWNER_ITEM_ID);
    expect(decision.steps[0].productVersionId).toBe(SHAMPOO_VERSION_ID);
    expect(decision.steps[1].action).toBe('apply');
    expect(decision.steps[1].productId).toBe(CONDITIONER_OWNER_ITEM_ID);
    expect(decision.steps[1].productVersionId).toBe(CONDITIONER_VERSION_ID);
    expect(decision.steps[0].reasons.join(' ')).toContain('cleanse');
    expect(decision.steps[1].reasons.join(' ')).toContain('condition');
    expect(decision.noPurchaseNeeded).toBe(true);
    expect(result.inputFingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(result.requestId).toBe('journey-request-1');
    expect(result.asOf).toBe(AS_OF);
    expect(result.bundleId).toBe(bundle.bundleId);
    expect(result.bundleVersion).toBe('2');
  });

  it('previewing alone creates no wash event', async () => {
    loadSnapshotMock.mockResolvedValue(completeSnapshot());
    await generateTodayGuidance(request(), deps());
    const startCalls = rpcMock.mock.calls.filter(c => c[0] === 'start_protocol_execution');
    const transitionCalls = rpcMock.mock.calls.filter(c => c[0] === 'apply_protocol_execution_command');
    expect(startCalls).toHaveLength(0);
    expect(transitionCalls).toHaveLength(0);
  });

  it('draft guidance offers no executable plan and makes no execution or Cue Check write', async () => {
    loadSnapshotMock.mockResolvedValue(completeSnapshot());
    const draft = journeyDraftBundle();
    const result = await generateTodayGuidance(request(), deps({ currentBundle: () => draft }));
    expect(result.status).toBe('content_pending');
    // Same exact-version inputs as the published bundle, but nothing is executable.
    const writeCalls = rpcMock.mock.calls.filter(c =>
      c[0] === 'start_protocol_execution' ||
      c[0] === 'apply_protocol_execution_command' ||
      c[0] === 'record_cue_check',
    );
    expect(writeCalls).toHaveLength(0);
  });

  it('confirms an execution and records a completed step', async () => {
    loadSnapshotMock.mockResolvedValue(completeSnapshot());
    const result = await generateTodayGuidance(request(), deps());
    if (result.status !== 'ready') throw new Error('expected ready');
    const decision = result.decision as ProtocolDecision;

    let execution = domainStartProtocolExecution({
      executionId: EXECUTION_ID,
      decision,
      startedAt: STARTED_AT,
    }) as ProtocolExecution;
    expect(execution.status).toBe('in_progress');
    expect(execution.steps.length).toBe(2);
    expect(execution.steps.every(s => s.state === 'pending')).toBe(true);

    execution = applyExecutionCommand(
      execution,
      { kind: 'complete-step', stepId: execution.steps[0].stepId },
      { at: '2026-10-11T09:01:00+02:00' },
    ) as ProtocolExecution;
    const first = execution.steps.find(s => s.stepId === execution.steps[0].stepId)!;
    expect(first.state).toBe('confirmed');
    expect(first.confirmedAt).toBe('2026-10-11T09:01:00+02:00');

    const events = executionEvents(execution);
    expect(events).toHaveLength(1);
    expect(events[0].stepId).toBe(execution.steps[0].stepId);
    expect(events[0].position).toBe(1);
  });

  it('submits a cue check that reflects what actually happened', async () => {
    loadSnapshotMock.mockResolvedValue(completeSnapshot());
    const result = await generateTodayGuidance(request(), deps());
    if (result.status !== 'ready') throw new Error('expected ready');
    const decision = result.decision as ProtocolDecision;

    const execution = domainStartProtocolExecution({
      executionId: EXECUTION_ID,
      decision,
      startedAt: STARTED_AT,
    }) as ProtocolExecution;
    const completed = applyExecutionCommand(
      execution,
      { kind: 'complete-step', stepId: execution.steps[0].stepId },
      { at: '2026-10-11T09:01:00+02:00' },
    ) as ProtocolExecution;

    rpcMock.mockResolvedValueOnce({
      data: cueReceiptData,
      error: null,
    });

    const receipt = await recordCueCheck({
      operationId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      executionId: EXECUTION_ID,
      observation: { timing: 'immediate', observedAt: OBSERVED_AT, overallResult: 'better', notes: 'felt cleaner' },
    });

    expect(receipt.executionId).toBe(EXECUTION_ID);
    expect(receipt.goal).toBe('basic_wash');
    expect(receipt.observation.overallResult).toBe('better');
    expect(receipt.observation.notes).toBe('felt cleaner');
    expect(receipt.executionStatus).toBe('completed');

    const [call] = rpcMock.mock.calls;
    expect(call[0]).toBe('record_cue_check');
    expect(call[1].p_execution_id).toBe(EXECUTION_ID);
    expect(call[1].p_observation.overallResult).toBe('better');

    const events = executionEvents(completed);
    expect(events).toHaveLength(1);
    expect(events[0].position).toBe(1);
  });

  it('continuous journey: missing fact to preview to execution to Cue Check', async () => {
    // 1. Start with the missing Passport fact.
    loadSnapshotMock.mockResolvedValue(journeySnapshot());
    let result = await generateTodayGuidance(request(), deps());
    expect(result.status).toBe('needs_setup');

    // 2. Supply the fact and preview.
    loadSnapshotMock.mockResolvedValue(completeSnapshot());
    result = await generateTodayGuidance(request(), deps());
    expect(result.status).toBe('ready');
    if (result.status !== 'ready') throw new Error('expected ready');
    const decision = result.decision as ProtocolDecision;
    expect(decision.status).toBe('ready');
    expect(decision.steps.length).toBe(2);

    // 3. Preview made no write.
    const previewWriteCalls = rpcMock.mock.calls.filter(c =>
      c[0] === 'start_protocol_execution' ||
      c[0] === 'apply_protocol_execution_command' ||
      c[0] === 'record_cue_check',
    );
    expect(previewWriteCalls).toHaveLength(0);

    // 4. Confirm execution against the ready decision.
    const execution = domainStartProtocolExecution({
      executionId: EXECUTION_ID,
      decision,
      startedAt: STARTED_AT,
    }) as ProtocolExecution;
    expect(execution.status).toBe('in_progress');
    expect(execution.steps.length).toBe(2);
    const stepId = execution.steps[0].stepId;

    // 5. Confirm both actual steps, then explicitly finish the routine.
    const firstConfirmed = applyExecutionCommand(
      execution,
      { kind: 'complete-step', stepId },
      { at: '2026-10-11T09:01:00.000Z' },
    ) as ProtocolExecution;
    const bothConfirmed = applyExecutionCommand(
      firstConfirmed,
      { kind: 'complete-step', stepId: execution.steps[1].stepId },
      { at: '2026-10-11T09:02:00.000Z' },
    ) as ProtocolExecution;
    const completed = applyExecutionCommand(
      bothConfirmed,
      { kind: 'complete' },
      { at: '2026-10-11T09:03:00.000Z' },
    ) as ProtocolExecution;
    const executedEvents = executionEvents(completed);
    expect(executedEvents).toHaveLength(2);
    expect(executedEvents[0].stepId).toBe(stepId);
    expect(executedEvents[0].position).toBe(1);

    // The continuity claim requires a terminal routine, not a receipt mock
    // that calls a still-running one completed.
    expect(completed.status).toBe('completed');

    // 6. Submit a Cue Check that references the same execution as the executed step.
    const cueObservation = {
      timing: 'immediate' as const,
      observedAt: '2026-10-11T09:30:00.000Z',
      overallResult: 'better' as const,
      notes: 'felt cleaner',
    };
    rpcMock.mockResolvedValueOnce({
      data: {
        ...cueReceiptData,
        observedAt: cueObservation.observedAt,
        observation: cueObservation,
        confirmedSteps: completed.steps.map(step => ({
          stepId: step.stepId,
          position: step.position,
          confirmedAt: step.confirmedAt,
          action: step.planned.action,
          productId: step.planned.productId,
          productVersionId: step.planned.productVersionId,
          toolId: step.planned.toolId,
          toolVersionId: step.planned.toolVersionId,
        })),
      },
      error: null,
    });

    const receipt = await recordCueCheck({
      operationId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      executionId: EXECUTION_ID,
      observation: cueObservation,
    });

    expect(receipt.executionId).toBe(EXECUTION_ID);
    expect(receipt.executionId).toBe(execution.executionId);
    expect(receipt.observation.overallResult).toBe('better');
    expect(receipt.confirmedSteps.map(step => step.stepId)).toEqual(
      executedEvents.map(event => event.stepId),
    );

    const [cueCall] = rpcMock.mock.calls.filter(c => c[0] === 'record_cue_check');
    expect(cueCall[1].p_execution_id).toBe(EXECUTION_ID);
    expect(cueCall[1].p_execution_id).toBe(execution.executionId);
    // The Cue Check references the same execution as the completed step.
    expect(executedEvents[0].stepId).toBe(stepId);
  });

});

describe('basic-wash negative cases', () => {
  it('an unknown product version cannot satisfy cleanse', async () => {
    loadSnapshotMock.mockResolvedValue(
      journeySnapshot({
        passportFacts: { pattern: 'coily' },
        products: [
          {
            ownerItemId: 'journey-owner-unknown',
            versionId: null,
            name: 'Unmatched manual shampoo',
            availability: 'available',
            revision: 1,
          },
        ],
      }),
    );
    const result = await generateTodayGuidance(request(), deps());
    expect(result.status).toBe('unsupported');
    if (result.status !== 'unsupported') return;
    expect(result.decision.steps).toEqual([]);
    expect(result.decision.omissions.join(' ')).toContain(
      `No verified available candidate provides required capability 'cleanse'`,
    );
    expect(result.decision.noPurchaseNeeded).toBe(null);
  });

  it('a wrong product version cannot satisfy cleanse', async () => {
    loadSnapshotMock.mockResolvedValue(
      journeySnapshot({
        passportFacts: { pattern: 'coily' },
        products: [
          {
            ownerItemId: 'journey-owner-wrong',
            versionId: WRONG_VERSION_ID,
            name: 'Journey shampoo (wrong version)',
            availability: 'available',
            revision: 1,
          },
        ],
      }),
    );
    const result = await generateTodayGuidance(request(), deps());
    expect(result.status).toBe('unsupported');
    if (result.status !== 'unsupported') return;
    expect(result.decision.steps).toEqual([]);
    expect(result.decision.omissions.join(' ')).toContain(
      `No verified available candidate provides required capability 'cleanse'`,
    );
  });
});
