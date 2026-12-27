import { readdirSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { useSafetyStop as UseSafetyStop } from '../../apps/mobile/src/safety/use-safety-stop';
import { CURRENT_SAFETY_CONTENT, isSafetyStopAvailable, type SafetyContent } from '../../apps/mobile/src/safety/safety-content';
import { flush } from '../helpers/native-render';

const mocks = vi.hoisted(() => {
  const values = new Map<string, string>();
  return {
    values,
    session: { userId: '' },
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
    rpc: mocks.rpc,
    auth: { getSession: async () => ({ data: { session: { user: { id: mocks.session.userId } } }, error: null }) },
  },
}));

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const REPORT = '33333333-3333-4333-8333-333333333333';
const KEY_A = `strandcue-safety-stop-${A}`;

/** A small stand-in for the database functions. */
const server = { online: true, enabled: true, open: false, calls: [] as string[] };
const state = () => ({ enabled: server.enabled, open: server.open, openSince: server.open ? '2026-12-27T10:00:00+00:00' : null });
const answer = async (name: string) => {
  server.calls.push(name);
  if (!server.online) return { data: null, error: new Error('network down') };
  if (name === 'record_safety_stop') {
    if (!server.enabled) return { data: null, error: { message: 'safety-stop-disabled' } };
    server.open = true;
    return { data: { reportId: REPORT, state: state() }, error: null };
  }
  if (name === 'lift_safety_stops') {
    server.open = false;
    return { data: { lifted: 1, state: state() }, error: null };
  }
  return { data: state(), error: null };
};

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
  Object.assign(server, { online: true, enabled: true, open: false, calls: [] });
  mocks.rpc.mockImplementation(answer);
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
    expect(isSafetyStopAvailable(content(approval))).toBe(true);
  });

  it('no PLACEHOLDER: text in approved content', () => {
    const wording = JSON.stringify(CURRENT_SAFETY_CONTENT);
    expect(isSafetyStopAvailable(CURRENT_SAFETY_CONTENT) && wording.includes('PLACEHOLDER:')).toBe(false);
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
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === 'record_safety_stop') await new Promise<void>(resolve => { release = resolve; });
      return answer(name);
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
    expect([...mocks.values.keys()]).toEqual([]);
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
    mocks.rpc.mockImplementation(async (name: string) => name === 'lift_safety_stops'
      ? { data: { lifted: 0, state: state() }, error: null } : answer(name));
    await act(async () => { await expect(current.lift()).rejects.toThrow('safety-stop-still-open'); });
    expect(current.status).toBe('stopped');
  });

  it('a stop reported while a lift is in flight survives it', async () => {
    await mount();
    await run(() => current.report('check_in'));
    let release!: () => void;
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === 'lift_safety_stops') await new Promise<void>(resolve => { release = resolve; });
      return answer(name);
    });
    let lifting!: Promise<unknown>;
    await act(async () => { lifting = current.lift().catch(error => error); });
    await flush();
    server.online = false;
    await run(() => current.report('plan'));
    server.online = true;
    mocks.rpc.mockImplementation(answer);
    await run(async () => { release(); await lifting; });
    expect(await lifting).toBeInstanceOf(Error);
    expect(current.status).toBe('stopped');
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
