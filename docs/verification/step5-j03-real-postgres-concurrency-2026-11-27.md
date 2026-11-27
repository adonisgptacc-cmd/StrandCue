# Step 5 J-03 real two-session PostgreSQL concurrency evidence — 27 November 2026

**Release verdict: HOLD.** Local concurrency proof only. It does not replace hosted owner isolation,
reviewed treatment content or signed-device accessibility acceptance. No product review was resumed,
no content published, and no push, merge, deploy or hosted mutation occurred. The Garnier Banana
HOLD edit and the untracked R2 plan were left untouched.

## Discovery and the selected gap

The codebase knowledge graph located `tests/database/treatment-programme-concurrency.pg.test.ts`
(`twoSessions`, `observeBlocking`) and the SQL guards in
`supabase/migrations/20261025120000_treatment_programmes.sql` (`programme_head_guard`,
`change_programme`, `programme_error_for`). The existing opt-in suite already proved lost-response
idempotent replay, operation-conflict, duplicate-active, same-revision loser errors, abandon-vs-pause
and quota races, with each case asserting the second session really waited on a `Lock/advisory` from
a distinct backend pid. The missing case was a **cross-owner attempt in two live sessions**; PGlite
cannot supply real concurrency, so this proof uses a disposable local PostgreSQL cluster.

## Disposable environment

- PostgreSQL 18.6 created with `initdb` into a temporary directory under
  `C:\Users\ABADO\AppData\Local\Temp\opencode\`, listening only on numeric loopback `127.0.0.1:55433`.
- Bootstrapped with Supabase-style roles (`anon`, `authenticated`, `service_role`), an `auth` schema,
  `auth.users` and `auth.uid()`, mirroring the repository's test conventions.
- All 86 migrations in `supabase/migrations` applied in name order: **0 failures**;
  `public.enrol_programme(uuid,uuid,uuid,text,text,jsonb,text)` confirmed present.
- The opt-in suite accepts only numeric loopback DSNs without URL options
  (`tests/helpers/local-postgres-target.ts`). No hosted project, credential, network service or
  production data was used.

## Test run

`$env:STRANDCUE_PG_DSN = postgres://postgres@127.0.0.1:55433/postgres`
`npx vitest run tests/database/treatment-programme-concurrency.pg.test.ts --reporter=dot`
→ **1 file passed, 8 tests passed, exit 0** on portable Node v24.22.2.

Observed in the output: `LOCAL-PG-PROGRAMME-BLOCKING pid=… blocker=… Lock/advisory` for each
contended case, proving the losing session genuinely waited on the serialising lock rather than
running sequentially. `LOCAL-PG-PROGRAMME-CLEANUP-PASS` confirmed all four synthetic owners and
their programme rows, events and private receipts were deleted.

Broader focused run with the same DSN:
`npx vitest run tests/database/treatment-programme-concurrency.pg.test.ts
tests/database/j03-rpc-negative-paths.test.ts tests/database/treatment-programmes.test.ts
--reporter=dot` → **3 files passed, 81 tests passed, exit 0**.

## Test added

`tests/database/treatment-programme-concurrency.pg.test.ts` gained one cross-owner case: a second
live backend session is re-authenticated as a different, fully active owner before reading or
changing owner A's programme. The test asserts distinct backend pids, `programme-not-found` on both
calls, no enrolment id in the error, and a fresh read showing owner A's row unchanged (revision 1,
status active, one event). A fourth synthetic owner was added to setup and cleanup cleanup; the test
uses the dedicated no-active-programme owner in a `try/finally` so the five-active quota cannot mask
the owner-boundary assertion.

**RED/GREEN honesty:** one intermediate RED was `quota-exceeded` because owner A already had active
programmes from earlier cases; the test fixture was changed to use the dedicated owner with no
active rows. No production defect appeared and no production SQL/RPC/auth/persistence code changed.

## Reviews and full verification

- Independent correctness review: **APPROVED**, no Critical or Important findings. The reviewer
  independently re-ran 8/8 against the live disposable cluster with advisory-blocking evidence and
  CLEANUP-PASS, traced `request_uid()` → `programme_require_owner()` → the owner-bound RPC cores,
  and confirmed the RED explanation. Minors were applied: the suite header now scopes the blocking
  claim to contended cases, the cross-owner test asserts `request_uid()` on both sessions, and the
  idempotent-replay case now reads the stored operation receipt row directly.
- Independent database/security review: **APPROVED**, no Critical or Important findings. The
  reviewer confirmed the re-auth is genuine (both JWT claim locations set, active account), that
  `programme-not-found` is distinguishable from `account-not-active`, that autocommit statements
  cannot hide a committed write, and that all four synthetic owners are deleted with a zero-residual
  check. Applied its minor: the change-path error also asserts the enrolment id is absent. Residuals
  recorded: RLS direct-table access is not exercised by this suite, and the loopback guard proves
  loopback rather than disposability (pre-existing, unchanged).
- `npm run verify` under Node v24.22.2 with `VITEST_MAX_WORKERS=4` and `STRANDCUE_PG_DSN` unset
  (so the opt-in concurrency suite is correctly skipped): **PASS, exit code 0** — 277 test files
  passed / 8 skipped (285 total), 5278 tests passed / 49 skipped (5327 total), statements 91.21%,
  control-plane METADATA-PASS, dependency DEPENDENCY-POLICY-PASS, Expo check and web export success.
  Log: `.superpowers/sdd/2026-11-26-r2-readiness-and-journey-proof/full-verify-real-pg.txt`.

## Cleanup of the disposable instance

After the recorded runs both `postgres` server processes were stopped and both temporary data
directories recursively removed. Final verification: `REMAINING_DIRS=0` and `POSTGRES_PROCS=0`.
The suite itself logged `LOCAL-PG-PROGRAMME-CLEANUP-PASS` (all four synthetic owners and their
programme rows, events and private receipts deleted).

## Remaining gaps

Hosted two-owner isolation, a reviewed and published exact treatment rule, signed-device
accessibility, and wire-level concurrency on the hosted backend remain open gates. Local two-session
proof does not substitute for any of them. J-03 and beta acceptance stay on HOLD.

