import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { DeletionScreen } from '../../apps/mobile/src/screens/DeletionScreen';

const ownerMocks = vi.hoisted(() => ({
  status: vi.fn(),
  request: vi.fn(),
  cancel: vi.fn(),
  clearDevice: vi.fn(),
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
    ScrollView: host('main'),
    Text: host('span'),
    TextInput: host('input'),
    View: host('div'),
    Pressable: host('button'),
    StyleSheet: { create: (v: unknown) => v },
  };
});

vi.mock('../../apps/mobile/src/owner-device-data', () => ({ clearOwnerDeviceData: ownerMocks.clearDevice }));

vi.mock('expo-crypto', () => ({ randomUUID: () => 'operation-id' }));

vi.mock('../../apps/mobile/src/deletion-api', () => ({
  requestDeletion: ownerMocks.request,
  cancelDeletion: ownerMocks.cancel,
  statusDeletion: ownerMocks.status,
  deletionCancelMessage: (message: string) => message,
  deletionStatusMessage: (status: { accountStatus: string; deletionReason: string | null }) =>
    `status:${status.accountStatus}:reason:${status.deletionReason ?? 'none'}`,
  recentAuthMessage: (message: string) => message,
}));

const statusA = {
  accountStatus: 'active',
  tombstoneExists: false,
  deletedAt: null,
  purgeCompletedAt: null,
  deletionReason: 'A-server-reason',
};
const statusB = {
  accountStatus: 'active',
  tombstoneExists: false,
  deletedAt: null,
  purgeCompletedAt: null,
  deletionReason: null,
};

function text(renderer: ReactTestRenderer): string {
  return JSON.stringify(renderer.toJSON());
}

function reasonValue(renderer: ReactTestRenderer): string {
  return renderer.root.find(
    node => node.type === 'input' && node.props.accessibilityLabel === 'Reason for deletion',
  ).props.value as string;
}

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterAll(() => {
  delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;
});

beforeEach(() => {
  vi.clearAllMocks();
  ownerMocks.request.mockResolvedValue({ accountStatus: 'deleting' });
  ownerMocks.cancel.mockResolvedValue({ accountStatus: 'active' });
  ownerMocks.clearDevice.mockResolvedValue(undefined);
});

async function confirmDeletion(): Promise<ReactTestRenderer> {
  ownerMocks.status.mockResolvedValue(statusB);
  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = create(createElement(DeletionScreen, { owner: 'owner-a' })); });
  await act(async () => {
    renderer.root.find(node => node.type === 'input' && node.props.accessibilityLabel === 'Deletion confirmation')
      .props.onChangeText('DELETE MY ACCOUNT');
  });
  await act(async () => {
    renderer.root.find(node => node.type === 'button' && node.props.accessibilityLabel === 'Delete my account').props.onPress();
  });
  return renderer;
}

describe('device data when deletion is requested', () => {
  it('clears the account from this device once the server accepts the request', async () => {
    const renderer = await confirmDeletion();
    expect(ownerMocks.clearDevice).toHaveBeenCalledWith('owner-a');
    await act(async () => renderer.unmount());
  });

  it('keeps device data when the request is refused', async () => {
    ownerMocks.request.mockRejectedValueOnce(new Error('recent-auth-required'));
    const renderer = await confirmDeletion();
    expect(ownerMocks.clearDevice).not.toHaveBeenCalled();
    await act(async () => renderer.unmount());
  });

  it('says so when the device could not be cleared', async () => {
    ownerMocks.clearDevice.mockRejectedValueOnce(new Error('device-cleanup-incomplete'));
    const renderer = await confirmDeletion();
    expect(text(renderer)).toContain('could not be cleared from this device');
    await act(async () => renderer.unmount());
  });
});

describe('deletion screen owner switching', () => {
  it('renders no stale deletion status or reason on the first frame after an owner switch', async () => {
    ownerMocks.status.mockResolvedValueOnce(statusA).mockResolvedValue(statusB);
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = create(createElement(DeletionScreen, { owner: 'owner-a' }));
    });
    expect(text(renderer)).toContain('A-server-reason');

    await act(async () => {
      renderer.root
        .find(node => node.type === 'input' && node.props.accessibilityLabel === 'Reason for deletion')
        .props.onChangeText('A-typed-reason');
    });
    expect(reasonValue(renderer)).toBe('A-typed-reason');

    await act(async () => {
      renderer.update(createElement(DeletionScreen, { owner: 'owner-b' }));
    });

    // First frame for the new owner: clean state, never A's data.
    expect(reasonValue(renderer)).toBe('');
    expect(text(renderer)).not.toContain('A-server-reason');
    expect(text(renderer)).not.toContain('A-typed-reason');
    expect(ownerMocks.status).toHaveBeenCalledTimes(2);
    await act(async () => {
      renderer.unmount();
    });
  });
});
