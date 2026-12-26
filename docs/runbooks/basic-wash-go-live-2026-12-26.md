# Going live with the basic wash: four approvals (26 December 2026)

Nothing here has been run, and this file authorizes nothing. Each step needs its own yes.
It builds on [the 23 December backend rollout](backend-rollout-2026-12-23.md), which predates the published
bundle and three of the migrations below. Its SQL checks, rollback hazards and backup rules still apply.

## Where things stand

- `stage1/basic-wash-review-pack` is on GitHub and the repository is public. The signed content forms in it,
  with both reviewers' names, are publicly readable now.
- `stage1/basic-wash-publish` is on one computer only. It does not yet include the account deletion window
  (pull request 51) that has since joined the review-pack branch. A trial merge showed no conflicts.
- Pull request 52 (review-pack into `main`) is open and does not include the publication. Pull request 53
  (sign-up consent) is open and is not part of these steps.

## 1. Put the code on GitHub

- **Before:** merge the current review-pack branch into the publish branch locally and rerun all checks.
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

- **Before:** read-only check of what is really applied; stop if the list differs. Make a new backup and
  restore it somewhere separate. The latest archive on record (25 November) is not a usable rollback point.
  The upgrade rehearsal of 23 December covered four of these seven, so repeat it.
- **Action:** `supabase db push --skip-vault --dry-run`, compare, then push.
- **Undo:** forward fix only. There are no down migrations.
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

The website's privacy and deletion pages (deploy only after step 2), the retention worker, and Google Play.
