# Check database permissions after every live change

Run this after a migration push, after a restore, and before testers are given a build. It reads only.

## Why

On 27 December 2026 the live database was found without 187 grants and function owners that the migrations
set, and with 845 broad default grants they remove. No signed-in user could read their shelf, so nobody could
save a product or get a wash plan. Migration history, record counts and the signed-out check all looked
correct. The fault was already in the backup taken before that day's migrations. Its cause is not known.

The repair applied that day is recorded in
[`scripts/repairs/2026-12-27-live-permissions.sql`](../../scripts/repairs/2026-12-27-live-permissions.sql).
It is a record, not something to run again.

## 1. Compare permissions

`supabase db reset` erases the data in the local database of that checkout. From a checkout of the commit that is on the live database, with Docker running and the project linked:

```sh
supabase start
supabase db reset          # the local side must be exactly what the migrations say
npm run check:db-permissions
```

It compares grants, owners, row-level security, policies, triggers and the project's roles in `public` and
`strandcue_private`. `DB-PERMISSIONS-PASS` means they match. Anything listed is a stop: do not give out a
build until the difference is explained. A repair to the live database needs the owner's approval.

A local stack that is older or newer than the live migrations will report differences that are not faults.

## 2. Read as a signed-in user

In the app, sign in with a test account and open **My Shelf** and **My Tools**. Both must load. An empty list
is a pass; "could not be loaded" is not.
