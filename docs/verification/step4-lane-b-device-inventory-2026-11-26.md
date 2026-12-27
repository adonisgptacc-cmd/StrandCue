# Step 4 Lane B — installed-app and accessibility inventory, 26 November 2026

**Release disposition: BLOCKED.** This is an inventory and plan only. No signed
APK was built, no device run was performed, no hosted setting was changed and no
older APK evidence was transferred to the frozen candidate. Baseline: commit
`622d0fb39f1ab35b6c861eaab1e5f86a6ccaaedc`, fresh worktree
`C:\Users\ABADO\.codex\worktrees\step4-lane-b\StrandCue`, branch
`codex/step4-lane-b-device-inventory`, Node `v24.22.2` available for checks.
Reviewer: the OpenCode maintainer agent; not an independent QA or accessibility
review. Governing document:
[the Step 4 work order](../superpowers/plans/2026-11-26-step-4-r0-r1-release-gates-work-order.md)
(local untracked planning artifact copied from the source worktree).

## 1. Identity inventory

| Item | Observed value | Source and limit |
| --- | --- | --- |
| Android application ID | `za.co.strandcue.app` | `apps/mobile/app.json` at `622d0fb`; unchanged from historical builds. |
| Candidate source commit | `622d0fb39f1ab35b6c861eaab1e5f86a6ccaaedc` | Frozen candidate; no signed build exists for it. |
| Local acceptance signing cert | SHA-256 `44:D3:65:43:27:3A:E9:BB:BE:5E:D3:A6:11:71:75:F7:6C:0A:1D:DF:FE:84:87:4B:4E:2F:08:0E:2C:20:4E:9F`; subject `CN=StrandCue local acceptance, OU=Development, O=StrandCue, C=ZA`; valid to 2036-11-20 | Read in memory from `%LOCALAPPDATA%\StrandCue\private-signing\strandcue-local-alpha.p12` with its DPAPI-protected password. The password was never printed or copied into Git. This is a local acceptance identity, not a Play release identity. |
| Hosted App Links asset statement | `GET https://strandcue.adonisgptacc.workers.dev/.well-known/assetlinks.json` → HTTP 200, `application/json; charset=utf-8`, relation `delegate_permission/common.handle_all_urls`, package `za.co.strandcue.app`, fingerprint `F9:C2:31:91:03:C5:9B:DB:31:15:48:F4:F1:B7:DE:AC:F7:77:46:29:36:F2:D7:1A:F0:DA:28:57:39:0C:2D:60` | Fetched read-only on 2026-11-26. It does **not** match the local acceptance certificate above. |
| `check:release-links` | exit 1 with the reviewed local fingerprint: `ANDROID-LINK-ASSOCIATION-HOLD: No association matches the app and reviewed signing certificate.` | `npm run check:release-links` with `STRANDCUE_ANDROID_CERT_SHA256` set to the 44:D3… fingerprint. Correct behaviour: it refuses to claim a verified installed-app association. |
| Auth HTTPS allowlist | Dated 24–25 November record says the HTTPS redirect `https://strandcue.adonisgptacc.workers.dev/auth/callback` was added to hosted Auth's allowlist | Recorded in `docs/verification/candidate-baseline-2026-11-25.md`. Not independently re-checked: this work order grants no hosted access and forbids hosted changes. |
| Browser fallback | Local Worker implementation with focused tests exists; deployment to the Worker host is **not** done | Same dated baseline record. `npm run check:release-links` only validates the asset statement; it does not prove fallback routing. |
| Prior APK identities | Local alpha artifact source `d8c2818a…`, signer SHA-256 `b930b12e…`; configured-emulator build source `4b40d6b…`; other dated preview APKs in `docs/verification/device-evidence.md` | Historical only. None matches `622d0fb` or the local acceptance cert; none is reused as candidate proof. |

The assetlinks mismatch is a concrete blocker: an APK signed with the current
local acceptance certificate will not receive the installed-app association
until the hosted asset statement is updated to that certificate (or a new
release signer is chosen and published there). That is a separate approved
hosted action, not something this work order performs.

## 2. Candidate-specific verifier profile plan

No replacement profile was added. The coupled four-file verifier group recorded
at `622d0fb` belongs to an older APK and is deferred; the ZIP-validation concern
raised by verifier maintainers is still open. Before relying on any new profile:

1. Choose and review one signing identity for the candidate build (local
   acceptance or a purpose-made release key) and keep its password/DPAPI file
   outside Git.
2. Build a signed APK from `622d0fb` plus the reviewed integrated lanes, with
   checksum-verified Node 24 and the Linux Android toolchain recorded in
   `docs/verification/android-configured-local-emulator-2026-11-24.md`.
3. Record `sourceCommit`, `inputApkSha256`, `signedApkSha256`, `signerCount`,
   `signerSha256`, ABIs, native manifest hash and bundle hash from that exact
   artifact. Expected ABIs from prior builds are `arm64-v8a` and `x86_64`, but
   the new profile must use the actual build output, not the old expectation.
4. Close the ZIP-validation concern with the verifier maintainers and review
   the new profile and its focused tests before the verifier gates any decision.
5. Update the hosted asset statement to the chosen signer in a separate approved
   action, then run `check:release-links` and an installed-app cold/warm check.

## 3. Device and accessibility matrix (all blocked at this baseline)

| Case | Status | Why |
| --- | --- | --- |
| Fresh account confirmation, cold start, installed-app link | BLOCKED | No signed candidate APK; asset statement does not match the available signer. |
| Fresh password recovery, cold and warm starts, installed-app link | BLOCKED | Same; no consumed link or password change was attempted. |
| Token-free browser fallback | BLOCKED | Worker change not deployed and no hosted deployment is authorised here. |
| Owner switching, offline/retry, background/resume, Today error wording | BLOCKED | Requires the same signed build and a controlled device. |
| TalkBack, large text, contrast, touch targets | BLOCKED | No device session and no independent accessibility reviewer engaged. |
| Full signed-device J-01 | BLOCKED | Also depends on reviewed basic-wash content publication. |

Environment facts: `adb devices` reported no attached device; no emulator was
running; `ANDROID_HOME` is unset although an Android SDK exists at
`%LOCALAPPDATA%\Android\Sdk`. No emulator observation from this lane is offered
as real-device evidence.

## 4. Actions required from the owner / third parties

- Approve a candidate signing identity and a signed build (EAS builds are paid
  and are not commissioned by this work order).
- Provide a controlled physical device and a test operator for the matrix above.
- Approve the hosted assetlinks update, Auth allowlist re-check and Worker
  fallback deployment as separate reviewable actions.
- Engage an independent accessibility reviewer; do not treat a maintainer
  observation as that review.
- Keep the basic-wash publication as a separate J-01 dependency.

**Verdict:** inventory PASS as documentation; all installed-app, accessibility
and J-01 gates remain **BLOCKED/HOLD**. No signed-device result is claimed.
