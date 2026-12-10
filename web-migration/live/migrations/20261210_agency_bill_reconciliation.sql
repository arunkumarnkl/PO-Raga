-- Event-specific agency invoices are separate from attendance records.
-- A revised invoice retains its prior version; reports must not add invoice labour twice.
CREATE TABLE IF NOT EXISTS r22_event_agency_bills (
 event_id TEXT NOT NULL,
 agency_id TEXT NOT NULL,
 invoice_reference TEXT NOT NULL COLLATE NOCASE,
 revision INTEGER NOT NULL CHECK(revision>=1),
 payload TEXT NOT NULL,
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(event_id, agency_id),
 UNIQUE(agency_id, invoice_reference)
);
CREATE TABLE IF NOT EXISTS r22_event_agency_bill_history (
 event_id TEXT NOT NULL,
 agency_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),
 payload TEXT NOT NULL,
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL,
 PRIMARY KEY(event_id, agency_id, revision)
);
