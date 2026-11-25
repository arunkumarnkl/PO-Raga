-- Preserve user foreign keys in saved events and audit records.
-- A tombstoned account can never be reactivated, even by an older Worker.
ALTER TABLE users ADD COLUMN deleted_at TEXT CHECK (deleted_at IS NULL OR active = 0);
