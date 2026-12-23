# Basic Wash: decisions needed today

Edit this file, or copy it. Write `unknown` rather than guessing. Filling it in publishes nothing.

## 1. Material to collect (owner of the bottles)

For the shampoo and conditioner **you own** (not shop stock), photograph:

- [ ] front, with size
- [ ] full back label, sharp enough to read `F.I.L.`, the ingredient reference and "How to use"
- [ ] barcode
- [ ] batch number

| | Shampoo | Conditioner |
| --- | --- | --- |
| Named owner | | |
| Barcode (expected 3600542342933 / 3600542342896) | | |
| F.I.L. as printed | | |
| Ingredient reference | | |
| "How to use", copied exactly | | |

## 2. Decisions

**D-01 shampoo version** (tick one)
- [ ] My bottle reads `C240533/1`: add it as a new catalogue version. This needs an intake change and a migration, and the migration needs your separate approval.
- [ ] My bottle reads `C244837/1`: use the existing version.
- [ ] Other: ______
- [ ] I do not own it yet. Basic Wash stays blocked.

**D-01 conditioner version**
- [ ] My bottle reads `C239429/2`: use the existing version.
- [ ] Other: ______
- [ ] I do not own it yet. Basic Wash stays blocked.

**The Z79329/2 correction.** Open the October back-label photo. It reads:
- [ ] `C239429/2` (confirms the finding; correct the intake and add dated corrections)
- [ ] `Z79329/2`
- [ ] cannot tell

**D-02 conditioner direction** (both reviewers)
Weigh before choosing: Garnier Australia prints "After shampoo, squeeze, lather, rinse thoroughly."
(same ingredient names, no F.I.L. code retrieved). The December `basic-wash-source-reconciliation.md`
says the wording is unresolved and should not be cleared from that page alone.

- [ ] A. Quote the label: "Squeeze, lather, rinse thoroughly." Attribute it to the package. Do not add "massage" or "after shampoo". *(Suggested: it is what the photographed bottle says and adds nothing. Confirm your own bottle says the same.)*
- [ ] B. Use the Garnier South Africa web wording (massage into wet hair after shampoo, rinse). Reason it applies to this bottle: ______
- [ ] C. Hold until Garnier South Africa answers. The enquiry is drafted in `basic-wash-source-reconciliation.md`. Sending it needs your approval.

**D-03 people**

| Role | Full name | Time zone | Confirms they made their own marks |
| --- | --- | --- | --- |
| Author (wrote or adopts the content) | | | |
| Independent reviewer (a different person) | | | |

**D-04 capability mappings** (each: approve / reject / insufficient)

| Version id (change if D-01 adds one) | Capability | Author | Reviewer |
| --- | --- | --- | --- |
| `96759932-6d87-56c2-8165-8f95260447f4` (shampoo, C244837/1) | cleanse | | |
| `6ae2cd7a-2d89-5d16-a07d-36ca44139c59` (conditioner, C239429/2) | condition | | |

**D-05 rule**
- Order "cleanse, then condition": [ ] approve [ ] reject
- Source that supports the order in general, not only for one version: ______
  (If there is none, decide whether you want an engineering change to the evidence gate. That is a separate reviewed change.)
- Reason shown to the user. Proposed: "Your confirmed shampoo and conditioner support a basic wash sequence." The packet's second sentence refers to reviewed directions that the plan does not show.
  - [ ] approve [ ] correct to: ______

**Label directions in the app**
- [ ] A plan that names the products without directions is acceptable for J-01.
- [ ] Directions must be visible: publish them through product detail (separate approval).

**Scope**
- [ ] Mask, serum and all Elvive products stay out of J-01.

**Label photos as evidence.** Every evidence record needs a source address.
- [ ] Address to use for the committed label photo: ______

## 3. Sign-off (after section 2)

The accepted packet (`770EDFCC…`, see the readiness matrix) contains no manufacturer evidence, and the
independent reviewer has not seen it. Freeze one new packet containing these answers, the photos and the draft
evidence records, record its SHA-256, and have both people review that exact file.

| | Author | Independent reviewer |
| --- | --- | --- |
| New packet SHA-256 | | |
| Overall: accept / revise / reject | | |
| Reasons | | |
| Signature | | |
| Date and time with offset (e.g. +02:00) | | |
