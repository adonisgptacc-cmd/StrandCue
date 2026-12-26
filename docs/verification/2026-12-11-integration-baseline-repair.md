# StrandCue integration-baseline repair, 11 December 2026

**Release disposition: unchanged — HOLD.** This slice repairs the local integration baseline only:
the Android candidate verifier and the four-tree dependency policy, verified under Node 24 in an
isolated checkout. It makes no release, device, hosted or public claim.

## Checkout and base

- Isolated worktree: `C:\Users\ABADO\.codex\worktrees\int-baseline\StrandCue`
- Branch: `codex/integration-baseline-2026-12-11`, created from the verified Desktop HEAD
  `389ea7d130adb92e26d5352dcbd97cdc905269e6` (`claude/voice-and-positioning-2026-12-05`).
- Toolchain: Node v24.22.3 (fnm), npm 11.19.1, `VITEST_MAX_WORKERS=1` for the full suite.

## Preservation (nothing was lost, originals untouched)

All five source trees were inventoried (HEAD, branch, dirty paths) and preserved before any
change: tracked patches and untracked-file copies live in a private recoverable archive outside
every repository, together with the repair ledger, run logs and audit JSONs. The Desktop tree,
`C:/scb/st1`, `C:/scb/basic-wash-journey`, `C:/scb/verifier-scratch`, the ca60 checkout and the
historical `C:/scb/candidate-4b40d6b` were left exactly as found. No combined integration
checkout was found; the audit's checkout table lists none and the registered worktree list shows
only prunable increment registrations.

## What was carried (inspected diffs, then applied)

1. Verifier, from `C:/scb/verifier-scratch` (aab1eb1 dirty set): the expectation-parameterized
   shared verifier (`verify-android-artifact.ts`), the internal-verifier caller update, the
   shared test suite, and the full candidate wrapper + test (Desktop's untracked copies are
   shorter by 86/247 lines). Commit `99b4bec`.
2. Dependency policy, from ca60 (bee1455 dirty set): root/worker/runner overrides, audit CLI
   fail-closed hardening, policy tests, advisory review records and the cross-spawn/c859 decision
   documents. Manifests were edited in this tree and all four lockfiles regenerated locally
   rather than copying ca60 locks (different base). Commit `46c6247`.
3. Evidence recovery in `.assistant/tooling/external-claims.json`: field-by-field
   re-verification after the lock regeneration; only `lockSha256` changed; `checked_at`
   2026-12-11; the claim sentence states exactly what is true today. Committed with the final
   state. Follows the recorded ca60 recovery procedure.

Out of scope and preserved only: Shelf/Tools repairs (st1), Basic Wash and Edge/Passport work
(basic-wash-journey), website/waitlist and backup-rehearsal dirty state (Desktop).

## Verifier reconciliation (red → green)

Reproduced in the isolated tree at the base + Desktop's untracked wrapper/test, exactly matching
the 2026-12-10 audit:

| Check | Before | After |
|---|---|---|
| `npx tsc --noEmit` (root) | exit 2, 9 errors (2 wrapper + 7 test) | exit 0 |
| Candidate verifier test | 3 failed / 1 passed | pass |
| Candidate + shared + internal suites | — | 90/90 pass |

The fix is coherent by construction: the wrapper targets the newer shared interface that only
existed in the scratch tree; the shared API change adds optional `apkSha256` and
`nativeLibraryNames` to expectations, parameterizes the validate/inspect helpers, keeps
`LEGACY_EXPECTATION` as the legacy entry point, and makes the candidate CLI require an explicit,
complete identity record that fails closed (`CANDIDATE_IDENTITY_INCOMPLETE`) before any APK
inspection. Source revision, signer (observed vs expected now both printed), APK digest, ABI set
and native ZIP inventory all remain fail-closed. The 4b40d6b profile appears only as a frozen
test fixture; the CLI has no default identity and a dedicated test asserts it never falls back.
No real APK artifact check was performed in this slice, so no APK provenance record is due.

## Dependency policy, four trees

The original advisory (GHSA-ghv9-86vm-4v8m) was superseded by the vendor follow-up
GHSA-w3gc-668g-rf8f (High 8.1, CVE-2026-137197, published 2026-11-28) covering >= 7.0.0 < 7.1.1,
so the ca60 pin of 7.1.0 sat inside the affected range. cross-spawn is now overridden to 7.1.1 in
root, eas-runner and mutation-runner, and the resolved versions were verified on disk
(workers/account-deletion installs none). The mutation runner's minimatch override moved
11.0.9 → 11.0.10, clearing GHSA-3924-r96c-gp9w (low) outright; its live audit is clean. The EAS
review was refreshed against the regenerated lock with a live npm audit graph and now reviews 8
advisories, including the new GHSA-c6wh-w8c3-cv3g (glob ignore bypass; the 14.x fix remains
rejected per the 2026-12-01 disposition's parent-range trial). Review windows:
reviewedOn 2026-12-11, recheckOn 2026-12-18, expiresOn 2026-12-25.

`npm run audit:dependencies` (exit 1): findings 13 → 2, both at root, both decision gates on the
same `minimatch@10.2.6` install (`expo > @expo/fingerprint`):

- `EXCEPTION-DATE` — GHSA-g3hv-75wg-m249 exception expired 2026-12-10. Decision needed: renew
  with truthful dates or land a compatible fix.
- `ADVISORY-UNEXCEPTED` — GHSA-c859-jr93-m5j4 (moderate, CVE-2026-140006, first patched 11.0.8;
  no compatible `@expo/fingerprint` release exists as of the 2026-12-04 scan of all 269
  releases). Decision needed: an explicit, time-bounded maintainer exception with truthful dates
  and the recorded evidence, or deferral until upstream fixes it. The decision record forbids
  unilateral registry edits, and none were made.

Per-tree verdicts: root HOLD (the two findings above), workers/account-deletion PASS,
tools/eas-runner PASS (16 moderate, 8 reviewed), tools/mutation-runner PASS.

## Verification results (Node 24.22.3, one Vitest worker)

| Check | Result |
|---|---|
| `npm run verify` | exit 1 at `check:expo` (below); every step before it passed |
| `check:runtime` | PASS |
| `npm run typecheck` (domain + mobile) | exit 0 |
| `npm run lint` | exit 0 |
| `npm run test:coverage` | 5,718 passed / 59 skipped / 0 failed, 304 files; coverage: stmts 91.22%, branch 85.02%, funcs 92.07%, lines 94.06% |
| `npm run audit:control-plane` | METADATA-PASS (exit 0) after the evidence refresh |
| `npm run export:web` | exit 0 |
| `npm run check:expo` | exit 1 — the live SDK mapping expects react-native 0.88.2 while the installed expo@58.0.26 bundled map (and this tree's manifest/lock/installed set) pin 0.88.1. Same open item the 2026-12-10 audit recorded. The two version authorities agree only from expo 58.1.2, whose bundled map also bumps ~10 expo-* modules; that is an SDK upgrade outside this slice's scope. |
| `npm run audit:dependencies` (run directly, as verify short-circuits) | exit 1, the two root decision blockers above |
| Focused verifier + policy tests at final state | 201/201 pass (90 verifier + 111 policy) |

An interim full run with react-native 0.88.2 installed produced identical green results (5,718/0,
control-plane pass, export pass); the bump was reverted so the installed set agrees with the
installed SDK's own frozen map, which the repository's evidence collector verifies.

## Explicitly out of scope / not evidenced

No push, merge, deploy, EAS dispatch, credential change or hosted-database operation. CI-only
checks (branch protection, GitHub Actions) and signed-device evidence are untouched; the local
verify gate is not release certification. The known open items beyond this slice: the two root
dependency decisions, the expo 58.1.2 alignment, and every release/device gate in the beta
checklist — release stays HOLD.
