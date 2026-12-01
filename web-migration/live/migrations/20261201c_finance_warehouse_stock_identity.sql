-- Preserve original product identity when a Finance extra changes. Existing reviews remain intact.
ALTER TABLE ops_finance_warehouse_review ADD COLUMN source_key TEXT NOT NULL DEFAULT '';
