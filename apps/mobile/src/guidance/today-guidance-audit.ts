// Deliberate deep import: the domain barrel re-exports only the routine-audit
// contracts, not this evaluator, and adding it to the public API is out of
// scope for an advisory-only slice.
import { evaluateInsufficientVerified } from '../../../../packages/domain/src/routine-audit/evaluate.ts';
import {
  toRoutineAuditInput,
  type PreparedGuidanceInput,
  type ReviewedGuidanceBundle,
} from '../../../../packages/domain/src/index.ts';

/**
 * Advisory-only Routine Audit attachment for a trusted, ready Today
 * preparation.
 *
 * The evaluator's internal diagnostics and formal outcomes carry owner item
 * ids, version ids and rule ids. They stay inside the domain: only the neutral
 * owner copy and a count cross this boundary. Nothing here changes a decision,
 * an eligibility gate, a fingerprint or a receipt, and no Today card is
 * introduced — that is a later slice.
 */
export interface GuidanceAuditAdvisory {
  /** This slice can only emit the one fail-closed outcome kind. */
  readonly outcomeKinds: readonly ['insufficient_verified_information'];
  /** Neutral, identifier-free owner copy from the narrow evaluator. */
  readonly ownerCopy: {
    readonly summary: string;
    readonly items: readonly string[];
    readonly categories: readonly string[];
  };
  /** Count of owner-facing gaps; derived from the neutral copy, not diagnostics. */
  readonly gapCount: number;
}

/**
 * Build the advisory from the one prepared input this request trusted and the
 * bundle the publication gate already validated. Both are supplied by the
 * caller; nothing is reconstructed from display names and no bundle validation
 * is repeated or bypassed here.
 */
export function buildGuidanceAuditAdvisory(
  prepared: PreparedGuidanceInput,
  bundle: ReviewedGuidanceBundle,
): GuidanceAuditAdvisory {
  const { ownerCopy } = evaluateInsufficientVerified(toRoutineAuditInput(prepared, bundle));
  return {
    outcomeKinds: ['insufficient_verified_information'],
    ownerCopy: {
      summary: ownerCopy.summary,
      items: [...ownerCopy.items],
      categories: [...ownerCopy.categories],
    },
    gapCount: ownerCopy.items.length,
  };
}
