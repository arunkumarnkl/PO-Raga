-- Existing Finance tasks remain team-owned until explicitly assigned.
ALTER TABLE ops_finance_custom_task ADD COLUMN assignee_user_id TEXT;
CREATE INDEX IF NOT EXISTS ops_finance_custom_task_assignee ON ops_finance_custom_task(assignee_user_id,status);
