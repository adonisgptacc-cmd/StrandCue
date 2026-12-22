# Hosted schema drift observed during Android acceptance

Date: 2026-11-24. Source commit: `4b40d6be8ea1cb218dd5efa45c400a2294b32f44`. Verdict: **release HOLD; hosted database is behind the candidate**.

The configured Android APK signed in with a newly confirmed disposable account and created a minimal private username. My Hair, My Shelf and My Tools opened their empty states. Today displayed “You appear to be offline. Your saved plan could not be loaded” and remained in that state after one retry. Hosted gateway logs for both attempts showed HTTP 404 on `POST /rest/v1/rpc/get_active_execution_with_decision`. A read-only database check confirmed `public.get_active_execution_with_decision()` is absent. This RPC is defined by repository migration `20261016211350_get_active_execution_with_decision.sql`.

The repository has 86 migration files. The connected active hosted StrandCue project reports 28 applied migrations; **58 repository migrations are missing**. Its latest recorded migration is `20261004132028_recent_auth_epoch`, though one earlier 4 October migration is also absent. The full missing inventory is below. The local disposable Phase 2a stack previously replayed all 86 migrations, which is useful rehearsal evidence but does not prove hosted upgrade safety. No hosted migration or data change was made in this inspection.

This backend drift is a concrete cause of the Today 404. The UI’s “offline” wording is misleading for a missing server RPC and should be addressed in a separate client error-handling change. Other journeys that use later RPCs are likely affected; that is an inference from the migration gap, not a device-test verdict.

## Missing migrations

- `20261004104838_activity_zone_bounds.sql`
- `20261011082525_bitemporal_activity_guidance.sql`
- `20261011090000_recommendation_runs.sql`
- `20261012184009_basic_wash_catalogue_seed.sql`
- `20261013175703_protocol_executions.sql`
- `20261014185102_recommendation_runs_trusted_path.sql`
- `20261014192008_protocol_start_trusted_decision.sql`
- `20261014194531_protocol_transition_server_constructed.sql`
- `20261014203908_protocol_substitute_shelf_verified.sql`
- `20261014211011_protocol_execution_bounds_integrity.sql`
- `20261015171425_deletion_cancel_recent_auth.sql`
- `20261015181916_export_complete.sql`
- `20261015190651_export_csv_schema_versions.sql`
- `20261015200000_privacy_retention_cleanup.sql`
- `20261016155100_consent_retention_cleanup.sql`
- `20261016211350_get_active_execution_with_decision.sql`
- `20261019120000_passport_condition_length_fields.sql`
- `20261020120000_user_product_shelf_facts.sql`
- `20261021120000_catalogue_search.sql`
- `20261022120000_product_detail_publication.sql`
- `20261023120000_tool_owner_facts.sql`
- `20261023130000_tool_catalogue_publication.sql`
- `20261024090000_cue_checks.sql`
- `20261024100000_cue_check_review_fixes.sql`
- `20261024110000_cue_check_operation_retention.sql`
- `20261024120000_cue_check_hardening.sql`
- `20261024130000_cue_check_search_path_hardening.sql`
- `20261024140000_cue_check_recent_auth_search_path.sql`
- `20261025120000_treatment_programmes.sql`
- `20261025130000_programme_execution_retention_scope.sql`
- `20261026120000_heat_coach_assessments.sql`
- `20261027120000_align_heat_coach_evaluator.sql`
- `20261027121000_harden_heat_coach_capture.sql`
- `20261027122000_heat_capability_registry.sql`
- `20261027123000_validate_heat_publication.sql`
- `20261027124000_bind_heat_registry_assessment.sql`
- `20261028160446_heat_coach_reviewed_copy.sql`
- `20261028162917_heat_coach_publication_locator.sql`
- `20261029053934_trusted_server_recommendation_run.sql`
- `20261029160714_heat_assessment_trusted_run_binding.sql`
- `20261029161302_revalidate_heat_binding_on_start.sql`
- `20261030065209_bind_today_check_in_to_heat_assessment.sql`
- `20261030070310_lock_heat_capability_registry_on_start.sql`
- `20261030104309_validate_bound_heat_product_steps.sql`
- `20261030113144_require_heat_tool_capability.sql`
- `20261030120304_hold_unimplemented_heat_steps.sql`
- `20261030190000_validate_assessed_heat_steps.sql`
- `20261101130000_weather_context_consent.sql`
- `20261104073159_engine_ruleset_publication_authority.sql`
- `20261104074330_enforce_ruleset_successor_parent_bindings.sql`
- `20261104080627_close_engine_ruleset_publication_bypasses.sql`
- `20261104081700_freeze_engine_ruleset_publication_timestamp.sql`
- `20261104123000_engine_ruleset_hash_verification.sql`
- `20261104124000_use_claim_role_for_engine_hash_verification.sql`
- `20261104182726_engine_ruleset_actor_anonymization.sql`
- `20261114120000_execution_timestamp_skew_window.sql`
- `20261114130000_recommendation_decision_hash.sql`
- `20261114140000_export_size_guard.sql`

## Deployment gate

Before applying these to the hosted project, review the ordered migration diff and its data/privilege effects, rehearse against a recent sanitized hosted backup or branch, verify backup and rollback procedures, then run the authenticated API/Edge and device journeys on the upgraded environment. The repository's external-action boundary requires explicit approval for the hosted change. The current local acceptance APK and historical source pins remain unchanged.

## 25 November reconciliation review

The active hosted project remains healthy and reports the same 28 applied migration versions. There is no hosted development branch. The 58-file gap is therefore still open. The first missing migration, `20261004104838_activity_zone_bounds.sql`, sorts **before** three already-applied `20261004132013` through `20261004132028` migrations. It replaces an input-validation function and must be included explicitly in the ordered reconciliation; a simple “apply everything after the latest hosted version” procedure would skip it.

The missing set is not purely additive. A static SQL scan found table alterations, data updates/inserts/deletes, and function/policy/trigger replacements across the later files. In particular, `20261015200000_privacy_retention_cleanup.sql` defines purge behavior; `20261025120000_treatment_programmes.sql` changes execution data and retention scope; and `20261114140000_export_size_guard.sql` wraps the export function and writes a default config value. This is a triage scan, not a full data- and privilege-impact sign-off. An empty local replay passing all 86 files does not test these changes against hosted data.

Concrete hosted change sequence, **pending operator approval**:

1. Capture a recent restorable hosted backup and migration-history/schema baseline; record row counts for tables affected by backfills and retention before running any SQL. Verify restore access and an owner for rollback.
2. Rehearse the exact 58 missing files against a sanitized copy of that baseline, in filename/version order, including the older `20261004104838` file. Record each migration result, timing, data deltas, grants/RLS changes and failures. Do not mark a version applied without its SQL completing.
3. Review the destructive and privileged migration effects, especially retention cleanup, security-definer replacements and export wrappers. Compare the resulting schema and migration history with the 86-file repository state. Resolve any drift before production deployment.
4. Schedule the production change, apply the reviewed sequence once, then verify all 86 versions, the Today RPC and authenticated API/Edge flows. Run the configured Android Today/recovery journeys and record the verdict. If rehearsal or post-change checks fail, follow the verified rollback procedure rather than ad hoc migration-history repair.

The hosted security advisor also reports leaked-password protection disabled; [Supabase's password-security guidance](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) is the operator reference. No configuration was changed.

## 25 November production prerequisite check

After authorization to proceed, the Supabase dashboard's scheduled-backups page reported that this project is on the **Free plan and has no project backups**. The local Supabase CLI also has no access token. `pg_dump` is installed locally, but no database connection credential was supplied for a manual full backup. Consequently there is no verified restorable pre-change copy or hosted-data rehearsal environment. The 58 production migrations were **not applied**. Do not use the empty local replay as a substitute for a production-data backup; obtain a working backup/restore route and rehearse before changing the production schema.

Later on 25 November, the user supplied the database password locally. The full backup, hosted-data rehearsal and production push succeeded. This document records the earlier drift and gate; the current outcome is in [the hosted reconciliation receipt](hosted-migration-reconciliation-2026-11-25.md). The one-hour RPO/four-hour RTO release requirements remain open.

