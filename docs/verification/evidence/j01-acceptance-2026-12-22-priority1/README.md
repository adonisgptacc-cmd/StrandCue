# J-01 local acceptance, run p1acc261222 (22 December 2026)

Local mechanism evidence only. The content is synthetic, the backend is a
disposable local Supabase stack and the device is an emulator (API 34). Nothing
here is signed-device, human-review or hosted evidence. Release stays HOLD.

Results: [j01-acceptance-results-local-2026-12-22-priority1.csv](../../j01-acceptance-results-local-2026-12-22-priority1.csv).
13 PASS, 5 PARTIAL, 4 NOT RUN.

## Builds

Two APKs, identified in `apk-identity.txt`:

- `b01cb8e` carried cases 01 to 17.
- `f57611a` differs only in the running-routine screen (engine rule references
  removed). On it: plan, start, both steps, finish, Cue Check, force-stop and
  reopen (screenshots `p01` to `p03`), with account data carried over by
  `adb install -r`. Other cases were not repeated on it.

The final code, `e444aad`, adds review fixes after `f57611a`: wait durations on
running steps, and ending a password recovery whose session is gone. These are
covered by unit tests only and are in no APK. The synthetic content has no wait
step, and recovery needs the signed setup. Gates: `verification-summary.txt`.

## Environment

- Fresh database: all 88 migrations applied (`migrations-db.txt`).
- Synthetic overlay on a disposable copy; the checked-in draft content was
  served only for case 09 and then replaced.
- Faults were injected by `scripts/j01-recovery-device-proxy.mjs`
  (offline, or response dropped after commit).
- Some set-up changes (shelf rematch, archive, add) were made by a second
  signed-in client through the ordinary owner RPCs (`api-probes.jsonl`).

## Files

`device-http.jsonl` (method, path, outcome, status, operation id),
`operation-ids.txt`, `database-counts.txt`, `database-records.txt`,
`process-ids.txt`, `api-probes.jsonl`, `screenshots/` (half size).

## Open findings

1. A same-day Passport change leaves the value ambiguous while Today asks the
   owner to add it again (case 03).
2. Running steps read "Apply" without naming the product (case 05).
3. There is no control for recording an extra use, and a Cue Check lists only
   confirmed steps, so skipped, substituted and changed steps do not show
   there; a routine with none confirmed reads "No completed step was recorded"
   (case 14).
4. From the earlier static review, not reproduced: if a stored session for
   account A was never verified in this launch and B signs in via "Sign in
   instead", A's reminder owner state is not cleared (`apps/mobile/src/auth.tsx`).
