-- Team contact details remain in the contacts master. Access follows the login ID.
CREATE TABLE IF NOT EXISTS team_login_links(
 contact_id TEXT PRIMARY KEY,
 account TEXT NOT NULL UNIQUE,
 sales INTEGER NOT NULL CHECK(sales IN (0,1)),
 changed_by TEXT NOT NULL,
 changed_at TEXT NOT NULL
);
