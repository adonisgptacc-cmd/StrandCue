# Basic-wash source and content review packet — draft

**Prepared:** 26 November 2026. **Status:** Owner-directed HOLD on Human A/B review, publication and release decision; no claim, capability, rule or product version is approved for publication. The recovered photographs and provenance remain archived. Coding may continue with synthetic test fixtures; resume this packet only on a later owner instruction. **Scope:** a shampoo-then-conditioner wash using exact Garnier Banana 350 ml versions; the 400 ml mask is excluded.

## Evidence and version candidates

| Item | Physical evidence | Earlier manufacturer-backed candidate | Decision needed before binding |
| --- | --- | --- | --- |
| Shampoo | [Front](shampoo-front.jpeg), [barcodes](three-products-barcodes.jpeg), [shelf labels](shelf-labels-and-skus.jpeg): 350 ml, EAN-13 `3600542342933` (check digit valid). | [Existing intake](../../../catalogue/basic-wash-v1/intake.json) and [Garnier ZA shampoo page](https://africa.garnier.com/en-za/about-our-brands/ultimate-blends-hub/ultimate-blends/hair-food/ultimate-blends-hair-food-banana-shampoo): 350 ml, F.I.L. `C244837/1`, no catalogue barcode. Manufacturer page was reachable on 26 November 2026. | Is the photographed bottle the exact `C244837/1` formulation? The photos do not show a legible formulation code or full back label. Keep version matching **unresolved**. |
| Conditioner | [Front](conditioner-front.jpeg), [barcode](conditioner-barcode.jpeg), [trio barcodes](three-products-barcodes.jpeg): 350 ml, EAN-13 `3600542342896` (check digit valid). | [24 October label intake](../2026-10-24-garnier-banana/physical-label-intake.json) records photographed F.I.L. `Z79329/2` with the same GTIN. The [Garnier ZA conditioner page](https://africa.garnier.com/en-za/about-our-brands/ultimate-blends-hub/ultimate-blends/hair-food/ultimate-blends-hair-food-banana-conditioner) describes F.I.L. `C239429/2` on its indexed page, a distinct web-backed draft. | Does the 16 November bottle match the October `Z79329/2` version? Matching GTIN alone does not establish formulation identity. Do not merge it with the web-backed `C239429/2` draft. |

The 16 November photos show a retail display and shelf identifiers (`371332` shampoo, `371632` conditioner). Those identifiers are store SKUs, not GTINs. The photographs do not establish purchase or actual possession for a trial owner. The [source reconciliation](reconciliation.md) records the full version comparison.

## Narrow proposed directions, subject to version and human review

1. The [Garnier ZA shampoo page](https://africa.garnier.com/en-za/about-our-brands/ultimate-blends-hub/ultimate-blends/hair-food/ultimate-blends-hair-food-banana-shampoo) gives a squeeze, lather and thorough-rinse instruction, followed by conditioner. This is source wording for its web-described `C244837/1` formula; it is **not yet approved** as a direction for the photographed bottle.
2. The [Garnier ZA conditioner page](https://africa.garnier.com/en-za/about-our-brands/ultimate-blends-hub/ultimate-blends/hair-food/ultimate-blends-hair-food-banana-conditioner) says to use it after shampoo, massage into wet hair and rinse. Its indexed page describes `C239429/2`. The 24 October photographed conditioner `Z79329/2` has an anomalous label transcription that reads like shampoo directions; Human A and Human B must resolve the conflict against the original image and manufacturer before any executable step is written.
3. No duration, frequency, treatment, heat setting, efficacy outcome, purchase recommendation or medical claim is supported by this packet. The mask is not part of this route.

## Fail-closed behavior to review

- Exact version unresolved, not owned, withdrawn, or substituted: `content_pending` or `needs_input`; no Start action and no generic product-category fallback.
- Directions conflict or cannot be attributed to the exact version: no executable wash plan; state the missing evidence plainly.
- A product can be recorded as used without inferring that it satisfies an unreviewed capability.
- No claim that manufacturer marketing language proves an outcome for this person.

## Human decisions still to record on the final packet

The owner identified Lynette Adonis as intended Human A in the 17 November discussion and described the owner as Human B, followed by a name clarification. Those are role assignments, not approvals of this exact draft. Before publication, record the verified names and independent decisions on each identity, source direction, safety boundary, user-facing reason and negative branch. Bind both decisions to the final packet digest and date; reject or revise any unresolved row. AI assistance cannot sign for either person.

| Review item | Human A source adoption / correction | Human B independent decision | Status |
| --- | --- | --- | --- |
| Shampoo exact version and owned status | Pending | Pending | Blocked |
| Conditioner exact version and owned status | Pending | Pending | Blocked |
| Shampoo direction applies to photographed version | Pending | Pending | Blocked |
| Conditioner direction conflict resolved | Pending | Pending | Blocked |
| Safety, plain-language reasons and unsupported branches | Pending | Pending | Blocked |

**Exit for this draft:** reviewers receive one concrete source packet. Publication, production capability mappings and Android J-01 remain separate work after the exact-version and two-person gates are met.
