# Backend rollout: four pending migrations (23 December 2026)

Release status is **HOLD**. This runbook is a plan. Nothing in it has been run
against a hosted resource, and nothing in it authorizes a hosted change. Tier T4:
each step in [the authorization request](#authorization-request) needs its own
owner approval.

Candidate base: `df65557a3abbafcc97d7a8487e0a4c30a82c0cc1` (90 repository
migrations). Re-pin the SHA before use if the integrated candidate differs.

## Migration gap

| Source | Count | Latest | Observed |
|---|---:|---|---|
| Repository at `df65557` | 90 | `20261223100000` | This checkout, 23 December |
| Disposable local stack | 90 | `20261223100000` | 23 December J-01 receipt |
| Hosted project `bomudijjqmoommndhxib` | 86 | `20261114140000` | 25 November apply and 20 December read-only check. **Not re-observed on 23 December** |

Expected pending set, in order: `20261222120000`, `20261222130000`,
`20261223090000`, `20261223100000`. Stop if a dry run lists anything else.

`20261101130000_weather_context_consent.sql` differs from the older commit
`4b40d6b` by the ownership correction that was applied to hosted on 25 November.
No other migration up to `20261114140000` changed since that commit.

## What each migration changes

| Migration | Change | Grants and ownership | Data touched | Lock |
|---|---|---|---|---|
| `20261222120000` one execution per run | Replaces `strandcue_private.start_execution`. A second start of the same run raises `run-already-executed` | Unchanged by `create or replace`. Temporary `CREATE` on the private schema and `SET` on `strandcue_mutator` are revoked at the end | None. Existing rows that share a run stay | Function only |
| `20261222130000` replay before skew check | Replaces `strandcue_private.apply_execution_command`. A committed command replays even after its timestamp ages out | Same as above | None | Function only |
| `20261223090000` extra use | Replaces the same function, adds the `add-extra` command and `public.get_execution_changes(uuid)` | New function: `authenticated` executes; `public` and `anon` revoked | None at apply time. Later commands add `execution.extras` | Function only |
| `20261223100000` content withdrawal | Adds `strandcue_private.guidance_withdrawals` (forced RLS), four functions, and a before-insert trigger on `protocol_execution_events` | Table: no client or `service_role` privilege, `strandcue_mutator` reads. `is_guidance_run_withdrawn` and `is_own_run_withdrawn`: `authenticated` only among client roles. `run_content_withdrawn`: mutator only | Empty table | Brief lock on the events table for the trigger |

None of the four changes an RLS policy on an owner table, an Auth setting, a
worker routine or an Edge Function.

## Compatibility

| Combination | Result |
|---|---|
| New database, app built from `5b4b3e2` or earlier | Works. A second start of a used run is refused. A withdrawn plan is still refused by the server but the old build has no wording for it |
| New database, one owner on both a new and an old build | **The old build cannot read a routine that has an extra use.** Its execution schema is strict and has no `extras` key |
| Old database, new app | **Not supported.** `add-extra` fails as `unknown-command`, Cue Check "What differed from the plan" shows a load error, the withdrawal notice silently never appears, a second start is accepted and a late retry can fail with `timestamp-out-of-range` |
| New `today-guidance` function, app built before `832660a` | **Not supported** for owners with unclear Passport dates. The response carries `passport_fact_ambiguous`, which that build cannot parse |
| New app, old `today-guidance` function | The new build parses old responses. Without a deployed function, Today generation cannot work |

Order: **database, then app, then Edge Function.** No forced-upgrade or
minimum-version mechanism was found in the mobile app, so keep old builds off
the test cohort by hand.

**No hosted plan can be prepared today.** The compiled bundle
`today-core-guidance` version 2 is a draft with no capabilities and a withdrawn
rule, so the function answers `content_pending`. Plans, routines and Cue Checks
on hosted wait for reviewed content to be published.

`today-guidance` does not read `guidance_withdrawals`. Once a bundle is
published, after a withdrawal it
keeps preparing plans from the bundle compiled into it, which the database then
refuses to start. Ship the bundle with status `withdrawn` and redeploy the
function together with a full withdrawal.

## Preconditions

All must be true before step 1.

- [ ] One frozen candidate SHA, with its full verification chain recorded.
- [ ] [Upgrade rehearsal](#disposable-upgrade-rehearsal) passed on that SHA.
- [ ] A **new** production backup exists and has been restored into an isolated
      target under the [backup runbook](backup-restore-rehearsal.md). The latest
      archive on record (25 November) was taken before the 58-migration apply and
      holds 28 migration records. It is not a rollback point for today's database.
- [ ] Named release operator, and a second named person for review.
- [ ] A quiet window. No tester is in the middle of a routine.
- [ ] Database password entered through a local secure prompt. Never paste it
      into chat, a repository file or a logged command line.

## Rollout

### 1. Read-only precheck

Run in the hosted SQL editor and keep the output.

```sql
select count(*) as applied, max(version) as latest from supabase_migrations.schema_migrations;
select current_user, rolbypassrls from pg_roles where rolname = current_user;
select count(*) as runs_with_more_than_one_execution from (
  select user_id, recommendation_run_id from public.protocol_executions
  group by 1, 2 having count(*) > 1) d;
select p.oid::regprocedure as fn, pg_get_userbyid(p.proowner) as owner, p.proacl
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'strandcue_private'
   and p.proname in ('start_execution', 'apply_execution_command');
```

Expect `applied = 86`, `latest = 20261114140000`. `rolbypassrls` must be `true`
for the role that will record withdrawals: the new table has forced RLS and no
insert policy. Duplicate runs are informational; the migration leaves them.

### 2. Dry run, then apply

Push from a clean checkout of the pinned SHA, linked to the intended project.
Confirm all three before the dry run:

```powershell
git status --short
```

```powershell
git rev-parse HEAD
```

```powershell
supabase link --project-ref bomudijjqmoommndhxib
```

```powershell
supabase db push --skip-vault --dry-run
```

The list must be exactly the four files. Then, under approval A:

```powershell
supabase db push --skip-vault
```

Each file is recorded separately. If one fails, the earlier ones stay applied.
Stop, keep the error, rerun the precheck and fix forward. Do not use
`--include-all` or edit `schema_migrations` to get past a surprise.

### 3. Post-apply checks (read-only)

```sql
select count(*) as applied, max(version) as latest from supabase_migrations.schema_migrations;

select p.oid::regprocedure as fn, pg_get_userbyid(p.proowner) as owner, p.prosecdef,
       has_function_privilege('anon', p.oid, 'execute') as anon,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
       has_function_privilege('service_role', p.oid, 'execute') as service_role
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where (n.nspname, p.proname) in (
   ('public', 'get_execution_changes'), ('public', 'is_guidance_run_withdrawn'),
   ('strandcue_private', 'start_execution'), ('strandcue_private', 'apply_execution_command'),
   ('strandcue_private', 'run_content_withdrawn'), ('strandcue_private', 'refuse_withdrawn_content'),
   ('strandcue_private', 'is_own_run_withdrawn'));

select relrowsecurity, relforcerowsecurity from pg_class
 where oid = 'strandcue_private.guidance_withdrawals'::regclass;
select tgname, tgenabled from pg_trigger
 where tgname = 'protocol_execution_events_refuse_withdrawn';
select has_schema_privilege('strandcue_mutator', 'strandcue_private', 'create') as mutator_create;
select count(*) as withdrawals from strandcue_private.guidance_withdrawals;
```

Expect:

- 90 applied, latest `20261223100000`.
- `anon` is `false` for every listed function.
- `authenticated` is `true` for `get_execution_changes`, `is_guidance_run_withdrawn`
  and `is_own_run_withdrawn`, and `false` for `run_content_withdrawn` and
  `refuse_withdrawn_content`. `start_execution` and `apply_execution_command`
  keep the precheck owner and ACL.
- `service_role` is `false` for `run_content_withdrawn`, `refuse_withdrawn_content`
  and `is_own_run_withdrawn`. Record its value on the two `public` functions;
  hosted default privileges may grant it.
- RLS enabled and forced, trigger enabled (`O`), `mutator_create = false`,
  zero withdrawals.

Run the Supabase security advisor and record new findings.

Then [check database permissions](database-permissions.md). The query above covers only the functions it
names.

### 4. Smoke test (writes synthetic data, approval B)

Without published content no hosted routine can be started, so this proves only
the boundary of the new functions. With one synthetic account, call
`is_guidance_run_withdrawn` with a random id (expect `false`) and
`get_execution_changes` with a random id (expect `execution-not-found`). Call
both without signing in (expect a permission error).

Extra use, replay, Cue Check and two-owner isolation of a routine stay
**unproven on hosted** until content is published. Then run them with two
synthetic accounts. Do not record a test withdrawal in production: it would
apply to every owner of that bundle.

### 5. App, then Edge Function

Distribute only the signed build made from the same SHA (approval C). Then
deploy `today-guidance` from that SHA (approval D). Until content is published,
this proves only the `content_pending` answer. No receipt found in this
repository shows which version, if any, is deployed; list it first.

## Rollback

Prefer a forward fix. There are no down migrations here; any reversal is a new
reviewed migration.

| Migration | Reversal | Hazard |
|---|---|---|
| `20261222120000` | Restore `start_execution` from `20261114130000` | Allows a finished routine to be recorded twice |
| `20261222130000` | Restore `apply_execution_command` from `20261114120000` | Retry of a committed command can fail again |
| `20261223090000` | **Do not restore the earlier function while any routine has `extras`.** The `20261222130000` body rebuilds the execution document from fixed keys, so the next command on such a routine **drops its recorded extra uses**. If `add-extra` must stop, write a migration that removes only that command kind and keeps the carry-forward block | Silent loss of owner history |
| `20261223100000` | Fix the function or trigger forward. **Do not drop the table while it has rows**, and do not disable the trigger while a withdrawal is active | Withdrawn guidance becomes startable |

Before any reversal, count routines with extras:

```sql
select status, count(*) from public.protocol_executions
 where execution ? 'extras' group by status;
```

App rollback: once an owner has an extra use, an older build cannot read that
routine. Ship a fixed newer build rather than the previous one.

Database restore is the last resort. It discards everything written after the
backup. After any restore and before reopening: run `deletion_reapply()`,
re-record account deletions and **guidance withdrawals** made after the backup,
and reconcile Auth identities.

**Do not use `restore` over the existing database. It failed in rehearsal.** It
runs `pg_restore --clean --if-exists` in one transaction and stops on the first
error. On the local stack the first error is
`cannot drop inherited constraint "messages_2026_12_26_pkey"` on a Supabase
`realtime` partition. A 90-migration archive restored over its own unchanged
database fails the same way, so this first failure is not caused by the four migrations. With the
`realtime` entries filtered out for diagnosis (rolled back), the next error is
that `strandcue_private` cannot be dropped because the withdrawal table and
functions depend on it, which the fourth migration does cause. The database was
unchanged after the first failed restore.

Restore into an empty target instead. In rehearsal the archives taken at 86 and
at 90 both restored into an empty database and passed the fidelity, permission
and RLS checks. A database restored from the 86 archive is back at 86
migrations, which the new app does not support: apply the four again, re-record
withdrawals, then reopen.

To restore an existing archive, use `restore-empty`. It checks the bundle,
refuses the source database and a target that holds schemas, tables, functions,
types or extensions, and runs the same fidelity, tombstone and RLS checks as
`rehearse`. Cluster roles and memberships must still match those at backup time:

```bash
bash scripts/backup-restore.sh restore-empty --backup-file <bundle>.dump.gz
```

Set the environment and connect as described in the
[backup runbook](backup-restore-rehearsal.md#restoring-an-existing-archive-into-an-empty-target).
It was added after the upgrade rehearsal and proven on a throwaway 90-migration
stack; see the
[restore receipt](../verification/2026-12-23-restore-empty-receipt.md). The
target was in the same cluster, so the roles already existed. Cutting a hosted
project over to a restored target has not been planned or rehearsed.

## Disposable upgrade rehearsal

Run locally on 23 December 2026 with synthetic data; results are in the
[ops receipt](../verification/2026-12-23-ops-lane-receipt.md#upgrade-rehearsal).
Repeat it if the migration set or the frozen SHA changes. The automated suites
build the migrations onto an empty database and do not exercise this upgrade.
The steps below are the procedure to repeat; the receipt records where the
23 December run differed.

Use a throwaway copy with its own `project_id` and ports, so the existing local
stack is never reset.

1. Copy the candidate checkout's `supabase/` to a new empty directory. In the
   copy's `config.toml`, set `project_id = "strandcue-rehearsal"` and ports that `docker ps` does not
   already list.
2. Move the four new migration files out of the copy.
3. `supabase --workdir <copy> start`. Confirm 86 applied.
4. Seed two synthetic owners through privileged SQL or the service-role writer
   (the draft bundle cannot produce runs). Give the first owner three trusted
   ready runs from one bundle: one routine in progress, one completed and one
   **not started**. Keep the operation id and timestamp of one saved command.
5. Run the precheck SQL.
6. Move the four files back, then `supabase --workdir <copy> migration up`.
7. Run the post-apply SQL. Wait until the saved timestamp is more than 5 minutes
   old, then confirm: the saved command replays, and a new operation with that
   old timestamp is refused. Confirm too: the in-progress routine continues; a
   second start of the completed run is refused; `add-extra` survives a later
   pause and resume; the other owner reads nothing. Then record a withdrawal as
   the operator role: start of the unused run, resume and confirm are refused;
   skip is allowed while in progress (try it before any pause), and pause and
   stop are allowed.
8. Rehearse the backup, restore and `deletion_reapply()` path on this copy and
   time it. Restore the 86 and 90 archives into empty databases with
   `backup-restore.sh restore-empty`.
9. `supabase --workdir <copy> stop --no-backup` for this copy only.

Record versions, exit codes, timings and the SHA in a dated receipt.

## Related hosted gates

These are independent of the four migrations. Each needs separate approval.

### Auth callbacks

The app redirects to `https://strandcue.adonisgptacc.workers.dev/auth/callback`
and appends `sb_flow_id`. The local Auth server matched it only with the
`/auth/callback**` entry. The hosted allow-list has not been observed. A GET of
`/auth/callback` returned **404** on 23 December, so a link that Android does not
hand to the app ends on an error page. Follow the
[asset links operator checklist](assetlinks.md); its cutover owner is unassigned.
The served association listed `za.co.strandcue.app` and certificate
`F9:C2:31:…:2D:60` on 23 December. The 23 December test APK uses a throwaway
debug key and cannot satisfy that association.

### Retention and deletion workers

The deletion worker was deployed on 4 October. No receipt found shows the later
retention pass deployed or run on hosted. Its database routines date from before
`20261114140000`, so it does not wait for the four new migrations. **Its first
run permanently deletes** expired export documents, finished executions past 90
or 30 days (their deviations and extra uses with them), expired consent history
and receipts. Take the backup first, count what is eligible, and record approval
E. See [privacy retention](privacy-retention.md) and
[account deletion](account-deletion.md).

### Waitlist (Cloudflare D1)

Outside the PostgreSQL archive. A 20 December read-only check found two signups
and a working Time Travel lookup. A restore proof is still open. The privacy
notice promises deletion 12 months after the alpha closes; no scheduled job does
this, so it is a manual duty. There is no rate limit, by an earlier owner
deferral.

## Incident and recovery

1. **Contain.** For guidance harm, record a full withdrawal and withdraw the
   bundle in the function. For worker harm, remove the Cron Trigger (this stops
   both deletion and retention). For a data exposure, revoke the affected grant
   or take the function offline. Each is a hosted change needing authorization.
2. **Preserve.** Keep logs, migration list and advisor output. Copy no tokens,
   passwords or personal data into tickets.
3. **Notify.** The Information Officer named in
   [beta decisions, D4](../verification/beta-decisions.md) judges POPIA
   notification duties to the Regulator and to affected people.
4. **Recover.** Fix forward. Restore only under the backup runbook, into a
   separate target first.
5. **Record.** File a dated receipt with the timeline, cause and follow-ups.

No on-call rota, alert route or incident drill is on record.

## Authorization request

Approve each item by its label. Approving one does not approve another.

| Item | Exact action | Target | Reversible |
|---|---|---|---|
| Inventory | Read-only precheck SQL, migration list, function and worker list | Supabase `bomudijjqmoommndhxib`, StrandCue Cloudflare account | No change made |
| Backup | Create a new full logical backup and restore it into an isolated local target | Same project, read-only on the source | The copy holds personal data; agree its storage and deletion first |
| A | Apply exactly the four migrations listed above | Same project | Forward fix only; see rollback hazards |
| B | Create one synthetic account, run the function boundary smoke test, then delete it | Same project | Deletion leaves tombstones |
| C | Distribute the signed build from the pinned SHA to named testers | Named devices | Older builds cannot read extras |
| D | Deploy `today-guidance` from the pinned SHA | Same project | Redeploy the previous version, if one is on record |
| E | Deploy the retention-capable worker | Cloudflare `strandcue-account-deletion` | **No: purges are permanent** |
| F | Add the callback redirect entry | Supabase Auth URL configuration | Yes |
