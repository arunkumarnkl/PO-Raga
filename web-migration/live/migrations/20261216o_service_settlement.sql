-- Finance approval of explicitly classified, accepted and unbilled changes.
CREATE TABLE IF NOT EXISTS ops_drinks_service_settlement(
 request_id TEXT PRIMARY KEY REFERENCES ops_drinks_service_application(request_id),
 event_id TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('cancel-all','discount-only')),
 actor TEXT NOT NULL, commercial_id TEXT NOT NULL, draft_revision INTEGER NOT NULL,
 planning_revision INTEGER NOT NULL, next_draft TEXT NOT NULL CHECK(json_valid(next_draft)),
 next_event TEXT NOT NULL CHECK(json_valid(next_event) AND json_extract(next_event,'$.id') IS event_id),
 applied_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TRIGGER IF NOT EXISTS ops_service_settlement_apply AFTER INSERT ON ops_drinks_service_settlement
BEGIN
 SELECT CASE WHEN NOT EXISTS(
 SELECT 1 FROM ops_drinks_service_application a
 JOIN ops_drinks_service_response r ON r.request_id=a.request_id AND r.proposal=a.proposal AND r.decision='Accepted'
 JOIN ops_drinks_commercial c ON c.event_id=a.event_id AND c.id=NEW.commercial_id AND c.status='Confirmed' AND c.classification='add-on'
 JOIN ops_drinks_pax_state pax ON pax.id=c.id AND pax.sync_status='Current'
 JOIN ops_drinks_commercial_finance_link l ON l.commercial_id=c.id AND l.line_kind='package'
 JOIN ops_finance_extras f ON f.id=l.extra_id AND f.event_id=a.event_id AND f.billing_status='Unbilled' AND f.client_status='Accepted'
 WHERE a.event_id=NEW.event_id AND a.request_id=NEW.request_id AND a.planning_revision=NEW.planning_revision
 AND json_extract(a.proposal,'$.settlementScope')=NEW.kind
 AND json_extract(a.proposal,'$.originalPence')=json_extract(c.payload,'$.amounts.grossPence')
 AND json_extract(a.proposal,'$.proposedPence')=CASE WHEN NEW.kind='cancel-all' THEN 0 ELSE json_extract(NEW.next_draft,'$.commercialWrite.rows[0].payload.amounts.grossPence') END)
 OR EXISTS(SELECT 1 FROM weekly_planning_po_links WHERE event_id=NEW.event_id)
 OR EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=NEW.event_id AND (status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL))
 OR EXISTS(SELECT 1 FROM ops_finance_extras x WHERE x.event_id=NEW.event_id AND x.category IN ('Drinks','Package Upgrade') AND x.client_status<>'Rejected' AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial_finance_link l WHERE l.extra_id=x.id AND l.commercial_id=NEW.commercial_id AND l.line_kind='package'))
 OR EXISTS(SELECT 1 FROM ops_finance_ledger WHERE event_id=NEW.event_id AND entry_type IN ('Invoice','Credit','Payment'))
 OR EXISTS(SELECT 1 FROM ops_mixer_upgrade_draft WHERE event_id=NEW.event_id AND status<>'Cancelled')
 OR EXISTS(SELECT 1 FROM ops_drinks_payment_allocation WHERE commercial_id=NEW.commercial_id)
 THEN RAISE(ABORT,'DRINKS_SETTLEMENT_REVIEW_REQUIRED') END;
 UPDATE ops_drinks_commercial SET status='Cancelled',revision=revision+1,updated_by=NEW.actor,updated_at=NEW.applied_at WHERE id=NEW.commercial_id AND NEW.kind='cancel-all';
 UPDATE ops_drinks_package_requests SET payload=NEW.next_draft,revision=revision+1,updated_by=NEW.actor WHERE event_id=NEW.event_id AND revision=NEW.draft_revision;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'DRINKS_SETTLEMENT_CONFLICT') END;
 UPDATE weekly_planning_state SET payload=json_set(payload,'$.events['||(SELECT j.key FROM json_each(weekly_planning_state.payload,'$.events') j WHERE json_extract(j.value,'$.id')=NEW.event_id)||']',json(NEW.next_event)),revision=revision+1,updated_by=NEW.actor,updated_at=NEW.applied_at WHERE singleton=1 AND revision=NEW.planning_revision;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'DRINKS_SETTLEMENT_CONFLICT') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM ops_drinks_commercial c JOIN ops_drinks_commercial_finance_link l ON l.commercial_id=c.id AND l.line_kind='package' JOIN ops_finance_extras f ON f.id=l.extra_id
 WHERE c.id=NEW.commercial_id AND ((NEW.kind='cancel-all' AND c.status='Cancelled' AND f.client_status='Rejected' AND f.unit_sale_pence=0)
 OR (NEW.kind='discount-only' AND c.status='Confirmed' AND f.client_status='Accepted' AND f.unit_sale_pence=json_extract(c.payload,'$.amounts.netPence') AND json(c.payload)=json_extract(NEW.next_draft,'$.commercialWrite.rows[0].payload'))))
 THEN RAISE(ABORT,'DRINKS_SETTLEMENT_CONFLICT') END;
END;
CREATE TRIGGER IF NOT EXISTS ops_service_settlement_no_update BEFORE UPDATE ON ops_drinks_service_settlement BEGIN SELECT RAISE(ABORT,'DRINKS_SETTLEMENT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_service_settlement_no_delete BEFORE DELETE ON ops_drinks_service_settlement BEGIN SELECT RAISE(ABORT,'DRINKS_SETTLEMENT_IMMUTABLE'); END;
