import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';

import { Records } from '../../apps/mobile/src/records';

// Saved safety report details are health information. Settings only withdraws
// that consent; it is granted where the reviewed wording is shown.
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), forget: vi.fn() }));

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
vi.mock('../../apps/mobile/src/safety/safety-details.ts', () => ({ forgetSafetyDetails: mocks.forget }));
vi.mock('expo-crypto', () => ({ randomUUID: () => '30000000-0000-4000-8000-000000000001' }));
vi.mock('../../apps/mobile/src/client.ts', () => ({
  RECOVERY_KEY: 'strandcue-recovery',
  secureStorage: { getItem: vi.fn(async () => null), setItem: vi.fn(), removeItem: vi.fn() },
  supabase: {
    auth: { signOut: vi.fn() },
    from: () => ({ select: () => ({ maybeSingle: async () => ({ data: { username: 'owner_a' }, error: null }) }) }),
    rpc: mocks.rpc,
  },
}));
vi.mock('../../apps/mobile/src/passport-api.ts', () => ({ loadPassport: vi.fn(async () => null), savePassport: vi.fn() }));
vi.mock('../../apps/mobile/src/services-api.ts', () => ({ loadService: vi.fn(), loadServices: vi.fn() }));
vi.mock('../../apps/mobile/src/activities.tsx', () => ({ Activities: () => null }));
vi.mock('../../apps/mobile/src/shelf.tsx', () => ({ Shelf: () => null }));
vi.mock('../../apps/mobile/src/tools.tsx', () => ({ Tools: () => null }));
vi.mock('../../apps/mobile/src/screens/ExportScreen.tsx', () => ({ ExportScreen: () => null }));
vi.mock('../../apps/mobile/src/reminder-owner-lifecycle.ts', () => ({ clearReminderOwnerState: vi.fn(async () => undefined) }));

const user = { id: '20000000-0000-4000-8000-000000000001', email_confirmed_at: '2026-09-01T00:00:00.000Z' } as User;
const ROW = 'Saved safety report details (optional)';

function server(granted: boolean | undefined) {
  const consents: Record<string, boolean> = granted === undefined ? {} : { safety_report_details: granted };
  mocks.rpc.mockImplementation(async (name: string, parameters: { p_purpose?: string; p_granted?: boolean }) => {
    if (name === 'consent_list') return { data: { ...consents }, error: null };
    if (name === 'consent_set') {
      consents[parameters.p_purpose!] = parameters.p_granted!;
      return { data: { purpose: parameters.p_purpose, granted: parameters.p_granted,
        recordedAt: '2026-12-27T10:00:00.000Z' }, error: null };
    }
    if (name === 'deletion_status') {
      return { data: { accountStatus: 'active', tombstoneExists: false, deletedAt: null,
        purgeCompletedAt: null, deletionReason: null }, error: null };
    }
    return { data: null, error: null };
  });
}

const shown = (renderer: ReactTestRenderer) => JSON.stringify(renderer.toJSON());
const buttons = (renderer: ReactTestRenderer, label: string) =>
  renderer.root.findAll(node => node.type === 'button' && node.props.accessibilityLabel === label);
const press = async (renderer: ReactTestRenderer, label: string) => {
  await act(async () => { buttons(renderer, label)[0]!.props.onPress(); });
};

async function openPrivacy() {
  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = create(createElement(Records, { user })); });
  await press(renderer, 'Settings: account and privacy');
  await press(renderer, 'Privacy choices');
  expect(shown(renderer)).toContain('Product updates by email (optional)');
  return renderer;
}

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
beforeEach(() => { vi.clearAllMocks(); });

describe('saved safety report details in privacy choices', () => {
  it.each([undefined, false])('is not offered when the consent is %s', async granted => {
    server(granted);
    const renderer = await openPrivacy();
    expect(shown(renderer)).not.toContain(ROW);
    await act(async () => renderer.unmount());
  });

  it('can be withdrawn once granted, and then disappears', async () => {
    server(true);
    const renderer = await openPrivacy();
    expect(shown(renderer)).toContain(ROW);
    await press(renderer, 'On — turn off');
    expect(mocks.rpc).toHaveBeenCalledWith('consent_set', expect.objectContaining({
      p_purpose: 'safety_report_details', p_granted: false,
    }));
    expect(shown(renderer)).not.toContain(ROW);
    expect(mocks.forget).toHaveBeenCalledWith(user.id);
    await act(async () => renderer.unmount());
  });
});
