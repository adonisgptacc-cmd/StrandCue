# Canonical requirement inventory, 10 December 2026

Desktop working tree at `389ea7d130adb92e26d5352dcbd97cdc905269e6`. The canonical specification defines 142 IDs. Both the November candidate ledger and the living traceability table contain each ID exactly once. The seven journey rows are separate.

The candidate ledger records mechanism status as of its evidence baseline. The living column uses the leading status category in the current matrix. Candidate totals are 32 implemented, 55 partial and 55 not started. Living totals are 32 implemented, 52 partial and 58 not started. 11 normalized status differences, 27 rows with an explicit journey reference. Across the two living-matrix columns, 405 file references resolved, 0 were missing and 1 were ambiguous (counted once per distinct token per cell).

File checks cover literal filenames with recognized source, SQL, configuration and Markdown extensions, simple brace lists and globs in the living implementation and test columns. 20 additional explicit directory references were checked and resolved. Qualified paths resolve against the repository, bare names against the tracked and nonignored working files. “No file token” includes prose or shorthand without an explicit path. A resolved path supports existence only. These counts do not certify behavior, current coverage, hosting or signed-device acceptance. Journey references are explicit literal IDs in the two source rows. “Unassigned” means neither row names a journey explicitly. General journey discussions elsewhere can still apply.

[Canonical specification](../superpowers/specs/2026-10-10-canonical-product-spec.md) · [Candidate ledger](candidate-requirement-ledger-2026-11-25.md) · [Living matrix](../product/requirement-traceability.md)

| Requirement | Stage | Candidate label | Living category | Implementation citations | Test/evidence citations | Explicit journey | Status difference |
|---|---|---|---|---|---|---|---|
| [P-01](../product/requirement-traceability.md#L46) | Standing | Not started | Not started | No file token | No file token | Unassigned | — |
| [P-02](../product/requirement-traceability.md#L47) | Standing | Not started | Not started | No file token | No file token | Unassigned | — |
| [P-03](../product/requirement-traceability.md#L48) | Standing | Not started | Not started | No file token | No file token | Unassigned | — |
| [P-04](../product/requirement-traceability.md#L49) | Standing | Not started | Not started | No file token | No file token | Unassigned | — |
| [P-05](../product/requirement-traceability.md#L50) | Standing | Not started | Not started | No file token | No file token | Unassigned | — |
| [P-06](../product/requirement-traceability.md#L51) | Standing | Not started | Not started | No file token | No file token | Unassigned | — |
| [P-07](../product/requirement-traceability.md#L52) | Standing | Not started | Not started | No file token | No file token | Unassigned | — |
| [P-08](../product/requirement-traceability.md#L53) | Standing | Not started | Not started | No file token | No file token | Unassigned | — |
| [P-09](../product/requirement-traceability.md#L54) | Standing | Not started | Not started | No file token | No file token | Unassigned | — |
| [P-10](../product/requirement-traceability.md#L55) | Standing | Not started | Not started | No file token | No file token | Unassigned | — |
| [P-11](../product/requirement-traceability.md#L56) | Standing | Not started | Not started | No file token | No file token | Unassigned | — |
| [P-12](../product/requirement-traceability.md#L57) | Standing | Not started | Not started | No file token | No file token | Unassigned | — |
| [ID-01](../product/requirement-traceability.md#L58) | R0 | Implemented | Implemented | 2 resolved | 2 resolved | Unassigned | — |
| [ID-02](../product/requirement-traceability.md#L59) | R0 | Implemented | Implemented | 2 resolved | 1 resolved | Unassigned | — |
| [ID-03](../product/requirement-traceability.md#L60) | R0 | Implemented | Implemented | 1 resolved | 1 resolved | Unassigned | — |
| [ID-04](../product/requirement-traceability.md#L61) | R0 | Implemented | Implemented | 1 resolved | 3 resolved | Unassigned | — |
| [ID-05](../product/requirement-traceability.md#L62) | R0 | Partial | Partial | No file token | 2 resolved | Unassigned | — |
| [ID-06](../product/requirement-traceability.md#L63) | R0 | Implemented | Implemented | 2 resolved | 2 resolved | Unassigned | — |
| [HP-01](../product/requirement-traceability.md#L64) | R0 | Partial | Partial | 4 resolved | 3 resolved | Unassigned | — |
| [HP-02](../product/requirement-traceability.md#L65) | R0 | Implemented | Implemented | 4 resolved | 3 resolved | Unassigned | — |
| [HP-03](../product/requirement-traceability.md#L66) | R0 | Implemented | Implemented | 2 resolved | 3 resolved | Unassigned | — |
| [HP-04](../product/requirement-traceability.md#L67) | R0 | Partial | Partial | 3 resolved | 2 resolved | Unassigned | — |
| [HP-05](../product/requirement-traceability.md#L68) | R2 | Implemented | Implemented | 2 resolved | 3 resolved | Unassigned | — |
| [HP-06](../product/requirement-traceability.md#L69) | R1 | Partial | Partial | 4 resolved | 7 resolved | J-01 | — |
| [HP-07](../product/requirement-traceability.md#L70) | R1 | Not started | Not started | No file token | No file token | Unassigned | — |
| [SH-01](../product/requirement-traceability.md#L71) | R0 | Implemented | Implemented | 4 resolved | 3 resolved | Unassigned | — |
| [SH-02](../product/requirement-traceability.md#L72) | R0 | Implemented | Implemented | 6 resolved | 8 resolved | Unassigned | — |
| [SH-03](../product/requirement-traceability.md#L73) | R0 | Implemented | Implemented | 2 resolved | 3 resolved | Unassigned | — |
| [SH-04](../product/requirement-traceability.md#L74) | R0 | Implemented | Implemented | 4 resolved | 3 resolved | Unassigned | — |
| [SH-05](../product/requirement-traceability.md#L75) | R0 | Partial | Partial | 4 resolved | 2 resolved | Unassigned | — |
| [SH-06](../product/requirement-traceability.md#L76) | R0 | Not started | Not started | No file token | No file token | Unassigned | — |
| [SH-07](../product/requirement-traceability.md#L77) | R0 | Partial | Partial | 6 resolved | 2 resolved | Unassigned | — |
| [SH-08](../product/requirement-traceability.md#L78) | R0 | Partial | Partial | 2 resolved | 1 resolved | Unassigned | — |
| [SH-09](../product/requirement-traceability.md#L79) | R0 | Partial | Partial | 1 resolved | 1 resolved | Unassigned | — |
| [SH-10](../product/requirement-traceability.md#L80) | R0 | Partial | Partial | 1 resolved | 1 resolved | Unassigned | — |
| [TL-01](../product/requirement-traceability.md#L81) | R0 | Implemented | Implemented | 6 resolved | 5 resolved | Unassigned | — |
| [TL-02](../product/requirement-traceability.md#L82) | R0 | Implemented | Implemented | 1 resolved | 3 resolved | Unassigned | — |
| [TL-03](../product/requirement-traceability.md#L83) | R0 | Implemented | Implemented | 1 resolved | 1 resolved | Unassigned | — |
| [TL-04](../product/requirement-traceability.md#L84) | R0 | Partial | Partial | 2 resolved | 3 resolved | Unassigned | — |
| [TL-05](../product/requirement-traceability.md#L85) | R2 | Partial | Partial | 5 resolved | 5 resolved | Unassigned | — |
| [TL-06](../product/requirement-traceability.md#L86) | R2 | Partial | Partial | 4 resolved | 5 resolved | Unassigned | — |
| [EN-01](../product/requirement-traceability.md#L87) | R1 | Implemented | Implemented | Directory only (`packages/domain/src/recommendations/`) | Directory only (`tests/domain/recommendations/`) | J-01 | — |
| [EN-02](../product/requirement-traceability.md#L88) | R1 | Partial | Partial | Directory only (`packages/domain/src/recommendations/`) | Directory only (`tests/domain/recommendations/`) | J-01 | — |
| [EN-03](../product/requirement-traceability.md#L89) | R1 | Implemented | Implemented | Directory only (`packages/domain/src/recommendations/`) | Directory only (`tests/domain/recommendations/`) | J-01 | — |
| [EN-04](../product/requirement-traceability.md#L90) | R1 | Implemented | Implemented | Directory only (`packages/domain/src/recommendations/`) | Directory only (`tests/domain/recommendations/`) | J-01 | — |
| [EN-05](../product/requirement-traceability.md#L91) | R1 | Implemented | Implemented | Directory only (`packages/domain/src/recommendations/`) | Directory only (`tests/domain/recommendations/`) | J-01 | — |
| [EN-06](../product/requirement-traceability.md#L92) | R1 | Implemented | Implemented | Directory only (`packages/domain/src/recommendations/`) | Directory only (`tests/domain/recommendations/`) | J-01 | — |
| [EN-07](../product/requirement-traceability.md#L93) | R1 | Implemented | Implemented | Directory only (`packages/domain/src/recommendations/`) | Directory only (`tests/domain/recommendations/`) | J-01 | — |
| [EN-08](../product/requirement-traceability.md#L94) | R1 | Implemented | Implemented | Directory only (`packages/domain/src/recommendations/`) | Directory only (`tests/domain/recommendations/`) | J-01 | — |
| [EN-09](../product/requirement-traceability.md#L95) | R1 | Implemented | Implemented | Directory only (`packages/domain/src/recommendations/`) | Directory only (`tests/domain/recommendations/`) | J-01 | — |
| [TD-01](../product/requirement-traceability.md#L96) | R1 | Partial | Partial | 2 resolved | 4 resolved | J-01 | — |
| [TD-02](../product/requirement-traceability.md#L97) | R1 | Partial | Partial | 6 resolved · ambiguous `schemas.ts` | 7 resolved | J-01 | — |
| [TD-03](../product/requirement-traceability.md#L98) | R1 | Partial | Partial | 5 resolved | 5 resolved | J-01 | — |
| [TD-04](../product/requirement-traceability.md#L99) | R1 | Partial | Partial | 4 resolved | 4 resolved | J-01 | — |
| [TD-05](../product/requirement-traceability.md#L100) | R1 | Partial | Partial | 4 resolved | 7 resolved | J-01 | — |
| [TD-06](../product/requirement-traceability.md#L101) | R1 | Partial | Partial | 2 resolved | 3 resolved | J-01 | — |
| [TD-07](../product/requirement-traceability.md#L102) | R1 | Partial | Partial | 5 resolved | 5 resolved | J-01 | — |
| [TD-08](../product/requirement-traceability.md#L103) | R1 | Partial | Partial | 4 resolved | 5 resolved | J-01 | — |
| [TD-09](../product/requirement-traceability.md#L104) | R1 | Partial | Partial | 1 resolved | 1 resolved | J-01 | — |
| [TR-01](../product/requirement-traceability.md#L105) | R2 | Partial | Partial | 4 resolved | 4 resolved | Unassigned | — |
| [TR-02](../product/requirement-traceability.md#L106) | R2 | Partial | Partial | 1 resolved | 1 resolved | Unassigned | — |
| [TR-03](../product/requirement-traceability.md#L107) | R2 | Partial | Partial | 1 resolved | 1 resolved | Unassigned | — |
| [TR-04](../product/requirement-traceability.md#L108) | R2 | Partial | Partial | 1 resolved | 1 resolved | Unassigned | — |
| [TR-05](../product/requirement-traceability.md#L109) | R2 | Partial | Partial | 2 resolved | 3 resolved | Unassigned | — |
| [TR-06](../product/requirement-traceability.md#L110) | R2 | Partial | Partial | 1 resolved | 3 resolved | Unassigned | — |
| [TR-07](../product/requirement-traceability.md#L111) | R2 | Partial | Partial | 1 resolved | 3 resolved | Unassigned | — |
| [TR-08](../product/requirement-traceability.md#L112) | R2 | Partial | Partial | No file token | 3 resolved | Unassigned | — |
| [CC-01](../product/requirement-traceability.md#L113) | R2 | Partial | Partial | 8 resolved | 8 resolved | J-01 | — |
| [CC-02](../product/requirement-traceability.md#L114) | R2 | Partial | Partial | 7 resolved | 4 resolved | J-01 | — |
| [CC-03](../product/requirement-traceability.md#L115) | R2 | Partial | Partial | 7 resolved | 7 resolved | J-01 | — |
| [CC-04](../product/requirement-traceability.md#L116) | R2 | Partial | Partial | 2 resolved | 3 resolved | J-01 | — |
| [CC-05](../product/requirement-traceability.md#L117) | R2 | Partial | Partial | 2 resolved | 4 resolved | J-01 | — |
| [CC-06](../product/requirement-traceability.md#L118) | R2 | Not started | Not started | No file token | No file token | J-01 | — |
| [CC-07](../product/requirement-traceability.md#L119) | R2 | Not started | Not started | No file token | No file token | J-01 | — |
| [CC-08](../product/requirement-traceability.md#L120) | R2 | Not started | Not started | No file token | No file token | J-01 | — |
| [PH-01](../product/requirement-traceability.md#L121) | R3 | Not started | Not started | No file token | No file token | Unassigned | — |
| [PH-02](../product/requirement-traceability.md#L122) | R3 | Not started | Not started | No file token | No file token | Unassigned | — |
| [PH-03](../product/requirement-traceability.md#L123) | R3 | Not started | Not started | No file token | No file token | Unassigned | — |
| [PH-04](../product/requirement-traceability.md#L124) | R3 | Not started | Not started | No file token | No file token | Unassigned | — |
| [PH-05](../product/requirement-traceability.md#L125) | R3 | Not started | Not started | No file token | No file token | Unassigned | — |
| [PH-06](../product/requirement-traceability.md#L126) | R3 | Not started | Not started | No file token | No file token | Unassigned | — |
| [PH-07](../product/requirement-traceability.md#L127) | R3 | Not started | Not started | No file token | No file token | Unassigned | — |
| [PH-08](../product/requirement-traceability.md#L128) | R3 | Not started | Not started | No file token | No file token | Unassigned | — |
| [PH-09](../product/requirement-traceability.md#L129) | R3 | Not started | Not started | No file token | No file token | Unassigned | — |
| [WX-01](../product/requirement-traceability.md#L130) | R3 | Partial — local/test path verified; commercial provider licensing and device evidence remain open | Partial | 2 resolved (`supabase/functions/weather-context/`) | 3 resolved | Unassigned | — |
| [WX-02](../product/requirement-traceability.md#L131) | R3 | Partial — component/domain evidence; device/accessibility evidence remains open | Partial | 2 resolved | 2 resolved | Unassigned | — |
| [WX-03](../product/requirement-traceability.md#L132) | R3 | Not started / deferred | Not started | No file token | No file token | Unassigned | — |
| [WX-04](../product/requirement-traceability.md#L133) | R3 | Implemented — tested isolation from Today decisions | Implemented | 1 resolved | 2 resolved | Unassigned | — |
| [WX-05](../product/requirement-traceability.md#L134) | R3 | Partial — local/component evidence; device/accessibility evidence remains open | Partial | 2 resolved | 3 resolved | Unassigned | — |
| [WX-06](../product/requirement-traceability.md#L135) | R3 | Not started / deferred | Not started | No file token | No file token | Unassigned | — |
| [RA-01](../product/requirement-traceability.md#L136) | R3 | Not started | Partial | 2 resolved | 6 resolved | Unassigned | Later Routine Audit work |
| [RA-02](../product/requirement-traceability.md#L137) | R3 | Not started | Partial | 1 resolved | 3 resolved | Unassigned | Later Routine Audit work |
| [RA-03](../product/requirement-traceability.md#L138) | R3 | Not started | Partial | No file token | 1 resolved | Unassigned | Later Routine Audit work |
| [RA-04](../product/requirement-traceability.md#L139) | R3 | Not started | Not started | No file token | No file token | Unassigned | — |
| [RA-05](../product/requirement-traceability.md#L140) | R3 | Not started | Partial | No file token | 1 resolved | Unassigned | Later Routine Audit work |
| [RA-06](../product/requirement-traceability.md#L141) | R3 | Not started | Not started | No file token | No file token | Unassigned | — |
| [RM-01](../product/requirement-traceability.md#L142) | R3 | Partial | Partial | No file token | 6 resolved | Unassigned | — |
| [RM-02](../product/requirement-traceability.md#L143) | R3 | Implemented | Implemented | No file token | 5 resolved | Unassigned | — |
| [RM-03](../product/requirement-traceability.md#L144) | R3 | Implemented | Implemented | No file token | 4 resolved | Unassigned | — |
| [RM-04](../product/requirement-traceability.md#L145) | R3 | Implemented | Implemented | No file token | 4 resolved | Unassigned | — |
| [RM-05](../product/requirement-traceability.md#L146) | R3 | Implemented | Implemented | No file token | 2 resolved | Unassigned | — |
| [AI-01](../product/requirement-traceability.md#L147) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [AI-02](../product/requirement-traceability.md#L148) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [AI-03](../product/requirement-traceability.md#L149) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [AI-04](../product/requirement-traceability.md#L150) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [AI-05](../product/requirement-traceability.md#L151) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [AI-06](../product/requirement-traceability.md#L152) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [AI-07](../product/requirement-traceability.md#L153) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [SF-01](../product/requirement-traceability.md#L154) | R1 | Partial | Partial | No file token | 3 resolved (`tests/domain/recommendations/`) | Unassigned | — |
| [SF-02](../product/requirement-traceability.md#L155) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [SF-03](../product/requirement-traceability.md#L156) | R1 | Not started | Not started | No file token | No file token | Unassigned | — |
| [SF-04](../product/requirement-traceability.md#L157) | R1 | Not started | Not started | No file token | No file token | Unassigned | — |
| [SF-05](../product/requirement-traceability.md#L158) | R1 | Partial | Partial | No file token | 1 resolved | Unassigned | — |
| [EV-01](../product/requirement-traceability.md#L159) | R4 | Partial (mechanism) / Not started (release) | Not started | No file token | No file token | Unassigned | Ledger separates mechanism and publication |
| [EV-02](../product/requirement-traceability.md#L160) | R4 | Partial (mechanism) / Not started (release) | Not started | No file token | No file token | Unassigned | Ledger separates mechanism and publication |
| [EV-03](../product/requirement-traceability.md#L161) | R4 | Partial (mechanism) / Not started (release) | Not started | No file token | No file token | Unassigned | Ledger separates mechanism and publication |
| [EV-04](../product/requirement-traceability.md#L162) | R4 | Partial (mechanism) / Not started (release) | Not started | No file token | No file token | Unassigned | Ledger separates mechanism and publication |
| [EV-05](../product/requirement-traceability.md#L163) | R4 | Partial (mechanism) / Not started (release) | Not started | No file token | No file token | Unassigned | Ledger separates mechanism and publication |
| [EV-06](../product/requirement-traceability.md#L164) | R4 | Partial (mechanism) / Not started (release) | Not started | No file token | No file token | Unassigned | Ledger separates mechanism and publication |
| [EV-07](../product/requirement-traceability.md#L165) | R4 | Partial (mechanism) / Not started (release) | Not started | No file token | No file token | Unassigned | Ledger separates mechanism and publication |
| [CO-01](../product/requirement-traceability.md#L166) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [CO-02](../product/requirement-traceability.md#L167) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [CO-03](../product/requirement-traceability.md#L168) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [CO-04](../product/requirement-traceability.md#L169) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [CO-05](../product/requirement-traceability.md#L170) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [PR-01](../product/requirement-traceability.md#L171) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [PR-02](../product/requirement-traceability.md#L172) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [PR-03](../product/requirement-traceability.md#L173) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [PR-04](../product/requirement-traceability.md#L174) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [PV-01](../product/requirement-traceability.md#L175) | R0 | Implemented | Implemented | 3 resolved | 1 resolved | Unassigned | — |
| [PV-02](../product/requirement-traceability.md#L176) | R0 | Implemented | Implemented | 1 resolved | 2 resolved | Unassigned | — |
| [PV-03](../product/requirement-traceability.md#L177) | R0 | Implemented | Implemented | 1 resolved | 1 resolved | Unassigned | — |
| [PV-04](../product/requirement-traceability.md#L178) | R0 | Partial | Partial | 4 resolved | 3 resolved | Unassigned | — |
| [PV-05](../product/requirement-traceability.md#L179) | R0 | Implemented | Implemented | 1 resolved | 2 resolved | Unassigned | — |
| [PV-06](../product/requirement-traceability.md#L180) | R5 | Partial | Partial | 1 resolved | No file token | Unassigned | — |
| [PV-07](../product/requirement-traceability.md#L181) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [PV-08](../product/requirement-traceability.md#L182) | R5 | Not started | Not started | No file token | No file token | Unassigned | — |
| [UX-01](../product/requirement-traceability.md#L183) | R1 | Partial | Partial | 2 resolved | 2 resolved | Unassigned | — |
| [UX-02](../product/requirement-traceability.md#L184) | R1 | Partial | Partial | 2 resolved | 2 resolved | Unassigned | — |
| [UX-03](../product/requirement-traceability.md#L185) | R1 | Partial | Partial | 2 resolved | 2 resolved | Unassigned | — |
| [UX-04](../product/requirement-traceability.md#L186) | R1 | Partial | Partial | 2 resolved | 2 resolved | Unassigned | — |
| [UX-05](../product/requirement-traceability.md#L187) | R5 | Partial | Partial | No file token | 3 resolved | Unassigned | — |

## Canonical section 10 acceptance scenarios

Coverage below identifies a concrete repository anchor and the remaining proof for each canonical item. A test citation describes its assertions, without asserting a fresh pass.

| Item | Canonical subject | Repository anchor | Coverage and outstanding proof |
|---|---|---|---|
| 1 | Fine, curly, highlighted hair in humidity | [engine.test.ts](../../tests/domain/recommendations/engine.test.ts) | Lower-direct-heat eligibility has a test. No complete reviewed roller-set journey covering the owned products, humidity, overlap and omissions was established. The owner's first Basic Wash slice covers a narrower route. |
| 2 | Wash two of a four-to-six range | [treatment-programme.test.ts](../../tests/domain/treatment-programme.test.ts) | The below-bound test expects not_due. Generate-only count stability and a trusted reviewed programme still need proof together on the candidate. |
| 3 | Uncertain wash history at boundary | [wash-count.test.ts](../../tests/domain/wash-count.test.ts) | Month/year precision tests exercise needs_input. The end-to-end decision with an exact reviewed treatment remains open. |
| 4 | Manual heat protectant | [heat-coach.test.ts](../../tests/domain/heat-coach.test.ts) | The evaluator blocks a manual/unreviewed capability. A signed-device record of logging actual use followed by prerequisite refusal remains open. |
| 5 | Conflicting hard directions | [boundaries.test.ts](../../tests/domain/recommendations/boundaries.test.ts) | Hard heat conflicts and ordering cycles are exercised. Reviewed conflicting inputs and the resulting owner-visible fallback still need a candidate receipt. |
| 6 | Negative outcome and personal ranking | [personal-outcome-summary.test.ts](../../tests/domain/personal-outcome-summary.test.ts) | Summary evidence covers observations. The J-04 ledger requires an approved personal ranking policy and an eligible-only before/after order. |
| 7 | Corrected backdated wash | [treatment-programme.test.ts](../../tests/domain/treatment-programme.test.ts) | Tests exercise active recomputation and completed-result stability. The full chain with a persisted completed protocol and current signed app remains unverified. |
| 8 | Photo comparison with overlay | [full-product-capability-matrix.md](../product/full-product-capability-matrix.md) | PH-01–09 are recorded as not started. Private capture, overlay, contextual comparison and media lifecycle need implementation and acceptance. |
| 9 | Weather unavailable | [weather-context-card.test.tsx](../../tests/mobile/weather-context-card.test.tsx) | The card tests provider failure and retry. WX-04 records separation from Today. Candidate evidence should demonstrate the base plan and stale/unavailable copy together. |
| 10 | Product reformulation | [catalogue-intake.test.ts](../../tests/domain/catalogue-intake.test.ts) | The intake test distinguishes same-name reformulations. An old completed plan and a newly generated decision after review/withdrawal need an exact-version end-to-end receipt. |
| 11 | Account switch | [today-guidance-owner-switch-boundary.test.tsx](../../tests/mobile/today-guidance-owner-switch-boundary.test.tsx) | Owner-boundary and draft tests exist. The complete scenario also covers photos and signed URLs, and requires candidate-device evidence. |
| 12 | Deletion with repeatable cleanup | [deletion.test.ts](../../tests/database/deletion.test.ts) | The database tests operation-key idempotence, and the worker tests retry behavior. Integrated Auth, rows, drafts and future private media require full lifecycle proof. |

## Canonical section 12 planning decomposition

Coverage below identifies a concrete repository anchor and the remaining proof for each canonical item. A test citation describes its assertions, without asserting a fresh pass.

| Item | Canonical subject | Repository anchor | Coverage and outstanding proof |
|---|---|---|---|
| 1 | Authority, navigation and Technical Alpha label | [release-stage.test.tsx](../../tests/mobile/release-stage.test.tsx) | A banner and navigation coverage exist. Resolve the governance precedence contradiction and provide device/usability acceptance. |
| 2 | Recommendation engine and rule governance | [engine.test.ts](../../tests/domain/recommendations/engine.test.ts) | Deterministic selection and conflict handling have tests. Published exact-version rules and qualifying review evidence remain open. |
| 3 | Today persistence and execution | [protocol-executions.test.ts](../../tests/database/protocol-executions.test.ts) | Persistence and execution have database tests. J-01 still requires the full signed Android journey through Cue Check. |
| 4 | Heat events, wash counting and programmes | [step5-j03-real-postgres-concurrency-2026-11-27.md](step5-j03-real-postgres-concurrency-2026-11-27.md) | The dated receipt covers a real PostgreSQL concurrency case. Trusted step classification, reviewed treatment rules and device acceptance remain separate. |
| 5 | Cue Check, summaries and ranking | [personal-outcome-summary.test.ts](../../tests/domain/personal-outcome-summary.test.ts) | Owner summaries have test coverage. J-04 still needs a reviewed, safety-constrained ranking policy and end-to-end proof. |
| 6 | Private progress photos and media | [full-product-capability-matrix.md](../product/full-product-capability-matrix.md) | The PH rows record no implementation. Capture, storage, consent, isolation, export and deletion remain required for full scope. |
| 7 | Reminders, travel weather and calendar | [reminder-calendar.test.tsx](../../tests/mobile/reminder-calendar.test.tsx) | Local calendar tests and weather card tests exist. Source licensing, device permission/denial delivery, and remaining WX/RM rows need closure. |
| 8 | Routine Audit and comparison | [routine-audit-task5-closeout-2026-11-29.md](routine-audit-task5-closeout-2026-11-29.md) | A server/client-safe advisory and synthetic domain decisions exist. Reviewed actionable output and full product comparison are outstanding. |
| 9 | Discovery and moderation | [catalogue-intake.test.ts](../../tests/domain/catalogue-intake.test.ts) | Curated intake covers part of catalogue matching. J-06 still calls for unverified scan/OCR/import submissions and a moderation journey. |
| 10 | Constrained AI explanations | [full-product-capability-matrix.md](../product/full-product-capability-matrix.md) | AI-01–07 are recorded as not started. The R5 explanation adapter and source-bound acceptance remain open. |
| 11 | Catalogue, safety reviews and tooling | [capability-review.json](../product/evidence/basic-wash-v1/capability-review.json) | A review artifact exists. Its presence cannot qualify a published capability; the approved sequence requires the exact market/version and separate accountable reviews. |
| 12 | Whole-system beta and Play release | [android-j01-acceptance-handoff-2026-12-05.md](../state/android-j01-acceptance-handoff-2026-12-05.md) | Android acceptance steps are documented. Frozen candidate identity, end-to-end signed-device evidence and all R5 operational/Play gates remain required. |

## Phase 1 acceptance crosswalk

These 25 cases come from [Phase 1 §9](../PHASE_1.md#L185). The previous acceptance-status file and Milestone 8 template are superseded. The [Phase 1 reconciliation](phase-1-reconciliation.md) supplies older mechanism evidence. None of the mapping below promotes a case to accepted on the December candidate.

| Case | Desktop or dated evidence | Evidence still needed |
|---|---|---|
| P1-AC-01 | Account transitions and archived hosted signup smoke | Verified-email and interrupted-profile recovery on the selected signed candidate |
| P1-AC-02 | Username uniqueness and account ownership mechanisms | Concurrent case-equivalent signup and separate history across two real API users |
| P1-AC-03 | Account changes and UUID-scoped records | Candidate flows for email, username and password changes with retained history |
| P1-AC-04 | Recovery transition tests and dated email delivery | Installed cold/warm and invalid-link matrix with actual candidate association |
| P1-AC-05 | Unknowns in Passport, catalogue, activities and services | End-to-end round-trip including exact absence of invented defaults |
| P1-AC-06 | Passport revision and history tests | Current and historical retrieval on the candidate |
| P1-AC-07 | Passport corrections and backdated changes | Exact out-of-order cross-field scenario on the selected backend and app |
| P1-AC-08 | Chemical service records and zoning | Keratin then Nanoplasty with overlapping zones and unknown chemistry/heat retained |
| P1-AC-09 | Stored zone-region/segment fields | Exact front-root and crown-end history on device |
| P1-AC-10 | Versioned catalogue and immutable activity snapshots | Reformulation and archive with original links visible from a completed activity |
| P1-AC-11 | Private manual products and version matching | Owner confirmation, history provenance and an independent user's negative read |
| P1-AC-12 | Scoped catalogue verification fields | Identity-only verification text across the candidate UI and export |
| P1-AC-13 | Server grants, verification scopes and ownership tests | Complete authenticated API authorization evidence with remaining fixture gaps filled |
| P1-AC-14 | Factual activity and heat mechanisms | Manual heat/wash recording without unintended protocol, assessment or due-count effects. Separately approved wash classification can affect treatment counters. |
| P1-AC-15 | Idempotency keys and retry suites | Device response-loss after server commit, plus an intentionally similar second event |
| P1-AC-16 | Concurrency and draft components | Two candidate clients editing the same revision with preserved unsaved input |
| P1-AC-17 | Dated migration and isolation runs | Complete live object/role matrix, including the three missing table fixtures and approved correction path |
| P1-AC-18 | Owner-bound UI/draft suites and isolated Shelf/Tools device work | Selected candidate account switch, offline wording and retained-draft recovery |
| P1-AC-19 | Owner export database and UI tests | Selected candidate access/expiry evidence, foreign denial and realistic large CSV evidence |
| P1-AC-20 | Deletion retry, worker, old-session enforcement and tombstone tests | Hosted-equivalent integrated lifecycle and separate verified restore destination |
| P1-AC-21 | Eligibility and optional-consent mechanisms | Under-18 and declined-analytics walkthrough on the candidate |
| P1-AC-22 | Flexible record schemas and coverage fixtures | Full specified persona/record matrix with no unsupported advice claims |
| P1-AC-23 | Scope authority updated in canonical and README | Rewrite the stale phase exclusion checklist around approved later scope, then test remaining exclusions against shipped interfaces |
| P1-AC-24 | Labels, page states and pagination mechanisms | TalkBack/large text, poor-network timing, contrast and long-history pagination on the selected device matrix |
| P1-AC-25 | Dated 86-migration replay and separate manual restore evidence | Target separation, complete inventory/ACLs, repeatable tombstone reapplication and measured RPO/RTO |
