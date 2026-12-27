import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAllCheckInDrafts } from '../../apps/mobile/src/guidance/current-condition-state';

import type { ProtocolPreviewModel } from '../../apps/mobile/src/guidance/protocol-preview-model';
import { TodayGuidance } from '../../apps/mobile/src/TodayGuidance';
import {
  CHECK_IN_CONTINUE_LABEL,
  CHECK_IN_START_LABEL,
  TIME_INPUT_LABEL,
} from '../../apps/mobile/src/guidance/guidance-copy';

/**
 * J-02 returning-day owner boundary. Synthetic fixtures throughout: no real
 * product, hosted project or Garnier content. Both owners deliberately share
 * one request id so a controller keyed only on request identity (rather than
 * on owner) would accept the late response and fail this test.
 */
const mocks = vi.hoisted(() => ({
  generate: vi.fn(),
  recordRun: vi.fn(),
  preview: vi.fn(),
  executionStart: vi.fn(),
  executionTransition: vi.fn(),
  executionGetActive: vi.fn(),
  restoreAggregate: vi.fn(),
  heatAssessment: vi.fn(),
  heatReviewedCopy: vi.fn(),
}));

const SHARED_REQUEST_ID = '00000000-0000-4000-8000-000000000001';

vi.mock('react-native', () => {
  const host = (tag: string) => {
    function HostComponent({ children, ...props }: { children?: unknown } & Record<string, unknown>) {
      return createElement(tag, props, children as never);
    }
    HostComponent.displayName = `Mock${tag}`;
    return HostComponent;
  };
  return {
    Platform: { OS: 'web' },
    AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
    Pressable: host('button'),
    ScrollView: host('main'),
    StyleSheet: { create: (value: unknown) => value },
    Text: host('span'),
    TextInput: host('input'),
    View: host('div'),
  };
});

vi.mock('../../apps/mobile/src/client', () => ({
  supabase: null,
  secureStorage: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));
vi.mock('expo-crypto', () => ({ randomUUID: () => SHARED_REQUEST_ID }));

vi.mock('../../apps/mobile/src/guidance/today-guidance-server-api', () => ({
  requestTodayGuidance: mocks.generate,
  hasMatchingTrustedReceipt: () => false,
}));
vi.mock('../../apps/mobile/src/guidance/recommendation-run-api', () => ({
  recordRecommendationRun: mocks.recordRun,
}));
vi.mock('../../apps/mobile/src/guidance/protocol-preview-model', () => ({
  buildProtocolPreview: mocks.preview,
}));
vi.mock('../../apps/mobile/src/heat-coach-api', () => ({
  getHeatCoachAssessment: mocks.heatAssessment,
  getHeatCoachReviewedCopy: mocks.heatReviewedCopy,
}));
vi.mock('../../apps/mobile/src/guidance/protocol-execution-api', () => ({
  startProtocolExecution: mocks.executionStart,
  transitionProtocolExecution: mocks.executionTransition,
  getActiveProtocolExecution: mocks.executionGetActive,
  getActiveExecutionWithDecision: mocks.restoreAggregate,
}));
vi.mock('../../apps/mobile/src/shelf-api', () => ({
  listUserProducts: vi.fn(async () => ({ items: [], nextCursor: null })),
  getUserProduct: vi.fn(async () => null),
}));

const AS_OF = '2026-10-11T09:00:00.000Z';
const MARK = { a: 'Owner-A shampoo', b: 'Owner-B shampoo' } as const;

function readyResult(mark: 'a' | 'b') {
  return {
    status: 'ready',
    requestId: SHARED_REQUEST_ID,
    asOf: AS_OF,
    engineVersion: '1',
    bundleId: 'bundle-synthetic',
    bundleVersion: '1',
    inputFingerprint: mark === 'a' ? 'a'.repeat(64) : 'b'.repeat(64),
    decision: {
      status: 'ready',
      requestId: SHARED_REQUEST_ID,
      confidence: 'moderate',
      noPurchaseNeeded: true,
      steps: [
        {
          stepId: 'step-1',
          position: 1,
          action: 'apply',
          productId: `product-${mark}`,
          productVersionId: `version-${mark}`,
          toolId: null,
          toolVersionId: null,
          waitSeconds: null,
          rinse: null,
          reasons: [`Synthetic rule for ${MARK[mark]}`],
        },
      ],
      omissions: [],
      alternatives: [],
      missingInputs: [],
      audit: {
        requestId: SHARED_REQUEST_ID,
        engineVersion: '1',
        evaluatedRules: [],
        conflicts: [],
        rankedCandidates: [],
        rejectedCandidates: [],
        restrictions: [],
        missingInputs: [],
      },
    },
    input: {
      requestId: SHARED_REQUEST_ID,
      asOf: AS_OF,
      goal: 'basic_wash',
      profileFacts: { naturalPattern: 'curly' },
      historyFacts: {},
      environmentFacts: {},
      products: [
        {
          productId: `product-${mark}`,
          versionId: `version-${mark}`,
          name: MARK[mark],
          owned: true,
          available: true,
          verifiedCapabilities: ['cleanse'],
        },
      ],
      tools: [],
      rules: [],
    },
  };
}

function previewFor(input: { context: { products: readonly { name: string }[] } }): ProtocolPreviewModel {
  const name = input.context.products[0]?.name;
  const isA = name === MARK.a;
  return {
    status: 'ready',
    route: {
      summary: isA ? 'A-only route summary' : 'B eligible route summary',
      goal: 'Basic wash',
    },
    ownedItems: [{ kind: 'product', name: name ?? 'Synthetic product', available: true, owned: true }],
    steps: [
      {
        position: 1,
        action: 'apply',
        item: { kind: 'product', name: name ?? 'Synthetic product', available: true, owned: true },
        waitSeconds: null,
        rinse: null,
        reason: isA ? 'A-only explanation' : 'B explanation',
      },
    ],
    // Required by the preview model although ProtocolPreview derives its own
    // reason lines from steps; kept in sync with step reason on purpose.
    reasons: [{ step: 1, text: isA ? 'A-only explanation' : 'B explanation' }],
    confidence: { level: 'moderate', limitedBecause: [] },
    evidence: [],
    limitations: [{ text: isA ? 'A-only context marker' : 'B context marker' }],
    alternatives: [],
    noPurchaseNeeded: true,
  };
}

function text(renderer: ReactTestRenderer): string {
  return JSON.stringify(renderer.toJSON()).toLowerCase();
}

function button(renderer: ReactTestRenderer, label: string) {
  return renderer.root.find(
    node => node.type === 'button' && node.props.accessibilityLabel === label,
  );
}

function hasButton(renderer: ReactTestRenderer, label: string): boolean {
  return renderer.root.findAll(
    node => node.type === 'button' && node.props.accessibilityLabel === label,
  ).length > 0;
}

async function render(ownerId: string): Promise<ReactTestRenderer> {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(createElement(TodayGuidance, { ownerId, onNavigate: vi.fn() as never }));
    await Promise.resolve();
  });
  return renderer;
}

async function press(renderer: ReactTestRenderer, label: string): Promise<void> {
  await act(async () => {
    button(renderer, label).props.onPress();
    await Promise.resolve();
  });
}

async function completeCheckIn(renderer: ReactTestRenderer): Promise<void> {
  if (hasButton(renderer, CHECK_IN_START_LABEL)) await press(renderer, CHECK_IN_START_LABEL);
  const concern = button(renderer, 'Dryness');
  if (concern.props.accessibilityState?.checked !== true) await press(renderer, 'Dryness');
  const time = renderer.root.find(
    node => node.type === 'input' && node.props.accessibilityLabel === TIME_INPUT_LABEL,
  );
  await act(async () => {
    time.props.onChangeText('20');
    await Promise.resolve();
  });
  await press(renderer, CHECK_IN_CONTINUE_LABEL);
}

const originalConsoleError = console.error.bind(console);
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.spyOn(console, 'error').mockImplementation((message?: unknown, ...rest: unknown[]) => {
    if (String(message).includes('react-test-renderer is deprecated')) return;
    originalConsoleError(message, ...rest);
  });
});
afterAll(() => vi.restoreAllMocks());
beforeEach(() => {
  clearAllCheckInDrafts();
  vi.clearAllMocks();
  mocks.generate.mockResolvedValue({ status: 'content_pending' });
  mocks.recordRun.mockResolvedValue({ requestId: SHARED_REQUEST_ID });
  mocks.restoreAggregate.mockResolvedValue(null);
  mocks.executionGetActive.mockResolvedValue(null);
  mocks.preview.mockImplementation(previewFor);
});

describe('J-02 returning-day owner boundary', () => {
  it('never paints a late owner-A route, context, product name or explanation after switching to owner B', async () => {
    let resolveA: (value: unknown) => void = () => undefined;
    mocks.generate.mockImplementationOnce(
      () => new Promise(resolve => { resolveA = resolve; }),
    );

    const renderer = await render('owner-a');
    await completeCheckIn(renderer);
    await act(async () => {
      button(renderer, 'Generate my plan').props.onPress();
      await Promise.resolve();
    });
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    expect(mocks.generate.mock.calls[0]?.[0].requestId).toBe(SHARED_REQUEST_ID);

    // No key change: the same mounted controller receives a new owner prop.
    await act(async () => {
      renderer.update(createElement(TodayGuidance, { ownerId: 'owner-b', onNavigate: vi.fn() as never }));
      await Promise.resolve();
    });
    expect(hasButton(renderer, CHECK_IN_START_LABEL)).toBe(true);

    await act(async () => {
      resolveA(readyResult('a'));
      await Promise.resolve();
    });

    const out = text(renderer);
    expect(out).not.toContain('a-only route summary');
    expect(out).not.toContain(MARK.a.toLowerCase());
    expect(out).not.toContain('a-only explanation');
    expect(out).not.toContain('a-only context marker');
    expect(hasButton(renderer, CHECK_IN_START_LABEL)).toBe(true);
    expect(
      mocks.preview.mock.calls.some(call => call[0]?.context?.products?.[0]?.name === MARK.a),
    ).toBe(false);

    await act(async () => { renderer.unmount(); });
  });

  it('lets owner B obtain and display its own eligible result after the switch', async () => {
    let resolveA: (value: unknown) => void = () => undefined;
    mocks.generate.mockImplementationOnce(
      () => new Promise(resolve => { resolveA = resolve; }),
    );

    const renderer = await render('owner-a');
    await completeCheckIn(renderer);
    await press(renderer, 'Generate my plan');
    await act(async () => {
      renderer.update(createElement(TodayGuidance, { ownerId: 'owner-b', onNavigate: vi.fn() as never }));
      await Promise.resolve();
    });
    await act(async () => {
      resolveA(readyResult('a'));
      await Promise.resolve();
    });

    mocks.generate.mockImplementationOnce(async () => readyResult('b'));
    await completeCheckIn(renderer);
    await press(renderer, 'Generate my plan');
    expect(mocks.generate).toHaveBeenCalledTimes(2);
    expect(mocks.generate.mock.calls[1]?.[0].requestId).toBe(SHARED_REQUEST_ID);

    const out = text(renderer);
    expect(out).toContain('b eligible route summary');
    expect(out).toContain(MARK.b.toLowerCase());
    expect(out).toContain('b explanation');
    expect(out).not.toContain('a-only route summary');
    expect(out).not.toContain(MARK.a.toLowerCase());
    expect(
      mocks.preview.mock.calls.some(call => call[0]?.context?.products?.[0]?.name === MARK.b),
    ).toBe(true);

    await act(async () => { renderer.unmount(); });
  });
});
