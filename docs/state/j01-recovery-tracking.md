# J-01 recovery verification tracking

Candidate: `81ad71644048a249b9ba0f36913e68c3b178ed46` (tests-only on base `6ee93e3`), now on named branch `codex/j01-recovery-2026-12-21`.
Node: v24.22.3 (fnm installation) used for all verification.
Release HOLD: no push, merge, deploy, EAS dispatch, hosted change, or content publication. Local commit only if all gates pass.

Updated 2026-12-21 (consolidation session): workspace preservation inventory, verified command exits against preserved logs, evidence-level taxonomy, and corrected candidate references. Supersedes the earlier same-day draft of this log; the draft's substance is retained below with corrections marked.

## Workspace preservation inventory (2026-12-21)

| Item | State | Disposition |
|---|---|---|
| Desktop checkout `C:\Users\ABADO\Desktop\StrandCue` | detached HEAD at `81ad716` + uncommitted edit to this tracker | PRESERVED untouched (not reset, not overwritten). The uncommitted edit was carried into the integration worktree as the base for this corrected log; the Desktop original remains as-is. |
| Branch | `codex/j01-recovery-2026-12-21` created at `81ad716` | Named recovery-candidate branch. |
| Integration worktree | `.worktrees/j01-recovery-integration` (was detached at `81ad716`, clean) | Branch attached; this is the single integration worktree for the recovery candidate. |
| Stash@{0} (`d402f24`; untracked-files parent `d18f90e`; 2026-12-21 18:34, "session working state before reset to 6ee93e3") | 75 untracked files | PRESERVED, not dropped. 23 referenced documents restored into the worktree (below); product-review evidence/human reviews were already restored on the candidate lineage by `81c9b11` (blob-verified, no duplicates). |
| Stash@{1} (j03-wire-repair), stash@{2} (GitHub Desktop) | untouched | PRESERVED. |
| `.assistant/rules/common/context-management.md` | restored from stash into worktree, left UNTRACKED/UNCOMMITTED | Protected path (`.assistant/**`); restoration recorded for owner decision, not committed on this branch. |
| Superseded stash drafts `scripts/verify-android-candidate.ts`, `tests/tooling/verify-android-candidate.test.ts` | NOT restored | Old 2-argument/`certSha256=` contract superseded by the repaired tracked verifier (`374f9d0` lineage); the 2026-12-05 handoff records these drafts as not adopted. They remain preserved inside the stash. |
| Existing Supabase stacks (`supabase`, `codex-disposable`, `StrandCue_st1_sandbox`, `shelfv-verify`, `StrandCue_i65_sandbox`) and AVDs (`native-spike`, `st1-shelftools`, `strandcue-alpha-api34`, `strandcue-candidate-4b40d6b`, `strandcue-universal-api34-x86_64`) | running/present | PRESERVED — untouched by this run; J-01 backend is a fresh disposable stack with ephemeral ports and self-teardown (launcher pattern). |

Restored documents (23, blob-verified byte-identical to `d18f90e`): J-01 acceptance pack + results template, J-01 gates report (2026-12-14), J-01 migration reconciliation (2026-12-14), Android J-01 acceptance handoff (2026-12-05), five Android build/emulator verification receipts (2026-11-22…24), canonical drift inventory + two repository drift audits (2026-12-10), minimatch decision record (2026-12-12), product completion reassessment (2026-12-20), release-closure plan (2026-11-22), requirement ledger (2026-11-22), hosted migration reconciliation + schema drift (2026-11-24/25), canonical-to-current gap (2026-11-25), Garnier exact-version review packet (2026-11-16), `archive/AGENTS.alain-daily.md` (the file AGENTS.md history references).

## Evidence levels (used consistently across all J-01 records)

| Level | Meaning | Proves | Does NOT prove |
|---|---|---|---|
| L1 database | PGlite/Postgres RPC-level tests (`tests/database/j01-acceptance.test.ts`) | SQL/RLS/replay semantics on a disposable database | Real HTTP transport, app behaviour, account email delivery |
| L1c component | Mocked-backend React Native component tests (`tests/mobile/*`) | Component logic, UI state handling, announcements | Real transport, real database, device behaviour |
| L2 direct Edge handler | Source-level handler tests (`tests/edge/today-edge.test.ts`) | Today Edge handler logic incl. auth rejection, with candidate imports unchanged | Deployed/served function, real network stack |
| L3 live HTTP | Local disposable Supabase stack: real Kong/Auth/PostgREST + served Today Edge over authenticated Bearer HTTP (`tests/wire/*`, scenario driver) | Real transport, real auth, real RPC boundary, persisted receipts | Installed Android app UI, signed artifact, hosted backend |
| L4 installed Android app | Built app installed on emulator/device, driven through real UI | On-device process death/cold restart, UI recovery, screenshots | Signed-release artifact identity, hosted App Links, human content review |

Signed-device acceptance track (J-01 pack) remains the only track that closes signed-device rows; L1–L4 local results never silently close them.

## Gates

| # | Gate | Status | Evidence (verified) |
|---|---|---|---|
| 1 | Independent security and privacy review | DONE | Independent Code Reviewer subagent: PASS on all 7 items (RLS forced+enabled, UUID ownership both sides of UPDATE, no secrets/SECURITY DEFINER shortcuts, owner A/B isolation, recent_auth gates, data minimization, transactional mutation validation). Prior audit findings AU-001, AU-002, PR-001 resolved. Scope note: covered candidate source; the `81ad716` test files are verification-only and get their own independent review in this consolidation (Phase 4). |
| 2 | Backup cleanup: invalid retention → nonzero exit, no files deleted | DONE | `RETENTION_DAYS=abc` → exit 1 + 0 files deleted; `RETENTION_DAYS=-1` → exit 1 + 0 files deleted (cleanup validation runs before any find/rm) |
| 3 | Canonical governance reconciliation | DONE (corrected 2026-12-21) | `docs/verification/canonical-governance-reconciliation-2026-12-21.md`. Correction applied this session: G-06 dependency-HOLD assertion was stale (holds cleared by `885bc39`; `audit:dependencies` DEPENDENCY-POLICY-PASS at `81ad716`); gate-summary PENDING rows updated; candidate reference annotated. Original text preserved as history with dated correction. |
| 4 | Full-repo coverage on Node 24.22.3, `--maxWorkers=1` | DONE (worktree) | Integration worktree run finished 2026-12-21 19:58 local: `Test Files 300 passed | 10 skipped (310)`, `Tests 5770 passed | 68 skipped (5838)`, Statements 91.24% / Branches 85.08% / Functions 92.1% / Lines 94.08%, `COVERAGE_EXIT=0`. Log: `%TEMP%\opencode\worktree-coverage.log`. Identical totals on the Desktop checkout pre-commit at 19:36 (`%TEMP%\opencode\full-coverage-2.log`, `5770 passed | 0 failed` in Tests line). |
| 5 | Full eight-stage chain at `81ad716` | DONE 2026-12-22 with the `plist` override (Phase 4) | Correction: the preserved 14:31 chain log (`%TEMP%\strandcue-j01-mobile-lost-response-20261221\gate-results.txt`: runtime/typecheck/lint/control-plane/web-export/expo/dependencies exit 0, coverage exit 1 → coverage-retry exit 0) was executed in `.worktrees/j01-coverage` BEFORE candidate commit `81ad716` (19:38) exists — it is historical evidence for the pre-candidate tree, not proof for the candidate. Only the coverage stage has a post-commit integration-worktree log (gate 4). The complete chain is therefore re-run serially on Node 24.22.3 with explicit `--maxWorkers=1` in this consolidation, and the verified exits recorded here. |

Historical chain detail (preserved, pre-candidate tree): the 14:31 run's first coverage attempt exited 1 and the retry exited 0; both outcomes are preserved in that directory and are not erased by this correction.

## J-01 local synthetic proofs at `81ad716` (L1/L2; candidate source imports unchanged)

`tests/database/j01-acceptance.test.ts` — L1, 6 tests PASS (one pins a known defect):
- J01-05/06/12/13/15: resumes confirmed progress; replay with same operation id records once (exactly-once); Cue Check rejected while non-terminal; pause/resume across owner switch with original plan; completed-chain cross-owner refusal.
- J01-06/16: another owner cannot read or amend A's execution/check-in chain; A's state byte-identical, counts unchanged.
- J01-13c: cold restart restores same execution id and in-flight progress; resume + finish completes without duplicating steps (database-level analogue; L4 device proof tracked separately).
- J01-05c: a completed execution cannot be mutated; counts unchanged. This does not cover a second start of the same run.
- J01-05d: known defect, pinned by a test that asserts the current behaviour. The server accepts a second start of a completed run.
- J01-11c: unverified and anonymous sessions denied; the owner session then reads the intact execution. Token expiry is not modelled at L1.

`tests/edge/today-edge.test.ts` — L2, 5 tests PASS (handler source, authenticated Bearer boundary):
- rejects missing bearer token (401); rejects unverified token (401)
- persists ready run + returns receipt for authenticated owner (200)
- 409 and nothing persisted when the source revision changes during generation; content_pending when generation not ready

## J-01 proof property coverage (levels)

- Lost response after committed execution mutation → retry with original operation ID records once: L1 ✓ (replay-once); L3/L4 tracked in Phase 3 below.
- Interrupted execution resumes at correct step: L1 ✓ (J01-13c).
- Cold restart restores same execution ID and progress: L1 ✓ (J01-13c); L4 device proof tracked in Phase 3.
- Completed executions cannot be mutated: L1 ✓ (J01-05c). Completed runs cannot be restarted: ✗ (J01-05d, open defect).
- Cue Check submission survives response loss and reload: L1 ✓; L3/L4 tracked in Phase 3.
- Owner switching preserves execution and outcome isolation: L1 ✓ (J01-06/16); L3/L4 tracked in Phase 3.
- Offline, expired-session and reconnect behaviour: L3 ✓ (S4a, S4b); L4 offline and server-revoked session ✓, except that the app did not recover on reconnect until relaunch (J01-11 PARTIAL). L1 covers only unverified/anonymous denial.

## Phase 3 — actual J-01 recovery testing (disposable local backend + disposable emulator)

Disposable backend `j01rec261221` (fresh temp tree from the candidate at `81ad716`; 86/86 migrations verified from DB history; Kong :58321, DB :58322; existing stacks untouched; synthetic reviewed journey bundle overlaid ONLY in the disposable tree — candidate worktree imports unchanged).

### L3 live-HTTP results (verified 2026-12-21, Node v24.22.3)

Wire suite (`tests/wire/basic-wash-journey-wire.test.ts`, run from the candidate worktree against the disposable stack): **9/9 passed, exit 0**. Includes the app-to-server acceptance: Today Edge Function served from candidate source boots and answers over real authenticated HTTP — `200`, `status: ready`, persisted receipt (`bundleId: journey-basic-wash-bundle`, synthetic overlay), owner execution of the Edge-persisted run, one shared execution id across steps + Cue Check, and the owner's direct ready-run persistence refused (`executable-status-forbidden` / 42501). Log: `%TEMP%\opencode\j01-recovery\logs\wire-l3.log` (sanitized).

Scenario driver (`scripts/j01-recovery-l3-driver.mjs`, committed tooling; loopback proxy drops responses AFTER server commit): **10/10 scenarios PASS, exit 0**. Evidence: `%TEMP%\opencode\j01-recovery\evidence\l3-scenarios.json` (sanitized; proxy log included).

Rerun 2026-12-22: the independent review found S2, S3, S4a, S4b and S5 could pass with the property broken. Their assertions were tightened and all 10 scenarios passed again, exit 0. The table reflects that rerun.

| Scenario | Level | Outcome | Property proven |
|---|---|---|---|
| S0-today-edge-authenticated-http | L3 | PASS | Edge over real authenticated Bearer HTTP returns ready plan + receipt |
| S0b-owner-cannot-persist-ready-run | L3 | PASS | Owner client refused (executable-status-forbidden) |
| S1a-committed-mutation-lost-response | L3 | PASS | `start_protocol_execution` committed; HTTP response lost after commit (proxy destroyed socket post-commit) |
| S1b-retry-original-operation-id-exactly-once | L3 | PASS | Retry with IDENTICAL original command replays the original receipt; exactly one execution for the run |
| S1c-same-op-id-different-payload-refused | L3 | PASS | Same operation id with a different payload is refused (no silent overwrite, no duplicate) |
| S2-step-completion-lost-response-retry-exactly-once | L3 | PASS | Step completion lost after commit; identical retry → exactly one command event |
| S3-cue-check-lost-response-retry-no-duplicates | L3 | PASS | Cue Check lost after commit; identical retry → exactly one `cue_checks` row; routine completed |
| S4a-offline-reconnect-recovery | L3 | PASS | Offline: request fails; reconnect: execution, event and Cue Check rows unchanged |
| S4b-expired-session-denied-then-recover | L3 | PASS | Signed-but-expired JWT denied (`JWT expired`); re-sign-in recovers the intact execution + linked Cue Check. Fact recorded: GoTrue access tokens are stateless — a globally signed-out access token remains accepted until expiry (refresh is revoked); the denial criterion is the expired token, not the sign-out |
| S5-owner-switch-isolation | L3 | PASS | Owner B, using A's ids: no rows readable, read/write calls refused with 42501; A's rows unchanged; B has zero executions |

Driver findings recorded during construction (test-tooling facts, not app defects): supabase-js v2 surfaces transport failures as resolved `{ data: null, error: TypeError }` (cross-realm; `instanceof` unreliable — name/message matching used); exactly-once replay requires the identical payload (same operation id + same args); same-id-different-payload is correctly `operation-conflict`.

### L4 installed-app results (disposable emulator `j01rec-api34`)

Status: DONE 2026-12-22 (the build completed; a later session resumed the interrupted device journey). Evidence and method: `docs/verification/evidence/j01-recovery-2026-12-22/README.md`. Per-case levels: `docs/verification/j01-acceptance-results-local-2026-12-22.csv`.

Recovery behaviour passed on the installed app: committed-but-lost step and Cue Check responses retried with the original operation id and no duplicates; force-stop and cold restart kept the same execution id and completed steps; offline, reconnect, server-revoked session and owner switching exposed no other owner's records.

Open defect: J01-12 FAILS its wording criterion. The app says "Nothing was recorded yet" after a step the server did commit. Three further observations are listed in the evidence README. None was fixed here.

## Phase 4 — final verification

- [x] J-01 acceptance matrix updated with per-case evidence level (`docs/verification/j01-acceptance-results-local-2026-12-22.csv`).
- [x] Full eight-stage chain on Node 24.22.3, serial, `--maxWorkers=1`: first run 2026-12-22 did NOT pass (table below); rerun the same day with the `plist` override PASSED all eight (second table).

First run, without the override. Logs: `%TEMP%\opencode\j01-recovery\chain-2026-12-22\`.

| Stage | Exit | Note |
|---|---|---|
| runtime | 0 | |
| typecheck | 0 | |
| lint | 1, then 0 | Failed on the two recovery scripts (`Buffer` undefined, import order). Fixed; `lint-rerun.log` |
| coverage | 0 | 5771 passed, 68 skipped, 0 failed; 91.24 / 85.07 / 92.1 / 94.08 %. Ran before the import-only script fix |
| control-plane | 0 | |
| web-export | 0 | |
| expo | 0 | |
| dependencies | **1** | `DEPENDENCY-POLICY-HOLD`: root tree 12 high (`plist` < 5.0.1, GHSA-rwwr-mcmf-whxp, through Expo); eas-runner `RUNNER-REVIEW-ADVISORIES`. No dependency file changed since `81ad716`, so the advisory data changed |

Rerun with the override (`plist` 5.2.2, root and eas-runner trees; maintainer approved the refreshed runner review on 2026-12-22, recheck 2026-12-27, expiry 2027-01-03). Logs: `%TEMP%\opencode\j01-recovery\chain-2026-12-22-plist\`.

| Stage | Exit | Note |
|---|---|---|
| runtime, typecheck, lint | 0 | |
| coverage | 0 | 5771 passed, 68 skipped, 0 failed; 91.24 / 85.08 / 92.1 / 94.08 % |
| control-plane, web-export, expo | 0 | |
| dependencies | 0 | |

The L1–L4 recovery results above were recorded before the override, which changes only a build-time dependency. They were not repeated.
- [x] Independent review of the consolidation diff (separate reviewer, two passes). First pass: not OK to commit (vacuous 409 test, weak isolation and replay checks, overstated PASS marks, unproven second-start property). Fixed or downgraded. Second pass: OK to commit locally once the chain passes.
- [x] Local commit on `codex/j01-recovery-2026-12-21` after all gates passed on 2026-12-22. Not pushed or merged.

## Open / blocked (unchanged dispositions)

- Signed-device acceptance (J01-01…J01-22 signed track): requires signed APK, device, hosted backend, and the content gate (no Human A/B reviewed exact-version packet) — remains NOT RUN/BLOCKED for the signed track; local L1–L4 evidence never closes signed rows.
- Content gate D-01…D-05 (exact version confirmation, Human A/B review, rule publication) pending owner.
- Release HOLD stands: no push, merge, deploy, EAS dispatch, hosted change, or content publication.

## 2026-12-22: emulator defect fixes (`codex/j01-emulator-defects-2026-12-22`)

- Candidate `aa3ea380e8a77097ccf3fcbe23645be292db37b6` on base `d97fb75`. APK SHA-256 `a93e8dffe0d1ab028e2e516f5c5c8542174ba7c3a4d328c5a418f746fb9178ab` (local debug build with synthetic overlay).
- Eight-stage chain on Node 24.22.3 with `--maxWorkers=1`: all exit 0.
- [Evidence](../verification/evidence/j01-recovery-2026-12-22-defects/README.md) and [matrix](../verification/j01-acceptance-results-local-2026-12-22-defects.csv): 1 PASS, 16 PARTIAL, 5 NOT RUN (local mechanism track only).
- Not pushed or merged. Signed-device track NOT RUN. Release HOLD stands.
