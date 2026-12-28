import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hasMatchingTrustedReceipt, requestTodayGuidance } from '../../apps/mobile/src/guidance/today-guidance-server-api';

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('../../apps/mobile/src/client', () => ({ supabase: { functions: { invoke: mocks.invoke } } }));

const command = {
  requestId: '00000000-0000-4000-8000-000000000001',
  goalId: 'basic_wash' as const,
  currentCondition: {
    observedAt: '2026-10-29T09:00:00.000Z',
    concerns: ['dryness'],
    goal: 'basic_wash',
    availableMinutes: 20,
  },
} satisfies Parameters<typeof requestTodayGuidance>[0];

const binding = {
  assessmentId: '00000000-0000-4000-8000-000000000002',
  sourceFingerprint: `sha256:${'a'.repeat(64)}`,
  publicationId: '00000000-0000-4000-8000-000000000003',
  publicationDigest: `sha256:${'b'.repeat(64)}`,
};

function readyResponse(heatAssessmentBinding: unknown) {
  return {
    status: 'ready', requestId: command.requestId, asOf: command.currentCondition.observedAt,
    engineVersion: '1', bundleId: 'fixture', bundleVersion: '1', inputFingerprint: 'c'.repeat(64),
    input: { requestId: command.requestId, asOf: command.currentCondition.observedAt, goal: 'basic_wash',
      profileFacts: {}, products: [], tools: [], historyFacts: {}, environmentFacts: {}, rules: [] },
    audit: {
      outcomeKinds: ['insufficient_verified_information'],
      ownerCopy: {
        summary: 'Some items need attention in Product verification.',
        items: ['Product version cannot be verified.'],
        categories: ['product'],
      },
      gapCount: 1,
    },
    decision: { status: 'ready', requestId: command.requestId, confidence: 'high', noPurchaseNeeded: true,
      steps: [{ stepId: 'step-1', position: 1, action: 'wait', productId: null, productVersionId: null,
        toolId: null, toolVersionId: null, waitSeconds: 30, rinse: null, reasons: ['fixture'] }],
      omissions: [], alternatives: [], missingInputs: [],
      audit: { requestId: command.requestId, engineVersion: '1', evaluatedRules: [], conflicts: [],
        rankedCandidates: [], rejectedCandidates: [], restrictions: [], missingInputs: [] },
      heatAssessmentBinding },
    receipt: { id: '00000000-0000-4000-8000-000000000004', requestId: command.requestId,
      inputFingerprint: 'c'.repeat(64), status: 'ready' },
  };
}

function heatedReadyResponse() {
  const response = readyResponse(binding);
  return {
    ...response,
    decision: {
      ...response.decision,
      steps: [{ stepId: 'heat-step', position: 1, action: 'heat', productId: null, productVersionId: null,
        toolId: '00000000-0000-4000-8000-000000000005',
        toolVersionId: '00000000-0000-4000-8000-000000000006', waitSeconds: null, rinse: null, reasons: [],
        heatActionRef: { publicationId: binding.publicationId, publicationDigest: binding.publicationDigest },
        heatPrescription: { method: 'heated-air', temperature: { value: 160, unit: 'C' }, setting: 'Medium',
          passes: 2, durationMinutes: 15, zones: [{ region: 'crown', segment: 'ends' }] } }],
    },
  };
}

beforeEach(() => mocks.invoke.mockReset());

describe('authenticated Today guidance request', () => {
  it('sends only the request id, goal and current check-in', async () => {
    mocks.invoke.mockResolvedValue({ data: { status: 'content_pending' }, error: null });
    expect(await requestTodayGuidance(command)).toEqual({ status: 'content_pending' });
    expect(mocks.invoke).toHaveBeenCalledWith('today-guidance', { body: command });
    expect(mocks.invoke.mock.calls[0][1].body).not.toHaveProperty('ownerId');
    expect(mocks.invoke.mock.calls[0][1].body).not.toHaveProperty('decision');
  });

  it('reports a safety stop, carrying nothing else from the response', async () => {
    mocks.invoke.mockResolvedValue({ data: { status: 'safety_stop', decision: {} }, error: null });
    expect(await requestTodayGuidance(command)).toEqual({ status: 'safety_stop' });
  });

  it('fails closed on transport or malformed responses', async () => {
    mocks.invoke.mockResolvedValueOnce({ data: null, error: new Error('offline') });
    await expect(requestTodayGuidance(command)).rejects.toThrow('could not be loaded');
    mocks.invoke.mockResolvedValueOnce({ data: { status: 'ready' }, error: null });
    await expect(requestTodayGuidance(command)).rejects.toThrow();
  });

  it('sends only an optional assessment ID with the intent and rejects invalid IDs', async () => {
    mocks.invoke.mockResolvedValue({ data: { status: 'content_pending' }, error: null });
    const withAssessment = { ...command, assessmentId: binding.assessmentId };
    await requestTodayGuidance(withAssessment);
    expect(mocks.invoke).toHaveBeenCalledWith('today-guidance', { body: withAssessment });
    await expect(requestTodayGuidance({ ...command, assessmentId: 'not-an-id' })).rejects.toThrow();
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
  });

  it('preserves only a valid immutable assessment binding on a ready decision', async () => {
    mocks.invoke.mockResolvedValue({ data: readyResponse(binding), error: null });
    const result = await requestTodayGuidance({ ...command, assessmentId: binding.assessmentId });
    expect(result.status).toBe('ready');
    if (result.status !== 'ready') throw new Error('Expected ready result');
    expect(result.decision.heatAssessmentBinding).toEqual(binding);
    expect(hasMatchingTrustedReceipt(result)).toBe(true);
    expect(hasMatchingTrustedReceipt({ ...result, receipt: undefined })).toBe(false);
    expect(hasMatchingTrustedReceipt({ ...result, receipt: { ...result.receipt!, requestId: binding.assessmentId } })).toBe(false);
    expect(hasMatchingTrustedReceipt({ ...result, receipt: { ...result.receipt!, inputFingerprint: 'd'.repeat(64) } })).toBe(false);
    expect(hasMatchingTrustedReceipt({ ...result, decision: { ...result.decision, requestId: binding.assessmentId } })).toBe(false);
  });

  it('preserves the trusted assessed heat reference and prescription from the server', async () => {
    mocks.invoke.mockResolvedValue({ data: heatedReadyResponse(), error: null });
    const result = await requestTodayGuidance({ ...command, assessmentId: binding.assessmentId });
    expect(result.status).toBe('ready');
    if (result.status !== 'ready') throw new Error('Expected ready result');
    expect(result.decision.steps[0]).toMatchObject({ action: 'heat',
      heatActionRef: { publicationId: binding.publicationId, publicationDigest: binding.publicationDigest },
      heatPrescription: { method: 'heated-air', temperature: { value: 160, unit: 'C' }, setting: 'Medium',
        passes: 2, durationMinutes: 15, zones: [{ region: 'crown', segment: 'ends' }] } });
  });

  it('rejects an incomplete server heat prescription instead of stripping its fields', async () => {
    const response = heatedReadyResponse();
    const malformed = { ...response, decision: { ...response.decision,
      steps: [{ ...response.decision.steps[0]!, heatPrescription: { ...response.decision.steps[0]!.heatPrescription, temperature: null } }] } };
    mocks.invoke.mockResolvedValue({ data: malformed, error: null });
    await expect(requestTodayGuidance({ ...command, assessmentId: binding.assessmentId })).rejects.toThrow();
  });

  it('rejects additional fields inside nested heat zones', async () => {
    const response = heatedReadyResponse();
    const malformed = { ...response, decision: { ...response.decision,
      steps: [{ ...response.decision.steps[0]!, heatPrescription: { ...response.decision.steps[0]!.heatPrescription,
        zones: [{ region: 'crown', segment: 'ends', internal: true }] } }] } };
    mocks.invoke.mockResolvedValue({ data: malformed, error: null });
    await expect(requestTodayGuidance({ ...command, assessmentId: binding.assessmentId })).rejects.toThrow();
  });

  it('accepts reviewed setup and nonready decisions without trusting a ready receipt', async () => {
    mocks.invoke.mockResolvedValueOnce({ data: { status: 'needs_setup', missing: [], setup: [] }, error: null });
    const setup = await requestTodayGuidance(command);
    expect(setup).toEqual({ status: 'needs_setup', missing: [], setup: [] });
    expect(hasMatchingTrustedReceipt(setup)).toBe(false);
    for (const status of ['needs_input', 'rule_conflict', 'unsupported'] as const) {
      const base = readyResponse(undefined);
      mocks.invoke.mockResolvedValueOnce({ data: {
        ...base, status, decision: { ...base.decision, status }, receipt: undefined,
      }, error: null });
      const result = await requestTodayGuidance(command);
      expect(result.status).toBe(status);
      expect(hasMatchingTrustedReceipt(result)).toBe(false);
    }
  });

  it('rejects mismatched provenance, nonready bindings and forged receipts', async () => {
    const base = readyResponse(undefined);
    const invalid = [
      { ...base, requestId: binding.assessmentId },
      { ...base, decision: { ...base.decision, requestId: binding.assessmentId } },
      { ...base, decision: { ...base.decision, status: 'needs_input' } },
      { ...base, receipt: { ...base.receipt, requestId: binding.assessmentId } },
      { ...base, receipt: { ...base.receipt, inputFingerprint: 'd'.repeat(64) } },
      { ...base, status: 'needs_input', decision: { ...base.decision, status: 'needs_input', heatAssessmentBinding: binding } },
      { ...base, status: 'unexpected', decision: { ...base.decision, status: 'needs_input' } },
    ];
    for (const data of invalid) {
      mocks.invoke.mockResolvedValueOnce({ data, error: null });
      await expect(requestTodayGuidance(command)).rejects.toThrow();
    }
  });

  it('rejects malformed or verdict-carrying assessment bindings', async () => {
    for (const malformed of [
      { ...binding, assessmentId: 'other-owner' },
      { ...binding, sourceFingerprint: 'a'.repeat(64) },
      { ...binding, state: 'appropriate' },
    ]) {
      mocks.invoke.mockResolvedValueOnce({ data: readyResponse(malformed), error: null });
      await expect(requestTodayGuidance(command)).rejects.toThrow();
    }
  });

  it('requires a ready binding to name exactly the requested assessment', async () => {
    mocks.invoke.mockResolvedValueOnce({ data: readyResponse(binding), error: null });
    await expect(requestTodayGuidance(command)).rejects.toThrow();
    mocks.invoke.mockResolvedValueOnce({ data: readyResponse({ ...binding, assessmentId: '00000000-0000-4000-8000-000000000005' }), error: null });
    await expect(requestTodayGuidance({ ...command, assessmentId: binding.assessmentId })).rejects.toThrow();
    mocks.invoke.mockResolvedValueOnce({ data: readyResponse(undefined), error: null });
    await expect(requestTodayGuidance({ ...command, assessmentId: binding.assessmentId })).rejects.toThrow();
  });

  it('passes only the neutral owner copy and gap count through the client boundary', async () => {
    mocks.invoke.mockResolvedValueOnce({ data: readyResponse(undefined), error: null });
    const result = await requestTodayGuidance(command);
    expect(result.status).toBe('ready');
    if (result.status !== 'ready') throw new Error('Expected a ready result');
    expect(result.audit).toEqual({
      ownerCopy: {
        summary: 'Some items need attention in Product verification.',
        items: ['Product version cannot be verified.'],
        categories: ['product'],
      },
      gapCount: 1,
    });
    expect(result.audit).not.toHaveProperty('outcomeKinds');
  });

  it('rejects an advisory that carries internal diagnostics or extra fields', async () => {
    const base = readyResponse(undefined);
    const withDiagnostics = {
      ...base,
      audit: {
        ...base.audit,
        internalDiagnostics: [{ code: 'PRODUCT_MANUAL', detail: 'secret-owner-item' }],
      },
    };
    mocks.invoke.mockResolvedValueOnce({ data: withDiagnostics, error: null });
    await expect(requestTodayGuidance(command)).rejects.toThrow();
  });

  it('rejects an advisory whose gap count disagrees with its owner copy', async () => {
    const base = readyResponse(undefined);
    const inconsistent = {
      ...base,
      audit: { ...base.audit, gapCount: 0 },
    };
    mocks.invoke.mockResolvedValueOnce({ data: inconsistent, error: null });
    await expect(requestTodayGuidance(command)).rejects.toThrow();
  });
});
