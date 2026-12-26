# Plan — publish the StrandCue contact addresses

**Spec:** `docs/superpowers/specs/2026-12-06-strandcue-published-contacts-design.md`
**Tier:** T3 (personal data, governance) with a T4 production release
**Branch:** `claude/voice-and-positioning-2026-12-05`
**Owner decision:** 6 December 2026 — publish `privacy@` and `security@` in addition to `support@`, conditional on both new inboxes being monitored.

## Task 1 — Publish the two addresses

One task. TDD: every assertion is written first and observed failing against the current
tree before the copy changes. Work in place on the branch; commit once, with explicit
paths staged.

### Step 1 — One shared definition of the allowed mailto addresses — DONE

The allowlist is a security contract and it currently exists as two copies of one
regular expression. Create **`tests/website/allowed-links.ts`**:

```ts
/**
 * The addresses the site is allowed to link to. `support@` is the general
 * product and operator contact; `privacy@` takes data-subject requests;
 * `security@` takes security concerns. No other address may be published.
 */
export const ALLOWED_MAILTO_LOCAL_PARTS: readonly string[] = ['support', 'privacy', 'security'];

const ALLOWED_MAILTO = new RegExp(`^mailto:(?:${ALLOWED_MAILTO_LOCAL_PARTS.join('|')})@strandcue\\.co\\.za(?:\\?|$)`);

/**
 * Whether a URL found in the site's markup is one the site may link to:
 * a site-relative path, a fragment, an allowed mailto address, or an
 * absolute URL on the canonical origin.
 */
export function isAllowedSiteUrl(url: string): boolean {
  return /^(?:\/(?!\/)|#|https:\/\/strandcue\.co\.za(?:\/|$))/.test(url) || ALLOWED_MAILTO.test(url);
}
```

`vitest.config.ts` collects `tests/**/*.test.ts` only, so a non-test module here is
neither run as a test nor pulled into coverage. Do not add it to the coverage include.

### Step 2 — RED: the new assertions — DONE (7 assertions observed failing before any copy change)

Add to `tests/website/site-security.test.ts` and `tests/website/waitlist-worker.test.ts`:

1. Replace the inline allowlist regex at `site-security.test.ts:183` and
   `waitlist-worker.test.ts:423` with a call to `isAllowedSiteUrl`. The Worker's own
   pages have no `https://strandcue.co.za/…` links today; keep that branch in the shared
   helper so both call sites agree, and do not loosen it.
2. A negative test on the shared helper: `isAllowedSiteUrl` is `false` for
   `mailto:alerts@strandcue.co.za`, `mailto:noreply@strandcue.co.za`,
   `mailto:hello@strandcue.co.za`, `mailto:accounts@strandcue.co.za`,
   `mailto:marketing@strandcue.co.za`, `mailto:someone@example.com`,
   `mailto:support@strandcue.co.za.evil.test`, `https://evil.test/x` and
   `javascript:alert(1)`; and `true` for each of the three allowed addresses, for
   `mailto:support@strandcue.co.za?subject=StrandCue%20account%20deletion%20request`,
   for `/privacy`, for `#waitlist` and for `https://strandcue.co.za/privacy`.
3. A test that **the site publishes exactly three addresses**: collect every `mailto:`
   link across the five routes, `404.html` and the Worker's rendered pages, assert each
   one's local part is one of the three, and assert none of the unpublished addresses
   appears anywhere in `website/public` or `website/src`.
4. Placement tests, each failing now:
   - the privacy notice carries `mailto:privacy@strandcue.co.za` in its privacy-request
     sections (access/correction help, the POPIA rights paragraph, and "Privacy requests
     and contact"), and still carries `mailto:support@strandcue.co.za` for anything else;
   - the support page carries `mailto:security@strandcue.co.za` in its "Security or
     privacy concerns" section, and still carries `mailto:support@strandcue.co.za` in its
     general sections and footer;
   - the deletion instructions carry `mailto:privacy@strandcue.co.za` with the subject
     parameter intact, and the plain address in the visible text;
   - the Worker's waitlist confirmation page carries `mailto:privacy@strandcue.co.za`.
5. Update `tests/website/site-content.test.ts:262,273-275` so the deletion page's
   expected mailto links are the privacy address with and without the subject parameter.

**Run the website suite and show that these new assertions fail.** Record the failing
output in your report before making any copy change.

### Step 3 — GREEN: the copy — DONE

Change the visible text and the `mailto:` href **together**, every time. The exact
replacements:

**`website/public/privacy/index.html`**

- Line 104 — export, access and correction help:
  `mailto:support@strandcue.co.za` → `mailto:privacy@strandcue.co.za`, and the visible
  text `support@strandcue.co.za` → `privacy@strandcue.co.za`.
- Line 120 — the POPIA rights and the waitlist rights:
  `mailto:support@strandcue.co.za` → `mailto:privacy@strandcue.co.za`, and the visible
  text likewise.
- Line 129 — "Privacy requests and contact", replaced with two sentences so a reader who
  has the wrong instinct still finds the general contact:

  ```html
  <p>StrandCue is operated by <strong>Common Sense Inc.</strong> For a privacy request — access, correction or deletion — email <a href="mailto:privacy@strandcue.co.za">privacy@strandcue.co.za</a>. For anything else, email <a href="mailto:support@strandcue.co.za">support@strandcue.co.za</a>.</p>
  ```

  The section's effective date stays 6 December 2026.

**`website/public/support/index.html`**

- Line 97 — the "Security or privacy concerns" section. **Keep the heading exactly as it
  is**; `tests/website/site-content.test.ts:321` asserts the text "Security or privacy".

  ```html
  <p>Email <a href="mailto:security@strandcue.co.za">security@strandcue.co.za</a> for a security concern, or <a href="mailto:privacy@strandcue.co.za">privacy@strandcue.co.za</a> for a privacy request. Share the affected screen or feature and steps to reproduce it, without including another person's information. See the <a href="/privacy">privacy notice</a> for information about access, correction, export, and retention.</p>
  ```

- The support page's effective date stays 8 October 2026: the address inside a section
  changed, the page's substantive statements did not.

**`website/public/delete-account/index.html`**

- Line 96 — the deletion request button's `href` becomes
  `mailto:privacy@strandcue.co.za?subject=StrandCue%20account%20deletion%20request`
  and the visible `<strong>support@strandcue.co.za</strong>` becomes
  `<strong>privacy@strandcue.co.za</strong>`. The subject string is unchanged.
- The effective date stays 8 October 2026.

**`website/src/waitlist-pages.ts`**

- Line 49 — the confirmation page's deletion instruction becomes
  `'You can ask us to delete your address at any time — email <a href="mailto:privacy@strandcue.co.za">privacy@strandcue.co.za</a>.'`
- Line 149 — the Worker's footer keeps `support@strandcue.co.za`.

**Everything else keeps `support@strandcue.co.za`**: every footer on all five routes, the
404 page, the support page's general sections, and the terms page.

### Step 4 — `/.well-known/security.txt` — DONE (the live check after the deploy answered it: the file is served)

Create `website/public/.well-known/security.txt`:

```
Contact: mailto:security@strandcue.co.za
Expires: 2027-12-06T00:00:00.000Z
Preferred-Languages: en
```

Add a test that the file exists, that its `Contact` is
`mailto:security@strandcue.co.za`, that its `Expires` parses as a date in the future, and
that it is absent from the sitemap (which stays at exactly five routes) and from
`robots.txt`.

**You cannot verify from here that the Workers asset router serves a path inside a
dot-directory.** Do not add a `run_worker_first` entry to work around it, and do not
remove the file. Ship it, and report that it needs a live check after the deploy. The
controller will verify it against production and decide the fallback.

**Answered after the deploy, 6 December 2026:** the Workers asset router **does** serve a
path inside a dot-directory. The file was uploaded as an asset and is reachable at
`https://strandcue.co.za/.well-known/security.txt` with `200` and
`content-type: text/plain`. No Worker route was needed, no fallback was required, and no
`run_worker_first` entry was added.

### Step 5 — Copy governance self-check — DONE

Before committing, confirm against the shipped text: no efficacy claim, no diagnosis or
treatment claim, no causal claim, no purchase pressure, no shame, no "POPIA compliant",
no guarantee, no "stored only in", no deletion deadline near the word "delete", and no
banned cliché. Every new sentence must be under 20 words and none over 30. The metadata
of each changed page must still match its visible content. The existing forbidden-claims
assertion at `tests/website/site-content.test.ts:287` must still pass.

### Step 6 — The records — DONE

- `docs/state/project-state.md` — a new section recording the owner's decision, the
  monitoring condition attached to it, the placement table, the allowlist widening, the
  verification, and the rollback target.
- `.assistant/audits/waitlist-2026-12-06.md` — add the decision and the change to the
  audit's record, following the format of the existing audits.
- `docs/superpowers/plans/2026-12-06-strandcue-published-contacts.md` — this plan; mark
  each step done as you complete it.

### Step 7 — Correct the retained live signup — DONE (closed in the round-3 re-review commit `109e393`)

**Two records currently state that the live waitlist list is empty. That is false.**
The live table holds one row: id 22, the member's address — which this repository
does not name — source `instagram`, consent recorded, created
`2026-12-06T15:32:25.257Z`. The owner has confirmed it is a
**genuine member's signup, to be kept**.

- `docs/state/project-state.md:734` and `.assistant/audits/waitlist-2026-12-06.md:8` —
  replace the "the live list is empty" claim with the truth: the table holds one entry,
  created at that timestamp through the live form, kept as a genuine member's signup by
  the owner's decision of 6 December 2026. Do not name the member's address in the state
  log — record that one genuine entry exists, when it was created, and why it is kept.
  The address stays in the database, where it belongs.
- Do **not** delete the row and do **not** run any D1 write.
- If a record elsewhere claims the list is empty, correct it the same way.

### Step 8 — Gates — DONE

```
npm run lint          # expect exit 0, zero warnings
npm run test:website  # expect exit 0, all pass
```

`npm run typecheck` will still exit 2 with the same 9 pre-existing errors in another
writer's untracked files; do not touch them.

### Step 9 — Commit — DONE

One commit, explicit paths staged. Never `git add .` or `git add -A`.

### Step 10 — Deploy (T4 — the controller does this, not you) — DONE (the controller deployed it on 6 December 2026)

**Do NOT deploy.** Do not run `wrangler deploy`. Do not touch D1. Do not modify
`website/wrangler.jsonc`. Production release needs the owner's explicit authorisation at
the moment of the action, and the controller performs it and then verifies the live
result, including whether `/.well-known/security.txt` is actually served.

**Outcome, 6 December 2026.** The controller deployed the Worker `strandcue-website` and
the new live version is **`2b36d1d7-1dc1-4e7b-8404-a5289b43f520`**, created
`2026-12-06T17:46:47Z` at 100% of traffic, replacing the waitlist release
`da10c77a-06d8-4466-9c64-cf151cdfad66`; the rollback target for the whole workstream
remains `c50624b8-81fc-476f-886d-b558013f4017`, and all three are present in
`wrangler deployments list`. Four assets were uploaded — `/.well-known/security.txt`,
`/privacy/index.html`, `/delete-account/index.html` and `/support/index.html` — together
with the Worker source `website/src/waitlist-pages.ts`, which is why this was a Worker
deploy and not an asset upload alone. `website/wrangler.jsonc` was not changed.

The live verification ran **48 checks against `https://strandcue.co.za` after the deploy
and all 48 passed**: the five public routes answer 200 and an unknown route answers 404;
the site publishes exactly the three addresses `support@`, `privacy@` and `security@` and
none of the five unpublished ones appears anywhere; the placement matches the table
above; every mailto link whose visible text is an address matches the address in its own
href, with 0 mismatches; `/.well-known/security.txt` is served with 200 and
`content-type: text/plain`, carries `Contact: mailto:security@strandcue.co.za` and an
`Expires` line in the future, and is absent from the sitemap (still five routes) and from
`robots.txt`; the CSP is unchanged (`script-src 'none'`, `connect-src 'none'`,
`form-action 'self'`) and `referrer-policy: same-origin` is set on every route; the
Worker's own `/waitlist/thanks` answers 200 with `x-robots-tag: noindex`, `PUT /waitlist`
answers 405, and a browser-shaped POST answers 303 with a `Location` header. The
repository's own live gate against the new deployment read **11 checks, 11 passed, 0 on
hold**, exit 0.

A real Chromium (Playwright) submitted the live homepage form: the browser's own POST
carried `origin: https://strandcue.co.za` and `referer: https://strandcue.co.za/`, was a
navigation (`resourceType: document`), and the Worker answered **303**; the browser landed
on `https://strandcue.co.za/waitlist/thanks` with the h1 "You are on the waitlist." and
the page's mailto is `mailto:privacy@strandcue.co.za` — the new copy, live in the Worker
page. The probe row was deleted immediately and the live table was re-read as **1 row**:
the member's genuine signup, kept by the owner's decision.

## Constraints

- Never `git add .` or `git add -A`. Stage explicit paths only.
- Do **not** touch `package.json`, `package-lock.json`,
  `.assistant/tooling/instruction-map.md`, `docs/superpowers/plans/2026-10-08-strandcue-public-website.md`,
  or the other writer's untracked files (`scripts/verify-android-candidate.ts`,
  `tests/tooling/verify-android-candidate.test.ts`).
- Do **not** run `npm install` and do **not** create any `node_modules` outside the
  repository. A sibling agent damaged a home-level `node_modules` earlier in this session
  by doing exactly that.
- Preserve line endings. The committed blobs are LF; the working tree shows CRLF only
  through Windows checkout normalisation (`core.autocrlf=true`). Do not add a
  `.gitattributes` and do not "fix" the CRLF.
- The CSP string must stay byte-identical in all four pinned places, and the external-link
  allowlist must widen to exactly three addresses and no more.
- Never reflect submitted input into any response body, log line or redirect.
- Do not weaken any existing assertion to make a new one pass.

## Acceptance criteria

- Every Step 2 assertion was observed failing before the copy changed.
- `npm run lint` exits 0; `npm run test:website` passes.
- The site publishes exactly three addresses and no more.
- The allowlist permits exactly those three and rejects the five unpublished addresses
  that exist on the same domain.
- Every changed page's metadata still matches its visible content; no effective date
  moved unless the content changed substantively.
- The records state the truth about the retained live signup.
- Nothing was deployed and no Cloudflare resource was mutated.
