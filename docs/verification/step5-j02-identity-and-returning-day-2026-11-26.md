# Step 5 J-02 identity gate and returning-day integration — 26 November 2026

**Release verdict: HOLD.** Local mechanism evidence only. No product review was resumed, no content
published, and no hosted, push, merge or deploy action occurred. All fixtures are synthetic and
test-only; production guidance stays `content_pending` without reviewed content. The Garnier Banana
HOLD edit and the untracked R2 plan were left untouched.

## Investigation: can an unknown identity produce a specific instruction?

Discovery used the codebase knowledge graph (`search_graph`, `trace_path`) before reading source.

| Layer | Code path | Finding |
| --- | --- | --- |
| Snapshot input | `apps/mobile/src/guidance/guidance-snapshot-core.ts:304–346` | `versionId` is read from the owner-scoped detail RPC; `name` is display text only. A missing detail fails the source closed. |
| Exact-version lookup | `packages/domain/src/guidance/prepared-input.ts:99–119` | Reviewed capability entries are found by `versionId` only. Manual, unmatched and withdrawn entries get `verifiedCapabilities: []`, `satisfiesExactCapability: false`. |
| Guidance candidates | `packages/domain/src/guidance/prepare-guidance.ts:139–176` | `buildProducts`/`buildTools` skip items without a published reviewed entry. An unmatched shelf item never becomes an engine candidate and no version is invented. |
| Orchestration | `apps/mobile/src/guidance/today-guidance-core.ts:142–230` | An invalid or draft bundle returns `content_pending`; a source failure returns `source_error`; only `ready` preparation reaches the engine. `needs_input`/`unsupported` carry no steps to start. |
| Explanation/display | `apps/mobile/src/guidance/protocol-preview-model.ts:164–209`, `guidance-gap-state.ts:250–312` | Non-ready statuses use fixed honest sentences. Product gaps route to My Shelf; `content_pending` has no action at all. |
| Trusted server | `supabase/functions/today-guidance/index.ts:95–119`, `supabase/functions/today-guidance/assessed-heat-step.ts:25–78` | Owner-scoped RPCs and exact reviewed bindings; no name-based version inference. |

**Conclusion: no reproducible fail-open.** An unknown, unreadable or unmatched identity yields
`needs_input`, `unsupported`, `source_error` or `content_pending` — never a product-specific
instruction. No SQL, RPC, auth or persistence code was changed, so no security/database review was
required for the investigation.

### Required negative cases and their evidence

| Case | Test evidence |
| --- | --- |
| Missing barcode | `tests/mobile/catalogue-match.test.tsx` (`barcode: null` candidates; no auto-match), `tests/mobile/product-detail.test.tsx:490` (unmatched manual product offers no catalogue detail) |
| Ambiguous version | `tests/mobile/catalogue-match.test.tsx:213,259` (a result changes nothing until the owner chooses; another version can be chosen with no intermediate write) and `tests/domain/guidance/prepare-guidance.test.ts:690–740` (visually similar items with a different version id contribute no candidate) |
| Name-only match | `tests/mobile/today-guidance-service.test.ts:590–607` (unmatched shelf becomes no candidate, `result.input.products === []`, `unsupported` with no steps) |
| Stale publication | `tests/mobile/catalogue-match.test.tsx:324,592` (stale entry refused / latest shown), `tests/mobile/today-guidance.test.tsx:679–703` (stale bundle result never painted), `tests/mobile/guidance-gap-state.test.ts:195–207` (`content_pending` route) |
| Owner switch | `tests/mobile/catalogue-match-integration.test.tsx:269` and `catalogue-match.test.tsx:435` (search/selection cleared), `tests/mobile/product-detail.test.tsx:497` and `product-detail-integration.test.tsx:212` (no other owner's facts or stale content), plus owner-scoped RPC evidence in `tests/server/today-guidance-edge.test.ts:78,89,327`. The guidance *pipeline* itself has only boundary/DB-level owner-switch proof locally; a hosted two-owner run remains a separate gate. |

Focused command:
`npx vitest run tests/mobile/today-guidance-service.test.ts tests/mobile/guidance-snapshot.test.ts tests/mobile/guidance-gap-state.test.ts tests/mobile/catalogue-match.test.tsx tests/mobile/catalogue-match-integration.test.tsx tests/mobile/product-detail.test.tsx tests/mobile/product-detail-integration.test.tsx tests/domain/guidance/prepare-guidance.test.ts tests/server/today-guidance-edge.test.ts --reporter=dot`
→ 9 files passed, 313 tests passed, exit 0 (stderr `act(...)` warnings present; no failures).

## New J-02 returning-day integration tests

`tests/mobile/j02-returning-day.test.ts` was added with synthetic fixtures only. It proves:

1. changed context flows into an eligible route without becoming a stored Passport fact;
2. a transient source failure produces `source_error` with no engine call, and a retry produces a
   ready route with exactly one engine call;
3. the production draft bundle stays `{ status: 'content_pending' }` even with changed context,
   with no engine call and no instruction;
4. a modified execution step is recorded as a deviation while the planned step stays unchanged, and
   an optional delayed Cue Check on that execution yields an honest insufficient-evidence summary.

Command: `npx vitest run tests/mobile/j02-returning-day.test.ts --reporter=verbose` →
1 file passed, 4 tests passed, exit 0.

## Reviews and full verification

- Independent review of the investigation and the new test: **APPROVED**. No Critical findings;
  the no-fail-open conclusion was confirmed at candidate, engine-copy, mobile-display and server
  layers, and the new test was re-run independently at 4/4. One **Important** test-quality finding
  was raised: the changed-context fingerprint comparison used different `requestId`s and context
  values that duplicated request fields, so it would not detect wrong-source values. Fixed by
  reusing the same `requestId` and asserting `current.availableMinutes === 20` and
  `current.concerns.dryness === true` explicitly; the retry test was renamed to state exactly what
  it proves (a failed source read followed by a separate successful call, not an internal retry).
  The brittle wording canary was narrowed to explicit forbidden phrases.
- `npm run verify` under Node v24.22.2 with `VITEST_MAX_WORKERS=4` on the exact final tree:
  **PASS, exit code 0** — 274 test files passed / 8 skipped (282 total), 5266 tests passed /
  48 skipped (5314 total), statements 91.21% (14888/16322), `check:expo` pass, control-plane
  METADATA-PASS, dependency DEPENDENCY-POLICY-PASS, web export success. Log:
  `.superpowers/sdd/2026-11-26-r2-readiness-and-journey-proof/full-verify-j02-exact.txt`.
  Two earlier runs were invalid and are not counted: exit 2 on a `passportFacts` type error in the
  new test (corrected to `profileFacts`), and exit 1 on an unused-import lint warning (removed).

## Remaining J-02 gaps

The remaining J-02 acceptance work is hosted and device bound: a signed Android build, hosted
backend, real returning-day run with changed context and owner switch, and device accessibility
evidence. No reviewed basic-wash content is published, so production guidance remains blocked.
CC-06–CC-08 still await the separate Phase 2d owner policy; no personal-outcome ranking was added.
