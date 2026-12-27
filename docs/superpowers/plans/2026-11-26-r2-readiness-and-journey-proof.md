# R2 readiness and journey proof implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the existing Heat Coach, wash/treatment and Cue Check mechanisms into evidence-backed J-02, J-03 and J-04 journeys without treating local components as release acceptance.

**Architecture:** Reuse the existing Increment 4–6 implementations and their tests. Reconcile each contract against the frozen canonical spec and current owner decisions, close reproducible mechanism gaps, then prove complete journeys in hosted and signed-device environments. Keep reviewed product facts and the Phase 2d personal-ranking policy as separate publication/decision gates.

**Tech Stack:** TypeScript, Expo/React Native, Supabase/PostgreSQL, Vitest, Android.

**Spec:** `docs/superpowers/specs/2026-10-10-canonical-product-spec.md`; sequence: `docs/superpowers/specs/2026-11-25-canonical-completion-sequence-design.md`; owner decision: `docs/superpowers/specs/2026-11-05-phase-2a-product-contract-decisions.md`.

## Global constraints

- Use Node 24 and the candidate commit identity in every test receipt. The Step 4 integrated Node 24 pass applies to `ab62508`, not automatically to later commits.
- Preserve exact-version capability binding and fail-closed behavior when facts, market, use scope or version are uncertain.
- Confirmed care events alone may advance wash counts and treatment state. Corrected, voided and backdated events must recompute deterministically.
- The 16 November Garnier Banana shampoo/conditioner packet, its Human A/B review, and any release or publication decision are on owner-directed HOLD. Preserve the recovered images, manifests and worksheet without requesting new photos or treating this packet as a coding dependency.
- Use synthetic, clearly test-only product fixtures for local mechanism and integration work. Keep production guidance fail-closed (`content_pending` or `needs_input`) where reviewed product facts are absent; never promote fixture facts into the catalogue.
- Phase 2a explicitly deferred personal outcome influence on ranking to Phase 2d. Summaries may remain descriptive; no candidate-order change until a versioned policy is approved and tested.
- R2 work may proceed locally while R0/R1 release closure remains HOLD. Neither local verification nor this plan authorizes public testing, content publication, hosted mutation or a paid build.

## Review focus

- Unknown or unreadable product identity must yield `needs_input`/`content_pending`, never a guessed instruction.
- Two lathers in one wash count as one shampoo session; the application wash does not count as elapsed after itself.
- Corrected or voided execution and uncertain dates must not produce a false due status.
- Missing heat-protectant capability must not be silently inferred from a product name.
- Sparse or negative Cue Check observations must remain non-causal and must not alter order under the current Phase 2a policy.

## Task 1 — reconcile the implemented mechanisms

- [ ] On a new `codex/` branch from the current integrated candidate, record commit, clean-tree state and exact Node version. Preserve the basic-wash review packet and its provenance.
- [ ] Map Increment 4 tasks 4.1–4.4, Increment 5 tasks I5.0–I5.6 and Increment 6 tasks I6.0–I6.6 to current code, migrations, tests and requirement IDs. Use the codebase knowledge graph first for code discovery; inspect non-code plans directly.
- [ ] Run the focused Cue Check, wash-count, treatment and Heat Coach suites. Record commands, counts, failures and coverage in a dated receipt; do not copy old checkbox states as proof.
- [ ] Mark each mechanism as proved, partial, absent or blocked, with one next proof per gap. Independently review the inventory before implementation.

## Task 2 — close reproducible local gaps

- [ ] Select the smallest J-02/J-03 mechanism gap found in Task 1 that does not require a new human product rule. Write a failing test for the exact counterexample and capture RED.
- [ ] Implement the smallest correction; capture GREEN and rerun the relevant integration and owner-isolation tests. Keep the current migration lineage forward-only.
- [ ] Repeat for other independently testable gaps only after each fix is reviewed. Security review is required for auth, RLS, RPC or persistence changes.
- [ ] Run `npm run verify` under Node 24 with bounded workers on the resulting tree; record the exact exit code and every HOLD.

## Task 3 — code the review-independent paths

- [ ] Build and test J-02 returning-day context, route, execution deviation and Cue Check state using synthetic fixtures. Test missing-content and owner-switch paths as real negative cases.
- [ ] Build and test J-03 treatment programme transitions and Heat Coach capability gates with synthetic exact-version fixtures; unknown or unreviewed real products must remain blocked.
- [ ] Build J-04 descriptive history, sample counts, uncertainty and later outcome handling. Preserve baseline ordering; do not implement personal-outcome ranking before the Phase 2d owner decision.
- [ ] Review each independently testable code slice and record commit-bound local evidence. Continue into the next code slice even while product review and publication remain on HOLD.

## Task 4 — journey acceptance

- [ ] J-02: on a signed candidate APK and hosted backend, complete a returning wash/styling day with changed context, eligible route, actual deviation and optional later Cue Check. Include retry, owner switch and stale-content negatives.
- [ ] J-03: after a separately reviewed and published exact treatment rule is available, prove not-due/eligible/due/needs-input, confirmed application, missed/interrupted use and corrected/backdated events.
- [ ] J-04: prove structured history, sample count, uncertainty, eligible comparison and later outcome; test ranking only after the Phase 2d decision. Optional photos require the separately accepted R3 private-media lifecycle.
- [ ] Tie each result to commit, APK hash, signer, hosted project/migration identity, content version and dated evidence. Update the requirement ledger and beta checklist with PASS/PARTIAL/BLOCKED and independent review. Keep beta HOLD until all release gates are met.

## Handoff boundary

Task 1 is the next executable work order. Tasks 2–4 depend on its inventory and on the named human, policy, hosted and device gates. The prior Step 4 closeout (`docs/verification/step4-r0r1-closeout-2026-11-26.md`) remains the source for R0/R1 blockers.

The Garnier Banana packet is parked by owner direction. Coding Tasks 1–3 do not wait for it. Task 4 release acceptance still requires some reviewed, published product content, plus the existing signed-device, hosted, backup, accessibility, legal and security gates. The product packet can be resumed only on a later owner instruction; its HOLD does not silently become a rejection or an approval.
