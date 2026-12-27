# Going live with the basic wash: the approvals (26 December 2026)

Nothing here has been run, and this file authorizes nothing. Each step needs its own yes.
It builds on [the 23 December backend rollout](backend-rollout-2026-12-23.md), which predates the published
bundle and three of the migrations below. Its SQL checks, rollback hazards and backup rules still apply.

## Where things stand

- `stage1/basic-wash-review-pack` is on GitHub and the repository is public. The signed content forms in it,
  with both reviewers' names, are publicly readable now.
- `stage1/basic-wash-publish` now includes the account deletion window (pull request 51) and the sign-up
  agreement record (pull request 53), both merged into the review-pack branch on 26 December.
- Pull request 52 (review-pack into `main`) is open and does not include the publication.

## 1. Put the code on GitHub

- **Before:** combine with the current review-pack branch and rerun all checks.
- **Action:** push `stage1/basic-wash-publish` and open a pull request into `stage1/basic-wash-review-pack`.
- **Becomes public:** the published bundle, the two fixes, this file, and Marion Adonis's signed final check.
- **Undo:** the branch can be deleted, but copies may already exist.

## 2. Update the live database

The hosted database was last seen on 25 November at 86 migrations. Expected to be missing, in order:

| Migration | What it does |
|---|---|
| `20261222120000` | A plan run can be started only once |
| `20261222130000` | A saved step still replays after its timestamp ages |
| `20261223090000` | Records an extra product use |
| `20261223100000` | Lets reviewed content be withdrawn |
| `20261223120000` | Data export limits, and deletion access |
| `20261226090000` | Account deletion can be cancelled for 30 days |
| `20261226120000` | Adds the photographed shampoo version |
| `20261227090000` | Records the agreement to the privacy notice and terms at sign-up |

- **Before:** read-only check of what is really applied; stop if the list differs. Make a new backup and
  restore it somewhere separate. The latest archive on record (25 November) is not a usable rollback point.
  The upgrade rehearsal of 23 December covered four of these eight, so repeat it.
- **Action:** `supabase db push --skip-vault --dry-run`, compare, then push.
- **After:** [check database permissions](database-permissions.md). Added 27 December, after the live
  database was found to have lost many of them.
- **Undo:** forward fix only. There are no down migrations.
- **Do together with the website and the new app:** older builds fail at profile setup once
  `20261227090000` is applied, so build the step 3 app first. Deploy the website in the same sitting (a
  separate approval): its privacy pages promise the deletion window, which needs this update, and show the
  dates that sign-up records.
- **Needs from the owner:** the database password, typed into a local prompt, never into chat.

## 3. Build the Android app and try it on a phone

- **Action:** build a test APK from the merged commit and install it on named testers' phones.
- **Check:** sign in, add both bottles, save a hair pattern, check in, get the plan, start and finish it.
- **Limit:** a test-signed APK cannot open the email confirmation link, so use an account confirmed beforehand.
- **Keep old builds away from testers:** they cannot read some newer data.
- **Undo:** install a fixed newer build.

The plan itself will not appear until step 4.

## 4. Update the server function

- **Before:** list what is deployed now; no record of it was found.
- **Action:** deploy `today-guidance` from the same commit as the app.
- **Effect:** any signed-in user with both bottles and a hair pattern can get the basic wash plan.
- **Undo:** redeploy with the bundle marked `withdrawn`, and record a withdrawal
  ([runbook](guidance-content-publication.md)).

## Not covered

The retention worker and Google Play.
