-- Dedicated per-zone and per-department operational instructions.
-- Does not alter routing, formulas, stock, suppliers, or existing PO records.
CREATE TABLE IF NOT EXISTS ops_zone_guidance (
 zone TEXT NOT NULL CHECK(zone IN ('BLUE','PURPLE','GREEN','YELLOW')),
 department TEXT NOT NULL DEFAULT '',
 routing_note TEXT NOT NULL DEFAULT '',
 packing_note TEXT NOT NULL DEFAULT '',
 printing_note TEXT NOT NULL DEFAULT '',
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_by TEXT NOT NULL REFERENCES auth_users(id),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(zone,department)
);
CREATE INDEX IF NOT EXISTS idx_ops_zone_guidance_zone ON ops_zone_guidance(zone,department);
