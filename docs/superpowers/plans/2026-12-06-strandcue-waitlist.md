# StrandCue Alpha Waitlist Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the public website a working alpha waitlist — a native form on the homepage that posts to the site Worker, stores an email address and a consent record in Cloudflare D1, and lands the visitor on a confirmation page — while keeping every public statement about data collection true.

**Architecture:** The assets-only `strandcue-website` Worker gains a `main` script and two bindings (`ASSETS` for the static files, `WAITLIST` for D1). It intercepts exactly three paths (`POST /waitlist`, `GET|HEAD /waitlist`, `GET|HEAD /waitlist/thanks`) and passes everything else to `env.ASSETS.fetch(request)`. The signup rules live in a dependency-injected module so they are testable with a fake database and a fixed clock — no network, no wrangler. The assets and the Worker publish in one deployment, so the form and the endpoint that serves it go live together.

**Tech Stack:** TypeScript on Cloudflare Workers (Wrangler 4.166.0), Cloudflare D1 (SQLite), static HTML5 + CSS, Vitest 5, Node 24.22.3

**Spec:** `docs/superpowers/specs/2026-12-06-strandcue-waitlist-design.md` (approved by the product owner on 6 December 2026)

---

## Global Constraints

Every task below inherits these. They are not optional and are not re-stated per task.

**Runtime.** `package.json` requires `"node": ">=24.0.0 <25.0.0"`. The `node` on `PATH` is v25.1.0 and is rejected. Prefix every command block with:

```powershell
Set-Location 'C:\Users\ABADO\Desktop\StrandCue'
$env:Path = "$env:TEMP\node24\node-v24.22.3-win-x64;$env:Path"
node --version   # must print v24.22.3
```

**One deployment, at the end.** `npm run website:deploy` publishes the Worker **and** the `website/public` assets together. The homepage must not carry a form that the deployed Worker cannot serve, and the live site must not carry a form whose endpoint does not exist. Therefore **no deployment happens before Task 5.** Tasks 1–4 are local implementation and local tests only.

**Protected paths — do not modify:** `AGENTS.md`, `supabase/migrations/**`, `.env*`, CI workflows, Dockerfiles, IaC, `package-lock.json`, `.assistant/**`.

**Repository state — read before you commit:**

- Branch `claude/voice-and-positioning-2026-12-05`, HEAD `f495cb9` ("docs(spec): add the alpha waitlist design").
- Pre-existing modifications **not made by this work**: `.assistant/tooling/instruction-map.md`, `package-lock.json`, `package.json`. Never `git add .` / `git add -A` — always list explicit paths.
- The `package.json` change in this plan touches only the `lint` script line. It **must** be staged as a single hunk so the other writer's metadata block stays unstaged. Task 1 Step 6 gives the exact procedure.
- `website/wrangler.jsonc` is named `.jsonc` but is parsed with `JSON.parse` by `tests/website/site-security.test.ts:29`. It must remain **valid JSON** — no comments, no trailing commas.

**Known pre-existing failures, unrelated to this work — do not chase them:** `npm test` reports 3 failures in the untracked `tests/tooling/verify-android-candidate.test.ts`. They fail identically on the base commit. Use the targeted commands in each task as the gate.

**Data governance — non-negotiable:**

1. **Store nothing beyond what the spec lists.** Email address, an optional fixed-option source, the consent flag, and the consent timestamp. No IP address, no user agent, no device information, no name, no phone number, no free text.
2. **Never fabricate an identifier.** `database_id` comes from the real `wrangler d1 create` output in Task 5. It is never written from memory, from a guess, or from a placeholder that survives into a commit.
3. **No user input is ever reflected in a response body, a log line, or a redirect.** Every Worker-generated page is a fixed string.
4. **A duplicate signup is indistinguishable from a new one.** Same status, same location, same body.

**Copy governance** (from `docs/superpowers/specs/2026-12-05-strandcue-voice-and-positioning-design.md` and `docs/superpowers/specs/2026-10-22-strandcue-vision-website-content-design.md`):

1. **No efficacy claims, no diagnosis, no treatment, no causal claims, no purchase pressure, no shame.**
2. **No unfinished capability presented as available.** The waitlist itself is available once deployed; the app behind it is not, and the copy says so.
3. **Short sentences.** Aim for under 20 words; never over 30.
4. **No clichés** — no "brings it all together", "unlock", "elevate", "journey", "companion".
5. **Never claim "POPIA compliant".** The privacy notice may reference POPIA and the Information Regulator; it may not claim compliance. `tests/website/site-content.test.ts:287` forbids the claim, and the same pattern forbids `guarantee`, `stored only in`, `end-to-end encrypt` and `delete…within <number>`.
6. **Metadata must match the visible page.**

**Security posture — non-negotiable:**

1. The site ships **zero JavaScript**. `script-src 'none'` and `connect-src 'none'` stay.
2. `form-action` moves from `'none'` to `'self'` and **nothing else in the CSP changes.**
3. The Worker's own responses carry the full security-header set, because `_headers` only applies to assets served by the assets server.
4. The external-link allowlist is **not widened**. No new external link is added anywhere.
5. The site's CSS uses the existing tokens only — `var(--paper)`, `var(--ink)`, `var(--sage)`, `var(--plum)`, `var(--accent)`, `var(--quiet)`, `var(--error)`, `var(--line)` — and no new colour, no `@import` and no remote `url()`.

---

## File map

| File | Action | Responsibility |
|---|---|---|
| `website/src/waitlist.ts` | create | Field validation and the insert. No I/O of its own; the database and the clock are injected. |
| `website/src/security-headers.ts` | create | The single source of the security-header set the Worker applies to its own responses. |
| `website/src/waitlist-pages.ts` | create | The confirmation page and the error pages. Fixed strings only. |
| `website/src/index.ts` | create | Worker entry: routing, the request gates, and the response construction. |
| `website/migrations/0001_waitlist_signups.sql` | create | The D1 schema: one row per person, with the consent constraint in the table itself. |
| `website/wrangler.jsonc` | modify | Gains `main`, `assets.binding`, and (Task 5) `d1_databases`. |
| `website/public/_headers` | modify | `form-action 'none'` → `form-action 'self'`. |
| `website/public/index.html` | modify | The waitlist section, the hero link, and the corrected boundary sentence. |
| `website/public/privacy/index.html` | modify | The `#waitlist` section, the nav entry, the new effective date, the corrected website sentence, and the Cloudflare provider paragraph. |
| `website/public/styles.css` | modify | The form, field, consent, honeypot and result-page styles. |
| `scripts/check-website.ts` | modify | The required CSP directive moves to `form-action 'self'`. |
| `tests/website/waitlist.test.ts` | create | Validation and storage tests. |
| `tests/website/waitlist-worker.test.ts` | create | Worker routing, gate, response and header tests. |
| `tests/website/site-security.test.ts` | modify | The Worker boundary, the assets binding, the CSP pin, the form allowance. |
| `tests/website/site-content.test.ts` | modify | The homepage form, the corrected boundary sentences, the per-page effective dates, the waitlist notice. |
| `vitest.config.ts` | modify | Adds the per-file coverage floor for `website/src/**`. |
| `tsconfig.json` | modify | Adds `website/src/**/*.ts` to the typecheck include. |
| `package.json` | modify | Adds `website/src` to the lint script — **one staged hunk only**. |
| `docs/state/project-state.md` | modify | The decision record, in Task 5. |

**Explicitly not touched:** `website/public/sitemap.xml`, `website/public/robots.txt`, `website/public/404.html`, `website/public/terms/index.html`, `website/public/support/index.html`, `website/public/delete-account/index.html`, the JSON-LD in any page, `workers/account-deletion/**`, `apps/mobile/**`, `packages/**`, `AGENTS.md`.

---

### Task 1: The waitlist rules, the schema, and the repository gates

The signup rules are pure logic with no I/O, so they can be tested with a fake database. This task also opens the repository's lint, typecheck and coverage gates to `website/src`, because `AGENTS.md` makes those gates part of the definition of done and the new code has to sit inside them from its first commit.

**Files:**
- Create: `website/src/waitlist.ts`
- Create: `website/migrations/0001_waitlist_signups.sql`
- Create: `tests/website/waitlist.test.ts`
- Modify: `tsconfig.json`
- Modify: `vitest.config.ts`
- Modify: `package.json` (the `lint` script line only)

**Interfaces:**
- Consumes: nothing. This task defines the shared vocabulary.
- Produces, for Task 2:
  - `type SignupFields = { email: string | null; source: string | null; consentEmail: string | null; company: string | null }`
  - `type ValidationResult = { ok: true; email: string; source: WaitlistSource | null } | { ok: false; failure: 'invalid_email' | 'missing_consent' }`
  - `function validateSignup(fields: SignupFields): ValidationResult`
  - `type WaitlistSource = 'instagram' | 'tiktok' | 'facebook' | 'whatsapp' | 'google' | 'friend' | 'other'`
  - `type WaitlistStatement = { bind(...values: unknown[]): { run(): Promise<{ meta: { changes: number } }> } }`
  - `type WaitlistDatabase = { prepare(query: string): WaitlistStatement }`
  - `type SignupRow = { email: string; source: WaitlistSource | null; consentedAt: string; createdAt: string }`
  - `function storeSignup(database: WaitlistDatabase, row: SignupRow): Promise<'stored' | 'duplicate'>`
  - `const INSERT_SIGNUP: string`

- [ ] **Step 1: Write the failing test file**

Create `tests/website/waitlist.test.ts`:

```ts
import { describe, expect, it } from 'vitest';

import {
  INSERT_SIGNUP,
  storeSignup,
  validateSignup,
  type SignupFields,
  type WaitlistDatabase,
} from '../../website/src/waitlist.ts';

function fields(overrides: Partial<SignupFields> = {}): SignupFields {
  return {
    email: 'person@example.com',
    source: null,
    consentEmail: 'yes',
    company: null,
    ...overrides,
  };
}

type Recorded = { readonly query: string; readonly values: readonly unknown[] };

function fakeDatabase(rows: readonly unknown[] = [{ id: 1 }]) {
  const recorded: Recorded[] = [];
  const database: WaitlistDatabase = {
    prepare(query: string) {
      let bound: unknown[] = [];
      return {
        bind(...values: unknown[]) {
          bound = [...values];
          return {
            async run() {
              recorded.push({ query, values: bound });
              return { meta: { changes: rows.length > 0 ? 1 : 0 } };
            },
          };
        },
      };
    },
  };
  return { database, recorded };
}

describe('waitlist signup validation', () => {
  it('accepts a valid signup', () => {
    expect(validateSignup(fields())).toEqual({
      ok: true,
      email: 'person@example.com',
      source: null,
    });
  });

  it('trims and lowercases the email address', () => {
    expect(validateSignup(fields({ email: '  Person@Example.COM  ' }))).toEqual({
      ok: true,
      email: 'person@example.com',
      source: null,
    });
  });

  it.each([
    null,
    '',
    'not-an-address',
    'person@example',
    'person @example.com',
    'person@ example.com',
    'a@b',
    '@example.com',
    'person@.com',
    'person@@example.com',
  ])('rejects an invalid email address: %s', email => {
    expect(validateSignup(fields({ email }))).toEqual({ ok: false, failure: 'invalid_email' });
  });

  it('accepts an email address of exactly 254 characters and rejects 255', () => {
    const local = 'a'.repeat(254 - '@example.com'.length);
    const atLimit = `${local}@example.com`;
    expect(atLimit).toHaveLength(254);
    expect(validateSignup(fields({ email: atLimit }))).toEqual({
      ok: true,
      email: atLimit,
      source: null,
    });
    const overLimit = `a${atLimit}`;
    expect(overLimit).toHaveLength(255);
    expect(validateSignup(fields({ email: overLimit }))).toEqual({ ok: false, failure: 'invalid_email' });
  });

  it('rejects an email address longer than 254 characters', () => {
    const email = `${'a'.repeat(250)}@example.com`;
    expect(email.length).toBeGreaterThan(254);
    expect(validateSignup(fields({ email }))).toEqual({ ok: false, failure: 'invalid_email' });
  });

  it.each([null, '', 'no', 'YES', 'true', '1'])(
    'rejects a consent value that is not exactly "yes": %s',
    consentEmail => {
      expect(validateSignup(fields({ consentEmail }))).toEqual({ ok: false, failure: 'missing_consent' });
    },
  );

  it('keeps an allowed source value', () => {
    expect(validateSignup(fields({ source: 'instagram' }))).toEqual({
      ok: true,
      email: 'person@example.com',
      source: 'instagram',
    });
  });

  it.each([null, '', 'other-site', 'Instagram', 'instagram2'])(
    'stores an unknown source as absent: %s',
    source => {
      expect(validateSignup(fields({ source }))).toEqual({
        ok: true,
        email: 'person@example.com',
        source: null,
      });
    },
  );

  it('normalises a padded source value to the known option', () => {
    expect(validateSignup(fields({ source: 'instagram ' }))).toEqual({
      ok: true,
      email: 'person@example.com',
      source: 'instagram',
    });
  });
});

describe('waitlist signup storage', () => {
  it('inserts the row with the consent flag fixed to one', async () => {
    const { database, recorded } = fakeDatabase();
    const outcome = await storeSignup(database, {
      email: 'person@example.com',
      source: 'instagram',
      consentedAt: '2026-12-06T10:00:00.000Z',
      createdAt: '2026-12-06T10:00:00.000Z',
    });
    expect(outcome).toBe('stored');
    expect(recorded).toHaveLength(1);
    expect(recorded[0]?.query).toBe(INSERT_SIGNUP);
    expect(recorded[0]?.query).toContain('VALUES (?, ?, 1, ?, ?)');
    expect(recorded[0]?.query).toContain('ON CONFLICT(email) DO NOTHING');
    expect(recorded[0]?.values).toEqual([
      'person@example.com',
      'instagram',
      '2026-12-06T10:00:00.000Z',
      '2026-12-06T10:00:00.000Z',
    ]);
  });

  it('reports a duplicate when the insert changes nothing', async () => {
    const { database, recorded } = fakeDatabase([]);
    const outcome = await storeSignup(database, {
      email: 'person@example.com',
      source: null,
      consentedAt: '2026-12-06T10:00:00.000Z',
      createdAt: '2026-12-06T10:00:00.000Z',
    });
    expect(outcome).toBe('duplicate');
    expect(recorded).toHaveLength(1);
  });

  it('lets a storage failure propagate instead of reporting a duplicate', async () => {
    const failing: WaitlistDatabase = {
      prepare() {
        return {
          bind() {
            return { run: async () => { throw new Error('D1 unavailable'); } };
          },
        };
      },
    };
    await expect(storeSignup(failing, {
      email: 'person@example.com',
      source: null,
      consentedAt: '2026-12-06T10:00:00.000Z',
      createdAt: '2026-12-06T10:00:00.000Z',
    })).rejects.toThrow('D1 unavailable');
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

```powershell
npm run test:website -- tests/website/waitlist.test.ts
```

Expected: FAIL — the module `website/src/waitlist.ts` cannot be resolved.

- [ ] **Step 3: Write the implementation**

Create `website/src/waitlist.ts`:

```ts
/**
 * Waitlist signup rules.
 *
 * This module performs no I/O of its own: the database and the timestamps are
 * supplied by the caller, so every rule here is testable without a network,
 * a file or a database.
 */

/** The closed set of channels a signup may name. */
export const WAITLIST_SOURCES = [
  'instagram',
  'tiktok',
  'facebook',
  'whatsapp',
  'google',
  'friend',
  'other',
] as const;

export type WaitlistSource = (typeof WAITLIST_SOURCES)[number];

export type SignupFields = {
  readonly email: string | null;
  readonly source: string | null;
  readonly consentEmail: string | null;
  readonly company: string | null;
};

export type ValidationFailure = 'invalid_email' | 'missing_consent';

export type ValidationResult =
  | { readonly ok: true; readonly email: string; readonly source: WaitlistSource | null }
  | { readonly ok: false; readonly failure: ValidationFailure };

/**
 * A non-empty local part, one `@`, a domain of at least two dot-separated
 * labels, and no whitespace anywhere. Narrower than RFC 5322 on purpose: an
 * exotic but legal address is not worth storing, and nothing that matters to
 * an operator reading a list can be accepted here.
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

const MAX_EMAIL_LENGTH = 254;

const CONSENT_VALUE = 'yes';

export function validateSignup(fields: SignupFields): ValidationResult {
  const email = (fields.email ?? '').trim().toLowerCase();
  if (email.length === 0 || email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    return { ok: false, failure: 'invalid_email' };
  }
  if ((fields.consentEmail ?? '') !== CONSENT_VALUE) {
    return { ok: false, failure: 'missing_consent' };
  }
  const source = (fields.source ?? '').trim();
  const known = (WAITLIST_SOURCES as readonly string[]).includes(source);
  return { ok: true, email, source: known ? (source as WaitlistSource) : null };
}

export type WaitlistStatement = {
  bind(...values: unknown[]): { run(): Promise<{ meta: { changes: number } }> };
};

export type WaitlistDatabase = {
  prepare(query: string): WaitlistStatement;
};

export type SignupRow = {
  readonly email: string;
  readonly source: WaitlistSource | null;
  readonly consentedAt: string;
  readonly createdAt: string;
};

/**
 * The consent flag is a literal `1`, never a bound parameter, and the table
 * carries a CHECK constraint on it. A row without a recorded consent is
 * therefore unrepresentable rather than merely forbidden by convention.
 *
 * `ON CONFLICT(email) DO NOTHING` makes a repeat signup a no-op that changes
 * nothing, so `meta.changes` tells the caller "already on the list" from
 * "added" without matching on a provider error message.
 */
export const INSERT_SIGNUP = `
  INSERT INTO waitlist_signups (email, source, consent_email, consented_at, created_at)
  VALUES (?, ?, 1, ?, ?)
  ON CONFLICT(email) DO NOTHING
`;

export async function storeSignup(
  database: WaitlistDatabase,
  row: SignupRow,
): Promise<'stored' | 'duplicate'> {
  const result = await database
    .prepare(INSERT_SIGNUP)
    .bind(row.email, row.source, row.consentedAt, row.createdAt)
    .run();
  return result.meta.changes > 0 ? 'stored' : 'duplicate';
}
```

- [ ] **Step 4: Write the migration**

Create `website/migrations/0001_waitlist_signups.sql`:

```sql
-- StrandCue alpha waitlist.
--
-- One row per person who asked to be contacted when StrandCue is ready to
-- test. Nothing about the person is stored beyond the address they gave.
--
-- consent_email is fixed to 1 by a CHECK constraint, so the table cannot hold
-- a row without a recorded consent. The UNIQUE constraint on the address
-- makes a repeat signup a no-op.

CREATE TABLE IF NOT EXISTS waitlist_signups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  source TEXT,
  consent_email INTEGER NOT NULL CHECK (consent_email = 1),
  consented_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS waitlist_signups_consented_at_idx
  ON waitlist_signups (consented_at);
```

- [ ] **Step 5: Run the test to verify it passes**

```powershell
npm run test:website -- tests/website/waitlist.test.ts
```

Expected: the file passes, with no failures. `npm run test:website` exits 0.

- [ ] **Step 6: Open the repository gates to `website/src`**

**6a. `tsconfig.json`** — change the `include` array to:

```json
"include": ["packages/**/*.ts", "tests/**/*.ts", "tests/**/*.tsx", "scripts/**/*.ts", "website/src/**/*.ts", "apps/mobile/assets.d.ts", "vitest.config.ts"]
```

**6b. `vitest.config.ts`** — add `'website/src/**/*.ts'` to the end of the `criticalModules` array (after `'scripts/owner-isolation-live.ts',`), and add `'website/src/**/*.ts'` to the `coverage.include` array (after `'scripts/catalogue-compiler.ts',`). The `criticalModules` entry also creates the per-file coverage threshold, because `criticalModules` is spread into `thresholds` with `perFile: true`.

**6c. `package.json`** — add `website/src` to the lint script. The **working tree** file must end up carrying both this change and the other writer's metadata block; only this change may be **staged**.

First, edit the working tree `package.json` so the lint line reads:

```
    "lint": "eslint apps/mobile packages/domain packages/engine scripts tests vitest.config.ts eslint.config.mjs website/src --max-warnings=0",
```

Then stage **only** that line. The working tree's `package.json` differs from `HEAD` in two separate hunks — the lint line near the top, and the other writer's metadata block near the bottom — so a patch that carries only the lint hunk applies cleanly to the index:

```powershell
$patchPath = Join-Path $env:TEMP 'strandcue-package-json-lint.patch'
@'
diff --git a/package.json b/package.json
--- a/package.json
+++ b/package.json
@@ -15,9 +15,9 @@
     "check:android-local": "node scripts/android-local-preflight.ts",
     "verify:android-artifact": "node scripts/verify-android-artifact.ts",
     "verify:supabase-owner-isolation": "node scripts/supabase-owner-isolation.ts",
     "verify:supabase-owner-isolation:live": "node scripts/owner-isolation-live.ts",
-    "lint": "eslint apps/mobile packages/domain packages/engine scripts tests vitest.config.ts eslint.config.mjs --max-warnings=0",
+    "lint": "eslint apps/mobile packages/domain packages/engine scripts tests vitest.config.ts eslint.config.mjs website/src --max-warnings=0",
     "preverify": "npm run check:runtime",
     "test": "vitest run",
     "test:website": "vitest run tests/website",
     "website:dev": "wrangler dev --config website/wrangler.jsonc",
'@ | Set-Content -Path $patchPath -Encoding utf8
git apply --cached $patchPath
```

Verify that only the lint line is staged and the other writer's block is still unstaged:

```powershell
git diff --cached -- package.json
git diff -- package.json
```

Expected: the first command shows **only** the `lint` line change. The second shows **only** the metadata block (`description`, `main`, `directories`, `repository`, `keywords`, `author`, `license`, `bugs`, `homepage`).

- [ ] **Step 7: Run the gates**

```powershell
npm run lint
npm run typecheck
npm run test:website
```

Expected: `npm run lint` exits 0 with zero warnings. `npm run test:website` exits 0. `npm run typecheck` **cannot exit 0 on this working tree**: the other writer's untracked `scripts/verify-android-candidate.ts` and `tests/tooling/verify-android-candidate.test.ts` carry 9 pre-existing `tsc` errors. What must hold is that no error names a file this plan creates or modifies — check the error list against the plan's file list, not the exit code.

- [ ] **Step 8: Check the coverage floor**

```powershell
npm run test:coverage
```

Expected: `website/src/waitlist.ts` meets the per-file floor of 80% on lines, statements, functions and branches. The command itself **cannot exit 0 on this working tree**: the other writer's untracked `tests/tooling/verify-android-candidate.test.ts` carries 3 pre-existing failures, and vitest's `coverage.reportOnFailure` defaults to false, so a failing run suppresses the coverage table entirely. Read the table with `npm run test:coverage -- --coverage.reportOnFailure=true` and check `website/src/waitlist.ts` against the floor there. If it does not meet the floor, add the missing cases to `tests/website/waitlist.test.ts` — do not lower the floor.

> `npm run test:coverage` runs the whole suite and takes roughly seven minutes on this machine. Run it in the background rather than blocking on it.

- [ ] **Step 9: Commit**

```powershell
git add -- website/src/waitlist.ts website/migrations/0001_waitlist_signups.sql tests/website/waitlist.test.ts tsconfig.json vitest.config.ts
git commit -m "feat(website): add the waitlist signup rules and schema" -m "Validation and storage for the alpha waitlist, kept free of I/O so the rules are testable without a database. The schema carries UNIQUE on the address and a CHECK constraint that makes a row without a recorded consent unrepresentable." -m "Also opens the lint, typecheck and per-file coverage gates to website/src."
```

Expected: one commit. `package.json` is **not** in that list — it was staged in Step 6c and is included by `git commit` only if it is still staged. **Check `git status` first:** if `package.json` still shows as staged, add it to this commit; if it does not, stage it in Task 2 Step 10 instead. Never `git add package.json` blindly, because that would stage the other writer's metadata block too.

---

### Task 2: The Worker — routing, gates, pages and security headers

The Worker is the whole request path. It rejects anything that is not a well-formed signup from this origin, stores nothing on a rejected request, and never reflects submitted input back to the browser.

**Files:**
- Create: `website/src/security-headers.ts`
- Create: `website/src/waitlist-pages.ts`
- Create: `website/src/index.ts`
- Create: `tests/website/waitlist-worker.test.ts`
- Modify: `website/wrangler.jsonc`
- Modify: `website/public/_headers`
- Modify: `scripts/check-website.ts`
- Modify: `tests/website/site-security.test.ts`

**Interfaces:**
- Consumes: `validateSignup`, `storeSignup`, `SignupFields`, `WaitlistDatabase` from `website/src/waitlist.ts` (Task 1).
- Produces:
  - `type WorkerEnv = { ASSETS: { fetch(request: Request): Promise<Response> }; WAITLIST: WaitlistDatabase }`
  - `type WaitlistDependencies = { now: () => number; log: (message: string) => void }`
  - `function handleRequest(request: Request, env: WorkerEnv, dependencies?: WaitlistDependencies): Promise<Response>`
  - `const defaultDependencies: WaitlistDependencies`
  - `const CONTENT_SECURITY_POLICY: string` and `function securityHeaders(extra?): Headers` from `website/src/security-headers.ts`
  - `type WaitlistPage` and `function renderWaitlistPage(page: WaitlistPage): Response`, `function redirectTo(location: string): Response` from `website/src/waitlist-pages.ts`

- [ ] **Step 1: Write the failing test file**

Create `tests/website/waitlist-worker.test.ts`:

```ts
import { readFileSync } from 'node:fs';

import { describe, expect, it, vi } from 'vitest';

import worker, { handleRequest, type WorkerEnv } from '../../website/src/index.ts';
import { CONTENT_SECURITY_POLICY } from '../../website/src/security-headers.ts';
import type { WaitlistDatabase } from '../../website/src/waitlist.ts';

const ORIGIN = 'https://strandcue.co.za';

function assetsStub(status = 200) {
  const fetch = vi.fn(async () => new Response('asset', {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  }));
  return { fetch };
}

function databaseStub(rows: readonly unknown[] = [{ id: 1 }]) {
  const calls: { query: string; values: unknown[] }[] = [];
  const database: WaitlistDatabase = {
    prepare(query: string) {
      let bound: unknown[] = [];
      return {
        bind(...values: unknown[]) {
          bound = [...values];
          return {
            async run() {
              calls.push({ query, values: bound });
              return { meta: { changes: rows.length > 0 ? 1 : 0 } };
            },
          };
        },
      };
    },
  };
  return { database, calls };
}

function environment(overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return { ASSETS: assetsStub(), WAITLIST: databaseStub().database, ...overrides };
}

function dependencies() {
  return { now: () => Date.parse('2026-12-06T10:00:00.000Z'), log: vi.fn() };
}

function postRequest(body: string, options: {
  origin?: string | null;
  contentType?: string;
  contentLength?: string;
  secFetchSite?: string;
  secFetchMode?: string;
} = {}) {
  const headers = new Headers();
  const origin = options.origin === undefined ? ORIGIN : options.origin;
  if (origin !== null) headers.set('Origin', origin);
  headers.set('Content-Type', options.contentType ?? 'application/x-www-form-urlencoded');
  if (options.contentLength) headers.set('Content-Length', options.contentLength);
  if (options.secFetchSite) headers.set('Sec-Fetch-Site', options.secFetchSite);
  if (options.secFetchMode) headers.set('Sec-Fetch-Mode', options.secFetchMode);
  return new Request('https://strandcue.co.za/waitlist', { method: 'POST', headers, body });
}

const VALID_BODY = 'email=person%40example.com&source=instagram&consent_email=yes&company=';

describe('website Worker routing', () => {
  it('passes every other path to the assets binding', async () => {
    const env = environment();
    const response = await handleRequest(new Request('https://strandcue.co.za/privacy'), env);
    expect(env.ASSETS.fetch).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
  });

  it('sends a visit to the waitlist path back to the form', async () => {
    const response = await handleRequest(new Request('https://strandcue.co.za/waitlist'), environment());
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/#waitlist');
    const trailing = await handleRequest(new Request('https://strandcue.co.za/waitlist/'), environment());
    expect(trailing.status).toBe(303);
    expect(trailing.headers.get('location')).toBe('/#waitlist');
  });

  it('exposes a default export that serves the site', async () => {
    const env = environment();
    const response = await worker.fetch(new Request('https://strandcue.co.za/'), env);
    expect(response.status).toBe(200);
    expect(env.ASSETS.fetch).toHaveBeenCalledTimes(1);
  });

  it('rejects a method it does not serve', async () => {
    const response = await handleRequest(
      new Request('https://strandcue.co.za/waitlist', { method: 'PUT' }),
      environment(),
    );
    expect(response.status).toBe(405);
  });

  it('serves the confirmation page and refuses a post to it', async () => {
    const thanks = await handleRequest(new Request('https://strandcue.co.za/waitlist/thanks'), environment());
    expect(thanks.status).toBe(200);
    expect(thanks.headers.get('x-robots-tag')).toBe('noindex');
    expect(await thanks.text()).toContain('You are on the waitlist.');
    const refused = await handleRequest(
      new Request('https://strandcue.co.za/waitlist/thanks', { method: 'POST' }),
      environment(),
    );
    expect(refused.status).toBe(405);
  });
});

describe('website Worker signup gates', () => {
  it('refuses a request from another origin and stores nothing', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest(VALID_BODY, { origin: 'https://evil.test' }),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('refuses a request with no origin and stores nothing', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest(VALID_BODY, { origin: null }),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('refuses a content type it does not accept', async () => {
    const response = await handleRequest(
      postRequest(VALID_BODY, { contentType: 'application/json' }),
      environment(),
    );
    expect(response.status).toBe(415);
  });

  it('refuses an oversized body', async () => {
    const declared = await handleRequest(
      postRequest(VALID_BODY, { contentLength: '9000' }),
      environment(),
    );
    expect(declared.status).toBe(413);
    const actual = await handleRequest(postRequest(`email=${'a'.repeat(5000)}`), environment());
    expect(actual.status).toBe(413);
  });

  it('stores a valid signup and sends the visitor to the confirmation page', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(postRequest(VALID_BODY), environment({ WAITLIST: database }));
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/waitlist/thanks');
    expect(calls).toHaveLength(1);
    expect(calls[0]?.values[0]).toBe('person@example.com');
    expect(calls[0]?.values[1]).toBe('instagram');
  });

  it('gives a duplicate signup the same answer as a new one and stores no second row', async () => {
    const { database, calls } = databaseStub([]);
    const response = await handleRequest(postRequest(VALID_BODY), environment({ WAITLIST: database }));
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/waitlist/thanks');
    expect(calls).toHaveLength(1);
  });

  it('stores nothing when the honeypot is filled and still answers as a success', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest('email=person%40example.com&consent_email=yes&company=acme'),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/waitlist/thanks');
    expect(calls).toHaveLength(0);
  });

  it('refuses an invalid email address and stores nothing', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest('email=not-an-address&consent_email=yes'),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('refuses a signup without consent and stores nothing', async () => {
    const { database, calls } = databaseStub();
    const response = await handleRequest(
      postRequest('email=person%40example.com'),
      environment({ WAITLIST: database }),
    );
    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('answers a storage failure with a plain error and no internal detail', async () => {
    const failing: WaitlistDatabase = {
      prepare() {
        return {
          bind() {
            return { run: async () => { throw new Error('D1 secret internal detail'); } };
          },
        };
      },
    };
    const deps = dependencies();
    const response = await handleRequest(
      postRequest(VALID_BODY),
      environment({ WAITLIST: failing }),
      deps,
    );
    expect(response.status).toBe(500);
    const body = await response.text();
    expect(body).not.toContain('D1 secret internal detail');
    expect(deps.log).toHaveBeenCalledTimes(1);
  });
});

describe('website Worker responses', () => {
  const pages = [
    { request: () => new Request('https://strandcue.co.za/waitlist/thanks'), status: 200 },
    { request: () => postRequest('email=bad'), status: 400 },
    { request: () => postRequest(VALID_BODY, { origin: 'https://evil.test' }), status: 403 },
    { request: () => postRequest(VALID_BODY, { contentType: 'application/json' }), status: 415 },
    { request: () => new Request('https://strandcue.co.za/waitlist', { method: 'PUT' }), status: 405 },
    { request: () => postRequest(VALID_BODY), status: 303 },
  ];

  it('carries the full security-header set on every response it builds', async () => {
    for (const page of pages) {
      const response = await handleRequest(page.request(), environment());
      expect(response.status).toBe(page.status);
      expect(response.headers.get('content-security-policy')).toBe(CONTENT_SECURITY_POLICY);
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      expect(response.headers.get('referrer-policy')).toBe('same-origin');
      expect(response.headers.get('permissions-policy')).toBe('camera=(), microphone=(), geolocation=(), payment=()');
      expect(response.headers.get('x-frame-options')).toBe('DENY');
      expect(response.headers.get('strict-transport-security')).toBe('max-age=86400');
    }
  });

  it('never reflects submitted input back to the browser', async () => {
    // A rejected signup renders a page, so the assertion has real content to
    // inspect. A successful signup answers with a redirect and no body at all,
    // which is asserted separately below.
    const injected = '<script>alert(1)</script>';
    const rejected = await handleRequest(
      postRequest(`email=${encodeURIComponent(injected)}&source=${encodeURIComponent(injected)}&consent_email=yes`),
      environment(),
    );
    expect(rejected.status).toBe(400);
    const body = await rejected.text();
    expect(body.length).toBeGreaterThan(0);
    expect(body).not.toContain(injected);
    expect(body).not.toContain('<script');
    expect(body).not.toContain('alert');
    const accepted = await handleRequest(postRequest(VALID_BODY), environment());
    expect(accepted.status).toBe(303);
    expect(await accepted.text()).toBe('');
  });

  it('links only to what the site is allowed to link to', async () => {
    for (const page of pages) {
      const response = await handleRequest(page.request(), environment());
      const body = await response.text();
      const urls = [...body.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(match => match[1]);
      expect(urls.every(url => /^(?:\/(?!\/)|#|mailto:support@strandcue\.co\.za(?:\?|$))/.test(url))).toBe(true);
    }
  });

  it('uses the same content security policy as the static site', () => {
    const headers = readFileSync('website/public/_headers', 'utf8');
    expect(headers).toContain(CONTENT_SECURITY_POLICY);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

```powershell
npm run test:website -- tests/website/waitlist-worker.test.ts
```

Expected: FAIL — `website/src/index.ts` and `website/src/security-headers.ts` cannot be resolved.

- [ ] **Step 3: Write the security-header module**

Create `website/src/security-headers.ts`:

```ts
/**
 * The security-header set the Worker applies to the responses it builds.
 *
 * `website/public/_headers` is applied by the assets server, so a response
 * the Worker creates itself never passes through it. This module is the
 * single source for those responses, and a test asserts the policy below is
 * byte-identical to the one in `_headers`, so the two cannot drift apart.
 */
export const CONTENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'none'; style-src 'self'; img-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";

export const SECURITY_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  'content-security-policy': CONTENT_SECURITY_POLICY,
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'x-frame-options': 'DENY',
  'strict-transport-security': 'max-age=86400',
});

export function securityHeaders(extra?: Readonly<Record<string, string>>): Headers {
  const headers = new Headers(SECURITY_HEADERS);
  for (const [name, value] of Object.entries(extra ?? {})) {
    headers.set(name, value);
  }
  return headers;
}
```

- [ ] **Step 4: Write the page module**

Create `website/src/waitlist-pages.ts`:

```ts
import { securityHeaders } from './security-headers.ts';

export type WaitlistPage =
  | 'thanks'
  | 'invalid_email'
  | 'missing_consent'
  | 'forbidden'
  | 'method'
  | 'content_type'
  | 'too_large'
  | 'server_error';

/**
 * The methods a waitlist resource serves. A refusal has to name them, as
 * RFC 9110 §15.5.6 requires. They are fixed strings chosen per resource —
 * never taken from the request — so the type is a closed set of the two
 * answers this site gives.
 */
export type AllowedMethods = 'GET, HEAD, POST' | 'GET, HEAD';

export const ALLOWED_METHODS: Readonly<Record<string, AllowedMethods>> = {
  '/waitlist': 'GET, HEAD, POST',
  '/waitlist/thanks': 'GET, HEAD',
};

type PageContent = {
  readonly status: number;
  readonly eyebrow: string;
  readonly title: string;
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly action: string;
  readonly actionLabel: string;
};

/**
 * Every paragraph here is a fixed string. No submitted value is ever placed
 * in a response, so there is no injection surface and no personal
 * information in a response body, a cache or a log line.
 */
const PAGES: Readonly<Record<WaitlistPage, PageContent>> = {
  thanks: {
    status: 200,
    eyebrow: 'Waitlist',
    title: 'You are on the waitlist',
    heading: 'You are on the waitlist.',
    paragraphs: [
      'We will email you when StrandCue is ready to test.',
      'You can ask us to delete your address at any time — email <a href="mailto:support@strandcue.co.za">support@strandcue.co.za</a>.',
    ],
    action: '/',
    actionLabel: 'Back to the home page',
  },
  invalid_email: {
    status: 400,
    eyebrow: 'Waitlist',
    title: 'Check your email address',
    heading: 'That email address does not look right.',
    paragraphs: ['Check it and try again.'],
    action: '/#waitlist',
    actionLabel: 'Try again',
  },
  missing_consent: {
    status: 400,
    eyebrow: 'Waitlist',
    title: 'Confirm your consent',
    heading: 'Please tick the box to confirm you want us to email you.',
    paragraphs: [],
    action: '/#waitlist',
    actionLabel: 'Try again',
  },
  forbidden: {
    status: 403,
    eyebrow: 'StrandCue',
    title: 'Request not accepted',
    heading: 'This request was not accepted.',
    paragraphs: [],
    action: '/',
    actionLabel: 'Back to the home page',
  },
  method: {
    status: 405,
    eyebrow: 'StrandCue',
    title: 'Request not supported',
    heading: 'That request is not supported here.',
    paragraphs: [],
    action: '/',
    actionLabel: 'Back to the home page',
  },
  content_type: {
    status: 415,
    eyebrow: 'StrandCue',
    title: 'Request not supported',
    heading: 'That request is not supported here.',
    paragraphs: [],
    action: '/',
    actionLabel: 'Back to the home page',
  },
  too_large: {
    status: 413,
    eyebrow: 'StrandCue',
    title: 'Request too large',
    heading: 'That request was too large.',
    paragraphs: [],
    action: '/',
    actionLabel: 'Back to the home page',
  },
  server_error: {
    status: 500,
    eyebrow: 'StrandCue',
    title: 'Signup not saved',
    heading: 'We could not save your signup.',
    paragraphs: ['Please try again later.'],
    action: '/#waitlist',
    actionLabel: 'Try again',
  },
};

function renderHtml(content: PageContent): string {
  const paragraphs = content.paragraphs.map(line => `      <p>${line}</p>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${content.title} | StrandCue</title>
  <meta name="robots" content="noindex">
  <link rel="stylesheet" href="/styles.css">
</head>
<body>
  <a class="skip-link" href="#main-content">Skip to content</a>
  <header class="site-header">
    <a class="brand-lockup" href="/" aria-label="StrandCue — Your hair record — home"><img class="brand-mark" src="/brand/strandcue-mark.png" alt="" width="44" height="44" aria-hidden="true"><span class="wordmark">strandcue<span aria-hidden="true">•</span></span><span class="brand-caption">Your hair record</span></a>
    <nav class="site-nav" aria-label="Main navigation"><a href="/">Home</a><a href="/privacy">Privacy</a><a href="/delete-account">Delete account</a><a href="/support">Support</a><a href="/terms">Terms</a></nav>
  </header>
  <main id="main-content" class="content-shell" tabindex="-1">
    <div class="result-page">
      <p class="eyebrow">${content.eyebrow}</p>
      <h1>${content.heading}</h1>
${paragraphs}
      <div class="actions"><a class="text-link" href="${content.action}">${content.actionLabel}</a></div>
    </div>
  </main>
  <footer class="site-footer">
    <div class="footer-top">
      <a class="brand-lockup" href="/" aria-label="StrandCue — Your hair record — home"><img class="brand-mark" src="/brand/strandcue-mark.png" alt="" width="44" height="44" aria-hidden="true"><span class="wordmark">strandcue<span aria-hidden="true">•</span></span><span class="brand-caption">Your hair record</span></a>
      <nav class="site-nav" aria-label="Footer navigation"><a href="/">Home</a><a href="/privacy">Privacy</a><a href="/delete-account">Delete account</a><a href="/support">Support</a><a href="/terms">Terms</a></nav>
    </div>
    <div class="footer-details"><p>Operated by Common Sense Inc.</p><a href="mailto:support@strandcue.co.za">support@strandcue.co.za</a></div>
  </footer>
</body>
</html>
`;
}

export function renderWaitlistPage(page: WaitlistPage, allowedMethods?: AllowedMethods): Response {
  const content = PAGES[page];
  const extra: Record<string, string> = {
    'content-type': 'text/html; charset=utf-8',
    'x-robots-tag': 'noindex',
  };
  if (allowedMethods !== undefined) {
    extra.allow = allowedMethods;
  }
  return new Response(renderHtml(content), {
    status: content.status,
    headers: securityHeaders(extra),
  });
}

export function redirectTo(location: string): Response {
  return new Response(null, {
    status: 303,
    headers: securityHeaders({ location }),
  });
}
```

- [ ] **Step 5: Write the Worker entry**

Create `website/src/index.ts`:

```ts
import {
  storeSignup,
  validateSignup,
  type SignupFields,
  type WaitlistDatabase,
} from './waitlist.ts';
import { redirectTo, renderWaitlistPage, ALLOWED_METHODS } from './waitlist-pages.ts';

export type WorkerEnv = {
  readonly ASSETS: { fetch(request: Request): Promise<Response> };
  readonly WAITLIST: WaitlistDatabase;
};

export type WaitlistDependencies = {
  readonly now: () => number;
  readonly log: (message: string) => void;
};

export const defaultDependencies: WaitlistDependencies = {
  now: () => Date.now(),
  log: message => console.log(message),
};

/**
 * The only origins a signup may come from.
 *
 * A browser sends an `Origin` header on a form POST, but under a referrer
 * policy of `no-referrer` it cannot serialise the origin and sends the
 * literal string `null` instead. An absent `Origin` header is therefore not
 * something a browser produces on a POST, and a request without one is
 * refused; a `null` origin is a separate case, handled below.
 */
const PRODUCTION_ORIGINS: ReadonlySet<string> = new Set(['https://strandcue.co.za']);

/**
 * The origin a browser sends when it cannot serialise the real one: the
 * literal string `null`, which is not the same thing as an absent header.
 */
const NULL_ORIGIN = 'null';

/**
 * The origins a local development server may post from. They are accepted
 * only when the request itself was served from a localhost address, so a page
 * running on a local port can never write a row on the live site for an
 * address whose owner never consented.
 */
const LOCAL_ORIGINS: ReadonlySet<string> = new Set([
  'http://localhost:8787',
  'http://127.0.0.1:8787',
]);

const LOCAL_HOSTNAMES: ReadonlySet<string> = new Set(['localhost', '127.0.0.1']);

function isAllowedOrigin(origin: string, requestUrl: URL): boolean {
  if (PRODUCTION_ORIGINS.has(origin)) {
    return true;
  }
  return LOCAL_ORIGINS.has(origin) && LOCAL_HOSTNAMES.has(requestUrl.hostname);
}

/**
 * Whether the browser's own fetch metadata proves that a request carrying
 * `Origin: null` was initiated by this site's own page.
 *
 * `Sec-Fetch-Site` and `Sec-Fetch-Mode` are forbidden header names: no
 * script, form, iframe or redirect running in a browser can set them, and
 * the browser derives `Sec-Fetch-Site` from the real relationship between the
 * initiator's URL and the request URL. A request initiated by any other site
 * — including one from a sandboxed iframe on another site — therefore always
 * carries `cross-site` or `same-site`, never `same-origin`. Only a
 * navigation initiated by this site's own page produces `same-origin` and
 * `navigate` together.
 *
 * This is a CSRF control, not an authentication control: it exists to stop a
 * malicious page in a visitor's browser, which is the threat the origin gate
 * exists for. A non-browser client could forge both headers, but such a
 * client could equally send `Origin: https://strandcue.co.za`, which the
 * gate has always accepted, so this is not a new exposure.
 */
function isSameOriginNavigation(request: Request): boolean {
  return request.headers.get('Sec-Fetch-Site') === 'same-origin'
    && request.headers.get('Sec-Fetch-Mode') === 'navigate';
}

/**
 * The origin gate. An allowed origin is accepted outright. A request with no
 * `Origin` header is refused: a browser always sends one on a POST. An
 * origin that is present but wrong is refused and is never rescued by the
 * fetch metadata. Only the literal `null` origin — the value a browser sends
 * when it cannot serialise the real one — may be admitted, and only when the
 * browser itself states that the request was a same-origin navigation.
 */
function isAcceptedOrigin(request: Request, requestUrl: URL): boolean {
  const origin = request.headers.get('Origin');
  if (origin === null) {
    return false;
  }
  if (isAllowedOrigin(origin, requestUrl)) {
    return true;
  }
  return origin === NULL_ORIGIN && isSameOriginNavigation(request);
}

const MAX_BODY_LENGTH = 4096;

function normalisePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

function parseFields(body: string): SignupFields {
  const params = new URLSearchParams(body);
  return {
    email: params.get('email'),
    source: params.get('source'),
    consentEmail: params.get('consent_email'),
    company: params.get('company'),
  };
}

async function handleSignup(
  request: Request,
  env: WorkerEnv,
  dependencies: WaitlistDependencies,
  requestUrl: URL,
): Promise<Response> {
  if (!isAcceptedOrigin(request, requestUrl)) {
    return renderWaitlistPage('forbidden');
  }
  const contentType = request.headers.get('Content-Type') ?? '';
  if (!contentType.toLowerCase().startsWith('application/x-www-form-urlencoded')) {
    return renderWaitlistPage('content_type');
  }
  const declaredLength = Number(request.headers.get('Content-Length') ?? '0');
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_LENGTH) {
    return renderWaitlistPage('too_large');
  }
  const body = await request.text();
  if (body.length > MAX_BODY_LENGTH) {
    return renderWaitlistPage('too_large');
  }
  const fields = parseFields(body);
  // A filled honeypot is a bot. It gets the ordinary success answer and
  // nothing is stored, so the bot learns nothing from the response.
  if ((fields.company ?? '').trim() !== '') {
    return redirectTo('/waitlist/thanks');
  }
  const validation = validateSignup(fields);
  if (!validation.ok) {
    return renderWaitlistPage(validation.failure);
  }
  const timestamp = new Date(dependencies.now()).toISOString();
  try {
    await storeSignup(env.WAITLIST, {
      email: validation.email,
      source: validation.source,
      consentedAt: timestamp,
      createdAt: timestamp,
    });
  } catch {
    dependencies.log('waitlist_signup_failed');
    return renderWaitlistPage('server_error');
  }
  return redirectTo('/waitlist/thanks');
}

export async function handleRequest(
  request: Request,
  env: WorkerEnv,
  dependencies: WaitlistDependencies = defaultDependencies,
): Promise<Response> {
  const requestUrl = new URL(request.url);
  const path = normalisePath(requestUrl.pathname);
  if (path === '/waitlist') {
    if (request.method === 'GET' || request.method === 'HEAD') {
      return redirectTo('/#waitlist');
    }
    if (request.method !== 'POST') {
      return renderWaitlistPage('method', ALLOWED_METHODS['/waitlist']);
    }
    return handleSignup(request, env, dependencies, requestUrl);
  }
  if (path === '/waitlist/thanks') {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return renderWaitlistPage('method', ALLOWED_METHODS['/waitlist/thanks']);
    }
    return renderWaitlistPage('thanks');
  }
  return env.ASSETS.fetch(request);
}

export default {
  fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleRequest(request, env, defaultDependencies);
  },
};
```

- [ ] **Step 6: Run the test to verify it passes**

```powershell
npm run test:website -- tests/website/waitlist-worker.test.ts
```

Expected: the file passes with no failures. The last test in that file will still fail if `website/public/_headers` still says `form-action 'none'` — that is the next step, and this test is the one that proves the two policies cannot drift.

- [ ] **Step 7: Move the form-action directive to `'self'`**

**7a. `website/public/_headers`** — change line 2 so the policy ends with `form-action 'self'`:

```
  Content-Security-Policy: default-src 'self'; script-src 'none'; style-src 'self'; img-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'
```

**7b. `scripts/check-website.ts`** — change the last entry of `requiredDirectives` from `"form-action 'none'"` to `"form-action 'self'"`. Change **nothing else** in that file: the `routes` array stays the five public routes, and `/waitlist/thanks` is deliberately **not** added — it is a Worker-generated, `noindex` confirmation page, and the checker asserts canonical metadata and indexability that do not apply to it. It is verified by its own test and by the live check in Task 5.

**7c. `tests/website/site-security.test.ts`** — change the `csp` constant on line 103 to:

```ts
const csp = "default-src 'self'; script-src 'none'; style-src 'self'; img-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
```

- [ ] **Step 8: Update the Worker-boundary assertions**

**8a. `website/wrangler.jsonc`** — replace the file with:

```json
{
  "name": "strandcue-website",
  "compatibility_date": "2026-10-08",
  "main": "src/index.ts",
  "workers_dev": false,
  "preview_urls": false,
  "routes": [
    { "pattern": "strandcue.co.za/*", "zone_name": "strandcue.co.za" }
  ],
  "assets": {
    "directory": "./public",
    "binding": "ASSETS",
    "html_handling": "drop-trailing-slash",
    "not_found_handling": "404-page"
  }
}
```

The `d1_databases` block is added in Task 5, once the real identifier exists.

**8b. `tests/website/site-security.test.ts`** — three edits.

The `WebsiteConfiguration` interface gains `binding` on the assets object:

```ts
  readonly assets: {
    readonly directory: string;
    readonly binding?: string;
    readonly html_handling: string;
    readonly not_found_handling: string;
  };
```

The first test's intent changes — the website Worker now runs a script, but it must still not be the account-deletion Worker and must still not schedule deletion jobs:

```ts
  it('keeps the website on a separate worker that serves the site and the waitlist', () => {
    const configuration = readConfiguration();
    expect(configuration.name).toBe('strandcue-website');
    expect(configuration.compatibility_date).toBe('2026-10-08');
    expect(configuration.workers_dev).toBe(false);
    expect(configuration.preview_urls).toBe(false);
    expect(configuration.main, 'the website Worker serves the waitlist endpoint').toBe('src/index.ts');
    expect(configuration.main, 'the website Worker must not be the account-deletion worker')
      .not.toContain('account-deletion');
    expect(configuration.triggers, 'static site must not schedule deletion jobs').toBeUndefined();
  });
```

The assets test gains the binding:

```ts
  it('uses extensionless static HTML routing behind the assets binding', () => {
    expect(readConfiguration().assets).toEqual({
      directory: './public',
      binding: 'ASSETS',
      html_handling: 'drop-trailing-slash',
      not_found_handling: '404-page',
    });
  });
```

- [ ] **Step 9: Run the gates**

```powershell
npm run lint
npm run typecheck
npm run test:website
```

Expected: `npm run lint` exits 0 with zero warnings. `npm run test:website` exits 0. `npm run typecheck` **cannot exit 0 on this working tree**: the other writer's untracked `scripts/verify-android-candidate.ts` and `tests/tooling/verify-android-candidate.test.ts` carry 9 pre-existing `tsc` errors. What must hold is that no error names a file this plan creates or modifies — check the error list against the plan's file list, not the exit code.

- [ ] **Step 10: Commit**

```powershell
git add -- website/src/index.ts website/src/security-headers.ts website/src/waitlist-pages.ts tests/website/waitlist-worker.test.ts website/wrangler.jsonc website/public/_headers scripts/check-website.ts tests/website/site-security.test.ts
git status --porcelain
git commit -m "feat(website): serve the waitlist endpoint from the site Worker" -m "The Worker intercepts POST /waitlist, GET /waitlist and /waitlist/thanks and passes every other path to the assets binding. Requests are checked for origin, method, content type and body size before anything is stored, and a failed signup never reflects submitted input back to the browser." -m "Moves form-action to 'self' so the browser will submit the form, and gives the Worker its own security headers because the assets server does not apply _headers to responses it builds."
```

> If `package.json` is still unstaged from Task 1 Step 6c, stage it here with the same `git apply --cached` patch — **never** `git add package.json`. If it is already staged, it is included in this commit automatically and must not be staged twice.

---

### Task 3: The homepage form, the styles, and the corrected boundary sentence

The homepage gains the form, the hero gains a link to it, and the boundary sentence stops claiming the site has no contact forms. The security test keeps banning everything it banned, and allows exactly one form — the waitlist's.

**Files:**
- Modify: `website/public/index.html`
- Modify: `website/public/styles.css`
- Modify: `tests/website/site-security.test.ts`
- Modify: `tests/website/site-content.test.ts`

**Interfaces:**
- Consumes: the `POST /waitlist` endpoint from Task 2 and the `WAITLIST_SOURCES` vocabulary from Task 1.
- Produces: the live form, its styles, and the content assertions that hold both the form and the corrected copy in place.

- [ ] **Step 1: Write the failing content test**

In `tests/website/site-content.test.ts`, add this test inside the `describe('public website content', …)` block, directly after the `'states the release, cosmetic, photo and personal-observation boundaries'` test:

```ts
  it('carries the waitlist form on the homepage', () => {
    const home = readPage('index.html');
    expect(home).toContain('id="waitlist"');
    expect(home).toMatch(/<form\b[^>]*method="post"[^>]*action="\/waitlist"/);
    expect(home).toMatch(/<input\b[^>]*name="email"[^>]*type="email"[^>]*required/);
    expect(home).toMatch(/<input\b[^>]*name="consent_email"[^>]*type="checkbox"[^>]*value="yes"[^>]*required/);
    expect(home).not.toMatch(/<input\b[^>]*name="consent_email"[^>]*checked/i);
    expect(home).toMatch(/<select\b[^>]*name="source"/);
    expect(home).toMatch(/<input\b[^>]*name="company"[^>]*tabindex="-1"/);
    expect(home).toContain('href="/privacy#waitlist"');
    expect(home).toContain('Email me when StrandCue is ready to test');
    expect(home).not.toMatch(/<input\b[^>]*name="name"/i);
    expect(home, 'the honeypot must be hidden from assistive technology').toMatch(/<div\b[^>]*class="honeypot"[^>]*aria-hidden="true"/);
    expect(home, 'no free-text field may be added').not.toMatch(/<textarea\b/i);
    expect(home, 'no phone field may be added').not.toMatch(/type="tel"/i);
    expect(home, 'no identity field may be added').not.toMatch(/name="(?:phone|mobile|fullname|firstname|lastname)"/i);
    const css = readFileSync(resolve(publicDirectory, 'styles.css'), 'utf8');
    const honeypotRule = css.match(/\.honeypot\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(honeypotRule, 'the honeypot must be positioned off-screen, not display:none').toContain('position: absolute');
    expect(honeypotRule).not.toContain('display: none');
    for (const option of ['instagram', 'tiktok', 'facebook', 'whatsapp', 'google', 'friend', 'other']) {
      expect(home, `missing waitlist source option: ${option}`).toContain(`value="${option}"`);
    }
  });
```

- [ ] **Step 2: Write the failing security test**

In `tests/website/site-security.test.ts`, inside the `'contains no third-party or executable content'` test, replace the `withoutDataBlocks` assertion (currently line 173) with this pair:

```ts
      const withoutDataBlocks = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
      expect(withoutDataBlocks).not.toMatch(/<(script|iframe|object|embed|base)\b|\bon\w+\s*=|javascript:|document\.cookie|(?:google-analytics|googletagmanager|gtag\s*\(|fbq\s*\(|tracking.?pixel)/i);
      const forms = [...withoutDataBlocks.matchAll(/<form\b([^>]*)>/gi)];
      if (route === '/') {
        expect(forms, 'the homepage carries exactly one form').toHaveLength(1);
        expect(forms[0]?.[1]).toMatch(/method="post"/i);
        expect(forms[0]?.[1]).toMatch(/action="\/waitlist"/i);
      } else {
        expect(forms, `no form is allowed on ${route}`).toHaveLength(0);
      }
```

- [ ] **Step 3: Run the tests to verify they fail**

```powershell
npm run test:website -- tests/website/site-content.test.ts tests/website/site-security.test.ts
```

Expected: FAIL — the homepage has no form, and the current `<form` ban makes the security test fail once a form is added. Both failures must be seen before the markup is written.

- [ ] **Step 4: Add the waitlist section to the homepage**

In `website/public/index.html`, insert this section **immediately after the closing `</section>` of the hero** (after line 107) and before `<section id="how-it-works"`:

```html
    <section id="waitlist" class="section" aria-labelledby="waitlist-title">
      <div class="section-heading section-heading-wide">
        <p class="eyebrow">Technical alpha</p>
        <h2 id="waitlist-title">Join the waitlist.</h2>
        <p>StrandCue is in technical alpha and is not on Google Play yet. Leave your email and we will tell you when it is ready to test.</p>
      </div>
      <form class="waitlist-form" method="post" action="/waitlist">
        <div class="field">
          <label for="waitlist-email">Email address</label>
          <input id="waitlist-email" name="email" type="email" autocomplete="email" maxlength="254" required>
        </div>
        <div class="field">
          <label for="waitlist-source">Where did you hear about us? <span class="field-hint">Optional</span></label>
          <select id="waitlist-source" name="source">
            <option value="">I would rather not say</option>
            <option value="instagram">Instagram</option>
            <option value="tiktok">TikTok</option>
            <option value="facebook">Facebook</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="google">Google search</option>
            <option value="friend">A friend or family member</option>
            <option value="other">Another source</option>
          </select>
        </div>
        <div class="consent-row">
          <input id="waitlist-consent" name="consent_email" type="checkbox" value="yes" required>
          <label for="waitlist-consent">Email me when StrandCue is ready to test. You can ask us to delete your address at any time.</label>
        </div>
        <div class="honeypot" aria-hidden="true">
          <label for="waitlist-company">Company</label>
          <input id="waitlist-company" name="company" type="text" tabindex="-1" autocomplete="off">
        </div>
        <div class="actions">
          <button class="button" type="submit">Join the waitlist</button>
        </div>
      </form>
      <p class="waitlist-note">We email you about StrandCue only. <a href="/privacy#waitlist">Read the privacy notice</a>.</p>
    </section>
```

- [ ] **Step 5: Add the hero link and correct the boundary sentence**

**5a. In the hero action row** (currently lines 89–93), add one link so the form is reachable without scrolling:

```html
        <div class="actions">
          <a class="button" href="#how-it-works">See how StrandCue works</a>
          <a class="text-link" href="#status">View development status</a>
          <a class="text-link" href="#waitlist">Join the waitlist</a>
        </div>
```

**5b. In the boundary list** (currently line 247), replace:

```html
        <p>This website has no analytics, advertising, cookies, or contact forms. It does not collect your hair record.</p>
```

with:

```html
        <p>This website has no analytics, advertising, or cookies. The waitlist form collects your email address, your consent, and an optional answer about where you heard about us. It does not collect your hair record.</p>
```

- [ ] **Step 6: Add the styles**

**6a. Extend the site's focus rule so the new form controls are covered.** The site's only focus rule at `website/public/styles.css:23` is `a:focus-visible, [tabindex]:focus-visible`, which matches neither an `<input>`, a `<select>` nor a `<button>`. Without this, the waitlist form's controls fall back to the browser's default focus ring instead of the site's own. Replace that rule with:

```css
a:focus-visible, [tabindex]:focus-visible, input:focus-visible, select:focus-visible, button:focus-visible {
  outline: 3px solid var(--ink);
  outline-offset: 5px;
  border-radius: .2rem;
}
```

**6b. Share the result-page rule.** In `website/public/styles.css`, replace the `.error-page` rule (line 152) and its `h1` rule (line 153) with:

```css
.error-page, .result-page { min-height: 50vh; padding-block: clamp(3rem, 8vw, 7rem); max-width: 48rem; }
.error-page h1, .result-page h1 { font-size: clamp(2.8rem, 5vw, 4.5rem); }
```

**6c. Append the form styles** before the `@media (max-width: 900px)` block:

```css
.waitlist-form { display: grid; gap: 1.25rem; max-width: 34rem; margin-bottom: 1.25rem; }
.waitlist-form .field { display: grid; gap: .4rem; }
.waitlist-form label { font-weight: 600; }
.waitlist-form .field-hint { font-weight: 400; color: var(--quiet); }
.waitlist-form input[type="email"], .waitlist-form select {
  min-height: 44px;
  padding: .6rem .8rem;
  border: 1px solid var(--quiet);
  border-radius: .6rem;
  background: var(--paper);
  color: var(--ink);
  font: inherit;
}
.consent-row { display: grid; grid-template-columns: auto 1fr; gap: .75rem; align-items: start; }
.consent-row input { min-height: 44px; min-width: 44px; margin: 0; }
.consent-row label { font-weight: 400; }
.honeypot { position: absolute; left: -9999px; width: 1px; height: 1px; overflow: hidden; }
.waitlist-note { font-size: .875rem; color: var(--quiet); }
```

The honeypot is positioned off-screen rather than hidden with `display: none`, because a field that is not rendered is a field some bots skip. It carries `tabindex="-1"` so no keyboard user can reach it, and `aria-hidden="true"` so no screen reader announces it.

- [ ] **Step 7: Update the remaining content assertions**

**7a. `tests/website/site-content.test.ts`, the homepage copy assertions (now lines 125–127)** — replace

```ts
    expect(home).toContain('no analytics, advertising, cookies, or contact forms');
```

with

```ts
    expect(home).toContain('no analytics, advertising, or cookies');
    expect(home).toContain('The waitlist form collects your email address');
    expect(home).not.toContain('contact forms');
```

**7b. `tests/website/site-content.test.ts`, the `'marks Play availability honestly'` test** — replace

```ts
    expect(home).not.toMatch(/<button\b/i);
```

with

```ts
    // The only button on the page is the waitlist submit. No button may imply
    // that the app is available to download.
    expect(home).not.toMatch(/<button\b[^>]*>[^<]*(?:Play|Download|Install|Get it)[^<]*<\/button>/i);
```

**7c. `tests/website/site-content.test.ts`, the privacy copy assertions (now lines 285–286)** — replace

```ts
    expect(privacy).toContain('no analytics, advertising, cookies, or contact forms');
```

with

```ts
    expect(privacy).toContain('no analytics, advertising, or cookies');
    expect(privacy).not.toContain('contact forms');
```

> The privacy copy assertion is edited in this task so the two pages do not
> disagree about the claim. The privacy notice's own waitlist section is added in Task 4.

- [ ] **Step 8: Run the tests to verify they pass**

```powershell
npm run test:website
```

Expected: exits 0 with no failures.

- [ ] **Step 9: Run the gates**

```powershell
npm run lint
npm run typecheck
```

Expected: `npm run lint` exits 0 with zero warnings. `npm run test:website` exits 0. `npm run typecheck` **cannot exit 0 on this working tree**: the other writer's untracked `scripts/verify-android-candidate.ts` and `tests/tooling/verify-android-candidate.test.ts` carry 9 pre-existing `tsc` errors. What must hold is that no error names a file this plan creates or modifies — check the error list against the plan's file list, not the exit code.

- [ ] **Step 10: Commit**

```powershell
git add -- website/public/index.html website/public/styles.css tests/website/site-security.test.ts tests/website/site-content.test.ts
git commit -m "feat(website): add the homepage waitlist form" -m "A native form that posts to /waitlist, with an email address, a fixed-option source, an unticked consent box and a honeypot. The hero gains a link to it, and the boundary sentence now says what the form collects instead of claiming the site has no contact forms." -m "The security test now allows exactly one form, on the homepage only, and still bans every other form and all executable content."
```

---

### Task 4: The privacy notice tells the truth

The notice gains a section on the waitlist, a navigation entry, a new effective date, and a corrected website paragraph. It claims nothing the operator cannot back up.

**Files:**
- Modify: `website/public/privacy/index.html`
- Modify: `tests/website/site-content.test.ts`

**Interfaces:**
- Consumes: the form's fields from Task 3 and the retention rule the owner approved.
- Produces: the `#waitlist` section the homepage links to, and the content assertions that hold it in place.

- [ ] **Step 1: Write the failing content test**

In `tests/website/site-content.test.ts`, add this test inside the `describe('public website content', …)` block, directly after the `'describes only verified privacy behavior'` test:

```ts
  it('describes the waitlist truthfully', () => {
    const privacy = readPage('privacy/index.html');
    expect(privacy).toContain('id="waitlist"');
    expect(privacy).toContain('href="#waitlist"');
    expect(privacy).toContain('your email address');
    expect(privacy).toContain('We do not collect your name, your IP address, or any device information');
    expect(privacy).toContain('Cloudflare D1 database');
    expect(privacy).toContain('until 12 months after the technical alpha closes');
    expect(privacy).toContain('Information Regulator');
    expect(privacy).not.toMatch(/POPIA.compliant|POPIA compliant/i);
  });
```

- [ ] **Step 2: Run the test to verify it fails**

```powershell
npm run test:website -- tests/website/site-content.test.ts
```

Expected: FAIL — the privacy notice has no `#waitlist` section.

- [ ] **Step 3: Update the privacy notice**

**3a. The effective date** (currently line 64) becomes:

```html
      <p>Effective date: <time datetime="2026-12-06">6 December 2026</time></p>
```

**3b. The section navigation** gains one entry, placed after "Retention and account deletion":

```html
          <li><a href="#retention">Retention and account deletion</a></li>
          <li><a href="#waitlist">The waitlist</a></li>
```

**3c. A new section** is added between `</section>` of `#retention` and `<section id="website"`:

```html
        <section id="waitlist" aria-labelledby="waitlist-title">
          <h2 id="waitlist-title">The waitlist</h2>
          <p>The waitlist form on the home page asks for your email address and, if you choose, where you heard about us. It also records that you asked us to email you and the time you did it.</p>
          <p>We do not collect your name, your IP address, or any device information with a waitlist entry. The waitlist does not receive your hair record.</p>
          <p>We use a waitlist entry to email you when StrandCue is ready to test, and to count where signups come from. We do not sell it, and we do not share it with anyone else.</p>
          <p>Waitlist entries are stored in a Cloudflare D1 database. Common Sense Inc. is the only party that reads them.</p>
          <p>A waitlist entry is kept until you ask us to delete it, or until 12 months after the technical alpha closes — whichever comes first. When it is deleted, the entry and its consent record are deleted together.</p>
          <p>To see what we hold, ask us to correct it, or ask us to delete it, email <a href="mailto:support@strandcue.co.za">support@strandcue.co.za</a>. The Protection of Personal Information Act (POPIA) gives you these rights. You can also complain to the Information Regulator.</p>
        </section>
```

**3d. The website section** (currently line 124) — insert one sentence between "It uses no third-party scripts and does not collect your hair record." and "Email links open your own email application.", so the paragraph reads:

```html
          <p>This website has no analytics, advertising, or cookies. It uses no third-party scripts and does not collect your hair record. The waitlist form is the one place this site asks for your details. Email links open your own email application.</p>
```

> Task 3 already corrected this paragraph's false "or contact forms" clause, because
> Task 3's own content assertion forbids that claim and the site would otherwise
> be lying. This step adds the waitlist sentence to the paragraph as it now stands;
> it does not restore the old wording.

**3e. The Cloudflare paragraph** in "Service providers and access" (currently line 97) becomes:

```html
          <p><strong>Cloudflare</strong> hosts this public website, the Android app-link and recovery pages, the scheduled account deletion worker, and the waitlist database. That worker communicates with Supabase to complete deletion. The waitlist holds an email address and a consent record. This website does not display or accept your hair record.</p>
```

- [ ] **Step 4: Give each policy page its own effective date**

In `tests/website/site-content.test.ts`, the `'identifies the operator and contact consistently'` test changes from a single date to a per-page date:

```ts
  it('identifies the operator and contact consistently', () => {
    const effectiveDates: Readonly<Record<string, string>> = {
      '/privacy': '6 December 2026',
      '/delete-account': '8 October 2026',
      '/support': '8 October 2026',
      '/terms': '8 October 2026',
    };
    for (const page of pages) {
      const html = readPage(page.file);
      expect(html, `missing operator on ${page.route}`).toContain('Common Sense Inc.');
      expect(html, `missing support contact on ${page.route}`).toContain('support@strandcue.co.za');
      if (page.route !== '/') {
        expect(html, `missing effective date on ${page.route}`).toContain(effectiveDates[page.route] ?? '');
        expect(html).toContain(`href="${page.route}" aria-current="page"`);
        expect(html).toContain('aria-label="On this page"');
        expect(html).toContain('href="#main-content"');
      }
    }
  });
```

The privacy notice changed, so its effective date moves. The other three pages did not change, so theirs stay.

- [ ] **Step 5: Run the tests to verify they pass**

```powershell
npm run test:website
```

Expected: exits 0 with no failures. The forbidden-claims pattern at `tests/website/site-content.test.ts:287` still passes: the new section contains no "POPIA compliant", no "guarantee", no "stored only in", no "end-to-end encrypt" and no "delete … within <number>".

- [ ] **Step 6: Run the gates**

```powershell
npm run lint
npm run typecheck
```

Expected: `npm run lint` exits 0 with zero warnings. `npm run test:website` exits 0. `npm run typecheck` **cannot exit 0 on this working tree**: the other writer's untracked `scripts/verify-android-candidate.ts` and `tests/tooling/verify-android-candidate.test.ts` carry 9 pre-existing `tsc` errors. What must hold is that no error names a file this plan creates or modifies — check the error list against the plan's file list, not the exit code.

- [ ] **Step 7: Commit**

```powershell
git add -- website/public/privacy/index.html tests/website/site-content.test.ts
git commit -m "feat(website): describe the waitlist in the privacy notice" -m "A new section covers what is collected, what is not, why, who holds it, how long it is kept, how to withdraw it and the rights the Act gives. The effective date moves to 6 December 2026, the website paragraph stops claiming the site has no contact forms, and Cloudflare is named as the host of the waitlist database." -m "The notice claims no compliance, promises no deletion deadline and adds no external link."
```

---

### Task 5: Production rollout — the database, the migration, the deploy and the live check

This is the only task that changes anything a visitor can see. Every production step needs the owner's explicit approval at the moment it happens; the standing authorisation in `.assistant/governance/precedence.md` covers reversible local implementation only.

**Files:**
- Modify: `website/wrangler.jsonc` (the `d1_databases` block)
- Modify: `docs/state/project-state.md`

**Interfaces:**
- Consumes: everything from Tasks 1–4. The Worker, the form, the notice and the migration are all in place and green.
- Produces: a live waitlist, a D1 database with the schema applied, a recorded deployment, and the decision entry in the state log.

- [ ] **Step 1: Confirm the local gates are green**

```powershell
npm run lint
npm run typecheck
npm run test:website
git status --porcelain
```

Expected: `npm run lint` exits 0 with zero warnings. `npm run test:website` exits 0. `npm run typecheck` **cannot exit 0 on this working tree**: the other writer's untracked `scripts/verify-android-candidate.ts` and `tests/tooling/verify-android-candidate.test.ts` carry 9 pre-existing `tsc` errors. What must hold is that no error names a file this plan creates or modifies — check the error list against the plan's file list, not the exit code. `git status` shows only the other writer's three modified files (`.assistant/tooling/instruction-map.md`, `package-lock.json`, `package.json`) and nothing from this plan.

- [ ] **Step 2: Confirm the Cloudflare session**

```powershell
npx wrangler whoami
```

Expected: an authenticated session for account `b6b288e3002b3e62ed9d67658cde4d2a`. If it is not authenticated, **stop** and ask the owner to run `npx wrangler login` themselves — the login opens a browser and needs their credentials.

- [ ] **Step 3: Get owner approval to create the database**

State plainly what this creates: a new SQLite database in the Cloudflare account that will hold waitlist email addresses. **Do not proceed without an explicit yes.**

- [ ] **Step 4: Create the database**

```powershell
npx wrangler d1 create strandcue-waitlist
```

Expected: a success line naming the database and printing its identifier. **Copy that identifier exactly.** It is the only source of the value for `database_id`.

- [ ] **Step 5: Add the binding with the real identifier**

Add this block to `website/wrangler.jsonc`, replacing the real identifier with the one printed in Step 4:

```json
  "d1_databases": [
    {
      "binding": "WAITLIST",
      "database_name": "strandcue-waitlist",
      "database_id": "<the identifier printed by wrangler d1 create>"
    }
  ]
```

The completed file reads:

```json
{
  "name": "strandcue-website",
  "compatibility_date": "2026-10-08",
  "main": "src/index.ts",
  "workers_dev": false,
  "preview_urls": false,
  "routes": [
    { "pattern": "strandcue.co.za/*", "zone_name": "strandcue.co.za" }
  ],
  "assets": {
    "directory": "./public",
    "binding": "ASSETS",
    "html_handling": "drop-trailing-slash",
    "not_found_handling": "404-page"
  },
  "d1_databases": [
    {
      "binding": "WAITLIST",
      "database_name": "strandcue-waitlist",
      "database_id": "<the identifier printed by wrangler d1 create>"
    }
  ]
}
```

Then prove the file is still valid JSON and the placeholder is gone:

```powershell
node -e "const c=JSON.parse(require('fs').readFileSync('website/wrangler.jsonc','utf8')); console.log(c.d1_databases[0].binding, c.d1_databases[0].database_name, c.d1_databases[0].database_id); if (String(c.d1_databases[0].database_id).startsWith('<')) { throw new Error('placeholder identifier still in the config'); }"
```

Expected: `WAITLIST strandcue-waitlist <the real uuid>` and no error.

- [ ] **Step 6: Smoke-test the Worker locally, end to end, before touching production**

The remote database is not involved. `wrangler dev` runs against a local SQLite copy, and the local migration creates the table there.

```powershell
npx wrangler d1 migrations apply strandcue-waitlist --local --config website/wrangler.jsonc
```

Expected: a success line naming the migration `0001_waitlist_signups.sql`, applied to the local database.

Then start the dev server in the background and exercise the real form path:

```powershell
npm run website:dev
```

Expected: the dev server listens on `http://localhost:8787`. In a second shell:

```powershell
curl.exe -s -o NUL -w "status=%{http_code} redirect=%{redirect_url}`n" -X POST http://127.0.0.1:8787/waitlist -H "Origin: http://localhost:8787" -H "Content-Type: application/x-www-form-urlencoded" --data "email=local-check@example.com&source=other&consent_email=yes&company="
curl.exe -s -o NUL -w "status=%{http_code}`n" http://localhost:8787/waitlist/thanks
```

Expected: `status=303 redirect=http://127.0.0.1:8787/waitlist/thanks` and `status=200`.

**A same-origin local POST answers 403, and that is a dev-proxy artefact rather than a defect.** `wrangler dev` rewrites a same-origin `Origin` header to the workerd instance's own origin before the request reaches the Worker, so the value the origin gate sees is no longer one of the allowed origins and the gate refuses the request:

```powershell
curl.exe -s -o NUL -w "status=%{http_code}`n" -X POST http://localhost:8787/waitlist -H "Origin: http://localhost:8787" -H "Content-Type: application/x-www-form-urlencoded" --data "email=local-check@example.com&source=other&consent_email=yes&company="
```

Expected: `status=403`. Do not read that as a broken origin gate and do not change the gate because of it. The production runtime has no such proxy and Cloudflare does not rewrite `Origin`, so a real browser's same-origin POST to `https://strandcue.co.za/waitlist` carries `Origin: https://strandcue.co.za` and passes the gate — which the live POST in Step 13 proves. The unit tests exercise the origin gate directly and were never affected.

Then confirm the row landed in the **local** database, and stop the dev server:

```powershell
npx wrangler d1 execute strandcue-waitlist --local --command "SELECT email, source, consent_email FROM waitlist_signups"
```

Expected: one row for `local-check@example.com` with `consent_email` fixed at 1. Stop the dev server with Ctrl+C when it is finished.

**This is the last moment a failure is free.** Nothing has reached production yet. If the local round trip does not produce a 303 and a row, fix it here.

- [ ] **Step 7: Get owner approval to apply the migration to the remote database**

State plainly what this does: it creates the `waitlist_signups` table in the live database. **Do not proceed without an explicit yes.**

- [ ] **Step 8: Apply the migration**

```powershell
npx wrangler d1 migrations apply strandcue-waitlist --remote --config website/wrangler.jsonc
```

Expected: a success line naming the migration `0001_waitlist_signups.sql`.

- [ ] **Step 9: Verify the remote schema**

```powershell
npx wrangler d1 execute strandcue-waitlist --remote --command "SELECT name FROM sqlite_master WHERE type IN ('table','index') ORDER BY name"
```

Expected: `waitlist_signups` and `waitlist_signups_consented_at_idx`, together with the objects the infrastructure owns: `sqlite_autoindex_waitlist_signups_1` (the implicit index behind `UNIQUE(email)`), wrangler's own `d1_migrations` table, and Cloudflare's internal `_cf_KV`. The waitlist owns one table and one index — there is no further application table, and no second application index.

- [ ] **Step 10: Get owner approval to deploy**

State plainly what this changes: the live homepage gains the waitlist form, the live `/waitlist` endpoint starts accepting signups, and the live privacy notice gains its waitlist section. The site is publicly reachable at `strandcue.co.za`. **Do not proceed without an explicit yes.**

- [ ] **Step 11: Deploy**

```powershell
npm run website:deploy
```

Expected: a wrangler upload summary naming `strandcue-website` and a version id. **Record the version id** — Cloudflare keeps the previous version, and it is the rollback target. The version live before this deploy is `c50624b8-81fc-476f-886d-b558013f4017` (the SEO deploy of 6 December 2026).

- [ ] **Step 12: Run the live checks**

```powershell
npm run check:website
npm run check:website-transport
```

Expected: `check:website` passes 11 checks (5 routes plus the branded 404 through `env.ASSETS.fetch`, the browser-navigation guard, the two null-origin guards, the production-origin guard and the confirmation-page guard); `check:website-transport` passes 3 checks.

Then confirm the new page is actually live — `check:website` asserts status, metadata and headers, and **never compares the served body**:

```powershell
$home = (Invoke-WebRequest 'https://strandcue.co.za/' -UseBasicParsing -TimeoutSec 30).Content
Write-Output ('form on the live homepage: ' + $home.Contains('action="/waitlist"'))
Write-Output ('consent box on the live homepage: ' + $home.Contains('name="consent_email"'))
$privacy = (Invoke-WebRequest 'https://strandcue.co.za/privacy' -UseBasicParsing -TimeoutSec 30).Content
Write-Output ('waitlist section live: ' + $privacy.Contains('id="waitlist"'))
Write-Output ('effective date live: ' + $privacy.Contains('6 December 2026'))
```

Expected: every line reads `True`.

- [ ] **Step 13: Prove the endpoint end to end**

Submit a real signup with a test address the owner supplies, then read it back and remove it:

```powershell
curl.exe -s -o NUL -w "status=%{http_code} redirect=%{redirect_url}`n" -X POST https://strandcue.co.za/waitlist -H "Origin: https://strandcue.co.za" -H "Content-Type: application/x-www-form-urlencoded" --data "email=check-in@example.com&source=other&consent_email=yes&company="
```

Expected: `status=303 redirect=https://strandcue.co.za/waitlist/thanks`.

If the status is `403`, the `Origin` header did not match the allowed origin. If it is `405`, the method was not read as a POST.

Then confirm the row landed, read the list, and remove the test row so no test address is left in the live list:

```powershell
npx wrangler d1 execute strandcue-waitlist --remote --command "SELECT id, email, source, consent_email, consented_at, created_at FROM waitlist_signups ORDER BY id DESC LIMIT 5"
npx wrangler d1 execute strandcue-waitlist --remote --command "SELECT source, COUNT(*) AS signups FROM waitlist_signups GROUP BY source ORDER BY signups DESC"
npx wrangler d1 execute strandcue-waitlist --remote --command "DELETE FROM waitlist_signups WHERE email = 'check-in@example.com'"
```

Expected: the first command shows the row with `consent_email` fixed at 1 and a `consented_at` timestamp; the second counts signups by channel; the third removes the test row. If the owner wants the test row kept, skip the delete and say so in the state log.

- [ ] **Step 14: Confirm the rest of the site did not move**

```powershell
$home = (Invoke-WebRequest 'https://strandcue.co.za/' -UseBasicParsing -TimeoutSec 30).Content
Write-Output ('hero lead: ' + $home.Contains('Your hair. Your products. Your next best step.'))
$ld = [regex]::Match($home, '(?s)<script type="application/ld\+json">(.*?)</script>').Groups[1].Value
try { $null = $ld | ConvertFrom-Json; Write-Output 'json-ld parses: True' } catch { Write-Output 'json-ld parses: False' }
$sitemap = (Invoke-WebRequest 'https://strandcue.co.za/sitemap.xml' -UseBasicParsing -TimeoutSec 30).Content
Write-Output ('sitemap routes: ' + ([regex]::Matches($sitemap, '<loc>').Count))
```

Expected: `True`, `True`, and `5`. `/waitlist/thanks` is deliberately **not** in the sitemap and must stay out of it.

- [ ] **Step 15: Record the decision and the deployment**

Append a section to `docs/state/project-state.md` covering:

- The waitlist decision: D1 in Cloudflare, code in the site Worker, email-only consent, the form inline on the homepage, retention until withdrawal or 12 months after the alpha closes, and no name field.
- The schema, the fact that no IP address or device information is stored, and that `consent_email` carries a CHECK constraint.
- The D1 database name and the deployed Worker version id, plus the rollback target `c50624b8-81fc-476f-886d-b558013f4017`.
- The results of `check:website`, `check:website-transport` and the end-to-end submission.
- The deferred items and their triggers: rate limiting (first junk signups), an email provider (when the owner wants to send), a second consent channel (never, unless a channel exists).
- The honest limitation: the list is read with `wrangler d1 execute` from the CLI, and there is no admin view.

- [ ] **Step 16: Commit**

```powershell
git add -- website/wrangler.jsonc docs/state/project-state.md
git commit -m "feat(website): ship the alpha waitlist" -m "The D1 database, the applied migration, the deployed Worker and the live form. The homepage form, the endpoint that serves it and the privacy notice section went live in one deployment." -m "Records the decision, the deployment id, the rollback target and the deferred items."
```

Expected: one commit. The other writer's three modified files remain unstaged and untouched.

- [ ] **Step 17: Final verification**

```powershell
npm run lint
npm run typecheck
npm run test:website
git status --porcelain
```

Expected: `npm run lint` exits 0 with zero warnings. `npm run test:website` exits 0. `npm run typecheck` **cannot exit 0 on this working tree**: the other writer's untracked `scripts/verify-android-candidate.ts` and `tests/tooling/verify-android-candidate.test.ts` carry 9 pre-existing `tsc` errors. What must hold is that no error names a file this plan creates or modifies — check the error list against the plan's file list, not the exit code. `git status` shows only the other writer's three modified files.

---

## Correction — the null-origin defect and the referrer policy (6 December 2026)

**The symptom.** The waitlist form on `https://strandcue.co.za` was broken for
every real visitor: the Worker answered `403` — *"This request was not
accepted."* — to every submission from the site.

**The root cause.** The site sent `Referrer-Policy: no-referrer` on every
response, in `website/public/_headers` and in `website/src/security-headers.ts`.
Per MDN's `Referrer-Policy` → "Effect on the `Origin` header", a user agent
sets the `Origin` header to the literal string `null` on a request that is not
`GET`/`HEAD` and is not in `cors`/`websocket`/`webtransport` mode — that is, on
an **HTML form navigation** — when the referrer policy is `no-referrer`. A form
navigation from `https://strandcue.co.za` to `https://strandcue.co.za/waitlist`
is same-origin, but the browser cannot serialise the origin under
`no-referrer`, so it sent `Origin: null`, and the origin gate — which required
`Origin` to be exactly `https://strandcue.co.za` — refused it.

**The evidence.** A real Chromium (153) POSTing the live form sent
`origin: null`, `sec-fetch-site: same-origin`, `sec-fetch-mode: navigate`,
`sec-fetch-dest: document`, `sec-fetch-user: ?1`. Cloudflare's edge log
(`wrangler tail`) shows the Worker receiving exactly that and answering `403`
from the origin gate. A local probe serving the same form under five referrer
policies sent the real origin under every policy except `no-referrer`. MDN
records the same null-`Origin` behaviour in Firefox and Safari, so the defect
was in every browser, not only Chromium. `www.strandcue.co.za` does not
resolve, so the apex host is the only host.

**The fix.** Two parts.

1. `Referrer-Policy` changes from `no-referrer` to `same-origin`, in
   `website/public/_headers`, in `website/src/security-headers.ts`, and in
   every pinned expectation: `tests/website/site-security.test.ts`,
   `tests/website/waitlist-worker.test.ts` and `scripts/check-website.ts`.
   Under `same-origin` the browser sends the real origin for a same-origin
   request and `Origin: null` for a cross-origin one, so the cross-site
   refusal is unchanged. The site loads no third-party resources at all
   (`script-src 'none'`, `connect-src 'none'`, `img-src 'self'`), so the
   `Referer` of the form post goes to this origin and nowhere else, and it
   never carries the submitted email address. The CSP string is unchanged and
   byte-identical in all four pinned places.
2. The origin gate treats an `Origin` whose value is exactly the string
   `null` as "no usable origin" and admits it only when the browser also
   states `Sec-Fetch-Site: same-origin` and `Sec-Fetch-Mode: navigate`. A
   present but wrong origin is never rescued by those headers, and an absent
   `Origin` is still refused.

**The guards.** `tests/website/waitlist-worker.test.ts` carries one test per
row of the table in the design spec (§7.3). `scripts/check-website.ts` gained
two live checks: a `POST /waitlist` with `Origin: null` and a same-origin
navigation, which must answer `303`, and the same request with
`Sec-Fetch-Site: cross-site`, which must answer `403`. Both post a body with
the honeypot field filled, so the Worker stores nothing and the check never
writes a row to the live database. That body is exported from
`scripts/check-website.ts` as `WAITLIST_HONEYPOT_BODY` and posted through the
Worker in a test, so the checker and the Worker cannot drift apart on the
honeypot field name: if they did, that test would fail instead of every live
run quietly writing a row to the live database. The CLI now prints the total:
eleven checks.

**The gate has to follow the path a visitor actually takes.** Under the deployed
`Referrer-Policy: same-origin` the ordinary browser path is a POST that carries the
**real** origin, so the null-origin check is defence in depth and no longer the path
any visitor takes. Two further live checks close that gap:

- a `POST /waitlist` with `Origin: https://strandcue.co.za`, `Sec-Fetch-Site:
  same-origin`, `Sec-Fetch-Mode: navigate` and `Sec-Fetch-Dest: document`, using the
  same exported honeypot body, which must answer `303` with a `Location` header — so
  a Worker that refused the site's own origin fails the gate instead of passing it;
- a navigation `GET /waitlist/thanks`, which must answer `200` carrying
  `x-robots-tag: noindex` — so a narrowing of `run_worker_first` that sent the
  confirmation page back to the asset router fails the gate instead of landing
  every successful signup on the not-found page.

Both are write-free: the POST takes the honeypot branch and stores nothing, and the
confirmation page is a GET.

**Before the deploy, the live gate was RED with seven checks on hold, and only one of the two
new checks was among them.** Measured against live production before the deploy:

- `/waitlist (null origin navigation)` was **RED** — it answered `403` instead of `303`,
  because the deployed Worker still refused a null origin. This was the check catching the
  defect.
- `/waitlist (null origin cross-site)` was **already green** — it answered `403`, because
  production refuses a null origin regardless of the fetch metadata. It guards against a
  future regression, not against the defect of the day.
- The six public-route checks were also **RED**, because the deployed site still sent
  `referrer-policy: no-referrer` while the checker now pins `same-origin`.
- `/waitlist (browser navigation)` stayed green.

**After the deploy, the live gate is GREEN.** The controller deployed the
fix to Worker `strandcue-website` on 6 December 2026 at 15:05:47Z as version
`da10c77a-06d8-4466-9c64-cf151cdfad66`, and the live site now sends
`referrer-policy: same-origin` with the CSP unchanged. The live gate read
`WEBSITE-PASS /waitlist (null origin navigation): HTTP 303` and
`WEBSITE-PASS /waitlist (null origin cross-site): HTTP 403` at 9/9 PASS then,
and reads **exit 0, 11/11 PASS** now that the final review round added the
production-origin guard and the confirmation-page guard.

`docs/state/project-state.md` records the same measurements.

---

## Definition of done

- `npm run lint` exits 0 with zero warnings.
- `npm run typecheck` is clean **for this workstream's files**: no `tsc` error may name a file this plan creates or modifies. The gate itself cannot exit 0 on this working tree — the other writer's untracked `scripts/verify-android-candidate.ts` and `tests/tooling/verify-android-candidate.test.ts` carry 9 pre-existing `tsc` errors, none of them in this workstream. Do not edit those files to make the gate green.
- `npm run test:website` exits 0.
- `npm run test:coverage` meets the thresholds, including the new per-file floor on `website/src/**`. The command cannot exit 0 on this working tree — the other writer's untracked `tests/tooling/verify-android-candidate.test.ts` carries 3 pre-existing failures, and vitest's `coverage.reportOnFailure` defaults to false, so a failing run suppresses the coverage table. Read it with `npm run test:coverage -- --coverage.reportOnFailure=true`.
- `npm test` passes, apart from the three pre-existing failures in the untracked `tests/tooling/verify-android-candidate.test.ts`.
- `npm run check:website` and `npm run check:website-transport` pass against the live origin.
- The decision is recorded in `docs/state/project-state.md`.
- No Phase 2+ feature is delivered as current behaviour, and no deferred item is presented as available.
- The D1 database holds no new table in the app database, so no ownership test is required — it is single-tenant and holds no account-scoped records.
