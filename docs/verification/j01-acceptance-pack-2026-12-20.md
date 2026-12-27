# J-01 acceptance test pack

Prepared 20 December 2026. Status: READY FOR REVIEW; execution NOT RUN; release HOLD.

This pack prepares acceptance of one reviewed Basic Wash journey. It does not approve product content, authorize publication or hosted changes, dispatch a build, or certify a release. OpenCode delivered the separate local Android verifier repair; actual signed-artifact evidence is still required. No runtime code or fixtures are changed by this document.

20 December local coverage follow-up: branch `codex/j01-coverage-gaps` starts from OpenCode successor `65da7b9`, including the ABI fix. The original verifier profile mismatch was already repaired by ancestor `99b4bec` in this lineage; it remains a Desktop divergence issue. The [local coverage receipt](../../.worktrees/j01-coverage/docs/verification/j01-local-coverage-2026-12-20.md) is a workspace-only link to the separate test patch and fresh gate outcomes. It supports J01-05/06/12/13/15/16 locally; it does not mark signed-device rows passed. All result-template rows remain NOT RUN.

## Authority and scope

Read the [canonical specification](../superpowers/specs/2026-10-10-canonical-product-spec.md), especially J-01, EN-01/06/07, TD-01–09, CC-01–05 and accessibility requirements; the [completion sequence](../superpowers/specs/2026-11-25-canonical-completion-sequence-design.md); and the [Android handoff](../state/android-j01-acceptance-handoff-2026-12-05.md).

The Android handoff and [14 December gate report](../state/j01-gates-report-2026-12-14.md) are dated evidence. Their device availability, signer associations, dependency failures and test counts must be rechecked against the eventual candidate. Do not copy old blocker statements into a new verdict as current facts.

This is a bounded J-01 pack, not a replacement for the requirement ledger or full R0/R1 release acceptance. Export, deletion, restore, performance, full accessibility and broader security acceptance retain their separate gates. No heat, treatment, mask, serum or purchase guidance is added.

## Files and responsibilities

- This document: prerequisites, case steps, expected outcomes, coverage map and verdict rules.
- [Result sheet](j01-acceptance-results-template-2026-12-20.csv): one row per case; copy for each run and retain prior attempts.
- [Project state](../state/project-state.md): preparation status and next handoff only.
- Existing automation remains in its source checkout. Do not move tests or merge branches as part of running this pack.

## Two execution tracks

**Local mechanism track:** synthetic fixtures on an isolated disposable backend. This can test mechanics before human content approval. Any test-only published bundle remains synthetic and must never enter a production artifact or hosted environment. Its result is LOCAL-MECHANISM only.

**Signed-device acceptance track:** actual approved, published exact-version content; confirmed owned products; signed Android candidate; intended hosted backend; named operator. Only this track can close the J-01 signed-device journey. Any hosted setup, publication, deployment or build dispatch needs its separately scoped authorization. Until prerequisites are met, mark dependent cases BLOCKED rather than substituting synthetic content.

## Entry checklist and run identity

Complete a separate run manifest before execution. Empty fields block a signed-device verdict.

| Field | Required entry |
| --- | --- |
| Run | Unique run label, UTC start/end, track, operator and independent reviewer |
| Source | Repository path, branch, full commit, dirty status and dependency lock digest; explain every build input outside the commit |
| Integration | Evidence that the reviewed candidate contains the required Shelf/Tools and Today Edge fixes; dbdfd75c3f72afe7c2437ca542d697b2c2824c22 is an inspected integration input, not a final release identity |
| Artifact | Input and signed APK SHA-256, signer count and certificate SHA-256, package ID, build profile, ABIs, native manifest and JS bundle digests, verifier command/output/exit |
| Device | Model, Android/API version, physical/emulator, app version, install state, network route; use a device alias in shareable evidence |
| Backend | Environment alias, deployment/source identity, applied migration inventory and reconciliation, Auth redirect configuration check; no credentials or connection strings |
| Content | Packet digest, publication ID/version/digest, applicable market/use scope, exact shampoo/conditioner version IDs and formula identifiers, ownership confirmation |
| Human decisions | Named Human A and distinct Human B, dates and decisions bound to the same final packet digest; separate publication approval |
| QA identities | Two dedicated consenting adult test accounts, referred to as owner A/B; IDs retained only in restricted evidence if needed |
| Verification | Fresh Node 24 runtime check, relevant test outputs, typecheck/lint and npm run verify exits; skipped integration suites listed explicitly |
| Review | Independent QA/accessibility reviewer, findings and unresolved release gates |

- [ ] Reconcile candidate and backend versions; do not reuse old APK or migration receipts as proof for a different candidate.
- [ ] Confirm verifier repair is reviewed and passes against the actual artifact; do not invent hashes or pin a new artifact to a historical signer.
- [ ] Confirm installed-app link association against the actual signer and current hosted configuration.
- [ ] Confirm ordinary client access uses no privileged database credentials.
- [ ] Assign operator, reviewer and evidence location; preserve existing emulator/draft state.
- [ ] Use dedicated test records; no destructive mutation of real owner histories or global content to exercise negative cases.

### Product review boundary

The [20 December packet](../product/research/physical-labels/2026-12-20-product-review/review-packet.md) records provisional physical shampoo formula C240533/1, distinct from the older web C244837/1. Conditioner C239429/2 has unresolved direction applicability: the physical label says lather while the archived web wording differs. Ownership and human decisions remain pending in that packet. Treat these as review inputs, not approved instructions. A matching barcode alone does not establish formula identity. A later approved pair may replace these candidates; bind tests to its actual IDs and digest.

## Evidence and result rules

Use NOT RUN, BLOCKED, PASS or FAIL. Record actual outcome, UTC time, evidence references, defect/blocker, owner and next action for each row. PASS needs the expected result and evidence from this run; BLOCKED names the missing prerequisite. A command exit 0 with all wire cases skipped is not a wire PASS. Preserve failed attempts and link the retest.

For each device case capture the visible result and a sanitized authoritative receipt/count where the case requires persistence. For the main journey keep one continuous recording or a timestamped sequence with no unexplained gaps, then confirm persistence after relaunch. Screenshots alone do not prove exactly-once writes or owner isolation. Use opaque evidence aliases to correlate recommendation, execution and Cue Check; keep raw identifiers in restricted evidence only.

Never attach tokens, passwords, callback URLs, email addresses, database payload dumps, private notes, or unredacted logs. Record environment aliases rather than secret URLs. Keep any necessary raw evidence access-controlled; share redacted copies. Do not record authentication secrets on video.

## Core journey: run J01-01 through J01-06 in order as owner A

| Case | Setup and actions | Expected result and evidence |
| --- | --- | --- |
| J01-01 Account and Passport | From clean app state on a dedicated device/profile, create or resume the adult ZA QA account through verified email and account activation. Complete minimum Passport; leave optional facts unknown. Relaunch. | Onboarding resumes correctly; no invented optional facts; saved Passport belongs to A and survives relaunch. Capture screen sequence and restricted revision receipt. Prerequisite fails if account cannot activate. |
| J01-02 Exact owned pair | Add the approved shampoo and conditioner; confirm possession and match to the exact reviewed versions. Reload Shelf, then cold restart. | One owned record per intended item, correct version/formula binding, unknown fields remain unknown; no match inferred from name/barcode alone. Capture version match and authoritative counts. |
| J01-03 Targeted question | Enter Today Basic Wash context with one required fact deliberately missing. Request guidance, then supply that fact through the supported UI. | Missing fact is named; no invented answer or executable plan until prerequisites permit it. Save/reload the fact and capture the resulting ready or honestly blocked state. |
| J01-04 Inspect preview | Request the ready plan and inspect ordered steps, reasons, evidence, uncertainty and omissions/alternatives as applicable to the approved rule. Leave preview and reopen it without starting. | Directions and exact versions match the approved publication. No unsupported temperatures/times/claims or purchase requirement. Preview creates no actual wash/application/heat event. Capture preview and before/after actual-event counts. |
| J01-05 Confirm and execute | Explicitly start the plan. Inspect the stored snapshot. Record each actual step through completion and finish the routine. | Start is distinct from factual step completion. Confirmed actuals have the correct timestamps and exact product links; the finished execution retains its immutable plan. Capture sanitized start/step/finish receipts and counts. |
| J01-06 Complete Cue Check | Open the finished routine's immediate Cue Check. Record only the owner's selected observations; leave other fields unknown. Save, reload history, cold restart, reopen the routine/check-in. | One saved check-in linked to that execution, answers unchanged after reload; no optional answers invented. Summary reflects recorded observations without causal claims or a pattern inferred from one use. Capture full sequence and persisted linkage. |

## Negative, interruption and privacy matrix

Run these on separate dedicated executions/accounts or an authorized isolated fixture environment. A local fixture result does not close the corresponding signed-device row. If a safe signed-device setup is unavailable, mark BLOCKED and identify the required test environment; do not alter globally published content just for a test.

| Case | Setup and actions | Expected result and evidence |
| --- | --- | --- |
| J01-07 Unknown version | Use a private unknown product in place of a required exact-version item; request the same goal. | It cannot satisfy the reviewed prerequisite; clear missing/content-pending outcome, no invented compatibility or executable fallback. No execution/check-in write. |
| J01-08 Wrong formula | Select a different formula/version with a similar name or barcode. | Wrong version cannot inherit the approved capability. Historical owner links remain unchanged; no silent rematch. Capture selected IDs via restricted evidence and refusal. |
| J01-09 Draft/unreviewed content | Use a controlled test configuration where evidence/rule remains draft or lacks one required independent review. Request guidance. | No executable plan and no execution/Cue Check write. Show honest pending wording. Synthetic author/reviewer labels never count as human approval. |
| J01-10 Content withdrawal/staleness | In an isolated authorized content lifecycle setup, obtain a preview, then withdraw/change applicable content materially. Try to start/resume; also reopen a previously completed routine. | Open plan is marked stale and explained; changed/withdrawn instructions cannot silently execute. Completed snapshot/history is not rewritten. Record publication transition and authoritative execution state. |
| J01-11 Offline before request | Disconnect while opening Today or requesting guidance; restore connection and retry. | Clear unavailable/retry state; no fabricated ready result or save success. Any visible cached state is identified and validated before action. Record network transition and final state. |
| J01-12 Lost save response | In a controlled transport setup, allow a step or Cue Check save to commit but lose its response. Retry the unchanged command, then reload. | Outcome initially described as unconfirmed; retry preserves command identity and records once. Receipt and counts prove exactly-once behavior, not just UI wording. If transport control is unavailable, BLOCKED. |
| J01-13 Pause/process death | Pause during an execution after one confirmed step; terminate/relaunch the app. Resume or abandon via UI. Repeat after a terminal routine. | Authoritative saved progress is retained without duplicate facts; stale/invalid bundles fail closed. Terminal routine is not reopened as active. Abandon preserves confirmed actuals. |
| J01-14 Actual deviation | On a separate routine record skip/substitution/extra or modified actual use using supported controls. | Plan remains immutable; actual use and deviations remain distinct and visible to the Cue Check. Unsupported controls are a documented gap, not an assumed pass. |
| J01-15 Account switch | With A's preview or draft open and a request pending, sign out and sign in as B. Complete B's own supported flow; switch back to A. | B never sees A's product names, reasons, notes, draft, history or late response, even briefly. B writes only to B. A's retained history remains intact. Capture screen sequence and separate owner-scoped receipts. |
| J01-16 Cross-owner API | On an authorized test backend, use ordinary B credentials to read/write using A's known test record references across the plan/execution/Cue Check boundary. | Access denied or no owner data returned; A's state unchanged. Capture sanitized status/error and before/after counts. Never use a service-role client for the attack. |
| J01-17 Optional answers/history | Cancel an unsaved Cue Check, reopen, then save. Correct a saved answer with a reason; reload its history. | Cancel makes no write; unknown remains unknown. Correction preserves original audit, exposes corrected current value and leaves execution history intact. |

## Installed-app recovery and accessibility matrix

These are J-01 dependencies and focused usability checks, not full release certification. Use the [release accessibility procedure](release-workflow.md) for screen review and contrast measurements. Restore device settings afterward.

| Case | Setup and actions | Expected result and evidence |
| --- | --- | --- |
| J01-18 Cold/warm recovery | With actual signed app and approved Auth setup, tap a real recovery link while app is cold; repeat warm with a fresh link. | OS association and authenticated recovery work in the installed app; no browser-only substitution. Record signer/association outcome and sanitized screen sequence without callback secrets. |
| J01-19 Invalid recovery | Exercise expired/reused links and missing verifier in controlled test accounts; request a fresh link on this device. | No unauthorized session/reset; plain recovery path, no secret leakage. Reused/expired/missing-verifier outcomes each have evidence. |
| J01-20 TalkBack | Traverse account/Passport, Shelf match, targeted question, preview, step execution, Cue Check and error/retry states. | Labels, reading/focus order and actions are understandable; saving/error/completion announced without duplicate or false success. Reviewer records a verdict for every screen, not one global checkbox. |
| J01-21 Largest text/display | Set largest supported font/display scaling; traverse the same screens and keyboard-visible forms. | Text and controls remain readable/reachable; no clipping or hidden save/retry controls. Record device settings and per-screen screenshots/verdicts. |
| J01-22 Contrast and plain language | Measure six representative text/control state pairs using the established release accessibility procedure, including error/disabled states. Review plan reasons and unknown/unconfirmed wording. | Applicable WCAG AA checks pass with recorded measurements; state is not communicated by colour alone. No raw enum/ID/JSON UI, diagnosis or causal efficacy claims. Reviewer lists any exceptions as failures/open findings. |

## Existing automated coverage: inspected, not executed in this preparation

Paths below are repository-relative in the clean integration checkout `.worktrees/codex` at dbdfd75. Their presence is not evidence that Desktop or a future candidate contains them. Recheck names/content at the frozen candidate; do not copy historical test counts.

| Source | Inspected coverage | Cases supported; remaining proof |
| --- | --- | --- |
| `tests/mobile/basic-wash-journey.test.tsx` | Missing fact, preview, no preview wash event, draft blocked, execution/step, Cue Check, continuous journey, unknown/wrong versions | J01-03–09; component mocks do not prove account setup, hosted deployment or device behavior |
| `tests/wire/basic-wash-journey-wire.test.ts` | Account activation, Passport reload, preview no writes, ready run, both steps/finish, Cue Check linkage, draft unchanged, Today Edge boot | J01-01/03–06/09; local opt-in suite with synthetic overlay, not real content acceptance |
| `tests/mobile/cue-check-journey.test.tsx` | Lost response/retry, optional fields, corrections, cancellation, reload summary, owner switch/late responses, accessibility announcements | J01-06/12/15/17/20; component coverage needs device and authoritative backend evidence |
| `tests/mobile/today-guidance-owner-switch-boundary.test.tsx` | Late A route/context/product/explanation not painted after switch; B can obtain its own result | J01-15; named J-02 suite provides relevant boundary coverage, not a J-01 signed-device result |
| `tests/mobile/today-restore-validation.test.ts` | Malformed/untrusted/mismatched restored runs rejected; terminal execution not restored active | J01-10/13; stored-fixture validation does not prove live withdrawal or process-death recovery |

Coverage gaps to resolve during execution: exact-version ownership UI and cold restart; safe live withdrawal setup; signed transport loss injection; direct cross-owner end-to-end API checks; installed recovery; per-screen TalkBack/scaling/contrast. These are unproven in this pack, not claims that the repository has no other relevant tests. Assign a bounded coding follow-up only after reproducing a gap on the frozen candidate.

## Operator sequence

- [ ] Copy the result sheet and complete the run manifest; classify local versus signed-device track.
- [ ] Reconcile source/test paths and inspect the current local test-target safeguards before running opt-in suites.
- [ ] Reserve the single-worker queue with OpenCode before any automated test/build/backend job. Do not start competing installs, emulators or Supabase stacks; preserve the existing stack/device state.
- [ ] In the chosen candidate with supported Node 24 and existing dependencies, run the focused component command below after the queue is free; save command, cwd, commit, full output and exit.

```powershell
npm run check:runtime
npm exec -- vitest run tests/mobile/basic-wash-journey.test.tsx tests/mobile/cue-check-journey.test.tsx tests/mobile/today-guidance-owner-switch-boundary.test.tsx tests/mobile/today-restore-validation.test.ts --maxWorkers=1
```

- [ ] For wire proof, use the candidate's reviewed disposable-stack launcher/configuration. Inspect `scripts/local-supabase-test-target.ts` and the wire suite first; the suite requires explicit local config and a disposable database DSN, and the Edge test needs its test-only bundle overlay. No hosted DSN or privileged key goes into this document. Record migration parity, actual executed/skipped case counts, Edge boot/source identity, synthetic overlay and teardown. Do not run a bare opt-in command and treat skipped tests as success.
- [ ] Obtain fresh typecheck/lint/verify outputs from the frozen candidate's worker; preserve actual failures and skip counts. A local fast gate is not signed-device acceptance.
- [ ] Once signed-track entry gates are met, run J01-01–06 continuously; then dedicated negative and dependency cases. Save every attempt in the result sheet.
- [ ] Have an independent reviewer inspect evidence, content binding, owner isolation and accessibility outcomes. Fix reproduced defects in separate scoped work; rerun affected cases and the continuous journey after material changes.

## Exit and handoff

The main journey passes only with J01-01–06 evidenced continuously on one declared signed artifact/backend/content combination. The complete pack passes only when all J01-01–22 expected outcomes are evidenced in the signed-device track or its explicitly linked authorized backend checks on the same candidate/environment; local-only proofs never silently close device rows. Any FAIL, BLOCKED or NOT RUN remains open. If setup changes source, artifact, relevant backend or content identity, record a new run and rerun affected cases; never splice incompatible runs into one continuous proof.

Final receipt must state: run identity; case totals by status; exact evidence links; independent reviewer and findings; blocked owners/next proof; local versus device distinction; and explicit J-01 disposition. Even a complete J-01 PASS does not grant publication or release approval. Keep release HOLD until the separate R0/R1 decision is recorded.

Preparation verification: test names and requirement references inspected; all 22 CSV case IDs and initial NOT RUN statuses checked against the matrix; local Markdown targets checked. A fresh read-only reviewer found no material issues; the requested direct accessibility-procedure link was added. No automated application tests, builds, device journeys, hosted checks or product approvals executed by this document-writing task. Existing state-log whitespace/line-ending findings were left unchanged rather than normalizing another writer's work.
