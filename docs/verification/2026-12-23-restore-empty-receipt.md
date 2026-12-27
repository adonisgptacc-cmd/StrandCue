# Restore an existing archive into an empty target: 23 December 2026

Release status stays **HOLD**. Local only; no hosted resource was read or changed
and no production backup was used.

Change: `scripts/backup-restore.sh restore-empty`, based on `a9c5577`.

## Checks

| Check | Result |
|---|---|
| `tests/tooling/backup-rehearsal-local.sh` in `postgres:17`, `--network none` | Exit 0, 18 PASS: the 11 `rehearse` cases and 7 for `restore-empty` |
| `vitest run tests/tooling/rehearsal.test.ts`, Node 24.22.3 | 8 of 8 pass |

## Throwaway Supabase stack

`db start` with project id `strandcue-restore-proof`, database port 63322,
Supabase CLI 2.117.0, 90 migrations, synthetic `auth.users` rows. The script ran
with PostgreSQL 17.11 tools in a container attached to the database container.

| Step | Result |
|---|---|
| `backup`, then `restore-empty --dry-run` into a `template0` database | Pass, nothing written |
| `restore-empty` with the target role `postgres` | Refused by the server: `must be able to SET ROLE "supabase_admin"`; target left without the schema |
| `restore-empty` with the target role `supabase_admin` | Exit 0 in 6 s; 90 migrations and 3 users in source and target; `deletion_reapply()` returned `reapplied: 0` |
| Same command again (populated target) | Refused |
| Source database as target | Refused |

The stack and its volume were removed afterwards. Other stacks were not touched.

## Limits

- Source and target shared one cluster, so the roles already existed.
- No deletion tombstone existed, so reapplication was exercised on real schema
  with nothing to reapply. The container test covers a reapplication that deletes
  a row.
- An 86-migration archive was not replayed through this command.
- Timings on synthetic data do not show RTO, and nothing here shows RPO.
- No app or Edge Function ran against the restored database.

## Open script items (found, not fixed)

- Native Windows Git Bash: `backup` fails with `Invalid source snapshot` because
  the carriage return from `psql` stays on the line read from the coprocess.
- A bundle made on Linux fails `verify_bundle` on native Windows: `sha256sum`
  there writes `hash *name`.
