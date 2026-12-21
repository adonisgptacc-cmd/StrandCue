# J-01 coverage gaps implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking. The user requested execution in this session.

**Goal:** Prove terminal Basic Wash execution and local database composition across replay, resume and owner boundaries.

**Architecture:** Strengthen the existing synthetic mobile continuity test and compose existing migrated database RPCs in a new local PGlite suite. No runtime, schema, publication or verifier change.

**Tech Stack:** Existing TypeScript, Vitest, PGlite; supported Node 24, one worker.

**Spec:** `docs/superpowers/specs/2026-10-10-canonical-product-spec.md` J-01, TD-05–09, CC-01–03; Desktop `docs/verification/j01-acceptance-pack-2026-12-20.md`, cases J01-05/06/12/13/15/16.

## Global constraints

- Synthetic setup establishes no real product review or signed-device acceptance.
- Preserve Desktop and existing worktrees; use `codex/j01-coverage-gaps` from `65da7b9`.
- Ordinary owner roles execute all attacks. Privilege is limited to fixture setup/count inspection.
- No protected files, installs, hosted operations, publication or build dispatch.
- Single-worker verification; no competing test/build process observed before starting.

## Review focus

- A mock completed receipt must not conceal a still-running routine.
- Replays reuse identical operation, payload and timestamp; no duplicate event or check-in.
- Paused progress and the original plan survive reload and owner switching.
- B cannot read or mutate A's completed chain; failed calls leave counts/history unchanged.
- Explicit unknown and omitted observations remain distinct after persistence.

## Task 1: Terminal mobile continuity

**Files:** Modify `tests/mobile/basic-wash-journey.test.tsx`.

- [x] Baseline: existing mobile journey and database restore suites pass 21 tests.
- [x] RED: require a terminal execution and two confirmed steps before Cue Check; existing continuous test fails with `in_progress` versus `completed`.
- [x] Complete both steps and explicit terminal transition; derive mock confirmed steps from that execution.
- [x] Run full mobile journey suite and review the diff.

## Task 2: Local database composition

**Files:** Create `tests/database/j01-acceptance.test.ts`; reuse `tests/database/harness.ts` and `tests/database/support/cue-fixtures.ts` unchanged.

- [x] Prove step replay, pause, owner switch, restored progress, finish and Cue Check replay on one execution chain.
- [x] Prove completed-chain isolation and refused cross-owner writes with unchanged owner history/counts.
- [x] Run new suite and adjacent journey/restore/Cue Check tests serially; typecheck and lint.
- [x] Fresh review; record local-only evidence and remaining device/content gates in the verification receipt/state log. Full verify failed on a test lookup error, corrected and rerun at 212/212; separate control-plane audit remains HOLD. Full coverage thresholds remain uncertified after the correction.

Coverage-only tests may pass existing production behavior; no production defect or red/green runtime fix is claimed. A missing coverage assertion is not evidence of a runtime failure.
