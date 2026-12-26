# J-01 local acceptance, 23 December 2026

Local synthetic only: test-only synthetic reviewed content, a disposable local Supabase stack, an
emulator. **Release is HOLD. Every signed-device case is NOT RUN.**

Matrix: [j01-acceptance-results-local-2026-12-23-priority1.csv](../../j01-acceptance-results-local-2026-12-23-priority1.csv).
APK: [apk-identity.txt](apk-identity.txt). Gates: [verification-summary.txt](verification-summary.txt).
Final APK transcript: [final-apk-run.txt](final-apk-run.txt). Contrast: [contrast.txt](contrast.txt).
Proxy log (paths, outcomes, operation ids only): `device-proxy.jsonl`.

## Verdicts

19 PASS, 3 PARTIAL (J01-18, 20, 22), 0 NOT RUN. Eight of the PASS rows (J01-01, 02, 04, 07, 08, 09,
13, 17) are carried from the 22 December run on its APKs and were not rerun.

## Which APK showed what

| APK | Cases |
|---|---|
| app-c6 (final) | J01-05, 06, 11, 12, 16, 18, 19 |
| app-c2 | J01-03, 10, 14, 15 |
| app-c4 | J01-20; J01-21 screen walk |
| app-c5 | J01-21 header fix and controls |

Changes after app-c2: recovery route and refused-link handling, the before-start withdrawal wording,
and header wrapping. None touches the paths those cases exercise, but they were not rerun on app-c6.
The APKs are repackaged debug builds (see apk-identity.txt).

## Defects found on the device and fixed in this change

1. A warm recovery link opened a second Home over the new-password form.
2. An expired recovery link was silently ignored.
3. A recovery redirect fell back to the site URL because the exact allow-list entry does not match
   once `sb_flow_id` is appended (local config only; see the asset links runbook).
4. A withdrawn-content notice before start claimed confirmed steps were kept.
5. At the largest text size the header tagline was cut off.

Independent review (separate agent, static, read-only) found nine items in the first pass and one in
the follow-up (an old refused link cancelled a newer reset request). Fixed, except the limits below.
The last fix has a unit test and the device check at 15:22.

## Open limits

- J01-18: links were delivered by explicit intent; OS link association and a signed build are untested.
- J01-20: the accessibility tree was audited; TalkBack was not listened to and no person gave verdicts.
- J01-22: no human accessibility or plain-language reviewer. Check-in detail lists steps as "Apply".
- J01-10: a withdrawn preview still shows its steps above the notice.
- Shelf items without a manual name read "Unnamed shelf item" in the extra-use picker.
- A `text-too-large` refusal on the extra-use form stays behind Retry, as on other forms.
- Saving the current password as the new one says to request a new link (seen; not changed).
- The withdrawal check runs on load and after saves, not on return to the foreground.

## Before any release

- Apply `20261223090000` and `20261223100000` before shipping an app that uses them.
- Older builds cannot read a routine that has an extra use.
- The hosted Auth redirect allow-list probably needs the wildcard entry. Nothing hosted was changed.
