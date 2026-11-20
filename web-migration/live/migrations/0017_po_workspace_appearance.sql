CREATE TABLE IF NOT EXISTS po_workspace_appearance (
 scope TEXT PRIMARY KEY CHECK (scope IN ('workspace','planning','drinks','cclg','linen','staffing')),
 theme TEXT NOT NULL CHECK (theme IN ('plum','sage','gold','grey','dark'))
);
