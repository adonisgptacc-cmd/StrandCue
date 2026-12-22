# StrandCue Android acceptance handoff — J-01 (first reviewed basic wash through Cue Check)

**Status:** read-only evidence handoff. No build dispatch, exception change, push, merge, publication, or hosted change is authorized or performed. c859 and Garnier remain on HOLD. Working tree and the uncommitted dependency patch in `C:\Users\ABADO\.codex\worktrees\ca60\StrandCue` (HEAD `bee1455`, branch `codex/r2-readiness-journey-proof`) are preserved uncommitted.

**Evidence base:** repository files (read-only), live GET of hosted `assetlinks.json`, Node 24.22.3 vitest run of the candidate verifier suite, and dated verification receipts. All quoted hashes, exit codes, and fingerprints are taken from those sources.

## Correction recorded — 14 December 2026

`b47a6bc28ef525629d9d870c0932382f563d6c20` is **historical/superseded** as the J-01 frozen candidate base.
Git ancestry confirms `b47a6bc` is an ancestor of `dbdfd75c3f72afe7c2437ca542d697b2c2824c22` — `b47a6bc` does not contain `dbdfd75`.
`dbdfd75` carries the verified Today Edge import fix (`fix(engine): resolve .ts imports for Today Edge and Node consumers`).
The eventual signed APK must come from a **newly frozen candidate** that includes the verified integration changes (`dbdfd75`) and, once approved, the published Basic Wash content.

Wire evidence is left intact: migration receipts, the wire log's 56 count, and the read-only codex-disposable database check are unchanged.

---

## 1. EAS profiles, Android package, hosted assetlinks.json, signer reconciliation

### Android package ID
`za.co.strandcue.app` — `apps/mobile/app.json` (`android.package`) and `apps/mobile/android/app/build.gradle` (`namespace`, `applicationId`).

### EAS profiles (`apps/mobile/eas.json`)
| Profile | Distribution | Android buildType | Credentials | Submit |
|---|---|---|---|---|
| `development` | internal | apk | — | developmentClient |
| `preview` | internal | apk | — | — |
| `release` | — | app-bundle | remote (EAS-managed / Play App Signing) | — |
| `playInternal` | — | app-bundle | remote, releaseChannel internal | `eas submit --profile production` → `serviceAccountKeyPath ./google-play-service-account.json`, track `internal` |

`playInternal` is the Play-internal-testing distribution path. With `credentialsSource: "remote"`, the installed app is signed by the **Play App Signing certificate** (upload key may differ). `google-play-service-account.json` is **not present in the repo** (glob found none) — it is an external credential the user must supply.

### Hosted assetlinks.json (live fetch, 2026-12-05)
URL: `https://strandcue.adonisgptacc.workers.dev/.well-known/assetlinks.json`
- `package_name`: `za.co.strandcue.app` ✓ matches app package
- `sha256_cert_fingerprints`: `F9:C2:31:91:03:C5:9B:DB:31:15:48:F4:F1:B7:DE:AC:F7:77:46:29:36:F2:D7:1A:F0:DA:28:57:39:0C:2D:60`
- Served with JSON content type, no redirects (per runbook contract).

### Signer evidence — three distinct certificates
| Certificate SHA-256 | Form | Source | Matches hosted assetlinks? |
|---|---|---|---|
| `F9:C2:31:91:03:C5:9B:DB:31:15:48:F4:F1:B7:DE:AC:F7:77:46:29:36:F2:D7:1A:F0:DA:28:57:39:0C:2D:60` | colon | hosted assetlinks.json; Build 5 launch-candidate signer (`docs/verification/device-evidence.md` Build 5); `check:release-links` PASSED against it | YES — it IS the hosted cert |
| `b930b12ee536b12f2b9c562f2baf69aca8449bc21dea95386cc46986dd551fbe` | hex | shared verifier `scripts/verify-android-artifact.ts` (alpha/local identity, source `d8c2818a`, APK `b16ccedf`); `check:release-links` HOLD (does not match hosted) | NO |
| `44d36543273ae9bbbe5ed3a6117175f76c0a1ddffe84874b4e2f080e2c204e9f` (= `44:D3:65:43:...`) | hex | candidate verifier `scripts/verify-android-candidate.ts` (source `4b40d6b`, APK `6b750aaa`); matches local acceptance p12 `CN=StrandCue local acceptance, OU=Development, O=StrandCue, C=ZA`, valid to 2036-11-20, at `%LOCALAPPDATA%\StrandCue\private-signing\strandcue-local-alpha.p12` | NO |

### Which artifact will be installed (distribution path)
- **Play Internal track** (`playInternal` → `eas submit --profile production`, internal track): signed by Play App Signing key; `google-play-service-account.json` required externally. Installed-app cert = Play App Signing certificate. For App Links verification, that cert must equal the hosted assetlinks fingerprint (`F9:C2:31:...`).
- **Local/internal signed build**: signed with the local keystore; to receive the installed-app association its certificate must equal the hosted assetlinks cert (`F9:C2:31:...`).

### Mismatches and missing evidence (flagged)
1. **Candidate verifier signer (`44d36543...`) ≠ hosted assetlinks cert (`F9:C2:31:...`).** An APK signed with the candidate's cert will not receive the installed-app (App Links) association until the hosted asset statement is updated to that cert — a separate approved hosted action — or a release signer matching the hosted cert is chosen.
2. **No release keystore in repo** (`**/*.keystore` → none). **No `google-play-service-account.json` in repo** — external credential, not to be committed.
3. Hosted assetlinks cert matches Build 5 (source `7a08f310`, October) — neither the superseded J-01 candidate base `b47a6bc` (historical) nor `4b40d6b`; `dbdfd75` carries the verified Today Edge import fix and is the new candidate base.
4. `release`/`playInternal` use `credentialsSource: "remote"`; the actual signing certificate for the Play internal track is not evidenced in the repo.

---

## 2. Android candidate verifier audit (Desktop checkout)

### Files audited
- `scripts/verify-android-candidate.ts` — candidate profile (UNTRACKED in Desktop checkout)
- `tests/tooling/verify-android-candidate.test.ts` — candidate verifier regression suite (UNTRACKED)
- `scripts/verify-android-artifact.ts` — shared artifact verifier (TRACKED)

### Root cause
The shared verifier hardcodes the **legacy alpha artifact** (`d8c2818a`): 22 native libraries (`expectedNativeLibraryNames`), native-manifest hash `c459015a...`, input hash `d582bdf4...`, signer `b930b12e...`, and a hard `nativeZipEntries.length !== 44` → `NATIVE_ZIP_SET_MISMATCH`.

The candidate profile (`4b40d6b`) expects a different identity: **25 libraries**, **50 zip entries** (2 ABIs × 25), signer `44d36543...`, input hash `17083bbf...`, APK `6b750aaa...`. The validation functions (`validateAndroidNativeManifest`, `verifyAndroidArtifact`, `verifyAndroidArtifactCli`) ignore the passed profile and apply the hardcoded legacy constants, so candidate evidence is rejected.

### Independently confirmed failures (Node 24.22.3, `vitest run tests/tooling/verify-android-candidate.test.ts`)
| Test (line) | Expected | Received | Failure |
|---|---|---|---|
| `accepts only the candidate native inventory…` (51) | `true` | `false` | 25 candidate libs vs 22 hardcoded legacy libs |
| `passes matching evidence…` (68) | `PASS` | `HOLD` | 50 candidate zip entries vs hardcoded 44 |
| `prints the candidate signer…` (91) | exitCode `0` | `1` | CLI returns HOLD (same root cause) |
| `pins the frozen source, input, signer…` (42-48) | — | PASS | profile constant pins only |

Result: **3 failed, 1 passed** (matches the recorded baseline in `docs/state/project-state.md`). Additionally `npm run verify` stops at typecheck (exit 2) on these untracked files (readonly `string[]` vs mutable, argument-count mismatches), so it never reaches the audit gate.

### Additional gaps
- Candidate pins `sourceCommit: '4b40d6b'` (old baseline), **not** the historical candidate base `b47a6bc28ef525629d9d870c0932382f563d6c20` (`docs/verification/candidate-baseline-2026-11-25.md`); `b47a6bc` does not contain `dbdfd75`, which carries the verified Today Edge import fix.
- No signed APK artifact identity exists for `b47a6bc` (historical); the new candidate base is `dbdfd75`.
- ZIP-validation concern still open: every rejected native ZIP entry must hard-fail, including invalid offset metadata (`candidate-baseline-2026-11-25.md`, `step4-lane-b-device-inventory-2026-11-26.md`).
- Signer/assetlinks mismatch (section 1).

### Disposition
**HOLD — not ready to gate the candidate.** Do not let the verifier gate J-01 in its current state.

### Repair plan (before the verifier enters the candidate)
1. Generalize the shared verifier: parameterize native library set, zip entry count, ABI set, and hashes from the profile (remove hardcoded legacy constants), or add a candidate-specific validation path.
2. Re-point the candidate profile to `dbdfd75` + the actual signed-artifact hashes (`sourceCommit`, `inputApkSha256`, `signedApkSha256`, `signerSha256`, `nativeManifestSha256`, ABIs, library list) once a `dbdfd75`-based build exists.
3. Reconcile the signer: sign the `dbdfd75`-based candidate with a cert matching hosted assetlinks (`F9:C2:31:...`) — requires the local/release key and a hosted assetlinks update (separate approved hosted action) — or choose a release signer matching the hosted cert.
4. Close the ZIP-validation concern: malformed ZIP entries (wrong compression method, non-16-KiB offset) must hard-fail; prove with fixtures.
5. Fix typecheck errors in the untracked verifier files.
6. Rerun both verifier suites → 0 failures before the verifier gates any decision.

---

## 3. Execution checklist — frozen candidate, J-01 (signed Android, basic wash → completed Cue Check)

Evidence required to pass each gate is named; no PASS is claimed for any gate not yet evidenced.

### A. Commit and artifact identity
| Gate | Required evidence | Status |
|---|---|---|
| Candidate source commit identity | `b47a6bc28ef525629d9d870c0932382f563d6c20` is historical (does not contain `dbdfd75`); new candidate base `dbdfd75c3f72afe7c2437ca542d697b2c2824c22` + seven-path manifest, each with SHA-256 | Documented; no signed build exists yet |
| Signed APK artifact identity | `sourceCommit`, `inputApkSha256`, `signedApkSha256`, `signerCount`, `signerSha256`, ABIs, native-manifest hash, bundle hash from the exact signed artifact | NOT evidenced — no signed `dbdfd75`-based APK (`b47a6bc` is historical) |
| Artifact hash receipt | `.source-receipt.json` with only `sourceCommit`, `inputApkSha256`, `signedApkSha256`; signed hash = SHA-256 of exact APK verified | NOT evidenced |
| Verifier passes against candidate profile | `verify-android-candidate.ts`/`verify-android-candidate.test.ts` exit 0, 0 failures | BLOCKED (3 failures + typecheck exit 2) |

### B. Device availability
| Gate | Required evidence | Status |
|---|---|---|
| Controlled physical device or emulator | `adb devices` shows an online device/emulator; model + API recorded | BLOCKED — `adb devices` reported none attached; `ANDROID_HOME` unset (SDK exists at `%LOCALAPPDATA%\Android\Sdk`) (`step4-lane-b-device-inventory-2026-11-26.md`) |
| Test operator | Named human to run device matrix | UNASSIGNED |

### C. Cold/warm confirmation and recovery
| Gate | Required evidence | Status |
|---|---|---|
| Cold start sign-in → onboarding → Passport | Device log showing first launch, sign-in, minimum Passport completion | NOT RUN — depends on signed build + device |
| Warm start resume after process death | Device log; resume at authoritative revision, no stale content | NOT RUN |
| Recovery link cold/warm (expired/reused/verifier-missing) | Device log; invalid flows grant no access, fresh "request new link on this device" path | NOT RUN; hosted Auth HTTPS allowlist entry dated 24–25 Nov, not re-checked; browser Worker fallback not deployed |
| Installed-app link opens app | `adb shell pm get-app-links za.co.strandcue.app` reports `verified`; real recovery link tap opens app | BLOCKED — hosted assetlinks cert (`F9:C2:31:...`) does not match candidate signer (`44d36543...`) |

### D. TalkBack and large text
| Gate | Required evidence | Status |
|---|---|---|
| TalkBack traversal pass | Per-screen verdicts logged (release-workflow.md Phase 1.3) | NOT RUN — no device session, no independent accessibility reviewer |
| Largest-text pass + scaling guard | No clipped controls (release-workflow.md Phase 1.4) | NOT RUN |
| Contrast spot-measure (6 pairs vs WCAG AA) | Table complete, FAILs fixed (Phase 1.5) | NOT RUN |
| Accessibility review packet sign-off | Reviewer signature + date (Phase 1.6) | NOT RUN — independent reviewer not engaged |

### E. J-01: exact owned products → completed Cue Check
| Gate | Required evidence | Status |
|---|---|---|
| Reviewed basic-wash content published | Exact owned shampoo + conditioner versions (Garnier Banana pair) authored by Human A, reviewed by distinct Human B, published | BLOCKED — Garnier HOLD (16 Nov packet); no two-human-reviewed published packet |
| Account → minimum Passport → owned products | Signed-device journey evidence tied to APK hash, signer, commit, environment | NOT RUN |
| Targeted questions → plan and reasons | Device evidence; plan inspectable | NOT RUN |
| Step recording → completed Cue Check | Dated test matrix, screenshots/logs, pass/fail verdict; tied to APK hash + signer + commit | NOT RUN |
| Negative cases fail honestly | Unsupported / wrong-version cases rejected | NOT RUN |

**J-01 disposition (per `candidate-requirement-ledger-2026-11-25.md`):** Partial / content blocked. No complete signed-device run from account through Cue Check on a new APK identity; older APK/emulator evidence is not transferable; no published reviewed packet; `npm run verify` exit 1 on two pre-existing review-date HOLDs.

---

## 4. First actionable blocker, owner/authorization, local prep, g3hv deadline

### First actionable blocker
**No signed APK artifact exists for the historical candidate base `b47a6bc`, and the candidate verifier cannot verify it.** `b47a6bc` does not contain `dbdfd75`, which carries the verified Today Edge import fix; the new candidate base is `dbdfd75`. The verifier is pinned to old baseline `4b40d6b` with signer `44d36543...` that does **not** match the hosted assetlinks cert `F9:C2:31:...`, its shared validation functions hardcode the legacy 22-library/44-entry artifact (3 test failures + typecheck exit 2), and `npm run verify` is held at HOLD by the unexcepted `c859` minimatch advisory (`ADVISORY-UNEXCEPTED`). Until a `dbdfd75`-based build is signed, the verifier is repaired/repointed, and the signer/assetlinks mismatch is resolved, no J-01 device run is possible.

Secondary blocker within the same chain: hosted App Links association requires the installed-app cert to equal `F9:C2:31:...`; no available candidate signer matches it, and updating hosted assetlinks is a separate approved hosted action (cutover owner currently `UNASSIGNED`).

### Owner / authorization needed to clear
| Item | Owner | Authorization |
|---|---|---|
| Signed `dbdfd75`-based build + keystore credentials | HUMAN (device, credentials, signatures — `release-workflow.md`) | User |
| Hosted assetlinks update + Supabase Auth allowlist re-check + Worker fallback deploy | Separate approved hosted action; cutover owner `UNASSIGNED` — must be named before first release cut | User / cloud operator |
| c859 exception (to clear `npm run verify` dependency gate) | Maintainer (risk-acceptance proposal drafted, `approvedOn` NOT set) | User / maintainer |
| Device + test operator for device matrix | HUMAN | User |

### Preparation that can proceed locally now (read-only, no build dispatch)
- Verifier audit + repair plan (this document) — done
- Identity reconciliation (EAS profiles, package, hosted assetlinks, signer evidence) — done
- Execution checklist (section 3) — done
- Confirm device/emulator availability (`adb devices` reported none; `ANDROID_HOME` unset) — needs user-controlled device
- Typecheck/lint of **tracked** code (the untracked verifier files fail typecheck; do not edit them as part of this read-only task)

### g3hv review deadline (reported separately)
- Advisory: `GHSA-g3hv-75wg-m249` (minimatch, CVE-2026-118764), active, range `>=7.0.0 <11.0.1`, patched `11.0.1`.
- Existing exception: `reviewOn` renewed to `2026-12-04`; under the policy (renewal the day after `reviewOn`), the record becomes **review-due on `2026-12-05 UTC` (today)** and **expires `2026-12-10`**.
- If the registry is unchanged (no renewal today), the g3hv exception enters `EXCEPTION-REVIEW-DUE` on `2026-12-05 UTC`, keeping `audit:dependencies` / `npm run verify` at HOLD and blocking commits/releases that require a green verify gate.

---

## Known limitations
- Hosted evidence is a single live GET of `assetlinks.json`; no Supabase dashboard or Cloudflare access (hosted changes not authorized).
- No signed `b47a6bc` (historical) artifact exists; no signed `dbdfd75`-based artifact exists either, so no artifact hash, signer match against the new candidate, or device result can be evidenced yet.
- System Node is `v25.1.0` (outside engines `>=24 <25`); Node 24.22.3 is available at `$env:TEMP\node24\node-v24.22.3-win-x64\node.exe` and was used to confirm the three verifier test failures.
- `docs/state/project-state.md` remains the authoritative cross-session log; this handoff supplements it for the J-01 Android acceptance slice.
