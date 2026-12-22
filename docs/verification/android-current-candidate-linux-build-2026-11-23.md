# Current-candidate Linux Android build and local signing

Date: 2026-11-23. Candidate commit: `4b40d6be8ea1cb218dd5efa45c400a2294b32f44`. Verdict: **local build and signing passed; release acceptance remains HOLD**.

## Build provenance

- The source came from the clean detached worktree archive of the exact commit above. Archive SHA-256: `3e50a8a69ccda8be842ec9b9a3707b3674c9f8847a79df1c9bc862d78eb8550c`.
- Ubuntu WSL used checksum-verified Node 24.22.2, Java 17.0.21.1, Android command-line tools archive `15859902` verified against Google's published SHA-256, SDK platform 36 plus Gradle-installed 37, build-tools 36.0.0, NDK 27.1.12297006 and CMake 3.22.1. The locked `npm ci --ignore-scripts` installed 939 packages; Expo Android prebuild passed.
- The first Linux Gradle attempt stopped during Maven Central download (`Connection reset`), before compilation. A retry progressed into native compilation but made WSL unresponsive under four workers. After recovering Ubuntu, an incremental run with one worker and 1.5 GiB Gradle JVM heap completed `assembleRelease`: **BUILD SUCCESSFUL in 13m 7s**, 575 tasks (239 executed, 336 up to date). Log: `/home/bush850/strandcue-build/gradle-linux-lowmem.log` inside Ubuntu. This supersedes the Windows path-blocked attempt recorded on 22 November.

## Artifact and receipt

| Item | Value |
| --- | --- |
| Gradle input APK | `C:\scb\artifacts\strandcue-4b40d6b-universal-build-input.apk` |
| Input SHA-256 | `17083bbf24ad679e01eec2c3dfdd54ee971177402fa70993642c6416ec0cbf96` |
| Input bytes | 55,872,675 |
| Local acceptance APK | `C:\scb\artifacts\strandcue-4b40d6b-universal-local-alpha.apk` |
| Signed SHA-256 | `6b750aaa3db0289763715a9b0da05117bb263300736e64dbe3acf1b752d68b1f` |
| Signed bytes | 55,868,219 |
| Public signer SHA-256 | `44d36543273ae9bbbe5ed3a6117175f76c0a1ddffe84874b4e2f080e2c204e9f` |

The local acceptance key was newly created in a user-only directory outside Git with a DPAPI-encrypted password record. No private key, password or token was copied into the repository. The signed APK has an adjacent `.source-receipt.json` containing only source commit and input/signed hashes; all three values were independently rechecked. Android build-tools `apksigner verify` passed with one signer; `zipalign -c -P 16 -v 4` passed. `aapt dump badging` reported package `za.co.strandcue.app`, version `0.1.0`/code 1, min SDK 24, target SDK 36 and native ABIs `arm64-v8a` plus `x86_64`.

## Strict verifier and release limits

- The existing `scripts/verify-android-artifact.ts` remains pinned to the October artifact and correctly returned `ANDROID-ARTIFACT-HOLD:NATIVE_MANIFEST_MISMATCH` for this binary. The current APK has 25 `.so` libraries per ABI versus the old 22. Added: `libdatastore_shared_counter.so`, `libexpo-modules-jsi.so`, `libexpo-modules-v2.so`, `libexpo-modules-worklets.so`. Removed: `libandroidx.graphics.path.so`.
- A separate inspection of all 50 embedded libraries found the expected ARM64/x86_64 ELF machines, no unresolved `DT_NEEDED` dependencies outside the APK or allowed Android platform set, ZIP `STORED` entries and 16 KiB data offsets. It generated `C:\scb\artifacts\strandcue-4b40d6b-native-manifest.json`, canonical SHA-256 `0cb21f5ea8bac59d84e1b143bfb06f95f5d66d0559791329f618994beb656255`, with `native_issues=none`.
- A dedicated `scripts/verify-android-candidate.ts` profile now pins the candidate commit, source archive and input hashes, signed APK hash, package/version, signer certificate, native inventory and canonical manifest hash. `npm run verify:android-candidate -- C:\scb\artifacts\strandcue-4b40d6b-universal-local-alpha.apk` returned **PASS**. The October profile remains intact. The focused artifact tests passed: 45 tests across two files, including wrong signer, source, APK hash, ELF machine and dependency cases. Independent code review found no critical or high findings.
- Node 24 domain typecheck, targeted ESLint and `git diff --check` passed. The full coverage rerun with two Vitest workers passed: 274 files and 5,261 tests, with 8 files and 48 tests skipped; 91.21% statement and 85.14% branch coverage. The preceding higher-concurrency run had one database setup failure that passed in isolation; the reduced-worker full rerun resolved that verification gap. Log: `C:\scb\android-verifier-full-coverage.log`.
- The source archive had no populated `EXPO_PUBLIC_SUPABASE_URL` or `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; this binary cannot prove authenticated device journeys. It is suitable only for package/signature and boot-level checks until a controlled, environment-configured rebuild is made.
- This local acceptance signer is not the Play App Signing identity. The hosted App Links association was not changed and will not match the new local certificate until an authorized operator updates it. No device was attached during this run; installation, recovery, owner isolation, accessibility and full journey acceptance remain open.
