# Basic Wash human review reconciliation, 23 December 2026

**Status: DRAFT. Nothing is approved for publication. Release HOLD.**
The 23 December snapshot is retained below with a dated update for the returned conditioner forms.
It was prepared by an AI assistant, which cannot sign for any reviewer or owner.

Sources are in [the 20 December review folder](../product/research/physical-labels/2026-12-20-product-review/):
`review-packet.md`, `manufacturer-evidence.md`, `basic-wash-source-reconciliation.md` and `human-reviews/`.

## What was checked today

| Check | Result |
| --- | --- |
| 37 photographs against `manifest.json` SHA-256 | All match |
| Manufacturer binding `c0ce0185…` recomputed from the three bound files | Matches |
| Human B highlighting in the original `.docx` | 21 highlighted "Accept/adopt" answers, matching the extracted JSON |
| Original packet digest `770EDFCC…` | **Not reproduced** from any file or committed revision of the packet in this repository |
| Newer review records on another branch | None found (last change `81c9b11`) |

## Reviews completed

| Record | Who | What it says | What it lacks |
| --- | --- | --- | --- |
| Original packet, 21 questions | Human A, entered as "Lynnette adonis", 21.12.26 18:00 | Accept/adopt on all 21 | Overall decision, signature, time zone, reasons (evidence fields read "nothing") |
| Original packet, 21 questions | Human B, "Marion", 2026.12.21 | Accept/adopt on all 21 | Overall decision, signature, time, time zone, reasons |
| Manufacturer addendum, 6 sections | Human A, "Lynette Adonis", signed LSA, 21.12.26 18:34 | Agree on all six, Accept overall | Time zone, reasons; manufacturer response "none" |
| Manufacturer addendum | Marion Adonis, signed Marion, 24.12.26 16:03 SAST | Agree on all six, Accept overall | All reasons blank, manufacturer response blank, Elvive ownership lacks exact versions |

The packet Human A and B answered predates the manufacturer comparison. Both returned addenda record answers to that comparison. Human A's name is spelled two ways and needs one confirmed spelling.
Human A is also the person named as product owner, so only Human B is independent of the
ownership claim.

## Decisions by topic

| Topic | Resolved | Unresolved |
| --- | --- | --- |
| Exact shampoo version | Both accepted the photographed candidate: 350 ml, EAN 3600542342933, F.I.L. C240533/1. A agreed to keep it apart from web `C244837/1` | B now agrees to keep the candidates separate. No ingredient comparison or confirmation of an owned bottle version supplied |
| Exact conditioner version | Both accepted 350 ml, EAN 3600542342896, F.I.L. C239429/2 | Same ownership confirmation. Earlier `Z79329/2` record stays separate |
| Manufacturer directions, shampoo | Package text "Squeeze, lather, rinse thoroughly" accepted by both | Named source to publish from (package or manufacturer page) |
| Manufacturer directions, conditioner | Completed 24 December. Both signed forms select package source P and �Squeeze, lather, rinse thoroughly�, with reasons | No timing or wet-hair instruction adopted. Final packet and publication gates remain open |
| Owner possession | The addendum names Human A as owner; A wrote "Garnier Bannana and shampoo" | No version, formula or barcode per bottle; second item does not identify a brand. No bottle photograph tied to the owner |
| Catalogue matching | None | No confirmed `shelf_match` by the owner |
| Evidence records | None | All six in `evidence-registry.json` are `draft`, `reviewedBy: null` |
| Capability mappings | Both ticked the packet's capability and sequence question | Both rows of `capability-review.json` are `draft`; no decision names an exact version ID |
| Rule publication | None | `CURRENT_REVIEWED_BUNDLE` is `draft`, no capabilities, rule `withdrawn`. No owner publication authorization exists |

### Catalogue gap found while reconciling

The catalogue intake, snapshot, evidence registry and capability review bind the shampoo to
version `96759932-6d87-56c2-8165-8f95260447f4`, which is the web formula `C244837/1`.
The photographed bottle is `C240533/1`, and no catalogue version exists for it. That version,
its evidence and its `cleanse` mapping must be created and reviewed; the existing ones must
not be reused. The conditioner version `6ae2cd7a-2d89-5d16-a07d-36ca44139c59`
(`C239429/2`) matches the photographed formula but has no barcode recorded.

## Publication package (draft, for owner authorization)

Nothing below is applied. It becomes a change set only when section A is complete.

### A. Required from people, in order

1. **Conditioner direction.** Route chosen by the owner on 23 December 2026: both reviewers,
   separately, in writing and with a reason, adopt one named source's exact wording. Use the
   [blank decision form](../product/research/physical-labels/2026-12-20-product-review/conditioner-direction-decision.md).
   **Completed 24 December.** Both returned forms meet the agreed source, wording, reason, signature and date requirements. See the [decision receipt](../product/research/physical-labels/2026-12-20-product-review/human-reviews/conditioner-decisions-2026-12-24/README.md).
2. **Human B addendum received 24 December.** Six Agree marks, Accept overall, signed and dated. Reasons and additional evidence remain blank. Historical comparison binding `c0ce0185ddc63e07b7beca89349ea0f81f0262385269b253c853ce5a98b47e2d`.
3. **Owner possession:** for each bottle, F.I.L. code and barcode read from the bottle, with a
   date and time zone.
4. **A final packet** containing the resolved wording, one digest, and both reviewers' signed
   overall decisions against that digest. The `770EDFCC…` answers do not transfer to it.
### B. Changes to prepare once A is complete

| # | Artifact | Change |
| --- | --- | --- |
| 1 | `catalogue/basic-wash-v1/intake.json` and snapshot | Add shampoo version `C240533/1` (barcode 3600542342933); record barcode 3600542342896 on the conditioner version |
| 2 | `evidence/basic-wash-v1/evidence-registry.json` and its runtime copy `apps/mobile/src/guidance/evidence-registry.ts` | Package-label evidence for both versions; mark reviewed only with the real reviewer, date and reason |
| 3 | `capability-review.json` and its runtime copy `apps/mobile/src/guidance/capability-review.ts` | `cleanse` on the new shampoo version, `condition` on the conditioner version; both still name the web formula `96759932…` |
| 4 | `guidance/reviewed-bundle.ts` | A **new** bundle version with the two capability entries and rule `basic-wash-cleanse-condition`, published, citing the evidence; version `2` is not edited in place |
| 5 | `tests/domain/recommendations/` | Fixture for the rule: supported pair, unknown version, wrong version, withdrawn |
| 6 | Hosted catalogue and Edge function | Only after separate authorization |

**Catalogue match** comes after row 6, not before: once both versions exist on the target
backend, the owner confirms both bottles in the app (`shelf_match`). No plan can use them, and
no J-01 case that needs a plan can run, until then.

Not in scope: mask, Elvive products, heat, treatment, efficacy, medical or purchase claims.

### C. Owner publication authorization (to be completed by the owner)

> I authorize publication of Basic Wash bundle version ____ with final packet digest
> ________________, shampoo version ________________ and conditioner version
> ________________, to ____________ (environment).
>
> Name: ____________  Date, time and time zone: ____________  Signature: ____________

A blank or partly completed block is not authorization. Authorization to publish does not
authorize a push, deployment, signed build or release.

## 24 December returned conditioner forms

Both source forms are archived with hashes and literal decision transcriptions. D-02 is complete. Both reviewers deny bottle ownership. Marion supplies a date and SAST with no signing time. The agreed decision rule is met. Human B manufacturer addendum, exact-version ownership, final packet signatures and publication remain open. Publication, signing and deployment remain on hold.

## 24 December Human B manufacturer addendum received

[Returned form and receipt](../product/research/physical-labels/2026-12-20-product-review/human-reviews/marion-manufacturer-addendum-2026-12-24/README.md). Marion names Elvive shampoo and conditioner as owned, without versions. This supplies no Garnier ownership confirmation. The addendum receipt gate is complete. Exact evidence and final packet approvals remain open.
