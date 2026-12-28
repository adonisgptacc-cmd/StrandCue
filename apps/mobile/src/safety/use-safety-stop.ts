/**
 * The one answer to "is this owner stopped". A report is written to the device
 * first, shown, then sent. `clear` is only given when nothing on the device and
 * nothing from the server says there is a stop.
 */

import * as Crypto from 'expo-crypto';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import type { SafetyStopState, SafetySurface } from '../../../../packages/domain/src/safety-stop.ts';
import { secureStorage } from '../client';
import { getSafetyStopState, isSafetyStopDisabled, liftSafetyStops, recordSafetyStop } from './safety-api';
import { CURRENT_SAFETY_CONTENT, isSafetyStopAvailable } from './safety-content';
import {
  readLastLift,
  readPendingStop,
  readSeenStop,
  removePendingStop,
  removeSeenStop,
  safetyStopMemory,
  writeLastLift,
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
  if (next.status === 'clear') next.reportId = null;
  if (next.status === previous.status && next.enabled === previous.enabled
    && next.pendingSync === previous.pendingSync && next.reportId === previous.reportId
    && next.lifts === previous.lifts) return;
  memory.snapshot = next;
  memory.listeners.forEach(listener => listener());
}

/**
 * A lift newer than the last one known here means guidance was stopped and
 * started again without this device showing it. While it shows a stop there is
 * nothing left to end.
 */
function noteLift(owner: string, memory: SafetyStopMemory, { lastLiftedAt }: SafetyStopState): void {
  const known = memory.lastLiftedAt;
  if (lastLiftedAt === null || lastLiftedAt === known) return;
  if (known !== null && Date.parse(lastLiftedAt) <= Date.parse(known)) return;
  memory.lastLiftedAt = lastLiftedAt;
  if (memory.snapshot.status !== 'stopped') publish(memory, { lifts: memory.snapshot.lifts + 1 });
  void writeLastLift(secureStorage, owner, lastLiftedAt).catch(() => undefined);
}

/** Every server answer goes through here. The number of reports only grows. */
function noteReports(memory: SafetyStopMemory, { reports }: SafetyStopState): void {
  memory.serverReports = Math.max(memory.serverReports ?? 0, reports);
}

/** A stop is not sent while a lift is running, or the lift could close it unseen. */
async function liftSettled(memory: SafetyStopMemory): Promise<void> {
  while (memory.lifting) await memory.lifting.catch(() => undefined);
}

/** Sends one unsent stop. Callers that arrive while it is on its way share it. */
function send(owner: string, memory: SafetyStopMemory, stop: PendingStop): Promise<string> {
  if (memory.sending?.operationId === stop.operationId) return memory.sending.result;
  const result = (async () => {
    const { reportId, added, state } = await recordSafetyStop(owner, stop);
    noteReports(memory, state);
    // The running lift covers this report too: it was made before the person
    // confirmed. At or below `base` the server had already counted it.
    if (added && memory.liftSeen && state.reports > memory.liftSeen.base) memory.liftSeen.own += 1;
    if (memory.forgotten) return reportId;
    noteLift(owner, memory, state);
    const current = memory.pending?.operationId === stop.operationId;
    if (current) memory.pending = null;
    memory.epoch += 1;
    publish(memory, current ? { reportId } : {});
    // An older stop landing late is open again. This answer may predate a lift,
    // so ask the server rather than trusting it.
    if (!current && state.open) void refreshStop(owner, memory);
    // The marker goes down first, so the device never holds neither. If either
    // write fails the record stays and the same operation is sent again.
    try {
      if (state.open) await writeSeenStop(secureStorage, owner);
      // Checked and queued together: a newer stop's record must survive this.
      if (memory.pending === null) await removePendingStop(secureStorage, owner);
    } catch { /* kept for the next try */ }
    return reportId;
  })().finally(() => {
    memory.inFlight.delete(result);
    if (memory.sending?.result === result) memory.sending = null;
  });
  memory.inFlight.add(result);
  memory.sending = { operationId: stop.operationId, result };
  return result;
}

async function refreshOnce(owner: string, memory: SafetyStopMemory): Promise<void> {
  const epoch = memory.epoch;
  const [stored, marker, lifted] = await Promise.allSettled([
    readPendingStop(secureStorage, owner),
    readSeenStop(secureStorage, owner),
    readLastLift(secureStorage, owner),
  ]);
  if (memory.forgotten) return;
  if (lifted.status === 'fulfilled') memory.lastLiftedAt ??= lifted.value;
  // What was read before a report, send or lift may no longer be true.
  const unchanged = memory.epoch === epoch;
  if (stored.status === 'fulfilled' && unchanged && !memory.pending) {
    if (stored.value === 'damaged') memory.damaged = true;
    else if (stored.value) memory.pending = stored.value;
  }
  const readable = stored.status === 'fulfilled' && marker.status === 'fulfilled';
  const marked = marker.status === 'fulfilled' && marker.value;
  const held = () => memory.pending !== null || memory.damaged;
  if (held() || (marked && unchanged)) publish(memory, { status: 'stopped' });
  // Waited for twice: nothing is written during a lift, and a lift that starts
  // while writing still holds back the send.
  await liftSettled(memory);
  if (memory.forgotten) return;
  if (memory.pending) {
    // An earlier write may have failed: without the record a restart forgets.
    const saved = stored.status === 'fulfilled' ? stored.value : undefined;
    if (saved === null || saved === 'damaged' || (saved && saved.operationId !== memory.pending.operationId)) {
      await writePendingStop(secureStorage, owner, memory.pending).catch(() => undefined);
    }
  }
  await liftSettled(memory);
  if (memory.forgotten) return;
  if (memory.pending) await send(owner, memory, memory.pending).catch(() => undefined);
  const asked = memory.epoch;
  const server = await getSafetyStopState(owner).catch(() => null);
  if (memory.forgotten) return;
  if (server) noteReports(memory, server);
  if (memory.epoch !== asked) {
    memory.refreshAgain = true;
    return;
  }
  if (!server) {
    // Without an answer, only a device that has never seen a stop is clear.
    if (memory.snapshot.status === 'loading' && readable && !held() && !marked) publish(memory, { status: 'clear' });
    return;
  }
  noteLift(owner, memory, server);
  if (server.open) {
    publish(memory, { status: 'stopped', enabled: server.enabled });
    await writeSeenStop(secureStorage, owner).catch(() => undefined);
  } else if (!held() && readable) {
    // Any lift tried before is over: a later stop needs a new one.
    memory.liftOperationId = null;
    publish(memory, { status: 'clear', enabled: server.enabled });
    await removeSeenStop(secureStorage, owner).catch(() => undefined);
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

/**
 * The database refused a plan because a stop is open. That is certain, so it
 * holds even when the state cannot be read afterwards.
 */
async function holdRefusedStop(owner: string, memory: SafetyStopMemory): Promise<void> {
  if (memory.forgotten) return;
  // An answer already on its way may predate the stop.
  memory.epoch += 1;
  publish(memory, { status: 'stopped' });
  await writeSeenStop(secureStorage, owner).catch(() => undefined);
  if (!memory.forgotten) await refreshStop(owner, memory);
}

async function reportStop(owner: string, memory: SafetyStopMemory, surface: SafetySurface): Promise<{ reportId: string | null }> {
  // Always a new operation: the server may hold an earlier one as already
  // lifted, and replaying it would not stop anything.
  const stop = { operationId: Crypto.randomUUID(), surface, reportedAt: new Date().toISOString() };
  memory.pending = stop;
  memory.damaged = false;
  memory.epoch += 1;
  memory.reports += 1;
  memory.liftOperationId = null;
  publish(memory, { status: 'stopped', reportId: null });
  // A device that cannot save still shows the stop and still tries to send it.
  await writePendingStop(secureStorage, owner, stop).catch(() => undefined);
  await liftSettled(memory);
  if (memory.forgotten) return { reportId: null };
  try {
    return { reportId: await send(owner, memory, stop) };
  } catch {
    return { reportId: null };
  }
}

async function liftOnce(owner: string, memory: SafetyStopMemory, ticked: number | null): Promise<void> {
  const reports = memory.reports;
  // Fixed when the person ticked the box. A number read later could include a
  // report they have not seen, and the lift would close it.
  let base = ticked ?? memory.serverReports;
  if (base === null) {
    const state = await getSafetyStopState(owner);
    noteReports(memory, state);
    base = state.reports;
    if (memory.forgotten) return;
  }
  const covered = { base, own: 0 };
  memory.liftSeen = covered;
  if (!memory.pending) {
    // An unreadable record rejects the lift: it could hold a stop that would
    // otherwise be sent afterwards and come back.
    const read = memory.epoch;
    const stored = await readPendingStop(secureStorage, owner);
    if (stored && stored !== 'damaged' && memory.epoch === read) memory.pending = stored;
  }
  if (memory.pending) {
    try {
      await send(owner, memory, memory.pending);
    } catch (error) {
      // Switched off, the server will never take it, and lifting still works.
      if (!isSafetyStopDisabled(error)) throw error;
    }
  }
  // An older stop still on its way would otherwise land after the lift.
  await Promise.allSettled(memory.inFlight);
  if (memory.forgotten) return;
  const epoch = memory.epoch;
  const overtaken = () => memory.reports !== reports;
  // A stop reported since the person confirmed must not be closed with the rest.
  if (overtaken()) throw new Error('safety-stop-still-open');
  memory.liftOperationId ??= Crypto.randomUUID();
  const { state } = await liftSafetyStops(owner, memory.liftOperationId, covered.base + covered.own);
  noteReports(memory, state);
  if (memory.forgotten) return;
  noteLift(owner, memory, state);
  if (overtaken() || memory.epoch !== epoch) throw new Error('safety-stop-still-open');
  memory.liftOperationId = null;
  if (state.open) {
    publish(memory, { status: 'stopped', enabled: state.enabled });
    throw new Error('safety-stop-still-open');
  }
  memory.epoch += 1;
  // The record goes first: left behind, it would bring the stop back.
  await removePendingStop(secureStorage, owner);
  if (memory.forgotten) return;
  if (overtaken()) throw new Error('safety-stop-still-open');
  memory.pending = null;
  memory.damaged = false;
  publish(memory, { status: 'clear', enabled: state.enabled });
  await removeSeenStop(secureStorage, owner).catch(() => undefined);
}

function liftStop(owner: string, memory: SafetyStopMemory, seen: number | null): Promise<void> {
  if (memory.lifting) return memory.lifting;
  const lifting = liftOnce(owner, memory, seen).finally(() => {
    memory.lifting = null;
    memory.liftSeen = null;
  });
  memory.lifting = lifting;
  // A refresh waits for a running lift, so ask only once this one has settled.
  // The next try then knows the newer report, and a lift that did reach the
  // server shows.
  lifting.catch(() => { if (!memory.forgotten) void refreshStop(owner, memory); });
  return lifting;
}

export function useSafetyStop(ownerId: string): {
  status: SafetyStopSnapshot['status'];
  available: boolean;
  pendingSync: boolean;
  /** Null until the server has the stop just reported. */
  reportId: string | null;
  /** Changes when a stop this device never showed was lifted: drop what was made before it. */
  lifts: number;
  report(surface: SafetySurface): Promise<{ reportId: string | null }>;
  /** `seen`: the number of reports known when the person confirmed, if there was one. */
  lift(seen?: number | null): Promise<void>;
  refresh(): Promise<void>;
  /** Call with the code of every refused plan request. */
  planRefused(code: string): void;
} {
  const memory = safetyStopMemory(ownerId);
  const snapshot = useSyncExternalStore(memory.subscribe, () => memory.snapshot, () => memory.snapshot);
  const report = useCallback((surface: SafetySurface) => reportStop(ownerId, memory, surface), [ownerId, memory]);
  const lift = useCallback((seen: number | null = null) => liftStop(ownerId, memory, seen), [ownerId, memory]);
  const refresh = useCallback(() => refreshStop(ownerId, memory), [ownerId, memory]);

  // After a stop another device is often told only that the plan has ended, so
  // every refusal is a reason to ask.
  const planRefused = useCallback((code: string) => {
    void (code === 'safety-stop-open' ? holdRefusedStop(ownerId, memory) : refresh());
  }, [ownerId, memory, refresh]);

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
    reportId: snapshot.reportId,
    lifts: snapshot.lifts,
    report,
    lift,
    refresh,
    planRefused,
  };
}
