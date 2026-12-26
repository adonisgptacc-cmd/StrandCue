# R2 readiness map: J-02, J-03, J-04 (23 December 2026)

**Release verdict: HOLD.** Read-only static mapping at `df65557a3abbafcc97d7a8487e0a4c30a82c0cc1`,
branch `sprint/2026-12-23-r2`. No tests were run for this document, so "test exists" below means the
file is in the tree, not that it passed at this commit. No code, migration, content or hosted state
changed. Work orders: [R2 Day 2–3](../superpowers/plans/2026-12-23-r2-day2-3-work-orders.md).

Sources: canonical spec §§6, 7.4, 7.6–7.8, 10; completion sequence design; R2 plan of 26 November;
Phase 2a contract decisions; [23 December ledger](2026-12-23-priority1-successor-ledger.md) and
[J-01 evidence](evidence/j01-acceptance-2026-12-23/README.md); the `step5-*` receipts.

Gap types: **Mechanism** (production code cannot do it), **Evidence** (code exists, proof missing),
**Content** (needs reviewed content), **Decision** (needs an owner rule).

## Mechanism gaps that earlier R2 receipts did not record

The 26–27 November receipts mark these areas Partial pending content, hosted and device proof. Static
reading shows publishing content would not be enough.

| # | Finding | Evidence at this commit | Effect |
|---|---|---|---|
| G1 | **Nothing in production classifies an executed step.** `strandcue_private.execution_step_care` is only read by migrations; the only inserts are test fixtures (`tests/database/support/programme-fixtures.ts`, `treatment-programmes.test.ts`). | `20261025120000_treatment_programmes.sql` `programme_care_events` (from line 724) | Any owner with one confirmed step is blocked (internal `unclassified-actual-use`, shown publicly as `invalid-or-unsupported-event-facts`). Fails closed, but J-03 cannot work. `treatment-programmes.test.ts` already pins the fail-closed code with privileged fixtures. |
| G2 | **No programme can be offered.** `records.tsx` passes `programmeOffer={null}`; nothing builds a `ProgrammeOfferBinding`. | `apps/mobile/src/records.tsx:382`, `programme-state.ts:70` | No owner can enrol from the app. |
| G3 | **No governed publish path for programme rules.** The only inserts into `programme_rule_publications` are tests; `docs/runbooks/` has a heat runbook and none for programmes. | Search of `supabase`, `apps`, `packages`, `scripts`, `tools` | Reviewed content has no defined route in. |
| G4 | **Server Heat Coach never loads heat history.** Both `heat_construct_input` bodies send `confirmedCareEvents: []` while declaring activities `complete`. | `20261026120000_heat_coach_assessments.sql:307`, `20261030065209_bind_today_check_in_to_heat_assessment.sql:151`; `packages/domain/src/heat-coach.ts:184` | `recentConfirmedHeatCount` is always 0 in the stored and returned decision: unknown is recorded as none. No mobile screen reads the field. |
| G5 | **Treatment state does not reach Today.** `toEngineTreatmentProgrammeProjection` has no production caller. Today ranks with `packages/domain/src/recommendations/rank-candidates.ts` (coverage, advisory, owned, available, id), not the `packages/engine` pipeline that holds the treatment and heat/burden stages. | Search of `apps/mobile/src`, `supabase/functions`, `packages/domain/src` | EN-02 treatment-state and heat/product-minimisation order is not applied in the shipped Today path. |

G5 touches the R1 engine path and is shared with other lanes. It is recorded here and no R2 work
order changes it without the integrator.

## Actual-use eligibility

| Rule | Current code | Status |
|---|---|---|
| Only confirmed events count (TR-01, TD-06) | `care-events.ts:506-509`; SQL `state = 'confirmed'` | Present |
| Recorded wash activities count | SQL union in `programme_care_events`; `activity-recorded` in `care-events.ts` | Present |
| Each confirmed step has a trusted classification | Read side only | **Mechanism G1** |
| Substituted or modified step that was really performed | Never an event, in TypeScript and SQL | **Decision D1**: can undercount washes or miss an application |
| Extra use (`add-extra`, TD-07) | Stored in `execution.extras`; programme derivation reads only `steps` | **Decision D1** |
| Partial or abandoned routine keeps confirmed steps (TD-08) | SQL does not filter on execution status | Present; J-03 evidence missing |
| Execution purge (90 days completed, 30 abandoned) | Held only while an active programme exists and care rows exist | Risk: history before enrolment can disappear; confirm intent |
| Exact product identity on an event | Taken from `planned.productId` and `planned.productVersionId` | Present for confirmed steps only |

## J-02 returning wash/styling day

| Journey step | IDs | Code / tests | Gap |
|---|---|---|---|
| Open Today, confirm changes | TD-01, TD-02, HP-06 | `guidance/current-condition-state.ts`; `tests/mobile/j02-returning-day.test.ts` | TD-02 unlogged history is not exercised |
| Time, availability, context | TD-02 | `guidance-snapshot-core.ts`; `today-guidance-service.test.ts` | Evidence; weather is R3 |
| Generate, choose route | TD-03, TD-04 | `today-guidance-core.ts`, `protocol-preview-model.ts` | TD-03 explicitly limited alternatives not evidenced |
| Execute, deviate | TD-05, TD-07, TD-08 | `protocol-execution.ts`; J01-05, 12, 13, 14 | Evidence (signed device) |
| Later Cue Check | CC-03, RM-01 | `reminder-store.ts` `delayed_cue_check`; `CueCheckEntryPoint.tsx` | Scheduling from the finished routine not traced end to end; device proof |
| Owner switch, stale content | TD-09 | `today-guidance-owner-switch-boundary.test.tsx`; J01-10, J01-15 | Hosted two-owner proof |

## J-03 treatment programme and Heat Coach

| Journey step | IDs | Code / tests | Gap |
|---|---|---|---|
| Match exact treatment, show reviewed instructions | SH-02, EV-04 | `programme-*.ts`, programme RPCs | **G2, G3**, Content |
| Establish baseline | TR-04, TR-05 | `treatment-programme.ts`; `tests/domain/treatment-programme.test.ts` | Content |
| Due status | TR-02, TR-03 | `wash-count.ts`; SQL `programme_count`, `programme_evaluate` | **G1**, D1 |
| Record application, progress state | TR-01 | `change_programme`; `tests/database/treatment-programmes.test.ts`, `treatment-programme-concurrency.pg.test.ts`, `tests/wire/j03-treatment-programme-wire.test.ts` | **G1** |
| Missed or interrupted use | TR-07 | resumption rule in evaluator and SQL | Content |
| Correction and backdating | TR-06 | `tests/database/j03-rpc-negative-paths.test.ts` | Evidence (hosted) |
| Due reminder | TR-08, RM-01 | Not traced | Not assessed |
| Show in Today | EN-02 | none | **G5** |
| Heat appropriateness and alternatives | TL-05, TL-06 | `heat-coach.ts`, heat migrations, `HeatCoach*.tsx` | Content (production draft is `content_pending`); **G4** |
| Actual temperature and passes | TL-04 | `tools.ts`, activities | Ledger: Partial |
| Unknown protectant cannot satisfy a prerequisite | P-04, EN-06 | `tests/domain/heat-coach.test.ts`; `step5-heat-capability-gate-proof-2026-11-26.md` | Evidence only (hosted) |

## J-04 learn what works

| Journey step | IDs | Code / tests | Gap |
|---|---|---|---|
| Record outcomes, immediate and delayed, correct, void | CC-01–CC-03 | `cue-check*.ts`; database and mobile suites; J01-06, J01-17 | CC-02 style longevity and immediate reaction not exercised on device |
| Counts and context | CC-04, CC-05 | `personal-outcome-summary.ts` (goal, timing, field; minimum 3); `CueCheckSummary.tsx` | Summaries are **not split by product or routine**, so "compare options" has nothing to compare (**D4**) |
| Recency | CC-04, CC-07 | Domain computes `recency`; `SummaryRow` in `cue-check-records.ts` drops it | Mechanism, unblocked (WO-1) |
| Longitudinal coverage | CC-04 | Summary covers loaded pages only and says so (`hasMore`) | Acceptable disclosure; decide whether J-04 needs full history |
| Immediate reaction | CC-02, SF-04 | Excluded from summaries by design | Confirm intent |
| Rank eligible options | CC-06, EN-02, scenario 6 | none | **Decision D3**, not started |
| Explain ranking with uncertainty | CC-07 | none | **D3** |
| Controlled experiment | CC-08 | none | **Decision D5**, not started |
| Progress photos | PH-* | none | R3, out of scope |

## Dependencies

- **J-01:** local run is 19 PASS, 3 PARTIAL (J01-18, 20, 22); all 22 signed cases are NOT RUN. J-02
  reuses its execution, Cue Check, owner-switch and recovery paths, so J-02 acceptance cannot precede
  signed J-01. Local R2 coding does not wait.
- **Reviewed content:** basic wash (J-02 real route), an exact treatment rule (J-03), heat rule and
  capability registry (Heat Coach). The 16 November Garnier Banana packet stays on HOLD. Synthetic
  fixtures only for coding.
- **Protected paths:** G1, G2 (offer RPC), G3 and G4 need forward migrations under `supabase/**`,
  so each needs scoped approval and security review (T3).
- **Hosted and device:** two-owner isolation, migrations applied, signed APK, TalkBack and large text.

## Decisions needed from the product owner

| ID | Question | Blocks |
|---|---|---|
| D1 | Do performed substitutions, modifications and extra uses count as actual washes or applications? If not, must the programme answer `needs_input` when one exists after the application? | WO-3, WO-4 |
| D2 | What reviewed fact classifies a step as wash, application or neither, and whether shampoo was used? | WO-4 |
| D3 | Phase 2d policy: eligible outcome fields and direction, comparable context, minimum sample, recency, sparse fallback, explanation, engine input version | WO-7 |
| D4 | What is one comparable "option": an exact set of product versions, a single product version, or a route? | WO-6 |
| D5 | Whether CC-08 is needed for R2 and what one variable may change | CC-08 |
| D6 | Who may publish a programme rule and by what reviewed procedure | WO-5 |
| D7 | Which records are confirmed heat for history: heat activities, executed heat steps, or both? | WO-2 part B |
