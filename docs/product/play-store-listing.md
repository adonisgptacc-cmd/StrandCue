# StrandCue — Play Store listing

**Status:** Draft — not ready for submission

**Source of truth:** this file. `apps/mobile/app.json` is wired with the short description
only when the listing is submitted.

**Reason for the draft status:** the production reviewed bundle `today-core-guidance` v2 is
still draft with empty capabilities (`docs/product/canonical-to-current-gap-2026-11-25.md:16`;
`apps/mobile/src/guidance/reviewed-bundle.ts:25-27,41`), so the present-tense claims in
"WHAT IT DOES FOR YOU" and "BUILT DIFFERENTLY" are not yet supported by a tested release.
See the claim-verification table below.

**Governance:** the nine content rules in
`docs/superpowers/specs/2026-12-05-strandcue-voice-and-positioning-design.md` §5 apply to this
copy in full. No efficacy, diagnosis, causal, purchase or shame claim is permitted, and no
unfinished capability may be presented as available.

## Short description

Your hair’s story. Your products. Your next best step.

## Full description

Your hair has a history: the colour, the salon visits, the heat, the products, everything that changed. Keeping that straight is harder than it sounds. StrandCue remembers all of it, so you can decide what to do next.

**WHAT STRANDCUE KNOWS**

• **Your Hair Passport** — your pattern, how your hair feels, what matters to you, and what you are working towards.
• **Your colour and treatments** — every relaxer, colour, braiding and salon visit, with the date and where on your head it was.
• **My Shelf and My Tools** — the products and tools you actually own, down to the exact version, so a plan only uses what you already own.
• **Your history** — every change kept with its date, and every correction kept alongside what was true before.

**WHAT IT DOES FOR YOU**

• **Today’s check-in** — tell StrandCue how your hair looks and feels right now, how much time you have, and what you want today.
• **A plan you can read** — the steps, the products and tools it would use, the reasons, what it does not know, and what you could do instead.
• **Execution you confirm** — mark what you actually did. A plan never becomes history until you say so.
• **Cue Checks** — say how your hair felt afterwards. StrandCue keeps your own observations, with honest counts, and never claims a product caused a result.

**BUILT DIFFERENTLY**

StrandCue is private. Your record belongs to you: export it or delete it whenever you want. It uses reviewed product information, keeps "unknown" as an honest answer, prefers what you already own, and never invents a fact. It’s cosmetic hair care. No diagnosis. No prescriptions. No promised results.

For adults in South Africa. Technical alpha — an authorised testing link will appear on strandcue.co.za when it is ready.

## Claim verification

Every present-tense capability claim in the full description, checked against
`docs/product/full-product-capability-matrix.md`. "Supported today" means the mechanism exists
**and** a tested release supports the claim as written.

| Claim | Requirement | Matrix status | Supported today |
|---|---|---|---|
| Hair Passport: pattern, how the hair feels, what matters, what you are working towards | HP-01 | Partial | Yes — the fields exist and are editable in the app |
| Every relaxer, colour, braiding and salon visit, with the date and where on your head it was | HP-02 | Implemented | Yes — 14 named service types plus a named `other` service (15 in total), each with an occurrence date and region/segment zones |
| Products and tools you own, down to the exact version | SH-01, SH-05, TL-01 | Implemented / Partial / Implemented | Yes — owner records carry the product and tool version |
| A plan only uses what you already own | TD-02 | Partial | Mechanism yes — the prepared input is the available Shelf and Tools; reviewed production content is still draft |
| Every change keeps its date; every correction keeps what was true before | HP-03 | Implemented | Yes — revision history and correction audit |
| Today’s check-in: how it looks and feels now, time available, what you want today | TD-02, TD-03 | Partial | Mechanism yes — production guidance content is still draft |
| A plan you can read: steps, products and tools, reasons, what it does not know, alternatives | TD-04 | Partial | Mechanism yes — `ProtocolPreview`; production reviewed content still draft, so Today yields `content_pending` |
| Execution you confirm; a plan never becomes history until you say so | TD-06, TD-07 | Implemented | Yes |
| Cue Checks: your own observations, honest counts, no causal claim | CC-01..CC-05 | Partial | Mechanism yes — component-level evidence only; no device, TalkBack or hosted evidence |
| StrandCue is private; your record belongs to you | PV-01, PV-02 | Implemented / Implemented | Yes — purpose consent and owner isolation (RLS/grants) are in place |
| Export or delete your record whenever you want | PV-04, PV-05 | Partial / Implemented | Yes — export covers records (no media ships); deletion is idempotent |
| Keeps "unknown" as an honest answer | EN-06, HP-01 | Implemented / Partial | Yes |
| Never invents a fact | EN-06, SF-01 | Implemented / Partial | Yes |
| No diagnosis, no prescriptions, no promised results | SF-01, CC-06..CC-08 | Partial / Not started | Yes — no ranking, learning loop, diagnosis or result claim exists anywhere in the product |
| For adults in South Africa | ID-03 | Implemented | Yes — adult self-attestation |
| **It uses reviewed product information** | EV-01..EV-07, SH-07 | Partial / Partial | **Not supported** — the production reviewed bundle `today-core-guidance` v2 is draft with empty capabilities; no directions, claims or evidence are published yet |

## Submission gate

Do not submit, and do not copy the short description into `apps/mobile/app.json`, until all of
these are true:

1. The production reviewed bundle is published (the "It uses reviewed product information" row
   above becomes Supported).
2. Every row in the claim-verification table reads "Yes" or "Mechanism yes" — no unsupported
   row remains.
3. A tested release covers each present-tense capability claim.
4. `**Status:**` in this file is changed to `Ready for submission`.
5. The owner has approved the copy for publication.

The test in `tests/tooling/play-store-listing.test.ts` enforces the character limits, the
required blocks, the claim-verification table and the status rule.
