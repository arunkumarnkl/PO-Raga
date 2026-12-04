-- Additive: track actual reported prints separately from approval and packing.
CREATE TABLE IF NOT EXISTS ops_allergen_print_receipts (
 event_id TEXT NOT NULL,
 department TEXT NOT NULL CHECK(department IN ('Kitchen','Operations')),
 fingerprint TEXT NOT NULL,
 menu_revision INTEGER NOT NULL,
 printed_at INTEGER NOT NULL,
 printed_by TEXT NOT NULL,
 PRIMARY KEY(event_id,department)
);
