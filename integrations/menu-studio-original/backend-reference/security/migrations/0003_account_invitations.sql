-- Additive D1 migration: reusable manual-share invitation links.
-- No email delivery, email provider, DNS/domain settings or verification codes.
-- Apply once after reviewing the LIVE Security Worker schema and taking a D1 Time Travel bookmark.
-- Does not change any existing tables/users/events.
CREATE TABLE IF NOT EXISTS staff_invite_links (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK(role IN ('admin','planner','chef')),
  label TEXT NOT NULL,
  max_uses INTEGER NOT NULL CHECK(max_uses BETWEEN 1 AND 50),
  use_count INTEGER NOT NULL DEFAULT 0 CHECK(use_count >= 0),
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS staff_invite_registrations (
  id TEXT PRIMARY KEY,
  invite_id TEXT NOT NULL REFERENCES staff_invite_links(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL COLLATE NOCASE,
  display_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  reviewed_at TEXT,
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(invite_id,email)
);
CREATE INDEX IF NOT EXISTS idx_staff_invite_link_creator ON staff_invite_links(created_by,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_staff_invite_pending ON staff_invite_registrations(status,created_at DESC);
-- Guard capacity and revocation in the database itself. All registrations require Admin approval.
CREATE TRIGGER IF NOT EXISTS staff_invite_registration_guard
BEFORE INSERT ON staff_invite_registrations
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM staff_invite_links l
    JOIN users u ON u.id=NEW.user_id
    WHERE l.id=NEW.invite_id AND l.revoked_at IS NULL
      AND l.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')
      AND l.use_count < l.max_uses AND u.active=0 AND u.role=l.role
  ) THEN RAISE(ABORT,'Invitation invalid, expired, revoked or full') END;
END;
CREATE TRIGGER IF NOT EXISTS staff_invite_registration_count
AFTER INSERT ON staff_invite_registrations
BEGIN
  UPDATE staff_invite_links SET use_count=use_count+1 WHERE id=NEW.invite_id;
END;
