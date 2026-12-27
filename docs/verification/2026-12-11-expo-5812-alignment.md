# Expo 58.1.2 SDK alignment, 11 December 2026

**Release disposition: unchanged — HOLD.** This slice aligns the mobile graph to the Expo 58.1.2
bundled-module set and refreshes the Expo claim evidence. It makes no release, device, hosted or
public claim, and leaves the two root minimatch maintainer decisions exactly where the
2026-12-11 integration-baseline repair recorded them.

## Checkout and base

- Isolated worktree: `C:\Users\ABADO\.codex\worktrees\expo-sdk-alignment\StrandCue`
- Branch: `codex/expo-sdk-alignment-2026-12-11`, created from the clean integration baseline
  `aa9a2cc4ff2cd3f06504c5297291ad2d5004da30` (`codex/integration-baseline-2026-12-11`).
  The baseline worktree (`int-baseline`), the Desktop tree and every archive stayed untouched.
- Toolchain: Node v24.22.3 (fnm), npm 11.19.1. One Vitest worker via `--maxWorkers=1`
  (the receipt-vocabulary env var `VITEST_MAX_WORKERS` is not read by vitest 5.0.5; the flag
  was used directly, and heavy checks ran serially).

## Candidate evaluation and alignment

`expo@58.1.2` was evaluated first: its `bundledNativeModules.json` was fetched from the registry
(`npm pack expo@58.1.2`) before any manifest edit. Every mobile dependency was compared against
that map; the aligned set is exactly:

| Package | Before | After (58.1.2 bundled map) |
|---|---|---|
| expo | 58.0.26 | 58.1.2 |
| react-native (mobile + root devDep) | 0.88.1 | 0.88.2 |
| expo-crypto | 58.0.8 | 58.0.9 |
| expo-file-system | ~58.0.13 | ~58.0.17 |
| expo-notifications | ~58.1.9 | ~58.1.11 |
| expo-router | 58.0.32 | 58.0.35 |
| expo-secure-store | 58.0.3 | 58.0.4 |
| expo-sharing | 58.0.23 | 58.0.24 |
| expo-status-bar | 58.0.5 | 58.0.6 |
| react-native-screens | 4.30.1 | 4.31.0 |

React, react-dom, reanimated 4.7.1, safe-area-context 5.11.1, react-native-web 0.21.4, worklets
0.13.0 and eslint-config-expo ~58.0.4 already satisfied the map and were not touched. One
upstream contract change worth recording: `@react-native-masked-view/masked-view` left the
installed tree because expo-router 58.0.35 moved it to an optional peer dependency; nothing in
the repository imports it, and if a future screen uses `MaskedView` it must be added as a
direct dependency. No other workspace pins expo or react-native. The root lockfile was
regenerated with `npm install`
(exit 0, 934 packages added in the fresh worktree; `@expo/fingerprint` moved 0.21.10 → 0.22.0).

## Fresh-install verification

All `node_modules` trees were removed and reinstalled strictly from the regenerated lockfile
with `npm ci` (exit 0). Installed versions were re-read from disk and match the manifest and
lock for every aligned package. `npm ci` did not modify the manifests or the lockfile. The
installed `expo@58.1.2` bundled map, the live `expo install --check`, the manifest, the
lockfile and the installed tree now agree: `check:expo` reports "Dependencies are up to date"
(exit 0) both from `apps/mobile` and via the root `npm run check:expo`. At the baseline this
gate exited 1 (live mapping expected react-native 0.88.2 against the 58.0.26 bundled map).

## Claim evidence

`.assistant/tooling/external-claims.json` `expo-compatible-sdk` was refreshed only after the
manifest, lockfile and fresh install agreed: `expoVersion` 58.1.2 with the four recomputed
SHA-256 hashes (manifest `c5380b5b…`, lock `27d334c4…`, bundled map `90a13c66…`, installed set
`8d2073bc…`), `checked_at` 2026-12-11, and a claim sentence stating exactly what was run.
`npm run audit:control-plane` went from HOLD (`CLAIM-EVIDENCE`) to **METADATA-PASS (exit 0)**.

## Local smokes

| Smoke | Result |
|---|---|
| `npx expo config --type public` (apps/mobile) | exit 0, config parsed under 58.1.2 |
| `@expo/fingerprint` CLI (`bin/cli.js apps/mobile`) | exit 0, fingerprint `506373f22dc122f8097d08e538b68b302e94d1cf` |
| `npm run export:web` | exit 0 (3 files exported) |

## Root minimatch advisories after the upgrade

The realignment did **not** resolve either root decision advisory. `@expo/fingerprint@0.22.0`
(latest published, and the version Expo 58.1.2 bundles) still requires `minimatch ^10.2.6`;
minimatch 11.0.8+ remains outside the parent range, and the only npm-audit `fixAvailable` is a
semver-major downgrade to `expo@52.0.49` (rejected). npm `ls` resolves the affected copy at:

- `expo@58.1.2 > @expo/fingerprint@0.22.0 > minimatch@10.2.6` (top-level root `node_modules/minimatch`)

The root audit view reports three minimatch advisories:

1. **GHSA-g3hv-75wg-m249** (moderate, >=7.0.0 <11.0.1, patched 11.0.1) — exception present but
   expired 2026-12-10 → `EXCEPTION-DATE`. Maintainer decision unchanged: renew with truthful
   dates or land a compatible fix (none exists).
2. **GHSA-c859-jr93-m5j4** (moderate, >=7.4.0 <=11.0.7, patched 11.0.8) — no exception →
   `ADVISORY-UNEXCEPTED`. Maintainer decision unchanged: explicit time-bounded exception or
   continue HOLD until upstream adopts minimatch 11.x.
3. **GHSA-3924-r96c-gp9w** (low, >=11.0.6 <=11.0.9) — observed at
   `@typescript-eslint/typescript-estree > minimatch@11.0.9`; that lock entry is byte-identical
   to the baseline lockfile, so this is pre-existing, and low severity does not gate the policy.

No exception was added, renewed or removed; the registry is byte-for-byte the baseline's.

## Verification results (Node 24.22.3, one Vitest worker)

| Check | Result |
|---|---|
| Focused verifier suites (candidate + shared + internal) | 90/90 pass |
| Focused policy suites (dependency-policy, runner-dependency-policy, runner-dependency-refresh, runtime-policy) | 147/147 pass |
| `npm run check:expo` | exit 0 |
| `npm run audit:control-plane` | METADATA-PASS, exit 0 |
| `npm run audit:dependencies` (run directly, as verify short-circuits) | exit 1 — root HOLD on the two maintainer decisions above; workers/account-deletion PASS, tools/eas-runner PASS (16 moderate, 8 reviewed), tools/mutation-runner PASS |
| `npm run verify` | exit 1 at the final step (`audit:dependencies`); every step before it passed |
| `test:coverage` (inside verify) | 5,718 passed / 59 skipped / 0 failed, 304 files; coverage stmts 91.22%, branch 85.02%, funcs 92.07%, lines 94.06% |

## Explicitly out of scope / not evidenced

No push, merge, deploy, EAS dispatch, credential change or hosted-database operation. The local
verify gate is not release certification. Open items beyond this slice: the two root minimatch
maintainer decisions, and every release/device gate in the beta checklist — release stays HOLD.
