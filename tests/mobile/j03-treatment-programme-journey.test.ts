import { describe, expect, it } from 'vitest';

import type { ProtocolDecision } from '../../packages/domain/src/index.ts';
import {
  applyExecutionCommand,
  startProtocolExecution,
  type ProtocolExecution,
} from '../../packages/domain/src/protocol-execution.ts';
import {
  CareEventSchema,
  deriveCareEvents,
  type CareEvent,
} from '../../packages/domain/src/care-events.ts';
import { countWashes } from '../../packages/domain/src/wash-count.ts';
import {
  evaluateProgramme,
  type ProgrammeEnrolment,
  type ProgrammeRule,
} from '../../packages/domain/src/treatment-programme.ts';
import {
  formatProgrammeCount,
  MISSING_FACT_GUIDANCE,
  PROGRAMME_DUE_LABELS,
} from '../../apps/mobile/src/programme-copy.ts';
import { programmeBlockedReason } from '../../apps/mobile/src/programme-state.ts';

/**
 * J-03 local journey: trusted confirmed execution -> canonical care events ->
 * named-unit wash counting -> programme due status -> owner-facing copy.
 * Every identity and rule is a synthetic test fixture; no catalogue entry,
 * reviewed treatment rule, published content or hosted state is used.
 */

const OWNER_ID = '10000000-0000-4000-8000-000000000001';
const PRODUCT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const VERSION_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const RUN_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const DIGEST = `sha256:${'a'.repeat(64)}`;
const AS_OF = '2026-11-20T12:00:00+02:00';
const APP_AT = '2026-11-10T10:00:00+02:00';

function execution(
  executionId: string,
  steps: readonly { stepId: string; action: string; at: string }[],
  care: readonly Record<string, unknown>[],
) {
  let value: ProtocolExecution = startProtocolExecution({
    executionId,
    decision: {
      status: 'ready',
      requestId: RUN_ID,
      confidence: 'high',
      noPurchaseNeeded: true,
      steps: steps.map(entry => ({
        stepId: entry.stepId,
        position: steps.indexOf(entry) + 1,
        action: entry.action,
        productId: entry.action === 'application' ? PRODUCT_ID : null,
        productVersionId: entry.action === 'application' ? VERSION_ID : null,
        toolId: null,
        toolVersionId: null,
        waitSeconds: null,
        rinse: null,
        reasons: ['synthetic treatment fixture'],
      })),
      omissions: [],
      alternatives: [],
      missingInputs: [],
      audit: {
        requestId: RUN_ID,
        engineVersion: '1',
        evaluatedRules: [],
        conflicts: [],
        rankedCandidates: [],
        rejectedCandidates: [],
        restrictions: [],
        missingInputs: [],
      },
    } as unknown as ProtocolDecision,
    startedAt: steps[0]?.at ?? APP_AT,
  });
  for (const entry of steps) {
    value = applyExecutionCommand(value, { kind: 'complete-step', stepId: entry.stepId }, { at: entry.at });
  }
  return {
    provenance: 'execution-confirmed' as const,
    ownerId: OWNER_ID,
    execution: value,
    care: care.map(entry => ({
      ...entry,
      executionId,
      recommendationRunId: RUN_ID,
    })),
  };
}

function applicationSource(executionId = 'exec-app') {
  return execution(
    executionId,
    [{ stepId: 'step-app', action: 'application', at: APP_AT }],
    [{ kind: 'application', stepId: 'step-app', zones: [] }],
  );
}

function washSource(index: number, at: string) {
  return execution(
    `exec-wash-${index}`,
    [{ stepId: `step-wash-${index}`, action: 'wash', at }],
    [{ kind: 'wash', stepId: `step-wash-${index}`, shampooUsed: 'yes', lathers: { state: 'known', value: 2 }, zones: [] }],
  );
}

function enrolment(overrides: Partial<ProgrammeEnrolment> = {}): ProgrammeEnrolment {
  return {
    enrolmentId: 'enrol-j03',
    productId: PRODUCT_ID,
    productVersionId: VERSION_ID,
    productVerificationStatus: 'verified',
    ruleId: 'rule-j03',
    ruleVersion: '1',
    rulePublication: { artifactId: 'fixture-rules', artifactVersion: '1', contentDigest: DIGEST },
    state: 'initial',
    startDate: { precision: 'exact', value: APP_AT },
    revision: 1,
    ...overrides,
  } as ProgrammeEnrolment;
}

function rule(overrides: Partial<ProgrammeRule> = {}): ProgrammeRule {
  return {
    ruleId: 'rule-j03',
    ruleVersion: '1',
    productId: PRODUCT_ID,
    productVersionId: VERSION_ID,
    unit: 'wash',
    applicationWashCounts: false,
    range: { minimum: 2, maximum: 4 },
    transitionPolicy: { initialPhaseLimit: 1, reassessmentThreshold: 2, maintenanceThreshold: 5 },
    publicationStatus: 'published',
    publication: { artifactId: 'fixture-rules', artifactVersion: '1', contentDigest: DIGEST },
    ...overrides,
  } as ProgrammeRule;
}

function dayWash(value: string): CareEvent {
  return CareEventSchema.parse({
    eventId: 'activity-wash-same-day',
    date: { precision: 'day', value },
    kind: 'wash',
    provenance: 'activity-recorded',
    lifecycle: 'active',
    source: { recordId: 'activity-wash-same-day', revision: 1, stepId: null, position: null, runId: null },
    wash: {
      shampooUsed: 'unknown',
      lathers: { state: 'unknown' },
      product: { identity: 'unknown' },
      zones: [],
    },
  });
}

describe('J-03 treatment-programme journey — synthetic domain-to-view evidence', () => {
  it('derives confirmed care events and advances not_due -> eligible -> due from wash counts', () => {
    const sources = [
      applicationSource(),
      washSource(1, '2026-11-12T09:00:00+02:00'),
      washSource(2, '2026-11-14T09:00:00+02:00'),
      washSource(3, '2026-11-16T09:00:00+02:00'),
      washSource(4, '2026-11-18T09:00:00+02:00'),
    ];
    const events = deriveCareEvents(sources, OWNER_ID);
    expect(events.filter(event => event.kind === 'application')).toHaveLength(1);
    expect(events.filter(event => event.kind === 'wash')).toHaveLength(4);

    const counted = countWashes(events, { ruleId: 'rule-j03', unit: 'wash', applicationWashCounts: false }, AS_OF);
    expect(counted.status).toBe('counted');
    expect(counted.count).toBe(4); // two lathers in one wash still one session/wash

    const noWash = evaluateProgramme(enrolment(), [events[0]!], rule(), AS_OF);
    const twoWashes = evaluateProgramme(enrolment(), events.slice(0, 3), rule(), AS_OF);
    const fourWashes = evaluateProgramme(enrolment(), events, rule(), AS_OF);
    expect([noWash.dueStatus, twoWashes.dueStatus, fourWashes.dueStatus]).toEqual([
      'not_due', 'eligible', 'due',
    ]);
    expect(fourWashes.count).toBe(4);
    expect(formatProgrammeCount(fourWashes.count!, 'wash')).toContain('4');
    expect(PROGRAMME_DUE_LABELS[fourWashes.dueStatus]).toBe('Ready for review');
  });

  it('returns needs_input with honest copy for an interruption without an approved resumption', () => {
    const paused = enrolment({
      state: 'paused',
      paused: { pausedAt: { precision: 'exact', value: '2026-11-13T10:00:00+02:00' }, pauseReasonCode: 'scheduling' },
    });
    const result = evaluateProgramme(paused, deriveCareEvents([applicationSource()], OWNER_ID), rule(), AS_OF);

    expect(result.dueStatus).toBe('needs_input');
    expect(result.count).toBeUndefined();
    expect(result.missing.map(item => item.code)).toContain('interruption-without-resumption');
    const guidance = MISSING_FACT_GUIDANCE['interruption-without-resumption'];
    expect(guidance.explanation).toContain('paused or was interrupted');
    expect(PROGRAMME_DUE_LABELS[result.dueStatus]).toBe('More information needed');
  });

  it('recomputes a backdated correction deterministically without changing the reviewed rule', () => {
    const application = applicationSource();
    const later = washSource(1, '2026-11-12T09:00:00+02:00');
    const before = washSource(1, '2026-11-01T09:00:00+02:00');
    const original = evaluateProgramme(enrolment(), deriveCareEvents([application, later], OWNER_ID), rule(), AS_OF);
    const corrected = evaluateProgramme(enrolment(), deriveCareEvents([application, before], OWNER_ID), rule(), AS_OF);

    expect(original).toMatchObject({ count: 1, dueStatus: 'not_due' });
    expect(corrected).toMatchObject({ count: 0, dueStatus: 'not_due' });
    expect(corrected.ruleId).toBe(original.ruleId);
    expect(corrected.ruleVersion).toBe(original.ruleVersion);
  });

  it('treats a day-precision wash on the exact application day as needs_input, not a false due status', () => {
    const events = [...deriveCareEvents([applicationSource()], OWNER_ID), dayWash('2026-11-10')];
    const washRule = { ruleId: 'rule-j03', unit: 'wash' as const, applicationWashCounts: false };
    const counted = countWashes(events, washRule, AS_OF);
    const evaluated = evaluateProgramme(enrolment(), events, rule(), AS_OF);

    expect(counted.status).toBe('needs_input');
    expect(counted.missing.map(item => item.code)).toContain('date-precision-too-coarse');
    expect(evaluated.dueStatus).toBe('needs_input');
    expect(evaluated.count).toBeUndefined();
    expect(evaluated.missing.map(item => item.code)).toContain('date-precision-too-coarse');
    expect(PROGRAMME_DUE_LABELS[evaluated.dueStatus]).toBe('More information needed');
    expect(MISSING_FACT_GUIDANCE['date-precision-too-coarse'].explanation).toContain('calendar day');
  });

  it('refuses an executable treatment programme for an unverified product or draft rule', () => {
    const events = deriveCareEvents([applicationSource(), washSource(1, '2026-11-12T09:00:00+02:00')], OWNER_ID);
    const unverified = evaluateProgramme(
      enrolment({ productVerificationStatus: 'unverified' }), events, rule(), AS_OF,
    );
    const draft = evaluateProgramme(
      enrolment(), events, rule({ publicationStatus: 'draft', publication: undefined } as never), AS_OF,
    );

    expect(unverified.dueStatus).toBe('needs_input');
    expect(unverified.count).toBeUndefined();
    expect(unverified.missing.map(item => item.code)).toContain('product-unverified');
    expect(programmeBlockedReason(unverified)).toBe('product-mismatch');
    expect(MISSING_FACT_GUIDANCE['product-unverified'].explanation.length).toBeGreaterThan(0);

    expect(draft.dueStatus).toBe('needs_input');
    expect(draft.count).toBeUndefined();
    expect(draft.missing.map(item => item.code)).toContain('rule-draft');
    expect(programmeBlockedReason(draft)).toBe('reviewed-content-pending');
  });
});
