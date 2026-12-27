# Risk-acceptance proposal — root minimatch GHSA-c859-jr93-m5j4

**Status:** Proposed. Not approved. `approvedOn` is NOT set in `docs/verification/dependency-advisory-exceptions.json`. No approval is claimed before the maintainer decides. **Approval-date trap (independent review finding, 2026-12-04):** the dates in the table below are the proposal's truthful 2026-12-03 dates. If the maintainer approves today (2026-12-04), `reviewedOn`/`recheckOn`/`expiresOn` MUST be re-set to the decision date — the policy rejects a future `reviewedOn` and requires renewal the day after `reviewedOn`. Note also that the existing `GHSA-g3hv-75wg-m249` exception becomes review-due on 2026-12-05 UTC, so an approval on or after that date needs g3hv's `reviewOn` renewed at the same time or the gate will still hold on `EXCEPTION-REVIEW-DUE`.

## Advisory

| Field | Value |
|-------|-------|
| Advisory ID | GHSA-c859-jr93-m5j4 |
| Package | minimatch |
| Installed version | 10.2.6 (root `node_modules/minimatch`, transitive — NOT a root-declared dependency) |
| Affected range | >=7.4.0 <=11.0.7 |
| Patched version | 11.0.8 |
| Severity | moderate |
| CWE | CWE-116 |
| CVSS | 5.4 (CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:L/A:N) |
| Upstream fix | minimatch 11.0.8 |

## Affected paths and surfaces

`minimatch@10.2.6` is installed in the root tree and is within `c859`'s affected range. Observed dependency paths:

- `expo > @expo/fingerprint > minimatch`
- `@expo/fingerprint > minimatch`
- `minimatch` (transitive, reached via `expo > @expo/fingerprint > minimatch` and other parent contracts; not a root-declared dependency)

Surfaces: android, production, web (minimatch is classified on these surfaces through its parent dependencies).

## Reachability (uncertain)

The `c859` vector is `minimatch.escape()` output matching more or less than the literal input. Reachability of attacker-controlled input to `minimatch.escape()` in this repository's build/config flows is **not established** — treated as uncertain rather than excluded. The inspected fingerprint matcher uses dot matching and default optimization level; Expo fingerprinting is build tooling. Exposure remains uncertain.

## Controls

- Manual workflow_dispatch with fixed Android profile allowlist
- android-release environment, trusted repository configuration
- `npm ci --ignore-scripts`
- 60-minute job timeout
- Avoid untrusted build configs and glob/patch inputs
- Exact lockfile and full audit graph bound to this review

## Upgrade path

`minimatch` 11.0.8 (the c859-patched release) is outside the parent semver contracts (parents request ^9.0.4 or ^10.2.x). Upgrade requires Expo fingerprinting to move to a minimatch 11.0.8-compatible release, then remove this exception. No compatible patched release is available within current parent constraints.

## Compatible remediation investigated 2026-12-04 (tested options; none adopted)

Advisory re-validated against the live GitHub Advisory Database on 2026-12-04: GHSA-c859-jr93-m5j4 is active (`withdrawn_at: null`), CVE-2026-140006, published 2026-12-01, range `>=7.4.0 <=11.0.7`, first patched 11.0.8, CVSS v3 5.4, CWE-116 — matching the records above.

1. **Upstream scan (evidence: npm registry queries, 2026-12-04).** No published `@expo/fingerprint` release permits minimatch 11.x: every recent release through 0.22.0 (latest, and what Expo 58.1.1 requires via `^0.22.0`) requires `minimatch ^10.2.x`; the 1.0.0 canaries require `^10.2.2`. Expo itself (58.0.26 pinned; 58.1.1 latest) still resolves to the same minimatch 10.x line. **Conclusion: no compatible upstream fix exists today.**
2. **Force minimatch 11.0.8 with a root `overrides` entry (tested in a scratch copy, 2026-12-04, Node 24.22.3; NOT adopted).** `npm install --ignore-scripts` succeeded with all root copies at 11.0.8 (engines `20 || >=22`), and `npm run export:web` exited 0. Costs/risks: it violates the parent `^10.2.6` semver contract (npm forced it), it leaves a new invalid nested copy (`@typescript-eslint/typescript-estree/node_modules/minimatch` stays 11.0.9 — outside the advisory range but a lock-consistency wart), the root lockfile would need full regeneration (and the Expo SDK evidence in `.assistant/tooling/external-claims.json` re-verification), and the native prebuild/fingerprint behavior remains unproven. Recorded as the tested fallback; adopting it is a maintainer decision.
3. **Continue HOLD (current state).** Root gate stays `DEPENDENCY-POLICY-HOLD` on `ADVISORY-UNEXCEPTED`; every other gate passes.

## Review and expiry dates

The proposal below was drafted on 2026-12-03 using the runner-review policy's vocabulary. **The application exception policy (`scripts/dependency-policy.ts`) is the one that governs this registry:** its fields are `approvedOn`, `reviewOn` and `expiresOn` (no `recheckOn`; the "≤ 14-day span" and `recheckOn`/`expiresOn` schema belong to the runner-review policy for `tools/*-runner`), and it imposes **no span cap for moderate exceptions** (only high-severity exceptions are capped, at 60 days). What it does require: valid ISO dates, `approvedOn ≤ reviewOn ≤ expiresOn`, `approvedOn ≤ today ≤ expiresOn`, and renewal the day after `reviewOn` (`EXCEPTION-REVIEW-DUE` otherwise).

| Field (proposal vocabulary) | Value |
|-------|-------|
| reviewedOn (maps to registry `reviewOn`) | 2026-12-03 |
| recheckOn (runner policy only — not a registry field) | 2026-12-10 |
| expiresOn | 2026-12-10 |
| Span | 7 days |

Dates are truthful: `reviewedOn` equals today (2026-12-03). Not backdated. **If the maintainer approves on or after 2026-12-04, these dates must be re-set truthfully at the decision date** (the policy rejects `reviewOn` after today and requires renewal the day after `reviewOn`); the 2026-12-03 dates above are the proposal's original truthful dates, not the approval dates. The "Decision requested" section specifies the exact registry fields to write.

## Cost of accepting vs continuing HOLD

**Exact remaining gate:** root `GHSA-c859-jr93-m5j4` (minimatch@10.2.6) is `ADVISORY-UNEXCEPTED`. Every other `npm run verify` gate passes under Node 24.22.3 (`check:runtime`, `typecheck`, `lint`, `test:coverage`, `audit:control-plane`, `export:web`, `check:expo`). `npm run verify` stops only at `audit:dependencies`, exit code 1, `findingCodes: ["ADVISORY-UNEXCEPTED"]`.

**Accepting the risk:**
- Unblocks the final gate: `npm run audit:dependencies` root tree moves from HOLD to PASS, and `npm run verify` can then reach PASS (all other gates independently pass).
- Enables commits and releases to proceed.
- Residual risk: moderate-severity minimatch vulnerability (CWE-116, CVSS 5.4) with uncertain reachability — attacker-controlled input to `minimatch.escape()` in build/config flows is not established; mitigated by bounded CI/build controls (manual workflow_dispatch, fixed Android profile allowlist, `npm ci --ignore-scripts`, 60-minute job timeout).
- Requires recheck by 2026-12-10 and renewal or removal by expiry.
- Accepting c859 does not fix the vulnerability; minimatch@10.2.6 remains installed. The only remediation is upgrading Expo fingerprinting to a minimatch 11.0.8-compatible release (outside current parent `^9.0.4`/`^10.2.x` contracts).

**Continuing HOLD:**
- Root gate remains HOLD on ADVISORY-UNEXCEPTED; `npm run verify` cannot reach PASS, so commits and releases that require a green verify gate are blocked.
- No residual risk is accepted. Product coding can continue; the dependency HOLD blocks the verify/release gate (commits and releases), not all product work.
- Upgrade path (Expo fingerprinting to minimatch 11.x) remains unproven without upstream compatibility validation.

## Decision requested

Maintainer to either:
1. Approve risk acceptance: add `GHSA-c859-jr93-m5j4` exception to `docs/verification/dependency-advisory-exceptions.json` with paths [`@expo/fingerprint`, `minimatch`], [`expo`, `@expo/fingerprint`, `minimatch`], [`minimatch`], surfaces [android, production, web], reachable "uncertain", reviewOn 2026-12-03, expiresOn 2026-12-10; OR
2. Continue HOLD: no change to the registry; root gate stays HOLD until minimatch is upgraded to an 11.x-compatible release via Expo.

Do NOT add `approvedOn` unilaterally. Do NOT claim approval before the maintainer decides.
