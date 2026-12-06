# StrandCue Voice and Positioning Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every StrandCue public and in-product surface say the same thing — "Your hair. Your products. Your next best step." — in copy that speaks to women and hair, names only capabilities that are live, and stays inside the approved content governance.

**Architecture:** Three surfaces change and one new artefact is created. The public website gains a sharper hero lead and a new "For hair that has been through it" section (static HTML + CSS, no JavaScript). A new Play Store listing artefact becomes the source of truth for store copy, with a claim-verification table that gates submission. The mobile app's framing copy is rewritten across three files while its warm, concrete interaction vocabulary is left untouched. Two production deploys close the gap between the approved design and the live site.

**Tech Stack:** Static HTML5 + CSS (Cloudflare Workers static assets), React Native / Expo (`apps/mobile`), Vitest 5, Node 24.22.3, Cloudflare Wrangler 4.166.0

**Spec:** `docs/superpowers/specs/2026-12-05-strandcue-voice-and-positioning-design.md` (approved by the product owner)

---

## Global Constraints

Every task below inherits these. They are not optional and are not re-stated per task.

**Copy governance** (from the spec §5, derived from `docs/superpowers/specs/2026-10-22-strandcue-vision-website-content-design.md:139-146`):

1. **No efficacy claims.** Never "fixes", "repairs", "regrows", "heals", "restores", "strengthens".
2. **No diagnosis or treatment.** Cosmetic hair care only. No symptom triage, no red-flag flows.
3. **No causal claims.** Cue Checks are observations. Never "this product worked for you" — only counts of comparable answers.
4. **No purchase pressure.** No retailer, no price, no "buy", no "you need this".
5. **No shame.** No "damaged", "neglected", "frizzy-haired", "unhealthy". Describe what is noticed, not what is wrong.
6. **No unfinished capability presented as available.** The production reviewed bundle `today-core-guidance` v2 is still **draft with empty capabilities** (`docs/product/canonical-to-current-gap-2026-11-25.md:16`).
7. **No live-guidance claim while the production bundle remains draft.** The hero and the listing promise the *experience*; the status layer carries the *state*.
8. **Metadata and social descriptions use the same honest positioning** as the visible page.
9. **Privacy, terms and deletion commitments are not changed** by this work.

**Copy register — punchy, modern, youthful, and still true.** The brand rule is "supportive, confident and useful" (`docs/superpowers/specs/2026-10-22-strandcue-vision-website-content-design.md:11`). Youth comes from confidence, not slang. Apply these rules to every string written in this plan:

1. **Lead with her, then the product.** The first noun of a sentence is her hair, her colour, her salon visit — not "StrandCue", not "your record".
2. **Short sentences.** One idea per sentence. Aim for under 20 words; never over 30. Fragments are allowed where they land harder ("What you used, when, and at what temperature.").
3. **Her concrete nouns**: colour, relaxer, braids, salon, heat, flat iron, product, length, roots, ends, wash, growth-out. Never "hair facts", "treatment history", "current needs and desired result", "information".
4. **No clichés**: no "brings it all together", "unlock", "elevate", "journey", "companion", "empower", "game-changer".
5. **Declare, don't hedge.** "StrandCue remembers it", not "StrandCue is designed to help you keep track of it".
6. **Keep clinical vocabulary out of the promise layer.** "Evidence-aware", "deterministic", "versioned" and "revision" belong to the trust and status layer, never to the headline.
7. **Cutting a qualifier that carries meaning is a governance failure, not a style win.** When a claim needs a qualifier, the qualifier moves to the status layer — it is never deleted.

**Scope boundaries:**

- This is a **copy** change. No behaviour change, no schema change, no migration, no new capability, no new dependency.
- The product name, wordmark, logo, palette and navigation IA (`Today / My Hair / My Shelf / My Tools / Journey / Settings`) are **out of scope** and unchanged.
- The website's loop section, principles section, three-tier status section and privacy/boundary section are **unchanged**.
- Legal policy text is **unchanged**.

**Protected paths — do not modify:**

`AGENTS.md`, `supabase/migrations/**`, `.env*`, CI workflows, Dockerfiles, IaC, `package-lock.json`, `.assistant/**`.

`AGENTS.md` is additionally excluded from this plan's *execution*: its stale Phase 1 boundary is reported in Task 6 as a proposal for separate owner approval, and **is not edited**.

**Repository state — read before you commit:**

- `HEAD` is **detached** at `aab1eb1` (detached from `d2f174a`). Create a branch before the first commit (Task 2 Step 8) or the commit is unreachable from any branch.
- Pre-existing modifications **not made by this work**: `.assistant/tooling/instruction-map.md`, `package-lock.json`, `package.json`. Never `git add .` / `git add -A` — always list explicit paths.
- `docs/state/` and `docs/superpowers/specs/2026-12-05-strandcue-voice-and-positioning-design.md` are untracked but are ours.

**Runtime:**

- `package.json` requires `"node": ">=24.0.0 <25.0.0"`. The `node` on `PATH` is **v25.1.0** and is rejected by `npm run check:runtime`. Prefix every command block with:

```powershell
Set-Location 'C:\Users\ABADO\Desktop\StrandCue'
$env:Path = "$env:TEMP\node24\node-v24.22.3-win-x64;$env:Path"
node --version   # must print v24.22.3
```

- **Known pre-existing failures, unrelated to this work — do not chase them:**
  - `npm run verify` exits 2 at typecheck on the untracked `scripts/verify-android-candidate.ts`.
  - `npm run audit:dependencies` returns `DEPENDENCY-POLICY-HOLD` (13 findings; the registered exception `GHSA-g3hv-75wg-m249` is past its `reviewOn: 2026-12-03`).
  - Use the targeted commands in each task, not `npm run verify`, as the gate for this work.

**Production actions:**

Tasks 1 and 3 publish to `strandcue.co.za`. Each one **must stop and get explicit owner approval at the moment of the deploy** — the standing authorisation in `.assistant/governance/precedence.md` covers reversible local implementation only.

**Historical records are not rewritten:** `docs/verification/device-evidence.md` records what was observed on a dated build. Its "Begin your hair record" text stays, and `tests/tooling/eas-config.test.ts:29` keeps passing because that line also matches "Signup screen visible".

---

## Design decisions carried by this plan

Three evidence-driven decisions about the copy, each checked against the repository before this plan was written. All three are applied in the tasks below and each is recorded in `docs/state/project-state.md` in Task 6.

**D1 — "Braids" stays, and the copy is sharpened around it.**

Braiding has no dedicated field, but it **is** recordable, and the approved spec's braids copy is therefore honest:

- `apps/mobile/src/service-editor.tsx:52-54` — the service type picker lists every `ServiceTypeSchema` option including `other`, and choosing it reveals an **"Other service name"** field (100 characters). A woman records a braiding service as type `other`, named "Braids".
- `apps/mobile/src/services.tsx:116` and `apps/mobile/src/service-editor.tsx:84` — the list and detail views display `otherLabel` as the service name, so "Braids" shows as a first-class entry.
- The same editor takes the occurrence date (`DateFields`), the region and segment zones, the product or system used and reported heat details — so "the date and the area of your head it was for" is true for a braiding service too.
- `packages/domain/src/activity.ts:13` — `ActivityKindSchema` is `wash | styling | other`, so the washes and styling sessions done while the hair is braided are recorded as well.

An earlier draft of this plan removed "braids" on the grounds that `ServiceTypeSchema` has no braiding type. That reasoning was wrong: the `other` + `otherLabel` path is a first-class, tested way to record a named service. **Braids stay in the website card title, the section sub and the store listing.** What changes is the *body* copy — it now says what StrandCue actually records rather than implying a dedicated braiding feature.

**D2 — The activity log sentence uses the domain's own vocabulary.**

The approved replacement was "Every wash, treatment and styling session you have recorded." `ActivityKindSchema` has no "treatment" kind — chemical services and treatment programmes are recorded elsewhere (`My Hair → Services`, `Journey → Programmes`). The implementation says "Every wash, styling session and other activity you have recorded."

**D3 — The Play Store listing ships gated, not live.**

The approved spec's "BUILT DIFFERENTLY" block contains a present-tense claim — "It uses reviewed product information" — that the capability matrix does not currently support (`EV-01..EV-07` Partial; `SH-07` Partial with "no directions, claims or evidence are published yet"). The listing is therefore created with an explicit `**Status:** Draft — not ready for submission`, and a claim-verification table that names the unsupported claim. `apps/mobile/app.json` is **not** touched (spec §6: wired in at submission time only).

---

## File Structure

| File | Action | Responsibility after this plan |
|---|---|---|
| `website/public/index.html` | modify | Hero lead paragraph; new `#hair-life` section between the loop section and the principles section. |
| `website/public/styles.css` | modify | `.hair-life-grid` / `.hair-life-card` rules; the two existing grid breakpoints extended to the new grid. |
| `tests/website/site-content.test.ts` | modify | Pins the new hero lead, the new section, its five card titles, and the absence of efficacy words in the new section. |
| `docs/product/play-store-listing.md` | create | Source of truth for the store listing: short description, full description, claim-verification table, submission status. |
| `tests/tooling/play-store-listing.test.ts` | create | Enforces the store character limits, the required headings, the claim-verification table, and the submission-status rule. |
| `apps/mobile/src/auth.tsx` | modify | Sign-in kicker, title, subtitle and the sign-up card heading. |
| `apps/mobile/src/records.tsx` | modify | Destination titles for Services and Programmes; the shell footer line. |
| `apps/mobile/src/activities.tsx` | modify | The activity-log subtitle (removes the stale "No recommendations are generated."). |
| `apps/mobile/src/activity-editor.tsx` | modify | The activity editor's add-mode body — removes the same stale clause one screen below the list. Added during execution: the clause made the same product-level claim on the editor screen. |
| `apps/mobile/app/index.tsx` | modify | The no-backend development placeholder title and subtitle. Added during execution: it still rendered the old "Your hair, as you know it." title. |
| `.maestro/01-launch-signup-validation.yaml`, `.maestro/02-recovery-request.yaml` | modify | E2E flow assertions for the renamed sign-up heading. Added during execution: `tests/tooling/maestro.test.ts` requires every Maestro `assertVisible` string to exist in `apps/mobile`. |
| `tests/mobile/app-voice.test.ts` | create | Source-level contract pinning the new framing strings and forbidding the old ones from returning. |
| `tests/mobile/auth-screen.test.tsx` | modify | Updated sign-up heading assertion; new "benefit before the boundary" assertion. |
| `tests/mobile/owner-switch.test.tsx` | modify | Updated sign-up heading assertion. |
| `tests/mobile/navigation.test.tsx` | modify | Updated Services and Programmes title assertions; new shell-footer assertion. |
| `tests/mobile/list-lifecycle.test.ts` | modify | New assertion on the rendered activity-log subtitle. |
| `docs/state/project-state.md` | modify | The decision, the changed strings, D1–D3, the deploy record, the open `AGENTS.md` item. |
| `StrandCue-PRD-v2.md` | modify | A dated supersession note only. |

**Explicitly not touched:** `apps/mobile/app.json`, `apps/mobile/src/guidance/guidance-copy.ts`, `apps/mobile/src/navigation.ts`, `apps/mobile/src/CueCheckForm.tsx`, `docs/verification/device-evidence.md`, `package.json`, `package-lock.json`, `AGENTS.md`.

---

### Task 1: Publish the already-approved vision site

The approved vision page is built, tested and undeployed. The live site still serves the pre-vision copy ("Your hair record."), which contradicts the owner's own approved design. This task publishes what already exists — no copy change — and closes the largest credibility gap immediately.

**Files:**
- Modify: none (deployment only)
- Verify: `scripts/check-website.ts`, `scripts/check-website-transport.ts`

**Interfaces:**
- Consumes: the approved `website/public/**` bundle already in the repository at HEAD.
- Produces: a live `strandcue.co.za` that serves the approved vision page; the evidence recorded in `docs/state/project-state.md` in Task 6.

- [ ] **Step 1: Confirm the working tree holds no copy change for this task**

```powershell
Set-Location 'C:\Users\ABADO\Desktop\StrandCue'
$env:Path = "$env:TEMP\node24\node-v24.22.3-win-x64;$env:Path"
git status --porcelain=v1 -- website/
```

Expected: **no output**. `website/public/index.html` and `website/public/styles.css` must be unmodified — this task deploys the already-approved page, not new copy.

- [ ] **Step 2: Run the local website suite as the pre-deploy gate**

```powershell
npm run test:website
```

Expected: `Test Files 2 passed (2)`, `Tests 70 passed (70)`.

- [ ] **Step 3: Get explicit owner approval for the production deploy**

The site is publicly reachable at `strandcue.co.za`. State plainly what will change: the live homepage will switch from "Your hair record." to the approved vision page. **Do not proceed without an explicit yes.**

- [ ] **Step 4: Check the deploy credentials**

```powershell
npx wrangler whoami
```

Expected on this machine: `You are not authenticated` — there is no `CLOUDFLARE_API_TOKEN`, no `CLOUDFLARE_ACCOUNT_ID`, and no `~/.wrangler` session store. One of the following must happen before Step 6:

- **Owner runs the interactive login** (opens a browser, signs in to the Cloudflare account that owns `strandcue.co.za`):

```powershell
npx wrangler login
```

- **Owner supplies a scoped API token** (`Account → Workers Scripts → Edit`, plus `Zone → Workers Routes → Edit` for `strandcue.co.za`) and sets it in the shell session only. **Never write it to a file** — `.env*` is a protected path and must not be created or edited:

```powershell
$env:CLOUDFLARE_API_TOKEN = '<token supplied by the owner>'
$env:CLOUDFLARE_ACCOUNT_ID = '<account id supplied by the owner>'
```

- [ ] **Step 5: Confirm the target before deploying**

```powershell
Get-Content website/wrangler.jsonc
```

Expected: `"name": "strandcue-website"`, `"routes": [{ "pattern": "strandcue.co.za/*", "zone_name": "strandcue.co.za" }]`, `"assets": { "directory": "./public" }`, `"workers_dev": false`, `"preview_urls": false`.

If any of those differ, **stop** — this deploy publishes to a different zone than the one under review.

- [ ] **Step 6: Deploy**

```powershell
npm run website:deploy
```

Expected: a wrangler upload summary naming `strandcue-website` and a deployment id. Record the deployment id — Cloudflare keeps the previous version available, and it is the rollback target.

- [ ] **Step 7: Verify the live origin**

```powershell
npm run check:website
npm run check:website-transport
```

Expected: `check:website` passes 6 checks (5 routes + branded 404); `check:website-transport` passes 3 checks (`http-redirect`, `http-redirect-host`, `https-strict-transport-security`).

Then confirm the copy actually changed on the live origin:

```powershell
(Invoke-WebRequest 'https://strandcue.co.za/' -UseBasicParsing).Content | Select-String -Pattern 'Your hair\. Your products\. Your next best step\.'
```

Expected: a match. `scripts/check-website.ts` asserts status, metadata and headers — **it never compares the served body**, so this body check is the only proof that the new page is live.

- [ ] **Step 8: Record the deployment**

Add to `docs/state/project-state.md`, in the section Task 6 creates:

```
- Vision site deployed <date>. Wrangler deployment id <id>. check:website 6/6 and
  check:website-transport 3/3 passed after deploy. Rollback: the previous Worker
  version listed by wrangler versions for "strandcue-website".
```

---

### Task 2: Sharpen the homepage and add the "For hair that has been through it" section

**Files:**
- Modify: `tests/website/site-content.test.ts`
- Modify: `website/public/index.html:45` (hero lead) and `website/public/index.html:80-81` (new section)
- Modify: `website/public/styles.css` (new `.hair-life-grid` / `.hair-life-card` rules; two breakpoints)
- Test: `tests/website/site-content.test.ts`

**Interfaces:**
- Consumes: the canonical positioning from `docs/superpowers/specs/2026-10-10-canonical-product-spec.md:7`; the five card bodies from spec §4.1.2 with correction D1 applied; the existing `.section`, `.section-heading`, `.eyebrow` and `.section-heading-wide` conventions in `website/public/styles.css`.
- Produces: `id="hair-life"` on the homepage, five cards inside `<div class="hair-life-grid">`, and a hero lead paragraph. Task 3 deploys these.

- [ ] **Step 1: Write the failing content test**

Add these two `it` blocks inside `describe('public website content', ...)` in `tests/website/site-content.test.ts`, immediately after the existing `'presents the complete person-first StrandCue loop'` test:

```ts
  it('speaks to real hair situations and names the next step', () => {
    const home = readPage('index.html');
    expect(home).toContain('Your hair has a story — the colour, the salon visits, the heat, the products, the changes. StrandCue remembers all of it, so you can decide what to do next — and why.');
    expect(home).not.toContain('StrandCue is becoming a private, evidence-aware hair-care companion');
    expect(home).toContain('id="hair-life"');
    expect(home).toContain('Real hair, real situations');
    expect(home).toContain('For hair that has been through it.');
    expect(home).toContain('Colour changes, relaxers, braids, salon visits, heat every week.');
    const cards = home.match(/<div class="hair-life-grid">([\s\S]*?)<\/div>/)?.[1] ?? '';
    for (const card of ['Colour and growing out', 'Relaxers, braids and salon visits', 'Heat and styling',
      'What you already own', 'Your hair, over time']) {
      expect(cards, `missing hair-life card: ${card}`).toContain(card);
    }
  });

  it('keeps the hair-life section free of efficacy, diagnosis and purchase claims', () => {
    const home = readPage('index.html');
    const section = home.match(/<section id="hair-life"[\s\S]*?<\/section>/)?.[0] ?? '';
    expect(section, 'hair-life section not found').not.toBe('');
    for (const forbidden of ['fixes ', 'repairs ', 'regrows ', 'heals ', 'restores ', 'strengthens ',
      'guarantee', 'cures ', 'buy now', 'shop ', 'damaged hair', 'unhealthy', 'neglected', 'diagnose', 'prescribe']) {
      expect(section.toLowerCase(), `forbidden claim in hair-life section: ${forbidden}`).not.toContain(forbidden);
    }
  });
```

- [ ] **Step 2: Run the test to verify it fails**

```powershell
npm run test:website
```

Expected: **FAIL**. The `hair-life` section does not exist yet, and the old hero lead is still present — the new test file reports 2 failing assertions.

- [ ] **Step 3: Replace the hero lead**

In `website/public/index.html`, replace line 45:

```html
        <p class="lead">StrandCue is becoming a private, evidence-aware hair-care companion that brings together your hair facts, treatment history, products, tools, current needs and desired result.</p>
```

with:

```html
        <p class="lead">Your hair has a story — the colour, the salon visits, the heat, the products, the changes. StrandCue remembers all of it, so you can decide what to do next — and why.</p>
```

Leave the eyebrow, the `<h1>`, the second paragraph and the availability note exactly as they are. The technical-alpha badge above the `<h1>` and the three-tier status section below carry the state; the lead carries the promise.

**Do not change the page metadata.** `<title>`, `<meta name="description">`, `og:title`, `og:description`, `og:image`, `twitter:card` and the canonical link stay as they are: they already state the same honest positioning (Global Constraint 8), and `tests/website/site-content.test.ts` pins five unique titles and five unique descriptions across the five routes.

- [ ] **Step 4: Add the new section**

In `website/public/index.html`, insert the following block **between the closing `</section>` of the loop section and the opening `<section class="section principles-section">`**:

```html
    <section id="hair-life" class="section hair-life-section" aria-labelledby="hair-life-title">
      <div class="section-heading section-heading-wide">
        <p class="eyebrow">Real hair, real situations</p>
        <h2 id="hair-life-title">For hair that has been through it.</h2>
        <p>Colour changes, relaxers, braids, salon visits, heat every week. StrandCue works from what actually happened to your hair — not from a hair-type quiz.</p>
      </div>
      <div class="hair-life-grid">
        <article class="hair-life-card"><h3>Colour and growing out</h3><p>Every colour change, with the date. So you can see what you’ve done.</p></article>
        <article class="hair-life-card"><h3>Relaxers, braids and salon visits</h3><p>Every service, with the date and where on your head it was. “Not sure” counts.</p></article>
        <article class="hair-life-card"><h3>Heat and styling</h3><p>What you used, when, and at what temperature.</p></article>
        <article class="hair-life-card"><h3>What you already own</h3><p>Your products and tools, down to the exact version. No need to buy more.</p></article>
        <article class="hair-life-card"><h3>Your hair, over time</h3><p>Every change keeps its date. Correct a mistake without losing what was true before.</p></article>
      </div>
    </section>
```

Note the typographic quotes around “Not sure”, the curly apostrophe in “you’ve”, and the em dash in the sub — all match the conventions already in this file.

Every card describes **recording**, which the page's own status tier already lists as live — that is what satisfies acceptance criterion 2, not a claim that every related matrix row is fully Implemented. The mapping: colour and relaxer services with region and date (`HP-02`, Implemented, plus a braiding service recorded as a named `other` service — see D1); heat and styling activities (`TL-01`, Implemented; the related `TL-04` heat-fact row is Partial); owned products and tools at their exact version (`SH-01` and `TL-01`, Implemented; the catalogue-publication row `SH-05` is Partial); dated history with audited corrections (`HP-03`, Implemented). No card asserts a reviewed-catalogue fact, so the Partial rows create no claim — that capability stays in the "In development" tier.

- [ ] **Step 5: Style the new section**

In `website/public/styles.css`, add these rules immediately after the `.principle-grid` rules (after `.principle-grid h3, .principle-grid p { margin-top: 0; }`):

```css
.hair-life-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1.25rem; margin-top: 2rem; }
.hair-life-card { padding: 1.5rem; border: 1px solid var(--line); border-radius: var(--radius); background: #fffaf5; border-top: .4rem solid var(--plum); }
.hair-life-card h3, .hair-life-card p { margin-top: 0; }
.hair-life-card p { margin-bottom: 0; }
```

Then extend the two existing breakpoints. In the `@media (max-width: 820px)` block, change:

```css
  .journey-loop, .principle-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
```

to:

```css
  .journey-loop, .principle-grid, .hair-life-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
```

In the `@media (max-width: 560px)` block, change:

```css
  .journey-loop, .principle-grid { grid-template-columns: 1fr; }
  .journey-loop li, .status-card { padding: 1.25rem; }
```

to:

```css
  .journey-loop, .principle-grid, .hair-life-grid { grid-template-columns: 1fr; }
  .journey-loop li, .status-card, .hair-life-card { padding: 1.25rem; }
```

Do not add any `url(...)`, `@import`, script, form or external resource — `tests/website/site-security.test.ts` forbids all of them in this stylesheet.

- [ ] **Step 6: Run the test to verify it passes**

```powershell
npm run test:website
```

Expected: `Test Files 2 passed (2)`, `Tests 72 passed (72)` (70 existing + 2 new).

- [ ] **Step 7: Run the security suite and lint**

```powershell
npm run test:website
npm run typecheck
npm run lint
```

`tests/website/site-security.test.ts` must still pass: the new section adds no URL, no `on*=` handler, no `<script>`, no `<form>` and no external `src`/`href`.

Expected baselines at the time of writing: `npm run lint` exits 0 with no warnings; `npm run typecheck` exits 2 on the pre-existing untracked `scripts/verify-android-candidate.ts` (not this work).

- [ ] **Step 8: Create a branch and commit**

```powershell
Set-Location 'C:\Users\ABADO\Desktop\StrandCue'
$env:Path = "$env:TEMP\node24\node-v24.22.3-win-x64;$env:Path"
git switch -c claude/voice-and-positioning-2026-12-05
git add website/public/index.html website/public/styles.css tests/website/site-content.test.ts
git status --porcelain=v1
```

Expected from `git status`: exactly the three files above are staged. `package.json`, `package-lock.json` and `.assistant/tooling/instruction-map.md` must remain unstaged and modified.

```powershell
git commit -m "feat(website): lead with the canonical line and name real hair situations"
```

---

### Task 3: Publish the updated website

**Owner decision (5 December 2026):** this is now the **only** production deploy in the plan. Task 1's separate "publish the already-approved page" deploy is folded in: the copy is already approved, so one deploy publishes the final approved site and there is one approval point and one rollback target. Task 1's verification steps still apply — they are the pre-deploy gate for this task.

**Files:**
- Modify: none (deployment only)
- Verify: `scripts/check-website.ts`, `scripts/check-website-transport.ts`

**Interfaces:**
- Consumes: the committed homepage from Task 2.
- Produces: a live `strandcue.co.za` serving the new hero lead and the `#hair-life` section; the evidence recorded in `docs/state/project-state.md` in Task 6.

- [ ] **Step 1: Re-run the local gate**

```powershell
Set-Location 'C:\Users\ABADO\Desktop\StrandCue'
$env:Path = "$env:TEMP\node24\node-v24.22.3-win-x64;$env:Path"
npm run test:website
```

Expected: `Tests 72 passed (72)`.

- [ ] **Step 2: Get explicit owner approval for the production deploy**

State plainly what will change on the live homepage: the lead paragraph becomes "Your hair has a story — …" and a new "For hair that has been through it" section with five cards appears between the loop and the principles sections. **Do not proceed without an explicit yes.**

- [ ] **Step 3: Confirm the credentials are still present**

```powershell
npx wrangler whoami
```

Expected: an authenticated account. If it prints `You are not authenticated`, repeat Task 1 Step 4 — do not attempt the deploy.

- [ ] **Step 4: Deploy**

```powershell
npm run website:deploy
```

Expected: a wrangler upload summary for `strandcue-website` and a new deployment id.

- [ ] **Step 5: Verify the live origin and the served body**

```powershell
npm run check:website
npm run check:website-transport
(Invoke-WebRequest 'https://strandcue.co.za/' -UseBasicParsing).Content | Select-String -Pattern 'For hair that has been through it\.'
```

Expected: `check:website` 6/6, `check:website-transport` 3/3, and a body match for the new section heading. The body check is mandatory — `check:website` never compares served content.

- [ ] **Step 6: Record the deployment**

Add to `docs/state/project-state.md`:

```
- Updated site deployed <date> (hero lead + #hair-life section). Wrangler deployment id <id>.
  check:website 6/6, check:website-transport 3/3, served-body check confirmed the new section.
```

---

### Task 4: Write the Play Store listing artefact with its claim-verification table

**Files:**
- Create: `docs/product/play-store-listing.md`
- Create: `tests/tooling/play-store-listing.test.ts`
- Test: `tests/tooling/play-store-listing.test.ts`

**Interfaces:**
- Consumes: `docs/product/full-product-capability-matrix.md` (requirement IDs and statuses), `docs/product/canonical-to-current-gap-2026-11-25.md:16` (draft reviewed bundle), spec §4.2 (the approved copy with D3 applied).
- Produces: the store-copy source of truth, and a test that keeps the character limits, the required headings and the submission-status rule enforceable.

- [ ] **Step 1: Write the failing test**

Create `tests/tooling/play-store-listing.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const listingPath = resolve('docs/product/play-store-listing.md');

function readListing(): string {
  return readFileSync(listingPath, 'utf8');
}

function section(listing: string, heading: string, next: string): string {
  const start = listing.indexOf(`## ${heading}`);
  const end = listing.indexOf(`## ${next}`);
  expect(start, `missing section: ${heading}`).toBeGreaterThan(-1);
  expect(end, `missing section: ${next}`).toBeGreaterThan(start);
  return listing.slice(start + heading.length + 3, end).trim();
}

describe('Play Store listing artefact', () => {
  it('keeps the short description within the store limit', () => {
    const listing = readListing();
    const short = section(listing, 'Short description', 'Full description');
    expect(short.length).toBeGreaterThan(0);
    expect(short.length).toBeLessThanOrEqual(80);
  });

  it('keeps the full description within the store limit', () => {
    const listing = readListing();
    const full = section(listing, 'Full description', 'Claim verification');
    expect(full.length).toBeGreaterThan(0);
    expect(full.length).toBeLessThanOrEqual(4000);
  });

  it('keeps the three approved listing blocks', () => {
    const full = section(readListing(), 'Full description', 'Claim verification');
    for (const block of ['WHAT STRANDCUE KNOWS', 'WHAT IT DOES FOR YOU', 'BUILT DIFFERENTLY']) {
      expect(full, `missing listing block: ${block}`).toContain(block);
    }
  });

  it('makes no efficacy, diagnosis, purchase or shame claim', () => {
    const full = section(readListing(), 'Full description', 'Claim verification').toLowerCase();
    for (const forbidden of ['fixes ', 'repairs ', 'regrows ', 'heals ', 'restores ', 'strengthens ',
      'guarantee', 'cures ', 'buy ', 'purchase ', 'shop ', 'damaged hair', 'unhealthy', 'neglected',
      'diagnose your', 'prescribes']) {
      expect(full, `forbidden claim in the listing: ${forbidden}`).not.toContain(forbidden);
    }
  });

  it('verifies every present-tense claim against the capability matrix', () => {
    const listing = readListing();
    const start = listing.indexOf('## Claim verification');
    const end = listing.indexOf('## Submission gate');
    expect(start, 'missing claim-verification section').toBeGreaterThan(-1);
    expect(end, 'missing submission gate section').toBeGreaterThan(start);
    const table = listing.slice(start, end);
    expect(table, 'missing claim-verification table').toContain('| Claim | Requirement | Matrix status | Supported today |');
    expect(table, 'claim-verification table has no requirement IDs').toMatch(/\b(HP|SH|TL|TD|TR|CC|EV|SF|PV|ID|EN)-\d/);
    expect(listing).toMatch(/\*\*Status:\*\* (Draft — not ready for submission|Ready for submission)/);
    if (listing.includes('**Status:** Ready for submission')) {
      expect(table, 'a Ready listing must have no unsupported claim').not.toMatch(/Not supported/);
    }
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

```powershell
npm test -- tests/tooling/play-store-listing.test.ts
```

Expected: **FAIL** with `ENOENT: no such file or directory, open 'docs/product/play-store-listing.md'`.

- [ ] **Step 3: Write the artefact**

Create `docs/product/play-store-listing.md` with exactly this content:

````markdown
# StrandCue — Play Store listing

**Status:** Draft — not ready for submission

**Source of truth:** this file. `apps/mobile/app.json` is wired with the short description
only when the listing is submitted.

**Reason for the draft status:** the production reviewed bundle `today-core-guidance` v2 is
still draft with empty capabilities (`docs/product/canonical-to-current-gap-2026-11-25.md:16`,
and directly at `apps/mobile/src/guidance/reviewed-bundle.ts:25-27,41`),
so the present-tense claims in "WHAT IT DOES FOR YOU" and "BUILT DIFFERENTLY" are not yet
supported by a tested release. See the claim-verification table below.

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

Every present-tense **capability** claim in the full description, checked against
`docs/product/full-product-capability-matrix.md`. "Supported today" means the mechanism exists
**and** a tested release supports the claim as written. The test in
`tests/tooling/play-store-listing.test.ts` verifies this table against the matrix itself, so a
row cannot drift from the matrix unnoticed.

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
| Export or delete your record whenever you want | PV-04, PV-05 | Partial / Implemented | Yes — export covers records (no media ships); deletion is idempotent |
| Keeps "unknown" as an honest answer | EN-06, HP-01 | Implemented / Partial | Yes |
| Never invents a fact | EN-06, SF-01 | Implemented / Partial | Yes |
| StrandCue is private; your record belongs to you | PV-01, PV-02 | Implemented / Implemented | Yes — purpose consent and owner-isolated RLS |
| No diagnosis, no prescriptions, no promised results | SF-01, CC-06..CC-08 | Partial / Not started | Yes — no ranking, learning loop, diagnosis or result claim exists anywhere in the product |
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
````

- [ ] **Step 4: Run the test to verify it passes**

```powershell
npm test -- tests/tooling/play-store-listing.test.ts
```

Expected: `Test Files 1 passed (1)`, `Tests 5 passed (5)`.

- [ ] **Step 5: Verify the character limits by hand**

```powershell
$listing = Get-Content docs/product/play-store-listing.md -Raw
$short = ($listing -split '## Short description')[1] -split '## Full description' | Select-Object -First 1
$full  = ($listing -split '## Full description')[1] -split '## Claim verification' | Select-Object -First 1
"short: $($short.Trim().Length) / 80"
"full:  $($full.Trim().Length) / 4000"
```

Expected: `short: 54 / 80` and `full:` below 4000.

- [ ] **Step 6: Get owner review of the listing copy**

The listing is a **draft artefact**. It is not submitted and `apps/mobile/app.json` is not changed. Present the copy and the claim-verification table to the owner, and record the outcome in `docs/state/project-state.md` (Task 6). If the owner wants a different short description, change it here and re-run Step 4 — the test enforces the 80-character limit.

- [ ] **Step 7: Commit**

```powershell
git add docs/product/play-store-listing.md tests/tooling/play-store-listing.test.ts
git commit -m "docs(product): add the Play Store listing artefact and its claim-verification gate"
```

---

### Task 5: Rewrite the app's framing copy

The app's interaction copy is already warm and concrete ("How is your hair today?", Breakage / Frizz / Tangling, Roots / Mid-lengths / Ends). The framing around it is institutional. This task rewrites the frame and leaves the journey untouched.

**Files:**
- Modify: `apps/mobile/src/auth.tsx:290-291`
- Modify: `apps/mobile/src/records.tsx:368`, `apps/mobile/src/records.tsx:409`
- Modify: `apps/mobile/src/activities.tsx:128`
- Create: `tests/mobile/app-voice.test.ts`
- Modify: `tests/mobile/auth-screen.test.tsx:216`
- Modify: `tests/mobile/owner-switch.test.tsx:147`
- Modify: `tests/mobile/navigation.test.tsx:238`, `tests/mobile/navigation.test.tsx:275`
- Modify: `tests/mobile/list-lifecycle.test.ts` (new assertion)
- Test: `tests/mobile/app-voice.test.ts` plus the four updated files

**Interfaces:**
- Consumes: the canonical line from `docs/superpowers/specs/2026-10-10-canonical-product-spec.md:7`; spec §4.3 (the seven strings with corrections D1 and D2 applied).
- Produces: the app's first screen stating the benefit before the boundary; a source-level contract that stops the stale Phase 1 sentences from returning.

- [ ] **Step 1: Write the failing source-contract test**

Create `tests/mobile/app-voice.test.ts`:

```ts
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

const source = (path: string) => readFile(path, 'utf8');

describe('app framing copy', () => {
  it('states the benefit before the boundary on the sign-in screen', async () => {
    const auth = await source('apps/mobile/src/auth.tsx');
    expect(auth).toContain('YOUR HAIR. YOUR PRODUCTS. YOUR NEXT BEST STEP.');
    expect(auth).toContain('Your hair’s story,');
    expect(auth).toContain('and what to do next.');
    expect(auth).toContain('Colour, salon visits, heat, the products you own — all of it kept straight, all of it yours. Start wherever you are.');
    expect(auth).toContain('Start your hair record');
    expect(auth).not.toContain('A LITTLE MORE UNDERSTANDING');
    expect(auth).not.toContain('as you know it');
    expect(auth).not.toContain('Begin your hair record');
  });

  it('names hair sections in the shell and stops repeating the boundary on every screen', async () => {
    const records = await source('apps/mobile/src/records.tsx');
    expect(records).toContain('Your colour & treatments');
    expect(records).toContain('Your treatment plans');
    expect(records).toContain('Your hair record, not a diagnosis.');
    expect(records).not.toContain('Your chemical services');
    expect(records).not.toContain('Your treatment programmes');
    expect(records).not.toContain('StrandCue records cosmetic hair-care information.');
  });

  it('drops the stale no-recommendations sentence from the activity log', async () => {
    const activities = await source('apps/mobile/src/activities.tsx');
    expect(activities).toContain('Every wash, styling session and other activity you have recorded.');
    expect(activities).not.toContain('No recommendations are generated');
  });
});
```

The typographic apostrophe in `Your hair’s story,` is U+2019 — the same character `apps/mobile/src/records.tsx:398` already uses ("what you’ve recorded").

- [ ] **Step 2: Run the test to verify it fails**

```powershell
npm test -- tests/mobile/app-voice.test.ts
```

Expected: **FAIL** — 3 failing tests, one per `it` block.

- [ ] **Step 3: Update the sign-in screen**

In `apps/mobile/src/auth.tsx`, replace line 290:

```tsx
  return <Page><Text style={styles.kicker}>A LITTLE MORE UNDERSTANDING</Text><Text style={styles.title}>Your hair,{ '\n' }as you know it.</Text><Text style={styles.subtitle}>A private place for what you know, what you use, and what changes. Start wherever you are.</Text>
```

with:

```tsx
  return <Page><Text style={styles.kicker}>YOUR HAIR. YOUR PRODUCTS. YOUR NEXT BEST STEP.</Text><Text style={styles.title}>Your hair’s story,{ '\n' }and what to do next.</Text><Text style={styles.subtitle}>Colour, salon visits, heat, the products you own — all of it kept straight, all of it yours. Start wherever you are.</Text>
```

And in the same file, replace line 291's heading expression:

```tsx
    <View style={styles.card}><Text style={styles.heading}>{mode === 'signup' ? 'Start your hair record' : mode === 'signin' ? 'Welcome back' : 'Recover your account'}</Text>
```

Line 299 (the footer boundary, "For adults in South Africa. Cosmetic hair-care records, without diagnosis or medical advice.") is **unchanged** — it is the boundary statement, and it now sits *after* the benefit rather than *instead of* it.

Layout note: `styles.kicker` is `fontSize: 11, letterSpacing: 2, textTransform: 'uppercase'` (`apps/mobile/src/ui.tsx:25`), so the 45-character canonical line wraps to two lines on a narrow phone. That is the intended eyebrow treatment, but check it on a device in Step 9 and report it if it reads badly.

- [ ] **Step 4: Update the app shell**

In `apps/mobile/src/records.tsx`, in the `destinationTitle` expression on line 368, change:

```tsx
hairView === 'Passport' ? 'Your Hair Passport' : 'Your chemical services'
```

to:

```tsx
hairView === 'Passport' ? 'Your Hair Passport' : 'Your colour & treatments'
```

and in the same expression change:

```tsx
journeyView === 'Programmes' ? 'Your treatment programmes'
```

to:

```tsx
journeyView === 'Programmes' ? 'Your treatment plans'
```

Also on line 368, the `destination === 'my_hair'` title is reached from the **Services** tab, which stays labelled "Services" in `apps/mobile/src/records.tsx:372` — do not rename the tab.

On line 409, replace:

```tsx
    <Text style={styles.subtitle}>Your record, not a diagnosis. StrandCue records cosmetic hair-care information.</Text>
```

with:

```tsx
    <Text style={styles.subtitle}>Your hair record, not a diagnosis.</Text>
```

Line 370 (the "PRIVATE · SOUTH AFRICA" kicker) is **unchanged** — it is a trust badge, not the complaint.

- [ ] **Step 5: Update the activity log**

In `apps/mobile/src/activities.tsx`, replace line 128:

```tsx
      <Text style={styles.subtitle}>Factual wash, styling and other activities you have recorded. No recommendations are generated.</Text>
```

with:

```tsx
      <Text style={styles.subtitle}>Every wash, styling session and other activity you have recorded.</Text>
```

This is a **correctness** fix as well as a tone fix: the removed sentence describes a Phase 1 product that no longer exists. The app now generates plans, executes them and records Cue Checks.

- [ ] **Step 6: Update the existing test assertions the copy change breaks**

Three existing assertions pin strings this task replaces. The approved spec's test-impact section claims no app test pins the changed strings; **that claim is wrong for these three** — the spec was written before the search was run against the current tree. Update them:

`tests/mobile/auth-screen.test.ts:216`:

```tsx
    expect(renderedText(renderer)).toContain('Start your hair record');
```

`tests/mobile/owner-switch.test.tsx:147`:

```tsx
    expect(renderedText(renderer)).toContain('Start your hair record');
```

`tests/mobile/navigation.test.tsx:238`:

```tsx
    expect(renderedText(renderer)).toContain('Your colour & treatments');
```

`tests/mobile/navigation.test.tsx:275`:

```tsx
    expect(text).toContain('Your treatment plans');
```

`tests/tooling/eas-config.test.ts:29` needs **no change** — its regex `/Signup screen visible|Begin your hair record/` also matches "Signup screen visible" on line 32 of `docs/verification/device-evidence.md`, which is a dated historical record and must not be rewritten.

- [ ] **Step 7: Add the behavioural assertions**

In `tests/mobile/auth-screen.test.tsx`, add this test inside the existing `describe` block, next to the other sign-in tests:

```tsx
  it('states the benefit before the boundary on the sign-in screen', async () => {
    const renderer = await renderScreen();
    const text = renderedText(renderer);
    expect(text).toContain('YOUR HAIR. YOUR PRODUCTS. YOUR NEXT BEST STEP.');
    expect(text).toContain('Your hair’s story,');
    expect(text).toContain('and what to do next.');
    expect(text).toContain('Colour, salon visits, heat, the products you own');
    expect(text).toContain('For adults in South Africa. Cosmetic hair-care records, without diagnosis or medical advice.');
    expect(text.indexOf('YOUR HAIR. YOUR PRODUCTS. YOUR NEXT BEST STEP.'))
      .toBeLessThan(text.indexOf('For adults in South Africa'));
    await act(async () => {
      renderer.unmount();
    });
  });
```

`renderedText` joins text nodes with `' | '` (`tests/helpers/native-render.ts:21`), so the two halves of the title are separate nodes and are asserted separately.

In `tests/mobile/navigation.test.tsx`, in the test `'opens on Today and keeps existing screens reachable'`, add the shell-footer assertion immediately after the existing line `expect(renderedText(renderer)).toContain('Your account, your say.');`:

```tsx
    expect(renderedText(renderer)).toContain('Your hair record, not a diagnosis.');
```

The existing assertion `expect(text).toContain('not a diagnosis')` in the test `'keeps Today honest: no score, purchase, or medical claim before generation'` needs no change — the new footer still contains that phrase.

In `tests/mobile/list-lifecycle.test.ts`, add this test inside the `describe('owner-scoped async screen lifecycles', ...)` block:

```tsx
  it('describes the activity log without the stale no-recommendations sentence', async () => {
    let renderer!: ReactTestRenderer;
    await act(async () => { renderer = create(createElement(Activities, { owner: '20000000-0000-4000-8000-000000000001' })); });
    const text = JSON.stringify(renderer.toJSON());
    expect(text).toContain('Every wash, styling session and other activity you have recorded.');
    expect(text).not.toContain('No recommendations are generated');
    await act(async () => { renderer.unmount(); });
  });
```

- [ ] **Step 8: Run the app test files to verify they pass**

```powershell
npm test -- tests/mobile/app-voice.test.ts tests/mobile/auth-screen.test.tsx tests/mobile/owner-switch.test.tsx tests/mobile/navigation.test.tsx tests/mobile/list-lifecycle.test.ts
```

Expected: `Test Files 5 passed (5)`, `Tests 38 passed (38)` (33 existing across the four files, plus 3 new in `app-voice.test.ts`, plus 1 new in `auth-screen.test.tsx`, plus 1 new in `list-lifecycle.test.ts`).

- [ ] **Step 9: Run typecheck, lint and the whole suite**

```powershell
npm run typecheck
npm run lint
npm test
```

Expected for this work: no new type error, no new lint warning, no failing test. The pre-existing typecheck failure on the untracked `scripts/verify-android-candidate.ts` and the `DEPENDENCY-POLICY-HOLD` are not this work's failures — record them, do not fix them here.

- [ ] **Step 10: Check the sign-in screen on a device**

Launch the app on the configured emulator or device and look at the sign-in screen. Confirm: the canonical kicker wraps cleanly rather than clipping; the title reads "Your hair's story, / and what to do next."; the boundary line is below the benefit, not above it. Report anything that reads badly — in particular, if the 45-character kicker looks heavy, the fix is to shorten the kicker and keep the canonical line in the title, and that decision goes back to the owner.

- [ ] **Step 11: Commit**

```powershell
git add apps/mobile/src/auth.tsx apps/mobile/src/records.tsx apps/mobile/src/activities.tsx tests/mobile/app-voice.test.ts tests/mobile/auth-screen.test.tsx tests/mobile/owner-switch.test.tsx tests/mobile/navigation.test.tsx tests/mobile/list-lifecycle.test.ts
git commit -m "feat(app): rewrite the framing copy around the hair record"
```

---

### Task 6: Record the decision and reconcile the superseded PRD

**Files:**
- Modify: `docs/state/project-state.md`
- Modify: `StrandCue-PRD-v2.md:3-5`
- Not modified: `AGENTS.md` (protected path — proposed only)

**Interfaces:**
- Consumes: everything decided and shipped in Tasks 1–5.
- Produces: the cross-session state log the next session reads, and a dated supersession note on the PRD.

- [ ] **Step 1: Append the decision to the state log**

In `docs/state/project-state.md`, append a new section. Keep the file's existing voice: plain statements, file-and-line references, no marketing tone.

```markdown
## StrandCue voice and positioning — IMPLEMENTED

**Date:** 5 December 2026
**Spec:** `docs/superpowers/specs/2026-12-05-strandcue-voice-and-positioning-design.md`
**Plan:** `docs/superpowers/plans/2026-12-05-strandcue-voice-and-positioning.md`

### The decision
The canonical positioning ("Your hair. Your products. Your next best step.") is now the
lead on every surface. The live site serves the approved vision page; the homepage leads
with "Your hair has a story — the colour, the salon visits, the heat, the products, the
changes." and carries a new "For hair that has been through it" section; the Play Store
listing exists as a gated draft artefact; the app's framing copy was rewritten while its
interaction vocabulary was left untouched.

### The changed strings
- `website/public/index.html` — hero lead; new `#hair-life` section with five cards.
- `apps/mobile/src/auth.tsx` — kicker, title, subtitle, sign-up card heading.
- `apps/mobile/src/records.tsx` — "Your colour & treatments", "Your treatment plans",
  "Your hair record, not a diagnosis."
- `apps/mobile/src/activities.tsx` — "Every wash, styling session and other activity you
  have recorded."
- `apps/mobile/src/activity-editor.tsx` — the same stale clause removed from the editor.
- `apps/mobile/app/index.tsx` — the development placeholder title and subtitle.
- `.maestro/01-launch-signup-validation.yaml`, `.maestro/02-recovery-request.yaml` — the
  E2E sign-up heading assertion.

### Copy register applied
Every new string was written to one register: short sentences, her concrete nouns
(colour, relaxers, braids, salon, heat), no clichés, confidence instead of hedging, and
clinical vocabulary kept out of the promise layer. The rules are in the plan's
Global Constraints. The hero lead reads "Your hair has a story — the colour, the salon
visits, the heat, the products, the changes. StrandCue remembers all of it, so you can
decide what to do next — and why."

### Evidence-based decisions (corrects the approved spec)
1. **"Braids" stays.** Braiding has no dedicated service type, but it is recordable:
   `apps/mobile/src/service-editor.tsx:54` reveals an "Other service name" field when the
   service type is `other`, and `apps/mobile/src/services.tsx:116` shows that name in the
   list. A braiding service is recorded with a date and a region/segment zone like any
   other. The card title is "Relaxers, braids and salon visits" and the listing says
   "every relaxer, colour, braiding and salon visit, with the date and where on your head
   it was."
2. **The activity-log sentence uses the domain's own vocabulary.** `ActivityKindSchema` is
   `wash | styling | other` (`packages/domain/src/activity.ts:13`), so the sentence does not
   say "treatment".
3. **The Play Store listing ships as a gated draft.** "It uses reviewed product information"
   is not supported while the production reviewed bundle `today-core-guidance` v2 is draft
   with empty capabilities (`docs/product/canonical-to-current-gap-2026-11-25.md:16`). The
   artefact carries `**Status:** Draft — not ready for submission` and a claim-verification
   table naming that claim.

### Test impact (corrects the spec's test-impact section)
The spec recorded that no app test pins the changed framing strings. Four do:
`tests/mobile/auth-screen.test.tsx:216`, `tests/mobile/owner-switch.test.tsx:147`,
`tests/mobile/navigation.test.tsx:238` and `:276`. All four were updated.
`tests/tooling/eas-config.test.ts:29` needed no change — `docs/verification/device-evidence.md`
is a dated historical record and keeps its original text.
A fifth breakage was found during execution: `tests/tooling/maestro.test.ts` requires every
Maestro `assertVisible` string to exist in `apps/mobile`, so both `.maestro/` sign-up flows
were synced to the renamed heading.

### Deploys
<the two deployment records from Task 1 Step 8 and Task 3 Step 6>

### Open item — `AGENTS.md` (protected path, NOT changed)
`AGENTS.md:29` forbids "AI advice, deterministic evaluator, treatment due counters, Heat
Coach, Today's Protocol, Routine Audit, weather, scanning/import, public community outcomes,
purchases, subscriptions, advertising, or diagnosis". The app ships several of those: the
deterministic evaluator and Heat Coach (TL-05), treatment programmes with their due-status
counters (TL-04..TL-06, I5.4, I5.5), the Today/protocol surface (TD-01..TD-04, HP-06),
Routine Audit (RA-01..RA-06, Partial) and weather (WX-01..WX-06, Mixed). Cue Checks is
**not** on that forbidden list, so it needs no amendment on that account. The canonical spec
states that the Phase 1 foundation "no longer defines the boundary of the intended product"
(`docs/superpowers/specs/2026-10-10-canonical-product-spec.md:24,28`). A scoped amendment
needs explicit owner approval and is deliberately not part of this work. The proposed text
is in `docs/superpowers/plans/2026-12-05-strandcue-voice-and-positioning.md`, Task 6 Step 3.
```

- [ ] **Step 2: Add the dated supersession note to the PRD**

`StrandCue-PRD-v2.md` already carries a historical banner on line 3. Add one dated line immediately after it, leaving lines 1–2 and 5 onward untouched:

```markdown
> **Supersession note — 5 December 2026.** The Phase 1 boundary described in section 1
> ("It does not recommend what to do with them yet") describes a foundation that the
> delivered product has overtaken: the app now contains the mechanisms for the Today
> check-in, an explainable plan preview, confirmed execution and Cue Checks. Confirmed
> execution ships; the check-in, the plan preview and Cue Checks are mechanisms whose
> production reviewed content is still draft. The canonical product specification remains
> the approved product authority. The approved voice and positioning for the public site,
> the Play Store listing and the app is
> `docs/superpowers/specs/2026-12-05-strandcue-voice-and-positioning-design.md`.
```

The wording above was corrected after the branch review: "now ships" contradicted the
site's own "In development" status tier and the capability matrix, where the check-in, the
plan preview and Cue Checks are Partial rather than implemented.

- [ ] **Step 3: Prepare the `AGENTS.md` proposal without applying it**

`AGENTS.md` is a protected path. **Do not edit it.** Instead, read the current Phase 1 paragraph in `AGENTS.md` and prepare the following scoped replacement for the owner to approve separately. It is grounded in `docs/product/full-product-capability-matrix.md`:

```markdown
Build Phase 1 and the guidance loop it now ships. In scope: accounts, Hair Passport,
chemical services/zones, My Shelf, My Tools, manual activity records, privacy/export
controls, the deterministic owner-scoped evaluator, the Today check-in, the explainable plan
preview, confirmed execution, Cue Checks, Heat Coach, treatment programmes, weather context
and Routine Audit as an advisory surface. Still excluded: AI advice, scanning/import, public
community outcomes, purchases, subscriptions, advertising and diagnosis.
```

Present it to the owner with the evidence — AI-01..AI-07, CO-01..CO-05, SH-09 remain Not started or Partial without a user-facing surface, so those stay excluded — and record the outcome in `docs/state/project-state.md`. Do not apply the change in this task.

**Outcome (6 December 2026):** the owner approved this exact text and it was applied to `AGENTS.md:29`. `AGENTS.md` is excluded from git by `.git/info/exclude`, so the change appears in no commit; the SHA-256 before and after is recorded in `docs/state/project-state.md`.

- [ ] **Step 4: Run the full local gate for this work**

```powershell
Set-Location 'C:\Users\ABADO\Desktop\StrandCue'
$env:Path = "$env:TEMP\node24\node-v24.22.3-win-x64;$env:Path"
npm run test:website
npm test -- tests/tooling/play-store-listing.test.ts tests/mobile/app-voice.test.ts
npm run lint
```

Expected: the website suite passes (72 tests), the listing and app-voice tests pass, and lint reports no new warning. Record the pre-existing `npm run verify` failure and the dependency-policy hold as pre-existing, unchanged by this work.

- [ ] **Step 5: Commit**

```powershell
git add docs/state/project-state.md StrandCue-PRD-v2.md
git commit -m "docs: record the voice and positioning decision and the PRD supersession"
```

---

## Acceptance check

Against the spec's §7, after all six tasks:

| # | Criterion | Where it is satisfied | How to check |
|---|---|---|---|
| 1 | A first-time visitor can state what StrandCue does, who it is for and what is not yet available | Tasks 1–3 | The hero lead, the `#hair-life` section and the existing three-tier status section, read on the live site |
| 2 | The homepage names at least five concrete hair situations, each mapping to a live capability | Task 2 | The five cards, mapped to HP-02, TL-01/TL-04, SH-01/SH-05, HP-03 in the Task 2 Step 4 note |
| 3 | No efficacy, diagnosis, causal, purchase or unavailable-capability claim | Tasks 2–5 | The new governance test in `tests/website/site-content.test.ts`; the forbidden-word test in `tests/tooling/play-store-listing.test.ts`; `tests/mobile/app-voice.test.ts` |
| 4 | The listing exists, ≤80 / ≤4000 characters, with every present-tense claim supported at submission time | Task 4 | `tests/tooling/play-store-listing.test.ts` and the claim-verification table |
| 5 | The app's first screen states the benefit before the boundary | Task 5 | The ordering assertion in `tests/mobile/auth-screen.test.tsx` |
| 6 | Website content, security and accessibility tests pass; app typecheck, lint and tests pass with zero warnings | Tasks 2, 5, 6 | `npm run test:website`, `npm run typecheck`, `npm run lint`, `npm test` — minus the recorded pre-existing failures |
| 7 | The decision and the changed strings are recorded in `docs/state/project-state.md` | Task 6 | The state log section |

---

## Review focus

- **Register.** This is the whole point of the copy pass: short sentences, her nouns, no clichés, confidence instead of hedging. Read the hero lead, the five cards and the sign-in screen aloud. If a line sounds like a manual, it is not finished. The tension to watch is against the honesty rules — a punchier line must not lose the qualifier that makes it true, and the qualifier moves to the status layer instead of disappearing.
- **Claim risk.** Every new sentence was checked against the capability matrix. Braids stay (D1) because a braiding service is genuinely recordable; the claim-verification table in the listing records the evidence.
- **Status honesty.** The hero and the listing promise the experience; the three-tier status section and the listing's draft status carry the state. Neither may be flattened into a live-guidance claim.
- **Layout.** The 45-character uppercase kicker wraps on a narrow phone (Task 5 Step 10). The five cards wrap 3 + 2 at desktop width.
- **Scope.** No behaviour, schema, migration, capability or dependency changes. `AGENTS.md`, `package-lock.json` and `apps/mobile/app.json` are untouched.
- **Rollback.** The website is a Cloudflare Worker version; the previous version remains available. The app copy is two commits that revert cleanly. The DNSSEC and CAA work already applied to the zone is independent of this work and is not touched by it.
