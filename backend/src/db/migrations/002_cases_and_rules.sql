-- What the AI read in a document. Shared readings have no run.
CREATE TABLE document_readings (
  document_id  TEXT NOT NULL,
  run_id       BIGINT REFERENCES runs (id),
  content_hash TEXT NOT NULL,
  reading      JSONB NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE NULLS NOT DISTINCT (run_id, document_id)
);

ALTER TABLE documents ADD COLUMN content_hash TEXT;

-- Short messages that a bank writes in its portal. They only help to answer questions.
CREATE TABLE notices (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  bank       TEXT NOT NULL,
  title      TEXT NOT NULL,
  text       TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE messages
  ADD COLUMN understanding JSONB,
  ADD COLUMN reply TEXT;

ALTER TABLE cases
  ADD COLUMN title TEXT,
  ADD COLUMN summary TEXT,
  ADD COLUMN theft_refs TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN trace JSONB,
  ADD COLUMN judgement JSONB,
  ADD COLUMN judged_facts TEXT,
  ADD COLUMN message_to_caller TEXT,
  ADD COLUMN report_to_bank TEXT;

-- What callers sent us. All of it is a claim.
CREATE TABLE evidence (
  run_id      BIGINT NOT NULL REFERENCES runs (id),
  evidence_id TEXT NOT NULL,
  case_id     BIGINT NOT NULL REFERENCES cases (id),
  message_id  TEXT NOT NULL,
  info        TEXT NOT NULL,
  text        TEXT NOT NULL,
  files       JSONB NOT NULL DEFAULT '[]',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (run_id, evidence_id)
);

CREATE TABLE freezes (
  run_id     BIGINT NOT NULL REFERENCES runs (id),
  freeze_id  TEXT NOT NULL,
  case_id    BIGINT NOT NULL REFERENCES cases (id),
  account_id TEXT NOT NULL,
  bank       TEXT NOT NULL,
  amount     BIGINT NOT NULL,
  kind       TEXT NOT NULL,
  status     TEXT NOT NULL,
  basis      TEXT NOT NULL,
  ends_at    TIMESTAMPTZ,
  PRIMARY KEY (run_id, freeze_id)
);

CREATE TABLE case_links (
  case_id  BIGINT NOT NULL REFERENCES cases (id),
  other_id BIGINT NOT NULL REFERENCES cases (id),
  reason   TEXT NOT NULL,
  PRIMARY KEY (case_id, other_id)
);
