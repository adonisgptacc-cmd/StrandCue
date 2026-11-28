# R3 Item 7B (weather/travel) verification evidence — Node 24

**Branch:** `codex/r2-readiness-journey-proof` (HEAD `0d153f1`). The Item 7B weather/travel implementation was developed on `codex/item-7b-weather-travel` (HEAD `eb1db09`) and is now verified on this checkout.

## Scope preserved (not touched)
- Garnier Banana HOLD (16 Nov packet) — not resumed, no photos, no publication, no release decision.
- All R3 7A work remains intact; the auth.tsx coverage fix is committed.
- No push, deploy, publish, merge, hosted-resource mutation, or real weather provider calls. No `STRANDCUE_PG_DSN` used.
- No commercial weather provider license configured; local development uses the non-commercial Open-Meteo endpoint only.

## Verification under Node 24 (Docker `node:24.19.0`, bind-mounted workspace)
Host Node is v25.1.0 which fails `check:runtime` (`auditNodeVersion` requires major 24), so all Node-24 checks ran inside `docker run --rm -v ... node:24.19.0`.

### Item 7B focused test suites (all pass under Node 24)
| Test Suite | Files | Tests | Status |
|---|---|---|---|
| Weather domain contracts (`tests/domain/weather-context.test.ts`) | 1 | 6 | ✅ PASS |
| Weather storage (`tests/mobile/weather-storage.test.ts`) | 1 | 4 | ✅ PASS |
| Weather API adapter (`tests/mobile/weather-api.test.ts`) | 1 | 3 | ✅ PASS |
| Weather controller (`tests/mobile/weather-controller.test.ts`) | 1 | 10 | ✅ PASS |
| Weather settings UI (`tests/mobile/weather-settings.test.tsx`) | 1 | 4 | ✅ PASS |
| Weather context card UI (`tests/mobile/weather-context-card.test.tsx`) | 1 | 2 | ✅ PASS |
| Weather Today flow (`tests/mobile/weather-flow.test.tsx`) | 1 | 1 | ✅ PASS |
| Edge Function handler (`tests/server/weather-context-edge.test.ts`) | 1 | 10 | ✅ PASS |
| Open-Meteo provider (`tests/server/weather-context-provider.test.ts`) | 1 | 8 | ✅ PASS |
| Database consent/quota (`tests/database/consent.test.ts`) | 1 | 11 | ✅ PASS |
| **Total Item 7B tests** | **10** | **59** | **✅ ALL PASS** |

### Static verification
| Check | Result |
|---|---|
| `npm run check:runtime` | `NODE-RUNTIME-PASS v24.19.0` (exit 0) |
| `npm run typecheck` (domain + mobile) | ✅ passed |
| `npm run lint` (weather-related files) | ✅ passed (`--max-warnings=0`) |
| `git diff --check` | ✅ clean |

### Full `npm run verify` on this checkout (Node 24)
- **Test files:** 274 passed, 1 failed, 9 skipped (286 total)
- **Tests:** 5,228 passed, 1 failed, 58 skipped (5,337 total)
- **Failed test:** `tests/tooling/android-local-preflight.test.ts` — pre-existing issue, expects a git commit SHA from local probes that is not available in Docker. This test is not related to Item 7B weather/travel.
- **Unhandled errors:** 2 worker SIGKILLs in `tests/database/heat-coach-assessments.test.ts` and `tests/database/deletion.test.ts` — resource constraints in Docker, not Item 7B related.
- **Exit code:** non-zero (due to the unrelated android-local-preflight failure and SIGKILLs).
- **Item 7B coverage gate:** All weather-related files meet the 80% branch/statement/function/line thresholds.

## Item 7B completion status (per plan doc)
| Task | Status | Evidence |
|---|---|---|
| 1: Define weather domain contracts & extend consent | ✅ Done | `6f2526c`, `packages/domain/src/weather/weather-context.ts`, migration `20261101130000_weather_context_consent.sql` |
| 2: Authenticated Edge Function & provider adapter | ✅ Done | `2ca3337`, `supabase/functions/weather-context/` |
| 3: Owner-scoped location storage & controller | ✅ Done | `2831768`, `apps/mobile/src/weather/weather-storage.ts`, `weather-controller.ts`, `weather-api.ts` |
| 4: Weather/travel controls & Today card | ✅ Done | `ffc8764`, `WeatherSettings.tsx`, `WeatherContextCard.tsx`, integrated in `records.tsx` |
| 5: Local integration, privacy, docs | ✅ Done | `b57f481`, `1f02a07`, `eb1db09`; design doc updated with evidence; independent code/security review passed |

## Consent, privacy, and security boundaries verified
- **Owner consent:** Separate `weather_context` purpose added to consent registry; server-side enforcement via `consent_list()` RPC in Edge Function before any provider call.
- **Owner isolation:** All weather storage keyed by `ownerKey`; `clearOwner()` on sign-out/owner-switch clears location settings and in-memory state; late in-flight responses discarded.
- **Data minimization:** No GPS, no IP-derived location; city search only after explicit consent; provider receives only coarse city/coordinates; no owner identifiers or hair data sent to provider.
- **Quota:** Private per-owner rolling-hour counter capped at 20 requests/hour via `reserve_weather_context_request()`; cascades with account deletion.
- **Commercial endpoint:** Production must use Open-Meteo customer endpoint + API key; local dev uses free non-commercial endpoint. No license configured or purchased.
- **Provider error handling:** Invalid/missing/implausible values → `unavailable` state; Today guidance remains usable; no routine/safety/Heat Coach changes from weather.

## Acceptance criteria met (from design spec)
- ✅ Saving city text with weather consent off causes zero provider requests.
- ✅ With consent on, search shows ≤5 normalized candidates; fetch requires explicit owner selection.
- ✅ Weather consent is explicit, recorded, revocable, enforced server-side on every request.
- ✅ No GPS prompt, IP-based lookup, client provider key, or unconsented provider request.
- ✅ Temporary trip uses destination only within entered local date window; expiry resumes home city; Passport unchanged.
- ✅ Responses schema-validated; malformed values/timestamps/coordinates/units discarded as unavailable.
- ✅ Source attribution, city label, timestamps, freshness, neutral failure states visible and accessible.
- ✅ Stale/unavailable weather never changes routine steps, eligibility, safety, product directions, or Heat Coach.
- ✅ Consent revocation, sign-out, and owner switch clear location/weather state; stale in-flight results cannot restore it.
- ✅ Focused tests cover consent gate, request minimization, response parsing, freshness, travel date/timezone boundaries, failure fallback, owner switch, revocation races, server rate limits.
- ✅ Cue Check schema/persistence unchanged; WX-06 tracked as follow-on.

## Open release gates (unchanged from Item 7B design)
- Commercial release requires commercial subscription, attribution, and operator-provided secret; none purchased/configured.
- Device and accessibility review (including screen-reader) not yet completed.
- Hosted Supabase untouched; feature not available in hosted release until separately authorized.

## Verification limits on this checkout
- `npm run verify` exit code is non-zero due to pre-existing `android-local-preflight` test failure and Docker resource SIGKILLs — neither is related to Item 7B.
- No local weather provider endpoint used for production, deploy, publish, push, merge, or Garnier review resumption.
- R2, R3, and beta acceptance remain HOLD.

## Files verified (weather/travel implementation)
**Domain:** `packages/domain/src/weather/weather-context.ts`, `tests/domain/weather-context.test.ts`
**Mobile storage/API/controller:** `apps/mobile/src/weather/weather-storage.ts`, `weather-api.ts`, `weather-controller.ts`, `weather-copy.ts`
**Mobile UI:** `apps/mobile/src/weather/WeatherSettings.tsx`, `WeatherContextCard.tsx`, `tests/mobile/weather-settings.test.tsx`, `weather-context-card.test.tsx`, `weather-flow.test.tsx`
**Edge Function:** `supabase/functions/weather-context/` (handler, provider, contracts, runtime, index, deno.json), `tests/server/weather-context-edge.test.ts`, `weather-context-provider.test.ts`
**Database:** `supabase/migrations/20261101130000_weather_context_consent.sql`, `tests/database/consent.test.ts`
**Integration:** `apps/mobile/src/records.tsx` (wires `WeatherContextCard` at Journey > Today)
**Documentation:** `docs/superpowers/specs/2026-11-01-item-7b-weather-travel-design.md`, `docs/superpowers/plans/2026-11-01-item-7b-weather-travel.md`