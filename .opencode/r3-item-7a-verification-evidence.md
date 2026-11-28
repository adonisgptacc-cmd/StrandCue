# R3 Item 7A (reminders/calendar) verification evidence — Node 24

**Branch:** `j03-wire-repair` (HEAD `749b4f7`). Commit `6dfdf8b` (Item 7A tip on `codex/r2-readiness-journey-proof`) — reminder/calendar files are byte-identical between `6dfdf8b` and current HEAD, verified with `git diff --quiet`.

## Scope preserved (not touched)
- Garnier Banana HOLD (16 Nov packet) — not resumed, no photos, no publication, no release decision.
- All uncommitted J-03/gate changes on this branch (Cloudflare worker auth fallback, Android artifact verify, consent-migration owner normalization, traceability doc) left untouched.
- No push, deploy, publish, merge, hosted-resource mutation, or real notification/calendar delivery. No `STRANDCUE_PG_DSN` used.

## Verification under Node 24 (Docker `node:24.19.0`, bind-mounted workspace)
Host Node is v25.1.0 which fails `check:runtime` (`auditNodeVersion` requires major 24), so all Node-24 checks ran inside `docker run --rm -v ... node:24.19.0`.

| Step | Result under Node 24 |
|---|---|
| `npm run check:runtime` | `NODE-RUNTIME-PASS v24.19.0` (exit 0) |
| `npm run typecheck` (domain + mobile) | passed |
| `npm run lint` | passed (`--max-warnings=0`) |
| Focused reminder/calendar tests | **6 files, 38 tests, all passed, exit 0** (6.13s) |
| `npm run verify` (full) | Completed under Node 24: **274 test files / 5262 tests passed** (9 files / 57 tests skipped), duration 395.99s. **Exit code: non-zero** — `test:coverage` failed on a **pre-existing** branch-coverage gate in `apps/mobile/src/auth.tsx` (79.59% vs 80% threshold), an area untouched by R3 work. `audit:dependencies` and `check:expo`/`export:web` were not re-evaluated because the coverage gate stopped the chain first. All reminder/calendar tests within the suite passed. |

Focused test files (all pass under Node 24):
- `tests/domain/calendar.test.ts` — 13 tests (status mapping, `localDateTime` DST rejection, quiet-hours boundaries, owner/date/dismissal filtering)
- `tests/mobile/reminder-store.test.ts` — 5 tests (schema versioning, owner isolation, malformed storage, clear-on-sign-out, revision races)
- `tests/mobile/reminder-notifications.test.ts` — 4 tests (permission ordering, denial→no schedule, generic lock-screen copy, idempotency)
- `tests/mobile/reminder-notification-coordinator.test.ts` — 5 tests (serialized reconcile, stale-snapshot drop, cancellation races)
- `tests/mobile/reminder-calendar.test.tsx` — 7 tests (retry, pagination, disabled-during-load, fast opt-out serialization, sign-out no-restore, pending-reconcile cancellation)
- `tests/mobile/calendar-history.test.ts` — 4 tests (source combining, cursor advancement, exhausted-source no-restart, batch bound of 8)

(`react-test-renderer deprecated` / `act(...)` not configured lines are pre-existing warnings, not failures.)

## RM-01–RM-05 assessment
- **RM-01 — Partial (by design).** Supported categories `planned_routine`, `delayed_cue_check`, `product_review` are fully implemented and tested. Treatment eligibility/expiry and progress-photo reminders are explicitly deferred to a separate product decision; no dates are inferred (design doc §Out of scope, traceability line 140).
- **RM-02 — Implemented.** Optional/dismissible reminders, quiet hours + local timezone, generic lock-screen copy, no exact-alarm access.
- **RM-03 — Implemented.** Unknown preserved; no streak/missed-routine/failure/penalty language.
- **RM-04 — Implemented.** Planned vs persisted history distinguished; corrections/unknown explicit.
- **RM-05 — Implemented.** Fixed generic title/body, no owner/category/product/treatment detail.

**Finding:** there is no review-independent missing behavior in RM-01's supported categories to fix. All supported-category behaviors are implemented, tested, and pass under Node 24. Consequently there is no scoped code change and no commit to make as a "fix." RM-01's Partial status depends on a separate product decision (treatment eligibility/expiry dates, progress-photo) before those categories can be implemented — not on a code gap.

## Next unblocked R3 coding task
The deferred RM-01 categories require the separate product decision first. Outside that, the next R3-adjacent unblocked items are: dependency-policy HOLD disposition (human review of stale EAS/mutation-runner lock digests) and Metro-backed Android UI/device checks — both gated, not code-ready.

## Files reviewed (all unchanged)
`apps/mobile/src/ReminderCalendar.tsx`, `reminder-store.ts`, `reminder-notifications.ts`, `reminder-owner-lifecycle.ts`, `reminder-notification-coordinator.ts`, `calendar-history.ts`, `packages/domain/src/calendar.ts`, plus the six test files above and `apps/mobile/src/records.tsx` (wires `ReminderCalendar` at Journey > Calendar).
