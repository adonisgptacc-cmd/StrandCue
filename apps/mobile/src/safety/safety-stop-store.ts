/**
 * What one device knows about an owner's safety stop: the record kept in secure
 * storage, and the copy in memory that every screen shares. Neither holds signs.
 */

import { z } from 'zod';

import { SafetySurfaceSchema } from '../../../../packages/domain/src/safety-stop.ts';
import type { SecureBackend } from '../chunk-storage';

const PendingStopSchema = z.strictObject({
  operationId: z.uuid(),
  surface: SafetySurfaceSchema,
  reportedAt: z.iso.datetime({ offset: true }),
});
export type PendingStop = z.output<typeof PendingStopSchema>;

/** A stop the server has not confirmed yet. */
const pendingKey = (owner: string) => `strandcue-safety-stop-${owner}`;
/** The server has an open stop, so a restart without a connection stays stopped. */
const seenKey = (owner: string) => `strandcue-safety-stop-seen-${owner}`;

/** `damaged`: something was saved but cannot be read back, so it counts as a stop. */
export async function readPendingStop(storage: SecureBackend, owner: string): Promise<PendingStop | 'damaged' | null> {
  const raw = await storage.getItem(pendingKey(owner));
  if (raw === null) return null;
  try { return PendingStopSchema.parse(JSON.parse(raw)); } catch { return 'damaged'; }
}
export const writePendingStop = (storage: SecureBackend, owner: string, stop: PendingStop) =>
  storage.setItem(pendingKey(owner), JSON.stringify(stop));
export const removePendingStop = (storage: SecureBackend, owner: string) => storage.removeItem(pendingKey(owner));

export const readSeenStop = async (storage: SecureBackend, owner: string) => await storage.getItem(seenKey(owner)) !== null;
export const writeSeenStop = (storage: SecureBackend, owner: string) => storage.setItem(seenKey(owner), 'open');
export const removeSeenStop = (storage: SecureBackend, owner: string) => storage.removeItem(seenKey(owner));

export interface SafetyStopSnapshot {
  readonly status: 'loading' | 'clear' | 'stopped';
  /** Whether the server accepts new reports. Null until it has answered. */
  readonly enabled: boolean | null;
  readonly pendingSync: boolean;
}

export interface SafetyStopMemory {
  snapshot: SafetyStopSnapshot;
  pending: PendingStop | null;
  damaged: boolean;
  /** Moves on each report and lift, so an older answer cannot undo a newer one. */
  epoch: number;
  /** The account's data was cleared: late work must write nothing. */
  forgotten: boolean;
  sending: { operationId: string; result: Promise<string> } | null;
  refreshing: Promise<void> | null;
  refreshAgain: boolean;
  lifting: Promise<void> | null;
  liftOperationId: string | null;
  readonly listeners: Set<() => void>;
  readonly subscribe: (listener: () => void) => () => void;
}

const memories = new Map<string, SafetyStopMemory>();

export function safetyStopMemory(owner: string): SafetyStopMemory {
  const existing = memories.get(owner);
  if (existing) return existing;
  const listeners = new Set<() => void>();
  const memory: SafetyStopMemory = {
    snapshot: { status: 'loading', enabled: null, pendingSync: false },
    pending: null, damaged: false, epoch: 0, forgotten: false,
    sending: null, refreshing: null, refreshAgain: false, lifting: null, liftOperationId: null,
    listeners,
    subscribe: listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
  memories.set(owner, memory);
  return memory;
}

export async function clearSafetyStop(storage: SecureBackend, owner: string): Promise<void> {
  const memory = memories.get(owner);
  if (memory) memory.forgotten = true;
  memories.delete(owner);
  const results = await Promise.allSettled([removePendingStop(storage, owner), removeSeenStop(storage, owner)]);
  if (results.some(result => result.status === 'rejected')) throw new Error('safety-stop-cleanup-incomplete');
}
