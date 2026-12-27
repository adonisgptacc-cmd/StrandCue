# StrandCue repository drift audit — round 2, 10 December 2026

**Disposition: product HOLD stands. Governance and process drift are now measured. The database layer is the most disciplined surface in the repository; the governance documents, the state log and the multi-agent workflow are the surfaces that have drifted away from that same discipline.**

Round 2 is a verification-and-extension pass over the same-day
[repository drift audit](2026-12-10-repository-drift-audit.md) and
[canonical drift inventory](2026-12-10-canonical-drift-inventory.md). Five
independent read-only auditors ran in parallel (branch/worktree archaeology,
database rules vs `AGENTS.md`, security and secrets, governance coherence,
verification-gate honesty), plus orchestrator checks (git state, GitHub API,
production bundle read, ai-memory handoff inventory). Nothing was modified,
committed, deployed or run against any database. Live reads were limited to
GET-shaped checks the repository itself defines (`check:website`, npm audit,
GitHub public API).

## Baseline (re-verified)

- Branch `claude/voice-and-positioning-2026-12-05` @ `389ea7d`; 1,109 tracked files.
- 117 commits ahead of `origin/main` (02f7e39), 0 behind; 168 files changed between the tips.
- Local `main` (4b40d6b) is **contained in HEAD** — its extra commit (Heat Coach
  accessibility focus-target fix) is an ancestor of the current branch, not stranded.
- 63 registered worktrees (4 prunable), spread across `C:\i6*`, `C:\scb`,
  `C:\Users\ABADO\.codex\worktrees\`, `.claude\worktrees\` and Desktop siblings.
- Working tree: 8 modified tracked files (including protected
  `.assistant/tooling/instruction-map.md`, `package.json`, `package-lock.json`) and
  18 untracked files (including both 10 December audit documents — this file included).
- Gate results were captured with Node 24.22.3 (found at
  `%TEMP%\node24\node-v24.22.3-win-x64\`); system Node is v25.1.0, which violates
  the `engines` field — any gate run without the correction is Node-25 evidence.

## Verification of the round-1 audit's load-bearing claims

| Round-1 claim | Verdict | Round-2 evidence |
|---|---|---|
| HEAD/branch/117-ahead/0-behind; 168 files changed | Confirmed | rev-list counts, diff --stat |
| 63 worktrees, 4 prunable | Confirmed (the "65" in some briefs is wrong) | `git worktree list` |
| Production reviewed bundle is a draft with zero capability mappings | Confirmed by direct read | `apps/mobile/src/guidance/reviewed-bundle.ts:24-58` — `status: 'draft'`, `capabilities: []`, one `withdrawn` non-executable rule, `evidenceIds: []` |
| AGENTS.md git-excluded; clean clones lose the entry point | Confirmed | `.git/info/exclude:7`; `git ls-files AGENTS.md` empty; README → agents-addition → instruction-map chain all point at a file a clone will not have |
| project-state.md handoff contains control characters | Confirmed and worsened | working-tree copy: 6× BEL, mid-word TABs, eaten letters (`ssembleRelease`, `pps/mobile/src/shelf-drafts.ts`, `px supabase start`), truncated RPC name; HEAD copy is clean — the corruption is introduced by the uncommitted 3,109-line rewrite |
| Basic Wash blocked at content and deployment boundaries | Confirmed | bundle empty (above); `supabase/functions/today-guidance/deno.json` differs in `C:/scb/basic-wash-journey` (adds `@strandcue/engine` workspace-relative import + `@noble/hashes` 1.8.0) — Desktop's import map cannot resolve it |
| Shelf/Tools repairs live only in `C:/scb/st1` | Confirmed | 17 dirty files incl. `shelf-drafts.ts`, `shelf-editor.tsx`, `tool-copy.ts`; plus an untracked find-my-city feature |
| Retention worker misses heat-coach purge | Confirmed and extended | `workers/account-deletion/src/retention.ts:50-69` invokes 4 RPCs; the DB defines 6 — `heat_coach_operation_retention_cleanup` (`20261026120000…:511`) and `treatment_programme_operation_retention_cleanup` (`20261025120000…:1601`) are never called |
| Waitlist writable by forged-origin client | Confirmed, unchanged | `website/src/index.ts:33,74-78,144`; `waitlist.ts:84-99` |
| Beta readiness / release claims mismatched | Confirmed (sampled) | public site 11/11 checks pass; but homepage local copy differs from live in the alpha-tester sentence; assetlinks doc lacks archived signer |
| "A separate Phase 2d branch contains ranking work" | Confirmed with scale | see R-02 |
| Implied stranded work on `codex/basic-wash-review-packet` | **Corrected** | the branch is fully contained in HEAD (ahead=0); the stranded basic-wash work is dirty files in `C:/scb/basic-wash-journey` |
| GitHub run 44947858720 covers remote main | Confirmed | GitHub API: `verify.yml` run 44947858720 on 02f7e39 = **success**, 2026-11-21 — the last CI-verified mainline state is 19 days old |

## Consolidated findings

Lane sources: [A] branch/worktree archaeology, [B] database rules,
[C] security/secrets, [D] governance coherence, [E] verification honesty,
[O] orchestrator. Severity as judged in round 2 after cross-checking.

### Blocking the definition of done

- **R-01 HIGH [E] `npm run verify` cannot pass today, for two independent reasons.**
  (1) typecheck exit 2 — all 9 tsc errors are in the two untracked orphan files
  (`scripts/verify-android-candidate.ts`, `tests/tooling/verify-android-candidate.test.ts`);
  (2) `audit:dependencies` exit 1 HOLD — 13 findings (up from 10), which survives
  removal of the orphans. Last recorded verify exit 0 on this machine: 2026-11-30.
- **R-02 HIGH [A] An entire parallel development universe is stranded: ~40 branches,
  ~470 commits, forked at `d190f21` (PR #4, 2026-09-23) and never merged.** Contains
  phase-2/2a/2d decision-engine and personal-ranking work, the Expo SDK 58 +
  dependency-security lane (`claude/expo-sdk-58-upgrade` 58ba216: SDK 58 + RN 0.88 +
  minimatch/node-forge/joi patches; `claude/repo-review-fixes-5b9bb8` 7914bca binds
  the EAS-runner review to CI's audit graph), content operations, increments 3–6,
  step4 lanes, i6 gates. Anyone building on HEAD will silently reimplement or
  contradict it.
- **R-03 HIGH [A] Substantial work exists only as dirty state in physical checkouts,
  on no branch and in no commit:** `C:/scb/st1` (17 dirty: shelf/tool repairs +
  find-my-city), `C:/scb/basic-wash-journey` (14 dirty: prepare-guidance + Dec 8–9
  wire receipts), and **`C:/Users/ABADO/.codex/worktrees/ca60` (22 dirty:
  dependency-manifest changes + untracked advisory decision records —
  `2026-12-04-c859-decision-record.md`, `risk-acceptance-minimatch-c859.md` — this
  checkout was not in the round-1 inventory)**. A single `git clean` in any of these
  destroys unrecoverable work.
- **R-04 HIGH [E] The orphan pair is an unfinished feature pinned to an API the
  tracked code does not have.** The untracked test/script call
  `validateAndroidNativeManifest(manifest, profile)` (tracked signature: 1 arg),
  `validateAndroidNativeZipEntries(entries, profile)` (1 arg) and a frozen `abis`
  array against a mutable `string[]` type. Nothing tracked imports either file; CI
  never sees untracked files, so CI and this workstation disagree about what the
  repository is. The candidate-verification capability for the frozen `4b40d6b` APK
  exists only here — broken and invisible.

### Governance drift

- **R-05 HIGH [D] The authority chain routes to documents that disown themselves.**
  `precedence.md:3` ranks `docs/PHASE_1.md` first for product decisions;
  `PHASE_1.md:3` declares itself "Historical delivery context — not current product
  authority", governed by the canonical spec. Three authority orders coexist
  (precedence.md → PHASE_1 → PRD-v2; AGENTS.md "scope conflict → PRD-v2"; canonical
  spec §2's own six-level order), and **no governance entry file routes to the
  canonical spec** — it is reachable only through documents it supersedes. An agent
  obeying precedence.md + PHASE_1 §2 literally must treat the shipped guidance loop
  as out of scope: `agents-addition.md:6`, `DEVELOPER_INSTRUCTIONS.md:9` and
  `PHASE_1.md:21` still ban Heat Coach / weather / programmes, while `AGENTS.md:29`
  (owner-approved amendment, 6 Dec) includes them.
- **R-06 HIGH [D] The cross-session state log is corrupt at its entry point.**
  `docs/state/project-state.md` working-tree copy carries 6 BEL characters, mid-word
  TABs and line splits that have eaten letters from commands and paths in the newest
  handoff, plus a truncated RPC name at ~line 1561. HEAD has none of this — the
  corruption arrives with the uncommitted rewrite. The top section still reads
  "Task (in progress, NOT complete): dependency repair", which the rest of the same
  file disproves (waitlist live 6 Dec, SEO shipped, contacts live, shelf/tools
  investigation 7 Dec).
- **R-07 MEDIUM-HIGH [D] Router compliance is 3 records against ~81 commits.**
  `router.md:11` requires T2–T4 work to be recorded in `.assistant/audits/`; the
  directory holds 3 records (Sep 9, Oct 4, Dec 6). The phase-2 engine, phase 2a,
  increments, step4 lanes, step5 J-03, routine audit, hosted migrations, android
  candidates and shelf/tools workstreams have zero records there — the receipts
  exist, scattered in `docs/verification/` and project-state, not where the router
  demands.
- **R-08 MEDIUM [D] Multi-agent contention is ungoverned.** The DoD gate has been red
  since 30 November purely because another tool's untracked files sit in the tree;
  CI sees a different tree than every local agent; `instruction-map.md:15` claims
  "Codex is the only currently observed target" while 11 `claude/*` branches, 8
  `.claude/worktrees` and tracked `.opencode/` receipts exist; the uncommitted ICM
  row points at `.assistant/rules/common/context-management.md`, which is itself
  untracked (a dead pointer on any clean clone). `reference-hashes.json` is 5/5 stale
  and consumed by nothing; extensions conformance has never been run
  (`conformance: "not-run-in-fresh-session"` throughout).
- **R-09 LOW [D] Self-inflicted gate failures recur.** `external-claims.json:6`
  `review_after: 2026-12-10` flips to CLAIM-STALE on 11 December (precedent: the
  same claim caused HOLD on 2026-11-25); `protected-paths.md:7` references
  `sources/**` which does not exist, making that read-only rule vacuous.

### Security posture

- **R-10 MEDIUM [C] The waitlist write path remains the one live abuse vector:**
  forged `Origin: https://strandcue.co.za` + empty honeypot writes a row — no rate
  limit, no CAPTCHA, no email verification; third-party emails are recorded with
  `consent_email=1` with no proof of consent (POPIA-shaded weakness). It is the only
  POST write on the site, and the origin gate is honestly documented as a CSRF
  control, not an anti-bot control.
- **R-11 MEDIUM [C] Dependency HOLD is real and contains an unapplied critical fix:**
  cross-spawn GHSA-ghv9-86vm-4v8m (critical, Windows batch-file injection) has a
  non-breaking fix available and is carried unpatched; the wrangler/miniflare/ws
  high family is fixed by wrangler 4.173.1 (root pins 4.166.0, worker pins 4.164.0);
  the sole exception in the registry expired 2026-12-10 (review due today);
  unexcepted: minimatch ×2, terser, node-forge.
- **R-12 MEDIUM/LOW [C] Retention promise only partially enforced** — the worker
  never calls the heat-coach or treatment-programme cleanup RPCs (R-08 of round 1,
  now pinned to lines and extended to treatment programmes).
- **R-13 LOW [C] Control-plane gate HOLD** (Expo SDK claim-evidence hash mismatch —
  installed 58.0.26 vs recorded evidence) and two LOW error-hygiene items
  (`protocol-execution-api.ts:198-201` unknown DB errors pass through verbatim;
  `export-api.ts:69` server text interpolated into user-visible copy).

### Database layer (the healthy core, with sharp edges)

The AGENTS.md rule matrix is **9/9 implemented** with evidence: `request_uid()`
JWT-derived identity; RLS **forced** on every table with a global failing test;
mutator-role containment (nologin/nobypassrls/no owned tables); composite
(parent+owner) FKs on passport/service/activity/shelf/tool/programme children;
dated revisions with `corrects_id` + reason + private-audit surfacing; full
versioning hierarchies with immutable, SELECT-only catalogues; verification-status
vocabularies exact; nanoplasty never inferred (heat is an explicit tri-state fact);
no privacy-forbidden column anywhere; idempotency + payload-equality conflict
detection + compare-and-swap on every mutating RPC; catalogue canary leak tests;
`auto_expose_new_tables = false`. Remaining LOW items:

- **R-14 LOW [B]** baseline-insert path returns raw `23505` for foreign ids instead
  of the owner-agnostic `42501` (trivial existence oracle on client UUIDs).
- **R-15 LOW [B]** `kind='change'` can re-point a shelf/tool version link without
  the explicit-confirmation gate the `match` path documents (recorded in revision
  audit, so not silent under AGENTS.md, but bypasses P1-SHELF-02's confirmation
  control; needs an explicit product decision or a guard).
- **R-16 LOW [B]** `activity_products/activity_tools/activity_heat_events` version
  columns have **no foreign keys** — the only version references in the repo without
  `on delete restrict`. No writer exists yet; add FKs before one lands.
- **R-17 LOW [B]** `cue_check_revisions.corrects_id` is single-column (defense in
  depth only; RPC core enforces ownership); two internal rate tables and the
  username lookup use `using(true)` mutator policies (deliberate, unreachable by
  consumers, blast-radius note); newest two migrations use `P0001` instead of typed
  errcodes and check skew before auth (cosmetic).

### Verification honesty

- **R-18 MEDIUM [E] Local verify ≠ CI.** CI alone runs the real-DB RLS/auth tests,
  PostgreSQL concurrency proofs, gitleaks secret scan and check:website (local
  preview); local verify alone runs check:runtime. A green local verify proves
  nothing about ownership boundaries, secrets or the deployed site — and CI, checking
  out pushed refs only, has not seen any December work at all.
- **R-19 MEDIUM [E]** mutation testing is non-gating by design
  (`stryker.conf.json` `break: 0`, workflow_dispatch-only);
  `vitest.engine-coverage.config.ts` is referenced by no script or workflow;
  `workers/`, `tools/` and `supabase/` are neither typechecked nor linted; verify's
  `export:web` asserts build success only.
- **R-20 INFO [E] No regressions beyond the known baseline:** 5,685 passed / 3 failed
  (the same 3 in the untracked orphan file; suite grew from 5,654), 294 test files
  pass, `test:website` 158/158, `check:website` 11/11 against production
  (`WEBSITE-SUMMARY 11 checks, 11 passed, 0 on hold`), lint 0 warnings,
  mobile workspace tsc clean.

### Branch/worktree/process surface

- **R-21 MEDIUM [A]** branch-name surface overstates lanes (alias tips:
  `content-operations` ≡ `content-operations-mobile`; `artful-iguana` ≡
  `codex/core-guidance-engine`; three branches share f9db25e), and
  `claude/node-forge-security-update-ae663b` is misnamed — its unique commit is a
  content-operations feature; the actual node-forge/minimatch patch (5ee4b2a) lives
  in the expo-58 lineage.
- **R-22 MEDIUM [A]** `j03-wire-repair` holds 3 clean commits (990a54c et al.) based
  directly on local main — trivially mergeable, currently stranded; the four step-4
  lane branches each hold exactly 1 doc receipt on a base contained in HEAD.
- **R-23 MEDIUM [A]** 4 prunable worktrees (Desktop increment-3/4/5 siblings) — their
  branches survive (319–361 ahead each); ~48 worktrees pinned at Sept–Nov lane tips
  are stale by age.
- **R-24 INFO [O]** GitHub: all 9 open PRs are Dependabot (#35–43); the newest
  (node-forge #43) has a failing verify run; no December feature work has ever been
  proposed as a PR. origin/main's tip is CI-green (run 44947858720, 21 Nov) but
  19 days stale.
- **R-25 INFO [O]** ai-memory continuity layer has drifted: 14 pending handoffs
  (two from today's audit sessions, the oldest from 2026-10-21) — handoffs are
  created and never consumed or cancelled.

## Verified healthy (positively checked, no caveats)

- Database rules 9/9 (matrix above); Edge Functions all verify JWTs server-side and
  scope queries to the caller (`today-guidance` passes owner only from the verified
  identity into a service_role-only RPC; `weather-context` uses no service role at
  all); `workers/account-deletion` is scheduled-only with no HTTP surface.
- Secrets: none in the working tree (all JWT-shaped matches are scrub-test fixtures);
  `.env` untracked and publishable-key-only; the repo's own build scanner rejects
  service-role keys in artifacts; CI gitleaks covers full history.
- CI hygiene: no `pull_request_target`, least-privilege tokens, all actions pinned by
  full SHA, `npm ci --ignore-scripts`, locked EAS runner behind a protected
  environment, build artifact scanned for the token before upload.
- October security-audit items: ~20 fixed with dated evidence, none
  obsolete-but-claimed-fixed; the open set is exactly R-10..R-13 plus carried INFOs.
- App/tests: 5,685 passing tracked tests; per-file 80% coverage floors on ~90 pinned
  critical modules, enforced by vitest's exit code; website suite 158/158; production
  site 11/11; lint 0 warnings; no invention in the reviewed bundle (deliberately
  empty, honestly labelled).
- Governance artifacts referenced by the entry files all exist; the 3 audit records
  are well-formed (tier, authorization, rollback); extensions.yaml ↔ lock coherent;
  main's extra commit is contained in HEAD; `codex/reconciled-main-2026-11-21` ≡
  origin/main tip; 12 local branches fully contained in HEAD; two stranded branches
  proven patch-id redundant (not lost work); `C:/scb/candidate-4b40d6b` clean and
  usable as a frozen main snapshot.

## Could not verify

- Hosted Supabase state: whether all 86 migrations are applied in order on the live
  project; how the "PGlite-local only" protocol migrations were reconciled with
  hosted; hosted Auth claim shape and rate-limit settings.
- Cloudflare dashboard state: wrangler secrets, WAF, zone-level HSTS delivery
  (repo-side half verified only); GitHub environment protections/EXPO_TOKEN.
- Git history secret scan (working-tree sweep only; CI gitleaks is the authority).
- `test:coverage` execution (writes artifacts); exact pass state of every test the
  database auditor cited (read, not run); `.pg.test.ts` concurrency suites (need live
  Postgres); reasons for the 9 skipped test files.
- Contents of other worktrees' `.assistant/audits/` records; the "four supplied
  Downloads references" (outside the repo); full per-advisory dependency detail
  beyond the summary counts.

## Recommended closing sequence (no action taken; each step needs owner approval)

1. **Pick one integration base and inventory the rest.** The Desktop tree is the
   de facto line (117 commits, CI-blind). Before any merge: diff the ca60, st1 and
   basic-wash-journey dirty state into committed receipts; decide lane-by-lane what
   the stranded ~470-commit universe contributes (ranking, SDK 58, content ops) vs
   what HEAD supersedes. Preserve `C:/scb/candidate-4b40d6b` as the frozen snapshot.
2. **Unblock the gates (small, reversible, high value):** apply the cross-spawn fix
   (non-breaking), bump wrangler to ≥4.173.1, review/renew the minimatch exception
   and the Expo SDK claim evidence — this clears R-01's second leg and R-11.
3. **Resolve the orphan pair (R-04) by decision, not deletion:** either finish
   `verify-android-candidate` against the tracked API or move it out of the gate's
   path with the owner's explicit approval — it is another writer's work and is the
   only candidate-verification capability for the frozen APK.
4. **Repair the state log (R-06):** regenerate `docs/state/project-state.md`'s
   corrupted handoff section from HEAD or a clean copy, and replace the stale
   "Task (in progress, NOT complete)" header with a pointer to the newest section.
5. **Governance fix batch (T3, protected paths — scoped approval required):**
   precedence.md → canonical spec first; fix PHASE_1's broken relative link; route
   AGENTS.md/instruction-map entries to the canonical spec; align the scope
   statements in agents-addition.md and DEVELOPER_INSTRUCTIONS.md with the
   owner-approved AGENTS.md amendment.
6. **Retention completion (R-12):** add the two missing RPC invocations to
   `workers/account-deletion/src/retention.ts` with a test; migration-free, worker-only.
7. **Process hygiene:** prune the 4 prunable worktrees (branches verified intact),
   record the retroactive T2–T3 receipts into `.assistant/audits/`, consume or cancel
   the 14 pending handoffs, and adopt a rule for multi-agent contention (who owns the
   tree, how untracked work is fenced).
8. **Keep the beta HOLD** until the round-1 closing sequence is satisfied: frozen
   candidate, reviewed Basic Wash content, J-01 signed-device journey, dependency
   reconciliation by tree.

*Round 2 method: five parallel read-only auditors with isolated context, sealed
no-mutation constraints, and evidence-over-prose output contracts; orchestrator
verification of every load-bearing round-1 claim; GitHub state from the public API.
This file and its two round-1 siblings are untracked — recording them in git is an
owner decision.*
