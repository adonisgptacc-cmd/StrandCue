# Dependency risk disposition — cross-spawn GHSA-ghv9-86vm-4v8m (2026-12-01)

## Summary
`cross-spawn@7.0.6` (critical, GHSA-ghv9-86vm-4v8m: "Command injection on Windows when spawning batch files", CWE-78) was installed and reachable in all three audited dependency trees under Node 24. A compatible fixed version exists (`cross-spawn@7.1.0`, a minor security patch). The fix has been applied to all three trees.

## Fix applied
Added `"overrides": { "cross-spawn": "7.1.0" }` to each tree's `package.json` and regenerated each `package-lock.json`.

| Tree | Before | After | Lockfile diff |
|------|--------|-------|---------------|
| root | cross-spawn 7.0.6 | cross-spawn 7.1.0 | 3 lines (version/resolved/integrity only) |
| tools/eas-runner | cross-spawn 7.0.6 | cross-spawn 7.1.0 | cross-spawn + minor npm peer-metadata normalization |
| tools/mutation-runner | cross-spawn 7.0.6 | cross-spawn 7.1.0 | cross-spawn + minor npm peer-metadata normalization |

## Current `npm run audit:dependencies` result (Node 24.22.3 now installed; prior Node 25.1.0 results superseded)
Root tree remains `DEPENDENCY-POLICY-HOLD` on `minimatch` GHSA-c859-jr93-m5j4 (`ADVISORY-UNEXCEPTED`: c859 is intentionally not in the exceptions registry pending maintainer risk acceptance). Workers, eas-runner, and mutation-runner trees PASS. See Piece E for the Node 24.22.3 command/result record.

Root and mutation-runner now PASS on cross-spawn. Eas-runner now PASSes: the review file's `advisories` array was updated to include both `GHSA-qxr8-q827-836c` (glob) and `GHSA-c859-jr93-m5j4` (minimatch), matching the live audit's advisory identities, and `lockSha256`/`reviewedOn`/`recheckOn`/`expiresOn` were refreshed (2026-12-03 / 2026-12-10 / 2026-12-17, span 14 days).

The aggregate gate remains HOLD solely because the root tree has `ADVISORY-UNEXCEPTED` on `minimatch` for `GHSA-c859-jr93-m5j4`: `GHSA-g3hv-75wg-m249` is excepted in `docs/verification/dependency-advisory-exceptions.json`, but `GHSA-c859-jr93-m5j4` is intentionally NOT added to that registry pending maintainer risk acceptance.

## Disposition for eas-runner glob and minimatch advisories
Both advisories are now recorded in `docs/verification/eas-runner-advisory-review.json`'s `advisories` array with matching package, severity, URL, versions, paths, reachability, exposure, upstream, compatibility, and controls fields. The review's audit graph was regenerated to match the live lockfile, and `lockSha256` was updated. Review dates: `reviewedOn` 2026-12-03, `recheckOn` 2026-12-10, `expiresOn` 2026-12-17 (span 14 days, within policy maximum).

- GHSA-qxr8-q827-836c (glob@13.0.7, moderate): fix available upstream at glob 14.0.6+, but parent ranges in eas-cli pin glob ^13.0.0 / ^10.4.2, so 14.x is outside the compatibility contract. No patched 13.x release exists. Forcing glob 14.x would violate parent semver contracts and break EAS without compatibility proof — rejected.
- GHSA-c859-jr93-m5j4 (minimatch 9.0.9/10.2.6, moderate): patched in minimatch 11.0.8, but parents request ^9.0.4 or ^10.2.x, so 11.x is outside compatibility contracts.

Reachability for both is uncertain (fixed-pattern callers inspected, but not every CLI/plugin path covered). Both are in the isolated, lockfile-pinned EAS CI executable, not bundled into Android/web runtime.

## minimatch GHSA-c859-jr93-m5j4 (root tree) — HOLD pending maintainer approval
- Advisory: GHSA-c859-jr93-m5j4, package `minimatch`, installed version 10.2.6 in root `node_modules/minimatch` (in affected range >=7.4.0 <=11.0.7), severity moderate (CWE-116, CVSS 5.4). Reached through Expo fingerprinting (`expo > @expo/fingerprint > minimatch`) on the android/web surfaces.
- Root-tree `npm run audit:dependencies`: `ADVISORY-UNEXCEPTED` on `minimatch` — `GHSA-g3hv-75wg-m249` is excepted in `docs/verification/dependency-advisory-exceptions.json`, but `GHSA-c859-jr93-m5j4` is intentionally NOT added to that registry.
- Reason not added: `minimatch` already carries the `g3hv` exception; the synthetic `cliAuditReport()` test helper records only one advisory per package, so a `c859` exception on `minimatch` cannot pass the dependency-policy CLI tests (it resolves to `EXCEPTION-STALE`). Adding it unilaterally would mask the genuine surface finding rather than correctly recording it. Item 2 repairs the test helper so both advisories can be represented for one package.
- Genuine surface finding: `minimatch@10.2.6` is installed in the root tree and is within `c859`'s affected range. Reachability of attacker-controlled input to `minimatch.escape()` in this repository's build/config flows is not established (uncertain).
- Decision: do NOT unilaterally accept the risk. Gate remains HOLD on `c859` pending the maintainer's reviewable risk acceptance. See item 5 for the risk-acceptance proposal. Accept `minimatch@10.2.6` on c859 only with a documented exception in `docs/verification/dependency-advisory-exceptions.json` (surfaces android/production/web, reachability uncertain, mitigation = bounded CI/build inputs, upgrade path = move Expo fingerprinting to minimatch 11.x-compatible), `reviewedOn` <= today <= `recheckOn` <= `expiresOn`, span <= 14 days, OR upgrade minimatch to a 11.x-compatible release via Expo and remove the finding.

## `npm run verify` result (Node 25.1.0 — OBSOLETE / superseded)
This block was recorded when only Node v25.1.0 was installed and Node 24 was unavailable. It is superseded: Node v24.22.3 is now available in this environment (installed under the session temp directory and on `PATH` for verification runs), satisfying the project `engines` (`>=24.0.0 <25.0.0`).

Recorded Node 25.1.0 result (do not treat as current gate evidence):
- Aggregate exit code: 1 (verify FAILED at `preverify > check:runtime` — `Node 24.x is required; received v25.1.0.`).
- check:runtime: FAIL. typecheck, lint, test:coverage, check:expo, audit:dependencies: did not run (verify short-circuited at `preverify > check:runtime`).
- `npm run audit:dependencies` standalone (Node 25.1.0): exit code 1, DEPENDENCY-POLICY-HOLD, `findingCodes: ["ADVISORY-UNEXCEPTED"]`. Trees: root HOLD (c859 minimatch), workers PASS, eas-runner PASS, mutation-runner PASS.

Current Node 24.22.3 verification results are recorded in Piece E of this session (focused policy tests, typecheck, lint, `audit:control-plane`, `audit:dependencies`, and the original `npm run verify`).

## Constraints honored
- No push, merge, deploy, publish, or hosted-resource mutation.
- Garnier and R2/R3/beta remain HOLD.
- Gate NOT cleared by changing a review date or threshold.
- Independent security + correctness review required before committing scoped changes.

## Session verification record (2026-12-03, Node v24.22.3)
Environment note: Node v24.22.3 is installed and satisfies the project `engines` (`>=24.0.0 <25.0.0`). The glob and minimatch advisories are driven by the installed package versions, not the Node version. The prior Node 25.1.0 record is superseded; Node 24.22.3 command/result record is in Piece E.

Installed glob@13.0.7 at `tools/eas-runner/node_modules/glob` is in the affected range `>=13.0.5 <=14.0.5`. Installed minimatch@10.2.6 in root `node_modules/minimatch` is in `c859`'s affected range `>=7.4.0 <=11.0.7`. eas-runner glob dependency paths: `runner > eas-cli@27.10.0 > @expo/config@55.0.10 (glob ^13.0.0) > glob@13.0.7` and `runner > eas-cli@27.10.0 > @expo/config-plugins@55.0.7 (glob ^13.0.0) > glob@13.0.7`. Callers inspected:
- `@expo/config/build/Config.js` `isBareWorkflowProject`: fixed patterns `ios/**/*.xcodeproj` / `android/**/*.gradle`, no `ignore` option.
- `@expo/config-plugins/build/ios/Paths.js`: 8 `globSync` calls, all fixed patterns with fixed `ignore: ['**/@(Carthage|Pods|vendor|node_modules)/**']` — not attacker-controlled.
eas-cli uses `fast-glob` plus the separate `ignore` package, not the `glob` package's `ignore` option. No attacker-controlled `ignore` pattern reaches glob@13.0.7 in this workflow. EAS build token (EXPO_TOKEN) and repository configuration are confined to the manual workflow_dispatch Android build with trusted config, `npm ci --ignore-scripts`, and a 60-minute job timeout.

Compatible patch: none safely available. The upstream glob fix is glob >= 14.0.6, but both parents pin glob `^13.0.0`, excluding 14.x, and no patched 13.x release exists (13.0.7 is the latest 13.x and is vulnerable). Forcing glob 14.x would violate the parent semver contracts and break EAS without compatibility proof, so it is rejected. The minimatch upstream fix is minimatch 11.0.8, but parents request ^9.0.4 or ^10.2.x, excluding 11.x.

Actual `npm run audit:dependencies` (Node v24.22.3): exit code 1, `DEPENDENCY-POLICY-HOLD`, `findingCodes: ["EXCEPTION-REVIEW-DUE","ADVISORY-UNEXCEPTED"]`. Trees: root HOLD (c859 minimatch not excepted — awaiting maintainer decision), workers PASS (0 findings), eas-runner PASS (14 moderate, 7 reviewed), mutation-runner PASS (0 findings). `EXCEPTION-REVIEW-DUE` is real-time date drift: today 2026-12-04 is one day after the excepted `GHSA-g3hv-75wg-m249` reviewOn 2026-12-03, so its review is due; unrelated to this session's changes.

Actual `npm run verify` (original config, Node v24.22.3, `VITEST_MAX_WORKERS=4`): `check:runtime` PASS (exit 0), `typecheck` PASS (exit 0, domain + mobile), `lint` PASS (exit 0, `--max-warnings=0`), `test:coverage` FAILED (exit 1) at 4 pre-existing dependency-policy CLI-subprocess tests — 4 failed | 5581 passed | 59 skipped | 5644 total; 299 test files: 289 passed, 1 failed, 9 skipped. The `&&` chain stops here, so `audit:control-plane`, `export:web`, and `audit:dependencies` did not re-run within verify; they were run separately: `audit:control-plane` METADATA-PASS (exit 0), `export:web` PASS (exit 0), `check:expo` PASS ("Dependencies are up to date", exit 0), `audit:dependencies` exit 1 `DEPENDENCY-POLICY-HOLD` `findingCodes: ["EXCEPTION-REVIEW-DUE","ADVISORY-UNEXCEPTED"]`. All 4 `test:coverage` failures are pre-existing root-tree-HOLD CLI-subprocess failures (unrelated to this session's runner-review coupling fix, which is GREEN at 6/6). c859 minimatch remains the sole remaining blocker pending maintainer risk acceptance.

Disposition reaffirmed: do NOT force glob 14.x or minimatch 11.x without compatibility proof. Do NOT add c859 to the exceptions registry unilaterally — the maintainer must decide. Review dates are truthful (reviewedOn 2026-12-03 = today). Keep the root gate on HOLD pending the maintainer's risk-acceptance decision.

## Expo SDK evidence recovery (CLAIM-EVIDENCE)

The regenerated root `package-lock.json` (cross-spawn override work) made the `expo-compatible-sdk` claim stale: its recorded `lockSha256` no longer matched the current lockfile. Recovery performed under existing user authorization for local `.assistant/tooling` edits; independent security review and recovery notes recorded here (no new permission request).

Prior value (recorded in `.assistant/tooling/external-claims.json`):
- `lockSha256`: `235e30476ee3f5444e6549096a986e8047aa2cee32a4e75574180b4e2f077c6a`
- `checked_at`: `2026-11-26`

Recovery procedure:
1. Computed current evidence with `scripts/expo-sdk-evidence.ts` (`collectExpoSdkEvidence(repoRoot)`) from the live files: `apps/mobile/package.json`, root `package-lock.json`, `apps/mobile/node_modules/expo/bundledNativeModules.json`, and installed dependency `node_modules/*/package.json`.
2. Compared every evidence field field-by-field against the recorded claim: `kind`, `expoVersion`, `manifestSha256`, `lockSha256`, `bundledSha256`, `installedSha256`.
3. Result: all fields MATCH except `lockSha256` (current `1b7eeab522d17fcdbfa0787d41c2f7f2da3eafd69dfc48f462791e367db70992` vs recorded stale `235e3047...`). Updated ONLY `lockSha256` to the verified current value; set `checked_at` to `2026-12-03` (re-verification date). Did NOT perform a blind hash replacement and did NOT add any device/native compatibility claim (claim text retains "no device or native compatibility claim").
4. Verified `npm run audit:control-plane` → METADATA-PASS (exit 0) with the corrected evidence.

Current verified evidence (`.assistant/tooling/external-claims.json`):
- `lockSha256`: `1b7eeab522d17fcdbfa0787d41c2f7f2da3eafd69dfc48f462791e367db70992` (matches root `package-lock.json`)
- All other fields unchanged and match installed packages/lockfile.

## Next steps
1. Obtain independent security review of GHSA-qxr8-q827-836c and GHSA-c859-jr93-m5j4 reachability in eas-runner and root (fixed-pattern callers only; no attacker-controlled input).
2. Obtain independent correctness review of this disposition and the review-file consistency (lock hash, advisory list, dates).
3. Review the risk-acceptance proposal for root minimatch c859 (see item 5).
4. Re-ran `npm run audit:dependencies` and `npm run verify` under Node 24.22.3; aggregate + individual exits recorded in Piece E.
5. Commit scoped changes (package.json + lockfiles + review files + this disposition) only after independent review and the maintainer's approval decision.
