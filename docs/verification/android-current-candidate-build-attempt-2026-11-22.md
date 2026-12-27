# Current-candidate Android build attempt

Date: 2026-11-22. Verdict: **BUILD HOLD**; no candidate APK was accepted or signed.

## Frozen source and toolchain

- Candidate source commit: `4b40d6be8ea1cb218dd5efa45c400a2294b32f44`, checked out clean in detached worktree `C:\scb\candidate-4b40d6b`.
- A Git archive of that exact commit was SHA-256 `3e50a8a69ccda8be842ec9b9a3707b3674c9f8847a79df1c9bc862d78eb8550c`. Builds used fresh extractions from this archive, not the dirty documentation worktree.
- Node 24.22.2 Windows x64 was fetched from the official Node archive and its ZIP matched the official `SHASUMS256.txt`. Java 17.0.20.1, Android SDK platform/build-tools 36.0.0, NDK 27.1.12297006 and CMake 3.22.1 were present. Locked `npm ci --ignore-scripts` and Expo Android prebuild passed on the real-path attempts.
- No reusable StrandCue keystore was found in the expected private-signing directory. No credential was read, key created, or signing attempted.

## Build results

| Build root | Result |
| --- | --- |
| `C:\scb\b4b40` | Gradle `assembleRelease` failed after 504 tasks at Ninja object path longer than 260 characters. |
| `C:\scb\b` | Fresh locked install and prebuild; failed after 424 tasks when Ninja could not create the generated Gesture Handler object directory. The failing path measured 263 characters at the parent directory. |
| Mapped `S:\` to `C:\scb\c` | Stopped: npm from the mapped root did not detect workspaces; after reinstalling at the real path, Gradle codegen rejected mixed `S:\` and `C:\scb\c` roots. The mapping was removed. |
| `C:\b` | Fresh locked install and prebuild; failed after 513 tasks at a deeper generated Gesture Handler object directory despite a shorter physical path. |
| `C:\b` with generated app CMake argument `-DCMAKE_OBJECT_PATH_MAX=200` | Incremental retry failed at the same directory. A *new* CMake configuration did record the 200 setting; an earlier cache still showed 1024. The generated path remained too long. |
| `C:\b` with `CMAKE_OBJECT_PATH_MAX=128` | A new CMake configuration recorded the minimum supported value 128. The app native task still failed at the same generated Gesture Handler directory. The edit exists only in the disposable generated `C:\b` build copy. |

Gradle logs are retained outside the repo at `C:\scb\b4b40\gradle-build.log`, `C:\scb\b\gradle-build.log`, `C:\scb\c\gradle-build.log`, `C:\b\gradle-build.log`, `C:\b\gradle-object-path.log` and `C:\b\gradle-object-path-128.log`. The failed `C:\scb\c` attempt reflects the mapped-drive root and is not an app defect. No signed or source-verified APK was produced. Do not distribute an intermediate Gradle output.

## Next engineering action

Resolve the Windows CMake/Ninja generated path at its generating layer or use a controlled long-path-capable build host. The CMake object-path limit alone did not fix this build, even when the effective cache showed 128. Do not change the machine-wide Windows `LongPathsEnabled` setting as an incidental build fix. Once Gradle succeeds, inspect the unsigned input, pin its source/input/native inventory and intended public certificate in a coherent verifier profile, sign through the controlled key workflow, and verify the exact resulting APK and receipt. The existing October verifier pins must not be silently repurposed.
