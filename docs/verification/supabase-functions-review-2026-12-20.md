# Supabase functions claim review — 20 December 2026

Scope: substantive renewal of `supabase-functions` in `.assistant/tooling/external-claims.json` on `codex/j01-coverage-gaps`, base `65da7b9` plus the preserved corrected J-01 coverage patch. User explicitly requested resolving this stale review and rerunning full verification. Release remains HOLD.

## Source review

Read live official documentation on 20 December 2026, with Context7 corroboration from the official Supabase documentation repository:

- [Database functions: security and privileges](https://supabase.com/docs/guides/database/functions#secure-a-database-function), page marked updated 18 November 2026.
- [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security), page marked updated 16 December 2026.

The guidance continues to require deliberate execution grants and ownership checks. Invoker execution is the default; definers need a constrained search path. Permission to invoke does not establish row ownership, and a privileged function owner can bypass RLS. The docs distinguish revoking existing grants from configuring defaults for future functions. A schema-only default revocation does not cancel a global default grant. None of these requirements is replaced by simply restricting RPC access to signed-in users.

The renewed claim describes these requirements and representative local evidence. It does not certify every deployed function, future migration, or hosted grant. Future-function defaults and hosted role/ACL parity are separate verification obligations.

## Local source and behavioral comparison

Inspected existing migrations and tests without changing SQL or runtime behavior. Public protocol RPC wrappers use invoker execution; private mutation routines have fixed search paths and deliberate grants. Explicit role restrictions are not treated as sufficient proof of owner isolation.

| Evidence source | Boundary checked |
| --- | --- |
| `tests/database/hardening.test.ts` | All replayed application tables force RLS; application routines pin search paths; anon cannot execute/read; consumers have no direct table mutation grants; mutator has no login/superuser/bypass/table ownership or consumer membership |
| `tests/database/trusted-server-run.test.ts` | Consumer/anon cannot use trusted writer; owner-scoped revisions and source-change refusal; trusted run validation and explicit privileged writer boundary |
| `tests/database/j01-acceptance.test.ts` | Ordinary B role cannot read/start/amend A's execution/check-in chain; A's rows/history/counts unchanged; replay and resume retain server state |
| `tests/tooling/control-plane.test.ts` | Stale and malformed claims are still rejected; metadata audit is not installation or runtime certification |

Privileged setup/count inspection in local synthetic tests is distinguished from the ordinary owner-role attacks. The J-01 execution lookup uses the public `execution_id`, not internal `id`; the corrected positive A-row checks remain in place.

## Verification and renewal decision

Baseline `npm run audit:control-plane`: exit 1, exactly `CLAIM-STALE: Review required: supabase-functions`.

Focused review suites on Node v24.22.3: 4 files / 28 tests, exit 0, 58.52 seconds. Command: `node node_modules/vitest/vitest.mjs run tests/tooling/control-plane.test.ts tests/database/hardening.test.ts tests/database/trusted-server-run.test.ts tests/database/j01-acceptance.test.ts --maxWorkers=1`.

Reviewer: Codex maintainer agent for the source review; a separate fresh-context agent security/governance review approved the protected metadata patch with no material findings. The review confirmed substantive evidence, 30-day expiry, unchanged Expo entry, retained audit enforcement, scoped recovery and explicit limits. Neither agent signs as a human product-content reviewer.

Renewal decision: keep this claim enabled and narrowly scoped; set `checked_at` to `2026-12-20`, next `review_after` to `2027-01-19` (30 days). Link this receipt in the claim text. Preserve the Expo claim and all its evidence byte-for-byte. Do not alter audit logic, test clocks, policy failures, migration grants, dependencies or hosted resources to remove the HOLD.

Post-renewal `npm run audit:control-plane`: exit 0, `METADATA-PASS`, no findings; the unrelated Expo object matches its baseline. Fresh independent review: approved as above. The full gate completed as recorded below. A metadata PASS or local full-gate PASS cannot close the real product-content, hosted or signed-device acceptance gates.

### Full corrected-branch verification

Command: `npm run verify`, Node v24.22.3, `VITEST_MAX_WORKERS=1`. Actual final exit: **1**, at dependency policy. All preceding stages passed.

| Stage | Measured outcome |
| --- | --- |
| Runtime | PASS, Node v24.22.3 |
| Typecheck | PASS, domain and mobile |
| Lint | PASS, zero warnings |
| Full tests | 298 files passed / 10 skipped; 5,754 tests passed / 68 skipped; no failures; 1,669.20 seconds |
| Coverage | All configured thresholds passed; statements 91.24%, branches 85.08%, functions 92.10%, lines 94.07% |
| Control-plane audit | METADATA-PASS, no findings |
| Web export | PASS, `Exported: dist` |
| Expo compatibility | PASS, dependencies up to date |
| Dependency policy | HOLD, 5 findings across root and two runner trees |

Dependency-policy output: root has 3 findings (`ADVISORY-UNEXCEPTED`, `ADVISORY-SEVERITY`), summary 1 critical / 0 high / 1 moderate. EAS runner has 1 `RUNNER-REVIEW-DATE` finding, with 18 moderate / 8 reviewed advisories. Mutation runner has 1 `RUNNER-REVIEW-DATE` finding, summary 1 critical / 0 high / 1 moderate. Both runner reviews have `recheckOn: 2026-12-18`, `expiresOn: 2026-12-25`. The account-deletion standalone tree passed. These are distinct from the resolved Supabase claim. Exact advisory diagnosis is recorded below before final handoff.

The 68 skips remain skips: this command is not hosted API, production migration, signed-device or real product-content acceptance. Source/test/metadata hashes below were rechecked unchanged after the full run. No further source or policy inputs were modified by this task after verification.

### Verification input identity

Base `65da7b9e7addc6305be4db951efea0f338ade662`, uncommitted patch. SHA-256 of the changed verification inputs at run start:

| Path | SHA-256 |
| --- | --- |
| `tests/database/j01-acceptance.test.ts` | `de508561d718596b961fd9397e120fef2f6bd797974955b4676714a4fe6aae48` |
| `tests/mobile/basic-wash-journey.test.tsx` | `cd260ee677a0ef6431f0c686757c60bc33ef41d43a3cd368e0196fd26b5d15e0` |
| `.assistant/tooling/external-claims.json` | `621eb01ce3f47fff9e7c877dc04918ce82477446d470586f1b436af4cb041384` |

These are source/test identities, not APK or signing evidence. The gate log is `%TEMP%/strandcue-j01-full-verify-after-supabase-review.log`.

## Full verify run outcome (recorded 2026-12-20, follow-up session)

The full `npm run verify` started above completed on 2026-12-20 (log `%TEMP%/strandcue-j01-full-verify-after-supabase-review.log`, preserved; start 22:15:47, last write 22:49:06, no duplicate run started). Stage results, in chain order:

- `check:runtime`: NODE-RUNTIME-PASS v24.22.3.
- `typecheck` (domain + mobile): exit 0.
- `lint` (`--max-warnings=0`): exit 0.
- `test:coverage`: exit 0. Test Files 298 passed | 10 skipped (308); Tests 5754 passed | 68 skipped (5822); 0 failed; Duration 1669.20s. Coverage (v8, All files): 91.24% Stmts / 85.08% Branch / 92.1% Funcs / 94.07% Lines; configured thresholds passed (the chain continued). The earlier failed run's single test (internal `protocol_executions.id` vs public `execution_id`) is now part of the 5754 passes; the corrected tree's focused 212/212 rerun above stands.
- `audit:control-plane`: exit 0, `METADATA-PASS`, `"findings": []` — the renewed `supabase-functions` claim was exercised inside this run.
- `export:web`: `Exported: dist` (web bundle 126902ms, 1244 modules).
- `check:expo`: `expo install --check` — "Dependencies are up to date", exit 0.
- `audit:dependencies`: `DEPENDENCY-POLICY-HOLD`, 5 findings — root HOLD(3) (`ADVISORY-SEVERITY` for the critical Vite GHSA-p4f5-76q4-ffq7 plus `ADVISORY-UNEXCEPTED` for the moderate semver GHSA-rfgr-cjwv-66j6), account-deletion PASS, eas-runner HOLD(1) and mutation-runner HOLD(1) (`RUNNER-REVIEW-DATE`, both recheck windows expired 2026-12-18). These are the dependency holds repaired in the integration slice recorded in `docs/verification/2026-12-20-j01-integration-baseline.md`.

The chain's actual exit code was 1: the policy CLI deterministically sets `process.exitCode = 1` on `DEPENDENCY-POLICY-HOLD` (`scripts/audit-dependencies-cli.ts`), and the run process has exited with the log preserved above as evidence.

Input identity confirmed after the fact: the SHA-256 values of `tests/database/j01-acceptance.test.ts`, `tests/mobile/basic-wash-journey.test.tsx` and `.assistant/tooling/external-claims.json` computed in the follow-up session match the run-start table above exactly, so this run used the corrected J-01 tests and the refreshed Supabase claim.

Subsequent-change note: `.assistant/tooling/external-claims.json` was modified after this run by the Expo advisory-claim evidence refresh recorded in `docs/verification/2026-12-20-j01-integration-baseline.md` (only the `expo-compatible-sdk` evidence `lockSha256` was rebound to the dependency-patched lockfile; the `supabase-functions` object is byte-identical to the one this run verified). The run-start hash `621eb01ce3f47fff9e7c877dc04918ce82477446d470586f1b436af4cb041384` remains the correct identity of the claims file this run exercised; the current file hashes to `9cc20a03a238a40ed951d57636b01c0f1e1116752fdfbfefa1848d2d45e90ba7`, and the refreshed state is verified by the post-refresh control-plane METADATA-PASS and by the final verification chain's control-plane stage.

Worker-note correction: this run and the earlier failed run were launched with `VITEST_MAX_WORKERS=1`, which vitest 5.0.5 does not read (verified in this repository: no `VITEST_MAX_WORKERS` string in `node_modules/vitest/dist`; the failed run's log reports 308 spawned workers). The recorded totals are therefore the default-worker-isolation result for the corrected tree. The follow-up final gate in the integration receipt uses the explicit `--maxWorkers=1` CLI flag as required.

## Recovery

Revert only the `supabase-functions` object to its original claim and `checked_at: 2026-11-16` / `review_after: 2026-12-16`, remove this task's new receipt/audit note, and remove only the new state-log entry. Preserve the J-01 coverage tests, existing state and Expo entry. No database or production rollback is involved.
