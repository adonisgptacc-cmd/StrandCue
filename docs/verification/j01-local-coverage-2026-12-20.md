# J-01 local coverage receipt — 20 December 2026

Disposition: LOCAL SYNTHETIC PROOF; signed-device acceptance NOT RUN; release HOLD.

## Source and scope

Worktree: `C:/Users/ABADO/Desktop/StrandCue/.worktrees/j01-coverage`, branch `codex/j01-coverage-gaps`, base `65da7b9e7addc6305be4db951efea0f338ade662` plus the uncommitted test/document patch described here. This is not a frozen build identity.

The base includes OpenCode's verifier ABI fix `374f9d0` and its handoff `65da7b9`. Ancestry confirms the original profile repair `99b4bec` is already in `dbdfd75`; the Desktop branch's old verifier mismatch must not be attributed to this integration lineage. [Verifier handoff](../state/android-candidate-verifier-handoff-2026-12-20.md).

Runtime: Node v24.22.3. Existing dependencies reused through a local `node_modules` junction to the verifier worktree; no install, manifest or lockfile change. Every shell explicitly selected this worktree with `Set-Location`. The process inventory showed no concurrent test/build/install job before starting; test work was serial with one worker. Existing Supabase stacks and emulator state were untouched.

## Changes and local support

| Pack cases supported | New evidence | Remaining acceptance proof |
| --- | --- | --- |
| J01-05/06 | Mobile continuous scenario now confirms both steps, explicitly completes the routine, and projects both confirmed steps into the Cue Check fixture. The new database suite actually persists the terminal chain, reads the linked check-in back and preserves omitted versus explicit unknown answers. | Real approved exact versions, actual owned-product matching, hosted and signed-device journey |
| J01-12 | Real migrated SQL step and Cue Check writes replay with identical operation/payload/time; step event/receipt counts and check-in/revision/receipt counts prove no duplicates. | Actual network response-loss injection and installed-app retry UI |
| J01-13 | Paused execution aggregate returns the confirmed first step and pending second step with the original plan; owner A resumes, finishes and leaves no active terminal execution. | Device process termination/relaunch; stale live content lifecycle |
| J01-15/16 | B sees no A aggregate; ordinary B credentials cannot read A's run/execution/events/check-in/revisions or start/change/check-in/correct that chain. A's full run/execution rows, check-in detail and counts remain unchanged. | Device paint/late-response behavior and real authenticated hosted/API proof |

The database suite starts from `seedRun`, an explicitly synthetic trusted-run setup fixture. It does not prove account email delivery, Passport-to-engine generation, exact product capability publication or end-to-end server authentication. Privileged setup/count inspection is never used to perform the cross-owner attacks. Reload means an authoritative database read, not an Android process restart.

New cases are in `tests/database/j01-acceptance.test.ts`. Existing `tests/mobile/basic-wash-journey.test.tsx` is strengthened. No runtime code, migrations, product evidence, verifier code or publication state changes.

## Verification

- Baseline: mobile Basic Wash journey plus database execution-restore suites: 21/21, exit 0.
- RED: added terminal-state assertion to the old mobile continuous test: 1 failed, 8 intentionally filtered/skipped, exit 1; expected `completed`, received `in_progress`.
- Initial GREEN: strengthened mobile test plus new database suite: 11/11, exit 0.
- Broader focused run: 8 suites / 212 tests, exit 0, 73.85 seconds. Includes mobile Basic Wash/Cue Check/owner-switch/restore validation and database J-01/restore/execution/Cue Check suites. The final review additions were made afterward and are subject to the final gate below.
- Initial `npm run verify` with `VITEST_MAX_WORKERS=1`: exit 1 at coverage; runtime, both typechecks and zero-warning lint passed. The full run had 297 passed / 1 failed / 10 skipped files; 5,753 passed / 1 failed / 68 skipped tests; 1,610.48 seconds. The failure was in the new test's added stored-chain assertion: `protocol_executions.id` is an internal row ID, distinct from the RPC's public `execution_id`. Corrected both the A snapshot lookup and the B read probe to `execution_id`, verified against the schema. This was an error in this patch, not an inherited/environmental failure. At this checkpoint the full coverage run had not been repeated; the later corrected-branch run is recorded below.
- Final corrected-tree rerun: the same 8 focused suites, 212/212 tests, exit 0, 101.26 seconds. Includes the positive A-row guards, full stored-row comparisons, corrected B execution probe and non-terminal Cue Check rejection. No further test/source changes followed this rerun.
- Initial separate `npm run audit:control-plane`: exit 1, HOLD, one finding `CLAIM-STALE: Review required: supabase-functions`. This reproduced the blocker reported in the inherited verifier handoff. Metadata was unchanged at that checkpoint; export/web, Expo compatibility and dependency-audit stages were not reached by that attempt.

### Superseding full run after the Supabase review renewal

On the user's subsequent explicit request, renewed only the stale Supabase documentation claim after live source review, 28 focused passing tests and fresh governance/security review. Full `npm run verify` on the unchanged corrected J-01 tests then passed runtime, both typechecks, zero-warning lint, full tests/coverage, control-plane metadata, web export and Expo compatibility. Totals: 298 files passed / 10 skipped; 5,754 tests passed / 68 skipped; no failures. All configured coverage floors passed: statements 91.24%, branches 85.08%, functions 92.10%, lines 94.07%.

The command exited 1 at dependency policy: 5 findings across root and overdue EAS/mutation review records, including a critical advisory reported in root and mutation audit summaries. The stale Supabase claim is resolved; the full gate remains dependency-policy HOLD. Exact source identities, review evidence and dependency diagnosis: [Supabase claim/full-verification receipt](supabase-functions-review-2026-12-20.md). This supersedes the earlier coverage-uncertified status without erasing its failed-run history.

Fresh read-only code/security/product-truth review found no material issues. Both suggested improvements were applied: removed a duplicate mobile assertion and compared A's complete stored run/execution before and after B's attacks. An additional check rejects a Cue Check while the routine remains non-terminal and verifies zero check-in writes. The earlier review missed the internal/public execution-ID mistake; after the full run exposed it, a further schema-based review confirmed the corrected identity columns across all probes. Execution evidence above, rather than review approval alone, establishes the final focused PASS.

## Remaining work

All signed-device result-template rows remain NOT RUN. The exact ownership UI/restart, controlled live withdrawal, real transport fault, installed recovery and per-screen accessibility cases remain open. The human content review and separate publication approval, actual signed artifact identity/signer reconciliation, operator/device and full candidate release decision remain gates. None is closed by this local synthetic receipt.

Next bounded coding slice: add controlled local transport-response loss through the actual mobile API boundary without changing production content or a shared backend. First compare existing wire retry coverage and the local test-target safeguards; do not repeat existing proof or use a hosted fault setup without scoped authorization.

No push, merge, build dispatch, hosted change, content publication or memory write. Patch remains local and reviewable.
