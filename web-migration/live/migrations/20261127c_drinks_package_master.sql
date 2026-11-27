-- Versioned, event-scoped package catalogue and planner proposals.
CREATE TABLE IF NOT EXISTS ops_drinks_package_master (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1), payload TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>0), updated_by TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ops_drinks_package_requests (
 event_id TEXT PRIMARY KEY, payload TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>0), updated_by TEXT NOT NULL
);
