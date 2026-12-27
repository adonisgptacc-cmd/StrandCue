# Step 4 R0/R1 closeout — 26 November 2026

**Release verdict: HOLD.** No public-testing claim. This closeout covers the four
lanes of `docs/superpowers/plans/2026-11-26-step-4-r0-r1-release-gates-work-order.md`
(a local untracked planning artifact kept in the source worktree, not part of
the frozen candidate) from frozen baseline
`622d0fb39f1ab35b6c861eaab1e5f86a6ccaaedc`. The original dirty Desktop checkout
and the `codex/garnier-nov16-evidence` branch were not modified. No push, merge
to a shared branch, deploy, hosted mutation, paid build, publication, one-time
link request or production-data use occurred.

## Lane commits and integration

| Lane | Source branch / commit | Integrated commit | Evidence |
| --- | --- | --- | --- |
| A — gate ledger | `codex/step4-lane-a-gate-ledger` / `fdf9217317725a1c9ad542d88279a60c38e13265` | `a1b6f8c` | `docs/verification/step4-lane-a-policy-review-2026-11-26.md` |
| B — device inventory | `codex/step4-lane-b-device-inventory` / `3bc996ba317041bd581c9b23f86e2381c512a00a` | `cd1cba4` | `docs/verification/step4-lane-b-device-inventory-2026-11-26.md` |
| C — owner isolation | `codex/step4-lane-c-owner-isolation` / `756c1fb459b281970444e07f1ce85bc35c23c624` | `e4aa8a1` | `docs/verification/step4-lane-c-owner-isolation-2026-11-26.md` |
| D — backup design | `codex/step4-lane-d-backup-design` / `88232bd42215c30df70bb98e2eded36ff18d8c35` | `ab62508` | `docs/verification/step4-lane-d-backup-design-2026-11-26.md` |

Integration branch: `codex/step4-integrated-candidate`, HEAD `ab62508`, worktree
`C:\Users\ABADO\.codex\worktrees\step4-integrated\StrandCue`. Each lane was
cherry-picked in A→B→C→D order with no conflicts. An independent reviewer
checked all four lanes; Lane A's initial evidence gap was fixed and the follow-up
review returned **APPROVED** for every lane. No security/privacy leak, gate
upgrade on unevidenced grounds or masking test change was found.

## Passed / evidenced at this baseline

| Gate | Result |
| --- | --- |
| Gate-ledger truthfulness | Two PARTIAL rows unchecked without deleting dated evidence; narrower tombstone row retained. |
| Expired control-plane claim | Real re-review; evidence hashes unchanged; `audit:control-plane` METADATA-PASS. This is reviewed residual risk, not a fix. |
| Dependency exceptions and runner dates | Real re-review of all five advisories and root minimatch; `audit:dependencies` PASS with 0 critical / 0 high and reviewed moderates only. |
| Node 24 verification on the integrated tree | **PASS — `npm run verify` exit 0** on HEAD `ab62508` with Node v24.22.2 and `VITEST_MAX_WORKERS=4`. Offline phase: runtime check, root/mobile typecheck and lint passed; coverage 273 files passed / 8 skipped and 5257 tests passed / 48 skipped (5305 total), statements 91.21% (14878/16311). `check:expo` exit 0; `audit:control-plane` pass; `audit:dependencies` exit 0 with DEPENDENCY-POLICY-PASS (0 critical, 0 high, reviewed moderates only). An earlier integrated run passed every constituent but its shell was cancelled by a harness restart before the exit code was captured; this clean rerun supplied the exit status. |
| Local two-owner isolation | 56/56 live scenarios PASS, 7 table checks PASS, no foreign rows visible, cleanup DONE; 3 table checks BLOCKED on missing owner-B fixtures. |
| Privacy lifecycle | Deletion/export 55 tests PASS; consent/retention 21 tests PASS; tombstone reapply covered by dated rehearsal and tests. |
| Backup design and external packets | Design, timed-rehearsal plan, rota proposal and three review packets ready; no recurring job created. |

## Blocked / HOLD

| Gate | Blocker and next proof |
| --- | --- |
| Installed-app confirmation and cold/warm password recovery | No signed candidate APK; hosted `assetlinks.json` fingerprint `F9:C2…` does not match the available local acceptance signer `44:D3…`. Need an approved signer choice, signed build, hosted asset update and a controlled device run. |
| Accessibility real-device matrix | TalkBack, large text, contrast and touch targets not run; need a signed build and an independent accessibility reviewer. |
| Full signed-device J-01 | Also blocked on reviewed basic-wash content publication. |
| Hosted owner isolation and hosted privacy proof | The runner proved only a numeric-loopback stack; an explicitly isolated hosted project with its own synthetic owners is a separate approved action. |
| RPO ≤1h recurring backup | No schedule/PITR on Supabase Free; historical rehearsal proved RTO 4s and restore correctness but not an interval. Need the proposed hourly runner and timed rehearsal. |
| Independent security/privacy, POPIA, accessibility and penetration reviews | Packets prepared; reviewers not engaged or commissioned under this work order. |
| Local table-fix gap | Owner-B fixtures for `recommendation_runs`, `protocol_executions` and `protocol_execution_events` must be created and the harness rerun to a clean PASS. |

## Actions needed from the owner or third parties

1. Choose a candidate signing identity, authorise a signed build and provide a controlled device; update the hosted asset statement in a separate approved action.
2. Approve hosted isolation testing with synthetic owners and decide whether to deploy the browser fallback Worker change.
3. Assign named backup owner/restore operator/reviewer and approve the ~US$5–10/month recurring backup route (small cron host plus R2-class offsite storage); then run timed rehearsals.
4. Engage the Information Officer/POPIA counsel, an independent accessibility reviewer and a penetration tester using the prepared packets.
5. Publish the reviewed basic-wash content before J-01 can run.

## Artifact and identity notes

- No new APK was built, so no signed-artifact hash or signer can be claimed for `622d0fb`.
- Lane C used disposable Supabase project `strandcue_step4_lane_c` on loopback ports 55531/55532 with 86 migrations (latest `20261114140000`); it was stopped and its synthetic owners deleted. No credentials are recorded.
- Existing local stacks on 54321/54322 and 54421/54422 were untouched.

**Dated verdict (2026-11-26): HOLD.** Local evidence improved, but the signed-device, hosted-isolation, legal/accessibility/penetration and recurring-backup gates still lack the required external proof. This work order alone does not permit public testing.
