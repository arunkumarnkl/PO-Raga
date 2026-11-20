CREATE TABLE IF NOT EXISTS po_email_sender_settings (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 staffing_from TEXT NOT NULL DEFAULT 'eventsteam4@ragasaan.com',
 staffing_cc TEXT NOT NULL DEFAULT 'staffing@ragasaan.com',
 po_from TEXT NOT NULL DEFAULT 'kumar@ragasaan.com'
);
INSERT OR IGNORE INTO po_email_sender_settings(singleton,staffing_from,staffing_cc,po_from)
VALUES(1,'eventsteam4@ragasaan.com','staffing@ragasaan.com','kumar@ragasaan.com');
