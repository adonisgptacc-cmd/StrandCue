# Garnier Banana ZA exact-version review packet — J-01 Basic Wash

**Status:** owner-directed review packet. No production publication. No claim, capability, rule, or product version is approved for publication. Draft evidence remains draft; nothing here marks draft evidence as reviewed or publishes the rule. Production reviewed bundle unchanged.

**Prepared:** 2026-12-14. **Route:** shampoo-then-conditioner basic wash, exact Garnier Ultimate Blends Hair Food Banana 350 ml versions, ZA market. Mask excluded.

---

## 1. What the physical labels and source records establish

### Shampoo

| Attribute | Established value | Source | Confidence |
|---|---|---|---|
| Brand | Garnier Ultimate Blends | Manufacturer page + intake | High |
| Product | Ultimate Blends Hair Food Nourishing Banana Hair Food Shampoo For Dry Hair | Manufacturer en-ZA page | High |
| Variant | Hair Food Banana and Coconut for dry hair | Manufacturer en-ZA page | High |
| Size | 350 ml | Photographed bottle (shelf labels/SKUs) + manufacturer page | High |
| Market | ZA | Manufacturer en-ZA page (`africa.garnier.com/en-za/...`) | High |
| GTIN / EAN-13 | `3600542342933` (check digit valid) | Photographed barcodes / shelf labels (`three-products-barcodes.jpeg`, `shelf-labels-and-skus.jpeg`) | Medium (photo-based; not formulation code) |
| Store SKU | `371332` | Photographed shelf label | Low (store SKU, not GTIN) |
| F.I.L formulation code | `C244837/1` | Manufacturer en-ZA page only | Web-backed only; package-to-page comparison outstanding |
| Formulation code on bottle | Not legible in photos | 16 November photos | Unresolved |
| Barcode on bottle | Photographed | `three-products-barcodes.jpeg` | Photo-based |
| Owner possession | Not established | Packet states photographs do not establish purchase or actual possession | Unknown |

### Conditioner

| Attribute | Established value | Source | Confidence |
|---|---|---|---|
| Brand | Garnier Ultimate Blends | Manufacturer page + October intake | High |
| Product | Ultimate Blends Hair Food Nourishing Banana Hair Food Conditioner For Dry Hair | Manufacturer en-ZA page + October intake | High |
| Variant | Hair Food Banana and Coconut for dry hair | Manufacturer en-ZA page | High |
| Size | 350 ml | Photographed bottle + manufacturer page + October intake | High |
| Market | ZA | Manufacturer en-ZA page | High |
| GTIN / EAN-13 | `3600542342896` (check digit valid) | Photographed barcode (`conditioner-barcode.jpeg`, `three-products-barcodes.jpeg`) | Medium (photo-based; not formulation code) |
| Store SKU | `371632` | Photographed shelf label | Low (store SKU, not GTIN) |
| F.I.L formulation code (photo, 24 Oct) | `Z79329/2` | 24 October label intake (`physical-label-intake.json`) | Photo-based formulation code |
| F.I.L formulation code (web) | `C239429/2` | Manufacturer en-ZA page | Web-backed only |
| Formulation code on 16 Nov bottle | Not legible in photos | 16 November photos | Unresolved |
| Owner possession | Not established | Packet states photographs do not establish purchase or actual possession | Unknown |

### Directions established (manufacturer web, NOT yet approved for photographed bottles)

- Shampoo (manufacturer page, `C244837/1` formula): squeeze, lather, rinse thoroughly; follow with conditioner.
- Conditioner (manufacturer page, `C239429/2` formula): after shampoo, squeeze, massage into wet hair, rinse thoroughly.
- Conditioner (24 Oct photographed `Z79329/2` label): anomalous transcription reads like shampoo directions — conflict to be resolved against original image and manufacturer.

---

## 2. What is still unknown (unresolved) — missing evidence per physical bottle

For each physical Garnier Banana ZA bottle, request only the missing evidence below. Do not request photos, purchase records, or anything beyond these four items per bottle.

### Shampoo — physical bottle (350 ml, photographed 16 November)

| Missing evidence | Established so far | What the owner must supply |
|---|---|---|
| Owner confirmation | Photographed bottle shows front + barcode; possession not established | Confirm they have this physical shampoo bottle |
| Readable full back label | Front label visible; full back label (formulation code, ingredients, directions) not legible in photos | A readable full back label of the physical bottle |
| Barcode | EAN-13 `3600542342933` photographed on bottle/shelf (check digit valid) | Confirm the barcode reads `3600542342933` on the physical bottle |
| Formulation code | Manufacturer page only: `C244837/1`; not legible on the bottle in photos | The formulation code as printed on the physical bottle (confirm or correct `C244837/1`) |

### Conditioner — physical bottle (350 ml, photographed 16 November)

| Missing evidence | Established so far | What the owner must supply |
|---|---|---|
| Owner confirmation | Photographed bottle shows front + barcode; possession not established | Confirm they have this physical conditioner bottle |
| Readable full back label | Front label visible; full back label (formulation code, ingredients, directions) not legible in photos | A readable full back label of the physical bottle |
| Barcode | EAN-13 `3600542342896` photographed on bottle/shelf (check digit valid) | Confirm the barcode reads `3600542342896` on the physical bottle |
| Formulation code | Two candidates: photo-backed `Z79329/2` (24 Oct intake) vs web-backed `C239429/2`; neither confirmed on the 16 Nov bottle | The formulation code as printed on the physical bottle (resolve which candidate matches, or neither) |

### Conditioner direction conflict — resolve against the physical label for the exact version

The 24 October photographed conditioner label transcription reads like shampoo directions. The exact-version conditioner direction ("after shampoo, squeeze, massage into wet hair, rinse thoroughly") comes from the manufacturer page for `C239429/2`, not from the photographed bottle. Human A and Human B must resolve this conflict against the original image and the manufacturer, for the exact version confirmed on the physical bottle, before any executable step is written.

---

## 3. Evidence confirming (or not) that the test owner actually has these versions

**No evidence currently confirms the test owner owns or possesses either version.**

- The intake record (`docs/product/catalogue/basic-wash-v1/intake.json`) for the shampoo row explicitly states: "Possession unknown - do not claim the owner possesses or can test this product."
- The review packet states: "The photographs do not establish purchase or actual possession for a trial owner."
- The wire journey fixture uses synthetic version IDs (`66666666-...` shampoo, `77777777-...` conditioner) with `owned: true` in test fixtures only — these are stand-ins, not production catalogue rows, and confirm nothing about real ownership.
- Both product rows in the intake have `gtin: null` and `labelImageRefs: []` — no barcode or label image linked in the catalogue.
- Real ownership can only be established through `shelf_match` with `p_confirmed: true` by the named owner against exact version IDs, after version matching is resolved.

---

## 4. Exact directions, capability mappings, and Basic Wash rule claims for sign-off

All items below are **unverified draft claims** — none is approved, none is published, and none may support production content until Human A and Human B sign off.

### Exact directions needing sign-off (Human A + Human B)

| Step | Exact wording (draft) | Version it must apply to | Status |
|---|---|---|---|
| Shampoo | "squeeze, lather, rinse thoroughly; then follow with conditioner" | Shampoo exact version (formulation code to be confirmed on physical bottle) | Pending |
| Conditioner | "after shampoo, squeeze, massage into wet hair, rinse thoroughly" | Conditioner exact version (formulation code to be confirmed on physical bottle) | Pending |

The conditioner direction conflict (24 October photographed `Z79329/2` label transcription reads like shampoo directions) must be resolved against the original image and the manufacturer, for the exact version confirmed on the physical bottle, before any executable step is written.

### Capability mappings needing sign-off

The basic_wash rule requires two capabilities in order:
- `cleanse` (shampoo) — required, ordered before `condition`
- `condition` (conditioner) — required

| Capability | Mapped version (exact, unresolved) | Supporting evidence (draft) | Decision needed |
|---|---|---|---|
| `cleanse` | Shampoo exact version (formulation code `C244837/1` unconfirmed on bottle) | Evidence record `1304be5a...` (draft, T5, manufacturer) | Approve mapping + reviewer |
| `condition` | Conditioner exact version (formulation code `Z79329/2` or `C239429/2` unconfirmed on bottle) | Evidence record `c74677b0...` (draft, T5, manufacturer) | Approve mapping + reviewer |

All six evidence records in `docs/product/evidence/basic-wash-v1/evidence-registry.json` are `status: "draft"` with `reviewedAt: null`, `reviewedBy: null`. None may support published content until reviewed.

### Basic Wash rule claims needing sign-off

- Rule `basic-wash-cleanse-condition`, version `1`: `cleanse` before `condition`, no tool required. Status `published` in draft fixtures only — not in production.
- Fail-closed behavior: exact version unresolved → `content_pending`/`needs_input`, no Start action, no generic product-category fallback.
- No duration, frequency, treatment, heat setting, efficacy outcome, purchase recommendation, or medical claim is supported.

---

## 5. Human decisions still to record (two-person gate)

The draft packet identified Lynette Adonis as intended Human A and described the owner as Human B, followed by a name clarification. These are role assignments, not approvals. Before publication, record verified names and independent decisions on each identity, source direction, safety boundary, user-facing reason, and negative branch. Bind both decisions to the final packet digest and date. AI assistance cannot sign for either person.

| Review item | Human A (author) decision | Human B (independent reviewer) decision | Status |
|---|---|---|---|
| Shampoo exact version and owned status | Pending | Pending | Blocked |
| Conditioner exact version and owned status | Pending | Pending | Blocked |
| Shampoo direction applies to photographed version | Pending | Pending | Blocked |
| Conditioner direction conflict resolved | Pending | Pending | Blocked |
| Safety, plain-language reasons and unsupported branches | Pending | Pending | Blocked |

**Named roles:**
- **Human A (author):** Lynette Adonis (intended; name to be verified on final packet)
- **Human B (distinct independent reviewer):** the owner (name clarification pending; must be distinct from Human A)

---

## 6. Exit conditions for this packet

Publication, production capability mappings, and Android J-01 remain separate work after:

1. Exact-version matching resolved for both shampoo and conditioner (package-to-page formulation comparison).
2. Both versions confirmed owned by the named test owner (`shelf_match`, `p_confirmed: true`).
3. Human A and Human B record independent decisions on all five review items above.
4. Directions confirmed attributable to the exact photographed versions; conditioner direction conflict resolved.
5. Six evidence records moved from `draft` to `reviewed` with named author + reviewer and dates.
6. Capability mappings (`cleanse`, `condition`) approved against exact version IDs.
7. Basic wash rule bound to exact versions and published (separate approved publication step).

Until 1–7 are complete, the route stays fail-closed: `content_pending`/`needs_input`, no Start action, no generic product-category fallback.
