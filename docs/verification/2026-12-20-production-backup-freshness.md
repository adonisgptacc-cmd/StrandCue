# Production backup freshness and historical recovery — 20 December 2026

## Status

Production recovery-point target is unmet on the available backup evidence. The latest protected manual production archive located on this machine was created at 2026-11-25 16:56 UTC. At the 20 December check it was approximately 601 hours old, exceeding StrandCue's one-hour maximum recovery-point age. The hosted organization was confirmed to be on the Free plan, which does not include automatic daily backups. The provider backup-list command could not authenticate locally. [Supabase backup documentation](https://supabase.com/docs/guides/platform/backups)

The available November archive's SHA-256 matched its recorded checksum. Its inventory had 83 table-data entries and 237 ACL entries. The protected encrypted backup remains present. The existing plaintext copies recorded in the 25 November report also remain present. No existing backup was modified or removed.

The current hosted database was healthy and had 86 migration records, seven Auth identities and zero Storage objects. A fresh production dump could not be made because the production PostgreSQL connection requires the existing database password, which was unavailable through the non-interactive connection. A secure local credential entry was requested. No password or connection secret was put into this record.

## Historical archive recovery measurement

The 25 November production archive was transferred to a different, network-isolated PostgreSQL container using the same PostgreSQL/Supabase image version as the live database. The target used the matching bootstrap administrator and database owner. Current hosted role attributes and membership grantors were used to provision the isolated cluster without passwords. The historical archive predates the complete role and data fidelity manifests added in commit `3905ae6`.

The archive restored with original object owners and ACLs enabled and exit code zero.

| Verification | Recovered result |
|---|---:|
| Physical tables | 83 |
| Migration records | 28 |
| Auth identities | 7 |
| Storage objects | 0 |
| Application tables | 42 |
| Application tables without enabled and forced RLS | 0 |
| Historical consent function owner | postgres |
| Deletion reapplication permission | service role allowed; anonymous and authenticated denied |
| Tombstones reapplied | 0 |

The archive's historical inventory and the recovered results match the prior migration reconciliation record. The complete historical role and data digest verification is unavailable because that older backup lacks the new fidelity sidecars. The result does not certify recovery of the current 86-migration production database.

| Measured phase | Time |
|---|---:|
| Isolated PostgreSQL cluster initialization | 34.01 seconds |
| Role and empty database preparation | 1.24 seconds |
| Transfer, checksum validation and archive replay | 3.14 seconds |
| Archive replay alone, included above | 1.77 seconds |
| Historical validation and tombstone replay | 0.45 seconds |
| Sum of measured recovery steps | 38.84 seconds |

The timing concerns the stale historical database only. It excludes obtaining a fresh archive, recovery of external services and reopening. Current production recovery time and the four-hour operational objective remain unverified. The disposable historical recovery container was removed after verification. The live production database was queried read-only.

## Next recovery evidence

Use the existing database password through the local secure entry to create a fresh full archive and new permission/role manifests. Retain the encrypted backup securely and recover it in an isolated separate target. Record backup freshness, source-to-target fidelity, Auth/service readiness and the elapsed operational recovery time.
