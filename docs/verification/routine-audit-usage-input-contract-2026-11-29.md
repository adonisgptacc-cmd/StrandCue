# Trusted usage-input contract for Routine Audit (2026-11-29)

**Scope:** domain-only input contract + pure projection from canonical care events. **No overuse calculation, no `use_less_often` emission, no UI/server/persistence wiring.**

## Identity chain (traced, not assumed)

1. Owned Shelf row id becomes `ownerItemId` in the snapshot (`apps/mobile/src/guidance/guidance-snapshot-core.ts:333`).
2. `prepareGuidance` maps `PreparedOwnerItem.ownerItemId` to `RecommendationContext.products[].productId` (`packages/domain/src/guidance/prepare-guidance.ts:148`).
3. A decision step carries that `productId` together with `productVersionId` (`packages/domain/src/protocol-execution.ts:83-84`); `resolveProductBinding` matches both against the prepared product and published capability (`apps/mobile/src/guidance/protocol-preview-model.ts:213-227`).
4. A `confirmed` step with a trusted care classification becomes an execution-confirmed `CareEvent`, whose `productIdentity` is `known` only when both ids are present (`packages/domain/src/care-events.ts:397-405`, `:418-441`).
5. `deriveCareEvents(sources, expectedOwnerId)` enforces single-owner provenance and deduplicates sources (`care-events.ts:738-789`).

The new contract consumes that chain; it never matches by product name, barcode text, ingredients or marketing copy.

## Contract (`packages/domain/src/routine-audit/usage-input.ts`)

`TrustedUsageWindowSchema`: `{ unit, start, end }`, strict, with `start < end` by instant.
`TrustedProductUsageSchema`: `{ ownerItemId, versionId, unit, windowStart, windowEnd, observedCount, source: 'canonical-care-event', precision: 'exact' }`.

**Window semantics:** `[start, end]` is a closed interval compared by `Date.parse` (offset-aware). An event qualifies only when its date precision is `exact` and its instant lies within the interval, endpoints included. `calendar_time` counts confirmed **application** events; `wash_session` counts confirmed wash events; `application` counts the same application events in the interval. `shampoo_session` is refused as `UNIT_NOT_DERIVABLE` because the canonical ledger cannot substantiate it. Activity-recorded events carry calendar precision (`day`/`month`/`year`), never an instant, so they cannot enter an exact-instant window; they are excluded with `DATE_INEXACT` rather than approximated.

**Fail-closed gates:** incomplete activity source read (`ACTIVITIES_INCOMPLETE`), foreign-owner source (`OWNER_MISMATCH`), unknown product identity, manual/null-version product, version disagreement, inexact date, corrected/voided lifecycle, unsupported unit. Everything is internal diagnostics plus observations — no owner copy. Diagnostics and observations are deterministically sorted; a shuffled event list produces byte-identical output.

## Synthetic proof

`tests/domain/routine-audit-usage-input.test.ts` — 11 tests: exact-window count, corrected/voided exclusion, unknown identity, manual/stale product, inexact dates, incomplete source read, underivable unit, deterministic ordering (including tied diagnostics), absence of any overuse/recommendation field, foreign-owner refusal. RED run on the missing module (exit 1) → GREEN after implementation (exit 0). An independent correctness review found the diagnostic sort was not a total order; tiebreakers on event/owner identifier lists were added with a shuffled-tied-diagnostics test.

## Verification (Node v24.22.2)

| Command | Exit | Result |
|---|---|---|
| Focused usage-input suite | 0 | 11 tests passed (RED on missing module: 1, suite failed to load) |
| Focused Routine Audit + care-events + guidance/owner-boundary suites (8 files) | 0 | 233 tests passed |
| Root and mobile `tsc --noEmit` | 0 | clean |
| ESLint `--max-warnings=0` | 0 | clean |
| `git diff --check` | 0 | clean |
| `npm run verify` (original config, final tree) | 0 | 284 files passed / 9 skipped, 5478 tests passed / 59 skipped; coverage 91.12% statements / 84.95% branches / 91.99% functions / 94% lines; all other gates pass |

## Independent review verdicts

- **Correctness** — no Critical findings; one Important finding (diagnostic sort was not a total order) fixed with identifier tiebreakers and a shuffled-tied-diagnostics test, then confirmed **RESOLVED** by follow-up review. No new Critical/Important issue.
- **Database/privacy** — **PASS**, no Critical or Important findings. Confirmed inherited canonical owner guard plus an explicit source-owner check, exact product/version identity, no owner-facing copy, zero counts on incomplete reads, and no DB/wiring/product-content change. Minors are defensive-only; the concrete note about a foreign owner id in a diagnostic was removed before the commit.

## Status

The earlier `use_less_often` block (`routine-audit-use-less-often-contract-analysis-2026-11-29.md`) is now partially discharged: the trusted usage-input contract exists. Comparing an observation to a frequency rule's `max` — including explicit rule-side window semantics for `calendar_time` — remains a separate, reviewed slice. RA-05 (no universal score) and all release HOLDs are unaffected; Garnier, R2/R3 and beta remain **HOLD**.
