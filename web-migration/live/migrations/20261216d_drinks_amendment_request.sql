-- Amendment intake only. Approved service, payments and supplier POs stay active.
CREATE TABLE IF NOT EXISTS ops_drinks_amendment_request (
 id TEXT PRIMARY KEY,
 event_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('Service','Mixer format','Cancellation','Rebooking')),
 requested_change TEXT NOT NULL CHECK(length(trim(requested_change)) BETWEEN 1 AND 2000),
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 500),
 basis TEXT NOT NULL CHECK(json_valid(basis) AND json_type(basis)='object'),
 requested_by TEXT NOT NULL,
 requested_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS ops_drinks_amendment_event ON ops_drinks_amendment_request(event_id,requested_at);
CREATE TRIGGER IF NOT EXISTS ops_drinks_amendment_request_no_update BEFORE UPDATE ON ops_drinks_amendment_request
BEGIN SELECT RAISE(ABORT,'DRINKS_AMENDMENT_REQUEST_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_amendment_request_no_delete BEFORE DELETE ON ops_drinks_amendment_request
BEGIN SELECT RAISE(ABORT,'DRINKS_AMENDMENT_REQUEST_IMMUTABLE'); END;
