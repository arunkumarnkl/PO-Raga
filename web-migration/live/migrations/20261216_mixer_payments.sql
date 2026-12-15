-- Payments refer to the activated, immutable quotation and stable Finance extra.
-- No second cash ledger, no backfill and no changes to existing commercial rows.
CREATE TABLE IF NOT EXISTS ops_mixer_payment_allocation (
 ledger_id TEXT PRIMARY KEY REFERENCES ops_finance_ledger(id),
 event_id TEXT NOT NULL REFERENCES ops_mixer_upgrade_activation(event_id),
 mixer_revision INTEGER NOT NULL CHECK(mixer_revision>0),
 allocated_by TEXT NOT NULL,
 allocated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS ops_mixer_payment_event ON ops_mixer_payment_allocation(event_id);
CREATE TRIGGER IF NOT EXISTS ops_mixer_payment_guard BEFORE INSERT ON ops_mixer_payment_allocation
BEGIN
 SELECT CASE WHEN NOT EXISTS(
 SELECT 1 FROM ops_finance_ledger l
 JOIN ops_mixer_upgrade_activation a ON a.event_id=NEW.event_id
 JOIN ops_mixer_upgrade_draft m ON m.event_id=a.event_id AND m.revision=a.mixer_revision
 JOIN ops_finance_extras e ON e.id=m.finance_extra_id AND e.event_id=a.event_id
 WHERE l.id=NEW.ledger_id AND l.event_id=NEW.event_id AND l.entry_type='Payment'
 AND m.status='Client accepted' AND e.client_status='Accepted' AND a.mixer_revision=NEW.mixer_revision
 AND l.amount_pence>0 AND length(trim(l.reference))>0
 AND EXISTS(SELECT 1 FROM weekly_planning_state w,json_each(w.payload,'$.events') v
 WHERE w.singleton=1 AND json_extract(v.value,'$.id')=a.event_id
 AND json_extract(v.value,'$.approvedDrinksPackages.mixerActivation')=json(a.payload)
 AND (SELECT COUNT(*) FROM json_each(v.value,'$.sessions') s WHERE json_extract(s.value,'$.name') IN ('Reception','Dinner'))=json_array_length(a.payload,'$.quote.sessions')
 AND NOT EXISTS(SELECT 1 FROM json_each(a.payload,'$.quote.sessions') q
 WHERE NOT EXISTS(SELECT 1 FROM json_each(v.value,'$.sessions') s WHERE json_extract(s.value,'$.name')=json_extract(q.value,'$.name') AND json_extract(s.value,'$.pax')=json_extract(q.value,'$.pax'))))
 AND NOT EXISTS(SELECT 1 FROM ops_finance_ledger other WHERE other.event_id=l.event_id AND other.reference=l.reference AND other.id<>l.id)
 AND NOT EXISTS(SELECT 1 FROM ops_drinks_payment_allocation d WHERE d.ledger_id=l.id)
 AND NOT EXISTS(SELECT 1 FROM ops_drinks_payment_refund r WHERE r.reference=l.reference)
 AND l.amount_pence<=json_extract(a.payload,'$.quote.grossPence')-COALESCE((SELECT SUM(p.amount_pence) FROM ops_mixer_payment_allocation x JOIN ops_finance_ledger p ON p.id=x.ledger_id WHERE x.event_id=a.event_id),0)
 ) THEN RAISE(ABORT,'DRINKS_PAYMENT_CONFLICT_OR_EXCESS') END;
END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_payment_no_update BEFORE UPDATE ON ops_mixer_payment_allocation
BEGIN SELECT RAISE(ABORT,'DRINKS_PAYMENT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_payment_no_delete BEFORE DELETE ON ops_mixer_payment_allocation
BEGIN SELECT RAISE(ABORT,'DRINKS_PAYMENT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_ledger_no_update BEFORE UPDATE ON ops_finance_ledger
WHEN EXISTS(SELECT 1 FROM ops_mixer_payment_allocation WHERE ledger_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'DRINKS_PAYMENT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_ledger_no_delete BEFORE DELETE ON ops_finance_ledger
WHEN EXISTS(SELECT 1 FROM ops_mixer_payment_allocation WHERE ledger_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'DRINKS_PAYMENT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_ledger_duplicate_guard BEFORE INSERT ON ops_finance_ledger
WHEN NEW.entry_type='Payment' AND EXISTS(SELECT 1 FROM ops_mixer_payment_allocation a JOIN ops_finance_ledger l ON l.id=a.ledger_id WHERE l.event_id=NEW.event_id AND l.reference=NEW.reference)
BEGIN SELECT RAISE(ABORT,'DRINKS_PAYMENT_CONFLICT_OR_EXCESS'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_no_double_allocation BEFORE INSERT ON ops_drinks_payment_allocation
WHEN EXISTS(SELECT 1 FROM ops_mixer_payment_allocation WHERE ledger_id=NEW.ledger_id)
BEGIN SELECT RAISE(ABORT,'DRINKS_PAYMENT_CONFLICT_OR_EXCESS'); END;
