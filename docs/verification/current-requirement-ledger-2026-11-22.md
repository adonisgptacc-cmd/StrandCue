# Current requirement closure inventory — 22 November 2026

**Baseline:** local `main` at `4b40d6b`, one commit ahead of `origin/main` when recorded. **Release disposition: HOLD.** This is a work inventory, not a new acceptance verdict. Status cells below are transcribed from [requirement traceability](../product/requirement-traceability.md), whose evidence is a dated mix of local mechanisms and tests; each row still needs current-tree and required-environment verification before promotion. The [release closure plan](../superpowers/plans/2026-11-22-release-closure.md) owns the sequence.

**Coverage:** 142 IDs, including 12 standing principles. The source records 32 Implemented labels, 62 Not started labels and 48 Partial labels when qualified wording is grouped by its leading status. These are implementation labels, not release-gate passes. An owner below is a responsible *role*, not an assigned person.

## Reconciliation findings

- The [full-product capability matrix](../product/full-product-capability-matrix.md) and traceability table disagree for some groups: it describes evidence governance EV-01–EV-07 as Partial while traceability marks all seven Not started. Treat their current state as **unreconciled** until exact IDs, implementation and published evidence are checked. It also describes CC-06–CC-08 as not started, consistent with traceability.
- The capability matrix predates later Items 7A/7B. The traceability table has more current RM/WX statuses, but its device/licensing qualifications remain open. Treat Item 7A/7B code as mechanisms, not R3 acceptance.
- The twelve standing principles P-01–P-12 show Not started in traceability despite being cross-cutting principles. They need testable acceptance criteria and evidence across journeys, not twelve disconnected features.
- The Phase 2a candidate at `238967d` is not an ancestor of this `main`, but the checked engine, verification Edge Function and hash/actor/capability migrations are content-identical. Commit `205f436` reconciled local integration work. Its passing candidate tests still cannot upgrade EN/TD/TL release status without fresh verification on `main`.
- The [Node 24 current-main baseline](node24-main-baseline-2026-11-22.md) passed typecheck, lint, full and engine coverage, metadata, web export, Expo compatibility and dependency policy as constituent checks on `4b40d6b`. It does not close real-PostgreSQL, authenticated API, device or content-review gates.
- The old Phase 1 roadmap Milestones 7 and 8 are Android acceptance and operations. Canonical plans 7–9 are reminders/weather/calendar, Routine Audit/product comparison and discovery/moderation. There is no old Phase 1 Milestone 9.

**Focused current-tree check:** On `4b40d6b`, four reminder/weather mobile and server test files passed (22 tests): `reminder-calendar`, `reminder-notifications`, `weather-flow` and `weather-context-edge`. The run used local Node 25.1.0, outside the required Node 24.x range, and emitted React `act(...)` environment warnings. It supports the presence of 7A/7B mechanisms only; it is not the authoritative verification or device/licensing acceptance gate.

### Current-tree reconciliation: evidence, Routine Audit and discovery

On `4b40d6b`, four domain test files for evidence schemas, capability review, heat publication and discovery backlog passed **145 tests** under Node 25.1.0. This is diagnostic code evidence, not the Node 24 release gate. The checked-in `basic-wash-v1` registry has six evidence records, all **draft**, and its two capability decisions are **draft**. No production publication follows from the passing tests.

| IDs | Verified mechanism | Remaining acceptance gap | Working disposition |
| --- | --- | --- | --- |
| EV-01 | Evidence records bind claim text and exact version IDs; capability validator checks inventory and evidence binding. | Publish a real claim/version packet and prove the consumer decision uses that binding. | Partial mechanism; release open |
| EV-02 | Registry schema requires source type, title, URL, publisher, checked date, limitations and reviewer fields. | Confirm full required provenance including source date, applicable context and excerpt/reference across the publication record. | Partial mechanism; contract review open |
| EV-03 | `SourceTypeSchema` and trust tiers distinguish source classes and block marketing-only support in reviewed evidence. | Map every canonical source class and prove it survives published consumer presentation. | Partial mechanism; contract review open |
| EV-04 | Product publication SQL guards published immutability and withdrawal/supersession; evidence schema distinguishes draft, reviewed and withdrawn. | Demonstrate one real draft-to-review-to-publication lifecycle and successor handling. | Partial mechanism; publication open |
| EV-05 | Review schemas reject placeholder/same-person reviewers; publication validators and database gates exist. | Obtain two distinct real human decisions on the exact safety-relevant packet. | Partial mechanism; human gate open |
| EV-06 | Withdrawal state can stop some new guidance. | Implement regression evaluation and affected-user handling for withdrawal/reformulation. | Open |
| EV-07 | Guidance can surface `content_pending`/unsupported states. | Prove visible content coverage across the supported cohort and honest gaps on signed Android. | Partial mechanism; product proof open |
| RA-01–RA-06 | No Routine Audit implementation was found; a Cue Check routine list is a different feature. | Approved audit/comparison contract, domain/UI implementation and end-to-end tests. | Not started |
| SH-09–SH-10 / canonical plan 9 | `buildDiscoveryBacklog` classifies research candidates, duplicates and possible reformulations; manual barcode data and exact catalogue matching exist. | Barcode/OCR/label capture, a persisted submission queue, operator moderation and reviewed promotion with privacy/device proof. | Partial foundation |

These working dispositions explain the two source documents without silently overwriting either one's historical cells. The per-ID recorded-status table below remains a transcription until its canonical traceability row receives a reviewed update.

## Every canonical ID

| ID | Stage | Recorded implementation status | Accountable role | Next closure proof | Code cited | Tests cited |
| --- | --- | --- | --- | --- | --- | --- |
| P-01 | Standing | Not started | Product + QA | Define observable acceptance across affected journeys | No | No |
| P-02 | Standing | Not started | Product + QA | Define observable acceptance across affected journeys | No | No |
| P-03 | Standing | Not started | Product + QA | Define observable acceptance across affected journeys | No | No |
| P-04 | Standing | Not started | Product + QA | Define observable acceptance across affected journeys | No | No |
| P-05 | Standing | Not started | Product + QA | Define observable acceptance across affected journeys | No | No |
| P-06 | Standing | Not started | Product + QA | Define observable acceptance across affected journeys | No | No |
| P-07 | Standing | Not started | Product + QA | Define observable acceptance across affected journeys | No | No |
| P-08 | Standing | Not started | Product + QA | Define observable acceptance across affected journeys | No | No |
| P-09 | Standing | Not started | Product + QA | Define observable acceptance across affected journeys | No | No |
| P-10 | Standing | Not started | Product + QA | Define observable acceptance across affected journeys | No | No |
| P-11 | Standing | Not started | Product + QA | Define observable acceptance across affected journeys | No | No |
| P-12 | Standing | Not started | Product + QA | Define observable acceptance across affected journeys | No | No |
| ID-01 | R0 | Implemented | Identity/backend | Close account lifecycle and signed-device Auth proof | Yes | Yes |
| ID-02 | R0 | Implemented | Identity/backend | Close account lifecycle and signed-device Auth proof | Yes | Yes |
| ID-03 | R0 | Implemented | Identity/backend | Close account lifecycle and signed-device Auth proof | Yes | Yes |
| ID-04 | R0 | Implemented | Identity/backend | Close account lifecycle and signed-device Auth proof | Yes | Yes |
| ID-05 | R0 | Partial | Identity/backend | Close account lifecycle and signed-device Auth proof | Yes | Yes |
| ID-06 | R0 | Implemented | Identity/backend | Close account lifecycle and signed-device Auth proof | Yes | Yes |
| HP-01 | R0 | Partial | Passport/mobile | Close Passport/current-context gaps and device proof | Yes | Yes |
| HP-02 | R0 | Implemented | Passport/mobile | Close Passport/current-context gaps and device proof | Yes | Yes |
| HP-03 | R0 | Implemented | Passport/mobile | Close Passport/current-context gaps and device proof | Yes | Yes |
| HP-04 | R0 | Partial | Passport/mobile | Close Passport/current-context gaps and device proof | Yes | Yes |
| HP-05 | R2 | Implemented | Passport/mobile | Close Passport/current-context gaps and device proof | Yes | Yes |
| HP-06 | R1 | Partial | Passport/mobile | Close Passport/current-context gaps and device proof | Yes | Yes |
| HP-07 | R1 | Not started | Passport/mobile | Close Passport/current-context gaps and device proof | No | No |
| SH-01 | R0 | Implemented | Catalogue/product | Complete exact-version catalogue lifecycle and reviewed product facts | Yes | Yes |
| SH-02 | R0 | Implemented | Catalogue/product | Complete exact-version catalogue lifecycle and reviewed product facts | Yes | Yes |
| SH-03 | R0 | Implemented | Catalogue/product | Complete exact-version catalogue lifecycle and reviewed product facts | Yes | Yes |
| SH-04 | R0 | Implemented | Catalogue/product | Complete exact-version catalogue lifecycle and reviewed product facts | Yes | Yes |
| SH-05 | R0 | Partial | Catalogue/product | Complete exact-version catalogue lifecycle and reviewed product facts | Yes | Yes |
| SH-06 | R0 | Not started | Catalogue/product | Complete exact-version catalogue lifecycle and reviewed product facts | No | No |
| SH-07 | R0 | Partial | Catalogue/product | Complete exact-version catalogue lifecycle and reviewed product facts | Yes | Yes |
| SH-08 | R0 | Partial | Catalogue/product | Complete exact-version catalogue lifecycle and reviewed product facts | Yes | Yes |
| SH-09 | R0 | Partial | Catalogue/product | Complete exact-version catalogue lifecycle and reviewed product facts | Yes | Yes |
| SH-10 | R0 | Partial | Catalogue/product | Complete exact-version catalogue lifecycle and reviewed product facts | Yes | Yes |
| TL-01 | R0 | Implemented | Tools/Heat Coach | Publish reviewed heat/tool facts and prove on device | Yes | Yes |
| TL-02 | R0 | Implemented | Tools/Heat Coach | Publish reviewed heat/tool facts and prove on device | Yes | Yes |
| TL-03 | R0 | Implemented | Tools/Heat Coach | Publish reviewed heat/tool facts and prove on device | Yes | Yes |
| TL-04 | R0 | Partial | Tools/Heat Coach | Publish reviewed heat/tool facts and prove on device | Yes | Yes |
| TL-05 | R2 | Partial | Tools/Heat Coach | Publish reviewed heat/tool facts and prove on device | Yes | Yes |
| TL-06 | R2 | Partial | Tools/Heat Coach | Publish reviewed heat/tool facts and prove on device | Yes | Yes |
| EN-01 | R1 | Implemented | Engine | Verify current-main Phase 2a contract, deterministic behavior and trust boundaries | Yes | Yes |
| EN-02 | R1 | Partial | Engine | Verify current-main Phase 2a contract, deterministic behavior and trust boundaries | Yes | Yes |
| EN-03 | R1 | Implemented | Engine | Verify current-main Phase 2a contract, deterministic behavior and trust boundaries | Yes | Yes |
| EN-04 | R1 | Implemented | Engine | Verify current-main Phase 2a contract, deterministic behavior and trust boundaries | Yes | Yes |
| EN-05 | R1 | Implemented | Engine | Verify current-main Phase 2a contract, deterministic behavior and trust boundaries | Yes | Yes |
| EN-06 | R1 | Implemented | Engine | Verify current-main Phase 2a contract, deterministic behavior and trust boundaries | Yes | Yes |
| EN-07 | R1 | Implemented | Engine | Verify current-main Phase 2a contract, deterministic behavior and trust boundaries | Yes | Yes |
| EN-08 | R1 | Implemented | Engine | Verify current-main Phase 2a contract, deterministic behavior and trust boundaries | Yes | Yes |
| EN-09 | R1 | Implemented | Engine | Verify current-main Phase 2a contract, deterministic behavior and trust boundaries | Yes | Yes |
| TD-01 | R1 | Partial | Today/protocol | Run reviewed Today/protocol slice and signed-device journey | Yes | Yes |
| TD-02 | R1 | Partial | Today/protocol | Run reviewed Today/protocol slice and signed-device journey | Yes | Yes |
| TD-03 | R1 | Partial | Today/protocol | Run reviewed Today/protocol slice and signed-device journey | Yes | Yes |
| TD-04 | R1 | Partial | Today/protocol | Run reviewed Today/protocol slice and signed-device journey | Yes | Yes |
| TD-05 | R1 | Partial | Today/protocol | Run reviewed Today/protocol slice and signed-device journey | Yes | Yes |
| TD-06 | R1 | Partial | Today/protocol | Run reviewed Today/protocol slice and signed-device journey | Yes | Yes |
| TD-07 | R1 | Partial | Today/protocol | Run reviewed Today/protocol slice and signed-device journey | Yes | Yes |
| TD-08 | R1 | Partial | Today/protocol | Run reviewed Today/protocol slice and signed-device journey | Yes | Yes |
| TD-09 | R1 | Partial | Today/protocol | Run reviewed Today/protocol slice and signed-device journey | Yes | Yes |
| TR-01 | R2 | Partial | Treatment | Add trusted classification and reviewed treatment rules; prove due/count | Yes | Yes |
| TR-02 | R2 | Partial | Treatment | Add trusted classification and reviewed treatment rules; prove due/count | Yes | Yes |
| TR-03 | R2 | Partial | Treatment | Add trusted classification and reviewed treatment rules; prove due/count | Yes | Yes |
| TR-04 | R2 | Partial | Treatment | Add trusted classification and reviewed treatment rules; prove due/count | Yes | Yes |
| TR-05 | R2 | Partial | Treatment | Add trusted classification and reviewed treatment rules; prove due/count | Yes | Yes |
| TR-06 | R2 | Partial | Treatment | Add trusted classification and reviewed treatment rules; prove due/count | Yes | Yes |
| TR-07 | R2 | Partial | Treatment | Add trusted classification and reviewed treatment rules; prove due/count | Yes | Yes |
| TR-08 | R2 | Partial | Treatment | Add trusted classification and reviewed treatment rules; prove due/count | Yes | Yes |
| CC-01 | R2 | Partial | Cue Check | Complete personal ranking policy and device check-in proof | Yes | Yes |
| CC-02 | R2 | Partial | Cue Check | Complete personal ranking policy and device check-in proof | Yes | Yes |
| CC-03 | R2 | Partial | Cue Check | Complete personal ranking policy and device check-in proof | Yes | Yes |
| CC-04 | R2 | Partial | Cue Check | Complete personal ranking policy and device check-in proof | Yes | Yes |
| CC-05 | R2 | Partial | Cue Check | Complete personal ranking policy and device check-in proof | Yes | Yes |
| CC-06 | R2 | Not started | Cue Check | Complete personal ranking policy and device check-in proof | No | No |
| CC-07 | R2 | Not started | Cue Check | Complete personal ranking policy and device check-in proof | No | No |
| CC-08 | R2 | Not started | Cue Check | Complete personal ranking policy and device check-in proof | No | No |
| PH-01 | R3 | Not started | Media/privacy | Build private media lifecycle, comparison, export/deletion and device proof | No | No |
| PH-02 | R3 | Not started | Media/privacy | Build private media lifecycle, comparison, export/deletion and device proof | No | No |
| PH-03 | R3 | Not started | Media/privacy | Build private media lifecycle, comparison, export/deletion and device proof | No | No |
| PH-04 | R3 | Not started | Media/privacy | Build private media lifecycle, comparison, export/deletion and device proof | No | No |
| PH-05 | R3 | Not started | Media/privacy | Build private media lifecycle, comparison, export/deletion and device proof | No | No |
| PH-06 | R3 | Not started | Media/privacy | Build private media lifecycle, comparison, export/deletion and device proof | No | No |
| PH-07 | R3 | Not started | Media/privacy | Build private media lifecycle, comparison, export/deletion and device proof | No | No |
| PH-08 | R3 | Not started | Media/privacy | Build private media lifecycle, comparison, export/deletion and device proof | No | No |
| PH-09 | R3 | Not started | Media/privacy | Build private media lifecycle, comparison, export/deletion and device proof | No | No |
| WX-01 | R3 | Partial — local/test path verified; commercial provider licensing and device evidence remain open | Weather/product | Complete consent/freshness/licensing and device proof | Yes | Yes |
| WX-02 | R3 | Partial — component/domain evidence; device/accessibility evidence remains open | Weather/product | Complete consent/freshness/licensing and device proof | Yes | Yes |
| WX-03 | R3 | Not started / deferred | Weather/product | Complete consent/freshness/licensing and device proof | Yes | No |
| WX-04 | R3 | Implemented — tested isolation from Today decisions | Weather/product | Complete consent/freshness/licensing and device proof | Yes | Yes |
| WX-05 | R3 | Partial — local/component evidence; device/accessibility evidence remains open | Weather/product | Complete consent/freshness/licensing and device proof | Yes | Yes |
| WX-06 | R3 | Not started / deferred | Weather/product | Complete consent/freshness/licensing and device proof | Yes | No |
| RA-01 | R3 | Not started | Product/engine | Design and build non-causal audit and product comparison | No | No |
| RA-02 | R3 | Not started | Product/engine | Design and build non-causal audit and product comparison | No | No |
| RA-03 | R3 | Not started | Product/engine | Design and build non-causal audit and product comparison | No | No |
| RA-04 | R3 | Not started | Product/engine | Design and build non-causal audit and product comparison | No | No |
| RA-05 | R3 | Not started | Product/engine | Design and build non-causal audit and product comparison | No | No |
| RA-06 | R3 | Not started | Product/engine | Design and build non-causal audit and product comparison | No | No |
| RM-01 | R3 | Partial | Reminders/mobile | Complete remaining reminder categories and device delivery proof | Yes | Yes |
| RM-02 | R3 | Implemented | Reminders/mobile | Complete remaining reminder categories and device delivery proof | Yes | Yes |
| RM-03 | R3 | Implemented | Reminders/mobile | Complete remaining reminder categories and device delivery proof | Yes | Yes |
| RM-04 | R3 | Implemented | Reminders/mobile | Complete remaining reminder categories and device delivery proof | Yes | Yes |
| RM-05 | R3 | Implemented | Reminders/mobile | Complete remaining reminder categories and device delivery proof | Yes | Yes |
| AI-01 | R5 | Not started | Product/AI | Approve constrained explanation contract, build and evaluate | No | No |
| AI-02 | R5 | Not started | Product/AI | Approve constrained explanation contract, build and evaluate | No | No |
| AI-03 | R5 | Not started | Product/AI | Approve constrained explanation contract, build and evaluate | No | No |
| AI-04 | R5 | Not started | Product/AI | Approve constrained explanation contract, build and evaluate | No | No |
| AI-05 | R5 | Not started | Product/AI | Approve constrained explanation contract, build and evaluate | No | No |
| AI-06 | R5 | Not started | Product/AI | Approve constrained explanation contract, build and evaluate | No | No |
| AI-07 | R5 | Not started | Product/AI | Approve constrained explanation contract, build and evaluate | No | No |
| SF-01 | R1 | Partial | Safety/content | Review escalation copy and adverse-event/recall behavior | Yes | Yes |
| SF-02 | R5 | Not started | Safety/content | Review escalation copy and adverse-event/recall behavior | No | No |
| SF-03 | R1 | Not started | Safety/content | Review escalation copy and adverse-event/recall behavior | No | No |
| SF-04 | R1 | Not started | Safety/content | Review escalation copy and adverse-event/recall behavior | No | No |
| SF-05 | R1 | Partial | Safety/content | Review escalation copy and adverse-event/recall behavior | Yes | Yes |
| EV-01 | R4 | Not started | Evidence/content | Approve and publish source-bound evidence with independent review | No | No |
| EV-02 | R4 | Not started | Evidence/content | Approve and publish source-bound evidence with independent review | No | No |
| EV-03 | R4 | Not started | Evidence/content | Approve and publish source-bound evidence with independent review | No | No |
| EV-04 | R4 | Not started | Evidence/content | Approve and publish source-bound evidence with independent review | No | No |
| EV-05 | R4 | Not started | Evidence/content | Approve and publish source-bound evidence with independent review | No | No |
| EV-06 | R4 | Not started | Evidence/content | Approve and publish source-bound evidence with independent review | No | No |
| EV-07 | R4 | Not started | Evidence/content | Approve and publish source-bound evidence with independent review | No | No |
| CO-01 | R5 | Not started | Product/privacy | Approve privacy-preserving community scope and build | No | No |
| CO-02 | R5 | Not started | Product/privacy | Approve privacy-preserving community scope and build | No | No |
| CO-03 | R5 | Not started | Product/privacy | Approve privacy-preserving community scope and build | No | No |
| CO-04 | R5 | Not started | Product/privacy | Approve privacy-preserving community scope and build | No | No |
| CO-05 | R5 | Not started | Product/privacy | Approve privacy-preserving community scope and build | No | No |
| PR-01 | R5 | Not started | Product/export | Approve user-controlled stylist handoff and build | No | No |
| PR-02 | R5 | Not started | Product/export | Approve user-controlled stylist handoff and build | No | No |
| PR-03 | R5 | Not started | Product/export | Approve user-controlled stylist handoff and build | No | No |
| PR-04 | R5 | Not started | Product/export | Approve user-controlled stylist handoff and build | No | No |
| PV-01 | R0 | Implemented | Privacy/operations | Prove hosted privacy, restore and release declarations | Yes | Yes |
| PV-02 | R0 | Implemented | Privacy/operations | Prove hosted privacy, restore and release declarations | Yes | Yes |
| PV-03 | R0 | Implemented | Privacy/operations | Prove hosted privacy, restore and release declarations | Yes | Yes |
| PV-04 | R0 | Partial | Privacy/operations | Prove hosted privacy, restore and release declarations | Yes | Yes |
| PV-05 | R0 | Implemented | Privacy/operations | Prove hosted privacy, restore and release declarations | Yes | Yes |
| PV-06 | R5 | Partial | Privacy/operations | Prove hosted privacy, restore and release declarations | Yes | No |
| PV-07 | R5 | Not started | Privacy/operations | Prove hosted privacy, restore and release declarations | Yes | No |
| PV-08 | R5 | Not started | Privacy/operations | Prove hosted privacy, restore and release declarations | No | No |
| UX-01 | R1 | Partial | Design/accessibility | Prove accessible device journeys and failure states | Yes | Yes |
| UX-02 | R1 | Partial | Design/accessibility | Prove accessible device journeys and failure states | Yes | Yes |
| UX-03 | R1 | Partial | Design/accessibility | Prove accessible device journeys and failure states | Yes | Yes |
| UX-04 | R1 | Partial | Design/accessibility | Prove accessible device journeys and failure states | Yes | Yes |
| UX-05 | R5 | Partial | Design/accessibility | Prove accessible device journeys and failure states | Yes | Yes |

## Seven end-to-end journeys from canonical spec §6

These J-01–J-07 journey IDs are not rows in the 142-ID requirement table. Each needs its own end-to-end verdict; a component being reachable is not a completed journey.

| Journey | Current disposition | Main missing proof | Accountable role |
| --- | --- | --- | --- |
| J-01 First useful plan | Partial / content blocked | Reviewed plan from owned facts through execution and completed Cue Check on signed Android | Product + Android QA |
| J-02 Returning wash/styling day | Partial / content blocked | Current-context check, eligible route, recorded deviation and optional later check-in on signed Android | Product + Android QA |
| J-03 Treatment programme | Partial / content blocked | Exact reviewed treatment, trusted classification, correct due state and interruption rule | Treatment/content |
| J-04 Learn what works | Partial | Eligible comparison, honest personal ranking, later outcome and optional photos; ranking/photos absent | Product/engine + media |
| J-05 Audit the shelf | Not started as a complete journey | Overlap, order, expiry, prerequisites and no-purchase outcome from reviewed facts | Product/catalogue |
| J-06 Product check | Partial | Scan/photo discovery, exact candidate, verified comparison and review submission; capture/queue absent | Catalogue/product |
| J-07 Privacy lifecycle | Partial | Full export and deletion including future private media, hosted operation and device proof | Privacy/operations |

The spec also mentions historical `P1-AC-23`; it is an older acceptance-case reference, not a missing canonical requirement row. The earlier Phase 1 acceptance report is explicitly superseded and must not set a current verdict.

## Stage gates and decisions

- **R0/R1:** Verify current core records, privacy and one reviewed Today vertical slice under Node 24, real Auth/PostgREST and signed Android evidence.
- **R2:** Complete Heat Coach, treatment truth, Cue Check learning/ranking and reviewed catalogue. Phase 2d personal ranking is still a separate contract.
- **R3:** PH-01–PH-09 photos, WX-01–WX-06 context, RM-01–RM-05 reminders and RA-01–RA-06 Routine Audit require their own plans and acceptance.
- **R4:** SH lifecycle/discovery gaps and barcode/OCR moderation require reviewed candidate promotion and exact-version preservation.
- **R5:** AI-01–AI-07, accessibility/legal/security/backup/Play operations and whole-system beta proof remain gates.
- **Owner decisions:** initial founder scenarios, photos versus first private beta, stylist handoff timing, reminders before photos, separate weather opt-in, and the role of prices/retailers in comparison still need recorded answers (canonical spec §13).

**Update rule:** Change a status only with a dated evidence link, baseline commit, environment, reviewer and explicit verdict. Preserve historical status reports rather than overwriting them.
