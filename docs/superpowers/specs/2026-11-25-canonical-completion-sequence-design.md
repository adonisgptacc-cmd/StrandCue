# StrandCue canonical completion sequence design

**Status:** Approved by the owner, 25 November 2026. **Authority:** [canonical product specification](2026-10-10-canonical-product-spec.md), later explicit owner decisions, and the owner's 25 November choice of basic wash with exact owned products as the first journey. This document defines the delivery sequence; it does not declare beta readiness or publish guidance.

## Intent and success

StrandCue should turn a person's actual hair context and owned items into an explainable, safe plan; record what they did; collect a Cue Check; and use that evidence in later eligible choices. The first proof is one basic-wash J-01 journey on a signed Android build using exact owned shampoo and conditioner versions. Success means that journey passes from account and Passport through execution and Cue Check against the hosted backend, while unsupported and wrong-version cases fail honestly. The complete canonical product remains the destination through R5.

## Approaches and decision

1. Finish every Phase 1 mechanical and operational gate before guidance: coherent foundation, but delays proof of the central promise.
2. Advance all twelve canonical plans broadly: more surfaces appear, but unfinished dependencies and acceptance debt grow.
3. Close one reviewed end-to-end journey, then expand by canonical release stage: narrow initial coverage with a measurable acceptance gate.

The owner selected approach 3 on 25 November. Existing mechanical work is reused. Phase 1 milestones 7 and 8 (Android acceptance and operations) remain gates; canonical planning items 7, 8 and 9 (reminders/weather/calendar, Routine Audit/comparison, discovery/moderation) remain later deliverables.

## Constraints and anti-goals

- The canonical specification is product authority; later explicit decisions amend it. Each requirement needs a code, test, content, and journey disposition appropriate to its stage.
- Use Node 24 for repository verification and Android as the initial native release target. The 25 November hosted 86/86 migration reconciliation is an environment fact, not a release verdict.
- Unknown, mismatched, draft or withdrawn product/rule content cannot generate an invented plan. Exact market/version/use-scope binding and distinct Human A/Human B publication reviews are mandatory.
- Preserve owner isolation, consent, export/deletion, cosmetic advice boundaries, accessibility, and auditable restore throughout the stages.
- Do not equate a schema, component test, RPC 200, emulator launch, or manual backup with accepted user behavior or public-test readiness.
- Do not silently remove deferred canonical capabilities, replace human content review with AI, or broaden the first claim beyond the reviewed cohort.

## Delivery sequence and exit evidence

| Step | Work | Exit evidence |
| --- | --- | --- |
| 0. Baseline | Review the dirty current tree and existing dated receipts; reconcile the 142 requirement IDs and J-01–J-07 with current source, tests, hosted state and build identity; integrate only reviewed changes and freeze a candidate. | One candidate commit/build manifest, current requirement ledger with discrepancies resolved or named, Node 24 and migration/API results tied to that commit. Historical reports retain their dates. |
| 1. Reviewed basic wash | Confirm the physical shampoo and conditioner versions actually owned; define one narrow goal and cohort; prepare directions, claim sources, safety/alternatives and unsupported branches; Human A authors and distinct Human B reviews the exact packet; publish through the governed path. | Signed review and digest, exact-version capability binding, published rule, regression fixtures including unknown/wrong version/withdrawal. No draft rule executes. |
| 2. J-01 device proof | Run verified account → minimum Passport → owned products → targeted questions → plan and reasons → step recording → completed Cue Check on a signed Android build with hosted backend. Exercise retry, resume, stale content and owner switch. | Dated test matrix, screenshots/logs and pass/fail verdict for the complete journey and negative cases, tied to APK hash, signer, commit and environment. |
| 3. R0/R1 release closure | Test fresh installed-app recovery and actual App Links signer, export/deletion, privacy isolation, TalkBack/large text, offline/error wording, security review, and backup/restore against the stated RPO/RTO. | Named owners and independent reviews, timed restore result, current beta gate ledger and explicit HOLD or narrow invite-only decision. A manual local dump alone cannot close this gate. |
| 4. R2 | Add reviewed heat/treatment content, wash-count truth, Cue Check summaries and a separately approved Phase 2d personal-outcome policy. | J-02/J-03/J-04 acceptance, safety fixtures and hosted/device proof. |
| 5. R3 | Add private photos and lifecycle, finish reminders/weather/calendar and Routine Audit with consent and non-causal explanations. | Photo privacy/export/deletion, weather-unavailable, reminder and audit journey acceptance. |
| 6. R4 | Add barcode/OCR/import queue, moderation, reformulation handling and exact-version product comparison. | J-05/J-06 and moderation/privacy acceptance with reviewed catalogue promotion. |
| 7. R5 | Add constrained source-bound AI explanations and complete accessibility, POPIA/legal, penetration, Play, monitoring, rollback and staged-rollout evidence. | J-07 and all release gates pass on one frozen public candidate; product owner records a public-test verdict. |

Every step has a separate implementation plan and a dated evidence receipt. A failure remains open with owner and next proof; later stages do not erase it. Product scope changes require an explicit owner decision in the requirement ledger.

## Immediate work and unresolved inputs

Begin Step 0 with read-only reconciliation and a reviewed candidate manifest; prepare the existing basic-wash source material for review in parallel without publishing it. Step 1 needs confirmation of the exact owned shampoo/conditioner labels and two different human content reviewers. Step 3 needs a device/QA owner, real-device access and a feasible recurring backup/restore route. Later sequencing choices from canonical §13, including photo timing, weather opt-in and retailer roles, remain open and are decided before their stage plans. These inputs do not block Step 0.

The [25 November candidate baseline receipt](../../verification/candidate-baseline-2026-11-25.md) records the starting inventory and dated evidence. The [canonical product specification](2026-10-10-canonical-product-spec.md) defines the requirements for the candidate acceptance ledger.
