# Step 4 Lane D — recurring backup design and external review packets, 26 November 2026

**Release disposition: HOLD.** This lane produces a design, a rehearsal plan and
review-ready packets. It does not create a recurring job, change hosted settings,
touch production data, commission a reviewer or claim RPO/RTO compliance.
Baseline: commit `622d0fb39f1ab35b6c861eaab1e5f86a6ccaaedc`, fresh worktree
`C:\Users\ABADO\.codex\worktrees\step4-lane-d\StrandCue`, branch
`codex/step4-lane-d-backup-design`. Governing document:
[the Step 4 work order](../superpowers/plans/2026-11-26-step-4-r0-r1-release-gates-work-order.md)
(local untracked planning artifact).

## 1. What the existing evidence does and does not prove

The dated 2026-09-24 rehearsal proved restore correctness, RTO 4 seconds,
tombstone reapplication (`{"reapplied": 0}`, 0 unprotected) and RLS
re-validation on a production restore copy. A dated 25 November hosted-migration record kept in the owner's original
checkout (outside this frozen candidate) records a full custom-format dump
**including owners and ACLs**, a decrypt-and-hash round trip of a
DPAPI-protected archive and a successful restore of 58 outstanding migrations
to 86/86. That record is not part of the frozen source, so its details are
cited as historical context only. Neither establishes a
recurring backup interval, so **RPO ≤1h is unproven** and the gate stays open
(D1 record: Supabase Free, PITR not enabled, no scheduled backups).

`scripts/backup-restore.sh` is a useful rehearsal helper but is not the recurring
route: it passes `--no-owner --no-privileges` (drops roles/ACLs, which the
permission-sensitive rehearsal explicitly needed), covers only the database,
writes locally, has no scheduler, encryption, offsite copy or failure alert, and
its `rehearse` command does not measure an actual interval between backups.

## 2. Lowest-cost recurring route that can meet the windows

**Recommended: keep Supabase Free, add an external hourly logical-backup runner
and offsite object storage.** Supabase Pro daily backups alone give RPO ≈24h;
PITR raises cost and is still an hosted decision, so neither is the lowest-cost
route to a one-hour RPO.

| Component | Proposed implementation | Responsibility |
| --- | --- | --- |
| Database | Hourly `pg_dump --format=custom --compress=6` **with owners and ACLs** (remove `--no-owner --no-privileges`) through the session pooler, with checksum | Backup runner |
| Auth | Paginated export of Auth users via the admin API, preserving user IDs and confirmation state; never store one-time links | Backup runner |
| Storage | `rclone sync` of the Storage bucket to offsite object storage | Backup runner |
| Encryption and offsite | Age/GPG encryption with a separately held public key; upload to S3-compatible storage (e.g. Cloudflare R2) with versioning and 7–30 day retention | Ops owner |
| Schedule | A small always-on cron host (a ~US$5/month VPS) running hourly at :05, leaving 55 minutes of margin inside the one-hour RPO. Running on an intermittently available desktop does **not** guarantee RPO | Ops owner |
| Monitoring | Heartbeat plus alert on missed runs and on the age of the last verified backup; weekly restore smoke test | Ops owner / QA |
| Restore | `pg_restore --clean --if-exists` into a disposable database, Auth re-import, Storage sync back, then tombstone reapplication and RLS/owner assertions from the rehearsal runbook | QA |

**Estimated recurring cost:** ~US$5/month for the cron host; R2's free allowance
(10 GB-month) covers roughly 31 compressed dumps at ~50 MB plus object copies,
then about US$0.015/GB-month. Budget **US$5–10/month**, excluding any Supabase
plan upgrade. GitHub Actions cron would exceed 2,000 private minutes at hourly
cadence and is therefore more expensive. The hourly interval must be measured in
a timed rehearsal before any RPO claim: a scheduled job that fails silently is
no better than no backup.

## 3. Timed rehearsal plan (not yet executed against a recurring process)

1. Use a disposable local Supabase stack and synthetic owners only; never the
   hosted project. Capture project ID, ports, migration count and latest version.
2. Create database, Auth and Storage fixtures, including an owner-scoped row and
   a deletion tombstone.
3. Run two backups at a known interval (for example 15 minutes apart), encrypt
   and checksum each, and record the measured age of the newest recoverable
   backup at restore time. That age, not the nominal schedule, is the measured
   RPO for the rehearsal.
4. Restore the newest backup into a fresh disposable database. Time the whole
   restore including Auth and Storage. Assert schema, RLS, role/ACL counts,
   owner isolation and tombstone reapplication; record failures explicitly.
5. Run a failure case (corrupt archive or unavailable storage) and confirm the
   alert path and that no production resource was touched.
6. Record RPO/RTO as **unverified** until a real recurring runner has produced
   several consecutive successful intervals.

## 4. Operations owner and rota proposal

- **Backup owner (primary):** named founder/tech lead — schedule, secrets, alert
  triage. **Restore operator (primary):** named QA/tech lead — monthly restore
  drill. **Reviewer:** a second person who does not own the backup code, for
  quarterly restoration evidence review.
- D4 of the beta decisions still lists the four named humans as not supplied;
  no names are invented here. Owner assignment is a decision the founder must
  record before the gate can pass.
- Runbook reference: `docs/runbooks/backup-restore-rehearsal.md`. Restricted
  backup paths and credentials stay outside Git.

## 5. External review packets (ready to send, not sent)

Each packet needs a named recipient, a decision and an artifact list. None of the
reports below exist; commissioning them requires separate approval.

| Reviewer | Decision needed | Artifacts / scope |
| --- | --- | --- |
| Information Officer / POPIA counsel | Lawful basis, retention periods, data-subject-request process, cross-border transfer approval for Supabase and the Resend EU sender | Data inventory, consent and withdrawal records, export/deletion implementation and tests, hosted region facts, incident contacts. No production rows. |
| Independent accessibility reviewer | Reviewer identity, budget and WCAG 2.2 AA target for J-01 | Signed candidate build, journey script, TalkBack / large text / contrast / touch-target cases, screen recordings, findings template. Emulator observations are not real-device proof. |
| Penetration tester | Rules of engagement, authorised test accounts and scope approval | Hosted API and Worker scope, Android app scope, RLS/service-role architecture notes, synthetic account provisioning, explicit no-production-data and no-paid-build boundaries. |

## 6. Verdict

Design and packets: **ready for review**. RPO/RTO: **unverified**; recurring
backup: **not implemented**. Timed rehearsal against the proposed runner is the
next proof. No recurring cost has been committed and no hosted change made.
