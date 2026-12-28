# SF-02 safety stop: verification receipt, 2026-12-27

Branch `bush/sf-02-safety-stop`: the commits up to `6a9ccb3` plus the commit that
fixes the number of reports at the tick and updates this file. `verify:offline`
was repeated for it on 2026-12-28. The PostgreSQL run was made for `6a9ccb3`; no
SQL or database test has changed since. Nothing was pushed, deployed or migrated on any hosted service.

## Run

`npm run verify:offline`, on Node v24.23.0, Windows. Exit code 0.

| Step | Result |
|---|---|
| `check:runtime` | `NODE-RUNTIME-PASS v24.23.0` |
| `typecheck` | passed |
| `lint` (`--max-warnings=0`) | passed |
| `test:coverage` | 320 test files passed, 11 skipped (331); 6184 tests passed, 87 skipped (6271) |
| coverage, all files | statements 91.9%, branches 85.92%, functions 92.78%, lines 94.7% |
| coverage, `apps/mobile/src/safety` | statements 93.84%, branches 88.56%, functions 92.42%, lines 99.45% |
| `audit:control-plane` | `METADATA-PASS`, no findings |
| `export:web` | exported |

The safety sources (`apps/mobile/src/safety`, `packages/domain/src/safety-stop.ts`)
are now in `criticalModules`, so each file has its own 80% floor.

The default `node` on this machine is v25, which `check:runtime` refuses.

### Real PostgreSQL

All 95 migrations, then the seven `*-concurrency.pg.test.ts` files, on a new
PostgreSQL 17.11 server on 127.0.0.1 that was stopped and deleted afterwards: 7
files and 54 tests passed, 18 of them in `safety-stop-concurrency.pg.test.ts`.

## Today service

- An open stop answers `200 {"status":"safety_stop"}`; nothing is generated or saved.
- When a stop is recorded while a plan is being made, no plan is saved: the
  database refuses it. The answer is `safety_stop` only when that refusal is
  what ended the request. A request that had nothing to save, or that failed for
  another reason, gives its ordinary answer, and a plan begun before a lift gets
  `409 source-changed`. The app then asks for the stop state itself.
- A request without a valid sign-in is refused before the stop is read.
- A stop that cannot be read answers `503 source-unavailable`.
- The app shows the stop screen for `safety_stop`, including on a device that
  had not yet heard of the stop.

The edge function was tested in Vitest with stubbed Supabase clients. It was not
run under Deno.

## After a lift

- The database refuses to start a plan saved at or before the last lift, or to
  save a plan that was begun before it, or that uses a Heat Coach assessment made
  before it and not checked again since. All answer `source-changed`, for which
  the app asks for a new check-in. A repeat of a request that already succeeded
  still gets its stored answer.
- The stop state includes the time of the last lift. A device that never showed
  the stop clears its plan, check-in, heat condition and chosen assessment once,
  when it first sees a newer time. It learns this on its next check (opening the
  app, coming back to it, or a refused request), not at the moment of the lift.

## Reports that cannot go the normal way

- If ending one plan fails, the report is still recorded and the guards still
  block that plan. Lock, serialization and server errors are passed on so the
  report is retried. A lift stays strict: while a plan cannot be ended, the stop
  cannot be lifted, and someone has to look at that plan. The database log has
  the warning `safety-stop-plan-not-ended`.
- An unsent stop survives a session that ends by itself (revoked, expired or
  replaced by another account). The record stays on the device under its owner's
  account id until that owner signs in there again. It holds an operation id, the
  screen and the time, never signs. A confirmed sign-out or an account deletion
  removes it.
- Every safety request is given up after 15 seconds and can be tried again with
  the same operation id.

## A lift closes only the reports it saw

- The stop state counts all the owner's reports. A lift sends the count the
  device knew when the person ticked the box, plus this device's own reports that
  reach the server while the lift runs. One that gets there between the tick and
  the tap is not counted, so that lift is refused and the person ticks again. The
  database compares the number under the stop lock and
  refuses any other number with `safety-stop-changed`; no plan ends and nothing
  is lifted or saved. This covers a lift from a device that has not heard of the
  newest report, and a lift the app gave up on that arrives late.
- After any failed lift the app stays stopped, unticks the box and asks the
  server again, so the next try has the new count, and a lift that did go through
  shows.
- A device that has never had an answer reads the count at the tap instead.
  A report from another device that it learns of only then is lifted too.

## What differs while the feature is off

- Exports are version 10 and contain an empty `safetyReports`.
- The app reads the stop state when it opens or comes back, and again after a
  refused request. Today makes one extra database call per request.
- A plan that has reached its event limit can now be abandoned.
- Leaving Heat Coach while an assessment is being checked drops that tap.

## Applying the migration

It changes constraints on `protocol_executions` and `consent_records`, which
checks every row, and adds triggers or a policy to `recommendation_runs`,
`protocol_executions`, `heat_coach_assessments`, `heat_coach_operations`,
`treatment_programmes`, `treatment_programme_events` and `consent_records`. The
strong locks this takes are held until the migration commits. Apply it at a quiet
time with a short `lock_timeout`, and retry if it times out. Do not let it
wait: requests queue behind it.

Afterwards, compare live permissions with the migrations as
[database-permissions.md](../runbooks/database-permissions.md) describes. That
check needs the migration on the live database, so it has not been run.

## For privacy and legal review

- Withdrawing the `safety_report_details` consent removes the signs, product and
  plan link from the report. The dates stay, and the record of a plan that a stop
  ended keeps its close reason, `safety-stop`. That still says a stop happened.
- The unsent record described above can stay on a device after a session ends.

## Release order

**Deploy the database migration before the `today-guidance` function.** The
function calls `get_safety_stop_state`; against a database without it every
Today request answers 503.

An app build from before this change does not know `safety_stop` and shows its
ordinary "could not be loaded" state. A stop can only exist once recording is
switched on, so that should not happen before then.

## Not checked

- No Android or iOS device or emulator. `export:web` only bundles the web build.
- No TalkBack or other screen reader.
- No large text.
- No hosted Postgres.
- `verify:offline` skips the opt-in live tests (87 tests). The concurrency suites
  among them ran separately, see above. The local Supabase API and wire journeys,
  `engine-ruleset-successor-publication.pg.test.ts`,
  `heat-coach-conformance.pg.test.ts` and one Android preflight test did not run.
- No Deno run or deploy of the edge function.
- Wording is still `PLACEHOLDER:` and unapproved; the feature ships switched off.
  Wording with a `PLACEHOLDER:` left in it now counts as unapproved.
