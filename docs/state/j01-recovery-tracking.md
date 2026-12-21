# J-01 recovery verification tracking

Base commit: 6ee93e3124cecd2d6dbae19131613d782bd23346 (clean, detached HEAD)
Node: v24.22.3 (fnm installation) used for all verification; shell default v25.1.0 is OUT of engines range (>=24 <25).
Release HOLD: no push, merge, deploy, EAS dispatch, hosted change, or content publication. Local commit only if all gates pass.

## Gates (must complete before J-01 execution recovery)

| # | Gate | Status | Evidence |
|---|------|--------|----------|
| 1 | Independent security and privacy review | DONE | Independent Code Reviewer subagent: PASS on all 7 items (RLS forced+enabled, UUID ownership both sides of UPDATE, no secrets/SECURITY DEFINER shortcuts, owner A/B isolation, recent_auth gates, data minimization, transactional mutation validation). Prior audit findings AU-001, AU-002, PR-001 resolved. |
| 2 | Backup cleanup: invalid retention → nonzero exit, no files deleted | DONE | `RETENTION_DAYS=abc` → exit 1 + 0 files deleted; `RETENTION_DAYS=-1` → exit 1 + 0 files deleted (pg tools stubbed so check_prereqs passes; cleanup validation runs before any find/rm) |
| 3 | Canonical governance reconciliation — contradictions + decisions | DONE | `docs/verification/canonical-governance-reconciliation-2026-12-21.md` (7 contradictions G-01..G-07 recorded; decisions D-01..D-08 left to owner) |
| 4 | Full-repo coverage on Node 24.22.3, --maxWorkers=1, unrestricted, thresholds unchanged | IN PROGRESS | `npm run test:coverage -- --maxWorkers=1` started background; node_modules reinstated via `npm ci` to match committed lock (expo now 58.1.2, fixes prior control-plane mismatch) |

Pre-req for gate 4: `npm ci` ran (exit 0, install scripts blocked by allowScripts as designed). Control-plane Expo mismatch resolved (installed expo 58.0.26 → 58.1.2 = manifest/lock).

## J-01 local synthetic proofs (PGlite disposable backend, real RPCs = actual mobile API boundary)

`tests/database/j01-acceptance.test.ts` — 5 tests, all PASS:
- J01-05/06/12/13/15: resumes confirmed progress; replay with same operation id records once (exactly-once); Cue Check rejected while non-terminal; pause/resume across owner switch with original plan; completed-chain cross-owner refusal.
- J01-06/16: another owner cannot read or amend A's execution/check-in chain; A's state byte-identical, counts unchanged.
- J01-13c (NEW): cold restart restores same execution id and in-flight progress; resume + finish completes without duplicating steps.
- J01-05c (NEW): completed routine cannot be executed twice — further commands throw execution-terminal/execution-not-active; counts unchanged.
- J01-11c (NEW): expired/unverified and anonymous sessions denied (account-not-active / permission denied); owner reconnect recovers intact execution.

`tests/edge/today-edge.test.ts` — 5 tests, all PASS (Today Edge handler source, authenticated Bearer HTTP boundary):
- rejects missing bearer token (401)
- rejects unverified token (401)
- persists ready run + returns receipt for authenticated owner (200)
- 409 when source revision changes between reads
- content_pending when generation not ready

## Remaining J-01 proof properties (to map to tests before J-01 worktree)
- Lost response after committed execution mutation ✓ (replay-once in J01-05/06/12/13/15)
- Retry with original operation ID creates no duplicates ✓ (same)
- Interrupted execution resumes at correct step ✓ (J01-13c)
- Cold restart restores same execution ID and progress ✓ (J01-13c)
- Completed routines cannot be executed twice ✓ (J01-05c)
- Cue Check submission survives response loss and reload ✓ (replay-once)
- Owner switching preserves execution and outcome isolation ✓ (J01-06/16)
- Offline, expired-session and reconnect behavior is recoverable ✓ (J01-11c)

## After gates green
- Create isolated J-01 recovery integration worktree from verified candidate
- Exercise mobile API boundary + authenticated Today Edge HTTP journey (source imports unchanged)
- Full eight-stage verification chain
- Independent review, update J-01 acceptance matrix, record exact evidence
- Commit locally only if all gates pass
