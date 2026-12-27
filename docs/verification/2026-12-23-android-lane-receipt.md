# Android lane receipt, 23 December 2026

Assigned branch `sprint/2026-12-23-android`, base `df65557a3abbafcc97d7a8487e0a4c30a82c0cc1`
(confirmed, clean at start). Static preparation only. **Release is HOLD.**

**Deviation:** the session's write guard refused edits in `.worktrees/sprint-android`. These documents
are on branch `sprint/2026-12-23-android-docs`, created from the same base in the session's own
worktree. `sprint/2026-12-23-android` was not changed.

## Scope and files

Documentation only; no code, test, product, UI, auth, migration or protected file changed.

- `docs/verification/2026-12-23-android-signed-test-plan.md`
- `docs/verification/2026-12-23-android-lane-receipt.md`

## What was run

Node 24.22.3. No dependency install, test suite, build, emulator, `adb` or database. There are no
`node_modules`, so **the verifier test suites are NOT RUN**.

| Check | Result |
|---|---|
| Probe: candidate verifier CLI with injected tool output for a debuggable, cleartext APK | exit 0, `ANDROID-ARTIFACT-PASS` |
| Retained `app-c2`, `c4`, `c6` SHA-256 against `apk-identity.txt` | All three match |
| `app-c6` bundle SHA-256 | `6a9c5326...54ef`, matches |
| `apps` and `packages` tree IDs recorded for `app-c6`, against `df65557` | Match (`5e153c41`, `461ac7f2`) |
| `app-c6` signature and alignment (`apksigner`, `zipalign -c -P 16`) | v2 and v3, `CN=Disposable J01 Debug`; aligned |
| `app-c6` manifest | debuggable, cleartext allowed, backup allowed, `autoVerify` true, x86_64 only |
| `app-c6` bundle scan | No production Supabase host, no service-role token; contains synthetic test content |
| Native library identity computed from `app-c6` | exit 0 |
| `GET` of the public hosted `assetlinks.json` (read only) | 200, fingerprint `F9:C2:31:...` |

The recorded "source tree" `749ae154...` was not reproduced (removing
`docs/verification/evidence` from `df65557` gives `c04d07de...`). The commit also holds documents that
may have been written after the build; that explanation is not verified.

## Verifier branch comparison

`codex/android-candidate-verifier` (`65da7b9`) is an ancestor of `df65557`, so its ABI fixes are in the
candidate and there is nothing to merge. `git diff --stat 65da7b9 df65557 -- scripts` lists no
`verify-android-*` file.

## Evidence matrix

"Recorded local" is the 23 December results sheet, not rerun by this lane. "On `app-c6`" says whether
the final APK itself showed the case. Signed is the release track.

| Case | Recorded local | APK that showed it | On `app-c6` | Signed |
|---|---|---|---|---|
| 01, 02, 04, 07, 08, 09, 13, 17 | PASS | 22 December APKs, carried | NOT RUN | NOT RUN |
| 03, 10, 14, 15 | PASS | `app-c2` | NOT RUN | NOT RUN |
| 05, 06, 11, 12, 19 | PASS | `app-c6` | PASS | NOT RUN |
| 16 | PASS | Local backend (L3); `app-c6` for the screens | Screen isolation only; API refusals are backend evidence | NOT RUN |
| 18 | PARTIAL | `app-c6` | PARTIAL | NOT RUN |
| 20 | PARTIAL | `app-c4` | NOT RUN | NOT RUN |
| 21 | PASS | `app-c4`, `app-c5` | NOT RUN | NOT RUN |
| 22 | PARTIAL | Theme calculation and screenshots | NOT RUN | NOT RUN |

No case is recorded FAIL. Recorded local totals are 19 PASS, 3 PARTIAL. `app-c6` showed 5 PASS, 1
PARTIAL and the screen part of J01-16. Its `apps` and `packages` trees match `df65557`, but it is a
repackaged debug APK with a synthetic overlay and an older native shell, not a build of that commit.

J01-10 was shown on `app-c2`. The wording of the before-start withdrawal refusal changed afterwards,
on a path J01-10 exercises, and the case was not rerun. The evidence README says the later changes
touch no exercised path; rerun J01-10 on the candidate.

## The three partials

| Case | What is shown | What is missing | Who can close it |
|---|---|---|---|
| J01-18 recovery | Warm and cold links reach the new-password form on `app-c6` | Delivery was by explicit intent, so Android link verification is untested; the test signer does not match the hosted statement; hosted redirect allow-list unverified | Owner (signer and allow-list), then this lane on a device |
| J01-20 TalkBack | Accessibility tree of 12 screens, no unlabelled control | Nobody listened; no order, focus or announcement evidence; no per-screen verdicts | A named person, plan section 6 |
| J01-22 contrast and language | Theme colour pairs pass AA | Not measured from device pixels; no human plain-language review; "Apply" without product name | Reviewer; J-01 UI lane for the wording |

## Findings for other owners

Verifier and harness (this lane; not changed because no test slot was available):

1. The candidate verifier does not check the debuggable or cleartext flags or the bundle, so a build
   with synthetic content or the wrong backend can PASS. Proposed: reuse the internal verifier's
   manifest and bundle checks in the candidate CLI, tests first.
2. `android-local-preflight.ts` is pinned to `d8c2818`, so a PASS says nothing about a new candidate.
3. Recorded on 20 December and not rechecked here: a negative multiple-of-16384 ZIP offset passes
   `verifyAndroidArtifact` when called directly (not reachable through the CLI).
4. The 23 December `apk-identity.txt` does not record `app-c5`, which J01-21 relies on. The retained
   file of that name hashes to `8802329a80f25905c94f37db89b84b746477b100d35e7f5dc13f3731e3bc5591`;
   that it is the APK used is inferred from its name. `app-c3` (`ffb0f782...`) is also unrecorded. The same
   file lists J01-19 under `app-c4`, while the README, results sheet and transcript say `app-c6`.
5. The retained `app-c*.apk` files are in another session's temporary folder and can be lost.

J-01 UI lane (from the 23 December evidence): steps read "Apply" without the product; shelf items show
"Unnamed shelf item" in the extra-use picker; a withdrawn preview still shows its steps above the
notice; withdrawal is not rechecked on return to the foreground.

Auth and privacy lanes: saving the current password as the new one tells the user to request a new
link; decide `allowBackup` for release builds (only the debug APK was inspected).

Ops: apply `20261223090000` and `20261223100000` before shipping an app that needs them.

## Signing key

The owner answered on 23 December that they do not hold, or are not sure they hold, the `F9:C2` key.
A read-only look found it under
`%LOCALAPPDATA%\Packages\OpenAI.Codex_2p2nqsd0c76g0\LocalCache\Local\StrandCue\private-signing\`:
`local-release.p12`, `password.dpapi`, `local-release.cer` and `assetlinks.json`. It is not at the
`%LOCALAPPDATA%\StrandCue` path the records give, which holds only the alpha key.

- The public certificate's SHA-256 is the hosted `F9:C2:31:...:2D:60`.
- The 10 October launch-candidate APK beside it matches its recorded SHA-256 `9d13fcd6...` and is
  signed with that certificate.
- The keystore and password record were not opened, so **signing with the key is untested**.

**Risk:** uninstalling or resetting the Codex app can delete that storage, and with it the only copy
found. The DPAPI password record can be read only by this Windows user. The owner should make a
protected backup of the key and its password before anything else.

## Blockers for the signed test

No frozen candidate; no clean release build; the `F9:C2` key is not backed up or tried on a candidate; no isolated hosted backend with the new migrations; hosted redirect
allow-list unverified; no published reviewed content or second reviewer; no QA accounts; no physical
device, operator or accessibility reviewer; no HTTPS method for the lost-response case on a release
build.

## Decisions needed from the owner

1. Back up the `F9:C2` release key (see "Signing key") and approve its use to sign the candidate. No
   hosted asset-statement change is needed for it.
2. Which hosted project is the disposable test backend.

## Proposed merge order

J-01 UI, auth/privacy and ops/migration changes first; then this lane's verifier hardening; then
freeze the candidate; then the device slot. These two documents can merge at any point.

## Not done

An independent read-only review by a separate agent found no broken links and no wrong APK grouping
other than the points above; its findings are applied. It could not check the live asset statement,
the retained APKs, the probe or the tree calculation. No `.assistant/audits/` entry (protected path). No change to `docs/state/project-state.md`. No
`npm run verify`.
