-- Separate immutable acceptance of the exact service configuration from
-- acceptance of each commercial amount. Equal-price revisions need new evidence.
CREATE TABLE IF NOT EXISTS ops_alcohol_service_acceptance (
 event_id TEXT NOT NULL,
 draft_revision INTEGER NOT NULL CHECK(draft_revision>0),
 proof TEXT NOT NULL,
 rows_json TEXT NOT NULL CHECK(json_valid(rows_json) AND json_type(rows_json)='array'),
 evidence_ref TEXT NOT NULL CHECK(length(trim(evidence_ref)) BETWEEN 1 AND 400),
 recorded_by TEXT NOT NULL,
 recorded_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(event_id,draft_revision,proof)
);
CREATE TRIGGER IF NOT EXISTS ops_alcohol_service_acceptance_insert_guard
BEFORE INSERT ON ops_alcohol_service_acceptance
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM ops_drinks_package_requests d WHERE d.event_id=NEW.event_id AND d.revision=NEW.draft_revision AND json_type(d.payload,'$.alcoholService')='object'
  AND json_array_length(d.payload,'$.commercialWrite.rows')=json_array_length(NEW.rows_json)
  AND NOT EXISTS(SELECT 1 FROM json_each(d.payload,'$.commercialWrite.rows') w WHERE NOT EXISTS(SELECT 1 FROM json_each(NEW.rows_json) j WHERE json_extract(j.value,'$.id')=json_extract(w.value,'$.id'))))
  OR json_array_length(NEW.rows_json)=0
  OR EXISTS(SELECT 1 FROM json_each(NEW.rows_json) j WHERE NOT EXISTS(SELECT 1 FROM ops_drinks_commercial c WHERE c.event_id=NEW.event_id AND c.id=json_extract(j.value,'$.id') AND c.revision=json_extract(j.value,'$.revision') AND c.status='Provisional'))
  OR EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=NEW.event_id AND (status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL))
 THEN RAISE(ABORT,'ALCOHOL_SERVICE_ACCEPTANCE_REQUIRED') END;
END;
CREATE TRIGGER IF NOT EXISTS ops_alcohol_service_acceptance_no_update BEFORE UPDATE ON ops_alcohol_service_acceptance
BEGIN SELECT RAISE(ABORT,'ALCOHOL_SERVICE_ACCEPTANCE_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_alcohol_service_acceptance_no_delete BEFORE DELETE ON ops_alcohol_service_acceptance
BEGIN SELECT RAISE(ABORT,'ALCOHOL_SERVICE_ACCEPTANCE_IMMUTABLE'); END;
