# Candidate Baseline Reconciliation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produce one reviewed, reproducible StrandCue candidate baseline and an honest current requirement/journey ledger before publishing the first basic-wash guidance.

**Architecture:** The approved [completion sequence design](../specs/2026-11-25-canonical-completion-sequence-design.md) governs stage order. Reconcile the dirty local tree and dated evidence against the frozen commit and hosted environment; preserve historical reports and record a new candidate-specific receipt. This plan covers Step 0 only. Separate plans will cover reviewed guidance, J-01 device proof and later canonical stages.

**Tech Stack:** TypeScript, Expo/React Native, Node 24, Supabase/PostgreSQL, Vitest, Android.

**Spec:** `docs/superpowers/specs/2026-11-25-canonical-completion-sequence-design.md`; product authority: `docs/superpowers/specs/2026-10-10-canonical-product-spec.md`.

## Global Constraints

- Keep `sources/` read-only and preserve unrelated user work. Do not bulk-stage the dirty tree.
- Node `>=24.0.0 <25.0.0` is required for authoritative verification.
- Android is the initial native target. A new commit requires a new build identity; older APK evidence cannot be promoted.
- The hosted 86/86 migration state is a dated environment result, not proof that all 142 requirements or seven journeys pass.
- Draft, mismatched, withdrawn or unreviewed content must remain non-executable. Do not publish content in this plan.
- Production changes, external publication and paid builds are separate actions; this plan's default verification is local/read-only.

## Review Focus

1. A document marked current but tied to an older commit must retain its dated result and be flagged as not candidate proof; Task 2 checks this.
2. A migration applied hosted but still described as missing in a living document must be corrected with the 25 November receipt; Task 2 checks this.
3. A local test pass must not upgrade a signed-device journey or human content gate; Task 2 checks this.
4. A secret, account email or raw database row must not enter the new receipt; Task 1 checks this before staging.
5. An unrelated dirty file must not enter the candidate commit silently; Task 3 checks explicit staged paths and the staged diff.

## File responsibilities

- `docs/verification/candidate-baseline-2026-11-25.md`: new evidence receipt with commit, changed-file disposition, commands/results, hosted facts and open gates.
- `docs/verification/current-requirement-ledger-2026-11-22.md`: historical inventory, left dated; create a new dated candidate ledger or add a linked dated reconciliation section only after checking all IDs.
- `docs/product/requirement-traceability.md`: living traceability; update only claims demonstrably superseded by current evidence.
- `docs/verification/beta-gate-review-checklist.md`: living release handoff; link the new candidate receipt and preserve HOLD until gates pass.
- `docs/superpowers/plans/2026-11-22-release-closure.md`: existing workstream map; carry open work forward without claiming checked boxes from older baselines.

## Task 1: Classify the current working tree and evidence

**Files:** Create `docs/verification/candidate-baseline-2026-11-25.md`; inspect the eight modified tracked files, all untracked files and their referenced evidence.

**Interfaces:** Produces a table of each path, intended workstream, dependency, verification status and disposition (`include`, `defer`, `needs review`). This table is Task 3's explicit staging allowlist for paths from the original dirty checkout. Do not include secret material or personal account identifiers.

- [ ] Capture `git rev-parse HEAD`, `git status --branch --porcelain=v1`, `git ls-files -u`, and `git diff --stat`; record the exact baseline and whether index conflicts exist.
- [ ] Review each tracked diff and each untracked file; check for secrets/PII before placing its path in the receipt. Group only by demonstrated dependencies (migration correction, callback fallback, Android verifier, product/verification documents).
- [ ] For each group, record its source commit or local state, tests already run, tests still needed, and `include/defer/needs review`. Reject any unreviewed group from the staging allowlist.
- [ ] Check the receipt against `git status` so every changed path appears once; run `git diff --check`. Reviewer verifies no account identifier, reset link, key, plaintext dump or raw row entered the receipt.

## Task 2: Reconcile product requirements and current evidence

**Files:** Create a new dated `docs/verification/candidate-requirement-ledger-2026-11-25.md`; modify `docs/product/requirement-traceability.md` and `docs/verification/beta-gate-review-checklist.md` only where a checked claim changes.

**Interfaces:** Produces a 142-ID table and J-01–J-07 verdicts with columns for product stage, mechanism, local test, hosted test, reviewed content, signed-device proof, remaining gate and evidence link. `unverified` is a valid state; no inferred pass.

- [ ] Import the 142 IDs and seven journeys from the 22 November ledger; assert unique IDs and the same inventory count before changing dispositions.
- [ ] Recheck each cited code/test path against the candidate source, and reconcile the known EV-01–EV-07 matrix disagreement. Mark dated local, hosted, device and human evidence separately.
- [ ] Update hosted migration and Today-entry claims from the 25 November receipt. Keep recovery callback, full J-01, Human A/B content and backup RPO/RTO open; do not transfer an old APK result to a new candidate.
- [ ] Review the final table against canonical §§6, 9–12 and the current checkout; verify that every ID and J-01–J-07 has one disposition, owner role, next proof and source link. Record unresolved evidence conflicts rather than choosing a favorable status.

## Task 3: Freeze and verify the candidate

**Files:** Original dirty checkout paths marked `include` and independently reviewed in Task 1, plus the new `docs/verification/candidate-requirement-ledger-2026-11-25.md` after independent Task 2 review. Update `docs/verification/candidate-baseline-2026-11-25.md` with final hashes and results. Do not modify product content.

**Interfaces:** Produces candidate commit hash, exact file manifest, Node 24 verification result, fresh 86-migration replay/API proof where feasible, and a dated HOLD/ready-for-J-01 verdict. A new Android APK is required before device acceptance, but building/testing that APK belongs to the separate J-01 plan.

- [ ] Run focused tests for each included code group; when a defect is found, add a failing regression, apply the smallest fix, rerun, and request correctness/security review for sensitive changes.
- [ ] Run `npm run verify` with Node 24 and record each constituent gate. Re-run local migration replay and authenticated Auth/PostgREST/Edge-to-RPC checks using the repository's documented disposable-stack harness; preserve exact commands and exit status in the receipt.
- [ ] Review `git diff --check`, explicit staged paths, staged diff and secret scan. Stage the reviewed include paths from the original checkout, the independently reviewed Task 2 ledger, and the candidate receipt update, then commit with a conventional message. Record the commit hash; leave deferred work visible and assigned.
- [ ] Recheck the candidate ledger and beta checklist against that hash. Keep beta/public-test status HOLD until reviewed guidance, signed-device J-01 and release gates pass. Publish the next work order for the basic-wash content packet.

## Handoff

After Task 3, the next plan covers the exact owned-product content packet and governed publication. It requires physical version/ownership evidence and two distinct human content reviewers. J-01 Android proof follows publication; R2–R5 remain separate canonical stage plans. The candidate receipt must identify any still-dirty worktree paths so later agents do not mistake them for candidate source.
