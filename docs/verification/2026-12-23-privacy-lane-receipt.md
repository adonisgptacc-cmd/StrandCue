# Privacy lane receipt, 23 December 2026

Lane: export limits, privacy settings and account deletion, owner isolation.
Worktree `.worktrees/sprint-privacy`, branch `sprint/2026-12-23-privacy`, base
`df65557a3abbafcc97d7a8487e0a4c30a82c0cc1`. Tier T3. Release stays HOLD.

## Status

The mobile fixes and their tests are committed locally with this receipt. Not
pushed, merged or deployed. No migration was written.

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

## For the integrator: cancellation looks unreachable (shared file, not edited)

`apps/mobile/src/records.tsx` loads `profiles`, and `profile_read` hides a
deleting account. The app then shows username setup, and `DeletionScreen` is
only reachable past it. "Create my private profile" calls `complete_account`,
which refuses because a tombstone exists. So after a restart or reload, "Cancel
deletion" cannot be reached. Read from source; not reproduced on a device. It
needs an owner-scoped `deletion_status()` check before the setup screen.

## Approval request: one forward migration (protected, not written)

Scope requested: one new file under `supabase/migrations/`, applied to local
disposable databases only. Nothing hosted.

### A. The JSON export ceiling measures compressed bytes

`20261114140000_export_size_guard.sql` compares `pg_column_size(document)` with
50 MB. For a stored document that is the compressed size. A local probe measured
a 5,128,903-byte document as 84,833. The existing test sets the limit to 0 MB, so
it cannot see this. How far the real ceiling is above 50 MB depends on how well
the data compresses.

### B. CSV has no ceiling

The migration comment and `docs/runbooks/export-governance.md` say CSV is
"streamed per-table". It is not: `export_build_csv` builds every file in memory
and stores them in one jsonb value.

### C. The ceiling fails open

`get_max_export_size_bytes()` returns NULL when the config row is missing, so no
limit applies.

Proposed change to `strandcue_private.request_export` (keep the rest, including
`search_path` and grants):

```sql
if v_uid is not null then
  v_job := (v_result ->> 'jobId')::uuid;
  select document into v_document from public.export_jobs where id = v_job and owner = v_uid;
  if v_document is not null and octet_length(v_document::text)
       > coalesce(strandcue_private.get_max_export_size_bytes(), 52428800) then
    raise exception 'payload-too-large' using errcode = 'P0001';
  end if;
end if;
```

The raise rolls the whole call back, so the two `delete` statements are dead
code. Drop them, and revoke the `delete` grants on `export_jobs` and
`export_operations` and the unused `strandcue_config` write grant and policy that
the guard migration added.

### D. A deleting account can still read three child tables

The select policies on `activity_products`, `activity_tools` and
`activity_heat_events` check the owner but not `account_status = 'active'`.
P1-PRIV-03 requires access to be blocked at once. An unexpired session can still
read its own rows directly. Other owners' rows stay hidden. Add the same
`exists(... account_status = 'active')` predicate that `activity_read` has.

### Test plan (write first, watch fail, then migrate)

```ts
// tests/database/export-size-guard.test.ts
it.each(['json', 'csv'])('measures serialized %s bytes, not compressed storage', async (format) => {
  await complete(db);
  await db.exec('set session authorization postgres');
  await db.exec(`insert into public.consent_records(user_id, purpose, granted)
    select '${USER_A}', 'product_analytics', true from generate_series(1, 20000)`);
  await setExportSizeConfig(db, 1);
  await freshAuth(db, USER_A);
  await expect(exportRequest(db, crypto.randomUUID(), format)).rejects.toThrow(/payload-too-large/);
  expect((await db.query('select * from public.export_jobs')).rows).toEqual([]);
});

// tests/database/deletion.test.ts
it('requires an active account on every owner read policy', async () => {
  await db.exec('set session authorization postgres');
  const open = await db.query<{ tablename: string }>(
    `select distinct tablename from pg_policies where schemaname = 'public'
       and 'authenticated' = any(roles) and cmd in ('SELECT', 'ALL')
       and qual <> 'true' and qual not like '%account_status%' order by 1`);
  // Consent history and the tombstone stay readable by design.
  expect(open.rows.map(r => r.tablename)).toEqual(['consent_records', 'deletion_tombstones']);
});
```

Also add the case where the config row is absent. Then run
`tests/database/export*.test.ts`, `deletion.test.ts`, the retention tests and the
PostgreSQL owner-isolation script.

Rollback: the change is one function body, three policies and grant removals. A
disposable database replays from scratch; a later forward migration restores the
previous definitions.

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
- Database tests were not run; no database or migration file changed.
- `.assistant/audits/` is a protected path, so this receipt is the T3 record.

## Proposed merge order

1. This lane's mobile commit (no overlap expected with other lanes; check any
   J-01 UI change to `apps/mobile/src/screens/`).
2. The migration, after approval, as a separate commit with its tests.
3. Integrator updates `docs/state/project-state.md` and corrects the CSV line in
   `docs/runbooks/export-governance.md` together with item B.
