-- Review record only: no commercial release, PO mutation or supplier notification.
CREATE TABLE IF NOT EXISTS ops_mixer_po_proposal (
 request_id TEXT PRIMARY KEY REFERENCES ops_drinks_amendment_quote(request_id),
 event_id TEXT NOT NULL,
 order_id TEXT NOT NULL REFERENCES po_orders(id),
 order_revision INTEGER NOT NULL CHECK(order_revision>0),
 quote_payload TEXT NOT NULL CHECK(json_valid(quote_payload)),
 prior_plan TEXT NOT NULL CHECK(json_valid(prior_plan)),
 prior_snapshot TEXT NOT NULL CHECK(json_valid(prior_snapshot)),
 proposed_plan TEXT NOT NULL CHECK(json_valid(proposed_plan)),
 proposed_snapshot TEXT NOT NULL CHECK(json_valid(proposed_snapshot)),
 changes_json TEXT NOT NULL CHECK(json_valid(changes_json) AND json_type(changes_json)='array'),
 review_digest TEXT NOT NULL CHECK(length(review_digest)=64),
 reviewed_by TEXT NOT NULL,
 reviewed_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TRIGGER IF NOT EXISTS ops_mixer_po_proposal_guard BEFORE INSERT ON ops_mixer_po_proposal
WHEN NOT EXISTS(
 SELECT 1 FROM ops_drinks_amendment_quote q JOIN ops_drinks_amendment_acceptance a ON a.request_id=q.request_id AND a.quote_payload=q.payload
 JOIN ops_drinks_amendment_request r ON r.id=q.request_id AND r.event_id=q.event_id
 JOIN weekly_planning_po_links l ON l.event_id=q.event_id
 JOIN po_orders o ON o.id=l.order_id
 JOIN weekly_planning_state w ON w.singleton=1
 WHERE q.request_id=NEW.request_id AND q.event_id=NEW.event_id AND q.payload=NEW.quote_payload
 AND o.id=NEW.order_id AND o.revision=NEW.order_revision AND o.status='Draft'
 AND o.plan_json=NEW.prior_plan AND o.snapshot_json=NEW.prior_snapshot
 AND json_extract(NEW.proposed_plan,'$.planningEventId')=NEW.event_id
 AND json_extract(NEW.proposed_plan,'$.planningInputStamp')=l.input_stamp
 AND json_extract(NEW.proposed_plan,'$.packagePolicy.premiumMixerUpgrade')=json_extract(q.payload,'$.next')
 AND w.revision=json_extract(r.basis,'$.planningRevision')
 AND NOT EXISTS(SELECT 1 FROM ops_mixer_amendment_release x WHERE x.request_id=q.request_id)
 AND NOT EXISTS(SELECT 1 FROM ops_mixer_replacement_release x WHERE x.request_id=q.request_id)
)
BEGIN SELECT RAISE(ABORT,'MIXER_AMENDMENT_PO_REVIEW_REQUIRED'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_po_proposal_no_update BEFORE UPDATE ON ops_mixer_po_proposal
BEGIN SELECT RAISE(ABORT,'MIXER_PO_PROPOSAL_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_po_proposal_no_delete BEFORE DELETE ON ops_mixer_po_proposal
BEGIN SELECT RAISE(ABORT,'MIXER_PO_PROPOSAL_IMMUTABLE'); END;
