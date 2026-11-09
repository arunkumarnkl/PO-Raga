-- Hybrid per-item purchasing rules are stored separately from original master JSON.
-- All quantities in this table represent individual items/bottles (not rounded cases).
CREATE TABLE IF NOT EXISTS po_hybrid_guides (
  ingredient_id TEXT NOT NULL,
  meal TEXT NOT NULL CHECK(meal IN ('Breakfast','Lunch','Dinner')),
  method TEXT NOT NULL CHECK(method IN ('per_guest','per_table','fixed','guest_band')),
  rate REAL NOT NULL DEFAULT 0 CHECK(rate >= 0 AND rate <= 100000),
  fixed_units REAL NOT NULL DEFAULT 0 CHECK(fixed_units >= 0 AND fixed_units <= 1000000),
  bands_json TEXT NOT NULL DEFAULT '{}',
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK(revision >= 1),
  updated_by TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(ingredient_id,meal)
);
CREATE INDEX IF NOT EXISTS idx_po_hybrid_guides_meal ON po_hybrid_guides(meal,active);
