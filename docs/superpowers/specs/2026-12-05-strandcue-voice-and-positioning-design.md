# StrandCue voice and positioning — design

**Date:** 5 December 2026
**Status:** Draft for product-owner approval
**Authority:** `docs/superpowers/specs/2026-10-10-canonical-product-spec.md` (approved product authority), `docs/superpowers/specs/2026-10-22-strandcue-vision-website-content-design.md` (approved by product owner), `docs/product/full-product-capability-matrix.md`, `docs/product/canonical-to-current-gap-2026-11-25.md`

**Scope note:** this is a copy and positioning design. It changes words, not behaviour, and it does not add, remove or enable any capability.

---

## 1. The problem, stated precisely

The product is not unclear. It is **mismatched between what it does and what it says about itself.**

The approved canonical positioning (`2026-10-10-canonical-product-spec.md:7`) is:

> **Your hair. Your products. Your next best step.**

The canonical purpose (`2026-10-10-canonical-product-spec.md:11-13`) is a *decision companion*: "Given my actual hair, treatment history, current condition, products and tools I own, environment, budget, previous outcomes and desired result — what should I do now, why, and what should I watch for afterward?"

Three surfaces contradict that authority:

| Surface | Current wording | File | Problem |
|---|---|---|---|
| Live website (serving pre-vision copy) | "Your hair record." / "A private place to keep what you know about your hair" | deployed bundle from `178b0ed` | Describes a record keeper, not a decision companion |
| App sign-in | "Your hair, as you know it." / "A private place for what you know, what you use, and what changes." | `apps/mobile/src/auth.tsx:290` | Same record-led framing; says nothing about deciding |
| `StrandCue-PRD-v2.md` | "Phase 1: a secure, versioned, longitudinal cosmetic hair-care data foundation… It does not recommend what to do with them yet." | `StrandCue-PRD-v2.md:9` | **Superseded** — the canonical spec states the Phase 1 foundation "no longer defines the boundary of the intended product" (`2026-10-10-canonical-product-spec.md:24,28`) |

### 1.1 The mechanism: the frame is cold, the journey is warm

The app already knows how to talk about hair. The check-in asks *"How is your hair today?"* (`guidance/guidance-copy.ts:234`) and *"What do you notice today?"* (`:268`), with a vocabulary that is concrete and lived: Dryness, Frizz, Tangling, Breakage, Stiffness, Dullness, "Product buildup or a coated feel", "Damage you can see or feel", "Worried about chemical services", "Worried about heat styling" (`:250-266`), and zones Roots / Mid-lengths / Ends (`:328-339`). `MyHairOverview` reads: *"A picture of your hair, built from what you've recorded. It grows with you."* (`records.tsx:398`).

The **framing** around that journey is institutional:

| Current | File |
|---|---|
| "PRIVATE · SOUTH AFRICA" (kicker on every screen) | `records.tsx:370` |
| "Your record, not a diagnosis. StrandCue records cosmetic hair-care information." | `records.tsx:409` |
| "Factual wash, styling and other activities you have recorded. **No recommendations are generated.**" | `activities.tsx:128` |
| "Your chemical services" / "Your treatment programmes" | `records.tsx:368` |
| "For adults in South Africa. Cosmetic hair-care records, without diagnosis or medical advice." | `auth.tsx:299` |

Note that "No recommendations are generated" is not merely cold — it is **stale**. The app now generates plans (`guidance-copy.ts:154`, `:164`), executes them (`:370`) and records Cue Checks. That sentence describes a product version that no longer exists.

### 1.2 Two surfaces are missing entirely

- **The Play Store listing does not exist.** `apps/mobile/app.json` has no `description` field, and there is no listing copy anywhere in the repository.
- **No surface speaks to hair-as-lived-experience.** Nothing mentions colour, growth-out, relaxers, braids, salon visits, heat damage or texture. "Hair" appears, but never as something a woman has.

---

## 2. The three decisions

These were put to the product owner and answered by the agent on their instruction, with the reasoning recorded so they can be overruled. Each is traced to an existing approved authority.

### Decision 1 — Lead with the canonical line, honestly staged

**Lead promise:** "Your hair. Your products. Your next best step." — paired with the approved three-tier status framing (*Available in the technical alpha / In development / Planned after the core loop*) so the promise is never read as a live claim.

*Rejected:* "record first, next step second" (retains the framing that is the complaint); "know your hair" (too soft to be punchy).

*Governance consequence:* reviewed guidance content is **not yet published** — the app "has not demonstrated a reviewed, executable owned-product plan through execution and Cue Check" (`docs/product/canonical-to-current-gap-2026-11-25.md:7`). Therefore all copy promises the **experience** and labels the **status**. Nothing states that reviewed guidance is available today.

### Decision 2 — Speak to women, across hair types; keep the brand name neutral

The audience call is already made in an approved document: the vision design targets *"an adult considering StrandCue for her own hair-care decisions"* and *"what she already owns"* (`2026-10-22-strandcue-vision-website-content-design.md:15,33`). This design implements that consistently rather than reopening it.

Rules that follow:
- Address the user directly and in the second person.
- Name **real hair situations** (colour, growth-out, relaxer, braids, salon, heat, texture, breakage) rather than abstract "facts".
- The product name and wordmark stay ungendered. This is not labelled a "women's app"; it is an app that talks to women about their hair.
- Do not exclude women with straight or fine hair from the story.

*Rejected:* narrowing to textured and chemically-treated hair (excludes a large share of the audience and would require a catalogue repositioning that has not been requested).

### Decision 3 — Sequence: site → store listing → app voice

1. **Website** — the approved vision page is already built, tested and owner-approved. Publishing it costs one deploy and closes the largest credibility gap: the public site currently contradicts the approved design. New copy is optional, not required, to fix the mismatch.
2. **Play Store listing** — it does not exist. This is the surface where "what does it do" is decided before download, and it can be written while the site ships.
3. **App voice** — deepest work (seven surfaces plus test updates), and it should land *after* the site so both speak one language.

*Explicitly out of scope:* the product name, the wordmark, the logo, the palette, and the navigation information architecture (`Today / My Hair / My Shelf / My Tools / Journey / Settings` — `navigation.ts:21-28`). These are already good, already tested, and not part of the complaint.

---

## 3. Approaches considered

### Approach A — "The companion" (recommended)

Open on the woman and her hair, then the capability: *your hair → your products → your next best step*. Concrete hair vocabulary carries the emotional weight; the record is presented as the mechanism that makes the advice trustworthy rather than as the product itself.

- **Strength:** directly fixes "doesn't speak to women and hair". Makes the differentiator (a record that is actually true) a reason to trust the advice rather than a boring feature.
- **Risk:** warmth drifts toward efficacy claims. Controlled by the governance rules in §5 and by a claim review of every sentence.
- **Cost:** the most copy to write and the most to police.

### Approach B — "The record that tells you what to do"

Lead with the thing no competitor does: a versioned, honest, complete record of your hair's whole story, which is what makes the next step right. Proof-led.

- **Strength:** the most honest and the most distinctive; easiest to keep truthful because the proof is structural (versions, corrections, exact product versions) rather than promissory.
- **Risk:** leads with a mechanism. A stranger still has to work out why they should care, and it still reads as "app for the organised". Does not answer "speak to women and hair" on its own.
- **Cost:** lowest risk, least appeal.

### Approach C — "Know what to do today"

Pure benefit, shortest possible copy. *Your hair today → a plan → do it → log it.*

- **Strength:** punchiest and most store-listing-native; a stranger understands it in three seconds.
- **Risk:** highest claim risk without capability status, and it says nothing about what makes StrandCue different from any other routine app.
- **Cost:** fastest to write, hardest to keep honest as the product grows.

### Recommendation

**Approach A**, using **B's proof line** as the differentiator sentence and **C's brevity** as a discipline. Specifically: warm and concrete in the opening, structural proof in the middle, honesty in the status and boundary layer — never in the opening.

---

## 4. The copy

Every "current" string below is quoted from the file and line shown, so the diff is unambiguous.

### 4.1 Public website

#### 4.1.1 Hero — `website/public/index.html`

Keep the eyebrow and the approved h1 (both already asserted by `tests/website/site-content.test.ts`).

| Element | Current (repo, undeployed) | Proposed |
|---|---|---|
| Eyebrow | "Hair care built around you" | *unchanged* |
| H1 | "Your hair. Your products. Your next best step." | *unchanged — canonical* |
| Lead | "StrandCue is becoming a private, evidence-aware hair-care companion that brings together your hair facts, treatment history, products, tools, current needs and desired result." | **"Your hair has a story — the colour, the salon visits, the heat, the products, the changes. StrandCue brings it all together, then helps you decide what to do next, and why."** |
| Second paragraph | "See what information a routine uses, what remains unknown, and why each step was selected — before you begin." | *unchanged* |
| Availability | "Google Play — not yet available. An authorised testing or store link will appear here when it is ready." | *unchanged* |

Honesty note: removing "is becoming" from the lead is safe **because** the technical-alpha badge sits directly above the h1, the three-tier Development status section follows, and the availability note says "not yet available". A visitor cannot mistake the state of the product. If the owner prefers belt-and-braces, the alternative lead is "Your hair has a story… StrandCue is being built to bring it all together, then help you decide what to do next, and why."

#### 4.1.2 New section — "For hair that has been through it"

This is the structural answer to "doesn't speak to women and hair". It goes between the loop section and the principles section.

- **Eyebrow:** "Real hair, real situations"
- **Heading:** "For hair that has been through it."
- **Sub:** "Colour changes, relaxers, braids, heat every week. StrandCue works from what actually happened to your hair — not from a hair-type quiz."

Five cards. Every card describes a **Phase 1 capability that is live today**, so this section makes no unfinished promise:

| Card | Body |
|---|---|
| **Colour and growing out** | "Log every colour change and when it happened. See how your hair has moved since." |
| **Relaxers, braids and salon visits** | "Record each service with its date and the area of your head it was for. 'Not sure' is allowed." |
| **Heat and styling** | "Keep what you used, when, and at what temperature." |
| **What you already own** | "Your products and tools, down to the exact version. No need to buy more." |
| **Your hair, over time** | "Every change keeps its date. Correct a mistake without losing what was true before." |

The fifth card is the product's structural moat — versioned history with audited corrections — stated in plain language.

#### 4.1.3 Unchanged

The loop section, the principles section, the three-tier status section, and the privacy/boundary section are already approved and honest. The status section is what licenses the sharper hero.

### 4.2 Play Store listing — new artefact

Create `docs/product/play-store-listing.md` as the source of truth. Wire the short description into `apps/mobile/app.json` when the listing is submitted.

**Short description (55/80 characters):**

> Know your hair, your products, and your next best step.

**Full description:**

> Your hair has a history: the colour, the salon visits, the heat, the products, and what has changed since. Keeping that straight is harder than it sounds — and StrandCue uses it to help you decide what to do next.
>
> **WHAT STRANDCUE KNOWS**
>
> • **Your Hair Passport** — your pattern, how your hair feels, what matters to you, and what you are working towards.
> • **Your colour and treatments** — every relaxer, colour, treatment and braiding, with the date and the area of your head it was for.
> • **My Shelf and My Tools** — the products and tools you actually own, down to the exact version, so nothing gets recommended twice and nothing needs buying needlessly.
> • **Your history** — every change kept with its date, and every correction kept alongside what was true before.
>
> **WHAT IT DOES FOR YOU**
>
> • **Today's check-in** — tell StrandCue how your hair looks and feels right now, how much time you have, and what you want today.
> • **A plan you can read** — the steps, the products and tools it would use, the reasons, what it does not know, and what you could do instead.
> • **Execution you confirm** — mark what you actually did. A plan never becomes history until you say so.
> • **Cue Checks** — say how your hair felt afterwards. StrandCue keeps your own observations, with honest counts, and never claims a product caused a result.
>
> **BUILT DIFFERENTLY**
>
> StrandCue is private. Your record belongs to you — export it or delete it whenever you want. It uses reviewed product information, keeps "unknown" as an honest answer, prefers what you already own, and never invents a fact. It is cosmetic hair care: it does not diagnose, does not prescribe, and does not promise a result.
>
> For adults in South Africa. Technical alpha — an authorised testing link will appear on strandcue.co.za when it is ready.

**Governance gate on this artefact:** two blocks are written in the present tense — "WHAT IT DOES FOR YOU" (guidance) and "BUILT DIFFERENTLY" (reviewed product information). Neither may be submitted until the capability matrix and a tested release support each claim in it. The last line deliberately does **not** claim a Play Store release date. The copy above also avoids any comparative claim about other apps, which would be unverifiable.

### 4.3 App surfaces

#### 4.3.1 Sign-in — `apps/mobile/src/auth.tsx:290`

| Element | Current | Proposed |
|---|---|---|
| Kicker | "A LITTLE MORE UNDERSTANDING" | **"YOUR HAIR. YOUR PRODUCTS. YOUR NEXT BEST STEP."** |
| Title | "Your hair,\nas you know it." | **"Your hair's story,\nand what to do next."** |
| Subtitle | "A private place for what you know, what you use, and what changes. Start wherever you are." | **"Colour, salon visits, heat, the products you own — all kept straight, all yours. Start wherever you are."** |
| Card heading | "Begin your hair record" | **"Start your hair record"** |
| Footer | "For adults in South Africa. Cosmetic hair-care records, without diagnosis or medical advice." | *unchanged — the boundary statement* |

The kicker carrying the canonical line and the title carrying the human line means the first screen states the benefit *before* the boundary, which is the structural fix.

#### 4.3.2 App shell — `apps/mobile/src/records.tsx`

| Element | Current | Proposed | Note |
|---|---|---|---|
| Kicker (`records.tsx:370`) | "PRIVATE · SOUTH AFRICA" | *unchanged* | Short trust badge; replacing it loses information |
| Footer (`records.tsx:409`) | "Your record, not a diagnosis. StrandCue records cosmetic hair-care information." | **"Your hair record, not a diagnosis."** | The full boundary already appears on sign-in, the privacy page and the support page. Repeating it on every screen is what makes the app read as a compliance notice. |
| Section title: services (`records.tsx:368`) | "Your chemical services" | **"Your colour & treatments"** | Speaks to hair; keeps precision |
| Section title: programmes (`records.tsx:368`) | "Your treatment programmes" | **"Your treatment plans"** | Same meaning, less institutional |

Unchanged, because they are already warm and correct: "Every change has a story." (History), "How your hair felt" (Check-ins), "Your account, your say." (Settings), "A picture of your hair, built from what you've recorded. It grows with you." (`records.tsx:398`).

#### 4.3.3 Activities — `apps/mobile/src/activities.tsx:128`

| Current | Proposed |
|---|---|
| "Factual wash, styling and other activities you have recorded. No recommendations are generated." | **"Every wash, treatment and styling session you have recorded."** |

This is a **correctness** change, not only a tone change: the removed clause is a Phase 1 statement that contradicts the shipped product. The screen is a log; it now says what it is.

#### 4.3.4 Unchanged, deliberately

- `CueCheckForm.tsx:125` — "Your note is saved exactly as you write it. StrandCue does not read meaning into it." A feature statement, not a hedge.
- `guidance-copy.ts` — the whole check-in vocabulary, zone labels, plan-preview headings, confidence labels, execution labels and the boundaries at `:242`, `:405`, `:407`. These are the warm, precise core of the product.
- `auth.tsx:299` — the sign-in footer boundary.

---

## 5. Content governance — what copy may not say

Derived from the approved vision design (`2026-10-22-...-design.md:139-146`) and the canonical spec. Every new string must satisfy all of these.

1. **No efficacy claims.** Never "fixes", "repairs", "regrows", "heals", "restores", "strengthens".
2. **No diagnosis or treatment.** Cosmetic hair care only; no symptom triage, no red-flag flows (SF-02/SF-03 wording is not published — `2026-10-10-canonical-product-spec.md:407`).
3. **No causal claims.** Cue Checks are observations. Never "this product worked for you" — only counts of comparable answers.
4. **No purchase pressure.** No retailer, no price, no "buy", no "you need this".
5. **No shame.** No "damaged", "neglected", "frizzy-haired", "unhealthy". Describe what is noticed, not what is wrong.
6. **No unfinished capability presented as available.** A capability changes status group only when the capability matrix and a tested release support it.
7. **No live-guidance claim while the production bundle remains draft.** The hero and listing promise the experience; the status layer carries the state.
8. **Metadata and social descriptions use the same honest positioning** as the visible page.
9. **Privacy, terms and deletion commitments are not changed** by this work.

---

## 6. Scope

**In scope**
- `website/public/index.html` — hero lead paragraph and one new section; `website/public/styles.css` — styling for the new section.
- `docs/product/play-store-listing.md` — new.
- `apps/mobile/src/auth.tsx`, `apps/mobile/src/records.tsx`, `apps/mobile/src/activities.tsx` — the seven strings listed in §4.3.
- `apps/mobile/app.json` — listing description, only at submission time.

**Out of scope**
- Product name, wordmark, logo, palette, navigation IA.
- Any behavioural change, schema change, migration, or new capability.
- Changes to the loop section, the principles section, the status section or the boundary section of the website.
- Any change to legal policy text.
- Editing `AGENTS.md` (protected path — requires separate, scoped approval; see §9).

---

## 7. Acceptance criteria

1. A first-time visitor can state, after one read of the homepage, what StrandCue does, who it is for, and which parts are not yet available.
2. The homepage names at least five concrete hair situations, and every one of them maps to a capability the matrix records as live.
3. No sentence on the website, in the listing or in the app claims an efficacy, a diagnosis, a cause, a purchase or an unavailable capability.
4. The Play Store listing exists with a short description of at most 80 characters and a full description of at most 4000 characters, and every present-tense capability claim in it is supported by the capability matrix at submission time.
5. The app's first screen states the benefit before the boundary statement.
6. Website content, security and accessibility tests pass; app typecheck, lint and tests pass with zero warnings.
7. The decision and the changed strings are recorded in `docs/state/project-state.md`.

---

## 8. Test impact

- `tests/website/site-content.test.ts` pins: `"Your hair. Your products. Your next best step."`, `id="how-it-works"`, `id="status"`, "Available in the technical alpha", "In development", "Planned after the core loop", "Google Play" + "not yet available", "does not diagnose", "does not prescribe", "no analytics, advertising, cookies, or contact forms", "Request an export in the app", `href="/support#export"`. **All of these stay true.** New assertions are added for the new section's heading and its five card titles.
- No app test pins any of the framing strings changed in §4.3 (verified by search across `tests/`), so no existing assertion breaks. The app's copy remains governed by the wording rules in the headers of `guidance/guidance-copy.ts`, which this design does not touch.
- `npm run check:website` and `npm run check:website-transport` must still pass after any website copy change, because they assert canonical metadata and security headers on the live origin.

---

## 9. Governance reconciliation (separate, needs its own approval)

The copy problem has a documentary root: `StrandCue-PRD-v2.md:9` still describes Phase 1 as a data foundation that "does not recommend what to do with them yet", and `AGENTS.md` still lists Heat Coach, Today's Protocol, Cue Checks and weather as forbidden. Both predate the approved canonical product spec of 10 October 2026, which states that the Phase 1 foundation "no longer defines the boundary of the intended product".

Recommended, in order:
1. Record the supersession in `docs/state/project-state.md` (this file is untracked and is ours to write).
2. Amend `StrandCue-PRD-v2.md` with a dated note pointing to the canonical spec as the current product authority — PRD v2 is not a protected path.
3. **Do not** silently edit `AGENTS.md`. It is a protected path; a scoped change requires explicit owner approval, and it should be proposed on its own, separately from this copy work.

---

## 10. Rollout

| Step | Action | Gate | Approval |
|---|---|---|---|
| 1 | Deploy the **already-approved, already-built** vision site as-is (`npm run website:deploy`). No copy change — this closes the gap where the public site contradicts your approved design, today, without waiting on step 2's approval. | `check:website`, `check:website-transport` | Production action — owner approval required |
| 2 | Add the hero lead and the new hair-life section; update the website content test | website suite, lint, typecheck | Design approval |
| 3 | Deploy the updated site | as step 1 | Production action — owner approval required |
| 4 | Write `docs/product/play-store-listing.md`; verify present-tense claims against the capability matrix | owner review | Design approval |
| 5 | App copy changes in `auth.tsx`, `records.tsx`, `activities.tsx` | typecheck, lint, app tests | Design approval |
| 6 | Governance reconciliation (§9) | owner review | Separate approval for `AGENTS.md` |

**Rollback.** The website is a Cloudflare Worker version; the previous version remains available and can be restored. The app copy changes are a single commit and revert cleanly. The DNSSEC and CAA work already applied to the zone is independent of this work and is not touched by it.
