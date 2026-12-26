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
