-- Preserve all existing commercial extras; legacy rows remain unlinked.
ALTER TABLE ops_finance_extras ADD COLUMN operational_key TEXT NOT NULL DEFAULT '';
ALTER TABLE ops_finance_extras ADD COLUMN operational_target TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS ops_finance_extras_operational_event ON ops_finance_extras(event_id,operational_target,client_status);
