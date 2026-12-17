-- Cache create responses so clients can retry safely after a slow connection.
CREATE TABLE idempotency_records (
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  idempotency_key varchar(128) NOT NULL,
  request_id uuid NOT NULL,
  request_hash char(64) NOT NULL,
  response_status smallint,
  response_body text,
  response_content_type text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  PRIMARY KEY (user_id, idempotency_key)
);

CREATE INDEX idempotency_records_expiry ON idempotency_records(expires_at);
