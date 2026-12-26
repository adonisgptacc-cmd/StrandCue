# Item 8: Routine Audit and product comparison implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement deterministic Routine Audit (RA-01..RA-06) and person/goal/version/market-specific product comparison using only owned products, existing rule DSL, and synthetic fixtures — no reviewed product facts or catalogue lookup required for the first coding slice.

**Architecture:** Pure domain module `packages/domain/src/routine-audit/` consuming `PreparedGuidanceInput` + `ReviewedGuidanceBundle` from the guidance pipeline, reusing existing rule DSL and `RecommendationAudit` types, producing audit outcomes with traceability to exact facts/rules. First slice is fail-closed when exact reviewed product facts/rules are missing; synthetic fixtures prove mechanics only.

**Tech Stack:** TypeScript, Zod, Vitest. No new dependencies.

**Spec:** Canonical product specification §7.11 (RA-01..RA-06), Planning decomposition item 8 (line 390).

## Global constraints

- **Fail-closed:** When exact reviewed product facts or rules are missing for a product, the audit outcome is `insufficient_verified_information` — never guess, never infer from ingredients/marketing.
- **Synthetic fixtures only:** Test fixtures may prove audit mechanics but cannot supply real product advice.
- **No catalogue lookup:** First slice evaluates only products already on the user's Shelf with owner-recorded facts.
- **No product-content decisions:** No reviewed safety-escalation wording, no Human A/B approvals, no published rule content required.
- **Preserve all release HOLDs:** Garnier review, R2/R3 release acceptance, beta — all remain HOLD.
- **No push, deploy, publish, merge, or hosted mutation.**

## Review focus

- Audit outcomes map exactly to RA-01 enum: `keep`, `use_less_often`, `change_order`, `functional_duplicate`, `unsupported_combination`, `missing_prerequisite`, `missing_category`, `no_purchase_needed`, `insufficient_verified_information`.
- Every outcome carries traceability to exact facts/rules (RA-02).
- Comparison is person-, goal-, version-, market-specific (RA-03) — uses `PreparedGuidanceInput` + `ReviewedGuidanceBundle` context.
- Comparison distinguishes verified directions, evidence, formulation inference, community outcomes, personal outcomes, price, availability (RA-04) — via existing engine types.
- No universal product score or unsupported precise fit percentage (RA-05).
- Owned option explicitly preferred when equally feasible (RA-06).

---

### Task 1: Define Routine Audit domain contracts ✅ COMPLETE

**Files:**
- Created: `packages/domain/src/routine-audit/types.ts`
- Created: `packages/domain/src/routine-audit/types.test.ts`
- Modified: `packages/domain/src/index.ts` (export)

**Interfaces:**
- `RoutineAuditOutcome` Zod schema: discriminated union of the 9 outcome kinds with payloads.
- `RoutineAuditInput` Zod schema: `PreparedGuidanceInput` + `ReviewedGuidanceBundle` (exact schema).
- `RoutineAuditResult` Zod schema: array of `RoutineAuditOutcome` plus summary (counts per outcome kind, `no_purchase_needed` boolean).
- `validateOutcomeProvenance()` — contextual validation boundary checking each outcome against published bundle, exact owned version, specific rule/fact/evidence IDs.
- `validateAndDowngradeOutcomes()` / `validateAuditResult()` — fail-closed public API returning only validated outcomes or downgraded to `insufficient_verified_information`.
- `validateAndDowngradeOutcomes()` / `validateAuditResult()` — fail-closed public API returning only validated outcomes or downgraded to `insufficient_verified_information`.
- Nine canonical outcome kinds with exact provenance requirements (RA-02).
- Market-sensitive outcomes (`no_purchase_needed`, `functional_duplicate`) blocked without trusted `marketData`.

**Acceptance:** ✅ 90 tests pass, typecheck passes, 100% module coverage.

---

### Task 2: Implement narrow evaluator slice — `insufficient_verified_information` only ✅ COMPLETE

**Scope:** First executable slice emits ONLY `insufficient_verified_information` outcomes.
Identifies missing/unverified inputs and emits neutral, identifier-free owner copy.
Nine canonical outcome kinds remain in contracts for later slices; actionable outcomes NOT emitted yet.

**Files:**
- Created: `packages/domain/src/routine-audit/evaluate.ts`
- Created: `packages/domain/src/routine-audit/evaluate.test.ts`
- Created: `packages/domain/src/routine-audit/copy.ts` (neutral owner-facing copy)

**Interfaces:**
- `evaluateInsufficientVerified(input: RoutineAuditInput): InsufficientVerifiedResult` — pure function, no side effects, deterministic.
- Returns neutral owner copy: category-level gaps, no product names, no rule IDs, no validator strings.
- Internal diagnostics (rule IDs, evidence IDs, product versions) separated from user-facing text.
- Never copies unverified product names, rule IDs, or validator error strings into owner copy.

**Behavior:**
1. For each product/tool in `prepared`: check reviewed bundle binding by versionId + kind (product/tool), capability status, capability evidence.
2. For each capability required by an APPLIED rule (rule applicability evaluated via existing `evaluateRules` machinery): verify an exact-bound owned product holds it in BOTH its prepared `verifiedCapabilities` AND the published binding's `verifiedCapabilities`, with published capability + evidence. Requirements are deduplicated by capability so multiple rules requiring the same capability produce one diagnostic carrying all relevant rule IDs. `notApplicable` rules are skipped. A published `require_capability` rule whose condition is `unknown` (facts absent from the constructed context) emits a `RULE_CONDITION_UNKNOWN` diagnostic so the zero-gap message cannot appear — fail-closed.
3. For each product: check manual/null version, missing capability entry, withdrawn capability.
4. For each rule referenced by a published capability (rule IDs are derived from rules already in the bundle, so existence is guaranteed — a `RULE_MISSING` branch exists defensively but is unreachable): check rule status and evidence IDs against the exact published bundle. (Rule version match is NOT checked in this slice.)
5. Market data: a blanket internal-only diagnostic is emitted when `marketData` is absent. No market- or version-specific comparison is performed in this slice — actionable market-sensitive outcomes remain deferred.
6. For heating tools (binding capabilities include `heated_air`, `direct_contact`, `hooded_heat`, `steam`): require heatMethods and temperature settings.
7. Emit neutral copy per gap category: "Missing verified capability", "Product version cannot be verified", "Reviewed content is not yet published", "No owned product satisfies a required capability".
8. Zero-gap path: returns empty outcomes + "No verification gaps identified" — does NOT claim full verification, only that no gaps were found in the checked categories.
9. No actionable advice (`keep`, `use_less_often`, etc.) — those require separate reviewed tests per outcome kind.

**Internal diagnostics (NOT shown to owner):**
- Rule IDs, evidence IDs, product versions, bundle status, capability statuses
- Used only for validation and audit trail

**Tests required (synthetic fixtures only):**
- Null bundle → "No reviewed content is available"
- Draft bundle → "Reviewed content is not yet published"
- Withdrawn bundle → "Reviewed content has been withdrawn"
- Owner switch NOT inferred from ownerItemId mismatch (boundary with trusted owner-scoped input)
- Manual product (identity=manual) → "Product version cannot be verified"
- Tool vs product identity → correct classification in gaps
- Missing evidence (capability without evidenceIds) → "Missing evidence for capability"
- Rule missing/withdrawn → diagnostic emitted
- Missing marketData → internal-only diagnostic (no market/version-specific comparison in this slice)
- Heating tool with missing heatMethods → "Tool heat method unverified"
- Non-heating tool without heat settings → no diagnostic (correctly skipped)
- Arbitrary valid ownerItemId matching bundle capability versionId → no diagnostic
- Owned product lacking rule-required capability (in both prepared and published binding) → CAPABILITY_NOT_SATISFIED with rule IDs
- Inapplicable rule requiring a capability → no CAPABILITY_NOT_SATISFIED or RULE_CONDITION_UNKNOWN diagnostic
- Multiple rules requiring same capability → exactly one CAPABILITY_NOT_SATISFIED diagnostic with all rule IDs
- Published `require_capability` rule with unknown condition → RULE_CONDITION_UNKNOWN diagnostic; no false "No verification gaps identified"
- Evaluator outcomes accepted by `validateAuditResult` without downgrade

**Actionable outcome gating (per RA-01..RA-06):**
| Outcome | Required reviewed test before enabling |
|---|---|
| `keep` | `require_capability` effect + exact owned version + published capability + evidence |
| `use_less_often` | `frequency` effect + exact owned version + published capability + evidence |
| `change_order` | `order_before`/`order_after` effect + exact owned version + published capability + evidence |
| `functional_duplicate` | Duplicate capability + exact owned versions + published capabilities + evidence + marketData |
| `unsupported_combination` | `exclude_capability` effect + exact owned versions + published capabilities + evidence |
| `missing_prerequisite` | `require_capability` on companion + exact owned version + published capability + evidence |
| `missing_category` | `require_capability` on category + no covering product + evidence |
| `no_purchase_needed` | All required capabilities satisfied + marketData |
| `insufficient_verified_information` | (This slice — emits when any above missing) |

Each actionable outcome added only after its specific rule effect, exact owned version, and evidence binding has an independent reviewed test.

- [x] **Step 1: Write failing evaluator tests** for `insufficient_verified_information` slice. Assert neutral copy, no identifiers in output, internal diagnostics present but separated.
- [x] **Step 2: Run focused tests and confirm failure.** Expected: FAIL because evaluator doesn't exist.
- [x] **Step 3: Implement `evaluateInsufficientVerified`** in `packages/domain/src/routine-audit/evaluate.ts`. Pure TypeScript, no I/O, deterministic. Separate `internalDiagnostics` from `ownerCopy`.
- [x] **Step 4: Implement neutral copy** in `packages/domain/src/routine-audit/copy.ts`. Category-level messages, no product names/rule IDs.
- [x] **Step 5: Run focused tests.** Expected: PASS.
- [x] **Step 6: Independent review** of narrow slice (contracts + evaluator + copy + tests). — Three review rounds; blocking issues (missing owned-capability check, duplicate/inapplicable-rule gaps, unknown-condition false zero-gap) fixed. Narrow evaluator approved for stated scope.
- [x] **Step 7: Commit.** `feat: add routine audit insufficient_verified_information evaluator` — scoped Task 2 files only; no push/deploy/publish.

---

### Task 3: Integrate with guidance pipeline (advisory output) ✅ COMPLETE — advisory only

**Files:**
- Modified: `apps/mobile/src/guidance/today-guidance-core.ts`
- Created: `apps/mobile/src/guidance/today-guidance-audit.ts`
- Created: `tests/mobile/today-guidance-audit.test.ts`

**Boundary:** `generateTodayGuidanceFromDependencies` computes the advisory immediately after `prepareGuidance` returns, where both the trusted `preparation.prepared` and the already validated `ReviewedGuidanceBundle` are in scope. No other boundary holds both; the bundle is never re-validated or bypassed, and no owner data is reconstructed from display names.

**Interfaces:**
- `GuidanceAuditAdvisory`: `outcomeKinds` fixed to `insufficient_verified_information`, neutral `ownerCopy`, and `gapCount` derived from the owner copy (never from diagnostics).
- `GuidanceAdvisory`: optional `audit` on `ready`, `needs_input`, `rule_conflict` and `unsupported` — the four decisions built from a trusted ready preparation. `needs_setup`, `content_pending` and `source_error` carry no audit.
- `buildGuidanceAuditAdvisory(prepared, bundle)`: uses the committed `toRoutineAuditInput` adapter to bridge the interface/schema shapes; only the neutral copy crosses out, so `internalDiagnostics`, formal outcomes, owner item ids, version ids, rule ids and evidence ids never reach the UI or logs.

**Behavior:** The audit is advisory only: it changes no protocol decision, ready/start eligibility, receipt, fingerprint, persistence or existing fail-closed path. Aborts still throw; failed source reads still return `source_error`; unpublished bundles still return `content_pending`; `isClientPersistableGuidanceResult` is untouched. The advisory builder is best-effort: on an ordinary failure the already generated decision is returned unchanged and the advisory is omitted entirely, with no error text or diagnostic surfaced; an abort still propagates. Each result is computed fresh from that request's own preparation and bundle, so one owner's audit cannot appear in another's. No Today card is added (Task 4).

**Verification evidence (synthetic fixtures only):**
- [x] Focused audit suite: 11/11 pass (including a failure-injected advisory build that keeps the protocol result and omits the advisory, plus abort rethrow). Full mobile suite: 123 files / 1919 tests pass.
- [x] Typecheck: domain `tsc --noEmit` exit 0, mobile `tsc --noEmit` exit 0 (invoked directly; the worktree's `node_modules/.bin` lacks Windows shims).
- [x] Full Node 24.22.2 coverage run with the original configuration and `--configLoader=runner`: 280 files passed / 9 skipped, 5416 tests passed / 59 skipped; exit 1 **only** from four pre-existing per-file coverage floors in untouched files (`guidance/schemas.ts` lines 78.35%, statements 79.31%; `current-condition.ts` lines 78.72%, statements 78.94%). Not a pass; not caused by this slice. One intermediate run hit six 30-second PGlite `beforeAll` timeouts in `tests/database/`; those six files pass 6/6 files and 89/89 tests when rerun alone, and the final full run above was clean apart from the coverage floors.
- [x] `git diff --check`: exit 0.
- [x] Direct gates: `check:runtime` NODE-RUNTIME-PASS v24.22.2; `audit:control-plane` 0; `audit:dependencies` 0; `export:web` 0 via the direct Expo CLI.
- [ ] Lint blocked: pre-existing ESLint native binding failure (`unrs-resolver`, rule `import/namespace`), exit 2.
- [ ] `npm run verify`: exit 1 at typecheck because this worktree's `node_modules/.bin` has no Windows shims (`tsc`, `vitest`, `expo`); underlying gates were run directly above. `check:expo` also exits 1 on pre-existing Expo SDK version drift.
- [x] Independent correctness review: **APPROVED**. One Important test-coverage finding (four trusted-ready statuses and the `needs_setup` exclusion) was resolved with three added tests; no remaining blocker. Minor notes: narrow category union still widened to `string[]` at the advisory boundary (compile-time only); deep evaluator import documented as deliberate.
- [x] All release HOLDs preserved (Garnier review, R2/R3 release, beta); no push, deploy, publication or hosted mutation.

### Task 4: Mobile audit display (Today verification-gap card) ✅ COMPLETE — advisory only

**Files:**
- Created: `apps/mobile/src/TodayVerificationCard.tsx`
- Modified: `apps/mobile/src/TodayGuidance.tsx`
- Modified: `apps/mobile/src/guidance/today-guidance-server-api.ts`
- Modified: `apps/mobile/src/guidance/guidance-copy.ts`
- Created: `tests/mobile/today-verification-card.test.tsx`
- Modified: `tests/mobile/today-guidance.test.tsx`, `tests/mobile/today-guidance-server-api.test.ts`, `tests/mobile/today-guidance-audit.test.ts`

**Boundary:** The server client schema now allowlists the advisory to the neutral `ownerCopy` and `gapCount`. `outcomeKinds` is accepted only for transport compatibility with the core result and is dropped before the client object; any other field (diagnostics, formal outcomes, identifiers) refuses the response. The card receives only `TodayAdvisory` and shows no other audit data.

**Behavior:** The card renders only for one of the four decision statuses, only while the phase is `result`, and only when that result carries an advisory. `needs_setup`, `content_pending`, `source_error`, an absent advisory and a retry keep it hidden. It follows the controller's existing `live()`/`ownerToken`/epoch guards and owner reset, so a failed source read, owner switch, sign-out or stale response cannot show an earlier owner's audit. Zero gaps use cautious wording that explicitly does not confirm the whole routine or product set. Nothing here changes a decision, Start eligibility, receipt, fingerprint, persistence or `isClientPersistableGuidanceResult`.

**Accessibility:** one labelled `accessibilityRole="header"`; every copy line carries a matching `accessibilityLabel`; existing theme heading (20 px) and body (15 px) styles, with no fixed height, `numberOfLines` truncation or `allowFontScaling={false}`. Copy passes the existing banned-word scan (no purchase pressure or outcome promise).

**Verification evidence (synthetic fixtures only):**
- [x] TDD: failure first — component/screenshot-free render, strict boundary and controller tests all failed before implementation and pass after.
- [x] Focused suites: 4 files / 75 tests pass; full `tests/mobile`: 124 files / 1932 tests pass.
- [x] Typecheck: root and mobile `tsc --noEmit` exit 0; `git diff --check` exit 0.
- [x] Full Node 24.22.2 coverage run with the original configuration and `--configLoader=runner`: 281 files passed / 9 skipped, 5431 tests passed / 59 skipped; exit 1 **only** from the same four pre-existing per-file coverage floors in untouched files (`guidance/schemas.ts`, `current-condition.ts`). Not a pass; not caused by this slice.
- [x] Direct gates: `check:runtime` NODE-RUNTIME-PASS v24.22.2; `audit:control-plane` 0; `audit:dependencies` 0; `export:web` 0 via the direct Expo CLI.
- [ ] Lint blocked: pre-existing ESLint native binding failure (`unrs-resolver`, rule `import/namespace`), exit 2.
- [ ] `npm run verify`: exit 1 at typecheck because this worktree's `node_modules/.bin` has no Windows shims; gates above were run directly. `check:expo` exits 1 on pre-existing Expo SDK version drift.
- [x] Independent correctness and accessibility review: **APPROVED**, no Critical/Important/Minor findings. Confirmed no card existed at `293bab7` and no hosted or product-content action occurred.
- [x] All release HOLDs preserved (Garnier review, R2/R3 release, beta); no push, deploy, publication or hosted mutation.

### Task 5: Verify, document, and review — COMPLETE (verification only; no release gate closed)

**Verification evidence (2026-11-29, portable Node v24.22.2):** full receipt at `docs/verification/routine-audit-task5-closeout-2026-11-29.md`.

- [x] Requirement-by-requirement evidence table for RA-01–RA-06 distinguishes implemented contract, working local behavior, synthetic test proof and release acceptance. The eight actionable outcomes and RA-03/RA-04/RA-06 comparison remain **Not started**; RA-01–RA-06 are **not** collectively complete.
- [x] Focused Routine Audit, guidance, server-boundary and Today UI suites: 6 files / 206 tests pass (exit 0). Added a same-mounted owner-switch card test and proved it fails (`exit 1`) when `owner_changed` is temporarily mutated to keep the prior result; original restored. Added a strict `gapCount`/`items.length` client refinement with a TDD RED/GREEN pair.
- [x] Typecheck root and mobile exit 0; lint exit 0 after repairing the local ESLint native binding and removing the duplicate export plus unused-import/array-type warnings introduced by Tasks 1–2; `git diff --check` exit 0.
- [x] Full coverage with the original thresholds and `--configLoader=runner`: 281 files passed / 9 skipped, 5433 tests passed / 59 skipped, exit 0. Per-file floors did **not** reproduce; no threshold was lowered.
- [x] Independent correctness, security/privacy and accessibility reviews: all three **APPROVED** for the advisory-only scope, no Critical or Important findings. Minor items left open are device/TalkBack evidence and non-blocking hardening; see the closeout receipt.
- [x] Direct gates under Node 24: `check:runtime` PASS, `audit:control-plane` 0, `check:expo` 0, `audit:dependencies` 0, `export:web` 0. Expo SDK drift did not reproduce; no policy date was refreshed.
- [x] `npm run verify` with the original configuration initially exited 1 at `test:coverage` with a Vite/rolldown `sourcemapPathTransform` error. Root cause: this checkout's `node_modules` lacked the Windows `@rolldown/binding-win32-x64-msvc@1.2.16` optional native binding (and the `.cmd` shims / ESLint binding repaired earlier); the fallback binding marshalled the callback result as an object. After restoring the cached Windows binding into `node_modules`, `npm run verify` exits **0** with the unmodified config and no flag. Environment-only repair; lockfile already declares the binding; no config/threshold/policy/lockfile change.
- [x] Trust-boundary walk complete; advisory cannot change decisions, Start eligibility, receipts, fingerprints, persistence or fail-closed behavior, and diagnostics/identifiers cannot reach the card.
- [x] Local tooling defects repaired environment-only: Windows native resolver binding extracted from npm cache; local `.cmd` shims created for `tsc`/`vitest`/`eslint`/`expo`. No lockfile or tracked source change from these repairs.
- [ ] Device/emulator and TalkBack/VoiceOver evidence: **NOT RUN**.
- [ ] Garnier review, R2/R3 acceptance and beta remain **HOLD**; no push, merge, deploy, hosted mutation, product-content review or publication.

---

### Task 6: First actionable outcome `keep` — COMPLETE for the domain-only mechanism proof

**Scope:** pure domain `keep` emission only. No Today card, server response, persistence or UI exposure. The existing `insufficient_verified_information` behavior is unchanged. Local synthetic-fixture proof, not published product advice.

- [x] Contract repair: `AuditProvenanceSchema` carries `evidenceIds`; `KeepOutcome` also carries `capability` and `goalId` (schema-optional, validator-enforced). `validateOutcomeProvenance` substantiates the whole claim: published bundle, rule matched by `ruleId` + `ruleVersionId` with a matching `require_capability` effect, goal relevance via the shared helper, exact reviewed product verifying the capability, exact product-kind published binding with evidence, and evidence restricted to that rule/binding. A `safeParse` boundary rejects ill-typed contracts (`goal-relevance.ts`, `types.ts`).
- [x] Evaluator: `evaluateKeep` gates on an applied published goal-specific `require_capability` rule, rule evidence, exact version, published binding with evidence, and capability agreement in prepared and published data; it forces the trusted prepared goal into rule evaluation so a passport `goal` fact cannot shadow it. `not(goal=current)` is not goal-relevant. `evaluateRoutineAudit` composes with the unchanged gap evaluator and passes every outcome through `validateAuditResult`.
- [x] TDD: 28 `keep` tests (20 initial RED→GREEN plus 7 review-finding negatives plus 1 goal-relevance branch test). Legacy contract/evaluator suites 129/129 pass. Focused guidance + owner-boundary suites 10 files / 243 tests pass (includes the goal-context alignment suite). Typechecks, lint and `git diff --check` exit 0.
- [x] Independent correctness and security/privacy reviews found no Critical defects; both Important findings in each review were resolved and confirmed by follow-up review. Remaining minor: the validator does not re-run `evaluateRules` applicability (defense-in-depth while `keep` is unwired). The recorded gap/keep goal-context divergence under a conflicting passport goal was subsequently fixed: both evaluators now build their rule context from the same trusted prepared goal (`applicability-alignment.test.ts`).
- [x] Original-config `npm run verify` under Node 24 on the final tree (including the goal-context alignment fix): code gates **exit 0** (typecheck, lint, `git diff --check`, control-plane METADATA-PASS, export:web, check:expo); coverage completed **5521 tests passed / 59 skipped**, statements 91.16% / branches 84.97% / functions 92.03% / lines 94.03%; `audit:dependencies` **exit 0** DEPENDENCY-POLICY-PASS (0 critical / 0 high / 3 moderate / 1 reviewed). The combined aggregate run is subject to the harness 600s limit and previously signalled exit 143 during `test:coverage`; coverage and dependencies were completed separately with the exits above. This run reused the environment-only repair described at lines 194–196 (cached Windows `@rolldown/binding-win32-x64-msvc` binding restored into `node_modules`; no config/threshold/policy/lockfile change). Full evidence at `docs/verification/routine-audit-keep-domain-2026-11-29.md`.
- [x] `missing_category` domain-only mechanism proof added (`1f048c5`): focused Routine Audit + owner-boundary suites **exit 0**, 14 files / 336 tests passed; root/mobile typechecks exit 0; lint exit 0; `git diff --check` clean. No Today card, Edge response, persistence or owner-facing copy. `audit:dependencies` **exit 0** DEPENDENCY-POLICY-PASS.
- [ ] Actionable outcomes other than `keep`, `use_less_often`, `missing_category`, product comparison, device/screen-reader evidence and public acceptance remain open: `change_order`, `functional_duplicate`, `unsupported_combination`, `missing_prerequisite`, `no_purchase_needed` — five remain. Garnier, R2/R3 and beta remain **HOLD**; no push, merge, deploy, hosted mutation, product-content review or publication.

---

## Follow-on work (not in first slice)

| Requirement | Next slice |
|---|---|
| Actionable outcome: `keep` | Domain-only proof complete (Task 6). Still requires reviewed product content and a separate UI/server slice before any owner can see it; no publication or product-content decision is implied |
| Actionable outcome: `use_less_often` | **Domain-only emission complete.** Trusted usage input, rule-side window + pure comparison, and a structured `use_less_often` outcome are implemented and fail closed on advisory rules, conflicts, unknown conditions and missing evidence; see `docs/verification/routine-audit-use-less-often-domain-2026-11-29.md`. UI/Edge/presentation and owner-facing frequency advice remain separate reviewed slices; do not expose yet. |
| Actionable outcome: `change_order` | **Blocked on a trusted current-order contract.** No trusted record carries the owner's actual current product order, and published `order_before`/`order_after` rules name capabilities rather than exact owned products or versions. A rule alone cannot prove this owner's order needs changing, so nothing is emitted. See `docs/verification/routine-audit-change-order-contract-analysis-2026-11-30.md`. Still requires a reviewed test: `order_before`/`order_after` + exact version + published capability + evidence, once that contract exists. |
| Actionable outcome: `functional_duplicate` | Requires reviewed test: duplicate capability + exact versions + published capabilities + evidence + marketData |
| Actionable outcome: `unsupported_combination` | Requires reviewed test: `exclude_capability` + exact versions + published capabilities + evidence |
| Actionable outcome: `missing_prerequisite` | **Blocked on a missing dependency contract.** The published rule DSL cannot prove a prerequisite for a specific exact owned product: every capability effect and condition carries only `capability: string`, with no `ownerItemId`/`versionId` tying a requirement to an exact owned product. Nothing is emitted. See `docs/verification/routine-audit-missing-prerequisite-contract-analysis-2026-11-30.md`. Still requires a reviewed test once a product-scoped dependency contract exists. |
| Actionable outcome: `missing_category` | Requires reviewed test: `require_capability` on category + no covering product + evidence |
| Actionable outcome: `no_purchase_needed` | Requires reviewed test: all required capabilities satisfied + marketData |
| RA-03/RA-04: Catalogue comparison | Requires catalogue lookup, reviewed product facts, price/availability data — separate plan after SH-07, CO-05, EV-05 resolved |
| RA-05: Universal product score rejection | Already satisfied by design (no scores anywhere) |
| RA-06: Owned preference in comparison | Requires catalogue comparison infrastructure |
| Product comparison UI | Requires catalogue integration, SH-09 barcode/OCR, SH-10 moderation |

---

## Synthetic fixture requirements (for all tests)

- Minimal `PreparedGuidanceInput` + `ReviewedGuidanceBundle` with:
  - Passport: pattern `curly`, diameter `medium`, density `high`, goal `frizz_control`
  - Shelf: 2-3 owned products (mix of `exact`/`manual`, some with `reviewed` capabilities, some without)
  - Tools: 1-2 owned tools (some with `heatMethods`, some without)
  - Current condition: zone-specific concerns
  - Time available: 30 minutes
  - Bundle: mix of `published`/`draft`/`withdrawn`/`null`, with capabilities (some with evidence, some without), rules (some with matching versions, some not)
- Rule IDs: synthetic (`rule_audit_001`, etc.) — no reviewed rule content
- Expected outcomes: deterministic based on fixture, documented in test file

---

## Acceptance criteria (first slice — `insufficient_verified_information` only)

- [x] Domain contracts cover all 9 RA-01 outcomes with traceability (Task 1 ✅)
- [x] Narrow evaluator emits ONLY `insufficient_verified_information` with neutral copy
- [x] Internal diagnostics separated from owner copy; no product names/rule IDs/validator strings in owner copy
- [x] Owned-capability check: exact-bound product lacking rule-required capability emits CAPABILITY_NOT_SATISFIED with rule IDs; inapplicable rules skipped; duplicate requirements deduplicated; unknown-condition published require_capability rules emit RULE_CONDITION_UNKNOWN (fail-closed)
- [x] All 39 evaluator tests pass with synthetic fixtures only (null/draft/withdrawn bundles, owner switch NOT inferred, manual products, tool vs product, missing evidence, non-heating tool correctly skipped, arbitrary valid ownerItemId accepted, owned capability vs rule requirement checked, unknown rule condition fail-closed)
- [x] Typecheck passes (tsc --noEmit)
- [x] Full coverage run complete under Node 24 with `--configLoader=runner`: 5406 tests pass, 59 skipped; routine-audit/evaluate.ts at 94.89% statements / 95.65% lines. Overall exit 1 due to two PRE-EXISTING per-file floors below 80% in untouched files (guidance/schemas.ts 78.35% lines, current-condition.ts 78.72% lines) — not caused by this slice.
- [ ] Lint blocked: pre-existing ESLint native binding failure
- [x] Capability matrix: `insufficient_verified_information` → Partial; others → Not started
- [x] No reviewed product facts, no catalogue lookup, no product-content decisions
- [x] All release HOLDs preserved (Garnier review, R2/R3 release, beta)
- [x] Independent review: three rounds; blocking issues fixed; narrow evaluator approved for its stated scope
- [x] Commit: scoped Task 2 files committed; no push/deploy/publish; Garnier and release HOLDs preserved