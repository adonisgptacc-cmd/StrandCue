# Domain records and hardening: CAA, DNSSEC and search verification

Operator runbook for `strandcue.co.za`. Records what was changed on 2026-12-05, the
exact values, how to verify, and how to roll back.

## Domain facts (confirmed 2026-12-05)

| Property | Value |
|---|---|
| Zone | `strandcue.co.za` |
| Registrar | Woza Domains / Truehost Cloud (`https://truehost.co.za/cloud/clientarea.php`) |
| Registry | ZARC Shared Registry System (`.co.za`) |
| Nameservers | `ivy.ns.cloudflare.com`, `owen.ns.cloudflare.com` (Cloudflare authoritative) |
| Registrar domain id | `29032` |
| Registered / expires | 2026-09-20 / 2027-09-20 |
| Public edge cert | Let's Encrypt (`YE2`), SAN `*.strandcue.co.za` + apex, valid to 2027-02-17 |

Cloudflare holds the authoritative zone. The registrar holds the delegation
(nameservers, contact data, and — for DNSSEC — the DS record in the `.co.za`
parent zone).

## Change 1 — CAA (COMPLETE, verified)

**Before:** no CAA record existed. Any public CA could issue a certificate for
`strandcue.co.za` or any subdomain.

**Action:** added one CAA record in the Cloudflare dashboard
(DNS → Records → Add record → Type `CAA`):

```
Name:  @
Tag:   issue
Flags: 0
CA:    letsencrypt.org
```

`letsencrypt.org` is the CA that actually issues this zone's current edge
certificate, so this is the value that must be permitted.

**Effect:** Cloudflare automatically adds and maintains the CAA records for its
own partner CAs on a Universal/Advanced SSL zone. The authoritative result after
the change (10 records, `issue` + `issuewild` per CA):

```
0 issue      "comodoca.com"
0 issue      "digicert.com; cansignhttpexchanges=yes"
0 issue      "letsencrypt.org"
0 issue      "pki.goog; cansignhttpexchanges=yes"
0 issue      "ssl.com"
0 issuewild  "comodoca.com"
0 issuewild  "digicert.com; cansignhttpexchanges=yes"
0 issuewild  "letsencrypt.org"
0 issuewild  "pki.goog; cansignhttpexchanges=yes"
0 issuewild  "ssl.com"
```

The allowlist is wider than a single-CA lockdown because Cloudflare manages it:
it must be able to re-issue with any partner CA. Any CA outside this set
(ZeroSSL, Entrust, GlobalSign, Buypass, Actalis and similar) is now refused.

**Verified:** authoritative CAA query returns the 10 records above; TLS 1.3
handshake still succeeds with the Let's Encrypt certificate; `GET /` still
returns HTTP 200 with HSTS and CSP intact.

## Change 2 — DNSSEC (registrar step DONE 2026-12-05; awaiting parent-zone publication)

**Before:** registry WHOIS reported `DNSSEC: unsigned`. No DS record existed in
the `.co.za` parent zone.

### Cloudflare side (done)

DNS → Settings → Enable DNSSEC → Confirm. Cloudflare now signs the zone and
reports "DNSSEC is pending while we wait for the DS to be added to your
registrar."

Cloudflare's signing key (the KSK the DS must point at):

```
Key tag:      2371
Algorithm:    13  (ECDSA P-256 / SHA-256)
Digest type:  2   (SHA-256)
Digest:       2413A5F16FF6784FD67703FEB2D7F3321692C28DDEA7C84D856370CDD78302C4
Public key:   mdsswUyr3DPW132mOi8V9xESWE8jTo0dxCjjnopKl+GqJxpVXckHAeF+KkxLbxILfDLUT0rAK9iUzy1L53eKGQ==
```

As a DS record:

```
strandcue.co.za. 3600 IN DS 2371 13 2 2413A5F16FF6784FD67703FEB2D7F3321692C28DDEA7C84D856370CDD78302C4
```

**Signing is already active** — the zone publishes a DNSKEY KSK (257) and ZSK
(256), an RRSIG over the DNSKEY RRset (key tag 2371), and RRSIGs over the A and
MX RRsets (ZSK key tag 34505). The zone is therefore "signed but unanchored":
resolvers receive signatures but find no DS, so they treat the zone as
unsigned (AD flag false). Publishing the DS is what anchors it.

**Why there is no outage risk when the DS lands:** every RRset the domain
publishes is already signed, so a validating resolver that finds the DS will
validate successfully instead of seeing a bogus zone. The alternative failure
(DS published before the child is signed) would produce SERVFAIL, and does not
apply here.

### Registrar side (DONE 2026-12-05 — DS submitted to the registry)

The registrar publishes a **DNSKEY**, not a DS. ZARC is a thick registry: it
generates the DS from the DNSKEY the registrar submits and publishes that DS in
the `.co.za` parent zone.

Path taken (automatic — no manual key paste needed):

1. `https://truehost.co.za/cloud/clientarea.php` → sign in.
2. Domains → `strandcue.co.za` → **Manage Domain** (domain id `29032`).
3. Sidebar → **Manage DNSSEC**.
4. **Enable DNSSEC**. The registrar looked up the zone's signing key,
   cryptographically verified it was correctly signed, and published it to the
   registry.

Outcome confirmed on the registrar page:

```
DNSSEC enabled
1 signing record at the registry
Type DS | Key tag 2371 | Algorithm 13 | Digest type 2
Digest 2413A5F16FF6784FD67703FEB2D7F3321692C28DDEA7C84D856370CDD78302C4
```

That DS matches Cloudflare's exactly. Registry WHOIS changed from
`DNSSEC: unsigned` to `DNSSEC: signedDelegation`.

**Remaining:** the `.co.za` parent zone still has to publish the DS. Until it
does, `DS` at the parent returns 0 records, resolvers return `AD=false`, and
Cloudflare's DNS → Settings panel keeps showing *"DNSSEC is pending while we
wait for the DS to be added to your registrar"* (Cloudflare states this
usually takes ten minutes and can take up to an hour).

**Known failure mode:** the registrar session expires quickly — each new login
invalidates the previous one, and a navigation to
`clientarea.php?action=domaindetails&id=29032&modop=custom&a=manageDNSSEC`
returns the client to the login page. The DNSSEC panel is reached by opening
the domain page and **clicking** the "Manage DNSSEC" sidebar link (a POST),
not by navigating to the panel URL directly.

## Verification

Read-only checks (no repository change, no deploy):

```
# CAA present and correct
node -e "fetch('https://cloudflare-dns.com/dns-query?name=strandcue.co.za&type=CAA',{headers:{accept:'application/dns-json'}}).then(r=>r.json()).then(j=>console.log(j.Answer?.map(a=>a.data)))"

# DS published by the registry (this is the step that completes DNSSEC)
node -e "fetch('https://dns.google/resolve?name=strandcue.co.za&type=DS').then(r=>r.json()).then(j=>console.log(j.Answer?.length ?? 0))"

# Zone is signed and now validates (AD flag true = validated)
node -e "fetch('https://dns.google/resolve?name=strandcue.co.za&type=A&do=1').then(r=>r.json()).then(j=>console.log('AD=',j.AD, j.Answer?.map(a=>a.type)))"

# Site unaffected
npm run check:website
npm run check:website-transport
```

Expected after the registrar step: DS count ≥ 1, `AD=true`, and both repository
checks still PASS.

**Status as of 2026-12-05 20:00 SAST: COMPLETE.** The `.co.za` parent zone
published the DS and the chain validates end to end.

- All five `co.za` authoritative nameservers now carry the DS
  (`ns.coza.net.za`, `ns2.dns.net.za`, `ns5.dns.net.za`, `coza1.dnsnode.net`,
  `ns2us.dns.business`) — key tag 2371, algorithm 13.
- Validating resolvers return `AD=true` for the apex A query: confirmed on
  Cloudflare 1.1.1.1 and Google 8.8.8.8. The same query with `cd=1`
  (validation disabled) returns `AD=false`, which confirms the `AD` flag is
  reporting real validation rather than a default.
- Cloudflare DNS → Settings now reads "Success! strandcue.co.za is protected
  with DNSSEC." and offers "Disable DNSSEC", which confirms the zone is in the
  active state rather than the pending state.
- Registry WHOIS reports `DNSSEC: signedDelegation`.
- `npm run check:website` PASS (5 public routes + branded 404) and
  `npm run check:website-transport` PASS (all three checks).

**Transition-window note (for anyone repeating this):** during publication the
`AD` flag flapped between `true` and `false`, because the `.co.za` zone is
served by several nameservers and the DS had reached some of them but not all
of them. That is expected during the transition and is not a fault. It is also
why the rollout order matters — the zone was fully signed *before* the DS was
published, so a validating resolver never met a signed-but-unanchored child.

## Change 3 — Google Search Console ownership TXT (COMPLETE, verified 2026-12-06)

**Why:** Google Search Console's `sc-domain:strandcue.co.za` domain property is verified by a
TXT record at the apex. Google auto-verified it on 2026-12-06 through Cloudflare's Domain
Connect flow, which wrote the record after a one-time authorisation. That authorisation granted
Google no standing permission to change DNS.

```
Type     TXT
Name     strandcue.co.za
Content  google-site-verification=ML7hPzrY1saXcpRSUP9YArHL4k1X85ouK4THBmI5jNU
Proxy    DNS only (not proxied)
TTL      1 hour (automatic)
```

**Do not delete this record.** Search Console's own instruction is "To stay verified, don't
remove the DNS record." Deleting it returns the property to unverified and the submitted
sitemap stops being tracked. It does not affect how the domain resolves: it is a TXT record and
it is not proxied.

**Verified:** the record resolves on 1.1.1.1, 8.8.8.8 and the default resolver, and Search
Console reports "Ownership auto verified" with the method "Domain name provider". The apex SPF
record `v=spf1 include:_spf.cloudoon.com ~all` is separate and untouched.

```
Resolve-DnsName -Name 'strandcue.co.za' -Type TXT -Server 1.1.1.1
```

**This record also verifies Bing Webmaster Tools.** Bing has no property of its own to verify: it
accepts the site's Search Console verification and re-checks it through a View-Only link to the
Search Console account. No `bingverify` CNAME and no `msvalidate.01` meta tag were needed, and
none should be added. Deleting this one TXT record un-verifies both Search Console and Bing.

```
Cloudflare TXT google-site-verification=…  →  Search Console domain property (verified)
                                              →  Bing Webmaster Tools site (verified)
```

## Rollback

- **CAA:** delete the `CAA` record in Cloudflare (DNS → Records). The
  partner-CA records Cloudflare manages are removed with it. Effect: the zone
  returns to "any CA may issue".
- **DNSSEC:** disable at the registrar first (removing the DS from the parent
  zone), then disable in Cloudflare (DNS → Settings → Cancel Setup). Order
  matters only in that removing the DS first returns resolvers to "unsigned"
  immediately rather than leaving an anchored-but-unsigned window.
- **Google Search Console TXT:** do not delete it as part of any other DNS work.
  Deleting it un-verifies the Search Console property, and Bing Webmaster Tools inherits that
  verification. If the property is ever abandoned, remove the record deliberately and remove the
  property in Search Console at the same time.
- **Certificate safety:** neither change affects the currently served
  certificate. A CAA record that excludes the issuing CA would only surface at
  renewal time, which is why `letsencrypt.org` was used.

## Correction to earlier assumptions

Published guidance stating that `.co.za` does not support DNSSEC (the ZARC
DNSSEC statement page, registrar directories, and Truehost's own `.co.za`
support article) was **wrong for this registrar** as of 2026-12-05. Woza
Domains / Truehost Cloud exposes a working **Manage DNSSEC** control for
`strandcue.co.za` and accepts the DNSKEY submission. Verify in the client area
rather than trusting a support article.
