# `use_less_often` — usage-data contract block (2026-11-29)

**Worktree:** `C:\Users\ABADO\.codex\worktrees\ca60\StrandCue`
**Branch:** `codex/r2-readiness-journey-proof`
**Base:** `8160bde`

## Decision

**Do not implement or emit `use_less_often`.** A `frequency` rule's `max` is a reviewed bound, not evidence that this owner used a product too often. The trusted prepared input contains **no observable usage for a specific owned product version in a specific unit and measurement window**, so the required comparison cannot be made without inventing facts. Stopping here is the fail-closed outcome; no domain code, UI, server or persistence wiring was changed by this task.

## Evidence inspected

| Question | Finding |
|---|---|
| What does a `frequency` effect carry? | `packages/domain/src/recommendations/types.ts:81-92`: `unit` ∈ `application \| shampoo_session \| wash_session \| calendar_time`, optional `min`/`max`. **No measurement window, no observation basis.** |
| What does prepared activity history carry? | `packages/domain/src/guidance/types.ts:301-305` `PreparedActivity`: `activityId`, `kind`, `precision`. `packages/domain/src/guidance/prepared-input.ts:136-144` maps only `activityId`, `activityKind`, `precision` from the snapshot. **No date, product, count, unit or window.** |
| What does a prepared shelf item carry? | `packages/domain/src/guidance/types.ts:312-320` `PreparedOwnerItem`: identity, versionId, review status, verified capabilities, `satisfiesExactCapability`. **No usage facts.** |
| What does guidance history fact derivation produce? | `packages/domain/src/guidance/prepare-guidance.ts:183-195` keeps only scalar keys on which all non-voided activities agree. **No product identity, instant, count or window survives.** |
| What does the audit rule context see? | `packages/domain/src/routine-audit/evaluate.ts:160-161` sets `historyFacts: {}` and `environmentFacts: {}`. A `frequency` condition on observed usage would be `unknown`, not `applied`. |
| Can the current outcome express the bound honestly? | `packages/domain/src/routine-audit/types.ts:90-102`: `recommendedFrequency: z.string()` is an unconstrained string. It cannot carry a structured unit, window, observed count or exact version, so it cannot by itself substantiate a comparison. |

Conclusion: there is no trusted, comparable observation of "this exact owned product version was used N times in unit U during window W". A maximum alone cannot support `use_less_often`.

## Smallest missing contract (proposal only — not implemented)

A single trusted, owner-scoped observation record, built server-side from confirmed (non-voided, corrected) care events and carried through the prepared-input boundary:

```ts
interface PreparedProductUsage {
  readonly ownerItemId: string;        // exact owned shelf record
  readonly versionId: string;          // exact reviewed version, not null
  readonly unit: 'application' | 'shampoo_session' | 'wash_session' | 'calendar_time';
  readonly windowStart: string;        // exact ISO instant
  readonly windowEnd: string;          // exact ISO instant; start < end
  readonly observedCount: number;      // integer >= 0
  readonly precision: 'exact_day';     // no month/year/unknown
  readonly source: 'server_confirmed_care_event';
  readonly recordedAt: string;
  readonly voided: false;
}
```

Minimal integration points:
1. Add `readonly productUsage: readonly PreparedProductUsage[]` to `PreparedGuidanceInput` and to `RoutineAuditInput['prepared']` (schema + `toRoutineAuditInput`).
2. Give `FrequencyEffect` an explicit `window` descriptor when `unit === 'calendar_time'` (and a session/wash identifier when the unit is session-based), so the rule's `max` and the observation's window can be compared like for like.
3. Carry these observations into the audit rule context (currently `historyFacts: {}`) or compare them directly in a new pure gate; never infer usage from product names, barcode text, ingredients or marketing copy.
4. Replace or supplement `recommendedFrequency: string` with a structured `{ unit, max, windowStart, windowEnd, observedCount }` so the outcome can express exactly what was compared.

Fail-closed rules that this contract must support: missing history, inexact/unknown dates, mixed units, conflicting bounds, unknown rule conditions, manual products, stale versions, withdrawn bindings and missing evidence all produce **no** `use_less_often`.

## Status

No `use_less_often` code was written; the changed files are this analysis and the Item 8 plan's blocked marker. Independent correctness/security review was not applicable — there is no implementation to review. The unchanged tree was still checked under portable Node `v24.22.2`:

| Command | Exit | Result |
|---|---|---|
| `node node_modules/typescript/bin/tsc --noEmit` (root) | 0 | clean |
| `node node_modules/typescript/bin/tsc --noEmit -p apps/mobile/tsconfig.json` | 0 | clean |
| `node node_modules/eslint/bin/eslint.js ... --max-warnings=0` | 0 | clean |
| `git diff --check` | 0 | clean |
| Focused Routine Audit + guidance/owner-boundary suites (10 files) | 0 | 243 tests passed |
| `npm run verify` (original config) | 0 | 283 files passed / 9 skipped, 5467 tests passed / 59 skipped; coverage 91.17% statements / 85.04% branches / 91.99% functions / 94.04% lines; all other gates pass |

**Update (same date):** the trusted usage-input contract has since been implemented as a domain-only projection from canonical care events — see `routine-audit-usage-input-contract-2026-11-29.md`. The input data block is therefore discharged; the remaining block is the separate overuse decision and rule-side window semantics. Garnier review and R2/R3/beta remain **HOLD**; no push, merge, deploy, hosted mutation, product review or publication occurred.
