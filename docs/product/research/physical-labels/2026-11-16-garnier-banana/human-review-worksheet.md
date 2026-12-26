# Basic-wash Human A/B review worksheet

**Uncompleted template — no approval recorded.** Review the [draft packet](basic-wash-review-packet-draft.md) and the [image manifest](manifest.json). The packet file's SHA-256 at preparation is `B9DB304638E06DEF51265A0D39BFA916B25FEFE33CE8A2406252D22EA5D76822`. If the packet changes, recompute the digest and repeat decisions on the new version. This worksheet alone does not publish a rule.

## Scope and evidence check

- Route under review: shampoo then conditioner for one narrow basic-wash cohort; no mask, heat, treatment, efficacy, medical or purchase claim.
- Shampoo photo evidence: `shampoo-front.jpeg`, `three-products-barcodes.jpeg`, `shelf-labels-and-skus.jpeg`; photographed EAN-13 `3600542342933`. Manufacturer-page draft F.I.L. `C244837/1` is **not yet matched** to the photographed bottle.
- Conditioner photo evidence: `conditioner-front.jpeg`, `conditioner-barcode.jpeg`, `three-products-barcodes.jpeg`; photographed EAN-13 `3600542342896`. October photo-backed draft F.I.L. `Z79329/2` and web-backed draft F.I.L. `C239429/2` remain separate pending comparison.
- The November photos show a retail display. Record the proposed trial owner's actual possession separately; a shelf photo is not proof of ownership.

## Human A — source adoption or correction

**Name and role:** ____________________  **Date/time (with zone):** ____________________

For each row, mark **adopt**, **correct** or **reject** and cite the exact image/page plus any correction. Blank means pending.

| Decision | A result | Source and correction |
| --- | --- | --- |
| Exact shampoo identity and formulation match to `C244837/1` | Pending | |
| Exact conditioner identity: `Z79329/2`, `C239429/2`, or neither | Pending | |
| Which exact bottles the trial person possesses | Pending | |
| Shampoo directions apply to that exact version | Pending | |
| Conditioner direction conflict resolved from label/manufacturer | Pending | |
| Plain-language reason, safety boundaries and unsupported branches | Pending | |

**Human A decision on the entire packet:** Pending / revise / reject. **Packet SHA-256 checked:** ____________________  **Signature/record reference:** ____________________

## Human B — independent source and safety review

**Name and role:** ____________________  **Date/time (with zone):** ____________________

Human B must be a different real person, independently inspect original-resolution images and manufacturer material, and record a decision on the exact packet digest. Do not copy Human A's conclusions without source checking.

| Decision | B result | Independent evidence, disagreement or condition |
| --- | --- | --- |
| Shampoo version and barcode binding | Pending | |
| Conditioner version and barcode binding | Pending | |
| Trial ownership evidence | Pending | |
| Both directions and any label/manufacturer conflict | Pending | |
| Safety, alternatives, fail-closed and no-marketing-claim wording | Pending | |

**Human B decision on the entire packet:** Pending / revise / reject. **Packet SHA-256 checked:** ____________________  **Signature/record reference:** ____________________

## Publication gate

The content operator may prepare exact catalogue version IDs, capability mappings and a typed basic-wash rule **only after** both reviewers accept the same final digest and all version/ownership/direction rows are resolved. Run supported, unknown, wrong-version and withdrawn regression fixtures. A separate governed publication approval and receipt are required before the app may execute the rule. Until then, the production bundle remains draft and Today must fail closed.
