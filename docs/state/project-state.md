# StrandCue project state

## Task (in progress, NOT complete)
Continue the uncommitted dependency repair. Per instructions, commit ONLY scoped dependency changes + evidence if gates exit 0 and reviews approve; otherwise leave uncommitted and report the precise blocker. No push/merge/deploy/publish/hosted-resource change. Garnier and R2/R3/beta remain HOLD.

## Environment (confirmed)
- HEAD (dependency-repair task): aab1eb1d97331ceaf1cde8c03c2b2cdef5b3b2d2 (clean commit)
- Current branch: `claude/voice-and-positioning-2026-12-05`, created from the detached HEAD `aab1eb1`; the commits made on it are listed in the voice-and-positioning section below.
- Git status (working tree): modified protected `.assistant/tooling/instruction-map.md` (preserve), `package.json` and protected `package-lock.json` (preserve — not this work); untracked `archive/`, `docs/product/...`, `docs/superpowers/plans/...`, `docs/verification/...`, `scripts/verify-android-candidate.ts`, `tests/tooling/verify-android-candidate.test.ts` (preserve unrelated work). `docs/state/` was untracked at `aab1eb1`; `docs/state/project-state.md` is now tracked, as are `docs/product/play-store-listing.md` and `docs/superpowers/plans/2026-12-05-strandcue-voice-and-positioning.md`.
- System Node: v25.1.0 (fails engines >=24 <25). Obtained Node 24.22.3 at `$env:TEMP\node24\node-v24.22.3-win-x64\node.exe` (verified v24.22.3; npm 11.19.1). `check:runtime` → NODE-RUNTIME-PASS v24.22.3, exit 0.
- All commands below run with Node 24.22.3 first on PATH.

## Dependency investigation — decisions (evidence-based)

### 1. tar — KEEP tar 7.5.22; do NOT adopt tar 8.0.5
- eas-runner `package.json` overrides `tar@7.5.19→7.5.22`; `runner-dependency-refresh.test.ts` pins eas-runner `tar 7.5.22` (major 7) — test passes.
- Installed eas-cli 27.10.0 in a temp probe: resolved top-level `tar 7.5.22`; eas-cli source `require('tar)` in 5 build/upload files (`build/build/utils/repository.js`, `build/commands/upload.js`, `build/simulator/appArchive.js`, `build/utils/download.js`, `build/commandUtils/new/commands.js`).
- Forced tar 8.0.5 in probe: eas-cli's `require('tar')` resolves to tar 8.0.5 (`type: "module"`, CJS `main: ./dist/commonjs/server/index.min.js`) and loads, but tar 8 is a major ESM/module change and full `eas build` packaging compatibility cannot be demonstrated without EXPO_TOKEN/a real signed Android build (EAS/HOLD; no hosted-resource changes permitted). `eas-cli --version` alone is insufficient; I went further (installed eas-cli, traced require sites, load-tested tar 8).
- tar 7.5.22 has NO active advisory in the live root audit. No security benefit to moving to tar 8.
- DECISION: keep tar 7.5.22, no override change, no test change. Evidence recorded here.

### 2. minimatch — new advisory GHSA-c859-jr93-m5j4 is UNEXCEPTED; do NOT add exception
- Live root `npm audit --include=dev --json` (Node 24): 9 vulnerabilities — cross-spawn CRITICAL (GHSA-ghv9-86vm-4v8m), ws HIGH (GHSA-37g9-w4hg-h9qr), miniflare HIGH, wrangler HIGH, terser moderate (GHSA-6jpm-p5cq-9q44), minimatch moderate (TWO advisories: GHSA-g3hv-75wg-m249 [existing exception] AND GHSA-c859-jr93-m5j4 [NEW, range 7.0.0-11.0.7]), expo moderate, @expo/fingerprint moderate, node-forge low (GHSA-w73w-hhm4-q25p).
- minimatch 10.2.6 (root lockfile) is affected by BOTH minimatch advisories. Exception registry `docs/verification/dependency-advisory-exceptions.json` contains ONLY GHSA-g3hv-75wg-m249 (approvedOn 2026-11-20, reviewOn 2026-12-03, expiresOn 2026-12-10, owner StrandCue maintainer, paths @expo/fingerprint/expo/minimatch, surfaces android+production+web). No entry for GHSA-c859-jr93-m5j4 anywhere in docs (grep found none).
- Policy: moderate/high advisory with no exception → ADVISORY-UNEXCEPTED. Critical (cross-spawn) CANNOT be excepted — must be removed/upgraded (transitive of @expo/spawn-async, @react-native/debugger-shell, eslint).
- DECISION: no minimatch exception added (no genuine maintainer approval documented for GHSA-c859-jr93-m5j4; instructed not to backdate approvedOn, not to alter a test clock, not to change policy tests to force a pass). No minimatch upgrade (would require Expo/fingerprint change; out of scope, risky). New minimatch advisory remains unexcepted → contributes to audit HOLD.

## Gate results under Node 24.22.3 (exact commands + exit codes)
- `node scripts/check-runtime.ts` → NODE-RUNTIME-PASS v24.22.3, exit 0
- `npm run audit:dependencies` → DEPENDENCY-POLICY-HOLD, findingCount 10, exit 1
  - root: HOLD (ADVISORY-SEVERITY, ADVISORY-UNEXCEPTED; critical:1 high:3 moderate:4 reviewedAdvisories:1)
  - workers/account-deletion: HOLD (ADVISORY-UNEXCEPTED, ADVISORY-SEVERITY)
  - tools/eas-runner: HOLD (ADVISORY-SEVERITY; raw critical:1 high:3 moderate:13 reviewedAdvisories:5)
  - tools/mutation-runner: HOLD (ADVISORY-SEVERITY; raw critical:1)
- `npm run verify` → exit 2. Stops at `typecheck` (tsc --noEmit) on UNTRACKED `scripts/verify-android-candidate.ts` / `tests/tooling/verify-android-candidate.test.ts` (readonly `string[]` vs mutable, expected 1-3 args got 4, expected 1 arg got 2). These are pre-existing untracked additions unrelated to dependency repair; preserved per instructions. verify never reaches lint/test/audit.
- `vitest run` (full suite) → 3 failed tests, ALL in untracked `tests/tooling/verify-android-candidate.test.ts` (lines 51, 68, 91: expects true/false, PASS/HOLD, exitCode 0). All other 290 test files / 5575 tests pass. These are "the three claimed pre-existing test failures" — baseline, unrelated to dependency repair, no regressions introduced (no diff made yet).
- Individual dependency-policy tooling tests under Node 24: ALL PASS (exit 0)
  - runner-dependency-refresh (tar/minimatch/nanoid/ajv/yaml/qs) + runner-dependency-policy + eas-config: 41 passed
  - dependency-policy.test.ts: 92 passed
  - audit-dependencies-cli.test.ts: 29 passed

## Pre-existing failures vs regressions
- The 3 verify-android-candidate.test.ts failures exist in the current baseline tree (untracked files, not on HEAD aab1eb1). No code changes have been made, so there are zero regressions from this diff.
- Attempted an isolated clean-HEAD worktree reproduction; confounded by environment artifacts (300 parallel workers, symlinked node_modules, subprocess cwd/execPath) — not relied upon. Worktree removed; no disturbance to dirty tree.

## Reviews
- Independent correctness/security review: NOT obtained (single-agent session; no second reviewer available). Self-review only. This is an unfulfilled gate requirement.
- EAS tar compatibility decision: self-reviewed above (keep tar 7; evidence: eas-cli require sites, tar 8 module type, no demonstrable build compatibility under HOLD).
- Residual advisory dispositions: cross-spawn CRITICAL cannot be excepted; new minimatch advisory has no documented approval; other advisories unexcepted.

## Conclusion
Gates do NOT exit 0 (audit:dependencies exit 1 HOLD; verify exit 2 at typecheck). Per the task: leave the work UNCOMMITTED and report the precise blocker. No commit made. No push/merge/deploy/publish/hosted change.

---

# Separate task — domain hardening (CAA + DNSSEC), authorised 2026-12-05

This is a **different task** from the dependency repair above. The dependency
task is untouched by it and still stands as recorded. Full procedure, values and
rollback: `docs/runbooks/domain-caa-dnssec.md`.

## What was decided
- **CAA is done and verified.** One manual record (`@ 0 issue "letsencrypt.org"` —
  the CA that issues the live edge cert). Cloudflare auto-manages the partner-CA
  set; the authoritative result is 10 records. Verified by authoritative DNS
  query, and the TLS 1.3 handshake plus `GET /` were re-checked afterwards
  (HTTP 200, HSTS and CSP intact).
- **DNSSEC is half done.** Cloudflare side complete (DNS → Settings → Enable
  DNSSEC → Confirm); Cloudflare publishes the KSK (key tag 2371, alg 13) and
  signs the DNSKEY, A and MX RRsets. The zone is signed but unanchored
  (`AD=false`, no DS in the `.co.za` parent).
- **Publish order was chosen on evidence, not assumption.** Because every
  published RRset is already signed, adding the DS completes the chain without
  a bogus-zone/SERVFAIL window. The reverse order (DS before signing) would
  have caused SERVFAIL and was therefore avoided.
- **The registrar takes a DNSKEY, not a DS** (ZARC is a thick registry and
  generates the DS itself). The Cloudflare DS string is recorded in the
  runbook as a fallback reference only.
- **Rollback order for DNSSEC:** remove the DS at the registrar first, then
  disable in Cloudflare.

## Where it left off
- **BOTH CHANGES ARE COMPLETE AND VERIFIED (2026-12-05 20:00 SAST).**
- CAA: live. One manual record (`@ 0 issue "letsencrypt.org"`) plus the
  partner-CA set Cloudflare maintains — 10 authoritative CAA records.
- DNSSEC: live and validating. Cloudflare signs the zone; the registrar
  published the DS to ZARC; all five `.co.za` authoritative nameservers carry
  it (key tag 2371, alg 13); 1.1.1.1 and 8.8.8.8 both return `AD=true` on the
  apex A query, and the same query with validation disabled returns
  `AD=false`; Cloudflare's DNS → Settings reads "Success! strandcue.co.za is
  protected with DNSSEC."
- Website gates re-run after both changes: `npm run check:website` PASS on all
  5 public routes + branded 404; `npm run check:website-transport` PASS on all
  three checks (http-redirect, http-redirect-host, https-strict-transport-security).
- Full procedure, values, verification commands and rollback:
  `docs/runbooks/domain-caa-dnssec.md`.
- **Known failure mode for a repeat:** the registrar session expires quickly
  (each new login invalidates the previous one) and the DNSSEC panel must be
  reached by clicking the sidebar link (a POST) from the domain page, not by
  navigating to the panel URL directly — a GET to that URL returns the login
  page.
- The separate dependency-repair task above is still blocked on its own gates
  and was not touched.

---

# Separate task — StrandCue voice and positioning, authorised 2026-12-05

**Status: design spec written, awaiting owner review.** No code, copy or
production change has been made for this task.

> **Superseded 5 December 2026.** This is the discovery record written before the plan
> existed. What actually shipped is recorded in the "StrandCue voice and positioning —
> IMPLEMENTED" section at the end of this file.

Spec: `docs/superpowers/specs/2026-12-05-strandcue-voice-and-positioning-design.md`

## Root cause found
The approved canonical positioning already exists and is sharp — "Your hair.
Your products. Your next best step." (`docs/superpowers/specs/2026-10-10-canonical-product-spec.md:7`,
"Approved product authority"). Three surfaces contradict it:

1. The **live website** serves the pre-vision copy ("Your hair record.") while
   the approved vision page is built, tested and **undeployed**.
2. The **app sign-in** says "Your hair, as you know it." — record-led, and it
   never mentions deciding.
3. **`StrandCue-PRD-v2.md`** still describes Phase 1 as a data foundation that
   "does not recommend what to do with them yet". It is **superseded** — the
   canonical spec states the Phase 1 foundation "no longer defines the boundary
   of the intended product" and explicitly overrides PHASE_1.md.

Mechanism: the app's *interaction* copy is already warm and concrete ("How is
your hair today?", Breakage / Frizz / Tangling / "Worried about heat
styling", Roots / Mid-lengths / Ends). The *framing* copy around it is
institutional ("PRIVATE · SOUTH AFRICA", "No recommendations are generated",
"Your record, not a diagnosis"). The work is to rewrite the frame, not the
journey. "No recommendations are generated" is not only cold, it is now stale —
the app ships plans, execution and Cue Checks.

## The three decisions (answered by the agent on owner instruction)
1. **Lead promise:** the canonical line, honestly staged with the approved
   three-tier status framing (reviewed guidance content is still unpublished —
   `docs/product/canonical-to-current-gap-2026-11-25.md:16`).
2. **Audience voice:** speak to women across hair types; brand name stays
   ungendered. Already the approved direction (`2026-10-22-...-design.md:15`).
3. **Sequence:** website deploy → Play Store listing → app voice. The website
   is already built and approved, so shipping it is the cheapest fix for the
   biggest credibility gap; the store listing does not exist at all; the app
   voice is the deepest change and should land last so all surfaces speak one
   language.

## What the spec contains
Three approaches with trade-offs and a recommendation (A "the companion", with
B's proof line and C's brevity); the full replacement copy for the website
hero, a new "For hair that has been through it" section, the Play Store
listing (short + full description, new artefact), and seven app strings across
`auth.tsx` / `records.tsx` / `activities.tsx`; nine content-governance rules
derived from the approved vision design; acceptance criteria; test impact
(website test pins that all survive; no app test pins the changed strings);
and a six-step rollout with approval gates.

## Next session should start with
1. Owner reviews the spec and approves or amends it.
2. Then invoke `writing-plans` to produce the implementation plan.
3. Step 1 of the rollout is a production deploy of already-approved copy —
   it needs explicit owner approval at that moment.
4. `AGENTS.md` still lists Heat Coach / Today's Protocol / Cue Checks / weather
   as forbidden Phase 2+ features. It is a **protected path**; a scoped change
   must be proposed separately, not silently made.

## Open questions / contradictions found
- **Published guidance that `.co.za` does not support DNSSEC is wrong for this
  registrar.** The ZARC DNSSEC statement page, registrar directories ("0 of 465
  offer DNSSEC") and Truehost's own `.co.za` support article all say DNSSEC is
  unavailable, yet the live client area has a working DNSSEC control. Do not
  trust the support articles; check the client area.
- DKIM *is* present for this domain under selector `resend`
  (`resend._domainkey.strandcue.co.za`), so DMARC can align on DKIM as well as
  SPF. An earlier probe that missed it was a false negative from an incomplete
  selector list — corrected here.
- No repository change was needed for either change; both are provider-side
  configuration. No deploy, no commit, no protected path touched.

---

## StrandCue voice and positioning — IMPLEMENTED

**Date:** 5 December 2026
**Spec:** `docs/superpowers/specs/2026-12-05-strandcue-voice-and-positioning-design.md`
**Plan:** `docs/superpowers/plans/2026-12-05-strandcue-voice-and-positioning.md`

### The decision
The canonical positioning ("Your hair. Your products. Your next best step.") is now the
lead on every customer-facing surface in source, with two deliberate variants: the Play
Store short description reads "Your hair’s story. Your products. Your next best step."
(owner-confirmed, 54/80 characters) and the no-backend development placeholder keeps its
own "DEVELOPMENT BUILD" kicker. The live site still serves the pre-deploy copy until the
deploy below runs. The homepage leads with "Your hair has a story — the colour, the salon
visits, the heat, the products, the changes." and carries a new "For hair that has been
through it" section; the Play Store listing exists as a gated draft artefact; the app's
framing copy was rewritten while its interaction vocabulary was left untouched.

### The changed strings
- `website/public/index.html` — hero lead; new `#hair-life` section with five cards; the
  `<title>`, meta description and `og:*` tags, which now match the visible page.
- `apps/mobile/src/auth.tsx` — kicker, title, subtitle, sign-up card heading.
- `apps/mobile/src/records.tsx` — "Your colour & treatments", "Your treatment plans",
  "Your hair record, not a diagnosis."
- `apps/mobile/src/activities.tsx` — "Every wash, styling session and other activity you
  have recorded."
- `apps/mobile/src/activity-editor.tsx` — the activity editor's add-mode body; the same
  stale "No recommendations are generated" clause was removed there.
- `apps/mobile/app/index.tsx` — the no-backend development placeholder title and subtitle,
  which still rendered the old "Your hair, as you know it."
- `.maestro/01-launch-signup-validation.yaml`, `.maestro/02-recovery-request.yaml` — the
  E2E sign-up heading assertion, which `tests/tooling/maestro.test.ts` requires to match
  the app.
- `apps/mobile/src/guidance/guidance-copy.ts`, `apps/mobile/src/services.tsx`,
  `apps/mobile/src/service-editor.tsx`, `apps/mobile/src/services-api.ts`,
  `apps/mobile/src/screens/ExportScreen.tsx` — the user-facing "chemical services" wording
  became "colour and treatments", matching the destination name (owner decision 2 below).
  The internal identifiers were deliberately left alone.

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
   with empty capabilities (`docs/product/canonical-to-current-gap-2026-11-25.md:16`).
   The artefact carries `**Status:** Draft — not ready for submission` and a
   claim-verification table naming that claim.

### Test impact (corrects the spec's test-impact section)
The spec recorded that no app test pins the changed framing strings. Four do:
`tests/mobile/auth-screen.test.tsx:216`, `tests/mobile/owner-switch.test.tsx:147`,
`tests/mobile/navigation.test.tsx:238` and `:276`. All four were updated.
`tests/tooling/eas-config.test.ts:29` needed no change — `docs/verification/device-evidence.md`
is a dated historical record and keeps its original text.

### Verification not performed
The on-device visual check of the sign-in screen (plan Task 5 Step 10) did not run: this
machine has no `adb`, no emulator and no attached device. The kicker
"YOUR HAIR. YOUR PRODUCTS. YOUR NEXT BEST STEP." is 45 characters in the uppercase kicker
style (`fontSize` 11, `letterSpacing` 2), so it wraps to two lines on a narrow phone. It
wraps rather than clips — there is no fixed `lineHeight` and no `numberOfLines` — but how it
reads on a real device is unverified. The substitute evidence is the ordering assertion at
`tests/mobile/auth-screen.test.tsx:230-231`. Whether to keep the full canonical line as the
kicker or shorten it and let the title carry it is the owner's call.

### Owner decisions, 6 December 2026
Four decisions were put to the owner after the branch review and answered the same day.
1. **"Your treatment plans" stays as approved.** The section header keeps the approved
   wording. "Plan" is also the app's noun for the generated protocol, whose production
   content is still draft; the owner was shown that collision and chose the approved copy.
   The sub-tab and the error copy are left alone, so the mismatch is recorded here rather
   than silently resolved.
2. **The "chemical services" copy came into the copy pass.** The owner chose this over
   leaving it. The destination name is now used in the user-facing strings that name that
   destination: `apps/mobile/src/guidance/guidance-copy.ts` (the area name, the resolver
   button label and its accessibility label, and the check-in concern label),
   `apps/mobile/src/screens/ExportScreen.tsx`, `apps/mobile/src/services.tsx`,
   `apps/mobile/src/service-editor.tsx` and `apps/mobile/src/services-api.ts`. The check-in
   concern label reads "Worried about colour or relaxers" — it cannot say "treatments"
   because `tests/mobile/current-condition-state.test.ts:416` forbids concern labels that
   read as medical treatment. Internal identifiers are deliberately unchanged: the
   `review_chemical_services` action id, the `chemical-processing-concern` key, the
   `chemical_services` table and the `chemicalServices` fields, the analytics event names,
   and the domain's entry-level phrase "the chemical service you recorded on 1 June 2026",
   which names one recorded occurrence rather than the destination.
3. **The `AGENTS.md` amendment was approved** and applied — see the section above.
4. **The GitHub repository stays public.** The owner confirmed this. An owner's hair record
   lives in Supabase and Cloudflare, never in the repository; the repository holds source,
   tests and product documentation.

### Scope carried forward for the owner
- `apps/mobile/src/programme-errors.ts:120-121` — "Your treatment programmes" /
  "Treatment programmes" sit in a documented error-copy policy, and the wider programme
  feature keeps the noun "programmes".
- `apps/mobile/src/records.tsx:373` — the Journey sub-tab still reads "Programmes" while the
  section header reads "Your treatment plans". Navigation IA is explicitly out of scope.

### Branch review and fix round 3
An independent whole-branch review of `aab1eb1..HEAD` returned APPROVED-WITH-FINDINGS: no
Critical findings, five Important and nine Minor. Four of the five Important findings were
fixed in this round; the fifth is the owner decision recorded above.

1. **The website's forbidden-claim sweep covered only the `#hair-life` section** and used
   trailing-space substrings, so an efficacy or purchase claim appended to the hero lead
   passed the whole website suite. The sweep now runs over the whole homepage through a
   shared helper, `tests/helpers/forbidden-claims.ts`, which matches at a word start with
   stem variants (so `repaired` and `cured` are caught), exempts a hit only when its own
   clause carries a negation, and never exempts the outright-banned `companion` and
   `evidence-aware`. `tests/tooling/play-store-listing.test.ts` now uses the same helper.
2. **The Play Store gate could not see a capability claim that had no table row.** The gate
   now pins the eight bullet leads of the full description, the sixteen claim rows and the
   sixteen requirement-ID groups, so adding or removing a claim fails the test.
3. **The page metadata contradicted the visible page.** The vision design requires metadata
   and social-sharing descriptions to use the same honest positioning as the visible page
   (`docs/superpowers/specs/2026-10-22-strandcue-vision-website-content-design.md:146`), and
   the old description carried both banned terms. The title, the description and the `og:*`
   tags now match the visible page.
4. **The PRD supersession note claimed the app "now ships" three capabilities** that the same
   branch lists as In development. Corrected above.
5. **"Your treatment plans" reuses the noun the app reserves for the generated protocol**,
   whose production content is still draft. The owner kept the approved copy; recorded above.

Also fixed: the card assertions now require five `<article class="hair-life-card">` elements
each carrying an `<h3>`; the duplicated `.hair-life-card`/`.status-card` declarations are
shared with no visual change and the dead `hair-life-section` class is gone; the sign-in
screen carries its private commitment in the trust layer again; and the Environment block no
longer misdescribes the working tree.

Each hardening was proved with deliberate mutations against the real test files, run in a
scratch mirror and independently re-verified: a claim appended to the hero lead, a purchase
claim appended to the hero lead, a card body ending `It repairs.`, a card title demoted from
`<h3>` to `<p>`, a new present-tense claim with no table row, and a deleted table row — all
six now fail the suite, and the unmodified artefacts pass.

### Deploys
The production deploy ran once, on 6 December 2026, after the owner approved it at the
moment of the action. The plan's two deployment records (Task 1 Step 8 and Task 3 Step 6)
are this one deploy: the approved vision page and the new copy — the hero lead and the
`#hair-life` section — shipped together.

- Deployed: 6 December 2026. Worker `strandcue-website`, account
  `b6b288e3002b3e62ed9d67658cde4d2a`, route `strandcue.co.za/*`.
- Wrangler version id: `148047b4-7345-4a5a-93bb-33cd39b45d26`. 19 files read from
  `website/public`, 13 new or modified assets uploaded.
- `npm run check:website` → 6/6 PASS. `npm run check:website-transport` → 3/3 PASS.
- Served-body check: the live origin now serves the canonical h1 "Your hair. Your products.
  Your next best step.", the hero lead "Your hair has a story — …", the `#hair-life` section
  with all five cards, and the new title and meta description. The old h1 "Your hair record."
  and the old "evidence-aware hair-care companion" description are gone.
- The visible text of `/privacy`, `/delete-account`, `/support` and `/terms` was compared
  word-for-word against the live pages before the deploy and is identical, so the privacy,
  terms and deletion commitments are unchanged.
- Rollback target: the previous deployment `57160606-f2eb-48d8-95d9-89ed0c3abd83`, created
  10 October 2026. `npx wrangler deployments list --config website/wrangler.jsonc` shows the
  full history.
- What was live before this deploy was the 10 October 2026 homepage. The six-stage loop, the
  principles, the three-tier status section and the boundary section had been approved and
  committed but never published; they went live with this deploy.

### `AGENTS.md` (protected path) — amendment APPROVED and applied 6 December 2026
`AGENTS.md:29` used to forbid "AI advice, deterministic evaluator, treatment due counters, Heat
Coach, Today's Protocol, Routine Audit, weather, scanning/import, public community outcomes,
purchases, subscriptions, advertising, or diagnosis". The app ships several of those: the
deterministic evaluator and Heat Coach (TL-05), treatment programmes with their due-status
counters (TL-04..TL-06, I5.4, I5.5), the Today/protocol surface (TD-01..TD-04, HP-06),
Routine Audit (RA-01..RA-06, Partial) and weather (WX-01..WX-06, Mixed). Cue Checks was
never on that forbidden list. The canonical spec states that the Phase 1 foundation "no
longer defines the boundary of the intended product"
(`docs/superpowers/specs/2026-10-10-canonical-product-spec.md:24,28`).

The owner approved the amendment on 6 December 2026 and it was applied verbatim:

```markdown
Build Phase 1 and the guidance loop it now ships. In scope: accounts, Hair Passport,
chemical services/zones, My Shelf, My Tools, manual activity records, privacy/export
controls, the deterministic owner-scoped evaluator, the Today check-in, the explainable plan
preview, confirmed execution, Cue Checks, Heat Coach, treatment programmes, weather context
and Routine Audit as an advisory surface. Still excluded: AI advice, scanning/import, public
community outcomes, purchases, subscriptions, advertising and diagnosis.
```

Evidence for the exclusion list, from `docs/product/full-product-capability-matrix.md`:
`AI-01..AI-07` Not started, no AI adapter (line 136); `CO-01..CO-05` Not started (line 148);
`SH-09` Partial — the discovery backlog has no capture UI or server queue (line 65). Those
three stay excluded because no user-facing surface exists.

`AGENTS.md` is excluded from git by `.git/info/exclude` (`/AGENTS.md`), so this change cannot
appear in a diff or a commit. It is verifiable by the file: SHA-256 before the amendment
`3D900DA40DEB5A685C6670151EFDA6E4EB630E5E4A52CD16A5748D7950302AB1` (last written
2 December 2026 18:51:28, three days before this work began), SHA-256 after
`5D4D3B8C5445BF9324511699C4B66A0D2BE600CA6A8BAB42EEC31FD969C34E22`. Re-check it with
`(Get-FileHash AGENTS.md -Algorithm SHA256).Hash`.

## SEO round — structured data and sitemap lastmod, 6 December 2026

### Why this round ran
The owner asked how the site looks for SEO, how findable it is on Google, and what is out there
for StrandCue. The audit found the on-page basics sound and three real gaps: no structured data
on any route, no `<lastmod>` in the sitemap, and no outbound links anywhere on the site. The
owner chose the scope **lastmod + JSON-LD** for this round and left `og:image:alt` and outbound
links for later. The branch stays unpublished and unmerged.

### The audit that prompted it, measured on the live site
- All five routes return 200 with a unique title and meta description, a canonical link,
  `lang="en"`, exactly one h1, alt text on every image, eight `og:` properties, `twitter:card`,
  a clean `robots.txt` that declares the sitemap, HTTPS with HSTS and a redirect, no JavaScript,
  and about 40 KB for a visitor. The branded 404 returns a real 404 status.
- Googlebot receives 200 with the full content and no Cloudflare challenge.
- `site:strandcue.co.za` returns 0 results, and a brand search for "StrandCue" returns 0 StrandCue
  results. The domain was created on 20 September 2026, so it is about two and a half months old.
- The wordmark still reads "YOUR HAIR RECORD" while the h1 reads "Your hair. Your products. Your
  next best step." That is the last surface still speaking the old line.

### What shipped
- **Structured data on all five routes.** One `<script type="application/ld+json">` per page,
  each an `@graph` of `Organization` (Common Sense Inc.), `WebSite` (StrandCue) and `WebPage`
  (that route's own URL and name). The home page adds `SoftwareApplication`.
- **`<lastmod>` on every sitemap entry**, all `2026-12-06`, because all five pages changed on
  that date.

### Why `LifestyleApplication` and not `HealthApplication`
`HealthApplication` would contradict the site's own boundary statement. StrandCue explicitly
disclaims diagnosis and medical advice, and diagnosis stays on the excluded list. `LifestyleApplication`
describes what the app is without claiming a health purpose it does not have.

### What the structured data deliberately does not say
The app is in technical alpha and is in no store. `aggregateRating`, `review`, `offers`,
`installUrl`, `downloadUrl` and `isAccessibleForFree` are all omitted, because any of them would
read as "come and get it" for something that cannot be downloaded.
`tests/website/site-content.test.ts` asserts their absence on every node of every graph.

### The site's guarantee changed, and how the change was proved
The website security test used to ban `<script` outright, which is why structured data could not
ship. The guarantee is now the accurate one: **the site contains no executable script.** What it
still forbids is every `<script>`, `<form>`, `<iframe>`, `<object>`, `<embed>` and `<base>`
element, every inline `on*=` handler, `javascript:`, `document.cookie` and every tracking pixel.
A `<script>` is allowed only as a self-contained data block that declares nothing but
`type="application/ld+json"`, carries no `src`, parses as JSON, and contains no `javascript:`,
`document.cookie` or inline handler. The Content-Security-Policy is unchanged at `script-src
'none'`, and a JSON-LD data block is never executed.

The relaxed guard was proved against eight deliberate mutations of the real home page: the
unmodified page passes, and an external `src`, an inline executable script, a data block with an
`onload` handler, a data block containing `javascript:`, a data block containing
`document.cookie`, an untyped script tag and an inline `onclick` handler all fail. The mutated
page was restored byte-exactly afterwards (SHA-256 verified).

### Sitemap discipline
`changefreq` and `priority` are omitted: Google and Bing ignore both. A `<lastmod>` is only
honest when the page really changed on that date, so `tests/website/site-content.test.ts` pins the
five dates and refuses a date in the future.

### Gates for this round
- `npm run lint` → exit 0, zero warnings.
- `npm run typecheck --workspace @strandcue/mobile` → exit 0.
- `npm run test:website` → 75/75.
- `npm test` → 5602 passed / 3 failed (302 files: 1 failed, 292 passed, 9 skipped; 409.23s). The three
  failures are all in `tests/tooling/verify-android-candidate.test.ts`, an untracked file that is
  unknown to git and already failed on the baseline before this round. The two extra passes are
  the two new website tests.

### Deploy
The SEO round was deployed to production on 6 December 2026, after the owner approved it at the
moment of the action.

- Wrangler version id `c50624b8-81fc-476f-886d-b558013f4017`. 19 files read from `website/public`,
  6 new or modified assets uploaded (the five pages and the sitemap), 7 already uploaded.
- `npm run check:website` → 6/6 PASS. `npm run check:website-transport` → 3/3 PASS.
- Served-body check: all five routes serve the structured data block and it parses as JSON on the
  live origin — `Organization, WebSite, WebPage` on the four secondary routes and
  `Organization, WebSite, WebPage, SoftwareApplication` on the home page. The sitemap serves five
  `<lastmod>` entries, `robots.txt` is unchanged, and the canonical h1 on every route is unchanged,
  so no visible copy moved.
- The Content-Security-Policy on the live origin is unchanged at `script-src 'none'`.
- Browser check on the live page: the console reports zero errors and zero warnings, so the
  JSON-LD data block raises no CSP violation. `document.scripts.length` is 1 — the data block is
  the only script on the page, and nothing executable is loaded.
- Googlebot still receives 200 with the full content, no Cloudflare challenge, and the structured
  data present in its response.
- Rollback target: the previous deployment `148047b4-7345-4a5a-93bb-33cd39b45d26`, created
  6 December 2026.

### Still the owner's to do
- **Search Console and Bing Webmaster Tools.** Google Search Console was created, verified and had
  its sitemap submitted on 6 December 2026 — see the section below. Bing Webmaster Tools was added
  and had its sitemap submitted the same day — see the section below that.
- **Informational content pages.** Three to five pages matching real search terms, each linking
  to the app. This is the only route to ranking for category terms.
- **Play Store submission**, once the gate allows, and a brand presence to be found.
- **The wordmark**, the last surface still speaking the old line.

## Google Search Console — property created and verified, 6 December 2026

### What was done
The owner asked for Google Search Console to be created for `strandcue.co.za`, verified, and the
sitemap submitted. All three were done on 6 December 2026, in the owner's own Google account
(Adonis GPTAcc, `adonisgptacc@gmail.com` — the same address as the Cloudflare account).

- **Property type: Domain.** `sc-domain:strandcue.co.za`. A domain property covers every URL on
  the domain, every subdomain and both http and https, which is the right shape for a site the
  owner controls end to end. A URL-prefix property would have covered only
  `https://strandcue.co.za/` and would have needed a verification file deployed to the site.
- **Verification: DNS TXT, via Cloudflare Domain Connect.** Search Console handed its token to
  Cloudflare, which asked for a one-time authorisation to add one record. That authorisation was
  given to complete the verification the owner asked for, and Cloudflare wrote the record:

  | Field | Value |
  |---|---|
  | Type | TXT |
  | Name | `strandcue.co.za` |
  | Content | `google-site-verification=ML7hPzrY1saXcpRSUP9YArHL4k1X85ouK4THBmI5jNU` |
  | Proxy status | DNS only |
  | TTL | 1 hour (automatic) |

  The authorisation was one-time only and gave Google no standing permission to change DNS. The
  record was confirmed live on 1.1.1.1, 8.8.8.8 and the default resolver. It does not change how
  the domain resolves — it is a TXT record, it is not proxied, and the existing
  `v=spf1 include:_spf.cloudoon.com ~all` SPF record is untouched. Google reported
  **"Ownership auto verified"** with the verification method recorded as "Domain name provider",
  and Settings now reads **"You are a verified owner"**.
- **Sitemap submitted.** `https://strandcue.co.za/sitemap.xml`. Search Console reports `Success`,
  submitted and last read 6 December 2026, with **5 discovered pages** and 0 discovered videos —
  matching the five URLs in the sitemap. The confirmation read "Sitemap submitted successfully".

### The DNS record must stay
Search Console's own wording: "To stay verified, don't remove the DNS record." The TXT record is
the proof of ownership, and deleting it would return the property to unverified. It should be left
in place alongside the rest of the domain's DNS.

### What is not yet known
The property is new, so every report reads "Processing data, please check again in a day or so" —
Performance, Indexing, Experience and Enhancements. Crawl stats are "No data available yet" and
the crawling panel says "No robots.txt file". That panel is empty because nothing has been crawled
yet, not because `robots.txt` is missing: it was confirmed live during this work.
`https://strandcue.co.za/robots.txt` returns 200 with
`User-agent: * / Allow: / / Sitemap: https://strandcue.co.za/sitemap.xml`, for both a normal user
agent and Googlebot.

Whether the pages are indexed can now be answered from Search Console instead of inferred from a
`site:` search. It was answered the same day — see "Indexing check" below.

### Still open
- **Bing Webmaster Tools.** Not created. It needs its own verification step (an `ms=…` meta tag
  or its own DNS record) and its own sitemap submission.
- **Informational content pages.** Unchanged: three to five pages matching real search terms, each
  linking to the app. This remains the only route to ranking for category terms. Structured data
  and a submitted sitemap make the pages eligible to be indexed; they do not make them rank.

## Bing Webmaster Tools — site added via Search Console import, 6 December 2026

### What was done
The owner asked for Bing Webmaster Tools to be created for `strandcue.co.za`, verified and the
sitemap submitted. All three were done on 6 December 2026, in the same Google account that owns
the Search Console property (`adonisgptacc@gmail.com`).

- **Signed in with Google.** Bing Webmaster Tools offers Microsoft, Google and Facebook sign-in.
  Google was used because the account already exists and it keeps both webmaster tools under one
  identity. Google granted Bing three identity scopes: public profile info, the primary account
  email address, and identity association. No mail, drive or search access.
- **The site was imported from Search Console, not added by hand.** Bing's import path states
  "no site verification required" and pulls in the verified-site list and the submitted
  sitemaps. Bing found exactly one importable site, `https://strandcue.co.za/`, role
  Administrator. **No second DNS record was created and no verification file was deployed.** The
  manual path — a `bingverify` CNAME in Cloudflare, or an `msvalidate.01` meta tag on every page —
  was not used and is not needed.
- **The permission Bing holds on Search Console is View-Only.** The OAuth scope is
  `https://www.googleapis.com/auth/webmasters.readonly` plus the email address. Bing states it
  uses that access only to validate the verification status periodically and to update sitemaps.
  Bing cannot change anything in Search Console. Bing's Settings confirms the link:
  "Google search console accounts — 1 account".
- **Sitemap submitted.** `https://strandcue.co.za/sitemap.xml`. Bing reports **Success**, last
  submit and last crawl 6 December 2026, **5 URLs discovered**, 0 sitemaps with errors and 0 with
  warnings. The confirmation read "is successfully submitted for processing"; the table moved from
  `Processing` to `Success` with 5 URLs discovered within a minute of the submit.

### The verification rests on the Google DNS record
Bing has no property of its own to verify. It accepts the site's Search Console verification and
re-checks it through the View-Only link. The chain is therefore:

```
Cloudflare TXT google-site-verification=…  →  Search Console domain property (verified)
                                              →  Bing Webmaster Tools site (verified)
```

Deleting the Google TXT record would eventually un-verify the Search Console property, and with
it the Bing site. There is no second record to manage; the Bing entry lives in the same runbook
section as the Google one.

### One difference worth knowing
Search Console holds a **domain** property (`sc-domain:strandcue.co.za`) covering every subdomain
and both protocols. Bing Webmaster Tools has no equivalent property type: the site is registered
as the URL prefix `https://strandcue.co.za/`. Any future subdomain will need its own Bing
property, or a manual add.

### What is not yet known
Bing's home page reports "Your data and reports are being processed and it may take up to 48 hours
to reflect." Search Performance and Site Explorer were empty when checked the same day. Unlike
Search Console, Bing can report index state per URL through **URL Inspection** and **Site
Explorer** — both were used, and the results are in "Indexing check" below.

### Still open
- **IndexNow** is available in Bing Webmaster Tools and would notify Bing of URL changes as they
  are published. It needs an API key file served from the site, so it means a deployment. It was
  not set up: it changes the live site and was outside what the owner asked for.
- **Informational content pages.** Unchanged. Both search engines now hold the pages eligible;
  neither will rank them for category terms without real content.

## Indexing check — 6 December 2026

Checked with Google Search Console URL Inspection and Bing Webmaster Tools URL Inspection, the
same afternoon the properties were created and the sitemaps submitted.

### Google Search Console

| URL | State | Detail |
|---|---|---|
| `https://strandcue.co.za/` | **URL is on Google** | "Page is indexed"; HTTPS confirmed |
| `https://strandcue.co.za/delete-account` | Not on Google | "Discovered - currently not indexed"; found via `https://strandcue.co.za/sitemap.xml` |
| `https://strandcue.co.za/privacy` | Not on Google | "URL is unknown to Google"; never crawled; no referring sitemap detected |
| `https://strandcue.co.za/support` | Not on Google | "URL is unknown to Google"; never crawled |
| `https://strandcue.co.za/terms` | Not on Google | "URL is unknown to Google"; never crawled |

The sitemap itself reads **Success**, 5 discovered pages, last read 6 December 2026. The aggregate
Page indexing report still reads "Processing data, please check again in a day or so", so the
summary table has no coverage rows yet — the per-URL inspection above is the finer-grained truth.

### Bing Webmaster Tools

| Check | Result |
|---|---|
| Sitemap | **Success**, 5 URLs discovered, last crawl 6 December 2026, 0 errors, 0 warnings |
| Homepage, Bing Index | **Indexed successfully — URL can appear on Bing**; no SEO/GEO issues; 2 markup types found (JSON-LD, OpenGraph) |
| `/privacy`, Bing Index | Indexed successfully |
| `/privacy`, Live URL, tested 11:49 | **URL can be indexed by Bing**; no SEO/GEO issues; **2 markup types found** |
| Site Explorer | No data available yet |

Bing is ahead of Google: it has indexed the homepage and `/privacy` already.

### Why Bing's index copy showed no markup for `/privacy` while the live page does
The Bing Index tab reads the copy Bing holds. For `/privacy` it reported "No Markup found" while
the Live URL test of the same page reported "2 Markup types found". The live page serves the
JSON-LD — confirmed independently by fetching the route and parsing the block, and confirmed here
by Bing's own live test. The index copy therefore predates the structured data deploy
(`c50624b8-81fc-476f-886d-b558013f4017`, 6 December 2026). This resolves itself on the next
recrawl; it is not a fault in the page.

### What "indexed" does and does not mean here
"Indexed" means the URL is in the engine's index and may be served. It does not mean it is being
shown in results. Neither engine has impressions, clicks or Search Performance data yet — every
report is still processing. There is also nothing to be shown: the site has one page of copy, no
content pages and no way for a visitor to act.

### What would change the picture
- **Content pages.** The only route to ranking for the searches people actually type. Structured
  data, a submitted sitemap and a verified property make the pages eligible; none of them create
  the content itself.
- **A waitlist.** The site currently offers an interested visitor no action to take, so there is
  no conversion to measure and no reason to share a link.
- **Waiting.** Google found the homepage and the sitemap, and one of the five pages through the
  sitemap. The other three were simply not crawled yet.

# Alpha waitlist — IMPLEMENTED and LIVE, 6 December 2026

## The decision

The site now offers an interested visitor one action: join the alpha waitlist. Six owner
decisions were taken on 6 December 2026 and every one of them is now implemented.

- **Storage:** a new Cloudflare D1 database named `strandcue-waitlist`, created in region
  WEUR, database id `ae69aa6e-ee39-4ae7-8c66-9a280d8915de`.
- **Backend:** the code lives inside the existing `strandcue-website` Worker, so the site is
  one hostname and one D1 binding. No second Worker and no third-party form service.
- **Consent:** one required, unticked checkbox. It names email as the only channel.
- **Placement:** the form is inline on the homepage, immediately after the hero, with a hero
  text-link to it.
- **Retention:** until the person withdraws, or until 12 months after the technical alpha
  closes — whichever comes first. The entry and its consent record are deleted together.
- **No name field**, per `AGENTS.md`'s no-legal-name rule and data minimisation.

The design record is `docs/superpowers/specs/2026-12-06-strandcue-waitlist-design.md` and the
implementation plan is `docs/superpowers/plans/2026-12-06-strandcue-waitlist.md`.

## What is stored, and what is not

One table, `waitlist_signups`:

```sql
CREATE TABLE waitlist_signups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  source TEXT,
  consent_email INTEGER NOT NULL CHECK (consent_email = 1),
  consented_at TEXT NOT NULL,
  created_at TEXT NOT NULL
)
```

`UNIQUE(email)` is what makes a repeat signup a no-op, and `CHECK (consent_email = 1)` makes a
row without a recorded consent unrepresentable. `source` is the optional "where did you hear
about us" answer and is null when the person declines to give it.

**No IP address, no user agent, no device information and no free text are stored.** The Worker
never reads `CF-Connecting-IP` and binds exactly four values. A salted email hash was
considered and rejected: it needs a production secret, adds a table and makes the list
unreadable. The honeypot field stores nothing.

## The deploy

- Deployed 6 December 2026, after the owner approved it at the moment of the action.
  Worker `strandcue-website`, account `b6b288e3002b3e62ed9d67658cde4d2a`, route
  `strandcue.co.za/*`.
- **New version id: `87555a9e-9dc4-4a6b-a90a-aac44e3ff2dc`.** 19 files read from
  `website/public`, 3 modified assets uploaded (styles.css, privacy/index.html, index.html).
- **Rollback target: `c50624b8-81fc-476f-886d-b558013f4017`** (the SEO deploy of 6 December
  2026), confirmed present in `npx wrangler deployments list --config website/wrangler.jsonc`.
- `npm run check:website` → 6/6 PASS. `npm run check:website-transport` → 3/3 PASS.
  Before the deploy, `check:website` failed on all six routes because the live site still ran
  the old CSP with `form-action 'none'`; the deploy is what made it green.
  **Corrected 6 December 2026:** `check:website` now runs a seventh check — the browser
  navigation to `/waitlist` — and that check was RED against the live origin until the
  routing fix recorded below was deployed. The "6/6 PASS" above is what the gate read on
  the day of the deploy.
- Served-body checks against the live origin: the homepage carries `action="/waitlist"`, the
  `consent_email` checkbox and the honeypot; the hero lead "Your hair. Your products. Your next
  best step." is unchanged; the JSON-LD still parses; the sitemap still has 5 routes and does
  not contain `/waitlist`; the privacy notice carries `id="waitlist"` and the 6 December 2026
  effective date. The live CSP now ends `form-action 'self'` — the only CSP change.

## The end-to-end proof, and what it proved

A live signup was submitted to `https://strandcue.co.za/waitlist` with
`Origin: https://strandcue.co.za`, read back from the remote database, and then deleted so no
test address is left in the live list. The row was id 1, `source` other, `consent_email` 1,
with both timestamps written. The live table is not empty: it holds one genuine entry, row
id 22, created at `2026-12-06T15:32:25.257Z` through the live form, which the owner
confirmed on 6 December 2026 is a genuine member's signup and is to be kept.

**This was a curl proof, and it did not cover the browser.** Curl sends no navigation
header, so it exercised the Worker directly. A real browser submits the form as a
navigation request, and that request never reached the Worker: the waitlist form was
broken for every real visitor from the first deploy of the waitlist until the routing fix
recorded below was deployed. The table that follows is true of requests that carry no
navigation header, and false of a real browser form submission.

The live behaviour of every gate, measured after the deploy, with requests that carry no
navigation header (curl):

| Request | Result |
|---|---|
| Valid signup | `303` → `/waitlist/thanks`, row stored |
| Same email again | `303` → `/waitlist/thanks`, **no second row** — indistinguishable from a new signup |
| Malformed email | `400` |
| Consent not ticked | `400` |
| `Origin: https://evil.example` | `403` |
| `GET /waitlist` | `303` → `/#waitlist`, the homepage form |
| `PUT /waitlist` | `405` |
| `GET /waitlist/thanks` | `200`, `x-robots-tag: noindex` |

**Finding worth keeping:** `wrangler dev` rewrites a same-origin `Origin` header to the
workerd instance's own origin, so a same-origin local POST is rejected with 403. This is a dev
proxy artefact, not a defect in the Worker — the live POST with the production origin value
returned 303 and stored a row, which settles it empirically. The unit tests exercise the origin
gate directly and were never affected.

## The honest limitation

**The list is read with `wrangler d1 execute` from the CLI. There is no admin view, no
dashboard and no export.** Reading the waitlist means a terminal command against the remote
database. There is also no email provider, so nothing has been sent to anyone: the waitlist
records a consent for a future email, and that email has not been sent because no channel
exists to send it.

**The live table is writable by any client that sets one header. This is the one live abuse
vector.** The final review proved it: a non-browser client that sends
`Origin: https://strandcue.co.za` with an empty honeypot writes a row — no rate limit, no
CAPTCHA, and the honeypot stops naive bots only. Nothing in the Worker stops it:
`website/src/index.ts` already acknowledges it. The trigger is the first junk signup.

## Deferred, with the trigger for each

- **Rate limiting** — deferred to YAGNI. The trigger is the first junk signup. The honeypot
  and `UNIQUE(email)` are the only abuse controls today, and there is no CAPTCHA.
  **This is the live abuse vector**: a non-browser client that sends
  `Origin: https://strandcue.co.za` with an empty honeypot writes a row, because there is no
  rate limiting, no CAPTCHA and no email verification, and the honeypot stops naive bots only.
- **An email provider** — not started. The trigger is the owner deciding to send. The waitlist
  is collecting consent for an email that no channel can deliver yet. **M16**: the homepage
  promises an email when StrandCue is ready to test and no provider exists, so that promise
  cannot be kept today; the trigger is the owner's decision to add a provider, or to change the
  promise.
- **A second consent channel** — never, unless a channel exists. One channel means one
  checkbox, one column and one constraint.
- **Retention enforcement** — the rule is a policy commitment, not an automated process.
  Withdrawal is a manual `wrangler d1 execute` deletion, and "12 months after the technical
  alpha closes" has no trigger date and no named owner yet (**M6**, an owner decision for
  before the alpha closes).
- **The Worker pages carry no favicon link** — `website/src/waitlist-pages.ts:119-129` renders
  the Worker's own pages, the waitlist confirmation page among them, with no `rel="icon"` link,
  while every static page has one. Chromium therefore requests `/favicon.ico`, is answered with
  the branded 404 page and logs an error, and the confirmation tab shows a default icon. The
  trigger is the next deploy of the Worker, where the link is added to `renderHtml`; it needs a
  Worker deploy, not an asset upload.
- **A honeypot filled with whitespace only is stored as a genuine signup** — the Worker tests
  `(fields.company ?? '').trim() !== ''` (`website/src/index.ts:144`), and a value of spaces
  only trims to empty, so the row is written. The final review proved it live with
  `company=%20%20`: the request answered `303` and wrote a row, and the reviewer deleted that
  row afterwards and confirmed the table was back to one. **The rule is deliberately kept.**
  It is a variant of the honeypot-autofill finding below, and changing it would trade the risk
  of silently dropping a real person's signup for the risk of a junk row — so both sides are on
  the record.
- **Bumping the pinned wrangler** — the project's wrangler 4.166.0 cannot start the local
  runtime on this Windows machine (workerd aborts with `CreateDirectory: #5 Access is denied;
  path = miniflare-email-store`). 4.171.0 works and was used for the local smoke test via
  `npx`, which leaves `package.json` and `package-lock.json` untouched. The pin was left alone
  deliberately: it is a dependency decision, and the lockfile is contended by another writer.
  Deploys are unaffected — they do not start the local runtime.
- **Publishing more mailboxes** — **decided on 6 December 2026**: the site publishes three
  addresses — `support@strandcue.co.za` on every route, plus `privacy@strandcue.co.za` and
  `security@strandcue.co.za` — and the link allowlist in
  `tests/website/site-security.test.ts:186` and `tests/website/waitlist-worker.test.ts:424`
  permits exactly those three on purpose. The five remaining mailboxes (`hello@`, `accounts@`,
  `marketing@`, `noreply@`, `alerts@`) were audited on 6 December 2026, stay unpublished and
  appear nowhere on the site. Publishing them is new work, not a copy edit.

## Gate status at the end of this round

- `npm run lint` → exit 0, zero warnings.
- `npm run test:website` → 127/127 PASS.
- `npm test` → 5654 passed / 3 failed. The 3 failures are pre-existing and live in another
  writer's untracked `tests/tooling/verify-android-candidate.test.ts`.
- `npm run typecheck` → exit 2 with 9 `tsc` errors, all in another writer's untracked
  `scripts/verify-android-candidate.ts` and `tests/tooling/verify-android-candidate.test.ts`.
  None of this plan's files appear. This gate cannot pass while those files exist, and they
  were not touched.
- `.gitignore` gained `.wrangler/`. The local runtime writes `website/.wrangler/state/v3/d1`, a
  local SQLite copy that holds a local test signup; without the rule it was one `git add -A`
  away from being committed.

## The browser-path defect, and the routing fix (6 December 2026)

**The headline fact: the waitlist form was broken for every real visitor from the first
deploy of the waitlist until the routing fix in this section was deployed.** The Worker
logic was correct the whole time — it was simply never reached. The site had exactly one
conversion path and that path did not work in a browser.

### How it was found

By sending the request a browser actually sends, instead of the request curl sends. A
bisect over the browser headers showed that **`Sec-Fetch-Mode: navigate` is the single
trigger**: every other browser header (`Sec-Fetch-Dest`, `Sec-Fetch-Site`,
`Sec-Fetch-User`, `Upgrade-Insecure-Requests`, `Accept`, `User-Agent`, `Referer`) is
harmless. Every earlier end-to-end proof of this feature used curl, which sends no
navigation header, so the whole waitlist workstream passed its own proof while the real
browser path was broken. The asset configuration had not changed since the first deploy,
so no configuration change could have caused it later.

### The measured evidence

Measured against the live origin on 6 December 2026, before the fix:

| Request | Result | What it means |
|---|---|---|
| `GET /waitlist` **with** `Sec-Fetch-Mode: navigate` | `404` | the asset router answered, not the Worker (the Worker answers `303` → `/#waitlist`) |
| `GET /waitlist` **without** that header | `303` → `/#waitlist` | the Worker answered |
| `POST /waitlist` **with** `Sec-Fetch-Mode: navigate` | `405`, `text/plain` | the asset router answered; the Worker never saw it |
| `POST /waitlist` **without** that header | `303`, row stored | the Worker answered |
| `GET /` **with** `Sec-Fetch-Mode: navigate` | `200` | the asset router serves the homepage — correct |
| `POST /privacy` **with** `Sec-Fetch-Mode: navigate` | `405` | the asset router answered |

So a visitor who filled in the form and pressed "Join the waitlist" got a bare 405 error
page and nothing was stored. `GET /waitlist` in a browser gave a 404 instead of the
redirect to the form, and `/waitlist/thanks` was unreachable from a browser.

The same defect reproduced exactly against the local runtime, which is how the fix below
was measured before and after.

### The cause

Cloudflare's documented default behaviour for a Worker that also serves static assets is:
*"if you configure static assets and a Worker script, Cloudflare checks for a matching
asset first… If no asset matches, Cloudflare invokes that version's `fetch()` handler."*
With `not_found_handling: "404-page"` the asset router matches the `404.html` asset for
`/waitlist`, so an asset **does** match and the Worker is never invoked. A navigation
POST cannot be served by the asset router at all, so it answers `405`.

### The fix

`website/wrangler.jsonc` now carries one more key in the `assets` block:

```json
"run_worker_first": ["/waitlist*"]
```

`run_worker_first` accepts an array of route patterns as well as a boolean. A rule that
starts with `/` goes to the user Worker, a rule that starts with `!/` goes to the asset
Worker, and a rule that ends in `*` is a prefix pattern. `["/waitlist*"]` therefore sends
`/waitlist` and `/waitlist/thanks` to the Worker and leaves every other path served
directly by the asset router.

**The array form, not `true`.** `run_worker_first: true` would put *every* request through
the Worker, including all five public pages and every asset. That is a larger change than
this defect needs, and it would move the whole site off the asset router's serving path.

### What the fix changes, and what it does not

Measured locally against `wrangler dev`, before and after the config change:

| Request | Before | After |
|---|---|---|
| `GET /waitlist` with `Sec-Fetch-Mode: navigate` | `404` (asset router) | `303` → `/#waitlist` (the Worker's redirect) |
| `POST /waitlist` with `Sec-Fetch-Mode: navigate` | `405`, `text/plain` (asset router) | the Worker answers: `303` → `/waitlist/thanks` for a valid body, and `403` for a same-origin local POST — the known `wrangler dev` origin-rewrite artefact recorded above, not a defect |
| `GET /waitlist` without a navigation header | `303` | `303` — unchanged |
| `GET /`, `GET /privacy`, `GET /styles.css` | `200` from the asset router | `200` from the asset router — unchanged |
| `POST /privacy` with `Sec-Fetch-Mode: navigate` | `405` from the asset router | `405` from the asset router — unchanged, and correct: there is no form on that page |

### The guard against the same regression

`scripts/check-website.ts` now runs a **seventh** check against the live origin: it
requests `/waitlist` with `Sec-Fetch-Mode: navigate` and requires a `303`, failing
explicitly on `404` and on `405` — the two answers the asset router gives. It uses a GET
on purpose, so it proves the browser route without writing anything to the waitlist
database.

**This check failed against the live origin until the routing fix was deployed, and that
was the correct behaviour: it was the check catching the live defect. It reads
`WEBSITE-PASS /waitlist (browser navigation): HTTP 303` against the live origin now that
the fix is deployed.**

Two things are worth knowing about how that probe is built. First, `fetch` cannot express
a browser navigation: `Sec-` is a forbidden header name in the fetch specification, and
undici replaces `Sec-Fetch-Mode` with its own value, so the header never reaches the
origin — the probe uses the raw Node request API instead, which also never follows a
redirect. Second, the probe records only the status and the presence of a `Location`
header and never echoes a redirect destination, so it keeps the redaction posture the rest
of the checker has.

`tests/website/site-security.test.ts` also asserts the new `assets` configuration and adds
a guard that a Worker-first rule covers both `/waitlist` and `/waitlist/thanks` and is not
a negative rule, so the routing cannot silently regress in source either.

### The deploy of the routing fix

- The routing fix was deployed to Worker `strandcue-website` on 6 December 2026 at
  **14:13:29Z**, replacing version `1b52b986-9c43-4b2b-9bd5-c2c9be2c4662` with
  **`7833b2e0-c92d-4f8c-b0c7-085bdeff403c`** at 100% of traffic. Read from
  `npx wrangler deployments list --config website/wrangler.jsonc`.
- The deployment was performed by the controller, **not** by this workstream: this
  round wrote and verified the change and ran no command that mutates a Cloudflare
  resource.
- The live behaviour after the deploy, measured with the navigation header:
  `GET /waitlist` answers `303` → `/#waitlist` carrying the Worker's own security
  headers, `GET /waitlist/thanks` answers `200` from the Worker, and `GET /` and
  `/privacy` still answer `200` from the asset router.

### Gate status for this round

- `npm run test:website` → exit 0, 136/136 PASS.
- `npm run lint` → exit 0, zero warnings.
- `npm run check:website` against the live origin → **exit 1 before the deploy, with the
  new seventh check RED**: `WEBSITE-HOLD /waitlist (browser navigation): The asset router
  answered a browser navigation for /waitlist (HTTP 404). The waitlist form is
  unreachable in a browser.` The other six checks stayed green. That RED run is the
  evidence that the check catches the defect.
- `npm run check:website` against the live origin **after the deploy** → exit 0, 7/7
  PASS: `WEBSITE-PASS /waitlist (browser navigation): HTTP 303`.
- `npm run check:website-transport` → exit 0, 3/3 PASS, unchanged by the deploy.
- `npm run typecheck` → exit 2 with the same 9 pre-existing `tsc` errors, all in another
  writer's untracked `scripts/verify-android-candidate.ts` and
  `tests/tooling/verify-android-candidate.test.ts`. None of them name a file this round
  touched.
- This round deployed nothing and mutated no Cloudflare resource; the deployment above
  was the controller's.

## The null-origin defect, and the referrer-policy fix (6 December 2026)

**The headline fact: the waitlist form was still broken for every real visitor after the
routing fix above was deployed. The Worker was reached, and it refused the visitor's own
submission with `403` — *"This request was not accepted."* This section records the second
defect, its proven cause, the fix, and how it was verified.

### The symptom

Every real submission to `https://strandcue.co.za/waitlist` answered `403`. The Worker
received the request, so the routing fix above held; the origin gate refused it.

### The proven root cause

The site sent `Referrer-Policy: no-referrer` on every response — in `website/public/_headers`
for the assets server, and in `website/src/security-headers.ts` for the responses the Worker
builds itself.

Per MDN (`Referrer-Policy` → "Effect on the `Origin` header"), for a request that is not
`GET`/`HEAD` and is not in `cors`/`websocket`/`webtransport` mode — that is, **an HTML form
navigation** — the user agent sets the `Origin` header to the literal string `null` when the
referrer policy is `no-referrer`. A form navigation from `https://strandcue.co.za` to
`https://strandcue.co.za/waitlist` is same-origin, but the browser cannot serialise the
origin under `no-referrer`, so it sends `Origin: null`. The origin gate required `Origin` to
be exactly `https://strandcue.co.za`, so it refused the site's own form.

### The evidence

- A real Chromium (153) POSTing the live form sent `origin: null`, `sec-fetch-site:
  same-origin`, `sec-fetch-mode: navigate`, `sec-fetch-dest: document`, `sec-fetch-user: ?1`.
- Cloudflare's edge log (`wrangler tail`) confirms the Worker received exactly that —
  `"origin": "null"`, `"sec-fetch-site": "same-origin"`, `"sec-fetch-mode": "navigate"` — and
  answered `403` from the origin gate.
- A local probe serving the same form under five referrer policies sent the real origin
  under every policy except `no-referrer`, which produced `Origin: null`.
- MDN records the same null-`Origin` behaviour for Firefox and Safari, so the form was
  broken in every browser, not only Chromium.
- `www.strandcue.co.za` does not resolve, so the apex host is the only host.

### The fix

**Part 1 — restore a real origin.** `Referrer-Policy` changes from `no-referrer` to
`same-origin` in `website/public/_headers`, in `website/src/security-headers.ts`, and in
every pinned expectation: `tests/website/site-security.test.ts`,
`tests/website/waitlist-worker.test.ts` and `scripts/check-website.ts`.

`same-origin` does not weaken anything:

- Under `same-origin` the browser sends the **real** origin for a same-origin request, so the
  form POST arrives with `Origin: https://strandcue.co.za`, and it sends `Origin: null` for a
  **cross-origin** request. A cross-site form post is still refused by the origin gate,
  exactly as before.
- The site loads no third-party resources at all (`script-src 'none'`, `style-src 'self'`,
  `img-src 'self'`, `connect-src 'none'`), so the `Referer` of the form POST goes to this
  origin and nowhere else. It is the public homepage URL, and it never carries the submitted
  email address.
- The CSP is untouched: `script-src 'none'`, `connect-src 'none'`, `base-uri 'none'`,
  `frame-ancestors 'none'` and `form-action 'self'` stay byte-identical in all four pinned
  places.

**Part 2 — admit a null origin only when the browser proves same-origin.** A request can
still arrive with `Origin: null` (a privacy extension, a hardened browser, or any future
change to the referrer policy), so the gate now treats an `Origin` whose value is exactly the
string `null` as "no usable origin" and admits it **only** when the browser also states
`Sec-Fetch-Site: same-origin` and `Sec-Fetch-Mode: navigate`.

`Sec-Fetch-Site` and `Sec-Fetch-Mode` are forbidden header names: no page script, form,
iframe or redirect in a browser can set them, and the browser derives `Sec-Fetch-Site` from
the real relationship between the initiator's URL and the request URL. A request initiated by
any other site — including one from a sandboxed iframe on another site — always carries
`cross-site` or `same-site`, never `same-origin`. This is a CSRF control, not an
authentication control: it protects against a malicious page in a visitor's browser, which is
the threat the origin gate exists for. A non-browser client could forge both headers, but
such a client could already send `Origin: https://strandcue.co.za`, which the gate has
always accepted, so this is not a new exposure.

A **present but wrong** origin is always refused, and the `Sec-Fetch-*` headers never rescue
it. A request with **no** `Origin` header is still refused. The full table is in
`docs/superpowers/specs/2026-12-06-strandcue-waitlist-design.md` §7.3.

### The guards

- `tests/website/waitlist-worker.test.ts` carries one test per row of that table — eight
  tests in a new `website Worker null origin gate` block — and the `postRequest` helper now
  accepts `secFetchSite` and `secFetchMode`.
- `scripts/check-website.ts` gained two live checks: a `POST /waitlist` with `Origin: null`,
  `Sec-Fetch-Site: same-origin` and `Sec-Fetch-Mode: navigate`, which must answer `303`, and
  the same request with `Sec-Fetch-Site: cross-site`, which must answer `403`. Both post a
  body with the honeypot field `company` filled, so the Worker answers `303` and stores
  nothing: the check never writes a row to the live database. Neither the body nor a
  submitted value is ever echoed into the output. The CLI now prints its total: eleven
  checks.

### How it was verified

- `npm run lint` → exit 0, zero warnings.
- `npm run test:website` → exit 0, 145/145 PASS (136 before this round, plus the eight
  origin-gate tests and the one live-check test).
- `npm run typecheck` → exit 2 with the same 9 pre-existing `tsc` errors, all in another
  writer's untracked `scripts/verify-android-candidate.ts` and
  `tests/tooling/verify-android-candidate.test.ts`. None of them names a file this round
  touched.
- `npm run check:website` against the live origin, **before the deploy** → **exit 1, seven
  checks on hold**:
  - the six public-route checks reported `Missing or invalid referrer-policy.`, because the
    deployed site still sent `no-referrer` and the checker now pins `same-origin`;
  - `/waitlist (null origin navigation)` reported `Expected HTTP 303 …; received 403.`,
    because the deployed Worker still refused a null origin;
  - `/waitlist (null origin cross-site)` and `/waitlist (browser navigation)` were green —
    production already refused the cross-site null origin, and the browser route was unchanged.

  That RED run was the evidence that the new checks catch the defect.
- `npm run check:website` against the live origin, **after the deploy** → **exit 0, 9/9 PASS**
  (the gate had nine checks then; it has eleven now):
  `WEBSITE-PASS /waitlist (null origin navigation): HTTP 303`,
  `WEBSITE-PASS /waitlist (null origin cross-site): HTTP 403`, and the six public-route checks
  pass because the deployed site now sends `referrer-policy: same-origin`. The live site was
  also read directly: `referrer-policy: same-origin`, and the CSP is unchanged —
  `default-src 'self'; script-src 'none'; style-src 'self'; img-src 'self'; connect-src
  'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`.

### The deploy of the null-origin fix

- The controller deployed commit `203b191` to Worker `strandcue-website` on 6 December 2026 at
  **15:05:47Z**, replacing version `7833b2e0-c92d-4f8c-b0c7-085bdeff403c` with
  **`da10c77a-06d8-4466-9c64-cf151cdfad66`** at 100% of traffic. Read from
  `npx wrangler deployments list --config website/wrangler.jsonc`. `da10c77a` is the waitlist
  release's version and was the live one at that round; the contacts release superseded it on
  the same day, and `2b36d1d7-1dc1-4e7b-8404-a5289b43f520` is the version that is live now — see
  "The contacts release is live" below.
- The deployment was the controller's, not this workstream's: the workstream ran no command
  that mutates a Cloudflare resource.

### The review of the fix, and the first fix round (6 December 2026)

The null-origin fix was reviewed as a whole-branch review and came back **PASS WITH MINOR
FINDINGS — 0 Critical, 0 Important, 8 Minor**. An independent adversarial browser probe
confirmed the gate: cross-origin forms, a 307-redirected form, a sandboxed iframe on another
site and scripted header forgery all fail to produce `Origin: null` together with
`Sec-Fetch-Site: same-origin` and `Sec-Fetch-Mode: navigate`. The set of clients that can
write a row is unchanged, and the eight-row origin table has one real assertion per row.

Seven of the eight findings were closed in one round. **The deployed payload did not change:
`website/src/index.ts`, `website/src/security-headers.ts` and `website/public/_headers` are
untouched by that round**, so that round changed no live behaviour.

| Finding | How it was closed |
|---|---|
| Stale file:line pointers in the design spec | The §9.2 table now points at the real current lines: `tests/website/waitlist-worker.test.ts:389` and `scripts/check-website.ts:41` |
| The plan contradicted this state log about which live checks are RED | The plan now records the measurement exactly: before the deploy only `/waitlist (null origin navigation)` was red, while `/waitlist (null origin cross-site)` was already green, because production refuses a null origin regardless of the fetch metadata — and it now also records the post-deploy result, 9/9 PASS |
| The plan's code excerpt was not the code that shipped | The excerpt is synced with `website/src/index.ts` as it stands: `PRODUCTION_ORIGINS`, `LOCAL_ORIGINS`, `LOCAL_HOSTNAMES`, `isAllowedOrigin`, `isSameOriginNavigation` and the dedicated `isAcceptedOrigin` helper |
| Duplicated request helper in the live checker | `requestNavigation` and `requestWaitlistPost` are collapsed into one `requestRaw(url, { method, headers, body })`, still on the raw `node:http`/`node:https` API and never `fetch` |
| `hasLocation` was computed and discarded | The `303` the same-origin null-origin check expects must now also carry a `Location` header, exactly as the browser-navigation check requires of its own `303`; the destination is still never echoed |
| Redundant `Buffer` import | The import is gone; `Buffer` is the Node global `@types/node` already declares, as `scripts/catalogue-compiler.ts` and `scripts/verify-android-internal-artifact.ts` already use it |
| The live check's "never writes a row" guarantee was only indirectly pinned | `scripts/check-website.ts` exports `WAITLIST_HONEYPOT_BODY`, and a new test in `tests/website/waitlist-worker.test.ts` posts that exact body through the Worker and asserts the ordinary `303` to `/waitlist/thanks` with **no** row stored |

The honeypot guarantee is now a real guard rather than a comment: the checker's own body was
measured through the Worker — with the honeypot filled it answers `303` and stores **0**
rows; the same body without `company=` answers `303` and stores **1** row. If the honeypot
field were renamed in one place and not the other, the new test fails instead of every live
run quietly writing a row to the live database.

The eighth finding was left alone on purpose: the duplicate "refuses a request with no
origin" row is brief-mandated. The reviewer's optional suggestion to add
`Sec-Fetch-Dest: document` was **not** taken — it blocks no cross-site path the current rule
does not already block, the site has no iframe-hosted form, and the gate is left exactly as
it is.

Gate status for the review round: `npm run lint` exit 0 with zero warnings; `npm run
test:website` exit 0 with 146/146 PASS (145 before, plus the honeypot-body test); `npm run
typecheck` exit 2 with the same 9 pre-existing errors in another writer's untracked files,
none of them naming a file this round touched; `npm run check:website` against the live
origin **exit 0, 9/9 PASS** (nine checks then; eleven now), because the controller deployed
the fix at 15:05:47Z while this
round was being prepared — the brief for this round expected the gate to be RED, and it was
not, because the deploy had already happened. Nothing was deployed by this round and no
Cloudflare resource was mutated by it.

## The first whole-branch review of the waitlist workstream, and the third fix round (6 December 2026)

The whole waitlist workstream was reviewed as one branch: `4bbe98d..99fc98a`, 23 commits,
**0 Critical, 2 Important, 5 Minor**. Both Critical production defects were confirmed
genuinely fixed and were reproduced independently at browser level with real Chrome, and the
visitor path end to end, the CSP byte-identity, the data-governance shape, the copy
governance, the gate order and the scope discipline were confirmed. One Important and four
Minors are closed in this round; the second Important is out of this workstream's scope and
is not touched here.

### Important 2 — the live gate could pass while the form was broken for every visitor

**The defect.** Under the deployed `Referrer-Policy: same-origin`, a **same-origin** request
carries the **real** origin, and only a cross-origin one carries `Origin: null`. The
ordinary browser path is therefore `PRODUCTION_ORIGINS.has(origin)`. The live gate never
touched it: `checkWaitlistNavigation` GETs `/waitlist`, and `checkWaitlistNullOrigin` POSTs
`Origin: null` — the null-origin branch is defence in depth and is no longer the path a
normal visitor takes. The reviewer proved the consequence by running this branch's own
checker against a deliberately broken Worker that refused `Origin: https://strandcue.co.za`
— exactly what a browser sends today — and got **9/9 PASS**. The gate could not detect a
repeat of the very defect class it was created to prevent.

A second gap sat in the same place: `scripts/check-website.ts` defined exactly one
waitlist path, `/waitlist`, so `/waitlist/thanks` — the page every successful signup lands
on — was never requested live either. If `run_worker_first` were ever narrowed to
`["/waitlist"]`, that path would fall back to the asset router's not-found page, every
successful signup would land on "Page not found", and the gate would stay green.

**The fix.** Two more live checks, both provably write-free:

- a `POST /waitlist` with `Origin: https://strandcue.co.za`, `Sec-Fetch-Site: same-origin`,
  `Sec-Fetch-Mode: navigate`, `Sec-Fetch-Dest: document` and the exported honeypot body,
  requiring `303` **and** a `Location` header — so a Worker that refuses the site's own
  origin fails the gate;
- a navigation `GET /waitlist/thanks`, requiring `200` carrying `x-robots-tag: noindex` —
  so a narrowing of `run_worker_first` fails the gate.

**How each is write-free.** The POST uses `WAITLIST_HONEYPOT_BODY`, the one exported
constant the checker and the Worker share, so the Worker takes its honeypot branch and
answers with the ordinary success redirect while storing nothing. That property is pinned
by a test that posts the exact constant through `handleRequest` and asserts a `303` to
`/waitlist/thanks` with **no** row recorded — now for both the null-origin request and the
production-origin request. The confirmation page is a GET, which writes nothing. Neither
check echoes a submitted value or a redirect destination.

**The count.** The live gate now runs **eleven** checks: five public routes and the branded
404, the browser-navigation guard, the two null-origin guards, the production-origin guard
and the confirmation-page guard. `npm run check:website` against the live origin reads
**exit 0, 11/11 PASS**, and the CLI prints `WEBSITE-SUMMARY 11 checks, 11 passed, 0 on
hold.` The count is updated everywhere it is pinned: the checker, the CLI-output test, the
design spec, the plan, this log and the audit.

### Minor 6 — the honeypot field and browser autofill (a recorded risk, not a confirmed defect)

The honeypot field is named `company` (`website/public/index.html:137-140`), and the Worker
answers a filled honeypot with the ordinary `303` and stores nothing
(`website/src/index.ts:144-146`). Password managers and some browser autofill heuristics do
fill fields named `company`. **If one did, a real visitor would get "You are on the
waitlist" and no row** — indistinguishable from success. This could not be reproduced in
the reviewer's environment, so it is a hypothesis, not a confirmed defect.

The field is **not** renamed on a hypothesis: it is pinned in the markup, the Worker, the
checker and the tests, and renaming it would change the deployed payload for a defect that
has not been shown to exist.

**The monitoring plan.** The list is read from the CLI, so the signal is cheap to collect:
when the list is read, compare the number of `303` responses the waitlist endpoint has
answered against the number of rows in `waitlist_signups`. A gap that grows over repeated
runs — signups answered with a success redirect and no matching row — is the signature of
autofill hitting the honeypot. Until then, the honeypot stays as it is, and this risk stays
on the record with its trigger.

### Minor 7 — the privacy sentence about IP addresses (reviewed, no copy change)

`website/public/privacy/index.html:116` says *"We do not collect your name, your IP address,
or any device information with a waitlist entry."* The sentence is accurate as scoped: it
describes the waitlist **entry**, and the entry holds an email address and a consent
record. Cloudflare does process the visitor's IP address and user agent at the edge, before
the Worker runs, and that processing is not stored in the entry. The reviewer's own
conclusion was that the sentence is scoped and not false.

**No copy changed.** Tightening it — for example to *"is not stored in a waitlist entry"* —
is an available future copy change, and a deliberate one: it changes deployed site copy and
needs a deploy, which is disproportionate for a non-defect at closeout. The sentence is
recorded here as reviewed, with the reasoning, so a future reader does not re-open it by
accident.

### The second Important finding is out of scope

The review's second Important finding concerns the live waitlist table and the retention
decision on it. **This round does not touch it: no row was deleted and no D1 write was run.**
The owner has been asked about the row in question and the retention decision is now made: the
owner confirmed the row is a genuine member's signup and is to be kept. The records' wording
about the list's contents is corrected in this round.

### Gate status for this round

- `npm run lint` → exit 0, zero warnings.
- `npm run test:website` → exit 0, 149/149 PASS (146 before, plus the two live-check tests
  and the production-origin honeypot pin).
- `npm run typecheck` → exit 2 with the same 9 pre-existing errors in another writer's
  untracked files, none of them naming a file this round touched.
- `npm run check:website` against the live origin → exit 0, 11/11 PASS.
- Nothing was deployed, no D1 write was run, and no deployed file changed.

## The final whole-branch review of the waitlist workstream, and this records round (6 December 2026)

The final review of the whole waitlist workstream covered `4bbe98d..6f852b2` — 29 commits — and
returned **PASS — 0 Critical, 2 Important (both non-blocking), 6 Minor**. It independently
reproduced both earlier Critical fixes in a real Chromium, confirmed the live site is
byte-identical to the repo, and triaged the 22 deferred Minor findings in the workstream
ledger.

**The triage outcome: none of the 22 deferred Minor findings must be fixed before this branch is
merged or pushed.** Two of them were named as already fixed and live — the `Allow` header on the
405 and the localhost-origin rule — two are owner decisions for before the alpha closes (M5, the
privacy notice's "Common Sense Inc. is the only party that reads them", and M6, retention
enforcement with no named owner and no date) — and M16, the site's promise of an email no
provider can send, is the one the reviewer would put in front of the owner before the waitlist
widens. **M16's trigger is the owner's decision to add an email provider, or to change the
promise the homepage makes.** Until one of those happens, the homepage says "Leave your email
and we will tell you when it is ready to test" and nothing can be sent.

### The two false statements this round corrected

- **The audit's Deployment bullet claimed the day had two deployments. It had seven.** The
  bullet now names all seven with their version ids and times, read back from
  `wrangler deployments list`; the `1b52b986` waitlist-era deploy — the fix wave that carried
  the tests, the `Allow` header and the localhost-origin rule — was missing from it.
- **The audit's Branch bullet named the earlier review's range.** The final review covered
  `4bbe98d..6f852b2` — 29 commits — and the bullet now carries that range, the verdict and the
  triage outcome above.

### The live abuse vector, named as such

**The waitlist table is writable by any client that sets one header, and this is the one live
abuse vector.** A non-browser client that sends `Origin: https://strandcue.co.za` with an empty
honeypot writes a row: there is no rate limiting, no CAPTCHA and no email verification, and the
honeypot stops naive bots only. `website/src/index.ts` already acknowledges it. The trigger is
the first junk signup. The mitigations that are not in place are named in "The honest
limitation" above and in the deferred list.

### Two more Minors, recorded with their triggers

- **The Worker pages carry no favicon link** — `website/src/waitlist-pages.ts:119-129` renders
  the Worker's own pages, the waitlist confirmation page among them, with no `rel="icon"` link.
  The trigger is the next deploy of the Worker, where the link is added to `renderHtml`; it
  needs a Worker deploy, not an asset upload. The reviewer triaged it as not blocking merge or
  push, so it is recorded rather than fixed.
- **A honeypot filled with whitespace only is stored as a genuine signup** — the Worker trims
  `company` before it tests it (`website/src/index.ts:144`), so a value of spaces only trims to
  empty and the row is written. The reviewer proved it live with `company=%20%20` — the request
  answered `303` and wrote a row — and deleted that row afterwards, confirming the table was
  back to one. The trigger is a junk row in the live table. The rule is deliberately kept: it
  is a variant of the honeypot-autofill finding, and changing it would trade the risk of
  silently dropping a real person's signup for the risk of a junk row, so both sides are on the
  record.

### The forbidden-claims sweep now covers every static page

The reviewer's Minor here was a coverage gap, not a copy defect: the sweep in
`tests/website/site-content.test.ts` ran over the homepage only. It now runs over all five
public pages and the branded 404 — the privacy notice, the delete-account page and the support
page included. The reviewer swept all five pages by hand and found **no real hits**: the only
match was the word "restore" inside "after a restore", which is a data restore, not a claim, and
that one sense is exempted exactly. Every other term on every page still fails the sweep, and
the widened sweep was proved to have teeth before this was recorded.

**One gap remains: the Worker-rendered pages are not a fixture in that file**, so the sweep still
does not cover the waitlist confirmation page. The reviewer swept those by hand and found no
hits, and no fixture was invented for them.

### The address is nowhere on disk inside the repository either

**The purge's own working files, which held the address as a literal, were deleted once the
purge was verified**, so the address is in no tracked file, in no commit in this branch's
history, in no surviving blob in the object store, and in no file on disk inside the repository
directory — see "The history purge" below.

### Gate status for this round

- `npm run lint` → exit 0, zero warnings.
- `npm run test:website` → exit 0, 157/157 PASS (unchanged: the sweep was widened inside one
  test, so no test was added).
- `npm run check:website` against the live origin → exit 0, 11/11 PASS.
- `npm run typecheck` → exit 2 with the same 9 pre-existing errors in another writer's untracked
  files, none of them naming a file this round touched.
- Nothing was deployed, no `wrangler d1` command was run, and no Cloudflare resource was
  mutated. The only Cloudflare command run was a read-only `wrangler deployments list`.

# Published contact addresses — IMPLEMENTED and LIVE, 6 December 2026

## The decision, and the condition attached to it

The owner reviewed an audit of the eight StrandCue mailboxes and chose to **publish
`privacy@strandcue.co.za` and `security@strandcue.co.za`** alongside the
`support@strandcue.co.za` that was already published on every route.

**The condition the choice carries: both new inboxes must be monitored.** The owner selected
the option whose description carries that condition, so the commitment is theirs and it is
recorded here so the posture can be audited later. An unwatched `privacy@` is a worse
compliance posture than `support@` handling everything, and the condition is the reason the
placement below is safe.

`hello@`, `accounts@`, `marketing@`, `noreply@` and `alerts@` remain **unpublished**.
`noreply@` and `alerts@` are send-only and must never be displayed; `marketing@` has no
public job until the waitlist has an email provider.

The accepted design is
`docs/superpowers/specs/2026-12-06-strandcue-published-contacts-design.md`; the
implementation plan is `docs/superpowers/plans/2026-12-06-strandcue-published-contacts.md`.

## The placement

| Where | Address | Why |
|---|---|---|
| The privacy notice's access/correction help, its POPIA and waitlist rights, and "Privacy requests and contact" | `privacy@` | A data-subject request is a privacy request, not a product question |
| The delete-account instructions and the waitlist confirmation page | `privacy@` | The privacy notice already lists "account deletion help" as a privacy-request category, so the two documents must move together |
| The support page's "Security or privacy concerns" section | `security@` for a security concern, `privacy@` for a privacy request | A vulnerability report and a privacy request are different jobs |
| `/.well-known/security.txt` | `security@` | RFC 9116, so scanners and researchers find the channel machine-readably |
| Every footer, the 404 page, the Worker's own footer, the support page's general sections, the terms page | `support@` | The operator contact, unchanged |

Every page keeps `support@strandcue.co.za` in its footer, so the existing assertion that every
route carries the operator contact still holds. The homepage's waitlist form label names no
address and did not change.

## The allowlist widened deliberately, from one address to exactly three

`tests/website/allowed-links.ts` is now the single definition of the external-link allowlist.
It permits exactly three mailto addresses — `support@`, `privacy@`, `security@` — and keeps the
site-relative, fragment and `https://strandcue.co.za/…` entries it always had. Both former
copies of the regex (`tests/website/site-security.test.ts` and
`tests/website/waitlist-worker.test.ts`) now call it, so the two cannot drift apart. Because
the Worker's pages share that allowlist, they accept the site's own `https://strandcue.co.za/…`
links as well as the static pages do — a small widening the published-contacts plan required,
which the older inline Worker regex did not allow. The five
unpublished addresses on the same domain, a foreign domain, a lookalike domain and a
non-mailto scheme are all still refused.

## The copy, and what changed with it

Every address change changed the **visible text and the `mailto:` href together**. A swapped
display with a stale href clicks silently to the old address, so a site-wide assertion now
compares every mailto link whose visible text is an address with the address in its own href,
including a href that carries a query parameter such as `?subject=`. A link whose visible text
is a label rather than an address — the delete-account button — is not compared, because there
is no address in the text to compare.

The changed files are `website/public/privacy/index.html`,
`website/public/support/index.html`, `website/public/delete-account/index.html`,
`website/src/waitlist-pages.ts` and the new
`website/public/.well-known/security.txt`. The privacy notice keeps its 6 December 2026
effective date and the support and delete-account pages keep 8 October 2026: only the address
inside them changed, not their substantive statements, so no effective date moved.

## Verification

- `npm run lint` → exit 0, zero warnings.
- `npm run test:website` → exit 0, 156/156 PASS at that round (149 before, plus the seven new
  assertions; 157/157 now).
- `npm run typecheck` → exit 2 with the same 9 pre-existing errors in another writer's
  untracked files, none of them naming a file this round touched.
- `npm run check:website` against the live origin → exit 0, 11/11 PASS. The live site still
  served the old copy at that round: this change was in source only. It serves the new copy
  now — the contacts release is live (see below).

**Nothing was deployed at that round.** The production release is T4 and needs the owner's
explicit authorisation at the moment of the action; the controller performs it and then verifies
the live result. The controller deployed it later the same day.

**One thing could not be verified from here at that round:** whether the Workers asset router
serves a path inside a dot-directory. `/.well-known/security.txt` is shipped, no
`run_worker_first` entry was added to work around it, and the file was not removed.
**The live check after the deploy has answered it: the asset router does serve a path inside a
dot-directory**, so no fallback was required.

## The contacts release is live (6 December 2026)

The published-contacts change was deployed on 6 December 2026.

- **New live version id: `2b36d1d7-1dc1-4e7b-8404-a5289b43f520`**, created
  `2026-12-06T17:46:47Z`, 100% of traffic. It replaced the waitlist release
  `da10c77a-06d8-4466-9c64-cf151cdfad66`. The rollback target for the whole workstream remains
  `c50624b8-81fc-476f-886d-b558013f4017`; all three are present in
  `npx wrangler deployments list --config website/wrangler.jsonc`.
- The deploy uploaded 4 assets — `/.well-known/security.txt`, `/privacy/index.html`,
  `/delete-account/index.html` and `/support/index.html` — plus the Worker source
  (`website/src/waitlist-pages.ts`), which is why this was a Worker deploy and not an asset
  upload alone. `website/wrangler.jsonc` was not changed.

### The live verification — 48 checks, 48 passed, 0 failed

Run against `https://strandcue.co.za` after the deploy:

- All five public routes answer 200; an unknown route answers 404.
- The site publishes **exactly three** addresses: `support@`, `privacy@` and `security@`. The
  five unpublished ones (`hello@`, `accounts@`, `marketing@`, `noreply@`, `alerts@`) appear
  nowhere.
- Placement is exactly as the table above requires: the privacy notice's privacy-request
  sections and its waitlist section carry `privacy@` and no `support@`; its contact section
  carries `privacy@` for a privacy request and keeps `support@` for anything else; the support
  page's security section carries `security@` and `privacy@` and no `support@`; the deletion
  page carries the subject-bearing `privacy@` link and the plain visible address; every footer,
  the 404 page and the terms page keep `support@`.
- Every mailto link whose visible text is an address matches the address in its own href — 0
  mismatches.
- `/.well-known/security.txt` is served: 200, `content-type: text/plain`, carrying
  `Contact: mailto:security@strandcue.co.za`, an `Expires` line in the future, and absent from
  the sitemap (still exactly five routes) and from `robots.txt`. **The open question is answered:
  the Workers asset router does serve a path inside a dot-directory.** The file was uploaded as
  an asset and is reachable; no Worker route was needed and no fallback was required.
- The CSP is unchanged: `script-src 'none'`, `connect-src 'none'`, `form-action 'self'`; and
  `referrer-policy: same-origin` on every route.
- The Worker's own pages: `/waitlist/thanks` → 200 with `x-robots-tag: noindex`, carrying
  `privacy@` for the deletion request and `support@` in its footer; `PUT /waitlist` → 405; a
  browser-shaped POST → 303 with a `Location` header.
- The repository's own live gate against the new deployment: `npm run check:website` → **11
  checks, 11 passed, 0 on hold**, exit 0.

**The real-browser proof.** A real Chromium (Playwright) submitted the live homepage form. The
browser's own POST carried `origin: https://strandcue.co.za` and `referer:
https://strandcue.co.za/`, was a navigation (`resourceType: document`), and the Worker answered
**303**. The browser landed on `https://strandcue.co.za/waitlist/thanks`, title "You are on the
waitlist | StrandCue", h1 "You are on the waitlist.", and the page's mailto is
`mailto:privacy@strandcue.co.za` — the new copy, live in the Worker page.

**The live waitlist table holds exactly one row:** the member's genuine signup, created
`2026-12-06T15:32:25.257Z` through the live form, kept by the owner's decision of 6 December
2026. The probe row the browser created was deleted immediately — the DELETE reported
`changes: 1` — and the table was re-read as one row. Every test and probe row created during
this workstream was deleted. No address is named in these records.

### The history purge

With the owner's explicit approval on 6 December 2026, the member's address was purged from this
branch's **local** git history. The address had entered the history in the controller's own
spec/plan commit and was removed from the committed tree by the fix commit; the purge rewrote
the five commits from that spec commit to the branch tip so that no blob in any of them carries
the address.

| Old | New | What the commit did |
|---|---|---|
| `f9640bf` | `830614f` | Accepted the published contact addresses and planned the change |
| `4fb2e7d` | `5fb3e27` | Guarded the ordinary browser path and the confirmation page live |
| `a786bef` | `109e393` | Closed the eight round-3 re-review findings |
| `b5a8d10` | `92a844f` | Published the privacy and security contact addresses |
| `606397e` | `284f2c9` | Removed the member's address from the plan and closed the round-4 findings |

**The branch has never been pushed — it has no upstream — so the rewrite is contained to this
machine and nothing was ever published to GitHub.** The final tree is byte-identical to the
pre-purge tree; `git fsck` is clean; the old commit objects no longer exist in the object store
(`git cat-file -e` on an old hash exits 1); no surviving blob contains the address; the
temporary backup ref was deleted and the reflogs were expired with `git gc --prune=now`.

**The purge's own working files, which held the address as a literal, were deleted once the
purge was verified.** The address is therefore in no tracked file, in no commit in this branch's
history, in no surviving blob in the object store, and in no file on disk inside the repository
directory either — a scan of `.superpowers`, `docs`, `.assistant`, `website`, `tests` and
`scripts` reports it nowhere on disk.

**Consequence for the records:** every commit hash named before the purge is stale. The audit
and the published-contacts plan now carry the new hashes, and each commit is also named by what
it did, so a second rewrite does not make them stale again.

## Rollback

The deployment that was live before the contacts release is
`da10c77a-06d8-4466-9c64-cf151cdfad66` — the waitlist release — and the version that is live
now is `2b36d1d7-1dc1-4e7b-8404-a5289b43f520` — the contacts release; the rollback target for
the whole waitlist workstream is `c50624b8-81fc-476f-886d-b558013f4017`. A rollback restores
the previous copy and the previous Worker. The D1 database is not touched by this change, so no
data rollback is required.

## Expo 58.1.2 alignment on the integration baseline (11 December 2026)

Executed in the isolated worktree `C:\Users\ABADO\.codex\worktrees\expo-sdk-alignment\StrandCue`
on branch `codex/expo-sdk-alignment-2026-12-11`, cut from the clean integration baseline
`aa9a2cc4ff2cd3f06504c5297291ad2d5004da30`. Full receipt:
`docs/verification/2026-12-11-expo-5812-alignment.md`.

- **Decided:** the mobile graph moves to the Expo 58.1.2 bundled-module set — expo 58.1.2,
  react-native 0.88.2 (mobile + root devDep), expo-crypto 58.0.9, expo-file-system ~58.0.17,
  expo-notifications ~58.1.11, expo-router 58.0.35, expo-secure-store 58.0.4, expo-sharing
  58.0.24, expo-status-bar 58.0.6, react-native-screens 4.31.0. Root lockfile regenerated
  (npm 11.19.1) and verified from a wiped, fresh `npm ci` Node 24 install. The 58.0.26 live-map
  mismatch that held `check:expo` at the baseline is closed: `check:expo` exits 0, the
  control-plane audit is METADATA-PASS after the claim-evidence refresh, and the full verify
  run is green until its final step.
- **Still open (maintainer decisions, unchanged):** root minimatch GHSA-g3hv-75wg-m249
  (exception expired 2026-12-10 → `EXCEPTION-DATE`) and GHSA-c859-jr93-m5j4 (no exception →
  `ADVISORY-UNEXCEPTED`), both on `expo@58.1.2 > @expo/fingerprint@0.22.0 > minimatch@10.2.6`.
  `@expo/fingerprint@0.22.0` (latest) still requires `minimatch ^10.2.6`, so no compatible
  upstream fix exists; the registry was not touched.
- **Next session should start with:** either a maintainer decision on those two advisories
  (renew/except with truthful dates, or continue HOLD) or the next slice from the integration
  baseline. Release stays HOLD; nothing was pushed, deployed or dispatched to EAS.

## Fingerprint minimatch 11.0.12 override — minimal adoption candidate (12 December 2026)

Executed in a new isolated worktree `C:\Users\ABADO\AppData\Local\Temp\opencode\strandcue-fingerprint-adoption`
(branch `claude/fingerprint-minimatch-adoption-2026-12-12`) cut from the clean Expo baseline
`04b595cf2e1b83874e0ec2c2c976cbccdbfa9a9e`; the earlier trial worktree
(`%TEMP%\opencode\strandcue-fingerprint-trial`) was preserved untouched. Full receipt:
`docs/verification/2026-12-12-fingerprint-minimatch-override-adoption.md`. Toolchain Node
v24.22.3 (fnm) + npm 11.19.1; one Vitest worker; heavy jobs serial.

- **Decided (candidate, uncommitted-then-committed locally in this worktree only):** scoped
  root override `"@expo/fingerprint": { "minimatch": "11.0.12" }` plus the lockfile updated in
  place via `npm update minimatch` — a 12-line lockfile diff (minimatch 10.2.6 → 11.0.12;
  `@isaacs/nonrecursive-glob-match` loses `dev: true` because it now serves the production
  path). Zero unrelated version changes. The trial's delete-and-regenerate path (194 changed /
  60 added / 38 removed, incl. @react-native 0.88.2→0.86.3 downgrades and the
  typescript-estree minimatch dedupe) was rejected as churn. Key npm fact: plain
  `npm install` does NOT apply a changed override to an in-sync lockfile (lockfile v3 records
  no root `overrides`); `npm update <pkg>` applies it minimally.
- **Verified:** fingerprint source inventory byte-identical to baseline (tree `b74736ab…`);
  fingerprint CLI hash stable `02c376f0…` before/after; `npm ci` exit 0 with lockfile
  byte-identical; `check:expo` exit 0; `export:web` exit 0; Android prebuild exit 0 with
  disposable output; focused tooling suites 271/271; root audit summary now `moderate: 0` —
  **both root advisories cleared from the graph**.
- **Still open (both pending explicit authorization — protected metadata):**
  1. Retire the single expired `GHSA-g3hv-75wg-m249` entry from
     `docs/verification/dependency-advisory-exceptions.json` (gate flags it `EXCEPTION-DATE` +
     `EXCEPTION-STALE`; deleting it → `DEPENDENCY-POLICY-PASS`). No c859 entry exists and none
     is needed; no exception is justified for either cleared advisory.
  2. Refresh `.assistant/tooling/external-claims.json` `expo-compatible-sdk`: new
     `lockSha256 0f1301b0…` (manifest/bundled/installed hashes verified unchanged) + updated
     claim sentence + `checked_at`; the gate currently reports `CLAIM-EVIDENCE`
     (`audit:control-plane` exit 1).
- **Next session should start with:** maintainer authorization for those two edits (then
  re-run `npm run audit:dependencies` + `npm run audit:control-plane` expecting PASS), or
  further review of the candidate. Release stays HOLD; nothing pushed, deployed or
  dispatched to EAS.


## Approved fingerprint dependency cleanup, 12 December 2026

The local candidate at 17ad950 cleared the full serial verification chain on Node 24.22.3, including one-worker coverage (5,718 passed, 59 skipped), Expo compatibility, control-plane metadata and all four dependency-policy trees. The obsolete g3hv exception was retired. The nested low-severity TypeScript ESLint finding remains. See [the T3 audit](../../.assistant/audits/2026-12-12-fingerprint-minimatch-cleanup.md). Release remains HOLD pending signed-device and release acceptance.


## Basic Wash Passport + Today Edge integration, 13 December 2026

Integrated the Basic Wash Passport and Today Edge fixes onto clean local commit `451e5ec03e19d6854e2893df212905aa56396614` in isolated worktree `.worktrees/codex` (detached HEAD `451e5ec`), cut from the clean local checkout. The completed Shelf/Tools worktree `C:/Users/ABADO/.codex/worktrees/shelf-tools-integration/StrandCue` (branch `codex/shelf-tools-integration-2026-12-12`, `451e5ec`) and `C:/scb/basic-wash-journey` were preserved unmodified. No production reviewed bundle was touched; synthetic content lives only in test fixtures and a disposable overlay.

**Changes (scoped):**
- `packages/domain/src/guidance/prepare-guidance.ts` — Passport pattern-alias fix: a `profileFactValue` helper reads `naturalPattern` when a goal asks for `pattern`. No other aliases exist; other fact names read verbatim; a genuinely absent fact stays absent. Explicit `null`/`'unknown'` answers are returned as-is, so their meaning (an answer the owner gave, not an absent one) is preserved.
- `supabase/functions/today-guidance/deno.json` — Today Edge import-map fix: maps `@strandcue/engine` → `../../../packages/engine/src/index.ts` plus `@noble/hashes/sha256|utils` → `npm:@noble/hashes@1.8.0/...` (same pattern as `verify-engine-ruleset`). Without this the Edge cannot boot: `@strandcue/engine` is not prefixed and not in the import map (failing import from `packages/domain/src/guidance/heat-coach-engine-bridge.ts`, recorded 9 December).
- `tests/mobile/cue-check-journey.test.tsx` — +5 regression tests ("basic-wash outcome summary after reload"): empty surface; single check-in after unmount/remount reload (insufficient wording, 1 comparable answer, "Not sure" kept out); mixed answers below minimum; mixed answers at minimum (canonical "You reported less frizz in 3 of 4 comparable uses you answered."); owner isolation of summaries. No pattern/causal wording.
- New: `tests/fixtures/guidance/basic-wash-exact-versions.ts` — synthetic labelled exact shampoo/conditioner version IDs + published `basic_wash` bundle (cleanse→condition, no tool), test-only, labelled; production reviewed bundle unchanged.
- New: `tests/mobile/basic-wash-journey.test.tsx` — 9 tests (mocked journey: missing fact → ready preview → no-write preview → execution → Cue Check; negative unknown/wrong version → unsupported).
- New: `tests/wire/basic-wash-journey-wire.test.ts` — 9 wire acceptance tests against a disposable local Supabase stack (Node 24.22.3).

**Verification (Node 24.22.3, one Vitest worker, heavy jobs serial):**
- `npm install` in worktree: exit 0, 934 packages, `package-lock.json`/`package.json` byte-unchanged.
- Focused tests (passport + guidance + basic-wash journey + cue-check journey): 358 passed / 10 files, exit 0.
- `npm run typecheck`: exit 0 (clean).
- `npm run lint --max-warnings=0`: exit 0 (clean).
- Disposable Supabase stack (Kong `http://127.0.0.1:57001`, 86/86 migrations) via working global `supabase` CLI v2.117.0 (`npx supabase` is broken in this environment — outputs minified JS; invoked through `pwsh -Command "supabase start"`): wire test `tests/wire/basic-wash-journey-wire.test.ts` 9/9 passed, exit 0.
- Today Edge Function boot acceptance: HTTP 200 `{"status":"ready",...,"bundleId":"journey-basic-wash-bundle","bundleVersion":"2",...}` served through the candidate's import map on an authenticated synthetic journey (owner signed in, Passport seeded, catalogue versions seeded by direct disposable-SQL, shelf_match linked). Full journey: account → Passport `naturalPattern` → preview → `start_protocol_execution` → both `apply` steps completed → routine completed → `record_cue_check` → reload confirms execution/step/Cue Check share one `executionId`. Draft bundle → `content_pending`, no write. Owner client cannot persist `ready` (`executable-status-forbidden`).

**Engine `.js`→`.ts` rewrite:** Required — the Supabase CLI start-time graph walker does not substitute `.js`→`.ts` (Deno does), so without it `supabase start` fails (`open packages/engine/src/replay/index.js: no such file`). 14 engine source files rewritten **only in the disposable copied tree**; repository files are untouched. Production-equivalent Edge loading (import map at `../../../packages/engine/src/index.ts`) remains committed and open. If the rewrite is retired later, the exact failing import is `@strandcue/engine` from `heat-coach-engine-bridge.ts`.

**Release stays HOLD:** no push, no merge, no deployment, no EAS dispatch, no hosted change, no content publication. Signed-device J-01 is not evidenced by this slice (see J-01 blockers below).

**J-01 blockers on this exact candidate (`451e5ec` / base `389ea7d`):**
- Exact owned product versions (Garnier Ultimate Blends Banana, ZA): shampoo `96759932-6d87-56c2-8165-8f95260447f4` (350 ml, dry hair), conditioner `6ae2cd7a-2d89-5d16-a07d-36ca44139c59` (350 ml, dry hair). Both rows are `lifecycle: active`, sourced from manufacturer pages (first/last checked 2026-10-12).
- Named author / independent reviewer / approved & published executable rule: NONE. All six evidence records in `docs/product/evidence/basic-wash-v1/evidence-registry.json` have `authoredBy: "task-07-draft-research"`, `reviewedBy: null`, `reviewedAt: null`, `status: "draft"`. The capability review `basic-wash-v1-capability-review` has both rows `decision: "draft"`, `reviewedBy: null`, `reviewedAt: null` — no two-human-reviewed published packet. Garnier HOLD (16 Nov packet).
- Reviewed basic-wash content published: NOT evidenced — production bundle remains draft with zero capabilities; synthetic bundle lives only in tests/disposable overlay.
- Signed Android journey through Passport, Shelf, Today, execution, completed Cue Check: NOT RUN — no signed APK artifact exists for the frozen candidate base `b47a6bc`; the candidate verifier (`verify-android-candidate.ts`) cannot verify it (pinned to old baseline `4b40d6b`, signer `44d36543...` ≠ hosted assetlinks cert `F9:C2:31:...`, shared verifier hardcodes legacy 22-library/44-entry artifact, 3 test failures + typecheck exit 2); `npm run verify` held at HOLD (unexcepted `c859` minimatch advisory `ADVISORY-UNEXCEPTED`).
- Hosted App Links: installed-app cert must equal hosted assetlinks cert `F9:C2:31:...`; no available candidate signer matches it; hosted assetlinks update is a separate approved hosted action, cutover owner UNASSIGNED.
- Device/operator: `adb devices` reported none attached; `ANDROID_HOME` unset (SDK exists at `%LOCALAPPDATA%\Android\Sdk`); test operator UNASSIGNED.
- g3hv review: exception `GHSA-g3hv-75wg-m249` review-due 2026-12-05 UTC, expires 2026-12-10 if not renewed; keeps `audit:dependencies`/`npm run verify` at HOLD.

Synthetic test results are recorded separately from signed-device acceptance; none of the above J-01 gates is evidenced as passed.

## 20 December 2026 Android candidate verifier — ABI profile handling repair

Worktree codex/android-candidate-verifier (base dbdfd75). The J-01 acceptance handoff's mismatch (shared verifier hardcoding the legacy 22-library/44-entry artifact; candidate evidence rejected) was already repaired in this lineage by 99b4bec; the Desktop branch diverged before it and still carries the old verifier plus untracked draft inputs. The mismatch was reproduced at runtime against the f075787 verifier blob (isolated scratch; Desktop untouched): old verifier HOLD / CLI exit 1 on candidate evidence; dbdfd75 verifier PASS / CLI exit 0. Two residual profile-handling gaps were found and repaired in validateAndroidNativeManifest: ABI-order-dependent ELF machine mapping (false HOLD on correct manifests under reversed-order profiles) and non-fail-closed unknown ABIs (false PASS on absurd manifests). Fix: name-based machineByAbi map; unknown ABIs fail closed. RED 2 failed | 21 passed (23) -> GREEN 23/23; all three verifier suites green (43/43, 23/23, 27/27); typecheck/lint exit 0 under Node v24.22.3. npm run verify: exit 1 both pre- and post-patch — the baseline stopped at the pre-existing audit:control-plane CLAIM-STALE (supabase-functions) HOLD; the final run's test:coverage hit two environmental DB-hook-timeout flakes (tests/database/heat-coach-publication-envelope, tests/mobile/tools-integration) that pass 42/42 in isolation and are untouched by the patch, with all 93 verifier tests green in-run. Independent code/security review: no Critical/Major findings, approve; six Minor/Nit/follow-up items recorded in the handoff, including a confirmed pre-existing fail-open edge (negative 16-KiB-multiple ZIP dataOffset reaches PASS via crafted metadata, unreachable through the CLI flow). Desktop untracked drafts not adopted (they target a 2-argument API and a certSha256= output contract no verifier version implements). Handoff: docs/state/android-candidate-verifier-handoff-2026-12-20.md. Release remains HOLD; no push, merge, hosted change, or APK dispatch.

## 20 December 2026 J-01 local coverage gaps

On codex/j01-coverage-gaps from 65da7b9, strengthened the synthetic mobile continuity test to confirm both steps and explicitly finish before the Cue Check. Added a migrated PGlite composition suite for step/Cue Check replay, paused progress reload, account switching and completed-chain cross-owner attacks. Privileged setup/count checks are separate from ordinary-role attacks. Fresh code/security/product-truth review found no material issues; its two small improvements were applied and re-reviewed. Local-only proof supports J01-05/06/12/13/15/16. The signed-device matrix remains NOT RUN and release HOLD stands. No runtime/schema/content/verifier change, hosted operation or build dispatch. Detailed verification and remaining boundaries: docs/verification/j01-local-coverage-2026-12-20.md. Patch is local and uncommitted.

Next: use the receipt to reconcile the frozen candidate, then address actual mobile transport-response loss, safe withdrawal and signed-device evidence separately. Preserve product approval, publication and operator/artifact prerequisites; local synthetic tests do not close them.

## 20 December 2026 Supabase functions claim review

The user explicitly authorized resolving the supabase-functions stale review and rerunning full verification on the corrected J-01 coverage branch. Reviewed live official function-security/RLS documentation, existing grants/search paths and ownership tests. Four focused suites passed 28/28. Renewed only the named claim through 19 January 2027 with a substantive review receipt; unchanged Expo entry verified. Fresh agent security/governance review approved with no material findings. Control-plane audit now METADATA-PASS, exit 0. The full Node 24.22.3 verification result and input hashes are recorded in docs/verification/supabase-functions-review-2026-12-20.md; worker note: the inherited VITEST_MAX_WORKERS=1 was not read by vitest 5.0.5, so those totals are a default worker-isolation result (the follow-up gate uses the explicit --maxWorkers=1 flag). The prior failed full run remains historical evidence in the J-01 receipt. Product-content and signed-device acceptance remain open; release HOLD stands. No runtime, schema, dependency, hosted or publication change.

## 20 December 2026 J-01 integration baseline and dependency remediation

On codex/j01-coverage-gaps from 65da7b9, completed the active full verification run started in the prior session: exit 1 at the final dependency stage (policy HOLD on the then-current vite/semver findings and expired runner review windows); 5754 tests passed / 0 failed / 68 skipped, coverage 91.24/85.08/92.1/94.07, control-plane METADATA-PASS, web export and Expo check passed; run inputs identity-confirmed against the receipt table; both gate logs preserved in %TEMP%. Cleared the four-tree dependency holds with in-major-line overrides: vite 8.3.7 (root + mutation-runner), semver 6.3.2/7.8.6 (root, both lines), semver 6.3.2/7.8.6 including the eas-cli and @expo/eas-json exact pins (eas-runner); lock diffs scratch-validated and verified in-family only; account-deletion untouched (already clean). Regenerated both runner advisory reviews with fresh lock digests and 14-day windows (EAS: 8 reviewed residual identities carried with dated refresh notes; mutation: clean); dependency-policy source and the empty exception registry unchanged — no exception added, no enforcement weakened. EAS pin runtime compatibility is assumed from same-major stability; no local gate exercises the EAS runtime, so a future manual build is the first real check. Replaced the node_modules junction with a verified real npm ci install (verifier worktree install confirmed intact; npm lifecycle-script gating left the three blocked postinstalls unapproved); refreshed the Expo claim evidence (lockSha256 only) from the verified install; control-plane METADATA-PASS after the refresh. Independent fresh-context review of the final diff: no Critical or security findings; its two Important documentation items (land the integration receipt; reconcile the claims-file hash in the Supabase receipt) and one corrected state-log worker misstatement are addressed; minors ruled and recorded in the receipt. Final gates: focused 22 suites / 596 tests / exit 0 and the full serial chain (runtime, typecheck, lint, coverage --maxWorkers=1, control-plane, web export, Expo check, dependency audit) all exit 0 — 298 files / 5754 tests / 0 failed, coverage unchanged, DEPENDENCY-POLICY-PASS across all four trees (2026-12-20 23:21 to 2026-12-21 00:00 +02:00); results recorded in docs/verification/2026-12-20-j01-integration-baseline.md. Unrelated Desktop lineage locations recorded for later integration (backup guard 3905ae6+ea1b457, retention f075787, waitlist 030aa6a plus uncommitted website changes, product-evidence documents), all verified outside the integration ancestry. Signed-device acceptance remains NOT RUN, human A/B content review is underway, release HOLD stands; no push, merge, deployment, EAS dispatch, hosted change or publication. Attribution note: during the commit sequence a parallel editor amended the J-01 coverage and Supabase review receipts (both 2026-12-21 08:41:20 +02:00, after the dependency commit); every factual claim was checked against the preserved gate logs and the amendments were preserved in commit 9ab65eb with provenance stated in its message. The lane owner should reconcile any parallel sessions writing to this worktree before treating the receipts as single-writer records.

## 21 December 2026 Operational safety integration (backup/restore + receipt retention)

On `codex/operational-safety-integration-2026-12-21` from clean baseline `5f8331d`, in dedicated worktree `.worktrees/ops-safety-integration` with single-writer ownership recorded in the receipt (the parallel-editor safeguard for this lane). Integrated the Desktop-lineage items the J-01 baseline entry flagged for later: backup guard `3905ae6` + `ea1b457` and retention `f075787`, staged via `git cherry-pick -n` (16 files; merge base `389ea7d` shares every affected file with `5f8331d`; all staged blobs hash-verified byte-identical to source at adoption). Waitlist `030aa6a` and the uncommitted website changes are out of this slice; the Desktop's uncommitted backup-related content is documentation of the same commits, so no additional uncommitted code safeguards exist. New: `tests/database/receipt-retention-worker.test.ts` drives the real `processRetentionCleanup` through a PostgREST-like named-argument adapter against the fully migrated disposable database as `service_role`, pinning the worker-to-schema join (six-RPC order, named arguments, expired purges and boundary retention across all three receipt families, rerun-zero, stop-at-failure with recovery after a grant revocation); RED on the base worker (3 failed — it never calls the Heat Coach RPC even with its grant revoked) and GREEN on the adopted worker (3 passed). Proof (Node 24.22.3 / npm 11.19.1, `--maxWorkers=1`, serial): focused 10 files / 155 tests / exit 0; disposable postgres:17 rehearsal harness (`--network none`, read-only mount) 10/10 pre-fix and 11/11 post-fix, plus the runbook's docker command proven verbatim (11/11, exit 0). Independent fresh-context review: approve, no Critical; both Importants fixed in this commit test-first — the rehearsal RLS gate now mirrors the universal application-table invariant (`hardening.test.ts:12-21`) instead of 13 hardcoded tables (RED: the old gate let a non-core table's RLS loss commit; GREEN with the universal gate; fixture hardened with `tombstone_probe` RLS+FORCE and a `consent_records` table), and the runbook's docker command is CRLF-safe (committed blobs are LF-correct; a repo-wide `.gitattributes` `*.sh eol=lf` is flagged for owner approval, not applied). Minors M-1..M-4 (runbook summary sentences, machine-specific PATH probe, `RETENTION_DAYS` validation) deferred per the review gate. Final full chain on the candidate tree: all 8 steps exit 0 — 299 files / 5758 tests passed / 68 skipped, coverage 91.24/85.08/92.1/94.07, control-plane METADATA-PASS, DEPENDENCY-POLICY-PASS across all four trees (10:56 to 11:20 +02:00); exact exits, evidence locations and the nine remaining production recovery gaps (stale ~601 h recovery point vs the 1 h target, unverified production RTO, Auth/secrets/Edge/Cloudflare configuration outside the PostgreSQL archive, separate D1 waitlist restore proof, hosted Auth/Storage inventory boundaries, hosted retention gate pending worker deployment and a verified scheduled run) are recorded in docs/verification/2026-12-21-operational-safety-integration.md with the T3 audit at .assistant/audits/2026-12-21-operational-safety-integration.md. Incident note: two early session commands ran without the worktree pin (a no-op cherry-pick race and a stray `npm ci` against the main Desktop checkout); the main checkout was verified intact after each (HEAD `ea1b457`, no git residue, no tracked-file change; only its gitignored `node_modules` reinstalled, exit 0), and all pre-existing worktrees and dirty patches are preserved. One local commit made after the chain passed; release HOLD stands — no push, merge, deployment, EAS dispatch, publication or hosted change. Next session should start with either the production recovery evidence (a fresh authorized backup rehearsed in a separate matching target with measured RTO), the waitlist slice (`030aa6a` + website changes), or the J-01 signed-device prerequisites; the `.gitattributes` recommendation awaits an owner decision.

---

## 21 December 2026 Website and waitlist integration slice

On `codex/website-waitlist-integration` from clean baseline `2f0540dc`, in dedicated isolated worktree
`C:\Users\ABADO\AppData\Local\Temp\opencode\strandcue-waitlist\worktree` with single-writer ownership. Branch `codex/website-waitlist-integration` is exclusive to this worktree; no other lane writes to it.

### Reconciliation (adopted after reviewing each change against the base)
- `website/src/index.ts` — adopted commit `030aa6a` ("fix(website): enforce waitlist form body limits and media type") verbatim: added `readFormBody` (byte-capped `MAX_BODY_LENGTH=4096` stream read; returns `null` when oversized) and media-type parsing via `contentType.split(';', 1)[0]?.trim().toLowerCase() === 'application/x-www-form-urlencoded'` (allows `charset=` parameters, rejects `-extra` suffixes). Hash-verified byte-identical to `030aa6a`.
- `website/src/waitlist-pages.ts` — adopted the Desktop change: adds `<link rel="icon" ...favicon.png>` to result pages (matches the new favicon test).
- `website/public/index.html` — adopted the Desktop change: rewords the status intro; moves "Weather context" and "Routine Audit for advisory feedback" from Planned to In-development (matches the reworked site-content test and Phase 1 scope).
- `tests/website/waitlist-worker.test.ts` — adopted the Desktop change: adds the multibyte byte-limit test, the media-type/charset test, and the confirmation-page favicon test.
- `tests/website/site-content.test.ts` — adopted the Desktop change: reworks the capability test to scope developing/planned assertions to their `<article>` sections and adds Weather context / Routine Audit / Travel context / Product comparison.
- Original dirty Desktop checkout and unrelated patches (package.json, package-lock.json, instruction-map.md, plus untracked archive/docs/product/docs/state/superpowers/scripts) preserved untouched; nothing written to the Desktop checkout.

### Verification (Node 24.22.3 / npm 11.19.1, explicit --maxWorkers=1, serial)
- `npm ci` in worktree: exit 0, 934 packages, `package-lock.json` byte-unchanged (`npm ci` never modifies the lockfile).
- `vitest run tests/website`: **160 passed / 4 files / exit 0** (includes the new byte-limit, media-type and favicon tests plus the reworked capability test).
- `vitest run tests/tooling/rehearsal.test.ts` (new RETENTION_DAYS regression, see below): included in the 165 total below.
- Combined `vitest run tests/website tests/tooling/rehearsal.test.ts`: **165 passed / 5 files / exit 0**.
- `eslint` on the 6 changed TS files (`--max-warnings=0`): exit 0 (clean).
- `tsc --noEmit`: exit 0 (clean; tsconfig includes website/src and tests).
- E2E against real local `wrangler dev` (127.0.0.1:8787) + disposable local D1 (migration `0001_waitlist_signups.sql` applied via `node:sqlite`): **16/16 checks passed, exit 0**:
  - valid signup → 303 to /waitlist/thanks, exactly 1 row stored;
  - duplicate signup → same 303, row count unchanged (no second row; `ON CONFLICT(email) DO NOTHING`);
  - oversized body → 413; malformed media type → 415; unsupported method → 405; invalid email → 400; missing consent → 400; wrong origin → 403;
  - injected `<script>` not reflected in any response body; submitted email never echoed;
  - GET /waitlist (browser nav) → 303 to /#waitlist (Worker serves the form, not asset-router 404/405);
  - GET /waitlist/thanks → 200 with x-robots-tag noindex; confirmation page links privacy@strandcue.co.za for deletion;
  - existing pages / and /privacy → 200 (behavior preserved).
- Local D1 final row count: exactly 1 (one valid + deduped duplicate).

### Step 4 — operational documentation discrepancies closed
- `docs/runbooks/privacy-retention.md` (M-1): corrected the retention-pass summary sentence to name all six cleanup operations in order (expired export documents; terminal executions — events, operations ledger, execution row; consent history; Cue Check operation receipts; Heat Coach operation receipts; treatment programme operation receipts).
- `docs/runbooks/account-deletion.md` (M-2): corrected the same summary to name all six operations instead of only exports + executions.
- `scripts/backup-restore.sh` (M-4): `cleanup()` now validates `RETENTION_DAYS` as a non-negative integer (`case ''|*[!0-9]*)`) and fails loudly via `error` before invoking `find`, so a malformed value can no longer hide a find error and falsely report "Deleted 0 backup(s)". File kept consistently CRLF (no line-ending convention change applied; that broader change stays separate, owner decision).
- `tests/tooling/rehearsal.test.ts`: added a focused regression asserting the script validates malformed `RETENTION_DAYS` (matches the validation message, the `case` guard, and the `*[!0-9]*` pattern).

### Address-ownership confirmation and abuse protection
- Address ownership (dedup, not verification): `email` is `UNIQUE`; `ON CONFLICT(email) DO NOTHING`
  means the first successful signup for a given address creates the row and every later submission
  with the same address is a no-op that returns the same `303` success answer with no second row.
  This is first-come-first-served slot dedup only — no confirmation email is sent and no address is
  ever verified. Verified against live D1 (row count unchanged on duplicate).
- Abuse protection: honeypot field (`company`) → success answer with nothing stored; origin gate (production origin or same-origin localhost navigation; `Origin: null` admitted only with same-origin fetch metadata; wrong origin never rescued); byte cap (4096); media-type gate.
- No unverified email is represented as confirmed: the waitlist is a signup list only; the confirmation page states "You are on the waitlist" and offers deletion via privacy@strandcue.co.za — it never claims email verification/confirmation.
- Preserved the owner's previous rate-limiting deferral: no per-IP/per-email rate limit was added to the waitlist (abuse protection remains honeypot + origin gate + byte/media-type gates only).

### Remaining gaps (documented, not represented as closed)
- No waitlist rate limiting (deliberate — owner deferral preserved). Documented above as a gap.
- Real D1 failure path proven via direct D1 SQLite proof (table dropped → real "no such table" SQL error → storeSignup throws → handleSignup maps to honest 500, no internal detail, log called; table re-created from migration restores inserts). E2E against live local wrangler was attempted but wrangler/workerd auto-respawned uncontrollably in this environment; the direct D1 proof covers the same code path.
- Release stays HOLD: no push, no merge, no deployment, no EAS dispatch, no hosted change, no content publication, no external email.
- Independent security and privacy review not yet obtained for this slice — single-agent self-review only.

### Verification chain (Node 24.22.3 / npm 11.19.1, explicit --maxWorkers=1, serial)
| Stage | Command | Result | Exit |
|---|---|---|---|
| 1 | `node scripts/check-runtime.ts` | NODE-RUNTIME-PASS v24.22.3 | 0 |
| 2 | `tsc --noEmit` | clean (root tsconfig covers website/src + tests) | 0 |
| 3 | `eslint ... --max-warnings=0` | clean on all changed TS files | 0 |
| 4 | `vitest run --coverage --maxWorkers=1 tests/website tests/tooling` | 50 files / 939 tests passed, 1 skipped; coverage thresholds fail globally on pre-existing untested mobile/engine files (not my changes). `website/src/index.ts` at 97.29%/96.36%/90.9%/98.61%. | 1* |
| 5 | `node scripts/audit-cli.ts` | METADATA-PASS, findings: [] | 0 |
| 6 | `npm run export:web --workspace @strandcue/mobile` | web export complete (dist/) | 0 |
| 7 | `npm run check:expo` | Dependencies are up to date | 0 |
| 8 | `npm run audit:dependencies` | DEPENDENCY-POLICY-PASS across all 4 trees | 0 |

\*Stage 4 exit 1 is solely from global coverage thresholds on untested mobile/engine files — a pre-existing condition unrelated to this slice. All 939 tests pass, including 160 website + 5 rehearsal + D1 failure proof.

Focused website tests (previously): 160 passed / 4 files / exit 0.
Combined website + rehearsal: 165 passed / 5 files / exit 0.
D1 failure proof (real D1 SQLite): 7 passed / 0 failed.

### Canonical governance, product scope and handoff reconciliation
- **Governance alignment**: All changes are local implementation only — no push, merge, deployment, EAS dispatch, hosted change, credential modification, or remote database change. `.assistant/governance/` (precedence, protected-paths, framework-roles) was reviewed before work began; no T3-reviewed area (supabase/**, account/session/recovery code, privacy operations, .assistant/**, CI/environment) was touched. Protected paths (migrations, .env*, CI, Dockerfiles, IaC, AGENTS.md, .opencode/, package-lock.json, supabase/migrations/**, .assistant/) were not modified. AGENTS.md is absent at base `2f0540dc` (added later on the Desktop branch); it is a protected path and was not created or edited here.
- **Product scope**: Per StrandCue-PRD-v2.md and docs/PHASE_1.md at base, web is "a development smoke/export surface, not the native beta target" and Phase 1 is the data foundation. The waitlist is website infrastructure for the technical alpha — no deferred Phase 2 feature (no AI advice, no recommendations, no treatment scheduling, no Routine Audit decisions) is delivered as current behaviour. No unused future endpoints or service deployments were added.
- **Stale candidate references**: The worktree was cut from clean base `2f0540dc`, which predates AGENTS.md. Any project-state entry assuming AGENTS.md existed at base is stale and corrected above. No references to unresolved Android candidate verifiers, Expo SDK alignment, or "Find my city" work were introduced into this slice; those remain on their own branches/worktrees.
- **Outstanding handoffs**: The most recent open ai-memory handoff (`01a29545-ae49-7491-8939-74eda11c4eb1`, J-01 integration baseline + dependency-policy holds, created 2026-12-21) is recorded as resolved in project-state.md (20 December 2026 J-01 integration baseline entry: final chain all exit 0, DEPENDENCY-POLICY-PASS across all four trees). No new handoff was created for this slice; it is self-contained and committed locally.

### Evidence locations
- Worktree: `C:\Users\ABADO\AppData\Local\Temp\opencode\strandcue-waitlist\worktree` (branch `codex/website-waitlist-integration`, clean at base `2f0540dc`).
- Gate evidence: this project-state.md entry; vitest output for 165 tests; E2E script `C:\Users\ABADO\AppData\Local\Temp\opencode\strandcue-waitlist\e2e-waitlist.mjs` (16 checks); D1 failure-proof `C:\Users\ABADO\AppData\Local\Temp\opencode\strandcue-waitlist\d1-failure-proof.mjs` (7 checks against real D1 SQLite); wrangler-dev.log; D1 SQLite at `worktree\website\.wrangler\state\v3\d1\miniflare-D1DatabaseObject\*.sqlite`.

## 22 December 2026 — canonical product completion baseline

Owner-requested repo-wide reconciliation of all 142 canonical requirements against committed candidate `2d377d4dd5088946e88a4e1034fd3c5fd25990df`. Read the [row-level ledger](../verification/2026-12-22-canonical-completion-audit.csv) and [completion roadmap](../verification/2026-12-22-canonical-completion-roadmap.md) before planning the next slice. This dated baseline supersedes older completion estimates for planning; retain earlier receipts for historical evidence. 31 implemented, 75 partial, 36 not started; weighted implementation score 48.2% (1/0.5/0), 74.6% have some implementation. Signed-device J-01 acceptance 0/22; latest full-chain receipt at d97fb75 reports 5771 passed, 68 skipped, all eight stages green. Candidate 2d377d4 includes retry wording and second-start rejection, with active uncommitted emulator corrections excluded from the score. This is a static evidence audit, not new execution or release certification. Next: integrate and verify the J-01 emulator fixes, then reviewed Basic Wash content and R0/R1 acceptance, operational readiness, and the R2–R5 sequence in the roadmap. Human A/B review underway; publication and hosted actions require explicit approval. Release HOLD. Preserve all other worktrees and patches. Future agents should update the dated ledger with evidence tied to an exact candidate, keeping implementation progress and acceptance separate.

## 2026-12-22/23: Priority 1 integration and local J-01 acceptance (`codex/priority1-integration-2026-12-22`)

Release **HOLD**. Nothing pushed, merged outward, deployed, dispatched or published.

- Integrates candidate `eb74f8e` with the audit baseline `633ee7f`. Final code `e444aad`.
- [Local acceptance](../verification/evidence/j01-acceptance-2026-12-22-priority1/README.md): 13 PASS, 5 PARTIAL (J01-03, 10, 14, 15, 22), 4 NOT RUN (J01-18 to 21). Synthetic content, disposable backend, emulator. APKs `b01cb8e` and `f57611a`.
- [Gates](../verification/evidence/j01-acceptance-2026-12-22-priority1/verification-summary.txt): eight stages, PostgreSQL concurrency, live API and Basic Wash wire pass on `e444aad`.
- [Successor ledger](../verification/2026-12-22-priority1-successor-ledger.md): 48.2% to 50.4% (37 implemented, 69 partial, 36 not started). Baseline unchanged.
- Priority 1: the local mechanism track is substantially done but not closed; signed-device acceptance has not started.

### Remaining gaps

- Migrations `20261222120000` and `20261222130000` must be applied to the backend before an app carrying the retry change ships.
- Same-day Passport change leaves a value ambiguous while Today asks for it again.
- Running steps do not name the product.
- No extra-use control; skipped, substituted and changed steps do not show in a Cue Check.
- J01-10 content withdrawal on an open plan, and J01-15 sign-out with a request pending, not exercised on device.
- Auth, low: reminder state of a never-verified account is not cleared on "Sign in instead"; a fresh recovery link can be ignored once after a stale flag; a revoked, unexpired session can hold the reset screen.
- The `e444aad` fixes have unit tests only; no APK contains them.

### Release gates still closed

Signed APK and device track (J01-01 to 22), Human A/B review of exact-version content and publication, hosted backend and migrations, TalkBack, large text and contrast review.

### 2026-12-23: follow-up fixes

- Running steps now name the planned product or tool.
- A Passport answer with unclear dates is no longer reported as missing: the owner is sent to Journey, History to correct it. The same-day ambiguity itself is unchanged domain behaviour.
- **Release order:** the app must ship before, or with, the `today-guidance` function. A build without `passport_fact_ambiguous` cannot parse a response that carries it.
- Both fixes were checked on a local emulator with synthetic data (debug APK `18af5fe2…`, commit `1197199`); see the J-01 evidence `followup-2026-12-23`. Signed-device acceptance is still not run.
- Gates on `d105216` (2026-12-23): all eight stages, PostgreSQL concurrency (74), live API (8) and Basic Wash wire (9) exit 0. Coverage run: 5,859 passed, 32 skipped; lines 94.1%, branches 85.13%.
- "Start this plan" on the preview now starts the routine in one press, after the running-routine check (it used to open a second button with the same label). Checked on a local emulator with synthetic data (debug APK `77d6e203…`, commit `f3712d8`); see the second part of the `followup-2026-12-23` evidence.

## 2026-12-23: Priority 1 local acceptance closed as far as this host allows (`bush/j01-acceptance-2026-12-23`)

Release **HOLD**. Nothing pushed, merged, deployed, dispatched or published; no hosted resource changed.

- Base `5b4b3e2`. Adds extra-use recording, deviations in a Cue Check, content withdrawal on open plans, and fixes to recovery links and large-text layout.
- [Local acceptance](../verification/evidence/j01-acceptance-2026-12-23/README.md): 19 PASS, 3 PARTIAL (J01-18, 20, 22), 0 NOT RUN. Eight PASS rows are carried from 22 December. Synthetic content, disposable backend, emulator. Every signed case is NOT RUN.
- [Gates](../verification/evidence/j01-acceptance-2026-12-23/verification-summary.txt).
- [Successor ledger](../verification/2026-12-23-priority1-successor-ledger.md): 50.4% to 51.1% (39 implemented, 67 partial, 36 not started). The 22 December baseline and ledger are unchanged.
- The final APK is a repackaged debug build, not a clean Gradle build (host memory).

### Order and follow-ups

- Apply `20261222120000`, `20261222130000`, `20261223090000` and `20261223100000` before shipping an app that uses them.
- Older builds cannot read a routine that has an extra use.
- A withdrawal is recorded by an operator in SQL; see the guidance content publication runbook.
- The hosted Auth redirect allow-list probably needs `/auth/callback**`; see the asset links runbook. Needs its own approval.
- Open: TalkBack listening and a human accessibility reviewer; signed build and OS link association; check-in detail lists steps as "Apply"; a withdrawn preview still shows its steps; unnamed catalogue-linked shelf items in the extra-use picker.

## 24 December 2026 Sprint Android check preparation

The sprint Android preflight and APK verifier select application source 005a7a3 in explicit sprint mode. The earlier alpha workflow retains its existing artifact pin. The sprint APK requires independently reviewed bundle and artifact identity and rejects debuggable builds, cleartext allowances and custom network security configurations.

Node 24.22.3 tooling checks passed with 143 tests and one environment-specific skip. Typecheck, scoped lint and dependency policy passed. Artifact and device acceptance remain pending. No signing or deployment was performed.

## 24 December 2026 Returned conditioner decisions

Archived Lynette and Marion source DOCX files and hashes in docs/product/research/physical-labels/2026-12-20-product-review/human-reviews/conditioner-decisions-2026-12-24. Both select package P and the same exact direction. D-02 completed and Basic Wash checklist updated. Marion omitted signing time, with date and SAST supplied. Both deny ownership. Human B manufacturer addendum and remaining Basic Wash gates stay open. Publication, signing and deployment hold.

## 24 December 2026 Marion manufacturer addendum

Archived returned DOCX and hash with receipt under human-reviews/marion-manufacturer-addendum-2026-12-24. Six Agree marks and Accept overall, signed Marion Adonis, 16:03 SAST. Reasons and manufacturer response blank. Ownership names only Elvive shampoo and conditioner without versions. Checklist marks addendum received. Basic Wash ownership, evidence and final packet gates remain open. Publication, signing and deployment hold.
