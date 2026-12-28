import { createElement, type ReactElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SafetyContent } from '../../apps/mobile/src/safety/safety-content';
import { forgetSafetyDetails } from '../../apps/mobile/src/safety/safety-details';
import { safetyStopMemory } from '../../apps/mobile/src/safety/safety-stop-store';
import { SafetyStopLift } from '../../apps/mobile/src/safety/SafetyStopLift';
import { SafetyStopReport } from '../../apps/mobile/src/safety/SafetyStopReport';
import { SafetyStopScreen, type SafetyProductChoice } from '../../apps/mobile/src/safety/SafetyStopScreen';
import { flush, hasPressable, press, renderedText } from '../helpers/native-render';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  sessionOwner: '',
  report: vi.fn(),
  lift: vi.fn(),
  focused: [] as unknown[],
  ids: 0,
}));

vi.mock('react-native', () => {
  const host = (tag: string) => {
    function Host({ children, ...props }: { children?: unknown } & Record<string, unknown>) {
      return createElement(tag, props, children as never);
    }
    Host.displayName = `Mock${tag}`;
    return Host;
  };
  return {
    Image: host('img'), Pressable: host('button'), ScrollView: host('main'),
    StyleSheet: { create: (value: unknown) => value },
    Text: host('span'), TextInput: host('input'), View: host('div'),
    AccessibilityInfo: { setAccessibilityFocus: (node: unknown) => { mocks.focused.push(node); } },
    findNodeHandle: (node: unknown) => node,
  };
});
vi.mock('expo-crypto', () => ({
  randomUUID: () => `30000000-0000-4000-8000-${String(++mocks.ids).padStart(12, '0')}`,
}));
vi.mock('../../apps/mobile/src/client.ts', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: { id: mocks.sessionOwner }, access_token: 'synthetic-token' } }, error: null }) },
    // Like the real builder, the call accepts a per-request header.
    rpc: (...args: unknown[]) => {
      const call = mocks.rpc(...args);
      return Object.assign(call, { setHeader: () => call });
    },
  },
}));
vi.mock('../../apps/mobile/src/safety/use-safety-stop.ts', () => ({
  useSafetyStop: () => ({ report: mocks.report, lift: mocks.lift }),
}));

const content: SafetyContent = {
  version: 'test-1',
  approval: { author: 'A', reviewer: 'B', source: 'test', approvedAt: '2026-12-27' },
  signs: {
    'severe-burning': 'TEST burning',
    'swelling': 'TEST swelling',
    'breathing-difficulty': 'TEST breathing',
    'eye-exposure': 'TEST eye',
    'open-wound': 'TEST wound',
    'sudden-patchy-loss': 'TEST patchy',
  },
  urgentCare: 'TEST urgent care',
  savePrompt: 'TEST save?',
  liftConfirmation: 'TEST confirm lift',
};

const reportId = '40000000-0000-4000-8000-000000000001';
const executionId = '50000000-0000-4000-8000-000000000001';
const shelfProduct = '60000000-0000-4000-8000-000000000001';
const planProduct = '60000000-0000-4000-8000-000000000002';
const productChoices: SafetyProductChoice[] = [
  { userProductId: shelfProduct, label: 'Shelf oil', inPlan: false },
  { userProductId: planProduct, label: 'Plan shampoo', inPlan: true },
];
const SIGN = 'What you noticed: TEST swelling';
const CONFIRM = 'Stop my guidance';

let owner = '';
let owners = 0;
const tree: ReactTestRenderer[] = [];

function render(element: ReactElement): ReactTestRenderer {
  let renderer!: ReactTestRenderer;
  act(() => { renderer = create(element, { createNodeMock: node => node }); });
  tree.push(renderer);
  return renderer;
}

const screen = (id: string | null) =>
  createElement(SafetyStopScreen, { ownerId: owner, content, reportId: id, productChoices, executionId });

/** Reports one sign the way a person would, leaving it held for the stop screen. */
function reportSwelling(): void {
  const renderer = render(createElement(SafetyStopReport, {
    ownerId: owner, content, surface: 'plan', onCancel: vi.fn(), onStopped: vi.fn(),
  }));
  press(renderer, SIGN);
  press(renderer, CONFIRM);
  act(() => renderer.unmount());
}

const calls = () => mocks.rpc.mock.calls.map(call => call[0] as string);
const saved = () => mocks.rpc.mock.calls.find(call => call[0] === 'save_safety_stop_details')?.[1] as Record<string, unknown>;

function succeed(): void {
  mocks.rpc.mockImplementation(async (name: string, parameters: Record<string, unknown>) => ({
    data: name === 'consent_set'
      ? { purpose: parameters.p_purpose, granted: true, recordedAt: '2026-12-27T10:00:00+00:00' }
      : { reportId },
    error: null,
  }));
}

beforeAll(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); });
afterAll(() => { vi.unstubAllGlobals(); });
beforeEach(() => {
  tree.splice(0).forEach(renderer => act(() => renderer.unmount()));
  owner = `20000000-0000-4000-8000-${String(++owners).padStart(12, '0')}`;
  mocks.sessionOwner = owner;
  mocks.rpc.mockReset();
  mocks.report.mockReset().mockImplementation(async () => ({ reportId: null }));
  mocks.lift.mockReset().mockResolvedValue(undefined);
  mocks.focused.length = 0;
  succeed();
});

describe('SafetyStopReport', () => {
  const open = () => {
    const onCancel = vi.fn();
    const onStopped = vi.fn();
    const renderer = render(createElement(SafetyStopReport, {
      ownerId: owner, content, surface: 'check_in', onCancel, onStopped,
    }));
    return { renderer, onCancel, onStopped };
  };

  it('backing out without a sign calls report zero times', () => {
    const { renderer, onCancel, onStopped } = open();
    press(renderer, CONFIRM);
    press(renderer, 'Go back');
    expect(mocks.report).toHaveBeenCalledTimes(0);
    expect(onStopped).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('one tap on a sign then confirm stops, without waiting for the server', () => {
    mocks.report.mockImplementation(() => new Promise(() => undefined));
    const { renderer, onStopped } = open();
    press(renderer, SIGN);
    press(renderer, CONFIRM);
    press(renderer, CONFIRM);
    expect(mocks.report).toHaveBeenCalledTimes(1);
    expect(mocks.report).toHaveBeenCalledWith('check_in');
    expect(onStopped).toHaveBeenCalledTimes(1);
  });

  it('marks a chosen sign with more than colour, leaving its spoken name alone', () => {
    const { renderer } = open();
    expect(renderedText(renderer)).not.toContain('✓');
    press(renderer, SIGN);
    expect(renderedText(renderer)).toContain('✓ TEST swelling');
    expect(hasPressable(renderer, SIGN)).toBe(true);
  });

  it('a report that rejects still stops', async () => {
    mocks.report.mockRejectedValue(new Error('offline'));
    const { renderer, onStopped } = open();
    press(renderer, SIGN);
    press(renderer, CONFIRM);
    await flush();
    expect(onStopped).toHaveBeenCalledTimes(1);
  });
});

describe('SafetyStopScreen', () => {
  it('shows urgent-care wording first, as an alert, and gives it accessibility focus', () => {
    reportSwelling();
    mocks.focused.length = 0;
    const renderer = render(screen(reportId));
    expect(renderedText(renderer).startsWith(content.urgentCare)).toBe(true);
    const alert = renderer.root.find(node => typeof node.type === 'string' && node.props.accessibilityRole === 'alert');
    expect(alert.children).toEqual([content.urgentCare]);
    expect(mocks.focused).toHaveLength(1);
    expect((mocks.focused[0] as { props: { children: unknown } }).props.children).toBe(content.urgentCare);
  });

  it('asks about saving below the urgent-care wording and saves nothing while unanswered', async () => {
    reportSwelling();
    const renderer = render(screen(reportId));
    const shown = renderedText(renderer);
    expect(shown.indexOf(content.savePrompt)).toBeGreaterThan(shown.indexOf(content.urgentCare));
    await flush();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('saves nothing on no, and does not ask again', async () => {
    reportSwelling();
    const renderer = render(screen(reportId));
    press(renderer, 'No, do not save');
    await flush();
    expect(mocks.rpc).not.toHaveBeenCalled();
    const again = render(screen(reportId));
    expect(renderedText(again)).not.toContain(content.savePrompt);
  });

  it('does not ask when no signs are held, as on another device or after a restart', () => {
    const renderer = render(screen(reportId));
    expect(renderedText(renderer)).toBe(content.urgentCare);
  });

  it('on yes grants consent then saves, with not sure sending a null product', async () => {
    reportSwelling();
    const renderer = render(screen(reportId));
    press(renderer, 'Yes, save');
    await flush();
    expect(mocks.rpc).not.toHaveBeenCalled();
    press(renderer, 'Product: Not sure');
    await flush(8);
    expect(calls()).toEqual(['consent_set', 'save_safety_stop_details']);
    expect(mocks.rpc.mock.calls[0]?.[1]).toMatchObject({ p_purpose: 'safety_report_details', p_granted: true });
    expect(saved()).toEqual({
      p_report_id: reportId, p_signs: ['swelling'], p_user_product_id: null, p_execution_id: executionId,
    });
    expect(renderedText(renderer)).toContain('Saved to your account.');
  });

  it('lists plan products first and sends the chosen one', async () => {
    reportSwelling();
    const renderer = render(screen(reportId));
    press(renderer, 'Yes, save');
    const shown = renderedText(renderer);
    expect(shown.indexOf('Plan shampoo')).toBeLessThan(shown.indexOf('Shelf oil'));
    press(renderer, 'Product: Plan shampoo');
    await flush(8);
    expect(saved().p_user_product_id).toBe(planProduct);
  });

  it('holds a yes given offline until the report id arrives, without claiming it saved', async () => {
    reportSwelling();
    const renderer = render(screen(null));
    press(renderer, 'Yes, save');
    press(renderer, 'Product: Not sure');
    await flush();
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(renderedText(renderer)).toContain('Not saved yet');
    expect(renderedText(renderer)).not.toContain('Saved to your account.');
    await act(async () => { renderer.update(screen(reportId)); });
    await flush(8);
    expect(calls()).toEqual(['consent_set', 'save_safety_stop_details']);
    expect(renderedText(renderer)).toContain('Saved to your account.');
  });

  it('saves a held yes when the stop syncs while the screen is closed', async () => {
    reportSwelling();
    const renderer = render(screen(null));
    press(renderer, 'Yes, save');
    press(renderer, 'Product: Not sure');
    act(() => renderer.unmount());
    const memory = safetyStopMemory(owner);
    memory.snapshot = { status: 'stopped', enabled: true, pendingSync: false, reportId, lifts: 0 };
    await act(async () => { memory.listeners.forEach(listener => listener()); });
    await flush(8);
    expect(saved().p_report_id).toBe(reportId);
  });

  it('does not say saved when saving fails, and can try again', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: new Error('offline') });
    reportSwelling();
    const renderer = render(screen(reportId));
    press(renderer, 'Yes, save');
    press(renderer, 'Product: Not sure');
    await flush(8);
    expect(renderedText(renderer)).toContain('could not confirm');
    expect(renderedText(renderer)).not.toContain('Not saved');
    expect(renderedText(renderer)).not.toContain('Saved to your account.');
    succeed();
    press(renderer, 'Try again');
    await flush(8);
    expect(renderedText(renderer)).toContain('Saved to your account.');
    const grants = mocks.rpc.mock.calls.filter(call => call[0] === 'consent_set');
    expect(grants[1]?.[1]).toEqual(grants[0]?.[1]);
  });

  /** The server now has the stop: what the hook publishes once it has synced. */
  async function sync(): Promise<void> {
    const memory = safetyStopMemory(owner);
    memory.snapshot = { status: 'stopped', enabled: true, pendingSync: false, reportId, lifts: 0 };
    await act(async () => { memory.listeners.forEach(listener => listener()); });
    await flush(8);
  }

  function sayYes(id: string | null): ReactTestRenderer {
    reportSwelling();
    const renderer = render(screen(id));
    press(renderer, 'Yes, save');
    press(renderer, 'Product: Not sure');
    return renderer;
  }

  it('gives up on a consent request that never settles, and can try again', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      mocks.rpc.mockImplementation(() => new Promise(() => undefined));
      const renderer = sayYes(reportId);
      await flush(8);
      await act(async () => { vi.advanceTimersByTime(15_000); });
      await flush(8);
      expect(renderedText(renderer)).toContain('could not confirm');
      succeed();
      press(renderer, 'Try again');
      await flush(8);
      expect(renderedText(renderer)).toContain('Saved to your account.');
    } finally { vi.useRealTimers(); }
  });

  it('saves nothing when a yes given offline is taken back before the stop syncs', async () => {
    const renderer = sayYes(null);
    press(renderer, 'Do not save');
    await act(async () => { renderer.update(screen(reportId)); });
    await sync();
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(renderedText(renderer)).not.toContain('Not saved yet');
  });

  it('can give up after a failure, and nothing is sent later', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: new Error('offline') });
    const renderer = sayYes(reportId);
    await flush(8);
    press(renderer, 'Do not save');
    succeed();
    mocks.rpc.mockClear();
    await sync();
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(hasPressable(renderer, 'Try again')).toBe(false);
  });

  it('after consent is withdrawn, a held yes is not sent', async () => {
    const renderer = sayYes(null);
    act(() => forgetSafetyDetails(owner));
    await act(async () => { renderer.update(screen(reportId)); });
    await sync();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('after consent is withdrawn, no longer says it is saved', async () => {
    const renderer = sayYes(reportId);
    await flush(8);
    act(() => forgetSafetyDetails(owner));
    expect(renderedText(renderer)).toBe(content.urgentCare);
  });

  it('withdrawal while consent is being granted stops the save that would follow', async () => {
    let grant!: (value: unknown) => void;
    mocks.rpc.mockImplementation(() => new Promise(resolve => { grant = resolve; }));
    sayYes(reportId);
    await flush(8);
    act(() => forgetSafetyDetails(owner));
    await act(async () => {
      grant({ data: { purpose: 'safety_report_details', granted: true, recordedAt: '2026-12-27T10:00:00+00:00' }, error: null });
    });
    await flush(8);
    expect(calls()).toEqual(['consent_set']);
  });

  it('grants and saves nothing for an account that is no longer signed in', async () => {
    reportSwelling();
    mocks.sessionOwner = '20000000-0000-4000-8000-999999999999';
    const renderer = render(screen(reportId));
    press(renderer, 'Yes, save');
    press(renderer, 'Product: Not sure');
    await flush(8);
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(renderedText(renderer)).not.toContain('Saved to your account.');
  });
});

describe('SafetyStopLift', () => {
  const open = () => {
    const onLifted = vi.fn();
    const onCancel = vi.fn();
    const renderer = render(createElement(SafetyStopLift, { ownerId: owner, content, onLifted, onCancel }));
    return { renderer, onLifted, onCancel };
  };

  it('needs the confirmation checked', async () => {
    const { renderer, onLifted } = open();
    press(renderer, 'Lift the stop');
    await flush();
    expect(mocks.lift).not.toHaveBeenCalled();
    press(renderer, content.liftConfirmation);
    press(renderer, 'Lift the stop');
    await flush();
    expect(mocks.lift).toHaveBeenCalledTimes(1);
    expect(onLifted).toHaveBeenCalledTimes(1);
  });

  it('says the stop is still in place when lifting fails', async () => {
    mocks.lift.mockRejectedValue(new Error('offline'));
    const { renderer, onLifted } = open();
    press(renderer, content.liftConfirmation);
    press(renderer, 'Lift the stop');
    await flush();
    expect(onLifted).not.toHaveBeenCalled();
    expect(renderedText(renderer)).toContain('still in place');
    expect(hasPressable(renderer, 'Keep the stop')).toBe(true);
  });
});
