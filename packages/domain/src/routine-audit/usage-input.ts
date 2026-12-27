/**
 * Trusted usage-input contract for Routine Audit.
 *
 * Derives per-product usage observations from the canonical care-event ledger.
 * This module does NOT compare observations to a rule maximum, decide overuse,
 * or emit any audit outcome. It only supplies honest, owner-scoped facts for a
 * later, separately reviewed slice.
 *
 * Identity chain: a confirmed execution step's `productId` is the owned Shelf
 * row id, which preparation exposes as `ownerItemId`; the canonical ledger
 * carries that id together with the exact reviewed `productVersionId`. Any
 * unknown, manual, stale or name-derived identity is refused.
 */
import { z } from 'zod';

import {
  CareEventError,
  deriveCareEvents,
  type CareEvent,
  type CareEventSource,
} from '../care-events.ts';
import type { FrequencyUnit } from '../recommendations/types.ts';
import type { PreparedGuidanceInput } from '../guidance/types.ts';

const frequencyUnitSchema = z.enum([
  'application',
  'shampoo_session',
  'wash_session',
  'calendar_time',
]);

/**
 * Window semantics: a closed UTC-normalised interval `[start, end]` compared
 * by instant (`Date.parse`). An event qualifies only when its date precision
 * is `exact` and its instant is inside the interval, endpoints included.
 *
 * For `calendar_time` the contract counts confirmed **application** events;
 * `wash_session` counts confirmed wash events; `application` counts the same
 * application events in the interval. `shampoo_session` is not derivable from
 * the canonical ledger and is refused rather than inferred.
 */
export const TrustedUsageWindowSchema = z.object({
  unit: frequencyUnitSchema,
  start: z.iso.datetime({ offset: true }),
  end: z.iso.datetime({ offset: true }),
}).strict().refine(
  value => Date.parse(value.start) < Date.parse(value.end),
  { message: 'usage window start must precede end' },
);

export type TrustedUsageWindow = z.output<typeof TrustedUsageWindowSchema>;

export const TrustedProductUsageSchema = z.object({
  ownerItemId: z.string(),
  versionId: z.string(),
  unit: frequencyUnitSchema,
  windowStart: z.iso.datetime({ offset: true }),
  windowEnd: z.iso.datetime({ offset: true }),
  observedCount: z.number().int().positive(),
  source: z.literal('canonical-care-event'),
  precision: z.literal('exact'),
}).strict();

export type TrustedProductUsage = z.output<typeof TrustedProductUsageSchema>;

export const UsageInputDiagnosticCodeSchema = z.enum([
  'ACTIVITIES_INCOMPLETE',
  'OWNER_MISMATCH',
  'PRODUCT_IDENTITY_UNKNOWN',
  'PRODUCT_NOT_EXACT',
  'VERSION_MISMATCH',
  'DATE_INEXACT',
  'EVENT_NOT_ACTIVE',
  'UNIT_NOT_DERIVABLE',
]);

export type UsageInputDiagnosticCode = z.output<typeof UsageInputDiagnosticCodeSchema>;

/** Internal-only diagnostic. No owner-facing copy is produced by this module. */
export const UsageInputDiagnosticSchema = z.object({
  code: UsageInputDiagnosticCodeSchema,
  detail: z.string(),
  eventIds: z.array(z.string()),
  ownerItemIds: z.array(z.string()),
}).strict();

export type UsageInputDiagnostic = z.output<typeof UsageInputDiagnosticSchema>;

export interface TrustedUsageInputResult {
  readonly observations: readonly TrustedProductUsage[];
  readonly diagnostics: readonly UsageInputDiagnostic[];
}

type PreparedUsageSource = Pick<PreparedGuidanceInput, 'products' | 'completeness'>;

function diagnostic(
  code: UsageInputDiagnosticCode,
  detail: string,
  eventId: string | null = null,
  ownerItemId: string | null = null,
): UsageInputDiagnostic {
  return {
    code,
    detail,
    eventIds: eventId === null ? [] : [eventId],
    ownerItemIds: ownerItemId === null ? [] : [ownerItemId],
  };
}

function eventUnitFor(event: CareEvent): Extract<FrequencyUnit, 'application' | 'wash_session'> | null {
  if (event.kind === 'application') return 'application';
  if (event.kind === 'wash') return 'wash_session';
  return null;
}

/**
 * Pure projection over already-derived canonical care events.
 */
export function projectTrustedProductUsage(args: {
  readonly events: readonly CareEvent[];
  readonly prepared: PreparedUsageSource;
  readonly window: TrustedUsageWindow;
}): TrustedUsageInputResult {
  const window = TrustedUsageWindowSchema.parse(args.window);
  if (args.prepared.completeness.activities !== 'complete') {
    return {
      observations: [],
      diagnostics: [diagnostic('ACTIVITIES_INCOMPLETE', 'Activity source read was not complete')],
    };
  }
  if (window.unit === 'shampoo_session') {
    return {
      observations: [],
      diagnostics: [diagnostic('UNIT_NOT_DERIVABLE', 'shampoo_session is not derivable from canonical care events')],
    };
  }

  const start = Date.parse(window.start);
  const end = Date.parse(window.end);
  const counts = new Map<string, number>();
  const diagnostics: UsageInputDiagnostic[] = [];

  for (const event of args.events) {
    if (event.lifecycle !== 'active') {
      diagnostics.push(diagnostic('EVENT_NOT_ACTIVE', `Event lifecycle is ${event.lifecycle}`, event.eventId));
      continue;
    }
    if (event.date.precision !== 'exact') {
      diagnostics.push(diagnostic('DATE_INEXACT', `Event date precision is ${event.date.precision}`, event.eventId));
      continue;
    }
    const instant = Date.parse(event.date.value);
    if (instant < start || instant > end) continue;

    const eventUnit = eventUnitFor(event);
    if (eventUnit === null) continue;
    const expectedUnit: 'application' | 'wash_session' =
      window.unit === 'wash_session' ? 'wash_session' : 'application';
    if (eventUnit !== expectedUnit) continue;

    const product = event.kind === 'application'
      ? event.application.product
      : event.kind === 'wash'
        ? event.wash.product
        : null;
    if (product === null) continue;
    if (product.identity !== 'known') {
      diagnostics.push(diagnostic('PRODUCT_IDENTITY_UNKNOWN', 'Event has no verified product identity', event.eventId));
      continue;
    }
    const owned = args.prepared.products.find(item => item.ownerItemId === product.productId);
    if (owned === undefined || owned.identity !== 'exact' || owned.versionId === null) {
      diagnostics.push(diagnostic(
        'PRODUCT_NOT_EXACT',
        'Event product is not an exact owned Shelf version',
        event.eventId,
        product.productId,
      ));
      continue;
    }
    if (owned.versionId !== product.productVersionId) {
      diagnostics.push(diagnostic(
        'VERSION_MISMATCH',
        'Event version differs from the exact owned Shelf version',
        event.eventId,
        owned.ownerItemId,
      ));
      continue;
    }

    const key = `${owned.ownerItemId}\u0000${owned.versionId}\u0000${window.unit}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const observations = [...counts.entries()].map(([key, observedCount]) => {
    const [ownerItemId, versionId, unit] = key.split('\u0000') as [string, string, TrustedUsageWindow['unit']];
    return TrustedProductUsageSchema.parse({
      ownerItemId,
      versionId,
      unit,
      windowStart: window.start,
      windowEnd: window.end,
      observedCount,
      source: 'canonical-care-event',
      precision: 'exact',
    });
  }).sort((left, right) =>
    left.ownerItemId.localeCompare(right.ownerItemId)
    || left.unit.localeCompare(right.unit)
    || left.windowStart.localeCompare(right.windowStart)
    || left.windowEnd.localeCompare(right.windowEnd),
  );

  // Total order: code/detail can tie across events, so include the exact
  // identifier lists as tiebreakers. Without them a shuffled event list could
  // reorder identical diagnostics and break byte-identical output.
  diagnostics.sort((left, right) =>
    left.code.localeCompare(right.code)
    || left.detail.localeCompare(right.detail)
    || left.eventIds.join('\u0000').localeCompare(right.eventIds.join('\u0000'))
    || left.ownerItemIds.join('\u0000').localeCompare(right.ownerItemIds.join('\u0000')),
  );
  return { observations, diagnostics };
}

/**
 * Owner-scoped entry point: checks the source owner before canonical
 * derivation, then reuses `deriveCareEvents` so corrected/voided handling and
 * deduplication come from the one trusted ledger implementation.
 */
export function buildTrustedProductUsage(args: {
  readonly ownerId: string;
  readonly sources: readonly CareEventSource[];
  readonly prepared: PreparedUsageSource;
  readonly window: TrustedUsageWindow;
}): TrustedUsageInputResult {
  const window = TrustedUsageWindowSchema.parse(args.window);
  const foreign = args.sources.find(source => source.ownerId !== args.ownerId);
  if (foreign !== undefined) {
    return {
      observations: [],
      diagnostics: [diagnostic(
        'OWNER_MISMATCH',
        'A care-event source belongs to a different owner',
      )],
    };
  }

  let events: readonly CareEvent[];
  try {
    events = deriveCareEvents(args.sources, args.ownerId);
  } catch (error) {
    if (error instanceof CareEventError && error.code === 'owner-mismatch') {
      return {
        observations: [],
        diagnostics: [diagnostic('OWNER_MISMATCH', 'Care-event sources failed the owner guard')],
      };
    }
    throw error;
  }
  return projectTrustedProductUsage({ events, prepared: args.prepared, window });
}
