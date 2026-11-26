# Step 4 Lane C — privacy and owner isolation, 26 November 2026

**Verdict: PARTIAL PASS / HOLD.** The local disposable proof found no isolation
breach, but the harness reports `BLOCKED` because three table checks could not
be evaluated for one owner (no fixture row), and hosted isolation plus
independent privacy review remain open. Baseline: commit
`622d0fb39f1ab35b6c861eaab1e5f86a6ccaaedc`, worktree
`C:\Users\ABADO\.codex\worktrees\step4-lane-c\StrandCue`, branch
`codex/step4-lane-c-owner-isolation`. Governing document:
[the Step 4 work order](../superpowers/plans/2026-11-26-step-4-r0-r1-release-gates-work-order.md)
(local untracked planning artifact).

## Environment and safety

- Node `v24.22.2`, npm `11.19.1`, Supabase CLI `3.2.0`, Docker `29.9.3`,
  Windows x64. The CLI's v3.4.0 upgrade notice was noted, not applied.
- Disposable stack project ID `strandcue_step4_lane_c`, API port `55531`,
  database port `55532`. Ports 55343–55442 are in a Windows excluded range, so
  the first start attempt was refused; the second used 555xx and succeeded.
  Existing StrandCue stacks on 54321/54322 and 54421/54422 were never targeted.
- Fresh database replay applied **86 migrations**, latest `20261114140000`
  (`supabase_migrations.schema_migrations` count/version queried with `psql`).
- The harness accepted only a numeric-loopback target. Two synthetic owners
  were provisioned through the local Auth admin API with generated credentials
  held only in process memory; credentials, tokens, private rows and one-time
  links are not in this receipt. Cleanup was `DONE` (both owners deleted and
  privileged probe fixtures removed). The disposable stack was stopped
  afterwards; no container with the `lane_c` project remained.
- No hosted project, hosted setting, production user data or existing stack was
  touched.

## Commands and results

| Command | Result |
| --- | --- |
| `supabase@3.2.0 start` (disposable config) | exit 0; 86 migrations, latest `20261114140000` |
| `node scripts/owner-isolation-live.ts` with `SUPABASE_ACCEPTANCE_TARGET=local-loopback` | exit 1 / `OWNER-ISOLATION-LIVE-BLOCKED` — scenarios pass=56, fail=0, blocked=0; table checks pass=7, blocked=3, hold=0; cleanup=DONE |
| Detailed repeat of the same runner with the privileged `psql` probe | same 56/0/0 scenario result; table breakdown below |
| `npx vitest run tests/database/deletion.test.ts tests/database/export.test.ts` | exit 0; 2 files, 55 tests passed |
| `npx vitest run tests/database/consent.test.ts tests/database/consent-retention.test.ts` | exit 0; 2 files, 21 tests passed |

### Scenario coverage (all 56 PASS)

The runner covered owner switching with no prior-owner rows, passport and shelf
owner-bound writes/reads, foreign-ID and direct-table denial, catalogue
allowlisting and draft suppression, tools and tool-catalogue isolation,
cue-check owner records/exports/anonymous denial, treatment-programme denial,
export scoping, anonymous private-RPC denial, idempotent retries and stale
revision rejection. Probe-backed cases used the local `psql` path only; no
privileged database access was offered to any hosted target.

### Table-level checks (10 comparisons: two callers × five tables)

- PASS (7): `profiles` (1 own row each), `user_products` (2 and 1 own rows),
  `recommendation_runs`, `protocol_executions`, `protocol_execution_events`
  for owner A (1, 1 and 4 own rows). No foreign rows were visible in any
  comparison.
- BLOCKED (3): owner B had no `recommendation_runs`, `protocol_executions` or
  `protocol_execution_events` row, so the harness returned
  `OWN_FIXTURE_MISSING`. This is a fixture gap, **not** an isolation failure:
  it never saw a foreign row. A corrected run must create those fixtures for
  both owners before this sub-check can pass.

## Privacy lifecycle notes

- Deletion/export tests passed under Node 24, including the tombstone reapply
  case and complete owner-scoped export generation. These are PGlite-backed
  tests; combined with the live run above they cover the data types present in
  the candidate, but not hosted Auth/Storage lifecycle.
- Consent and retention tests passed (21 tests). The "cosmetic-only" boundary
  remains as documented in the candidate: consent changes do not assert a
  medical claim, and no treatment-programme enrolment is claimed without
  reviewed content.
- There is no photo/media storage stage in the candidate, so no photo deletion
  or media-retention claim is made. A later photo stage needs its own lifecycle
  work and proof.

## Remaining proof before any gate upgrade

1. Fix the fixture gap and rerun the two-owner harness to a clean `PASS`.
2. Run the same harness against an explicitly proven isolated hosted project
   with its own owner credentials; the runner must never receive an admin key
   there. That is a separate approved action.
3. Obtain an independent security and privacy review of the harness and any
   fix; a maintainer run is not that review.
4. Re-test any failing scenario after a fix before upgrading a gate.

No checklist checkbox was edited by this lane; Lane A is the single integration
owner. Release disposition remains **HOLD**.
