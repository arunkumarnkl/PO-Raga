CREATE TABLE IF NOT EXISTS cclg_orders (
 id TEXT PRIMARY KEY,
 created_by TEXT NOT NULL REFERENCES auth_users(id),
 title TEXT NOT NULL,
 venue TEXT NOT NULL,
 event_date TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>0),
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 updated_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE INDEX IF NOT EXISTS cclg_orders_owner_idx ON cclg_orders(created_by,updated_at DESC);
