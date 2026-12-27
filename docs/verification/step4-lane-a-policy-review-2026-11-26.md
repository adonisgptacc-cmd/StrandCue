# Step 4 Lane A — gate ledger and policy review, 26 November 2026

**Release disposition: HOLD.** This receipt covers only Lane A of
[the Step 4 work order](../superpowers/plans/2026-11-26-step-4-r0-r1-release-gates-work-order.md)
(a local untracked planning artifact copied from the source worktree):
truthful gate checkboxes and a real review of the expired control-plane and
dependency exceptions. No hosted setting, deployment, publication or device
gate changed.

Baseline: frozen commit `622d0fb39f1ab35b6c861eaab1e5f86a6ccaaedc`, fresh
detached worktree, Node `v24.22.2`, npm `11.19.1`, Windows x64. Reviewer: the
OpenCode maintainer agent operating the owner's account. This is a maintainer
review, not an independent security assessment.

## 1. Gate ledger reconciliation

Every checked row in
[`beta-gate-review-checklist.md`](beta-gate-review-checklist.md) was compared
with its own acceptance text. A checkbox now means the full criterion passed
on its stated baseline.

| Row | Was | Now | Reason |
| --- | --- | --- | --- |
| Entrance: five beta decisions recorded | `[x]` | `[x]` | D1–D4 DECIDED, D5 DEFERRED with 2026-09-23/24 dates in [`beta-decisions.md`](beta-decisions.md). |
| Entrance: `npm run verify` exit 0 | `[ ]` | `[ ]` | Fresh candidate run was exit 1 on review-date HOLDs at base `b47a6bc`; unchanged. |
| Email verification + recovery, cold and warm | `[x]` | `[ ]` | Row text says **PARTIAL**; on-device cold/warm recovery has not run on a signed build. Dated Gmail delivery evidence retained. |
| Backup/restore RPO ≤1h and RTO ≤4h | `[x]` | `[ ]` | Row text says **PARTIAL**; RPO ≤1h is not met. Dated 2026-09-24 RTO/restore/tombstone/RLS results retained. |
| Tombstone reapply + RLS validation in rehearsal log | `[x]` | `[x]` | This row's own criterion is the logged steps and results, evidenced 2026-09-24 (`{"reapplied": 0}`, 0 unprotected). It is narrower than the RPO row and still passes. |
| `npm run verify` and reconciliation-matrix entrance rows | `[ ]` | `[ ]` | Unchanged; still unevidenced. |

Two rows in [`beta-readiness.md`](beta-readiness.md) contradicted the dated D1
record by claiming the live rehearsal had never run. They now cite the
2026-09-24 production rehearsal, keep RPO ≤1h open and label tombstone
reapplication partially verified. `HOLD` is unchanged.

## 2. Review of the expired control-plane claim

Claim `expo-compatible-sdk` (`.assistant/tooling/external-claims.json`) was
reviewed, not merely re-dated.

- `npm run check:expo` → exit 0, `Dependencies are up to date`.
- Current evidence recomputed from the installed tree equals the recorded
  evidence exactly: manifest `de06f347…`, lock `235e3047…`, bundled
  `d59e10fa…`, installed map `5ac0cc5b…`; Expo version `58.0.26`.
- npm registry `expo` `dist-tags.latest` is still `58.0.26` (registry
  metadata modified 2026-11-23), so no newer SDK 58 patch changes the mapping.
- Claim scope stays narrow: installed/locked agreement with the bundled
  native-module map; it asserts no device or native compatibility.
- **Finding:** none within the claim's scope. `review_after` moved to
  `2026-12-10` after the review. Evidence object unchanged.

Sources: `https://registry.npmjs.org/expo`, `node_modules/expo/bundledNativeModules.json`,
`apps/mobile/package.json`, `package-lock.json`.

## 3. Review of the root advisory exception

`GHSA-g3hv-75wg-m249` (minimatch, moderate, CWE-405).

- GitHub Advisory API on 2026-11-26: published 2026-10-30, not withdrawn,
  vulnerable `>= 7.0.0, < 11.0.1`, first patched `11.0.1`.
- `npm audit --include=dev --json` → 0 critical, 0 high, 3 moderate
  vulnerability nodes (`minimatch`, `@expo/fingerprint`, `expo`), all from
  this one advisory; 1 reviewed advisory.
- Installed `minimatch` is `10.2.6` reachable through
  `@expo/fingerprint` (direct) and `expo → @expo/fingerprint`.
- Registry: `@expo/fingerprint` latest `0.21.10` still declares
  `minimatch: ^10.2.6`; Expo `58.0.26` is still the latest SDK. The patched
  11.x line remains outside the parent contract.
- Reachability assessment is unchanged: build-time fingerprint matching with
  repository-controlled patterns; the vulnerable package stays installed.
- **Finding:** exception remains necessary; no widening. `reviewOn` moved to
  `2026-12-03`, `expiresOn` to `2026-12-10`, with the review facts recorded in
  `upgradePath`.

Sources: `https://api.github.com/advisories/GHSA-g3hv-75wg-m249`,
`https://registry.npmjs.org/@expo/fingerprint`, `https://registry.npmjs.org/minimatch`.

## 4. Review of the EAS runner review

`docs/verification/eas-runner-advisory-review.json`, exact lock
`tools/eas-runner/package-lock.json` (SHA-256 check in the policy runner).

- `npm audit` in `tools/eas-runner` → 0 critical, 0 high, 14 moderate;
  the five reviewed advisories are unchanged and the audit graph still
  matches the committed review (no `RUNNER-REVIEW-DRIFT`).
- GitHub Advisory API confirms all five are open with the recorded patched
  versions: `diff` 8.0.3, `glob` 14.0.2, `minimatch` 11.0.1,
  `ts-deepmerge` 8.0.0, `uuid` 11.1.1.
- **Finding (partial remediation available):** `eas-cli` `27.11.0` (registry
  latest) moves `uuid` to `11.1.1` and removes that advisory, but still pins
  `@oclif/core ^4.8.3` (minimatch 10.x), `@expo/prebuild-config 9.0.12`
  (glob 10.x/minimatch 9.x), `diff 7.0.0` and `ts-deepmerge 6.2.0`. Upgrading
  is therefore a separate lock change requiring verification; the guard
  controls (manual `workflow_dispatch`, fixed profile allowlist,
  `android-release` environment, `npm ci --ignore-scripts`, 60-minute timeout)
  are unchanged.
- Review renewed to `reviewedOn` 2026-11-26, `recheckOn` 2026-12-03,
  `expiresOn` 2026-12-10 (14 days, inside the policy maximum).

Sources: `https://api.github.com/advisories/GHSA-73rr-hh4g-fpgx`,
`GHSA-3g3m-2fjr-6pw4`, `GHSA-g3hv-75wg-m249`, `GHSA-87mf-gv2c-c62c`,
`GHSA-w5hq-g745-h8pq`, `https://registry.npmjs.org/eas-cli/27.11.0`.

## 5. Review of the mutation runner review

`docs/verification/mutation-runner-advisory-review.json`, exact lock
`tools/mutation-runner/package-lock.json`.

- `npm audit` in `tools/mutation-runner` → 0 vulnerabilities; the recorded
  audit graph is empty and matches.
- Reviewed 2026-11-26; renewed to `recheckOn` 2026-12-03,
  `expiresOn` 2026-12-10.

## 6. Commands and results (Node v24.22.2)

| Command | Result |
| --- | --- |
| `npm ci --ignore-scripts --no-audit --no-fund` | exit 0, 932 packages, no manifest or lock edit |
| `npm run check:expo` | exit 0, dependencies up to date |
| `npm run audit:control-plane` | exit 0 after this review (`METADATA-PASS`) |
| `npm run audit:dependencies` | exit 0 after this review |
| `npm run verify` | **exit 0** on the exact changed tree with `VITEST_MAX_WORKERS=4` (Node v24.22.2). Offline phase: `check:runtime`, root/mobile typecheck and lint passed; `vitest run --coverage` reported 273 files passed / 8 skipped and 5257 tests passed / 48 skipped (5305 total), statements 91.21% (14878/16311). `check:expo` exit 0 ("Dependencies are up to date"). `audit:dependencies` exit 0 with `DEPENDENCY-POLICY-PASS`: 0 critical, 0 high, 3 moderate and 1 reviewed advisory at the root (minimatch), 14 moderate / 5 reviewed in the EAS runner, 0 in the mutation runner and 0 in the deletion worker. |

The two policy gates were **observed exit 1 before** this receipt
(`CLAIM-STALE: expo-compatible-sdk`, `EXCEPTION-REVIEW-DUE`,
`RUNNER-REVIEW-DATE`) and **observed exit 0 after** it:
`npm run audit:control-plane` returned `METADATA-PASS` (exit 0) and
`npm run audit:dependencies` returned `DEPENDENCY-POLICY-PASS` (exit 0).
An earlier full-suite run was exit 1 only because two unrelated timing
assertions (`shelf.test.ts` hook timeout and `treatment-programmes.test.ts`
10,594 ms against an 8,000 ms budget) were starved while a disposable Supabase
stack and other test runs competed for CPU; the clean rerun above has neither
failure. A green policy gate means "reviewed residual risk", never "advisories
fixed". Beta remains **HOLD** on the device, hosted-isolation, legal,
accessibility, penetration and recurring-backup gates.
