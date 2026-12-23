# Runbook for backup and restore rehearsal

The rehearsal replays a fresh archive into an empty, disposable PostgreSQL database. The recovery targets are RPO ≤1 hour and RTO ≤4 hours. RPO requires separate evidence of the latest usable recovery point. Full service recovery timing also includes provisioning and reopening.

## Prerequisites

- Direct connections to the source and a fresh target created from `template0`, with matching PostgreSQL versions, database encoding, collation and extensions. Both roles need access to `pg_catalog.pg_control_system()`. The source must be able to read all archived rows and catalogs. The target role needs permission to restore original owners and grants and run validation. Use stable direct endpoints. Supply credentials through the environment.
- PostgreSQL 17 client tools (`pg_dump`, `pg_dumpall`, `pg_restore`, `psql`), `gzip`, `sha256sum` and `cmp`.
- Quiesce writes that advance sequences and changes to roles or permissions for a fidelity rehearsal. The archive and database manifests share an exported snapshot, while sequence increments and the password-free cluster role inventory have PostgreSQL-specific snapshot limitations.
- Preprovision the original roles, attributes and membership grantors. A separate database can share cluster roles with the source, so the restore script validates roles without modifying them. For a fresh isolated cluster, initialize PostgreSQL with the source bootstrap role name and restore the verified `.roles.sql` sidecar, omitting the single CREATE ROLE statement for that existing bootstrap role. Never replay this cluster-wide role inventory against a shared or production cluster. Provision passwords and external secrets through the authorized secret-store procedure.
- The release candidate checkout, with `bash -n scripts/backup-restore.sh` passing.

## Steps

1. Set `SUPABASE_PROJECT_REF` to the source label, `DATABASE_URL` to the direct source URL and `REHEARSAL_TARGET_DATABASE_URL` to the direct scratch database URL. Set `BACKUP_DIR` to the designated private backup location.
2. Run `bash scripts/backup-restore.sh rehearse --dry-run`. Expect confirmation of a separate empty target. The script compares PostgreSQL system identifiers and database OIDs, including when the connection strings use different aliases.
3. Run `bash scripts/backup-restore.sh rehearse`. It writes the full archive, supplemental grants, fidelity manifest and password-free role inventory in a unique private directory and verifies all four checksums. The restore session checks target identity and emptiness again and refuses a database whose name matches the archive's source, including on another cluster. Use a distinct scratch database name and a source database name containing only ASCII letters, digits, underscores, periods or hyphens, starting with a letter, digit or underscore. The archive retains owners and ACLs. Supplemental database and initial schema grants are applied automatically and the restored data, ownership, role membership and permission digest must match before tombstone replay and RLS validation commit. Provision a fresh target for a repeat run.
4. Record the restore duration and any separately verified recovery-point age and end-to-end service recovery time. The timer covers archive replay, automated permission/data checks and tombstone replay on the prepared target.

The standalone `backup` command produces the same four-file bundle and checksum receipt. Keep the files together. The standalone `verify` command checks the complete bundle and archive readability. The standalone `restore` command is for explicitly authorised operational restores and uses the same fidelity, tombstone and RLS checks. Use `rehearse` for exercises because it has the source-identity guard. Legacy archives without the permission and fidelity sidecars require a separately reviewed recovery.

## Before reopening after an operational restore

A restore returns the database to the backup's point in time. The script replays
deletion tombstones held in the archive; decisions made after the backup are not
in it. Re-record them before clients can connect:

- account deletions made after the backup, then reconcile Auth identities (see
  [account deletion](account-deletion.md));
- rows added to `strandcue_private.guidance_withdrawals` after the backup, so
  withdrawn guidance cannot be started again.

Keep a separate operator record of both as they happen. The database copy being
restored cannot supply them.

`restore` over a database that already holds a Supabase schema failed in the 23
December rehearsal, even with a matching archive: `pg_restore --clean` cannot
drop an inherited `realtime` partition constraint. Recovery needs an empty
target, and no supported command yet restores an existing archive into one.
See the [23 December rollout runbook](backend-rollout-2026-12-23.md#rollback).

## Disposable local regression

From PowerShell at the repository root, use the PostgreSQL 17 image.

```powershell
docker run --rm --network none --mount "type=bind,source=$((Get-Location).Path),target=/repo,readonly" postgres:17 bash -c 'sed "s/\r$//" /repo/tests/tooling/backup-rehearsal-local.sh > /tmp/backup-rehearsal-local.sh && bash /tmp/backup-rehearsal-local.sh'
```

The harness initializes its own cluster inside the container and uses synthetic rows. Its container has no external network or writable repository mount. The command normalizes the harness script's line endings inside the container before executing it: a Windows working tree can check the script out with CRLF endings, which bash cannot parse. The committed blobs are LF; on a CRLF working tree, any direct `bash scripts/backup-restore.sh ...` or `bash -n` step needs the same normalization first.

## Recording evidence

Attach the candidate commit, rehearsal timestamps and checksum receipt to the gate review. Record the backup and restore scope and any remaining production gates. File each quarterly run under `docs/verification/`.

The [20 December 2026 rehearsal](../verification/2026-12-20-backup-restore-rehearsal.md) identified supplemental database and initial schema grants and verified a manually reconciled target. The follow-up [automated recovery rehearsal](../verification/2026-12-20-backup-restore-automated.md) exercises the permission-preserving script. Hosted recovery-point age and service reopening time remain open.
