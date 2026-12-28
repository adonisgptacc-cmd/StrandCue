import { readdirSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { useSafetyStop as UseSafetyStop } from '../../apps/mobile/src/safety/use-safety-stop';
import { CURRENT_SAFETY_CONTENT, isSafetyStopAvailable, shownSafetyContent, type SafetyContent } from '../../apps/mobile/src/safety/safety-content';
import { flush } from '../helpers/native-render';

const mocks = vi.hoisted(() => {
  const values = new Map<string, string>();
  return {
    values,
    session: { userId: '' },
    getSession: vi.fn(),
    rpc: vi.fn(),
    storage: {
      getItem: vi.fn(async (key: string) => values.get(key) ?? null),
      setItem: vi.fn(async (key: string, value: string) => { values.set(key, value); }),
      removeItem: vi.fn(async (key: string) => { values.delete(key); }),
    },
    ids: { counter: 0 },
    appState: null as ((state: string) => void) | null,
  };
});

vi.mock('react-native', () => ({
  AppState: {
    addEventListener: (_event: string, listener: (state: string) => void) => {
      mocks.appState = listener;
      return { remove() {} };
    },
  },
}));
vi.mock('expo-crypto', () => ({ randomUUID: () => `00000000-0000-4000-8000-${String(++mocks.ids.counter).padStart(12, '0')}` }));
vi.mock('../../apps/mobile/src/reminder-owner-lifecycle.ts', () => ({ clearReminderOwnerState: vi.fn() }));
vi.mock('../../apps/mobile/src/client.ts', () => ({
  secureStorage: mocks.storage,
  supabase: {
    // Like the real builder, the call accepts a per-request header.
    rpc: (...args: unknown[]) => {
      const call = mocks.rpc(...args);
      return Object.assign(call, { setHeader: () => call });
    },
    auth: { getSession: mocks.getSession },
  },
}));

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const REPORT = '33333333-3333-4333-8333-333333333333';
const KEY_A = `strandcue-safety-stop-${A}`;
const LIFT_KEY_A = `strandcue-safety-stop-lift-${A}`;

/** A small stand-in for the database functions. */
const server = { online: true, enabled: true, open: false, lastLiftedAt: null as string | null, reports: 0,
  calls: [] as string[], operations: new Set<string>(), lifts: new Set<string>() };
const state = () => ({ enabled: server.enabled, open: server.open, openSince: server.open ? '2026-12-27T10:00:00+00:00' : null,
  lastLiftedAt: server.lastLiftedAt, reports: server.reports });
/** Each lift is a minute after the last. */
const liftOnServer = () => {
  server.open = false;
  server.lastLiftedAt = new Date(Date.parse(server.lastLiftedAt ?? '2026-12-27T11:00:00Z') + 60_000).toISOString();
};
const reportOnServer = () => { server.open = true; server.reports += 1; };
const answer = async (name: string, args: Record<string, unknown> = {}) => {
  server.calls.push(name);
  if (!server.online) return { data: null, error: new Error('network down') };
  if (name === 'record_safety_stop') {
    if (!server.enabled) return { data: null, error: { message: 'safety-stop-disabled' } };
    const added = !server.operations.has(String(args.p_operation_id));
    server.operations.add(String(args.p_operation_id));
    if (added) reportOnServer();
    return { data: { reportId: REPORT, added, state: state() }, error: null };
  }
  if (name === 'lift_safety_stops') {
    if (!server.lifts.has(String(args.p_operation_id))) {
      // As in the database: a lift closes only what it saw.
      if (args.p_seen_reports !== server.reports) return { data: null, error: { message: 'safety-stop-changed' } };
      server.lifts.add(String(args.p_operation_id));
      liftOnServer();
    }
    return { data: { lifted: 1, state: state() }, error: null };
  }
  return { data: state(), error: null };
};

/** Holds the next call of this name until released, then answers it. */
function holdNext(held: string) {
  const gate = { release: () => {} };
  let used = false;
  mocks.rpc.mockImplementation(async (name: string, args: Record<string, string>) => {
    if (name === held && !used) {
      used = true;
      await new Promise<void>(resolve => { gate.release = resolve; });
    }
    return answer(name, args);
  });
  return gate;
}

type Stop = ReturnType<typeof UseSafetyStop>;
let useSafetyStop: typeof UseSafetyStop;
let current: Stop;
const seen: Stop['status'][] = [];
const mounted: ReactTestRenderer[] = [];

/** A fresh module registry stands in for the app being closed and reopened. */
async function launch() {
  vi.resetModules();
  ({ useSafetyStop } = await import('../../apps/mobile/src/safety/use-safety-stop'));
}
const capture = (stop: Stop) => { current = stop; seen.push(stop.status); };
function Probe({ owner }: { owner: string }) {
  capture(useSafetyStop(owner));
  return null;
}
async function mount(owner = A) {
  mocks.session.userId = owner;
  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = create(createElement(Probe, { owner })); });
  await flush();
  mounted.push(renderer);
  return renderer;
}
async function unmountAll() {
  for (const renderer of mounted.splice(0)) await act(async () => { renderer.unmount(); });
}
async function run<T>(operation: () => Promise<T>): Promise<T> {
  let result!: T;
  await act(async () => { result = await operation(); });
  await flush();
  return result;
}

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(async () => {
  vi.clearAllMocks();
  mocks.values.clear();
  seen.length = 0;
  Object.assign(server, { online: true, enabled: true, open: false, lastLiftedAt: null, reports: 0,
    calls: [], operations: new Set<string>(), lifts: new Set<string>() });
  mocks.storage.getItem.mockImplementation(async key => mocks.values.get(key) ?? null);
  mocks.storage.setItem.mockImplementation(async (key, value) => { mocks.values.set(key, value); });
  mocks.storage.removeItem.mockImplementation(async key => { mocks.values.delete(key); });
  mocks.rpc.mockImplementation(answer);
  mocks.getSession.mockImplementation(async () => ({ data: { session: { user: { id: mocks.session.userId }, access_token: 'synthetic-token' } }, error: null }));
  await launch();
});
afterEach(async () => { await unmountAll(); vi.useRealTimers(); });

describe('safety wording', () => {
  const approval = { author: 'A Author', reviewer: 'R Reviewer', source: 'A source', approvedAt: '2026-12-27T00:00:00Z' };
  const content = (value: SafetyContent['approval']): SafetyContent => ({ ...CURRENT_SAFETY_CONTENT, approval: value });

  it('unapproved content is unavailable', () => {
    expect(CURRENT_SAFETY_CONTENT.approval).toBeNull();
    expect(isSafetyStopAvailable(CURRENT_SAFETY_CONTENT)).toBe(false);
    expect(isSafetyStopAvailable(content({ ...approval, reviewer: 'A Author' }))).toBe(false);
    expect(isSafetyStopAvailable(content({ ...approval, reviewer: ' a author ' }))).toBe(false);
    expect(isSafetyStopAvailable(content({ ...approval, reviewer: '  ' }))).toBe(false);
    expect(isSafetyStopAvailable(content({ ...approval, author: '' }))).toBe(false);
  });

  it('approved content with a placeholder left in it is unavailable', () => {
    const real: SafetyContent = {
      version: 'sample-1', approval, urgentCare: 'Sample urgent care', savePrompt: 'Sample prompt',
      liftConfirmation: 'Sample confirmation',
      signs: { 'severe-burning': 'Sample a', swelling: 'Sample b', 'breathing-difficulty': 'Sample c',
        'eye-exposure': 'Sample d', 'open-wound': 'Sample e', 'sudden-patchy-loss': 'Sample f' },
    };
    expect(isSafetyStopAvailable(real)).toBe(true);
    const left = 'PLACEHOLDER: not written yet';
    for (const sample of [
      { ...real, urgentCare: left }, { ...real, savePrompt: left }, { ...real, liftConfirmation: left },
      { ...real, signs: { ...real.signs, swelling: left } },
    ]) {
      expect(isSafetyStopAvailable(sample)).toBe(false);
      expect(JSON.stringify([shownSafetyContent(sample).urgentCare, shownSafetyContent(sample).liftConfirmation]))
        .not.toContain('PLACEHOLDER:');
    }
  });

  it('no migration sets enabled true while approval is null', () => {
    const folder = new URL('../../supabase/migrations/', import.meta.url);
    const switchesOn = readdirSync(folder).filter(name => {
      const sql = readFileSync(new URL(name, folder), 'utf8');
      return /(?:update|insert\s+into)\s+(?:strandcue_private\.)?safety_stop_settings\b[^;]*\btrue\b/i.test(sql)
        || /safety_stop_settings\b[^;]*\benabled\b[^,;]*\bdefault\s+true\b/i.test(sql);
    });
    if (CURRENT_SAFETY_CONTENT.approval === null) expect(switchesOn).toEqual([]);
  });
});

describe('the owner’s safety stop', () => {
  it('is clear when there is no stop anywhere, and unavailable while unapproved', async () => {
    await mount();
    expect(current.status).toBe('clear');
    expect(current.available).toBe(false);
    expect(current.pendingSync).toBe(false);
  });

  it('stopped is set before the network call resolves', async () => {
    await mount();
    let release!: () => void;
    mocks.rpc.mockImplementation(async (name: string, args: Record<string, string>) => {
      if (name === 'record_safety_stop') await new Promise<void>(resolve => { release = resolve; });
      return answer(name, args);
    });
    let pending!: Promise<{ reportId: string | null }>;
    await act(async () => { pending = current.report('plan'); });
    await flush();
    expect(current.status).toBe('stopped');
    expect(current.pendingSync).toBe(true);
    const stored = JSON.parse(mocks.values.get(KEY_A)!);
    expect(Object.keys(stored).sort()).toEqual(['operationId', 'reportedAt', 'surface']);
    expect(await run(async () => { release(); return pending; })).toEqual({ reportId: REPORT });
    expect(current.pendingSync).toBe(false);
    expect(mocks.values.has(KEY_A)).toBe(false);
  });

  it('offline report persists, survives remount and retries on refresh', async () => {
    server.online = false;
    await mount();
    expect(await run(() => current.report('check_in'))).toEqual({ reportId: null });
    const stored = mocks.values.get(KEY_A);
    expect(stored).toBeDefined();
    await unmountAll();
    await launch();
    seen.length = 0;
    await mount();
    expect(current.status).toBe('stopped');
    expect(current.pendingSync).toBe(true);
    expect(seen).not.toContain('clear');
    server.online = true;
    mocks.rpc.mockClear();
    await run(() => current.refresh());
    expect(mocks.rpc).toHaveBeenCalledWith('record_safety_stop', {
      p_operation_id: JSON.parse(stored!).operationId, p_surface: 'check_in', p_reported_at: JSON.parse(stored!).reportedAt,
    });
    expect(current.status).toBe('stopped');
    expect(current.pendingSync).toBe(false);
  });

  it('retries an unsent stop by itself and when the app returns', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    server.online = false;
    await mount();
    await run(() => current.report('plan'));
    server.calls.length = 0;
    await act(async () => { mocks.appState?.('active'); });
    await flush();
    expect(server.calls).toContain('record_safety_stop');
    server.online = true;
    await act(async () => { vi.advanceTimersByTime(30_000); });
    await flush();
    expect(current.pendingSync).toBe(false);
  });

  it('lift sends the unsent stop first, then lifts', async () => {
    server.online = false;
    await mount();
    await run(() => current.report('check_in'));
    server.online = true;
    server.calls.length = 0;
    await run(() => current.lift());
    expect(server.calls.filter(name => name !== 'get_safety_stop_state')).toEqual(['record_safety_stop', 'lift_safety_stops']);
    expect(current.status).toBe('clear');
    expect(current.pendingSync).toBe(false);
    expect([...mocks.values.keys()]).toEqual([LIFT_KEY_A]);
  });

  describe('a lift closes only the reports it saw', () => {
    const seenByLifts = () => mocks.rpc.mock.calls.filter(([name]) => name === 'lift_safety_stops').map(([, args]) => args.p_seen_reports);
    const refusedLift = () => act(async () => { await expect(current.lift()).rejects.toMatchObject({ message: 'safety-stop-changed' }); });

    it('is refused when another device has reported since, and works on the second attempt', async () => {
      reportOnServer();
      await mount();
      reportOnServer();
      await refusedLift();
      await flush();
      expect(server.open).toBe(true);
      expect(current.status).toBe('stopped');
      await run(() => current.lift());
      expect(seenByLifts()).toEqual([1, 2]);
      expect(server.open).toBe(false);
      expect(current.status).toBe('clear');
    });

    it('is refused when another device reported while this one was offline with its own stop', async () => {
      await mount();
      server.online = false;
      await run(() => current.report('check_in'));
      reportOnServer();
      server.online = true;
      await refusedLift();
      await flush();
      expect(seenByLifts()).toEqual([1]);
      expect(server.open).toBe(true);
      await run(() => current.lift());
      expect(current.status).toBe('clear');
    });

    it('counts an unsent stop from before the app ever had an answer', async () => {
      reportOnServer();
      liftOnServer();
      server.online = false;
      await mount();
      await run(() => current.report('check_in'));
      server.online = true;
      server.calls.length = 0;
      await run(() => current.lift());
      expect(server.calls.slice(0, 3)).toEqual(['get_safety_stop_state', 'record_safety_stop', 'lift_safety_stops']);
      expect(seenByLifts()).toEqual([2]);
      expect(current.status).toBe('clear');
    });

    it('rejects without sending anything when it cannot find out what there is', async () => {
      server.online = false;
      await mount();
      await run(() => current.report('check_in'));
      server.calls.length = 0;
      mocks.rpc.mockClear();
      await act(async () => { await expect(current.lift()).rejects.toThrow('network down'); });
      expect(server.calls[0]).toBe('get_safety_stop_state');
      expect(seenByLifts()).toEqual([]);
      expect(current.status).toBe('stopped');
    });

    it('does not count a stop the server already had', async () => {
      await mount();
      // The server took the stop, but the answer was lost.
      mocks.rpc.mockImplementationOnce(async (name: string, args: Record<string, unknown>) => {
        await answer(name, args);
        return { data: null, error: new Error('response lost') };
      });
      await run(() => current.report('check_in'));
      await refusedLift();
      expect(seenByLifts()).toEqual([0]);
      await flush();
      await run(() => current.lift());
      expect(current.status).toBe('clear');
    });

    it('does not count its own stop twice when a read has already counted it', async () => {
      await mount();
      // The stop is on the server, its answer is still on the way, and a later stop's answer counts both.
      let release!: () => void;
      mocks.rpc.mockImplementationOnce(async (name: string, args: Record<string, unknown>) => {
        const recorded = await answer(name, args);
        await new Promise<void>(resolve => { release = resolve; });
        return recorded;
      });
      let first!: Promise<unknown>;
      await act(async () => { first = current.report('check_in'); });
      await flush();
      await run(() => current.report('plan'));
      let lifting!: Promise<unknown>;
      await act(async () => { lifting = current.lift().catch((error: unknown) => error); });
      reportOnServer();
      await run(async () => { release(); await first; await lifting; });
      expect(await lifting).toMatchObject({ message: 'safety-stop-changed' });
      expect(seenByLifts()).toEqual([2]);
      expect(server.open).toBe(true);
    });

    it('never takes up a number read while it is running', async () => {
      reportOnServer();
      await mount();
      server.online = false;
      await run(() => current.report('check_in'));
      server.online = true;
      let release!: () => void;
      mocks.rpc.mockImplementationOnce(async (name: string, args: Record<string, unknown>) => {
        reportOnServer();
        const recorded = await answer(name, args);
        await new Promise<void>(resolve => { release = resolve; });
        return recorded;
      });
      let lifting!: Promise<unknown>;
      await act(async () => { lifting = current.lift().catch((error: unknown) => error); });
      await flush();
      await run(async () => { release(); await lifting; });
      expect(await lifting).toMatchObject({ message: 'safety-stop-changed' });
      expect(seenByLifts()).toEqual([2]);
      expect(server.reports).toBe(3);
      expect(current.status).toBe('stopped');
    });

    it('shows a lift that went through although its answer was lost', async () => {
      reportOnServer();
      await mount();
      mocks.rpc.mockImplementationOnce(async (name: string, args: Record<string, unknown>) => {
        await answer(name, args);
        return { data: null, error: new Error('response lost') };
      });
      await act(async () => { await expect(current.lift()).rejects.toThrow('response lost'); });
      await flush();
      expect(current.status).toBe('clear');
    });

    it('uses the number it is given, not one learned since', async () => {
      reportOnServer();
      await mount();
      reportOnServer();
      await run(() => current.refresh());
      await act(async () => { await expect(current.lift(1)).rejects.toMatchObject({ message: 'safety-stop-changed' }); });
      expect(seenByLifts()).toEqual([1]);
      expect(server.open).toBe(true);
    });

    it('starts a new lift for a report made after a lift whose answer was lost', async () => {
      reportOnServer();
      await mount();
      mocks.rpc.mockImplementationOnce(async (name: string, args: Record<string, unknown>) => {
        await answer(name, args);
        return { data: null, error: new Error('response lost') };
      });
      await act(async () => { await expect(current.lift()).rejects.toThrow('response lost'); });
      await flush();
      expect(current.status).toBe('clear');
      reportOnServer();
      await run(() => current.refresh());
      expect(current.status).toBe('stopped');
      await run(() => current.lift());
      expect(server.open).toBe(false);
      expect(current.status).toBe('clear');
    });

    it('reads answers that have fields it does not know', async () => {
      const more = async (name: string, args: Record<string, unknown>) => {
        const { data, error } = await answer(name, args);
        const later = { addedLater: true };
        return { data: data && ('state' in data ? { ...data, ...later, state: { ...data.state, ...later } } : { ...data, ...later }), error };
      };
      mocks.rpc.mockImplementation(more);
      await mount();
      expect(await run(() => current.report('plan'))).toEqual({ reportId: REPORT });
      await run(() => current.lift());
      expect(current.status).toBe('clear');
    });
  });

  it('lift offline rejects and stays stopped', async () => {
    await mount();
    await run(() => current.report('check_in'));
    server.online = false;
    await act(async () => { await expect(current.lift()).rejects.toThrow('network down'); });
    expect(current.status).toBe('stopped');
    await run(() => current.refresh());
    expect(current.status).toBe('stopped');
  });

  it('retries a failed lift with the same operation, and a new stop gets a new one', async () => {
    await mount();
    await run(() => current.report('check_in'));
    const lifts = () => mocks.rpc.mock.calls.filter(([name]) => name === 'lift_safety_stops').map(([, args]) => args.p_operation_id);
    server.online = false;
    await act(async () => { await expect(current.lift()).rejects.toThrow(); });
    await act(async () => { await expect(current.lift()).rejects.toThrow(); });
    expect(lifts()[0]).toBe(lifts()[1]);
    server.online = true;
    await run(() => current.report('plan'));
    await run(() => current.lift());
    expect(lifts()[2]).not.toBe(lifts()[0]);
  });

  it('can lift a stop the switched-off server never accepted, so it cannot reappear', async () => {
    server.enabled = false;
    await mount();
    await run(() => current.report('check_in'));
    expect(current.status).toBe('stopped');
    await run(() => current.refresh());
    expect(current.status).toBe('stopped');
    await run(() => current.lift());
    expect(current.status).toBe('clear');
    expect(mocks.values.has(KEY_A)).toBe(false);
  });

  it('does not report a lift done when the server still has an open stop', async () => {
    server.open = true;
    await mount();
    mocks.rpc.mockImplementation(async (name: string, args: Record<string, string>) => name === 'lift_safety_stops'
      ? { data: { lifted: 0, state: state() }, error: null } : answer(name, args));
    await act(async () => { await expect(current.lift()).rejects.toThrow('safety-stop-still-open'); });
    expect(current.status).toBe('stopped');
  });

  it('holds a stop reported while a lift is in flight until the lift has settled', async () => {
    await mount();
    await run(() => current.report('check_in'));
    const gate = holdNext('lift_safety_stops');
    let lifting!: Promise<unknown>;
    await act(async () => { lifting = current.lift().catch(error => error); });
    await flush();
    server.calls.length = 0;
    let reporting!: Promise<unknown>;
    await act(async () => { reporting = current.report('plan'); void current.refresh(); });
    await flush();
    expect(server.calls).not.toContain('record_safety_stop');
    expect(mocks.values.has(KEY_A)).toBe(true);
    await run(async () => { gate.release(); await lifting; await reporting; });
    expect(await lifting).toBeInstanceOf(Error);
    expect(server.open).toBe(true);
    expect(current.status).toBe('stopped');
  });

  it('does not lift when a stop is reported while the lift is still sending the last one', async () => {
    server.online = false;
    await mount();
    await run(() => current.report('check_in'));
    server.online = true;
    server.calls.length = 0;
    const gate = holdNext('record_safety_stop');
    let lifting!: Promise<unknown>;
    await act(async () => { lifting = current.lift().catch(error => error); });
    await flush();
    let reporting!: Promise<unknown>;
    await act(async () => { reporting = current.report('plan'); });
    await flush();
    await run(async () => { gate.release(); await lifting; await reporting; });
    expect(await lifting).toBeInstanceOf(Error);
    expect(server.calls).not.toContain('lift_safety_stops');
    expect(server.open).toBe(true);
    expect(current.status).toBe('stopped');
  });

  it('a state answer asked before the stop was sent never publishes clear', async () => {
    server.online = false;
    await mount();
    await run(() => current.report('check_in'));
    let release!: () => void;
    let reads = 0;
    mocks.rpc.mockImplementation(async (name: string, args: Record<string, string>) => {
      if (name === 'get_safety_stop_state') {
        if (reads++ > 0) return { data: null, error: new Error('network down') };
        const stale = { data: state(), error: null };
        await new Promise<void>(resolve => { release = resolve; });
        return stale;
      }
      return answer(name, args);
    });
    server.online = true;
    server.enabled = false;
    let refreshing!: Promise<void>;
    await act(async () => { refreshing = current.refresh(); });
    await flush();
    server.enabled = true;
    mocks.rpc.mockImplementationOnce(answer).mockImplementationOnce(async () => ({ data: null, error: new Error('lift lost') }));
    seen.length = 0;
    await act(async () => { await expect(current.lift()).rejects.toThrow('lift lost'); });
    await run(async () => { release(); await refreshing; });
    expect(seen).not.toContain('clear');
    expect(current.status).toBe('stopped');
  });

  it('a new report never reuses an operation the server may already have lifted', async () => {
    await mount();
    mocks.rpc.mockImplementationOnce(async (name: string, args: Record<string, string>) => {
      await answer(name, args);
      return { data: null, error: new Error('response lost') };
    });
    await run(() => current.report('check_in'));
    server.open = false;
    await run(() => current.report('plan'));
    await run(() => current.refresh());
    expect(server.operations.size).toBe(2);
    expect(server.open).toBe(true);
    expect(current.status).toBe('stopped');
  });

  it('an older send finishing does not delete a newer unsent stop', async () => {
    await mount();
    const gate = holdNext('record_safety_stop');
    let first!: Promise<unknown>;
    await act(async () => { first = current.report('check_in'); });
    await flush();
    // The newer stop stays unsendable; the held call is already under way.
    mocks.rpc.mockImplementation(async () => ({ data: null, error: new Error('network down') }));
    await run(() => current.report('plan'));
    const newer = mocks.values.get(KEY_A);
    await run(async () => { gate.release(); await first; });
    expect(mocks.values.get(KEY_A)).toBe(newer);
    expect(current.pendingSync).toBe(true);
    expect(current.reportId).toBeNull();
  });

  it('a lift waits for an older send that is still on its way', async () => {
    await mount();
    const gate = holdNext('record_safety_stop');
    let first!: Promise<unknown>;
    await act(async () => { first = current.report('check_in'); });
    await flush();
    await run(() => current.report('plan'));
    let lifting!: Promise<unknown>;
    await act(async () => { lifting = current.lift(); });
    await flush();
    expect(mocks.rpc.mock.calls.map(([name]) => name)).not.toContain('lift_safety_stops');
    await run(async () => { gate.release(); await first; await lifting; });
    expect(server.open).toBe(false);
    expect(current.status).toBe('clear');
  });

  it('reads the state again when an older send opens a stop after clear', async () => {
    await mount();
    const gate = holdNext('record_safety_stop');
    let first!: Promise<unknown>;
    await act(async () => { first = current.report('check_in'); });
    await flush();
    await run(() => current.report('plan'));
    server.open = false;
    await run(() => current.refresh());
    expect(current.status).toBe('clear');
    await run(async () => { gate.release(); await first; });
    expect(server.open).toBe(true);
    expect(current.status).toBe('stopped');
  });

  it('does not send from a refresh whose storage write outlasted the start of a lift', async () => {
    server.online = false;
    await mount();
    mocks.storage.setItem.mockRejectedValueOnce(new Error('full'));
    await run(() => current.report('check_in'));
    server.online = true;
    server.enabled = false;
    let written!: () => void;
    mocks.storage.setItem.mockImplementationOnce(async (key, value) => {
      await new Promise<void>(resolve => { written = resolve; });
      mocks.values.set(key, value);
    });
    let refreshing!: Promise<void>;
    await act(async () => { refreshing = current.refresh(); });
    await flush();
    const gate = holdNext('lift_safety_stops');
    mocks.rpc.mockClear();
    let lifting!: Promise<unknown>;
    await act(async () => { lifting = current.lift(); });
    await flush();
    await run(async () => { written(); });
    expect(mocks.rpc.mock.calls.filter(([name]) => name === 'record_safety_stop')).toHaveLength(1);
    await run(async () => { gate.release(); await lifting; await refreshing; });
    expect(current.status).toBe('clear');
    expect(mocks.values.has(KEY_A)).toBe(false);
  });

  it('writes an unsaved stop again on the next refresh', async () => {
    server.online = false;
    await mount();
    mocks.storage.setItem.mockRejectedValueOnce(new Error('full'));
    await run(() => current.report('check_in'));
    expect(mocks.values.has(KEY_A)).toBe(false);
    await run(() => current.refresh());
    expect(mocks.values.has(KEY_A)).toBe(true);
  });

  it('stays stopped when the record cannot be removed after a lift', async () => {
    // The server never took this stop, so its record is still on the device.
    server.enabled = false;
    await mount();
    await run(() => current.report('check_in'));
    mocks.storage.removeItem.mockRejectedValue(new Error('keystore busy'));
    seen.length = 0;
    await act(async () => { await expect(current.lift()).rejects.toThrow('keystore busy'); });
    expect(current.status).toBe('stopped');
    expect(seen).not.toContain('clear');
    mocks.storage.removeItem.mockImplementation(async key => {
      if (key !== KEY_A) throw new Error('keystore busy');
      mocks.values.delete(key);
    });
    await run(() => current.lift());
    expect(current.status).toBe('clear');
  });

  it('ignores a seen marker read before a lift', async () => {
    await mount();
    await run(() => current.report('check_in'));
    let release!: () => void;
    mocks.storage.getItem.mockImplementationOnce(async key => mocks.values.get(key) ?? null)
      .mockImplementationOnce(async key => {
        const value = mocks.values.get(key) ?? null;
        await new Promise<void>(resolve => { release = resolve; });
        return value;
      });
    let refreshing!: Promise<void>;
    await act(async () => { refreshing = current.refresh(); });
    await flush();
    await run(() => current.lift());
    seen.length = 0;
    server.online = false;
    await run(async () => { release(); await refreshing; });
    expect(seen).not.toContain('stopped');
    expect(current.status).toBe('clear');
  });

  it('gives the report id once the server has the stop, and only to its owner', async () => {
    server.online = false;
    const renderer = await mount();
    expect(current.reportId).toBeNull();
    await run(() => current.report('check_in'));
    expect(current.reportId).toBeNull();
    server.online = true;
    await run(() => current.refresh());
    expect(current.pendingSync).toBe(false);
    expect(current.reportId).toBe(REPORT);
    mocks.session.userId = B;
    await act(async () => { renderer.update(createElement(Probe, { owner: B })); });
    await flush();
    expect(current.reportId).toBeNull();
    mocks.session.userId = A;
    await act(async () => { renderer.update(createElement(Probe, { owner: A })); });
    await flush();
    await run(() => current.lift());
    expect(current.reportId).toBeNull();
  });

  describe('through the real chunked storage', () => {
    const chunks = new Map<string, string>();
    async function useChunkStorage() {
      const { createChunkStorage } = await import('../../apps/mobile/src/chunk-storage');
      let generation = 0;
      const chunked = createChunkStorage({
        getItem: async key => chunks.get(key) ?? null,
        setItem: async (key, value) => { chunks.set(key, value); },
        removeItem: async key => { chunks.delete(key); },
      }, () => String(++generation));
      mocks.storage.getItem.mockImplementation(chunked.getItem);
      mocks.storage.setItem.mockImplementation(chunked.setItem);
      mocks.storage.removeItem.mockImplementation(chunked.removeItem);
    }
    /** A removal stopped part way leaves the manifest without its chunks. */
    const interrupt = (key: string) => { for (const name of [...chunks.keys()]) if (name.startsWith(`${key}-`) && /-\d+-\d+$/.test(name)) chunks.delete(name); };

    beforeEach(() => { chunks.clear(); });

    it.each([
      ['a record left half removed', () => interrupt(KEY_A)],
      ['an unreadable manifest', () => { chunks.set(KEY_A, '{'); }],
    ])('counts %s as a stop that can be lifted', async (_name, damage) => {
      server.online = false;
      await useChunkStorage();
      await mount();
      await run(() => current.report('check_in'));
      await unmountAll();
      damage();
      await launch();
      await useChunkStorage();
      server.online = true;
      seen.length = 0;
      await mount();
      expect(current.status).toBe('stopped');
      expect(seen).not.toContain('clear');
      await run(() => current.lift());
      expect(current.status).toBe('clear');
      expect([...chunks.keys()].filter(key => key === KEY_A)).toEqual([]);
    });

    it('counts a half-removed seen marker as seen', async () => {
      server.open = true;
      await useChunkStorage();
      await mount();
      await unmountAll();
      const seenKey = `strandcue-safety-stop-seen-${A}`;
      expect(chunks.has(seenKey)).toBe(true);
      interrupt(seenKey);
      await launch();
      await useChunkStorage();
      server.online = false;
      await mount();
      expect(current.status).toBe('stopped');
    });
  });

  it('shares one stop between every screen', async () => {
    let other!: Stop;
    const keep = (stop: Stop) => { other = stop; };
    function Second() { keep(useSafetyStop(A)); return null; }
    await mount();
    await act(async () => { mounted.push(create(createElement(Second))); });
    await run(() => current.report('plan'));
    expect(other.status).toBe('stopped');
  });

  it('coalesces concurrent refreshes and still reads once after the last call', async () => {
    await mount();
    server.calls.length = 0;
    await run(() => Promise.all(Array.from({ length: 20 }, () => current.refresh())));
    expect(server.calls.length).toBeLessThanOrEqual(2);
    server.open = true;
    await run(() => current.refresh());
    expect(current.status).toBe('stopped');
  });

  it('follows a stop made and lifted on another device', async () => {
    server.open = true;
    await mount();
    expect(current.status).toBe('stopped');
    server.open = false;
    await run(() => current.refresh());
    expect(current.status).toBe('clear');
  });

  describe('a stop and lift this device never saw', () => {
    it('is noticed once, from the time of the last lift', async () => {
      await mount();
      const before = current.lifts;
      liftOnServer();
      await run(() => current.refresh());
      expect(current.status).toBe('clear');
      expect(current.lifts).toBe(before + 1);
      await run(() => current.refresh());
      expect(current.lifts).toBe(before + 1);
      liftOnServer();
      await run(() => current.refresh());
      expect(current.lifts).toBe(before + 2);
    });

    it('is remembered, so an old lift clears nothing after a restart', async () => {
      await mount();
      liftOnServer();
      await run(() => current.refresh());
      await unmountAll();
      await launch();
      await mount();
      expect(current.status).toBe('clear');
      expect(current.lifts).toBe(0);
      liftOnServer();
      await run(() => current.refresh());
      expect(current.lifts).toBe(1);
    });

    it('is not mistaken for this device’s own lift, which already cleared everything', async () => {
      await mount();
      await run(() => current.report('check_in'));
      await run(() => current.lift());
      await run(() => current.refresh());
      expect(current.status).toBe('clear');
      expect(current.lifts).toBe(0);
    });
  });

  describe('a request that never settles', () => {
    const never = () => new Promise<never>(() => undefined);
    const pass = async (ms: number) => {
      await act(async () => { vi.advanceTimersByTime(ms); });
      await flush();
    };
    const operations = (name: string) =>
      mocks.rpc.mock.calls.filter(call => call[0] === name).map(call => call[1].p_operation_id);
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
    });

    it('is given up after 15 seconds and the same stop is sent again', async () => {
      await mount();
      mocks.rpc.mockImplementation((name: string, args: Record<string, string>) =>
        name === 'record_safety_stop' ? never() : answer(name, args));
      let reported: unknown;
      await act(async () => { void current.report('plan').then(value => { reported = value; }); });
      await pass(14_000);
      expect(reported).toBeUndefined();
      await pass(1_000);
      expect(reported).toEqual({ reportId: null });
      expect(current.status).toBe('stopped');
      mocks.rpc.mockImplementation(answer);
      await pass(30_000);
      const sent = operations('record_safety_stop');
      expect(sent.length).toBeGreaterThan(1);
      expect(new Set(sent).size).toBe(1);
      expect(current.pendingSync).toBe(false);
    });

    it('does not hold a lift for ever, and the lift can be tried again', async () => {
      await mount();
      await run(() => current.report('plan'));
      mocks.rpc.mockImplementation((name: string, args: Record<string, string>) =>
        name === 'lift_safety_stops' ? never() : answer(name, args));
      let failure: unknown;
      await act(async () => { void current.lift().catch(error => { failure = error; }); });
      await pass(15_000);
      expect(failure).toBeInstanceOf(Error);
      expect(current.status).toBe('stopped');
      mocks.rpc.mockImplementation(answer);
      await run(() => current.lift());
      expect(current.status).toBe('clear');
      expect(new Set(operations('lift_safety_stops')).size).toBe(1);
    });

    it('a lift that arrives late cannot close a stop reported since', async () => {
      await mount();
      await run(() => current.report('plan'));
      let late: Record<string, unknown> | undefined;
      mocks.rpc.mockImplementation((name: string, args: Record<string, unknown>) => {
        if (name !== 'lift_safety_stops') return answer(name, args);
        late = args;
        return never();
      });
      await act(async () => { void current.lift().catch(() => undefined); });
      await pass(15_000);
      mocks.rpc.mockImplementation(answer);
      await run(() => current.report('check_in'));
      expect(await answer('lift_safety_stops', late)).toMatchObject({ error: { message: 'safety-stop-changed' } });
      expect(server.open).toBe(true);
      await run(() => current.refresh());
      expect(current.status).toBe('stopped');
      await run(() => current.lift());
      expect(current.status).toBe('clear');
    });

    it('covers reading the session, and sends nothing when that answers too late', async () => {
      await mount();
      let answerSession!: (value: unknown) => void;
      mocks.getSession.mockImplementationOnce(() => new Promise(resolve => { answerSession = resolve; }));
      mocks.rpc.mockClear();
      let reported: unknown;
      await act(async () => { void current.report('plan').then(value => { reported = value; }); });
      await pass(15_000);
      expect(reported).toEqual({ reportId: null });
      await act(async () => { answerSession({ data: { session: { user: { id: A }, access_token: 'synthetic-token' } }, error: null }); });
      await flush();
      expect(operations('record_safety_stop')).toEqual([]);
    });

    it('is aborted where the client can do that', async () => {
      await mount();
      let signal: AbortSignal | undefined;
      mocks.rpc.mockImplementation((name: string, args: Record<string, string>) => name === 'record_safety_stop'
        ? Object.assign(never(), { abortSignal: (value: AbortSignal) => { signal = value; return never(); } })
        : answer(name, args));
      await act(async () => { void current.report('plan'); });
      await flush();
      expect(signal?.aborted).toBe(false);
      await pass(15_000);
      expect(signal?.aborted).toBe(true);
    });
  });

  it('stays stopped after a restart offline once a stop has been seen', async () => {
    server.open = true;
    await mount();
    await unmountAll();
    await launch();
    server.online = false;
    seen.length = 0;
    await mount();
    expect(current.status).toBe('stopped');
    expect(seen).not.toContain('clear');
  });

  it('owner B sees nothing of owner A’s unsent stop', async () => {
    server.online = false;
    const renderer = await mount(A);
    await run(() => current.report('check_in'));
    server.online = true;
    server.calls.length = 0;
    seen.length = 0;
    mocks.session.userId = B;
    await act(async () => { renderer.update(createElement(Probe, { owner: B })); });
    await flush();
    expect(seen).not.toContain('stopped');
    expect(current.status).toBe('clear');
    expect(current.pendingSync).toBe(false);
    expect(server.calls).not.toContain('record_safety_stop');
  });

  it('never sends one owner’s stop under another owner’s session', async () => {
    server.online = false;
    await mount(A);
    await run(() => current.report('check_in'));
    server.online = true;
    server.calls.length = 0;
    mocks.session.userId = B;
    await run(() => current.refresh());
    expect(server.calls).toEqual([]);
    expect(current.status).toBe('stopped');
  });

  it('an unreadable store or state call does not report clear when a pending stop exists', async () => {
    server.online = false;
    await mount();
    await run(() => current.report('check_in'));
    await run(() => current.refresh());
    expect(current.status).toBe('stopped');
    await unmountAll();
    await launch();
    server.online = true;
    server.calls.length = 0;
    seen.length = 0;
    mocks.storage.getItem.mockRejectedValue(new Error('keystore unavailable'));
    await mount();
    expect(seen).not.toContain('clear');
    await act(async () => { await expect(current.lift()).rejects.toThrow('keystore unavailable'); });
    expect(server.calls).not.toContain('lift_safety_stops');
    mocks.storage.getItem.mockImplementation(async (key: string) => mocks.values.get(key) ?? null);
  });

  it('treats a damaged record as a stop that can still be lifted', async () => {
    mocks.values.set(KEY_A, 'not json');
    await mount();
    expect(current.status).toBe('stopped');
    expect(seen).not.toContain('clear');
    await run(() => current.lift());
    expect(current.status).toBe('clear');
    expect(mocks.values.has(KEY_A)).toBe(false);
  });

  it('stays stopped when the device cannot save the stop', async () => {
    server.online = false;
    await mount();
    mocks.storage.setItem.mockRejectedValueOnce(new Error('full'));
    expect(await run(() => current.report('check_in'))).toEqual({ reportId: null });
    expect(current.status).toBe('stopped');
    server.online = true;
    await run(() => current.refresh());
    expect(current.pendingSync).toBe(false);
  });

  it('clearOwnerDeviceData removes the pending stop', async () => {
    server.online = false;
    await mount();
    await run(() => current.report('check_in'));
    await unmountAll();
    const { clearOwnerDeviceData } = await import('../../apps/mobile/src/owner-device-data');
    await clearOwnerDeviceData(A);
    expect([...mocks.values.keys()].filter(key => key.includes('safety'))).toEqual([]);
    server.online = true;
    server.calls.length = 0;
    await mount();
    expect(current.status).toBe('clear');
    expect(server.calls).not.toContain('record_safety_stop');
  });
});
