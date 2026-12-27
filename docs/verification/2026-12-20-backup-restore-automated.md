# Automated permission-preserving recovery — 20 December 2026

## Result

The revised local backup script restored the complete disposable Supabase database to a separate PostgreSQL 17 cluster and verified data, original ownership, ACLs, role membership, RLS and sequence state before committing. Supplemental grants that required manual repair in the earlier rehearsal were applied automatically. The local work is uncommitted.

The source was the existing disposable Supabase stack at candidate `f075787` with 86 applied migrations and no Auth identities, Storage objects or deletion tombstones. A dedicated recovery container shared its local network namespace to read the source via loopback. The fresh recovery cluster used a different port and physical database identity. The repository was mounted read-only. No production data, credentials or live services were modified.

## Changes

- The archive includes original owners and ACLs. A password-free cluster role inventory, supplemental grant SQL and a source fidelity digest are stored alongside the archive. The checksum receipt binds every file in the bundle and verifies after relocation.
- An exported read-only source snapshot is shared by the archive and database manifests. The source manifest runs with row security disabled so a restricted backup role fails if it cannot read the full dataset. Limit concurrent sequence advances and role changes during a fidelity rehearsal.
- The target must have matching roles, attributes and membership grantors. Preprovisioning the role inventory in the dedicated target preserves the source when cluster roles are shared. The script automatically restores database owners, schema ACLs and supplemental grants, and refuses a mismatch before the transaction commits.
- Fidelity validation includes physical table content digests, sequence values, schema and relation ownership and ACLs, function ownership and execute ACLs, policies, column and default ACLs, roles, membership grantors, extensions, types, languages, publications, foreign-data objects, large objects and database-level owner and ACL.
- Both rehearse and explicitly authorized standalone restore reapply deletion tombstones and validate RLS in the recovery transaction. The separate verify command checks the complete archive bundle and archive readability without writing to an implicit database.

## Recovery checks

| Check | Result |
|---|---|
| Full archive, permission sidecars and checksum | Pass |
| Source and target fidelity digest before commit | Match |
| Application migration inventory | 86 |
| Physical table inventory | 128 source and 128 target |
| Independent table row count and digest comparison on the preceding full run | 406 rows, zero mismatches |
| Application RLS | All 72 application tables enabled and forced |
| Synthetic owner isolation and private receipt ACLs | Pass |
| Service-role Heat Coach and treatment programme cleanup | Pass, zero expired receipts |
| Deletion tombstone replay | Pass, zero source tombstones |
| Relocated backup bundle and standalone restore | Pass |
| Final source, archive, rehearsal and standalone post-commit fidelity comparison | Exact match |
| Disposable safety regression | 10 cases passed, including unexpected consumer grant rollback |
| Script contract tests | 4 passed |

Post-restore permission probes used two synthetic identities in a rolled-back transaction. No identity data is included in this report.

## Timing

The final automated rehearsal ran at 17:50 UTC on 20 December 2026, with the source and target independently identified and the target initially empty.

| Measurement | Elapsed |
|---|---:|
| Initial verified backup capture for role preprovisioning | 1.968 seconds |
| Fresh recovery cluster initialization, role inventory verification and preparation | 22.41 seconds |
| Final backup plus automated recovery rehearsal | 11.022 seconds |
| Final archive replay, fidelity check, tombstone replay and RLS validation | 7 seconds |
| Standalone recovery from relocated bundle | 6.999 seconds |
| Independent table and ownership permission probe (preceding full run) | 6.63 seconds |
| Final disposable regression harness | 64.54 seconds |

The final archive SHA-256 was `0a54da936e94d31c3d762aa41db7ea74bc03766009bb367e30ee27b5a6673a1b`. The supplemental grant, fidelity and role-inventory checksums also verified. The rehearsal and standalone targets matched the archived fingerprint independently after both commits.

The separate measurements exclude time between runs, retry and investigation time, provider restoration and reopening. The production recovery time objective of four hours and recovery point objective of one hour are still unverified.

The isolated PostgreSQL target warned that its WAL level was insufficient for logical publication. Database replay and permission verification succeeded. Supabase Realtime, Auth, Storage services and secret-store reconfiguration were outside this local database exercise.

## Remaining production recovery boundaries

The role bundle omits passwords. Runtime configuration, database settings containing secrets, signing and encryption material, Storage object bytes, Cloudflare D1 waitlist data and externally managed services need their own recovery procedures. The previous [coverage rehearsal](2026-12-20-backup-restore-rehearsal.md) records these separate requirements and the hosted backup-inventory access limitation.
