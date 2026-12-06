-- Additive migration. Existing password sessions are unaffected.
CREATE TABLE IF NOT EXISTS auth_pin_accounts (
 user_id TEXT PRIMARY KEY REFERENCES auth_users(id),
 failures INTEGER NOT NULL DEFAULT 0 CHECK(failures BETWEEN 0 AND 5),
 disabled INTEGER NOT NULL DEFAULT 0 CHECK(disabled IN (0,1)),
 generation TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS auth_pin_devices (
 token_hash TEXT NOT NULL,
 user_id TEXT NOT NULL REFERENCES auth_users(id),
 salt TEXT NOT NULL,
 verifier TEXT NOT NULL,
 binding TEXT NOT NULL,
 expires_at INTEGER NOT NULL,
 last_used INTEGER NOT NULL,
 failures INTEGER NOT NULL DEFAULT 0 CHECK(failures BETWEEN 0 AND 5),
 PRIMARY KEY(token_hash,user_id)
);
CREATE INDEX IF NOT EXISTS auth_pin_devices_user ON auth_pin_devices(user_id);
CREATE TABLE IF NOT EXISTS auth_pin_sessions (
 token_hash TEXT PRIMARY KEY REFERENCES auth_sessions(token_hash) ON DELETE CASCADE,
 device_hash TEXT NOT NULL,
 user_id TEXT NOT NULL,
 binding TEXT NOT NULL,
 generation TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS auth_pin_revoke_user_update
 AFTER UPDATE OF password_hash,role,username,must_reset ON auth_users
 WHEN OLD.password_hash<>NEW.password_hash OR OLD.role<>NEW.role OR OLD.username<>NEW.username OR OLD.must_reset<>NEW.must_reset
 BEGIN
 DELETE FROM auth_pin_devices WHERE user_id=NEW.id;
 UPDATE auth_pin_accounts SET generation=lower(hex(randomblob(16))),failures=0 WHERE user_id=NEW.id;
 END;
CREATE TRIGGER IF NOT EXISTS auth_pin_revoke_user_delete
 AFTER INSERT ON auth_user_deletions
 BEGIN
 DELETE FROM auth_pin_devices WHERE user_id=NEW.user_id;
 UPDATE auth_pin_accounts SET generation=lower(hex(randomblob(16))),failures=0 WHERE user_id=NEW.user_id;
 END;

CREATE TRIGGER IF NOT EXISTS pin_revoke_auth_staff_access_insert
 AFTER INSERT ON auth_staff_access
 BEGIN
 DELETE FROM auth_pin_devices WHERE user_id=NEW.user_id;
 UPDATE auth_pin_accounts SET generation=lower(hex(randomblob(16))),failures=0 WHERE user_id=NEW.user_id;
 END;

CREATE TRIGGER IF NOT EXISTS pin_revoke_auth_staff_access_update
 AFTER UPDATE ON auth_staff_access
 BEGIN
 DELETE FROM auth_pin_devices WHERE user_id=NEW.user_id;
 UPDATE auth_pin_accounts SET generation=lower(hex(randomblob(16))),failures=0 WHERE user_id=NEW.user_id;
 END;

CREATE TRIGGER IF NOT EXISTS pin_revoke_auth_staff_access_delete
 AFTER DELETE ON auth_staff_access
 BEGIN
 DELETE FROM auth_pin_devices WHERE user_id=OLD.user_id;
 UPDATE auth_pin_accounts SET generation=lower(hex(randomblob(16))),failures=0 WHERE user_id=OLD.user_id;
 END;

CREATE TRIGGER IF NOT EXISTS pin_revoke_weekly_planning_members_insert
 AFTER INSERT ON weekly_planning_members
 BEGIN
 DELETE FROM auth_pin_devices WHERE user_id=NEW.user_id;
 UPDATE auth_pin_accounts SET generation=lower(hex(randomblob(16))),failures=0 WHERE user_id=NEW.user_id;
 END;

CREATE TRIGGER IF NOT EXISTS pin_revoke_weekly_planning_members_update
 AFTER UPDATE ON weekly_planning_members
 BEGIN
 DELETE FROM auth_pin_devices WHERE user_id=NEW.user_id;
 UPDATE auth_pin_accounts SET generation=lower(hex(randomblob(16))),failures=0 WHERE user_id=NEW.user_id;
 END;

CREATE TRIGGER IF NOT EXISTS pin_revoke_weekly_planning_members_delete
 AFTER DELETE ON weekly_planning_members
 BEGIN
 DELETE FROM auth_pin_devices WHERE user_id=OLD.user_id;
 UPDATE auth_pin_accounts SET generation=lower(hex(randomblob(16))),failures=0 WHERE user_id=OLD.user_id;
 END;

CREATE TRIGGER IF NOT EXISTS pin_revoke_ops_team_access_insert
 AFTER INSERT ON ops_team_access
 BEGIN
 DELETE FROM auth_pin_devices WHERE user_id=NEW.user_id;
 UPDATE auth_pin_accounts SET generation=lower(hex(randomblob(16))),failures=0 WHERE user_id=NEW.user_id;
 END;

CREATE TRIGGER IF NOT EXISTS pin_revoke_ops_team_access_update
 AFTER UPDATE ON ops_team_access
 BEGIN
 DELETE FROM auth_pin_devices WHERE user_id=NEW.user_id;
 UPDATE auth_pin_accounts SET generation=lower(hex(randomblob(16))),failures=0 WHERE user_id=NEW.user_id;
 END;

CREATE TRIGGER IF NOT EXISTS pin_revoke_ops_team_access_delete
 AFTER DELETE ON ops_team_access
 BEGIN
 DELETE FROM auth_pin_devices WHERE user_id=OLD.user_id;
 UPDATE auth_pin_accounts SET generation=lower(hex(randomblob(16))),failures=0 WHERE user_id=OLD.user_id;
 END;

CREATE TRIGGER IF NOT EXISTS pin_revoke_r22_user_policy_overrides_insert
 AFTER INSERT ON r22_user_policy_overrides
 BEGIN
 DELETE FROM auth_pin_devices WHERE user_id=NEW.user_id;
 UPDATE auth_pin_accounts SET generation=lower(hex(randomblob(16))),failures=0 WHERE user_id=NEW.user_id;
 END;

CREATE TRIGGER IF NOT EXISTS pin_revoke_r22_user_policy_overrides_update
 AFTER UPDATE ON r22_user_policy_overrides
 BEGIN
 DELETE FROM auth_pin_devices WHERE user_id=NEW.user_id;
 UPDATE auth_pin_accounts SET generation=lower(hex(randomblob(16))),failures=0 WHERE user_id=NEW.user_id;
 END;

CREATE TRIGGER IF NOT EXISTS pin_revoke_r22_user_policy_overrides_delete
 AFTER DELETE ON r22_user_policy_overrides
 BEGIN
 DELETE FROM auth_pin_devices WHERE user_id=OLD.user_id;
 UPDATE auth_pin_accounts SET generation=lower(hex(randomblob(16))),failures=0 WHERE user_id=OLD.user_id;
 END;
