# Basic Wash publication dry run

Local only. No step here publishes, migrates a hosted database or changes `CURRENT_REVIEWED_BUNDLE`
on an integration branch. Checked by reading
[the runbook](../../../runbooks/guidance-content-publication.md) and the code at `df65557`.
**Only step 0 has been run.**

## Where the runbook and the code differ

| # | Runbook says | Code requires | Effect |
| --- | --- | --- | --- |
| R1 | Add the capability to `reviewed-bundle.ts` | Also an `approved` row in the capability review (JSON and `capability-review.ts`) and `reviewed` records in the evidence registry (JSON and `evidence-registry.ts`) | Following the runbook alone is refused |
| R2 | Every published rule needs evidence | That evidence must be version-independent (`versionIds: []`) | No such record exists |
| R3 | Publish a new version; never edit published content | The gate publishes only bundle `version: '2'` | After one publication there is no next version without a code change. Withdrawals are keyed by `(bundle_id, version)`, so a full withdrawal of `'2'` also blocks corrected content under `'2'`. Decide before the first publication |
| R4 | A recorded withdrawal stops affected plans | A material-change row only marks runs created at or before `effective_at`. Ready plans are made by the `today-guidance` Edge function from the bundle it was deployed with; the app also compiles the bundle for preview and restore | A function still holding the old bundle can create new plans afterwards. Use `infinity` when content must stop |
| R5 | Silent on catalogue rows | The version id must exist in the catalogue; seeded versions have no barcode | A C240533/1 shampoo needs intake, compile, migration (protected path), a row in the evidence `inventory.json` and its own evidence records |
| R6 | Silent on tests | `guidance-governance.test.ts`, `guidance-research.test.ts` (draft records, draft author), `today-guidance-service.test.ts` (production bundle gives `content_pending`), the "production reviewed registry" tests and the capability-review test expect draft, empty content | Publication must update them in the same reviewed change |
| R7 | Silent on directions | No directions field in the bundle | See readiness finding 5 |
| R8 | Reviewer must be named | Placeholder names are rejected on evidence records; bundle and entry reviewer need only be non-empty and differ from the author | `unassigned-draft-reviewer` is stopped by `draft` status, not by name. Check names by eye |

## Steps

Stop at the first failure. PowerShell, from the worktree root.

**0. Source integrity** (no dependencies). Expected: no output. Run on 23 December: no mismatches.

```powershell
$d='docs/product/research/physical-labels/2026-12-20-product-review'; (Get-Content "$d/manifest.json" -Raw | ConvertFrom-Json).files | Where-Object { (Get-FileHash -LiteralPath "$d/$($_.file)").Hash -ne $_.sha256 } | ForEach-Object file
```

**1. Baseline gate tests.** Needs the coordinated queue slot, Node 24.22.3 and this worktree's own
`node_modules`.

```powershell
npm ci
```

```powershell
npx vitest run tests/domain/guidance tests/domain/recommendations tests/tooling/guidance-governance.test.ts tests/tooling/guidance-research.test.ts --maxWorkers=1
```

**2. Freeze the reviewed packet** from [owner-decisions.md](owner-decisions.md) and record its hash.
Stop if any of D-01 to D-04 is open.

**3. Candidate branch** (never the integration branch before approval): catalogue change if D-01 needs
it; evidence records to `reviewed` with real names and offset timestamps; the rule evidence record;
capability rows to `approved`; bundle entries; rule `published`; `authoredBy` and `reviewedBy`
different people.

**4. Fixtures, written first:** the published bundle passes `validatePublishedBundle` with the checked-in
registry and review; the two exact versions yield cleanse then condition; every negative below.

**5. Run** step 1 again, then `npm run verify`. Publication also needs a new app build and a
`today-guidance` Edge function deployment, each separately approved.

**6. Local withdrawal rehearsal** on a disposable stack (queue slot): prepare a plan, confirm one step,
record the `infinity` row, check refusal and preserved history, delete the row.

**7. Independent content review** of the diff. Publication, migration, Edge function deployment and hosted
withdrawal rows each need separate owner approval.

## Negative and withdrawal scenarios

"Existing coverage" names a test or dated local record on synthetic content. **None was run by this
lane, and none covers the real candidate content.** "Add" means write it in step 4.

| # | Scenario | Expected | Existing coverage |
| --- | --- | --- | --- |
| N1 | Current checked-in bundle | Refused: draft | `reviewed-content.test.ts` "production reviewed registry" |
| N2 | Marked published, evidence still draft | Refused | "refuses draft evidence" |
| N3 | Capability row draft, or approved by its author | Refused | "not approved", "approved by its own author" |
| N4 | Rule with no evidence, or version-scoped evidence | Refused | "published rule with no evidence", "scoped to one version rather than to the rule itself" |
| N5 | Evidence for another market or version | Refused | "another market", "claim scope" |
| N6 | Future-dated or placeholder review | Refused | "review is in the future", evidence schema tests |
| N7 | Owned item is the other shampoo formula | No plan, no substitution | J-01 wrong-version case, synthetic. **Add** one with the two real ids |
| N8 | Unknown, unmatched or unconfirmed item | Unsupported, no Start | J-01 unknown-product case, synthetic |
| N9 | Only shampoo, or only conditioner | No complete plan | **Add** |
| N10 | Mask or Elvive item on the shelf | Never supplies `cleanse` or `condition` | **Add** |
| N11 | Offline or response lost | No duplicate record | J-01 local records, 22 and 23 December |
| W1 | Capability entry `withdrawn` in a published bundle | Whole bundle refused | "withdrawn capability entry" |
| W2 | Rule `withdrawn` in a published bundle | Refused | "withdrawn rule" |
| W3 | Evidence record `withdrawn` | Refused | "refuses withdrawn evidence" |
| W4 | `infinity` row, plan not started | Start refused | J01-10; `protocol-executions.test.ts` |
| W5 | `infinity` row, plan running | Resume and confirm refused; pause, skip, stop work; confirmed steps kept | Database test: confirm, resume, pause, stop. Skip only in the UI test `protocol-extra-use-and-withdrawal.test.tsx` |
| W6 | Material-change row | Earlier plans stale; finished ones unchanged | Database test covers only a plan prepared **after** the change. **Add** both expectations |
| W7 | Function with the old bundle creates a plan after a material-change row | Plan is **not** stale (R4) | **Add**, and decide |
| W8 | Row deleted | Plans usable again | **Add**: rows are only deleted in test cleanup |
| W9 | Owner B asks about owner A's run | Nothing disclosed | `protocol-executions.test.ts`, the withdrawn-content test |

W1 is strict: withdrawing one entry inside a published bundle refuses the whole bundle, so both
products stop. The runbook's per-entry wording does not say this.
