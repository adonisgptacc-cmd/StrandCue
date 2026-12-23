import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';

import { Records } from '../../apps/mobile/src/records';

// A cold start: nothing is in memory, so the app only knows what the server says.
// Row-level security hides a deleting account's profile row, which looks the
// same as a new account unless the app also asks deletion_status().
const mocks = vi.hoisted(() => ({
  loadProfile: vi.fn(),
  rpc: vi.fn(),
  signOut: vi.fn(),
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
    AppState: { addEventListener: () => ({ remove: () => undefined }) },
    Platform: { OS: 'web' },
    Image: host('img'), Pressable: host('button'), ScrollView: host('main'),
    StyleSheet: { create: (value: unknown) => value },
    Text: host('span'), TextInput: host('input'), View: host('div'),
  };
});
vi.mock('expo-crypto', () => ({ randomUUID: () => '30000000-0000-4000-8000-000000000001' }));
vi.mock('../../apps/mobile/src/client.ts', () => ({
  RECOVERY_KEY: 'strandcue-recovery',
  secureStorage: { getItem: vi.fn(async () => null), setItem: vi.fn(), removeItem: vi.fn() },
  supabase: {
    auth: { signOut: mocks.signOut },
    from: () => ({ select: () => ({ maybeSingle: mocks.loadProfile }) }),
    rpc: mocks.rpc,
  },
}));
vi.mock('../../apps/mobile/src/passport-api.ts', () => ({ loadPassport: vi.fn(async () => null), savePassport: vi.fn() }));
vi.mock('../../apps/mobile/src/services-api.ts', () => ({ loadService: vi.fn(), loadServices: vi.fn() }));
vi.mock('../../apps/mobile/src/activities.tsx', () => ({ Activities: () => null }));
vi.mock('../../apps/mobile/src/shelf.tsx', () => ({ Shelf: () => null }));
vi.mock('../../apps/mobile/src/tools.tsx', () => ({ Tools: () => null }));
vi.mock('../../apps/mobile/src/screens/ExportScreen.tsx', () => ({ ExportScreen: () => null }));
// The real module loads native notifications, which never settle under Node.
vi.mock('../../apps/mobile/src/reminder-owner-lifecycle.ts', () => ({ clearReminderOwnerState: vi.fn(async () => undefined) }));

const user = { id: '20000000-0000-4000-8000-000000000001', email_confirmed_at: '2026-09-01T00:00:00.000Z' } as User;
const SETUP = 'Create my private profile';

function server(accountStatus: 'active' | 'deleting' | 'deleted') {
  let current = accountStatus;
  mocks.loadProfile.mockImplementation(async () => ({
    data: current === 'active' && accountStatus !== 'active' ? { username: 'returning_owner' } : null,
    error: null,
  }));
  mocks.rpc.mockImplementation(async (name: string) => {
    if (name === 'deletion_status') {
      return { data: {
        accountStatus: current, tombstoneExists: current !== 'active',
        deletedAt: null, purgeCompletedAt: null, deletionReason: null,
      }, error: null };
    }
    if (name === 'deletion_cancel') {
      current = 'active';
      return { data: { accountStatus: 'active', message: 'restored' }, error: null };
    }
    return { data: null, error: null };
  });
}

async function start() {
  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = create(createElement(Records, { user })); });
  return renderer;
}
const shown = (renderer: ReactTestRenderer) => JSON.stringify(renderer.toJSON());
const button = (renderer: ReactTestRenderer, label: string) =>
  renderer.root.find(node => node.type === 'button' && node.props.accessibilityLabel === label);
const press = async (renderer: ReactTestRenderer, label: string) => {
  await act(async () => { button(renderer, label).props.onPress(); });
};

const originalConsoleError = console.error.bind(console);
let consoleSpy: ReturnType<typeof vi.spyOn>;
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  consoleSpy = vi.spyOn(console, 'error').mockImplementation((message?: unknown, ...details: unknown[]) => {
    if (String(message).includes('react-test-renderer is deprecated')) return;
    originalConsoleError(message, ...details);
  });
});
afterAll(() => consoleSpy.mockRestore());
beforeEach(() => {
  vi.clearAllMocks();
  mocks.signOut.mockResolvedValue({ error: null });
});

describe('deletion state after an app restart', () => {
  it('offers cancellation instead of username setup, and reopens the record once cancelled', async () => {
    server('deleting');
    const renderer = await start();
    expect(shown(renderer)).not.toContain(SETUP);
    expect(shown(renderer)).toContain('Deletion is in progress');
    expect(shown(renderer)).not.toContain('Delete my account');

    await press(renderer, 'Cancel deletion');

    expect(mocks.rpc).toHaveBeenCalledWith('deletion_cancel', {});
    expect(button(renderer, 'Today')).toBeTruthy();
    expect(shown(renderer)).not.toContain('Deletion is in progress');
    await act(async () => renderer.unmount());
  });

  it('lets a stale session sign out so it can sign in again and cancel', async () => {
    server('deleting');
    const answer = mocks.rpc.getMockImplementation()!;
    mocks.rpc.mockImplementation(async (name: string) => name === 'deletion_cancel'
      ? { data: null, error: { message: 'recent-auth-required' } } : answer(name));
    const renderer = await start();
    await press(renderer, 'Cancel deletion');
    expect(shown(renderer)).toContain('sign out and sign in again, then cancel the deletion');
    expect(button(renderer, 'Cancel deletion')).toBeTruthy();
    await press(renderer, 'Sign out');
    await act(async () => { await vi.waitFor(() => expect(mocks.signOut).toHaveBeenCalledWith({ scope: 'local' })); });
    await act(async () => renderer.unmount());
  });

  it('opens the record when a cancel succeeded but its response was lost', async () => {
    server('deleting');
    const answer = mocks.rpc.getMockImplementation()!;
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name !== 'deletion_cancel') return answer(name);
      await answer(name);
      return { data: null, error: { message: 'connection lost' } };
    });
    const renderer = await start();
    await press(renderer, 'Cancel deletion');
    expect(button(renderer, 'Today')).toBeTruthy();
    await act(async () => renderer.unmount());
  });

  it('keeps the cancel error when the status reload fails too', async () => {
    server('deleting');
    const answer = mocks.rpc.getMockImplementation()!;
    let offline = false;
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === 'deletion_cancel') offline = true;
      return offline ? { data: null, error: { message: 'connection lost' } } : answer(name);
    });
    const renderer = await start();
    await press(renderer, 'Cancel deletion');
    expect(shown(renderer)).toContain('Deletion could not be cancelled.');
    await act(async () => renderer.unmount());
  });

  it('shows the account as deleted when the purge ran before the cancel', async () => {
    server('deleting');
    const answer = mocks.rpc.getMockImplementation()!;
    let purged = false;
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === 'deletion_cancel') { purged = true; return { data: null, error: { message: 'profile-not-found' } }; }
      const response = await answer(name);
      return purged && name === 'deletion_status'
        ? { data: { ...(response.data as object), accountStatus: 'deleted' }, error: null } : response;
    });
    const renderer = await start();
    await press(renderer, 'Cancel deletion');
    expect(shown(renderer)).toContain('This account has been permanently deleted.');
    await act(async () => renderer.unmount());
  });

  it('does not offer username setup when the profile cannot be read', async () => {
    server('deleting');
    mocks.loadProfile.mockResolvedValueOnce({ data: null, error: { message: 'connection lost' } });
    const renderer = await start();
    expect(shown(renderer)).not.toContain(SETUP);
    await press(renderer, 'Try again');
    expect(shown(renderer)).toContain('Deletion is in progress');
    await act(async () => renderer.unmount());
  });

  it('says a purged account is deleted and offers no setup or cancellation', async () => {
    server('deleted');
    const renderer = await start();
    expect(shown(renderer)).toContain('This account has been permanently deleted.');
    expect(shown(renderer)).not.toContain(SETUP);
    expect(shown(renderer)).not.toContain('Cancel deletion');
    expect(button(renderer, 'Sign out')).toBeTruthy();
    await act(async () => renderer.unmount());
  });

  it('still shows username setup to a new account', async () => {
    server('active');
    const renderer = await start();
    expect(shown(renderer)).toContain(SETUP);
    await act(async () => renderer.unmount());
  });

  it('does not guess when the account status cannot be read, and retries', async () => {
    server('deleting');
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { message: 'connection lost' } });
    const renderer = await start();
    expect(shown(renderer)).not.toContain(SETUP);
    await press(renderer, 'Try again');
    expect(shown(renderer)).toContain('Deletion is in progress');
    await act(async () => renderer.unmount());
  });
});
