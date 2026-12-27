# Dependency audit fix — cross-spawn GHSA-ghv9-86vm-4v8m

## Goal
Clear the DEPENDENCY-POLICY-HOLD caused by `cross-spawn@7.0.6` (critical, GHSA-ghv9-86vm-4v8m, command injection on Windows when spawning batch files), present in all three audited trees (root, tools/eas-runner, tools/mutation-runner). Critical advisories cannot be excepted, so the package must be moved to a fixed version.

## Fix
- `cross-spawn 7.1.0` exists and resolves GHSA-ghv9-86vm-4v8m (backward-compatible minor security patch).
- Add `"overrides": { "cross-spawn": "7.1.0" }` to each tree's `package.json`.
- Regenerate each `package-lock.json` with `npm install` (preserving lockfile consistency).
- Update the two runner review files (`docs/verification/*-runner-advisory-review.json`): new `lockSha256`, audit graph without cross-spawn, advisories array without cross-spawn.

## Verification
- Re-run `npm run audit:dependencies` under Node 24 → expect DEPENDENCY-POLICY-PASS.
- Run `npm run verify` (original config) and report aggregate + individual exits.
- Independent security + correctness review before committing.

## Constraints
- Do not push, merge, deploy, publish, or touch hosted resources.
- Garnier and R2/R3/beta remain HOLD.
- Do not clear the gate by changing a review date or threshold.
