import { createElement, type ReactElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';

import { CueCheckJourney } from '../../apps/mobile/src/CueCheckJourney';
import { CUE_QUESTIONS } from '../../apps/mobile/src/cue-check-copy';
import {
  CHECK_IN_CONTINUE_LABEL,
  CHECK_IN_START_LABEL,
  EXECUTION_PAUSE_LABEL,
  EXECUTION_RESUME_LABEL,
  EXECUTION_RETRY_LABEL,
  EXECUTION_START_LABEL,
  GENERATE_LABEL,
  SAVE_FAILED,
  TIME_INPUT_LABEL,
} from '../../apps/mobile/src/guidance/guidance-copy';
import { clearAllCheckInDrafts, loadCheckInDraft } from '../../apps/mobile/src/guidance/current-condition-state';
import { ProtocolExecution } from '../../apps/mobile/src/ProtocolExecution';
import { Records } from '../../apps/mobile/src/records';
import { HeatCoachError, mapHeatCoachServerMessage } from '../../apps/mobile/src/heat-coach-errors';
import { ProgrammeError } from '../../apps/mobile/src/programme-errors';
import { TodayGuidance } from '../../apps/mobile/src/TodayGuidance';
import { flush, hasPressable, labelsOf, press, renderedText, type } from '../helpers/native-render';
import { createFakeCueServer } from './support/cue-check-fake-server';
import { createFakeProgrammeServer, PRODUCTION_SEED, REVIEWED_SEED } from './support/programme-fake-server';
import { emitAppStateChange } from './support/rn-mock';

const RUN_ID = '11111111-1111-4111-8111-111111111111';
const EXECUTION_ID = '22222222-2222-4222-8222-222222222222';
const REPORT_ID = '33333333-3333-4333-8333-333333333333';
const PLAN_PRODUCT = '44444444-4444-4444-8444-444444444444';
const SHELF_PRODUCT = '55555555-5555-4555-8555-555555555555';
const T0 = '2026-12-27T10:00:00+00:00';
const LIFTED = '2026-12-27T11:00:00+00:00';
const URGENT = 'TEST urgent care';
const REPORT = 'Report a warning sign';
const SIGN = 'What you noticed: TEST swelling';
const STOP = 'Stop my guidance';

const mocks = vi.hoisted(() => {
  const values = new Map<string, string>();
  return {
    values,
    approved: { value: true },
    sessionOwner: { value: '' },
    rpc: vi.fn(),
    signOut: vi.fn(),
    generate: vi.fn(),
    recordRun: vi.fn(),
    start: vi.fn(),
    transition: vi.fn(),
    restore: vi.fn(),
    shelf: vi.fn(),
    assessHeat: vi.fn(),
    readHeat: vi.fn(),
    programmes: { api: null as null | Record<string, (value: unknown) => Promise<unknown>> },
    brokenReads: { value: false },
  };
});

vi.mock('react-native', async () => (await import('./support/rn-mock')).rnMock);
vi.mock('expo-crypto', async () => (await import('./support/expo-crypto-mock')).expoCryptoMock);
vi.mock('../../apps/mobile/src/client.ts', () => ({
  RECOVERY_KEY: 'strandcue-recovery',
  secureStorage: {
    getItem: async (key: string) => {
      if (mocks.brokenReads.value && key.startsWith('strandcue-safety-stop')) throw new Error('keystore busy');
      return mocks.values.get(key) ?? null;
    },
    setItem: async (key: string, value: string) => { mocks.values.set(key, value); },
    removeItem: async (key: string) => { mocks.values.delete(key); },
  },
  supabase: {
    auth: {
      signOut: mocks.signOut,
      getSession: async () => ({ data: { session: { user: { id: mocks.sessionOwner.value }, access_token: 'synthetic-token' } }, error: null }),
    },
    from: () => ({ select: () => ({ maybeSingle: async () => ({ data: { username: 'owner_a' }, error: null }) }) }),
    // Like the real builder, the call accepts a per-request header.
    rpc: (...args: unknown[]) => {
      const call = mocks.rpc(...args);
      return Object.assign(call, { setHeader: () => call });
    },
  },
}));
vi.mock('../../apps/mobile/src/safety/safety-content.ts', async importOriginal => {
  const original = await importOriginal<typeof import('../../apps/mobile/src/safety/safety-content')>();
  return {
    ...original,
    CURRENT_SAFETY_CONTENT: {
      ...original.CURRENT_SAFETY_CONTENT,
      get approval() {
        return mocks.approved.value ? { author: 'A', reviewer: 'B', source: 'test', approvedAt: '2026-12-27' } : null;
      },
      get urgentCare() { return mocks.approved.value ? 'TEST urgent care' : original.CURRENT_SAFETY_CONTENT.urgentCare; },
      get liftConfirmation() { return mocks.approved.value ? 'TEST confirm lift' : original.CURRENT_SAFETY_CONTENT.liftConfirmation; },
      savePrompt: 'TEST save?',
      signs: Object.fromEntries(Object.entries(original.CURRENT_SAFETY_CONTENT.signs)
        .map(([sign, words]) => [sign, words.replace('PLACEHOLDER:', 'TEST')])),
    },
  };
});
vi.mock('../../apps/mobile/src/guidance/today-guidance-server-api.ts', () => ({
  requestTodayGuidance: mocks.generate,
  hasMatchingTrustedReceipt: (result: { receipt?: unknown }) => result.receipt !== undefined,
}));
vi.mock('../../apps/mobile/src/guidance/recommendation-run-api.ts', () => ({ recordRecommendationRun: mocks.recordRun }));
vi.mock('../../apps/mobile/src/guidance/protocol-execution-api.ts', () => ({
  startProtocolExecution: mocks.start,
  transitionProtocolExecution: mocks.transition,
  getActiveProtocolExecution: vi.fn(async () => null),
  getActiveExecutionWithDecision: mocks.restore,
  isGuidanceRunWithdrawn: vi.fn(async () => false),
  listProtocolExecutions: vi.fn(async () => ({ items: [], nextCursor: null })),
}));
vi.mock('../../apps/mobile/src/shelf-api.ts', () => ({
  listUserProducts: mocks.shelf,
  getUserProduct: vi.fn(async () => null),
}));
vi.mock('../../apps/mobile/src/heat-coach-api.ts', () => ({
  getCurrentHeatCoachPublication: async () => ({
    publicationId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', publicationDigest: `sha256:${'a'.repeat(64)}`,
  }),
  createHeatCoachAssessment: mocks.assessHeat,
  getHeatCoachAssessment: mocks.readHeat,
  getHeatCoachReviewedCopy: async ({ assessmentId, publicationId, publicationDigest }: Record<string, string>) => ({ assessmentId, publicationId, publicationDigest, copy: [
    { copyKey: 'heat.limitations', text: 'TEST heat limits' }, { copyKey: 'heat.reason', text: 'TEST heat advice' },
  ] }),
}));
vi.mock('../../apps/mobile/src/tool-api.ts', () => ({
  listUserTools: async () => ({ items: [], nextCursor: null }), getUserTool: async () => null,
}));
vi.mock('../../apps/mobile/src/programme-api.ts', () => Object.fromEntries(
  ['enrolProgramme', 'changeProgramme', 'listProgrammes', 'getProgramme'].map(name =>
    [name, (value: unknown) => mocks.programmes.api![name]!(value)])));
vi.mock('../../apps/mobile/src/weather/WeatherContextCard.tsx', () => ({ WeatherContextCard: () => 'WEATHER CARD' }));
vi.mock('../../apps/mobile/src/passport-api.ts', () => ({ loadPassport: vi.fn(async () => null), savePassport: vi.fn() }));
vi.mock('../../apps/mobile/src/activities.tsx', () => ({ Activities: () => null }));
vi.mock('../../apps/mobile/src/shelf.tsx', () => ({ Shelf: () => 'SHELF SCREEN' }));
vi.mock('../../apps/mobile/src/tools.tsx', () => ({ Tools: () => null }));
vi.mock('../../apps/mobile/src/screens/ExportScreen.tsx', () => ({ ExportScreen: () => 'EXPORT SCREEN' }));
vi.mock('../../apps/mobile/src/screens/DeletionScreen.tsx', () => ({ DeletionScreen: () => 'DELETION SCREEN' }));
vi.mock('../../apps/mobile/src/reminder-owner-lifecycle.ts', () => ({ clearReminderOwnerState: vi.fn(async () => undefined) }));

const LIFT_CHANGED = 'The stop was not lifted. There may be a newer report. Check how you are now, then tick the box and try again.';
const LIFT_UNCONFIRMED = 'We could not confirm that the stop was lifted. Treat it as still in place. Check your connection and try again.';

/** A small stand-in for the database: a stop ends the running plan, as it does there. */
const server = { online: true, enabled: true, open: false, planRunning: false, lastLiftedAt: null as string | null, reports: 0 };
const state = () => ({ enabled: server.enabled, open: server.open, openSince: server.open ? T0 : null,
  lastLiftedAt: server.lastLiftedAt, reports: server.reports });
const answer = async (name: string, args: Record<string, unknown> = {}) => {
  if (!server.online) return { data: null, error: new Error('network down') };
  if (name === 'get_safety_stop_state') return { data: state(), error: null };
  if (name === 'record_safety_stop') {
    if (!server.enabled) return { data: null, error: new Error('safety-stop-disabled') };
    server.open = true;
    server.planRunning = false;
    server.reports += 1;
    return { data: { reportId: REPORT_ID, added: true, state: state() }, error: null };
  }
  if (name === 'lift_safety_stops') {
    if (args.p_seen_reports !== server.reports) return { data: null, error: { message: 'safety-stop-changed' } };
    server.open = false;
    server.lastLiftedAt = LIFTED;
    // As in the database: a lift also ends a plan the server never stopped.
    server.planRunning = false;
    return { data: { lifted: 1, state: state() }, error: null };
  }
  if (name === 'consent_set') return { data: { purpose: args.p_purpose, granted: true, recordedAt: T0 }, error: null };
  if (name === 'save_safety_stop_details') return { data: { reportId: REPORT_ID }, error: null };
  if (name === 'consent_list') return { data: {}, error: null };
  return { data: null, error: null };
};

function decision() {
  const step = (stepId: string, position: number, action: string, productId: string | null) => ({
    stepId, position, action, productId, productVersionId: null, toolId: null, toolVersionId: null,
    waitSeconds: null, rinse: null, reasons: ['rule a@1 requires it'],
  });
  return {
    status: 'ready', requestId: RUN_ID, confidence: 'moderate', noPurchaseNeeded: true,
    steps: [step('step-1', 1, 'apply', PLAN_PRODUCT), step('step-2', 2, 'rinse', null)],
    omissions: [], alternatives: [], missingInputs: [],
    audit: {
      requestId: RUN_ID, engineVersion: '1', evaluatedRules: [], conflicts: [], rankedCandidates: [],
      rejectedCandidates: [], restrictions: [], missingInputs: [],
    },
  };
}
function receipt(status = 'in_progress') {
  return {
    executionId: EXECUTION_ID, recommendationRunId: RUN_ID, status, revision: 2, updatedAt: T0, createdAt: T0,
    execution: {
      executionId: EXECUTION_ID, recommendationRunId: RUN_ID, startedAt: T0, updatedAt: T0, status,
      steps: decision().steps.map(planned => ({
        stepId: planned.stepId, position: planned.position, planned, state: 'pending',
        confirmedAt: null, waitStartedAt: null, deviation: null,
      })),
      finishedAt: null, closeReason: null,
    },
  };
}
const context = () => ({
  requestId: RUN_ID, asOf: T0, goal: 'basic_wash', profileFacts: {}, products: [], tools: [],
  historyFacts: {}, environmentFacts: {}, rules: [],
});
const running = (status = 'in_progress') => ({
  execution: receipt(status),
  run: {
    requestId: RUN_ID, inputFingerprint: 'a'.repeat(64), asOf: T0, engineVersion: '1', bundleId: 'b', bundleVersion: '1',
    status: 'ready', input: context(), decision: decision(), trusted: true, createdAt: T0,
  },
  storedDecision: decision(),
});
const ready = () => ({
  status: 'ready', requestId: RUN_ID, inputFingerprint: 'a'.repeat(64), asOf: T0, engineVersion: '1',
  bundleId: 'b', bundleVersion: '1', input: context(), decision: decision(), receipt: { id: RUN_ID },
});
const shelfItem = (id: string, manualName: string) => ({ id, manualName, availability: 'available' });

let owner = '';
let owners = 0;
const tree: ReactTestRenderer[] = [];
const scrollTo = vi.fn();
async function render(element: ReactElement): Promise<ReactTestRenderer> {
  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = create(element, { createNodeMock: () => ({ scrollTo }) }); });
  await flush(12);
  tree.push(renderer);
  return renderer;
}
const today = () => render(createElement(TodayGuidance, { ownerId: owner, onNavigate: () => undefined }));
async function tap(renderer: ReactTestRenderer, label: string) {
  press(renderer, label);
  await flush(12);
}
async function report(renderer: ReactTestRenderer) {
  await tap(renderer, REPORT);
  await tap(renderer, SIGN);
  await tap(renderer, STOP);
}
async function lift(renderer: ReactTestRenderer) {
  await tap(renderer, 'Lift this stop');
  await tap(renderer, 'TEST confirm lift');
  await tap(renderer, 'Lift the stop');
}
async function checkIn(renderer: ReactTestRenderer) {
  await tap(renderer, CHECK_IN_START_LABEL);
  await tap(renderer, 'None of these');
  type(renderer, TIME_INPUT_LABEL, '30');
  await tap(renderer, CHECK_IN_CONTINUE_LABEL);
}
/** Another device stopped and lifted while this one was not looking. */
async function comeBackAfterMissedStop() {
  server.lastLiftedAt = LIFTED;
  server.planRunning = false;
  await act(async () => { emitAppStateChange('active'); });
  await flush(12);
}
const ticked = (renderer: ReactTestRenderer) => renderer.root.findAll(node =>
  node.props.accessibilityRole === 'checkbox' && node.props.accessibilityLabel === 'TEST confirm lift')[0]!
  .props.accessibilityState.checked as boolean;
const rpcs = (name: string) => mocks.rpc.mock.calls.filter(call => call[0] === name);

const originalConsoleError = console.error.bind(console);
beforeAll(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(console, 'error').mockImplementation((message?: unknown, ...rest: unknown[]) => {
    if (!String(message).includes('react-test-renderer is deprecated')) originalConsoleError(message, ...rest);
  });
});
afterAll(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
beforeEach(() => {
  tree.splice(0).forEach(renderer => act(() => renderer.unmount()));
  vi.clearAllMocks();
  clearAllCheckInDrafts();
  mocks.values.clear();
  mocks.approved.value = true;
  mocks.brokenReads.value = false;
  mocks.assessHeat.mockReset();
  mocks.readHeat.mockReset();
  Object.assign(server, { online: true, enabled: true, open: false, planRunning: false, lastLiftedAt: null, reports: 0 });
  owner = `20000000-0000-4000-8000-${String(++owners).padStart(12, '0')}`;
  mocks.sessionOwner.value = owner;
  mocks.rpc.mockImplementation(answer);
  mocks.signOut.mockResolvedValue({ error: null });
  mocks.generate.mockResolvedValue({ status: 'content_pending' });
  mocks.recordRun.mockResolvedValue({});
  mocks.restore.mockImplementation(async () => (server.planRunning ? running() : null));
  mocks.shelf.mockResolvedValue({
    items: [shelfItem(SHELF_PRODUCT, 'Shelf oil'), shelfItem(PLAN_PRODUCT, 'Plan shampoo')], nextCursor: null,
  });
});

describe('Today', () => {
  it('shows the report link when reporting is available, before and during the check-in', async () => {
    const renderer = await today();
    expect(hasPressable(renderer, REPORT)).toBe(true);
    await tap(renderer, CHECK_IN_START_LABEL);
    expect(hasPressable(renderer, REPORT)).toBe(true);
  });

  it('hides the link while the wording is unapproved, and changes nothing else', async () => {
    mocks.approved.value = false;
    const renderer = await today();
    expect(hasPressable(renderer, REPORT)).toBe(false);
    expect(hasPressable(renderer, CHECK_IN_START_LABEL)).toBe(true);
    expect(renderedText(renderer)).not.toContain('PLACEHOLDER');
  });

  it('hides the link when the server has reporting switched off', async () => {
    server.enabled = false;
    expect(hasPressable(await today(), REPORT)).toBe(false);
  });

  it('backing out of the report keeps the check-in and records nothing', async () => {
    const renderer = await today();
    await tap(renderer, CHECK_IN_START_LABEL);
    await tap(renderer, 'None of these');
    await tap(renderer, REPORT);
    await tap(renderer, 'Go back');
    expect(hasPressable(renderer, CHECK_IN_CONTINUE_LABEL)).toBe(true);
    expect(loadCheckInDraft(owner)?.concerns).toEqual(['none']);
    expect(rpcs('record_safety_stop')).toHaveLength(0);
  });

  it('shows only the stop screen while stopped', async () => {
    server.open = true;
    const renderer = await today();
    expect(renderedText(renderer)).toContain(URGENT);
    for (const label of [CHECK_IN_START_LABEL, CHECK_IN_CONTINUE_LABEL, GENERATE_LABEL, EXECUTION_START_LABEL, REPORT]) {
      expect(hasPressable(renderer, label)).toBe(false);
    }
    expect(renderedText(renderer)).not.toContain('TODAY');
  });

  it('stops at once without waiting for the network', async () => {
    const renderer = await today();
    server.online = false;
    await report(renderer);
    expect(renderedText(renderer)).toContain(URGENT);
    expect(hasPressable(renderer, CHECK_IN_START_LABEL)).toBe(false);
  });

  it('is at the idle check-in after lifting, with nothing kept from before', async () => {
    const renderer = await today();
    await checkIn(renderer);
    await report(renderer);
    expect(loadCheckInDraft(owner)).toBeNull();
    await lift(renderer);
    expect(renderedText(renderer)).not.toContain(URGENT);
    expect(hasPressable(renderer, CHECK_IN_START_LABEL)).toBe(true);
    expect(hasPressable(renderer, GENERATE_LABEL)).toBe(false);
  });

  it.each([
    ['a finished check-in', false],
    ['a plan on screen', true],
  ])('a stop and lift made elsewhere clear %s', async (_name, generated) => {
    mocks.generate.mockResolvedValue(ready());
    const renderer = await today();
    await checkIn(renderer);
    if (generated) {
      await tap(renderer, GENERATE_LABEL);
      expect(hasPressable(renderer, EXECUTION_START_LABEL) || renderedText(renderer).includes('Start')).toBe(true);
    }
    await comeBackAfterMissedStop();
    expect(renderedText(renderer)).not.toContain(URGENT);
    expect(hasPressable(renderer, CHECK_IN_START_LABEL)).toBe(true);
    expect(hasPressable(renderer, GENERATE_LABEL)).toBe(false);
    expect(loadCheckInDraft(owner)).toBeNull();
  });

  it('a plan still being made when a missed lift is noticed is thrown away', async () => {
    let finish!: (value: unknown) => void;
    mocks.generate.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const renderer = await today();
    await checkIn(renderer);
    await tap(renderer, GENERATE_LABEL);
    await comeBackAfterMissedStop();
    await act(async () => { finish(ready()); });
    await flush(12);
    expect(hasPressable(renderer, CHECK_IN_START_LABEL)).toBe(true);
  });

  it('a missed lift does not close a report being filled in', async () => {
    const renderer = await today();
    await tap(renderer, REPORT);
    await comeBackAfterMissedStop();
    expect(hasPressable(renderer, SIGN)).toBe(true);
  });

  it('can keep the stop from the lift screen', async () => {
    server.open = true;
    const renderer = await today();
    await tap(renderer, 'Lift this stop');
    await tap(renderer, 'Keep the stop');
    expect(renderedText(renderer)).toContain(URGENT);
    expect(rpcs('lift_safety_stops')).toHaveLength(0);
  });

  it('says so when another device has reported again, and lifts on the second try', async () => {
    const renderer = await today();
    await report(renderer);
    await tap(renderer, 'Lift this stop');
    await tap(renderer, 'TEST confirm lift');
    server.reports += 1;
    await tap(renderer, 'Lift the stop');
    expect(renderedText(renderer)).toContain(LIFT_CHANGED);
    expect(renderedText(renderer)).not.toContain(LIFT_UNCONFIRMED);
    expect(server.open).toBe(true);
    expect(ticked(renderer)).toBe(false);
    await tap(renderer, 'TEST confirm lift');
    await tap(renderer, 'Lift the stop');
    expect(server.open).toBe(false);
    expect(hasPressable(renderer, CHECK_IN_START_LABEL)).toBe(true);
  });

  it('a tick does not cover a report this device learned of after it', async () => {
    const renderer = await today();
    await report(renderer);
    await tap(renderer, 'Lift this stop');
    await tap(renderer, 'TEST confirm lift');
    server.reports += 1;
    await act(async () => { emitAppStateChange('active'); });
    await flush(12);
    expect(ticked(renderer)).toBe(true);
    await tap(renderer, 'Lift the stop');
    expect(rpcs('lift_safety_stops').map(call => call[1].p_seen_reports)).toEqual([1]);
    expect(renderedText(renderer)).toContain(LIFT_CHANGED);
    expect(server.open).toBe(true);
    // Ticking again covers it.
    await tap(renderer, 'TEST confirm lift');
    await tap(renderer, 'Lift the stop');
    expect(server.open).toBe(false);
  });

  it('the lift screen can be used again after a lift that never answered', async () => {
    const renderer = await today();
    await report(renderer);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      mocks.rpc.mockImplementation((name: string, args?: Record<string, unknown>) =>
        name === 'lift_safety_stops' ? new Promise(() => undefined) : answer(name, args));
      await lift(renderer);
      expect(renderedText(renderer)).not.toContain(LIFT_UNCONFIRMED);
      await act(async () => { vi.advanceTimersByTime(15_000); });
      await flush(12);
      expect(renderedText(renderer)).toContain(LIFT_UNCONFIRMED);
      expect(renderedText(renderer)).not.toContain(LIFT_CHANGED);
      expect(ticked(renderer)).toBe(false);
      mocks.rpc.mockImplementation(answer);
      await tap(renderer, 'TEST confirm lift');
      await tap(renderer, 'Lift the stop');
      expect(hasPressable(renderer, CHECK_IN_START_LABEL)).toBe(true);
    } finally { vi.useRealTimers(); }
  });

  it('a stop can be lifted when reporting is off, and no placeholder is shown', async () => {
    mocks.approved.value = false;
    server.open = true;
    server.enabled = false;
    const renderer = await today();
    expect(hasPressable(renderer, CHECK_IN_START_LABEL)).toBe(false);
    await tap(renderer, 'Lift this stop');
    expect(renderedText(renderer) + labelsOf(renderer).join()).not.toContain('PLACEHOLDER');
    await tap(renderer, 'I want my hair guidance back on.');
    await tap(renderer, 'Lift the stop');
    expect(hasPressable(renderer, CHECK_IN_START_LABEL)).toBe(true);
  });

  it('a plan answered after the stop is thrown away', async () => {
    const renderer = await today();
    await checkIn(renderer);
    let finish!: (value: unknown) => void;
    mocks.generate.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    await tap(renderer, GENERATE_LABEL);
    await report(renderer);
    await act(async () => { finish(ready()); });
    expect(renderedText(renderer)).toContain(URGENT);
    await lift(renderer);
    expect(hasPressable(renderer, CHECK_IN_START_LABEL)).toBe(true);
  });

  it('a safety_stop answer shows the stop screen, even when this device thought it was clear', async () => {
    const renderer = await today();
    await checkIn(renderer);
    server.online = false;
    mocks.generate.mockResolvedValueOnce({ status: 'safety_stop' });
    await tap(renderer, GENERATE_LABEL);
    expect(renderedText(renderer)).toContain(URGENT);
    expect(hasPressable(renderer, GENERATE_LABEL)).toBe(false);
    expect(mocks.recordRun).not.toHaveBeenCalled();
    server.online = true;
    server.open = true;
    await lift(renderer);
    expect(hasPressable(renderer, CHECK_IN_START_LABEL)).toBe(true);
  });

  it('asks about a stop when a plan cannot be made', async () => {
    const renderer = await today();
    await checkIn(renderer);
    server.open = true;
    mocks.generate.mockRejectedValueOnce(new Error('Today guidance could not be loaded.'));
    await tap(renderer, GENERATE_LABEL);
    expect(renderedText(renderer)).toContain(URGENT);
  });

  it('a refused run save shows the stop screen, even when the state cannot be read', async () => {
    const renderer = await today();
    await checkIn(renderer);
    server.online = false;
    mocks.generate.mockResolvedValueOnce({ ...ready(), status: 'needs_input', receipt: undefined });
    mocks.recordRun.mockRejectedValueOnce(new Error('safety-stop-open'));
    await tap(renderer, GENERATE_LABEL);
    expect(renderedText(renderer)).toContain(URGENT);
    expect(renderedText(renderer)).not.toContain(SAVE_FAILED);
  });
});

describe('a running plan', () => {
  beforeEach(() => { server.planRunning = true; });

  it.each(['in_progress', 'paused'])('has one report control when %s, and using it removes the steps', async status => {
    mocks.restore.mockImplementation(async () => (server.planRunning ? running(status) : null));
    const renderer = await today();
    expect(renderedText(renderer)).toContain('Step 1');
    expect(renderer.root.findAll(node => node.type === 'button' as never && node.props.accessibilityLabel === REPORT)).toHaveLength(1);
    await report(renderer);
    expect(rpcs('record_safety_stop')[0]![1]).toMatchObject({ p_surface: 'plan' });
    expect(renderedText(renderer)).toContain(URGENT);
    expect(renderedText(renderer)).not.toContain('Step 1');
    for (const label of [EXECUTION_PAUSE_LABEL, EXECUTION_RESUME_LABEL]) expect(hasPressable(renderer, label)).toBe(false);
  });

  it('has no control while the wording is unapproved', async () => {
    mocks.approved.value = false;
    const renderer = await today();
    expect(renderedText(renderer)).toContain('Step 1');
    expect(hasPressable(renderer, REPORT)).toBe(false);
  });

  it('backing out returns to the same plan', async () => {
    const renderer = await today();
    await tap(renderer, REPORT);
    await tap(renderer, 'Go back');
    expect(hasPressable(renderer, EXECUTION_PAUSE_LABEL)).toBe(true);
    expect(mocks.restore).toHaveBeenCalledTimes(1);
  });

  it('offers the plan\'s products first and saves against the plan', async () => {
    const renderer = await today();
    await report(renderer);
    await tap(renderer, 'Yes, save');
    expect(labelsOf(renderer).filter((label, index, all) => label.startsWith('Product: ') && all.indexOf(label) === index))
      .toEqual(['Product: Plan shampoo', 'Product: Shelf oil', 'Product: Not sure']);
    await tap(renderer, 'Product: Plan shampoo');
    expect(rpcs('save_safety_stop_details')[0]![1]).toMatchObject({
      p_signs: ['swelling'], p_user_product_id: PLAN_PRODUCT, p_execution_id: EXECUTION_ID,
    });
  });

  it('still allows "not sure" when the shelf cannot be read', async () => {
    mocks.shelf.mockRejectedValue(new Error('offline'));
    const renderer = await today();
    await report(renderer);
    await tap(renderer, 'Yes, save');
    await tap(renderer, 'Product: Not sure');
    expect(rpcs('save_safety_stop_details')[0]![1]).toMatchObject({ p_user_product_id: null });
  });

  it('offers what was added to the plan or used instead, named where a name is known', async () => {
    const extra = '66666666-6666-4666-8666-666666666666';
    mocks.shelf.mockRejectedValue(new Error('offline'));
    const plan = running();
    Object.assign(plan.execution.execution, {
      extras: [{ shelfItemId: extra, itemName: 'Extra gel', reason: 'dry ends', recordedAt: T0 }],
    });
    mocks.restore.mockImplementation(async () => (server.planRunning ? plan : null));
    const renderer = await today();
    await report(renderer);
    await tap(renderer, 'Yes, save');
    expect(hasPressable(renderer, 'Product: Extra gel')).toBe(true);
    // Leaving the screen must not lose which plan it was.
    act(() => renderer.unmount());
    expect(hasPressable(await today(), 'Product: Extra gel')).toBe(true);
  });

  // The server still has the plan as running when it never took the stop.
  it.each([
    ['the saved stop was damaged', () => { mocks.values.set(`strandcue-safety-stop-${owner}`, 'damaged'); }],
    ['reporting was switched off', () => {
      server.enabled = false;
      mocks.values.set(`strandcue-safety-stop-${owner}`, JSON.stringify({
        operationId: REPORT_ID, surface: 'plan', reportedAt: '2026-12-27T10:00:00.000Z',
      }));
    }],
  ])('does not come back after lifting when %s', async (_name, arrange) => {
    arrange();
    const renderer = await today();
    expect(renderedText(renderer)).toContain(URGENT);
    expect(server.planRunning).toBe(true);
    await lift(renderer);
    expect(rpcs('lift_safety_stops')).toHaveLength(1);
    expect(hasPressable(renderer, CHECK_IN_START_LABEL)).toBe(true);
    expect(renderedText(renderer)).not.toContain('Step 1');
  });

  it('puts the report control above the steps', async () => {
    const renderer = await today();
    const labels = labelsOf(renderer);
    const text = renderedText(renderer);
    expect(labels).toContain(REPORT);
    expect(text.indexOf(REPORT)).toBeLessThan(text.indexOf('Step 1'));
  });

  it('is taken away when a stop and lift made elsewhere ended it', async () => {
    server.planRunning = true;
    const renderer = await today();
    expect(hasPressable(renderer, EXECUTION_PAUSE_LABEL)).toBe(true);
    await comeBackAfterMissedStop();
    expect(hasPressable(renderer, EXECUTION_PAUSE_LABEL)).toBe(false);
    expect(hasPressable(renderer, CHECK_IN_START_LABEL)).toBe(true);
  });

  it('does not come back after lifting', async () => {
    const renderer = await today();
    await report(renderer);
    await lift(renderer);
    expect(renderedText(renderer)).not.toContain('Step 1');
    expect(hasPressable(renderer, CHECK_IN_START_LABEL)).toBe(true);
  });

  it('a safety-stop-open refusal shows the stop screen even when the state cannot be read', async () => {
    const renderer = await today();
    server.online = false;
    mocks.transition.mockRejectedValueOnce(new Error('safety-stop-open'));
    await tap(renderer, EXECUTION_PAUSE_LABEL);
    expect(renderedText(renderer)).toContain(URGENT);
    expect(hasPressable(renderer, EXECUTION_RETRY_LABEL)).toBe(false);
  });

  it.each(['execution-terminal', 'revision-conflict', 'Network request failed'])(
    'checks for a stop from another device after %s', async code => {
      const renderer = await today();
      server.open = true;
      mocks.transition.mockRejectedValueOnce(new Error(code));
      await tap(renderer, EXECUTION_PAUSE_LABEL);
      expect(renderedText(renderer)).toContain(URGENT);
      expect(hasPressable(renderer, EXECUTION_RETRY_LABEL)).toBe(false);
    });

  it('keeps the plan and its message when a refusal was not about a stop', async () => {
    const renderer = await today();
    mocks.transition.mockRejectedValueOnce(new Error('revision-conflict'));
    await tap(renderer, EXECUTION_PAUSE_LABEL);
    expect(hasPressable(renderer, EXECUTION_RETRY_LABEL)).toBe(true);
    expect(renderedText(renderer)).toContain('Step 1');
  });
});

describe('starting a plan', () => {
  it('reports each refusal once, and does not keep a start that a stop refused', async () => {
    const onPlanRefused = vi.fn();
    mocks.start.mockRejectedValue(new Error('safety-stop-open'));
    const renderer = await render(createElement(ProtocolExecution, {
      ownerId: owner, decision: decision() as never, onPlanRefused,
    }));
    await tap(renderer, EXECUTION_START_LABEL);
    expect(onPlanRefused.mock.calls).toEqual([['safety-stop-open']]);
    const first = mocks.start.mock.calls[0]![0].operationId;
    await tap(renderer, EXECUTION_START_LABEL);
    expect(mocks.start.mock.calls[1]![0].operationId).not.toBe(first);
  });

  it('checks again when retrying an unconfirmed start is refused', async () => {
    const onPlanRefused = vi.fn();
    mocks.start.mockRejectedValueOnce(new Error('Network request failed')).mockRejectedValueOnce(new Error('safety-stop-open'));
    const renderer = await render(createElement(ProtocolExecution, {
      ownerId: owner, decision: decision() as never, onPlanRefused,
    }));
    await tap(renderer, EXECUTION_START_LABEL);
    await tap(renderer, EXECUTION_START_LABEL);
    expect(onPlanRefused.mock.calls).toEqual([['unmapped'], ['safety-stop-open']]);
  });
});

describe('Cue Check', () => {
  const OVERALL = CUE_QUESTIONS.find(entry => entry.field === 'overallResult')!.prompt;
  const step = {
    stepId: 'step-1', position: 1, confirmedAt: T0, action: 'apply',
    productId: PLAN_PRODUCT, productVersionId: null, toolId: null, toolVersionId: null,
  };
  const REACTION = CUE_QUESTIONS.find(entry => entry.field === 'immediateReaction')!.prompt;
  const NOTICED = `${REACTION}: I noticed a reaction`;
  const NONE = `${REACTION}: No reaction noticed`;
  const BETTER = `${OVERALL}: Better than usual`;
  const REASON = 'Why are you correcting this entry?';
  async function open() {
    const cue = createFakeCueServer([{ executionId: EXECUTION_ID, status: 'completed', confirmedSteps: [step] }]);
    const renderer = await render(createElement(CueCheckJourney, {
      owner, api: cue.api, loadRoutines: async () => ({ items: [] }),
      intent: { executionId: EXECUTION_ID, status: 'completed' },
    }));
    return { cue, renderer };
  }
  async function saveWith(answer: string) {
    const opened = await open();
    await tap(opened.renderer, answer);
    await tap(opened.renderer, 'Save check-in');
    expect(opened.cue.callsNamed('record')).toHaveLength(1);
    return opened;
  }
  const save = async (answer: string) => (await saveWith(answer)).renderer;
  async function correct(renderer: ReactTestRenderer, answer: string) {
    await tap(renderer, answer);
    type(renderer, REASON, 'I remembered more');
    await flush(2);
    await tap(renderer, 'Save correction');
  }
  const corrected = (cue: ReturnType<typeof createFakeCueServer>) =>
    (cue.callsNamed('correct')[0]!.args as { observation: Record<string, unknown> }).observation;

  it('offers the report after a noticed reaction, without stopping anything', async () => {
    const renderer = await save(NOTICED);
    expect(hasPressable(renderer, REPORT)).toBe(true);
    expect(rpcs('record_safety_stop')).toHaveLength(0);
  });

  it('does not offer it when no reaction was noticed', async () => {
    expect(hasPressable(await save(NONE), REPORT)).toBe(false);
  });

  it.each([
    ['the wording is unapproved', () => { mocks.approved.value = false; }],
    ['the server has reporting switched off', () => { server.enabled = false; }],
  ])('does not ask about a reaction while %s', async (_name, switchOff) => {
    switchOff();
    const { renderer } = await open();
    expect(renderedText(renderer)).not.toContain(REACTION);
    await tap(renderer, BETTER);
    await tap(renderer, 'Save check-in');
    expect(hasPressable(renderer, REPORT)).toBe(false);
    await tap(renderer, 'Correct this check-in');
    expect(renderedText(renderer)).not.toContain(REACTION);
  });

  it('can add a reaction to a check-in that has none, and then offers the report', async () => {
    const { cue, renderer } = await saveWith(BETTER);
    expect(hasPressable(renderer, REPORT)).toBe(false);
    await tap(renderer, 'Correct this check-in');
    await correct(renderer, NOTICED);
    expect(corrected(cue)).toMatchObject({ overallResult: 'better', immediateReaction: 'some-noticed' });
    expect(hasPressable(renderer, REPORT)).toBe(true);
  });

  it('can change a reaction, and then no longer offers the report', async () => {
    const { cue, renderer } = await saveWith(NOTICED);
    await tap(renderer, 'Correct this check-in');
    await correct(renderer, NONE);
    expect(corrected(cue)).toMatchObject({ immediateReaction: 'none-noticed' });
    expect(hasPressable(renderer, REPORT)).toBe(false);
  });

  it('keeps a saved reaction when another answer is corrected while the question is off', async () => {
    const { cue, renderer } = await saveWith(NOTICED);
    mocks.approved.value = false;
    await tap(renderer, 'Correct this check-in');
    expect(renderedText(renderer)).not.toContain(REACTION);
    await correct(renderer, BETTER);
    expect(corrected(cue)).toMatchObject({ overallResult: 'better', immediateReaction: 'some-noticed' });
    expect(hasPressable(renderer, REPORT)).toBe(false);
  });

  it('does not offer it when an old check-in is opened', async () => {
    const renderer = await save(NOTICED);
    await tap(renderer, 'Back to check-ins');
    expect(hasPressable(renderer, REPORT)).toBe(false);
  });

  it('shows the stop screen after a report, and the records stay usable', async () => {
    const renderer = await save(NOTICED);
    await report(renderer);
    expect(rpcs('record_safety_stop')[0]![1]).toMatchObject({ p_surface: 'cue_check' });
    expect(renderedText(renderer)).toContain(URGENT);
    await tap(renderer, 'Back to this check-in');
    expect(renderedText(renderer)).toContain('I noticed a reaction');
    expect(hasPressable(renderer, 'Correct this check-in')).toBe(true);
  });

  it('goes back to the check-in when the report is cancelled', async () => {
    const renderer = await save(NOTICED);
    await tap(renderer, REPORT);
    await tap(renderer, 'Go back');
    expect(hasPressable(renderer, 'Correct this check-in')).toBe(true);
    expect(rpcs('record_safety_stop')).toHaveLength(0);
  });
});

describe('the rest of the app', () => {
  const user = () => ({ id: owner, email_confirmed_at: T0 }) as User;
  const app = () => render(createElement(Records, { user: user() }));
  const pendingKey = () => `strandcue-safety-stop-${owner}`;

  it('takes the weather card away while stopped, shows the top, and brings the card back after', async () => {
    const renderer = await app();
    expect(renderedText(renderer)).toContain('WEATHER CARD');
    expect(scrollTo).not.toHaveBeenCalled();
    await report(renderer);
    expect(renderedText(renderer)).not.toContain('WEATHER CARD');
    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
    await lift(renderer);
    expect(renderedText(renderer)).toContain('WEATHER CARD');
  });

  it('keeps the shelf, history, check-ins, export and deletion open while stopped', async () => {
    server.open = true;
    const renderer = await app();
    expect(renderedText(renderer)).toContain(URGENT);
    const tab = (start: string) => labelsOf(renderer).find(label => label.startsWith(start))!;
    await tap(renderer, tab('My Shelf'));
    expect(renderedText(renderer)).toContain('SHELF SCREEN');
    await tap(renderer, tab('Journey'));
    expect(renderedText(renderer)).toContain('Look back');
    await tap(renderer, 'Check-ins');
    expect(renderedText(renderer)).toContain('Your check-ins');
    await tap(renderer, 'Settings: account and privacy');
    await tap(renderer, 'Export my data');
    expect(renderedText(renderer)).toContain('EXPORT SCREEN');
    await tap(renderer, 'Back to settings');
    await tap(renderer, 'Delete my account');
    expect(renderedText(renderer)).toContain('DELETION SCREEN');
  });

  describe('Heat Coach', () => {
    const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const heatReceipt = {
      assessmentId: id, publicationId: id, publicationDigest: `sha256:${'a'.repeat(64)}`, stale: false,
      input: { preparedInput: { availableMinutes: 20, currentCondition: {
        observedAt: T0, concerns: ['heat-concern'], explicitNone: false, zones: [], zoneConcerns: [],
      } } },
      status: 'no_heat', result: { state: 'no_heat', necessity: 'optional',
        selected: { method: 'unheated', temperature: null, setting: null, passes: null, durationMinutes: null, zones: [] },
        reasons: [{ reasonCode: 'reason', copyKey: 'heat.reason' }], missing: [], alternatives: [] },
    };
    async function openHeat() {
      const renderer = await app();
      await tap(renderer, CHECK_IN_START_LABEL);
      await tap(renderer, 'Worried about heat styling');
      type(renderer, TIME_INPUT_LABEL, '30');
      await flush(2);
      await tap(renderer, 'Review heat choices in Heat Coach');
      return renderer;
    }
    async function openResult() {
      mocks.assessHeat.mockResolvedValue(heatReceipt);
      const renderer = await openHeat();
      await tap(renderer, 'Check heat choices');
      expect(renderedText(renderer)).toContain('TEST heat advice');
      return renderer;
    }
    const goToToday = async (renderer: ReactTestRenderer) =>
      tap(renderer, labelsOf(renderer).find(label => label.startsWith('Today'))!);

    it('a stop arriving takes an open result off the screen', async () => {
      const renderer = await openResult();
      server.open = true;
      await act(async () => { emitAppStateChange('active'); });
      await flush(12);
      expect(renderedText(renderer)).toContain(URGENT);
      expect(renderedText(renderer)).not.toContain('TEST heat advice');
      expect(hasPressable(renderer, 'Change heat choices')).toBe(false);
    });

    it('is blocked by a stop that has not been sent', async () => {
      const renderer = await openHeat();
      server.online = false;
      const { safetyStopMemory } = await import('../../apps/mobile/src/safety/safety-stop-store');
      mocks.values.set(pendingKey(), JSON.stringify({
        operationId: REPORT_ID, surface: 'check_in', reportedAt: '2026-12-27T10:00:00.000Z',
      }));
      await act(async () => { emitAppStateChange('active'); });
      await flush(12);
      expect(safetyStopMemory(owner).snapshot.pendingSync).toBe(true);
      expect(renderedText(renderer)).toContain(URGENT);
      expect(hasPressable(renderer, 'Check heat choices')).toBe(false);
    });

    it('a refusal shows the stop screen even when the state cannot be read', async () => {
      const renderer = await openHeat();
      server.online = false;
      mocks.assessHeat.mockRejectedValueOnce(new HeatCoachError(mapHeatCoachServerMessage('safety-stop-open')));
      await tap(renderer, 'Check heat choices');
      expect(renderedText(renderer)).toContain(URGENT);
      expect(hasPressable(renderer, 'Try again')).toBe(false);
    });

    it('a plan being opened when the stop arrives is dropped', async () => {
      const renderer = await openResult();
      let finish!: (value: unknown) => void;
      mocks.readHeat.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
      await tap(renderer, 'Use this plan');
      server.open = true;
      await act(async () => { emitAppStateChange('active'); });
      await flush(12);
      await act(async () => { finish(heatReceipt); });
      await goToToday(renderer);
      await lift(renderer);
      await checkIn(renderer);
      await tap(renderer, GENERATE_LABEL);
      expect(JSON.stringify(mocks.generate.mock.calls)).not.toContain(id);
    });

    it('a stop and lift made elsewhere clear an open result', async () => {
      const renderer = await openResult();
      await comeBackAfterMissedStop();
      expect(renderedText(renderer)).not.toContain(URGENT);
      expect(renderedText(renderer)).not.toContain('TEST heat advice');
      mocks.assessHeat.mockClear();
      await tap(renderer, 'Check heat choices');
      expect(JSON.stringify(mocks.assessHeat.mock.calls)).not.toContain('heat-concern');
    });

    it('a stop and lift made elsewhere clear the chosen assessment and the check-in', async () => {
      mocks.readHeat.mockResolvedValue(heatReceipt);
      const renderer = await openResult();
      await tap(renderer, 'Use this plan');
      await tap(renderer, labelsOf(renderer).find(label => label.startsWith('My Shelf'))!);
      expect(loadCheckInDraft(owner)).not.toBeNull();
      await comeBackAfterMissedStop();
      expect(loadCheckInDraft(owner)).toBeNull();
      await goToToday(renderer);
      await checkIn(renderer);
      await tap(renderer, GENERATE_LABEL);
      expect(mocks.generate).toHaveBeenCalled();
      expect(JSON.stringify(mocks.generate.mock.calls)).not.toContain(id);
    });

    it('forgets the chosen assessment, the condition and the check-in', async () => {
      mocks.readHeat.mockResolvedValue(heatReceipt);
      const renderer = await openResult();
      await tap(renderer, 'Use this plan');
      expect(loadCheckInDraft(owner)).not.toBeNull();
      // The person is away from Today when another device stops.
      await tap(renderer, labelsOf(renderer).find(label => label.startsWith('My Shelf'))!);
      server.open = true;
      await act(async () => { emitAppStateChange('active'); });
      await flush(12);
      expect(loadCheckInDraft(owner)).toBeNull();
      await goToToday(renderer);
      await lift(renderer);
      await checkIn(renderer);
      await tap(renderer, GENERATE_LABEL);
      expect(mocks.generate).toHaveBeenCalled();
      expect(JSON.stringify(mocks.generate.mock.calls)).not.toContain(id);
    });
  });

  describe('Treatment programmes', () => {
    const DUE = ['Not due yet', 'Within the reviewed range', 'Ready for review', 'More information needed'];
    const COMPLETE = 'Complete this programme';
    async function openProgramme() {
      const programmes = createFakeProgrammeServer(REVIEWED_SEED);
      mocks.programmes.api = programmes.api as never;
      await programmes.api.enrolProgramme({
        operationId: crypto.randomUUID(),
        offer: { productId: PRODUCTION_SEED.productId, productVersionId: PRODUCTION_SEED.productVersionId,
          ruleId: 'rule-fixture-1', ruleVersion: '1' },
        startDate: { precision: 'exact', value: '2026-09-01T08:00:00.000Z' },
      });
      const renderer = await app();
      await tap(renderer, labelsOf(renderer).find(label => label.startsWith('Journey'))!);
      await tap(renderer, 'Programmes');
      return { programmes, renderer };
    }
    const openFirst = async (renderer: ReactTestRenderer) =>
      tap(renderer, labelsOf(renderer).find(label => label.startsWith('Open treatment programme 1'))!);
    const showsDue = (renderer: ReactTestRenderer) =>
      DUE.some(label => (renderedText(renderer) + labelsOf(renderer).join()).includes(label));

    it('shows when the next step is due while nothing is stopped', async () => {
      const { renderer } = await openProgramme();
      expect(showsDue(renderer)).toBe(true);
      await openFirst(renderer);
      expect(showsDue(renderer)).toBe(true);
      expect(hasPressable(renderer, COMPLETE)).toBe(true);
    });

    it('keeps history and stopping, without what is due, while stopped', async () => {
      server.open = true;
      const { programmes, renderer } = await openProgramme();
      expect(showsDue(renderer)).toBe(false);
      await openFirst(renderer);
      expect(showsDue(renderer)).toBe(false);
      expect(renderedText(renderer)).toContain('Recorded changes');
      expect(hasPressable(renderer, COMPLETE)).toBe(false);
      await tap(renderer, 'Stop this programme');
      await tap(renderer, 'Confirm: stop this programme');
      expect(programmes.callsNamed('change_programme')).toHaveLength(1);
    });

    it('can be paused while stopped, but offers no way on', async () => {
      server.open = true;
      const { programmes, renderer } = await openProgramme();
      await openFirst(renderer);
      await tap(renderer, 'Pause this programme');
      const reason = labelsOf(renderer).find(label => label.startsWith('Reason: '))!;
      await tap(renderer, reason);
      expect(programmes.callsNamed('change_programme')).toHaveLength(1);
      expect(JSON.stringify(programmes.callsNamed('change_programme')[0])).toContain('"kind":"pause"');
      expect(hasPressable(renderer, 'Pause this programme')).toBe(false);
      expect(hasPressable(renderer, COMPLETE)).toBe(false);
      expect(hasPressable(renderer, 'Stop this programme')).toBe(true);
      expect(renderedText(renderer)).not.toContain('Resume');
    });

    it('a stop arriving during a completion closes the question and leaves stopping possible', async () => {
      const { programmes, renderer } = await openProgramme();
      await openFirst(renderer);
      await tap(renderer, COMPLETE);
      server.online = false;
      mocks.programmes.api = {
        ...programmes.api as never as Record<string, (value: unknown) => Promise<unknown>>,
        changeProgramme: async () => { throw new ProgrammeError('safety-stop-open'); },
      };
      await tap(renderer, 'Confirm: complete this programme');
      expect(showsDue(renderer)).toBe(false);
      expect(hasPressable(renderer, 'Confirm: complete this programme')).toBe(false);
      mocks.programmes.api = programmes.api as never;
      await tap(renderer, 'Stop this programme');
      expect(hasPressable(renderer, 'Confirm: stop this programme')).toBe(true);
    });
  });

  it.each([
    ['does not ask about a stop when reporting is unavailable and nothing is stopped', false, false],
    ['asks when reporting is available', true, true],
  ])('when the device cannot be read, signing out %s', async (_name, approved, asks) => {
    mocks.approved.value = approved;
    const renderer = await app();
    mocks.brokenReads.value = true;
    await tap(renderer, 'Settings: account and privacy');
    await tap(renderer, 'Sign out of this device');
    expect(hasPressable(renderer, 'Sign out anyway')).toBe(asks);
    expect(mocks.signOut).toHaveBeenCalledTimes(asks ? 0 : 1);
  });

  it('asks when the device cannot be read and guidance is stopped, even with reporting unavailable', async () => {
    mocks.approved.value = false;
    server.open = true;
    const renderer = await app();
    mocks.brokenReads.value = true;
    await tap(renderer, 'Settings: account and privacy');
    await tap(renderer, 'Sign out of this device');
    expect(hasPressable(renderer, 'Sign out anyway')).toBe(true);
  });

  it('signs out without asking when nothing is unsent', async () => {
    const renderer = await app();
    await report(renderer);
    await tap(renderer, 'Settings: account and privacy');
    await tap(renderer, 'Sign out of this device');
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });

  it('asks before signing out with an unsent stop; cancelling keeps the session and the stop', async () => {
    const renderer = await app();
    server.online = false;
    await report(renderer);
    await tap(renderer, 'Settings: account and privacy');
    await tap(renderer, 'Sign out of this device');
    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(mocks.values.has(pendingKey())).toBe(true);
    await tap(renderer, 'Stay signed in');
    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(mocks.values.has(pendingKey())).toBe(true);
    await tap(renderer, labelsOf(renderer).find(label => label.startsWith('Today'))!);
    expect(renderedText(renderer)).toContain(URGENT);
    expect(renderedText(renderer)).toContain('TEST save?');
  });

  it('asks before signing out when a saved stop cannot be read back', async () => {
    mocks.values.set(pendingKey(), 'damaged');
    server.online = false;
    const renderer = await app();
    await tap(renderer, 'Settings: account and privacy');
    await tap(renderer, 'Sign out of this device');
    expect(hasPressable(renderer, 'Sign out anyway')).toBe(true);
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it('clears the stop and the held signs once the sign-out is confirmed', async () => {
    const renderer = await app();
    server.online = false;
    await report(renderer);
    await tap(renderer, 'Settings: account and privacy');
    await tap(renderer, 'Sign out of this device');
    await tap(renderer, 'Sign out anyway');
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
    expect(mocks.values.has(pendingKey())).toBe(false);
    act(() => renderer.unmount());
    const again = await today();
    expect(renderedText(again)).not.toContain(URGENT);
    expect(renderedText(again)).not.toContain('TEST save?');
  });

  it('learns of a stop from another device when the app comes back', async () => {
    const renderer = await today();
    server.open = true;
    await act(async () => { emitAppStateChange('active'); });
    await flush(12);
    expect(renderedText(renderer)).toContain(URGENT);
  });
});
