/**
 * The one answer to "is this owner stopped". A report is written to the device
 * first, shown, then sent. `clear` is only given when nothing on the device and
 * nothing from the server says there is a stop.
 */

import * as Crypto from 'expo-crypto';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import type { SafetySurface } from '../../../../packages/domain/src/safety-stop.ts';
import { secureStorage } from '../client';
import { getSafetyStopState, isSafetyStopDisabled, liftSafetyStops, recordSafetyStop } from './safety-api';
import { CURRENT_SAFETY_CONTENT, isSafetyStopAvailable } from './safety-content';
import {
  readPendingStop,
  readSeenStop,
  removePendingStop,
  removeSeenStop,
  safetyStopMemory,
  writePendingStop,
  writeSeenStop,
  type PendingStop,
  type SafetyStopMemory,
  type SafetyStopSnapshot,
} from './safety-stop-store';

const retryDelayMs = 30_000;

function publish(memory: SafetyStopMemory, change: Partial<Omit<SafetyStopSnapshot, 'pendingSync'>> = {}): void {
  const previous = memory.snapshot;
  const next = { ...previous, ...change, pendingSync: memory.pending !== null };
  if (next.status === previous.status && next.enabled === previous.enabled && next.pendingSync === previous.pendingSync) return;
  memory.snapshot = next;
  memory.listeners.forEach(listener => listener());
}

/** Sends one unsent stop. Callers that arrive while it is on its way share it. */
function send(owner: string, memory: SafetyStopMemory, stop: PendingStop): Promise<string> {
  if (memory.sending?.operationId === stop.operationId) return memory.sending.result;
  const result = (async () => {
    const { reportId } = await recordSafetyStop(owner, stop);
    if (memory.forgotten) return reportId;
    if (memory.pending?.operationId === stop.operationId) memory.pending = null;
    publish(memory);
    // The marker goes down first, so the device never holds neither. If either
    // write fails the record stays and the same operation is sent again.
    try {
      await writeSeenStop(secureStorage, owner);
      await removePendingStop(secureStorage, owner);
    } catch { /* kept for the next try */ }
    return reportId;
  })().finally(() => {
    if (memory.sending?.result === result) memory.sending = null;
  });
  memory.sending = { operationId: stop.operationId, result };
  return result;
}

async function refreshOnce(owner: string, memory: SafetyStopMemory): Promise<void> {
  const epoch = memory.epoch;
  const [stored, marker] = await Promise.allSettled([
    readPendingStop(secureStorage, owner),
    readSeenStop(secureStorage, owner),
  ]);
  if (memory.forgotten) return;
  if (stored.status === 'fulfilled' && memory.epoch === epoch) {
    if (stored.value === 'damaged') memory.damaged = true;
    else if (stored.value && !memory.pending) memory.pending = stored.value;
  }
  const readable = stored.status === 'fulfilled' && marker.status === 'fulfilled';
  const seen = marker.status === 'fulfilled' && marker.value;
  const held = () => memory.pending !== null || memory.damaged;
  if (held() || seen) publish(memory, { status: 'stopped' });
  if (memory.pending) await send(owner, memory, memory.pending).catch(() => undefined);
  const server = await getSafetyStopState(owner).catch(() => null);
  if (memory.forgotten) return;
  if (memory.epoch !== epoch) {
    memory.refreshAgain = true;
    return;
  }
  if (!server) {
    // Without an answer, only a device that has never seen a stop is clear.
    if (memory.snapshot.status === 'loading' && readable && !held() && !seen) publish(memory, { status: 'clear' });
    return;
  }
  if (server.open) {
    publish(memory, { status: 'stopped', enabled: server.enabled });
    await writeSeenStop(secureStorage, owner).catch(() => undefined);
  } else if (!held() && readable) {
    publish(memory, { status: 'clear', enabled: server.enabled });
    if (seen) await removeSeenStop(secureStorage, owner).catch(() => undefined);
  } else {
    publish(memory, { enabled: server.enabled });
  }
}

/** Never rejects. Calls made while one is running share one more read after it. */
function refreshStop(owner: string, memory: SafetyStopMemory): Promise<void> {
  if (memory.refreshing) {
    memory.refreshAgain = true;
    return memory.refreshing;
  }
  memory.refreshing = (async () => {
    try {
      do {
        memory.refreshAgain = false;
        await refreshOnce(owner, memory);
      } while (memory.refreshAgain && !memory.forgotten);
    } finally {
      memory.refreshing = null;
    }
  })();
  return memory.refreshing;
}

async function reportStop(owner: string, memory: SafetyStopMemory, surface: SafetySurface): Promise<{ reportId: string | null }> {
  const stop = memory.pending ?? { operationId: Crypto.randomUUID(), surface, reportedAt: new Date().toISOString() };
  memory.pending = stop;
  memory.damaged = false;
  memory.epoch += 1;
  memory.liftOperationId = null;
  publish(memory, { status: 'stopped' });
  // A device that cannot save still shows the stop and still tries to send it.
  await writePendingStop(secureStorage, owner, stop).catch(() => undefined);
  try {
    return { reportId: await send(owner, memory, stop) };
  } catch {
    return { reportId: null };
  }
}

async function liftOnce(owner: string, memory: SafetyStopMemory): Promise<void> {
  const epoch = memory.epoch;
  if (!memory.pending) {
    // An unreadable record rejects the lift: it could hold a stop that would
    // otherwise be sent afterwards and come back.
    const stored = await readPendingStop(secureStorage, owner);
    if (stored && stored !== 'damaged' && memory.epoch === epoch) memory.pending = stored;
  }
  if (memory.pending) {
    try {
      await send(owner, memory, memory.pending);
    } catch (error) {
      // Switched off, the server will never take it, and lifting still works.
      if (!isSafetyStopDisabled(error)) throw error;
    }
  }
  memory.liftOperationId ??= Crypto.randomUUID();
  const { state } = await liftSafetyStops(owner, memory.liftOperationId);
  if (memory.forgotten) return;
  if (memory.epoch !== epoch) throw new Error('safety-stop-still-open');
  memory.liftOperationId = null;
  if (state.open) {
    publish(memory, { status: 'stopped', enabled: state.enabled });
    throw new Error('safety-stop-still-open');
  }
  memory.epoch += 1;
  memory.pending = null;
  memory.damaged = false;
  publish(memory, { status: 'clear', enabled: state.enabled });
  await Promise.allSettled([removePendingStop(secureStorage, owner), removeSeenStop(secureStorage, owner)]);
}

function liftStop(owner: string, memory: SafetyStopMemory): Promise<void> {
  memory.lifting ??= liftOnce(owner, memory).finally(() => { memory.lifting = null; });
  return memory.lifting;
}

export function useSafetyStop(ownerId: string): {
  status: SafetyStopSnapshot['status'];
  available: boolean;
  pendingSync: boolean;
  report(surface: SafetySurface): Promise<{ reportId: string | null }>;
  lift(): Promise<void>;
  refresh(): Promise<void>;
} {
  const memory = safetyStopMemory(ownerId);
  const snapshot = useSyncExternalStore(memory.subscribe, () => memory.snapshot, () => memory.snapshot);
  const report = useCallback((surface: SafetySurface) => reportStop(ownerId, memory, surface), [ownerId, memory]);
  const lift = useCallback(() => liftStop(ownerId, memory), [ownerId, memory]);
  const refresh = useCallback(() => refreshStop(ownerId, memory), [ownerId, memory]);

  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => subscription.remove();
  }, [refresh]);

  // Other devices do not know about a stop until the server has it.
  useEffect(() => {
    if (!snapshot.pendingSync) return undefined;
    const timer = setInterval(() => void refresh(), retryDelayMs);
    return () => clearInterval(timer);
  }, [snapshot.pendingSync, refresh]);

  return {
    status: snapshot.status,
    // Reporting works offline, so only a server that says "off" hides it.
    available: isSafetyStopAvailable(CURRENT_SAFETY_CONTENT) && snapshot.enabled !== false,
    pendingSync: snapshot.pendingSync,
    report,
    lift,
    refresh,
  };
}
