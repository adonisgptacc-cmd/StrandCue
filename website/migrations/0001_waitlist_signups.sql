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
