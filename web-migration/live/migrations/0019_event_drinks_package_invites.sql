-- Client-facing Drinks Package selection invitations.
-- New schema only; no production migration unless separately approved.
CREATE TABLE IF NOT EXISTS event_package_invitations (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  event_id TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('active','pending_review','approved','rejected','revoked')),
  sent_at INTEGER,
  proposal_json TEXT,
  proposal_version INTEGER NOT NULL DEFAULT 0,
  proposal_at INTEGER,
  reviewed_by TEXT,
  reviewed_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_event_package_invites_event ON event_package_invitations(event_id,status,expires_at);
CREATE TABLE IF NOT EXISTS event_package_client_sessions (
  session_hash TEXT PRIMARY KEY,
  invitation_id TEXT NOT NULL REFERENCES event_package_invitations(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_event_package_client_sessions_invite ON event_package_client_sessions(invitation_id,expires_at);
CREATE TABLE IF NOT EXISTS event_package_invite_audit (
  id TEXT PRIMARY KEY,
  invitation_id TEXT NOT NULL REFERENCES event_package_invitations(id),
  event_id TEXT NOT NULL,
  action TEXT NOT NULL,
  actor TEXT NOT NULL,
  payload_json TEXT,
  created_at INTEGER NOT NULL
);
