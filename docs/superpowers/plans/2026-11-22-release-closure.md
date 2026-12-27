# StrandCue release closure implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement each workstream task by task. Checkboxes track acceptance, not activity.

**Goal:** Produce a reviewable Android beta candidate whose guidance, privacy, device behavior and operating controls have current evidence.

**Architecture:** Keep the approved canonical product specification as product authority and `main` as the integration baseline. Verify the Phase 2a content already present on `main`, then gate production guidance on reviewed content and real-device evidence. Maintain one current gate ledger without rewriting historical verification records.

**Tech stack:** Expo/React Native, TypeScript, Supabase/PostgreSQL, Cloudflare, Vitest, Android/EAS.

**Spec:** `docs/superpowers/specs/2026-10-10-canonical-product-spec.md`; Phase 2a decisions in `docs/superpowers/specs/2026-11-05-phase-2a-product-contract-decisions.md`.

## Global constraints

- Node 24.x is required for authoritative repository verification.
- Android is the Phase 1 native target; web is a development smoke/export surface and iOS is deferred.
- Guidance must fail closed without reviewed, exact-version content and independent Human A/B approvals.
- No hosted migration, publication, deployment, paid build or push is implied by this plan.
- Files under `sources/` are read-only synced references.

## Baseline and evidence rule

On 22 November, `main` moved from `02f7e39` to local `4b40d6b` during this review; the latter is one commit ahead of `origin/main` and includes the previously uncommitted Heat Coach accessibility fix. The Phase 2a candidate is `238967d` (6 November). A direct tree comparison shows 80 changed files, including modified mobile journeys and migrations present only on newer `main`. A follow-up comparison found `packages/engine`, `verify-engine-ruleset` and the checked Phase 2a hash/actor/capability migrations identical between the two heads. Commit `205f436` reconciled local integration work into the main line. **The candidate's branch non-ancestry is not evidence that Phase 2a code is missing.** Dated documents prove their stated baseline only. A checkbox below closes only when evidence is recorded against the chosen release-candidate commit and target environment.

## Ownership and gates

| Workstream | Accountable role | Proof of completion | Current disposition |
| --- | --- | --- | --- |
| Integration and quality | Tech lead | Reviewed delta, clean Node 24 verification, fresh migration replay and authenticated API proof | Open |
| Product content | Product owner plus distinct Human A/B | Source packet, exact-version bindings, two signed reviews, immutable publication receipt | Open |
| Android acceptance | QA/release owner | Signed build identity, device matrix and recorded journey/accessibility results | Open |
| Privacy and operations | Information Officer and operations owner | RPO/RTO proof, legal/security/accessibility reviews, incident/rollback contacts | Open |
| Beta verdict | Founder, tech lead, QA | Completed gate ledger and dated HOLD or soft-launch decision | HOLD |

Named operating roles appear in `docs/verification/beta-decisions.md`; confirm current availability and independence before assigning specific people. Content reviewers and external reviewers are not designated by this plan.

## Workstream 1 — accept the Phase 2a content already on main

- [x] Compare the candidate and `main` trees. Phase 2a engine and checked publication-authority files match; later `main` carries the three November 14 migrations (`execution_timestamp_skew_window`, `recommendation_decision_hash`, `export_size_guard`) and additional UI/test/dependency repairs. No blanket port or branch merge is indicated.
- [ ] Audit the remaining changed application and SQL paths for Phase 2a semantic regressions against the accepted product contract. Patch only a demonstrated gap on `main`, with a failing regression first.
- [ ] Verify exact-version mismatch, withdrawal authorization, content-hash tampering, reviewer separation, deleted-actor retention, unknown measures and deterministic Pareto ties. Run the engine coverage gate with every engine file above 80% as recorded for the candidate.
- [ ] Complete the [Node 24 current-main baseline](../../verification/node24-main-baseline-2026-11-22.md): typecheck, lint, 5,257-test coverage, engine coverage, metadata audit, web export, Expo compatibility and dependency policy passed as constituent commands on `4b40d6b`. A single clean-checkout `verify:offline` pass still needs normal Linux optional-dependency installation; fresh migration replay, authenticated Auth/PostgREST and Edge-to-RPC proofs remain open on a disposable stack.
- [ ] Obtain independent correctness/security review of current `main` against the Phase 2a acceptance contract. Close high findings before an acceptance verdict. Do not treat the candidate's 6 November 5,217-test run as proof for current `main`.

## Workstream 2 — publish the first truthful guidance slice

- [ ] Define the first beta's supported goal, product versions, tools and heat/treatment scenarios. Mark every other route `content_pending`, `needs_input` or unsupported with an honest explanation. Record the scope in the capability matrix.
- [ ] Gather physical-label/manufacturer directions, version/market identifiers, claims and evidence into a review packet. The existing Banana physical-label research and basic-wash evidence are inputs, not approvals.
- [ ] Have Human A author and Human B independently review the exact packet, including safety constraints, alternatives, withdrawals and wording. Record identities, dates, source links and packet digest through the governed publication flow.
- [ ] Prove a real owner can receive only a published, exact-applicable route; mismatched, stale and withdrawn content fails closed. Re-run Today, Heat Coach and protocol execution on the published slice in a disposable environment before any hosted promotion.

## Workstream 3 — signed Android acceptance

The [22 November current-candidate build attempt](../../verification/android-current-candidate-build-attempt-2026-11-22.md) froze `4b40d6b` and reached native Gradle compilation, but Windows CMake/Ninja object path creation blocked `assembleRelease`. That Windows attempt produced no APK.

Update 23 November: a [Linux build from that frozen commit](../../verification/android-current-candidate-linux-build-2026-11-23.md) completed and was signed with a new local acceptance key. Package, signature, ZIP alignment, ABIs and source/hash receipt checks passed. Its native inventory differs from the October verifier pin, it lacks embedded Supabase public configuration, and no device was attached. Keep signed Android journey acceptance open until a reviewed candidate-specific verifier profile and configured/device-tested binary exist.

Update 24 November: the candidate-specific verifier profile passed with the exact source, signer, native inventory and APK hash. A [clean Android 14 emulator smoke check](../../verification/android-current-candidate-emulator-smoke-2026-11-24.md) installed and launched the signed APK. Its first screen confirms missing public Supabase configuration. The install/launch gate is evidenced; the configured build, full device journeys, hosted App Links and real-device matrix remain open.

Later 24 November: a [separate configured local APK](../../verification/android-configured-local-emulator-2026-11-24.md) built with the ignored public Supabase URL and publishable key, passed package/signature/alignment checks and opened the onboarding form on the emulator. The configured-build boot gate is evidenced. Its four-ABI artifact is not covered by the two-ABI candidate pin; Auth journeys, hosted App Links and physical-device acceptance remain open.

- [ ] Identify the release signing certificate and prove HTTPS app association for the exact Android application ID. Produce a signed internal build from the frozen candidate with the controlled release workflow.
- [ ] Execute signup, email verification, cold/warm password recovery, logout/relaunch, owner switch, Passport, Shelf/Tools, Today, Cue Check, treatment and Heat Coach journeys on the device matrix. Record failures and retest repairs.
- [ ] Test offline/retry/conflict, poor network, background/resume, export and deletion on a real or release-like device with separate accounts. Verify old-owner data never appears after switching.
- [ ] Perform TalkBack, large-text and contrast checks on primary journeys; obtain an independent accessibility audit and close critical findings.

## Workstream 4 — privacy, security and operation

- [ ] Make the stated RPO at most one hour with PITR or a tested hourly backup schedule. Rehearse restore, tombstone reapplication, RLS validation and RTO at most four hours; record actual times and target environment.
- [ ] Verify hosted Auth, email redirects, abuse limits, owner isolation and deletion continuation against the intended environment. Keep synthetic data until authorization and data handling are reviewed.
- [ ] Obtain the POPIA legal opinion and independent penetration-test report; remediate critical/high findings. Confirm Information Officer, support, security and verification coverage.
- [ ] Recheck dependency advisories on the recorded 23 November date; renew or close expiring exceptions with inspected reachability. Record CI required checks, release environment protection, monitoring and rollback owner.

## Workstream 5 — decide the beta boundary

- [ ] Reconcile `docs/product/requirement-traceability.md`, `docs/product/full-product-capability-matrix.md`, `docs/verification/beta-readiness.md` and `docs/verification/beta-gate-review-checklist.md` against the frozen candidate. Preserve historical reports and identify superseded claims explicitly.
- [ ] Decide whether the first release is a narrow invite-only Android beta. Assign every R0/R1 requirement to in-scope, explicitly deferred, or blocking; do not label a partial mechanism complete because its unit tests pass.
- [ ] Record a dated founder/tech-lead/QA verdict, cohort, KPI review date, monitoring rota and rollback contact. Any unevidenced blocking gate keeps HOLD.

## Full product backlog — retained, not cancelled

The five workstreams above close a possible *narrow beta*, not the whole canonical product. The canonical specification §12 requires twelve separate approved plans. Its plan numbers are not identical to the older Phase 1 milestone numbers. No item below is considered complete merely because a foundation or branch exists. Before any scope reduction, the product owner must explicitly accept its release-stage placement; otherwise it remains an open job.

| Canonical plan | Current evidence and unfinished work | Earliest stated stage |
| --- | --- | --- |
| 1. Product authority/navigation | Implemented foundation; requirement matrix still marks UX-01–UX-05 partial or unstarted. Reconcile copy, offline/error states and hands-busy accessibility. | R0/R1 onward |
| 2. Recommendation engine/governance | The checked Phase 2a code is present on main despite branch non-ancestry; current-baseline acceptance remains open. Personal outcome ranking is explicitly Phase 2d. Production content and independent review remain open. | R1/R2 |
| 3. Today persistence/execution | Local mechanisms exist; reviewed content, exact source applicability, signed-device acceptance and some staleness propagation remain open. | R1 |
| 4. Heat/wash/treatment | Heat Coach and programme mechanisms exist; reviewed rules, trusted step classification, source publication and device proof remain open. | R2 |
| 5. Cue Check/personal learning | Private check-ins and summaries exist; CC-06–CC-08 personal ranking, explanation and learning loop are unstarted. Phase 2d needs its own approved signal policy. | R2 |
| 6. Private progress photos | PH-01–PH-09 are unstarted: capture, private storage, comparison/overlay, signed-URL lifecycle, export/deletion and device/privacy proof. | R3 unless owner moves it earlier |
| 7. Reminders/weather/calendar | Item 7A implemented most reminder/calendar contracts; RM-01 remains partial. Item 7B made WX-01/02/05 partial and WX-04 implemented; WX-03/06 are deferred. Treatment/expiry/photo reminders, weather licensing, device/accessibility proof and any approved decision influence remain open. | R3; some work exists early |
| 8. Routine Audit/product comparison | RA-01–RA-06 are unstarted. Define a non-causal, evidence-limited audit and product comparison with exact-version facts and no unsupported score. | R3/R4 |
| 9. Barcode/OCR/import moderation | Discovery backlog contracts exist, but no capture UI, server queue, operator moderation, reviewed candidate promotion or end-to-end privacy test. Shelf lifecycle notifications and reformulation handling also remain open. | R4 |
| 10. Constrained AI explanation | AI-01–AI-07 are unstarted. Define a read-only, source-bound explanation interface, fail-closed boundary and evaluation before implementation. | R5 |
| 11. Catalogue/safety/content operations | Reviewed production catalogue remains draft; evidence governance is partial. Red-flag escalation, professional referral, adverse-reaction handling and recall pipeline are incomplete. | Cross-cutting before broad guidance |
| 12. Whole-system verification/Play | Signed Android, independent reviews, backup RPO, Play declarations, monitoring, closed testing and staged rollout remain open. | R5 / beta gate |

The older 17 September Phase 1 roadmap also has **Milestone 7: Android acceptance** and **Milestone 8: backup/operations/beta readiness**. Those are represented by workstreams 3–5 above. That roadmap has no Milestone 9. The canonical plan's items 7, 8 and 9 mean reminders/weather/calendar, Routine Audit/product comparison, and discovery/moderation respectively. Keep the two numbering systems distinct.

- [x] Create the initial [142-ID closure inventory](../../verification/current-requirement-ledger-2026-11-22.md) with recorded status, stage, owner role and next proof; it also tracks J-01–J-07 separately. Source-status discrepancies are flagged there. Current-tree verification and final per-ID dispositions remain open.
- [ ] Verify each cited implementation and test against the frozen release candidate, reconcile all source-status discrepancies, assign named owners and record a dated per-ID acceptance verdict. The first current-tree pass reconciled EV-01–EV-07 as partial mechanisms/open outcomes and confirmed RA-01–RA-06 and discovery gaps in the linked inventory; the remaining IDs and Node 24/device gates are open.
- [ ] Before labeling any stage complete, write its separate approved plan, pass its own tests and reviews, and link device/hosted evidence where required.

Current-main local gate update (22 November): [the fresh Supabase API and Edge proof](../../verification/phase2a-current-main-local-api-2026-11-22.md) replayed 86/86 migrations, passed 6/6 live Auth/PostgREST tests, and passed the full authenticated Edge/RPC HTTP harness after correcting the CLI helper's Docker bind path. Local Phase 2a behavior is verified on current main. Hosted behavior, reviewed production content and independent human acceptance remain separate gates.

## Inputs needed from the owner

The [current-main acceptance handoff](../../verification/current-main-release-acceptance-handoff-2026-11-22.md) records the local PASS evidence and the exact content, signing, device and operations inputs still missing. The live release-link check currently returns HOLD for the documented alpha signing certificate.

1. Confirm the proposed narrow Android beta scope and which goal/product/heat scenarios should be first.
2. Name independent Human A and Human B and provide authoritative product/tool source material or an owner who can obtain it.
3. Provide release-device access and identify who will execute Android/TalkBack acceptance.
4. Choose and fund the RPO solution, and arrange legal, accessibility and penetration reviewers.
5. Confirm Phase 2a **acceptance verification on current main** as the first engineering workstream. The 5 November product contract choices are already recorded and do not need to be decided again.

The canonical spec §13 also leaves release sequencing choices to the product owner: whether photos enter the first private beta; initial rule-coverage cohort; timing of stylist-summary sharing; reminders before photos; separate weather opt-in after a city is saved; and whether price/retailer facts may appear only as information or later in comparison after suitability. These remain open until explicitly recorded. The newer rebaseline's one-hour RPO/four-hour RTO gate supersedes the older September roadmap's 24-hour/eight-hour figures for this closure plan.

## Review focus

- A newer `main` migration or UI repair must remain intact during any targeted Phase 2a repair.
- An unpublished or wrong-version rule must not produce executable guidance.
- A stale Heat Coach assessment must not survive owner switch or background/resume as current guidance.
- A restore must not resurrect a deleted owner's data.
- A signed Android callback must reach the intended owner without exposing another owner's records.
