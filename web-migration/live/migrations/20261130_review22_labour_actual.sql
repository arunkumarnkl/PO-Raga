-- Separate Finance actual attendance. No legacy records are modified.
CREATE TABLE IF NOT EXISTS r22_finance_labour (
 event_id TEXT PRIMARY KEY,
 revision INTEGER NOT NULL CHECK(revision>0),
 status TEXT NOT NULL CHECK(status IN ('draft','finalised')),
 basis TEXT NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload) AND json_type(payload)='object'),
 updated_by TEXT NOT NULL REFERENCES auth_users(id),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TRIGGER IF NOT EXISTS r22_finance_labour_final_update BEFORE UPDATE ON r22_finance_labour
 WHEN OLD.status='finalised'
 BEGIN SELECT RAISE(ABORT,'FINANCE_LABOUR_FINALISED'); END;
CREATE TRIGGER IF NOT EXISTS r22_finance_labour_final_delete BEFORE DELETE ON r22_finance_labour
 WHEN OLD.status='finalised'
 BEGIN SELECT RAISE(ABORT,'FINANCE_LABOUR_FINALISED'); END;
