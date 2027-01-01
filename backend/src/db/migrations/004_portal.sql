CREATE TABLE banks (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  suspended_at TIMESTAMPTZ
);
INSERT INTO banks (id, name) VALUES
  ('BCB', 'Byte City Bank'), ('DOEL', 'Doel Wallet'), ('NEON', 'Neon Bank'), ('OHB', 'Old Harbour Bank'), ('SKY', 'Skyline Bank');

CREATE TABLE users (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('ADMIN', 'OFFICER')),
  bank          TEXT REFERENCES banks (id),
  approved_at   TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((role = 'ADMIN') = (bank IS NULL))
);

-- Only a hash of the session key is saved, so a copy of this table opens no door.
CREATE TABLE sessions (
  key_hash   TEXT PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);

-- Who owns the accounts of a case, for the officers of their own bank.
ALTER TABLE cases ADD COLUMN owners JSONB NOT NULL DEFAULT '{}';
-- The frozen account, if the case is about a release.
ALTER TABLE cases ADD COLUMN account_id TEXT;
ALTER TABLE freezes ADD COLUMN renewed_at TIMESTAMPTZ;
CREATE INDEX messages_by_case ON messages (case_id);
CREATE INDEX llm_calls_by_case ON llm_calls (case_id);
