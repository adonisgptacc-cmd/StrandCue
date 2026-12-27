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

  it('never asks the database to return the inserted row', () => {
    // D1 does not populate `results` for a write, so a RETURNING clause leaves
    // the change-count contract broken: `meta.changes` is the only signal that
    // tells a stored signup from a duplicate, and the read path a RETURNING
    // clause invites would come back empty. This exact defect already occurred
    // once in this workstream — Task 1's result contract — and nearly shipped,
    // so the absence is pinned here rather than left to review.
    expect(INSERT_SIGNUP.toUpperCase()).not.toContain('RETURNING');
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
