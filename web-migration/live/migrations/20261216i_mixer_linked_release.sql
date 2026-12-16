-- Release an accepted mixer amendment and exactly one reviewed linked draft PO
-- in one SQLite statement. No supplier dispatch occurs in this migration.
CREATE TABLE IF NOT EXISTS ops_mixer_linked_release (
 request_id TEXT PRIMARY KEY REFERENCES ops_mixer_po_proposal(request_id),
 event_id TEXT NOT NULL,
 planning_revision INTEGER NOT NULL,
 activation TEXT NOT NULL CHECK(json_valid(activation)),
 prior_activation TEXT CHECK(prior_activation IS NULL OR json_valid(prior_activation)),
 finance_extra_id TEXT,
 prior_stamp TEXT NOT NULL,
 next_stamp TEXT NOT NULL CHECK(length(next_stamp)=64),
 review_digest TEXT NOT NULL CHECK(length(review_digest)=64),
 approved_by TEXT NOT NULL,
 approved_at INTEGER NOT NULL DEFAULT (unixepoch()),
 UNIQUE(event_id,planning_revision),
 CHECK((prior_activation IS NULL AND finance_extra_id IS NOT NULL) OR (prior_activation IS NOT NULL AND finance_extra_id IS NULL))
);
CREATE TRIGGER IF NOT EXISTS ops_mixer_linked_release_guard BEFORE INSERT ON ops_mixer_linked_release
WHEN NOT EXISTS(
 SELECT 1 FROM ops_mixer_po_proposal p
 JOIN ops_drinks_amendment_request r ON r.id=p.request_id AND r.event_id=p.event_id
 JOIN ops_drinks_amendment_acceptance a ON a.request_id=p.request_id AND a.quote_payload=p.quote_payload
 JOIN po_orders o ON o.id=p.order_id
 JOIN weekly_planning_po_links l ON l.order_id=o.id AND l.event_id=p.event_id
 JOIN weekly_planning_state w ON w.singleton=1
 WHERE p.request_id=NEW.request_id AND p.event_id=NEW.event_id
 AND p.review_digest=NEW.review_digest
 AND o.revision=p.order_revision AND o.status='Draft'
 AND o.plan_json=p.prior_plan AND o.snapshot_json=p.prior_snapshot
 AND l.input_stamp=NEW.prior_stamp
 AND json_extract(p.proposed_plan,'$.planningEventId')=NEW.event_id
 AND json_extract(p.proposed_plan,'$.planningInputStamp')=NEW.prior_stamp
 AND json_extract(p.proposed_plan,'$.packagePolicy.premiumMixerUpgrade')=json_extract(NEW.activation,'$.quote')
 AND json_extract(p.quote_payload,'$.next')=json_extract(NEW.activation,'$.quote')
 AND w.revision=NEW.planning_revision AND w.revision=json_extract(r.basis,'$.planningRevision')
 AND NEW.prior_activation IS json_extract(r.basis,'$.approved.mixerActivation')
 AND NOT EXISTS(SELECT 1 FROM ops_mixer_amendment_release x WHERE x.request_id=NEW.request_id)
 AND NOT EXISTS(SELECT 1 FROM ops_mixer_replacement_release x WHERE x.request_id=NEW.request_id)
)
BEGIN SELECT RAISE(ABORT,'MIXER_AMENDMENT_PO_REVIEW_REQUIRED'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_linked_release_no_update BEFORE UPDATE ON ops_mixer_linked_release
BEGIN SELECT RAISE(ABORT,'MIXER_AMENDMENT_RELEASE_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_linked_release_no_delete BEFORE DELETE ON ops_mixer_linked_release
BEGIN SELECT RAISE(ABORT,'MIXER_AMENDMENT_RELEASE_IMMUTABLE'); END;
DROP TRIGGER IF EXISTS ops_mixer_amendment_first_release_guard;
CREATE TRIGGER IF NOT EXISTS ops_mixer_amendment_first_release_guard BEFORE INSERT ON ops_mixer_amendment_release
WHEN NOT EXISTS(
 SELECT 1 FROM ops_drinks_amendment_request r
 JOIN ops_drinks_amendment_quote q ON q.request_id=r.id AND q.event_id=r.event_id
 JOIN ops_drinks_amendment_acceptance c ON c.request_id=q.request_id AND c.quote_payload=q.payload
 JOIN ops_drinks_package_requests d ON d.event_id=r.event_id
 JOIN weekly_planning_state w ON w.singleton=1
 JOIN json_each(w.payload,'$.events') v
 WHERE r.id=NEW.request_id AND r.event_id=NEW.event_id AND r.kind='Mixer format'
 AND q.payload=NEW.quote_payload AND json_extract(q.payload,'$.previous.format')='Regular'
 AND json_extract(q.payload,'$.next.format') IN ('Canned','Glass Btl')
 AND json_extract(q.payload,'$.next.approvalRequired')=1 AND json_extract(q.payload,'$.next.grossPence')>0
 AND json_extract(NEW.activation,'$.quote')=json_extract(q.payload,'$.next')
 AND json_extract(NEW.activation,'$.revision')=1
 AND w.revision=NEW.planning_revision AND w.revision=json_extract(r.basis,'$.planningRevision')
 AND d.revision=json_extract(r.basis,'$.packageRevision')
 AND d.revision=json_extract(NEW.activation,'$.draftRevision')
 AND COALESCE((SELECT revision FROM ops_drinks_package_master WHERE singleton=1),0)=json_extract(NEW.activation,'$.masterRevision')
 AND json_extract(v.value,'$.id')=NEW.event_id
 AND json_extract(v.value,'$.approvedDrinksPackages')=json_extract(r.basis,'$.approved')
 AND json_extract(v.value,'$.approvedDrinksPackages.draftRevision')=d.revision
 AND json_extract(v.value,'$.approvedDrinksPackages.masterRevision')=json_extract(NEW.activation,'$.masterRevision')
 AND json_extract(v.value,'$.approvedDrinksPackages.alcoholService') IS NULL
 AND json_extract(v.value,'$.approvedDrinksPackages.mixerActivation') IS NULL
 AND NOT EXISTS(SELECT 1 FROM ops_mixer_upgrade_draft m WHERE m.event_id=NEW.event_id)
 AND NOT EXISTS(SELECT 1 FROM ops_mixer_upgrade_activation m WHERE m.event_id=NEW.event_id)
 AND (NOT EXISTS(SELECT 1 FROM weekly_planning_po_links l WHERE l.event_id=NEW.event_id) OR EXISTS(SELECT 1 FROM ops_mixer_linked_release t JOIN ops_mixer_po_proposal p ON p.request_id=t.request_id JOIN po_orders o ON o.id=p.order_id JOIN weekly_planning_po_links l ON l.event_id=t.event_id AND l.order_id=o.id WHERE t.request_id=NEW.request_id AND t.event_id=NEW.event_id AND t.planning_revision=NEW.planning_revision AND t.activation=NEW.activation AND p.order_revision=o.revision AND o.status='Draft' AND o.plan_json=p.prior_plan AND o.snapshot_json=p.prior_snapshot AND l.input_stamp=t.prior_stamp))
 AND NOT EXISTS(SELECT 1 FROM ops_event_sheet s WHERE s.event_id=NEW.event_id AND (s.status<>'Draft' OR s.planner_approved_at IS NOT NULL OR s.client_approved_at IS NOT NULL))
 AND EXISTS(SELECT 1 FROM ops_drinks_commercial k WHERE k.event_id=NEW.event_id AND k.scope_type='alcohol' AND k.status='Confirmed' AND k.package_id=json_extract(q.payload,'$.next.packageId'))
 AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial k WHERE k.event_id=NEW.event_id AND k.status='Provisional')
)
BEGIN SELECT RAISE(ABORT,'MIXER_AMENDMENT_FIRST_RELEASE_REQUIRED'); END;

DROP TRIGGER IF EXISTS ops_mixer_replacement_guard;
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
 AND (NOT EXISTS(SELECT 1 FROM weekly_planning_po_links l WHERE l.event_id=NEW.event_id) OR EXISTS(SELECT 1 FROM ops_mixer_linked_release t JOIN ops_mixer_po_proposal p ON p.request_id=t.request_id JOIN po_orders o ON o.id=p.order_id JOIN weekly_planning_po_links l ON l.event_id=t.event_id AND l.order_id=o.id WHERE t.request_id=NEW.request_id AND t.event_id=NEW.event_id AND t.planning_revision=NEW.planning_revision AND t.activation=NEW.activation AND p.order_revision=o.revision AND o.status='Draft' AND o.plan_json=p.prior_plan AND o.snapshot_json=p.prior_snapshot AND l.input_stamp=t.prior_stamp))
 AND NOT EXISTS(SELECT 1 FROM ops_event_sheet s WHERE s.event_id=NEW.event_id AND (s.status<>'Draft' OR s.planner_approved_at IS NOT NULL OR s.client_approved_at IS NOT NULL))
 AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial k WHERE k.event_id=NEW.event_id AND k.status='Provisional')
)
BEGIN SELECT RAISE(ABORT,'MIXER_REPLACEMENT_REVIEW_REQUIRED'); END;

DROP TRIGGER IF EXISTS ops_mixer_activation_guard;
CREATE TRIGGER IF NOT EXISTS ops_mixer_activation_guard BEFORE INSERT ON ops_mixer_upgrade_activation
WHEN NOT EXISTS(
 SELECT 1 FROM ops_mixer_upgrade_draft m JOIN ops_finance_extras e ON e.id=m.finance_extra_id
 WHERE m.event_id=NEW.event_id AND m.revision=NEW.mixer_revision AND m.status='Client accepted' AND length(trim(m.evidence))>0
 AND json_extract(NEW.payload,'$.revision')=m.revision
 AND json_extract(NEW.payload,'$.draftRevision')=json_extract(m.payload,'$.draftRevision')
 AND json_extract(NEW.payload,'$.masterRevision')=json_extract(m.payload,'$.masterRevision')
 AND json_extract(NEW.payload,'$.quote')=json_extract(m.payload,'$.quote')
 AND e.client_status='Draft' AND e.billing_status='Unbilled'
 AND e.unit_sale_pence=json_extract(m.payload,'$.quote.netPence')
 AND e.vat_basis_points=json_extract(m.payload,'$.quote.vatBasisPoints')
 AND EXISTS(SELECT 1 FROM weekly_planning_state w,json_each(w.payload,'$.events') v
  WHERE w.singleton=1 AND json_extract(v.value,'$.id')=NEW.event_id
   AND json_extract(v.value,'$.approvedDrinksPackages.mixerActivation')=json(NEW.payload)
   AND json_extract(v.value,'$.approvedDrinksPackages.draftRevision')=json_extract(m.payload,'$.draftRevision')
   AND json_extract(v.value,'$.approvedDrinksPackages.masterRevision')=json_extract(m.payload,'$.masterRevision'))
 AND (NOT EXISTS(SELECT 1 FROM weekly_planning_po_links l WHERE l.event_id=NEW.event_id) OR EXISTS(SELECT 1 FROM ops_mixer_linked_release t JOIN ops_mixer_amendment_release x ON x.request_id=t.request_id JOIN weekly_planning_state w ON w.singleton=1 AND w.revision=t.planning_revision+1 WHERE t.event_id=NEW.event_id AND x.activation=NEW.payload AND x.planning_revision=t.planning_revision))
)
BEGIN SELECT RAISE(ABORT,'MIXER_ACTIVATION_REVIEW_REQUIRED'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_linked_release_apply AFTER INSERT ON ops_mixer_linked_release
BEGIN
 INSERT INTO ops_mixer_amendment_release(request_id,event_id,quote_payload,activation,finance_extra_id,planning_revision,approved_by,approved_at)
 SELECT NEW.request_id,NEW.event_id,p.quote_payload,NEW.activation,NEW.finance_extra_id,NEW.planning_revision,NEW.approved_by,NEW.approved_at
 FROM ops_mixer_po_proposal p WHERE p.request_id=NEW.request_id AND NEW.prior_activation IS NULL;
 INSERT INTO ops_mixer_replacement_release(request_id,event_id,prior_activation,activation,quote_payload,planning_revision,approved_by,approved_at)
 SELECT NEW.request_id,NEW.event_id,NEW.prior_activation,NEW.activation,p.quote_payload,NEW.planning_revision,NEW.approved_by,NEW.approved_at
 FROM ops_mixer_po_proposal p WHERE p.request_id=NEW.request_id AND NEW.prior_activation IS NOT NULL;
 UPDATE po_orders SET
 plan_json=(SELECT json_set(p.proposed_plan,'$.planningInputStamp',NEW.next_stamp,'$.protectedAmendment',json_object('version',1,'previousRevision',p.order_revision,'reason','Accepted mixer amendment '||NEW.request_id,'actor',NEW.approved_by,'kind','order','recordedAt',NEW.approved_at),'$.mixerReissuePending',NEW.request_id) FROM ops_mixer_po_proposal p WHERE p.request_id=NEW.request_id),
 snapshot_json=(SELECT proposed_snapshot FROM ops_mixer_po_proposal WHERE request_id=NEW.request_id),
 revision=revision+1,updated_at=NEW.approved_at
 WHERE id=(SELECT order_id FROM ops_mixer_po_proposal WHERE request_id=NEW.request_id)
 AND revision=(SELECT order_revision FROM ops_mixer_po_proposal WHERE request_id=NEW.request_id) AND status='Draft';
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'MIXER_AMENDMENT_PO_REVIEW_REQUIRED') END;
 INSERT INTO po_order_revisions(order_id,revision,changed_by,plan_json,snapshot_json,changed_at)
 SELECT o.id,o.revision,NEW.approved_by,o.plan_json,o.snapshot_json,NEW.approved_at
 FROM po_orders o JOIN ops_mixer_po_proposal p ON p.order_id=o.id WHERE p.request_id=NEW.request_id;
 UPDATE weekly_planning_po_links SET input_stamp=NEW.next_stamp WHERE event_id=NEW.event_id AND input_stamp=NEW.prior_stamp AND order_id=(SELECT order_id FROM ops_mixer_po_proposal WHERE request_id=NEW.request_id);
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'MIXER_AMENDMENT_PO_REVIEW_REQUIRED') END;
END;
