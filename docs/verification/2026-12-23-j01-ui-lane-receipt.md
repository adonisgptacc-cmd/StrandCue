# Lane receipt: J-01 UI presentation defects, 23 December 2026

For the integrator. Branch `sprint/2026-12-23-j01-ui`, base `df65557`.
Code commit: `0e1203908527ffb8d76e51cc14359520e3ce2744` (this receipt is committed after it).
Release stays HOLD. No ledger or matrix status is changed by this lane.

## Scope

Mobile presentation only. No change to execution contracts, Auth, privacy, engine, migrations,
dependencies or protected paths. Nothing pushed, deployed or changed on a hosted service.

| Case | Defect | Change | Local evidence |
|---|---|---|---|
| J01-10 | A withdrawn preview still showed its steps | The preview and Start are not rendered for a withdrawn plan; before start the title reads "This plan is out of date"; an open routine that learns of a withdrawal drops the preview | `today-guidance.test.tsx` (before start), `today-restore.test.tsx` (restored, mid-routine) |
| J01-22 / UX-03 | Cue Check steps read "Apply" | "Apply <product name>", from the exact catalogue version the step recorded; "Apply a product" if it cannot be read; tool steps are named the same way | `priority1-presentation.test.tsx` |
| J01-14 | Catalogue-linked items read "Unnamed shelf item" | The substitute and extra-use picker shows the catalogue product name; "Catalogue-linked product" if only that name read fails | `priority1-presentation.test.tsx` |

J01-03 has no listed presentation defect and was not changed.

Files: `apps/mobile/src/{CueCheckDetail,ProtocolExecution,ProtocolExecutionSubstitutionPicker,TodayGuidance}.tsx`,
`apps/mobile/src/guidance/{guidance-copy,use-content-withdrawn,use-item-names}.ts`,
`tests/mobile/{priority1-presentation,today-guidance,today-restore}.test.tsx`.

## Tests

Node 24.22.3, `npm ci` in this worktree only.

| Command | Result |
|---|---|
| New tests against unchanged source | Failed as expected (6 failures; the restored-withdrawal test was then tightened and failed too) |
| `npx vitest run tests/mobile --maxWorkers=1` | exit 0, 129 files, 2036 tests |
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0 |
| `git diff --check` | exit 0 |

The mid-routine test was also run with the report-back wiring removed, and failed.

One-tap start, lost-response retry and restraint: the start and retry code is unchanged and the
existing mobile suites pass. Large text: no style, line height or line limit changed; not seen on a device.

## Review

Independent agent, static and read-only: no Critical or High. One Medium (below, decision 1).
Its test-gap finding was closed with a test added after the review; product source did not change.

## Decisions for the owner or integrator

1. A withdrawn routine that is already running still lists its pending steps, including "Use X",
   waits and heat settings, under "Do not follow the rest of it". This predates the patch and was
   outside the recorded defect. **Owner decision, 23 December 2026: keep as is.**
2. Cue Check detail previously showed no product names, by a code comment rather than a written
   requirement. It now shows the catalogue name (not the owner's own shelf name, which may since
   have changed). Record ids are still never shown.

## Known limits

- Names use the catalogue product name without brand or variant, so two like-named items look alike.
- A failed name read is not retried until the screen reopens.
- A preview is checked for withdrawal when it appears; offline, or if withdrawn later, its steps
  stay until Start is pressed, which the server refuses.
- After a lost start response on a withdrawn plan, the retry card shows no notice (the title does).
- Today's plan steps still call an unnamed catalogue-linked item "an item you saved".

## Remaining gates and blockers

- No device evidence. The Android lane was not reachable to hand over. Check on an emulator, with
  the largest font and display size: J01-10 (before start, mid-routine, after relaunch), J01-14
  (both pickers) and J01-22 (Cue Check detail).
- The three readers are loaded with `await import()`; no Metro bundle or `export:web` was run.
- Not run: `npm run verify`, coverage, database tests, Android build.
- No `.assistant/audits/` entry (protected path). `docs/state/project-state.md` not edited.
- All signed-device cases remain NOT RUN.

## Proposed merge order

Merge before building the integrated Android candidate. No file overlaps the privacy lane's
`records.tsx`. `TodayGuidance.tsx` and `guidance-copy.ts` are the likely conflict points with
other journey lanes.

## Process note

The session's write guard blocked its editor tools on this worktree, so files were written
through the shell, with the owner's approval.
