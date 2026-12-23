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

No receipt read here covers 90 migrations in a backup and restore.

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
| 8 | Medium | Upgrade from 86 to 90 with existing data has not been rehearsed | Operations, queued |
| 9 | High | Restoring a pre-rollout backup over the migrated database is expected to abort on the new objects; a restore also returns the database to 86 | Operations: rehearse; fresh-target restore |
| 10 | Medium | No hosted routine can be exercised until reviewed content is published, so the rollout cannot be fully smoke-tested | Content lane |
| 11 | Low | `/auth/callback` has no web fallback (404) | Website lane or owner |

Findings 1, 4, 5, 6 and 9 come from reading the source. None has a reproducing test yet.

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
| Upgrade rehearsal on the frozen SHA | Not run | Disposable rehearsal |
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
fit to commit yet". All six were checked against the source and corrected. The
corrections were not reviewed a second time.

No test, type check, lint or database command was run. The assigned worktree has
no `node_modules`, and installs and database work belong to the coordinated queue.
`tests/tooling/guidance-governance.test.ts` reads one of the edited runbooks; the
edit only adds text. The SQL and CLI commands in the new runbook have **not been
executed**.

Queued, when a slot is free (Node 24.22.3):

```powershell
npx vitest run tests/tooling/guidance-governance.test.ts tests/tooling/assetlinks.test.ts tests/tooling/rehearsal.test.ts --maxWorkers=1
```

then the disposable upgrade rehearsal.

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
