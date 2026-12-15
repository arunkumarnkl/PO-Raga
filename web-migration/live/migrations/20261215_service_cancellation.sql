-- Cancel the full provisional service in the same SQL statement as its draft.
-- Existing Finance projection triggers reverse the unbilled charge. No refund
-- is inferred and no purchase order, acceptance or historical row is deleted.
CREATE TABLE IF NOT EXISTS ops_alcohol_service_cancellation_history (
 event_id TEXT NOT NULL,
 draft_revision INTEGER NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 actor_id TEXT NOT NULL,
 recorded_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(event_id,draft_revision)
);
CREATE TRIGGER IF NOT EXISTS ops_alcohol_service_cancellation_history_no_update BEFORE UPDATE ON ops_alcohol_service_cancellation_history
BEGIN SELECT RAISE(ABORT,'ALCOHOL_SERVICE_HISTORY_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_alcohol_service_cancellation_history_no_delete BEFORE DELETE ON ops_alcohol_service_cancellation_history
BEGIN SELECT RAISE(ABORT,'ALCOHOL_SERVICE_HISTORY_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_alcohol_service_cancel BEFORE UPDATE OF payload ON ops_drinks_package_requests
WHEN json_extract(NEW.payload,'$.serviceCancellation.version')=1
BEGIN
 SELECT CASE WHEN json_type(OLD.payload,'$.alcoholService') IS NOT 'object'
 OR json_extract(NEW.payload,'$.serviceCancellation.draftRevision') IS NOT OLD.revision
 OR NEW.revision<>OLD.revision+1
 OR json_extract(NEW.payload,'$.serviceCancellation.prior') IS NOT json(OLD.payload)
 OR json_extract(NEW.payload,'$.serviceCancellation.planningRevision') IS NOT (SELECT revision FROM weekly_planning_state WHERE singleton=1)
 OR json_extract(NEW.payload,'$.masterRevision') IS NOT COALESCE((SELECT revision FROM ops_drinks_package_master WHERE singleton=1),0)
 OR json_extract(OLD.payload,'$.masterRevision') IS NOT json_extract(NEW.payload,'$.masterRevision')
 OR length(trim(COALESCE(json_extract(NEW.payload,'$.serviceCancellation.reason'),''))) NOT BETWEEN 1 AND 500
 OR json_type(NEW.payload,'$.alcoholService') IS NOT NULL
 OR json_type(NEW.payload,'$.commercialWrite') IS NOT NULL
 OR json_type(NEW.payload,'$.selection.alcohol') IS NOT 'null'
 OR json_array_length(NEW.payload,'$.selection.soft') IS NOT 0
 OR json_array_length(NEW.payload,'$.selection.special') IS NOT 0
 OR json_array_length(NEW.payload,'$.customRecipes') IS NOT 0
 OR json_array_length(NEW.payload,'$.priceOverrides') IS NOT 0
 OR json_extract(NEW.payload,'$.shareWithClient') IS NOT 0
 OR EXISTS(SELECT 1 FROM weekly_planning_state w,json_each(w.payload,'$.events') v WHERE w.singleton=1 AND json_extract(v.value,'$.id')=OLD.event_id AND json_type(v.value,'$.approvedDrinksPackages')='object')
 OR EXISTS(SELECT 1 FROM weekly_planning_po_links WHERE event_id=OLD.event_id)
 OR EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=OLD.event_id AND (status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL))
 OR EXISTS(SELECT 1 FROM ops_mixer_upgrade_draft WHERE event_id=OLD.event_id AND status<>'Cancelled')
 THEN RAISE(ABORT,'ALCOHOL_SERVICE_CANCELLATION_REVIEW_REQUIRED') END;

 SELECT CASE WHEN json_array_length(NEW.payload,'$.serviceCancellation.rows') IS NOT json_array_length(OLD.payload,'$.commercialWrite.rows')
 OR COALESCE(json_array_length(NEW.payload,'$.serviceCancellation.rows'),0)=0
 OR (SELECT COUNT(*) FROM ops_drinks_commercial WHERE event_id=OLD.event_id AND status<>'Cancelled')<>json_array_length(NEW.payload,'$.serviceCancellation.rows')
 OR EXISTS(SELECT 1 FROM ops_drinks_commercial c WHERE c.event_id=OLD.event_id AND c.status<>'Cancelled' AND (
 c.status<>'Provisional'
 OR NOT EXISTS(SELECT 1 FROM json_each(NEW.payload,'$.serviceCancellation.rows') j WHERE json_extract(j.value,'$.id')=c.id AND json_extract(j.value,'$.revision')=c.revision)
 OR NOT EXISTS(SELECT 1 FROM json_each(OLD.payload,'$.commercialWrite.rows') j WHERE json_extract(j.value,'$.id')=c.id AND json_extract(j.value,'$.packageId')=c.package_id AND json_extract(j.value,'$.payload')=json(c.payload))
 OR EXISTS(SELECT 1 FROM ops_drinks_commercial_history h WHERE h.commercial_id=c.id AND h.status='Confirmed')
 OR EXISTS(SELECT 1 FROM ops_drinks_payment_allocation p WHERE p.commercial_id=c.id)
 OR EXISTS(SELECT 1 FROM ops_drinks_commercial_finance_link l JOIN ops_finance_extras e ON e.id=l.extra_id WHERE l.commercial_id=c.id AND e.billing_status<>'Unbilled')
 ))
 THEN RAISE(ABORT,'ALCOHOL_SERVICE_CANCELLATION_REVIEW_REQUIRED') END;

 INSERT INTO ops_alcohol_service_cancellation_history(event_id,draft_revision,payload,actor_id)
 VALUES(OLD.event_id,OLD.revision,json_extract(NEW.payload,'$.serviceCancellation'),NEW.updated_by);
 UPDATE ops_drinks_commercial SET status='Cancelled',
 payload=json_set(payload,'$.cancellation',json_object('reason',json_extract(NEW.payload,'$.serviceCancellation.reason'),'previousRevision',revision,'serviceDraftRevision',OLD.revision)),
 revision=revision+1,updated_by=NEW.updated_by,updated_at=unixepoch()
 WHERE event_id=OLD.event_id AND status='Provisional';
END;
