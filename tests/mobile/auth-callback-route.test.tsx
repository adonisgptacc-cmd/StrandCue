import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import AuthCallback from '../../apps/mobile/app/auth/callback';
import { isApprovedAuthCallback, parseRecoveryCallback } from '../../apps/mobile/src/contracts';

const mocks = vi.hoisted(() => ({
  platform: { OS: 'android' },
  router: { canGoBack: vi.fn(), back: vi.fn(), replace: vi.fn() },
  home: vi.fn(() => null),
}));

vi.mock('react-native', () => ({ Platform: mocks.platform }));
vi.mock('expo-router', () => ({ useRouter: () => mocks.router }));
vi.mock('../../apps/mobile/app/index', () => ({ default: mocks.home }));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(() => {
  vi.clearAllMocks();
  mocks.platform.OS = 'android';
});

async function open() {
  await act(async () => { create(createElement(AuthCallback)); });
}

describe('the recovery link route', () => {
  it('returns to the running Home screen instead of covering it with a second one', async () => {
    mocks.router.canGoBack.mockReturnValue(true);
    await open();
    expect(mocks.router.back).toHaveBeenCalledOnce();
    expect(mocks.router.replace).not.toHaveBeenCalled();
    expect(mocks.home).not.toHaveBeenCalled();
  });

  it('becomes the only Home screen when the link launched the app', async () => {
    mocks.router.canGoBack.mockReturnValue(false);
    await open();
    expect(mocks.router.replace).toHaveBeenCalledWith('/');
    expect(mocks.router.back).not.toHaveBeenCalled();
    expect(mocks.home).not.toHaveBeenCalled();
  });

  it('keeps rendering Home on the web, where the address holds the link', async () => {
    mocks.platform.OS = 'web';
    await open();
    expect(mocks.home).toHaveBeenCalled();
    expect(mocks.router.replace).not.toHaveBeenCalled();
  });
});

describe('a refused recovery link', () => {
  const base = 'https://strandcue.adonisgptacc.workers.dev/auth/callback';
  const refused = `${base}?error=access_denied&error_code=otp_expired&sb_flow_id=12345678#error=access_denied&error_code=otp_expired&sb=`;

  it('reaches the app so the owner is told, and is never treated as a code', () => {
    expect(isApprovedAuthCallback(refused)).toBe(true);
    expect(parseRecoveryCallback(refused, true)).toBeNull();
  });

  it('still refuses a fragment that carries anything else', () => {
    expect(isApprovedAuthCallback(`${base}#access_token=abc`)).toBe(false);
    expect(isApprovedAuthCallback(`${base}#error=x&access_token=abc`)).toBe(false);
    expect(isApprovedAuthCallback(`${base}?code=abc&sb_flow_id=12345678#anything`)).toBe(false);
  });
});
