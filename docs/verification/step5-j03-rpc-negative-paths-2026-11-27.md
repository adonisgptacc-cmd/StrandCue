# Step 5 J-03 RPC negative-path evidence — 27 November 2026

**Release verdict: HOLD.** Local, disposable-database proof only. It does not replace hosted owner
isolation, reviewed treatment content or signed-device accessibility acceptance. No product review
was resumed, no content published, and no push, merge, deploy or hosted mutation occurred. The
Garnier Banana HOLD edit and the untracked R2 plan were left untouched.

## Discovery

The codebase knowledge graph traced the RPC wrappers and cores in
`supabase/migrations/20261025120000_treatment_programmes.sql` (`enrol_programme`,
`change_programme`, `get_programme`, `programme_require_owner`, `programme_head_guard`,
`programme_error_for`), the exact-version/reviewed-rule checks, the owner-scoped joins, and the
mobile boundary `apps/mobile/src/programme-errors.ts` / `programme-state.ts`.

Existing `tests/database/treatment-programmes.test.ts` already covers all five required negative
cases individually (missing/draft rule at lines 265–280, unverified product at 449–456, stale
revision at 824–830, foreign owner at 867–878, corrected/backdated snapshot at 593–618) and passes
68/68. The missing piece was a **consolidated diagnostic proof** that ties each RPC refusal to the
resulting persisted/read state and to the exact owner-safe copy the mobile boundary would show.

## Test added

`tests/database/j03-rpc-negative-paths.test.ts` — 5 tests, all passing against an in-memory PGlite
database with synthetic fixtures:

1. **Unverified product:** enrolment is accepted but the read returns `needs_input` /
   `product-unverified`, no count, no completed snapshot, and the mobile blocked reason
   `product-mismatch`. No falsely due state or executable instruction is persisted.
2. **Missing/draft rule:** both refuse enrolment with `rule-content-pending`, no row, event or
   receipt is created, and `mapServerMessage`/`toProgrammeFailure` yield precise, identifier-free
   owner copy.
3. **Foreign owner:** owner B (active account) gets `programme-not-found` on read and change; the
   error carries no enrolment id; owner A's row keeps its revision, no pause and a correct
   `not_due` evaluation.
4. **Stale revision:** a change with `expectedRevision: 0` is refused with `revision-conflict`,
   maps to retry-safe copy, and leaves the row unchanged.
5. **Corrected/backdated event:** two confirmed washes produce `count: 2` / `eligible`; backdating
   the trusted execution instants to before the application recomputes `count: 0` / `not_due`
   without changing the revision or producing a missing fact.

**RED/GREEN honesty:** three intermediate REDs were all test-fixture or expectation errors, not
production defects: owner B's account was not active; deleting `execution_step_care` rows left
confirmed steps unclassified and the evaluator correctly failed closed with
`invalid-or-unsupported-event-facts` (the test now backdates the trusted execution timestamp
instead); and the foreign-owner expectation wrongly assumed count 0 where one application and no
wash correctly yields count 1 / `not_due`. No production SQL, RPC, auth or persistence code was
changed, so no production fix was needed.

## Disposable database and cleanup

`tests/database/harness.ts` creates a fresh in-memory `PGlite` instance per test file and applies
the repository migrations to it; no hosted project, credential, network service or real data is
used. This file clears owner rows after each test (`profiles`, `consent_records`) and calls
`db.close()` in `afterAll`. Synthetic identities only (`USER_A`, `USER_B`, fixture catalogue ids,
fixture rule artifact). Privileged fixture writes are confined to that in-memory instance.

## Results

- `npx vitest run tests/database/j03-rpc-negative-paths.test.ts --reporter=dot` → 1 file passed,
  5 tests passed, exit 0.
- `npx vitest run tests/database/treatment-programmes.test.ts
  tests/database/j03-rpc-negative-paths.test.ts tests/mobile/programme-errors.test.ts
  tests/mobile/programme-api.test.ts --reporter=dot` → 4 files passed, 106 tests passed, exit 0.
- `npm run verify` under Node v24.22.2 with `VITEST_MAX_WORKERS=4` on the final tree:
  **PASS, exit code 0** — 277 test files passed / 8 skipped (285 total), 5278 tests passed /
  48 skipped (5326 total), statements 91.21% (14888/16322), `check:expo` pass, control-plane
  METADATA-PASS, dependency DEPENDENCY-POLICY-PASS, web export success. Log:
  `.superpowers/sdd/2026-11-26-r2-readiness-and-journey-proof/full-verify-j03-rpc.txt`.

## Reviews

- Independent database/security review: **APPROVED**, no Critical or Important findings. The
  reviewer independently reproduced 5/5, confirmed `asUser` sets JWT claims and that owner B is
  active before the negative calls (so `programme-not-found` cannot be confused with
  `account-not-active`), confirmed no hosted/network/production target and proper in-memory cleanup,
  and confirmed no persistence column stores a count or due status. Minors recorded: the copy guard
  is static rather than an end-to-end hostile-input probe; the privileged backdating is a trusted
  fixture confined to the disposable DB; and fail-closed for an unverified product is
  evaluation-time, so a later verification event could make a stored enrolment evaluable without new
  reviewed content.
- Independent correctness review: **APPROVED**, no Critical or Important findings. The reviewer
  traced each assertion to the SQL core and confirmed it would fail if the relevant guard regressed,
  reproduced 5/5 and 106/106, and confirmed the disposable-database and RED explanations are honest.
  Minors recorded: SQL emits `product-unverified` but the mobile boundary does not recognise it and
  degrades to neutral `unknown` copy (acceptable fail-closed behaviour, optional exact-copy follow-up);
  this file proves backdating while the existing suite proves corrected completed snapshots; and an
  explicit voided/corrected active-programme recompute case is an optional next task.

## Remaining gaps

Hosted two-owner isolation, a reviewed and published exact treatment rule, real two-session
PostgreSQL concurrency evidence, and signed-device accessibility remain open gates. Local RPC proof
does not substitute for any of them. J-03 and beta acceptance stay on HOLD.
