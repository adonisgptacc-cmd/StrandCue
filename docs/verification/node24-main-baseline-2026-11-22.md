# Node 24 current-main baseline — 22 November 2026

**Source commit:** `4b40d6be8ea1cb218dd5efa45c400a2294b32f44` (`main`, local one commit ahead of `origin/main` at the start of this run). **Environment:** `node:24-bookworm-slim` Docker container, Node 24.22.2, isolated source copy with a shallow Git checkout of that exact commit. No existing Supabase database was reset or modified. The user's active checkout and its two untracked planning documents were not used as the test source.

## Phase 2a reconciliation

The historical integration candidate `238967d` is not an ancestor of current `main`, but a direct tree comparison found **no content difference** in `packages/engine`, `supabase/functions/verify-engine-ruleset`, or the checked Phase 2a hash-verification, actor-anonymization and capability-binding migrations. Local integration commit `205f436` explains the main-line reconciliation. The candidate as a whole differs in 80 files; current main includes newer mobile, SQL, test, dependency and documentation work. A wholesale candidate merge would risk reverting these later changes. Phase 2a still needs a current-baseline acceptance review and real authenticated/real-PostgreSQL proof; branch ancestry alone is not a missing-feature finding.

## Checks on current main

| Check | Result |
| --- | --- |
| `npm ci --offline --no-audit --no-fund` | Passed in isolated Docker copy: 923 packages. The host npm cache omitted optional Linux `@rolldown/binding-linux-x64-gnu@1.2.16`, so Vitest initially could not start. Its tarball was fetched, SHA-512 matched the existing lockfile integrity, and it was extracted into the container's ignored `node_modules` only. No manifest or lockfile edit was made. |
| `npm run check:runtime` | PASS: Node 24.22.2. |
| `npm run typecheck` | PASS for domain and mobile. |
| `npm run lint` | PASS, zero reported warnings. |
| `npm run test:coverage -- --maxWorkers=4 --reporter=dot` | PASS after the isolated environment repair: 273 files passed, 8 skipped; 5,257 tests passed, 48 skipped. Overall coverage: 91.20% statements, 85.13% branches, 91.94% functions, 94.15% lines. |
| Engine coverage config | PASS: 15 files, 244 tests. Engine coverage: 93.09% statements, 87.28% branches, 97.03% functions, 95.26% lines. |
| `npm run audit:control-plane` | PASS: `METADATA-PASS`, no findings; this is local metadata scope only. |
| `npm run export:web` | PASS: Expo web export completed in isolated container. |
| `npm run check:expo` | PASS: dependencies up to date. |
| `npm run audit:dependencies` | PASS: policy reported zero critical/high and three reviewed root moderate advisories; EAS runner reported 14 reviewed moderate advisories. Review dates and exceptions still need normal maintenance. |

The first combined `npm run verify:offline` invocation did **not** pass as a single command: it reached coverage and stopped at Vitest startup because the optional Linux binding was absent. After repairing only the isolated container dependency, each remaining constituent command passed as listed above. The first full coverage attempt after binding repair ran without Git metadata and produced a Git-dependent test failure plus worker errors; a shallow checkout at the exact source commit repaired that environment problem. The affected `android-local-preflight` test then passed 25/25, and the full coverage rerun passed. These failed attempts are setup diagnostics, not product failures.

## Still open

- The 48 skipped tests include opt-in real-PostgreSQL/concurrency proofs; `STRANDCUE_PG_DSN` was not set. Existing user Supabase containers were intentionally left untouched.
- Fresh migration replay, authenticated Auth/PostgREST and valid Edge-to-RPC verification need a **disposable** local stack tied to this exact commit.
- Signed Android, TalkBack, production content, distinct Human A/B decisions, hosted controls and beta operations remain release gates.
- A normal fresh Linux `npm ci` with registry access should be observed before calling the clean-checkout path fully proven; this run used the host's offline cache and an integrity-verified optional binding repair.

**Disposition:** Current-main offline code checks passed as constituent commands; Phase 2a and beta acceptance remain **HOLD** pending the open gates above.
