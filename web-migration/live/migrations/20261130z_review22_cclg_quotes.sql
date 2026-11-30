-- Commercial quotes are independent of operational PO data. Existing orders are untouched.
CREATE TABLE IF NOT EXISTS r22_cclg_cost_quotes(
 event_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>0),
 basis TEXT NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload) AND json_type(payload)='object'),
 actor_id TEXT NOT NULL REFERENCES auth_users(id),
 created_at INTEGER NOT NULL DEFAULT(unixepoch()),
 PRIMARY KEY(event_id,revision)
);
CREATE TRIGGER IF NOT EXISTS r22_cclg_quote_no_update BEFORE UPDATE ON r22_cclg_cost_quotes BEGIN SELECT RAISE(ABORT,'CCLG_QUOTE_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS r22_cclg_quote_no_delete BEFORE DELETE ON r22_cclg_cost_quotes BEGIN SELECT RAISE(ABORT,'CCLG_QUOTE_IMMUTABLE'); END;
