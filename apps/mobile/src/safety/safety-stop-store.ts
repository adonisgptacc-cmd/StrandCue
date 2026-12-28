/**
 * What one device knows about an owner's safety stop: the record kept in secure
 * storage, and the copy in memory that every screen shares. Neither holds signs.
 */

import { z } from 'zod';

import { SafetySurfaceSchema } from '../../../../packages/domain/src/safety-stop.ts';
import { SecureValueError, type SecureBackend } from '../chunk-storage';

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

/** When the last lift this device knows of happened. */
const liftKey = (owner: string) => `strandcue-safety-stop-lift-${owner}`;

/** `damaged`: something was saved but cannot be read back, so it counts as a stop. */
export async function readPendingStop(storage: SecureBackend, owner: string): Promise<PendingStop | 'damaged' | null> {
  let raw: string | null;
  try { raw = await storage.getItem(pendingKey(owner)); } catch (error) {
    if (error instanceof SecureValueError) return 'damaged';
    throw error;
  }
  if (raw === null) return null;
  try { return PendingStopSchema.parse(JSON.parse(raw)); } catch { return 'damaged'; }
}
export const writePendingStop = (storage: SecureBackend, owner: string, stop: PendingStop) =>
  storage.setItem(pendingKey(owner), JSON.stringify(stop));
export const removePendingStop = (storage: SecureBackend, owner: string) => storage.removeItem(pendingKey(owner));

export async function readSeenStop(storage: SecureBackend, owner: string): Promise<boolean> {
  try { return await storage.getItem(seenKey(owner)) !== null; } catch (error) {
    if (error instanceof SecureValueError) return true;
    throw error;
  }
}
export const writeSeenStop = (storage: SecureBackend, owner: string) => storage.setItem(seenKey(owner), 'open');
export const removeSeenStop = (storage: SecureBackend, owner: string) => storage.removeItem(seenKey(owner));

/** An unreadable time counts as none, so the next answer clears what is on screen once more. */
export async function readLastLift(storage: SecureBackend, owner: string): Promise<string | null> {
  try { return await storage.getItem(liftKey(owner)); } catch { return null; }
}
export const writeLastLift = (storage: SecureBackend, owner: string, liftedAt: string) =>
  storage.setItem(liftKey(owner), liftedAt);

export interface SafetyStopSnapshot {
  readonly status: 'loading' | 'clear' | 'stopped';
  /** Whether the server accepts new reports. Null until it has answered. */
  readonly enabled: boolean | null;
  readonly pendingSync: boolean;
  /** The server's id for the stop just sent. Held in memory only. */
  readonly reportId: string | null;
  /** Lifts of stops this device never showed. Each one ends whatever was made before it. */
  readonly lifts: number;
}

/**
 * `base` is what the server had counted when the person ticked the box, and `own`
 * this device's reports that reach the server while the lift runs.
 */
export interface LiftSeen { readonly base: number; own: number }

export interface SafetyStopMemory {
  snapshot: SafetyStopSnapshot;
  pending: PendingStop | null;
  damaged: boolean;
  lastLiftedAt: string | null;
  /** Moves on each report, send and lift, so an older answer cannot undo a newer one. */
  epoch: number;
  /** Reports made, so a lift can tell that one arrived while it was running. */
  reports: number;
  /** The most reports any server answer has counted. Null until there is one. */
  serverReports: number | null;
  /** While a lift runs: the reports it covers. */
  liftSeen: LiftSeen | null;
  /** The account's data was cleared: late work must write nothing. */
  forgotten: boolean;
  sending: { operationId: string; result: Promise<string> } | null;
  /** Every send not yet settled, including ones `sending` no longer tracks. */
  readonly inFlight: Set<Promise<string>>;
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
    snapshot: { status: 'loading', enabled: null, pendingSync: false, reportId: null, lifts: 0 },
    pending: null, damaged: false, lastLiftedAt: null, epoch: 0, reports: 0, serverReports: null, liftSeen: null, forgotten: false,
    sending: null, inFlight: new Set(), refreshing: null, refreshAgain: false, lifting: null, liftOperationId: null,
    listeners,
    subscribe: listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
  memories.set(owner, memory);
  return memory;
}

/**
 * Whether signing out now would lose a stop the server does not have.
 * `possible`: this person could have one, so storage that cannot be read counts.
 */
export async function hasUnsentStop(storage: SecureBackend, owner: string, possible: boolean): Promise<boolean> {
  const memory = memories.get(owner);
  if (memory && (memory.pending || memory.damaged)) return true;
  try { return await readPendingStop(storage, owner) !== null; } catch { return possible; }
}

function forget(owner: string): SafetyStopMemory | undefined {
  const memory = memories.get(owner);
  if (memory) memory.forgotten = true;
  memories.delete(owner);
  return memory;
}

/**
 * For a session that ended without the person signing out. An unsent stop stays
 * on the device, under its owner's id, and is sent when that owner is back.
 */
export async function setAsideSafetyStop(storage: SecureBackend, owner: string): Promise<void> {
  const unsent = forget(owner)?.pending;
  // The first write may have failed, and the copy in memory is now gone.
  if (unsent) await writePendingStop(storage, owner, unsent).catch(() => undefined);
  await removeAll([removeSeenStop(storage, owner), storage.removeItem(liftKey(owner))]);
}

/** For a confirmed sign-out or a deleted account: nothing is kept. */
export async function clearSafetyStop(storage: SecureBackend, owner: string): Promise<void> {
  forget(owner);
  await removeAll([
    removePendingStop(storage, owner), removeSeenStop(storage, owner), storage.removeItem(liftKey(owner)),
  ]);
}

async function removeAll(removals: Promise<void>[]): Promise<void> {
  const results = await Promise.allSettled(removals);
  if (results.some(result => result.status === 'rejected')) throw new Error('safety-stop-cleanup-incomplete');
}
