# Migration approval package: export limits and deletion-state access

Status: **awaiting approval**. Nothing under `supabase/migrations/` has changed.

## What approval covers

1. Copy [proposed-migration.sql](proposed-migration.sql) to
   `supabase/migrations/20261223120000_privacy_export_limits_and_deletion_access.sql`,
   dropping its "PROPOSAL ONLY" header.
2. Add that name to `trustedMigrationNames` in
   `tests/database/migration-inventory.test.ts`.
3. Point `tests/database/privacy-migration-proposal.test.ts` at the migrated
   schema: remove the apply step, the rollback comparison and the rollback
   replay. Keep the `migration_admin` assertion that a configured limit is
   readable.
4. Run on disposable local databases only. Nothing hosted.

If another lane has added a later migration first, the file takes the next free
timestamp.

## Changes

| # | Today | After |
|---|---|---|
| 1 | The JSON ceiling uses `pg_column_size`, which measures compressed storage. A 5,128,903-byte document measured 84,833 in a local probe | `octet_length(document::text)`, the serialized size |
| 2 | CSV has no ceiling, although it is built in memory and stored as one value | The same ceiling applies to both formats |
| 3 | A missing config row returns NULL, so no limit applies | 50 MB |
| 4 | A deleting account can read `activity_products`, `activity_tools`, `activity_heat_events` | Requires `account_status = 'active'`, as `activity_read` does |
| 5 | The mutator role holds `delete` on `export_jobs` and `export_operations` for a cleanup that the raise already rolls back | Grants revoked |

Deleting accounts keep reading their own consent history and tombstone, and can
still call `deletion_status()` and `deletion_cancel()`.

## Effects to accept before approving

- The same 50 MB number now means more. Exports that pass today because they
  compress well, and any CSV over 50 MB, will be refused with
  `payload-too-large`. The app tells the user to contact support.
- A replayed request is measured again. A stored export over the new ceiling
  would be refused on replay.
- The measured size is Postgres's compact JSON text. The JSON file the app
  writes is indented, so one just under 50 MB on the server can be well over it
  on the device. CSV errs the other way, because JSON escaping is counted.
- Oversized exports that already exist stay downloadable until they expire.
- The document is still built in full before it is measured, so this limits what
  is kept and downloaded, not server memory during the request.

## Regression tests

`tests/database/privacy-migration-proposal.test.ts` applies the SQL above to
in-memory databases. 10 tests pass, including a configured limit read under `migration_admin`. With the apply step removed, the six
behaviour tests fail: both formats' limits, the 50 MB fallback, the delete
grants, the policy sweep and the child rows of a deleting account. The other
tests cover under-limit export and replay, rollback to the current definitions,
and applying plus rolling back as a non-superuser `migration_admin`.

After migrating, also run `tests/database/export*.test.ts`, `deletion.test.ts`,
`migration*.test.ts`, the retention tests and the PostgreSQL owner-isolation
script.

## Rollback

[rollback.sql](rollback.sql), applied as a later forward migration, restores the
two functions, the three policies and the two grants as they are today,
including their defects. No rows are changed in either direction, so there is no
data to recover. A disposable database can instead be rebuilt from scratch.

## Not covered

- Whether hosted Supabase runs migrations as a role that satisfies these grants.
  The `migration_admin` replay is the local stand-in.
- The unused write grant and policy on `strandcue_config` stay. Removing them
  needs a check of which role owns the table when hosted.
- Deleting accounts were checked through table policies, not by calling every
  `SECURITY DEFINER` function. The second review also found, all older: a
  replayed `export_request` returns the old receipt (not the document),
  `username_options` has no status check, and `is_own_run_withdrawn` answers for
  the account's own run.
- `authenticated` can execute the inner `request_export_before_*` functions in
  `strandcue_private`, which skip the ceiling. The API exposes only `public`, so
  this is defence in depth and is not changed here.
- No cap on how many exports one owner can create. That still needs a number.
