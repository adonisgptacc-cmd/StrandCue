# Canonical governance reconciliation — StrandCue at 6ee93e3

Date: 2026-12-21
Base commit: 6ee93e3124cecd2d6dbae19131613d782bd23346 (clean, detached HEAD)
Release status: HOLD — no push, merge, deployment, EAS dispatch, hosted change, or content publication.
Authority: docs/PHASE_1.md, StrandCue-PRD-v2.md, docs/DEVELOPER_INSTRUCTIONS.md, AGENTS.md (project rules), .assistant/rules/common/security.md, .assistant/governance/precedence.md.

This reconciliation records contradictions between the canonical authority and the current checkout at 6ee93e3, plus the decisions made to resolve or carry each one. It is a governance record, not a release verdict. Nothing here promotes a capability to accepted, published, or deployed.

## 1. State at this commit

| Item | Value at 6ee93e3 |
|---|---|
| Migration files | 86, latest `20261114140000_export_size_guard.sql` |
| Migration reconciliation | 86/86 applied on all verified wire receipts; Desktop == codex worktree; no rewrites |
| Engine source + import map | Unchanged, rewrite-free (dbdfd75 lineage) |
| Node runtime gate | NODE-RUNTIME-PASS v24.22.3 (engines >=24 <25) |
| AGENTS.md scope | Amended 2026-12-06: guidance loop (evaluator, Today, Cue Checks, Heat Coach, treatment programmes, weather, Routine Audit) in scope; exclusions narrowed to AI advice, scanning/import, public community outcomes, purchases, subscriptions, advertising, diagnosis |
| Content / exact-version ownership | NOT confirmed — draft evidence only, no Human A/B review, rule not published (content gate BLOCKED) |
| Signed-device J-01 journey | NOT RUN — no signed 6ee93e3-based APK, no device, no hosted backend |

## 2. Contradictions recorded

| # | Contradiction | Where it appears | Disposition |
|---|---|---|---|
| G-01 | AGENTS.md historically forbade the deterministic evaluator, Heat Coach, treatment due counters, Today's Protocol, Routine Audit and weather, yet the app ships these as the guidance loop. | AGENTS.md:29 (pre-amendment); voice-and-positioning amendment 2026-12-06 | **Decision:** AGENTS.md amended 2026-12-06 (owner-approved, verbatim recorded in project-state.md) to list the guidance loop in scope and narrow exclusions to AI advice, scanning/import, public community outcomes, purchases, subscriptions, advertising, diagnosis. The amendment is a protected-path change made under separate owner authorization; it is not re-litigated here. Residual: AGENTS.md remains a protected path — any further scope change needs a separate scoped proposal, not a silent edit. |
| G-02 | Canonical spec numbering items 7/8/9 (reminders/weather/calendar; Routine Audit/product comparison; barcode/OCR/import moderation) conflict with the Phase 1 roadmap Milestone 7/8 (Android acceptance and operations). | canonical-to-current-gap-2026-11-25.md ("These numbering schemes must not be conflated.") | **Decision:** Keep the two numbering schemes separate. Canonical §13 sequencing decisions (photos, stylist timing, reminders, weather opt-in, prices/retailers) are treated as future release-sequencing decisions, not Phase 1 acceptance criteria. No Phase 1 gate is derived from canonical items 7–9. |
| G-03 | Routine Audit status drift: candidate requirement ledger records RA-01/02/03/05 as "Not started"; the living requirement matrix records them as "Partial" (attributed to "Later Routine Audit work"). | canonical-drift-inventory-2026-12-10, RA rows | **Decision:** Recorded as documented status drift, not resolved behavior. Routine Audit remains an advisory surface (RA-01..RA-06, Partial) in Phase 1; no acceptance gate depends on it. Do not backfill the ledger to "Partial" without owner decision and evidence. |
| G-04 | Content/review boundary: draft evidence records (6 Garnier Banana records, all `status: draft`, `reviewedAt: null`, `reviewedBy: null`) must not be treated as reviewed or approved; exact-version shampoo/conditioner ownership is not established; the basic-wash rule is not published. | j01-gates-report-2026-12-14.md; j01-acceptance-pack-2026-12-20.md | **Decision:** Content gate remains BLOCKED. No exact-version match confirmed, no ownership confirmed, no Human A/B review, no rule published. Synthetic local J-01 proofs never close signed-device rows. Any content decision binds to a final packet digest and named Human A + distinct Human B; AI assistance cannot stand in for either approval. |
| G-05 | Migration 56-vs-86 scenario: a preserved wire-log scenario references 56 applied migrations; no verified receipt shows 56. | j01-migration-reconciliation-2026-12-14.md; wire receipts wire-* | **Decision:** Migration gate CLOSED on available evidence. All verified wire receipts show appliedCount: 86 = expectedCount: 86, missingVersions: []. The 56 figure is a preserved reconciliation scenario, not test evidence. If a future receipt shows 56, corrective action: fresh disposable stack, apply all 86 migrations in filename order, confirm 86/86 with no missing versions, then rerun the wire journey on Node 24.22.3 --maxWorkers=1. |
| G-06 | Dependency-policy HOLD persists: audit:dependencies exits 1 on unexcepted advisories (c859 minimatch, cross-spawn critical unexceptable, semver moderate unexcepted). No maintainer-approved exception exists for new advisories; no exception was added and no enforcement was weakened. | j01-local-coverage-2026-12-20.md; project-state.md dependency investigation | **Decision:** Dependency gate remains HOLD. Do not add exceptions without documented maintainer approval; do not backdate approval dates; do not alter policy tests to force a pass. The minimatch upgrade is out of scope (would require Expo/fingerprint change under HOLD). |
| G-07 | Privacy data minimization vs live waitlist abuse vector: the waitlist table is writable by any client sending one header (no rate limit, no CAPTCHA, honeypot only). | project-state.md waitlist section; security rules (no user-controlled interpreted input) | **Decision:** Recorded as a known live abuse vector with a named trigger (first junk signup), not a Phase 1 blocker for this verification. Rate limiting and a second consent channel remain deferred with documented triggers. No repository change is made here; the vector is recorded so it is not forgotten at Beta/public review. |

## 3. Decisions required (not yet made by this reconciliation)

The following decisions are explicitly left to the owner / named reviewers and are NOT resolved here:

- D-01: Exact owned shampoo and conditioner version confirmation (Human A + distinct Human B) and shelf_match with p_confirmed: true.
- D-02: Conditioner direction sign-off (photo transcription vs manufacturer wording) for the exact photographed versions.
- D-03: Human A / Human B identity verification and the six evidence records moved to reviewed with named author + reviewer + dates.
- D-04: Capability mapping approval (cleanse -> shampoo exact version; condition -> conditioner exact version) by Human B.
- D-05: Rule publication (basic wash rule bound to exact versions, published through the governed publication runbook).
- D-06: Signed 6ee93e3-based APK identity, signer, keystore credentials, device/operator assignment for signed-device J-01.
- D-07: Retention enforcement trigger and named owner for the live waitlist table (M6) and the email-provider decision (M16).
- D-08: POPIA legal opinion and named Information Officer (external; not a repository gate).

## 4. What this reconciliation does NOT do

- Does not run or authorize any migration against a remote database.
- Does not change production Auth/redirects/secrets or provision paid resources.
- Does not deploy, publish, dispatch an EAS build, or publish content.
- Does not mark any draft evidence as reviewed or publish any rule.
- Does not close any signed-device J-01 row.
- Does not weaken any security boundary or lower a coverage threshold.

## 5. Gate reconciliation summary

| Gate | Basis at 6ee93e3 | Status |
|---|---|---|
| Migration completeness | 86/86 on all verified wire receipts | CLOSED (evidence) |
| Engine source + import map | Unchanged, rewrite-free | CLOSED (evidence) |
| Wire journey mechanism (local, synthetic) | Passes on Node 24.22.3 with complete migrations | CLOSED (local) |
| Content / exact-version review | Draft only, no Human A/B, rule unpublished | BLOCKED |
| Signed-device J-01 journey | No signed APK, no device, no hosted backend | NOT RUN |
| Dependency policy | Unexcepted advisories present | HOLD |
| Independent security and privacy review | In progress (this session) | PENDING |
| Full-repo coverage Node 24.22.3 --maxWorkers=1 | In progress (this session) | PENDING |
