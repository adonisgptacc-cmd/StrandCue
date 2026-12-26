# Account deletion continuation

Deploy the reviewed forward migrations before enabling this worker. Consumers have no execute permission on claim, finish, purge, reapply or export cleanup. Keep `STRANDCUE_SUPABASE_URL` and `STRANDCUE_SUPABASE_SERVICE_KEY` in the scheduler's secret store; never use a public Expo variable or commit them.

Recent authentication uses verified Supabase JWT `amr` password entries with numeric Unix-second timestamps, as documented in [JWT claims](https://supabase.com/docs/guides/auth/jwt-fields). The gate accepts a password authentication within the last fifteen minutes, rejects future timestamps, and excludes refresh, recovery and unknown methods. The forward parser repair also applies to export requests. Synthetic fixtures must use the provider's numeric timestamp shape.

Run `node scripts/account-deletion-cli.ts` using the repository's supported Node runtime. One invocation handles at most one account. Schedule each minute with a bounded number of concurrent invocations appropriate to queue volume. Deployment, scheduling and hosted settings require the release operator's authorization.

## Cloudflare scheduled worker

The deployable worker lives in `workers/account-deletion`. It exports only a `scheduled` handler, claims no more than one deletion job per invocation, and runs once per minute from the Cron Trigger in `wrangler.jsonc`. Each invocation then runs one deterministic retention pass: expired export documents, then expired terminal executions (events, then operations ledger rows, then the execution row), then expired consent history, then expired Cue Check operation receipts, then expired Heat Coach operation receipts, then expired treatment programme operation receipts. Deletion records are retained by the legal rule (no deletion RPC is called here). See `docs/runbooks/privacy-retention.md` for the per-category rules. It has no public HTTP handler or route. Cloudflare invocation logs receive one structured metric per run per pass:

```json
{"event":"account_deletion_worker_run","outcome":"idle|deleted|failed","jobs":0,"durationMs":0}
```

```json
{"event":"retention_cleanup_run","outcome":"completed|failed","exportsPurged":0,"executionsPurged":0,"eventsPurged":0,"operationsPurged":0,"consentsPurged":0,"cueCheckOperationsPurged":0,"heatCoachOperationsPurged":0,"treatmentProgrammeOperationsPurged":0,"durationMs":0}
```

The metric contains no user ID, token, provider response, or error message. A failed run rejects its scheduled promise so Cloudflare also records the invocation as failed. Alert when `outcome=failed`, when failures repeat, or when the oldest request past its cancellation window exceeds the deletion service objective.

Before deployment, confirm the three deletion migrations are present on the target Supabase project and run the real Auth deletion acceptance test described below. Then an authorized release operator performs these external steps from `workers/account-deletion`:

1. Run `npm ci` and `npm run check`.
2. Authenticate Wrangler to the intended Cloudflare account and verify the account shown by `npx wrangler whoami`.
3. Add `STRANDCUE_SUPABASE_URL` with `npx wrangler secret put STRANDCUE_SUPABASE_URL`.
4. Add the service-role secret as `STRANDCUE_SUPABASE_SERVICE_KEY` with `npx wrangler secret put STRANDCUE_SUPABASE_SERVICE_KEY`. Use the server-only legacy service-role key or equivalent secret key that can call Auth Admin and the restricted RPC functions. Never use the anon/publishable key.
5. Run `npm run deploy`. Wrangler creates or updates the private worker and its once-per-minute Cron Trigger.
6. Inspect the first scheduled invocations and confirm one redacted `idle` or `deleted` metric, no HTTP route, and no repeated failures.

The two secret names are the only runtime bindings. Rotate the service-role key through Supabase and Cloudflare together. To pause processing, an authorized operator removes or disables the Cron Trigger; keep the worker code and secrets intact until the queue and incident state are understood. Re-enable only after `npm run check` and a manual one-job verification succeed.

A request cannot be claimed, or purged by `deletion_purge()`, until 30 days after `deleted_at`. Until then the account is blocked but every record is intact and the owner can cancel. Measure queue age from the end of that window, not from the request. Migration `20261226090000_deletion_grace_period.sql` sets the window; the app (`apps/mobile/src/deletion-grace.ts`), the privacy notice and the deletion page state it, so change all of them together.

The claim transaction locks a request, deletes its profile and dependent application data, and records an irreversible purge plus a five-minute lease. Cancellation remains available until this transaction wins the profile lock; after application purge it cannot restore access. A claimed account stays inaccessible to old JWTs, including attempted account completion, through its retained tombstone.

The worker calls the server-only Auth Admin hard-delete API. This removes the Auth identity, cascades Auth sessions and invalidates refresh tokens. Existing access JWTs can remain cryptographically valid until expiry, so application access stays blocked by the retained tombstone/profile checks. No user JWT is stored. See [Supabase's Auth management source](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/auth/managing-user-data.mdx) and [Admin deleteUser](https://supabase.com/docs/reference/javascript/auth-admin-deleteuser).

Success records `auth_deleted_at`; Auth failure records only `auth-delete-failed` and defers retry five minutes. A crash before a receipt leaves the lease; after expiry another invocation retries. An already-absent Auth user is success. A stale worker cannot overwrite a newer lease receipt. Retries continue until success; alert on repeated failures and queue age. Inspect authorized provider logs without copying tokens or personal data into tickets.

Storage objects owned by the user can prevent Auth deletion. The current application stores exports in database jobs, not Storage; if Storage is enabled later, remove owned objects through the Storage API before hard deletion. Do not delete Storage metadata directly or mark success on a provider failure.

Verify a disposable local Supabase account first: capture its old access JWT and refresh token only in memory, request deletion with recent authentication, confirm the worker reports `idle`, set the disposable request's `deleted_at` back 31 days, run the worker, prove Auth identity/session absence, refresh failure, stale-JWT app data denial and completion denial. Verify retry after deleting Auth but before receipt. Synthetic PGlite replay verifies SQL lifecycle and grants but cannot certify the deployed Auth service. Keep release HOLD until local real Auth and hosted deployment checks are recorded.

After restore, run `deletion_reapply()` before reopening service, preserve tombstones from after the restored backup, and resume the worker for unfinished identities. Reconcile any restored Auth identities even when a retained tombstone already records Auth completion; a restored Auth database must not be reopened on receipts from a later state without that reconciliation.
