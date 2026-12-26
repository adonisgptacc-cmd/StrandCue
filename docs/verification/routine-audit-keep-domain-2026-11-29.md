# Item 8 Task 6 — first actionable `keep` outcome (domain only), 2026-11-29

**Worktree:** `C:\Users\ABADO\.codex\worktrees\ca60\StrandCue`
**Branch:** `codex/r2-readiness-journey-proof`
**Base:** `173f58c`
**Runtime:** portable Node `v24.22.2`, npm `11.19.1`, first on PATH.

## Scope

A pure domain mechanism proof with synthetic fixtures. `keep` is emitted only inside `packages/domain/src/routine-audit/`; it is **not** wired into the Today card, server response, persistence or any UI. A later alignment fix made both evaluators share one trusted-goal rule context; its outputs and fail-closed behavior are otherwise unchanged. No product-content review, publication, hosted mutation, push, merge or deploy. Garnier review and R2/R3/beta remain **HOLD**.

## RED → GREEN evidence

1. Added `packages/domain/src/routine-audit/keep.test.ts` with 20 tests (positive proof, per-gate negatives, multiplicity, duplicate rules, unknown/inapplicable conditions, owner isolation, deterministic ordering, validation of every emitted outcome).
2. `node node_modules/vitest/vitest.mjs run --configLoader=runner packages/domain/src/routine-audit/keep.test.ts` → **exit 1**, 20 failed / 20, each `TypeError: evaluateRoutineAudit is not a function` or `evaluateKeep is not a function` (missing feature, not a typo).
3. Implemented the contract repair and evaluator; the same command → **exit 0**, 20 passed.
4. Independent review found two Important fail-open paths; after fixing them, 7 new negative tests were added (RED on the old code, GREEN after): goal shadowing / `not(goal=current)`, forged evidence from an unrelated binding, wrong rule version, wrong capability, wrong goal, ill-typed provenance bypass, withdrawn review product. A further goal-relevance branch test covered `fact_in`, `all`, `any`, `capability_available`. Final dedicated suite: **28 tests pass**.
5. Goal-context alignment: `applicability-alignment.test.ts` was written first and reproduced the recorded divergence — **exit 1**, 3 of 6 tests failed (a conflicting passport goal hid a real gap, created a false gap, and made `not(goal=trusted)` applicable). After both evaluators were given the same trusted-goal context: **exit 0**, 6 passed. Unknown-condition, inapplicable-condition and determinism cases passed before and after.

## Gates implemented

`keep` is emitted only when all of these hold: published bundle; a rule from `evaluateRules(applied)` that is published, has a `require_capability` effect, and is relevant to the trusted prepared goal; non-empty rule evidence; an exact-version owned product with `review: reviewed` whose prepared capabilities include the required capability; an exact product-kind published binding with evidence that verifies the same capability; and every emitted outcome passes `validateAuditResult`.

Fail-closed to no `keep` on unknown/inapplicable conditions, manual or null-version products, missing/withdrawn/evidence-free bindings, capability disagreement, or incomplete provenance. The trusted prepared goal is forced into the rule context so a passport `goal` fact cannot shadow it; `not(...)` is never treated as goal relevance. The decision never uses product name, barcode text, ingredients or marketing copy — the owner-recorded name is copied only as a label.

## Contract repair (reported before implementation)

The original `KeepOutcome` contract could express rule and fact references but **not evidence**, and the validator never checked evidence. Repaired in scope: `AuditProvenanceSchema` carries `evidenceIds`; `KeepOutcome` carries `capability` and `goalId` (schema-optional, validator-enforced to preserve legacy fixture compatibility). `validateOutcomeProvenance` now substantiates the full claim: goal match; rule matched by **ruleId + ruleVersionId** and published; a `require_capability` effect equal to the claimed capability; shared goal-relevance check; exact/reviewed product and exact product-kind binding verifying that capability with evidence; evidence restricted to that rule or that binding. A `safeParse` at the boundary rejects ill-typed or strictly non-conforming objects.

## Commands and exact exits (Node v24.22.2)

| Command | Exit | Result |
|---|---|---|
| focused `keep.test.ts` (RED, before implementation) | **1** | 20 failed / 20 — missing functions |
| focused `keep.test.ts` (GREEN, after implementation) | 0 | 20 passed |
| focused `applicability-alignment.test.ts` (RED, before alignment fix) | **1** | 3 failed / 6 — passport-goal divergence |
| focused `applicability-alignment.test.ts` (GREEN, after alignment fix) | 0 | 6 passed |
| focused routine-audit suites (`applicability-alignment`, `keep`, `types`, `evaluate`) | 0 | 4 files / 163 tests passed |
| focused guidance + owner-boundary suites (10 files incl. the above) | 0 | 10 files / 243 tests passed |
| `node node_modules/typescript/bin/tsc --noEmit` (root) | 0 | clean |
| `node node_modules/typescript/bin/tsc --noEmit -p apps/mobile/tsconfig.json` | 0 | clean |
| `node node_modules/eslint/bin/eslint.js ... --max-warnings=0` | 0 | clean |
| `git diff --check` | 0 | clean |
| `npm run verify` (original config, final tree incl. alignment fix) | **0** | runtime PASS v24.22.2; root/mobile typecheck; lint; coverage 283 files passed / 9 skipped, 5467 tests passed / 59 skipped; statements 91.17%, branches 85.04%, functions 91.99%, lines 94.04%; `audit:control-plane` METADATA-PASS; `export:web`; `check:expo` up to date; `audit:dependencies` DEPENDENCY-POLICY-PASS |

Routine-audit module coverage: `evaluate.ts` 94.23% statements / 96.24% lines; `goal-relevance.ts` 85.71% statements / 83.33% lines; `types.ts` 87.72% statements / 87.59% lines. No thresholds were changed.

## Independent review verdicts

- **Correctness** — initial: APPROVED with reservations; two Important findings (goal truth under passport-goal shadowing / `not` polarity; claim not substantiated by the validator). Fixed and **confirmed RESOLVED** by follow-up review; no new Critical/Important problem.
- **Security/privacy** — initial: APPROVED for the domain-only slice; two Important findings (validation did not substantiate the keep claim; ill-typed provenance bypass). Fixed and **confirmed RESOLVED** by follow-up review; no new Critical/Important problem. Confirmed no content inference, no cross-owner leakage, no UI/server exposure.

## Remaining gates / open items

- Defense-in-depth follow-up (Minor, not a blocker while `keep` is unwired): the validator does not independently re-run `evaluateRules` applicability. The previously recorded goal-context divergence between the gap and keep evaluators is now fixed — both build their rule context from the trusted prepared goal, proven by `applicability-alignment.test.ts`.
- `keep` needs reviewed product content and a separate reviewed UI/server slice before any owner can see it; no product-content decision or publication is implied.
- Seven actionable outcomes remain after `keep`, along with product comparison, device/screen-reader evidence and public acceptance. Garnier, R2/R3 and beta remain **HOLD**.
