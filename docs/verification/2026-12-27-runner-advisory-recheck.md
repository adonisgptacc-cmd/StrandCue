# Release tool advisory recheck, 27 December 2026

**Status: approved by the maintainer on 27 December 2026. Both records carry the new dates.** Only the three date
fields changed; the recheck dates quoted inside each advisory's notes are from the earlier review.

## Why now

`eas-runner-advisory-review.json` and `mutation-runner-advisory-review.json` both have `recheckOn`
2026-12-27. The dependency gate fails from 28 December (`RUNNER-REVIEW-DATE`), which blocks `main`.

## What was checked

| Check | `tools/eas-runner` | `tools/mutation-runner` |
|---|---|---|
| Lockfile matches the recorded hash | Yes | Yes |
| Fresh `npm audit` (lockfile only, nothing installed) | 15 findings: 14 moderate, 1 low | 0 findings |
| Gate result with today's date | Pass | Pass |
| Gate result on 28 December, records unchanged | Fails on date only | Fails on date only |
| Gate result on 28 December, proposed dates | Pass | Pass |

The gate compares the whole audit graph, so passing with only the dates changed means no new advisory,
severity or dependency path since the recorded review.

## Can any be fixed now?

| Package | Newest release | Why it stays |
|---|---|---|
| `diff` 7.0.0 | 10.0.1 | The newest `eas-cli` (28.5.0) still pins 7.0.0 |
| `ts-deepmerge` 6.2.0 | 8.0.0 | The newest `eas-cli` still pins 6.2.0 |
| `minimatch` 9.x and 10.x (nested) | 11.0.28 | Parent packages do not accept 11.x |
| `glob` 10.x (nested) | 15.0.16 | Parent packages do not accept 13.x or later |
| `glob` 13.0.7 | 15.0.16 | No newer 13.x exists; parents do not accept 14.x |
| `uuid` 7.x and 8.x (nested) | 14.0.3 | Parent packages do not accept 11.x |

The newest `eas-cli` was not installed or audited, so an upgrade may clear some of the nested findings.
That is a change of release tool and needs its own test build.

Not repeated: inspection of the call sites. The lockfile is unchanged, so the installed code is the code
previously inspected.

## Proposed renewal

In both records, change only these fields:

| Field | Now | Proposed |
|---|---|---|
| `reviewedOn` | 22 December (EAS), 20 December (mutation) | 2026-12-27 |
| `recheckOn` | 2026-12-27 | 2027-01-03 |
| `expiresOn` | 2027-01-03 | 2027-01-10 |

The gate allows at most 14 days between review and expiry. The risk accepted is the one already recorded
for each advisory: the affected code runs only in the release tool, which holds `EXPO_TOKEN` and remote
signing access during a manual Android build.

## Approval

- Maintainer: StrandCue maintainer, in the working session
- Date: 2026-12-27
- Decision: approve
