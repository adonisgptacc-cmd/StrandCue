# R2 Day 2–3 work orders

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:test-driven-development. One work order
> per branch; independent review before commit. This document authorizes no protected-path edit.

Gap and decision IDs refer to the
[R2 readiness map](../../verification/2026-12-23-r2-readiness-map.md). Base: `df65557`.

## Rules for every work order

- Node 24.22.3. Ask the integrator for the queue slot before installing, testing or resetting anything.
- Focused runs use `npx vitest run <files> --maxWorkers=1`. Record command, exit code, counts, SHA.
- RED first, with the failure message recorded; then the smallest GREEN change.
- Synthetic fixtures only. No fixture fact enters the catalogue or a reviewed bundle.
- Migrations are forward-only, numbered after `20261223100000`, and serialized across lanes.
- Name owned files before editing; report a conflict before touching a shared surface.
- Out of scope: R3–R5, photos, weather, ranking before D3, any change to the G5 Today engine path.

## Order

| WO | Slice | Ready now? | Needs |
|---|---|---|---|
| 0 | Test-only: pin G1 through the public RPCs | On integrator green light | queue slot |
| 1 | Show recency in outcome summaries | Yes | confirm no lane owns the files |
| 2 | Honest, then real, heat history (G4) | No | migration approval; D7 for part B |
| 3 | Deviated and extra use cannot produce a false count | No | migration approval; D1 |
| 4 | Trusted step classification (G1) | No | migration approval; D1, D2 |
| 5 | Programme offer and publish runbook (G2, G3) | No | migration approval; D6; after WO-4 |
| 6 | Summaries per comparable option | No | D4 |
| 7 | Ranking with uncertainty | No | D3; after WO-6 |

Day 2: WO-0, WO-1, and WO-2 part A only if the integrator also assigns the evaluator files. Day 3: WO-3 then WO-4 if D1 and D2 are answered,
otherwise WO-1 review follow-up and the D3 policy draft from the fixtures under WO-7.

## WO-0 — pin the fail-closed classification gap (test only)

Owns: new `tests/database/r2-actual-use-classification.test.ts`. Edits nothing else.

`treatment-programmes.test.ts` already pins the fail-closed code with privileged fixtures. The only
new proof here is that an execution confirmed through the public RPCs ends up blocked.

| Case | Given | Expect |
|---|---|---|
| T0.1 | Published synthetic rule, enrolment, one execution confirmed through `start_protocol_execution` and `apply_protocol_execution_command`, no privileged care insert | `needs_input`, no count, `missing[0].code = 'invalid-or-unsupported-event-facts'` |
| T0.2 | Same plus three recorded wash activities | Same code, still no count |

Fixtures: `seedProgrammeCatalogue`, `publishedRule`, `enrolProgramme`, `getProgramme` from
`support/programme-fixtures.ts`; `seedCompletedExecution` from `support/cue-fixtures.ts`. Do not
call `seedExecutionCare` in the cases. `needs_input` alone is not enough, because a missing
application also produces it. Sensitivity control (temporary): classify **every** confirmed step and
see the asserted code change. WO-4 replaces these with positive cases.

## WO-1 — recency in outcome summaries (CC-04, prerequisite for CC-07)

Owns: `apps/mobile/src/cue-check-records.ts`, `apps/mobile/src/CueCheckSummary.tsx`,
`tests/mobile/cue-check-summary.test.tsx`. No domain or schema change; the domain already returns
`recency`.

| Case | Given | Expect |
|---|---|---|
| T1.1 | Three definite frizz answers observed 1, 8 and 15 October | Row carries first and latest dates; screen reads the range |
| T1.2 | One definite answer | Insufficient wording unchanged; one date, no range |
| T1.3 | Only "not sure" answers | No date shown |
| T1.4 | A newer voided record | It does not move the latest date |
| T1.5 | Records supplied in reverse order | Same output |

Date formatting uses the domain calendar (Africa/Johannesburg); add a case at
`2026-10-13T22:30:00+00:00` expecting 14 October. No causal wording; keep the existing banned-phrase
assertions.

## WO-2 — heat history (G4)

Owns: one new migration and a new `tests/database/heat-history.test.ts`. Part A also needs
`packages/domain/src/heat-coach.ts` and the conformance tests and fixtures, because
`recentConfirmedHeatCount` is a required integer in the decision schema and SQL computes it in
`heat_evaluate`. Get those assigned first. Security review required.

- **Part A (no D7 needed):** stop declaring what was not loaded. Where the server supplies no heat
  events, history must read as not assessed. First write the RED test, then choose the smallest
  representation that both `heat-coach.ts` and `heat_evaluate` accept.
- **Part B (after D7):** load the owner's confirmed heat events.

| Case | Part | Given | Expect |
|---|---|---|---|
| T2.1 | A | Owner has a recorded heat activity; assessment requested | Decision does not report zero recent heat |
| T2.2 | B | Owner B has heat records, owner A has none | A sees nothing derived from B |
| T2.3 | B | Voided heat activity | Not counted |
| T2.4 | B | Month-precision heat activity | Not counted as exact; history reads incomplete |
| T2.5 | A, B | SQL and TypeScript evaluators on the same input | Identical decision |

## WO-3 — no false count from deviated or extra use (after D1)

Recommended rule to put to the owner: until a deviation is classified, a programme with a
substituted or modified step or an extra use after its application answers `needs_input`. That keeps
P-04 without inventing what was used.

Owns: `packages/domain/src/care-events.ts`, `tests/domain/care-events.test.ts`,
`tests/domain/wash-count.test.ts`, one migration replacing `programme_care_events`.

| Case | Given (after an exact application) | Expect under the recommended rule |
|---|---|---|
| T3.1 | Two confirmed washes, one substituted wash step | `needs_input`, not `not_due` |
| T3.2 | A modified step | `needs_input` |
| T3.3 | An extra use of an owned shampoo | `needs_input` |
| T3.4 | A skipped step only | Count unaffected |
| T3.5 | A substituted step before the application | Count unaffected |
| T3.6 | Completed programme snapshot, later deviation | Snapshot unchanged |

Fixtures: `buildExecution`, `run`, `executionSource` in `care-events.test.ts`.

## WO-4 — trusted step classification (G1, after D1 and D2)

Owns: one migration that writes `execution_step_care` inside the trusted execution start, from
reviewed server-held facts only, never from a client field or a product name; a new database test.
Backfill: none. Executions from before the migration stay unclassified and keep failing closed; say
so in owner copy if the integrator wants it.

| Case | Given | Expect |
|---|---|---|
| T4.1 | After a confirmed exact-product application, start and confirm a reviewed wash step through public RPCs | One `wash` care row; programme counts 1 |
| T4.2 | Two lathers in one wash, rule unit `shampoo-session` | Counted once (TR-02) |
| T4.3 | Reviewed step with no care effect | `none`; does not block |
| T4.4 | Step the server cannot classify | No row; `invalid-or-unsupported-event-facts` |
| T4.5 | Client sends a classification field | `invalid-command` |
| T4.6 | Owner B replays A's operation or run | Refused, no row |
| T4.7 | Replay of the same operation id | One row |
| T4.8 | Retention cleanup with an active programme | Classified execution kept |

Negative control for T4.2: two separate washes on two days count 2.

Test setup limits: `seedRun` steps carry no product, so these cases need a new run fixture with exact
product versions. Public commands reject timestamps more than about five minutes from server time, so
multi-day cases need privileged backdating in the disposable database, as in
`j03-rpc-negative-paths.test.ts`. The fixture rule unit defaults to `wash`; T4.2 must override it.
If `programme_count` does not already treat two lathers as one session, that change needs its own
ownership entry.

## WO-5 — programme offer and publication runbook (G2, G3, after WO-4 and D6)

Owns: one migration adding an owner-scoped read RPC for offers; `programme-api.ts`,
`ProgrammeJourney.tsx`; new `docs/runbooks/programme-rule-publication.md`. Shared surface:
`apps/mobile/src/records.tsx` line 382 — reserve it with the integrator.

| Case | Given | Expect |
|---|---|---|
| T5.1 | Confirmed-matched verified version with a published rule | One offer with exact rule and digest |
| T5.2 | Same product, other version or market | No offer |
| T5.3 | Draft or withdrawn rule | No offer |
| T5.4 | Manual or unconfirmed shelf item | No offer |
| T5.5 | Owner switch during load | Prior owner's offer never renders |
| T5.6 | Already enrolled | No second offer |

## WO-6 — summaries per comparable option (after D4)

Owns: `packages/domain/src/personal-outcome-summary.ts`,
`tests/domain/personal-outcome-summary.test.ts`, then the mobile adapter. The option identity comes
from the execution's recorded exact product versions, including what was actually used; a Cue Check
receipt alone has no product identity.

| Case | Given | Expect |
|---|---|---|
| T6.1 | 3 uses of option A, 3 of option B | Separate denominators; no combined row |
| T6.2 | 2 uses each of A and B | Both insufficient; never pooled to 4 |
| T6.3 | Same product, reformulated version | Separate options |
| T6.4 | A routine with a substitution | Not attributed to the planned product |
| T6.5 | Unknown version | Own unattributed bucket or excluded, per D4 |

## WO-7 — ranking with uncertainty (blocked on D3)

No code before D3. Fixtures to use in the policy discussion and later as RED tests:

| Case | Given | Invariant that holds under any D3 policy |
|---|---|---|
| T7.1 | Candidates A, B eligible; no outcomes | Baseline order unchanged (CC-06) |
| T7.2 | A has negative answers below the minimum D3 sets | Baseline order unchanged |
| T7.3 | Excluded C has many positive answers | C is never admitted (scenario 6) |
| T7.4 | A has 3 "not sure" | Neutral, never negative |
| T7.5 | A better on one field, B on another | Order follows the written policy; no hidden score |
| T7.6 | Same input, records shuffled | Same order and explanation (EN-01) |
| T7.7 | Any re-ordering | Explanation states sample size, date range, goal and uncertainty; no causal wording |
| T7.8 | Outcomes of owner B | No effect on owner A |

## Acceptance after the slices

J-02, J-03 and J-04 stay unaccepted until reviewed content, hosted two-owner proof and signed-device
runs exist (R2 plan Task 4). A local pass moves mechanism evidence only.
