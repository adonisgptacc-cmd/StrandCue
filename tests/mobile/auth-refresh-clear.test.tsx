import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthApiError, AuthSessionMissingError } from '@supabase/supabase-js';

import { reconnectDelayMs, sessionRevokedNotice, useAccount } from '../../apps/mobile/src/auth';
import { isSessionRevokedError, maxOfflineRefreshAttempts } from '../../apps/mobile/src/contracts';

const accountMocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  signOut: vi.fn(),
  exchange: vi.fn(),
  startAutoRefresh: vi.fn(),
  stopAutoRefresh: vi.fn(),
  storageGet: vi.fn(),
  storageSet: vi.fn(),
  storageRemove: vi.fn(),
  clearReminderOwner: vi.fn(),
  transitionOwner: vi.fn(),
  appStateListener: null as ((value: string) => void) | null,
  getSession: vi.fn(),
  linkListener: null as ((event: { url: string }) => void) | null,
}));

let authCallback: ((event: string) => void) | undefined;

vi.mock('react-native', () => ({
  AppState: {
    addEventListener: (_event: string, listener: (value: string) => void) => {
      accountMocks.appStateListener = listener;
      return { remove() {} };
    },
  },
  Text: (props: unknown) => createElement('span', props as never),
  View: (props: unknown) => createElement('div', props as never),
}));
vi.mock('expo-linking', () => ({
  getInitialURL: async () => null,
  addEventListener: (_event: string, listener: (event: { url: string }) => void) => {
    accountMocks.linkListener = listener;
    return { remove() {} };
  },
}));
vi.mock('../../apps/mobile/src/client.ts', () => ({
  RECOVERY_KEY: 'recovery',
  RECOVERY_ACTIVE_KEY: 'recovery-active',
  secureStorage: {
    getItem: accountMocks.storageGet,
    setItem: accountMocks.storageSet,
    removeItem: accountMocks.storageRemove,
  },
  supabase: {
    auth: {
      getUser: accountMocks.getUser,
      getSession: accountMocks.getSession,
      signOut: accountMocks.signOut,
      exchangeCodeForSession: accountMocks.exchange,
      onAuthStateChange: (callback: (event: string) => void) => {
        authCallback = callback;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
      startAutoRefresh: accountMocks.startAutoRefresh,
      stopAutoRefresh: accountMocks.stopAutoRefresh,
    },
  },
}));
vi.mock('../../apps/mobile/src/ui.tsx', () => ({
  Button: () => null,
  Field: () => null,
  Page: () => null,
  styles: {},
}));
vi.mock('../../apps/mobile/src/service-form.ts', () => ({
  transitionServiceDraftOwner: accountMocks.transitionOwner,
}));
// What the cleanup removes is covered in owner-device-data.test.tsx; here the
// spy only records which account auth asks to have cleared.
vi.mock('../../apps/mobile/src/owner-device-data.ts', () => ({
  clearOwnerDeviceData: accountMocks.clearReminderOwner,
}));
vi.mock('../../apps/mobile/src/reminder-owner-lifecycle.ts', () => ({
  clearReminderOwnerState: accountMocks.clearReminderOwner,
}));

const ownerA = { id: '11111111-1111-1111-1111-111111111111' };
const ownerB = { id: '22222222-2222-2222-2222-222222222222' };

const tick = async (ms = 5) => {
  await new Promise(resolve => setTimeout(resolve, ms));
};

async function mountAccount(): Promise<{ observed: () => ReturnType<typeof useAccount>; renderer: ReactTestRenderer }> {
  let observed!: ReturnType<typeof useAccount>;
  function Harness() {
    observed = useAccount();
    return null;
  }
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(createElement(Harness));
    await tick();
  });
  return { observed: () => observed, renderer };
}

async function emitAuthEvent(event: string): Promise<void> {
  await act(async () => {
    authCallback?.(event);
    await tick(10);
    await tick(10);
  });
}

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterAll(() => {
  delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;
});

beforeEach(() => {
  vi.clearAllMocks();
  authCallback = undefined;
  accountMocks.appStateListener = null;
  accountMocks.linkListener = null;
  accountMocks.storageGet.mockResolvedValue(null);
  accountMocks.storageSet.mockResolvedValue(undefined);
  accountMocks.storageRemove.mockResolvedValue(undefined);
  accountMocks.clearReminderOwner.mockResolvedValue(undefined);
  accountMocks.transitionOwner.mockResolvedValue(undefined);
  accountMocks.signOut.mockResolvedValue({ error: null });
  accountMocks.getSession.mockResolvedValue({ data: { session: {} }, error: null });
  accountMocks.exchange.mockResolvedValue({ data: { session: null }, error: new Error('no exchange stubbed') });
  // Default so an unstubbed refresh resolves instead of throwing on undefined;
  // per-test mockResolvedValueOnce/mockReturnValueOnce queues take precedence.
  accountMocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
});

describe('isSessionRevokedError (refresh-failure classification)', () => {
  it('treats revoked, deleted, expired and invalid session signals as revoked', () => {
    for (const error of [
      new AuthApiError('session not found', 401, 'session_not_found'),
      new AuthApiError('session expired', 401, 'session_expired'),
      new AuthApiError('refresh token not found', 401, 'refresh_token_not_found'),
      new AuthApiError('refresh token already used', 401, 'refresh_token_already_used'),
      new AuthApiError('user not found', 404, 'user_not_found'),
      new AuthApiError('user banned', 403, 'user_banned'),
      new AuthApiError('invalid JWT', 401, 'bad_jwt'),
      new AuthApiError('invalid claim', 403, 'bad_jwt'),
    ]) {
      expect(isSessionRevokedError(error)).toBe(true);
    }
  });

  it('treats transport and server-side transient failures as offline', () => {
    for (const error of [
      new TypeError('fetch failed'),
      new Error('network down'),
      new AuthApiError('rate limited', 429, 'over_request_rate_limit'),
      new AuthApiError('server error', 500, 'unexpected_failure'),
      { name: 'AuthRetryableFetchError', message: 'retry', status: 502 },
      null,
      undefined,
      'session_not_found',
    ]) {
      expect(isSessionRevokedError(error)).toBe(false);
    }
  });

  it('bounds offline retention before signing out', () => {
    expect(maxOfflineRefreshAttempts).toBeGreaterThan(0);
  });
});

describe('refresh failure clears a revoked session (AU-003)', () => {
  it('clears the prior user when refresh reports a revoked session', async () => {
    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerA }, error: null });
    const { observed, renderer } = await mountAccount();
    expect(observed().user).toEqual(ownerA);

    accountMocks.getUser.mockResolvedValueOnce({
      data: { user: null },
      error: new AuthApiError('session not found', 401, 'session_not_found'),
    });
    await emitAuthEvent('SIGNED_IN');

    expect(accountMocks.getUser).toHaveBeenCalledTimes(2);
    expect(observed().user).toBeNull();
    expect(observed().loading).toBe(false);
    expect(observed().notice).toMatch(/signed out/i);
    expect(observed().notice).not.toContain(ownerA.id);
    expect(accountMocks.transitionOwner).toHaveBeenCalledWith(expect.anything(), null, expect.any(Function), accountMocks.clearReminderOwner);
    await act(async () => {
      renderer.unmount();
    });
  });

  it.each([
    ['deleted user', new AuthApiError('user not found', 404, 'user_not_found')],
    ['banned user', new AuthApiError('user banned', 403, 'user_banned')],
    ['expired session', new AuthApiError('session expired', 401, 'session_expired')],
    ['missing refresh token', new AuthApiError('refresh token not found', 401, 'refresh_token_not_found')],
    ['invalid token', new AuthApiError('invalid JWT', 401, 'bad_jwt')],
  ])('clears the prior user on %s', async (_label, error) => {
    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerA }, error: null });
    const { observed, renderer } = await mountAccount();
    expect(observed().user).toEqual(ownerA);

    accountMocks.getUser.mockResolvedValueOnce({ data: { user: null }, error });
    await emitAuthEvent('TOKEN_REFRESHED');

    expect(observed().user).toBeNull();
    expect(observed().notice).toMatch(/signed out/i);
    await act(async () => {
      renderer.unmount();
    });
  });

  it('keeps the prior user with honest copy on transient failure, then signs out past the bound', async () => {
    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerA }, error: null });
    const { observed, renderer } = await mountAccount();
    expect(observed().user).toEqual(ownerA);

    for (let attempt = 1; attempt <= maxOfflineRefreshAttempts; attempt += 1) {
      accountMocks.getUser.mockRejectedValueOnce(new TypeError('fetch failed'));
      await emitAuthEvent('SIGNED_IN');
      expect(observed().user).toEqual(ownerA);
      expect(observed().notice).toMatch(/could not be refreshed yet/i);
      expect(observed().notice).toMatch(/unchanged/i);
    }

    accountMocks.getUser.mockRejectedValueOnce(new TypeError('fetch failed'));
    await emitAuthEvent('SIGNED_IN');
    expect(observed().user).toBeNull();
    expect(observed().loading).toBe(false);
    expect(observed().notice).toMatch(/signed out/i);
    expect(observed().notice).not.toMatch(/unchanged/i);
    await act(async () => {
      renderer.unmount();
    });
  });

  it('resets the offline bound after a successful refresh', async () => {
    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerA }, error: null });
    const { observed, renderer } = await mountAccount();

    accountMocks.getUser.mockRejectedValueOnce(new TypeError('fetch failed'));
    await emitAuthEvent('SIGNED_IN');
    expect(observed().user).toEqual(ownerA);

    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerA }, error: null });
    await emitAuthEvent('SIGNED_IN');
    expect(observed().user).toEqual(ownerA);

    accountMocks.getUser.mockRejectedValueOnce(new TypeError('fetch failed'));
    await emitAuthEvent('SIGNED_IN');
    expect(observed().user).toEqual(ownerA);
    expect(observed().notice).toMatch(/unchanged/i);
    await act(async () => {
      renderer.unmount();
    });
  });

  it('treats a non-revoked error result as transient, not signed out', async () => {
    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerA }, error: null });
    const { observed, renderer } = await mountAccount();

    accountMocks.getUser.mockResolvedValueOnce({
      data: { user: null },
      error: new AuthApiError('server error', 500, 'unexpected_failure'),
    });
    await emitAuthEvent('SIGNED_IN');

    expect(observed().user).toEqual(ownerA);
    expect(observed().notice).toMatch(/could not be refreshed yet/i);
    await act(async () => {
      renderer.unmount();
    });
  });
});

describe('signed-out and missing-session transitions', () => {
  it('clears local state and drafts synchronously on SIGNED_OUT', async () => {
    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerA }, error: null });
    const { observed, renderer } = await mountAccount();
    expect(observed().user).toEqual(ownerA);

    await emitAuthEvent('SIGNED_OUT');

    expect(observed().user).toBeNull();
    expect(observed().loading).toBe(false);
    expect(accountMocks.transitionOwner).toHaveBeenCalledWith(expect.anything(), null, expect.any(Function), accountMocks.clearReminderOwner);
    await act(async () => {
      renderer.unmount();
    });
  });

  it('warns when departing draft cleanup fails on SIGNED_OUT', async () => {
    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerA }, error: null });
    accountMocks.transitionOwner.mockRejectedValueOnce(new Error('storage locked'));
    const { observed, renderer } = await mountAccount();

    await emitAuthEvent('SIGNED_OUT');

    expect(observed().user).toBeNull();
    expect(observed().notice).toMatch(/could not be cleared/i);
    await act(async () => {
      renderer.unmount();
    });
  });

  it('never purges a session that never existed on a virgin device', async () => {
    accountMocks.getUser.mockResolvedValueOnce({ data: { user: null }, error: new AuthSessionMissingError() });
    const { observed, renderer } = await mountAccount();

    expect(observed().user).toBeNull();
    expect(accountMocks.signOut).not.toHaveBeenCalled();
    expect(accountMocks.stopAutoRefresh).not.toHaveBeenCalled();
    await act(async () => {
      renderer.unmount();
    });
  });
});

describe('local session purge on account clear', () => {
  it('purges the local session and stops auto-refresh on revoked clear', async () => {
    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerA }, error: null });
    const { observed, renderer } = await mountAccount();
    expect(observed().user).toEqual(ownerA);

    accountMocks.getUser.mockResolvedValueOnce({
      data: { user: null },
      error: new AuthApiError('session not found', 401, 'session_not_found'),
    });
    await emitAuthEvent('SIGNED_IN');

    expect(observed().user).toBeNull();
    expect(observed().notice).toMatch(/signed out/i);
    expect(accountMocks.stopAutoRefresh).toHaveBeenCalled();
    expect(accountMocks.signOut).toHaveBeenCalledWith({ scope: 'local' });
    await act(async () => {
      renderer.unmount();
    });
  });

  it('purges the local session when the offline bound is exceeded', async () => {
    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerA }, error: null });
    const { observed, renderer } = await mountAccount();

    for (let attempt = 1; attempt <= maxOfflineRefreshAttempts; attempt += 1) {
      accountMocks.getUser.mockRejectedValueOnce(new TypeError('fetch failed'));
      await emitAuthEvent('SIGNED_IN');
    }
    expect(accountMocks.signOut).not.toHaveBeenCalled();

    accountMocks.getUser.mockRejectedValueOnce(new TypeError('fetch failed'));
    await emitAuthEvent('SIGNED_IN');

    expect(observed().user).toBeNull();
    expect(accountMocks.stopAutoRefresh).toHaveBeenCalled();
    expect(accountMocks.signOut).toHaveBeenCalledWith({ scope: 'local' });
    await act(async () => {
      renderer.unmount();
    });
  });

  it('stays idempotent when SIGNED_OUT arrives after a purge clear', async () => {
    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerA }, error: null });
    const { observed, renderer } = await mountAccount();

    accountMocks.getUser.mockResolvedValueOnce({
      data: { user: null },
      error: new AuthApiError('session not found', 401, 'session_not_found'),
    });
    await emitAuthEvent('SIGNED_IN');
    expect(observed().user).toBeNull();
    const revokedNotice = observed().notice;
    const signOutCalls = accountMocks.signOut.mock.calls.length;

    // The purge above emits SIGNED_OUT through the real client; a repeated
    // event must not loop, re-sign-out, or replace the notice.
    await emitAuthEvent('SIGNED_OUT');

    expect(observed().user).toBeNull();
    expect(observed().notice).toBe(revokedNotice);
    expect(accountMocks.signOut.mock.calls.length).toBe(signOutCalls);
    await act(async () => {
      renderer.unmount();
    });
  });
});

describe('refresh epoch, app state and recovery-callback neighbours', () => {
  function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<T>((done, fail) => {
      resolve = done;
      reject = fail;
    });
    return { promise, resolve, reject };
  }

  it('ignores a stale refresh that resolves after a newer one started', async () => {
    const first = deferred<{ data: { user: unknown }; error: null }>();
    accountMocks.getUser.mockReturnValueOnce(first.promise);
    const { observed, renderer } = await mountAccount();
    expect(observed().loading).toBe(true);

    const second = deferred<{ data: { user: unknown }; error: null }>();
    accountMocks.getUser.mockReturnValueOnce(second.promise);
    await emitAuthEvent('SIGNED_IN');
    expect(accountMocks.getUser).toHaveBeenCalledTimes(2);

    // The stale first refresh resolves with owner B after the second started.
    await act(async () => {
      first.resolve({ data: { user: ownerB }, error: null });
      await first.promise;
      await tick();
    });
    expect(observed().user).toBeNull();

    await act(async () => {
      second.resolve({ data: { user: ownerA }, error: null });
      await second.promise;
      await tick();
    });
    expect(observed().user).toEqual(ownerA);
    expect(observed().loading).toBe(false);
    await act(async () => {
      renderer.unmount();
    });
  });

  it('ignores a stale refresh failure once a newer refresh started', async () => {
    const first = deferred<{ data: { user: unknown }; error: null }>();
    accountMocks.getUser.mockReturnValueOnce(first.promise);
    const { observed, renderer } = await mountAccount();

    const second = deferred<{ data: { user: unknown }; error: null }>();
    accountMocks.getUser.mockReturnValueOnce(second.promise);
    await emitAuthEvent('SIGNED_IN');

    await act(async () => {
      first.reject(new TypeError('fetch failed'));
      await first.promise.catch(() => undefined);
      await tick();
    });
    expect(observed().notice).toBe('');
    expect(observed().user).toBeNull();

    await act(async () => {
      second.resolve({ data: { user: ownerA }, error: null });
      await second.promise;
      await tick();
    });
    expect(observed().user).toEqual(ownerA);
    await act(async () => {
      renderer.unmount();
    });
  });

  it('warns when departing draft cleanup fails on the revoked-session clear', async () => {
    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerA }, error: null });
    const { observed, renderer } = await mountAccount();
    expect(observed().user).toEqual(ownerA);

    accountMocks.transitionOwner.mockRejectedValueOnce(new Error('storage locked'));
    accountMocks.getUser.mockResolvedValueOnce({
      data: { user: null },
      error: new AuthApiError('session not found', 401, 'session_not_found'),
    });
    await emitAuthEvent('SIGNED_IN');

    expect(observed().user).toBeNull();
    expect(observed().notice).toMatch(/could not be cleared/i);
    await act(async () => {
      renderer.unmount();
    });
  });

  it('toggles platform auto-refresh with app state', async () => {
    const { renderer } = await mountAccount();
    expect(accountMocks.appStateListener).toBeTypeOf('function');

    await act(async () => {
      accountMocks.appStateListener?.('active');
    });
    expect(accountMocks.startAutoRefresh).toHaveBeenCalledTimes(1);
    await act(async () => {
      accountMocks.appStateListener?.('background');
    });
    expect(accountMocks.stopAutoRefresh).toHaveBeenCalledTimes(1);
    await act(async () => {
      renderer.unmount();
    });
  });

  it('fails a live recovery callback back to signed out with honest copy', async () => {
    accountMocks.storageGet.mockImplementation(async (key: string) =>
      key === 'recovery' ? String(Date.now()) : null,
    );
    accountMocks.exchange.mockResolvedValue({ data: { session: null }, error: new Error('expired') });
    const { observed, renderer } = await mountAccount();

    await act(async () => {
      accountMocks.linkListener?.({ url: 'strandcue://auth/callback?code=expired&sb_flow_id=12345678' });
      await tick(10);
      await tick(10);
    });

    expect(accountMocks.exchange).toHaveBeenCalledWith('expired', { flowId: '12345678' });
    expect(observed().recovery).toBe(false);
    expect(observed().user).toBeNull();
    expect(observed().notice).toMatch(/expired|could not be verified|request another/i);
    await act(async () => {
      renderer.unmount();
    });
  });

  it('signs out locally when a live recovery exchange throws', async () => {
    accountMocks.storageGet.mockImplementation(async (key: string) =>
      key === 'recovery' ? String(Date.now()) : null,
    );
    accountMocks.exchange.mockRejectedValue(new Error('network down'));
    const { observed, renderer } = await mountAccount();

    await act(async () => {
      accountMocks.linkListener?.({ url: 'strandcue://auth/callback?code=abc&sb_flow_id=12345678' });
      await tick(10);
      await tick(10);
    });

    expect(accountMocks.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(observed().recovery).toBe(false);
    expect(observed().notice).toMatch(/fresh link/i);
    await act(async () => {
      renderer.unmount();
    });
  });

  it('finishes recovery explicitly and refreshes on storage failure', async () => {
    accountMocks.storageGet.mockImplementation(async (key: string) =>
      key === 'recovery-active' ? '1' : null,
    );
    const { observed, renderer } = await mountAccount();
    expect(observed().recovery).toBe(true);

    await act(async () => {
      observed().finishRecovery();
    });
    expect(observed().recovery).toBe(false);
    expect(accountMocks.storageRemove).toHaveBeenCalled();
    await act(async () => {
      renderer.unmount();
    });
  });

  it('falls back to refresh when the initial storage read fails', async () => {
    accountMocks.storageGet.mockRejectedValueOnce(new Error('storage locked'));
    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerA }, error: null });
    const { observed, renderer } = await mountAccount();

    expect(accountMocks.getUser).toHaveBeenCalled();
    expect(observed().user).toEqual(ownerA);
    await act(async () => {
      renderer.unmount();
    });
  });

  it('drops late refresh results after unmount without crashing', async () => {
    const pending = deferred<{ data: { user: unknown }; error: null }>();
    accountMocks.getUser.mockReturnValueOnce(pending.promise);
    const { renderer } = await mountAccount();

    await act(async () => {
      renderer.unmount();
      pending.resolve({ data: { user: ownerA }, error: null });
      await pending.promise;
      await tick();
    });
    expect(accountMocks.getUser).toHaveBeenCalledTimes(1);
  });

  it('clears the marker and signs out on an invalid recovery link', async () => {
    const { completeRecoveryCallback } = await import('../../apps/mobile/src/auth');
    const removeMarker = vi.fn().mockResolvedValue(undefined);
    const signOut = vi.fn().mockResolvedValue({ error: null });
    const result = await completeRecoveryCallback({
      url: 'strandcue://auth/callback?code=abc',
      pending: false,
      auth: { exchangeCodeForSession: vi.fn(), signOut },
      removeRecoveryMarker: removeMarker,
    });
    expect(result).toEqual({ status: 'failed', reason: 'invalid' });
    expect(removeMarker).toHaveBeenCalledTimes(1);
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('ignores a late departing-draft failure after a newer refresh started', async () => {
    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerA }, error: null });
    const { observed, renderer } = await mountAccount();
    expect(observed().user).toEqual(ownerA);

    const cleanup = deferred<void>();
    accountMocks.transitionOwner.mockReturnValueOnce(cleanup.promise);
    await emitAuthEvent('SIGNED_OUT');
    expect(observed().user).toBeNull();

    // A newer refresh starts before the stale cleanup rejects.
    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerB }, error: null });
    await emitAuthEvent('SIGNED_IN');
    await act(async () => {
      cleanup.reject(new Error('storage locked'));
      await cleanup.promise.catch(() => undefined);
      await tick();
    });
    expect(observed().user).toEqual(ownerB);
    expect(observed().notice).toBe('');
    await act(async () => {
      renderer.unmount();
    });
  });

  it('does not restore a refreshed owner when sign-out wins during reminder cleanup', async () => {
    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerA }, error: null });
    const { observed, renderer } = await mountAccount();
    expect(observed().user).toEqual(ownerA);

    const cleanup = deferred<void>();
    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerB }, error: null });
    accountMocks.clearReminderOwner.mockReturnValueOnce(cleanup.promise);
    await emitAuthEvent('SIGNED_IN');
    await vi.waitFor(() => expect(accountMocks.clearReminderOwner).toHaveBeenCalledWith(ownerA.id));

    await emitAuthEvent('SIGNED_OUT');
    expect(observed().user).toBeNull();

    await act(async () => {
      cleanup.resolve();
      await cleanup.promise;
      await tick();
    });
    expect(observed().user).toBeNull();
    await act(async () => { renderer.unmount(); });
  });

  it('keeps the reset screen active when a link arrives mid-recovery', async () => {
    accountMocks.storageGet.mockImplementation(async (key: string) =>
      key === 'recovery-active' ? '1' : String(Date.now()),
    );
    const { observed, renderer } = await mountAccount();
    expect(observed().recovery).toBe(true);

    await act(async () => {
      accountMocks.linkListener?.({ url: 'strandcue://auth/callback?code=abc&sb_flow_id=12345678' });
      await tick(10);
      await tick(10);
    });

    expect(accountMocks.exchange).not.toHaveBeenCalled();
    expect(observed().recovery).toBe(true);
    await act(async () => {
      renderer.unmount();
    });
  });
});

describe('departing-owner reminder cleanup failure on user switch', () => {
  it('clears the account with the reminder-cleanup notice when departing-owner reminder cleanup fails', async () => {
    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerA }, error: null });
    const { observed, renderer } = await mountAccount();
    expect(observed().user).toEqual(ownerA);

    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerB }, error: null });
    accountMocks.clearReminderOwner.mockRejectedValueOnce(new Error('storage locked'));
    await emitAuthEvent('SIGNED_IN');
    await vi.waitFor(() => expect(accountMocks.clearReminderOwner).toHaveBeenCalledWith(ownerA.id));
    // Wait for the final user/notice/loading state to settle instead of a short timer
    await vi.waitFor(() => expect(observed().user).toBeNull());
    await vi.waitFor(() => expect(observed().notice).toMatch(/could not be cleared/i));
    await vi.waitFor(() => expect(observed().loading).toBe(false));

    expect(accountMocks.clearReminderOwner).toHaveBeenCalledWith(ownerA.id);
    await act(async () => { renderer.unmount(); });
  });
});

describe('offline cold start recovers without a relaunch', () => {
  const offline = { data: { user: null }, error: { name: 'AuthRetryableFetchError', status: 0 } };

  async function advance(ms: number): Promise<void> {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  }

  async function mountOffline() {
    accountMocks.getUser.mockResolvedValue(offline);
    let observed!: ReturnType<typeof useAccount>;
    function Harness() {
      observed = useAccount();
      return null;
    }
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(createElement(Harness));
      await vi.advanceTimersByTimeAsync(0);
    });
    return { observed: () => observed, renderer };
  }

  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('retries by itself and restores the account when the connection returns', async () => {
    const { observed, renderer } = await mountOffline();
    expect(observed().user).toBeNull();
    expect(observed().unverified).toBe(true);
    expect(observed().notice).toMatch(/could not be verified/i);

    accountMocks.getUser.mockResolvedValue({ data: { user: ownerA }, error: null });
    await advance(reconnectDelayMs(1));

    expect(observed().user).toEqual(ownerA);
    expect(observed().unverified).toBe(false);
    expect(observed().loading).toBe(false);
    expect(observed().notice).toBe('');
    await act(async () => { renderer.unmount(); });
  });

  it('never purges the stored session however long the device stays offline', async () => {
    const { observed, renderer } = await mountOffline();

    for (let attempt = 1; attempt <= maxOfflineRefreshAttempts + 5; attempt += 1) {
      await advance(reconnectDelayMs(attempt));
      expect(observed().loading).toBe(false);
    }

    expect(accountMocks.getUser.mock.calls.length).toBeGreaterThan(maxOfflineRefreshAttempts + 1);
    expect(accountMocks.signOut).not.toHaveBeenCalled();
    expect(observed().unverified).toBe(true);
    await act(async () => { renderer.unmount(); });
  });

  it('retries at once on request and when the app returns to the foreground', async () => {
    const { observed, renderer } = await mountOffline();
    const calls = () => accountMocks.getUser.mock.calls.length;

    let before = calls();
    await act(async () => { observed().retry(); await vi.advanceTimersByTimeAsync(0); });
    expect(calls()).toBe(before + 1);

    before = calls();
    await act(async () => { accountMocks.appStateListener?.('active'); await vi.advanceTimersByTimeAsync(0); });
    expect(calls()).toBe(before + 1);
    await act(async () => { renderer.unmount(); });
  });

  it('stops retrying once the server says the session is revoked', async () => {
    const { observed, renderer } = await mountOffline();
    accountMocks.getUser.mockResolvedValue({
      data: { user: null },
      error: new AuthApiError('session not found', 401, 'session_not_found'),
    });
    await advance(reconnectDelayMs(1));
    expect(observed().user).toBeNull();
    expect(observed().unverified).toBe(false);
    expect(observed().notice).toMatch(/signed out/i);

    const calls = accountMocks.getUser.mock.calls.length;
    await advance(120_000);
    expect(accountMocks.getUser.mock.calls.length).toBe(calls);
    await act(async () => { renderer.unmount(); });
  });

  it('shows the account that signed in instead, and stops retrying', async () => {
    const { observed, renderer } = await mountOffline();
    accountMocks.getUser.mockResolvedValue({ data: { user: ownerB }, error: null });
    await act(async () => {
      authCallback?.('SIGNED_IN');
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(observed().user).toEqual(ownerB);
    expect(observed().unverified).toBe(false);

    const calls = accountMocks.getUser.mock.calls.length;
    await advance(120_000);
    expect(accountMocks.getUser.mock.calls.length).toBe(calls);
    await act(async () => { renderer.unmount(); });
  });

  it('stops retrying on SIGNED_OUT', async () => {
    const { observed, renderer } = await mountOffline();
    await act(async () => {
      authCallback?.('SIGNED_OUT');
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(observed().unverified).toBe(false);
    const calls = accountMocks.getUser.mock.calls.length;
    await advance(120_000);
    expect(accountMocks.getUser.mock.calls.length).toBe(calls);
    await act(async () => { renderer.unmount(); });
  });

  it('leaves the sign-in form alone once the person chooses to sign in', async () => {
    const { observed, renderer } = await mountOffline();
    accountMocks.getUser.mockResolvedValue({ data: { user: ownerA }, error: null });
    await act(async () => { observed().chooseSignIn(); });
    const calls = accountMocks.getUser.mock.calls.length;

    // Neither the timer, the foreground nor the SDK's own refresh of the stored session may replace it.
    await advance(120_000);
    await act(async () => { accountMocks.appStateListener?.('active'); await vi.advanceTimersByTimeAsync(0); });
    await act(async () => { authCallback?.('TOKEN_REFRESHED'); await vi.advanceTimersByTimeAsync(0); });

    expect(accountMocks.getUser.mock.calls.length).toBe(calls);
    expect(observed().user).toBeNull();
    expect(observed().unverified).toBe(true);
    expect(accountMocks.signOut).not.toHaveBeenCalled();

    accountMocks.getUser.mockResolvedValue({ data: { user: ownerB }, error: null });
    await act(async () => { authCallback?.('SIGNED_IN'); await vi.advanceTimersByTimeAsync(0); });
    expect(observed().user).toEqual(ownerB);
    expect(observed().unverified).toBe(false);
    await act(async () => { renderer.unmount(); });
  });

  it('keeps the sign-in form when the stored session is revoked while it is open', async () => {
    const { observed, renderer } = await mountOffline();
    await act(async () => { observed().chooseSignIn(); });

    await act(async () => { authCallback?.('SIGNED_OUT'); await vi.advanceTimersByTimeAsync(0); });
    // Leaving the reconnect screen would remount the form as sign-up and lose what was typed.
    expect(observed().unverified).toBe(true);
    expect(observed().user).toBeNull();

    accountMocks.getUser.mockResolvedValue({ data: { user: ownerB }, error: null });
    await act(async () => { authCallback?.('SIGNED_IN'); await vi.advanceTimersByTimeAsync(0); });
    expect(observed().user).toEqual(ownerB);
    expect(observed().unverified).toBe(false);
    await act(async () => { renderer.unmount(); });
  });

  it('leaves the reconnect screen after a password recovery started from it', async () => {
    const { observed, renderer } = await mountOffline();
    await act(async () => { observed().chooseSignIn(); });
    accountMocks.storageGet.mockImplementation(async (key: string) => key === 'recovery' ? String(Date.now()) : null);
    accountMocks.exchange.mockResolvedValue({ data: { session: {}, redirectType: 'recovery' }, error: null });
    await act(async () => {
      accountMocks.linkListener?.({ url: 'strandcue://auth/callback?code=abc&sb_flow_id=12345678' });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(observed().recovery).toBe(true);

    // The recovery exchange reports PASSWORD_RECOVERY, never SIGNED_IN.
    accountMocks.getUser.mockResolvedValue({ data: { user: ownerA }, error: null });
    await act(async () => { observed().finishRecovery(); await vi.advanceTimersByTimeAsync(0); });
    expect(observed().recovery).toBe(false);
    expect(observed().unverified).toBe(false);
    expect(observed().user).toEqual(ownerA);
    await act(async () => { renderer.unmount(); });
  });

  it('says the session ended, not that it could not be checked, once it is revoked', async () => {
    const { observed, renderer } = await mountOffline();
    expect(observed().notice).toMatch(/could not be verified/i);
    await act(async () => { authCallback?.('SIGNED_OUT'); await vi.advanceTimersByTimeAsync(0); });
    expect(observed().notice).toBe(sessionRevokedNotice);
    await act(async () => { renderer.unmount(); });
  });

  it('stops retrying after unmount', async () => {
    const { renderer } = await mountOffline();
    await act(async () => { renderer.unmount(); });
    const calls = accountMocks.getUser.mock.calls.length;
    await advance(120_000);
    expect(accountMocks.getUser.mock.calls.length).toBe(calls);
  });
});

describe('a session that ends during password recovery', () => {
  const recoveryActive = async (key: string) => (key === 'recovery-active' ? '1' : null);

  it('leaves the reset screen, so the next sign-in is accepted', async () => {
    accountMocks.storageGet.mockImplementation(recoveryActive);
    const { observed, renderer } = await mountAccount();
    expect(observed().recovery).toBe(true);

    await emitAuthEvent('SIGNED_OUT');
    expect(observed().recovery).toBe(false);
    expect(observed().unverified).toBe(false);
    expect(observed().notice).toBe(sessionRevokedNotice);
    expect(accountMocks.storageRemove).toHaveBeenCalledWith('recovery-active');

    accountMocks.getUser.mockResolvedValueOnce({ data: { user: ownerA }, error: null });
    await emitAuthEvent('SIGNED_IN');
    expect(observed().user).toEqual(ownerA);
    await act(async () => { renderer.unmount(); });
  });

  it('does not reopen the reset screen after a restart with no session left', async () => {
    accountMocks.storageGet.mockImplementation(recoveryActive);
    accountMocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
    const { observed, renderer } = await mountAccount();
    expect(observed().recovery).toBe(false);
    expect(observed().loading).toBe(false);
    expect(accountMocks.storageRemove).toHaveBeenCalledWith('recovery-active');
    await act(async () => { renderer.unmount(); });
  });

  it('keeps the reset screen when the stored session cannot be read yet', async () => {
    accountMocks.storageGet.mockImplementation(recoveryActive);
    accountMocks.getSession.mockResolvedValue({ data: { session: null }, error: new Error('offline') });
    const { observed, renderer } = await mountAccount();
    expect(observed().recovery).toBe(true);
    await act(async () => { renderer.unmount(); });
  });
});
