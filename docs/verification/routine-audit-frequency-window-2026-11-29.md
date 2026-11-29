# Rule-side frequency window + pure comparison (2026-11-29)

**Scope:** rule-side measurement-window contract and a pure internal comparison only. No `use_less_often` emission, no owner-facing advice, no UI/Edge/persistence wiring.

## Schema gate decision (resolved before coding)

`FrequencyEffectSchema` (`packages/domain/src/recommendations/schemas.ts:121`) was strict with `unit`, optional `min`/`max`, and no window. Adding an optional `window: { start, end }` is safe without changing broader engine behavior:

- effect application only reads `unit`/`min`/`max` (`apply-effects.ts:126-127,271-280`) and ignores the new field;
- `RecommendationRuleSchema` is strict but now declares the optional field, so existing rules still validate and rules carrying a window validate;
- `ReviewedBundleRuleSchema` extends `RecommendationRuleSchema` only with an evidence refinement (`guidance/schemas.ts:369-377`);
- engine compiled rules use a separate `CompiledRuleSchema` (`engine/src/contracts.ts`), so no engine ruleset or hash shape changes.

Forcing a second usage ledger or inferring a window from rule text would have been unsafe; neither was done.

## Contract and semantics

- `window` is a closed interval `[start, end]` of offset-aware instants with `start < end`, declared on the rule's `frequency` effect.
- The comparison accepts a `calendar_time` observation only when unit **and** both instants match exactly (instant comparison, one-millisecond shifts refused). Events exactly on either edge are counted by the closed interval in `usage-input.ts`; 1 ms outside is not.
- `shampoo_session` remains `unsupported`; no approximate or inferred window is accepted.

`compareUsageToFrequencyRule` returns a structured internal result: `state` ∈ `exceeds_maximum | not_exceeded | insufficient | unsupported`, `observedCount`, `maximum`, internal `reasons` codes, and provenance (goal, rule id/version, effect index, owner item/version, capability, unit, window, fact path, rule and binding evidence ids). No owner-facing copy is produced.

**Gates:** trusted prepared goal via the existing goal-relevance helper; an applied, published, goal-relevant rule from `evaluateRules`; exact/reviewed owned product and published product-kind capability binding; non-empty rule and binding evidence; one unambiguous trusted observation and zero usage diagnostics; matching unit and window; a declared maximum; and `observedCount > max` (strict). Fail-closed states cover missing/conflicting bounds, unknown conditions, non-published rules, stale/voided or inexact source facts, manual/stale products, mixed units, partial reads and window mismatch. Ordering is deterministic across shuffled rules.

## Synthetic proof and verification

`tests/domain/routine-audit-frequency-window.test.ts` — 12 tests. RED run failed to import the missing module (exit 1); after implementation GREEN 12/12.

| Command | Exit | Result |
|---|---|---|
| Focused `frequency-window.test.ts` (RED, before module) | 1 | failed to load — missing module |
| Focused `frequency-window.test.ts` (GREEN) | 0 | 12 tests passed |
| Focused Routine Audit + all recommendation-rule suites | 0 | 12 files / 280 tests passed |
| Root and mobile `tsc --noEmit` | 0 | clean |
| ESLint `--max-warnings=0` | 0 | clean |
| `git diff --check` | 0 | clean |
| `npm run verify` (original config, final tree) | 0 | 285 files passed / 9 skipped, 5490 tests passed / 59 skipped; coverage 91.12% statements / 84.99% branches / 91.99% functions / 93.99% lines; runtime PASS v24.22.2; `audit:control-plane` METADATA-PASS; `export:web`; `check:expo`; `audit:dependencies` DEPENDENCY-POLICY-PASS |

## Independent review verdicts

- **Correctness** — no Critical finding; one Important documentation gap (the verify placeholder above) now resolved with the recorded commands/exits. Schema-gate claim confirmed accurate. Minors deferred to the wiring slice: advisory-vs-hard rule strength semantics, reason-code specificity, and failure-path test assertions.
- **Security/privacy** — **APPROVE**, no Critical or Important findings. No owner-facing copy, no emission, no cross-owner path, no broader engine effect. Minors are forward-looking guards for the wiring slice (internal provenance must be stripped, comparison stays internal); the suggested binding-ambiguity concern is already prevented upstream by `ReviewedGuidanceBundleSchema:405-414` (unique `kind` + `versionId`).

## Status

This supplies the rule-side comparison but does **not** emit `use_less_often`. A separate reviewed slice must wire the comparison into an outcome contract and decide owner-facing presentation. Garnier, R2/R3 and beta remain **HOLD**; no push, merge, deploy, hosted mutation, product review or publication.
