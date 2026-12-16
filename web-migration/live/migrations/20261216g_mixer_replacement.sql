-- Replace an unbilled, unpaid premium format before any linked procurement.
-- The release record preserves both activation snapshots. Billed, paid,
-- credited and linked orders still require separate commercial reconciliation.
CREATE TABLE IF NOT EXISTS ops_mixer_replacement_release (
 request_id TEXT PRIMARY KEY REFERENCES ops_drinks_amendment_acceptance(request_id),
 event_id TEXT NOT NULL,
 prior_activation TEXT NOT NULL CHECK(json_valid(prior_activation)),
 activation TEXT NOT NULL CHECK(json_valid(activation)),
 quote_payload TEXT NOT NULL CHECK(json_valid(quote_payload)),
 planning_revision INTEGER NOT NULL,
 approved_by TEXT NOT NULL,
 approved_at INTEGER NOT NULL DEFAULT (unixepoch()),
 UNIQUE(event_id,planning_revision)
);
CREATE TRIGGER IF NOT EXISTS ops_mixer_replacement_guard BEFORE INSERT ON ops_mixer_replacement_release
WHEN NOT EXISTS(
 SELECT 1 FROM ops_drinks_amendment_request r
 JOIN ops_drinks_amendment_quote q ON q.request_id=r.id AND q.event_id=r.event_id
 JOIN ops_drinks_amendment_acceptance c ON c.request_id=q.request_id AND c.quote_payload=q.payload
 JOIN ops_mixer_upgrade_activation a ON a.event_id=r.event_id
 JOIN ops_mixer_upgrade_draft m ON m.event_id=a.event_id AND m.revision=a.mixer_revision
 JOIN ops_finance_extras e ON e.id=m.finance_extra_id
 JOIN ops_drinks_package_requests d ON d.event_id=r.event_id
 JOIN weekly_planning_state w ON w.singleton=1
 JOIN json_each(w.payload,'$.events') v
 WHERE r.id=NEW.request_id AND r.event_id=NEW.event_id AND r.kind='Mixer format'
 AND q.payload=NEW.quote_payload AND a.payload=NEW.prior_activation
 AND json_extract(q.payload,'$.previous.format')=json_extract(a.payload,'$.quote.format')
 AND json_extract(q.payload,'$.previous.grossPence')=json_extract(a.payload,'$.quote.grossPence')
 AND json_extract(q.payload,'$.next.format') IN ('Canned','Glass Btl')
 AND json_extract(q.payload,'$.next.format')<>json_extract(a.payload,'$.quote.format')
 AND json_extract(q.payload,'$.next.approvalRequired')=1
 AND json_extract(q.payload,'$.next.grossPence')>0
 AND json_extract(NEW.activation,'$.quote')=json_extract(q.payload,'$.next')
 AND json_extract(NEW.activation,'$.revision')=a.mixer_revision+1
 AND json_extract(NEW.activation,'$.draftRevision')=d.revision
 AND d.revision=json_extract(r.basis,'$.packageRevision')
 AND COALESCE((SELECT revision FROM ops_drinks_package_master WHERE singleton=1),0)=json_extract(NEW.activation,'$.masterRevision')
 AND w.revision=NEW.planning_revision AND w.revision=json_extract(r.basis,'$.planningRevision')
 AND json_extract(v.value,'$.id')=NEW.event_id
 AND json_extract(v.value,'$.approvedDrinksPackages')=json_extract(r.basis,'$.approved')
 AND json_extract(v.value,'$.approvedDrinksPackages.mixerActivation')=json(a.payload)
 AND json_extract(v.value,'$.approvedDrinksPackages.draftRevision')=d.revision
 AND json_extract(v.value,'$.approvedDrinksPackages.masterRevision')=json_extract(NEW.activation,'$.masterRevision')
 AND json_extract(v.value,'$.approvedDrinksPackages.alcoholService') IS NULL
 AND m.status='Client accepted' AND e.client_status='Accepted' AND e.billing_status='Unbilled'
 AND NOT EXISTS(SELECT 1 FROM ops_mixer_invoice i WHERE i.event_id=NEW.event_id)
 AND NOT EXISTS(SELECT 1 FROM ops_mixer_payment_allocation p WHERE p.event_id=NEW.event_id)
 AND NOT EXISTS(SELECT 1 FROM weekly_planning_po_links l WHERE l.event_id=NEW.event_id)
 AND NOT EXISTS(SELECT 1 FROM ops_event_sheet s WHERE s.event_id=NEW.event_id AND (s.status<>'Draft' OR s.planner_approved_at IS NOT NULL OR s.client_approved_at IS NOT NULL))
 AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial k WHERE k.event_id=NEW.event_id AND k.status='Provisional')
)
BEGIN SELECT RAISE(ABORT,'MIXER_REPLACEMENT_REVIEW_REQUIRED'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_replacement_no_update BEFORE UPDATE ON ops_mixer_replacement_release
BEGIN SELECT RAISE(ABORT,'MIXER_AMENDMENT_RELEASE_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_replacement_no_delete BEFORE DELETE ON ops_mixer_replacement_release
BEGIN SELECT RAISE(ABORT,'MIXER_AMENDMENT_RELEASE_IMMUTABLE'); END;
-- Permit only the exact in-flight replacement identified by its prior
-- activation and planning revision, not an arbitrary historical replay.
DROP TRIGGER IF EXISTS ops_mixer_activated_planning_guard;
CREATE TRIGGER ops_mixer_activated_planning_guard BEFORE UPDATE OF payload ON weekly_planning_state
WHEN EXISTS(SELECT 1 FROM ops_mixer_upgrade_activation a WHERE NOT EXISTS(
 SELECT 1 FROM json_each(NEW.payload,'$.events') v WHERE json_extract(v.value,'$.id')=a.event_id
 AND (json_extract(v.value,'$.approvedDrinksPackages.mixerActivation')=json(a.payload)
 OR EXISTS(SELECT 1 FROM ops_mixer_replacement_release x WHERE x.event_id=a.event_id AND x.prior_activation=a.payload
 AND x.planning_revision=OLD.revision AND NEW.revision=OLD.revision+1
 AND json_extract(v.value,'$.approvedDrinksPackages.mixerActivation')=json(x.activation)))
))
BEGIN SELECT RAISE(ABORT,'MIXER_ACTIVATION_AMENDMENT_REQUIRED'); END;
DROP TRIGGER IF EXISTS ops_mixer_activated_draft_guard;
CREATE TRIGGER ops_mixer_activated_draft_guard BEFORE UPDATE ON ops_mixer_upgrade_draft
WHEN EXISTS(SELECT 1 FROM ops_mixer_upgrade_activation a WHERE a.event_id=OLD.event_id)
AND NOT EXISTS(SELECT 1 FROM ops_mixer_replacement_release x
 JOIN ops_mixer_upgrade_activation a ON a.event_id=x.event_id AND a.payload=x.prior_activation
 JOIN weekly_planning_state w ON w.singleton=1 AND w.revision=x.planning_revision+1
 JOIN json_each(w.payload,'$.events') v
 WHERE x.event_id=OLD.event_id AND OLD.revision=a.mixer_revision AND NEW.revision=OLD.revision+1
 AND json_extract(v.value,'$.id')=x.event_id AND json_extract(v.value,'$.approvedDrinksPackages.mixerActivation')=json(x.activation)
 AND NEW.status='Client accepted' AND json_extract(NEW.payload,'$.quote')=json_extract(x.activation,'$.quote')
 AND json_extract(NEW.payload,'$.masterRevision')=json_extract(x.activation,'$.masterRevision')
 AND json_extract(NEW.payload,'$.draftRevision')=json_extract(x.activation,'$.draftRevision'))
BEGIN SELECT RAISE(ABORT,'MIXER_ACTIVATION_AMENDMENT_REQUIRED'); END;
DROP TRIGGER IF EXISTS ops_mixer_draft_revision_guard;
CREATE TRIGGER ops_mixer_draft_revision_guard BEFORE UPDATE ON ops_mixer_upgrade_draft
WHEN NEW.revision<>OLD.revision+1 OR NEW.event_id<>OLD.event_id OR NEW.finance_extra_id<>OLD.finance_extra_id
 OR (NEW.status='Client accepted' AND (OLD.status<>'Draft' OR NEW.payload IS NOT OLD.payload)
 AND NOT EXISTS(SELECT 1 FROM ops_mixer_replacement_release x JOIN ops_mixer_upgrade_activation a ON a.event_id=x.event_id AND a.payload=x.prior_activation JOIN weekly_planning_state w ON w.singleton=1 AND w.revision=x.planning_revision+1 WHERE x.event_id=OLD.event_id AND OLD.revision=a.mixer_revision AND json_extract(NEW.payload,'$.quote')=json_extract(x.activation,'$.quote')))
 OR (NEW.status='Cancelled' AND NEW.payload IS NOT OLD.payload)
BEGIN SELECT RAISE(ABORT,'MIXER_UPGRADE_REVISION_CONFLICT'); END;
DROP TRIGGER IF EXISTS ops_mixer_draft_update;
CREATE TRIGGER ops_mixer_draft_update AFTER UPDATE ON ops_mixer_upgrade_draft
BEGIN
 INSERT INTO ops_mixer_upgrade_history VALUES(NEW.event_id,NEW.revision,NEW.status,NEW.payload,NEW.evidence,NEW.updated_by,NEW.updated_at);
 UPDATE ops_finance_extras SET description='Mixer format upgrade · '||json_extract(NEW.payload,'$.quote.format'),
 unit_sale_pence=CASE WHEN NEW.status='Cancelled' THEN 0 ELSE json_extract(NEW.payload,'$.quote.netPence') END,
 vat_basis_points=json_extract(NEW.payload,'$.quote.vatBasisPoints'),
 client_status=CASE WHEN NEW.status='Cancelled' THEN 'Rejected' WHEN EXISTS(SELECT 1 FROM ops_mixer_upgrade_activation a WHERE a.event_id=NEW.event_id) THEN 'Accepted' ELSE 'Draft' END,
 revision=revision+1,updated_by=NEW.updated_by,updated_at=NEW.updated_at WHERE id=NEW.finance_extra_id;
END;
DROP TRIGGER IF EXISTS ops_mixer_activation_no_update;
CREATE TRIGGER ops_mixer_activation_no_update BEFORE UPDATE ON ops_mixer_upgrade_activation
WHEN NOT EXISTS(SELECT 1 FROM ops_mixer_replacement_release x
 JOIN ops_mixer_upgrade_draft m ON m.event_id=x.event_id AND m.revision=NEW.mixer_revision
 JOIN weekly_planning_state w ON w.singleton=1 AND w.revision=x.planning_revision+1
 JOIN json_each(w.payload,'$.events') v
 WHERE x.event_id=OLD.event_id AND NEW.event_id=OLD.event_id
 AND x.prior_activation=OLD.payload AND x.activation=NEW.payload
 AND NEW.mixer_revision=OLD.mixer_revision+1 AND NEW.approved_by=x.approved_by
 AND json_extract(m.payload,'$.quote')=json_extract(x.activation,'$.quote')
 AND json_extract(v.value,'$.id')=x.event_id AND json_extract(v.value,'$.approvedDrinksPackages.mixerActivation')=json(x.activation))
BEGIN SELECT RAISE(ABORT,'MIXER_ACTIVATION_AMENDMENT_REQUIRED'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_replacement_apply AFTER INSERT ON ops_mixer_replacement_release
BEGIN
 UPDATE weekly_planning_state SET payload=json_set(payload,
 '$.events['||(SELECT key FROM json_each(payload,'$.events') WHERE json_extract(value,'$.id')=NEW.event_id)||'].approvedDrinksPackages.mixerActivation',json(NEW.activation),
 '$.events['||(SELECT key FROM json_each(payload,'$.events') WHERE json_extract(value,'$.id')=NEW.event_id)||'].readyRevision',0,
 '$.events['||(SELECT key FROM json_each(payload,'$.events') WHERE json_extract(value,'$.id')=NEW.event_id)||'].readyStamp','',
 '$.events['||(SELECT key FROM json_each(payload,'$.events') WHERE json_extract(value,'$.id')=NEW.event_id)||'].dispatch',
 CASE (SELECT json_extract(value,'$.dispatch') FROM json_each(payload,'$.events') WHERE json_extract(value,'$.id')=NEW.event_id) WHEN 'Printed' THEN 'Needs reprint' WHEN 'Prepared' THEN 'Needs review' ELSE COALESCE((SELECT json_extract(value,'$.dispatch') FROM json_each(payload,'$.events') WHERE json_extract(value,'$.id')=NEW.event_id),'') END),
 revision=revision+1,updated_by=NEW.approved_by,updated_at=NEW.approved_at WHERE singleton=1 AND revision=NEW.planning_revision;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'DRINKS_AMENDMENT_REVISION_CONFLICT') END;
 UPDATE ops_mixer_upgrade_draft SET revision=revision+1,status='Client accepted',payload=json_object('quote',json_extract(NEW.activation,'$.quote'),'masterRevision',json_extract(NEW.activation,'$.masterRevision'),'draftRevision',json_extract(NEW.activation,'$.draftRevision')),evidence='Verified amendment agreement · '||NEW.request_id,updated_by=NEW.approved_by,updated_at=NEW.approved_at WHERE event_id=NEW.event_id;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'DRINKS_AMENDMENT_REVISION_CONFLICT') END;
 UPDATE ops_mixer_upgrade_activation SET mixer_revision=mixer_revision+1,payload=NEW.activation,approved_by=NEW.approved_by,approved_at=NEW.approved_at WHERE event_id=NEW.event_id AND payload=NEW.prior_activation;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'DRINKS_AMENDMENT_REVISION_CONFLICT') END;
 INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id)
 VALUES('mixer-amendment:'||NEW.request_id,NEW.event_id,'mixer-amendment',NEW.request_id,'premium-replacement',NEW.quote_payload,NEW.approved_by);
END;
