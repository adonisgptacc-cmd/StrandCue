# Candidate baseline reconciliation, 25 November 2026

**Release disposition: HOLD.** This receipt inventories the original checkout and records the Task 3 candidate freeze. It is not an acceptance verdict; the candidate commit and all fresh results are below.

The original checkout was on `main` at `4b40d6be8ea1cb218dd5efa45c400a2294b32f44`, one commit ahead of `origin/main` at `02f7e39ffa2c3d251c04f7076ddda5ae808f354c`. `git ls-files -u` returned no entries. `git status --branch --porcelain=v1` listed eight unstaged tracked modifications and 17 untracked files. `git diff --stat` reported 117 insertions and 42 deletions across the eight tracked files. `git diff --check` exited 0 in the original checkout.

## Original checkout staging allowlist

Original checkout paths are eligible only when marked **include**, independently reviewed and verified in Task 3. Task 2 owns the final wording of the two living documents. The new `docs/verification/candidate-requirement-ledger-2026-11-25.md` is eligible after independent Task 2 review. Historical receipts retain their original dates. Dispositions apply to the exact local paths reviewed here.

| Path | Workstream | Dependency | Verification and disposition |
| --- | --- | --- | --- |
| `docs/product/requirement-traceability.md` | Living traceability | Hosted reconciliation and Task 2 ledger | **include** after Task 2 reconciles the claims and links to this sanitized receipt. |
| `docs/runbooks/assetlinks.md` | Callback fallback instructions | Worker and focused tests below | **needs review** with the Worker group. Browser fallback remains local. |
| `docs/verification/beta-gate-review-checklist.md` | Living release handoff | Task 2 ledger and dated local API result | **include** after Task 2 identifies the older local evidence and preserves HOLD. |
| `package.json` | Android verifier command | New profile, shared verifier and focused tests below | **defer** with the Android verifier group. |
| `scripts/cloudflare-worker.ts` | Browser fallback | Worker tests and association runbook | **needs review**. Code routes GET/HEAD to static link help without copying input parameters. Rerun focused tests and review headers and redirect behavior before integration. |
| `scripts/verify-android-artifact.ts` | Shared Android artifact verifier | Legacy and historical candidate profiles | **defer**. Recheck that every rejected native ZIP entry yields a hard failure, including invalid offset metadata, and rerun both verifier suites. |
| `supabase/migrations/20261101130000_weather_context_consent.sql` | Migration correction | Earlier private consent function and hosted role ownership | **include**. Reported restored-data rehearsal and hosted apply passed. Recheck fresh local replay and final grants under Task 3. |
| `tests/tooling/cloudflare-worker.test.ts` | Browser fallback tests | Worker behavior and synthetic callback parameters | **needs review** with the Worker and runbook. Add GET/HEAD and response-header checks as needed during focused review. |
| `docs/product/canonical-to-current-gap-2026-11-25.md` | Product gap map | Canonical spec, historical ledger and hosted original | **needs review**. Dated work map links to the held hosted original and describes uncommitted source. Reconcile links before staging. |
| `docs/superpowers/plans/2026-11-22-release-closure.md` | Existing release workstreams | Historical Android, verification and handoff documents | **needs review**. Carry open gates forward without inheriting older proof. Review linked evidence before staging. |
| `docs/superpowers/plans/2026-11-25-candidate-baseline-reconciliation.md` | Approved Step 0 plan | Completion sequence design | **include** as the plan governing this receipt. |
| `docs/superpowers/specs/2026-11-25-canonical-completion-sequence-design.md` | Approved completion sequence | Canonical spec and owner-selected first journey | **include** as the governing sequence. The canonical specification and this receipt supply its product and baseline references. |
| `docs/verification/android-configured-local-emulator-2026-11-24.md` | Historical configured emulator proof | Configured four-ABI APK at the frozen base | **needs review**. Historical build/sign/install/onboarding proof. Remove local account path information before staging. |
| `docs/verification/android-current-candidate-build-attempt-2026-11-22.md` | Historical Windows build attempt | Frozen base and Windows native build tools | **defer**. Build HOLD due to native path failures, followed by historical Linux success. |
| `docs/verification/android-current-candidate-emulator-smoke-2026-11-24.md` | Historical unconfigured emulator proof | Signed two-ABI APK at the frozen base | **defer**. Install and launch passed; missing runtime configuration prevented authenticated proof. |
| `docs/verification/android-current-candidate-linux-build-2026-11-23.md` | Historical Linux build and signing | Signed two-ABI APK and historical verifier | **needs review**. Build, signing and verifier pass are dated; remove local account path information before staging. |
| `docs/verification/android-hosted-signup-emulator-2026-11-24.md` | Historical hosted signup, recovery and Today checks | Configured APK, hosted Auth, migration retest | **needs review**. Original contains account-specific and local credential storage metadata. Use sanitized facts below. |
| `docs/verification/current-main-release-acceptance-handoff-2026-11-22.md` | Historical release handoff | Dated Android, signup, migration and operations records | **needs review**. HOLD remains accurate; linked originals and account-specific narrative require review before staging. |
| `docs/verification/current-requirement-ledger-2026-11-22.md` | Historical requirement inventory | Canonical IDs and seven journeys | **needs review**. Task 2 uses the inventory for a new dated ledger. Original links to held planning evidence. |
| `docs/verification/hosted-migration-reconciliation-2026-11-25.md` | Hosted migration and backup evidence | Restricted backup and rehearsal records, historical device retest | **needs review**. Original contains sensitive local backup details. Use sanitized aggregate facts below. |
| `docs/verification/hosted-schema-drift-2026-11-24.md` | Historical missing migration inventory | Configured-APK 404 and later hosted reconciliation | **needs review**. The 28/86 observation is historical. Link the superseding result before staging. |
| `docs/verification/node24-main-baseline-2026-11-22.md` | Historical offline baseline | Frozen base and Node 24 container | **include** as dated offline evidence. Individual gates passed after environment repair. |
| `docs/verification/phase2a-current-main-local-api-2026-11-22.md` | Historical local API baseline | Frozen base and disposable Supabase stack | **include** as dated replay/API/Edge evidence. Local HTTP checks used Node 25.1.0 and require a candidate rerun under Node 24. |
| `scripts/verify-android-candidate.ts` | Android verifier profile | Frozen base and exact historical artifact identity | **defer**. Profile verifies the prior two-ABI APK. The next candidate needs its own artifact identity. |
| `tests/tooling/verify-android-candidate.test.ts` | Android verifier regression suite | Historical profile and shared verifier | **defer** with the verifier group. Historical focused suite reported 45 passes across the legacy and candidate suites. |

## Dated evidence and remaining proof

- **Hosted migration and Today, 25 November.** The dated local evidence records a full-permissions backup restore and an ownership failure in a restored copy. The local correction transfers the existing private consent function to the intended mutator owner before replacement. The corrected rehearsal and approved hosted upgrade each applied the 58 outstanding versions, bringing hosted to 86/86, latest `20261114140000`. The hosted Today RPC was executable by authenticated callers and unavailable to anonymous callers. The mutator retained private-schema usage without create privilege. An authenticated Today RPC call returned HTTP 200, and the configured Android emulator displayed the basic-wash check-in entry after sign-in. This resolves the observed missing-RPC 404 and Today entry failure. Fresh local replay, Auth/PostgREST and Edge-to-RPC proof on the candidate remain Task 3 work. Hosted owner isolation, complete J-01 and wider device acceptance stay open.
- **Callback fallback, 24–25 November.** The dated local evidence records a missing browser fallback and a local Worker implementation with focused tests. The exact HTTPS redirect was added to hosted Auth’s allowlist. Recovery email delivery and an Auth redirect were observed. The browser Worker change has yet to be deployed. The installed-app association for the reviewed installed signer, fresh recovery redirect routing, and cold/warm native handling remain QA and release-operator gates.
- **Android verifier, 22–24 November.** The local changes are a coupled four-file group for a specific older APK. Historical evidence records Linux signing, artifact inspection and emulator installation. A different configured build reached onboarding and later signed-in Today entry. For the next candidate, device QA needs fresh identity and proof for the full signed-device journey. Verifier maintainers must close the ZIP validation concern and review any replacement profile.
- **Offline and local API, 22 November.** Archived evidence for the frozen base records the Node 24.22.2 offline constituent gates, including 5,257 passing and 48 skipped tests. The local API report records 86 migrations and 6 live Auth/PostgREST test passes, plus the successful Edge/RPC rerun after correcting the Docker bind. The HTTP harness ran under Node 25.1.0. Task 3 needs fresh Node 24 verification and a disposable-stack rerun for the assembled candidate.
- **Release and operations.** Review and publication of the exact owned-product basic-wash packet by two distinct human reviewers, signed Android J-01, the wider journeys and production backup RPO/RTO remain open. The manual backup rehearsal supplies dated restore evidence. A recurring backup and timed restore proof remain operations work. Restricted operational records need separate handling.

This inventory excludes account details, authentication material, raw database records and private backup locations. The original checkout served as a read-only evidence source.

## Task 3 candidate freeze and fresh verification, 25 November 2026

**Release disposition: HOLD.** Candidate base `b47a6bc28ef525629d9d870c0932382f563d6c20`; its stable source identity is that base plus the seven-path manifest below. The literal final commit hash is recorded in the Task 3 completion line of the SDD progress ledger (a document cannot embed its own commit hash without invalidating it). No push, merge, hosted mutation, signed Android build, paid build, publication or Android J-01 work was performed. The task-2, task-3 and basic-wash content work-order documents in this worktree are untracked and remain unstaged.

### Final source manifest (explicit staged paths and SHA-256)

| Path | Change | SHA-256 |
| --- | --- | --- |
| `supabase/migrations/20261101130000_weather_context_consent.sql` | Copied from the original checkout after diff review; adds only the reviewed `alter function strandcue_private.set_consent(uuid, text, boolean) owner to strandcue_mutator;` and its two explanatory comments | `fabfe71bf941b471d0b76e83fa60891c643b1c0b6374ec818cba17d69da707e9` |
| `docs/verification/node24-main-baseline-2026-11-22.md` | New dated 22 November report from the original checkout, after privacy/link review | `24320078f8add2e244c5b9f11b1cc3f5ec87c9bcea82ceb09b8c925057aac999` |
| `docs/verification/phase2a-current-main-local-api-2026-11-22.md` | New dated 22 November report from the original checkout, after privacy/link review | `a98613d59f87099eb508242795c6c6c6c0b6330c768e81a2a7c3c4ca73b39a0e` |
| `tests/tooling/guidance-governance.test.ts` | Worktree edit: scoped fix of a stale assertion that required the now-false phrase "not applied to hosted Supabase"; asserts the 25 November hosted fact and its environment-fact-only limit instead | `eae5afc55d90fc4ec7b38e582fa64c2a1b6e0982b55b54d1d04fb333441c94d7` |
| `docs/verification/beta-gate-review-checklist.md` | Worktree edit: flips the `npm run verify` criterion from exit 0 to the fresh exit-1 result and records the Node 24 local-API rerun while keeping the gate unchecked | `96bca59fd33a79b8dcb338c036cd6f427a3031f0753872b1e2f9f98ebc398417` |
| `docs/verification/candidate-requirement-ledger-2026-11-25.md` | Worktree edit: records the fresh Node 24 local replay/API/Edge results and keeps all per-ID and journey dispositions unchanged | `d01fb1aa39dffdc8acb3d5cc76cb8d50e7acab2f2b79bf42b53dfd77d28db28a` |
| `docs/verification/candidate-baseline-2026-11-25.md` | Worktree edit: this receipt, updated with the final manifest, environment, results and open gates | self-referential; identity fixed by the base and the other six blob hashes plus the commit recorded in the SDD progress ledger |

These seven rows are the complete staged manifest; the explicit staged-path comparison is re-run after the fix pass. Task 1 and Task 2 deliverables were already reviewed and committed before this base and were not re-created. No callback Worker, Android verifier, gap/closure, hosted/device original, private backup, credential or untracked work-order path was staged. All original-checkout dirty paths remain untouched; only three of the seven staged paths (the migration and the two dated reports) were copied from the original checkout, while four are worktree edits.

### Environment

- Node `v24.22.2`, npm `11.19.1`: official Windows x64 build from nodejs.org, SHA-256 `ca1bff5d8ead13c9f2ea404a176db46bd430704d5b5113734049fa365e7799e2`, installed in the approved temp directory; host Node 25.1.0 was used only for CLI bootstrap, never for a gate. `.nvmrc` is `24`; `package.json` engines require `>=24.0.0 <25.0.0`.
- Reproducible install: `npm ci --ignore-scripts --no-audit --no-fund` exit 0, 932 packages, no manifest or lockfile edit.
- Supabase CLI 3.2.0 (`npx supabase@3.2.0`), Docker 29.9.3, host Scoop PostgreSQL `psql`. Disposable project `strandcue_task3_candidate_b47a6bc` used ports 55430/55431/55432/55433/55434/55437/55439. The user's existing stacks on 54321/54322 and 54421/54422 were not touched; the disposable stack was stopped with `supabase stop --no-backup` (exit 0).

### Commands and results (all under Node 24.22.2)

| Command | Result |
| --- | --- |
| Focused DB/permission: `npm test -- --run` on migration, migration-inventory, consent, consent-retention, tools-owner and supabase-auth-rpc suites | exit 0, 6 files / 81 tests passed |
| Restored-ownership RED/GREEN: same simulation with base `b47a6bc` migration vs corrected migration | base failed `must be owner of function set_consent`; corrected applied, final owner `strandcue_mutator` |
| `supabase db reset --local` on the disposable stack | exit 0; 86 migrations applied, `schema_migrations` count 86, latest `20261114140000`; `set_consent` owner `strandcue_mutator` |
| `npm test -- --run tests/database/supabase-api.test.ts` with `STRANDCUE_SUPABASE_API_TEST=1` | exit 0, 1 file / 6 tests passed (real Auth accounts and PostgREST boundaries; synthetic users cleaned up) |
| `node --experimental-strip-types scripts/verify-engine-ruleset-local.ts` | exit 0: authenticated owner, negative cases, exact persisted verification tuple, distinct-reviewer approval and publication |
| `npm run verify` (`VITEST_MAX_WORKERS=4`) | **exit 1**, not a clean pass — see constituent table below |
| `npm run check:expo` | exit 0, "Dependencies are up to date" |
| `npm run export:web` | exit 0, Expo web export completed |

`npm run verify` constituent results: `check:runtime` PASS (`NODE-RUNTIME-PASS v24.22.2`); `typecheck` PASS (domain and mobile); `lint` PASS (zero warnings); `test:coverage` PASS with 273 files passed / 8 skipped and 5,257 tests passed / 48 skipped, coverage 91.21% statements / 85.11% branches / 91.97% functions / 94.15% lines (final post-fix run, evidence log `17-npm-verify-after-fixes.log`); `audit:control-plane` **HOLD, exit 1** (`CLAIM-STALE: Review required: expo-compatible-sdk`); `export:web` PASS (rerun separately because the chain stopped); `check:expo` PASS (rerun separately); `audit:dependencies` **HOLD, exit 1** (`DEPENDENCY-POLICY-HOLD`: root `EXCEPTION-REVIEW-DUE`, EAS and mutation runners `RUNNER-REVIEW-DATE`; 0 critical, 0 high, 3 moderate root advisories (1 reviewed)).

The two HOLD findings are pre-existing and time-dependent: `.assistant/tooling/external-claims.json` has `review_after: 2026-11-23`, and the dependency/runner review files have `reviewOn`/`recheckOn` of 2026-11-23, all already past on the 2026-11-25 run date and all unchanged from base `b47a6bc`. The 22 November reports record these as passing only because those dates were future then. Refreshing a review date without a real review is explicitly disallowed by the security-audit remediation plan, so neither gate was edited in the freeze. A single earlier full run with default parallelism hit a `shelf.test.ts` 30-second hook timeout under 281 workers; that file passed 103/103 in isolation and the authoritative coverage rerun used `VITEST_MAX_WORKERS=4` (matching the repository's historical baseline). No product regression was found.

### Independent review of the migration correction

An independent correctness/security reviewer replayed all migrations as a non-superuser migration administrator and ran RED/GREEN simulations. Verdict **CLEAN**: the change is correct for fresh replay and for the restored-hosted case where the migration runner owns the function, ACLs and revoked temporary grants are unchanged, and ownership transfer to non-superuser `strandcue_mutator` reduces rather than raises privilege. One Minor follow-up (not blocking the freeze): add a committed regression for the restored-ownership case and note that normalization still depends on the runner having the current owner's privileges.

### Open gates — beta stays HOLD

- `npm run verify` is not exit 0 on the candidate because of the two review-date gates above; no release verdict may be attributed to this candidate.
- Reviewed owned-product basic-wash content, distinct Human A / Human B decisions and governed publication.
- New signed Android APK identity and full J-01 signed-device journey; no older APK result is transferred.
- Hosted owner isolation, recovery installed-app association, TalkBack/large text, POPIA/legal, penetration test and timed RPO ≤1h backup/restore proof.

The dated hosted facts above (86/86 migrations, authenticated Today RPC HTTP 200, anonymous denied) remain environment facts from 25 November and are not per-ID or journey acceptance. Neither dated 22 November report certifies this candidate commit; the fresh commands and results in this section do.
