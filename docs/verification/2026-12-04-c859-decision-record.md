# Decision record — root minimatch GHSA-c859-jr93-m5j4 (HOLD)

**Status:** HOLD. No exception is recorded in `docs/verification/dependency-advisory-exceptions.json`; `approvedOn` is NOT set; nothing in this record approves anything. The root gate stays `DEPENDENCY-POLICY-HOLD` with the single finding `ADVISORY-UNEXCEPTED` until either a verified compatible fix lands or the maintainer explicitly approves a time-bounded exception.
**Prepared:** 2026-12-04 (UTC), Node v24.22.3 / npm 11.19.1, from isolated installs of the committed locks.
**Supersedes/consolidates:** the 2026-12-03 proposal (`risk-acceptance-minimatch-c859.md`) plus the remediation trials run on 2026-12-04.

## Advisory (validated against the live GitHub Advisory Database, 2026-12-04)

| Field | Value |
|---|---|
| Advisory | [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) — active (`withdrawn_at: null`) |
| CVE | CVE-2026-140006 |
| Package | minimatch |
| Severity | moderate — CVSS v3 5.4 (`CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:L/A:N`) |
| CWE | CWE-116 (improper encoding or escaping of output) |
| Vulnerable range | `>=7.4.0 <=11.0.7` |
| First patched | 11.0.8 (note: 11.0.1 is the *g3hv* patch and does NOT clear c859) |
| Vector | `minimatch.escape()` output matches more or less than the literal input: a leading `!` becomes negation (allowlist fail-open), a leading `#` becomes a comment (denylist fail-open), an escaped backslash collapses under brace expansion, and `windowsPathsNoEscape + magicalBraces` class-wrapped braces expand. Precondition: an application passing user-controlled text through `escape()` and using the result for an access/filter/exclusion decision. |
| Published | 2026-12-01 |

## Affected copy, paths and surfaces (root tree, installed)

- Installed affected copy: `node_modules/minimatch@10.2.6` (verified in the isolated root install of the committed lock: 939 packages, exit 0).
- Sole consumer chain: `expo@58.0.26 > @expo/fingerprint@0.21.10 (minimatch ^10.2.6) > minimatch@10.2.6`. The root lock's other minimatch specs are `^3.1.x` (below the range) and `^11.0.1` (nested `minimatch@11.0.9` under `@typescript-eslint/typescript-estree`, above the range) — neither is affected.
- Observed audit-graph paths: `expo > @expo/fingerprint > minimatch`, `@expo/fingerprint > minimatch`, and the transitive `minimatch` node.
- Surfaces classified android / production / web through Expo's runtime dependencies (consistent with the existing g3hv exception's classification of the same install).

## What is known about exposure (evidence, not assumption)

1. **StrandCue's own source never uses minimatch.** A full scan of repository source (`*.ts,*.tsx,*.js,*.mjs`) outside `node_modules` finds zero direct references — all repository mentions are in the verification records themselves.
2. **The sole consumer does not reach the vulnerable function.** The installed `@expo/fingerprint@0.21.10` build contains **zero `escape(` call sites**; it only constructs `Minimatch` ignore matchers from repository-controlled ignore paths (type-only references plus `buildPathMatchObjects`), matching with `{ dot: true }` and no `optimizationLevel`.
3. **Inputs are repository-controlled.** Fingerprint ignore paths come from the repository's own config; build inputs are trusted-repository configuration under the signed Android workflow (`workflow_dispatch` only, fixed profile allowlist, `android-release` environment, `npm ci --ignore-scripts`, 60-minute timeout — verified in `.github/workflows/android-build.yml` by the independent security review, which also confirmed the build job `needs: verify`, so the current HOLD itself blocks the signed build path).
4. **Related-Advisory alignment:** the package is not bundled into the Android or web app runtime; it is build/CI tooling.

**Conclusion supported by evidence:** no attacker-controlled input reaches `minimatch.escape()` in this repository's current flows. This is *not established for every Expo-internal/plugin path* — see below.

## Remaining uncertainty

- The inspected call sites (fingerprint's matcher construction; Expo Config/Config-Plugins glob call sites recorded in the EAS review) are not assumed to cover every Expo or third-party plugin path that could run inside `expo fingerprint`/`expo prebuild`.
- Reachability is therefore recorded as **uncertain** (not excluded, not confirmed) — matching the existing g3hv exception's stance on the same install.
- The advisory's impact model requires an application-level allowlist/exclusion decision built from user text; no such usage is identified in this repository.

## Remediation trials already completed (all on 2026-12-04, Node 24.22.3)

| # | Option | Result | Verdict |
|---|---|---|---|
| 1 | Upstream upgrade — scan **all 269** published `@expo/fingerprint` versions (incl. canaries) for a release permitting minimatch 11.x | None do: `^3.0.4` (×95), `^9.0.0` (×81), `^10.2.2` (×87), `^10.2.6` (×6, incl. latest 0.22.0); Expo 58.1.1 (latest) requires fingerprint `^0.22.0` | **No compatible upgrade exists today** |
| 2 | Force `minimatch@11.0.8` via root `overrides` in a scratch copy | `npm install --ignore-scripts` exit 0 (all root copies 11.0.8; engines `20 \|\| >=22`); `npm run export:web` exit 0 | **Technically viable but rejected as-is:** breaks the parent `^10.2.6` semver contract; leaves a new invalid nested copy (`@typescript-eslint/typescript-estree` at 11.0.9); requires root-lock regeneration and Expo-evidence re-verification; native prebuild/fingerprint behavior unproven |
| 3 | Downgrade `@expo/fingerprint` | Older lines request minimatch `^9.0.0` — inside c859's own vulnerable range | Non-starter |
| 4 | Time-bounded exception (proposal `risk-acceptance-minimatch-c859.md`) | Maintainer decision pending | HOLD maintained |

## Exact evidence still needed

**For a compatible fix (preferred path):**
1. An `@expo/fingerprint` (or Expo SDK) release that permits minimatch `>= 11.0.8` — tracked upstream; none exists as of 2026-12-04.
2. When one appears, before removing this HOLD: an isolated `npm ci` of the updated root; the four-tree `npm run audit:dependencies` reporting zero blocking findings; full `npm run verify` under Node 24; a native-side proof that fingerprint/prebuild still behaves (`expo fingerprint`/prebuild dry-run), not only the web export.

**If the maintainer instead approves forcing 11.0.8:**
1. Decision-date fields recorded truthfully in the registry (see the approval-date trap in `risk-acceptance-minimatch-c859.md`: the policy rejects a future `reviewOn` and requires renewal the day after `reviewOn`).
2. Root lock regenerated from the override; `.assistant/tooling/external-claims.json` Expo evidence (manifest/lock/bundled/installed SHA-256) re-verified.
3. Compatibility proof beyond `export:web`: a native prebuild/fingerprint run, plus the `npm ls` invalid-copy inventory of the forced resolution.

**For a time-bounded exception (if the maintainer accepts the risk):**
1. Maintainer approval with truthful decision-date fields (`approvedOn`, `reviewOn`, `expiresOn`; no unilateral `approvedOn`).
2. Exposure evidence of record: items 1–4 in "What is known about exposure" above (repo-source scan = zero direct uses; fingerprint = zero `escape()` call sites; CI control verification; runtime exclusion).
3. Renewal owner and cadence: review-due the day after `reviewOn`; the existing g3hv exception on the same install is already due for renewal on 2026-12-05 UTC (expires 2026-12-10), so a c859 exception approved on/after that date should share the same review window.

## HOLD statement

`GHSA-c859-jr93-m5j4` remains **on HOLD** — unexcepted, no approval claimed — pending either a verified compatible fix (upstream release permitting minimatch `>= 11.0.8`) or the maintainer's explicit approval of a time-bounded exception with the evidence above. The exception registry is unchanged. This record authorizes no policy change.