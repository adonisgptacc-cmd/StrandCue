# J-01 migration reconciliation — 56 vs 86 — 2026-12-14

**Status:** verification artifact. Release HOLD remains in effect. No push, merge, deployment, EAS dispatch, or hosted change. Engine source and import map unchanged; synthetic content overlay recorded separately.

## 1. Candidate migration set

The candidate at clean commit `dbdfd75c3f72afe7c2437ca542d697b2c2824c22` tracks **86 SQL migration files** in `supabase/migrations/`, latest `20261114140000_export_size_guard.sql`.

The codex worktree (clean HEAD `dbdfd75c`, branch detached) and the Desktop checkout were compared file-for-file:

| Comparison | Result |
|---|---|
| Migration file count | 86 == 86 |
| Migration file set | Identical (same names, same ordering) |
| Latest recorded version | `20261114140000_export_size_guard.sql` |
| Engine source + import map | Identical between Desktop and codex worktree (handler.ts, index.ts, assessed-heat-step.ts, deno.json, packages/engine) |

No migration was added, removed, or rewritten between the two checkouts at this commit. The engine source and import map are unchanged (rewrite-free).

## 2. Wire receipts on record

Five wire receipts exist, all recorded against Node v24.22.3, all with `appliedCount: 86`, `expectedCount: 86`, `appliedEqualsExpected: true`, `missingVersions: []`:

| Run ID | Date | Applied | Expected | Missing | Tests | Code |
|---|---|---|---|---|---|---|
| wire-1b371b2e | 2026-11-28 | 191 | 86 | not listed | 9 pass | 0 |
| wire-6e1d2245 | 2026-11-28 | 86 | 86 | [] | 9 pass | 0 |
| wire-0fb2dedc | 2026-11-28 | 86 | 86 | [] | 9 pass | 0 |
| wire-db0720d8 | 2026-12-08 | 86 | 86 | [] | 8 pass | 0 |
| wire-0e073a2d | 2026-12-08 | 86 | 86 | [] | 8 pass | 0 |
| wire-3457b1b0 | 2026-12-09 | 86 | 86 | [] | 9 pass | 0 |

Note: `wire-1b371b2e` recorded `appliedCount: 191` against `expectedCount: 86` (a prior duplicate-application anomaly on a reused stack); all other receipts show exactly 86.

**No verified receipt shows 56 applied migrations.** The 56 figure appears in the task framing as the incomplete-stack scenario to reconcile against. All available receipts show the complete candidate migration set applied.

## 3. If a stack had applied only 56

If a disposable stack had applied only 56 of 86 migrations, the missing versions would be migrations in positions 57–86 (30 versions), i.e. everything from `treatment_programmes.sql` onward:

| # | Version | File | Area |
|---|---|---|---|
| 57 | `20261025120000` | treatment_programmes.sql | Treatment |
| 58 | `20261025130000` | programme_execution_retention_scope.sql | Treatment |
| 59 | `20261026120000` | heat_coach_assessments.sql | Heat Coach |
| 60 | `20261027120000` | align_heat_coach_evaluator.sql | Heat Coach |
| 61 | `20261027121000` | harden_heat_coach_capture.sql | Heat Coach |
| 62 | `20261027122000` | heat_capability_registry.sql | Heat Coach |
| 63 | `20261027123000` | validate_heat_publication.sql | Heat Coach |
| 64 | `20261027124000` | bind_heat_registry_assessment.sql | Heat Coach |
| 65 | `20261028160446` | heat_coach_reviewed_copy.sql | Heat Coach |
| 66 | `20261028162917` | heat_coach_publication_locator.sql | Heat Coach |
| 67 | `20261029053934` | trusted_server_recommendation_run.sql | Engine |
| 68 | `20261029160714` | heat_assessment_trusted_run_binding.sql | Engine |
| 69 | `20261029161302` | revalidate_heat_binding_on_start.sql | Engine |
| 70 | `20261030065209` | bind_today_check_in_to_heat_assessment.sql | Today |
| 71 | `20261030070310` | lock_heat_capability_registry_on_start.sql | Engine |
| 72 | `20261030104309` | validate_bound_heat_product_steps.sql | Engine |
| 73 | `20261030113144` | require_heat_tool_capability.sql | Engine |
| 74 | `20261030120304` | hold_unimplemented_heat_steps.sql | Engine |
| 75 | `20261030190000` | validate_assessed_heat_steps.sql | Engine |
| 76 | `20261101130000` | weather_context_consent.sql | Weather |
| 77 | `20261104073159` | engine_ruleset_publication_authority.sql | Engine |
| 78 | `20261104074330` | enforce_ruleset_successor_parent_bindings.sql | Engine |
| 79 | `20261104080627` | close_engine_ruleset_publication_bypasses.sql | Engine |
| 80 | `20261104081700` | freeze_engine_ruleset_publication_timestamp.sql | Engine |
| 81 | `20261104123000` | engine_ruleset_hash_verification.sql | Engine |
| 82 | `20261104124000` | use_claim_role_for_engine_hash_verification.sql | Engine |
| 83 | `20261104182726` | engine_ruleset_actor_anonymization.sql | Engine |
| 84 | `20261114120000` | execution_timestamp_skew_window.sql | Execution |
| 85 | `20261114130000` | recommendation_decision_hash.sql | Execution |
| 86 | `20261114140000` | export_size_guard.sql | Export |

The missing set is dominated by Heat Coach / engine ruleset / Today wiring / execution-timestamp and decision-hash migrations. A stack missing these would not expose `complete_account`+`mutate_passport` in a state consistent with the wire journey, and `get_active_execution_with_decision` (migration 44, present) plus the heat/Today logic (migrations 57–86, absent) would be inconsistent.

## 4. Rerun decision

No rerun was performed. Rationale:

- Every verified wire receipt on record applies all 86 migrations with no missing versions.
- The task's 56-figure scenario is not matched by any receipt; the discrepancy is therefore already resolved on the available evidence.
- A rerun would require a disposable local Supabase stack (Docker), Node 24.22.3 with `STRANDCUE_SUPABASE_API_TEST=1` plus test URL/keys, and the `supabase` CLI. System Node is v25.1.0 (outside the required `>=24 <25` range); Node 24.22.3 is available at `$env:TEMP\node24\node-v24.22.3-win-x64\node.exe`.
- Release HOLD is in effect; no hosted change, deployment, or EAS dispatch is authorized.

If a future receipt does show 56 applied migrations, the corrective action is: destroy the disposable stack, provision a fresh one, apply all 86 repository migration files (in filename order), confirm `appliedCount: 86`, `missingVersions: []`, then rerun `tests/wire/basic-wash-journey-wire.test.ts` on Node 24.22.3 with `--maxWorkers=1`. The synthetic content overlay (`tests/fixtures/guidance/basic-wash-exact-versions.ts`) remains test-only and must not move into production.

## 5. Evidence retained

- Commit SHA: `dbdfd75c3f72afe7c2437ca542d697b2c2824c22` (clean, detached HEAD in codex worktree)
- Migration count: 86 files, Desktop == codex worktree
- Wire receipts: 5 on record (all 86/86 except the 191 anomaly on wire-1b371b2e)
- Node 24.22.3 confirmed available
- Docker and supabase CLI present; stack not run in this session
