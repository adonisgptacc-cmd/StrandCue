# StrandCue: plan to complete the full specification

**Date:** 26 December 2026. **Status:** Stage order approved by the owner on 26 December 2026, including moving SF-02 into Stage 1. Each work package still needs its own approval.
**Scope chosen by owner:** the whole [canonical specification](../specs/2026-10-10-canonical-product-spec.md), including photos, scanning, ranking and AI explanations.

This is the programme plan. It sets the order, the gates and where every open requirement lands. Each work package still needs its own approved design and implementation plan before code is written (spec §12).

## 1. Starting point

- **Code:** `sprint/2026-12-23-integration` at `2235224`. GitHub `main` stops at 22 November.
- **Requirements:** 142. The 23 December ledger records 39 implemented, 67 partial and 36 not started. The 103 open ones are all assigned below.
- **Source:** `docs/verification/2026-12-23-priority1-successor-ledger.csv` on that branch. It is a review of records and code. No tests were run for this plan.

A requirement is **done** only when all that apply are true: the code works and is tested, any content it needs is reviewed and published, it works on the hosted backend, and it passes on a signed build on a real phone.

## 2. Approach

| Option | Trade-off |
|---|---|
| **A. Release in the spec's stages (chosen here)** | Each stage reaches testers before the next starts. Problems show early. Later features wait. |
| B. Build all features first, then content and proof | Fast visible code, but this already produced features that cannot run without content. |
| C. Build all subsystems side by side | More parallel work, but one owner and two reviewers cannot feed or check it. |

Within a stage, work that touches different files can run in parallel. Database changes, review and release approval stay one at a time.

## 3. Stages

### Stage 0: protect and consolidate (before anything else)

1. Make a private backup of all local branches. About 310 commits exist only on this computer. The GitHub repository is public and holds names and signed review forms in unpushed work, so decide what may be published before any push.
2. Choose `sprint/2026-12-23-integration` as the single candidate. Bring in `5a26e87` (restore into an empty database) and `18d979e` (bottle ownership note).
3. Renew or fix the dependency exception that expires on **3 January 2027**.
4. Run the full verification chain on the combined candidate and record the result.

**Exit:** one backed-up candidate with a recorded test result.

### Stage 1: one reviewed journey on a real phone (spec R0 and R1, journeys J-01 and J-07)

| Package | Work | Requirements |
|---|---|---|
| 1.1 Reviewed content | Own the two Garnier bottles, confirm versions, finish both reviews, approve capability mappings and rule, publish | EV-01, EV-02, EV-03, EV-04, EV-05, EV-07, SH-07 |
| 1.2 Today | Missing questions, limited alternatives, duration, unsaved current condition, product names in Cue Check | EN-02, TD-02, TD-03, TD-04, HP-06, UX-03 |
| 1.3 Safety escalation | Reviewed red-flag wording, urgent-care screen, reactions, recall stops new plans from the server | SF-01, SF-02, SF-03, SF-04, SF-05 |
| 1.4 Device and accessibility | Signed build, all 22 J-01 cases, TalkBack, large text, error and offline states, hands-busy mode | ID-05, HP-01, HP-04, UX-01, UX-02, UX-04 |
| 1.5 Hosted, privacy and legal | Apply pending database changes, then app, then server function. Current backup and restore rehearsal. Export and deletion on hosted. Fix terms and privacy notice. Play declarations | PV-04, PV-05, PV-06, PV-08 |

SF-02 is listed for the last stage in the ledger. It is moved here because real people should not use guidance without it (approved 26 December 2026).

**Exit:** J-01 and J-07 pass signed; content published by two different people; a small tester group can use it.

### Stage 2: treatment, heat and learning (R2, journeys J-02, J-03, J-04)

| Package | Work | Requirements |
|---|---|---|
| 2.1 Treatment programmes | Classify completed steps, let users join a programme, add a publish path for rules, show status in Today | TR-01 to TR-08 |
| 2.2 Heat Coach | Load real heat history, publish reviewed heat content, record actual settings | TL-04, TL-05, TL-06 |
| 2.3 Learning and ranking | Per-product and per-routine summaries, ranking among eligible options only, explanation, controlled experiments | CC-02, CC-04, CC-05, CC-06, CC-07, CC-08 |
| 2.4 Catalogue | A reviewed starter catalogue for the tester group, version states, ingredient text rules | SH-05, SH-08 |

The gaps behind 2.1 and 2.2 come from `docs/verification/2026-12-23-r2-readiness-map.md`. Only the missing programme offer was rechecked for this plan. Confirm the rest before designing.

**Needs decisions D1 to D7** (section 5). **Exit:** J-02, J-03 and J-04 pass signed.

### Stage 3: photos, context and routine review (R3, journey J-05)

| Package | Work | Requirements |
|---|---|---|
| 3.1 Progress photos | Private storage, capture guidance, ghost overlay, timeline, side-by-side, export and deletion, permissions | PH-01 to PH-09, PV-07 |
| 3.2 Reminders and weather | Remaining reminder types, city, weather provider and freshness, travel and season, weather on Cue Checks | RM-01, WX-01, WX-02, WX-03, WX-05, WX-06, HP-07 |
| 3.3 Routine Audit | Keep, use less, reorder, duplicate, missing and not-enough-information outcomes with their reasons | RA-01, RA-02, RA-05 |

**Exit:** J-05 passes signed; photo deletion and account switching proven; privacy review of photos done.

### Stage 4: discovery and comparison (R4, journey J-06)

| Package | Work | Requirements |
|---|---|---|
| 4.1 Scanning and moderation | Barcode, label OCR, photo and link import create candidates; operator review queue | SH-09, SH-10 |
| 4.2 Formula changes | Detect and review reformulations and withdrawals, notify affected owners, keep old plans | SH-06, EV-06 |
| 4.3 Comparison | Compare by person, goal, version and market; owned product against a possible purchase | RA-03, RA-04, RA-06 |

**Exit:** J-06 passes signed; a named operator runs the review queue.

### Stage 5: explanations, sharing and public release (R5)

| Package | Work | Requirements |
|---|---|---|
| 5.1 AI explanations | Explain an already-made decision only, check output against it, fall back to templates, separate consent | AI-01 to AI-07 |
| 5.2 Stylist summary | User-controlled export with expiry | PR-01 to PR-04 |
| 5.3 Community outcomes | Opt-in, small-group suppression, never overrides safety | CO-01 to CO-05 |
| 5.4 Release candidate | Legal and POPIA, independent security and accessibility review, monitoring, rollback, closed test, staged rollout | UX-05 |

Community outcomes can be built here but not switched on until there is enough good-quality data and a privacy review passes (CO-05). Public release should not wait for that data.

**Exit:** every requirement has evidence; all 12 scenarios in spec §10 pass; you give the release verdict.

### Checked at every stage exit

P-01, P-02, P-03, P-04, P-05, P-06, P-07, P-08, P-09, P-10, P-11, P-12.

## 4. Start early, because they take other people or outside accounts

| Item | Needed by |
|---|---|
| Buy the bottles; agree author and independent reviewer | Stage 1 |
| Legal reviewer for terms, privacy notice and POPIA | Stage 1 |
| Qualified source for red-flag wording | Stage 1 |
| Recurring backup meeting a one-hour recovery target (likely a paid plan) | Stage 1, required by Stage 5 |
| Real phones, including a low-end one; accessibility reviewer | Stage 1 |
| Exact treatment and heat sources for review | Stage 2 |
| Licensed weather source | Stage 3 |
| AI provider, its data terms and budget | Stage 5 |

## 5. Decisions for the owner

**Before Stage 1**
1. Say what may be published to the public repository.
2. Say who the two reviewers and the release operator are.

**Before Stage 2** (from the readiness map)
- D1: do substitutions and extra uses count as washes or applications?
- D2: what reviewed fact marks a step as wash, application or neither?
- D3: the ranking rules: which outcomes, how many samples, how recent.
- D4: what counts as one comparable option?
- D5: are controlled experiments needed in Stage 2, and what may change?
- D6: who may publish a programme rule?
- D7: which records count as heat history?

**Before Stages 3 to 5** (spec §13)
- Are stylist summaries wanted earlier?
- Are prices and retailers shown for information only, or used in comparison after suitability?
- How will the app make money? It must not influence any recommendation.

## 6. How this plan is worked

For each package, in order: design and approval, implementation plan, build with tests on its own branch, independent review, merge into the single candidate, then device and hosted proof. Hosted changes, publication, paid builds, pushes and releases each need your explicit approval. Update the requirement ledger with the commit and evidence when a requirement changes state.

## 7. Not included

iOS, and the spec's §11 non-goals: diagnosis, hair-loss or growth measurement, photo diagnosis, AI-written product facts, marketplace, social features, salon booking and ingredient toxicity scores.
