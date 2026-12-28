import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthApiError } from '@supabase/supabase-js';

import { useAccount } from '../../apps/mobile/src/auth';
import { clearOwnerDeviceData } from '../../apps/mobile/src/owner-device-data';
import { useSafetyStop } from '../../apps/mobile/src/safety/use-safety-stop';

const mocks = vi.hoisted(() => {
  const values = new Map<string, string>();
  return {
    values,
    getUser: vi.fn(),
    rpc: vi.fn(),
    session: { userId: null as string | null },
    clearReminders: vi.fn(),
    storage: {
      getItem: vi.fn(async (key: string) => values.get(key) ?? null),
      setItem: vi.fn(async (key: string, value: string) => { values.set(key, value); }),
      removeItem: vi.fn(async (key: string) => { values.delete(key); }),
    },
    authListener: undefined as ((event: string) => void) | undefined,
  };
});

vi.mock('react-native', () => ({
  AppState: { addEventListener: () => ({ remove() {} }) },
  Text: () => null,
  View: () => null,
}));
vi.mock('expo-crypto', async () => (await import('./support/expo-crypto-mock')).expoCryptoMock);
vi.mock('expo-linking', () => ({ getInitialURL: async () => null, addEventListener: () => ({ remove() {} }) }));
vi.mock('../../apps/mobile/src/ui.tsx', () => ({ Button: () => null, Field: () => null, Page: () => null, styles: {} }));
vi.mock('../../apps/mobile/src/reminder-owner-lifecycle.ts', () => ({ clearReminderOwnerState: mocks.clearReminders }));
vi.mock('../../apps/mobile/src/client.ts', () => ({
  RECOVERY_KEY: 'recovery',
  RECOVERY_ACTIVE_KEY: 'recovery-active',
  secureStorage: mocks.storage,
  supabase: {
    // Like the real builder, the call accepts a per-request header.
    rpc: (...args: unknown[]) => {
      const call = mocks.rpc(...args);
      return Object.assign(call, { setHeader: () => call });
    },
    auth: {
      getUser: mocks.getUser,
      getSession: async () => ({ data: { session: mocks.session.userId ? { user: { id: mocks.session.userId }, access_token: 'synthetic-token' } : null }, error: null }),
      signOut: async () => ({ error: null }),
      onAuthStateChange: (listener: (event: string) => void) => {
        mocks.authListener = listener;
        return { data: { subscription: { unsubscribe() {} } } };
      },
      startAutoRefresh() {},
      stopAutoRefresh() {},
    },
  },
}));

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const RECORD = '33333333-3333-4333-8333-333333333333';

/** Every key the app writes for one account, with the indexes that find the drafts. */
function seed(owner: string) {
  for (const kind of ['service', 'shelf', 'tool', 'activity']) {
    const key = `strandcue-${kind}-draft-${owner}-${RECORD}`;
    mocks.values.set(`strandcue-${kind}-drafts-${owner}`, JSON.stringify([key]));
    mocks.values.set(key, '{}');
  }
  mocks.values.set(`strandcue-draft-${owner}`, '{}');
  mocks.values.set(`strandcue-export-last-${owner}`, RECORD);
  mocks.values.set(`strandcue.weather.settings.v1.${owner}`, '{}');
  mocks.values.set(`strandcue.weather.cache.v1.${owner}`, '{}');
}
const keysFor = (owner: string) => [...mocks.values].filter(([key]) => key.includes(owner)).map(([key]) => key);

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.values.clear();
  mocks.clearReminders.mockResolvedValue(undefined);
  mocks.session.userId = null;
});

describe('clearing one account from the device', () => {
  it('removes every draft and saved setting of that account and nothing else', async () => {
    seed(A);
    seed(B);
    const others = keysFor(B);
    await clearOwnerDeviceData(A);
    expect(keysFor(A)).toEqual([]);
    expect(keysFor(B)).toEqual(others);
    expect(mocks.clearReminders).toHaveBeenCalledWith(A);
  });

  it('clears everything else when one part fails, and reports the failure', async () => {
    seed(A);
    mocks.clearReminders.mockRejectedValueOnce(new Error('notifications unavailable'));
    await expect(clearOwnerDeviceData(A)).rejects.toThrow('device-cleanup-incomplete');
    expect(keysFor(A)).toEqual([]);
  });

  it('reports a damaged activity index once, then lets a retry succeed', async () => {
    mocks.values.set(`strandcue-activity-drafts-${A}`, 'not json');
    await expect(clearOwnerDeviceData(A)).rejects.toThrow('device-cleanup-incomplete');
    await expect(clearOwnerDeviceData(A)).resolves.toBeUndefined();
    expect(keysFor(A)).toEqual([]);
  });
});

async function launch() {
  function Harness() { useAccount(); return null; }
  await act(async () => { create(createElement(Harness)); await new Promise(resolve => setTimeout(resolve, 10)); });
}

describe('a session that ends without the person signing out', () => {
  it('clears the last account when the app starts with a revoked session', async () => {
    seed(A);
    mocks.values.set('strandcue-service-draft-owner', A);
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: new AuthApiError('revoked', 403, 'session_not_found') });
    await launch();
    await vi.waitFor(() => expect(keysFor(A)).toEqual([]));
  });

  it('clears the signed-in account when the session is signed out underneath it', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: A } }, error: null });
    await launch();
    seed(A);
    await act(async () => { mocks.authListener?.('SIGNED_OUT'); await new Promise(resolve => setTimeout(resolve, 10)); });
    await vi.waitFor(() => expect(keysFor(A)).toEqual([]));
  });

  it('keeps drafts when the server cannot be reached', async () => {
    seed(A);
    mocks.values.set('strandcue-service-draft-owner', A);
    const before = keysFor(A);
    mocks.getUser.mockRejectedValue(new Error('network down'));
    await launch();
    expect(keysFor(A)).toEqual(before);
  });
});

describe('a stop that was not sent when the session ended by itself', () => {
  const pendingKey = `strandcue-safety-stop-${A}`;
  const revoked = { data: { user: null }, error: new AuthApiError('revoked', 403, 'session_not_found') };
  const server = { online: true, open: false };
  let stop: ReturnType<typeof useSafetyStop> | null = null;
  const keep = (value: typeof stop) => { stop = value; };
  function Stop({ owner }: { owner: string }) { keep(useSafetyStop(owner)); return null; }
  function App() {
    const { user } = useAccount();
    return user ? createElement(Stop, { key: user.id, owner: user.id }) : null;
  }
  const settle = () => new Promise(resolve => setTimeout(resolve, 20));
  const records = () => mocks.rpc.mock.calls.filter(call => call[0] === 'record_safety_stop').map(call => call[1]);
  async function signIn(id: string) {
    stop = null;
    mocks.session.userId = id;
    mocks.getUser.mockResolvedValue({ data: { user: { id } }, error: null });
    await act(async () => { mocks.authListener?.('SIGNED_IN'); await settle(); });
  }
  const endings: [string, () => Promise<void>][] = [
    ['is revoked', async () => {
      mocks.getUser.mockResolvedValue(revoked);
      await act(async () => { mocks.authListener?.('TOKEN_REFRESHED'); await settle(); });
    }],
    ['is signed out underneath', async () => {
      await act(async () => { mocks.authListener?.('SIGNED_OUT'); await settle(); });
    }],
    ['is replaced by another account', async () => { await signIn(B); }],
  ];
  let renderer: ReturnType<typeof create>;

  /** Signed in as A, offline, with a stop reported. */
  async function reportOffline() {
    mocks.session.userId = A;
    mocks.getUser.mockResolvedValue({ data: { user: { id: A } }, error: null });
    await act(async () => { renderer = create(createElement(App)); await settle(); });
    server.online = false;
    await act(async () => { await stop!.report('check_in'); });
  }

  beforeEach(() => {
    Object.assign(server, { online: true, open: false });
    mocks.rpc.mockImplementation(async (name: string) => {
      if (!server.online) return { data: null, error: new Error('network down') };
      if (name === 'record_safety_stop') server.open = true;
      const state = { enabled: true, open: server.open, openSince: server.open ? '2026-12-27T10:00:00+00:00' : null, lastLiftedAt: null, reports: server.open ? 1 : 0 };
      return { data: name === 'record_safety_stop' ? { reportId: RECORD, added: true, state } : state, error: null };
    });
  });
  afterEach(async () => {
    await act(async () => { renderer.unmount(); });
    await clearOwnerDeviceData(A);
    await clearOwnerDeviceData(B);
  });

  it.each(endings)('is kept when the session %s, hidden from others, and sent when its owner is back', async (_name, end) => {
    seed(A);
    await reportOffline();
    const sent = records()[0];
    expect(sent).toBeDefined();
    await end();
    await vi.waitFor(() => expect(keysFor(A)).toEqual([pendingKey]));

    server.online = true;
    mocks.rpc.mockClear();
    await signIn(B);
    expect(stop).toMatchObject({ status: 'clear', pendingSync: false });
    expect(records()).toEqual([]);
    expect(keysFor(A)).toEqual([pendingKey]);

    await signIn(A);
    expect(records()).toEqual([sent]);
    expect(stop).toMatchObject({ status: 'stopped', pendingSync: false });
    expect(mocks.values.has(pendingKey)).toBe(false);
  });

  it('is written down as the session ends when it could not be saved before', async () => {
    mocks.storage.setItem.mockImplementation(async (key, value) => {
      if (key === pendingKey) throw new Error('full');
      mocks.values.set(key, value);
    });
    await reportOffline();
    expect(mocks.values.has(pendingKey)).toBe(false);
    mocks.storage.setItem.mockImplementation(async (key, value) => { mocks.values.set(key, value); });
    await endings[0]![1]();
    await vi.waitFor(() => expect(mocks.values.has(pendingKey)).toBe(true));
  });

  it('is removed by a confirmed sign-out or an account deletion', async () => {
    await reportOffline();
    expect(mocks.values.has(pendingKey)).toBe(true);
    await clearOwnerDeviceData(A);
    await endings[1]![1]();
    expect(keysFor(A)).toEqual([]);
  });
});
