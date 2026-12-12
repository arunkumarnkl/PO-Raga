-- Atomic managed draft save: commercial rows and Finance projections commit or roll back with the package draft.
CREATE TRIGGER IF NOT EXISTS ops_drinks_draft_commercial_insert
AFTER INSERT ON ops_drinks_package_requests
BEGIN
 SELECT CASE WHEN json_extract(NEW.payload,'$.commercialWrite.version') IS NOT 1
  AND EXISTS(SELECT 1 FROM ops_drinks_commercial WHERE event_id=NEW.event_id AND status<>'Cancelled')
  THEN RAISE(ABORT,'DRINKS_COMMERCIAL_SAVE_REQUIRED') END;
 SELECT CASE WHEN json_extract(NEW.payload,'$.commercialWrite.version')=1 AND (
  json_extract(NEW.payload,'$.commercialWrite.draftRevision') IS NOT NEW.revision
  OR json_extract(NEW.payload,'$.commercialWrite.planningRevision') IS NOT (SELECT revision FROM weekly_planning_state WHERE singleton=1)
  OR json_extract(NEW.payload,'$.masterRevision') IS NOT COALESCE((SELECT revision FROM ops_drinks_package_master WHERE singleton=1),0)
  OR EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=NEW.event_id AND (status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL))
 ) THEN RAISE(ABORT,'DRINKS_COMMERCIAL_STALE_CONTEXT') END;
 SELECT CASE WHEN json_extract(NEW.payload,'$.commercialWrite.version')=1 AND EXISTS(
  SELECT 1 FROM json_each(NEW.payload,'$.commercialWrite.rows') j
  WHERE json_extract(j.value,'$.expectedRevision') IS NOT COALESCE((SELECT c.revision FROM ops_drinks_commercial c WHERE c.event_id=NEW.event_id AND c.scope_type=json_extract(j.value,'$.type') AND c.scope_slot=json_extract(j.value,'$.slot')),0)
 ) THEN RAISE(ABORT,'DRINKS_COMMERCIAL_REVISION_CONFLICT') END;
 SELECT CASE WHEN json_extract(NEW.payload,'$.commercialWrite.version')=1 AND EXISTS(
  SELECT 1 FROM ops_drinks_commercial c WHERE c.event_id=NEW.event_id AND c.status<>'Cancelled'
  AND NOT EXISTS(SELECT 1 FROM json_each(NEW.payload,'$.commercialWrite.rows') j WHERE c.scope_type=json_extract(j.value,'$.type') AND c.scope_slot=json_extract(j.value,'$.slot'))
 ) THEN RAISE(ABORT,'DRINKS_COMMERCIAL_REMOVAL_REVIEW_REQUIRED') END;
 INSERT INTO ops_drinks_commercial(id,event_id,scope_type,scope_slot,package_id,classification,status,payload,revision,updated_by)
 SELECT json_extract(j.value,'$.id'),NEW.event_id,json_extract(j.value,'$.type'),json_extract(j.value,'$.slot'),json_extract(j.value,'$.packageId'),json_extract(j.value,'$.payload.terms.classification'),json_extract(j.value,'$.status'),json_extract(j.value,'$.payload'),1,NEW.updated_by
 FROM json_each(NEW.payload,'$.commercialWrite.rows') j
 WHERE json_extract(NEW.payload,'$.commercialWrite.version')=1
 ON CONFLICT(event_id,scope_type,scope_slot) DO UPDATE SET package_id=excluded.package_id,classification=excluded.classification,status=excluded.status,payload=excluded.payload,revision=ops_drinks_commercial.revision+1,updated_by=excluded.updated_by,updated_at=unixepoch()
 WHERE ops_drinks_commercial.package_id IS NOT excluded.package_id OR ops_drinks_commercial.status IS NOT excluded.status OR ops_drinks_commercial.payload IS NOT excluded.payload;
END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_draft_commercial_update
AFTER UPDATE ON ops_drinks_package_requests
BEGIN
 SELECT CASE WHEN json_extract(NEW.payload,'$.commercialWrite.version') IS NOT 1
  AND EXISTS(SELECT 1 FROM ops_drinks_commercial WHERE event_id=NEW.event_id AND status<>'Cancelled')
  THEN RAISE(ABORT,'DRINKS_COMMERCIAL_SAVE_REQUIRED') END;
 SELECT CASE WHEN json_extract(NEW.payload,'$.commercialWrite.version')=1 AND (
  json_extract(NEW.payload,'$.commercialWrite.draftRevision') IS NOT NEW.revision
  OR json_extract(NEW.payload,'$.commercialWrite.planningRevision') IS NOT (SELECT revision FROM weekly_planning_state WHERE singleton=1)
  OR json_extract(NEW.payload,'$.masterRevision') IS NOT COALESCE((SELECT revision FROM ops_drinks_package_master WHERE singleton=1),0)
  OR EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=NEW.event_id AND (status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL))
 ) THEN RAISE(ABORT,'DRINKS_COMMERCIAL_STALE_CONTEXT') END;
 SELECT CASE WHEN json_extract(NEW.payload,'$.commercialWrite.version')=1 AND EXISTS(
  SELECT 1 FROM json_each(NEW.payload,'$.commercialWrite.rows') j
  WHERE json_extract(j.value,'$.expectedRevision') IS NOT COALESCE((SELECT c.revision FROM ops_drinks_commercial c WHERE c.event_id=NEW.event_id AND c.scope_type=json_extract(j.value,'$.type') AND c.scope_slot=json_extract(j.value,'$.slot')),0)
 ) THEN RAISE(ABORT,'DRINKS_COMMERCIAL_REVISION_CONFLICT') END;
 SELECT CASE WHEN json_extract(NEW.payload,'$.commercialWrite.version')=1 AND EXISTS(
  SELECT 1 FROM ops_drinks_commercial c WHERE c.event_id=NEW.event_id AND c.status<>'Cancelled'
  AND NOT EXISTS(SELECT 1 FROM json_each(NEW.payload,'$.commercialWrite.rows') j WHERE c.scope_type=json_extract(j.value,'$.type') AND c.scope_slot=json_extract(j.value,'$.slot'))
 ) THEN RAISE(ABORT,'DRINKS_COMMERCIAL_REMOVAL_REVIEW_REQUIRED') END;
 INSERT INTO ops_drinks_commercial(id,event_id,scope_type,scope_slot,package_id,classification,status,payload,revision,updated_by)
 SELECT json_extract(j.value,'$.id'),NEW.event_id,json_extract(j.value,'$.type'),json_extract(j.value,'$.slot'),json_extract(j.value,'$.packageId'),json_extract(j.value,'$.payload.terms.classification'),json_extract(j.value,'$.status'),json_extract(j.value,'$.payload'),1,NEW.updated_by
 FROM json_each(NEW.payload,'$.commercialWrite.rows') j
 WHERE json_extract(NEW.payload,'$.commercialWrite.version')=1
 ON CONFLICT(event_id,scope_type,scope_slot) DO UPDATE SET package_id=excluded.package_id,classification=excluded.classification,status=excluded.status,payload=excluded.payload,revision=ops_drinks_commercial.revision+1,updated_by=excluded.updated_by,updated_at=unixepoch()
 WHERE ops_drinks_commercial.package_id IS NOT excluded.package_id OR ops_drinks_commercial.status IS NOT excluded.status OR ops_drinks_commercial.payload IS NOT excluded.payload;
END;
