-- Weekly operations workspace alongside the existing PO data.
CREATE TABLE IF NOT EXISTS weekly_planning_state (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 revision INTEGER NOT NULL CHECK(revision>=1),
 payload TEXT NOT NULL,
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS weekly_planning_members (
 user_id TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
 role TEXT NOT NULL CHECK(role IN ('GM','Planner'))
);
CREATE TABLE IF NOT EXISTS weekly_planning_po_links (
 event_id TEXT PRIMARY KEY,
 order_id TEXT NOT NULL UNIQUE REFERENCES po_orders(id) ON DELETE CASCADE,
 input_stamp TEXT NOT NULL
);
