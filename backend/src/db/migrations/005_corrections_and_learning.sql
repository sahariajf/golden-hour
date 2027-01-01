-- How long a temporary freeze really lasts, when a bank ends it earlier than its document says.
CREATE TABLE learned_freeze_times (
  basis      TEXT PRIMARY KEY,
  minutes    NUMERIC NOT NULL,
  learned_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- An officer says that a decision was wrong, and why.
CREATE TABLE corrections (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  case_id    BIGINT NOT NULL REFERENCES cases (id),
  user_id    BIGINT NOT NULL REFERENCES users (id),
  bank       TEXT NOT NULL REFERENCES banks (id),
  about      TEXT NOT NULL CHECK (about IN ('THEFT', 'ACCOUNT', 'RELEASE')),
  account_id TEXT,
  situation  TEXT NOT NULL,
  we_decided TEXT NOT NULL,
  reason     TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE correction_uses (
  correction_id BIGINT NOT NULL REFERENCES corrections (id),
  case_id       BIGINT NOT NULL REFERENCES cases (id),
  how           TEXT NOT NULL,
  PRIMARY KEY (correction_id, case_id)
);
