# Content lane receipt, 23 December 2026

Lane: Basic Wash exact-version product readiness. Release stays **HOLD**. Nothing was published,
pushed, merged, deployed or changed on any hosted resource.

## Git

| Item | Value |
| --- | --- |
| Base | `df65557a3abbafcc97d7a8487e0a4c30a82c0cc1` (matched the expected value) |
| Branch | `sprint/2026-12-23-content-readiness` |
| Research commit | `da38ba9c20859747ae413313db3b48ebd999b43f` |
| This receipt | the commit that follows it |

**Deviation:** the brief assigned `.worktrees/sprint-content` on `sprint/2026-12-23-content`. The
session's isolation guard refused writes there, so the work is on a new branch from the same base, in
`.claude/worktrees/competent-shtern-2a8f92`. The assigned worktree was left clean and untouched.

## Scope and files

Documentation only, all new:

- `docs/product/research/basic-wash-readiness-2026-12-23/readiness-matrix.md`
- `docs/product/research/basic-wash-readiness-2026-12-23/owner-decisions.md`
- `docs/product/research/basic-wash-readiness-2026-12-23/publication-dry-run.md`
- `docs/verification/2026-12-23-content-lane-receipt.md`

No code, catalogue, evidence registry, migration, protected path or `project-state.md` change.

## Result

No product or capability is publishable. D-01 to D-05 are all open.

1. The recorded conditioner formula `Z79329/2` (batch `267306`) is a misreading of `C239429/2`
   (`26Z306`). Two separate AI readings of the archived photo agree; a human has not confirmed it.
2. All product photos show shop stock. There is no evidence of which bottles anyone owns.
3. The photographed shampoo is `C240533/1`; the seeded catalogue version rests on `C244837/1`.
4. The rule needs a version-independent evidence record, and none exists.
5. The gate publishes only bundle version `'2'`, and published plans carry no label directions.

## Checks

| Check | Result |
| --- | --- |
| 37 December photo hashes against the manifest | No mismatches (PowerShell, succeeded) |
| Relative links in the three research files | None broken |
| `git diff --cached --check` on the research commit | Passed; Git warned it will convert LF to CRLF |
| Unit, database and build commands | **Not run.** No queue slot requested or granted, no `node_modules`, local Node is 25.1.0 rather than 24.22.3 |

Test names and coverage statements come from reading source.

## Independent review

One read-only AI review agent checked the files against photos, review documents, code and runbook.
It found three high, three medium and several low errors, all in the draft, and confirmed the
conditioner reading. The fixes are in the research commit. I re-checked the packet reproduction, the
review-file answers, the Edge function path and the withdrawal tests myself; some low findings
(printed warning wording) rest on the reviewer's reading. The corrected files were not reviewed again.
This is not the human content review that publication needs.

`docs/DEVELOPER_INSTRUCTIONS.md` and `docs/PHASE_1.md` are marked or written as foundation-phase
documents; the 10 October canonical specification supersedes their scope limits.

## Remaining gates

- Content: D-01 to D-05, a new frozen packet reviewed by two people, then separate approvals for
  publication, any migration, the Edge function deployment and a new build.
- Release: signed-device J-01, all 22 cases **NOT RUN**. Local ledger: 19 PASS, 3 PARTIAL.

## Decisions needed from the owner

See `owner-decisions.md`. First: photograph the owned shampoo and conditioner (front, full back,
barcode, batch). Without that, nothing else can close.

## Proposed merge order

1. These two commits: documentation only, no shared files. Cherry-pick onto the integration branch at
   any point.
2. After a person confirms the `Z79329/2` reading: dated corrections by the owners of the files listed
   in the readiness matrix.
3. After D-01 to D-05: catalogue migration (if needed), then evidence and bundle publication, each
   separately approved.
