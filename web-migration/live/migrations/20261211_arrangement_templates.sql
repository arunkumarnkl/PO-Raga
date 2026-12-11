-- Reusable Event Sheet arrangement labels only; never store client notes here.
CREATE TABLE IF NOT EXISTS ops_arrangement_templates (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 templates TEXT NOT NULL,
 updated_by TEXT NOT NULL DEFAULT 'migration',
 updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
INSERT OR IGNORE INTO ops_arrangement_templates(singleton,templates) VALUES(1,'[{"id":"arrangement-1","title":"Stage / Mandap","layout":"single","fields":[{"label":""}],"defaultEnabled":true},{"id":"arrangement-2","title":"Cake","layout":"single","fields":[{"label":""}],"defaultEnabled":true},{"id":"arrangement-3","title":"Guest Book / Easel","layout":"single","fields":[{"label":""}],"defaultEnabled":true},{"id":"arrangement-4","title":"Photo Booth","layout":"single","fields":[{"label":""}],"defaultEnabled":true},{"id":"arrangement-5","title":"Music / Entertainment","layout":"single","fields":[{"label":""}],"defaultEnabled":true},{"id":"arrangement-6","title":"Accommodation","layout":"single","fields":[{"label":""}],"defaultEnabled":true},{"id":"arrangement-7","title":"Parking / Cloakroom","layout":"single","fields":[{"label":""}],"defaultEnabled":true},{"id":"arrangement-8","title":"Favours / Place Cards","layout":"single","fields":[{"label":""}],"defaultEnabled":true}]');
