# J-01 Basic Wash gates report — 2026-12-14

**Status:** verification report. Release HOLD remains in effect. No merge, deployment, EAS dispatch, or hosted change. Production reviewed bundle unchanged; draft evidence not marked as reviewed; rule not published.

**Source of truth:** clean commit `dbdfd75c3f72afe7c2437ca542d697b2c2824c22` (codex worktree, detached HEAD), Desktop checkout, wire receipts, Garnier Banana review packet (draft + exact-version packet), Android acceptance handoff (`docs/state/android-j01-acceptance-handoff-2026-12-05.md`).

---

## 1. Migration reconciliation (gate input)

| Item | Finding |
|---|---|
| Migration files tracked at `dbdfd75c` | 86 (latest `20261114140000_export_size_guard.sql`) |
| Desktop vs codex worktree at `dbdfd75c` | Identical file set, no rewrites |
| Engine source + import map | Unchanged (handler.ts, index.ts, assessed-heat-step.ts, deno.json, packages/engine) |
| Read-only check — codex-disposable database | 86 migration versions tracked, matching `dbdfd75c` (read-only check; no stack run, no writes) |
| Wire log — 56 count (preserved) | Original wire log scenario: incomplete stack showing 56 applied migrations; preserved as the reconciliation scenario, not as test evidence |
| Wire receipts — evidence captured during test | All verified receipts: 86 applied = 86 expected, `missingVersions: []` |
| 56-applied scenario | No verified receipt shows 56; scenario not matched by available evidence |
| Missing versions if 56 applied | Migrations 57–86 (30 versions): treatment_programmes through export_size_guard |
| Rerun required | No — complete migration set already evidenced on all receipts |

**Migration gate: CLOSED on available evidence.** The complete candidate migration set is applied in all verified wire receipts. No missing versions identified. The read-only codex-disposable database check (86 versions tracked by `dbdfd75c`) is distinct from the wire receipt evidence captured during the test; the wire log's 56 count is preserved as the scenario to reconcile, not as evidence.

---

## 2. Garnier Banana exact-version review packet (gate input)

| Item | Finding |
|---|---|
| Shampoo version | 350 ml, GTIN `3600542342933`, F.I.L `C244837/1` (web only). Photographed bottle formulation **unresolved** |
| Conditioner version | 350 ml, GTIN `3600542342896`, F.I.L `Z79329/2` (photo Oct) vs `C239429/2` (web). Matching GTIN ≠ formulation identity. **Unresolved** |
| Owner possession | Not established (intake: "do not claim the owner possesses or can test this product") |
| Evidence records | 6 records, all `status: draft`, `reviewedAt: null`, `reviewedBy: null` |
| Directions | Manufacturer wording exists but **not approved** for photographed bottles |
| Conditioner direction conflict | 24 Oct photo transcription reads like shampoo directions — unresolved |
| Human A (author) | Lynette Adonis (intended; name to be verified) |
| Human B (independent reviewer) | Owner (name clarification pending; must be distinct from Human A) |
| Production publication | None — draft evidence remains draft |

**Content gate: BLOCKED.** No exact-version match confirmed, no ownership confirmed, no human review completed, no evidence reviewed, no rule published.

---

## 3. J-01 gates — which the evidence closes vs what remains

### Gates closed by current evidence

| Gate | Basis |
|---|---|
| Migration completeness | 86/86 applied on all verified wire receipts; Desktop == codex worktree |
| Engine source + import map | Unchanged, identical between checkouts (rewrite-free) |
| Wire journey mechanism (local, synthetic) | 6 wire receipts (8, 8, 9, 9, 8, 9 tests) all pass on Node 24.22.3 with complete migrations; synthetic exact-version fixtures used |
| Fail-closed behavior documented | Review packet defines `content_pending`/`needs_input` for unresolved versions |

### Gates NOT closed (content blocked)

| Gate | Required | Status |
|---|---|---|
| Reviewed basic-wash content published | Exact owned shampoo + conditioner versions, authored by Human A, reviewed by distinct Human B, published | BLOCKED — Garnier HOLD (16 Nov packet); no two-human-reviewed published packet |
| Account → minimum Passport → owned products | Signed-device journey evidence tied to APK hash, signer, commit, environment | NOT RUN — no signed dbdfd75-based build (b47a6bc historical), no device |
| Targeted questions → plan and reasons | Device evidence; plan inspectable | NOT RUN |
| Step recording → completed Cue Check | Dated test matrix, screenshots/logs, pass/fail verdict tied to APK hash + signer + commit | NOT RUN |
| Negative cases fail honestly | Unsupported / wrong-version cases rejected | NOT RUN |

**J-01 disposition: Partial / content blocked.** No complete signed-device run from account through Cue Check on a new APK identity; no published reviewed packet; `npm run verify` held at HOLD (c859 minimatch advisory, unexcepted).

---

## 4. Exact decisions needed to approve the packet

1. **Version matching decision:** Human A confirms the photographed shampoo bottle is (or is not) formulation `C244837/1`; Human B independently confirms. Same for conditioner (`Z79329/2` vs `C239429/2` vs photographed bottle).
2. **Ownership decision:** Named test owner confirms possession and completes `shelf_match` with `p_confirmed: true` for both exact version IDs.
3. **Direction sign-off:** Human A + Human B resolve the conditioner direction conflict (photo transcription vs manufacturer) and confirm both directions apply to the exact photographed versions.
4. **Evidence review:** Six draft evidence records moved to `reviewed` with named author + reviewer + dates.
5. **Capability mapping approval:** `cleanse` → shampoo exact version, `condition` → conditioner exact version, approved by Human B.
6. **Rule publication:** Basic wash rule bound to exact versions and published (separate approved publication step).
7. **Human roles verified:** Human A = Lynette Adonis (verified name); Human B = distinct named reviewer (owner name clarification).

All decisions bind to the final packet digest and date. AI assistance cannot sign for either person.

---

## 5. What remains for the signed Android journey (not closed by this packet)

| Item | Required evidence | Blocker |
|---|---|---|
| Signed dbdfd75-based build (newly frozen candidate; b47a6bc historical — does not contain dbdfd75, which carries the verified Today Edge import fix) | `sourceCommit: dbdfd75`, `inputApkSha256`, `signedApkSha256`, `signerCount`, `signerSha256`, ABIs, native-manifest hash, bundle hash | No signed dbdfd75-based APK exists; keystore credentials external |
| Device + test operator | `adb devices` online device/emulator; named human | `adb devices` reported none attached; `ANDROID_HOME` unset; operator UNASSIGNED |
| Cold/warm confirmation + recovery | Device logs for first launch, sign-in, Passport; resume; recovery link flows | Depends on signed build + device |
| TalkBack / large text / contrast | Per-screen accessibility verdicts; reviewer sign-off | No device session; independent reviewer not engaged |
| J-01 device journey | Account → Passport → owned products → plan → steps → completed Cue Check on signed Android | All above must close first |

Stale verifier assertions (pinned to old baseline `4b40d6b`, signer `44d36543...`) and stale dependency assertions (c859/g3hv review dates that have passed) have been removed from this blockers list. The signed run must use the actual frozen candidate `dbdfd75` (`b47a6bc` is historical — it does not contain `dbdfd75`, which carries the verified Today Edge import fix); no verifier or dependency assertion based on any other baseline or expired review date is carried here.

---

## 6. Boundaries respected

- No merge, push, deployment, EAS dispatch, or hosted change performed.
- Production reviewed bundle unchanged.
- Draft evidence not marked as reviewed.
- Rule not published.
- Engine source and import map unchanged (rewrite-free).
- Synthetic content overlay (`tests/fixtures/guidance/basic-wash-exact-versions.ts`) recorded as test-only; not moved to production.
- Release HOLD maintained.
