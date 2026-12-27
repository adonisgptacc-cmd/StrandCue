# `change_order` — trusted current-order contract block (2026-11-30)

**Worktree:** `C:\Users\ABADO\.codex\worktrees\ca60\StrandCue`
**Branch:** `codex/r2-readiness-journey-proof`
**Base:** `80b3eac`

## Decision

**Do not implement or emit `change_order`.** Two independent inputs are required and neither is available:

1. No trusted record carries the owner's **actual current product order**. There is no owner-declared routine sequence anywhere in the prepared-input or persistence contracts.
2. Published `order_before` / `order_after` rules name **capabilities**, not exact owned products or exact reviewed versions, and the fixture's order claim explicitly binds to no catalogue version.

A rule alone cannot prove that this owner's order needs changing: even a fully published ordering rule is satisfied by an owner whose routine is already in that order. Emitting `currentPosition`/`recommendedPosition` here would require inventing an order the owner never recorded.

This is the fail-closed outcome. No domain evaluator, UI, Edge response, persistence wiring, product-content decision or publication was added by this task.

## Evidence inspected

### The outcome contract exists, but has no producer

| Question | Finding |
|---|---|
| What does the schema require? | `packages/domain/src/routine-audit/types.ts:120-135` — `ChangeOrderOutcomeSchema` requires `ownerItemId`, exact/nullable `versionId`, non-empty `orderingRuleIds`, rule provenance and two integers `currentPosition` / `recommendedPosition`. It can carry an order claim; it cannot establish one. |
| Is there an emitter? | `packages/domain/src/routine-audit/evaluate.ts:1-6,173` documents only the `insufficient_verified_information` slice; the later `keep` and `use_less_often` additions have dedicated builders and tests. No `change_order` emitter/builder or emission test exists — only schema-contract validation cases (`routine-audit/types.test.ts:156,295,309,433`). |
| Is the effect mapped? | `packages/domain/src/routine-audit/types.ts:1257,1265-1277` lists `order_before` / `order_after` in the effect-kind enum mapped to `change_order`. The remaining occurrences are validator switch cases, product-outcome lists and count fields (`:385,399,449,458,504,510,520,931,945,959,973,1203,1227`) plus `ChangeOrderOutcomeSchema` validation tests (`routine-audit/types.test.ts:156,295,309,433`). That is contract and validation plumbing, not an implemented comparison or emitter. |

### Trusted records contain no owner current order

| Question | Finding |
|---|---|
| What does a shelf source item carry? | `packages/domain/src/guidance/types.ts:24-30` — `GuidanceSourceItem`: `ownerItemId`, `versionId`, `name`, `availability`, `revision`. **No position, order or sequence.** |
| What does the prepared input carry? | `packages/domain/src/guidance/types.ts:343-356` — `PreparedGuidanceInput` has products, tools and activities but **no ordering field**. `toRoutineAuditInput` (`routine-audit/types.ts:1292-1308`) copies products across as-is; no order is introduced. |
| Is array order the owner's order? | No. `packages/domain/src/guidance/prepared-input.ts:122-126,219` sorts available products by `ownerItemId`; `:33-34` states that the strict schema fixes key order so identical inputs serialise to identical bytes. Source array order is canonical/deterministic, not an owner statement. |
| Does shelf persistence hold a routine order? | `supabase/migrations/20260924180000_user_products.sql` and `20260924190000_shelf_rpc.sql` store revision `sequence` (append history), availability and `matchVersionId` — **no routine position**. |
| Do protocol steps supply it? | `supabase/migrations/20261013175703_protocol_executions.sql:172-175,418-429` and `packages/domain/src/protocol-execution.ts:565-566` assign step positions from a recommendation run's plan. Those are the **proposed/executed plan order**, not an independently recorded owner routine. Confirmed care events inherit that step position; they record execution of the plan, not the owner's own chosen order. |

### Published order rules identify capabilities, not exact products

| Question | Finding |
|---|---|
| What do the effects carry? | `packages/domain/src/recommendations/types.ts:59-69` — `OrderBeforeEffect` / `OrderAfterEffect` carry only `before: string` and `after: string`. |
| What do those strings mean? | `packages/domain/src/guidance/schemas.ts:287-303` classifies them as `CapabilityReference` values — capability names, not owner item IDs or version IDs. |
| What does the published fixture use? | `tests/fixtures/guidance/basic-wash-reviewed.ts:41` — `{ kind: 'order_before', before: 'cleanse', after: 'condition' }`. Capabilities `cleanse` and `condition` are published on exact versions elsewhere in the bundle, but the rule names only the capabilities. |
| Does the order claim bind exact versions? | `tests/fixtures/guidance/basic-wash-reviewed.ts:126-129` — the order evidence has `versionIds: []` and states "A washing-order claim is not a claim about one catalogue version." Even the evidence declines an exact-version binding. |

Conclusion: there is no trusted statement of "this owner currently places exact product/version X at position P and Y at position Q", and the rule cannot supply the missing half by itself.

## Smallest missing contract (proposal only — not implemented)

A single trusted, owner-scoped, server-built order projection carried through the prepared-input boundary:

```ts
interface PreparedOwnerOrder {
  readonly owner: string;            // authenticated owner claim; must match the audit subject
  readonly ownerItemId: string;      // exact owned shelf record of that owner
  readonly versionId: string;        // exact reviewed version, not null
  readonly position: number;         // positive integer, unique across the order
  readonly precision: 'exact';       // no inferred, unknown or partial order
  readonly source: 'server_confirmed_routine_order';
  readonly asOf: string;             // exact ISO instant the order was current
  readonly status: 'current';
  readonly revision: number;         // for stale-version rejection
}
```

Minimal integration points:

1. Add `readonly ownerOrder: readonly PreparedOwnerOrder[]` to `PreparedGuidanceInput`, its strict schema, and `RoutineAuditInput['prepared']` via `toRoutineAuditInput`. The server builds these records under the authenticated owner's row scope and the gate rejects any record whose `owner` differs from the audit subject before deriving a position.
2. Bind `order_before` / `order_after` to exact published version IDs with evidence for this goal and bundle version (an empty `versionIds` order claim cannot substantiate an exact product order), and define the comparison so `currentPosition` and `recommendedPosition` are **derived** from the trusted order plus the rule, never asserted by a caller.
3. Add a pure ordered-comparison gate in `routine-audit` that consumes only the trusted order and rule; route every emitted outcome through `validateAuditResult` / `validateOutcomeProvenance`.

Fail-closed conditions that must produce **no** `change_order`: missing or partial order, unknown/inferred order, tied or duplicate positions, duplicate owner-item entries with distinct positions, an order stale by `asOf`, unknown rule conditions, stale versions, conflicting ordering rules, advisory-only rules, owner mismatch, manual/null-version products, withdrawn bindings and missing evidence.

## Verification (unchanged tree, Node v24.22.3)

PATH was pinned to the fnm install `C:\Users\ABADO\AppData\Roaming\fnm\node-versions\v24.22.3\installation` so both `node` and `npm` used v24.22.3, not the machine-default v25.

| Command | Exit | Result |
|---|---|---|
| Focused suite — `node node_modules/vitest/vitest.mjs run` over the 13 files listed below | 0 | 13 files / 317 tests passed |
| `npm run verify` (original config; code tree unchanged by the later documentation-only review corrections) | 0 | `check:runtime` NODE-RUNTIME-PASS v24.22.3; typecheck, lint and `git diff --check` clean; 286 files passed / 9 skipped, 5502 tests passed / 59 skipped; coverage 91.15% statements / 84.94% branches / 92% functions / 94.02% lines; `audit:control-plane` METADATA-PASS; `export:web`; `check:expo` dependencies up to date; `audit:dependencies` DEPENDENCY-POLICY-PASS (0 critical / 0 high / 3 moderate / 1 reviewed) |

Focused file set (13 files): `packages/domain/src/routine-audit/{types,evaluate,keep,use-less-often,applicability-alignment}.test.ts`; `tests/domain/routine-audit-usage-input.test.ts`; `tests/domain/routine-audit-frequency-window.test.ts`; `tests/mobile/today-guidance-audit.test.ts`; `tests/mobile/today-verification-card.test.tsx`; `tests/domain/recommendations/{schemas,protocol,boundaries}.test.ts`; `tests/domain/guidance/schemas.test.ts`.

Reconciliation: `routine-audit-use-less-often-domain-2026-11-29.md:27,31` records 14 files / 298 tests and 84.93% branches for its own focused selection on base `8160bde`. This receipt describes a different, explicitly listed 13-file selection on base `80b3eac`; the 0.01% branch-coverage difference reflects the two intervening commits. Both numbers are reported as observed; neither earlier receipt was rewritten.

One pre-existing `MODULE_TYPELESS_PACKAGE_JSON` notice was emitted during the coverage run for `apps/mobile/src/guidance/heat-rule-publication.ts`; it is a performance notice, not a gate failure, and the run exited 0.

## Independent review

Two independent reviewers worked read-only over the same four-file change surface before commit.

| Review | Verdict | Findings and resolution |
|---|---|---|
| Correctness | **CHANGES REQUIRED**, all resolved | Important: focused-suite counts were not reproducible from the receipt, and "no `change_order` test exists" was too broad. Minor: a non-existent "Task 7" label, a wrong source line for canonical ordering, two missing fail-closed cases and a dangling section reference. Corrected above — exact command and file list, precise "no emitter / evaluation test" wording with the validation-test citations, "Task 6 and the follow-on `use_less_often` slice", `prepared-input.ts` citations, the two extra fail-closed cases and this section. No code change was warranted. |
| Security/privacy | **PASS** | Important: the analysis claimed review findings "recorded below" before they existed; resolved by this section. Minor: imprecise "no test" wording (corrected), missing explicit owner binding in the proposed contract (added `owner` plus server-side enforcement at integration point 1), developer path (consistent with existing receipts), scope observation (accurate). No Critical or Important security/privacy issue; no owner data, secrets or owner-facing surface introduced. |

Both reviewers independently confirmed the substantive decision: no trusted owner current order exists, published order rules name capabilities rather than exact products, a rule alone cannot prove this owner's order needs changing, and no `change_order` code should be added.

## Status

No `change_order` code was written; the scoped changes are the capability-matrix row, the RA-01 traceability row, the Item 8 plan's blocked marker and this analysis. Garnier and R2/R3/beta remain **HOLD**; no UI/Edge exposure, product review, publication, push, merge, deploy or hosted mutation occurred.
