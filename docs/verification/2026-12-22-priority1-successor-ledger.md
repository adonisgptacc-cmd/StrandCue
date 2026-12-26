# Successor ledger: Priority 1 local acceptance, 22 December 2026

Successor to the [22 December baseline](2026-12-22-canonical-completion-roadmap.md),
which is unchanged. Ledger: [2026-12-22-priority1-successor-ledger.csv](2026-12-22-priority1-successor-ledger.csv).
Method is the baseline's: Implemented 1, Partial 0.5, Not started 0, equal weights.

A promotion here means the mechanism is evidenced on local, synthetic content.
Signed-device acceptance is a separate column and none of it has changed:
every J-01 signed case is NOT RUN. Release is HOLD.

## Overall

| | Implemented | Partial | Not started | Weighted |
|---|---:|---:|---:|---:|
| Baseline | 31 | 75 | 36 | 68.5/142 = 48.2% |
| Now | 37 | 69 | 36 | 71.5/142 = 50.4% |

## Affected requirements

Builds: `b01cb8e` (APK SHA-256 `e3f6664a…`) and `f57611a` (`7f4f34aa…`);
full identity in [the evidence folder](evidence/j01-acceptance-2026-12-22-priority1/apk-identity.txt).

| ID | Previous | New | Local evidence | Remaining |
|---|---|---|---|---|
| ID-01 | Implemented | Implemented | J01-01 APK b01cb8e (e3f6664a): sign-up, confirmation, sign-in | Carry mechanism into full signed journey and repeat relevant acceptance; Device lifecycle and cache isolation |
| ID-03 | Implemented | Implemented | J01-01 APK b01cb8e (e3f6664a): adult attestation required at sign-up and activation | Carry mechanism into full signed journey and repeat relevant acceptance; Device lifecycle and cache isolation |
| HP-01 | Partial | Partial | J01-01 APK b01cb8e (e3f6664a): minimum Passport with unknowns kept | Complete facts and device journey |
| SH-01 | Implemented | Implemented | J01-02 APK b01cb8e (e3f6664a): manual add | Carry mechanism into full signed journey and repeat relevant acceptance; Reviewed catalogue, notifications, discovery and moderation |
| SH-02 | Implemented | Implemented | J01-02/07/08 APK b01cb8e (e3f6664a): confirmed exact version; unknown and wrong version refused | Carry mechanism into full signed journey and repeat relevant acceptance; Reviewed catalogue, notifications, discovery and moderation |
| TD-01 | Partial | Implemented | J01-04/05 APK b01cb8e (e3f6664a): every journey starts from Today | Reviewed content and signed-device acceptance |
| TD-02 | Partial | Partial | J01-04 APK b01cb8e (e3f6664a): goal and time captured | Capture of unlogged history not exercised |
| TD-03 | Partial | Partial | J01-03 APK b01cb8e (e3f6664a): missing pattern named with no write | Same-day pattern change leaves a misleading loop |
| TD-04 | Partial | Partial | J01-04 APK b01cb8e (e3f6664a): route, reasons, confidence and evidence shown | Duration estimate and alternatives not evidenced |
| TD-05 | Partial | Implemented | J01-05/14/16 APK b01cb8e (e3f6664a): stored decision hash per execution; direct update refused; plan unchanged by deviations | Reviewed content and signed-device acceptance |
| TD-06 | Partial | Implemented | J01-04/05 APK b01cb8e (e3f6664a): previews create no execution or event; start and step confirmation are separate records | Reviewed content and signed-device acceptance |
| TD-07 | Partial | Partial | J01-14 APK b01cb8e (e3f6664a): completed, skipped, substituted, modified | No control for an extra step |
| TD-08 | Partial | Implemented | J01-13/14 APK b01cb8e (e3f6664a): pause, process death, resume, abandon; abandon keeping confirmed steps proven by tests/domain/protocol-execution.test.ts | Reviewed content and signed-device acceptance |
| TD-09 | Partial | Partial | J01-10 APK b01cb8e (e3f6664a): start refused after records changed | Content withdrawal on an open plan not exercised |
| CC-01 | Partial | Implemented | J01-14 APK b01cb8e (e3f6664a): skip, substitute and change stored apart from the unchanged plan | Deviations do not show in a Cue Check; signed-device acceptance |
| CC-02 | Partial | Partial | J01-06/17 APK b01cb8e (e3f6664a): optional fields left unknown | Style longevity and immediate reaction not exercised on device |
| CC-03 | Partial | Implemented | J01-06/17 APK b01cb8e (e3f6664a): immediate and delayed checks, correction and removal history | Signed-device acceptance |
| PV-02 | Implemented | Implemented | J01-15/16 APK b01cb8e (e3f6664a): second account sees and changes nothing | Carry mechanism into full signed journey and repeat relevant acceptance; Export, deletion, recovery, retention, permissions |
| UX-02 | Partial | Partial | J01-11/12 APK b01cb8e (e3f6664a): offline, retry and unconfirmed states | Not every flow covered |
| UX-03 | Partial | Partial | J01-22 APK f57611a (7f4f34aa): raw step values and rule references removed | Running steps do not name the product; contrast and reviewer pending |

## By stage

| Stage | Total | Implemented | Partial | Not started | Before | After |
|---|---:|---:|---:|---:|---:|---:|
| R0 | 29 | 17 | 11 | 1 | 77.6% | 77.6% |
| R1 | 28 | 12 | 15 | 1 | 62.5% | 69.6% |
| R2 | 19 | 3 | 13 | 3 | 44.7% | 50.0% |
| R3 | 26 | 5 | 8 | 13 | 34.6% | 34.6% |
| R4 | 7 | 0 | 7 | 0 | 50.0% | 50.0% |
| R5 | 21 | 0 | 3 | 18 | 7.1% | 7.1% |
| Standing | 12 | 0 | 12 | 0 | 50.0% | 50.0% |

## By capability

| Capability | Total | Implemented | Partial | Not started | Before | After |
|---|---:|---:|---:|---:|---:|---:|
| AI | 7 | 0 | 1 | 6 | 7.1% | 7.1% |
| CC | 8 | 2 | 3 | 3 | 31.2% | 43.8% |
| CO | 5 | 0 | 0 | 5 | 0.0% | 0.0% |
| EN | 9 | 8 | 1 | 0 | 94.4% | 94.4% |
| EV | 7 | 0 | 7 | 0 | 50.0% | 50.0% |
| HP | 7 | 3 | 3 | 1 | 64.3% | 64.3% |
| ID | 6 | 5 | 1 | 0 | 91.7% | 91.7% |
| P | 12 | 0 | 12 | 0 | 50.0% | 50.0% |
| PH | 9 | 0 | 0 | 9 | 0.0% | 0.0% |
| PR | 4 | 0 | 0 | 4 | 0.0% | 0.0% |
| PV | 8 | 3 | 3 | 2 | 56.2% | 56.2% |
| RA | 6 | 0 | 4 | 2 | 33.3% | 33.3% |
| RM | 5 | 4 | 1 | 0 | 90.0% | 90.0% |
| SF | 5 | 0 | 4 | 1 | 40.0% | 40.0% |
| SH | 10 | 4 | 5 | 1 | 65.0% | 65.0% |
| TD | 9 | 4 | 5 | 0 | 50.0% | 72.2% |
| TL | 6 | 3 | 3 | 0 | 75.0% | 75.0% |
| TR | 8 | 0 | 8 | 0 | 50.0% | 50.0% |
| UX | 5 | 0 | 5 | 0 | 50.0% | 50.0% |
| WX | 6 | 1 | 3 | 2 | 41.7% | 41.7% |

