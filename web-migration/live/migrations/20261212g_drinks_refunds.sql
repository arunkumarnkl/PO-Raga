-- A refund records money actually returned against a previously allocated receipt.
-- It is not an invoice credit and cannot exceed the overpayment or original receipt.
CREATE TABLE IF NOT EXISTS ops_drinks_payment_refund (
 id TEXT PRIMARY KEY,
 ledger_id TEXT NOT NULL REFERENCES ops_drinks_payment_allocation(ledger_id),
 amount_pence INTEGER NOT NULL CHECK(amount_pence>0 AND amount_pence<=1000000000),
 reference TEXT NOT NULL UNIQUE CHECK(length(trim(reference))>0),
 entry_date TEXT NOT NULL CHECK(entry_date GLOB '????-??-??'),
 reason TEXT NOT NULL CHECK(length(trim(reason))>0),
 charge_revision INTEGER NOT NULL,
 recorded_by TEXT NOT NULL,
 recorded_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS ops_drinks_refund_receipt ON ops_drinks_payment_refund(ledger_id);
CREATE TRIGGER IF NOT EXISTS ops_drinks_refund_guard
BEFORE INSERT ON ops_drinks_payment_refund
BEGIN
 SELECT CASE WHEN NOT EXISTS(
 SELECT 1 FROM ops_drinks_payment_allocation a JOIN ops_finance_ledger l ON l.id=a.ledger_id JOIN ops_drinks_commercial c ON c.id=a.commercial_id
 WHERE a.ledger_id=NEW.ledger_id AND c.revision=NEW.charge_revision AND c.status IN ('Confirmed','Cancelled')
 AND NOT EXISTS(SELECT 1 FROM ops_drinks_pax_state s WHERE s.id=c.id AND s.sync_status<>'Current')
 AND NEW.amount_pence<=l.amount_pence-COALESCE((SELECT SUM(r.amount_pence) FROM ops_drinks_payment_refund r WHERE r.ledger_id=l.id),0)
 AND NEW.amount_pence<=COALESCE((SELECT SUM(p.amount_pence) FROM ops_drinks_payment_allocation b JOIN ops_finance_ledger p ON p.id=b.ledger_id WHERE b.commercial_id=c.id),0)
 -COALESCE((SELECT SUM(r.amount_pence) FROM ops_drinks_payment_refund r JOIN ops_drinks_payment_allocation b ON b.ledger_id=r.ledger_id WHERE b.commercial_id=c.id),0)
 -CASE WHEN c.status='Cancelled' THEN 0 ELSE json_extract(c.payload,'$.amounts.grossPence') END
 AND NOT EXISTS(SELECT 1 FROM ops_finance_ledger old WHERE old.event_id=l.event_id AND old.reference=NEW.reference)
 ) THEN RAISE(ABORT,'DRINKS_REFUND_CONFLICT_OR_EXCESS') END;
END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_refund_no_update BEFORE UPDATE ON ops_drinks_payment_refund BEGIN SELECT RAISE(ABORT,'DRINKS_PAYMENT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_refund_no_delete BEFORE DELETE ON ops_drinks_payment_refund BEGIN SELECT RAISE(ABORT,'DRINKS_PAYMENT_IMMUTABLE'); END;
-- Payment headroom must use receipts net of recorded cash refunds.
DROP TRIGGER IF EXISTS ops_drinks_payment_guard;
CREATE TRIGGER ops_drinks_payment_guard BEFORE INSERT ON ops_drinks_payment_allocation
BEGIN
 SELECT CASE WHEN NOT EXISTS(
  SELECT 1 FROM ops_finance_ledger l JOIN ops_drinks_commercial c ON c.id=NEW.commercial_id
  WHERE l.id=NEW.ledger_id AND l.entry_type='Payment' AND l.event_id=c.event_id
   AND c.status='Confirmed' AND c.revision=NEW.charge_revision AND length(trim(l.reference))>0
   AND NOT EXISTS(SELECT 1 FROM ops_finance_ledger other WHERE other.event_id=l.event_id AND other.entry_type='Payment' AND other.reference=l.reference AND other.id<>l.id)
   AND NOT EXISTS(SELECT 1 FROM ops_drinks_payment_refund r WHERE r.reference=l.reference)
   AND l.amount_pence<=json_extract(c.payload,'$.amounts.grossPence')-COALESCE((
    SELECT SUM(p.amount_pence) FROM ops_drinks_payment_allocation a JOIN ops_finance_ledger p ON p.id=a.ledger_id WHERE a.commercial_id=c.id
   ),0)+COALESCE((SELECT SUM(r.amount_pence) FROM ops_drinks_payment_refund r JOIN ops_drinks_payment_allocation a ON a.ledger_id=r.ledger_id WHERE a.commercial_id=c.id),0)
 ) THEN RAISE(ABORT,'DRINKS_PAYMENT_CONFLICT_OR_EXCESS') END;
END;
