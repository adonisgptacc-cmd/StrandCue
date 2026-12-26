# Privacy lane receipt, 23 December 2026

Lane: export limits, privacy settings and account deletion, owner isolation.
Worktree `.worktrees/sprint-privacy`, branch `sprint/2026-12-23-privacy`, base
`df65557a3abbafcc97d7a8487e0a4c30a82c0cc1`. Tier T3. Release stays HOLD.

## Status

The mobile fixes and their tests are committed locally. Not pushed, merged or
deployed. One migration was approved and added on
2026-12-24; it has not been applied to any hosted database.

## Fixed (unprotected mobile code)

| Defect | Effect before the fix | How established |
|---|---|---|
| The export client required a `Z` suffix and six decimals | Request, status and download responses fail to parse against real Postgres, which returns `+00:00` and trims zeros | SQL read, plus a read-only format probe on local Postgres 17 |
| CSV delivery required a string | Every CSV download fails; the server returns `{ files: {...} }` | SQL and client read; `tests/database/export.test.ts` reads `document.files` |
| Operation id rotated on failure and kept on success | A lost response creates a duplicate export; "Request a new export" replays the old receipt | Source read |
| Cancel-deletion re-authentication copy said "retry deletion" | Points the user at the opposite action | Source read |
| Tapping the selected format rotated the operation id | A retry after a lost response could still duplicate | First review; test |
| `export-not-ready` shown as a raw code | Unreadable error after the document is removed | First review; test |
| Old status kept when a new job id was set | A failed status load showed the old status beside the new job (older than this diff) | First review; test |

`payload-too-large` and `download-link-expired` were also shown as raw codes.
The three CSV refusal tests now assert that the download ran and the alert showed.

Files changed: `apps/mobile/src/export-api.ts`, `export-delivery.ts`,
`screens/ExportScreen.tsx`, `deletion-api.ts`; `tests/mobile/export.test.ts`,
`export-delivery.test.ts`, `export-screen.test.tsx`, `deletion.test.ts`.
No shared API, router, migration, lockfile or project-state file is touched.

## Checks

Node 24.22.3, npm 11.19.1. The Node folder under
`%APPDATA%\fnm\node-versions\v24.22.3\installation` was put first on `PATH`
(`fnm exec` cannot start `npm.cmd` from Git Bash).

| Command | Exit | Result |
|---|---|---|
| `node <node>/node_modules/npm/bin/npm-cli.js ci` | 0 | lockfile unchanged |
| `node node_modules/vitest/vitest.mjs run tests/mobile/export.test.ts tests/mobile/export-delivery.test.ts tests/mobile/export-screen.test.tsx --maxWorkers=1`, before the four fixes | 1 | 3 new tests fail, 27 pass |
| `node node_modules/vitest/vitest.mjs run tests/mobile/export tests/mobile/deletion tests/mobile/list-lifecycle.test.ts --maxWorkers=1` | 0 | 7 files, 59 tests pass |
| `npm run typecheck` | 0 | |
| `npm run lint` | 0 | |
| `... run tests/mobile/export tests/mobile/deletion --maxWorkers=1`, four source files at df65557 | 1 | 7 fail, 37 pass |
| `... run tests/mobile/export-delivery --maxWorkers=1 -t "refuses a CSV bundle"`, CSV guards removed | 1 | 3 of 3 fail |
| `... run tests/mobile --maxWorkers=1` | 0 | 128 files, 2036 tests pass |

The three CSV refusal cases pass against df65557, which refused every CSV object.
The guard-removal run is what shows they can fail. Source files were restored
from copies and checked by SHA-256; `git stash` was not used.

`npm ci` reported 1 low-severity advisory and three install scripts not covered
by `allowScripts` (esbuild, unrs-resolver, workerd). Neither was changed.

## Independent review

A first fresh read-only reviewer confirmed the four original defects, found no
owner-isolation regression and asked for the four follow-ups. A second fresh
read-only reviewer checked the follow-ups and said OK to commit. It ran no tests.

Still open from the second review, all low and not fixed:

1. The restore-from-storage effect is not fenced against a new request. A tap on
   "Create export" before the storage read finishes can bring back the old job or
   its status. Possible fix: bump `generation` at the receipt and skip restore
   once a request has started.
2. Switching format away and back still rotates the operation id.
3. The operation id lives only in component state, so leaving the screen or
   signing in again after a lost response creates a duplicate.
4. `not-found` and `account-not-active` still show as raw codes
   (`authentication-required` too).
5. A `setItem` failure after a receipt shows the raw storage error.
6. After an expired or not-ready error the card still offers "Download export".

## Deletion cancellation after a restart (fixed, second commit series)

Reproduced against 6e7d13b: with the profile hidden by row-level security and
`deletion_status()` answering `deleting`, a freshly started app showed username
setup, and `complete_account` refuses with `account-deleted`. A database test
confirms the server still allows `deletion_cancel()`. Not reproduced on a device. Still open and low: a purge can leave a stale "Sign in
again and retry" line beside the deleted notice, and a cancel on another device
between the two start-up queries shows setup until a restart.

Fix: with no readable profile, `records.tsx` asks `deletion_status()` and shows a
gate with cancel (or the purged notice, or retry) and sign-out. It never offers
username setup until the status is known to be active. `DeletionScreen` shows no
delete form at the gate and reloads status after a failed cancel. The J-01 UI
lane confirmed it has not edited `records.tsx` and does not plan to.

Two username tests in `component-state.test.ts` now answer `deletion_status`
separately; their assertions count only `username_options` calls.

| Check | Result |
|---|---|
| Restart tests before the fix | 4 fail, 1 passes (new account) |
| Three tests for review findings, before those fixes | 3 fail, 5 pass |
| `tests/mobile` plus deletion, export, migration and privacy database tests | 136 files, 2128 tests pass (run before the offline-cancel change) |
| Offline-cancel message test (from the second pass), before its fix | 1 fails; all deletion, component-state and release-stage tests pass after |
| `npm run typecheck`, `npm run lint` | exit 0 |
| Independent review | First pass: draft OK, fix not OK (dead end after a lost cancel response; failed profile query still showed setup). Both fixed; second pass OK to commit |

## Migration (approved 2026-12-24)

`20261223120000_privacy_export_limits_and_deletion_access.sql`. Scope, effects and
rollback are in
[2026-12-23-privacy-migration/approval.md](2026-12-23-privacy-migration/approval.md).

Full suite, typecheck and lint with the migration: 305 files and 5875 tests pass,
10 files and 69 tests skipped; typecheck and lint exit 0. Not run: the live
owner-isolation script and the tests that need a local Supabase stack, because
stacks are shared with other lanes.

## Owner decisions

1. **Export count limit.** Nothing caps how many exports one owner can create.
   Each new operation id stores another full copy for 7 days. A cap needs a
   number that no current document supplies.
2. **Download without recent sign-in.** Creating an export needs a password
   sign-in within 15 minutes. Status and download do not, for 24 hours.
3. **Tombstone content.** `username` and the free-text deletion `reason` are kept
   indefinitely, and cancellation copies both into the lifecycle log. P1-PRIV-03
   asks for the minimum mapping.
4. **Cancellation window.** The worker cron runs every minute, so once deployed
   "Cancel deletion" is open for about a minute. The spec sets a 7-day purge
   target, not a grace period.
5. **Sessions at request time.** P1-PRIV-03 says deletion revokes refresh
   sessions. The request does not; they end when the worker deletes the Auth
   user. If the worker is not running they persist, with data access blocked by
   policy (subject to D).
6. **CSV download format.** The fix writes one `.csv.txt` file with a
   `=== name.csv ===` heading per table, because a zip needs a new dependency.
   Confirm or ask for a different shape.

## Remaining hosted and signed proof

All NOT RUN by this lane.

- [ ] Real backend: JSON export request, status, download, share on a signed build
- [ ] Real backend: CSV download opens and contains every table
- [ ] Downloaded export contains no second owner's identifiers
- [ ] Download refused after 24 hours; document nulled after 7 days by the deployed worker
- [ ] Stale sign-in refused for export, delete and cancel, with the shown copy
- [ ] Lost response during export request: retry returns one job
- [ ] Deletion worker deployed and its once-a-minute trigger observed
- [ ] After deletion: Auth user and sessions gone, refresh fails, old access token reads nothing
- [ ] Hosted access-token lifetime recorded (local config is 3600 s; revoked sessions keep working until expiry)
- [ ] Restore rehearsal runs `deletion_reapply()` before reopening
- [ ] Service-role execute grants on the retention and deletion routines confirmed hosted
- [ ] Privacy settings, export and deletion screens checked with TalkBack and large text

## Not covered

- Privacy settings (consent toggles) were not changed or re-audited beyond their
  storage policy.
- Revoked and expired sessions were reviewed from source only; no new test.
- The `SECURITY DEFINER` check for item D was a static catalogue query against a
  local database at migration 20261114140000, not a behavioural test of every RPC.
- The live-stack database tests were not run.
- `.assistant/audits/` is a protected path, so this receipt is the T3 record.

## Proposed merge order

1. This lane's mobile commit (no overlap expected with other lanes; check any
   J-01 UI change to `apps/mobile/src/screens/`).
2. The migration commit, with its tests.
3. Integrator updates `docs/state/project-state.md` and corrects the CSV line in
   `docs/runbooks/export-governance.md` together with item B.
