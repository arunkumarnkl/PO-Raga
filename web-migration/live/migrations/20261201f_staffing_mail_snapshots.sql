-- Keep recipient-specific staffing snapshots; only submitted dispatches are baselines.
CREATE TABLE IF NOT EXISTS ops_staffing_mail_snapshots (
 dispatch_key TEXT NOT NULL,event_id TEXT NOT NULL,agency_id TEXT NOT NULL,
 recipient TEXT NOT NULL,section_json TEXT NOT NULL,
 PRIMARY KEY(dispatch_key,event_id,agency_id)
);
CREATE INDEX IF NOT EXISTS ops_staffing_mail_event ON ops_staffing_mail_snapshots(event_id,agency_id);
