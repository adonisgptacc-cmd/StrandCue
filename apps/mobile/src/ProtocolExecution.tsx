import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import type { ProtocolDecision, ProtocolExecution as ProtocolExecutionRecord } from '../../../packages/domain/src/index';
import {
  EXECUTION_BOUNDARY,
  EXECUTION_CONTENT_WITHDRAWN,
  EXECUTION_CONTENT_WITHDRAWN_BEFORE_START,
  EXECUTION_LOADING_LABEL,
  EXECUTION_LOAD_FAILED,
  EXECUTION_RELOAD_LABEL,
  EXECUTION_START_BODY,
  EXECUTION_START_UNCONFIRMED,
  EXECUTION_START_LABEL,
  EXECUTION_STARTING_LABEL,
  SAFETY_REPORT_LABEL,
} from './guidance/guidance-copy';
import { CURRENT_SAFETY_CONTENT } from './safety/safety-content';
import type { SafetyPlan } from './safety/safety-details';
import { SafetyStopReport } from './safety/SafetyStopReport';
import { Button, styles } from './ui';
import { useProtocolExecutionController } from './useProtocolExecutionController';
import { useContentWithdrawn } from './guidance/use-content-withdrawn';
import { ExecutionProgress } from './ProtocolExecutionProgress';
import { ExecutionActions } from './ProtocolExecutionActions';
import { ExecutionDeviationForm } from './ProtocolExecutionDeviationForm';
import { ExecutionSubstitutionPicker } from './ProtocolExecutionSubstitutionPicker';
import { CueCheckEntryPoint } from './CueCheckEntryPoint';
import type { TerminalExecutionContext } from './cue-check-state';

export interface ProtocolExecutionProps {
  readonly ownerId: string;
  /** A ready recommendation run. Mounting or viewing it records nothing. */
  readonly decision: ProtocolDecision;
  /**
   * Fix H: the server-constructed execution snapshot from the validated
   * restore aggregate. When provided — together with `initialRevision`, for
   * this owner, and naming the run `decision` names — ProtocolExecution
   * resumes directly from this snapshot without re-reading the execution from
   * the server, preventing a TOCTOU race where another session completes or
   * abandons between the trusted restore read and the client's own load.
   *
   * The receipt is trusted only for the context it was validated in. A receipt
   * retained across an owner change or a run swap is dropped and the
   * owner-scoped load re-validates instead. Pass a referentially stable
   * snapshot: an inline literal re-runs the seed effect on every render, which
   * resets any in-flight transition.
   */
  readonly initialExecution?: ProtocolExecutionRecord;
  /** The server revision belonging to `initialExecution`. Required alongside
   * `initialExecution`; when either is absent the controller performs its own
   * owner-scoped load. */
  readonly initialRevision?: number;
  /**
   * Fix G: fires exactly once per abandoned execution, and ONLY after the
   * authoritative server receipt reconciled (never from the optimistic
   * preview, which also carries status `abandoned` while saving, and never
   * from a failed or retried transition). TodayGuidance uses it to return
   * the restored view to idle through audited server state.
   */
  readonly onTerminalAbandoned?: (receipt: TerminalAbandonReceipt) => void;
  /**
   * Opens the Cue Check form for a routine the server has confirmed as
   * completed or stopped. Only a hand-off: nothing is recorded by offering or
   * opening it, and it never appears for a running or paused routine.
   */
  readonly onOpenCueCheck?: (execution: TerminalExecutionContext) => void;
  /**
   * Reports the server-confirmed routine state, so the screen's headline can
   * match it. `null` while no routine exists for this owner and run.
   */
  readonly onStatusChange?: (status: ProtocolExecutionRecord['status'] | null) => void;
  /**
   * The owner already pressed Start to open this surface: start once, as soon
   * as the running-routine check finds nothing. Read on mount only.
   */
  readonly startOnOpen?: boolean;
  /** Reports, once known, that this plan's content was withdrawn. */
  readonly onContentWithdrawn?: (recommendationRunId: string) => void;
  /** Names for the items the plan's steps use. */
  readonly itemNames?: ReadonlyMap<string, string>;
  /** Told the code of every start or action that did not go through. */
  readonly onPlanRefused?: (code: string) => void;
  /** Whether a warning sign can be reported. The parent then replaces this surface with the stop. */
  readonly canReportSafety?: boolean;
}

/** A plan that can still be continued. */
export function isPlanRunning(status: ProtocolExecutionRecord['status'] | null): boolean {
  return status === 'in_progress' || status === 'paused';
}

/** Every shelf item the plan uses or recorded, named where the plan has a name. */
function safetyPlanOf(execution: ProtocolExecutionRecord, itemNames?: ReadonlyMap<string, string>): SafetyPlan {
  const ids = [
    ...execution.steps.flatMap(step => [
      step.planned.productId,
      step.deviation?.kind === 'substitute' ? step.deviation.replacement.shelfItemId : null,
    ]),
    ...(execution.extras ?? []).map(extra => extra.shelfItemId),
  ].filter(id => id !== null);
  const extraNames = new Map((execution.extras ?? []).map(extra => [extra.shelfItemId, extra.itemName ?? null]));
  return {
    executionId: execution.executionId,
    products: [...new Set(ids)].map(id => ({ userProductId: id, label: itemNames?.get(id) ?? extraNames.get(id) ?? null })),
  };
}

/**
 * The smallest coordination payload for the post-abandon return: the
 * server-confirmed identity of the abandoned execution. Constructed only
 * from a reconciled receipt — the status is narrowed to `abandoned` so a
 * non-terminal receipt cannot typecheck as a return signal.
 */
export interface TerminalAbandonReceipt {
  readonly executionId: string;
  readonly status: 'abandoned';
  readonly revision: number;
}

/**
 * Resumable protocol execution surface (TD-07–TD-08).
 *
 * Thin composition root: all orchestration lives in
 * `useProtocolExecutionController`; every card below is a pure
 * props-in/render-out view. See the controller for the rules this surface
 * enforces.
 */
export function ProtocolExecution({ ownerId, decision, initialExecution, initialRevision, onTerminalAbandoned, onOpenCueCheck, onStatusChange, itemNames, startOnOpen, onContentWithdrawn, onPlanRefused, canReportSafety = false }: ProtocolExecutionProps) {
  const controller = useProtocolExecutionController(ownerId, decision, initialExecution, initialRevision, onPlanRefused);
  const [reportingSafety, setReportingSafety] = useState(false);
  const { ui, armed, execution } = controller;
  // Asked again after every saved action and every refusal, so a withdrawal
  // that lands while the plan is open is explained at the next tap.
  const withdrawn = useContentWithdrawn(ownerId, decision.requestId, `${ui.revision}:${ui.error}`);
  // The plan preview above this surface has to stop showing the same steps.
  useEffect(() => {
    if (withdrawn) onContentWithdrawn?.(decision.requestId);
  }, [withdrawn, decision.requestId, onContentWithdrawn]);
  const withdrawnNotice = withdrawn
    ? <Text accessibilityRole="alert" style={styles.error}>{EXECUTION_CONTENT_WITHDRAWN}</Text>
    : null;
  // The press that opened this surface is honoured by the first answer of the
  // running-routine check and no later one: a failed check, a routine already
  // running or a refused start all wait for another press.
  const startPending = useRef(startOnOpen === true);
  useEffect(() => {
    if (!startPending.current || ui.phase === 'loading' || !controller.ownerMatches || !controller.runAgrees) return;
    startPending.current = false;
    if (ui.phase === 'idle' && ui.error === null) void controller.handleStart();
  });
  // Fix G terminal-abandon gate: notify the parent at most once per
  // abandoned execution, and only from authoritative server state. While a
  // transition is in flight (`saving` with a pending operation) `ui.execution`
  // is the LOCAL optimistic preview — which for abandonment already reads
  // `abandoned` — so phase + pending must confirm the receipt reconciled
  // before anyone returns to idle. Failures land in `save_failed` (preview
  // rolled back, pending kept for retry) and never notify.
  const notifiedAbandoned = useRef<string | null>(null);
  useEffect(() => {
    if (onTerminalAbandoned === undefined) return;
    // Owner- and run-scoped (Fix H carried hardening): the reset for a new
    // owner or a new run lands in an effect, i.e. AFTER the first commit that
    // carries the new prop. On that commit `ui` still holds the previous
    // context's execution, so notifying from it would release the new owner's
    // — or the new run's — restored context on the strength of the old one's
    // abandonment. The render guards below already refuse to paint that
    // execution; this effect must hold the same line.
    if (!controller.ownerMatches || !controller.runAgrees) return;
    if (ui.phase !== 'ready' || ui.pending !== null) return;
    const confirmed = ui.execution;
    if (confirmed === null || confirmed.status !== 'abandoned') return;
    if (notifiedAbandoned.current === confirmed.executionId) return;
    notifiedAbandoned.current = confirmed.executionId;
    onTerminalAbandoned({
      executionId: confirmed.executionId,
      status: 'abandoned',
      revision: ui.revision,
    });
  }, [
    onTerminalAbandoned,
    controller.ownerMatches,
    controller.runAgrees,
    ui.execution,
    ui.pending,
    ui.phase,
    ui.revision,
  ]);

  const confirmedStatus = controller.ownerMatches && controller.runAgrees
    ? ui.lastConfirmed?.status ?? null
    : null;
  useEffect(() => {
    onStatusChange?.(confirmedStatus);
  }, [onStatusChange, confirmedStatus]);

  // Paint-window guard: the reset to `idle` for a new owner lands in an
  // effect, i.e. AFTER the first commit with the new `ownerId`. Rendering
  // `ui.execution` here would paint the previous owner's steps, deviations
  // and results under the new owner's session for that commit. While the
  // stored owner disagrees with the prop, render only the owner-neutral start
  // card — old execution data can never reach this render path. (The `key`
  // at the mount site remounts the whole surface for the app path; this guard
  // covers every prop-change path.)
  if (!controller.ownerMatches) {
    return <View style={styles.card}>
      <Text style={styles.heading}>Follow this plan</Text>
      <Text style={styles.body}>{EXECUTION_START_BODY}</Text>
      <Button
        title={EXECUTION_START_LABEL}
        accessibilityLabel={EXECUTION_START_LABEL}
        disabled
        onPress={() => undefined}
      />
      <Text style={styles.subtitle}>{EXECUTION_BOUNDARY}</Text>
    </View>;
  }

  // In place of the steps, while this surface stays mounted: backing out must
  // return to the plan as it stands, never to an older copy of it.
  if (reportingSafety && canReportSafety && execution !== null && controller.runAgrees) {
    return <SafetyStopReport
      ownerId={ownerId}
      content={CURRENT_SAFETY_CONTENT}
      surface="plan"
      plan={safetyPlanOf(execution, itemNames)}
      onCancel={() => setReportingSafety(false)}
      onStopped={() => setReportingSafety(false)}
    />;
  }

  // Loading first — and on any run disagreement: while the owner-scoped load
  // is in flight the surface renders neutral loading only — no idle start
  // card, no prior-owner execution, no optimistic preview. The reducer only
  // holds `null` while loading, so stale content cannot reach this render
  // path by construction. The run-agreement conjunct closes the post-commit
  // window on a decision swap: effects reset to loading only AFTER the first
  // commit with the new decision, so without it that commit would paint the
  // previous run's execution under the new run's context.
  if (ui.phase === 'loading' || !controller.runAgrees) {
    return <View style={styles.card}>
      <Text style={styles.heading}>Follow this plan</Text>
      <Text style={styles.body}>{EXECUTION_LOADING_LABEL}</Text>
      <Text style={styles.subtitle}>{EXECUTION_BOUNDARY}</Text>
    </View>;
  }

  // A failed load is an explicit error with an idempotent retry — never a
  // silent fall back to the idle start card (which would offer a fresh start
  // over a server-held execution) and never a partial render.
  if (ui.phase === 'load_failed') {
    return <View style={styles.card}>
      <Text style={styles.heading}>Follow this plan</Text>
      <Text accessibilityRole="alert" style={styles.error}>{ui.error ?? EXECUTION_LOAD_FAILED}</Text>
      <Button
        title={EXECUTION_RELOAD_LABEL}
        accessibilityLabel={EXECUTION_RELOAD_LABEL}
        onPress={() => void controller.handleReload()}
      />
      <Text style={styles.subtitle}>{EXECUTION_BOUNDARY}</Text>
    </View>;
  }

  // An unconfirmed start keeps its retry: it replays if it already committed.
  if (withdrawn && ui.phase === 'idle') {
    return <View style={styles.card}>
      <Text style={styles.heading}>Follow this plan</Text>
      <Text accessibilityRole="alert" style={styles.error}>{EXECUTION_CONTENT_WITHDRAWN_BEFORE_START}</Text>
      <Text style={styles.subtitle}>{EXECUTION_BOUNDARY}</Text>
    </View>;
  }

  if (ui.phase === 'idle' || (ui.phase === 'save_failed' && ui.execution === null && ui.startRequest !== null && ui.pending === null)) {
    return <View style={styles.card}>
      <Text style={styles.heading}>Follow this plan</Text>
      <Text style={styles.body}>{EXECUTION_START_BODY}</Text>
      {(ui.phase === 'save_failed' || ui.error !== null) && (
        <Text accessibilityRole="alert" style={styles.error}>{ui.error ?? EXECUTION_START_UNCONFIRMED}</Text>
      )}
      <Button
        title={EXECUTION_START_LABEL}
        accessibilityLabel={EXECUTION_START_LABEL}
        onPress={() => void controller.handleStart()}
      />
      <Text style={styles.subtitle}>{EXECUTION_BOUNDARY}</Text>
    </View>;
  }

  if (ui.execution === null || execution === null) {
    return <View style={styles.card}>
      <Button
        title={EXECUTION_STARTING_LABEL}
        accessibilityLabel={EXECUTION_STARTING_LABEL}
        disabled
        onPress={() => undefined}
      />
    </View>;
  }

  return <View style={styles.card}>
    {/* First, and never disabled: neither the steps nor a save may hold up a report. */}
    {canReportSafety && isPlanRunning(confirmedStatus) && (
      <Button title={SAFETY_REPORT_LABEL} secondary onPress={() => setReportingSafety(true)} />
    )}
    {!controller.terminal && withdrawnNotice}
    <ExecutionProgress
      withdrawn={withdrawn}
      itemNames={itemNames}
      execution={execution}
      busy={controller.busy}
      terminal={controller.terminal}
      actionsHidden={ui.phase === 'save_failed'}
      stepsHeadingRef={controller.stepsHeadingRef}
      onArmStep={controller.arm}
      stepFormSlot={armed !== null && armed.flow !== 'abandon' && armed.flow !== 'extra' && ui.phase !== 'save_failed' && (
        <ExecutionDeviationForm
          armed={armed}
          execution={execution}
          reason={controller.reason}
          detail={controller.detail}
          formError={controller.formError}
          busy={controller.busy}
          onReason={controller.setReason}
          onDetail={controller.setDetail}
          onConfirm={controller.confirmArmed}
          onCancel={controller.cancelArmed}
          substitutionSlot={armed.flow === 'substitute' ? (
            <ExecutionSubstitutionPicker
              shelfItems={controller.shelfItems}
              shelfError={controller.shelfError}
              shelfItemId={controller.shelfItemId}
              shelfDetail={controller.shelfDetail}
              busy={controller.busy}
              onSelect={controller.selectShelfItem}
            />
          ) : undefined}
        />
      )}
    />

    <ExecutionActions
      execution={execution}
      busy={controller.busy}
      terminal={controller.terminal}
      saveFailed={ui.phase === 'save_failed' && ui.pending !== null}
      saveError={ui.error}
      onPause={() => {
        controller.beginTransition({ kind: 'pause' });
      }}
      onResume={() => {
        controller.beginTransition({ kind: 'resume' });
      }}
      onFinish={() => {
        controller.beginTransition({ kind: 'complete' });
      }}
      onArmAbandon={() => controller.arm({ flow: 'abandon' })}
      onArmExtra={() => controller.arm({ flow: 'extra' })}
      withdrawn={withdrawn}
      onRetry={() => void controller.handleRetry()}
    />

    {controller.terminal && ui.phase === 'ready' && ui.pending === null && onOpenCueCheck !== undefined && (
      <CueCheckEntryPoint
        execution={{ executionId: execution.executionId, status: execution.status }}
        onOpen={onOpenCueCheck}
      />
    )}

    {armed !== null && armed.flow === 'extra' && !controller.terminal && ui.phase !== 'save_failed' && (
      <ExecutionDeviationForm
        armed={armed}
        execution={execution}
        reason={controller.reason}
        detail={controller.detail}
        formError={controller.formError}
        busy={controller.busy}
        onReason={controller.setReason}
        onDetail={controller.setDetail}
        onConfirm={controller.confirmArmed}
        onCancel={controller.cancelArmed}
        substitutionSlot={<ExecutionSubstitutionPicker
          shelfItems={controller.shelfItems}
          shelfError={controller.shelfError}
          shelfItemId={controller.shelfItemId}
          shelfDetail={controller.shelfDetail}
          busy={controller.busy}
          onSelect={controller.selectShelfItem}
        />}
      />
    )}

    {armed !== null && armed.flow === 'abandon' && !controller.terminal && (
      <ExecutionDeviationForm
        armed={armed}
        execution={execution}
        reason={controller.reason}
        detail={controller.detail}
        formError={controller.formError}
        busy={controller.busy}
        onReason={controller.setReason}
        onDetail={controller.setDetail}
        onConfirm={controller.confirmArmed}
        onCancel={controller.cancelArmed}
      />
    )}

    <Text style={styles.subtitle}>{EXECUTION_BOUNDARY}</Text>
  </View>;
}
