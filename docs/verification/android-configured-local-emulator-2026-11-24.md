# Configured local Android emulator check

Date: 2026-11-24. Source commit: `4b40d6be8ea1cb218dd5efa45c400a2294b32f44`. Verdict: **configured build, signature, install and onboarding launch PASS; release acceptance remains HOLD**.

The ignored `apps/mobile/.env` contains a Supabase HTTPS URL and an `sb_publishable_` client key. Neither is a service-role or secret key. A read-only Auth health request with the publishable key returned HTTP 200. The values were copied into the separate WSL source archive used for the 23 November build; they were not added to Git or printed in the build evidence. The configuration file SHA-256 is `5feae8ea4dd4c9d53cb4f01d9f3bb2d77b5fda2fe216c5b2521c5f309816f16`.

With checksum-verified Node 24.22.2 and the existing Linux Android toolchain, Gradle regenerated the release JavaScript bundle and ran `assembleRelease` with one worker. `BUILD SUCCESSFUL in 24m 44s` (566 tasks executed). Log: `/home/bush850/strandcue-build/gradle-configured-local.log` inside Ubuntu. A private check of the APK's `index.android.bundle` confirmed both public values are embedded, without displaying either value.

| Artifact | SHA-256 |
| --- | --- |
| `C:\scb\artifacts\strandcue-4b40d6b-configured-build-input.apk` | `d6f5d76b09b4ccb33e97d8d51b79f7d3b86a068abdcc2dd975686c1289208551` |
| `C:\scb\artifacts\strandcue-4b40d6b-configured-local-alpha.apk` | `4f2c7f8649519722bd5e5a3d4d97b2ea56edeb28337683239d6c8ef0a21b9a54` |

The signed APK has an adjacent `.source-receipt.json` with the frozen source, configuration-file hash, input/signed APK hashes and public signer fingerprint. `zipalign -c -P 16 -v 4` and `apksigner verify` passed. The signer certificate SHA-256 is `44d36543273ae9bbbe5ed3a6117175f76c0a1ddffe84874b4e2f080e2c204e9f`; package `za.co.strandcue.app`, version `0.1.0`/code 1. This build includes ARM64, ARMv7, x86 and x86_64. It is a separate **local configured test artifact** and does not satisfy the exact hash/ABI pin of `verify:android-candidate` for the earlier two-ABI APK.

On the clean Android 14 x86_64 emulator, `adb install -r` succeeded with the same local signing key. The main activity became top resumed, the app process remained alive, and the screen displayed the onboarding email/password form instead of the missing-configuration screen. Recent logcat inspection found no app fatal exception or app ANR. Screenshot: `C:\scb\artifacts\strandcue-4b40d6b-configured-emulator-launch.png`, SHA-256 `5dee7b8d14e2f241c541bf14a959b1153e03aa7bbc424db50b8601ff460315ef`. The emulator was stopped after capture.

This is a boot and configuration proof only. No hosted account, record or other third-party resource was changed. Signup, email confirmation, recovery, owner isolation, data journeys, App Links, accessibility and physical-device performance remain open. The hosted `assetlinks.json` currently does not associate this local signing certificate with the app; `check:release-links` returns `No association matches the app and reviewed signing certificate` when supplied the colon-formatted public fingerprint.
