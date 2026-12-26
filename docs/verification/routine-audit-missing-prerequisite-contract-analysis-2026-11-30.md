# `missing_prerequisite` — dependency contract block (2026-11-30)

**Worktree:** `C:\Users\ABADO\.codex\worktrees\ca60\StrandCue`
**Branch:** `codex/r2-readiness-journey-proof`
**Base:** `1f048c5`

## Decision

**Do not implement or emit `missing_prerequisite`.** The current published rule DSL cannot represent the dependency relationship required by the outcome: a specific exact owned product needing a particular companion capability. Every rule effect and condition that mentions a capability carries only `{ capability: string }` — none carry an `ownerItemId` or `versionId` tying the requirement to an exact owned product. The `missing_prerequisite` schema already reserves `dependentOwnerItemId` and `dependentVersionId`, but nothing in the DSL populates or binds them to a specific dependent product.

A rule can only say "capability C is required" (goal-level, via `require_capability`) or "capability C is available/activated/excluded" — never "product P requires companion capability C for product P". A general `require_capability` rule plus an absent Shelf category is exactly the `missing_category` case, not a product-specific prerequisite. Emitting `missing_prerequisite` here would require inventing which owned product is the dependent.

This is the fail-closed outcome. No domain evaluator, UI, Edge response, persistence wiring, product-content decision or publication was added by this task.

## Evidence inspected

### The outcome contract exists, but has no producer

| Question | Finding |
|---|---|
| What does the schema require? | `packages/domain/src/routine-audit/types.ts:192-206` — `MissingPrerequisiteOutcomeSchema` requires `requiredCapability`, `requiringRuleId`, nullable `dependentOwnerItemId`, nullable `dependentVersionId`, rule provenance and a `reason`. It can carry a product-specific prerequisite claim; it cannot establish one. |
| Is there an emitter? | `packages/domain/src/routine-audit/evaluate.ts` emits `insufficient_verified_information`, `keep` (`evaluateKeep`) and `missing_category` (`evaluateMissingCategory`). No `evaluateMissingPrerequisite` or `missing_prerequisite` emission exists. |
| Is it validated? | `types.ts:456,468-470` and `types.ts:1045,1059,1073,1087` carry validator switch cases for `missing_prerequisite`. That is validation plumbing, not an implemented comparison or emitter. |

### The DSL cannot express a product-specific dependency

| Question | Finding |
|---|---|
| What do capability effects carry? | `packages/domain/src/recommendations/types.ts:49-52` (`require_capability`), `:54-57` (`exclude_capability`), `:119-121` (`prefer_capability`), `:123-126` (`activation`): each carries only `capability: string`. No product identity. |
| What do conditions carry? | `packages/domain/src/recommendations/types.ts:36-39` (`capability_available`): only `capability: string`. No product identity. |
| How are effects applied? | `packages/domain/src/recommendations/apply-effects.ts:143-144`: `activation` pushes `{ ruleRef, capability }` — no product. `:105-109` (`AttributedActivation`): `ruleRef` + `capability` only. |
| How is `capability_available` evaluated? | `packages/domain/src/recommendations/evaluate-condition.ts:75-76`: `hasCapability(condition.capability)` — a capability-level lookup, not a per-product check. |
| Conclusion | No effect or condition names an `ownerItemId` or `versionId`, so a rule cannot state "exact owned product P requires companion capability C for product P". |

## Smallest missing contract (proposal only — not implemented)

To prove a product-specific prerequisite, one of the following must be added and trusted:

**Option A — product-scoped rule effect.** Extend `require_capability` (or add a `require_companion` effect) to name the dependent product, e.g.:
```ts
interface RequireCompanionEffect {
  readonly kind: 'require_companion';          // or require_capability with product scope
  readonly dependentOwnerItemId: string;       // exact owned shelf record
  readonly dependentVersionId: string;         // exact reviewed version, not null
  readonly companionCapability: string;        // capability the companion must verify
  readonly goalId: string;
}
```
plus a matching condition that can bind the rule to the specific dependent product.

**Option B — separate trusted prerequisite input.** A server-built, owner-scoped projection of declared product dependencies carried through the prepared-input boundary:
```ts
interface PreparedProductDependency {
  readonly dependentOwnerItemId: string;   // exact owned shelf record
  readonly dependentVersionId: string;     // exact reviewed version, not null
  readonly requiredCapability: string;     // companion capability required
  readonly source: 'server_confirmed_product_dependency';
  readonly asOf: string;
}
```
with integration points in `PreparedGuidanceInput` / `RoutineAuditInput['prepared']` and `toRoutineAuditInput`.

Fail-closed conditions that must produce **no** `missing_prerequisite`: missing dependent product/version, stale or manual product, unknown rule condition, advisory-only rule, conflicting rules, owner mismatch, withdrawn binding, missing evidence, and absence of the companion cannot be inferred from product names, barcodes, ingredients or marketing text.

## Status

No `missing_prerequisite` code was written; the scoped changes are the Item 8 plan follow-on row, the verification wording correction and this analysis. Independent correctness and security/privacy review are recommended before any implementation slice is taken. Garnier and R2/R3/beta remain **HOLD**; no UI/Edge exposure, product review, publication, push, merge, deploy or hosted mutation occurred.
