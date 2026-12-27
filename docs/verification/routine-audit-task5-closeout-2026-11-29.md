# Item 8 Task 5 — Routine Audit slice verification and closeout (2026-11-29)

**Worktree:** `C:\Users\ABADO\.codex\worktrees\ca60\StrandCue`
**Branch:** `codex/r2-readiness-journey-proof`
**Range reviewed:** `1e9e6a7` (plan committed, before Task 1) → `3be7d61` (Task 4) plus the uncommitted Task 5 changes recorded below.
**Runtime:** portable Node `v24.22.2`, npm `11.19.1` from the approved temp path, first on PATH.

## Scope and hard limits

This slice detects **insufficient verified information** and displays neutral advisory copy. It does **not** deliver the eight actionable outcomes, full product comparison, or public-testing acceptance. RA-01–RA-06 are **not** collectively complete. Garnier review, R2/R3 acceptance and beta remain **HOLD**. No push, merge, deploy, hosted mutation, product-content review or publication occurred.

## Requirement-by-requirement evidence

The four evidence classes are kept deliberately separate: **implemented contract** means a type/schema/guard exists; **working local behavior** means a real code path uses it on this checkout; **synthetic test proof** means a fixture-driven test asserts it; **release acceptance** means the external gate is actually passed. A check in one column does not imply a check in another.

| ID | Requirement (spec §7.11) | Implemented contract | Working local behavior | Synthetic test proof | Release acceptance |
|---|---|---|---|---|---|
| RA-01 | Nine audit outcomes incl. `insufficient_verified_information` | Yes — `RoutineAuditOutcomeKindSchema` in `packages/domain/src/routine-audit/types.ts` enumerates all nine | Yes — narrow evaluator emits **only** `insufficient_verified_information`; the other eight remain deferred | Yes — `types.test.ts` asserts exactly nine kinds; `evaluate.test.ts` asserts only the narrow kind is emitted | **Not started** for the eight actionable outcomes; no reviewed tests per outcome, no public acceptance |
| RA-02 | Show exact facts/rules behind each outcome | Yes — `AuditProvenanceSchema` + `validateOutcomeProvenance()` require rule/fact/evidence IDs for actionable claims | Yes — evaluator keeps exact IDs in `internalDiagnostics`; advisory boundary drops them; owner copy is category-level only | Yes — provenance acceptance/downgrade tests and diagnostics-isolation tests | **Partial** — strict validation is proven locally; owner-facing exact-fact display for actionable outcomes does not exist |
| RA-03 | Person-, goal-, version-, market-specific comparison | Yes — `marketData` added to `ReviewedGuidanceBundleSchema`/type; `toRoutineAuditInput` bridges trusted prepared input + validated bundle | No — no comparison is performed; bundle binding is checked, not used for ranking | Yes — advisory attaches from a trusted ready preparation and adapts the committed input; no name reconstruction | **Not started** — no catalogue/price/market comparison slice |
| RA-04 | Distinguish verified directions, evidence, formulation inference, community, personal, price, availability | Yes — price/availability fields exist in the bundle contract | No — no comparison or evidence-class display in this slice | No — only absence of invented comparison is asserted | **Not started** |
| RA-05 | No universal score or unsupported precise fit percentage | Yes — no score/fit field in audit contracts or advisory | Yes — card/copy emit category text and a gap count only | Yes — card test asserts injected outcome kinds/diagnostics/identifiers are not rendered; copy banned-word scan | **Design satisfied locally**, but no product comparison exists to exercise it; not a release gate |
| RA-06 | Prefer owned option when equally feasible | No — comparison infrastructure absent | No | No | **Not started** |

## Task-level evidence

| Task | Implemented contract | Working local behavior | Synthetic test proof | Release acceptance |
|---|---|---|---|---|
| 1 — domain contracts | Nine schemas, provenance validation, fail-closed downgrade, market gating | Domain barrel exports contracts; no side effects | 90 contract tests in `types.test.ts` | Local only; not a release gate |
| 2 — narrow evaluator | Pure `evaluateInsufficientVerified`, neutral `copy.ts`, separated diagnostics | Advisory builder calls it with trusted prepared input + validated bundle | 39 evaluator tests; unknown-condition fail-closed, dedupe, applicability | Local only; independent correctness review previously approved for stated scope |
| 3 — guidance integration | `GuidanceAdvisory` on the four trusted-ready statuses; best-effort builder with abort rethrow | Advisory computed after the decision; failures omit advisory, never change status | 11 focused audit tests incl. injected failure and abort; four-status plus `needs_setup` exclusion | Local only; no hosted/device evidence |
| 4 — Today card | Strict client allowlist; card receives only `TodayAdvisory` | Card renders only at `result` phase on four statuses; hidden on fail-closed states, absent advisory and retry | Card tests + controller tests; new same-mounted owner-switch test with mutation proof | Local/component only; **no device or TalkBack/VoiceOver evidence** |
| 5 — verification | Evidence table, focused/full suites, trust-boundary walk, independent reviews | All direct gates pass under Node 24; `npm run verify` passes with the **original** config after an environment-only native-binding repair | 6 focused files / 206 tests; full 281 files / 5433 tests | `npm run verify` with the original config exits **0** on this checkout (initial failure retained in the dated command history below); no release gate is claimed |

## Commands and exact results (Node v24.22.2)

All commands ran from the worktree root with portable Node 24 first on PATH.

| Command | Exit | Result |
|---|---|---|
| `node node_modules/vitest/vitest.mjs run --configLoader=runner <6 focused files>` | 0 | 6 files passed, 204 tests passed (baseline before Task 5 test) |
| same after adding the same-mounted owner-switch test, hygiene fixes and review hardening | 0 | 6 files passed, **206** tests passed |
| `node ... vitest.mjs run --configLoader=runner tests/mobile/today-guidance-server-api.test.ts -t 'gap count disagrees'` before the boundary fix | **1** | 1 failed / 13 skipped — inconsistent `gapCount` was accepted; fix applied after the RED run |
| `node ... vitest.mjs run --configLoader=runner tests/mobile/today-guidance.test.tsx -t 'same-mounted owner switch'` with `owner_changed` temporarily mutated to preserve state | **1** | 1 failed / 45 skipped — proves the new test catches a real regression; original file restored (`git diff --quiet` exit 0) |
| `node node_modules/typescript/bin/tsc --noEmit` (root) | 0 | clean |
| `node node_modules/typescript/bin/tsc --noEmit -p apps/mobile/tsconfig.json` | 0 | clean |
| `node node_modules/eslint/bin/eslint.js apps/mobile packages/domain packages/engine scripts tests vitest.config.ts eslint.config.mjs --max-warnings=0` | 0 | clean after scoped hygiene fixes; initially 2 errors + 22 warnings once the native binding was repaired |
| `git diff --check` | 0 | clean |
| `node node_modules/vitest/vitest.mjs run --coverage --configLoader=runner` | 0 | 281 files passed / 9 skipped; **5433** tests passed / 59 skipped; statements 91.15%, branches 85.08%, functions 92%, lines 94.03%; routine-audit `evaluate.ts` 93.51% stmts / 95.91% lines |
| `npm run check:runtime` | 0 | `NODE-RUNTIME-PASS v24.22.2` |
| `npm run audit:control-plane` | 0 | `METADATA-PASS`, no findings |
| `npm run check:expo` | 0 | `Dependencies are up to date` |
| `npm run audit:dependencies` | 0 | `DEPENDENCY-POLICY-PASS`, 0 critical, 0 high, 3 moderate (1 reviewed) at root |
| `npm run export:web` | 0 | local `expo export --platform web` (no deploy/publish) |
| `npm run verify` with the original configuration (initial Task 5 run) | **1** | Reached `test:coverage` then failed at config load: `sourcemapPathTransform option: The function returned object, but expected string` from Vite/rolldown config bundling. Runtime, typecheck and lint had already passed. |
| `npm run verify` with the original configuration (after native-binding repair) | **0** | Full chain passed unchanged: runtime PASS v24.22.2, root/mobile typecheck, lint, coverage (281 files / 9 skipped; 5433 tests / 59 skipped), `audit:control-plane` METADATA-PASS, `export:web`, `check:expo`, `audit:dependencies` DEPENDENCY-POLICY-PASS. No `--configLoader` flag or config edit. |

## Tooling-defect investigation

| Reported defect | Reproduced? | Cause and action |
|---|---|---|
| Per-file coverage floors (`guidance/schemas.ts`, `current-condition.ts`) | **No** | Full coverage exited 0 with the original thresholds; no threshold was lowered or edited. |
| ESLint native binding | **Yes** | `node_modules` contained only Linux `@unrs/resolver-binding-*` packages; the Windows `win32-x64-msvc@1.12.2` tarball was extracted from the local npm cache into `node_modules`. Environment-only; no lockfile/source change. |
| Missing Windows `.bin` shims | **Yes** | All 45 `.bin` entries were zero-byte files and no `.cmd` shims existed. Created local `.cmd` shims for `tsc`, `vitest`, `eslint` and `expo` so npm scripts resolve. Environment-only; gitignored. |
| Expo SDK drift | **No** | `check:expo` exited 0; no policy date was refreshed. |
| `npm run verify` config load | **Yes, then fixed** | Root cause was **not** a config defect: this checkout's `node_modules` had only Linux `@rolldown/binding-*` packages, so Vite's config bundling used a fallback binding whose callback marshalling returned an object instead of a string. The matching `@rolldown/binding-win32-x64-msvc@1.2.16` tarball was extracted from the local npm cache into `node_modules`; the default config then loaded and `npm run verify` exited 0. `package-lock.json` already declares this binding, so a clean Windows install is durable. No config, threshold, policy date or lockfile change. |

The failed `npm install --offline --no-save --package-lock=false` attempt hit an uncached `postcss` tarball (exit 1) and made no tracked-file changes; the toolchain was verified intact afterwards.

## Trust-boundary walk

`validatePublishedBundle` → `prepareGuidance` (trusted `preparation.prepared`) → `buildGuidanceAuditAdvisory` (neutral copy only) → Edge response → strict Zod `advisory` schema with `.strict()` and request-identity check → `requestTodayGuidance` drops `outcomeKinds` and every other field → `TodayGuidance` `advisory` selector (four trusted-ready statuses only, `phase === 'result'`) → `TodayVerificationCard` (owner copy + gap count only).

Confirmed locally: no earlier owner's advisory can paint after a remounted owner switch, a **same-mounted** owner switch, a late/stale response, sign-out/unmount, a new request, or a failed source read (`needs_setup`, `content_pending`, `source_error` carry no advisory). The advisory does not change a decision, Start eligibility, trusted receipt, fingerprint, persistence or `isClientPersistableGuidanceResult`; the builder is best-effort with abort rethrow. Internal diagnostics and identifiers cannot reach the card; the card test injects them and asserts they are not rendered.

## Independent review verdicts

### Security / privacy — APPROVED for the advisory-only scope

No Critical or Important findings. Confirmed: diagnostics and identifiers never cross the domain boundary; the advisory is best-effort after the decision and cannot alter decisions, eligibilities, receipts, fingerprints or persistence; the strict advisory schema rejects injected diagnostics and extra fields; the same-mounted owner switch and late-response guards hold; the card is a pure projection. Minor hardening suggestions **not** applied in this slice: top-level `provenance` is not `.strict()` (unknown top-level fields are stripped rather than refused — the strict guarantee applies inside `audit`), `outcomeKinds` deliberately remains a string array for forward compatibility with later actionable outcomes, and the deep import of `evaluate.ts` is deliberate until an advisory graduates to a public domain entry. One minor hardening item **was** applied after review: the `gapCount`/`items.length` consistency refinement on the advisory schema (TDD: the RED run accepted an inconsistent count, the GREEN run rejects it).

### Accessibility — APPROVED for the code under review, with minor test gaps

No Critical or Important findings. Confirmed: one labelled header, label/value parity on every copy line, theme heading/body styles with no truncation or fixed height, cautious zero-gap copy, and card visibility in sync with controller state. Minor items left open: no explicit "retry hides the card" controller assertion, label parity is spot-checked rather than looped over every line, the result title remains a second header in the zero-gap case, and the clipping check covers `span` nodes only. **Device, TalkBack/VoiceOver and Dynamic Type evidence: NOT RUN** — all accessibility claims are style-prop/component level only.

### Correctness — APPROVED for the stated advisory-only scope

No Critical or Important findings. Confirmed: Tasks 1–4 match the plan; the trust boundary is sound in both directions (the Edge handler forwards `audit` without persisting it and the client drops `outcomeKinds`); evaluator edge cases are genuinely handled (inapplicable rules excluded, duplicate requirements deduplicated, unknown `require_capability` condition fails closed, market-data diagnostic stays internal); controller guards are layered; the new same-mounted test genuinely proves the reducer reset and late-response drop; Task 5 hygiene is behavior-neutral. Minor items: the unused `OWNER_SWITCH` copy was explicitly marked reserved rather than emitted; the `gapCount` cross-check and this verdict were added after the review. The reviewer did not independently re-run the test/coverage numbers. Set aside as out of scope: unknown conditions on non-`require_capability` rules, device/TalkBack evidence, actionable outcomes, comparison and public acceptance.

## Remaining blockers / HOLDs

- `npm run verify` with the original config now exits 0 on this checkout after the missing Windows native bindings were restored from the local npm cache. This was an **environment-only** repair (gitignored `node_modules`); no config, threshold, policy date or lockfile was changed. The lockfile already declares both bindings, so a clean Windows install is expected to reproduce the pass (not re-run from a fresh clone here).
- No device, emulator, TalkBack or VoiceOver evidence for the card.
- RA-03–RA-06 and the eight actionable outcomes are not implemented or accepted.
- Garnier review, R2/R3 acceptance and beta remain **HOLD**.
