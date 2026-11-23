-- Versioned role ownership without changing existing permissions/PO tables.
-- "Operations" is a portfolio responsibility, NOT an Admin login role.
CREATE TABLE IF NOT EXISTS ops_portfolio_rules (
 task_key TEXT PRIMARY KEY, label TEXT NOT NULL, category TEXT NOT NULL,
 owner_role TEXT NOT NULL CHECK(owner_role IN ('Planner','Operations','Kitchen','Finance','Management')),
 reviewer_role TEXT NOT NULL DEFAULT '' CHECK(reviewer_role IN ('','Planner','Operations','Kitchen','Finance','Management')),
 due_label TEXT NOT NULL DEFAULT 'Event week',
 requirement TEXT NOT NULL DEFAULT 'When required' CHECK(requirement IN ('Required','When required','Full Hire')),
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_by TEXT NOT NULL DEFAULT 'migration', updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS ops_portfolio_members (
 user_id TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
 role TEXT NOT NULL CHECK(role='Operations'),
 assigned_by TEXT NOT NULL REFERENCES auth_users(id),
 assigned_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS ops_portfolio_event_tasks (
 event_id TEXT NOT NULL, task_key TEXT NOT NULL REFERENCES ops_portfolio_rules(task_key),
 status TEXT NOT NULL DEFAULT 'Not started' CHECK(status IN ('Not started','In progress','Ready for review','Completed','Blocked','Not required')),
 assigned_user_id TEXT REFERENCES auth_users(id) ON DELETE SET NULL,
 note TEXT NOT NULL DEFAULT '',
 revision INTEGER NOT NULL DEFAULT 1,
 completed_by TEXT, completed_at INTEGER,
 reviewed_by TEXT, reviewed_at INTEGER,
 updated_by TEXT NOT NULL, updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(event_id,task_key)
);
CREATE INDEX IF NOT EXISTS idx_portfolio_task_status ON ops_portfolio_event_tasks(task_key,status);
CREATE INDEX IF NOT EXISTS idx_portfolio_event_assignee ON ops_portfolio_event_tasks(assigned_user_id,event_id);
INSERT OR IGNORE INTO ops_portfolio_rules(task_key,label,category,owner_role,reviewer_role,due_label,requirement) VALUES('cclg_po','CCLG Purchase Order','Orders','Planner','Operations','Event week','Required');
INSERT OR IGNORE INTO ops_portfolio_rules(task_key,label,category,owner_role,reviewer_role,due_label,requirement) VALUES('linen_po','Linen Purchase Order','Orders','Planner','Operations','Event week','When required');
INSERT OR IGNORE INTO ops_portfolio_rules(task_key,label,category,owner_role,reviewer_role,due_label,requirement) VALUES('ice_po','Ice Purchase Order','Orders','Planner','Operations','Event week','When required');
INSERT OR IGNORE INTO ops_portfolio_rules(task_key,label,category,owner_role,reviewer_role,due_label,requirement) VALUES('furniture_po','Furniture Purchase Order','Orders','Planner','Operations','Event week','When required');
INSERT OR IGNORE INTO ops_portfolio_rules(task_key,label,category,owner_role,reviewer_role,due_label,requirement) VALUES('drinks_po','Drinks Purchase Order','Orders','Operations','Management','Monday 09:00','When required');
INSERT OR IGNORE INTO ops_portfolio_rules(task_key,label,category,owner_role,reviewer_role,due_label,requirement) VALUES('staffing','Staffing Plan & Agency Requests','Staffing','Operations','Management','Friday 10:00','Required');
INSERT OR IGNORE INTO ops_portfolio_rules(task_key,label,category,owner_role,reviewer_role,due_label,requirement) VALUES('blue_dispatch','Blue Zone Warehouse Dispatch','Warehouse','Operations','Management','Tuesday 09:00','When required');
INSERT OR IGNORE INTO ops_portfolio_rules(task_key,label,category,owner_role,reviewer_role,due_label,requirement) VALUES('purple_packing','Purple Zone Kitchen Equipment Packing','Warehouse','Kitchen','Operations','Event week','Required');
INSERT OR IGNORE INTO ops_portfolio_rules(task_key,label,category,owner_role,reviewer_role,due_label,requirement) VALUES('green_packing','Green Zone Food Preparation Packing','Warehouse','Kitchen','Operations','Event week','Required');
INSERT OR IGNORE INTO ops_portfolio_rules(task_key,label,category,owner_role,reviewer_role,due_label,requirement) VALUES('event_sheet','Event Sheet & Planner Approval','Event Sheet','Planner','Management','Before handover','Required');
INSERT OR IGNORE INTO ops_portfolio_rules(task_key,label,category,owner_role,reviewer_role,due_label,requirement) VALUES('venue_miseenplace','Venue Mis-en-place Sheet','Venue','Planner','Operations','Before venue handover','Full Hire');
INSERT OR IGNORE INTO ops_portfolio_rules(task_key,label,category,owner_role,reviewer_role,due_label,requirement) VALUES('menu_client','Menu Client Selection & Approval','Menu','Planner','Kitchen','Before event approval','Required');
INSERT OR IGNORE INTO ops_portfolio_rules(task_key,label,category,owner_role,reviewer_role,due_label,requirement) VALUES('allergen_review','Menu Allergen Verification','Menu','Kitchen','Planner','Before printing','Required');
INSERT OR IGNORE INTO ops_portfolio_rules(task_key,label,category,owner_role,reviewer_role,due_label,requirement) VALUES('finance_extras','Post-Contract Extras & Upselling','Finance','Planner','Finance','As changes arise','When required');
INSERT OR IGNORE INTO ops_portfolio_rules(task_key,label,category,owner_role,reviewer_role,due_label,requirement) VALUES('finance_billing','Invoices, Receipts & Ledger','Finance','Finance','Management','Per agreement','Required');
