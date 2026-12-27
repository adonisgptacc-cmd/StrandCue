# Step 5 J-03 treatment-programme journey evidence — 26 November 2026

**Release verdict: HOLD.** This is local, synthetic journey evidence. It does not replace a
reviewed and published exact treatment rule, hosted owner isolation, or signed-device acceptance.
No product review was resumed, no content published, and no push, merge, deploy or hosted change
occurred. The Garnier Banana HOLD edit and the untracked R2 plan were left untouched.

## Discovery and the selected gap

Codebase-graph tracing (`search_graph`/`trace_path`) followed confirmed execution steps through
`packages/domain/src/care-events.ts` (`deriveCareEvents`), `packages/domain/src/wash-count.ts`
(`countWashes`), `packages/domain/src/treatment-programme.ts` (`evaluateProgramme`), the owner-only
RPCs in `supabase/migrations/20261025120000_treatment_programmes.sql` (`enrol_programme`,
`change_programme`, `list_programmes`, `get_programme`), and the mobile boundaries
`apps/mobile/src/programme-state.ts` / `programme-copy.ts`.

Existing local coverage is strong but split: domain tests prove individual states and gates, and
`tests/mobile/programme-integration.test.tsx` proves the owner journey over a fake RPC server. The
smallest missing scenario was a **single diagnostic chain** from derived care events through wash
counting and due status to owner-facing copy, using one synthetic exact-version fixture set and
covering the required failure modes together. No SQL, RPC, auth or persistence code was changed, so
no security/database review was required; the existing programme suites were rerun as evidence.

## Test added

`tests/mobile/j03-treatment-programme-journey.test.ts` — 5 tests, all synthetic:

1. One confirmed application execution plus four separate confirmed wash executions derive one
   application and four wash events; counting yields 4 (two lathers in one wash stay one wash), and
   due status advances `not_due → eligible → due` with matching owner copy.
2. A paused enrolment without an approved resumption yields `needs_input`, no count,
   `interruption-without-resumption`, and the honest copy “paused or was interrupted without an
   approved way back”.
3. A backdated correction of a wash to before the application recomputes the count from 1 to 0
   while rule identity stays unchanged.
4. A day-precision activity wash on the exact application day yields `needs_input` with
   `date-precision-too-coarse`, not a false due status — exercising the fail-closed fix in
   `46e7d14` through the programme evaluator.
5. An unverified product or a draft rule yields `needs_input` with no count, no executable
   programme, and the blocked reasons `product-mismatch` / `reviewed-content-pending`.

**RED/GREEN honesty:** the first run had one failing test because the paused-enrolment fixture
omitted `state: 'paused'`, which the enrolment schema rejects. That was a test-fixture error, not a
production defect; the fixture was corrected and the run passed 5/5.

**Review finding and smallest fix:** independent review found one Important owner-facing copy gap.
`apps/mobile/src/programme-copy.ts` still described `date-precision-too-coarse` as “only known to a
month or a year”, while the `46e7d14` fail-closed fix also emits that code for a day-precision wash
on the exact application day. The copy now reads “only known to a calendar day, month or year”, and
the journey test asserts both the evaluator-side missing code and the corrected copy. This is copy
only; no domain, SQL, RPC, auth or persistence logic changed, so no security/database review was
required.

Commands (Node v24.22.2):
- `npx vitest run tests/mobile/j03-treatment-programme-journey.test.ts --reporter=verbose` →
  1 file passed, 5 tests passed, exit 0.
- `npx vitest run tests/domain/care-events.test.ts tests/domain/wash-count.test.ts
  tests/domain/treatment-programme.test.ts tests/mobile/programme-integration.test.tsx
  tests/mobile/programme-journey.test.tsx tests/mobile/programme-state.test.ts
  tests/mobile/j03-treatment-programme-journey.test.ts --reporter=dot` →
  7 files passed, 253 tests passed, exit 0.

## Reviews and full verification

- Independent review: **NEEDS WORK** on first pass — one Important copy gap, fixed as recorded
  above, plus minors: the evaluator-side missing-code assertion was added; the view-boundary claim
  is scoped to evaluator refusal plus the pure blocked-reason/copy mapper rather than a rendered UI
  refusal (the UI gate is covered by `programme-state.test.ts` and `programme-actions.test.tsx`);
  and the reviewer could not independently reproduce the Node-24 receipt because the worktree PATH
  defaults to Node 25.1.0, though counts matched exactly.
- `npm run verify` under Node v24.22.2 with `VITEST_MAX_WORKERS=4` on the exact final tree:
  **PASS, exit code 0** — 276 test files passed / 8 skipped (284 total), 5273 tests passed /
  48 skipped (5321 total), statements 91.21% (14888/16322), `check:expo` pass, control-plane
  METADATA-PASS, dependency DEPENDENCY-POLICY-PASS, web export success. Log:
  `.superpowers/sdd/2026-11-26-r2-readiness-and-journey-proof/full-verify-j03-exact.txt`.
  An earlier run failed on a wrong `ProtocolDecision` import path in the new test, which was
  corrected; that run is not counted.

## Remaining J-03 gaps

A reviewed and published exact treatment rule does not exist, so production programmes stay
blocked. Hosted owner isolation, real two-session PostgreSQL concurrency evidence, a signed
Android build and device accessibility evidence remain open gates. No personal-outcome ranking or
treatment efficacy claim is made. J-03 acceptance and beta remain on HOLD.
