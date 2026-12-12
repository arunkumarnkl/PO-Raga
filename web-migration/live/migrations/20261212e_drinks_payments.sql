-- Additional drinks payments use the existing append-only payment ledger.
-- An allocation is metadata, not a second cash transaction.
CREATE TABLE IF NOT EXISTS ops_drinks_payment_allocation (
 ledger_id TEXT PRIMARY KEY REFERENCES ops_finance_ledger(id),
 commercial_id TEXT NOT NULL REFERENCES ops_drinks_commercial(id),
 charge_revision INTEGER NOT NULL,
 allocated_by TEXT NOT NULL,
 allocated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS ops_drinks_payments_scope ON ops_drinks_payment_allocation(commercial_id);
CREATE TRIGGER IF NOT EXISTS ops_drinks_payment_guard
BEFORE INSERT ON ops_drinks_payment_allocation
BEGIN
 SELECT CASE WHEN NOT EXISTS(
  SELECT 1 FROM ops_finance_ledger l JOIN ops_drinks_commercial c ON c.id=NEW.commercial_id
  WHERE l.id=NEW.ledger_id AND l.entry_type='Payment' AND l.event_id=c.event_id
   AND c.status='Confirmed' AND c.revision=NEW.charge_revision AND length(trim(l.reference))>0
   AND NOT EXISTS(SELECT 1 FROM ops_finance_ledger other WHERE other.event_id=l.event_id AND other.entry_type='Payment' AND other.reference=l.reference AND other.id<>l.id)
   AND l.amount_pence<=json_extract(c.payload,'$.amounts.grossPence')-COALESCE((
    SELECT SUM(p.amount_pence) FROM ops_drinks_payment_allocation a JOIN ops_finance_ledger p ON p.id=a.ledger_id WHERE a.commercial_id=c.id
   ),0)
 ) THEN RAISE(ABORT,'DRINKS_PAYMENT_CONFLICT_OR_EXCESS') END;
END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_allocation_no_update
BEFORE UPDATE ON ops_drinks_payment_allocation BEGIN SELECT RAISE(ABORT,'DRINKS_PAYMENT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_allocation_no_delete
BEFORE DELETE ON ops_drinks_payment_allocation BEGIN SELECT RAISE(ABORT,'DRINKS_PAYMENT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_allocated_ledger_no_update
BEFORE UPDATE ON ops_finance_ledger WHEN EXISTS(SELECT 1 FROM ops_drinks_payment_allocation WHERE ledger_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'DRINKS_PAYMENT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_drinks_allocated_ledger_no_delete
BEFORE DELETE ON ops_finance_ledger WHEN EXISTS(SELECT 1 FROM ops_drinks_payment_allocation WHERE ledger_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'DRINKS_PAYMENT_IMMUTABLE'); END;
-- The legacy generic ledger route must not post a managed receipt twice.
CREATE TRIGGER IF NOT EXISTS ops_drinks_ledger_duplicate_guard
BEFORE INSERT ON ops_finance_ledger
WHEN NEW.entry_type='Payment' AND EXISTS(
 SELECT 1 FROM ops_drinks_payment_allocation a JOIN ops_finance_ledger l ON l.id=a.ledger_id
 WHERE l.event_id=NEW.event_id AND l.reference=NEW.reference
)
BEGIN SELECT RAISE(ABORT,'DRINKS_PAYMENT_CONFLICT_OR_EXCESS'); END;
