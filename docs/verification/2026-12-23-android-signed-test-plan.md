# Android candidate verification and J-01 signed-device test plan

Prepared 23 December 2026 from static inspection of `df65557a3abbafcc97d7a8487e0a4c30a82c0cc1`.
Status: **READY FOR REVIEW; nothing in it has been executed as acceptance. Release is HOLD.**

This plan extends the [J-01 pack](j01-acceptance-pack-2026-12-20.md). Case setup, expected results and
verdict rules stay there; this file adds what has to be true of the APK, the device, the backend and
the data before a signed verdict counts. It authorises no build dispatch, hosted change or publication.

## 1. Entry gates (all required before any signed case)

| Gate | Requirement | State on 23 December |
|---|---|---|
| G1 Candidate | One clean commit, integrated across lanes, `npm run verify` result recorded | Not frozen |
| G2 Clean build | Gradle release build from that commit (section 2), no repackaging | Not built. The J-01 APKs of 23 December are repackaged debug builds |
| G3 Signer | Signing certificate equals the hosted asset statement, or an approved asset-statement change | Hosted serves `F9:C2:31:91:...:2D:60` (read 23 December). That is the Build 5 local release certificate in [device evidence](device-evidence.md). It is not `b930b12e` (alpha), `fac61745` or `2c4e3cdc` (test builds). The `F9:C2` keystore and its protected password record exist in the Codex app's private storage (receipt, "Signing key"); they have not been used to sign a candidate |
| G4 Backend | Named hosted project, isolation for QA accounts confirmed, migration inventory equal to the candidate | Isolation recorded as `blocked_production` on 18 October. `20261223090000` and `20261223100000` are not shown as applied |
| G5 Auth redirects | Hosted allow-list matches `.../auth/callback?sb_flow_id=...` | Unverified. The exact entry did not match on local Auth; the wildcard form was needed |
| G6 Content | Reviewed, published exact-version shampoo and conditioner; two distinct human reviewers; publication approval | Not met (see the J-01 pack, product review boundary) |
| G7 Accounts | Two consenting adult QA accounts (A, B), passwords kept outside Git and chat | Not provisioned |
| G8 Device and people | Physical ARM64 device with TalkBack, named operator, independent accessibility reviewer | Unassigned |

## 2. Repeatable clean build and verification

This procedure has not been run end to end. Run it on the frozen commit `<sha>`, in a fresh short
directory outside the repository (the repository folder carries a Low integrity label, which makes
executables inside it fail to write elsewhere). Node 24.22.3, JDK 17, SDK platform 36, build-tools
36.0.0, NDK 27.1.12297006, CMake 3.22.1. One heavy job at a time, in the coordinator's queue.
Memory is a known risk: clean Gradle builds under WSL failed on this host on 23 December.

`npm run check:android-local` is **not** a gate for this build: it checks the fixed commit `d8c2818`,
not the candidate. Use it only for its Java, SDK, path and disk probes, or repair it first.
`npm run verify:android-artifact` pins the same historical identity and will HOLD any new candidate.

1. Export the commit, do not copy a working tree: `git archive <sha>` into the scratch directory.
2. `npm ci` there. Record the `package-lock.json` SHA-256.
3. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the named test
   backend, in the process only. No service-role or secret key anywhere in the build.
4. In `apps/mobile`: `npx expo prebuild --platform android --clean`. Then in `apps/mobile/android`:
   `.\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a,x86_64`.
5. Keep the Gradle output unchanged. Sign a copy with `apksigner sign --out`, following the signing
   mechanics in [local-android-apk](../runbooks/local-android-apk.md), but with the key that gate G3
   settles on, not the alpha key that runbook names. Never re-zip.
6. Write `<apk>.source-receipt.json` with `sourceCommit`, `inputApkSha256` (Gradle output),
   `signedApkSha256`.
7. Write `identity.json`. The candidate verifier requires all of: `packageName`, `sourceCommit`,
   `inputApkSha256`, `apkSha256`, `signerCount`, `signerSha256`, `abis`, `nativeLibraryNames`,
   `nativeManifestSha256`, `versionName`, `expectedVersionCode`. Take values **from sources other than
   the APK under test** wherever one exists: commit from Git, signer from the keystore's public
   certificate, package and version name from `app.json`, version code from the generated
   `build.gradle` (`app.json` sets none; the default is 1). `nativeLibraryNames` and `nativeManifestSha256`
   can only be read from the build, so record them as observed, not expected. List ABIs sorted
   (`arm64-v8a`, `x86_64`), because the manifest hash depends on their order. To compute the two
   native values, a small script is needed: `inspectAndroidNativeManifest` in
   `verify-android-artifact.ts` has no CLI. Take the ABIs and library names from the `lib/<abi>/*.so`
   entries of `jar tf`, and pass their count, the names and a command runner to the function.
8. `node scripts/verify-android-candidate.ts <signed.apk> <identity.json>` from the repository at
   `<sha>`, and keep stdout, stderr and exit code.
A PASS does not prove the APK was built from `<sha>`: `sourceCommit` and `inputApkSha256` are only
compared with the hand-written receipt. Provenance rests on the recorded build log of steps 1 to 5.

9. **Manual checks the candidate verifier does not make** (a PASS from step 8 alone is not enough):

| Check | Command or method | Pass condition |
|---|---|---|
| Not debuggable | `aapt dump badging <apk>` | No `application-debuggable` |
| No cleartext | `aapt dump xmltree <apk> AndroidManifest.xml` | `usesCleartextTraffic` absent or false, and no `networkSecurityConfig` that permits cleartext (parse it as the internal verifier does) |
| Backup setting | Same dump | `allowBackup` value recorded; privacy lane decides whether it is acceptable |
| Backend in bundle | Extract `assets/index.android.bundle`, run `scanBundleStrings` from `verify-android-internal-artifact.ts`, and search for the test backend's host | Host present; no other Supabase host; no service-role token; no `10.0.2.2:54321`. The scan lists Supabase hosts and port 54321 as endpoints, so also search for any other address the build could have used. A compiled bundle may join strings, so search the raw bytes for `supabase.co` too |
| No secret key | Pass the known secret values to `scanBundleStrings` in the process only, and search for `sb_secret_` | No known value present; each `sb_secret_` hit explained (libraries carry the bare prefix) |
| No test content | Search the bundle for `Synthetic journey claim`, `Synthetic guidance source`, `Synthetic independent test report` | No match. In the repository these strings occur under `tests/`, not in app source |
| Link filter | Manifest dump | `autoVerify` true, host and `/auth/callback` as in `app.json` |

## 3. Install identity

Record, per device and before the first case:

1. `adb shell getprop ro.product.model`, `ro.build.version.release`, `ro.product.cpu.abi`. Use a
   device alias in shared evidence.
2. Use a dedicated device or profile. A signer change forces an uninstall, which destroys data: do not
   install over the preserved AVD or a tester's existing install.
3. `adb install <signed.apk>`.
4. `adb shell pm path za.co.strandcue.app`, pull `base.apk`, and confirm its SHA-256 equals the
   signed APK's. If the store split the APK, record every split hash and the delivery route instead.
5. `apksigner verify --print-certs` on the pulled file; `adb shell dumpsys package
   za.co.strandcue.app` for versionCode, versionName and first-install time.
6. `adb shell pm get-app-links za.co.strandcue.app` must report `verified` for the callback host.

Any rebuild, re-sign, migration or content change starts a new run identity. Do not splice runs.

## 4. Backend and data requirements

- Hosted test project with the candidate's full migration set and Edge functions, identified by alias.
  Record the deployed function source identity, not only that it responds.
- Published bundle: packet digest, publication ID and version, exact shampoo and conditioner version
  IDs and formula identifiers. No synthetic overlay.
- A draft or unreviewed state for J01-09 and an authorised way to withdraw content for J01-10 that
  does not affect other users. Without a dedicated project both cases are BLOCKED.
- A wrong-formula version and a hand-entered unlisted product for J01-07 and J01-08.
- Accounts A and B with real mailboxes under the tester's control.
- Read access to owner-scoped row counts for before and after receipts, by a named person. No
  service-role key on the device or in evidence.
- Fault control for J01-11 to 13: airplane mode and force-stop cover offline and process death. The
  local proxy used for the lost-response case (J01-12) speaks plain HTTP, which a release build should
  refuse; agree an HTTPS method first or record it BLOCKED.
- Cleanup owner and expiry date for every account and row before the first write.

## 5. Signed cases, all 22

Every case is **NOT RUN**. All cases need G1 to G5, G7 and G8; "Also" lists what else blocks them.

| Case | Also | Evidence to capture in addition to the pack |
|---|---|---|
| 01 Account and Passport | none | Real confirmation email opened on the device |
| 02 Exact owned pair | G6 | Version IDs bound to shelf rows |
| 03 Targeted question | G6 | Missing fact named, then saved and reloaded |
| 04 Inspect preview | G6 | Execution and event counts before and after |
| 05 Confirm and execute | G6 | Start, step and finish receipts |
| 06 Cue Check | G6 | Same answers after force-stop |
| 07 Unknown version | G6 | No execution or check-in row written |
| 08 Wrong formula | G6, second version | Selected IDs and refusal |
| 09 Draft content | Controlled draft state | No plan, no write |
| 10 Withdrawal | G6, migration `20261223100000`, isolated content lifecycle | Publication transition and execution state |
| 11 Offline before request | G6 | Network transitions, final state |
| 12 Lost save response | G6, HTTPS fault method | Same operation ID, one row |
| 13 Pause and process death | G6 | Process IDs before and after |
| 14 Actual deviation | G6, migration `20261223090000` | Plan unchanged, extra use recorded |
| 15 Account switch | G6 | Recording of the whole switch |
| 16 Cross-owner API | G6 | Status codes and unchanged counts for A |
| 17 Optional answers and history | G6 | Original answers retained after correction |
| 18 Cold and warm recovery | none | `get-app-links` output; link tapped from the mail app, not sent by intent; signed out before each tap; process absent for cold |
| 19 Invalid recovery | none | Reused, expired, missing-verifier outcomes |
| 20 TalkBack | G6 | Section 6 |
| 21 Largest text and display | G6 | Font and display settings, per-screen verdicts, settings restored |
| 22 Contrast and plain language | G6 | Six pairs measured from device screenshots, named reviewer |

Order: 01 to 06 continuously as A; then 14, 17, 11 to 13; 15 and 16; 07 to 09; 18 and 19; 20 to 22; 10 last, because withdrawal removes the content the other
cases need.

## 6. TalkBack listening pass (J01-20)

An accessibility-tree dump (including `scripts/android-driver.ts`) is not a TalkBack result. A person
listens, on the signed build, with speech output on, navigating by swipe only.

For each screen (sign-up, sign-in, recovery new-password, Today, targeted question and check-in questions, preview, running
step, save failed and retry, finished, Cue Check, Shelf and product match, My Hair, Settings), record:
reading order; every control's spoken name and role; focus position after navigation, dialogs and
errors; whether saving, saved, unconfirmed and failed states are announced once; any false success;
touch exploration reaching every control; verdict PASS or FAIL; reviewer and date. Audio or video
with captions is kept in restricted evidence. One checkbox for the whole app is not a verdict.
