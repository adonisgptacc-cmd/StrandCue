# Basic Wash exact-version readiness, 23 December 2026

**Status: research. Nothing here is a review, an approval or a publication.** Release stays HOLD.
Base `df65557`. Companion files: [owner decisions](owner-decisions.md), [publication dry run](publication-dry-run.md).

Label readings below were made by an AI from the archived photos. They need human confirmation.
`D20-nn` are the evidence ids in the [20 December manifest](../physical-labels/2026-12-20-product-review/manifest.json).

## Verdict

No product or capability is publishable. Today generates nothing, which is correct: the bundle is
`draft` with no capability mappings, all six evidence records are `draft`, both capability rows are
`draft`, and D-01 to D-05 are open.

## New findings

1. **The 24 October "Z79329/2" conditioner formula is a misreading.** At 4x enlargement the archived
   photo `2026-10-24-garnier-banana/conditioner-350ml-back-directions-and-ingredients.jpeg`
   (SHA-256 `72ada309…`) prints `F.I.L. C239429/2`, ingredient reference `1199990 B` and batch
   `26Z306` (recorded as `267306`). This matches the December bottle and the web candidate. On that
   reading there is no separate Z79329/2 formulation. The November packets, the December documents
   and the intake that keep it separate inherit the error. The mask batch `287604` likewise reads
   `28Z604` on December photo D20-23. Records outside this lane are unchanged (see below).
2. **The photos show retail stock, not owned bottles.** The December photos show products on a shop
   shelf or held in front of one. They support what a label says, not what anyone owns.
3. **The seeded shampoo version is evidenced by a different formula from the photographed one.**
   Catalogue version `96759932-…` rests on web `F.I.L. C244837/1`. The photographed bottle
   (D20-02/03) prints `C240533/1`.
4. **The seeded versions have no barcode** (`product_versions.barcode` is null in
   `20261012184009_basic_wash_catalogue_seed.sql`).
5. **A published plan will not carry label directions.** The reviewed bundle has no directions or
   warnings field; plan steps read "Use <product>." Directions reach users only through the separate
   product-detail publication (`20261022120000`), which the guidance runbook does not cover.

## Review record: what was actually approved

| Item | Verified | Limit |
| --- | --- | --- |
| Photos | 37/37 December hashes match the manifest; all 10 October and 9 November images appear in their manifests; both reviewers' files embed all 37 December originals | Capture date and owner of the bottles are not established |
| Human A (entered "Lynnette adonis", 21.12.26 18:00) | 21/21 "Accept/adopt" X marks, read from the DOCX | Overall decision, signature and time zone blank; all 21 evidence answers read "nothing" |
| Human B (entered "Marion", 2026.12.21) | 21/21 "Accept/adopt" highlighted, read from the DOCX | Overall decision, signature and all 21 evidence answers blank; no time; no addendum |
| Human A addendum (signed "LSA", 21.12.26 18:34) | 6/6 "Agree", overall "Accept" | Reasons blank; manufacturer response "none"; owned products "Garnier Bannana and shampoo" names no conditioner, size, barcode or formula |
| Later binding `c0ce0185…b47e2d` | Reproduced from `review-packet.md` + `manufacturer-evidence.md` + sorted-key JSON, with LF line endings | Human B has not reviewed it |
| Original packet `770EDFCC…757FCC` | Cited in all three review files; reproduced (4267 bytes) with the recipe below | It is the packet **without** the manufacturer evidence |

To reproduce `770EDFCC…`: take the December `review-packet.md`; replace the two sentences beginning
"Manufacturer evidence was refreshed on 20 December 2026" with "Current web content has not been
refreshed for this intake."; use CRLF line endings and one trailing newline; hash with SHA-256. The
accepted text therefore differs from today's file by that one passage.

Limits on reading those selections:

- Both reviewers chose Accept for questions that had nothing to accept, including the pre-shampoo's
  full ingredient transcription and directions, which the packet marks unavailable. The selections
  cannot be treated as item-by-item verification.
- "Agree" to addendum section 2 (how to resolve the conditioner conflict, or mark it unresolved)
  records no resolution.
- Document metadata shows both Human A files last saved by "ALAIN BARRY ADONIS" and Human B's by
  "Marion Adonis". This proves nothing either way; confirm Human A made their own marks.
- Earlier records name the owner as intended Human B. December's Human B is Marion. Human A is also
  the only named possessor. No person is recorded as content author: the drafts are credited to
  `task-07-draft-research`.

Direction and limits proposed by the packet and not rejected by either reviewer: cleanse then
condition with exact, confirmed, owned versions; no generic fallback; withhold when identity,
ownership, directions or capability is unresolved, substituted or withdrawn; mask and Elvive products
need their own decisions; marketing and repair claims remain unestablished. Neither reviewer gave an
overall approval of the original packet; Human A marked "Accept" on the addendum only.

## Product and capability rows

"Label restrictions" are as printed. "Inputs" are proposals for review, not approved content.

| # | Product or capability | Evidence | Label restrictions | Open owner decision | Proposed publication inputs | State |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Garnier Banana shampoo 350 ml, EAN 3600542342933, C240533/1, ref 1202596 A, batch 26Y800 | D20-02/03 (formula, directions "Squeeze, lather, rinse thoroughly."), D20-04, D20-06, D20-17/18. The recorded 24 ingredient entries are consistent with D20-02 | Do not ingest; keep out of reach of young children without supervision; eyes: rinse immediately and thoroughly | Which formula is the owned bottle (D-01)? | If C240533/1: **new** catalogue version with barcode, label evidence, product-detail directions. If C244837/1: existing `96759932-…` with that bottle photographed | Blocked: version and ownership |
| 2 | Capability `cleanse` | `capability-review.json` row 1: draft, web evidence `1304be5a`, `985e618b` | As row 1 | D-04 | Approved row bound to the version chosen in row 1, with `reviewed` evidence scoped to it | Blocked |
| 3 | Garnier Banana conditioner 350 ml, EAN 3600542342896, C239429/2, ref 1199990 B | D20-07 (formula, batch 26Y800, "Squeeze, lather, rinse thoroughly."), D20-05, D20-16, D20-19; October photo agrees | As row 1 | Owned bottle (D-01); which wording (D-02) | Existing `6ae2cd7a-…` (web formula matches the label), plus barcode | Blocked: ownership and D-02 |
| 4 | Capability `condition` | `capability-review.json` row 2: draft; rationale relies on web wording "massage into wet hair" | As row 1 | D-02 then D-04 | Approved row; rationale and evidence claim matched to the wording chosen in D-02 | Blocked |
| 5 | Rule `basic-wash-cleanse-condition` v1: cleanse before condition | Bundle placeholder, `withdrawn`, no evidence. The shampoo label shows the conditioner as a companion (D20-02); the web shampoo page says follow with conditioner | None of its own | D-05; wording of the reason | A **version-independent** evidence record (`versionIds: []`). None exists, and the gate refuses a rule without one. A version-scoped source does not qualify | Blocked: missing evidence |
| 6 | Ownership (`shelf_match`, confirmed) | None. Addendum wording is ambiguous | n/a | D-01 | Named owner photographs their own bottles and confirms in the app | Blocked |
| 7 | Plain-language reason and unsupported branches | Packet proposal: "Your confirmed shampoo and conditioner support a basic wash sequence. Follow the reviewed directions for each exact version." | No duration, frequency, heat, efficacy or medical claim | Approve or correct | Rule `reason`; note that "reviewed directions" are not shown in the plan (finding 5) | Awaiting review |
| 8 | Garnier Banana multi-use mask 400 ml, EAN 3600542231572, Z70034167/4 | D20-22/23/08/09/10 and the October set. Conditioner use: "apply on wet hair and rinse off"; mask: "leave 3 min & rinse out thoroughly"; leave-in: "a little amount on lengths & tips" | Do not ingest; young children; eyes: rinse immediately and thoroughly | Out of J-01? | None. Outside the Basic Wash route; no mapping proposed | Excluded |
| 9 | Elvive Bond Repair leave-in serum 150 ml, EAN 3600524075583, Z70019647/1 | D20-11 to 15, 25, 29, 30, 37. "Rub two drops…lengths and ends of wet or dry hair" | Eyes: rinse immediately and thoroughly | Out of J-01? | None | Excluded |
| 10 | Elvive Bond Repair Plus conditioner 150 ml, EAN 3600524074807, F.I.L. Z70074308/1 (provisional), ref 1402015 E | D20-31 to 36. Label: **after** Keratin Tightening pre-shampoo and shampoo; leave on three minutes; rinse | Direct eye contact: rinse thoroughly with water | Out of J-01? | None. Depends on row 12, so must not be offered alone | Excluded |
| 11 | Elvive Bond Repair Plus shampoo 200 ml, EAN 3600524074661, F.I.L. Z70074287/1 (provisional), ref 1402014 D | D20-26/27/28. "Apply and massage on hair, then rinse"; pre-shampoo suggested "for optimal results" | Direct eye contact: rinse thoroughly with water | Out of J-01? | None | Excluded |
| 12 | Elvive Keratin Tightening pre-shampoo | D20-28: shelf front only. Size, barcode, formula, directions unknown | Unknown | Supply the full label, or drop | None | Unsupported |

## Decisions D-01 to D-05

As defined in [the 21 December reconciliation](../../../verification/canonical-governance-reconciliation-2026-12-21.md).

| Decision | State | What exists | What closes it |
| --- | --- | --- | --- |
| D-01 exact owned versions, A + B, confirmed shelf match | OPEN | Generic Accept on ownership questions; ambiguous possessor entry | Owned-bottle photos, both reviewers, in-app confirmation |
| D-02 conditioner direction | OPEN | Conflict recorded; addendum gives no resolution | A written choice by both reviewers. Garnier Australia prints "After shampoo, squeeze, lather, rinse thoroughly."; the December source reconciliation says that page alone does not clear the conflict |
| D-03 reviewer identity; six records reviewed | OPEN | Names entered; no time zones or signatures on the originals; all six records `draft` | Full names, author named, per-record decisions |
| D-04 capability mappings | OPEN | Two `draft` rows | Per-row approval naming version id and capability |
| D-05 rule publication | OPEN | Placeholder rule, no evidence | Rule evidence, D-01 to D-04, owner publication approval |

## Corrections needed outside this lane

Not edited here; each needs its file owner. Do not apply before a human confirms finding 1.

- `docs/product/catalogue/basic-wash-v1/intake.json` row `b995c7fe-…`: formula `Z79329/2`.
- The 24 October intake and README, the 16 November packets and reconciliation, and the 20 December
  packet and observations repeat that value. They are historical records: append a dated correction,
  do not rewrite.
- `2026-10-24-garnier-banana/physical-label-intake.json` also records batch `267306` (`26Z306`).
- `docs/state/j01-gates-report-2026-12-14.md` repeats the two-candidate conditioner question.
