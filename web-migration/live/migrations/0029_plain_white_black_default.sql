-- Set the explicitly requested app-wide default to plain white / black.
-- Existing schema permits 'grey'; its palette is now the neutral plain mode.
-- Appearance only: does not touch product, order, user, warehouse or event data.
-- Admin can select another palette later via Master Settings > Appearance.
INSERT INTO po_workspace_appearance(scope,theme)
 VALUES('workspace','grey')
 ON CONFLICT(scope) DO UPDATE SET theme=excluded.theme;
UPDATE po_workspace_appearance SET theme='grey'
 WHERE scope IN ('planning','drinks','cclg','linen','staffing')
   AND theme<>'grey';
