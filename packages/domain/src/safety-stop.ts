/**
 * Safety stop contracts (SF-02). A person reports a serious warning sign and
 * ordinary guidance stops until they lift it. The signs are a closed list with
 * no free text, severity or interpretation.
 */

import { z } from 'zod';

export const SafetySignSchema = z.enum([
  'severe-burning',
  'swelling',
  'breathing-difficulty',
  'eye-exposure',
  'open-wound',
  'sudden-patchy-loss',
]);
export type SafetySign = z.output<typeof SafetySignSchema>;

/** Where the person reported from. */
export const SafetySurfaceSchema = z.enum(['check_in', 'plan', 'cue_check']);
export type SafetySurface = z.output<typeof SafetySurfaceSchema>;

/**
 * `enabled` governs new reports only; an open stop holds while switched off.
 * Not strict: a field added later must not break builds already in use.
 */
export const SafetyStopStateSchema = z.object({
  enabled: z.boolean(),
  open: z.boolean(),
  openSince: z.iso.datetime({ offset: true }).nullable(),
  /** Anything prepared at or before this moment is out of date. */
  lastLiftedAt: z.iso.datetime({ offset: true }).nullable(),
  /** Every report the owner ever made, lifted or not. A lift names the number it saw. */
  reports: z.number().int().nonnegative(),
});
export type SafetyStopState = z.output<typeof SafetyStopStateSchema>;
