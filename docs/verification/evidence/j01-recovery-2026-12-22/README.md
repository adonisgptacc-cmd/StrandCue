# J-01 installed-app recovery evidence (local, synthetic)

Run `j01rec261221`, 2026-12-22. Level L4 on the disposable emulator `j01rec-api34`
(Android API 34) against the disposable local Supabase stack (86/86 migrations).
This is not signed-device acceptance. Release remains HOLD.

## What was installed

- Source: `git archive` of `81ad71644048a249b9ba0f36913e68c3b178ed46`.
- Test-only overlay: synthetic reviewed bundle, evidence registry and capability
  review replace the three checked-in draft modules. Not candidate content.
- APK SHA-256 `dade642b14c1a95f0fd35bcfcbc8d07e908008a8994618a8c7ee20fd76c0accb`
  (debug build with embedded JS bundle, re-signed). The file is not committed.
- The app reaches the stack through `scripts/j01-recovery-device-proxy.mjs`,
  which can drop a response after the server has committed.

## Files

| File | Content |
|---|---|
| `screenshots/r00`-`r20` | App screens in run order (file name = UTC time) |
| `device-http.jsonl` | Proxy log from 07:05 UTC (earlier setup lines omitted): method, path, outcome, upstream status. No headers or bodies |
| `rpc-operation-ids.txt` | Operation ids received by Postgres for mutation RPCs, from statement logging on the disposable database |
| `database-final.txt` | Final rows and counts |
| `database-cuecheck-and-owner-b.txt` | Stored Cue Check observation and owner B's row counts |
| `l3-scenarios.json` | Live-HTTP scenario driver output (level L3, rerun 2026-12-22 after the driver's assertions were tightened) |
| `wire-suite-summary.txt` | Result lines of the level L3 wire suite run on 2026-12-21 |

## Cases

The counts below were read after each step during the session. Only the final
state is preserved as a file; the intermediate snapshots are not. The `r12` and
`r16` screenshots show the Today headline only, so they do not by themselves show
which execution returned.

| Case | Screens | Database corroboration (runs / executions / events / exec ops / cue checks) |
|---|---|---|
| Step 1 committed, response lost | r01 | 1/1/2/2/0, operation `518000be` |
| Retry of step 1 | r02 | unchanged; same operation id received twice |
| Force-stop, cold restart, 1 step done | r03, r04 | unchanged; execution `eb248e08` |
| Step 2 response lost, process killed before retry | r05, r06 | 1/1/3/3/0; unchanged after restart |
| Offline finish | r07 | unchanged; no request reached the proxy |
| Offline cold start, reconnect, relaunch | r08-r10 | unchanged |
| Server-revoked session, sign in again | r11, r12 | `/auth/v1/user` 403; unchanged |
| Owner switch A, B, A | r13-r16 | unchanged |
| Finish | r17 | 1/1/4/4/0; status completed |
| Cue Check committed, response lost, retry | r18, r19 | 1/1/4/4/1 before and after retry; operation `67864956` twice |
| Cold restart after completion | r20 | unchanged |

The expired-session case on the device used server-side session revocation.
Time-based token expiry was exercised at L3 only.

The routine was started (operation `a8f0c969`) by the earlier OpenCode run on the
same APK, before its log window here.

## Defects found (not fixed: candidate source is unchanged)

1. After a committed step whose response is lost, the app states "Nothing was
   recorded yet" (`apps/mobile/src/guidance/guidance-copy.ts`,
   `protocol-transition-dispatch.ts`). The statement is false. Fails J01-12.
2. That message is printed twice, the second time in parentheses
   (`apps/mobile/src/ProtocolExecutionActions.tsx`).
3. An offline cold start shows the sign-up screen with "Your session could not be
   verified" and does not recover on reconnect until relaunch.
4. With a routine in progress, Today still headlines "Your plan is ready to
   start" above the resumed steps.
5. The server accepts a second start of an already completed run (new operation
   and execution ids). Reproduced at L1 by `J01-05d`, which asserts the current
   behaviour. The app screens were not driven to this state.

## Test tooling note

For the L3 rerun the disposable database's published port had stopped forwarding,
so the driver connected through a temporary loopback bridge container, removed
afterwards.
