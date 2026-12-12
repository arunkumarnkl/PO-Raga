-- Receipt and commercial acceptance are written by the same SQLite statement.
CREATE TRIGGER IF NOT EXISTS ops_drinks_receipt_acceptance
AFTER INSERT ON ms_design_submissions
WHEN NEW.id LIKE 'unified-client-review:%' AND NEW.status='submitted'
 AND json_type(NEW.design_json,'$.commercialAcceptance')='object'
BEGIN
 SELECT CASE WHEN json_extract(NEW.design_json,'$.decision') IS NOT 'accept'
  OR NOT EXISTS(SELECT 1 FROM ops_drinks_package_requests d
   WHERE NEW.menu_event_id='unified-draft:'||d.event_id
    AND d.revision=json_extract(NEW.design_json,'$.commercialAcceptance.draftRevision')
    AND json_extract(d.payload,'$.commercialWrite.version')=1
    AND json_array_length(d.payload,'$.commercialWrite.rows')=json_array_length(NEW.design_json,'$.commercialAcceptance.rows'))
  OR json_extract(NEW.design_json,'$.commercialAcceptance.masterRevision') IS NOT COALESCE((SELECT revision FROM ops_drinks_package_master WHERE singleton=1),0)
  OR json_extract(NEW.design_json,'$.commercialAcceptance.planningRevision') IS NOT (SELECT revision FROM weekly_planning_state WHERE singleton=1)
  OR EXISTS(SELECT 1 FROM json_each(NEW.design_json,'$.commercialAcceptance.rows') j
    WHERE NOT EXISTS(SELECT 1 FROM ops_drinks_commercial c WHERE c.id=json_extract(j.value,'$.id') AND c.revision=json_extract(j.value,'$.revision') AND NEW.menu_event_id='unified-draft:'||c.event_id AND c.status IN ('Provisional','Confirmed')))
  OR EXISTS(SELECT 1 FROM ops_drinks_package_requests d,json_each(d.payload,'$.commercialWrite.rows') w
    WHERE NEW.menu_event_id='unified-draft:'||d.event_id
    AND NOT EXISTS(SELECT 1 FROM json_each(NEW.design_json,'$.commercialAcceptance.rows') j WHERE json_extract(j.value,'$.id')=json_extract(w.value,'$.id')))
 THEN RAISE(ABORT,'DRINKS_COMMERCIAL_STALE_CONTEXT') END;
 INSERT INTO ops_drinks_commercial_acceptance(commercial_id,accepted_revision,evidence_ref,recorded_by)
 SELECT c.id,c.revision,NEW.id,'client-portal'
 FROM ops_drinks_commercial c JOIN json_each(NEW.design_json,'$.commercialAcceptance.rows') j ON c.id=json_extract(j.value,'$.id')
 WHERE c.status='Provisional'
 ON CONFLICT(commercial_id,accepted_revision) DO NOTHING;
END;
