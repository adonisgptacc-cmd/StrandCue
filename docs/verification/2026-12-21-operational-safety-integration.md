# Operational safety integration — backup/restore + receipt retention (21 December 2026)

## Result

The operational safety slice was integrated onto the clean local baseline `5f8331d822f076f9c089e41e05d0dcbb00ff52f2` in an isolated worktree, verified on Node 24.22.3 / npm 11.19.1 with one Vitest worker and serial heavy jobs, reviewed independently, and committed locally only after the complete verification chain passed. Release remains HOLD: no push, merge, deployment, EAS dispatch, content publication or hosted database change.

## Workspace and exclusive ownership

- Worktree: `C:\Users\ABADO\Desktop\StrandCue\.worktrees\ops-safety-integration` (repo-local, gitignored).
- Branch: `codex/operational-safety-integration-2026-12-21`, cut from `5f8331d`.
- Single-writer ownership: this worktree is owned by the 21 December operational-safety session; no other lane writes to it. This follows the December 20 parallel-editor incident recorded in the J-01 integration baseline entry: the integration work happens in a dedicated worktree, and this receipt plus the project-state entry are the ownership record. All pre-existing worktrees, dirty patches, product-review evidence and historical emulator data were preserved; the main Desktop checkout (branch `claude/voice-and-positioning-2026-12-05`, dirty) was not modified except that an early misdirected command reinstalled its gitignored `node_modules` (exit 0; no tracked file touched; HEAD, index and dirty files verified unchanged after each stray command).

## Adopted changes (staged via `git cherry-pick -n`; one local commit after verification)

| Source | Subject | Files |
|---|---|---:|
| `f0757875e32698cdcd6b2ffc670f545233c54bba` | fix(retention): clean up Heat Coach and treatment programme receipts | 8 |
| `3905ae6398a78746d575ab30339cc647770b76e8` | fix(backup): preserve and verify restore data and permissions | 7 |
| `ea1b457544fecb8d87b4bcf2fc9fc4efd8700409` | docs(backup): record production archive freshness and recovery | 1 |

The three source commits sit on a diverged lineage (merge base `389ea7d`); every file they touch was identical at `389ea7d` and `5f8331d`, all three cherry-picks applied without conflict, and all 16 adopted staged blobs were hash-verified byte-identical to their source-commit blobs at adoption time. The review fixes below then deliberately diverge three of them from their source commits (`scripts/backup-restore.sh`, `tests/tooling/backup-rehearsal-local.sh`, `docs/runbooks/backup-restore-rehearsal.md`); the other 13 remain byte-identical. The waitlist commit `030aa6a` and the uncommitted Desktop website changes are out of this slice by instruction. The Desktop's uncommitted backup-related content is documentation of these same commits; no additional uncommitted code safeguards exist.

## New integration test (written in this slice)

`tests/database/receipt-retention-worker.test.ts` — 3 tests. Drives the real `processRetentionCleanup` through a PostgREST-like adapter (named-argument notation, in-band errors) against a PGlite database with all 86 migrations applied, session-authorized as `service_role`. Pins the worker-to-schema join the feature suites cannot see: exact six-RPC call order, `p_as_of` named arguments, service_role executability, expired-receipt purges across the Cue Check, Heat Coach and treatment-programme receipt tables, boundary/recent retention, rerun-zero, and stop-at-failure with fixed message plus recovery when a platform-role EXECUTE grant is revoked.

TDD evidence: RED on the base worker (3 failed, exit 1 — the base worker never calls the Heat Coach RPC even with its grant revoked, so the failure-injection case resolves instead of rejecting); GREEN on the adopted worker (3 passed, exit 0). The `service_role` simulation adds no consumer privilege: the harness creates the role without grants, the migrations' own conditional grants are the only EXECUTE, PG17 grants USAGE on schema `public` to PUBLIC (verified empirically in a disposable container), and `anon`/`authenticated` are untouched.

## Verification evidence

Toolchain: Node v24.22.3 + npm 11.19.1 (fnm); `--maxWorkers=1`; heavy jobs serial.

Focused suites (adoption + new test), exit 0:

```
npx vitest run tests/database/receipt-retention-worker.test.ts \
  tests/tooling/retention-cleanup.test.ts tests/tooling/scheduled-independence.test.ts \
  tests/database/heat-coach-assessments.test.ts tests/database/treatment-programmes.test.ts \
  tests/database/cue-check-retention.test.ts tests/database/consent-retention.test.ts \
  tests/database/privacy-retention.test.ts tests/tooling/account-deletion-worker.test.ts \
  tests/tooling/rehearsal.test.ts --maxWorkers=1
→ Test Files 10 passed (10), Tests 155 passed (155), 73s
```

Backup rehearsal on a disposable PostgreSQL (postgres:17 image, `--network none`, worktree mounted read-only, harness script CR-normalized for the CRLF Windows working tree):

- Pre-fix tree: 10/10 PASS, exit 0 (refusals before backup; dry run writes nothing; separate-target restore with source intact; populated target refused and preserved; in-session reroute refusal; wrong-destination archive refusal; consumer-grant rollback; RLS-failure rollback; tombstone-replay-failure rollback; partial-archive rollback).
- Review-fix RED run: 10 PASS then `Expected refusal: rehearsal RLS validation failed`, exit 1 — the previous 13-table gate let a restore commit with a non-core application table (`consent_records`) missing RLS+FORCE.
- Review-fix GREEN run: 11/11 PASS, exit 0, including `PASS restore transaction rolls back when a non-core application table loses RLS`.
- The runbook's documented docker command was run verbatim from the worktree root: 11/11 PASS, exit 0.
- `bash -n` on both modified scripts (CR-normalized): OK. Script contract test (`tests/tooling/rehearsal.test.ts`): 4/4, exit 0.

Ownership, grants, data integrity and RLS survival are asserted inside the harness happy path (relowner, `has_table_privilege`, database-ACL parity, non-public schema preservation, RLS enable+force, tombstone replay) and were already recorded at source-commit scale (128 tables / 406 rows / 86 migrations) in `docs/verification/2026-12-20-backup-restore-automated.md`.

Pre-fix full chain (tree = staged adoption only, 10:19:53 → 10:44:43 +02:00): all 8 steps exit 0 — check:runtime NODE-RUNTIME-PASS; typecheck; lint (`--max-warnings=0`); coverage (statements 91.24%, branches 85.07%, functions 92.1%, lines 94.07%); audit:control-plane METADATA-PASS; export:web; check:expo (dependencies up to date); audit:dependencies DEPENDENCY-POLICY-PASS across all four trees (eas-runner carries the J-01 baseline's reviewed advisories, `findings: []`).

Final full chain on the committed-candidate tree (post review fixes, 10:56:40 → 11:20:27 +02:00): all 8 steps exit 0, `CHAIN_FAIL: 0` —

| Step | Exit | Result |
|---|---:|---|
| `npm run check:runtime` | 0 | NODE-RUNTIME-PASS v24.22.3 |
| `npm run typecheck` | 0 | root + mobile tsc clean |
| `npm run lint` | 0 | `--max-warnings=0` clean |
| `npx vitest run --coverage --maxWorkers=1` | 0 | 299 files passed \| 10 skipped (309); **5758 tests passed \| 68 skipped (5826)**; 1093.77 s; coverage statements 91.24% (15990/17524), branches 85.08% (12153/14284), functions 92.1% (3616/3926), lines 94.07% (13656/14516) |
| `npm run audit:control-plane` | 0 | METADATA-PASS, findings: [] |
| `npm run export:web` | 0 | web export complete |
| `npm run check:expo` | 0 | "Dependencies are up to date" |
| `npm run audit:dependencies` | 0 | DEPENDENCY-POLICY-PASS, all four trees (eas-runner carries the J-01 baseline's 8 reviewed residual advisories, findings: []) |

Full per-step logs: `%TEMP%\opencode\ops-safety-integration-ledger\chain2-*.log`. Test-count delta vs the J-01 baseline (298 files / 5754 passed / 68 skipped): +1 file and +4 tests — the new `receipt-retention-worker` suite (3 tests) plus f075787's worker rerun test (1).

## Independent review

Fresh-context Code Reviewer subagent (read-only) over the staged diff and the new test. Verdict: **approve for local commit**; no Critical findings. Confirmed: blob fidelity, RPC contracts and grants, call order vs the runbook, fail-closed and rerunnability, service_role simulation legitimacy (no consumer broadening), adapter fidelity to PostgREST, boundary arithmetic, backup integration coherence (snapshot sharing, grants sidecar ↔ fidelity digest, in-transaction identity/emptiness/fidelity/RLS/tombstone gating, rollback on every failure path), contract-test alignment, lineage/scope, docs consistency, shell validity and test conventions.

Dispositions:

- **I-1 (Important, fixed in this commit):** the rehearsal RLS gate checked 13 hardcoded tables while the repo invariant (`tests/database/hardening.test.ts:12-21`) requires RLS+FORCE on every application table (~72). The fidelity digest compares source to target and cannot catch RLS drift on the source itself; a faithful restore of a drifted source would pass. No documented ruling protects the 13-table scope. Fix: `rls_unprotected_sql` now mirrors the hardening invariant exactly (pg_tables ⋈ pg_class ⋈ pg_namespace; `public` + `strandcue_private`; `pg_%` excluded; fully qualified), which fixes both consumers (in-transaction `finish_recovery` and standalone `validate-rls`). Test-first: the harness case above (RED → GREEN). Fixture: `tombstone_probe` hardened with RLS+FORCE (required by the universal gate; superuser bypass keeps tombstone replay working) and a `consent_records` fixture table added.
- **I-2 (Important, fixed in this commit):** the runbook's documented docker command assumed LF working-tree bytes; a CRLF Windows checkout fails in bash before any safety check (reviewer reproduced: `bash -n` errors at harness line 5 and script line 26; committed blobs are LF-correct). Fix: the documented command now CR-normalizes the harness script inside the container before executing it, with an explanatory sentence; proven verbatim (11/11, exit 0). Root-cause recommendation deferred to the owner: a repo-wide `.gitattributes` (`*.sh text eol=lf`) would make all checkouts LF; it is a convention change and was deliberately not smuggled into this slice.
- **M-1/M-2 (Minor, deferred):** `docs/runbooks/privacy-retention.md:11-12` and `docs/runbooks/account-deletion.md:11` summary sentences understate the now six-step retention pass (cue-check was already missing at baseline; the slice adds heat-coach and treatment). The per-category sections and the new heat-coach paragraph are accurate; the worker doc comment and DB tests pin the exact order. Deferred per the review gate.
- **M-3 (Minor, deferred):** `scripts/backup-restore.sh` PATH probe includes a machine-specific hardcoded user directory (guarded, `$HOME` probe covers the general case).
- **M-4 (Minor, deferred):** `cleanup()` swallows a malformed `RETENTION_DAYS` (find error hidden; reports "Deleted 0").
- **N-1..N-3 (Nits, no action):** redundant `output_file` assignment; the tooling rerun mock's `data: 0` is intentional-by-mock with the DB-level recovery test covering the rollback branch; the adapter's synchronous argument-shape rejection is a deliberate stricter-than-production tripwire.

Reviewer declined-to-judge (accepted as boundaries): hosted/production state; the original harness invocation behind the source-commit evidence; production PostgREST runtime (schema cache, exposed-schema config, wire behavior); the pre-fix chain outcome (superseded by the final chain below); deployed worker runtime (Cron Trigger wiring, Cloudflare metrics); recorded elapsed times and SHA-256 values in the adopted docs.

## Remaining production recovery gaps (recorded)

From the adopted records plus this slice:

1. Production recovery point is stale: latest protected manual archive dated 2026-11-25 (~601 h old at the 20 December check) against the 1-hour target; Free plan has no automatic daily backups; the provider backup-list command could not authenticate locally (`2026-12-20-production-backup-freshness.md`).
2. Production RTO (4 h) unverified; a recent authorized production backup must be rehearsed in a separate matching recovery environment with a restricted backup location, measured through service readiness, Auth testing, tombstone handling and reopening.
3. Supabase Auth configuration, role passwords, signing material, externally managed secrets, encryption keys, Edge Functions, Cloudflare bindings and deployment configuration are outside the PostgreSQL archive; recoverable configuration/secret-store procedures are needed.
4. Hosted Storage object contents, runtime bindings and external services are excluded from a logical dump (currently zero objects; future media bytes and their ownership controls need recovery testing).
5. The public waitlist is a separate Cloudflare D1 database; a separate D1 restore proof remains open.
6. Hosted Auth has seven identities while the local source had zero Auth users; hosted Auth restoration and session behavior were outside the rehearsal.
7. Provider-managed Realtime and Storage schema inventories differ between local and hosted versions; the local archive does not establish complete hosted-data recovery.
8. Hosted retention gate open: the retention worker must be deployed and a scheduled run verified before the receipt-cleanup automation is live (see `docs/runbooks/privacy-retention.md`).
9. The rehearsal gate's absolute RLS invariant now covers every application table, but production RLS drift detection still depends on the restore-time gate; a scheduled hardening run (the beta gate) remains the standing source-side check.

## Rulings

- Worktree at repo-local `.worktrees/ops-safety-integration` (gitignored; j01-coverage precedent) — user asked for a new isolated worktree and a named codex/ branch.
- Adoption via `git cherry-pick -n` (staged, single commit after verification) so nothing is committed before the chain passes; source SHAs recorded in the commit message.
- Waitlist `030aa6a` + uncommitted website changes excluded (scope instruction lists only backup/restore and retention).
- I-1 fixed in this commit: T3 safety gate, cheap and testable, no documented ruling protects the narrower scope.
- I-2 fixed as runbook documentation; `.gitattributes` flagged for owner approval rather than added unilaterally.
- Minors M-1..M-4 deferred per the review gate; they never enter the fix pass.

## Incident notes (main-checkout safety)

Two early shell commands of this session ran without the intended worktree pin: a no-op cherry-pick race and a stray `npm ci` against the main Desktop checkout. After each, the main checkout was verified intact: HEAD `ea1b457` unchanged, no `index.lock`/`CHERRY_PICK_HEAD`/`sequencer` residue, empty staged diff, dirty files untouched. The stray `npm ci` reinstalled the main checkout's gitignored `node_modules` from its own working-tree lockfile (exit 0, 932 packages); no tracked file was modified. All later commands pin the worktree explicitly (`git -C`, explicit `Set-Location`).

## HOLD statement

No push, merge, deployment, EAS dispatch, content publication or hosted database change was performed. Signed-device acceptance, human A/B content review and the production recovery gates above remain open. Release stays HOLD.