-- Private source-of-truth snapshots, imported server-side from private GitHub repository.
-- Never bind or expose the full source JSON files as public static assets.
CREATE TABLE IF NOT EXISTS po_master_snapshots (
  dataset TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  row_count INTEGER NOT NULL,
  imported_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
