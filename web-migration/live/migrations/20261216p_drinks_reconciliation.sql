-- Totals are per charge. Invoice and credit entries without a charge allocation
-- are flagged for Finance review and never subtracted from individual receipts.
CREATE VIEW IF NOT EXISTS ops_drinks_reconciliation AS
SELECT c.id,c.event_id,c.revision,c.status,json_extract(c.payload,'$.amounts.grossPence') AS gross,
 f.billing_status AS billing,
 COALESCE((SELECT SUM(l.amount_pence) FROM ops_drinks_payment_allocation a JOIN ops_finance_ledger l ON l.id=a.ledger_id WHERE a.commercial_id=c.id),0) AS received,
 COALESCE((SELECT SUM(r.amount_pence) FROM ops_drinks_payment_allocation a JOIN ops_drinks_payment_refund r ON r.ledger_id=a.ledger_id WHERE a.commercial_id=c.id),0) AS refunded,
 EXISTS(SELECT 1 FROM ops_finance_ledger l WHERE l.event_id=c.event_id AND l.entry_type IN ('Invoice','Credit')) AS invoice_review,
 EXISTS(SELECT 1 FROM ops_finance_ledger l WHERE l.event_id=c.event_id AND l.entry_type='Payment'
 AND NOT EXISTS(SELECT 1 FROM ops_drinks_payment_allocation a WHERE a.ledger_id=l.id AND a.commercial_id=c.id)) AS other_payments
FROM ops_drinks_commercial c
LEFT JOIN ops_drinks_commercial_finance_link k ON k.commercial_id=c.id AND k.line_kind='package'
LEFT JOIN ops_finance_extras f ON f.id=k.extra_id AND f.event_id=c.event_id;

DROP TRIGGER IF EXISTS ops_service_settlement_apply;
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
 OR (SELECT COUNT(*) FROM weekly_planning_po_links WHERE event_id=NEW.event_id)<>CASE WHEN json_extract(NEW.next_draft,'$.settlementReview.orderId') IS NULL THEN 0 ELSE 1 END
 OR EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=NEW.event_id AND (status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL))
 OR EXISTS(SELECT 1 FROM ops_finance_extras x WHERE x.event_id=NEW.event_id AND x.category IN ('Drinks','Package Upgrade') AND x.client_status<>'Rejected' AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial_finance_link l WHERE l.extra_id=x.id AND l.commercial_id=NEW.commercial_id AND l.line_kind='package'))
 OR NOT EXISTS(SELECT 1 FROM ops_drinks_reconciliation b WHERE b.id=NEW.commercial_id
  AND b.invoice_review=0 AND b.other_payments=0 AND b.received>=b.refunded
  AND b.received=json_extract(NEW.next_draft,'$.settlementReview.received')
  AND b.refunded=json_extract(NEW.next_draft,'$.settlementReview.refunded'))
 OR EXISTS(SELECT 1 FROM ops_mixer_upgrade_draft WHERE event_id=NEW.event_id AND status<>'Cancelled')

 THEN RAISE(ABORT,'DRINKS_SETTLEMENT_REVIEW_REQUIRED') END;
 -- The order and Finance change share this statement and roll back together.
 UPDATE po_orders SET status='Cancelled',updated_at=NEW.applied_at
 WHERE NEW.kind='cancel-all' AND status='Draft'
 AND id=json_extract(NEW.next_draft,'$.settlementReview.orderId')
 AND revision=json_extract(NEW.next_draft,'$.settlementReview.orderRevision')
 AND json_extract(plan_json,'$.planningEventId')=NEW.event_id
 AND EXISTS(SELECT 1 FROM weekly_planning_po_links l WHERE l.order_id=po_orders.id AND l.event_id=NEW.event_id
 AND l.input_stamp=json_extract(po_orders.plan_json,'$.planningInputStamp'))
 AND NOT EXISTS(SELECT 1 FROM po_mail_dispatch d WHERE d.state IN ('pending','submitted') AND CASE WHEN json_valid(d.dispatch_key) THEN json_extract(d.dispatch_key,'$[0]')=po_orders.id ELSE 0 END)
 AND NOT EXISTS(SELECT 1 FROM manual_whatsapp_status m,json_each(m.event_ids) j WHERE m.document_kind='drinks' AND j.value=po_orders.id)
 AND NOT EXISTS(SELECT 1 FROM ops_supplier_mail_snapshots s WHERE s.order_kind='Drinks' AND s.order_id=po_orders.id);
 SELECT CASE WHEN json_extract(NEW.next_draft,'$.settlementReview.orderId') IS NOT NULL AND changes()<>1 THEN RAISE(ABORT,'DRINKS_SETTLEMENT_ORDER_REVIEW') END;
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

-- Restoring the cancelled PO alone would resurrect a package with no charge.
CREATE TRIGGER IF NOT EXISTS ops_drinks_cancelled_order_restore_guard
BEFORE UPDATE OF status ON po_orders
WHEN OLD.status='Cancelled' AND NEW.status='Draft'
 AND EXISTS(SELECT 1 FROM ops_drinks_service_settlement s WHERE s.kind='cancel-all'
 AND json_extract(s.next_draft,'$.settlementReview.orderId')=OLD.id)
BEGIN SELECT RAISE(ABORT,'DRINKS_SETTLEMENT_REBOOKING_REQUIRED'); END;
