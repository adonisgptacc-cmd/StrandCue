import { createElement } from 'react';
import { vi } from 'vitest';

const host = (tag: string) => {
  function HostComponent({ children, ...props }: { children?: unknown } & Record<string, unknown>) {
    return createElement(tag, props, children as never);
  }
  HostComponent.displayName = `Mock${tag}`;
  return HostComponent;
};

const appStateListeners = new Set<(state: string) => void>();

export function emitAppStateChange(state: string): void {
  appStateListeners.forEach(listener => listener(state));
}

/** The react-native surface the Cue Check screens use, as plain host elements. */
export const rnMock = {
  Platform: { OS: 'web' },
  AppState: {
    currentState: 'active',
    addEventListener: (_event: string, listener: (state: string) => void) => {
      appStateListeners.add(listener);
      return { remove: () => { appStateListeners.delete(listener); } };
    },
  },
  Pressable: host('button'),
  ScrollView: host('main'),
  StyleSheet: { create: (value: unknown) => value },
  Text: host('span'),
  TextInput: host('input'),
  View: host('div'),
  Image: host('img'),
  AccessibilityInfo: { announceForAccessibility: vi.fn() },
  findNodeHandle: () => null,
};
