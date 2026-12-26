import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthApiError } from '@supabase/supabase-js';

import { useAccount } from '../../apps/mobile/src/auth';
import { clearOwnerDeviceData } from '../../apps/mobile/src/owner-device-data';

const mocks = vi.hoisted(() => {
  const values = new Map<string, string>();
  return {
    values,
    getUser: vi.fn(),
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
vi.mock('expo-linking', () => ({ getInitialURL: async () => null, addEventListener: () => ({ remove() {} }) }));
vi.mock('../../apps/mobile/src/ui.tsx', () => ({ Button: () => null, Field: () => null, Page: () => null, styles: {} }));
vi.mock('../../apps/mobile/src/reminder-owner-lifecycle.ts', () => ({ clearReminderOwnerState: mocks.clearReminders }));
vi.mock('../../apps/mobile/src/client.ts', () => ({
  RECOVERY_KEY: 'recovery',
  RECOVERY_ACTIVE_KEY: 'recovery-active',
  secureStorage: mocks.storage,
  supabase: {
    auth: {
      getUser: mocks.getUser,
      getSession: async () => ({ data: { session: null }, error: null }),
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
