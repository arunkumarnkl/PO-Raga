SELECT name,sql FROM sqlite_master WHERE name='users';
SELECT role,COUNT(*) AS account_count FROM users GROUP BY role;
SELECT
 (SELECT COUNT(*) FROM users) AS users,
 (SELECT COUNT(*) FROM events) AS events,
 (SELECT COUNT(*) FROM auth_sessions) AS auth_sessions,
 (SELECT COUNT(*) FROM client_links) AS client_links,
 (SELECT COUNT(*) FROM design_submissions) AS design_submissions,
 (SELECT COUNT(*) FROM app_settings) AS app_settings,
 (SELECT COUNT(*) FROM audit_log) AS audit_log;
PRAGMA foreign_key_check;
