# SF-02 safety stop implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A person can report a serious warning sign; ordinary guidance stops on every device until they lift it.

**Architecture:** A new owner-scoped `safety_reports` table with trigger guards on every table that records or advances a plan. The app writes a stop to the device first, shows the stop screen, then syncs. Everything stays off until reviewed wording is approved.

**Tech Stack:** Supabase (Postgres 17, plpgsql), Deno edge function, Expo / React Native, Zod, Vitest, PGlite.

**Spec:** [`docs/superpowers/specs/2026-12-27-sf-02-safety-stop-design.md`](../specs/2026-12-27-sf-02-safety-stop-design.md)

## Global Constraints

- Branch `bush/sf-02-safety-stop` (from `origin/stage1/basic-wash-review-pack`). Run `npm ci` once first.
- Sign keys, exactly: `severe-burning`, `swelling`, `breathing-difficulty`, `eye-exposure`, `open-wound`, `sudden-patchy-loss`.
- Surfaces, exactly: `check_in`, `plan`, `cue_check`. Consent purpose: `safety_report_details`.
- Edge and client status: `safety_stop`. Database refusal message: `safety-stop-open`.
- No free-text field anywhere. Signs never reach logs, analytics, crash reports, notifications or AI input.
- No diagnosis, severity, triage or treatment wording. No real urgent-care wording is written by us; placeholders start with `PLACEHOLDER:`.
- Ships switched off. Migration: `supabase/migrations/20261228090000_safety_stop.sql`, listed in `tests/database/migration-inventory.test.ts`.
- Follow the existing security pattern (`20261227090000_signup_agreement.sql`): private definer functions owned by `strandcue_mutator`, public invoker wrappers, explicit revoke then grant.
- Nothing is pushed, deployed or migrated on the hosted project by this plan.

## Review Focus

1. A second device confirms a step after a stop: it shows the stop screen, not a save error (Task 6).
2. A stop saved offline is still unsent when the person lifts: it syncs first, so it cannot reappear (Task 4).
3. Account switch with an unsent stop: the next account sees nothing of it (Task 4).
4. Opening the report screen and backing out without choosing a sign records nothing (Task 5).
5. A second report while already stopped is accepted, and one lift closes both (Task 1).

## Files

| File | Responsibility |
|---|---|
| `supabase/migrations/20261228090000_safety_stop.sql` | Table, functions, guards, consent, export |
| `packages/domain/src/safety-stop.ts` | Sign, surface and state schemas |
| `supabase/functions/today-guidance/{handler,index}.ts` | `safety_stop` status |
| `apps/mobile/src/safety/safety-content.ts` | Wording and its approval record |
| `apps/mobile/src/safety/safety-api.ts` | Calls to the database functions |
| `apps/mobile/src/safety/safety-stop-store.ts` | Unsent stops on the device |
| `apps/mobile/src/safety/use-safety-stop.ts` | One source of "is this owner stopped" |
| `apps/mobile/src/safety/SafetyStop{Report,Screen,Lift}.tsx` | Pick signs, stop screen and saving choice, lifting |

---

### Task 1: Store, record and lift a stop

**Files:**
- Create: the migration, `packages/domain/src/safety-stop.ts` (export from `packages/domain/src/index.ts`)
- Test: `tests/database/safety-stop.test.ts` (use `database`, `asUser` from `./harness.ts`)
- Modify: `tests/database/migration-inventory.test.ts`

**Interfaces produced:**
- TS: `SafetySignSchema`, `SafetySurfaceSchema`, `SafetyStopStateSchema` = `{ enabled: boolean; open: boolean; openSince: string | null; lastLiftedAt: string | null; reports: number }`, not strict. `reports` counts all the owner's reports, lifted or not.
- `public.safety_reports(id uuid pk, user_id uuid → profiles on delete cascade, operation_id uuid, reported_at timestamptz, surface text, execution_id uuid null, signs text[] null, user_product_id uuid null, product_version_id uuid null, lifted_at timestamptz null)`, unique `(user_id, operation_id)`; RLS: owner select only.
- `strandcue_private.safety_stop_settings(enabled boolean not null default false)`, one row.
- `public.record_safety_stop(p_operation_id uuid, p_surface text, p_reported_at timestamptz) returns jsonb` → `{ reportId, added, state }`
- `public.lift_safety_stops(p_operation_id uuid, p_seen_reports integer) returns jsonb` → `{ lifted, state }`; `safety-stop-changed` when `p_seen_reports` is not the current number of reports
- `public.get_safety_stop_state() returns jsonb`

- [ ] **Step 1: Write failing tests**
  - `refuses to record while switched off` → rejects `/safety-stop-disabled/`; state is `{enabled:false, open:false}`.
  - With enabled set by `postgres`: `records once per operation id` (two calls, same `reportId`, one row).
  - `a second report is accepted and one lift closes both` → `lifted: 2`, `open: false`.
  - `clamps a future reported_at to now`.
  - `another owner reads nothing and lifts nothing` (USER_B: zero rows, `lifted: 0`).
  - `direct insert and update are denied` to `authenticated`.
  - `an unverified or deleting account is refused`.
- [ ] **Step 2:** `npx vitest run tests/database/safety-stop.test.ts` → FAIL, function does not exist.
- [ ] **Step 3: Implement.** `record` and `lift` take `pg_advisory_xact_lock(hashtext('safety-stop'), hashtext(uid::text))`.
- [ ] **Step 4:** Run the two test files → PASS.
- [ ] **Step 5:** Commit `feat(safety): record and lift a safety stop`.

### Task 2: Refuse guidance during a stop

**Files:** Modify the migration. Test: `tests/database/safety-stop-guards.test.ts`, `tests/database/safety-stop-concurrency.pg.test.ts`.

**Interfaces produced:** `strandcue_private.refuse_during_safety_stop()` trigger function raising `safety-stop-open` (errcode `42501`). `record_safety_stop` now also ends every `in_progress` or `paused` execution.

Guards:

| Table | Refused while stopped |
|---|---|
| `recommendation_runs` | insert |
| `protocol_executions` | insert; update whose new status is not `paused` or `abandoned` |
| `heat_coach_assessments` | insert |
| `treatment_programmes` | insert |
| `treatment_programme_events` | insert with `kind <> 'abandon'` |

The guard takes the Task 1 lock in shared mode before looking for an open report. `record_safety_stop` locks the open execution rows `for update` **before** the exclusive lock (the other order deadlocks with a step being confirmed), re-reads them after it, and ends each through `strandcue_private.apply_execution_command` with reason `safety-stop`, so history is kept.

- [ ] **Step 1: Write failing tests**, one per row through the public function a client calls (`record_server_recommendation_run`, `start_protocol_execution`, `apply_protocol_execution_command` for confirm, resume and add-extra, `create_heat_coach_assessment`, `enrol_programme`, `change_programme`), each `rejects.toThrow(/safety-stop-open/)`. Also: `pause and abandon still work`; `recording ends a running and a paused execution and keeps confirmed steps`; `cue checks can still be recorded and corrected`; `everything works again after lifting`; `a lifted stop does not revive the ended execution`.
- [ ] **Step 2: Concurrency tests** (copy the set-up of `protocol-execution-concurrency.pg.test.ts`): `a start racing a stop never leaves a live execution`; `a step confirm racing a stop does not deadlock`.
- [ ] **Step 3:** Run → FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5:** `npx vitest run tests/database` → PASS; the `.pg` file passes against a disposable stack (not skipped).
- [ ] **Step 6:** Commit `feat(safety): refuse new and continued guidance during a stop`.

### Task 3: Saved details, consent and export

**Files:** Modify the migration, `apps/mobile/src/consent-api.ts` (add the purpose to the schema list, `optionalPurposes`, the state schema and the label switch, label `Saved safety report details (optional)`, so it can be withdrawn in Settings). Test: `tests/database/safety-stop-details.test.ts`.

**Interfaces produced:** `public.save_safety_stop_details(p_report_id uuid, p_signs text[], p_user_product_id uuid, p_execution_id uuid) returns jsonb`. Product and execution are nullable; `product_version_id` is copied from the owner's shelf row by the server.

- [ ] **Step 1: Write failing tests**
  - without granted consent → `/consent-required/`, row unchanged.
  - with consent → signs, product, version stored; unknown sign → `/invalid-sign/`; empty array refused.
  - another owner's product, execution or report → refused.
  - `set_consent(op,'safety_report_details',false)` nulls `signs`, `user_product_id`, `product_version_id`, `execution_id` on all reports; `lifted_at` untouched.
  - JSON export holds `safetyReports`; CSV holds `safety_reports.csv`; `schema_versions` has `export,10` and `safetyReports,1`; replaying an export operation returns the identical document; USER_B's rows absent.
  - account purge removes the rows.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.** Extend the purpose check constraint and `set_consent`; clear details with an after-insert trigger on `consent_records`. Wrap export as the sign-up agreement migration does (`*_before_safety_stop`).
- [ ] **Step 4:** `npx vitest run tests/database` → PASS (update export version expectations in existing tests).
- [ ] **Step 5:** Commit `feat(safety): consented report details and export`.

### Task 4: Content, device store and owner state

**Files:** Create `safety-content.ts`, `safety-api.ts`, `safety-stop-store.ts`, `use-safety-stop.ts`. Modify `apps/mobile/src/owner-device-data.ts`. Test: `tests/mobile/safety-stop-state.test.tsx`.

**Interfaces produced:**
- `SafetyContent = { version: string; approval: { author: string; reviewer: string; source: string; approvedAt: string } | null; signs: Record<SafetySign, string>; urgentCare: string; savePrompt: string; liftConfirmation: string }`; `CURRENT_SAFETY_CONTENT` has `approval: null`; `isSafetyStopAvailable(content): boolean` (approval present and author ≠ reviewer).
- `useSafetyStop(ownerId): { status: 'loading' | 'clear' | 'stopped'; available: boolean; pendingSync: boolean; report(surface): Promise<{ reportId: string | null }>; lift(): Promise<void>; refresh(): Promise<void> }`

- [ ] **Step 1: Write failing tests**
  - `unapproved content is unavailable`; `no PLACEHOLDER: text in approved content`; `no migration sets enabled true while approval is null`.
  - `stopped is set before the network call resolves`.
  - `offline report persists, survives remount and retries on refresh`.
  - `lift sends the unsent stop first, then lifts`; `lift offline rejects and stays stopped`.
  - `owner B sees nothing of owner A's unsent stop`.
  - `an unreadable store or state call does not report clear when a pending stop exists`.
  - `clearOwnerDeviceData removes the pending stop`.
- [ ] **Step 2:** `npx vitest run tests/mobile/safety-stop-state.test.tsx` → FAIL.
- [ ] **Step 3: Implement.** Store key `strandcue-safety-stop-<owner>` in `secureStorage`; it holds operation id, surface and time only, no signs.
- [ ] **Step 4:** Run → PASS. **Step 5:** Commit `feat(safety): device-first stop state`.

### Task 5: Screens

**Files:** Create the three `.tsx` files. Test: `tests/mobile/safety-stop-screens.test.tsx` (helpers in `tests/helpers/native-render.ts`), with test content that is approved and placeholder-worded.

**Interfaces produced:** `SafetyStopReport({ surface, onCancel, onStopped })`, `SafetyStopScreen({ reportId: string | null, productChoices, executionId })` (`reportId` is null until the stop has synced), `SafetyStopLift({ onLifted, onCancel })`. Each takes `content: SafetyContent`.

- [ ] **Step 1: Write failing tests**
  - `backing out without a sign calls report zero times`.
  - `one tap on a sign then confirm stops`.
  - `urgent-care wording is the first content and takes accessibility focus`; role `alert`.
  - `the save question is below it`; `no` and leaving it unanswered save nothing; `yes` grants consent then saves, with `not sure` sending a null product.
  - `plan products are listed first`.
  - `lifting needs the confirmation checked`.
- [ ] **Step 2:** Run → FAIL. **Step 3: Implement** with `ui.tsx` `Button` and `styles`, focus via `focusOn`.
- [ ] **Step 4:** Run → PASS. **Step 5:** Commit `feat(safety): report, stop and lift screens`.

Signs chosen while offline stay in memory only, to be saved once the report has synced; if the app closes first they are not saved.

### Task 6: Put it in the three places

**Files:** Modify `TodayGuidance.tsx`, `ProtocolExecution.tsx`, `ProtocolExecutionActions.tsx`, `guidance/protocol-transition-dispatch.ts`, `CueCheckJourney.tsx`, `records.tsx` (sign-out). Test: `tests/mobile/safety-stop-journey.test.tsx`.

**Interfaces:** consumes Tasks 4 and 5.

- [ ] **Step 1: Write failing tests**
  - Today shows the report link when available, hides it when not.
  - While stopped, Today renders the stop screen and no check-in, preview or start button.
  - A running plan has the report control; using it removes the steps.
  - A `safety-stop-open` refusal from a transition or start shows the stop screen (not save-failed).
  - A Cue Check saved with `immediateReaction: 'some-noticed'` offers the report; `none-noticed` does not.
  - After lifting, Today is at the idle check-in.
  - Sign-out with an unsent stop asks first; cancelling keeps the session and the stop.
- [ ] **Step 2:** Run → FAIL. **Step 3: Implement.** `refresh()` on Today mount and on each refusal.
- [ ] **Step 4:** `npx vitest run tests/mobile` → PASS. **Step 5:** Commit `feat(safety): stop guidance from Today, plans and Cue Check`.

### Task 7: Today service and final checks

**Files:** Modify `supabase/functions/today-guidance/{handler,index}.ts`, `apps/mobile/src/guidance/today-guidance-server-api.ts`, `current-condition-state.ts`. Test: `tests/server/today-guidance-edge.test.ts`, `tests/mobile/today-guidance-server-api.test.ts`, `tests/mobile/safety-stop-privacy.test.ts`.

**Interfaces produced:** `TodayEdgeDependencies.readSafetyStop: (token: string) => Promise<boolean>`; `TodayServerResult` gains `{ status: 'safety_stop' }`.

- [ ] **Step 1: Write failing tests**
  - open stop → `200 {status:'safety_stop'}`, `generate` and `persistReady` not called.
  - `persistReady` throwing `safety-stop-open` → the same response.
  - `readSafetyStop` failing → `503 source-unavailable`.
  - client parses `safety_stop`.
  - recording, saving details and a failed save leave no sign key in analytics or crash-report payloads.
- [ ] **Step 2:** Run → FAIL. **Step 3: Implement** (`index.ts` calls `get_safety_stop_state` under the user's token).
- [ ] **Step 4:** `npm run verify:offline` → PASS; record counts in `docs/verification/2026-12-27-sf-02-safety-stop.md`.
- [ ] **Step 5:** Commit `feat(safety): Today service honours a safety stop`.

---

## Before it is switched on (not part of the build)

Each needs the owner's approval: qualified wording and second reviewer; legal review and updated privacy notice and Play declaration; hosted migration after a backup; function deploy; new app build and one run on a real phone with TalkBack and large text; then a new migration setting `enabled` to true.
