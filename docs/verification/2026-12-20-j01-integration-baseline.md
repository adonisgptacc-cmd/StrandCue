# J-01 integration baseline receipt — 20 December 2026

Disposition: LOCAL VERIFICATION BASELINE; signed-device acceptance NOT RUN; release HOLD.

## Source and scope

Worktree `C:/Users/ABADO/Desktop/StrandCue/.worktrees/j01-coverage`, branch `codex/j01-coverage-gaps`, base `65da7b9e7addc6305be4db951efea0f338ade662`. This receipt records the integration-baseline slice requested by the owner on 2026-12-20: finish the active verification run, clear the four-tree dependency-policy holds, consolidate the J-01 candidate, and re-verify. It is not a frozen build identity and closes no release gate. Work spanned 2026-12-20 into 2026-12-21 00:00 (+02:00); the final chain stage finished at 2026-12-21 00:00:28.

The candidate retains the required lineage commits, verified as ancestors of HEAD: `451e5ec` (Shelf/Tools editor integration), `dbdfd75` (rewrite-free Today Edge imports), `374f9d0` (Android verifier ABI fail-closed repair), plus its handoff `65da7b9`.

The dirty patch under consolidation was reviewed before integration:

- `tests/mobile/basic-wash-journey.test.tsx` (modified): the continuous journey now confirms both actual steps, performs an explicit terminal `complete` transition, asserts `status === 'completed'` before the Cue Check, and projects both confirmed steps into the Cue Check receipt fixture.
- `tests/database/j01-acceptance.test.ts` (new): migrated PGlite composition suite for step/Cue Check replay (identical operation/payload/timestamp, unchanged counts), non-terminal Cue Check rejection, pause/resume across owner switch with original-plan preservation, completed-chain cross-owner read/amend refusal with byte-identical owner-A state and unchanged counts, and omitted-vs-explicit-unknown observation distinction. Lookups use the public `execution_id`, per the corrected identity columns.
- `.assistant/tooling/external-claims.json` (modified): the `supabase-functions` claim renewal (checked 2026-12-20, review 2027-01-19) reviewed as substantive and narrowly scoped; the Expo claim evidence refreshed in this slice (below).
- No runtime, schema, migration, publication, verifier or policy-source changes. The dependency exception registry remains empty; no exception was added and no enforcement was weakened.

## Active verification run (finished, not duplicated)

The full `npm run verify` started by the prior session completed during this slice. Gate log preserved at `%TEMP%/strandcue-j01-full-verify-after-supabase-review.log` (start 22:15:47, last write 22:49:06, 2026-12-20); the earlier failed run's log remains at `%TEMP%/strandcue-j01-coverage-verify.log` (start 21:28:21). No duplicate run was started.

| Stage | Result |
| --- | --- |
| `check:runtime` | NODE-RUNTIME-PASS v24.22.3 |
| `typecheck` (domain + mobile) | exit 0 |
| `lint` (`--max-warnings=0`) | exit 0 |
| `test:coverage` | exit 0 — Test Files 298 passed \| 10 skipped (308); Tests 5754 passed \| 68 skipped (5822); 0 failed; 1669.20s; coverage All files 91.24% Stmts / 85.08% Branch / 92.1% Funcs / 94.07% Lines; thresholds passed |
| `audit:control-plane` | exit 0, METADATA-PASS, findings [] (renewed Supabase claim exercised in-run) |
| `export:web` | `Exported: dist` (web bundle 126902ms, 1244 modules) |
| `check:expo` | `expo install --check` — Dependencies are up to date, exit 0 |
| `audit:dependencies` | DEPENDENCY-POLICY-HOLD, exit 1 — 5 findings: root HOLD(3) (`ADVISORY-SEVERITY` Vite critical GHSA-p4f5-76q4-ffq7, `ADVISORY-UNEXCEPTED` semver moderate GHSA-rfgr-cjwv-66j6), account-deletion PASS, eas-runner HOLD(1) and mutation-runner HOLD(1) (`RUNNER-REVIEW-DATE`, recheck windows expired 2026-12-18) |

Actual chain exit code: 1, deterministically from the final policy stage (`scripts/audit-dependencies-cli.ts` sets `process.exitCode = 1` on HOLD); the run process has exited and the preserved log is the evidence.

Input identity confirmed after the fact: SHA-256 of `tests/database/j01-acceptance.test.ts` (`de508561d718596b961fd9397e120fef2f6bd797974955b4676714a4fe6aae48`), `tests/mobile/basic-wash-journey.test.tsx` (`cd260ee677a0ef6431f0c686757c60bc33ef41d43a3cd368e0196fd26b5d15e0`) and `.assistant/tooling/external-claims.json` (`621eb01ce3f47fff9e7c877dc04918ce82477446d470586f1b436af4cb041384`) match the run-start table in the Supabase review receipt — the run used the corrected J-01 tests and the refreshed claim. The earlier failed run's single failure (internal `protocol_executions.id` vs public `execution_id`) is corrected in this patch and now passes within the 5754.

Worker honesty note: both inherited runs were launched with `VITEST_MAX_WORKERS=1`, which vitest 5.0.5 does not read (verified in this repository; the failed run's log reports 308 spawned workers). The recorded totals are the default-worker-isolation result for the corrected tree. The final gate below uses the explicit `--maxWorkers=1` CLI flag as required.

Subsequent-change reconciliation: `.assistant/tooling/external-claims.json` was modified after that run by the Expo claim evidence refresh in this slice (only the `expo-compatible-sdk` evidence `lockSha256` was rebound to the patched lockfile; the `supabase-functions` object is byte-identical to the one the run verified). The run-start claims-file hash therefore no longer equals the current file hash (`9cc20a03a238a40ed951d57636b01c0f1e1116752fdfbfefa1848d2d45e90ba7`); the Supabase receipt carries the matching note, and the final chain's control-plane stage verified the refreshed file.

## Dependency remediation (four npm trees, Node 24.22.3 / npm 11.19.1)

Fresh live advisories at inspection (raw `npm audit --include=dev --json` per tree):

- Root: Vite 8.3.5 critical GHSA-p4f5-76q4-ffq7 (1 node, via vitest 5.0.5 `^6.4.0 || ^7.0.0 || ^8.0.0`); semver moderate GHSA-rfgr-cjwv-66j6 (8×6.3.1 + 1×7.8.5); minimatch low GHSA-3924-r96c-gp9w (1 node, pre-existing documented residual).
- workers/account-deletion: 0 vulnerabilities (semver already 7.8.6). PASS; untouched.
- tools/eas-runner: no Vite; semver 8 vulnerable nodes (2×6.3.1 babel, 4×7.8.5, eas-cli exact pin 7.5.4, @expo/eas-json exact pin 7.5.2; one 7.8.6 already clean); 18 moderate + 1 low total including residuals glob×3, minimatch×2, uuid, ts-deepmerge, diff(low). No critical.
- tools/mutation-runner: Vite 8.3.5 critical (same GHSA) + semver 7.8.5 moderate (same GHSA, via @stryker-mutator/*).

Advisory fixes (all within existing major-version lines; patched versions confirmed present on the registry before use):

| Tree | Change | Resolved before → after |
| --- | --- | --- |
| root | overrides `vite: 8.3.7`, `semver@^6.3.1: 6.3.2`, `semver@^7.0.0: 7.8.6` | vite 8.3.5 → 8.3.7; semver 6.3.1×8 → 6.3.2, 7.8.5 → 7.8.6 |
| mutation-runner | overrides `vite: 8.3.7`, `semver: 7.8.6` (single semver major line in this tree) | vite 8.3.5 → 8.3.7; semver 7.8.5 → 7.8.6 |
| eas-runner | overrides `semver@^6.0.0: 6.3.2`, `semver@^7.0.0: 7.8.6` (range keys also cover the eas-cli/eas-json exact pins) | semver 6.3.1×2 → 6.3.2; 7.5.4/7.5.2/7.8.5×4 → 7.8.6 (nested copies deduped) |
| account-deletion | none | unchanged |

Existing overrides preserved everywhere: root `@expo/fingerprint > minimatch 11.0.12`, `cross-spawn 7.1.1`, `ws 8.23.1`, `terser 5.51.4`; EAS minimatch/nanoid/tar/ajv/yaml/joi/node-forge set; mutation `@stryker-mutator/core > minimatch 11.0.10`, `cross-spawn`, `qs@6.15.1`.

Lockfile churn control: every lock edit was first validated on scratch copies with `npm update <pkgs> --package-lock-only` and compared entry-by-entry before touching the real trees; the real locks' parsed content matches the validated expectations exactly. Root diff vs base: 28 changed + 4 added entries, all within the vite/semver/rolldown/emnapi family (the Vite fix chain requires Rolldown ≥1.2.17; rolldown 1.2.16 → 1.2.19 and the new `@rolldown/binding-wasm32-wasi` optional binding with nested `@emnapi/* 2.0.0-beta.2` dev-only copies are consequences of the patched Vite). Mutation diff: 19 changed + 6 added, same family. EAS diff: 3 changed + 10 removed (semver family only; lru-cache/yallist removals follow semver 7.x dependency changes). No unrelated re-resolution.

Method note: range-keyed override keys (`semver@^7.0.0`) are applied by `npm update <pkg>` and match exact-pin dependents; a bare `semver` key would force one version across major lines, so per-line range keys are used in root/EAS.

Post-remediation verification on the verified install:

- `npm ls vite semver`: consistent tree, overrides applied (`semver@7.8.6 deduped`, `semver@6.3.2 overridden`).
- Installed versions: vite 8.3.7, semver 7.8.6 (hoisted) / 6.3.2 (babel-nested), rolldown 1.2.19, vitest 5.0.5, expo 58.1.2, react-native 0.88.2.
- Root raw audit after patch: 1 low (minimatch GHSA-3924-r96c-gp9w under `@typescript-eslint/typescript-estree`, range 11.0.6–11.0.9) — 0 critical, 0 moderate. No new advisory appeared on the rolldown/emnapi/wasm chain.
- eas-runner raw audit after patch: 16 moderate + 1 low, 8 advisory identities, 0 critical (semver and @expo/eas-json nodes resolved).
- mutation-runner raw audit after patch: 0 vulnerabilities.

Install notes: this worktree's `node_modules` was a junction to the android-candidate-verifier install (documented in the J-01 receipt as dependency reuse). For the integration candidate it was replaced with a real `npm ci` install from the patched lockfile; the verifier worktree's install was verified intact afterwards. `npm ci` ran under npm's lifecycle-script gating, which blocked three postinstall scripts by default (esbuild 0.28.2, unrs-resolver 1.12.2, workerd 1.20261119.1); they were NOT silently approved — the previously verified installs in this repository were built under the same npm defaults, and the full verify chain below passes without them.

## Control-plane evidence refresh (from the verified install)

The root lockfile change invalidates the Expo claim's `lockSha256` binding. Evidence was re-collected from the verified install via the audit's own collector (`scripts/expo-sdk-evidence.ts`):

- `lockSha256`: 0f1301b0… → `450bfc249af5e27f5557a16c5efd7cdde50039c45cc015f1b431743d8f1e3b1b`
- `manifestSha256`, `bundledSha256`, `installedSha256`: unchanged (apps/mobile has no direct semver/vite dependency; neither package is in the Expo bundled-module map)
- `checked_at` 2026-12-20, `review_after` 2027-01-03 (14-day cadence preserved)
- Re-verification on the patched install: `expo install --check` exit 0; `@expo/fingerprint` 0.22.0 smoke check hash-stable twice, `02c376f020508281cf091fa987d2a3f0592202f7` — unchanged by the patch.
- `npm run audit:control-plane` after the refresh: exit 0, METADATA-PASS, findings [] (both claims).

The Supabase claim renewal itself (prior session) was reviewed and is unchanged except the run-outcome and subsequent-change notes recorded in its receipt.

## Runner advisory-review refresh

Both runner reviews were substantively re-reviewed and regenerated from fresh audits bound to the patched locks (dates: reviewed 2026-12-20, recheck 2026-12-27, expiry 2027-01-03; 14-day maximum window preserved):

- eas-runner: `lockSha256` d7743e02c5a5ae8901aeb6d8115730349231e22789da52d1446dfcb31dbba1cd; 8 residual advisory identities carried with verified-unchanged node versions and paths (glob GHSA-3g3m-2fjr-6pw4/GHSA-c6wh-w8c3-cv3g/GHSA-qxr8-q827-836c, minimatch GHSA-g3hv-75wg-m249/GHSA-c859-jr93-m5j4, uuid GHSA-w5hq-g745-h8pq, ts-deepmerge GHSA-87mf-gv2c-c62c, diff GHSA-73rr-hh4g-fpgx low); call-site reachability analysis carried from the 2026-12-11 inspection (those packages are unchanged in this lock refresh); controls text carries the dated refresh note. Previously unreviewed semver/@expo/eas-json nodes are resolved by the override patch, not excepted.
- mutation-runner: `lockSha256` 2a34aa82150b41c3173f792525f79b47e7996cd3fb739104f70a2da6f172cefd; audit graph empty; 0 advisory entries.

Both digests were independently recomputed with the policy's exact algorithm (CRLF-normalized SHA-256 of the on-disk lockfile) and match the review files. Residual EAS advisories are reviewed residual risk under the existing runner policy — they are not fixed and not excepted away; their upstream positions are recorded in the review file.

Runtime-compatibility caveat (from independent review): the semver override across eas-cli's exact 7.5.4 and @expo/eas-json's 7.5.2 pins is assumed compatible from same-major stability; no local gate exercises the EAS CLI runtime path, so a future manual EAS build is the first real compatibility check. The review schema has no tree-level notes field, so this caveat is recorded here and in the state log rather than repeated across all eight review entries.

## Unrelated work preserved (recorded for later integration)

Nothing outside this worktree was modified. Locations recorded at inspection:

- Backup/restore safety guard: Desktop worktree `C:/Users/ABADO/Desktop/StrandCue`, branch `claude/voice-and-positioning-2026-12-05`, commits `3905ae6` (fix(backup): preserve and verify restore data and permissions) and `ea1b457` (docs(backup)). Verified NOT ancestors of `65da7b9` — not in the integration lineage.
- Retention: `f075787` (fix(retention): clean up Heat Coach and treatment programme receipts), same branch, also not an ancestor; the reassessment records that the integration lineage's scheduled retention worker still omits both cleanup RPCs — wiring them remains a separate slice.
- Waitlist: `030aa6a` (fix(website): enforce waitlist form body limits and media type) plus uncommitted Desktop changes (`tests/website/waitlist-worker.test.ts`, `website/src/waitlist-pages.ts`, `website/public/index.html`, `tests/website/site-content.test.ts`).
- Product evidence: Desktop untracked `docs/product/research/physical-labels/2026-12-20-product-review/`, `.../2026-11-16-garnier-banana/basic-wash-review-packet-exact-version.md`, `docs/verification/j01-acceptance-pack-2026-12-20.md`, `docs/verification/j01-acceptance-results-template-2026-12-20.csv`, `docs/verification/2026-12-20-product-completion-reassessment.md`, and related audit/state drafts. Desktop also carries uncommitted `package.json`/`package-lock.json`/`instruction-map.md`/`project-state.md` changes.
- Human A/B Basic Wash content reviews remain underway; the production content review gate and all 22 signed-device acceptance cases (all NOT RUN) are preserved.

## Final verification gate

Environment: Node v24.22.3 / npm 11.19.1 (fnm-selected); heavy jobs serial; coverage with the explicit `--maxWorkers=1` CLI flag (the honored mechanism — `VITEST_MAX_WORKERS` is not read by vitest 5.0.5). Per-file isolate spawning means one worker process per test file, spawned sequentially; the runner's "workers spawned" hint reflects that isolation mode, not a concurrency level.

Focused gate (before the chain): `node node_modules/vitest/vitest.mjs run <22 suites> --maxWorkers=1` — resolver (`tests/engine/package-resolver.test.ts`, `tests/mobile/guidance-gap-resolver.test.tsx`), verifier (`verify-android-artifact`, `verify-android-candidate`, `verify-android-internal-artifact`, `android-native-manifest`), J-01 (`j01-acceptance`, `protocol-execution-restore`, `protocol-executions`, `cue-checks`, `hardening`, `trusted-server-run`, `basic-wash-journey`), dependency-policy/control-plane (`dependency-policy`, `runner-dependency-policy`, `runner-dependency-refresh`, `audit-dependencies-cli`, `expo-sdk-evidence`, `lock-agreement`, `workspace-manifests`, `control-plane`, `control-plane-cli`): **22/22 suites, 596/596 tests, exit 0**, 219.31s (start 23:16:58, 2026-12-20). Log: `%TEMP%/opencode/j01-integration/focused-tests.log`.

Full verify chain, all stages serial, 2026-12-20 23:21:42 → 2026-12-21 00:00:28 (+02:00); per-stage logs `%TEMP%/opencode/j01-integration/gate-*.log`:

| # | Command | Exit | Result |
| --- | --- | --- | --- |
| 1 | `npm run check:runtime` | 0 | NODE-RUNTIME-PASS v24.22.3 |
| 2 | `npm run typecheck` | 0 | domain + mobile |
| 3 | `npm run lint` | 0 | zero warnings |
| 4 | `npm run test:coverage -- --maxWorkers=1` | 0 | Test Files 298 passed \| 10 skipped (308); Tests 5754 passed \| 68 skipped (5822); 0 failed; 1617.07s (start 23:30:07); coverage All files 91.24% Stmts / 85.08% Branch / 92.1% Funcs / 94.07% Lines; thresholds passed. Totals identical to the inherited default-worker run |
| 5 | `npm run audit:control-plane` | 0 | METADATA-PASS, findings [] |
| 6 | `npm run export:web` | 0 | `Exported: dist` (web bundle 71146ms, 1197 modules, from this worktree's own node_modules) |
| 7 | `npm run check:expo` | 0 | Dependencies are up to date |
| 8 | `npm run audit:dependencies` | 0 | DEPENDENCY-POLICY-PASS — root 0 critical/0 high/0 moderate; account-deletion 0/0/0; eas-runner 16 moderate with reviewedAdvisories 8 and findings []; mutation-runner 0/0/0 |

Post-landing confirmation on the exact committed tree (after this receipt, the dependency audit note and the state-log entry landed — documentation-only additions no chain stage reads): `npm run audit:control-plane` exit 0 (METADATA-PASS, findings []) and `npm run audit:dependencies` exit 0 (DEPENDENCY-POLICY-PASS), re-run on 2026-12-21 under the same Node 24.22.3 / npm 11.19.1 environment; both runner review windows remain current (reviewed 2026-12-20, recheck 2026-12-27).

## Independent review

An independent fresh-context Code Reviewer subagent statically reviewed the complete working-tree diff against the base (no installs or test runs during the chain). Outcome: **no Critical findings, no security issues**; the dependency substance was verified independently (override semantics checked against npm arborist matching, major-line containment against both advisory ranges, lock digests recomputed, runner-review schema conformance, claim digests reproduced via the evidence collector, test assertions judged non-vacuous).

Findings and dispositions:

- Important — dangling reference: the Supabase receipt pointed at this integration receipt before it existed. Addressed: this receipt lands before commit.
- Important — input-identity staleness: the claims file was modified after the recorded run (this slice's Expo evidence refresh). Addressed: the Supabase receipt carries a dated subsequent-change note reconciling the run-start hash `621eb01c…` with the current `9cc20a03…`, confirming the `supabase-functions` object is byte-identical to the run's input; the reconciliation is also recorded above.
- Minor (re-graded by effect) — the prior-session project-state entry described the inherited run as "single-worker" although `VITEST_MAX_WORKERS=1` was not read by vitest. Corrected: the entry now mirrors the receipt's worker caveat.
- Minor — EAS exact-pin override runtime compatibility is unexercised by local gates. Recorded in the runner-review section and the state log (see the caveat above); a future manual EAS build is the first real compatibility check.
- Minor — timestamp-format inconsistency in the mobile test (`…Z` vs `…+02:00`). Deferred: cosmetic; changing it would require re-certifying an already-passing verified patch.

Reviewer declined-to-judge items, addressed here: the final chain outcome is recorded above; this receipt lands (reconciling the two Important items); `--maxWorkers=1` was passed explicitly as the honored mechanism; the three blocked npm postinstalls are documented and the chain passes without them; the PGlite suites ran green in both the focused and full gates; live audit reproducibility is backed by the preserved per-tree audit JSON files.

## Limits and next steps

This receipt certifies local source/test/dependency state only. Signed-device acceptance remains NOT RUN (22-case template), hosted configuration was not inspected or changed, no APK was built or dispatched, no content was published, and release HOLD stands. No push, merge, deployment, EAS dispatch or hosted operation was performed.

Next bounded slices (owner-sequenced): integrate the tested backup safety guard from the Desktop lineage; wire the two missing retention jobs (Heat Coach and treatment-programme cleanup RPCs) with worker tests; controlled local transport-response-loss coverage at the mobile API boundary.
