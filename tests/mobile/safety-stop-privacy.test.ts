import { readdirSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { SafetySignSchema } from '../../packages/domain/src/safety-stop';
import { createAnalytics } from '../../apps/mobile/src/analytics';
import { createCrashReporter } from '../../apps/mobile/src/crash-report';
import { holdSigns, useSafetyDetails } from '../../apps/mobile/src/safety/safety-details';
import { useSafetyStop } from '../../apps/mobile/src/safety/use-safety-stop';
import { flush } from '../helpers/native-render';

const OWNER = '11111111-1111-4111-8111-111111111111';
const REPORT = '33333333-3333-4333-8333-333333333333';

const mocks = vi.hoisted(() => ({
  values: new Map<string, string>(),
  analytics: [] as unknown[][],
  crashes: [] as unknown[][],
  rpc: vi.fn(),
  failSave: { value: true },
  ids: { counter: 0 },
}));

vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove() {} }) } }));
vi.mock('expo-crypto', () => ({ randomUUID: () => `00000000-0000-4000-8000-${String(++mocks.ids.counter).padStart(12, '0')}` }));
vi.mock('../../apps/mobile/src/analytics.ts', () => ({
  createAnalytics: () => ({
    enabled: true, setConsent: () => undefined,
    track: (...payload: unknown[]) => { mocks.analytics.push(payload); },
  }),
}));
vi.mock('../../apps/mobile/src/crash-report.ts', () => ({
  createCrashReporter: () => ({ report: (...payload: unknown[]) => { mocks.crashes.push(payload); } }),
}));
vi.mock('../../apps/mobile/src/client.ts', () => ({
  secureStorage: {
    getItem: async (key: string) => mocks.values.get(key) ?? null,
    setItem: async (key: string, value: string) => { mocks.values.set(key, value); },
    removeItem: async (key: string) => { mocks.values.delete(key); },
  },
  supabase: {
    // Like the real builder, the call accepts a per-request header.
    rpc: (...args: unknown[]) => {
      const call = mocks.rpc(...args);
      return Object.assign(call, { setHeader: () => call });
    },
    auth: { getSession: async () => ({ data: { session: { user: { id: OWNER }, access_token: 'synthetic-token' } }, error: null }) },
  },
}));

const signs = SafetySignSchema.options;
const FORBIDDEN = /analytics|crash-report|console\.|notification/i;
const logged: unknown[][] = [];
/** Errors keep their text in properties JSON would drop. */
const spelled = (value: unknown) => JSON.stringify(value, (_key, entry: unknown) =>
  entry instanceof Error ? { ...entry, text: `${entry.name}: ${entry.message}`, stack: entry.stack } : entry);

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation((...payload: unknown[]) => {
      if (!String(payload[0]).includes('react-test-renderer is deprecated')) logged.push(payload);
    });
  }
});

describe('what the safety stop sends elsewhere', () => {
  it('leaves no sign key in analytics, crash reports or logs, through a failed save and a saved one', async () => {
    const state = { enabled: true, open: true, openSince: '2026-12-27T10:00:00+00:00', lastLiftedAt: null, reports: 1 };
    mocks.rpc.mockImplementation(async (name: string, args: Record<string, unknown>) => {
      if (name === 'record_safety_stop') return { data: { reportId: REPORT, added: true, state }, error: null };
      if (name === 'consent_set') return { data: { purpose: args.p_purpose, granted: true, recordedAt: state.openSince }, error: null };
      // A database error can repeat what it was given.
      if (name === 'save_safety_stop_details') {
        return mocks.failSave.value
          ? { data: null, error: new Error(`rejected ${JSON.stringify(args.p_signs)}`) }
          : { data: { reportId: REPORT }, error: null };
      }
      return { data: state, error: null };
    });

    let stop!: ReturnType<typeof useSafetyStop>;
    let details!: ReturnType<typeof useSafetyDetails>;
    function Probe() {
      stop = useSafetyStop(OWNER);
      details = useSafetyDetails(OWNER, stop.reportId);
      return null;
    }
    await act(async () => { create(createElement(Probe)); });
    await flush(12);

    await act(async () => { holdSigns(OWNER, signs); await stop.report('check_in'); });
    await flush(12);
    // The record kept on the device holds no sign either.
    const stored = [...mocks.values];
    await act(async () => { details.accept(); });
    await act(async () => { details.choose(null, null); });
    await flush(12);
    expect(details.step).toBe('failed');
    mocks.failSave.value = false;
    await act(async () => { details.send(); });
    await flush(12);
    expect(details.step).toBe('saved');

    // The signs did reach the database, so the silence below means something.
    const saves = mocks.rpc.mock.calls.filter(call => call[0] === 'save_safety_stop_details');
    expect(saves).toHaveLength(2);
    expect(saves[1]![1]).toMatchObject({ p_signs: [...signs] });
    expect(stored.map(([key]) => key)).toEqual([`strandcue-safety-stop-seen-${OWNER}`]);
    expect(stored.every(([, value]) => value !== '')).toBe(true);
    const elsewhere = () => spelled({ analytics: mocks.analytics, crashes: mocks.crashes, logged, stored, device: [...mocks.values] });
    for (const sign of signs) expect(elsewhere()).not.toContain(sign);

    // Each of those places is watched: a sign sent there would have been seen.
    const [sign] = signs;
    const leaks: [unknown[][], () => void][] = [
      [mocks.analytics, () => createAnalytics().track('session_start', { sign })],
      [mocks.crashes, () => createCrashReporter().report(new Error(sign))],
      [logged, () => console.warn(sign)],
    ];
    for (const [seen, leak] of leaks) {
      leak();
      expect(elsewhere()).toContain(sign);
      seen.pop();
      expect(elsewhere()).not.toContain(sign);
    }
  });

  it.each([
    ["import { createAnalytics } from '../analytics';"],
    ["import { createCrashReporter } from '../crash-report';"],
    ['console.error(error);'],
    ["import * as Notifications from 'expo-notifications';"],
  ])('would notice %s in the safety code', source => {
    expect(source).toMatch(FORBIDDEN);
  });

  it('has no path from the safety code to analytics, crash reports, the console or notifications', () => {
    const folder = new URL('../../apps/mobile/src/safety/', import.meta.url);
    const files = readdirSync(folder);
    expect(files.length).toBeGreaterThan(0);
    for (const name of files) {
      const source = readFileSync(new URL(name, folder), 'utf8');
      expect(source, name).not.toMatch(FORBIDDEN);
    }
  });
});
