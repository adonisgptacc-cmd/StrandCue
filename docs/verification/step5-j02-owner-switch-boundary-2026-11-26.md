# Step 5 J-02 controller owner-switch boundary proof — 26 November 2026

**Release verdict: HOLD.** This is local controller-level evidence only. It does not replace hosted
owner isolation, reviewed content or signed-device proof, and it does not move J-02 acceptance or
beta readiness. No product review was resumed, no content published, and no push, merge, deploy or
hosted change occurred. The Garnier Banana HOLD edit and the untracked R2 plan were left untouched.
All fixtures are synthetic and test-only.

## Code paths traced (codebase knowledge graph first)

`search_graph`/`trace_path` located the returning-day controller and its boundaries:

| Boundary | Code | Role |
| --- | --- | --- |
| Request | `apps/mobile/src/TodayGuidance.tsx:257–293`, `guidance/today-guidance-core.ts:27–48` | `run()` normalizes the temporary check-in, allocates a request epoch and an owner token, calls `requestTodayGuidance`, and defines `live()` as mounted + owner token + epoch match. |
| Response gate | `TodayGuidance.tsx:294–339` | A response is dispatched only when `live()` is true; a late or wrong-owner response returns before dispatch, rendering or private-run persistence. |
| State reset | `apps/mobile/src/guidance/current-condition-state.ts:463–487` | `owner_changed` rebuilds `initialPreflight` and increments `ownerEpoch`; `generation_finished` is ignored unless the phase is still `generating` and the epoch matches. This is the effective guard that the boundary test exercises. |
| Owner prop handling | `TodayGuidance.tsx:201–240` | In-render owner change clears the prior owner's check-in draft and dispatches `owner_changed`; the owner effect also clears `inflight` and the read-failure flag. |
| Render | `TodayGuidance.tsx:377–387`, `guidance/protocol-preview-model.ts:428+` | The preview is rebuilt only from the current result's decision and exact context; no prior-owner copy survives. |

## Test added

`tests/mobile/today-guidance-owner-switch-boundary.test.tsx` — 2 tests, synthetic fixtures only:

1. An owner-A guidance request is started with an unresolved promise. The mounted controller is
   switched to owner B **without a remount**, then A's response resolves. The test proves B shows
   the check-in start, no A-only route summary, product name, explanation or context marker appears
   in rendered output, and the preview builder is never called with A's context. (The private-run
   persistence path is not exercised here: that path only runs for `needs_input`/`rule_conflict`/
   `unsupported`, while this fixture is `ready`.)
2. After the switch and A's late response, owner B completes a check-in, generates, and displays its
   own eligible route, product name and explanation, with no A markers leaking into B's state.

**Fixed request identity:** `expo-crypto.randomUUID` is stubbed to return the same UUID for both
owners; the test asserts that both outgoing `requestTodayGuidance` calls carried that UUID. This
removes request identity as a distinguishing signal between the two responses. It is a fixture
control, not a standalone proof: the controller does not compare `response.requestId`, so a
hypothetical controller lacking both present owner guards would still accept A's response.

**Sensitivity proof (not committed):** temporarily replacing the `owner_changed` reducer branch with
`return state` made both tests fail (`2 failed`); restoring it made them pass (`2 passed`). Because
the boundary is deliberately defence-in-depth, removing a single layer (`ownerToken.current += 1`,
the post-await `live()` call, or the `generation_finished` epoch guard) still leaves the other layers
to block the response. An independent reviewer confirmed that only a combined failure of those
guards makes the A-only markers render (all four markers appeared, both tests failed). No production
code was changed.

**Result:** existing code passes — this is added boundary proof, not a code fix. No bug was found.
`npx vitest run tests/mobile/today-guidance-owner-switch-boundary.test.tsx --reporter=verbose`
→ 1 file passed, 2 tests passed, exit 0 (Node v24.22.2).

## Reviews and verification

- Independent review: **NEEDS WORK** on first pass, with two Important evidence-integrity items and
  several minors; all were addressed as recorded below, and no production defect was found.
- `npm run verify` under Node v24.22.2 with `VITEST_MAX_WORKERS=4` on the exact final tree:
  **PASS, exit code 0** — 275 test files passed / 8 skipped (283 total), 5268 tests passed /
  48 skipped (5316 total), statements 91.21% (14888/16322), `check:expo` pass, control-plane
  METADATA-PASS, dependency DEPENDENCY-POLICY-PASS, web export success. Log:
  `.superpowers/sdd/2026-11-26-r2-readiness-and-journey-proof/full-verify-owner-switch-final.txt`.

## Review outcome and remaining J-02 gaps

Independent review returned **NEEDS WORK** with two Important evidence-integrity items, both
addressed: the vacuous private-run assertion was removed along with its doc claim, and the test now
asserts the shared request id on both outgoing calls. Minor items were recorded: the request-id
parity is a fixture control rather than a load-bearing proof, single-layer guard regressions are
masked by defence in depth, B's generated payload is not inspected for owner scope (the server
derives owner from auth), the unmount rule is covered elsewhere (`today-guidance.test.tsx`), and the
trusted-receipt Start gate is stubbed false here (`hasMatchingTrustedReceipt`) because Start is out
of scope for this boundary test.

Hosted two-owner isolation with real accounts, a signed Android build and device run, reviewed and
published basic-wash content, and device accessibility evidence remain open. Local tests do not
substitute for any of them. Release status stays HOLD.
