# Domain-only `use_less_often` outcome (2026-11-29)

**Scope:** pure Routine Audit domain emission from the committed comparison. No Today card, Edge response, persistence, owner-facing frequency advice, product review or publication.

## Rule-strength policy — resolved from existing contracts (not assumed)

- `RuleStrength = 'hard' | 'advisory'` (`recommendations/types.ts:3`).
- `collectEffects` routes **hard** rules into the directive `hard` effect set, including frequency bounds (`apply-effects.ts:126-128,330-331`); **advisory** rules go only to `AdvisoryPreference`/`AdvisoryNote` — a frequency effect becomes a note, never a bound (`apply-effects.ts:152-166,332-334`).
- Hard rules are the ones with publication fixtures and conflict resolution (`phase-2 design:70,89`).

**Decision:** `use_less_often` requires a **hard** rule. An advisory frequency rule fails closed. The comparison now returns `insufficient` with reason `RULE_STRENGTH_ADVISORY` for advisory candidates, and `validateOutcomeProvenance` independently rejects an advisory-backed outcome.

## Contract repair

The prior `recommendedFrequency: string` could not carry unit, maximum, window or observed count. `UseLessOftenOutcomeSchema` now requires structured `capability`, `goalId`, `unit`, `windowStart`, `windowEnd`, `maximum`, `observedCount` plus rule/fact/evidence provenance and a neutral `reason`. No free-text frequency string remains. The validator re-checks the entire claim: published hard rule version, goal relevance, frequency effect unit/max/window agreement, exact reviewed product and binding with evidence, cited evidence subset, and `observedCount > maximum`.

## Integration

`evaluateRoutineAudit(input, usage?)` consumes the trusted `TrustedUsageInputResult` (optional; absent means no emission), calls `compareUsageToFrequencyRule`, and builds a `use_less_often` outcome only for `exceeds_maximum`. Every outcome still passes `validateAuditResult`. `keep` and `insufficient_verified_information` paths are unchanged; outcome ordering is deterministic.

## Synthetic proof

`packages/domain/src/routine-audit/use-less-often.test.ts` — 12 tests: one valid over-limit case with structured provenance; negatives for equal/below count, advisory rule, voided events, foreign owner, manual/stale product, conflicting rules, unknown condition, missing evidence, unsupported unit; same-window boundary times; preservation of keep/insufficient and deterministic ordering; and forged-outcome validation (wrong capability, inflated count, absent trusted claim). RED run had 3 failures on missing emission (exit 1); GREEN 12/12 after implementation.

An independent correctness review raised two Important validator gaps, both fixed before commit: the validator now requires the cited rule to have a `require_capability` effect matching the claimed capability; and `validateAuditResult` accepts an optional `FrequencyClaimEvidence` (mapped from the trusted comparison) without which any `use_less_often` claim is downgraded. Evidence ids are sorted and outcome construction uses `safeParse` so a malformed claim returns null rather than throwing.

Focused Routine Audit + usage/frequency/recommendation suites: **14 files / 298 tests**, exit 0. Root/mobile typechecks, lint and `git diff --check`: all exit 0.

| Command | Exit | Result |
|---|---|---|
| `npm run verify` (original config, final tree) | 0 | 286 files passed / 9 skipped, 5502 tests passed / 59 skipped; coverage 91.15% statements / 84.93% branches / 92% functions / 94.02% lines; runtime PASS v24.22.2; `audit:control-plane` METADATA-PASS; `export:web`; `check:expo`; `audit:dependencies` DEPENDENCY-POLICY-PASS |

## Independent review verdicts

- **Correctness** — two Important validator gaps (missing capability-effect check; count/applicability not independently substantiated) fixed and **confirmed RESOLVED** by follow-up review; no new Critical/Important issue. Minor note: specific state/window/rule-field mutation cases are covered by code but not individually asserted in the forged test.
- **Security/privacy** — **PASS**, no Critical or Important findings. Advisory fails closed twice, owner isolation is enforced by zero-diagnostic trusted usage, exact identity bindings are required, and internal IDs stay out of owner-facing text. Minors are forward-looking guards for a future presentation slice.

## Status

Domain-only. No owner-facing advice or wiring. Garnier, R2/R3 and beta remain **HOLD**; no push, merge, deploy, hosted mutation, product review or publication.
