# Follow-up emulator check, 2026-12-23

Local synthetic only. Release stays HOLD; signed-device acceptance is not run.

- Candidate: `11971994819c8abc2b8d2ffd1f517670289eab99` plus the test-only synthetic content overlay.
- Debug APK SHA-256: `18af5fe2f357acc423d90465becd20cd98724f40473ef140994e49a1f6436a1d`.
- Emulator `j01rec-api34`, disposable local Supabase stack, synthetic account and products.
- Setup: account confirmed and products added and matched through the local API; profile, Passport, check-in, correction and routine done in the app.

| Check | Result |
|---|---|
| Passport saved without the pattern, then the pattern added as a same-day change | My Hair flags the dates as unclear |
| Today asks for a plan | "Dates are unclear", button "Fix your natural hair pattern in History"; no request to add it again (`01`) |
| Button | Opens Journey, History (`02`) |
| Correct the first entry, ask again | Plan is generated |
| Running steps | "Use Kitchen Shelf Shampoo." and "Use Kitchen Shelf Conditioner." (`03`) |
| App force-stopped and reopened mid-routine | Names still shown (`04`) |

Observed, not changed (present at the baseline): starting takes two taps on two buttons
both labelled "Start this plan". The first opens the routine panel; the second starts it.

Not checked here: an item saved without a name, a tool step, and the server-side `today-guidance`
refusal path for an older app build.

## Later the same day: one-tap start

The two-tap start above was changed in `f3712d8568386d53244666e293ad52988323b512` and checked on a
new debug APK (SHA-256 `77d6e203d66b78851e4c886cbff3d516f1eb121b7023d817c9870302bdf3c41b`), on a
reset stack with the same setup.

One tap on the preview's "Start this plan" (`05`): the app read the active routine at
10:09:13.965Z, started at 10:09:14.683Z, and showed the steps (`06`). Executions went from 0 to 1.
The cases where a routine is already running or the check fails were covered by component tests only.
