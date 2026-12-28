import { describe, expect, it } from 'vitest';

import { handleTodayGuidanceRequest } from '../../supabase/functions/today-guidance/handler.ts';
import type { TodayEdgeDependencies } from '../../supabase/functions/today-guidance/handler.ts';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const REQUEST_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const NOW_ISO = '2026-10-11T07:00:00.000Z';

const readyResult = {
  status: 'ready' as const,
  requestId: REQUEST_ID,
  asOf: NOW_ISO,
  engineVersion: 'engine-1',
  bundleId: 'bundle-1',
  bundleVersion: '1',
  inputFingerprint: '0'.repeat(64),
  input: {},
  decision: {
    status: 'ready',
    requestId: REQUEST_ID,
    confidence: 'high',
    noPurchaseNeeded: true,
    steps: [
      {
        stepId: 'step-1',
        position: 1,
        action: 'apply',
        productId: null,
        productVersionId: null,
        toolId: null,
        toolVersionId: null,
        waitSeconds: null,
        rinse: null,
        reasons: ['cleanse'],
      },
    ],
    omissions: [],
    alternatives: [],
    missingInputs: [],
    audit: {
      requestId: REQUEST_ID,
      engineVersion: 'engine-1',
      evaluatedRules: [],
      conflicts: [],
      rankedCandidates: [],
      rejectedCandidates: [],
      restrictions: [],
      missingInputs: [],
    },
  },
};

function depsOverrides(overrides: Partial<TodayEdgeDependencies> = {}): TodayEdgeDependencies {
  return {
    authenticate: overrides.authenticate ?? (async (token: string) => {
      if (token !== 'valid-token') return null;
      return { id: OWNER_ID };
    }),
    reserveRequest: overrides.reserveRequest ?? (async () => undefined),
    readRevision: overrides.readRevision ?? (async () => 1),
    readSafetyStop: overrides.readSafetyStop ?? (async () => false),
    generate: overrides.generate ?? (async () => ({ ...readyResult })),
    persistReady: overrides.persistReady ?? (async () => ({
      id: 'receipt-1',
      requestId: REQUEST_ID,
      inputFingerprint: readyResult.inputFingerprint,
      status: 'ready',
    })),
    now: overrides.now ?? (() => new Date(NOW_ISO)),
  } as TodayEdgeDependencies;
}

function post(body: unknown, deps: TodayEdgeDependencies, headers: Record<string, string> = {}): Promise<Response> {
  return handleTodayGuidanceRequest(
    new Request('http://127.0.0.1:9999/functions/v1/today-guidance', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    }),
    deps,
  );
}

describe('Today Edge — authenticated HTTP boundary (source under test)', () => {
  it('rejects a request with no bearer token', async () => {
    const res = await post({ requestId: REQUEST_ID, goalId: 'basic_wash' }, depsOverrides());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'authentication-required' });
  });

  it('rejects a token the authenticator does not verify', async () => {
    const res = await post(
      { requestId: REQUEST_ID, goalId: 'basic_wash' },
      depsOverrides({ authenticate: async () => null }),
      { authorization: 'Bearer invalid-token' },
    );
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'authentication-required' });
  });

  it('persists a ready run and returns a receipt for an authenticated owner', async () => {
    let persisted: { ownerId: string; revision: number } | null = null;
    const deps = depsOverrides({
      persistReady: async (ownerId, _result, revision) => {
        persisted = { ownerId, revision };
        return { id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', requestId: REQUEST_ID, inputFingerprint: readyResult.inputFingerprint, status: 'ready' };
      },
    });
    const res = await post(
      { requestId: REQUEST_ID, goalId: 'basic_wash' },
      deps,
      { authorization: 'Bearer valid-token' },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ready');
    expect(body.requestId).toBe(REQUEST_ID);
    expect(body.receipt).toMatchObject({ requestId: REQUEST_ID, status: 'ready' });
    expect(persisted).toMatchObject({ ownerId: OWNER_ID, revision: 1 });
  });

  it('returns 409 when the source revision changes between reads', async () => {
    let reads = 0;
    let persisted = false;
    const deps = depsOverrides({
      // The source moves while the plan is being generated.
      readRevision: async () => ++reads,
      persistReady: async () => {
        persisted = true;
        throw new Error('must not persist a stale run');
      },
    });
    const res = await post(
      { requestId: REQUEST_ID, goalId: 'basic_wash' },
      deps,
      { authorization: 'Bearer valid-token' },
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'source-changed' });
    expect(reads).toBe(2);
    expect(persisted).toBe(false);
  });

  it('returns content_pending when generation is not ready', async () => {
    const deps = depsOverrides({ generate: async () => ({ status: 'content_pending' }) });
    const res = await post(
      { requestId: REQUEST_ID, goalId: 'basic_wash' },
      deps,
      { authorization: 'Bearer valid-token' },
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'content_pending' });
  });
});
