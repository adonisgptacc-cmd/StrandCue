# Root minimatch maintainer decision — GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4

**Prepared:** 2026-12-12
**Source checkout:** clean worktree `C:\Users\ABADO\.codex\worktrees\expo-sdk-alignment\StrandCue` at `04b595cf2e1b83874e0ec2c2c976cbccdbfa9a9e` (branch `codex/expo-sdk-alignment-2026-12-11`, working tree clean, HEAD verified during every command batch).
**Runtime:** Node v24.22.3 (fnm), npm 11.19.1 — matches the `>=24 <25` engines contract.
**Status:** decision preparation only. The exception registry (`docs/verification/dependency-advisory-exceptions.json`), dependency policy, package manifests and lockfiles were **not modified**. Release stays **HOLD**; no push, deployment, EAS dispatch or hosted changes.

## 1. Gate result (`npm run audit:dependencies`, fresh run)

```
DEPENDENCY-POLICY-HOLD  findingCount=2  codes=[EXCEPTION-DATE, ADVISORY-UNEXCEPTED]
root:                    HOLD  (2 findings)  summary {critical:0, high:0, moderate:3, reviewedAdvisories:1}
workers/account-deletion PASS
tools/eas-runner         PASS  (16 moderates under the separate runner review policy, 8 reviewed advisories)
tools/mutation-runner    PASS
```

Raw root report (`npm audit --include=dev --json`, lockfile-derived): exactly three moderate entries — the chain hops `expo` → `@expo/fingerprint` → `minimatch`. The minimatch entry carries three advisories:

| Advisory | Severity | Vulnerable range | Fixed | Notes |
|---|---|---|---|---|
| GHSA-g3hv-75wg-m249 (CVE-2026-118764) | moderate | `>=7.0.0 <11.0.1` | 11.0.1 | globparts amplification DoS; needs attacker-controlled pattern at `optimizationLevel >= 2`; CWE-405; CVSS v4 6.9 (VA:L only) |
| GHSA-c859-jr93-m5j4 (CVE-2026-140006) | moderate | `>=7.4.0 <=11.0.7` | 11.0.8 | `escape()` output matches more/less than the literal input (4 behaviors); CWE-116; CVSS v3.1 `AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:L/A:N`; explicitly not RCE/DoS; published 2026-12-01 |
| GHSA-3924-r96c-gp9w (CVE-2026-141514) | **low** | `>=11.0.6 <=11.0.9` | 11.0.10 | proto-key cache-key weighting bypass; CWE-1321; published 2026-12-04; applies only to the nested dev-tooling copy 11.0.9; policy ignores low severity |

Advisory facts validated against OSV / GitHub Advisory Database on 2026-12-12.

## 2. Resolved path and installed versions (verified from the committed lockfile)

- `apps/mobile` (production, platforms `android` + `web`) → `expo@58.1.2` (runtime dependency) → `@expo/fingerprint@^0.22.0` → resolved `@expo/fingerprint@0.22.0` (declares `minimatch: ^10.2.6`) → hoisted root `minimatch@10.2.6`.
- Unaffected nested copies: `minimatch@3.1.5` under eslint/@eslint/eslintrc/eslint-config-expo (outside both ranges) and `minimatch@11.0.9` under `@typescript-eslint/typescript-estree` (outside g3hv/c859; inside the low-severity 3924 range).
- No workspace manifest declares `minimatch` directly; root production dependencies are `zod` only.

## 3. Evidence on actual StrandCue exposure

- **g3hv (DoS):** the only minimatch consumer in the root tree is `@expo/fingerprint`'s ignore matcher (`build/Path.js`: `new Minimatch(path, minimatchOptions)` + `.match()`). Upstream's own mitigation note in the 0.22.0 tarball (`build/Options.js`, verified from the registry tarball, not the local install) states the matcher uses `{ dot: true }` at the default `optimizationLevel` of 1 and that "the vulnerable preprocessing requires optimizationLevel >= 2, which fingerprint config does not expose". Patterns are repository-controlled (ignore files/config), not attacker input; CI installs are lockfile-pinned with `--ignore-scripts` and bounded timeouts. npm still classifies the surfaces as android/production/web because expo is a runtime dependency of apps/mobile; actual fingerprinting is Node-side build tooling. Minimatch is not bundled into the Android or web app runtime (no app-source imports of fingerprint or minimatch anywhere in `apps/mobile/src`, `packages/*`).
- **c859 (escape contract):** `escape()` is not called anywhere in the 0.22.0 build; no StrandCue app code or repository script passes user-controlled text through `minimatch.escape()` into an access, filter or exclusion decision. The advisory's impact scenarios (allowlist/denylist escapes around user-supplied file names) have no counterpart in this repository.
- **Reachability verdict:** recorded as `uncertain` in the registry (conservative; not excluded for the wider CLI surface), with the inspected call sites fixed-pattern and default-option. This matches the 2026-12-04 review and remains the honest label.
- Tuple match proven: a policy simulation (section 6) shows the registry's exact path/surface tuples `[expo, @expo/fingerprint, minimatch]`, `[@expo/fingerprint, minimatch]`, `[minimatch]` × `[android, production, web]` are what the policy observes for **both** advisories today.

## 4. Upstream remediation recheck (2026-12-12)

- `@expo/fingerprint` dist-tags: `latest` **0.22.0** (`minimatch ^10.2.6`), `next` **0.23.0** (also `^10.2.6`), canary 2026-12-02. No release accepts minimatch 11.x.
- `expo` dist-tags: `latest` **58.1.3** (still requires fingerprint `^0.22.0`), `next` 59.0.1.
- `minimatch`: `latest` **11.0.12** (engines `20 || >=22`); 11.0.8 (c859 fix) and 11.0.10 (3924 fix) exist. A single `>= 11.0.10` — 11.0.12 preferred — clears all three advisories.
- npm's suggested fix remains "expo 52.0.49 (major downgrade)" — rejected, consistent with the 2026-12-04 review.

**Conclusion: still no compatible upstream release.** The Expo alignment checkout's pinned set (expo 58.1.2 + fingerprint 0.22.0 + minimatch 10.2.6) is the newest supported graph and it remains on the vulnerable line.

## 5. Compatible fix candidate (not applied — approval required)

**Candidate:** a scoped root override in `package.json`:

```json
"overrides": {
  "@expo/fingerprint": { "minimatch": "11.0.12" }
}
```

This differs from the globally-tested option in the 2026-12-04 review (which forced *every* minimatch, including eslint's `^3.1.5` copies, to 11.0.8 — and 11.0.8 would still carry the low-severity 3924). Scoping the override to `@expo/fingerprint` fixes the only affected production-graph copy, leaves the eslint 3.1.5 copies untouched, and leaves the typescript-estree 11.0.9 wart unchanged (it is outside the root decision; it clears when @typescript-eslint bumps, or with an unscoped override if the maintainer prefers).

**Tests needed to validate the override before adoption:**

1. Scratch copy: regenerate the lockfile with the scoped override; `npm ci --ignore-scripts`; assert fingerprint's minimatch resolves to 11.0.12 and eslint copies stay 3.1.5.
2. Delete both exception entries, then `npm run audit:dependencies` under Node 24 must print `DEPENDENCY-POLICY-PASS`.
3. `npm run verify:offline` (check:runtime, typecheck, lint, test:coverage, audit:control-plane, export:web) — proves eslint/dev tooling and the web export are unaffected by the override.
4. Fingerprint smoke, twice, hash-stable: `node node_modules/@expo/fingerprint/bin/cli.js apps/mobile` (standalone binary; the SDK 58 CLI has no `fingerprint` subcommand) — exit 0, identical JSON hash before and after the override.
5. `npm run check:expo` (`expo install --check`).
6. Optional, only with maintainer approval for a local build: an Android prebuild/config-plugin smoke to confirm prebuild glob handling is unchanged (no EAS dispatch).

## 6. Gate simulation of the proposed exception maintenance (read-only proof)

The committed policy module (`scripts/dependency-policy.ts`) was imported in a scratch Node script against today's real root audit report and a *hypothetical* registry. Nothing in the repository was edited.

| Scenario | Registry | Result |
|---|---|---|
| S1 control | committed registry as-is | `EXCEPTION-DATE` (g3hv expired 2026-12-10) + `ADVISORY-UNEXCEPTED` (c859) — exactly reproduces the real gate output |
| S2 | g3hv renewed to `expiresOn 2027-01-11` + c859 entry added (same tuples) | **zero findings → root PASS** |
| S3 | c859 added, g3hv left expired | `EXCEPTION-DATE` persists → still HOLD |
| S4 control | wrong tuples (`[minimatch]` × `[development]`) | tuple mismatches correctly caught (`ADVISORY-PATH-UNREVIEWED`, `ADVISORY-SURFACE-UNREVIEWED`, `EXCEPTION-TUPLE-STALE`) |

## 7. Decision brief (two rows)

| | GHSA-g3hv-75wg-m249 | GHSA-c859-jr93-m5j4 |
|---|---|---|
| **Resolved path** | `apps/mobile` (production) → `expo@58.1.2` → `@expo/fingerprint@0.22.0` (`^10.2.6`) → `minimatch@10.2.6`; vulnerable `>=7.0.0 <11.0.1`, first patch 11.0.1 | Same chain and installed copy; vulnerable `>=7.4.0 <=11.0.7`, first patch 11.0.8; published 2026-12-01, after the last registry review (2026-12-04), so it has no exception entry |
| **Exposure evidence** | Build tooling only: sole consumer is fingerprint's ignore matcher with repo-controlled patterns at default `optimizationLevel` (1); upstream source states the vulnerable path needs ≥2 and is not exposed; not bundled in Android/web runtime; policy surfaces android/production/web via expo's runtime-dep classification; reachability recorded `uncertain` | `escape()` unused anywhere in the 0.22.0 build and in StrandCue code; no user-controlled text reaches `escape()` in an access decision; CVSS precondition (`PR:L` + escape-based allow/deny list) absent; same policy surfaces |
| **Compatible fix** | None adoptable upstream today (fingerprint 0.22.0/0.23.0 pin `^10.2.6`; Expo 58.1.3 requires `^0.22.0`). Candidate: scoped override `@expo/fingerprint → minimatch 11.0.12` with the section 5 validation suite | Same. Any fix `>= 11.0.10` (11.0.12 preferred) also clears the low-severity GHSA-3924 nested finding |
| **Keep HOLD** | Gate red: `EXCEPTION-DATE` (exception expired 2026-12-10). `npm run verify` and `verify:release-preflight` fail; the 04b595c Expo-aligned release candidate cannot clear its dependency gate. No added exposure (release already held) — the cost is continued release blockage | Gate red: `ADVISORY-UNEXCEPTED` (moderate with no reviewed exception). Same release blockage; finding persists daily until fixed or excepted |
| **Time-bounded exception** | Renew the existing entry (dates only: `reviewOn 2026-12-26`, `expiresOn 2027-01-11`): gate returns to PASS (simulated S2); review-due cycle resumes 2026-12-26; risk unchanged (same installed tree, documented acceptance) | Add a new entry with the identical tuples: gate PASS (simulated S2). Renewal alone is insufficient — S3 shows both entries must be renewed/added together |

## 8. Proposed exception (exact scope — requires explicit maintainer approval)

Both changes land together in `docs/verification/dependency-advisory-exceptions.json`:

1. **GHSA-g3hv-75wg-m249 (renewal):** keep `packages`, `severity: moderate`, `reachable: "uncertain"`, `owner`, `approvedOn: 2026-11-20` unchanged; set `reviewOn: "2026-12-26"`, `expiresOn: "2027-01-11"`; refresh `assessment`/`upgradePath` with the 2026-12-12 evidence (upstream still `^10.x` through fingerprint 0.23.0-next; minimatch 11.0.12 available; c859 co-exception added).
2. **GHSA-c859-jr93-m5j4 (new entry):**
   - `packages`: `["@expo/fingerprint","minimatch"]`, `["expo","@expo/fingerprint","minimatch"]`, `["minimatch"]` — each with `surfaces: ["android","production","web"]` (exact observed tuples, proven by S2/S4).
   - `severity: "moderate"`, `reachable: "uncertain"`.
   - `assessment`: minimatch 10.2.6 remains installed through Expo fingerprinting (expo 58.1.2 → @expo/fingerprint 0.22.0 `^10.2.6`). The advisory breaks `escape()`'s literal-match contract; `escape()` is unused in the fingerprint 0.22.0 build and no StrandCue code passes user-controlled text through it into an access decision. Surfaces follow npm's runtime-dependency classification; fingerprinting is Node-side build tooling.
   - `mitigation`: patterns are repository-controlled; minimatch is not bundled into the Android or web app runtime; CI installs are lockfile-pinned with `--ignore-scripts` and bounded timeouts; the vulnerable `escape()` path is unused in the root tree.
   - `owner: "StrandCue maintainer"`, `approvedOn: "2026-12-12"`, `reviewOn: "2026-12-26"`, `expiresOn: "2027-01-11"`.
   - `upgradePath`: adopt `minimatch >= 11.0.10` (11.0.12) via a supported path — an upstream `@expo/fingerprint`/Expo release accepting minimatch 11.x, or the maintainer-approved scoped override after the section 5 validation suite passes — then delete both entries and re-run `npm run audit:dependencies` under Node 24.

- **Scope:** root dependency tree only (both advisories, the three observed path tuples). The eas-runner and mutation-runner trees are governed by their own review files and already PASS.
- **Expiry:** 2027-01-11 (30 days; precedent spans 20–30 days). Review due from 2026-12-26 (14 days).
- **Review owner:** StrandCue maintainer (as recorded in the registry), with the independent security review of this disposition — still outstanding from the 2026-12-04 review — accompanying the approval.
- **Removal trigger (whichever comes first):** (a) an upstream `@expo/fingerprint` or Expo release whose graph resolves `minimatch >= 11.0.10` under the pinned Expo 58.x line, adopted through a normal lockfile update; or (b) maintainer approval of the scoped `minimatch 11.0.12` override with all section 5 tests passing. On either trigger: delete both exception entries, re-run `npm run audit:dependencies` under Node 24, and expect `DEPENDENCY-POLICY-PASS`.

## 9. Constraints honored in this preparation

- Registry, dependency policy, manifests and lockfiles untouched (`package-lock.json` is a protected path in any case).
- Release HOLD maintained; no push, deployment, EAS dispatch, or hosted changes.
- `.assistant/audits/` T3 record not written (`.assistant/**` is protected); this doc plus the state log entry stand in until the maintainer authorizes the ledger entry.

## 10. Notes for the next session

- The main Desktop checkout's untracked `node_modules` is stale (fingerprint 0.21.10 installed against a 0.22.0 lockfile) — do not smoke-test from the main checkout without a fresh install; the alignment worktree's install matches its lockfile.
- The `workdir` parameter of the shell tool silently failed on several calls in this session; commands that must run in a specific checkout should `Set-Location` and echo `git rev-parse HEAD` themselves.
- Scratch artifacts (disposable): `%TEMP%\opencode\sc-audit-wt-root.json`, `sc-exception-sim.mjs`, `fp0220/` (registry tarball extraction).
