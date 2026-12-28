import {
  applyExecutionCommand,
  ProtocolExecutionError,
  type ExecutionCommand,
  type ProtocolExecution,
} from '../../../../packages/domain/src/index.ts';
import {
  transitionProtocolExecution,
  type ProtocolExecutionReceipt,
} from './protocol-execution-api.ts';
import {
  EXECUTION_SAVE_STILL_UNCONFIRMED,
  EXECUTION_SAVE_UNCONFIRMED,
  EXECUTION_START_STILL_UNCONFIRMED,
  EXECUTION_START_UNCONFIRMED,
  EXECUTION_UNCONFIRMED_ACCOUNT,
  EXECUTION_UNCONFIRMED_NEXT_STEP,
  EXECUTION_UNCONFIRMED_SIGN_IN,
} from './guidance-copy.ts';

/**
 * One dispatcher for every protocol transition (TD-07–TD-08).
 *
 * A user action flows through exactly three steps here:
 *
 * 1. `begin` reads the clock exactly once. That single `eventAt` stamps both
 *    the optimistic preview (the domain's pure `applyExecutionCommand`) and
 *    the wire command — the two can never diverge the way two separate clock
 *    reads could. `begin` is synchronous so the caller can paint the preview
 *    and arm the pending guard before the next tap is processed.
 * 2. `deliver` persists the bounded wire command (`operationId`,
 *    `executionId`, `expectedRevision`, `command`, `at` — never a client
 *    snapshot) via `transitionProtocolExecution`.
 * 3. The caller reconciles with the authoritative receipt: the server owns
 *    `updatedAt` (its own clock), so the receipt legitimately differs from
 *    the preview. This module carries both and never asserts equality.
 *
 * Double taps: `begin` returns `{ status: 'busy' }` without touching the
 * clock or the network while an operation is pending, and `deliver` refuses
 * a foreign operation while one is in flight. Retries resend the stored wire
 * request — same operation id, same timestamp, no clock re-read — so the
 * server stays idempotent.
 *
 * Errors: stable database codes become fixed user copy here. Raw codes and
 * raw database messages never reach the screen.
 */

/** User copy for every stable code the transition boundary can raise. */
export const TRANSITION_USER_COPY: Readonly<Record<string, string>> = {
  'operation-conflict': 'This confirmation is already saving. Check what is confirmed before trying again.',
  'revision-conflict':
    'Something changed while saving. The latest confirmed record is shown, so check it before trying again.',
  'execution-conflict': 'This plan was started more than once. The latest confirmed record is shown.',
  'execution-not-found': 'This plan could not be found. Nothing was recorded.',
  'run-not-owned': 'This plan belongs to a different session. Nothing was recorded.',
  'execution-terminal': 'This plan already ended. Nothing more can be confirmed.',
  'execution-not-active': 'This plan is not active right now. Nothing was recorded.',
  'invalid-status-transition': 'This action does not apply right now. Nothing was recorded.',
  'pending-steps-remain': 'Confirm every step above before finishing. Nothing was recorded yet.',
  'unknown-step': 'This step is no longer part of the plan. Nothing was recorded.',
  'step-already-resolved': 'This step is already confirmed. Nothing was recorded twice.',
  'unknown-command': 'This confirmation was not understood. Nothing was recorded.',
  'invalid-command': 'This confirmation was not complete. Nothing was recorded.',
  'timestamp-out-of-range':
    'This was not saved. It is too old to send now, or the device time is wrong. Try the action again, and check your clock if it still fails.',
  'too-many-active-executions':
    'You already have many plans in progress. Finish or stop one before starting another.',
  'too-many-events':
    'This plan has reached its history limit. Nothing more can be recorded.',
  'too-many-steps': 'This plan has too many steps to follow. Nothing was recorded.',
  // Multibyte free text can pass the client character bound yet exceed the
  // server octet bound: say the note was kept on screen while the server
  // rejected it, instead of echoing `text-too-large`.
  'text-too-large':
    'Your note was kept on this screen, but the server rejected it as too long. Shorten it and try again.',
  'too-many-extras': 'This routine already has the most extra uses it can record. Nothing was recorded.',
  'content-withdrawn': 'The guidance behind this plan was withdrawn or changed. Nothing was recorded. You can stop this routine; what you confirmed is kept.',
  'unowned-substitution': 'Only a product you own can be substituted. Nothing was recorded.',
  'unknown-shelf-item': 'This shelf product could not be found. Nothing was recorded.',
  'archived-shelf-item': 'This product is no longer on your shelf. Nothing was recorded.',
  'unknown-product-version': 'The exact version for this shelf product could not be verified. Nothing was recorded.',
  'not-ready-decision': 'This plan is not ready to follow yet. Nothing was recorded.',
  'untrusted-decision': 'This plan could not be verified. Nothing was recorded.',
  'malformed-protocol': 'This plan could not be read. Nothing was recorded.',
  'empty-plan': 'This plan has no steps to confirm. Nothing was recorded.',
  'duplicate-step-identity': 'This plan could not be read. Nothing was recorded.',
  'missing-timestamp': 'This confirmation could not be sent. Nothing was recorded.',
  'invalid-operation': 'This confirmation could not be sent. Nothing was recorded.',
  'invalid-limit': 'This request could not be sent. Nothing was recorded.',
  'payload-too-large': 'This confirmation is too large to save. Shorten your note and try again.',
  'account-not-active': 'Your account is not active. Nothing was recorded.',
  'authentication-required': 'Sign in again to save confirmations. Nothing was recorded.',
  'source-changed': 'Your records changed after this plan was prepared. Nothing was recorded. Check in again for a new plan.',
  'invalid-heat-binding': 'The heat check for this plan could not be verified. Nothing was recorded. Check in again for a new plan.',
  'run-already-executed': 'This plan has already been used, so it was not started again. Check in again for a new plan.',
  'stale-heat-binding': 'The heat check for this plan is out of date. Nothing was recorded. Check in again for a new plan.',
  'safety-stop-open': 'Your hair guidance is stopped because a warning sign was reported. Nothing was recorded.',
};

export interface TransitionErrorMapping {
  readonly code: string;
  readonly copy: string;
  /** True while the server may hold a committed write we have not seen. */
  readonly unconfirmed: boolean;
}

/**
 * Refusals the server raises before it looks up the operation id. On a retry
 * after a lost response they say nothing about the earlier attempt, which may
 * have committed. Keep in step with the order of checks in the migrations.
 */
const TRANSITION_PRE_REPLAY_CODES: ReadonlySet<string> = new Set([
  'authentication-required',
  'invalid-operation',
  'payload-too-large',
  'account-not-active',
  'execution-not-found',
  'run-not-owned',
]);

// Each is raised only after the server finds no earlier operation, so nothing
// was saved and resending the same request can never pass.
const DISCARDED_REQUEST_CODES: ReadonlySet<string> = new Set([
  'timestamp-out-of-range',
  'content-withdrawn',
  'too-many-extras',
  'unknown-shelf-item',
  'archived-shelf-item',
  'safety-stop-open',
]);

/**
 * True when the refused request can never pass if resent. Keeping it pending
 * would block every other action, including stopping the routine.
 */
export function mustDiscardRequest(code: string): boolean {
  return DISCARDED_REQUEST_CODES.has(code);
}

// The heat checks precede the replay for runs without a source revision.
const START_PRE_REPLAY_CODES: ReadonlySet<string> = new Set([
  'authentication-required',
  'invalid-operation',
  'account-not-active',
  'run-not-owned',
  'invalid-heat-binding',
  'stale-heat-binding',
]);

// A refused start has no routine to stop, so it needs its own words.
const START_WITHDRAWN_COPY =
  'The guidance behind this plan was withdrawn or changed, so the routine was not started. Check in again for a new plan.';

function stillUnconfirmed(lead: string, code: string): string {
  if (code === 'authentication-required') return `${lead} ${EXECUTION_UNCONFIRMED_SIGN_IN}`;
  if (code === 'account-not-active') return `${lead} ${EXECUTION_UNCONFIRMED_ACCOUNT}`;
  return `${lead} ${EXECUTION_UNCONFIRMED_NEXT_STEP}`;
}

/**
 * Map any persistence failure to a stable code plus user copy. A stable code is
 * a server refusal; anything else leaves the outcome unconfirmed. Pass
 * `earlierUnconfirmed` when retrying an attempt whose outcome is unknown.
 */
export function transitionErrorCopy(error: unknown, earlierUnconfirmed = false): TransitionErrorMapping {
  const message = error instanceof Error ? error.message : '';
  const copy = TRANSITION_USER_COPY[message];
  if (copy === undefined) return { code: 'unmapped', copy: EXECUTION_SAVE_UNCONFIRMED, unconfirmed: true };
  if (earlierUnconfirmed && TRANSITION_PRE_REPLAY_CODES.has(message)) {
    return { code: message, copy: stillUnconfirmed(EXECUTION_SAVE_STILL_UNCONFIRMED, message), unconfirmed: true };
  }
  return { code: message, copy, unconfirmed: false };
}

/** Map a start failure to user copy, with the same rules as `transitionErrorCopy`. */
export function startErrorCopy(error: unknown, earlierUnconfirmed = false): TransitionErrorMapping {
  const message = error instanceof Error ? error.message : '';
  const copy = TRANSITION_USER_COPY[message];
  if (copy === undefined) return { code: 'unmapped', copy: EXECUTION_START_UNCONFIRMED, unconfirmed: true };
  if (earlierUnconfirmed && START_PRE_REPLAY_CODES.has(message)) {
    return { code: message, copy: stillUnconfirmed(EXECUTION_START_STILL_UNCONFIRMED, message), unconfirmed: true };
  }
  return { code: message, copy: message === 'content-withdrawn' ? START_WITHDRAWN_COPY : copy, unconfirmed: false };
}

export interface TransitionWireRequest {
  readonly operationId: string;
  readonly executionId: string;
  readonly expectedRevision: number;
  readonly command: ExecutionCommand;
  readonly at: string;
}

export type BeginTransitionOutcome =
  | { readonly status: 'ready'; readonly request: TransitionWireRequest; readonly preview: ProtocolExecution }
  | { readonly status: 'busy' }
  | { readonly status: 'invalid'; readonly code: string; readonly copy: string };

export type DeliverTransitionOutcome =
  | { readonly status: 'succeeded'; readonly receipt: ProtocolExecutionReceipt }
  | { readonly status: 'failed'; readonly code: string; readonly copy: string }
  | { readonly status: 'busy' };

export interface ProtocolTransitionDispatcherDeps {
  readonly nowIso: () => string;
  readonly newOperationId: () => string;
  readonly preview?: typeof applyExecutionCommand;
  readonly persist?: typeof transitionProtocolExecution;
}

export interface ProtocolTransitionDispatcher {
  isPending(): boolean;
  /** Discard the in-flight guard (owner change, unmount). In-flight responses stay ignored by the caller. */
  reset(): void;
  begin(input: {
    readonly command: ExecutionCommand;
    readonly execution: ProtocolExecution;
    readonly executionId: string;
    readonly expectedRevision: number;
  }): BeginTransitionOutcome;
  deliver(request: TransitionWireRequest): Promise<DeliverTransitionOutcome>;
}

export function createProtocolTransitionDispatcher(
  deps: ProtocolTransitionDispatcherDeps,
): ProtocolTransitionDispatcher {
  const previewWith = deps.preview ?? applyExecutionCommand;
  const persistWith = deps.persist ?? transitionProtocolExecution;
  let pendingOperationId: string | null = null;
  let unconfirmedOperationId: string | null = null;

  return {
    isPending(): boolean {
      return pendingOperationId !== null;
    },
    reset(): void {
      pendingOperationId = null;
      unconfirmedOperationId = null;
    },
    begin(input): BeginTransitionOutcome {
      if (pendingOperationId !== null) return { status: 'busy' };
      const eventAt = deps.nowIso();
      let preview: ProtocolExecution;
      try {
        preview = previewWith(input.execution, input.command, { at: eventAt });
      } catch (error) {
        const code = error instanceof ProtocolExecutionError ? error.code : 'invalid-command';
        return { status: 'invalid', code, copy: TRANSITION_USER_COPY[code] ?? TRANSITION_USER_COPY['invalid-command'] };
      }
      const operationId = deps.newOperationId();
      pendingOperationId = operationId;
      return {
        status: 'ready',
        request: {
          operationId,
          executionId: input.executionId,
          expectedRevision: input.expectedRevision,
          command: input.command,
          at: eventAt,
        },
        preview,
      };
    },
    async deliver(request): Promise<DeliverTransitionOutcome> {
      if (pendingOperationId !== null && pendingOperationId !== request.operationId) {
        return { status: 'busy' };
      }
      pendingOperationId = request.operationId;
      try {
        const receipt = await persistWith({
          operationId: request.operationId,
          executionId: request.executionId,
          expectedRevision: request.expectedRevision,
          command: request.command,
          at: request.at,
        });
        if (pendingOperationId === request.operationId) pendingOperationId = null;
        unconfirmedOperationId = null;
        return { status: 'succeeded', receipt };
      } catch (error) {
        if (pendingOperationId === request.operationId) pendingOperationId = null;
        const { code, copy, unconfirmed } = transitionErrorCopy(
          error,
          unconfirmedOperationId === request.operationId,
        );
        unconfirmedOperationId = unconfirmed ? request.operationId : null;
        return { status: 'failed', code, copy };
      }
    },
  };
}
