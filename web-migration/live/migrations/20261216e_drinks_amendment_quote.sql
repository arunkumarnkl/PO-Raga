-- A quotation or its acceptance does not release a commercial amendment.
CREATE TABLE IF NOT EXISTS ops_drinks_amendment_quote (
 request_id TEXT PRIMARY KEY REFERENCES ops_drinks_amendment_request(id),
 event_id TEXT NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload) AND json_type(payload)='object'),
 quoted_by TEXT NOT NULL,
 quoted_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TRIGGER IF NOT EXISTS ops_drinks_amendment_quote_event BEFORE INSERT ON ops_drinks_amendment_quote
WHEN NOT EXISTS(SELECT 1 FROM ops_drinks_amendment_request r WHERE r.id=NEW.request_id AND r.event_id=NEW.event_id)
BEGIN SELECT RAISE(ABORT,'DRINKS_AMENDMENT_REVISION_CONFLICT'); END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_amendment_quote_no_update BEFORE UPDATE ON ops_drinks_amendment_quote
BEGIN SELECT RAISE(ABORT,'DRINKS_AMENDMENT_QUOTE_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_amendment_quote_no_delete BEFORE DELETE ON ops_drinks_amendment_quote
BEGIN SELECT RAISE(ABORT,'DRINKS_AMENDMENT_QUOTE_IMMUTABLE'); END;
CREATE TABLE IF NOT EXISTS ops_drinks_amendment_acceptance (
 request_id TEXT PRIMARY KEY REFERENCES ops_drinks_amendment_quote(request_id),
 quote_payload TEXT NOT NULL CHECK(json_valid(quote_payload)),
 evidence TEXT NOT NULL CHECK(length(trim(evidence)) BETWEEN 1 AND 500),
 recorded_by TEXT NOT NULL,
 recorded_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TRIGGER IF NOT EXISTS ops_drinks_amendment_acceptance_guard BEFORE INSERT ON ops_drinks_amendment_acceptance
WHEN NOT EXISTS(SELECT 1 FROM ops_drinks_amendment_quote q WHERE q.request_id=NEW.request_id AND q.payload=NEW.quote_payload)
BEGIN SELECT RAISE(ABORT,'DRINKS_AMENDMENT_REVISION_CONFLICT'); END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_amendment_acceptance_no_update BEFORE UPDATE ON ops_drinks_amendment_acceptance
BEGIN SELECT RAISE(ABORT,'DRINKS_AMENDMENT_ACCEPTANCE_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_amendment_acceptance_no_delete BEFORE DELETE ON ops_drinks_amendment_acceptance
BEGIN SELECT RAISE(ABORT,'DRINKS_AMENDMENT_ACCEPTANCE_IMMUTABLE'); END;
