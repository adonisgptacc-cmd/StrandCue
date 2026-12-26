# StrandCue product completion reassessment, 20 December 2026

**Release disposition: HOLD.** StrandCue has moved from disconnected local mechanisms toward a working cosmetic hair-care journey. The complete canonical product spans six release stages and seven journeys. The first reviewed signed-device journey is still open, and later discovery, comparison, personal learning, photos and constrained explanation remain substantial implementation work.

This reassessment updates the [10 December repository audit](2026-12-10-repository-drift-audit.md), [round-two audit](2026-12-10-repository-drift-audit-round-2.md) and [142-ID inventory](2026-12-10-canonical-drift-inventory.md). The dated receipts retain their original outcomes. Product scope follows the [canonical specification](../superpowers/specs/2026-10-10-canonical-product-spec.md) and [completion sequence](../superpowers/specs/2026-11-25-canonical-completion-sequence-design.md). Human A and B reviews are in progress according to the owner.

## 1. Current source and evidence

| Surface | Current observation |
|---|---|
| Remote main | `02f7e39`, verified by live Git ref. Fourteen open PRs were listed, all Dependabot; the integrated product changes remain on local branches. |
| Desktop | `389ea7d`, dirty. Holds the recovery-target fix, public website changes, product research, acceptance documents and audit/state records. |
| Integrated Basic Wash | `.worktrees/codex`, clean detached `dbdfd75`, nine commits beyond Desktop, 65 changed files. It is 126 commits ahead of remote main and contains the verified dependency, Expo, Shelf/Tools and Edge integration work. |
| Android verifier successor | `.worktrees/android-candidate-verifier`, clean `65da7b9`, includes ABI fail-closed repair `374f9d0`. 128 commits ahead of remote main. |
| Latest J-01 coverage lane | `.worktrees/j01-coverage`, based on `65da7b9`, with three modified tracked files and five untracked test/document files at inspection. This combines the additional local test coverage and the renewed Supabase claim. Its full verification run was active at audit time. |
| Other work | 72 registered worktrees, four prunable. The original audit recorded 63. Preserve independent patches, particularly Phase 2d personal ranking and additional Routine Audit, the original Shelf/Tools and Basic Wash lanes, and the Desktop recovery/website changes. Branch ancestry and dirty patch scope matter more than worktree count. |

## 2. What changed since the first audit

| Workstream | Prior problem | Current disposition and evidence |
|---|---|---|
| Android verification tooling | Incomplete wrapper and API caused nine typecheck errors | Integrated in `99b4bec`; explicit identity required. Successor `374f9d0` strengthens ABI validation. The actual signed candidate APK has yet to be built and accepted. [Verifier handoff](../../.worktrees/android-candidate-verifier/docs/state/android-candidate-verifier-handoff-2026-12-20.md) |
| Dependency and Expo baseline | Four-tree policy HOLD and React Native mismatch | Expo 58.1.2/RN 0.88.2 aligned and scoped minimatch 11.0.12 adopted. `25b076d` passed the complete serial Node 24 gate. Today's live audit returns new findings, detailed below. |
| Shelf and Tools | Save result ambiguity, retry and device restart failures | `451e5ec` integrates draft identity, replay, cleanup and typed index-damage handling, with 301 focused tests reported passing. Before/after app screenshots and independent counts supported one synthetic product and one synthetic tool after disposable Android debug restart. Release still requires acceptance on the final signed build. |
| Basic Wash and Today Edge | Passport pattern alias and unresolved engine imports | `030795c` integrates the alias, fixture and wire tests. `dbdfd75` changes the 69 specifiers across 14 engine files. The later saved 9/9 synthetic wire log reports authenticated HTTP 200 ready and both steps plus Cue Check linked on reload. Engine and import map in the surviving stack matched the commit, and a later direct database comparison matched all 86 migration versions. The wire log's 56 count remains a discrepancy about the earlier run. [Wire test receipt context](j01-migration-reconciliation-2026-12-14.md) |
| J-01 negative and recovery coverage | Broad gap in completion, exactly-once replay, resume and cross-owner assertions | New dirty coverage patch adds or strengthens local proofs for J01-05/06/12/13/15/16. Corrected focused run 212/212. Its earlier aggregate run had 5,753 passes, 68 skips and one test failure from confusing the public execution ID with an internal row ID. The correction passed focused tests. Latest full gate still running as inspected. [Coverage receipt](../../.worktrees/j01-coverage/docs/verification/j01-local-coverage-2026-12-20.md) |
| Basic Wash content | Exact physical identity, ownership and review open | New Dec 20 photo archive, observations, manufacturer records and digest-bound packet. Provisional shampoo physical formulation C240533/1 differs from earlier web C244837/1. Conditioner C239429/2 has a physical-label versus archived-web direction applicability conflict. Owner reports A/B review underway. Final reviewed exact facts, ownership and publication remain open. [Physical review packet](../product/research/physical-labels/2026-12-20-product-review/review-packet.md) |
| Recovery target | Rehearsal could point at its own source | Desktop patch was fixed and passed a disposable PostgreSQL proof, but `dbdfd75` and its successors do not include it. Recover and integrate the Desktop patch before a candidate rehearsal. Original ownership, ACLs, full inventory and RPO/RTO remain open. [Runbook](../runbooks/backup-restore-rehearsal.md) |
| Waitlist and retention | Incomplete operational controls | Current Worker source lacks address-ownership confirmation and Worker-level rate limits. The scheduled retention worker still omits both Heat Coach and treatment-programme cleanup RPCs. Actual hosted configuration/abuse has not been inspected in this audit. |
| Governance and handoffs | Conflicting scope, corrupt state log, fragmented records | Precedence still ranks Phase 1 above canonical; root AGENTS.md is locally excluded. Desktop state log contains six BEL characters. 45 tracked files match ignore rules. The prior handoff backlog was not relisted here. |

### Fresh quality and security gates

On clean `dbdfd75`, runtime Node 24.22.3 and Expo compatibility passed. Control-plane audit exited 1 on stale Supabase claim metadata. The separate J-01 coverage tree has the December 20 substantive Supabase review patch, and its control-plane audit independently returned METADATA-PASS (exit 0). The running full verify had reached coverage when inspected. [Claim review](../../.worktrees/j01-coverage/docs/verification/supabase-functions-review-2026-12-20.md)

The fresh dependency-policy audit on `dbdfd75` exited 1 with five findings: root HOLD (3), account-deletion PASS, EAS HOLD (1), mutation HOLD (1). The J-01 worktree's manifest and lockfile are unchanged relative to this graph. A separate raw npm audit there confirms:

- Root and mutation runner contain affected Vite versions and semver ranges. Vite's current critical advisory GHSA-p4f5-76q4-ffq7 concerns explicitly network-exposed development servers and was updated 16 December. The current advisory identifies 8.3.7 as a fixed 8.3-line version. Patch and verify the actual resolved tree before using a network-exposed development server. [Vite advisory](https://github.com/advisories/GHSA-p4f5-76q4-ffq7)
- Semver GHSA-rfgr-cjwv-66j6 was published 15 December. Raw audits show affected 6.x and 7.x copies in root/EAS and 7.x in mutation. Evaluate compatible updates in their existing major lines. [Semver advisory](https://github.com/advisories/GHSA-rfgr-cjwv-66j6)
- EAS and mutation review windows also require re-review. The EAS raw audit contains 18 moderate and one low count. The mutation runner has one moderate and one critical count. Recompute review digests against the actual fixed locks and independent audit output.
- The root low-severity nested minimatch advisory remains. The earlier fingerprint minimatch exceptions remain retired. Renewing their old exceptions would not address today's findings.

The full December 12 verification receipt remains valid dated evidence for `25b076d`. A new full gate was already running in the J-01 coverage lane, so this audit did not launch a duplicate suite. Its final exit and exact input digest must be inspected before committing the coverage/claim patch or promoting that tree.

## 3. What went wrong in execution

1. **Multiple candidate identities persisted.** A fix approved or tested in Desktop or a scratch tree was repeatedly described as fixed in the product, then omitted from the integration base. The missing recovery-target patch is a concrete example. The correct current integration lineage reaches `65da7b9`, rather than the old signing handoffs or an earlier debug APK.
2. **Evidence was copied forward without its conditions.** Old verifier failures and expired minimatch exceptions continued to appear in newer handoffs after the code changed. The 56-versus-86 wire history still needs precise run-level attribution. Current database parity and local test results cannot by themselves certify hosted or signed-device acceptance.
3. **Verification was concentrated on serial local tests.** That improved runtime stability on this host and exposed genuine issues, but the final signed candidate, hosted/API contract, real recovery, accessibility and release operations have remained separate unfinished work.
4. **Human and product inputs arrived late relative to code.** The deterministic engine and local protocol persistence were built well ahead of reviewable physical product content. The physical evidence and two-person review are now progressing while integration continues.
5. **The complete product backlog lost visibility during J-01 closure.** Local tests and ABI/verifier changes improve the first useful plan. The canonical later stages still need implementation and independent acceptance.

Stop treating a branch as “the app” until the source, content, database, signer and evidence identify one candidate. Preserve worktree-specific receipts, compare before integrating divergent branches, and freeze a distinct candidate for each accepted stage.

## 4. Complete canonical product

The original crosswalk covers all 142 canonical IDs, 12 scenarios, 12 planning slices and all 25 Phase 1 cases. The living matrix still carries 32 implemented, 52 partial and 58 not-started labels from the earlier review. The candidate ledger still has 32 implemented, 55 partial and 55 not started. These are historical mechanism labels. The newer changed files materially improve ID-05, HP-01/06, SH-01/03, TL-01, EN-01/06/07, TD-01–09, CC-01–05 and selected privacy/QA evidence. They add no basis for marking an entire release stage accepted. The [new 22-case J-01 acceptance template](j01-acceptance-results-template-2026-12-20.csv) has 22 NOT RUN rows for signed-device acceptance.

| Canonical stage | Existing progress | Work required for completion |
|---|---|---|
| R0 Technical Alpha | Accounts, Passport, chemical services/zones, Shelf, Tools, manual activities, consent, export/deletion mechanisms. Shelf/Tools debug device proof obtained. | Complete verified email and installed recovery, exact-version matching/corrections, owner switch, export/deletion, backup, accessibility and full Phase 1 scenario proof. Close privacy lifecycle gaps even before expanding scope. |
| R1 Guided Founder Alpha | Deterministic Today, targeted questions, plan/execution/Cue Check; synthetic authenticated Basic Wash wire journey and local negative/replay tests. | Finish the physical exact-version two-human packet, publish through the governed process, ensure deployed Edge and app share the reviewed identity, and prove J-01 on a frozen signed candidate. Expand reviewed founder scenarios only against documented rule coverage. |
| R2 Guided Private Beta | Heat Coach, wash counts, programmes and Cue Check components, private observation summaries. | Reviewed heat/treatment rules, trusted classification and interruption/due-state evidence, returning-day device journey, eligible-only personal ranking and outcome comparisons. Reconcile the existing Phase 2d branch before creating additional ranking code. Wire both operation-receipt retention jobs. |
| R3 Visual and Context Beta | Local reminder/calendar and coarse-city weather mechanisms; limited Today Routine Audit and several domain outcomes. | Private media lifecycle and comparison/overlay, consent and storage isolation, weather freshness and provider evidence, travel and reminder delivery, actionable owner-facing audit outcomes and reviewed prerequisites/overlap. Confirm owner sequencing of photos, reminders and stylist sharing. |
| R4 Discovery Beta | Versioned product identity, curated intake/compiler, evidence/review structures. | User barcode/OCR/label/URL discovery into persisted unverified queue, moderation and reviewed promotion, reformulation alerts with stable history, exact-product comparison and broader reviewed SA catalogue. |
| R5 Public Release Candidate | Policies, website, runbooks and release toolchain. | Constrained explanations over deterministic decisions, reviewed escalation language, legal/operational and independent reviews, verified monitoring and recovery, internal/closed Play track and staged release. No commercial influence on suitability. |

### Seven canonical journeys

| Journey | Current assessment | Completion proof |
|---|---|---|
| J-01 first useful plan | Strong local synthetic mechanism, content review underway, signed device not run | One verified signed candidate with approved owned exact versions from account/Passport/Shelf through Today, both steps, completed Cue Check and reload. Complete all applicable acceptance-pack rows. |
| J-02 returning day | Partial | Eligible reviewed returning-day route, actual skip/substitution/deviation, context loss and later observation on device. |
| J-03 treatment programme | Partial, older local concurrency receipts | Exact reviewed treatment, trusted wash/heat classification and correct due count through interruption, correction and restart. Inspect the stranded J-03 wire repair before reimplementing. |
| J-04 learn what works | Partial | Owner summaries plus approved safety-constrained ranking, personal comparison/experiment and private progress photos. Verify prior outcome influence cannot admit an ineligible route. |
| J-05 audit the shelf | Partial mechanism | Reviewed owner-facing overlap/order/expiry/prerequisite/no-purchase results and explanation. Inspect remaining Phase 2d outcomes by behavior. |
| J-06 product check | Partial identity/intake | Complete unverified capture and moderation journey, exact candidate matching, reviewed comparison and reformulation handling. |
| J-07 privacy lifecycle | Partial mechanism | Signed-device and real API ownership, complete export/deletion including drafts/media as supported, retention scheduling and verified restore. |

## 5. Completion work in dependency order

### While Human A/B review is underway

1. **Unblock the current baseline.** Keep the active J-01 coverage verification run single-worker and inspect its exit. Preserve and review its eight dirty/untracked paths. Repair current Vite/semver dependency findings on that lineage. Refresh EAS and mutation reviews using current evidence, not date changes alone. Rerun the complete serial gate on the resulting tree. Record the exact commits and retain any failure.
2. **Integrate the safety fixes that are independent of content.** Carry the Desktop recovery-target changes and disposable proof onto the integration lineage. Fix the missing Heat Coach and treatment-programme retention calls with worker tests proving the expected arguments and failure behavior, and expiry tests using synthetic receipts. Address export materialization/size limits, privacy lifecycle inventories and owner/version integrity in separate bounded slices.
3. **Repair the public waitlist and governance.** Add address ownership confirmation and rate/abuse protections to the waitlist on a local Worker test environment. Obtain explicit authorization before publishing the changes. Align precedence, Phase 1 exclusions, instruction entry points, evidence dates and Maestro Today-first assertion with current authority. Repair state-log corruption from known source evidence, reconcile handoffs individually, and keep audit records in the prescribed governance location with scope approval.
4. **Finish local J-01 failure and recovery coverage.** Validate controlled transport response loss at the actual mobile API boundary, rather than relying only on identical-operation SQL replay. Cover resume/relaunch, stale rule withdrawal and owner switching with realistic response ordering. Do not use globally shared hosted content for fault injection. Update the local coverage receipt and leave signed rows unchanged until device evidence exists.

### Once Human A/B finish

5. Reconcile the physical formula IDs and direction conflict, confirm owner possession and bind each independent decision to the final packet digest. Compile and validate approved exact-version evidence, capability mappings and executable Basic Wash rule. Publication is a distinct operation requiring approval. Record the resulting bundle digest and intended backend.
6. Freeze a single named integration candidate with the verified content and all prerequisite fixes, run release preflight, produce and verify a signed Android artifact, reconcile its signer with the configured HTTPS association, and test the 22 J-01 cases on the intended backend. Use the prepared acceptance pack, record separate negative and recovery attempts, and preserve opaque IDs for the continuous positive journey. The selected APK must descend from the verified integration lineage.
7. Complete the rest of R0/R1 acceptance, then implement R2, R3, R4 and R5 in the order of their dependencies. Each stage includes the product, source, reviewed-content and end-to-end evidence required above. Approve owner scope decisions before starting dependent work. Avoid attempting all features in one branch.

### Definition of completed app

Use the canonical specification as the coverage denominator. Reconcile every canonical ID and scenario with current evidence, complete all seven journeys at their approved release stages, and satisfy Phase 1 P1-AC-01–25. Record review/publication separately from runtime mechanism and device proof. Complete operation and release acceptance using current signed artifacts, verified ownership, retention, backup restore, accessibility, legal, security, performance, recovery and Play evidence. Product changes require local verification, named ownership and review before integration. Promote the stage only in an explicit release decision against the current candidate.

This is a source/evidence reassessment. It includes current local checks and live Git/dependency evidence, not new hosted application acceptance or a fresh signed device run. The human review outcome and the active full verification run were pending at the time of inspection.
