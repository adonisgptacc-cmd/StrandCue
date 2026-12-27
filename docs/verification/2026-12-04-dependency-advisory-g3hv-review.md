# Dependency advisory review — GHSA-g3hv-75wg-m249 (minimatch)

**Review date:** 2026-12-04
**Reviewer:** StrandCue maintainer (self-review recorded here; independent security review of this disposition is still required before the root gate clears)
**Related exception:** `docs/verification/dependency-advisory-exceptions.json`, advisory `GHSA-g3hv-75wg-m249`.
**Date state:** this review renews `reviewOn` to 2026-12-04. Under the exception policy (`today > reviewOn` ⇒ `EXCEPTION-REVIEW-DUE`), the record becomes **review-due on 2026-12-05 UTC** and expires 2026-12-10. Previously `reviewOn` was 2026-12-03, which made it review-due on 2026-12-04 — the state that triggered this review.

## Advisory (validated against the live GitHub Advisory Database on 2026-12-04)

| Field | Value |
|---|---|
| Advisory | [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) |
| CVE | CVE-2026-118764 |
| Package | minimatch |
| Severity | moderate (GitHub: medium) |
| CWE | CWE-405 (asymmetric resource consumption / amplification) |
| CVSS | v3: 0.0 (vector null) · v4: 6.9 (`CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:N/VI:N/VA:L/SC:N/SI:N/SA:N`) |
| Vulnerable range | `>=7.0.0 <11.0.1` |
| First patch | 11.0.1 |
| Published / updated | 2026-10-30 / 2026-11-04 (GitHub reviewed 2026-10-30) |
| Status | `withdrawn_at: null` (still active) — confirmed on 2026-12-04 |
| Vulnerability class | Denial of service via globparts amplification; an attacker-controlled pattern at optimization level 2 or higher can cause catastrophic backtracking / resource exhaustion. |

## Installed versions and paths (verified from isolated installs on 2026-12-04, Node 24.22.3)

Method: each tree was installed from its committed lockfile with `npm ci --ignore-scripts` in a scratch directory; versions below are the installed copies, not lock metadata alone.

**Root workspaces (939 packages installed)**
- `node_modules/minimatch@10.2.6` — installed at the root, required by `@expo/fingerprint@0.21.10` (`minimatch: ^10.2.6`).
- `@expo/fingerprint@0.21.10` is required on the Android/production/web surfaces through Expo 58.0.26 (`expo` requires fingerprint `^0.21.10`).
- A nested, already-patched `minimatch@11.0.9` also exists under `@typescript-eslint/typescript-estree` (dev tooling, outside g3hv scope since 11.0.1+ is patched).
- Pinned Expo is 58.0.26; the latest published Expo is 58.1.1 (checked 2026-12-04, requires fingerprint `^0.22.0`).

**EAS runner (523 packages installed)**
- `minimatch@10.2.6` nested under `@oclif/core`, `glob` (2 installs).
- `minimatch@9.0.9` nested under `@expo/prebuild-config` and `sucrase` (2 installs).
- All four are within g3hv's vulnerable range (`>=7.0.0 <11.0.1`), and the live `npm audit` of that install reports both minimatch advisories (g3hv + c859) as part of its 15 findings.

**Mutation runner (199 packages installed)**
- Clean audit (0 vulnerabilities) per `mutation-runner-advisory-review.json`; no minimatch finding.

## Reachability

- Root (Expo fingerprint): the inspected fingerprint ignore matcher uses `{ dot: true }`, leaving optimization at its default (below level 2). The vulnerable code path requires an attacker-controlled glob pattern at optimization level 2 or higher. Reachability is **uncertain** — inspected call sites use fixed patterns, but the wider CLI surface is not exhaustively covered.
- EAS runner: all three audited `glob` installs set optimization level 2. The two inspected Expo Config calls use fixed Gradle/Xcode project patterns. Reachability in the wider CLI remains uncertain if a caller allows attacker-controlled patterns.

**Reachability verdict:** uncertain (not excluded, not confirmed).

## Surfaces

Root registry surfaces for `GHSA-g3hv-75wg-m249`: `android`, `production`, `web`. Expo is classified on these surfaces because it is a runtime dependency; fingerprinting is build tooling. Exposure remains uncertain.

## Controls

- Signed Android workflow: manual `workflow_dispatch` dispatch, fixed Android profile allowlist, `android-release` environment, trusted repository configuration.
- Install: lockfile-pinned (`npm ci`), lifecycle scripts disabled (`--ignore-scripts`).
- Job timeout: 60 minutes.
- Exposure bound: minimatch is not bundled into the Android or web app runtime; it is an isolated build/CI tooling dependency. A CLI compromise could affect the manual Android build (which holds `EXPO_TOKEN` and remote credentials).

## Compatible upgrade options (investigated 2026-12-04)

- Patched release: `minimatch@11.0.1` (and later) fixes GHSA-g3hv-75wg-m249.
- **No drop-in compatible upgrade is currently available.** Parent contracts request `minimatch ^10.2.6` (Expo fingerprint), `^10.2.2`/`^10.2.6` (every recent fingerprint release) and `^9.0.4` / `^10.2.x` (EAS runner parents). `11.x` lies outside those semver ranges.
- Upstream scan (npm registry, 2026-12-04): `@expo/fingerprint` has no published release that permits minimatch 11.x — the latest stable 0.22.0 and the 1.0.0 canaries all require `^10.x`. Expo 58.1.1 (latest) requires fingerprint `^0.22.0`, so moving Expo also stays on minimatch 10.x. Moving to 11.x therefore requires upstream validation in Expo / `@expo/fingerprint` / `eas-cli` / `@oclif/core` / `glob` / `sucrase` before it can be adopted without breaking builds.
- **Tested option (not adopted):** forcing `minimatch@11.0.8` with a root `overrides` entry in a scratch copy of the repository installs cleanly (all root copies 11.0.8; engines `20 || >=22`, compatible with Node 24) and `npm run export:web` exits 0 — but it violates the parent `^10.2.6` semver contract, leaves a new invalid nested copy (`@typescript-eslint/typescript-estree` at 11.0.9, outside the advisory range but a lock-consistency wart), and leaves the native prebuild/fingerprint behavior unproven. Recorded as evidence for the maintainer decision on GHSA-c859-jr93-m5j4; not applied.
- npm's suggested changes (Expo 52.0.49, EAS 13.4.2) are major downgrades and are not a path forward.

## Disposition

**Maintain the existing exception.** The vulnerability is real but reachability is uncertain, the affected packages are confined to isolated build/CI tooling (not app runtime), controls are in place (manual dispatch, allowlist, pinned lock, `--ignore-scripts`, bounded timeout), and no compatible patch exists within current parent semver contracts.

**Required follow-up:**
1. Recheck upstream (Expo, `@expo/fingerprint`, `eas-cli`, `glob`, `sucrase`, `@oclif/core`) for a minimatch 11.x-compatible release; remove this exception once a compatible patched version is adoptable.
2. Re-run `npm run audit:dependencies` under Node 24 after any change.
3. **Independent security review of this disposition is required** before the root dependency gate can be considered fully cleared.

**Dates:** reviewed 2026-12-04; `reviewOn` renewed to 2026-12-04; the record becomes **review-due on 2026-12-05 UTC** (the policy requires renewal the day after `reviewOn`); `expiresOn` 2026-12-10. Span from approval (2026-11-20) to expiry is 20 days.
