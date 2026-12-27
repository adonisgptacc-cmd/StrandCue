# Successor ledger: Priority 1 local acceptance, 23 December 2026

Successor to the [22 December Priority 1 ledger](2026-12-22-priority1-successor-ledger.md).
Both it and the [22 December baseline](2026-12-22-canonical-completion-roadmap.md)
are unchanged. Ledger: [2026-12-23-priority1-successor-ledger.csv](2026-12-23-priority1-successor-ledger.csv).
Method is the baseline's: Implemented 1, Partial 0.5, Not started 0, equal weights.
`Previous` is the 22 December Priority 1 status.

A promotion here means the mechanism is evidenced on local, synthetic content.
It is not signed-device acceptance: every J-01 signed case is NOT RUN. Release is HOLD.

## Overall

| | Implemented | Partial | Not started | Weighted |
|---|---:|---:|---:|---:|
| Baseline, 22 December | 31 | 75 | 36 | 68.5/142 = 48.2% |
| Priority 1, 22 December | 37 | 69 | 36 | 71.5/142 = 50.4% |
| Priority 1, 23 December | 39 | 67 | 36 | 72.5/142 = 51.1% |

## Changed requirements

| ID | Previous | New | Why |
|---|---|---|---|
| TD-07 | Partial | Implemented | Completed, skipped, substituted, extra and modified steps can all be recorded (J01-14) |
| TD-09 | Partial | Implemented | A content withdrawal marks an open plan stale, explains it and leaves finished routines unchanged (J01-10) |

Kept Partial with a narrower gap: TD-03, SF-05, UX-01, UX-02, UX-03. New local
evidence, status unchanged: CC-01, ID-04. The CSV carries the remaining gap for each.

## Moved totals

| Group | Before | After |
|---|---:|---:|
| Stage R1 | 69.6% | 73.2% |
| Capability TD | 72.2% | 83.3% |

All other stage and capability totals are as in the 22 December Priority 1 ledger.
