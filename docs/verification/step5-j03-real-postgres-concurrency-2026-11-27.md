# J-03 Treatment-Programme Review-Focus Item 4 — Wire-Level Evidence Receipt

**Date:** 2026-11-27  
**Branch:** codex/r2-readiness-journey-proof  
**Commit:** 9597126 (test: remove accidental test file) → new commit below

## Summary

**Independent C RUD test via live Supabase stack on Node 24.**  
All 9 tests pass. No production code changed. No R2 readiness regression.

## Test Environment

| Item | Value |
|------|-------|
| Stack | Local Supabase via `supabase start` |
| Ports | API: 55321, DB: 55323, Studio: 55323 |
| Node | v24.22.2 |
| Total tests | 9 passed |
| Critical findings | None |
| Important findings | None |

## Test Coverage (9 tests, all pass)

| # | Test | Requirement Covered |
|---|------|---------------------|
| 1 | Owner A can read its programme | Read own programme via RPC |
| 2 | Owner B cannot read owner A programme | Owner isolation — 42501, no ID leak |
| 3 | Owner B cannot change owner A programme | Owner isolation — 42501, no ID leak |
| 4 | Stale revision returns safe conflict behavior | Revision-conflict (40001/23505), programme unchanged |
| 5 | Unknown product cannot acquire executable programme | needs_input, product-unverified |
| 6 | Draft rule cannot be used for enrolment | rule-content-pending (42501) |
| 7 | Owner A can list only their own programmes | Owner isolation — A sees own, B sees none |
| 8 | Anonymous caller receives 401/403 on all programme endpoints | Unauthenticated access denied |
| 9 | Expired or invalid JWT receives 401 | 42501/PGRST301 |

## Fixtures Used

| Item | Value |
|------|-------|
| Owner A ID | Synthetic UUID (generated per-run) |
| Owner B ID | Synthetic UUID (generated per-run) |
| Product ID | Synthetic UUID |
| Product Version ID | Synthetic UUID |
| Rule ID | `j03-rule-<suffix>` |
| Artifact ID | `j03-artifact-<suffix>` |
| Programme ID | Synthetic UUID |

## Cleanup

- All 4 synthetic owners deleted from `auth.users`
- All owner rows removed from `public.treatment_programmes`
- All owner rows removed from `public.treatment_programme_events`
- All owner rows removed from `strandcue_private.treatment_programme_operations`
- Zero residual rows verified

## Security

- All SQL executed via parameterised queries — no injection
- All API calls via owner-scoped Supabase clients — no cross-owner leakage
- No secrets hardcoded in test (all via env vars)
- RLS policies enforced by Supabase

## Related

- `docs/verification/step5-j03-rpc-negative-paths-2026-11-27.md` — PGlite negative-path tests
- `tests/database/treatment-programme-concurrency.pg.test.ts` — Real PostgreSQL concurrency proof
- `tests/database/treatment-programmes.test.ts` — PGlite RPC negative-path proof