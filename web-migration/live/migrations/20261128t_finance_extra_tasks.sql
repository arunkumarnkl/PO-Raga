-- Task metadata only: existing extra values and approvals remain unchanged.
CREATE TABLE IF NOT EXISTS ops_finance_extra_task (
 extra_id TEXT PRIMARY KEY,
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1),
 assignee_user_id TEXT,
 submitted_at INTEGER,
 accepted_at INTEGER,
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS ops_finance_extra_owner_rules (
 user_id TEXT PRIMARY KEY,
 revision INTEGER NOT NULL CHECK(revision>=1),
 rules TEXT NOT NULL CHECK(json_valid(rules)),
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
-- Saving a new planner addition puts it in the Finance review queue.
-- No retroactive timestamps for legacy rows.
CREATE TRIGGER IF NOT EXISTS ops_finance_extra_task_insert AFTER INSERT ON ops_finance_extras
BEGIN
 INSERT OR IGNORE INTO ops_finance_extra_task(extra_id,submitted_at,accepted_at,updated_by)
 VALUES(NEW.id,CASE WHEN NEW.client_status IN ('Draft','Sent') THEN unixepoch() END,CASE WHEN NEW.client_status='Accepted' THEN unixepoch() END,NEW.updated_by);
END;
CREATE TRIGGER IF NOT EXISTS ops_finance_extra_task_transition AFTER UPDATE ON ops_finance_extras
WHEN (NEW.client_status='Accepted' AND OLD.client_status<>'Accepted')
 OR (NEW.client_status='Draft' AND (OLD.client_status<>'Draft' OR NEW.category IS NOT OLD.category OR NEW.description IS NOT OLD.description OR NEW.quantity IS NOT OLD.quantity OR NEW.units IS NOT OLD.units OR NEW.unit_cost_pence IS NOT OLD.unit_cost_pence OR NEW.unit_sale_pence IS NOT OLD.unit_sale_pence OR NEW.vat_basis_points IS NOT OLD.vat_basis_points))
 OR (NEW.client_status='Sent' AND OLD.client_status NOT IN ('Draft','Sent'))
BEGIN
 INSERT INTO ops_finance_extra_task(extra_id,submitted_at,accepted_at,updated_by)
 VALUES(NEW.id,CASE WHEN NEW.client_status IN ('Draft','Sent') THEN unixepoch() END,CASE WHEN NEW.client_status='Accepted' THEN unixepoch() END,NEW.updated_by)
 ON CONFLICT(extra_id) DO UPDATE SET
 submitted_at=CASE WHEN NEW.client_status IN ('Draft','Sent') THEN excluded.submitted_at ELSE ops_finance_extra_task.submitted_at END,
 accepted_at=excluded.accepted_at,
 revision=ops_finance_extra_task.revision+1,updated_by=excluded.updated_by,updated_at=unixepoch();
END;
