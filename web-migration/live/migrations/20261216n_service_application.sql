-- One accepted decision produces one pair of work items. Only date-only
-- rebookings can also revise a draft sheet and an unissued drinks order.
CREATE TABLE IF NOT EXISTS ops_drinks_service_application(
 request_id TEXT PRIMARY KEY REFERENCES ops_drinks_service_response(request_id),
 event_id TEXT NOT NULL, proposal TEXT NOT NULL, actor TEXT NOT NULL,
 planning_revision INTEGER NOT NULL, task_note TEXT NOT NULL,
 event_index INTEGER, next_event TEXT, order_id TEXT, prior_stamp TEXT, next_stamp TEXT,
 created_at INTEGER NOT NULL DEFAULT(unixepoch()),
 CHECK((event_index IS NULL AND next_event IS NULL AND order_id IS NULL) OR
 (event_index IS NOT NULL AND event_index>=0 AND next_event IS NOT NULL AND json_valid(next_event) AND
 json_extract(next_event,'$.id') IS event_id AND json_extract(proposal,'$.kind') IS 'Rebooking'
 AND json_extract(proposal,'$.proposedDate') IS NOT NULL AND json_extract(proposal,'$.deltaPence') IS 0 AND json_extract(next_event,'$.date') IS json_extract(proposal,'$.proposedDate')))
);
CREATE TRIGGER IF NOT EXISTS ops_service_application_guard BEFORE INSERT ON ops_drinks_service_application
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM ops_drinks_service_response r JOIN ops_drinks_service_proposal p ON p.request_id=r.request_id
 WHERE r.request_id=NEW.request_id AND r.decision='Accepted' AND r.proposal=NEW.proposal AND p.payload=NEW.proposal AND p.event_id=NEW.event_id)
 OR (SELECT count(*) FROM ops_event_custom_task WHERE event_id=NEW.event_id)>=100
 OR (SELECT count(*) FROM ops_finance_custom_task WHERE event_id=NEW.event_id)>=100
 THEN RAISE(ABORT,'SERVICE_APPLICATION_REVIEW_REQUIRED') END;
END;
CREATE TRIGGER IF NOT EXISTS ops_service_application_tasks AFTER INSERT ON ops_drinks_service_application
BEGIN
 INSERT INTO ops_finance_custom_task(event_id,id,revision,title,note,due_date,status,created_by,updated_by)
 VALUES(NEW.event_id,NEW.request_id,1,'Reconcile drinks charges · '||json_extract(NEW.proposal,'$.kind'),NEW.task_note,NULL,'pending',NEW.actor,NEW.actor);
 INSERT INTO ops_event_custom_task(event_id,id,revision,title,note,due_date,status,created_by,updated_by)
 VALUES(NEW.event_id,NEW.request_id,1,CASE WHEN NEW.next_event IS NULL THEN 'Apply accepted drinks change · '||json_extract(NEW.proposal,'$.kind') ELSE 'Check rebooked staffing, service and supplier dates' END,NEW.task_note,NULL,'pending',NEW.actor,NEW.actor);
END;
CREATE TRIGGER IF NOT EXISTS ops_service_application_date AFTER INSERT ON ops_drinks_service_application
WHEN NEW.next_event IS NOT NULL
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=NEW.event_id AND (status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL
 OR COALESCE(json_extract(payload,'$.eventInfo.date'),json_extract(NEW.proposal,'$.date'))<>json_extract(NEW.proposal,'$.date')))
 THEN RAISE(ABORT,'SERVICE_SHEET_REVIEW_REQUIRED') END;
 UPDATE weekly_planning_state SET payload=json_set(payload,'$.events['||NEW.event_index||']',json(NEW.next_event)),revision=revision+1,updated_by=NEW.actor,updated_at=NEW.created_at
 WHERE singleton=1 AND revision=NEW.planning_revision AND json_extract(payload,'$.events['||NEW.event_index||'].id')=NEW.event_id
 AND json_extract(payload,'$.events['||NEW.event_index||'].date')=json_extract(NEW.proposal,'$.date');
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'SERVICE_PLANNING_CONFLICT') END;
 UPDATE ops_event_sheet SET payload=json_set(payload,'$.eventInfo.date',json_extract(NEW.proposal,'$.proposedDate')),revision=revision+1,updated_by=NEW.actor,updated_at=NEW.created_at WHERE event_id=NEW.event_id;
END;
CREATE TRIGGER IF NOT EXISTS ops_service_application_order AFTER INSERT ON ops_drinks_service_application
WHEN NEW.order_id IS NOT NULL
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM po_mail_dispatch WHERE state IN ('pending','submitted') AND CASE WHEN json_valid(dispatch_key) THEN json_extract(dispatch_key,'$[0]')=NEW.order_id ELSE 0 END)
 OR EXISTS(SELECT 1 FROM manual_whatsapp_status m,json_each(m.event_ids) j WHERE m.document_kind='drinks' AND j.value=NEW.order_id)
 OR EXISTS(SELECT 1 FROM ops_supplier_mail_snapshots WHERE order_kind='Drinks' AND order_id=NEW.order_id)
 THEN RAISE(ABORT,'SERVICE_SUPPLIER_REVIEW_REQUIRED') END;
 UPDATE po_orders SET event_date=json_extract(NEW.proposal,'$.proposedDate'),
 plan_json=json_set(plan_json,'$.eventDate',json_extract(NEW.proposal,'$.proposedDate'),'$.deliveryDate',json_extract(NEW.proposal,'$.proposedDate'),'$.planningInputStamp',NEW.next_stamp),
 revision=revision+1,updated_at=NEW.created_at WHERE id=NEW.order_id AND status='Draft' AND event_date=json_extract(NEW.proposal,'$.date')
 AND json_extract(plan_json,'$.planningEventId')=NEW.event_id AND json_extract(plan_json,'$.planningInputStamp')=NEW.prior_stamp;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'SERVICE_ORDER_CONFLICT') END;
 INSERT INTO po_order_revisions(order_id,revision,changed_by,plan_json,snapshot_json,changed_at)
 SELECT id,revision,NEW.actor,plan_json,snapshot_json,NEW.created_at FROM po_orders WHERE id=NEW.order_id;
 UPDATE weekly_planning_po_links SET input_stamp=NEW.next_stamp WHERE event_id=NEW.event_id AND order_id=NEW.order_id AND input_stamp=NEW.prior_stamp;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'SERVICE_ORDER_CONFLICT') END;
END;
CREATE TRIGGER IF NOT EXISTS ops_service_application_no_update BEFORE UPDATE ON ops_drinks_service_application BEGIN SELECT RAISE(ABORT,'SERVICE_APPLICATION_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_service_application_no_delete BEFORE DELETE ON ops_drinks_service_application BEGIN SELECT RAISE(ABORT,'SERVICE_APPLICATION_IMMUTABLE'); END;
