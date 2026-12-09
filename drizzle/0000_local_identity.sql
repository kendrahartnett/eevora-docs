CREATE TABLE firms (id text PRIMARY KEY, name text NOT NULL);
CREATE TABLE memberships (
  user_id text NOT NULL, firm_id text NOT NULL REFERENCES firms(id),
  active boolean NOT NULL, PRIMARY KEY (user_id, firm_id)
);
CREATE TABLE sessions (
  token text PRIMARY KEY, user_id text NOT NULL, expires_at timestamptz NOT NULL
);
