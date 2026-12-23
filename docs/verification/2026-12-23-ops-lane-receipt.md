# Operations lane receipt: release readiness and rollout preparation

Date: 23 December 2026. Base `df65557a3abbafcc97d7a8487e0a4c30a82c0cc1`.
Release stays **HOLD**. No push, merge, deployment, EAS dispatch, hosted write,
secret read, production backup retrieval or protected-path change.

## Workspace

The assigned worktree `.worktrees/sprint-ops` (branch `sprint/2026-12-23-ops`)
was at the expected base and clean. The session's edit guard refused writes
there, so the work is on branch `sprint/2026-12-23-ops-docs`, cut from the same
base in the session's own worktree. `sprint-ops` was not modified.

## Scope and files

Documentation only, under `docs/runbooks/` and `docs/verification/`:

- new `docs/runbooks/backend-rollout-2026-12-23.md` (gap, compatibility,
  rollout, rollback, rehearsal plan, incident steps, authorization request);
- `docs/runbooks/backup-restore-rehearsal.md` (re-record decisions after a restore);
- `docs/runbooks/guidance-content-publication.md` (operator notes for withdrawal);
- `docs/runbooks/privacy-retention.md` (extras are purged with their execution);
- this receipt.

`docs/state/project-state.md` was not edited.

## Evidence by kind

### Observed today in the checkout (static)

- 90 migration files; four are newer than the hosted record.
- Source of the four migrations, and the app code that calls the new objects.
- Privacy, terms, delete-account and support pages in `website/public/`.

### Live read-only, 23 December, about 19:28 UTC (public GET only)

| Check | Result |
|---|---|
| `strandcue.co.za` home, `/privacy`, `/delete-account`, `/terms`, `/support` | 200 |
| `/privacy`, `/terms`, `/delete-account`, `/support` bodies against the repository | Match, ignoring line endings |
| `GET /waitlist` | 303 to `/#waitlist`. No signup was submitted |
| `/.well-known/assetlinks.json` on the app-link host | 200 JSON, `za.co.strandcue.app`, certificate `F9:C2:31:…:2D:60` |
| `/auth/callback` on the app-link host | 404 |

### Historical receipts (not re-run)

| Claim | Receipt |
|---|---|
| Hosted at 86 migrations; 7 Auth identities | [25 November](hosted-migration-reconciliation-2026-11-25.md), [20 December](2026-12-20-production-backup-freshness.md) |
| Local gates on the 23 December change set; 19 local PASS, 3 PARTIAL, signed cases NOT RUN | [J-01 evidence](evidence/j01-acceptance-2026-12-23/README.md) |
| Permission-preserving restore rehearsal on a disposable stack (86 migrations) | [20 December](2026-12-20-backup-restore-automated.md) |
| Backup harness 11/11, receipt retention wiring | [21 December](2026-12-21-operational-safety-integration.md) |
| Deletion worker deployed and idle runs observed | [4 October continuation](release-blockers-2026-10-04.md) |

No earlier receipt read here covers 90 migrations in a backup and restore.

### Unverified hosted state

Current migration list, grants, RLS and advisors; Auth redirect allow-list, SMTP
and leaked-password setting; deployed Edge Function versions; deployed worker
version and retention runs; current backup and plan tier; D1 contents.

## Findings

| # | Severity | Finding | Next owner |
|---|---|---|---|
| 1 | High | Restoring the pre-`20261223090000` command function drops recorded extra uses on the next command | Runbook now forbids it. Code change needed only if a reversal is wanted |
| 2 | High | Production recovery point: latest archive on record is 25 November, holds a 28-migration database, about 28 days old against a 1-hour target | Release owner |
| 3 | High | Published terms say StrandCue gives no recommendation or advice, while the app is built to generate guidance plans once content is published (none is today). The privacy notice does not list check-ins, plans, Cue Checks or Heat Coach, the 90/30-day, 30-day and 7-year windows, the email provider, the Frankfurt database region, or the Open-Meteo weather provider | Owner and legal reviewer; privacy or website lane |
| 4 | Medium | Builds without `extras`, and builds before `832660a` for `passport_fact_ambiguous`, cannot read the new data; no minimum-version gate found | Release owner: control the cohort |
| 5 | Medium | `today-guidance` ignores recorded withdrawals, so a published bundle would keep producing plans that cannot start | Content or app lane |
| 6 | Medium | A restore loses withdrawals recorded after the backup | Runbook step added; needs an off-database record |
| 7 | Medium | Hosted retention pass has no deployment evidence, so the 7-day export cleanup in the privacy notice may not be running | Release owner, approval E |
| 8 | Medium | Upgrade from 86 to 90 with existing data: rehearsed locally and passed; not exercised on hosted data | Operations: repeat on the frozen SHA |
| 9 | High | `restore` over an existing Supabase database aborts, whatever its migration level (confirmed locally). Restore into an empty target works through an internal script function only; no supported command does it, and hosted cutover is unplanned | Operations: recovery design; script owner |
| 10 | Medium | No hosted routine can be exercised until reviewed content is published, so the rollout cannot be fully smoke-tested | Content lane |
| 11 | Low | `/auth/callback` has no web fallback (404) | Website lane or owner |

Findings 1 and 9 were reproduced in the rehearsal below. Findings 4, 5 and 6 come
from reading the source and have no reproducing test.

## Legal and Play items for the owner

None of these is complete on the evidence in this repository. Legal wording needs
a qualified reviewer; this receipt gives no legal opinion.

- [ ] Reconcile terms and privacy notice with shipped behaviour (finding 3).
- [ ] POPIA review: lawful basis, operator agreements (Supabase, Cloudflare,
      Resend, Open-Meteo), cross-border transfer, retention schedule, data-subject
      requests, breach procedure.
- [ ] Information Officer registration with the Information Regulator.
- [ ] Confirm the legal entity named "Common Sense Inc.".
- [ ] Decide on indefinite retention of username and free-text reason in deletion records.
- [ ] Play Data safety form, from actual behaviour including the items in finding 3.
- [ ] Play Health apps declaration and health-content classification (PV-08).
- [ ] Content rating, target audience (adults only), ads declaration, reviewer access credentials.
- [ ] Privacy policy URL and web account-deletion URL (both pages are live).
- [ ] Listing stays draft: "It uses reviewed product information" is unsupported.
- [ ] Play Console account, any closed-testing requirement for it, App signing
      key fingerprint added to the association file.
- [ ] Assign the App Link cutover owner. D4 also asks that the reviewer differ
      from the code author; confirm the security reviewer meets that.

## Readiness gates

| Gate | State | Next proof |
|---|---|---|
| Upgrade rehearsal on the frozen SHA | Passed locally on `92ecf47`; SHA not frozen | Repeat if migrations change |
| Fresh backup and restore (RPO 1 h, RTO 4 h) | Unmet / unverified | New backup, isolated restore, recurring route |
| Hosted migrations and grants | 4 pending on the last record | Approvals Inventory and A |
| Edge Function, workers | Unverified | Approvals D and E |
| Auth email and App Links on a signed build | Not run | Approvals C and F, device run |
| Signed J-01, 22 cases | NOT RUN | Device track |
| Human A/B content review and publication | Open | Content lane |
| TalkBack and accessibility reviewer | Open | Human reviewer |
| Legal, POPIA, penetration test, Play declarations | Open | Owner items above |
| Monitoring, alerting, incident drill | None on record | Named owner and alert route |

## Tests and checks

Independent review (fresh agent, static, read-only): six findings, verdict "not
fit to commit yet". All six were checked against the source and corrected.

Second review (fresh agent, static, read-only) of the rehearsal update and the
whole runbook: the six were resolved apart from the restore route; five further
wording and accuracy points, including the missing restore command. All five
were corrected and not reviewed again.

The owner granted the heavy-work slot later on 23 December. Node 24.22.3:

| Check | Result |
|---|---|
| `npm ci --ignore-scripts` | exit 0, 934 packages, 24 minutes |
| `vitest run` on `guidance-governance`, `assetlinks`, `rehearsal`, `--maxWorkers=1` | exit 0, 3 files, 31 tests |

## Upgrade rehearsal

Local only: Supabase CLI 2.117.0, a throwaway `strandcue-rehearsal` database
(`db start`, ports 61322/61320 because 59322 was in use), synthetic rows,
migrations and scripts from `92ecf47`. The containers and volume were removed
afterwards; other stacks were not touched.

| Step | Result |
|---|---|
| Start at 86, seed two owners, three trusted runs | Pass |
| Precheck SQL, `db push --dry-run`, `db push` to 90 | Pass; the dry run listed exactly the four files |
| Post-apply SQL | Owners, grants, forced RLS, trigger and `mutator_create = f` as expected |
| Saved command replayed after 6 minutes; new operation with its timestamp | Identical receipt; `timestamp-out-of-range` |
| Second start of a completed run | `run-already-executed` |
| `add-extra` on a routine begun at 86, then pause and resume | Extra kept; other owner sees nothing |
| Previous command function over that routine (rolled back) | Extras dropped: finding 1 confirmed |
| Withdrawal as `postgres` | Start, confirm and resume refused; pause and stop allowed; skip while paused refused as `execution-not-active` |
| `restore` of the 86 archive over the 90 database | Exit 1, `realtime` partition constraint; database unchanged |
| Control: `restore` of a 90 archive over the same database | Same failure |
| Both archives into empty databases through the script's `replay_rehearsal` | Exit 0, about 5 s each; 86 and 90 migrations, rows present |

Limits: the empty-database restores used a second database in the same cluster,
so roles already existed. `db start` and `db push` were used where the runbook's
procedure names `start` and `migration up`. They called the script's replay function on existing
archives rather than the `rehearse` command. No deletion tombstones existed, so
`deletion_reapply()` had nothing to reapply. Skipping a step while a withdrawn
routine is in progress was not tried. Timings on synthetic data do not show RTO.
No app or Edge Function ran against this stack.

## Decisions taken in this lane

- One dated rollout runbook, with small additions to three existing ones.
- Order: database, app, Edge Function.
- Rollback is forward-fix; dropping the withdrawal table with rows, or reverting
  the extra-use function while extras exist, is excluded.

## Proposed merge order

Documentation only. When checked, the other `sprint/2026-12-23-*` branches were
all still at `df65557`, so no committed overlap existed; uncommitted work in
their worktrees was not inspected. Merge after the lanes that change code,
migrations or website copy, so the SHA, migration count and findings can be
refreshed once.
