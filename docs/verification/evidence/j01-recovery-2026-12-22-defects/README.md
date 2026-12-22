# J-01 emulator defect fixes: installed-app evidence (local, synthetic)

Run `j01rec261222`, 2026-12-22. Level L4 on the disposable emulator `j01rec-api34`
(Android API 34, x86_64) against a disposable local Supabase stack (88/88
migrations). This is not signed-device acceptance. Release remains HOLD.

## Candidate and APK

| Item | Value |
|---|---|
| Base | `d97fb75a7097b3acf8fa9d48f8a70b32f377c81b` |
| Branch | `codex/j01-emulator-defects-2026-12-22` |
| Candidate commit | `aa3ea380e8a77097ccf3fcbe23645be292db37b6` |
| `apps/` tree | `5dc5252aa307635d3da5842c874e652d936a5e71` |
| `packages/` tree | `4bd5547148d9c7b7212ea041d75086b8c969310c` |
| APK SHA-256 | `a93e8dffe0d1ab028e2e516f5c5c8542174ba7c3a4d328c5a418f746fb9178ab` (equal to the copy installed on the emulator) |
| APK | debug, embedded JS bundle, package `za.co.strandcue.app`, versionCode 1, versionName 0.1.0, targetSdk 36, compileSdk 37, x86_64 |
| Debug signer SHA-256 | `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c` |

The APK was built from the candidate's app sources with a test-only overlay: a
synthetic reviewed bundle, evidence registry and capability review replace the
three checked-in draft modules. It is not candidate content and is not committed.
The Windows path limit needed `CMAKE_OBJECT_PATH_MAX` and a short
`buildStagingDirectory` in the generated (uncommitted) Gradle file.

## Changes in the candidate

- Integrated: `fd3d3e2`, `3009fa1` (unconfirmed save and retry wording), `c274c25`
  (one execution per recommendation run).
- Also adopted, beyond the three requested: `0bff663` (replay a confirmed command
  before the timestamp skew check; adds migration `20261222130000`) and `abd1a78`
  (do not keep a request refused as timestamp-out-of-range). Without them a retry
  made more than five minutes later could never succeed.
- Fixed: offline cold start needed a relaunch; Today headline while a routine
  runs; duplicate save-error message (resolved by the integrated wording commits);
  Cue Check told the owner answers were unsent after a committed save; missing
  copy for `run-already-executed`; a background reconnect could replace the
  sign-in form after "Sign in instead".

## Results

Counts are runs / executions / events / execution operations / Cue Checks for
owner A. Every screenshot listed is from the APK above.

| Requirement | Screens | Database and HTTP corroboration |
|---|---|---|
| Lost start response, retry | h01, h02 | 3/3/9/9 before and after retry; `ef4d1c84` sent twice |
| Lost step 1 response, retry after 5m49s | h03 (second file), h04 | 3/3/10/10 unchanged; `a720fe01` sent twice |
| Cold restart restores the routine | h05 | same execution `adf080a0` |
| Offline cold start, reconnect without relaunch | h06, h07 | same process id before and after (`process-ids.txt`) |
| "Sign in instead" survives reconnect | h08 | no request after reconnect until sign-in |
| Owner B signs in while A is mid-routine | h09 | B's Today shows only the check-in prompt; B: 0 executions, events, Cue Checks |
| Owner B after A's routines finished | g01, g02 | B's Check-ins has no routine listed |
| Lost step 2 response, restart, finish | h10, h11, h12 | events 11, then 12 after finish; "Your routine is complete" |
| Cue Check reopened after cold restart | e02, e03, e04 | one stored record, only the answered field |
| Lost Cue Check response, wording, retry | e05, e06 | Cue Checks 2 before and after; `6fdbc11c` sent twice |
| Completed run cannot run again | f01 | `start_protocol_execution` 409, counts unchanged; `other-device.log` |

Owner B made one plan request (one recommendation run; no product to plan with)
and started nothing. h03's first file shows the confirmation prompt before anything was sent. The
first lost Cue Check response (`cc75151d`, 13:24 UTC) ran on an earlier build of
this branch; it exposed the wording defect fixed above, and also wrote once.

## Verification

Node 24.22.3, `--maxWorkers=1`, with `STRANDCUE_PG_DSN` pointing at the
disposable stack so the PostgreSQL concurrency suites run.

| Stage | Exit |
|---|---|
| check:runtime, typecheck, lint | 0 |
| test:coverage: 308 files passed, 3 skipped; 5844 tests passed, 32 skipped, 0 failed; 91.25 / 85.14 / 92.08 / 94.08 % (statements, branches, functions, lines) | 0 |
| audit:control-plane, export:web, check:expo, audit:dependencies | 0 |

All `.pg.test.ts` suites ran. Skipped by the chain: the live API suite, the two
wire suites, seven tests of `real-postgres-concurrency` and one Android
preflight test. Run separately on a freshly reset disposable database, the live
API suite and the Basic Wash wire suite passed 15 of 15. The other skipped tests
were not run.

The first run of the chain failed one test: `J01-05d` still asserted that a
completed run could be started again. It now asserts the refusal.

## Independent review

Three static reviews by a separate agent, none running code. The first found no
security, isolation or duplicate-write blocker; its findings led to the adopted
follow-up commits, the `run-already-executed` copy and a reconnect fix. The
second found no blocker. The third covered the later sign-in form change,
`J01-05d` and these evidence claims; it found no code blocker, and the claims it
disputed were corrected.

Open, not fixed:

- A request that never reached the database, retried more than five minutes
  later, is reported as not saved and blamed on the device clock.
- A committed correction whose response is lost, then edited and saved, reports
  that the check-in changed on another session.
- A saved check-in lists confirmed steps by raw action value ("1. apply",
  screen e04), which J01-22 does not allow.
- If the stored session is revoked while the sign-in form is open after "Sign in
  instead", the form changes to sign-up.
- Migrations `20261222120000` and `20261222130000` must be applied before this app
  version ships.

## Files

| File | Content |
|---|---|
| `screenshots/` | App screens (file name ends with UTC time; the device clock in them shows UTC+2) |
| `device-http.jsonl` | Proxy log: method, path, outcome, status, operation id. No headers or bodies. The final APK's traffic starts at 13:37 UTC |
| `operation-ids.txt` | Mutation operation ids from that log |
| `database-counts.txt` | Timestamped counts and executions, from before to after each step |
| `apk-identity.txt` | APK digest, size, badging and signer |
| `process-ids.txt` | Process id before and after offline recovery |
| `database-cuecheck.txt` | Stored Cue Check rows without owner id |
| `other-device.log` | Second-device start and finish of the run later refused in the app |
