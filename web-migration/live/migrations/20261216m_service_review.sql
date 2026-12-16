-- Client decisions document proposed terms only. No operational or ledger triggers.
CREATE TABLE IF NOT EXISTS ops_drinks_service_proposal(
 request_id TEXT PRIMARY KEY REFERENCES ops_drinks_amendment_request(id),
 event_id TEXT NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload) AND json_type(payload)='object'),
 proposed_by TEXT NOT NULL,
 proposed_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TABLE IF NOT EXISTS ops_drinks_service_response(
 request_id TEXT PRIMARY KEY REFERENCES ops_drinks_service_proposal(request_id),
 proposal TEXT NOT NULL,
 decision TEXT NOT NULL CHECK(decision IN ('Accepted','Declined')),
 evidence TEXT NOT NULL CHECK(length(trim(evidence)) BETWEEN 1 AND 500),
 recorded_by TEXT NOT NULL,
 recorded_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TRIGGER IF NOT EXISTS ops_service_proposal_basis BEFORE INSERT ON ops_drinks_service_proposal
WHEN NOT EXISTS(SELECT 1 FROM ops_drinks_amendment_request r WHERE r.id=NEW.request_id AND r.event_id=NEW.event_id AND r.kind IN ('Service','Cancellation','Rebooking') AND r.kind=json_extract(NEW.payload,'$.kind'))
BEGIN SELECT RAISE(ABORT,'SERVICE_AMENDMENT_REQUEST_REQUIRED'); END;
CREATE TRIGGER IF NOT EXISTS ops_service_response_basis BEFORE INSERT ON ops_drinks_service_response
WHEN NOT EXISTS(SELECT 1 FROM ops_drinks_service_proposal p WHERE p.request_id=NEW.request_id AND p.payload=NEW.proposal)
BEGIN SELECT RAISE(ABORT,'SERVICE_AMENDMENT_REVISION_CONFLICT'); END;
CREATE TRIGGER IF NOT EXISTS ops_service_proposal_no_update BEFORE UPDATE ON ops_drinks_service_proposal
BEGIN SELECT RAISE(ABORT,'SERVICE_AMENDMENT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_service_proposal_no_delete BEFORE DELETE ON ops_drinks_service_proposal
BEGIN SELECT RAISE(ABORT,'SERVICE_AMENDMENT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_service_response_no_update BEFORE UPDATE ON ops_drinks_service_response
BEGIN SELECT RAISE(ABORT,'SERVICE_AMENDMENT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_service_response_no_delete BEFORE DELETE ON ops_drinks_service_response
BEGIN SELECT RAISE(ABORT,'SERVICE_AMENDMENT_IMMUTABLE'); END;
