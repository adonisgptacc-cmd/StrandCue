# Step 5 R2 readiness and journey-proof receipt — 26 November 2026

**Release verdict: HOLD.** This receipt is local mechanism evidence for Step 5 Tasks 1–2 of
`docs/superpowers/plans/2026-11-26-r2-readiness-and-journey-proof.md`. It does not close R0/R1,
does not publish guidance, and does not declare beta readiness. No hosted mutation, deploy, paid
build, push or merge occurred. The owner-directed HOLD on the 16 November Garnier Banana
shampoo/conditioner packet remains in force; no photos were requested, no Human A/B review was
resumed, and no release decision was made for it. All fixtures in this work are synthetic and
test-only; no fixture fact was promoted into the catalogue.

## Identity and environment

| Item | Value |
| --- | --- |
| Worktree | `C:\Users\ABADO\.codex\worktrees\ca60\StrandCue` |
| Base commit | `4ad6d79560f323c14123dc72dde0b5a5b6dda2bb` (branch `codex/basic-wash-review-packet`) |
| Implementation branch | `codex/r2-readiness-journey-proof` (created from the base commit) |
| Node | `v24.22.2`, portable build from nodejs.org, SHA-256 `ca1bff5d…99e2` verified against the official `SHASUMS256.txt` |
| npm | `11.19.1` |
| Runtime gate | `npm run check:runtime` → `NODE-RUNTIME-PASS v24.22.2` |
| Installed Node on PATH | `v25.1.0`; the portable Node 24 was placed first on PATH for every recorded command |
| Dependency install | `npm ci --no-audit --no-fund` exit 0 (932 packages) |
| Preserved uncommitted work | `basic-wash-review-packet-draft.md` (owner HOLD) and this plan file were never staged or altered |

Authority: [canonical product spec](../superpowers/specs/2026-10-10-canonical-product-spec.md) §§6, 7.7, 7.8;
[completion sequence design](../superpowers/specs/2026-11-25-canonical-completion-sequence-design.md);
[Phase 2a product-contract decisions](../superpowers/specs/2026-11-05-phase-2a-product-contract-decisions.md);
[candidate requirement ledger](candidate-requirement-ledger-2026-11-25.md);
[Step 4 closeout](step4-r0r1-closeout-2026-11-26.md).

## Task 1 — implemented-mechanism inventory

Discovery used the codebase knowledge graph first (`list_projects`, `search_graph` on
`C-Users-ABADO-Desktop-StrandCue`) to locate `wash-count.ts`, `treatment-programme.ts`,
`care-events.ts`, `cue-check.ts`, the care-event derivation and the Heat Coach capability
migrations; each hit was then verified against the source in this worktree.

| Increment task | Code / migration in this tree | Focused tests | Canonical IDs | Journey | Mechanism | Next proof |
| --- | --- | --- | --- | --- | --- | --- |
| 4.1 Cue Check contracts and summaries | `packages/domain/src/cue-check.ts`, `personal-outcome-summary.ts` | `tests/domain/cue-check.test.ts`, `personal-outcome-summary.test.ts` | CC-01–CC-05 | J-02 (optional later Cue Check), J-04 | Partial | Device J-02/J-04 run; CC-06–CC-08 blocked on the separate Phase 2d policy |
| 4.2 owner-only persistence | `supabase/migrations/20261024090000_cue_checks.sql`, `20261024100000_cue_check_review_fixes.sql` | `tests/database/cue-checks.test.ts`, `cue-check-hardening.test.ts`, `cue-check-retention.test.ts` | CC-01, CC-03 | J-02, J-04 | Partial | Hosted owner-isolation proof (local harness passed) |
| 4.3 mobile API and state | `apps/mobile/src/cue-check-api.ts`, `cue-check-state.ts` | `tests/mobile/cue-check-api.test.ts`, `cue-check-state.test.ts` | CC-01, CC-03 | J-02 | Partial | Signed-device owner-switch and late-response proof |
| 4.4 accessible surfaces | `apps/mobile/src/CueCheck*.tsx`, Journey history | `tests/mobile/cue-check-history.test.tsx`, `cue-check-summary.test.tsx`, `cue-check-journey.test.tsx` | CC-02, CC-04, CC-05 | J-04 | Partial | TalkBack/large-text device matrix |
| I5.0 Cue Check hardening | forward migration + isolation scripts | `tests/database/owner-isolation-scenarios.test.ts` | CC-03 | J-02 | Partial | Hosted two-owner proof |
| I5.1 care-event ledger | `packages/domain/src/care-events.ts` | `tests/domain/care-events.test.ts` | TR-01, TL-03, TL-04 | J-02, J-03 | Partial | Confirmed-execution device proof |
| I5.2 wash counting | `packages/domain/src/wash-count.ts` | `tests/domain/wash-count.test.ts` | TR-02, TR-03, TR-06 | J-02, J-03 | Partial → gap fixed this turn | Reviewed rule + device proof |
| I5.3 programme state/due status | `packages/domain/src/treatment-programme.ts` | `tests/domain/treatment-programme.test.ts` | TR-01, TR-04–TR-08 | J-03 | Partial | Reviewed treatment rule + hosted proof |
| I5.4 owner-only programme persistence | `supabase/migrations/20261025120000_treatment_programmes.sql` | `tests/database/treatment-programmes.test.ts`, `treatment-programme-concurrency.pg.test.ts` | TR-05, TR-06 | J-03 | Partial | Hosted owner-isolation and concurrency proof |
| I5.5 mobile programme view | `apps/mobile/src/programme-*.ts`, `Programme*.tsx` | `tests/mobile/programme-*.test.ts(x)` | TR-05–TR-08 | J-03 | Partial | Device accessibility proof |
| I5.6 integration | report and traceability updates | focused + full verify | TR-01–TR-08 | J-02, J-03 | Partial | Reviewed rules; no release acceptance |
| I6.0 Heat Coach authority | `docs/superpowers/specs/2026-10-24-heat-coach-design.md` | `tests/tooling/product-authority.test.ts` | TL-05, TL-06 | J-03 | Partial | Reviewed heat-rule publication |
| I6.1 pure evaluator | `packages/domain/src/heat-coach.ts` | `tests/domain/heat-coach.test.ts` | TL-03–TL-05 | J-03 | Partial | Exact-version reviewed rule |
| I6.2 publication gate | `apps/mobile/src/guidance/heat-rule-publication*.ts` | `tests/domain/heat-rule-publication.test.ts` | TL-05 | J-03 | Partial — production draft is `content_pending` | Two-human reviewed rule |
| I6.3 assessed heat persistence | `supabase/migrations/20261026120000_heat_coach_assessments.sql`, `20261027122000_heat_capability_registry.sql`, `20261030113144_require_heat_tool_capability.sql` | `tests/database/heat-coach-assessments.test.ts`, `heat-capability-registry.test.ts`, `assessed-heat-run.test.ts` | TL-03–TL-05 | J-03 | Partial | Hosted owner-isolation plus reviewed capability |
| I6.4 mobile Heat Coach | `apps/mobile/src/heat-coach-*.ts`, `HeatCoach*.tsx` | `tests/mobile/heat-coach-*.test.ts(x)` | TL-05 | J-03 | Partial | Device accessibility proof |
| I6.5 protocol binding | `apps/mobile/src/guidance/protocol-preview-model.ts`, `packages/domain/src/guidance/*` | `tests/mobile/heat-coach-integration.test.tsx` | TD-05, TD-09, TL-05 | J-02, J-03 | Partial | Signed-device restore proof |
| I6.6 acceptance | `docs/verification/heat-coach-acceptance-2026-10-24.md` | full verify | TL-05, TL-06 | J-03 | Blocked | Reviewed rule and device proof |

No mechanism row above is a release acceptance: every R2 row remains Partial or blocked until its
named hosted, content and device proof exists. CC-06–CC-08 remain Not started because personal
outcome influence on ranking is deferred to the separate Phase 2d owner policy.

## Task 1 — focused baseline results (before the fix)

All commands ran with portable Node `v24.22.2` first on PATH, from the worktree root.

| Command | Result |
| --- | --- |
| `npx vitest run tests/domain/care-events.test.ts tests/domain/wash-count.test.ts tests/domain/treatment-programme.test.ts tests/domain/cue-check.test.ts tests/domain/heat-coach.test.ts --reporter=dot` | 5 files passed, 330 tests passed, exit 0 |
| `npx vitest run tests/mobile/cue-check-state.test.ts tests/mobile/cue-check-summary.test.tsx tests/mobile/cue-check-history.test.tsx tests/mobile/cue-check-api.test.ts tests/mobile/cue-check-integration.test.ts tests/mobile/heat-coach-state.test.ts tests/mobile/heat-coach-decision.test.tsx tests/mobile/heat-coach-api.test.ts tests/domain/heat-rule-publication.test.ts tests/domain/guidance/heat-coach-engine-bridge.test.ts --reporter=dot` | 10 files passed, 277 tests passed, exit 0 |

## Task 2 — smallest review-independent J-03 gap

**Selected gap (review focus item 3):** a wash recorded only to a calendar day was compared to an
exact treatment application by treating the day as UTC midnight. When the activity wash fell on
the same calendar day as the application, ordering was genuinely ambiguous, yet the evaluator
returned a definitive `counted` result and a false `not_due` programme status. This needs no new
human product rule: the canonical requirement is that uncertain facts must not produce a false
due status.

**RED** — `npx vitest run tests/domain/wash-count.test.ts tests/domain/treatment-programme.test.ts --reporter=verbose -t "day-precision wash on the exact application day"`:

- `wash-count`: expected `needs_input`, received `counted`.
- `treatment-programme`: expected `needs_input`, received `not_due`.
- Result: 2 failed, 149 skipped, exit 1.

**GREEN** — same two files without the name filter: 2 files passed, 151 tests passed, exit 0.

**Fix:** `washDayAmbiguousWithApplication` in `packages/domain/src/wash-count.ts` checks both the
application's offset-aware local day and its UTC day; a day-precision wash matching either yields
`needs_input` with the existing `date-precision-too-coarse` code. Unambiguous different-day washes keep their deterministic
ordering (existing test 18 unchanged).

**Independent review finding and correction.** An independent code reviewer returned
**NEEDS WORK** with one Important finding and two Minor findings. The Important finding was a
reachable fail-open: the first helper compared the application's source-offset day and UTC day,
but activity days use the domain calendar (`packages/domain/src/dates.ts:6`, Africa/Johannesburg).
An application at `2026-10-13T22:00:00+00:00` with a wash day of `2026-10-14` still returned a
definitive `not_due`. A RED test was added at both the counting and programme levels; both failed
as reported (`counted` and `not_due`). The helper now derives the application's day with the
domain's canonical `currentDateOnly` formatter, and an application after `asOf` skips the check
because no wash can be elapsed. A third RED test locked that edge (`needs_input` → `counted`, 0).
All three then passed: 2 files, 154 tests, exit 0. Per `executing-plans`, fixes are verified by
their failing tests and the green suite rather than a second review of the same diff.

**Relevant integration reruns after the final fix:**

| Command | Result |
| --- | --- |
| `npx vitest run` on 14 domain/mobile Cue Check, wash, treatment and Heat Coach files | 14 files passed, 608 tests passed, exit 0 |
| `npx vitest run tests/tooling/supabase-owner-isolation.test.ts tests/database/owner-isolation-scenarios.test.ts --reporter=dot` | 2 files passed, 66 tests passed, exit 0 |

## Reviews and full verification

- Independent correctness review: **NEEDS WORK** on first pass; the single Important finding was
  corrected with three RED→GREEN tests and the integration suites stayed green. No Critical finding.
- Independent **re-review of commit `46e7d14`** (focused on the Africa/Johannesburg day boundary
  and the asOf guard): **APPROVED**, no Critical or Important findings. The reviewer verified the
  SAST formatter's determinism and padding, showed analytically that the UTC-midnight convention
  and the domain-day semantics agree for all days except the one the helper flags, confirmed the
  asOf guard and application-selection ordering, and ran 154/154 targeted tests plus the 5262-test
  suite (48 skipped, exit 0) with clean typecheck and lint. Two non-blocking nits were recorded: a
  repeated `Date.parse` of the application instant, and a day-precision *application* on the same
  day as a day-precision wash, which is unreachable in the due-status path because applications
  selected there are exact and execution-confirmed.
- Minor findings: (a) the source-local-day comparison was over-broad for the module's UTC-midnight
  convention — resolved by replacing it with the domain-calendar day; the remaining same-domain-day
  cases are genuine ambiguity and correctly fail closed; (b) offset-semantics tests were missing —
  added for the UTC-boundary case, the domain-calendar case and the asOf-before-application case.
- Security/database review: NOT REQUIRED — the change is pure domain logic in `packages/domain/src/wash-count.ts`; it does not touch auth, RLS, RPC or persistence. The owner-isolation suites were rerun as a precaution and passed.
- `npm run verify` under Node `v24.22.2` with `VITEST_MAX_WORKERS=4` on the final tree:
  **PASS, exit code 0.** An earlier run started before the final edit was invalid because it
  captured the RED tests and was terminated by the harness timeout (exit 143); it is not counted.
  The clean run recorded `NODE-RUNTIME-PASS v24.22.2`, root and mobile typecheck and lint with zero
  warnings, 273 test files passed / 8 skipped (281 total) and 5262 tests passed / 48 skipped
  (5310 total), statements 91.21% (14888/16322), `check:expo` exit 0 (`Dependencies are up to
  date`), `audit:control-plane` METADATA-PASS with no findings, and `audit:dependencies`
  DEPENDENCY-POLICY-PASS (0 critical, 0 high, reviewed moderates only). Web export succeeded with
  6 web bundles and 3 files. Full log:
  `.superpowers/sdd/2026-11-26-r2-readiness-and-journey-proof/full-verify-final.txt`.
  A second full `npm run verify` after the re-review and investigations reconfirmed **exit 0** with
  the same counts (273/8 files, 5262/48 tests, statements 91.21%, METADATA-PASS,
  DEPENDENCY-POLICY-PASS); log `full-verify-round2.txt` in the same workspace.

## Requirement IDs covered by this work

TR-02, TR-03, TR-06 (wash counting and programme recomputation), J-03 treatment-programme due
status, and R2 review-focus item 3. The remaining J-02/J-03/J-04 work and all release gates stay on
HOLD as recorded in the Step 4 closeout and the candidate requirement ledger.
