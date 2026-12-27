# SF-02 safety stop: verification receipt, 2026-12-27

Branch `bush/sf-02-safety-stop`: the commits up to `43f5b0f` plus the commit that
adds this file. Nothing was pushed, deployed or migrated on any hosted service.

## Run

`npm run verify:offline`, on Node v24.23.0, Windows. Exit code 0.

| Step | Result |
|---|---|
| `check:runtime` | `NODE-RUNTIME-PASS v24.23.0` |
| `typecheck` | passed |
| `lint` (`--max-warnings=0`) | passed |
| `test:coverage` | 320 test files passed, 11 skipped (331); 6121 tests passed, 84 skipped (6205) |
| coverage, all files | statements 91.89%, branches 85.91%, functions 92.79%, lines 94.69% |
| coverage, `apps/mobile/src/safety` | statements 94.07%, branches 88.88%, functions 92.98%, lines 100% |
| `audit:control-plane` | `METADATA-PASS`, no findings |
| `export:web` | exported |

The safety sources (`apps/mobile/src/safety`, `packages/domain/src/safety-stop.ts`)
are now in `criticalModules`, so each file has its own 80% floor.

The first run of the day stopped at `typecheck` on an error in the new privacy
test. It was fixed and the whole command run again; the figures above are from
that second run. The default `node` on this machine is v25, which
`check:runtime` refuses.

## Today service

- An open stop answers `200 {"status":"safety_stop"}`; nothing is generated or saved.
- A stop recorded while a plan is being made is refused by the database
  (`safety-stop-open`) and answered the same way.
- A stop that cannot be read answers `503 source-unavailable`.
- The app shows the stop screen for `safety_stop`, including on a device that
  had not yet heard of the stop.

The edge function was tested in Vitest with stubbed Supabase clients. It was not
run under Deno.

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
- No hosted Postgres 17, and no local real Postgres: the database tests that ran
  use PGlite.
- The opt-in live tests were skipped (84 tests): the real-Postgres concurrency
  suites (including `safety-stop-concurrency.pg.test.ts`, 15 tests), the local
  Supabase API and wire journeys, and one Android preflight test.
- No Deno run or deploy of the edge function.
- Wording is still `PLACEHOLDER:` and unapproved; the feature ships switched off.
