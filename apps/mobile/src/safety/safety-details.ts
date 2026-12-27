/**
 * The signs a person chose, and their answer about saving them. Signs are
 * health information: they live here, in memory, and nowhere else until the
 * server has saved them. If the app closes first they are not saved.
 */

import * as Crypto from 'expo-crypto';
import { useCallback, useSyncExternalStore } from 'react';

import type { SafetySign } from '../../../../packages/domain/src/safety-stop.ts';
import { grantSafetyDetailsConsent, saveSafetyStopDetails } from './safety-api';
import { safetyStopMemory, type SafetyStopMemory } from './safety-stop-store';

/** The plan a report was about, so its products are offered first. */
export interface SafetyPlan {
  readonly executionId: string;
  /** Shelf items. A null name is looked up on the shelf. */
  readonly products: readonly { readonly userProductId: string; readonly label: string | null }[];
}

interface Choice {
  readonly consentOperationId: string;
  readonly userProductId: string | null;
  readonly executionId: string | null;
}

export type DetailsStep =
  /** No signs are held, so there is nothing to ask about. */
  | 'none'
  | 'asking'
  | 'choosing'
  /** Said yes; the server does not have the stop yet. */
  | 'waiting'
  | 'saving'
  | 'failed'
  | 'saved'
  | 'declined';

interface Held {
  step: DetailsStep;
  signs: readonly SafetySign[];
  /** Kept with the signs, so it survives leaving the screen. */
  plan: SafetyPlan | null;
  choice: Choice | null;
  /** Moves when consent is withdrawn, to stop a save already under way. */
  withdrawals: number;
  readonly listeners: Set<() => void>;
}

// Keyed by the account's stop memory, which sign-out throws away.
const holders = new WeakMap<SafetyStopMemory, Held>();

function holder(owner: string): { memory: SafetyStopMemory; held: Held } {
  const memory = safetyStopMemory(owner);
  const existing = holders.get(memory);
  if (existing) return { memory, held: existing };
  const held: Held = { step: 'none', signs: [], plan: null, choice: null, withdrawals: 0, listeners: new Set() };
  holders.set(memory, held);
  // Watches without a screen, so a yes given offline is kept after it closes.
  memory.subscribe(() => {
    const { status, reportId } = memory.snapshot;
    // A lifted stop takes its unanswered question with it. A save already
    // running keeps its own copy of what it is sending.
    if (status === 'clear') change(held, { step: 'none', signs: [], choice: null });
    else if (reportId && held.step === 'waiting') void save(owner, memory, held, reportId);
  });
  return { memory, held };
}

function change(held: Held, next: Partial<Pick<Held, 'step' | 'signs' | 'plan' | 'choice'>>): void {
  Object.assign(held, next);
  held.listeners.forEach(listener => listener());
}

async function save(owner: string, memory: SafetyStopMemory, held: Held, reportId: string): Promise<void> {
  const { signs, choice, withdrawals } = held;
  if (!choice || memory.forgotten) return;
  change(held, { step: 'saving' });
  // A newer report replaces the choice, and this answer no longer applies.
  const current = () => held.choice === choice;
  try {
    // The same operation id again cannot undo a later withdrawal.
    await grantSafetyDetailsConsent(owner, choice.consentOperationId);
    if (held.withdrawals !== withdrawals) return;
    await saveSafetyStopDetails(owner, {
      reportId, signs, userProductId: choice.userProductId, executionId: choice.executionId,
    });
    if (current()) change(held, { step: 'saved', signs: [], choice: null });
  } catch {
    if (current()) change(held, { step: 'failed' });
  }
}

/** Called when signs are reported. Replaces anything held from an earlier report. */
export function holdSigns(owner: string, signs: readonly SafetySign[], plan: SafetyPlan | null = null): void {
  change(holder(owner).held, { step: 'asking', signs, plan, choice: null });
}

/**
 * Consent was withdrawn: nothing held may grant it again, and nothing is
 * still claimed as saved.
 */
export function forgetSafetyDetails(owner: string): void {
  const { held } = holder(owner);
  held.withdrawals += 1;
  change(held, { step: 'none', signs: [], choice: null });
}

export function useSafetyDetails(owner: string, reportId: string | null): {
  step: DetailsStep;
  plan: SafetyPlan | null;
  accept(): void;
  decline(): void;
  choose(userProductId: string | null, executionId: string | null): void;
  /** Saves what is waiting or failed, once there is a report to save it to. */
  send(): void;
} {
  const { memory, held } = holder(owner);
  const subscribe = useCallback((listener: () => void) => {
    held.listeners.add(listener);
    return () => { held.listeners.delete(listener); };
  }, [held]);
  const step = useSyncExternalStore(subscribe, () => held.step, () => held.step);

  const send = useCallback(() => {
    if (reportId && (held.step === 'waiting' || held.step === 'failed')) void save(owner, memory, held, reportId);
  }, [owner, memory, held, reportId]);

  return {
    step,
    plan: held.plan,
    accept: () => { if (held.step === 'asking') change(held, { step: 'choosing' }); },
    // Also takes back a yes that has not been confirmed as saved.
    decline: () => {
      if (held.step === 'asking' || held.step === 'choosing' || held.step === 'waiting' || held.step === 'failed') {
        change(held, { step: 'declined', signs: [], choice: null });
      }
    },
    choose: (userProductId, executionId) => {
      if (held.step !== 'choosing') return;
      change(held, { step: 'waiting', choice: { consentOperationId: Crypto.randomUUID(), userProductId, executionId } });
      send();
    },
    send,
  };
}
