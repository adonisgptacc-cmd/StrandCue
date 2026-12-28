import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getSafetyStopState, grantSafetyDetailsConsent, liftSafetyStops, recordSafetyStop, saveSafetyStopDetails,
} from '../../apps/mobile/src/safety/safety-api';

const mocks = vi.hoisted(() => ({ client: null as SupabaseClient | null }));
vi.mock('../../apps/mobile/src/client', () => ({ get supabase() { return mocks.client; } }));

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const OPERATION = '33333333-3333-4333-8333-333333333333';
const REPORT = '44444444-4444-4444-8444-444444444444';
const TOKEN_A = 'synthetic-owner-a';
const TOKEN_B = 'synthetic-owner-b';
const state = { enabled: true, open: false, openSince: null, lastLiftedAt: null, reports: 1 };
const session = (owner: string, token: string | undefined) => ({
  data: { session: { user: { id: owner }, access_token: token } as Session }, error: null,
});
const calls = [
  ['record', () => recordSafetyStop(A, { operationId: OPERATION, surface: 'plan', reportedAt: '2026-12-28T08:00:00Z' })],
  ['lift', () => liftSafetyStops(A, OPERATION, 1)],
  ['read', () => getSafetyStopState(A)],
  ['details', () => saveSafetyStopDetails(A, { reportId: REPORT, signs: ['severe-burning'], userProductId: null, executionId: null })],
  ['consent', () => grantSafetyDetailsConsent(A, OPERATION)],
] as const;

let sent: { authorization: string | null; name: string }[];
let consentGranted = true;

beforeEach(async () => {
  sent = [];
  consentGranted = true;
  mocks.client = createClient('https://local-test.invalid', 'synthetic-public-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (input, init) => {
      const name = String(input).split('/').at(-1)!;
      sent.push({ name, authorization: new Headers(init?.headers).get('authorization') });
      const data = name === 'record_safety_stop' ? { reportId: REPORT, added: true, state }
        : name === 'lift_safety_stops' ? { lifted: 1, state }
        : name === 'consent_set' ? { purpose: 'safety_report_details', granted: consentGranted, recordedAt: '2026-12-28T08:00:00Z' }
        : name === 'save_safety_stop_details' ? { reportId: REPORT } : state;
      return new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } });
    } },
  });
  await mocks.client.auth.initialize();
});

afterEach(() => {
  mocks.client?.realtime.disconnect();
  vi.restoreAllMocks();
  mocks.client = null;
});

describe('safety requests retain the account that was checked', () => {
  it.each(calls)('%s stays bound to A when the shared session switches to B before dispatch', async (_name, call) => {
    vi.spyOn(mocks.client!.auth, 'getSession')
      .mockResolvedValueOnce(session(A, TOKEN_A)).mockResolvedValue(session(B, TOKEN_B));

    await call();

    expect(sent).toHaveLength(1);
    expect(sent[0]!.authorization).toBe(`Bearer ${TOKEN_A}`);
    // Per-call binding must not change the shared client's next owner's request.
    await mocks.client!.rpc('get_safety_stop_state', {});
    expect(sent[1]!.authorization).toBe(`Bearer ${TOKEN_B}`);
  });

  it.each(calls)('%s refuses an owner switch before validation', async (_name, call) => {
    vi.spyOn(mocks.client!.auth, 'getSession').mockResolvedValue(session(B, TOKEN_B));
    await expect(call()).rejects.toThrow('safety-stop-owner-changed');
    expect(sent).toEqual([]);
  });

  it.each([undefined, '', ' '])('refuses an unusable access token (%s)', async token => {
    vi.spyOn(mocks.client!.auth, 'getSession').mockResolvedValue(session(A, token));
    await expect(recordSafetyStop(A, { operationId: OPERATION, surface: 'plan', reportedAt: '2026-12-28T08:00:00Z' }))
      .rejects.toThrow('safety-stop-owner-changed');
    expect(sent).toEqual([]);
  });

  it('refuses a session that has ended', async () => {
    vi.spyOn(mocks.client!.auth, 'getSession').mockResolvedValue({ data: { session: null }, error: null });
    await expect(getSafetyStopState(A)).rejects.toThrow('safety-stop-owner-changed');
    expect(sent).toEqual([]);
  });

  it('does not send after an error reading the session', async () => {
    vi.spyOn(mocks.client!.auth, 'getSession').mockRejectedValue(new Error('session-read-failed'));
    await expect(getSafetyStopState(A)).rejects.toThrow('session-read-failed');
    expect(sent).toEqual([]);
  });

  it('does not accept a consent receipt that says permission was refused', async () => {
    vi.spyOn(mocks.client!.auth, 'getSession').mockResolvedValue(session(A, TOKEN_A));
    consentGranted = false;
    await expect(grantSafetyDetailsConsent(A, OPERATION)).rejects.toThrow();
  });

  it('validates the consent operation id before sending it', async () => {
    vi.spyOn(mocks.client!.auth, 'getSession').mockResolvedValue(session(A, TOKEN_A));
    await expect(grantSafetyDetailsConsent(A, 'invalid')).rejects.toThrow();
    expect(sent).toEqual([]);
  });
});
