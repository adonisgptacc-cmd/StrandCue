import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

import {
  defaultGuidanceDependencies,
  generateTodayGuidance,
} from '../../apps/mobile/src/guidance/today-guidance-service';
import type { GuidanceSnapshot } from '../../packages/domain/src/index';

// The published content as shipped: real bundle, evidence and review matrix,
// real engine. Only the owner's records are made up.

vi.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  CryptoEncoding: { HEX: 'hex' },
  digestStringAsync: async (algorithm: string, text: string) =>
    createHash('sha256').update(text, 'utf8').digest('hex'),
  randomUUID: () => '00000000-0000-4000-8000-000000000000',
}));

vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
vi.mock('expo-secure-store', () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'whenUnlockedThisDeviceOnly',
}));
// The service reaches the record sources only through this module; tests
// inject their own loader, so the real API modules are never loaded.
vi.mock('../../apps/mobile/src/guidance/guidance-snapshot', () => ({
  loadGuidanceSnapshot: vi.fn(),
}));

const AS_OF = '2026-12-27T09:00:00.000Z';
const SHAMPOO = '40a9cc3e-0d0d-4a53-9a53-0c2f0c240533';
const WEB_SHAMPOO = '96759932-6d87-56c2-8165-8f95260447f4';
const CONDITIONER = '6ae2cd7a-2d89-5d16-a07d-36ca44139c59';

function wash(versionIds: string[], asOf = AS_OF) {
  const snapshot: GuidanceSnapshot = {
    ownerId: 'owner-1',
    asOf,
    loadedAt: asOf,
    passportFacts: { pattern: 'coily' },
    services: [],
    activities: [],
    products: versionIds.map((versionId, index) => ({
      ownerItemId: `owner-product-${index}`,
      versionId,
      name: `Shelf item ${index}`,
      availability: 'available' as const,
      revision: 1,
    })),
    tools: [],
    completeness: { passport: 'complete', services: 'complete', activities: 'complete', products: 'complete', tools: 'complete' },
  };
  return generateTodayGuidance(
    { ownerId: 'owner-1', goalId: 'basic_wash', requestId: 'request-1', asOf, loadedAt: asOf },
    { ...defaultGuidanceDependencies, loadSnapshot: async () => snapshot },
  );
}

describe('published basic wash', () => {
  it('cleanses with the photographed shampoo, then conditions', async () => {
    const result = await wash([CONDITIONER, SHAMPOO]);
    expect(result.status).toBe('ready');
    if (result.status !== 'ready') return;
    expect(result.decision.steps.map(step => step.productVersionId)).toEqual([SHAMPOO, CONDITIONER]);
  });

  it('gives no plan for the web-page shampoo version, which nobody approved', async () => {
    const result = await wash([WEB_SHAMPOO, CONDITIONER]);
    expect(result.status).not.toBe('ready');
  });

  it('gives no plan with only one of the two bottles on the shelf', async () => {
    expect((await wash([SHAMPOO])).status).not.toBe('ready');
    expect((await wash([CONDITIONER])).status).not.toBe('ready');
  });

  it('gives no plan for a date before the reviewers signed', async () => {
    expect((await wash([SHAMPOO, CONDITIONER], '2026-12-25T09:00:00.000Z')).status).toBe('content_pending');
  });
});
