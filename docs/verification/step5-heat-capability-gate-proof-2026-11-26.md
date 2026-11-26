# R2 review-focus item 4 — Heat Coach capability gate proof — 26 November 2026

**Conclusion: no reproducible fail-open found. No code change.** Release status remains **HOLD**.
The question was whether Heat Coach can infer heat-protectant capability from a product *name*
when exact reviewed capability evidence is absent. Discovery used the codebase knowledge graph
(`search_graph` / `trace_path` on the indexed StrandCue project) before reading source.

## Code paths traced

| Layer | Path | What it does with identity and capability |
| --- | --- | --- |
| Domain evaluator | `packages/domain/src/heat-coach.ts` (`evaluateHeatCoach`) | Only consults `product.satisfiesExactCapability` and `product.verifiedCapabilities` (lines 270–274). A non-null `requiredProductCapability` without an exact reviewed binding returns `unavailable`/`needs_input`; the product `name` is never read for a decision. |
| Domain input derivation | `packages/domain/src/guidance/prepared-input.ts` (`ownerItem`, lines 99–119) | Looks up a reviewed capability entry by `versionId` only. Manual items, unmatched exact versions and withdrawn entries all get `verifiedCapabilities: []` and `satisfiesExactCapability: false`. Name is carried as display text only. |
| Publication gate | `apps/mobile/src/guidance/heat-rule-publication.ts` (lines 272–274) | A published rule that requires a product capability must have an exact `approved` product binding for that capability. |
| Mobile boundary | `apps/mobile/src/heat-coach-api.ts`, `HeatCoachIntent.tsx` (lines 80–86), `guidance/protocol-preview-model.ts` (line 368) | RPC calls and owner-item ids only; no client-side capability inference; the preview requires an exact assessed tool binding. |
| Trusted server | `supabase/functions/today-guidance/assessed-heat-step.ts` (`projectAssessedHeatSteps`, lines 25–78) | Re-evaluates the saved input with the reviewed rule and independently requires exact `reviewed` tool and product bindings with the required capability before projecting heat steps. |
| SQL capability registry | `supabase/migrations/20261027122000_heat_capability_registry.sql` (`heat_capability_content_valid`, `heat_capability_guard`, `heat_capability_binding`, `heat_construct_input`, lines 32–218) | Publication requires distinct named Human A/B reviewers, reviewed evidence, exact ZA active product/tool versions and a digest binding. The read-only view exposes only published bindings; `heat_capability_binding` returns `not_reviewed`/`false` for an unbound exact version. `heat_construct_input` overwrites client product/tool facts with that binding or downgrades them to `manual`. |
| SQL evaluator | `supabase/migrations/20261030113144_require_heat_tool_capability.sql` (`heat_evaluate`, lines 185–218) | Requires `identity = exact`, `review = reviewed`, `satisfiesExactCapability = true` and the exact required capability in `verifiedCapabilities`; otherwise `unavailable`/`product_unavailable`. No name field is consulted. |

## Executed tests (Node v24.22.2)

| Command | Result |
| --- | --- |
| `npx vitest run tests/domain/heat-coach.test.ts tests/domain/guidance/prepare-guidance.test.ts tests/domain/heat-rule-publication.test.ts tests/domain/guidance/heat-coach-engine-bridge.test.ts --reporter=dot` | 4 files passed, 146 tests passed, exit 0 |
| `npx vitest run tests/database/heat-capability-registry.test.ts tests/database/bound-heat-run.test.ts tests/database/assessed-heat-run.test.ts --reporter=dot` | 3 files passed, 27 tests passed, exit 0 |

The decisive assertions are:

- `tests/domain/guidance/prepare-guidance.test.ts:1217–1228` — a matched exact version with no
  published entry is `not_reviewed` with empty capabilities and `satisfiesExactCapability: false`;
  only the reviewed version satisfies its one capability.
- `tests/domain/guidance/prepare-guidance.test.ts:1230–1239` — a product named “Protein repair
  shampoo with ceramides and keratin” and a tool named “Steam straightener 230 degrees heated air”
  acquire no capability, heat method, temperature or wattage from their names.
- `tests/domain/heat-coach.test.ts:277–284` — a product named “Heat Protectant 300 C” with no
  reviewed capability yields `needs_input` or `unavailable`, never `appropriate`/`lower_heat`.
- `tests/domain/heat-rule-publication.test.ts` — a required capability without an exact approved
  binding fails publication (`CAPABILITY_BINDING_MISSING`).
- `tests/database/heat-capability-registry.test.ts` — publication of an unreviewed or unbound
  capability registry is refused; only the digest-bound published projection is readable.
- `tests/database/bound-heat-run.test.ts` and `assessed-heat-run.test.ts` — server-evaluated heat
  runs require the exact reviewed product/tool binding.

No new SQL, RPC, auth or persistence code was changed, so no security/database review was needed
for this investigation; the existing database suites above were rerun as evidence. A final full
`npm run verify` under Node v24.22.2 with `VITEST_MAX_WORKERS=4` exited **0** (273 files passed /
8 skipped, 5262 tests passed / 48 skipped, statements 91.21%, control-plane METADATA-PASS,
dependency DEPENDENCY-POLICY-PASS).

## Next work

J-04 descriptive history was checked next and **no unblocked coding gap was found**. CC-01–CC-05
are already implemented at component level (`CueCheckSummary.tsx`, `cue-check-records.ts`,
`CueCheckHistory.tsx`, `CueCheckDetail.tsx`) with sample count, unknown count, insufficient-sample
wording, correction/void history and delayed check-ins. `npx vitest run
tests/domain/personal-outcome-summary.test.ts tests/mobile/cue-check-summary.test.tsx
tests/mobile/cue-check-history.test.tsx tests/mobile/cue-check-journey.test.tsx
tests/mobile/cue-check-increment-journey.test.tsx tests/domain/cue-check.test.ts --reporter=dot`
passed 6 files / 223 tests, exit 0. The remaining J-04 items (eligible comparison/ranking,
ranking explanations, personal experiments, optional photos) are gated by the unpublished Phase 2d
policy and the R3 photo lifecycle, so they are not unblocked coding work under this work order.
The only goal id is `basic_wash` (`packages/domain/src/guidance/schemas.ts:65`), so no multi-goal
ordering gap exists in the mobile summary adapter.
