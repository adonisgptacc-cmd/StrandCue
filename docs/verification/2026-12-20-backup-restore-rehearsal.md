# Backup and restore rehearsal — 20 December 2026

## Outcome

The local database recovery and permission verification passed after supplemental grants. The production recovery gate remains open. The current repository backup and restore script discards privileges and restores objects without their original ownership. The full-fidelity experiment below used a separate logical archive with ownership and ACLs included and a separate role inventory.

Candidate `f075787`, with the existing uncommitted backup script and runbook changes preserved. Source was the disposable local Supabase PostgreSQL 17.12.0.000 stack. It had 86 applied application migrations and zero Auth users, Storage objects and deletion tombstones. The target was a fresh, network-isolated container using the same Supabase PostgreSQL image and a separate PostgreSQL cluster and database. Source and target system identifiers were compared and differed.

## Data coverage

| Inventory | Local source | Restored target | Result |
|---|---:|---:|---|
| Physical database tables | 128 | 128 | Match |
| Nonempty physical tables | 16 | 16 | Match |
| Rows across physical tables | 406 | 406 | Match |
| Application public tables | 45 | 45 | Match |
| StrandCue private tables | 27 | 27 | Match |
| Auth tables | 27 | 27 | Match |
| Application migration records | 86 | 86 | Match |

The archive table-data inventory contained 128 entries. Per-table row counts and deterministic digests of sorted JSON row digests matched across all 128 physical tables. No row values were printed or included in this report. Empty tables verify structural coverage only.

The 72 application table names and 86 migration count also matched the hosted Supabase catalog on a read-only check. Hosted Auth had seven identities, while hosted Storage and Vault tables had zero object and secret rows. Provider-managed Realtime and Storage schema inventories differ between the local and hosted versions, so the local archive does not establish complete hosted-data recovery.

## Ownership, privileges and RLS

The first two role preparation attempts failed because the target bootstrap superuser did not match the source. PostgreSQL refused either demoting that bootstrap role or reproducing the original membership grantor. Reinitializing a separate target cluster with the source bootstrap role name, `supabase_admin`, resolved the issues. The source database owner was `postgres`. Role passwords were excluded intentionally.

| Catalog comparison | Source and target entries | Initial differences | After supplemental grants |
|---|---:|---|---|
| Schemas and ACLs | 12 | Two GraphQL schemas | Zero |
| Relations, owners, RLS and ACLs | 136 | Two explicit owner-only ACLs | Zero |
| Functions, owners, security mode, search-path settings and execute ACLs | 397 | Zero | Zero |
| RLS policies | 229 | Zero | Zero |
| Default ACLs | 27 | Zero | Zero |
| Column ACLs | 73 | Zero | Zero |
| Role attributes | 18 | Zero | Zero |
| Role memberships including grantor and options | 31 | Zero | Zero |
| Extensions and owners | 5 | Zero | Zero |
| Database owner and ACL | 1 | Database grants | Zero |

The archive omitted the initial privileges on `graphql` and `graphql_public` and the database-level grants. It also normalized two owner-only relation ACLs to implicit defaults. The isolated target was reconciled with the source by granting schema usage, database connect/create/temp privileges and the two explicit owner grants. A second catalog comparison found zero differences in those three inventories. These grants were applied only on the disposable target. They must be captured and mapped to the intended target database during a repeatable recovery.

The target was verified in a transaction using two synthetic identities. An authenticated owner could see their own profile and could not see the other owner's profile. Both private operation-receipt tables denied consumer SELECT access. Both receipt-cleanup functions allowed service-role execution and denied anonymous and authenticated execution. All 72 application tables had RLS enabled and forced. Service-role tombstone reapplication returned zero reapplications because the source had no tombstones. Synthetic identities were rolled back and the target returned to zero profiles.

The repository's existing disposable regression harness passed all nine safety cases, including same-database, alias, rerouted target and nonempty target refusal, and rollback on RLS, replay and conversion failure.

## Recorded timings

| Measured phase | Duration |
|---|---:|
| Logical archive and password-free role capture | 3.50 s |
| Successful fresh target cluster initialization, role restore, database creation and archive replay | 18.09 s |
| Archive replay alone (included above) | 4.67 s |
| Catalog comparisons | 35.22 s |
| Data inventory and digest comparison | 1.47 s |
| Supplemental grants and revalidation | 2.86 s |
| Tombstone replay and live database permission probe | 0.60 s |
| Sum of measured successful recovery phases after archive capture | 58.24 s |
| Separate script safety regression | 10.08 s |

This is a sum of timed successful steps. It excludes failed setup attempts, time between measurements, operator investigation, network transfer from a hosted project, restoration of services and reopening. Production RTO (4 hours) is unverified.

Archive SHA-256

`2376a96957386b4cbbda00dba7064e2c3852f2b1c5a7f3ea2b06b4f48a5e8284`

Password-free role inventory SHA-256

`2f63a23b24b6e8a202ed961cffd07c813e6e3afae7e77bbc4bb2afbbf25518f1`

## Outstanding production recovery scope

- The current script passes `--no-privileges` when dumping and both `--no-owner` and `--no-privileges` when restoring. A complete automated recovery needs a full archive, separately captured roles and membership grantors, database and initial schema grants, and a permission comparison that refuses mismatches before service reopening.
- A PostgreSQL dump includes Storage database metadata, but excludes object contents, runtime bindings and external services. Hosted Storage currently has no objects. Preserve and test recovery of future media bytes and the associated ownership controls. [Supabase backup documentation](https://supabase.com/docs/guides/platform/backups)
- The public waitlist is a separate Cloudflare D1 database. A read-only check found two signups and a successful Time Travel lookup at 2026-12-20 17:02:06 UTC (30 minutes before lookup). It is outside the PostgreSQL archive. Separate D1 restore proof remains open.
- Supabase Auth configuration, role passwords, signing material, externally managed secrets and encryption keys, Edge Functions, Cloudflare bindings and deployment configuration need recoverable configuration or secret-store procedures. No hosted secrets were read. The local source had zero Auth users, so hosted Auth restoration and session behavior were outside this rehearsal.
- Hosted physical backup inventory could not be retrieved. The Supabase CLI reported that an access token was unavailable and the dashboard browser did not attach. The latest usable production recovery point and RPO (1 hour) remain unverified.
- A recent authorized production backup must be rehearsed in a separate matching recovery environment using a restricted backup location, and measured through service readiness, Auth testing, deletion-tombstone handling and reopening. The local synthetic rehearsal establishes the database mechanism and specific permission gaps.

No hosted database writes, production restore, secret changes or deployments were performed.
