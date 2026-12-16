-- An existing invoice and credit can be attributed once. Preserve the billed
-- amounts, references and authorisation independently of the current charge.
CREATE TABLE IF NOT EXISTS ops_drinks_credit_match(
 request_id TEXT PRIMARY KEY REFERENCES ops_drinks_service_settlement(request_id),
 invoice_id TEXT NOT NULL UNIQUE REFERENCES ops_finance_ledger(id),
 credit_id TEXT NOT NULL UNIQUE REFERENCES ops_finance_ledger(id),
 prior_revision INTEGER NOT NULL, extra_revision INTEGER NOT NULL,
 prior_net INTEGER NOT NULL, prior_vat_rate INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS ops_match_no_update BEFORE UPDATE ON ops_drinks_credit_match BEGIN SELECT RAISE(ABORT,'DRINKS_MATCH_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_match_no_delete BEFORE DELETE ON ops_drinks_credit_match BEGIN SELECT RAISE(ABORT,'DRINKS_MATCH_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_matched_ledger_no_update BEFORE UPDATE ON ops_finance_ledger
 WHEN EXISTS(SELECT 1 FROM ops_drinks_credit_match WHERE invoice_id=OLD.id OR credit_id=OLD.id)
 BEGIN SELECT RAISE(ABORT,'DRINKS_MATCH_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_matched_ledger_no_delete BEFORE DELETE ON ops_finance_ledger
 WHEN EXISTS(SELECT 1 FROM ops_drinks_credit_match WHERE invoice_id=OLD.id OR credit_id=OLD.id)
 BEGIN SELECT RAISE(ABORT,'DRINKS_MATCH_IMMUTABLE'); END;

CREATE VIEW IF NOT EXISTS ops_drinks_issued_dispatch AS
 SELECT d.dispatch_key, json_extract(d.dispatch_key,'$[0]') AS order_id,
 d.state, EXISTS(SELECT 1 FROM ops_supplier_mail_snapshots s WHERE s.order_kind='Drinks'
 AND s.order_id=json_extract(d.dispatch_key,'$[0]') AND s.dispatch_key=d.dispatch_key) AS documented
 FROM po_mail_dispatch d WHERE d.state IN ('submitted','pending') AND json_valid(d.dispatch_key);
DROP TRIGGER IF EXISTS ops_drinks_billed_projection_guard;
CREATE TRIGGER IF NOT EXISTS ops_drinks_billed_projection_guard
BEFORE UPDATE ON ops_finance_extras
WHEN OLD.billing_status<>'Unbilled'
 AND EXISTS(SELECT 1 FROM ops_drinks_commercial_finance_link WHERE extra_id=OLD.id)
 AND (NEW.unit_sale_pence<>OLD.unit_sale_pence OR NEW.vat_basis_points<>OLD.vat_basis_points OR NEW.client_status<>OLD.client_status OR NEW.quantity<>OLD.quantity OR NEW.units<>OLD.units)
 AND NOT EXISTS(
  SELECT 1 FROM ops_drinks_credit_match m JOIN ops_drinks_service_settlement s ON s.request_id=m.request_id
  JOIN ops_drinks_commercial_finance_link l ON l.commercial_id=s.commercial_id AND l.extra_id=OLD.id AND l.line_kind='package'
  JOIN ops_drinks_commercial c ON c.id=l.commercial_id AND c.revision=m.prior_revision+1
  WHERE OLD.revision=m.extra_revision AND OLD.billing_status='Invoiced'
  AND NEW.vat_basis_points=OLD.vat_basis_points AND NEW.units=OLD.units AND NEW.quantity=OLD.quantity
  AND NEW.updated_by=s.actor AND NEW.event_id=s.event_id
  AND ((s.kind='cancel-all' AND c.status='Cancelled' AND NEW.unit_sale_pence=0 AND NEW.client_status='Rejected')
    OR (s.kind='discount-only' AND c.status='Confirmed' AND json(c.payload)=json_extract(s.next_draft,'$.commercialWrite.rows[0].payload')
     AND NEW.unit_sale_pence=json_extract(c.payload,'$.amounts.netPence') AND NEW.client_status='Accepted')))
BEGIN SELECT RAISE(ABORT,'DRINKS_BILLED_AMENDMENT_REQUIRES_FINANCE'); END;
DROP TRIGGER IF EXISTS ops_service_settlement_apply;
CREATE TRIGGER IF NOT EXISTS ops_service_settlement_apply AFTER INSERT ON ops_drinks_service_settlement
BEGIN
 INSERT INTO ops_drinks_credit_match(request_id,invoice_id,credit_id,prior_revision,extra_revision,prior_net,prior_vat_rate)
 SELECT NEW.request_id,i.id,k.id,c.revision,f.revision,f.unit_sale_pence,f.vat_basis_points
 FROM ops_drinks_service_application a
 JOIN ops_drinks_commercial c ON c.id=NEW.commercial_id AND c.event_id=a.event_id
 JOIN ops_drinks_commercial_finance_link l ON l.commercial_id=c.id AND l.line_kind='package'
 JOIN ops_finance_extras f ON f.id=l.extra_id AND f.billing_status='Invoiced'
 JOIN ops_finance_ledger i ON i.event_id=a.event_id AND i.entry_type='Invoice'
 JOIN ops_finance_ledger k ON k.event_id=a.event_id AND k.entry_type='Credit'
 WHERE a.request_id=NEW.request_id AND a.event_id=NEW.event_id
 AND i.id=json_extract(NEW.next_draft,'$.settlementProof.invoice.id')
 AND k.id=json_extract(NEW.next_draft,'$.settlementProof.credit.id')
 AND i.reference=json_extract(NEW.next_draft,'$.settlementProof.invoice.reference')
 AND k.reference=json_extract(NEW.next_draft,'$.settlementProof.credit.reference')
 AND trim(i.reference)<>'' AND trim(k.reference)<>'' AND trim(i.reference)<>trim(k.reference)
 AND k.entry_date>=i.entry_date
 AND i.amount_pence=json_extract(a.proposal,'$.originalPence')
 AND i.amount_pence-k.amount_pence=json_extract(a.proposal,'$.proposedPence')
 AND (SELECT COUNT(*) FROM ops_finance_ledger WHERE event_id=a.event_id AND entry_type IN ('Invoice','Credit'))=2
 AND NOT EXISTS(SELECT 1 FROM ops_mixer_invoice WHERE ledger_id=i.id)
 AND NOT EXISTS(SELECT 1 FROM ops_mixer_credit WHERE ledger_id=k.id);
 SELECT CASE WHEN NOT EXISTS(
 SELECT 1 FROM ops_drinks_service_application a
 JOIN ops_drinks_service_response r ON r.request_id=a.request_id AND r.proposal=a.proposal AND r.decision='Accepted'
 JOIN ops_drinks_commercial c ON c.event_id=a.event_id AND c.id=NEW.commercial_id AND c.status='Confirmed' AND c.classification='add-on'
 JOIN ops_drinks_pax_state pax ON pax.id=c.id AND pax.sync_status='Current'
 JOIN ops_drinks_commercial_finance_link l ON l.commercial_id=c.id AND l.line_kind='package'
 JOIN ops_finance_extras f ON f.id=l.extra_id AND f.event_id=a.event_id AND (f.billing_status='Unbilled' OR EXISTS(SELECT 1 FROM ops_drinks_credit_match WHERE request_id=NEW.request_id)) AND f.client_status='Accepted'
 WHERE a.event_id=NEW.event_id AND a.request_id=NEW.request_id AND a.planning_revision=NEW.planning_revision
 AND json_extract(a.proposal,'$.settlementScope')=NEW.kind
 AND json_extract(a.proposal,'$.originalPence')=json_extract(c.payload,'$.amounts.grossPence')
 AND json_extract(a.proposal,'$.proposedPence')=CASE WHEN NEW.kind='cancel-all' THEN 0 ELSE json_extract(NEW.next_draft,'$.commercialWrite.rows[0].payload.amounts.grossPence') END)
 OR (SELECT COUNT(*) FROM weekly_planning_po_links WHERE event_id=NEW.event_id)<>CASE WHEN json_extract(NEW.next_draft,'$.settlementReview.orderId') IS NULL THEN 0 ELSE 1 END
 OR EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=NEW.event_id AND (status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL))
 OR EXISTS(SELECT 1 FROM ops_finance_extras x WHERE x.event_id=NEW.event_id AND x.category IN ('Drinks','Package Upgrade') AND x.client_status<>'Rejected' AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial_finance_link l WHERE l.extra_id=x.id AND l.commercial_id=NEW.commercial_id AND l.line_kind='package'))
 OR NOT EXISTS(SELECT 1 FROM ops_drinks_reconciliation b WHERE b.id=NEW.commercial_id
  AND (b.invoice_review=0 OR EXISTS(SELECT 1 FROM ops_drinks_credit_match WHERE request_id=NEW.request_id)) AND b.other_payments=0 AND b.received>=b.refunded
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
 AND NOT EXISTS(SELECT 1 FROM manual_whatsapp_status m,json_each(m.event_ids) j WHERE m.document_kind='drinks' AND j.value=po_orders.id)
 AND NOT EXISTS(SELECT 1 FROM ops_drinks_issued_dispatch d WHERE d.order_id=po_orders.id AND
   (d.state<>'submitted' OR d.documented=0 OR NOT EXISTS(SELECT 1 FROM json_each(NEW.next_draft,'$.settlementProof.acks') j
    WHERE json_extract(j.value,'$.key')=d.dispatch_key AND length(trim(json_extract(j.value,'$.evidence'))) BETWEEN 1 AND 250)))
 AND (SELECT count(*) FROM ops_drinks_issued_dispatch WHERE order_id=po_orders.id)=COALESCE(json_array_length(NEW.next_draft,'$.settlementProof.acks'),0)
 AND NOT EXISTS(SELECT 1 FROM ops_supplier_mail_snapshots s WHERE s.order_kind='Drinks' AND s.order_id=po_orders.id
  AND NOT EXISTS(SELECT 1 FROM ops_drinks_issued_dispatch d WHERE d.order_id=po_orders.id AND d.dispatch_key=s.dispatch_key AND d.state='submitted'));
 SELECT CASE WHEN json_extract(NEW.next_draft,'$.settlementReview.orderId') IS NOT NULL AND changes()<>1 THEN RAISE(ABORT,'DRINKS_SETTLEMENT_ORDER_REVIEW') END;
 UPDATE ops_drinks_commercial SET status='Cancelled',revision=revision+1,updated_by=NEW.actor,updated_at=NEW.applied_at WHERE id=NEW.commercial_id AND NEW.kind='cancel-all';
 UPDATE ops_finance_extras SET billing_status='Credited',revision=revision+1,updated_at=NEW.applied_at,updated_by=NEW.actor
 WHERE NEW.kind='cancel-all' AND EXISTS(SELECT 1 FROM ops_drinks_credit_match WHERE request_id=NEW.request_id)
 AND id=(SELECT extra_id FROM ops_drinks_commercial_finance_link WHERE commercial_id=NEW.commercial_id AND line_kind='package');
 UPDATE ops_drinks_package_requests SET payload=json_remove(NEW.next_draft,'$.settlementProof'),revision=revision+1,updated_by=NEW.actor WHERE event_id=NEW.event_id AND revision=NEW.draft_revision;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'DRINKS_SETTLEMENT_CONFLICT') END;
 UPDATE weekly_planning_state SET payload=json_set(payload,'$.events['||(SELECT j.key FROM json_each(weekly_planning_state.payload,'$.events') j WHERE json_extract(j.value,'$.id')=NEW.event_id)||']',json(NEW.next_event)),revision=revision+1,updated_by=NEW.actor,updated_at=NEW.applied_at WHERE singleton=1 AND revision=NEW.planning_revision;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'DRINKS_SETTLEMENT_CONFLICT') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM ops_drinks_commercial c JOIN ops_drinks_commercial_finance_link l ON l.commercial_id=c.id AND l.line_kind='package' JOIN ops_finance_extras f ON f.id=l.extra_id
 WHERE c.id=NEW.commercial_id AND ((NEW.kind='cancel-all' AND c.status='Cancelled' AND f.client_status='Rejected' AND f.unit_sale_pence=0)
 OR (NEW.kind='discount-only' AND c.status='Confirmed' AND f.client_status='Accepted' AND f.unit_sale_pence=json_extract(c.payload,'$.amounts.netPence') AND json(c.payload)=json_extract(NEW.next_draft,'$.commercialWrite.rows[0].payload'))))
 THEN RAISE(ABORT,'DRINKS_SETTLEMENT_CONFLICT') END;
END;

