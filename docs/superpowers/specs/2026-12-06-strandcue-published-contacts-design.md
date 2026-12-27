# StrandCue — published contact addresses

**Status:** accepted — owner decision recorded 6 December 2026
**Tier:** T3 (personal data and governance) with a T4 production release
**Branch:** `claude/voice-and-positioning-2026-12-05`

## 1. Decision

The owner reviewed an audit of the eight StrandCue mailboxes and chose to **publish
`privacy@strandcue.co.za` and `security@strandcue.co.za`** in addition to the
`support@strandcue.co.za` that is already published on every route.

The choice was made against a stated condition: **both new inboxes must be monitored.**
The owner selected the option whose description carries that condition, so the commitment
is theirs and is recorded here so the posture can be audited later. The audit's warning
stands — an unwatched `privacy@` is a worse compliance posture than `support@` handling
everything — and the condition is the reason the placement below is safe.

`hello@`, `accounts@`, `marketing@`, `noreply@` and `alerts@` remain **unpublished**.
`noreply@` and `alerts@` are send-only and must never be displayed; `marketing@` has no
public job until the waitlist has an email provider.

## 2. The three published addresses and their jobs

| Address | Job | Where it appears |
|---|---|---|
| `support@strandcue.co.za` | General product help, sign-in and email confirmation, export failures, and the operator contact in every footer | Site-wide footer on all five routes, the 404 page, the Worker's own pages, the support page's general sections, and the terms page |
| `privacy@strandcue.co.za` | Data-subject requests: access, correction, export help, deletion, and waitlist rights | The privacy notice's privacy-request sections, the deletion instructions, and the waitlist confirmation page |
| `security@strandcue.co.za` | Security concerns and vulnerability reports | The support page's "Security or privacy concerns" section, and `/.well-known/security.txt` |

A reader who wants to **delete** data must reach the same address the privacy notice
names for privacy requests. The privacy notice already lists "account deletion help" as a
privacy-request category, so the deletion instructions and the waitlist confirmation page
must move with it or the two documents would contradict each other.

## 3. Placement

| File | Line | Current | New |
|---|---|---|---|
| `website/public/support/index.html` | 63 | `support@` in the general support intro | unchanged |
| `website/public/support/index.html` | 97 | `support@` in "Security or privacy concerns" | `security@` for a security concern, `privacy@` for a privacy request |
| `website/public/support/index.html` | 101, 114 | `support@` in "Contact support safely" and the footer | unchanged |
| `website/public/privacy/index.html` | 104 | `support@` for export/access/correction help | `privacy@` |
| `website/public/privacy/index.html` | 120 | `support@` for the POPIA and waitlist rights | `privacy@` |
| `website/public/privacy/index.html` | 129 | `support@` in "Privacy requests and contact" | `privacy@` for privacy requests, `support@` for anything else |
| `website/public/privacy/index.html` | 140 | `support@` in the footer | unchanged |
| `website/public/delete-account/index.html` | 96 | `support@` in the deletion request button and text | `privacy@` |
| `website/public/delete-account/index.html` | 107 | `support@` in the footer | unchanged |
| `website/src/waitlist-pages.ts` | 49 | `support@` in the confirmation page's deletion instruction | `privacy@` |
| `website/src/waitlist-pages.ts` | 149 | `support@` in the Worker footer | unchanged |
| `website/public/index.html` | 257 | `support@` in the footer | unchanged — the waitlist form's label names no address |
| `website/public/terms/index.html` | 104, 115 | `support@` for questions about the terms, and the footer | unchanged |
| `website/public/404.html` | 30 | `support@` in the footer | unchanged |

Every page keeps `support@strandcue.co.za` in its footer, so the existing assertion that
every route carries the operator contact still holds.

### 3.1 New file — `website/public/.well-known/security.txt`

RFC 9116 contact file, so scanners and researchers can find the security channel
machine-readably:

```
Contact: mailto:security@strandcue.co.za
Expires: 2027-12-06T00:00:00.000Z
Preferred-Languages: en
```

It must not appear in the sitemap, which stays at exactly five routes, and it must not
appear in `robots.txt`. The expiry is one year out and is a dated maintenance obligation
that must be recorded, because a lapsed `Expires` makes the file worse than no file.

**Verification point:** the Workers asset router must actually serve a path inside a
dot-directory. If `/.well-known/security.txt` answers 404 after the deploy, the
fallback is to serve it from the Worker via a route, and the implementer must report it
rather than silently leaving a dead link advertised nowhere.

## 4. The external-link allowlist is a security contract, and it widens deliberately

Three assertions currently permit exactly one address:

- `tests/website/site-security.test.ts:183` — the static site
- `tests/website/waitlist-worker.test.ts:423` — the Worker's own pages
- `tests/website/site-content.test.ts:262,273-275` — the deletion page's mailto links

They must be widened to permit **exactly three** addresses and nothing else:

```
support@strandcue.co.za
privacy@strandcue.co.za
security@strandcue.co.za
```

The `mailto:` pattern keeps its existing `(?:\?|$)` boundary so the deletion request's
subject parameter still matches, and the existing `/…`, `#…` and `https://strandcue.co.za/…`
entries are unchanged. No other domain, scheme or local-part may be permitted.

## 5. Copy governance

The new copy must satisfy the governing register: no efficacy claim, no diagnosis or
treatment claim, no causal claim, no purchase pressure, no shame, no "POPIA compliant",
no guarantee, no "stored only in", no deletion deadline near the word "delete", and no
banned cliché. Sentences aim under 20 words and never exceed 30. The metadata of every
changed page must still match its visible content, and the effective date of a page
changes only when its content changes substantively — the support, deletion and terms
pages keep 8 October 2026 because only the address inside them changes, while the privacy
notice already carries 6 December 2026 from the waitlist work.

Every address change must change the **visible text and the `mailto:` href together**,
and the link must be test-clicked. A swapped display with a stale href clicks silently to
the old address — the exact failure mode the earlier audit warned about.

## 6. Test plan

Tests are written **before** the copy, and each one must fail against the current tree.

1. The static-site allowlist permits the three addresses and still rejects a fourth
   address on the same domain, a foreign domain and a non-mailto scheme.
2. The Worker's pages allowlist permits the three addresses and rejects the same
   negatives.
3. The privacy notice carries `mailto:privacy@strandcue.co.za` in its privacy-request
   sections and still offers `support@` for anything else.
4. The support page carries `mailto:security@strandcue.co.za` in its security section.
5. The deletion instructions and the waitlist confirmation page carry
   `mailto:privacy@strandcue.co.za`.
6. **The site publishes exactly three addresses.** Every `mailto:` link across all five
   routes, the 404 page and the Worker's pages resolves to one of the three, and no
   unpublished address appears anywhere on the site.
7. `/.well-known/security.txt` exists, its `Contact` is `mailto:security@strandcue.co.za`,
   its `Expires` parses and is in the future, and it is absent from the sitemap.
8. The existing operator-contact assertion (every route carries `support@`) still holds.

## 7. Acceptance criteria

- `npm run lint` exits 0 with zero warnings.
- `npm run test:website` passes with the new assertions, and each new assertion was
  observed failing before the copy changed.
- The CSP string is unchanged and byte-identical in all four pinned places.
- The external-link allowlist permits exactly three addresses and no more.
- No unpublished address appears anywhere on the site.
- Every changed page's metadata still matches its visible content, and no effective date
  moved unless the content changed substantively.
- The records name the decision, the monitoring condition, the changed files, the
  verification and the rollback target.
- `docs/state/project-state.md` and `.assistant/audits/waitlist-2026-12-06.md` record the
  retained live signup and no longer claim the waitlist list is empty.

## 8. Rollback

The live deployment before this change is `da10c77a-06d8-4466-9c64-cf151cdfad66`; the
rollback target for the whole waitlist workstream is
`c50624b8-81fc-476f-886d-b558013f4017`. A rollback restores the previous copy and the
previous Worker; the D1 database is not touched by this change, so no data rollback is
required.

## 9. Out of scope

- `hello@`, `accounts@`, `marketing@`, `noreply@`, `alerts@` stay unpublished.
- A DMARC `rua=` reporting address (a DNS change, not a website change).
- `security.txt` for the app's workers.dev origin.
- Any change to the site's privacy notice's substantive disclosures, the retention rule or
  the operator's identity.
