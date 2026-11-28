# Item 8: Routine Audit and product comparison implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement deterministic Routine Audit (RA-01..RA-06) and person/goal/version/market-specific product comparison using only owned products, existing rule DSL, and synthetic fixtures — no reviewed product facts or catalogue lookup required for the first coding slice.

**Architecture:** Pure domain module `packages/domain/src/routine-audit/` consuming `PreparedGuidanceInput` from the guidance pipeline, reusing existing rule DSL and `RecommendationAudit` types, producing audit outcomes with traceability to exact facts/rules. First slice is fail-closed when exact reviewed product facts/rules are missing; synthetic fixtures prove mechanics only.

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
- Comparison is person-, goal-, version-, market-specific (RA-03) — uses `PreparedGuidanceInput` context.
- Comparison distinguishes verified directions, evidence, formulation inference, community outcomes, personal outcomes, price, availability (RA-04) — via existing engine types.
- No universal product score or unsupported precise fit percentage (RA-05).
- Owned option explicitly preferred when equally feasible (RA-06).

---

### Task 1: Define Routine Audit domain contracts

**Files:**
- Create: `packages/domain/src/routine-audit/types.ts`
- Create: `packages/domain/src/routine-audit/types.test.ts`
- Modify: `packages/domain/src/index.ts` (export)

**Interfaces:**
- `RoutineAuditOutcome` Zod schema: discriminated union of the 9 outcome kinds with payloads.
- `RoutineAuditInput` Zod schema: subset of `PreparedGuidanceInput` needed for audit (Passport baseline, available Shelf products with owner facts, available Tools, goal, time available, current condition snapshot).
- `RoutineAuditResult` Zod schema: array of `RoutineAuditOutcome` plus summary (counts per outcome kind, `no_purchase_needed` boolean).
- `RoutineAuditRuleEffect` type: maps existing `RecommendationEffect` kinds to audit outcome kinds. Not every `RecommendationEffect` maps to an audit outcome; only those that carry verifiable rule provenance for an owned product's role in the routine.

- [ ] **Step 1: Write failing contract tests.** Assert outcome enum completeness (9 kinds), payload shapes, traceability fields (`ruleId`, `factPath`, `productId`), fail-closed behavior when required facts missing.
- [ ] **Step 2: Run focused tests and confirm failure.** `npm test -- packages/domain/src/routine-audit/types.test.ts`. Expected: FAIL because types don't exist.
- [ ] **Step 3: Implement contracts.** Add Zod schemas and types. Export from domain index.
- [ ] **Step 4: Run focused tests.** Expected: PASS.
- [ ] **Step 5: Commit.** `feat: add routine audit domain contracts`

---

### Task 2: Implement audit evaluator (pure deterministic logic)

**Files:**
- Create: `packages/domain/src/routine-audit/evaluate.ts`
- Create: `packages/domain/src/routine-audit/evaluate.test.ts`
- Create: `packages/domain/src/routine-audit/rules.ts` (maps engine rules to audit outcomes)

**Interfaces:**
- `evaluateRoutineAudit(input: RoutineAuditInput): RoutineAuditResult` — pure function, no side effects, injected `now` not needed (uses input timestamp).
- Rules mapping: reuses existing `RecommendationEffect` kinds (`require_capability`, `exclude_capability`, `order_before`, `order_after`, `wait`, `rinse`, `frequency`, `activation`, `heat_restriction`, `prefer_capability`, `assessed_heat_action`) to derive audit outcomes. Only effects that produce verifiable conclusions about an owned product's role map to outcomes.
- For each owned product: check if it satisfies a `require_capability` for the goal, conflicts with `exclude_capability`, has ordering constraints, has verified directions, has evidence, has personal outcomes, has price/availability.
- `functional_duplicate` when two products have identical verified directions/claims for the goal.
- `missing_prerequisite` when a required companion product/category is absent.
- `missing_category` when no product covers a required routine step category.
- `no_purchase_needed` when all required categories are covered by owned products with verified directions.
- `insufficient_verified_information` when any required fact is missing/unverified (fail-closed).

- [ ] **Step 1: Write failing evaluator tests.** Use synthetic fixtures (minimal `PreparedGuidanceInput` with 2-3 owned products, synthetic rule IDs). Assert each outcome kind is produced correctly, traceability fields populated, fail-closed triggers on missing facts.
- [ ] **Step 2: Run focused tests and confirm failure.** Expected: FAIL because evaluator doesn't exist.
- [ ] **Step 3: Implement evaluator.** Pure TypeScript, no I/O, deterministic. Reuse `PreparedGuidanceInput` types from `packages/domain/src/guidance/prepared-input.ts`.
- [ ] **Step 4: Run focused tests.** Expected: PASS.
- [ ] **Step 5: Commit.** `feat: implement routine audit evaluator`

---

### Task 3: Integrate with guidance pipeline (audit as advisory output)

**Files:**
- Modify: `packages/domain/src/guidance/prepare-guidance.ts` (call evaluator after protocol generation)
- Modify: `packages/domain/src/guidance/types.ts` (add audit to prepared output if needed)
- Create: `tests/domain/guidance/routine-audit-integration.test.ts`

**Interfaces:**
- Audit runs after protocol generation, uses same `PreparedGuidanceInput`.
- Output included in guidance result as `routineAudit?: RoutineAuditResult` (advisory, does not change protocol).
- When `no_purchase_needed` is true, include explicit copy in Today preview (reuses P-02 "Owned first" principle).

- [ ] **Step 1: Write failing integration test.** Generate guidance for a synthetic scenario; assert audit runs and produces expected outcomes.
- [ ] **Step 2: Run focused test and confirm failure.**
- [ ] **Step 3: Wire evaluator into guidance pipeline.** Call after protocol generation, attach result.
- [ ] **Step 4: Run focused test.** Expected: PASS.
- [ ] **Step 5: Commit.** `feat: integrate routine audit into guidance pipeline`

---

### Task 4: Mobile audit display (Today advisory card)

**Files:**
- Create: `apps/mobile/src/routine-audit/RoutineAuditCard.tsx`
- Create: `apps/mobile/src/routine-audit/routine-audit-copy.ts`
- Modify: `apps/mobile/src/records.tsx` (render card in Today when audit present)
- Create: `tests/mobile/routine-audit-card.test.tsx`

**Interfaces:**
- Compact card above/below protocol preview in Today.
- Shows: outcome summary counts, `no_purchase_needed` badge, top 3 actionable outcomes with traceability (product name, rule ID, fact).
- Plain language copy: "Your routine is complete — no purchase needed" or "Consider adding a [category] product" with reason.
- Links to Shelf for `missing_prerequisite`/`missing_category` outcomes.
- No product ranking, no scores, no purchase prompts.

- [ ] **Step 1: Write failing component tests.** Render card with synthetic audit result; assert outcomes displayed, traceability visible, copy correct.
- [ ] **Step 2: Run focused tests and confirm failure.**
- [ ] **Step 3: Implement card and copy.** Use existing `Page`, `Field`, `Button` patterns. Accessible.
- [ ] **Step 4: Run focused tests and mobile typecheck.** Expected: PASS.
- [ ] **Step 5: Commit.** `feat: show routine audit advisory in Today`

---

### Task 5: Verify, document, and review

**Files:**
- Modify: `docs/superpowers/specs/2026-10-10-canonical-product-spec.md` (update RA-01..RA-06 status to Partial with evidence)
- Modify: `docs/product/full-product-capability-matrix.md` (update RA rows)
- Modify: `docs/superpowers/plans/2026-11-28-item-8-routine-audit.md` (this file, with completed states)
- Create: `tests/database/routine-audit.test.ts` (only if DB persistence added later; not in first slice)

- [ ] **Step 1: Run full test suite.** `npm test` — all routine audit tests pass, no regressions.
- [ ] **Step 2: Run static verification.** `npm run typecheck`, `npm run lint` (weather files), `git diff --check`.
- [ ] **Step 3: Run coverage.** `npm test --coverage` — routine audit files meet 80% thresholds.
- [ ] **Step 4: Independent code review.** No reviewed product facts used; fail-closed verified; traceability complete.
- [ ] **Step 5: Update capability matrix.** RA-01..RA-06 → Partial (domain logic + Today display implemented; catalogue comparison, price/availability, community outcomes remain Not started).
- [ ] **Step 6: Commit and integrate locally.** No push, no hosted changes.

---

## Follow-on work (not in first slice)

| Requirement | Next slice |
|---|---|
| RA-03/RA-04: Catalogue comparison (person/goal/version/market-specific, distinguishes verified directions/evidence/formulation inference/community outcomes/personal outcomes/price/availability) | Requires catalogue lookup, reviewed product facts, price/availability data — separate plan after SH-07, CO-05, EV-05 resolved |
| RA-05: Universal product score rejection | Already satisfied by design (no scores anywhere) |
| RA-06: Owned preference in comparison | Requires catalogue comparison infrastructure |
| Product comparison UI (compare owned vs possible purchase) | Requires catalogue integration, SH-09 barcode/OCR, SH-10 moderation |

---

## Synthetic fixture requirements (for all tests)

- Minimal `PreparedGuidanceInput` with:
  - Passport: pattern `curly`, diameter `medium`, density `high`, goal `frizz_control`
  - Shelf: 2-3 owned products with `confirmed: true`, `directions`, `claims`, `frequency`, `order`, `wait`, `rinse`, `incompatibilities`, `evidence` (some verified, some missing)
  - Tools: 1-2 owned tools with settings
  - Current condition: zone-specific concerns
  - Time available: 30 minutes
- Rule IDs: synthetic (`rule_audit_001`, etc.) — no reviewed rule content
- Expected outcomes: deterministic based on fixture, documented in test file

---

## Acceptance criteria (first slice)

- [ ] Domain contracts cover all 9 RA-01 outcomes with traceability
- [ ] Evaluator is pure, deterministic, fail-closed on missing facts
- [ ] Integration runs audit after protocol generation, attaches advisory result
- [ ] Today displays compact audit card with plain-language copy
- [ ] All tests pass with synthetic fixtures only
- [ ] Coverage ≥80% for new files
- [ ] Capability matrix updated: RA-01..RA-06 → Partial
- [ ] No reviewed product facts, no catalogue lookup, no product-content decisions
- [ ] All release HOLDs preserved