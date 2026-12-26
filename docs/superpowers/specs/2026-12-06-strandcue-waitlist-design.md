# StrandCue alpha waitlist — design

**Date:** 6 December 2026
**Status:** Design approved by the product owner in session on 6 December 2026. This document is the written form of that approval and is awaiting the owner's written-spec review.
**Authority:** `AGENTS.md` (project purpose, privacy rules, definition of done), `docs/superpowers/specs/2026-10-10-canonical-product-spec.md` (approved product authority), `docs/superpowers/specs/2026-10-22-strandcue-vision-website-content-design.md` (approved website content authority), `docs/superpowers/specs/2026-12-05-strandcue-voice-and-positioning-design.md` (approved voice authority), `docs/superpowers/specs/2026-10-08-strandcue-public-website-design.md` (approved website build authority)

**Scope note:** this adds one capability to the public website — a waitlist signup that collects an email address and a consent record. It does not touch the app, the Hair Passport, the guidance engine, the domain record, or any Phase 2+ feature. It stores no personal information beyond an email address, an optional fixed-option source answer, a consent flag and a consent timestamp.

---

## 1. The problem, stated precisely

The site is indexed and reachable, and it says what StrandCue is. It offers a visitor **no way to do anything**. The homepage says *"Google Play — not yet available."* (`website/public/index.html:94`) and the plan that started this round flags the gap: an interested visitor can read the site and leave.

Three facts constrain every option:

1. **The site ships zero JavaScript.** There is no script tag on any page (`tests/website/site-content.test.ts:179`), `script-src 'none'` is pinned in `website/public/_headers:2` and in `tests/website/site-security.test.ts:103`, and `connect-src 'none'` is pinned alongside it. A signup form must therefore work as a native HTML form POST.
2. **The site stated that it had no contact forms.** *"This website has no analytics, advertising, cookies, or contact forms."* appeared at `website/public/index.html:207` and `website/public/privacy/index.html:114` when this design was written, and both strings were then asserted by `tests/website/site-content.test.ts:127` and `:286`. Adding a form without changing them makes the site lie, which the content governance treats as a hard failure.
3. **`form-action 'none'` is pinned in the CSP.** A browser will refuse to submit a form to any origin while that directive stands. It is also asserted at `tests/website/site-security.test.ts:103` and in the required-directive list of `scripts/check-website.ts:48`.

### 1.1 What this design is not

It is not a marketing email list. There is no email provider in the account, no newsletter, no double opt-in, no unsubscribe link in an email body, and no automated sending. The form records a consent to be contacted once, and the list is read from the command line.

---

## 2. The decisions

Four were put to the product owner and answered in session on 6 December 2026. Each is recorded here so it can be overruled deliberately rather than by accident.

| # | Question | Owner decision | Consequence |
|---|---|---|---|
| 1 | Where is the signup stored? | **D1 in Cloudflare** | A new SQLite database on the existing Cloudflare account. The list is read with `wrangler d1 execute` from the CLI. |
| 2 | Where does the code live? | **In the site Worker** | `strandcue-website` gains a `main` script and two bindings. Not a second Worker on another hostname, not a third-party form service. |
| 3 | What does the visitor consent to? | **Email only** | One required, unticked consent box. Not Email + WhatsApp, not Email + WhatsApp + SMS. |
| 4 | Where does the form live? | **Inline on the homepage** | The form markup exists once, in `website/public/index.html`. Not a homepage button pointing at `/waitlist`. |

Two further decisions were confirmed at design approval:

| # | Question | Owner decision | Consequence |
|---|---|---|---|
| 5 | How long is a signup kept? | **Until you withdraw, or 12 months after the alpha closes — whichever comes first** | The rule is written into the privacy notice verbatim. |
| 6 | Does the form ask for a name? | **No — email address only** | Keeps the data footprint at one identifier and keeps the notice simple. See §4.3. |

---

## 3. Architecture

### 3.1 One Worker, exact routing

The `strandcue-website` Worker becomes a Worker with a script. It stays the only Worker on the hostname, keeps the same name, the same route, and the same asset configuration.

```jsonc
{
  "name": "strandcue-website",
  "compatibility_date": "2026-10-08",
  "main": "src/index.ts",
  "workers_dev": false,
  "preview_urls": false,
  "routes": [
    { "pattern": "strandcue.co.za/*", "zone_name": "strandcue.co.za" }
  ],
  "assets": {
    "directory": "./public",
    "binding": "ASSETS",
    "html_handling": "drop-trailing-slash",
    "not_found_handling": "404-page"
  },
  "d1_databases": [
    {
      "binding": "WAITLIST",
      "database_name": "strandcue-waitlist",
      "database_id": "<the identifier printed by wrangler d1 create — never commit this placeholder>"
    }
  ]
}
```

Three constraints on this file:

- **It must stay valid JSON.** `tests/website/site-security.test.ts:29` parses it with `JSON.parse`, so no comments and no trailing commas, despite the `.jsonc` extension.
- **`database_id` must be the real identifier.** It does not exist until `wrangler d1 create` runs. It is never written from memory or from a guess — see §10, step 1.
- **`assets.binding` is added.** With `main` present, the Worker reaches the static files through `env.ASSETS.fetch(request)` rather than through a bare assets-only deployment.

### 3.2 Routing table

| Request | Response |
|---|---|
| `POST /waitlist` | Validate → insert → `303 See Other` to `/waitlist/thanks` (§6) |
| `GET` / `HEAD /waitlist` | `303 See Other` to `/#waitlist` — a stray visit lands on the form |
| `GET` / `HEAD /waitlist/thanks` | Worker-generated confirmation page, `X-Robots-Tag: noindex` |
| `POST /waitlist/thanks` | `405 Method Not Allowed` |
| Any other method on `/waitlist` | `405 Method Not Allowed` |
| Everything else | `env.ASSETS.fetch(request)` — unchanged site behaviour |

The Worker intercepts nothing but the three waitlist paths. The branded 404, the trailing-slash handling, the `_headers` rules and the static routes are all the assets server's behaviour, unchanged.

**Assumption to verify at build time.** `env.ASSETS.fetch(request)` is expected to preserve `not_found_handling: "404-page"`, so a random path still returns the branded `404.html` with a real `404` status. `npm run check:website` asserts exactly this (it requests `/__strandcue-check-<uuid>` and requires HTTP 404 with branded content). If the assumption is wrong, the check fails loudly on the first local run — this is a gate, not a risk to carry.

### 3.3 Module layout

| File | Responsibility |
|---|---|
| `website/src/index.ts` | Worker entry. Routing, method and origin gates, response construction. |
| `website/src/waitlist.ts` | Validation of the submitted fields, and the store operation. No I/O of its own beyond the injected database. |
| `website/src/waitlist-pages.ts` | The confirmation page and the error pages. Static strings only. |
| `website/src/security-headers.ts` | The single source of the security-header set the Worker applies to its own responses. |
| `website/migrations/0001_waitlist_signups.sql` | The D1 schema. |
| `tests/website/waitlist-worker.test.ts` | The new test suite. |

The split follows the precedent in `workers/account-deletion/src/index.ts`: a structural `WorkerEnv` type, narrow injected client interfaces, and an injected clock. The consequence is that the whole Worker is testable with a fake database and a fixed clock — no wrangler, no network, no database file.

### 3.4 Why not the alternatives

| Alternative | Why not |
|---|---|
| A third-party form service (Formspree, Netlify Forms, Google Forms) | The list would leave Cloudflare and the operator's control, which contradicts the privacy notice and the site's own positioning. It also adds a third party to a site that currently has none. |
| A second Worker on another hostname | Two Workers on one domain means a cross-host POST, a second CSP surface and a second deployment to keep in step. The owner chose the single-Worker route. |
| Netlify Forms / Cloudflare Pages Forms on the assets layer | The site is already a Cloudflare Worker. The assets-only deployment has no form handling; adding one would replace the Worker rather than extend it. |
| A KV namespace instead of D1 | KV is eventually consistent and has no constraints. The one thing D1 gives here is a `UNIQUE` constraint on the email address and a `CHECK` constraint on the consent flag — both are load-bearing (§4.2). |

---

## 4. The data

### 4.1 Schema

```sql
CREATE TABLE IF NOT EXISTS waitlist_signups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  source TEXT,
  consent_email INTEGER NOT NULL CHECK (consent_email = 1),
  consented_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS waitlist_signups_consented_at_idx
  ON waitlist_signups (consented_at);
```

`consented_at` is ISO 8601 UTC, written by the server. `created_at` is the same clock at insert time.

### 4.2 What the constraints are doing

- **`CHECK (consent_email = 1)`** — the schema refuses to hold a row without a recorded consent. The POPIA record of consent exists by construction, not by convention. A bug in the insert path cannot produce an unconsented row.
- **`UNIQUE (email)`** — one row per address, and the insert can report "already present" without the caller comparing values.

### 4.3 What is not stored

No IP address. No user agent. No device information. No name. No phone number. No hair record. No free text of any kind.

A salted hash of the email address was considered and rejected. It would need a production secret to be worth anything, it would add a table, and it would make the list unreadable by the operator — while the email address is the thing the operator actually needs in order to contact a person.

**The name field.** The owner's decision was no name field. `AGENTS.md` requires that StrandCue collect no legal name or surname, and a public marketing form is the most likely place for a person to type their legal name. It is also not needed: an email address is sufficient to contact a person, and the notice is simpler with one identifier.

### 4.4 Retention

> A waitlist entry is kept until you ask us to delete it, or until 12 months after the technical alpha closes — whichever comes first. When it is deleted, the entry and its consent record are deleted together.

The rule is copied into the privacy notice (§8.2). Deleting the consent record with the entry is what makes "withdraw consent" mean something: after deletion there is no record of a consent that no longer stands.

### 4.5 Reading the list

```powershell
npx wrangler d1 execute strandcue-waitlist --remote --command "SELECT id, email, source, consented_at, created_at FROM waitlist_signups ORDER BY id DESC LIMIT 100"
```

Counting by source:

```powershell
npx wrangler d1 execute strandcue-waitlist --remote --command "SELECT source, COUNT(*) AS signups FROM waitlist_signups GROUP BY source ORDER BY signups DESC"
```

---

## 5. The form

### 5.1 Fields

| Field | Type | Required | Notes |
|---|---|---|---|
| `email` | `email` | Yes | `autocomplete="email"`, `maxlength="254"`. Validated server-side. |
| `source` | `select` | No | Fixed options only. The server stores the option or nothing — never a free string. |
| `consent_email` | `checkbox` | Yes | Unticked by default, `value="yes"`. Email only. |
| `company` | `text` | No | Honeypot. Off-screen, `aria-hidden`, `tabindex="-1"`. |

**The consent box is per-channel by construction.** The label names email as the only channel: *"Email me when StrandCue is ready to test."* There is no WhatsApp or SMS option, so no tick can be read as consent to a channel the operator cannot even use.

**The source options** are a closed set — `instagram`, `tiktok`, `facebook`, `whatsapp`, `google`, `friend`, `other`, and the empty default *"I would rather not say"*. A closed set gives countable channel data and leaves no room for a visitor to type something personal into a marketing field.

### 5.2 Markup

```html
<section id="waitlist" class="section" aria-labelledby="waitlist-title">
  <div class="section-heading section-heading-wide">
    <p class="eyebrow">Technical alpha</p>
    <h2 id="waitlist-title">Join the waitlist.</h2>
    <p>StrandCue is in technical alpha and is not on Google Play yet. Leave your email and we will tell you when it is ready to test.</p>
  </div>
  <form class="waitlist-form" method="post" action="/waitlist">
    <div class="field">
      <label for="waitlist-email">Email address</label>
      <input id="waitlist-email" name="email" type="email" autocomplete="email" maxlength="254" required>
    </div>
    <div class="field">
      <label for="waitlist-source">Where did you hear about us? <span class="field-hint">Optional</span></label>
      <select id="waitlist-source" name="source">
        <option value="">I would rather not say</option>
        <option value="instagram">Instagram</option>
        <option value="tiktok">TikTok</option>
        <option value="facebook">Facebook</option>
        <option value="whatsapp">WhatsApp</option>
        <option value="google">Google search</option>
        <option value="friend">A friend or family member</option>
        <option value="other">Another source</option>
      </select>
    </div>
    <div class="consent-row">
      <input id="waitlist-consent" name="consent_email" type="checkbox" value="yes" required>
      <label for="waitlist-consent">Email me when StrandCue is ready to test. You can ask us to delete your address at any time.</label>
    </div>
    <div class="honeypot" aria-hidden="true">
      <label for="waitlist-company">Company</label>
      <input id="waitlist-company" name="company" type="text" tabindex="-1" autocomplete="off">
    </div>
    <div class="actions">
      <button class="button" type="submit">Join the waitlist</button>
    </div>
  </form>
  <p class="waitlist-note">We email you about StrandCue only. <a href="/privacy#waitlist">Read the privacy notice</a>.</p>
</section>
```

The honeypot is positioned off-screen rather than hidden with `display: none`, because a field that is not rendered is a field some bots skip. It carries `tabindex="-1"` so no keyboard user can reach it and `aria-hidden="true"` so no screen reader announces it.

### 5.3 Placement

The section sits **immediately after the hero**, before `#how-it-works`. The hero already states *"Google Play — not yet available"* (`website/public/index.html:94`), so the visitor's next question — *so what do I do?* — is answered at the point of doubt rather than after five sections of product narrative. The hero's action row gains one text link, `<a class="text-link" href="#waitlist">Join the waitlist</a>`, so the form is reachable without scrolling.

The remaining section order is unchanged: `#how-it-works`, `#hair-life`, `#principles-section`, `#status`, `#privacy-and-boundaries`.

### 5.4 Styling

`website/public/styles.css` gains `.waitlist-form`, `.field`, `.field-hint`, `.consent-row`, `.honeypot`, `.waitlist-note`, and a `.result-page` layout that shares the existing `.error-page` rule (`website/public/styles.css:152`).

Rules the new styles must keep:

- The existing palette tokens only — `#FDF2E6`, `#2C172A`, `#E8EDDF`, `#63295E`, `#F37368`, `#8C2F39` and `--line: #DDCEDA` (`tests/website/site-content.test.ts:161-164`).
- `min-height: 44px` on every interactive control (`tests/website/site-content.test.ts:220`).
- `:focus-visible` styling on every new control (`tests/website/site-content.test.ts:215-218`).
- The existing `@media (prefers-reduced-motion: reduce)` block stays intact.
- No `@import` and no `url()` pointing at anything remote (`tests/website/site-security.test.ts:185`).

---

## 6. Request handling

`POST /waitlist` with `Content-Type: application/x-www-form-urlencoded`. The method routing in §3.2 runs before these gates: a `GET` on `/waitlist` is redirected to the form and never reaches them. The gates then run in this order, and each one stops the request before the next:

1. **Origin.** The `Origin` header must be `https://strandcue.co.za`, or `http://localhost:8787` / `http://127.0.0.1:8787` for local development. A missing or foreign origin is `403`. The CSP's `form-action 'self'` already stops a browser from submitting the form off-origin (§7.1); this check is the second line, and it also covers non-browser clients.

   **The null origin.** A browser always sends an `Origin` header on a POST, but under a referrer policy of `no-referrer` it cannot serialise the origin and sends the literal string `null` instead. `null` is therefore a value the gate has to handle, and it must never be confused with an absent header or with a wrong origin. A request with **no** `Origin` header is refused, because a browser does not produce that on a POST. A request whose `Origin` is exactly `null` is admitted **only** when the browser also states `Sec-Fetch-Site: same-origin` **and** `Sec-Fetch-Mode: navigate` (§7.3). An origin that is present but wrong is refused outright, and the fetch metadata never rescues it.
2. **Method.** Anything other than `POST` on `/waitlist` is `405`.
3. **Content type.** Anything other than `application/x-www-form-urlencoded` is `415`.
4. **Body size.** A `Content-Length` above 4096 bytes, or a body that turns out longer once read, is `413`.
5. **Honeypot.** A non-empty `company` field is treated as a bot: the operator returns the **normal success response** and stores nothing. The visitor sees no signal that anything was rejected.
6. **Validation.** Email and consent, server-side only (§6.1).
7. **Storage.** The insert, with duplicate handling (§6.2).

### 6.1 Validation

- **Email.** Trimmed, then lowercased. It must be non-empty, at most 254 characters, contain no whitespace, and match this shape exactly:

  ```
  /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/
  ```

  That is: a non-empty local part, one `@`, a domain of at least two dot-separated labels, no whitespace anywhere. The address is stored in its normalised form, so `Person@Example.com` and `person@example.com` are the same row. The shape is deliberately narrower than RFC 5322 — it rejects exotic but legal addresses rather than store something unusable, and it cannot accept a value containing characters that matter to an operator reading a list.
- **Consent.** The `consent_email` field must be exactly `yes`. A missing value, an empty value, or any other value is a validation failure. The checkbox is unticked in the markup, so a correct visitor has to actively tick it.
- **Source.** If present, it must be one of the seven named values — `instagram`, `tiktok`, `facebook`, `whatsapp`, `google`, `friend`, `other` — or the empty string. Anything else is stored as absent. An unexpected value is never written to the database.
- **Client input is never trusted.** Nothing the browser sends is taken at face value: the honeypot, the consent flag, the source vocabulary, the email shape and the length limit are all re-checked on the server.

### 6.2 Storage

```sql
INSERT INTO waitlist_signups (email, source, consent_email, consented_at, created_at)
VALUES (?, ?, 1, ?, ?)
ON CONFLICT(email) DO NOTHING
```

`ON CONFLICT(email) DO NOTHING` is used rather than catching a constraint error and matching on its message text, because the error text is a provider detail and the change count is not.

The result is read from `run()` and its `meta.changes` — the number of rows the statement changed. A fresh insert changes one row; `ON CONFLICT(email) DO NOTHING` on an address that is already present changes none. `RETURNING id` is deliberately absent: D1 does not populate `results` for a write, so the row count cannot be read from it.

- **`meta.changes` greater than zero → stored.** The visitor gets `303` to `/waitlist/thanks`.
- **`meta.changes` of zero → the address was already on the list.** The visitor gets the **same** `303` to `/waitlist/thanks`. A duplicate and a new signup are indistinguishable from outside, so the endpoint cannot be used to discover who is on the list. The original `consented_at` is left untouched: consent is not silently extended by a repeat visit.

A storage failure is not a duplicate. The insert is not caught and mapped to "already on the list"; the error propagates and the visitor is told the signup could not be saved.

### 6.3 Responses

| Outcome | Status | Body |
|---|---|---|
| Stored, or already present | `303` | `Location: /waitlist/thanks` |
| Honeypot filled | `303` | `Location: /waitlist/thanks` — nothing stored |
| Email missing or malformed | `400` | Error page: *"That email address does not look right. Check it and try again."* |
| Consent not given | `400` | Error page: *"Please tick the box to confirm you want us to email you."* |
| Foreign or missing origin | `403` | Error page: *"This request was not accepted."* |
| Null origin without a same-origin navigation | `403` | Error page: *"This request was not accepted."* |
| Wrong method | `405` | Error page: *"That request is not supported here."* |
| Wrong content type | `415` | Error page: *"That request is not supported here."* |
| Body too large | `413` | Error page: *"That request was too large."* |
| Storage failed | `500` | Error page: *"We could not save your signup. Please try again later."* |

**No response body ever contains submitted input.** Not the email address, not the name, not the source. The error pages are fixed strings. This means there is no injection surface in the Worker-generated pages and no submitted personal information ends up in a response body, a cache, or a Cloudflare log line. The cost is that a visitor who mistypes their address retypes it; the form has one field, so that is a rare and cheap outcome.

**A storage failure logs a fixed string.** The Worker console gets a message with the failure kind and no user data.

---

## 7. Security

### 7.1 The one CSP change

`website/public/_headers:2` changes `form-action 'none'` → `form-action 'self'`. Without it the browser refuses the submission outright. Nothing else in the policy changes:

```
default-src 'self'; script-src 'none'; style-src 'self'; img-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'
```

`script-src 'none'` and `connect-src 'none'` are kept, so the site still ships no executable script and the form still cannot be turned into an XHR. `form-action 'self'` permits exactly one target: this origin.

### 7.2 Worker-generated responses carry their own headers

`_headers` is applied by the assets server. A response the Worker builds itself bypasses it, so the Worker sets the full set on every response it produces:

```
content-security-policy: default-src 'self'; script-src 'none'; style-src 'self'; img-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'
x-content-type-options: nosniff
referrer-policy: same-origin
permissions-policy: camera=(), microphone=(), geolocation=(), payment=()
x-frame-options: DENY
strict-transport-security: max-age=86400
```

`/waitlist/thanks` additionally carries `x-robots-tag: noindex`.

The CSP string lives in one place, `website/src/security-headers.ts`, and a test asserts it is byte-identical to the `form-action 'self'` policy in `website/public/_headers`. If either side changes alone, the test fails. This duplication is deliberate: the assets server cannot be asked for its headers at runtime, and a silent divergence would leave the confirmation page with a weaker policy than the rest of the site.

### 7.3 The referrer policy and the null origin

**The site sends `Referrer-Policy: same-origin`.** It shipped as `no-referrer`, and that value broke the form for every real visitor. Per MDN's `Referrer-Policy` → "Effect on the `Origin` header", a user agent sets the `Origin` header to the literal string `null` on a request that is not `GET`/`HEAD` and is not in `cors`/`websocket`/`webtransport` mode — that is, on an **HTML form navigation** — when the referrer policy is `no-referrer`. A form navigation from `https://strandcue.co.za` to `https://strandcue.co.za/waitlist` is same-origin, but the browser cannot serialise the origin under `no-referrer`, so it sent `Origin: null` and the origin gate refused it with `403`. MDN records the same behaviour in Firefox and Safari, so the form was broken in every browser.

`same-origin` is the right value for this site, and it weakens nothing:

- Under `same-origin` the browser sends the **real** origin for a same-origin request — the form POST arrives with `Origin: https://strandcue.co.za` — and sends `Origin: null` for a **cross-origin** request. A cross-site form post is still refused by the origin gate, exactly as before.
- The site loads **no third-party resources at all** (`script-src 'none'`, `style-src 'self'`, `img-src 'self'`, `connect-src 'none'`), so under `same-origin` the `Referer` header goes to this origin and nowhere else. The referrer of the form POST is the public homepage URL; the submitted email address is never in it.
- The CSP is unchanged. `script-src 'none'`, `connect-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'` and `form-action 'self'` stay byte-identical, in `website/public/_headers`, in `website/src/security-headers.ts` and in both pinned test expectations.

**The null-origin admission rule.** A request can still arrive with `Origin: null` — a privacy extension, a hardened browser, or any future change to the referrer policy. The gate therefore treats an `Origin` whose value is exactly the string `null` as "no usable origin", and admits such a request **only** when the browser also states `Sec-Fetch-Site: same-origin` **and** `Sec-Fetch-Mode: navigate`.

`Sec-Fetch-Site` and `Sec-Fetch-Mode` are forbidden header names: no page script, form, iframe or redirect in a browser can set them. The browser derives `Sec-Fetch-Site` from the real relationship between the initiator's URL and the request URL, so a request initiated by any other site — including one from a sandboxed iframe on another site — always carries `cross-site` or `same-site`, never `same-origin`. This is a CSRF control, not an authentication control: it protects against a malicious page in a visitor's browser, which is the threat the origin gate exists for. A non-browser client could forge both headers, but such a client could already send `Origin: https://strandcue.co.za`, which the gate has always accepted, so this is not a new exposure.

| Request | Result |
|---|---|
| `Origin: https://strandcue.co.za` | `303`, the row is stored |
| `Origin: null` + `Sec-Fetch-Site: same-origin` + `Sec-Fetch-Mode: navigate` | `303`, the row is stored |
| `Origin: null` + `Sec-Fetch-Site: cross-site` | `403`, nothing stored |
| `Origin: null` + `Sec-Fetch-Site: same-site` | `403`, nothing stored |
| `Origin: null` + `Sec-Fetch-Site: same-origin` + `Sec-Fetch-Mode: cors` | `403`, nothing stored |
| `Origin: null` with no `Sec-Fetch-*` headers | `403`, nothing stored |
| no `Origin` header at all | `403`, nothing stored |
| `Origin: https://evil.test` + `Sec-Fetch-Site: same-origin` + `Sec-Fetch-Mode: navigate` | `403`, nothing stored |

**The live gate has to follow the path a visitor actually takes.** Under `same-origin` the ordinary browser path is a POST that carries the **real** origin, not `null`. The live gate therefore posts to `/waitlist` with `Origin: https://strandcue.co.za` and the fetch metadata a browser sends, and requires the Worker's `303` with a `Location` header. The null-origin check is defence in depth and no longer the path any visitor takes, so on its own it could not detect a Worker that refused the site's own origin — the check that guards the gate has to exercise the real path. The gate also requests `/waitlist/thanks` as a browser navigation and requires a `200` carrying `x-robots-tag: noindex`, because that is where every successful signup lands; a narrowing of `run_worker_first` that sent the path back to the asset router would fail the gate instead of landing every successful signup on the not-found page.

Both of those checks are write-free. The POST fills the honeypot field, so the Worker answers with the ordinary success redirect and stores nothing, and the confirmation page is a GET. The honeypot body is one exported constant, `WAITLIST_HONEYPOT_BODY` in `scripts/check-website.ts`, and a test posts that exact constant through the Worker to prove it stores nothing, so the checker and the Worker cannot drift apart on the honeypot field name.

### 7.4 What is deliberately not added

- **No external links.** The site's link allowlist (`tests/website/site-security.test.ts:186`) permits only `/…`, `#…`, `https://strandcue.co.za/…` and a `mailto:` to one of the three published addresses — `support@`, `privacy@` or `security@` at `strandcue.co.za`, with the address ending either at the end of the string or at its `?` boundary, so a subject parameter is permitted. The privacy notice names the Information Regulator in text without linking to it, so the allowlist needs no widening for it: adding a regulator link later is a deliberate change with its own review.
- **No rate limiting.** Deferred, with a stated trigger: the first junk signups. The honeypot and the `UNIQUE` constraint are the controls that are actually justified by evidence so far.
- **No CAPTCHA or challenge.** It would add a third-party script, and the site ships none.
- **No analytics, no cookies, no third-party script.** Unchanged. The waitlist form is the only new thing on the site and it adds none of these.

---

## 8. Copy and page changes

### 8.1 Homepage

**New section** — the markup in §5.2, placed immediately after the hero.

**Hero action row** gains one link: `<a class="text-link" href="#waitlist">Join the waitlist</a>`.

**The boundary sentence** at `website/public/index.html:247` changes from:

> This website has no analytics, advertising, cookies, or contact forms. It does not collect your hair record.

to:

> This website has no analytics, advertising, or cookies. The waitlist form collects your email address, your consent, and an optional answer about where you heard about us. It does not collect your hair record.

The no-analytics, no-advertising and no-cookies claims stay, because they are still true. The "or contact forms" clause goes, because it is no longer true.

### 8.2 Privacy notice

**Effective date.** `<time datetime="2026-10-08">8 October 2026</time>` → `<time datetime="2026-12-06">6 December 2026</time>` (`website/public/privacy/index.html:64`). The other three policy pages keep 8 October 2026, because their content does not change.

**Section navigation** gains one entry, placed after "Retention and account deletion":

```html
<li><a href="#waitlist">The waitlist</a></li>
```

**New section**, between `#retention` and `#website`:

```html
<section id="waitlist" aria-labelledby="waitlist-title">
  <h2 id="waitlist-title">The waitlist</h2>
  <p>The waitlist form on the home page asks for your email address and, if you choose, where you heard about us. It also records that you asked us to email you and the time you did it.</p>
  <p>We do not collect your name, your IP address, or any device information with a waitlist entry. The waitlist does not receive your hair record.</p>
  <p>We use a waitlist entry to email you when StrandCue is ready to test, and to count where signups come from. We do not sell it, and we do not share it with anyone else.</p>
  <p>Waitlist entries are stored in a Cloudflare D1 database. Common Sense Inc. is the only party that reads them.</p>
  <p>A waitlist entry is kept until you ask us to delete it, or until 12 months after the technical alpha closes — whichever comes first. When it is deleted, the entry and its consent record are deleted together.</p>
  <p>To see what we hold, ask us to correct it, or ask us to delete it, email <a href="mailto:support@strandcue.co.za">support@strandcue.co.za</a>. The Protection of Personal Information Act (POPIA) gives you these rights. You can also complain to the Information Regulator.</p>
</section>
```

**The website section** at `website/public/privacy/index.html:124` changes from:

> This website has no analytics, advertising, or cookies. It uses no third-party scripts and does not collect your hair record. Email links open your own email application.

to:

> This website has no analytics, advertising, or cookies. It uses no third-party scripts and does not collect your hair record. The waitlist form is the one place this site asks for your details. Email links open your own email application.

(The paragraph originally read "no analytics, advertising, cookies, or contact forms". The false "or contact forms" clause was already removed when the homepage form shipped, because the site then had a contact form and the notice would otherwise have been lying. The paragraph above is that corrected text, and this step adds the waitlist sentence to it.)

**The Cloudflare paragraph** in "Service providers and access" changes from:

> **Cloudflare** hosts this public website, the Android app-link and recovery pages, and the scheduled account deletion worker. That worker communicates with Supabase to complete deletion. This website does not display or accept your hair record.

to:

> **Cloudflare** hosts this public website, the Android app-link and recovery pages, the scheduled account deletion worker, and the waitlist database. That worker communicates with Supabase to complete deletion. The waitlist holds an email address and a consent record. This website does not display or accept your hair record.

### 8.3 Copy rules this text holds to

- **"POPIA compliant" is never claimed.** `tests/website/site-content.test.ts:287` forbids `POPIA.compliant` and the pattern also catches the hyphenated form. The notice states what the Act gives a person, and does not claim compliance.
- **"Guarantee" never appears** in the notice — the same forbidden pattern.
- **No deletion deadline is promised** near the word "delete". The same pattern forbids `delete…within <number>`.
- **No "stored only in"** claim. The notice says the entries are stored in a Cloudflare D1 database, which is what happens.
- **No end-to-end encryption claim.** The same pattern forbids it, and the site does not make one.
- **Short sentences.** The register's aim is under 20 words and its ceiling is 30. Every sentence in the new copy is under 25 words; three land just above the aim, at 21, 21 and 24 words. None reaches the ceiling.
- **No efficacy claim, no diagnosis, no purchase pressure, no shame.** The section asks for an email and says when it will be used. It does not tell the visitor their hair needs anything.

### 8.4 The confirmation page

Served by the Worker at `/waitlist/thanks`, `noindex`, using the site's own header, footer and `styles.css`:

> **You are on the waitlist.**
>
> We will email you when StrandCue is ready to test.
>
> You can ask us to delete your address at any time — email support@strandcue.co.za.

It carries the operator name and the support address, like every other page on the site. It is **not** added to `website/public/sitemap.xml`, and it is **not** added to the JSON-LD.

### 8.5 The error pages

One layout, a fixed title and a fixed message per failure kind (§6.3). The same header and footer. A link back to `/#waitlist`. No submitted input, ever.

---

## 9. Tests

### 9.1 New suite — `tests/website/waitlist-worker.test.ts`

| # | Test |
|---|---|
| 1 | A request to any path other than the waitlist paths reaches the assets binding |
| 2 | `POST /waitlist` with a foreign `Origin` is `403` and stores nothing |
| 3 | `POST /waitlist` with no `Origin` is `403` and stores nothing |
| 4 | `POST /waitlist` with the production `Origin` is accepted |
| 5 | A non-urlencoded content type is `415` |
| 6 | An oversized body is `413` |
| 7 | `GET /waitlist` is `303` to `/#waitlist` |
| 8 | `POST /waitlist/thanks` is `405` |
| 9 | A valid signup is stored and answered with `303` to `/waitlist/thanks` |
| 10 | The email address is trimmed and lowercased before it is stored |
| 11 | A missing email, an empty email and a malformed email are each `400` |
| 12 | A missing or wrong consent value is `400` |
| 13 | An allowed source value is stored; an unknown source value is stored as absent |
| 14 | A duplicate email produces the same response as a new signup and does not add a row |
| 15 | A duplicate signup does not change the original `consented_at` |
| 16 | A filled honeypot stores nothing and still returns the success response |
| 17 | A storage failure is `500` and the body contains no internal detail |
| 18 | Every Worker-generated response carries the full security-header set |
| 19 | `/waitlist/thanks` carries `x-robots-tag: noindex` |
| 20 | No response body contains any submitted value |
| 21 | The Worker's CSP is byte-identical to the `form-action 'self'` policy in `_headers` |
| 22 | The homepage contains the waitlist form with the four expected fields, an unticked required consent box and the privacy link |
| 23 | The homepage and the privacy notice no longer claim the site has no contact forms |
| 24 | The privacy notice contains the waitlist section and the approved retention rule |
| 25 | The privacy notice makes no POPIA-compliance, guarantee, encryption or deletion-deadline claim |
| 26 | `POST /waitlist` with `Origin: null` and `Sec-Fetch-Site: same-origin` + `Sec-Fetch-Mode: navigate` is `303` and stores the row |
| 27 | `POST /waitlist` with `Origin: null` and `Sec-Fetch-Site: cross-site` is `403` and stores nothing |
| 28 | `POST /waitlist` with `Origin: null` and `Sec-Fetch-Site: same-site` is `403` and stores nothing |
| 29 | `POST /waitlist` with `Origin: null` and `Sec-Fetch-Site: same-origin` + `Sec-Fetch-Mode: cors` is `403` and stores nothing |
| 30 | `POST /waitlist` with `Origin: null` and no `Sec-Fetch-*` headers is `403` and stores nothing |
| 31 | `POST /waitlist` with no `Origin` header at all is `403` and stores nothing |
| 32 | `POST /waitlist` with a foreign `Origin` and `Sec-Fetch-Site: same-origin` + `Sec-Fetch-Mode: navigate` is `403` and stores nothing — a wrong origin is never rescued by the fetch metadata |

### 9.2 Existing tests that change, and why

Each change is a deliberate update to a stated intent, not a relaxation to make a test pass.

| File and line | Current intent | New intent |
|---|---|---|
| `tests/website/site-security.test.ts:50-53` | *"static site must not execute the existing Worker"* — the site must not run the destructive account-deletion Worker | The website Worker is now a script. The assertion becomes `main` is `src/index.ts`, `triggers` is still undefined, the Worker is still not the deletion Worker, and the name and routes are unchanged. The original purpose — keeping the deletion Worker off the public site — is kept and stated more precisely. |
| `tests/website/site-security.test.ts:56-63` | The asset configuration is exactly three keys | The same three keys plus `binding: "ASSETS"` |
| `tests/website/site-security.test.ts:103` | The CSP string with `form-action 'none'` | The CSP string with `form-action 'self'` |
| `tests/website/site-security.test.ts:156-186` | No form, no iframe, no executable script anywhere | Exactly one form is allowed, and only on the homepage, and it must be `method="post" action="/waitlist"`. Every other page still has no form. The executable-script rules are untouched. |
| `tests/website/site-content.test.ts:127` | The homepage says the site has no contact forms | The homepage says the site has no analytics, advertising or cookies, and describes the waitlist form |
| `tests/website/site-content.test.ts:199` | The homepage has no `<button>` at all | The only permitted button is the waitlist submit. The test's real intent — no button that implies the app is available to download — is preserved by continuing to forbid any button whose text mentions Play, download or install. |
| `tests/website/site-content.test.ts:235-251` | Every non-home page carries the 8 October 2026 effective date | Each page carries **its own** effective date: 6 December 2026 on the privacy notice, 8 October 2026 on the other three. |
| `tests/website/site-content.test.ts:286` | The privacy notice says the site has no contact forms | The privacy notice says the site has no analytics, advertising or cookies, and names the waitlist form |
| `scripts/check-website.ts:48` | `form-action 'none'` is a required directive | `form-action 'self'` |
| `tests/website/site-security.test.ts:108` | The static referrer policy is `no-referrer` | The static referrer policy is `same-origin`, because `no-referrer` makes the browser send `Origin: null` on a form navigation and the origin gate then refuses the visitor's own form post (§7.3) |
| `tests/website/waitlist-worker.test.ts:391` | The Worker's own referrer policy is `no-referrer` | The Worker's own referrer policy is `same-origin` — the same value, for the same reason (§7.3) |
| `scripts/check-website.ts:52` | The required referrer policy is `no-referrer` | The required referrer policy is `same-origin`, so the live gate fails if the deployed policy drifts back to the value that broke the form (§7.3) |

`scripts/check-website.ts:6` keeps its five public routes. `/waitlist/thanks` is **not** added to the checker's route list: it is a Worker-generated, `noindex` confirmation page, not a public page, and the checker asserts canonical metadata and indexability that do not apply to it. It is verified separately, by its own test and by a live navigation check of its own — `/waitlist/thanks (browser navigation)`, which requires a `200` and `x-robots-tag: noindex`, so a narrowing of `run_worker_first` that sent the path back to the asset router would fail the gate instead of landing every successful signup on the not-found page.

### 9.3 Coverage and gates

- `vitest.config.ts` gains `website/src/**/*.ts` to `coverage.include` and to `criticalModules`, which applies the existing per-file floor of 80% lines, statements, functions and branches to every new file.
- The root `package.json` lint script gains `website/src`, and the root `tsconfig.json` include gains `website/src/**/*.ts`. `AGENTS.md` makes lint and typecheck part of the definition of done, so the new code has to sit inside those gates rather than beside them.
- The root `package.json` is contended by another writer. The lint-script change is staged as a single hunk, leaving the other writer's metadata block unstaged and untouched.

---

## 10. Rollout

Local first, production last. Each production step needs the owner's approval at the moment it happens, per `.assistant/governance/precedence.md`.

**Local, no approval needed**

1. Implement the Worker, the migration, the copy, the styles and the tests.
2. `npm run lint`, `npm run typecheck`, `npm run test:website`, `npm test`, `npm run test:coverage`.
3. `npm run website:dev` and exercise the form against a local D1 database.

**Production, each step approved separately**

4. `npx wrangler d1 create strandcue-waitlist` — creates the database. The command prints a `database_id`. That exact identifier is pasted into `website/wrangler.jsonc`. **It is never written from memory or from a guess.**
5. `npx wrangler d1 migrations apply strandcue-waitlist --remote --config website/wrangler.jsonc` — applies `0001_waitlist_signups.sql` to the production database.
6. `npm run website:deploy` — publishes the Worker.

**Verification after the deploy**

7. `npm run check:website` — 11/11 PASS, including the branded 404 through `env.ASSETS.fetch`, the browser-navigation guard, the two null-origin guards, the production-origin guard and the confirmation-page guard.
8. `npm run check:website-transport` — 3/3 PASS.
9. A live submission with a test address of the owner's choosing, confirmed present with `wrangler d1 execute`, then deleted from the table so no test row is left behind.
10. The JSON-LD still parses on all five routes, the sitemap still serves five entries, the console is clean.

**Rollback.** The version currently live is `c50624b8-81fc-476f-886d-b558013f4017` (the SEO deploy of 6 December 2026). That is the rollback target for the waitlist deploy. Rolling back the Worker restores the previous site behaviour; the D1 database and its rows are untouched by a rollback and are removed separately if needed.

---

## 11. Definition of done

- `npm run lint` exits 0 with zero warnings.
- `npm run typecheck` is clean **for this workstream's files**: no `tsc` error may name a file this design creates or modifies. The gate itself cannot exit 0 on this working tree — the other writer's untracked `scripts/verify-android-candidate.ts` and `tests/tooling/verify-android-candidate.test.ts` carry 9 pre-existing `tsc` errors, none of them in this workstream. Do not edit those files to make the gate green.
- `npm run test:website` passes in full.
- `npm test` passes, apart from the three pre-existing failures in the untracked `tests/tooling/verify-android-candidate.test.ts`, which fail identically on the base commit.
- `npm run test:coverage` meets the thresholds, including the new per-file floor on `website/src/**`.
- `npm run check:website` and `npm run check:website-transport` pass against the live origin.
- The decision and the reasoning are recorded in `docs/state/project-state.md`.
- No Phase 2+ feature is delivered as current behaviour.
- No new table in the app database, so no ownership test is required — the D1 table is single-tenant and holds no account-scoped records.

---

## 12. Out of scope

Explicitly not in this design:

- Email sending. No provider, no welcome email, no launch email, no unsubscribe flow. The form records a consent; contacting the list is a manual act the owner takes from the CLI.
- A second consent channel. No WhatsApp, no SMS.
- Rate limiting, CAPTCHA, or a challenge. Deferred until junk signups are real.
- An admin dashboard, a signups CSV export, or a way to read the list from the browser.
- A navigation link to the waitlist on any page. The hero link is the only entry point.
- Any change to the terms, delete-account or support pages.
- Any change to the JSON-LD, the sitemap, the robots file, the DNS record or the domain configuration.
- Any change to the app, the domain package, the guidance engine or the account-deletion Worker.
- A `/waitlist` landing page. The form is inline on the homepage, and `/waitlist` simply redirects to it.
