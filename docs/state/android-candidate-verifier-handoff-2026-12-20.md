# StrandCue Android candidate verifier — repair handoff, 2026-12-20

**Worktree:** `C:\Users\ABADO\Desktop\StrandCue\.worktrees\android-candidate-verifier`
**Branch:** `codex/android-candidate-verifier`, base `dbdfd75c3f72afe7c2437ca542d697b2c2824c22` (clean integration commit)
**Runtime:** Node v24.22.3 (fnm; engines `>=24 <25`; system Node 25.1.0 never used for a gate)
**Release disposition: HOLD (unchanged).** No push, merge, hosted change, EAS dispatch, APK build, or product-content publication. No protected-file changes (`package.json`, `package-lock.json`, `.assistant/**`, migrations untouched).

## 1. Premise vs. tree reality

The task premise follows `docs/state/android-j01-acceptance-handoff-2026-12-05.md` (untracked on the Desktop checkout): the shared verifier hardcodes legacy artifact constants (22 native libraries, 44 ZIP entries, legacy signer/input hashes), the validation functions ignore the passed profile, and candidate evidence is rejected — 3 test failures plus `npm run verify` stopping at typecheck (exit 2) on the untracked draft files.

Finding: that repair already landed in the integration lineage at commit `99b4bec` ("fix(verifier): parameterize artifact expectations and reconcile candidate CLI", 2026-12-11), an ancestor of `dbdfd75`. The Desktop branch (`claude/voice-and-positioning-2026-12-05`) diverged before `99b4bec`: it still carries the old hardcoded verifier (44-entry/22-library constants) plus the untracked draft candidate files. The mismatch is therefore historical at this worktree's base commit and live on the Desktop branch.

At dbdfd75, pristine, the baseline was green: verifier suites 43 + 20 + 27 = 90/90, typecheck exit 0, lint exit 0 (all under Node v24.22.3).

## 2. Reproduced mismatch (isolated scratch; Desktop untouched)

Method: `C:\Users\ABADO\AppData\Local\Temp\opencode\j01-mismatch-repro\` — the exact f075787 verifier blob (`git show f075787:scripts/verify-android-artifact.ts`), the Desktop untracked draft candidate script, and the dbdfd75 verifier, driven by `repro-driver.ts` under Node 24.22.3 type stripping (no vitest, no repo dependencies, no writes to any checkout).

| Check | OLD verifier (f075787, Desktop branch) | NEW verifier (dbdfd75, this base) |
|---|---|---|
| `validateAndroidNativeZipEntries` on 50 candidate entries | `false` (hardcoded 44) | `true` (expected 50 from profile) |
| `validateAndroidNativeManifest` on 25 candidate libs | `false` (hardcoded 22) | `true` (profile library set) |
| `verifyAndroidArtifact(candidate evidence, candidate profile)` | HOLD — `NATIVE_ZIP_SET_MISMATCH` | PASS |
| CLI with candidate evidence (profile as 4th argument) | exit 1 — `SOURCE_MISMATCH, INPUT_APK_HASH_MISMATCH, NATIVE_MANIFEST_MISMATCH, SIGNER_FINGERPRINT_MISMATCH, NATIVE_ZIP_SET_MISMATCH` (profile ignored; legacy constants applied) | exit 0; stdout carries the candidate signer; no legacy pin |

Corroboration (read-only misfires; no source file in any checkout was written): a `npm run verify` launched without an explicit workdir ran in the Desktop checkout and stopped at typecheck with exit 2 on the untracked draft files (readonly `string[]` vs mutable; "expected 1-3 arguments, but got 4"; "expected 1 argument, but got 2") — exactly the handoff's recorded state. Four subsequent workdir-less test runs re-executed the Desktop untracked draft suite against the old verifier (vitest writes no source files, only transient tool caches): 3 failed | 1 passed each time — exactly the recorded Desktop baseline. Desktop's dirty set was preserved throughout (its verifier files are identical between f075787 and its current HEAD ea1b457, so the reproduction remains representative).

The Desktop untracked drafts were NOT copied into this patch: they target a 2-argument API (`validateAndroidNativeManifest(manifest, profile)`, `validateAndroidNativeZipEntries(entries, profile)`) and a `certSha256=<profile signer>` output contract that neither verifier version implements. The tracked dbdfd75 suite (333 lines, reconciled by 99b4bec) is their successor and pins the `signerObserved=`/`signerExpected=` contract.

## 3. Residual gaps found and repaired (TDD)

Both gaps are the same failure class as the original mismatch — profile-supplied ABI data mis-handled, producing wrong verdicts on otherwise-valid (or invalid) candidate evidence. Both were reproduced at runtime before the fix (driver checks C1/D1) and as failing tests in the repo before the fix.

- **Gap C — ABI listing order.** `validateAndroidNativeManifest` derived the expected ELF machine from listing position (`abi === expectedAbis[0] ? 'AArch64' : X86-64`). A correct manifest under a profile listing `['x86_64', 'arm64-v8a']` was rejected (repro C1 => `false`): a false HOLD on a correctly built candidate — the exact failure mode that blocked J-01.
- **Gap D — unknown ABI not fail-closed.** A profile ABI with no known machine mapping (e.g. `armeabi-v7a`) inherited the X86-64 fallback and validated `true` against an absurd manifest (repro D1 => `true`): a fail-open hole.

Fix (`scripts/verify-android-artifact.ts`): name-based `machineByAbi` map (`arm64-v8a` -> `AArch64`, `x86_64` -> `Advanced Micro Devices X86-64`); any other ABI fails closed. Conventional-order profiles — legacy alpha, internal Task 2.5, and the 4b40d6b fixture — are unaffected (identical machine outcome for `['arm64-v8a','x86_64']`).

Regression tests (`tests/tooling/verify-android-candidate.test.ts`, new describe `candidate ABI profile handling`):
1. `validates a correct manifest regardless of the profile ABI listing order` — RED before fix (expected `true`, received `false`), GREEN after.
2. `fails closed on a profile ABI with no known ELF machine mapping` — RED before fix (expected `false`, received `true`), GREEN after.
3. `holds candidate evidence with missing, compressed or misaligned native ZIP entries` — preservation pin (passes before and after): missing entries -> `NATIVE_ZIP_PARSE`, compressed -> `NATIVE_ZIP_METHOD_MISMATCH`, misaligned offsets -> `NATIVE_ZIP_ALIGNMENT_MISMATCH`, all under the candidate profile. Error codes pre-validated against the unfixed verifier (`repro-driver-zip-pins.ts`).

TDD evidence: RED run 2 failed | 21 passed (23) — both failures for the exact predicted reasons; GREEN run 23/23 passed, exit 0.

## 4. Preserved behavior (task scope items 4-6)

- **Malformed/misaligned native ZIP entries:** still rejected — legacy suite pins (`NATIVE_ZIP_METHOD_MISMATCH`, `NATIVE_ZIP_ALIGNMENT_MISMATCH`, `extractNativeLibs`) plus the new candidate-profile pin; `inspectAndroidNativeZipEntries` still throws `NATIVE_ZIP_PARSE` on bad local headers or method mismatch; 16-KiB alignment and STORED-only requirements unchanged.
- **Legacy profile:** `LEGACY_EXPECTATION` remains the default CLI entry point; legacy suite 43/43 green; `validateAndroidNativeManifest`/`inspectAndroidNativeManifest` signatures unchanged (the internal artifact consumer is unaffected — suite 27/27 green).
- **Missing/mismatched candidate evidence:** the candidate CLI still requires an explicit identity record — missing -> exit 2 `IDENTITY_REQUIRED`; incomplete -> `CANDIDATE_IDENTITY_INCOMPLETE` before any APK inspection; malformed -> `CANDIDATE_IDENTITY_INVALID`; mismatched evidence -> HOLD. No fallback to any historical identity.
- **No invented evidence:** no new APK hashes, signer identities, or build claims were added. The 4b40d6b identity remains a test fixture only; the historical candidate base `b47a6bc` remains explicitly historical (it does not contain `dbdfd75`).

## 5. Verification (actual exits, Node v24.22.3, serial)

Baseline (pristine dbdfd75, before patch):
- `vitest run tests/tooling/verify-android-artifact.test.ts --maxWorkers=1`: exit 0, 43/43
- `vitest run tests/tooling/verify-android-candidate.test.ts --maxWorkers=1`: exit 0, 20/20
- `vitest run tests/tooling/verify-android-internal-artifact.test.ts --maxWorkers=1`: exit 0, 27/27
- `npm run typecheck`: exit 0; `npm run lint`: exit 0
- `npm run verify`: **exit 1** — `test:coverage` passed (coverage 91.23% statements / 85.08% branches / 92.1% functions / 94.07% lines; all floors met), then `audit:control-plane` HOLD: `CLAIM-STALE: Review required: supabase-functions`. Pre-existing, time-dependent claim-review gate; unrelated to this patch. The chain stops there, so `export:web`, `check:expo`, and `audit:dependencies` are unreached on this tree — identical before and after the patch.

Post-patch:
- RED: candidate suite 2 failed | 21 passed (23), exit 1 (the two ABI regressions, for the predicted reasons)
- GREEN: candidate suite 23/23, exit 0
- `verify-android-artifact.test.ts`: 43/43, exit 0; `verify-android-internal-artifact.test.ts`: 27/27, exit 0
- `npm run typecheck`: exit 0; `npm run lint`: exit 0 (zero warnings)
- `npm run verify` (final, post-patch): **exit 1**. `check:runtime`, `typecheck`, and `lint` passed; `test:coverage` ran 5710 passed | 110 skipped across 307 files (all 93 verifier tests green), but 2 files failed on `beforeAll` database-hook timeouts — `tests/database/heat-coach-publication-envelope.test.ts` and `tests/mobile/tools-integration.test.tsx` — under 307-worker parallelism. This is the documented environmental flake class (the 2026-11-25 candidate baseline records the same under 281 workers). Both files pass in isolation (re-run `--maxWorkers=1`: 42/42, exit 0) and neither is touched by this patch (Android verifier + its tests only). The chain stopped at `test:coverage`, so `audit:control-plane` was not reached in this run; executed directly post-patch it still HOLDs on the pre-existing `CLAIM-STALE: supabase-functions` (exit 1), identical to the baseline.

Unrelated failures distinguished: (a) the two `test:coverage` hook timeouts are an environmental flake — those files pass in isolation (42/42), are untouched by the patch, and their tests were skipped (not failed assertions); (b) `audit:control-plane` `CLAIM-STALE: supabase-functions` is a pre-existing time-dependent claim-review gate, identical before (baseline run) and after (direct post-patch run) the patch — the patch touches no claims, metadata, or audit inputs. No test regressions: the 90 baseline verifier tests plus the 3 new tests all pass, and typecheck/lint are exit 0.

## 6. Review

Fresh independent code/security review (Code Reviewer subagent, read-only; it re-ran the suites in the worktree and `tsc --noEmit`, and confirmed both regression tests fail against the base commit and pass against the patch). Verdict: **no Critical or Major findings — approve.** Security: no new information-leakage or injection paths; HOLD output carries error codes plus public certificate digests only; identity-record values are never echoed; inspection-tool stderr is dropped; `execFileSync` with arg arrays (no shell interpolation). Test quality: the two ABI regressions are genuine (not vacuous) and the ZIP preservation pin is meaningful.

Findings and dispositions — all follow-up; the patch stays bounded to the ABI repair:

1. **Minor — prototype-chain keys do not trip the fail-closed guard.** `machineByAbi` is a plain object, so `machineByAbi['toString']` (inherited) is truthy and `if (!expectedMachine)` does not fire for keys like `toString`/`constructor`/`__proto__` in a caller-supplied `abis` array. Confirmed non-exploitable: the subsequent strict `machine !== expectedMachine` comparison is always true for a string vs. an inherited function/object, so validation still returns `false` (HOLD). The `Object.hasOwn`/`Map`/`Set` hardening (as in the sibling `scripts/android-native-manifest.ts`) is behavior-preserving, so it cannot be expressed as a red test; deferred.
2. **Minor — duplicated ABI→ELF machine map.** The new `machineByAbi` duplicates `scripts/android-native-manifest.ts` (same two entries). A shared constant is the right long-term move but out of scope here; deferred.
3. **Nit — ZIP preservation pin scope.** The pin bundles three assertions and, because the patch does not touch ZIP validation, cannot detect a regression in this patch (it pins the broader gate). A split into three `it`s plus `NATIVE_ZIP_SET_MISMATCH`/negative/non-integer offset cases was suggested; see the confirmed observation below. Deferred.
4. **Nit — duplicated manifest builder.** `reversedManifest` copies the module-level `nativeManifest()` helper; parameterizing the helper would remove the copy. Cosmetic; deferred.
5. **Nit — redundant type annotation.** `Readonly<Record<string, string | undefined>>` — the `| undefined` is redundant with the truthiness guard and differs from the sibling module's `Readonly<Record<string, string>>`. Cosmetic; deferred.
6. **Observation (pre-existing) — manifest hash stays ABI-order-dependent.** The canonical native-manifest JSON is built in `expectedAbis` insertion order, so the pinned `nativeManifestSha256` depends on ABI listing order even though validation is now order-independent. An identity record listing ABIs non-conventionally must have had its manifest hash recorded with the same order; a future operator should not "fix" a hash mismatch by reordering ABIs. No code change.

**Confirmed pre-existing observation (from probing Finding 3's negative/non-integer offset cases):** a negative `dataOffset` that is an exact multiple of 16384 (e.g. `-16384`) makes `verifyAndroidArtifact` return PASS even though `validateAndroidNativeZipEntries` rejects it — the error-classification block re-checks `dataOffset % 16384 !== 0`, and `-16384 % 16384 === -0 === 0`, so no ZIP error fires. Probe evidence: `NEG_MULT(-16384): status=PASS errors=[]` while `validateAndroidNativeZipEntries(...) => false`; non-multiple (`-16388`), non-integer (`16384.5`), and `NaN` offsets all correctly HOLD with `NATIVE_ZIP_ALIGNMENT_MISMATCH`. This is pre-existing (the patch does not touch ZIP validation) and unreachable through the CLI flow, where offsets come from parsing a real ZIP central directory and are always non-negative; it is reachable only via metadata crafted and passed directly to `verifyAndroidArtifact`. Recommended follow-up: emit a catch-all ZIP error (or `NATIVE_ZIP_SET_MISMATCH`) whenever validation fails without a specific classification, plus a regression test. Not fixed here to keep the patch bounded; the CLI security gate is not exposed.

## 7. What real build evidence is still needed for the next J-01 candidate

The verifier can now gate a dbdfd75-based signed candidate, but **no such artifact exists**. Per the 2026-12-14 gates report (`docs/state/j01-gates-report-2026-12-14.md`, untracked on Desktop) and the J-01 acceptance handoff, still required — all from the actual signed build only; nothing is invented here:

1. **Signed APK from a newly frozen candidate** (dbdfd75 or later base) with a keystore decision: the installed-app certificate must equal the hosted assetlinks fingerprint `F9:C2:31:...`, or a separate approved hosted assetlinks update must precede release (cutover owner currently UNASSIGNED).
2. **Identity record JSON** for `node scripts/verify-android-candidate.ts <apk> <identity.json>`: `packageName`, `sourceCommit` (40-hex of the frozen base), `inputApkSha256`, `apkSha256` (SHA-256 of the exact signed APK), `signerCount`, `signerSha256`, `abis` (as shipped), `nativeLibraryNames` (from the artifact's actual native manifest), `nativeManifestSha256`, `versionName`, `expectedVersionCode`.
3. **`.source-receipt.json`** beside the APK carrying `sourceCommit`, `inputApkSha256`, `signedApkSha256` (signed hash = SHA-256 of the exact APK verified).
4. **Device + named test operator** for the J-01 signed-device journey (cold/warm start, recovery links, installed-app association, TalkBack/large text/contrast) — all currently BLOCKED per the handoff (`adb devices` reported none attached; `ANDROID_HOME` unset; operator UNASSIGNED).
5. **Content gate:** the reviewed two-human basic-wash packet (Garnier HOLD) must publish before the journey can complete.

Release remains HOLD. Stop point reached: verifier repair only.

## 8. Environment notes

- The Desktop checkout moved during this session: HEAD f075787 -> ea1b457 via a PARALLEL session's two backup-work commits (`3905ae6` 19:59:39, `ea1b457` 20:09:33), which committed (not lost) the backup-restore rehearsal dirty entries. This session performed no writes to Desktop (all commands read-only; the verify/test misfires stopped before any write step, and workdir-less runs were re-executed correctly in the worktree). Desktop's remaining dirty set (untracked candidate drafts, handoff/gates docs, product research, package.json/lockfile mods) is preserved.
- `npm install` in this worktree left `package.json`/`package-lock.json` unmodified (protected paths).
- Node 24.22.3 selected via `fnm env --shell powershell | Out-String | Invoke-Expression`; the system Node 25.1.0 (outside engines) was never used for a gate.