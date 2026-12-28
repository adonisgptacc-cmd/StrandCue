import { z } from 'zod';

import { SafetyStopStateSchema, type SafetySign, type SafetyStopState } from '../../../../packages/domain/src/safety-stop.ts';
import { abortable } from '../abortable';
import { supabase } from '../client';
import { setConsent } from '../consent-api';
import type { PendingStop } from './safety-stop-store';

// Not strict, for the same reason as the state.
const RecordedSchema = z.object({ reportId: z.uuid(), added: z.boolean(), state: SafetyStopStateSchema });
const LiftedSchema = z.object({ lifted: z.number().int().nonnegative(), state: SafetyStopStateSchema });

const requestMs = 15_000;

/**
 * Every call here is given up after a while. One that never settled would hold
 * back sending, retrying and lifting for as long as the app stays open.
 */
async function limited<T>(work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error('safety-stop-timeout'));
      controller.abort();
    }, requestMs);
  });
  try {
    return await Promise.race([work(controller.signal), expired]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The database acts for whoever's token a request carries, so every call takes
 * the client and that token from one reading of the session. The caller puts the
 * token on the request itself: the shared client would otherwise read the session
 * again when it sends, and an account switch in between would record one person's
 * unsent stop, or lift another's, under the wrong account.
 */
async function ownerSession(owner: string, signal: AbortSignal) {
  if (!supabase) throw new Error('Safety stop is unavailable until the client is configured');
  const session = await supabase.auth.getSession();
  // The caller has been told this failed, so it must not happen after all.
  if (signal.aborted) throw new Error('safety-stop-timeout');
  if (session.error) throw session.error;
  const current = session.data.session;
  const token = current?.access_token?.trim();
  if (current?.user.id !== owner || !token) throw new Error('safety-stop-owner-changed');
  return { client: supabase, token };
}

async function callRpc(owner: string, name: string, parameters: Record<string, unknown>): Promise<unknown> {
  return limited(async signal => {
    const { client, token } = await ownerSession(owner, signal);
    const request = client.rpc(name, parameters).setHeader('Authorization', `Bearer ${token}`);
    const { data, error } = await abortable(request, signal);
    if (error) throw error;
    return data as unknown;
  });
}

export async function recordSafetyStop(owner: string, stop: PendingStop): Promise<z.output<typeof RecordedSchema>> {
  return RecordedSchema.parse(await callRpc(owner, 'record_safety_stop', {
    p_operation_id: stop.operationId,
    p_surface: stop.surface,
    p_reported_at: stop.reportedAt,
  }));
}

/**
 * Reuse the operation id only to retry the same lift. `seenReports` is how many
 * reports the person's confirmation covers; the server refuses any other number.
 */
export async function liftSafetyStops(
  owner: string, operationId: string, seenReports: number,
): Promise<z.output<typeof LiftedSchema>> {
  return LiftedSchema.parse(await callRpc(owner, 'lift_safety_stops', {
    p_operation_id: operationId, p_seen_reports: seenReports,
  }));
}

export async function getSafetyStopState(owner: string): Promise<SafetyStopState> {
  return SafetyStopStateSchema.parse(await callRpc(owner, 'get_safety_stop_state', {}));
}

/** Only after the person's explicit yes. Reuse the operation id to retry it. */
export async function grantSafetyDetailsConsent(owner: string, operationId: string): Promise<void> {
  await limited(async signal => {
    const { token } = await ownerSession(owner, signal);
    const receipt = await setConsent(operationId, 'safety_report_details', true, signal, token);
    // Saving signs relies on this consent, so a receipt that refuses it is a failure.
    if (!receipt.granted) throw new Error('safety-stop-consent-refused');
  });
}

/** Signs are health information: errors from here are never logged or shown. */
export async function saveSafetyStopDetails(owner: string, details: {
  reportId: string;
  signs: readonly SafetySign[];
  userProductId: string | null;
  executionId: string | null;
}): Promise<void> {
  await callRpc(owner, 'save_safety_stop_details', {
    p_report_id: details.reportId,
    p_signs: details.signs,
    p_user_product_id: details.userProductId,
    p_execution_id: details.executionId,
  });
}

function hasCode(error: unknown, code: string): boolean {
  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === 'string' && message.includes(code);
}

/** Recording is switched off, so the server will never accept this report. */
export const isSafetyStopDisabled = (error: unknown): boolean => hasCode(error, 'safety-stop-disabled');

/** The lift did not cover every report, so the stop is still there. */
export const isSafetyStopNotCovered = (error: unknown): boolean =>
  hasCode(error, 'safety-stop-changed') || hasCode(error, 'safety-stop-still-open');
