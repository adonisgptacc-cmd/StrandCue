# Phase 2a current-main local API gate

Date: 2026-11-22. Baseline: `4b40d6be8ea1cb218dd5efa45c400a2294b32f44`.

## Disposable environment

An isolated Supabase CLI 3.2.0 stack used project ID `strandcue_phase2a_gate_4b40`, API port 55431 and database port 55432. The source was a temporary clone of the baseline. Existing StrandCue local stacks on 54321/54322 and 54421/54422 were not targeted. All 86 repository migrations replayed on a fresh database; `supabase_migrations.schema_migrations` reported 86 rows, latest `20261114140000`.

## Results

- Live Auth/PostgREST permissions: `npm test -- tests/database/supabase-api.test.ts` passed, 1 file and 6 tests. It covered actual local Auth accounts and API access. Synthetic accounts were removed by the test cleanup.
- The Edge HTTP harness `scripts/verify-engine-ruleset-local.ts` did not pass. Its first unauthenticated assertion received HTTP 503 `BOOT_ERROR`, rather than an application response. Edge Runtime 1.79.1 logged `failed to determine entrypoint`.
- Cause: the CLI was run from a helper container with the repository at `/work`; Docker Desktop interpreted the generated Edge bind source `/work/supabase/functions` on the daemon host, where that path does not exist. The worker therefore could not load its function. This is a local harness mount failure, not evidence of a handler regression or success.

## Corrected rerun

The helper was recreated with the temporary clone mounted at Docker Desktop's host-visible `/run/desktop/mnt/host/c/...` path. The Edge container's function bind then resolved to that path. A direct unauthenticated HTTP request returned 401 `MISSING_CREDENTIALS`, confirming the handler booted. The full `node --experimental-strip-types scripts/verify-engine-ruleset-local.ts` harness **passed**: authenticated owner, negative cases, exact persisted verification tuple, and distinct-reviewer approval and publication. This run used host Node 25.1.0 and local Edge Runtime 1.79.1; the separate Node 24 baseline covers the repository's offline checks.

The current-main **local** Phase 2a Edge/RPC gate is now verified. Hosted-environment behavior, reviewed production content and the independent human acceptance gates remain separate.

The live API test ran with host Node 25.1.0. The separate Node 24.22.2 offline baseline is recorded in `node24-main-baseline-2026-11-22.md`.
