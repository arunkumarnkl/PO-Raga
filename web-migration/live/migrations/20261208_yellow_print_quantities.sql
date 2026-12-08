-- Preserve the last confirmed Yellow Zone print independently of preparation.
ALTER TABLE ops_yellow_dispatch_receipts ADD COLUMN printed_quantities TEXT;
ALTER TABLE ops_yellow_dispatch_receipts ADD COLUMN snapshot_printed_at INTEGER;
