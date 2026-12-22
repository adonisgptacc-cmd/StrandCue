# Current-candidate Android emulator smoke check

Date: 2026-11-24. Source commit: `4b40d6be8ea1cb218dd5efa45c400a2294b32f44`. Verdict: **install and launch PASS; authenticated/device acceptance remains HOLD**.

The signed, strictly verified candidate APK was `C:\scb\artifacts\strandcue-4b40d6b-universal-local-alpha.apk` (SHA-256 `6b750aaa3db0289763715a9b0da05117bb263300736e64dbe3acf1b752d68b1f`). ADB initially found no attached device. The existing StrandCue emulator contained the same package signed by a different certificate, so `adb install -r` returned `INSTALL_FAILED_UPDATE_INCOMPATIBLE`. Its installed app and data were preserved.

A separate clean `strandcue-candidate-4b40d6b` Android 14 x86_64 emulator was created under `C:\scb\avd`. The APK installed successfully. Launcher activity `za.co.strandcue.app/.MainActivity` became top resumed, and the app process remained alive. The visible screen identified itself as a development build and asked for the project Supabase URL and public key; this matches the absent build values. Screenshot: `C:\scb\artifacts\strandcue-4b40d6b-clean-emulator-launch.png`, SHA-256 `fc4df9e2d9f20c940cd3a2bd649b9f178c8ae4054968f7f7522032de6761ec86`.

During first boot, the low-memory emulator displayed a transient Android “Process system isn't responding” dialog. After selecting Wait, the app stayed foreground and the screen was captured without the dialog. No app `FATAL EXCEPTION` or app ANR appeared in the inspected recent logcat window. The emulator was then stopped.

This proves installation and launch only. It does not prove signup, recovery, owner isolation, data journeys, App Links, accessibility or real-device performance. The current shell has neither `EXPO_PUBLIC_SUPABASE_URL` nor `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; a controlled configured rebuild and a device QA run remain necessary. `npm run check:release-links` also held because no reviewed signing certificate fingerprint was supplied for that invocation.
