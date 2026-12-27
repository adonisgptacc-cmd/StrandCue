# Fingerprint minimatch 11.0.12 override — minimal adoption candidate, 12 December 2026

**Status: adoption candidate prepared — release stays HOLD.** No push, deployment, EAS dispatch
or hosted change. Registry (`docs/verification/dependency-advisory-exceptions.json`) and
`.assistant/**` metadata untouched, pending explicit authorization.

## Candidate

- Worktree: `C:\Users\ABADO\AppData\Local\Temp\opencode\strandcue-fingerprint-adoption`
  (branch `claude/fingerprint-minimatch-adoption-2026-12-12`, created from clean Expo baseline
  `04b595cf2e1b83874e0ec2c2c976cbccdbfa9a9e`). The earlier trial worktree
  (`%TEMP%\opencode\strandcue-fingerprint-trial`) was preserved untouched.
- Toolchain: Node v24.22.3 (fnm), npm 11.19.1 — every command.
- `package.json`: one line added to the existing `overrides` block —
  `"@expo/fingerprint": { "minimatch": "11.0.12" }` (scoped to fingerprint only).
- `package-lock.json`: **6 insertions / 6 deletions, two entries only**:
  1. `node_modules/minimatch` 10.2.6 → 11.0.12 (version, resolved, integrity; deps gain
     `@isaacs/nonrecursive-glob-match ^1.1.0`, brace-expansion range `^5.0.8` → `^5.0.12` —
     installed 5.0.12 satisfies both; engines `18 || 20 || >=22` → `20 || >=22`).
  2. `node_modules/@isaacs/nonrecursive-glob-match` (version unchanged 1.1.0): `"dev": true`
     removed — the same package was already locked via the dev-only
     `@typescript-eslint/typescript-estree > minimatch@11.0.9` chain and now also serves the
     production path (`@expo/fingerprint > minimatch@11.0.12`), so npm reclassified it.
- **No other package version changed.** No TypeScript-ESLint deduplication, no babel/metro
  churn, eslint minimatch copies stay 3.1.5, typescript-estree copy stays 11.0.9.

## Why not the trial's regeneration path

The trial (`strandcue-fingerprint-trial`) reached minimatch 11.0.12 by a delete-and-regenerate
flow whose lockfile diff vs baseline is 194 changed / 60 added / 38 removed entries — including
`@react-native/*` 0.88.2 → 0.86.3 downgrades, metro nested 0.87.3 → 0.84.6,
hermes-parser 0.36.1 → 0.25.1, `ignore` 5.3.2 → 7.0.17, `eslint-visitor-keys` 5.0.1 → 3.4.3,
`globals` 16.5.0 → 14.0.0, `react-is` 18.3.1 → 16.13.1, `brace-expansion` 5.0.12 → 5.1.4, and
removal of `@typescript-eslint/typescript-estree/node_modules/minimatch@11.0.9` (the
TypeScript-ESLint dedupe). That churn re-resolves every floating range and flips hoisting
decisions in the runtime bundling surface; it is not required by the override.

## Lockfile update mechanics (verified empirically)

1. Null test: plain `npm install` on the untouched baseline lockfile — exit 0, lockfile
   byte-identical (SHA-256 `4555724DEF…` before and after). The committed lockfile is
   idempotent under npm 11.19.1.
2. With the override added, plain `npm install` reported "up to date" in 16s and **did not
   apply the override** (lockfile v3 records no `overrides` in the root entry; `npm ls` showed
   the edge invalid: `"11.0.12" from node_modules/@expo/fingerprint`).
3. `npm update minimatch` applied the scoped override with the minimal 12-line diff above —
   the smallest reproducible path. (`npm install` after that stays "up to date".)

## Verification (Node 24.22.3, npm 11.19.1, heavy jobs serial, one Vitest worker)

| Check | Command | Exit | Result |
|---|---|---|---|
| Fresh install | `npm ci` | 0 | lockfile byte-identical after (`B2D946F9…`); only remaining npm note is the pre-existing low 3924 finding on the nested 11.0.9 copy |
| Fingerprint inventory | file-by-file SHA-256 of `node_modules/@expo/fingerprint` | 0 | 119 files, tree hash `b74736ab…` — **byte-identical to baseline** |
| Resolved versions | inventory + `npm ls` | 0 | root minimatch 11.0.12 (`overridden: true` on the fingerprint edge); eslint copies 3.1.5 ×4 and typescript-estree 11.0.9 unchanged; expo 58.1.2 / RN 0.88.2 / @babel/core 7.29.7 unchanged |
| Fingerprint smoke ×2 | `node node_modules/@expo/fingerprint/bin/cli.js apps/mobile` | 0, 0 | hash `02c376f020508281cf091fa987d2a3f0592202f7` before and after — **hash-stable** |
| Expo compatibility | `npm run check:expo` | 0 | "Dependencies are up to date" |
| Web export | `npm run export:web` | 0 | 5 bundles + 3 files into gitignored `dist/` |
| Android prebuild | `npx expo prebuild --platform android --no-install` (apps/mobile) | 0 | "Finished prebuild"; package.json untouched; disposable `apps/mobile/android/` deleted afterwards |
| Focused tests | `npx vitest run --maxWorkers=1` over tooling suites: dependency-policy, audit-dependencies-cli, lock-agreement, workspace-manifests, expo-sdk-evidence, runner-dependency-policy, runner-dependency-refresh, runtime-policy, line-endings | 0 | 9 files, **271/271 passed** |
| Dependency audit | `npm run audit:dependencies` | 1 | root summary `moderate: 0` — **both root advisories cleared**; root HOLD carries only the stale registry entry: `EXCEPTION-DATE` + `EXCEPTION-STALE` on GHSA-g3hv-75wg-m249; workers/account-deletion, eas-runner, mutation-runner all PASS |
| Control plane | `npm run audit:control-plane` | 1 | `CLAIM-EVIDENCE` — see below |

Note: the fingerprint CLI hash is checkout-path-sensitive; the alignment doc's `506373f2…`
was recorded in a different worktree path. The meaningful evidence here is hash stability
across the override within this worktree.

## Gate outcomes and the two pending metadata decisions

With minimatch 11.0.12 installed, the root audit report no longer contains
GHSA-g3hv-75wg-m249 or GHSA-c859-jr93-m5j4. Both remaining root findings concern the registry
entry itself, not any live vulnerability:

1. **Retire the expired g3hv entry.** `docs/verification/dependency-advisory-exceptions.json`
   holds exactly one entry: `GHSA-g3hv-75wg-m249` (approvedOn 2026-11-20, reviewOn 2026-12-04,
   expiresOn 2026-12-10, moderate, reachable uncertain, the three observed path tuples with
   surfaces android/production/web). The policy now flags it `EXCEPTION-DATE`
   (scripts/dependency-policy.ts:565-575, entry validated unconditionally) and
   `EXCEPTION-STALE` (line 789-794: "Exception no longer matches an observed advisory").
   Deleting that single entry (making the registry `[]`) would take the root to zero findings
   → `DEPENDENCY-POLICY-PASS`. **No c859 entry exists and none is needed; no exception is
   justified for either cleared advisory.** Edit pending explicit authorization.
2. **Refresh the Expo claim evidence.** `.assistant/tooling/external-claims.json`
   `expo-compatible-sdk` records `lockSha256 27d334c4…` and a claim sentence stating the
   minimatch@10.2.6 path "remains inside the affected ranges". The live tree now yields
   `lockSha256 0f1301b0a6a39f56bc38b6f14274cc13178ca9d2f7f1a2fb1e32a01551d03521`
   (manifest `c5380b5b…`, bundled map `90a13c66…` and installed-set `8d2073bc…` hashes all
   verified unchanged), so the gate reports `CLAIM-EVIDENCE` ("Expo claim requires matching
   current installed SDK evidence"). Refresh = recompute the lock hash for the candidate
   lockfile, update the claim sentence (minimatch 11.0.12 via the scoped override; advisories
   cleared) and `checked_at`. **`.assistant/**` is protected — edit pending explicit
   authorization.** The `.assistant/audits/` T3 ledger entry likewise stays unwritten.

## Constraints honored

Release HOLD; no push, merge, deploy, EAS dispatch, credential or hosted-database change; the
original trial worktree preserved; the registry, dependency policy, runner review files and
`.assistant/**` untouched. The local verify gate is not release certification.
