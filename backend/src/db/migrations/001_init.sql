-- Our own run id. The city's R-1 starts again in every new Test Runner, so it isn't unique.
CREATE TABLE runs (
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  city_url           TEXT NOT NULL,
  city_run_id        TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'JOINING',
  starts_at          TIMESTAMPTZ,
  ends_at            TIMESTAMPTZ,
  seconds_per_minute INTEGER,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX runs_by_city_id ON runs (city_url, city_run_id, id DESC);

CREATE TABLE run_banks (
  run_id       BIGINT NOT NULL REFERENCES runs (id),
  bank         TEXT NOT NULL,
  token        TEXT NOT NULL,
  connected_at TIMESTAMPTZ,
  PRIMARY KEY (run_id, bank)
);

CREATE TABLE events (
  run_id      BIGINT NOT NULL REFERENCES runs (id),
  n           INTEGER NOT NULL,
  kind        TEXT NOT NULL,
  city_time   TIMESTAMPTZ NOT NULL,
  payload     JSONB NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (run_id, n)
);

-- Jobs of one lane never run at the same time. Each case is a lane.
CREATE TABLE jobs (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id     BIGINT NOT NULL REFERENCES runs (id),
  lane       TEXT NOT NULL,
  kind       TEXT NOT NULL,
  payload    JSONB NOT NULL DEFAULT '{}',
  priority   INTEGER NOT NULL DEFAULT 100,
  status     TEXT NOT NULL DEFAULT 'READY' CHECK (status IN ('READY', 'RUNNING', 'DONE', 'FAILED')),
  run_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  attempts   INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at   TIMESTAMPTZ
);
CREATE INDEX jobs_waiting ON jobs (priority, run_at, id) WHERE status = 'READY';
CREATE INDEX jobs_running ON jobs (lane) WHERE status = 'RUNNING';

CREATE TABLE cases (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id       BIGINT NOT NULL REFERENCES runs (id),
  city_case_id TEXT,
  kind         TEXT NOT NULL,
  outcome      TEXT,
  opened_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at    TIMESTAMPTZ,
  UNIQUE (run_id, city_case_id)
);

CREATE TABLE messages (
  run_id       BIGINT NOT NULL REFERENCES runs (id),
  message_id   TEXT NOT NULL,
  case_id      BIGINT REFERENCES cases (id),
  bank         TEXT NOT NULL,
  customer     JSONB NOT NULL,
  text         TEXT NOT NULL,
  transfer_ref TEXT,
  attachments  JSONB NOT NULL,
  city_time    TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (run_id, message_id)
);

-- Saved before we send, so that after a crash we know what may have happened.
CREATE TABLE actions (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id          BIGINT NOT NULL REFERENCES runs (id),
  case_id         BIGINT NOT NULL REFERENCES cases (id),
  type            TEXT NOT NULL,
  request         JSONB NOT NULL,
  idempotency_key UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  status          TEXT NOT NULL DEFAULT 'SENDING'
                  CHECK (status IN ('SENDING', 'STARTED', 'UNKNOWN', 'FINISHED', 'FAILED')),
  city_action_id  TEXT,
  ready_at        TIMESTAMPTZ,
  result          JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (run_id, city_action_id)
);

-- What we did and why. Rows are only added, never changed.
CREATE TABLE steps (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id     BIGINT NOT NULL REFERENCES runs (id),
  case_id    BIGINT REFERENCES cases (id),
  message_id TEXT,
  city_time  TIMESTAMPTZ,
  kind       TEXT NOT NULL,
  title      TEXT NOT NULL,
  reason     TEXT,
  result     TEXT,
  documents  TEXT[] NOT NULL DEFAULT '{}',
  evidence   TEXT[] NOT NULL DEFAULT '{}',
  unsure     TEXT[] NOT NULL DEFAULT '{}',
  data       JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX steps_by_case ON steps (run_id, case_id, id);

-- run_id is NULL for the shared library, and set for a document that changed during one run.
CREATE TABLE documents (
  id        TEXT NOT NULL,
  run_id    BIGINT REFERENCES runs (id),
  issuer    TEXT NOT NULL,
  title     TEXT NOT NULL,
  issued    DATE NOT NULL,
  effective DATE NOT NULL,
  replaces  TEXT,
  body      TEXT,
  pdf       BYTEA,
  UNIQUE NULLS NOT DISTINCT (run_id, id)
);

CREATE TABLE withdrawn_documents (
  run_id       BIGINT NOT NULL REFERENCES runs (id),
  document_id  TEXT NOT NULL,
  withdrawn_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (run_id, document_id)
);

CREATE TABLE llm_calls (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id        BIGINT REFERENCES runs (id),
  case_id       BIGINT REFERENCES cases (id),
  message_id    TEXT,
  purpose       TEXT NOT NULL,
  model         TEXT NOT NULL,
  input_tokens  INTEGER NOT NULL,
  cached_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL,
  cost_usd      NUMERIC(12, 6) NOT NULL,
  duration_ms   INTEGER NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
