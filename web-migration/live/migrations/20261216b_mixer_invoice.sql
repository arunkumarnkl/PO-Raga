-- Record an already-issued standalone invoice for an activated mixer charge.
-- No invoices are sent, and no existing ledger transactions are backfilled.
CREATE TABLE IF NOT EXISTS ops_mixer_invoice (
 event_id TEXT PRIMARY KEY REFERENCES ops_mixer_upgrade_activation(event_id),
 ledger_id TEXT NOT NULL UNIQUE REFERENCES ops_finance_ledger(id),
 mixer_revision INTEGER NOT NULL CHECK(mixer_revision>0),
 recorded_by TEXT NOT NULL,
 recorded_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TRIGGER IF NOT EXISTS ops_mixer_invoice_guard BEFORE INSERT ON ops_mixer_invoice
WHEN NOT EXISTS(
 SELECT 1 FROM ops_mixer_upgrade_activation a JOIN ops_mixer_upgrade_draft m ON m.event_id=a.event_id AND m.revision=a.mixer_revision
 JOIN ops_finance_extras e ON e.id=m.finance_extra_id AND e.event_id=a.event_id
 JOIN ops_finance_ledger l ON l.id=NEW.ledger_id AND l.event_id=a.event_id
 WHERE a.event_id=NEW.event_id AND a.mixer_revision=NEW.mixer_revision AND m.status='Client accepted'
 AND e.client_status='Accepted' AND e.billing_status='Unbilled'
 AND l.entry_type='Invoice' AND l.amount_pence=json_extract(a.payload,'$.quote.grossPence') AND length(trim(l.reference))>0
 AND NOT EXISTS(SELECT 1 FROM ops_finance_ledger other WHERE other.event_id=l.event_id AND other.reference=l.reference AND other.id<>l.id)
 AND EXISTS(SELECT 1 FROM weekly_planning_state w,json_each(w.payload,'$.events') v
 WHERE w.singleton=1 AND json_extract(v.value,'$.id')=a.event_id AND json_extract(v.value,'$.approvedDrinksPackages.mixerActivation')=json(a.payload)
 AND (SELECT COUNT(*) FROM json_each(v.value,'$.sessions') s WHERE json_extract(s.value,'$.name') IN ('Reception','Dinner'))=json_array_length(a.payload,'$.quote.sessions')
 AND NOT EXISTS(SELECT 1 FROM json_each(a.payload,'$.quote.sessions') q WHERE NOT EXISTS(SELECT 1 FROM json_each(v.value,'$.sessions') s WHERE json_extract(s.value,'$.name')=json_extract(q.value,'$.name') AND json_extract(s.value,'$.pax')=json_extract(q.value,'$.pax'))))
)
BEGIN SELECT RAISE(ABORT,'MIXER_INVOICE_CONFLICT'); END;
DROP TRIGGER IF EXISTS ops_mixer_extra_guard;
CREATE TRIGGER ops_mixer_extra_guard BEFORE UPDATE ON ops_finance_extras
WHEN EXISTS(SELECT 1 FROM ops_mixer_upgrade_draft m WHERE m.finance_extra_id=OLD.id AND (
 NEW.id<>OLD.id OR NEW.event_id<>m.event_id OR NEW.category<>'Package Upgrade' OR NEW.quantity<>1 OR NEW.units<>1 OR NEW.unit_cost_pence<>0
 OR NEW.operational_key<>'' OR NEW.operational_target<>'' OR NEW.billing_status IS NOT CASE WHEN EXISTS(SELECT 1 FROM ops_mixer_invoice i WHERE i.event_id=m.event_id) THEN 'Invoiced' ELSE 'Unbilled' END
 OR NEW.description IS NOT 'Mixer format upgrade · '||json_extract(m.payload,'$.quote.format')
 OR NEW.unit_sale_pence IS NOT CASE WHEN m.status='Cancelled' THEN 0 ELSE json_extract(m.payload,'$.quote.netPence') END
 OR NEW.vat_basis_points IS NOT json_extract(m.payload,'$.quote.vatBasisPoints')
 OR NEW.client_status IS NOT CASE WHEN m.status='Cancelled' THEN 'Rejected' WHEN EXISTS(SELECT 1 FROM ops_mixer_upgrade_activation a WHERE a.event_id=m.event_id) THEN 'Accepted' ELSE 'Draft' END))
BEGIN SELECT RAISE(ABORT,'MIXER_UPGRADE_MANAGED_EXTRA'); END;

CREATE TRIGGER IF NOT EXISTS ops_mixer_invoice_project AFTER INSERT ON ops_mixer_invoice
BEGIN
 UPDATE ops_finance_extras SET billing_status='Invoiced',revision=revision+1,updated_by=NEW.recorded_by,updated_at=NEW.recorded_at
 WHERE id=(SELECT finance_extra_id FROM ops_mixer_upgrade_draft WHERE event_id=NEW.event_id);
END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_invoice_no_update BEFORE UPDATE ON ops_mixer_invoice
BEGIN SELECT RAISE(ABORT,'MIXER_INVOICE_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_invoice_no_delete BEFORE DELETE ON ops_mixer_invoice
BEGIN SELECT RAISE(ABORT,'MIXER_INVOICE_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_invoice_ledger_no_update BEFORE UPDATE ON ops_finance_ledger
WHEN EXISTS(SELECT 1 FROM ops_mixer_invoice WHERE ledger_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'MIXER_INVOICE_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_invoice_ledger_no_delete BEFORE DELETE ON ops_finance_ledger
WHEN EXISTS(SELECT 1 FROM ops_mixer_invoice WHERE ledger_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'MIXER_INVOICE_IMMUTABLE'); END;
