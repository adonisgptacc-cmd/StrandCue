# SF-02 safety stop: design

**Date:** 27 December 2026. **Status:** draft for owner review. Nothing is built.
**Requirement:** [canonical specification](2026-10-10-canonical-product-spec.md) §7.14, SF-02. Also touches SF-01, SF-03, SF-05, P-09, P-10.

## 1. Why

The basic wash guidance is live and the app has no way to report a serious warning sign. A person who is hurt must not be given or walked through a hair routine.

## 2. Goals and limits

**Goals**
- A person can report a warning sign before a plan, during a plan, or after it.
- Ordinary guidance stops at once and reviewed urgent-care wording is shown.
- The stop holds on every device until the person deliberately lifts it.
- With the person's consent, the sign and the product used are saved.

**Not included**
- Diagnosis, severity scoring, triage questions or treatment advice.
- Detecting signs from photos or free text. There is no free-text field.
- The wider reaction record (SF-04) and product recall (SF-05).
- Using reports as product evidence, community data or ranking input.

**This has failed if** a plan can be generated, started or continued during a stop; if the screen waits on a network call; or if unreviewed wording reaches a user.

## 3. Approaches

| Approach | Trade-off |
|---|---|
| App only | Small, but another device or a reinstall skips it. Rejected |
| Plan service refuses | Misses plans already made, resume and Heat Coach |
| **Database refuses (chosen by owner)** | More migration and testing work, but covers every screen and app version |

The owner also chose to save the sign and product (not only the fact of a stop).

## 4. What the person sees

### 4.1 Where to report

| Place | Entry | Effect |
|---|---|---|
| Today and the check-in | A link that is always visible, not one concern chip among the cosmetic ones | Stop |
| A running or paused plan | A control on the plan screen | Stop, and the plan is ended |
| Cue Check | Offered after answering that a reaction was noticed | Stop only if the person goes on to report a sign |

Heat Coach and programmes are not entry points, but are blocked during a stop.

### 4.2 The flow

1. **Pick the signs.** A short reviewed list, one tap each. Covers SF-02: severe burning, swelling, breathing difficulty, eye exposure, open wounds, sudden patchy loss. Choosing any one is enough.
2. **Stop screen, immediately.** Reviewed urgent-care wording first, above everything else. No plan, product advice or upsell anywhere on the screen.
3. **Then, below the wording, ask about saving.** "Save what happened to your account?" with yes and no. Yes allows choosing a product from the shelf, or "not sure". During a plan, its products are listed first. Skipping counts as no. The stop holds either way.
4. **While stopped,** Today shows the stop screen in place of the check-in. Shelf, history, Cue Check records, export and account deletion still work.
5. **Lifting.** A separate screen with one reviewed confirmation, to the effect of "my symptoms have gone or I have been checked". It lifts every open report, but only if the device knew of all of them when the person ticked the box. If a newer report exists, from another device or made since, the stop stays, the box is unticked and the person is asked to check again. A device that has no number yet reads it when the person taps to lift. The next plan needs a new check-in. No plan is resumed.

Accessibility: the stop screen takes screen-reader focus, announces itself, works at large text sizes and does not rely on colour.

## 5. How it works

### 5.1 Data

A new owner-scoped table, `safety_reports`:

| Field | Notes |
|---|---|
| id, owner, operation id | Operation id makes a retry safe |
| reported_at, surface | `check_in`, `plan`, `cue_check` |
| execution_id | Optional, when reported during a plan |
| signs | Null unless the person consented |
| shelf item and product version | Null unless consented and chosen |
| lifted_at | Null while the stop is open |

A stop is open when the owner has any row with no `lifted_at`. Rows are readable only by their owner and written only through database functions.

Every stop state carries `reports`, the number of all the owner's reports, lifted or not. A lift sends the number it saw, `lift_safety_stops(operation id, seen reports)`, and the database refuses any other number with `safety-stop-changed` and changes nothing. A repeat of a lift that was saved still gets its answer.

Consent is a new purpose, `safety_report_details`, in the existing consent records. Withdrawing it clears signs and product from all reports and keeps the dates, so an open stop stays open.

Export includes the reports. Account deletion removes them.

### 5.2 Enforcement

While a stop is open, the database refuses:
- saving a recommendation run;
- starting a plan;
- any plan command except pause and abandon;
- creating a Heat Coach assessment;
- enrolling in or advancing a treatment programme.

Put the check on the tables written, or in one shared function used by every write path, so a new path cannot forget it. Recording a stop and ending a running plan happen in one transaction, serialised per owner so a plan cannot start between them.

Records of what already happened are not blocked (Cue Check, history corrections).

The Today service returns a distinct `safety_stop` status so the app shows the right screen. Older app builds get a general failure and no plan.

### 5.3 Offline

The app writes the stop to secure device storage first, shows the screen, then sends it. It retries until the server has it. A pending local stop blocks generation on that device. Sign-out with an unsent stop warns the person before the device data is cleared (ID-05).

Until a stop reaches the server, other devices do not know about it. This is the one accepted gap.

### 5.4 Privacy

Signs are health information. They never appear in logs, analytics, crash reports, notifications or AI input. The privacy notice, POPIA basis, retention period and Play Data safety declaration need updating and legal review before release. Proposed retention: until the person removes the details or deletes the account.

## 6. Switching it on

The sign labels, urgent-care wording, consent text and lift confirmation are reviewed content, approved by a qualified source and a second reviewer (EV-05).

The feature ships switched off. A test fails the build if it is switched on without a recorded approval. Placeholder text is clearly marked and can only appear in tests and local development.

Release order: database, then Today service, then app and website privacy pages. Then switch on. Each step needs its own approval.

**Known consequence:** until the wording is approved, the live app still has no safety stop. Whether to pause the live guidance until then is the owner's decision.

## 7. Testing

- Database: each refused action during a stop, allowed actions, owner isolation, retry, concurrent report and plan start, consent withdrawal, export, deletion.
- Service: `safety_stop` status; no run is saved.
- App: all three entry points, screen before network, offline then sync, declining to save, lifting, account switch, TalkBack and large text.
- A check that signs never reach analytics or crash payloads.
- One signed-build run on a real phone.

## 8. Open items

| Item | Who |
|---|---|
| Qualified source for the sign list and wording, including whether an emergency number is shown and for which country | Owner |
| Legal review of saved health information | Legal reviewer |
| Whether to pause live guidance until the stop is on | Owner |

## 9. Calls made in this design

Change any of these at review: saving is a choice; skipping means no; one confirmation lifts all reports the device knew of at the tick; a lifted stop never resumes a plan; reminders already scheduled are left alone; retention as in 5.4.

## 10. Left to the builder

Table and function names beyond those above, screen component layout, retry timing and migration splitting.
