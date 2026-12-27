import { z } from 'zod';

import { SafetyStopStateSchema, type SafetyStopState } from '../../../../packages/domain/src/safety-stop.ts';
import { supabase } from '../client';
import type { PendingStop } from './safety-stop-store';

const RecordedSchema = z.strictObject({ reportId: z.uuid(), state: SafetyStopStateSchema });
const LiftedSchema = z.strictObject({ lifted: z.number().int().nonnegative(), state: SafetyStopStateSchema });

/**
 * The database acts for whoever is signed in, so every call first checks that
 * this is still the account it is meant for. Otherwise one person's unsent stop
 * could be recorded, or another's lifted, after an account switch.
 */
async function callRpc(owner: string, name: string, parameters: Record<string, unknown>): Promise<unknown> {
  if (!supabase) throw new Error('Safety stop is unavailable until the client is configured');
  const session = await supabase.auth.getSession();
  if (session.error) throw session.error;
  if (session.data.session?.user.id !== owner) throw new Error('safety-stop-owner-changed');
  const { data, error } = await supabase.rpc(name, parameters);
  if (error) throw error;
  return data;
}

export async function recordSafetyStop(owner: string, stop: PendingStop): Promise<z.output<typeof RecordedSchema>> {
  return RecordedSchema.parse(await callRpc(owner, 'record_safety_stop', {
    p_operation_id: stop.operationId,
    p_surface: stop.surface,
    p_reported_at: stop.reportedAt,
  }));
}

/** Reuse the operation id only to retry the same lift. */
export async function liftSafetyStops(owner: string, operationId: string): Promise<z.output<typeof LiftedSchema>> {
  return LiftedSchema.parse(await callRpc(owner, 'lift_safety_stops', { p_operation_id: operationId }));
}

export async function getSafetyStopState(owner: string): Promise<SafetyStopState> {
  return SafetyStopStateSchema.parse(await callRpc(owner, 'get_safety_stop_state', {}));
}

/** Recording is switched off, so the server will never accept this report. */
export function isSafetyStopDisabled(error: unknown): boolean {
  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === 'string' && message.includes('safety-stop-disabled');
}
