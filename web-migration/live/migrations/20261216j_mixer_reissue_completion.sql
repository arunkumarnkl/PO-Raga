-- Completion is a separate receipt; keep the issued PO revision unchanged.
CREATE TABLE IF NOT EXISTS ops_mixer_reissue_completion (
 request_id TEXT PRIMARY KEY REFERENCES ops_mixer_linked_release(request_id),
 order_id TEXT NOT NULL REFERENCES po_orders(id),
 order_revision INTEGER NOT NULL CHECK(order_revision>0),
 evidence TEXT NOT NULL CHECK(length(trim(evidence)) BETWEEN 1 AND 500),
 reviewed_by TEXT NOT NULL,
 reviewed_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TRIGGER IF NOT EXISTS ops_mixer_reissue_completion_guard BEFORE INSERT ON ops_mixer_reissue_completion
WHEN NOT EXISTS(
 SELECT 1 FROM ops_mixer_linked_release r JOIN ops_mixer_po_proposal p ON p.request_id=r.request_id
 JOIN po_orders o ON o.id=p.order_id JOIN weekly_planning_po_links l ON l.order_id=o.id AND l.event_id=r.event_id
 WHERE r.request_id=NEW.request_id AND o.id=NEW.order_id AND o.revision=NEW.order_revision
 AND o.revision=p.order_revision+1 AND o.status='Draft' AND json_extract(o.plan_json,'$.mixerReissuePending')=r.request_id
 AND l.input_stamp=r.next_stamp
 AND NOT EXISTS(SELECT 1 FROM po_mail_dispatch d JOIN ops_supplier_mail_snapshots s ON s.dispatch_key=d.dispatch_key WHERE s.order_id=o.id AND s.order_kind='Drinks' AND d.state='pending')
)
BEGIN SELECT RAISE(ABORT,'MIXER_SUPPLIER_REISSUE_REVIEW_REQUIRED'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_reissue_completion_no_update BEFORE UPDATE ON ops_mixer_reissue_completion
BEGIN SELECT RAISE(ABORT,'MIXER_REISSUE_COMPLETION_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS ops_mixer_reissue_completion_no_delete BEFORE DELETE ON ops_mixer_reissue_completion
BEGIN SELECT RAISE(ABORT,'MIXER_REISSUE_COMPLETION_IMMUTABLE'); END;
