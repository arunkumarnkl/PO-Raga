-- Finance-only recording of externally issued price credits and completed cash
-- refunds. No procurement, service, activation, or accepted quote is changed.
CREATE TABLE IF NOT EXISTS ops_mixer_credit (
 ledger_id TEXT PRIMARY KEY REFERENCES ops_finance_ledger(id),
 event_id TEXT NOT NULL REFERENCES ops_mixer_invoice(event_id),
 mixer_revision INTEGER NOT NULL CHECK(mixer_revision>0),
 net_pence INTEGER NOT NULL CHECK(net_pence>=0),
 vat_pence INTEGER NOT NULL CHECK(vat_pence>=0),
 reason TEXT NOT NULL CHECK(length(trim(reason))>0),
 evidence TEXT NOT NULL CHECK(length(trim(evidence))>0),
 recorded_by TEXT NOT NULL,
 recorded_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS ops_mixer_credit_event ON ops_mixer_credit(event_id);
CREATE TABLE IF NOT EXISTS ops_mixer_refund (
 id TEXT PRIMARY KEY,
 ledger_id TEXT NOT NULL REFERENCES ops_mixer_payment_allocation(ledger_id),
 amount_pence INTEGER NOT NULL CHECK(amount_pence>0 AND amount_pence<=1000000000),
 reference TEXT NOT NULL UNIQUE CHECK(length(trim(reference))>0),
 entry_date TEXT NOT NULL CHECK(entry_date GLOB '????-??-??'),
 reason TEXT NOT NULL CHECK(length(trim(reason))>0),
 mixer_revision INTEGER NOT NULL CHECK(mixer_revision>0),
 recorded_by TEXT NOT NULL,
 recorded_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS ops_mixer_refund_receipt ON ops_mixer_refund(ledger_id);
CREATE VIEW IF NOT EXISTS ops_mixer_finance_balance AS
 SELECT a.event_id,a.mixer_revision,
 json_extract(a.payload,'$.quote.grossPence') AS gross_pence,
 json_extract(a.payload,'$.quote.netPence') AS net_pence,
 json_extract(a.payload,'$.quote.vatPence') AS vat_pence,
 COALESCE((SELECT SUM(c.net_pence+c.vat_pence) FROM ops_mixer_credit c WHERE c.event_id=a.event_id),0) AS credit_pence,
 COALESCE((SELECT SUM(c.net_pence) FROM ops_mixer_credit c WHERE c.event_id=a.event_id),0) AS credit_net_pence,
 COALESCE((SELECT SUM(c.vat_pence) FROM ops_mixer_credit c WHERE c.event_id=a.event_id),0) AS credit_vat_pence,
 COALESCE((SELECT SUM(l.amount_pence) FROM ops_mixer_payment_allocation p JOIN ops_finance_ledger l ON l.id=p.ledger_id WHERE p.event_id=a.event_id),0) AS paid_pence,
 COALESCE((SELECT SUM(r.amount_pence) FROM ops_mixer_refund r JOIN ops_mixer_payment_allocation p ON p.ledger_id=r.ledger_id WHERE p.event_id=a.event_id),0) AS refund_pence
 FROM ops_mixer_upgrade_activation a;
CREATE TRIGGER IF NOT EXISTS ops_mixer_credit_guard BEFORE INSERT ON ops_mixer_credit
WHEN NOT EXISTS(
 SELECT 1 FROM ops_mixer_finance_balance b JOIN ops_mixer_invoice i ON i.event_id=b.event_id
 JOIN ops_finance_ledger l ON l.id=NEW.ledger_id AND l.event_id=b.event_id
 WHERE b.event_id=NEW.event_id AND b.mixer_revision=NEW.mixer_revision
 AND l.entry_type='Credit' AND l.amount_pence=NEW.net_pence+NEW.vat_pence AND l.amount_pence>0
 AND NEW.net_pence<=b.net_pence-b.credit_net_pence AND NEW.vat_pence<=b.vat_pence-b.credit_vat_pence
 AND NOT EXISTS(SELECT 1 FROM ops_finance_ledger other WHERE other.event_id=l.event_id AND other.reference=l.reference AND other.id<>l.id)
 AND NOT EXISTS(SELECT 1 FROM ops_mixer_refund r WHERE r.reference=l.reference)
 AND NOT EXISTS(SELECT 1 FROM ops_drinks_payment_refund r WHERE r.reference=l.reference)
)
BEGIN SELECT RAISE(ABORT,'MIXER_CREDIT_CONFLICT'); END;
DROP TRIGGER IF EXISTS ops_mixer_extra_guard;
CREATE TRIGGER ops_mixer_extra_guard BEFORE UPDATE ON ops_finance_extras
WHEN EXISTS(SELECT 1 FROM ops_mixer_upgrade_draft m WHERE m.finance_extra_id=OLD.id AND (
 NEW.id<>OLD.id OR NEW.event_id<>m.event_id OR NEW.category<>'Package Upgrade' OR NEW.quantity<>1 OR NEW.units<>1 OR NEW.unit_cost_pence<>0
 OR NEW.operational_key<>'' OR NEW.operational_target<>'' OR NEW.billing_status IS NOT CASE WHEN EXISTS(SELECT 1 FROM ops_mixer_finance_balance b WHERE b.event_id=m.event_id AND b.credit_pence=b.gross_pence AND b.credit_pence>0) THEN 'Credited' WHEN EXISTS(SELECT 1 FROM ops_mixer_invoice i WHERE i.event_id=m.event_id) THEN 'Invoiced' ELSE 'Unbilled' END
 OR NEW.description IS NOT 'Mixer format upgrade · '||json_extract(m.payload,'$.quote.format')
 OR NEW.unit_sale_pence IS NOT CASE WHEN m.status='Cancelled' THEN 0 ELSE json_extract(m.payload,'$.quote.netPence') END
 OR NEW.vat_basis_points IS NOT json_extract(m.payload,'$.quote.vatBasisPoints')
 OR NEW.client_status IS NOT CASE WHEN m.status='Cancelled' THEN 'Rejected' WHEN EXISTS(SELECT 1 FROM ops_mixer_upgrade_activation a WHERE a.event_id=m.event_id) THEN 'Accepted' ELSE 'Draft' END))
BEGIN SELECT RAISE(ABORT,'MIXER_UPGRADE_MANAGED_EXTRA'); END;


CREATE TRIGGER IF NOT EXISTS ops_mixer_credit_project AFTER INSERT ON ops_mixer_credit
BEGIN
 UPDATE ops_finance_extras SET billing_status=CASE WHEN (SELECT credit_pence=gross_pence FROM ops_mixer_finance_balance WHERE event_id=NEW.event_id) THEN 'Credited' ELSE 'Invoiced' END,
 revision=revision+1,updated_by=NEW.recorded_by,updated_at=NEW.recorded_at
 WHERE id=(SELECT finance_extra_id FROM ops_mixer_upgrade_draft WHERE event_id=NEW.event_id);
END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_refund_guard BEFORE INSERT ON ops_mixer_refund
WHEN NOT EXISTS(
 SELECT 1 FROM ops_mixer_payment_allocation p JOIN ops_finance_ledger l ON l.id=p.ledger_id
 JOIN ops_mixer_finance_balance b ON b.event_id=p.event_id
 WHERE p.ledger_id=NEW.ledger_id AND b.mixer_revision=NEW.mixer_revision
 AND NEW.amount_pence<=l.amount_pence-COALESCE((SELECT SUM(r.amount_pence) FROM ops_mixer_refund r WHERE r.ledger_id=l.id),0)
 AND NEW.amount_pence<=b.paid_pence-b.refund_pence-b.gross_pence+b.credit_pence
 AND NOT EXISTS(SELECT 1 FROM ops_finance_ledger other WHERE other.event_id=l.event_id AND other.reference=NEW.reference)
 AND NOT EXISTS(SELECT 1 FROM ops_drinks_payment_refund r WHERE r.reference=NEW.reference)
)
BEGIN SELECT RAISE(ABORT,'DRINKS_REFUND_CONFLICT_OR_EXCESS'); END;
DROP TRIGGER IF EXISTS ops_mixer_payment_guard;
CREATE TRIGGER ops_mixer_payment_guard BEFORE INSERT ON ops_mixer_payment_allocation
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
 AND NOT EXISTS(SELECT 1 FROM ops_mixer_refund r WHERE r.reference=l.reference)
 AND l.amount_pence<=(SELECT gross_pence-credit_pence-paid_pence+refund_pence FROM ops_mixer_finance_balance WHERE event_id=a.event_id)
 ) THEN RAISE(ABORT,'DRINKS_PAYMENT_CONFLICT_OR_EXCESS') END;
END;

CREATE TRIGGER IF NOT EXISTS ops_mixer_credit_no_update BEFORE UPDATE ON ops_mixer_credit
BEGIN SELECT RAISE(ABORT,'MIXER_CREDIT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_credit_no_delete BEFORE DELETE ON ops_mixer_credit
BEGIN SELECT RAISE(ABORT,'MIXER_CREDIT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_credit_ledger_no_update BEFORE UPDATE ON ops_finance_ledger
WHEN EXISTS(SELECT 1 FROM ops_mixer_credit WHERE ledger_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'MIXER_CREDIT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_credit_ledger_no_delete BEFORE DELETE ON ops_finance_ledger
WHEN EXISTS(SELECT 1 FROM ops_mixer_credit WHERE ledger_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'MIXER_CREDIT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_refund_no_update BEFORE UPDATE ON ops_mixer_refund
BEGIN SELECT RAISE(ABORT,'DRINKS_PAYMENT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_refund_no_delete BEFORE DELETE ON ops_mixer_refund
BEGIN SELECT RAISE(ABORT,'DRINKS_PAYMENT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_refund_reference_guard BEFORE INSERT ON ops_finance_ledger
WHEN EXISTS(SELECT 1 FROM ops_mixer_refund r WHERE r.reference=NEW.reference)
BEGIN SELECT RAISE(ABORT,'DRINKS_PAYMENT_CONFLICT_OR_EXCESS'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_refund_cross_reference BEFORE INSERT ON ops_drinks_payment_refund
WHEN EXISTS(SELECT 1 FROM ops_mixer_refund r WHERE r.reference=NEW.reference)
BEGIN SELECT RAISE(ABORT,'DRINKS_REFUND_CONFLICT_OR_EXCESS'); END;
