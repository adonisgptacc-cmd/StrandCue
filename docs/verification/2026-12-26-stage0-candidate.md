# Stage 0 candidate receipt, 26 December 2026

Release status stays **HOLD**. Nothing was pushed, merged outward, deployed or published.

## Candidate

Branch `stage0/candidate-2026-12-26`: `sprint/2026-12-23-integration` (`2235224`) plus

- `44a5de3` restore into an empty database (from `5a26e87`)
- `63186f6` bottle ownership note (from `18d979e`)
- `70be016` one test for the Android preflight default probes

## Results (Windows 11, Node 24.22.3)

| Check | Result |
|---|---|
| Runtime, typecheck, lint | PASS |
| Tests with coverage | PASS: 306 files passed, 10 skipped; 5900 tests passed, 69 skipped. Lines 94.19%, branches 85.33% |
| Control-plane audit, web export, Expo check | PASS |
| Dependency policy | PASS |
| Supabase API ownership test, disposable stack with all migrations | PASS: 6 |
| PostgreSQL concurrency suites (the set CI runs) | PASS: 37 in 7 files |

The first coverage run failed: `scripts/android-local-preflight.ts` had 76.47% function coverage against an 80% floor. All tests passed. `70be016` fixes it. Typecheck, lint and the other checks ran before that commit; the new test file was linted and typechecked, and the coverage run was repeated.

## Not run

Website preview route check, secret scan, wire tests that need server functions, the wider PostgreSQL and live API selections in earlier receipts, Android build, device and hosted checks.

## Open

- The EAS and mutation runner advisory reviews are due for recheck on 27 December 2026 and expire on 3 January 2027. Renewing them needs maintainer approval. Not renewed.
- The `supabase` tool inside the repository could not reach Docker or write to the user profile (low integrity label on the project folder). The same version installed in the user profile was used.

## Backup

All branches, stashes and uncommitted files were copied to `Desktop\StrandCue-backup-2026-12-26` and to a USB drive (`D:`), with checksums verified.
