import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolvedPalette,resolvedAppearance} from "../public/appearance-preferences.mjs";
import {defaultAppearance,defaultPersonalAppearance} from "../appearance-settings.mjs";
const src=path=>readFileSync(new URL(path,import.meta.url),"utf8");

test("Only gold applies across modules regardless of legacy and device settings",()=>{
 const app=src("../public/app.mjs"),admin=src("../public/admin-ui.mjs"),html=src("../public/index.html");
 for(const theme of ["sage","gold","grey","dark","plum","unknown"]){
  const expected="gold";
  for(const scope of ["workspace","planning","staffing","drinks","cclg"]){
   assert.equal(resolvedAppearance({theme,sectionThemes:{staffing:"dark",planning:"plum"}},scope,{defaults:defaultAppearance,personal:{mode:"dark",density:"compact"}},true).theme,expected);
  }
 }
 assert.match(app,/resolvedAppearance\(appearanceSettings,scope,accountAppearance\)/);
 assert.match(app,/page\.dataset\.poTheme=theme/);
 assert.match(app,/host\.dataset\.poTheme=theme/);
 assert.doesNotMatch(admin,/themeChoice|admin-po-theme/);
 assert.match(html,/<html[^>]+data-po-theme="gold"/);
 assert.doesNotMatch(html,/admin-po-theme|Unified theme/);
 assert.doesNotMatch(html,/id="(?:personal-appearance|admin-theme-scope|admin-review-appearance|admin-review-accent)"/);
 assert.doesNotMatch(app,/deviceAppearance|personal-appearance/);
});

test("Database migration changes appearance only and preserves existing schema constraints",()=>{
 const sql=src("../migrations/0029_plain_white_black_default.sql");
 assert.match(sql,/INSERT INTO po_workspace_appearance\(scope,theme\)/);
 assert.match(sql,/VALUES\('workspace','grey'\)/);
 assert.match(sql,/UPDATE po_workspace_appearance SET theme='grey'/);
 assert.doesNotMatch(sql,/\b(DROP|DELETE|ALTER)\b/i);
 assert.doesNotMatch(sql,/\b(UPDATE|INSERT)\s+(?:INTO\s+)?(?:weekly_planning|po_history|auth_users|ops_event_sheet)/i);
 const old=src("../migrations/0017_po_workspace_appearance.sql");
 assert.match(old,/CHECK \(theme IN \('plum','sage','gold','grey','dark'\)\)/);
});

test("Gold screen tables keep thin borders and solid status cells",()=>{
 const css=src("../public/operations-theme.css"),planning=src("../public/planning.css");
 assert.match(css,/--ui-action:#5B348E/);
 assert.match(css,/--ui-action-text:#FFFFFF/);
 assert.match(css,/--ui-input-text:#111827/);
 assert.match(css,/--ui-action:#D6B76A/);
 assert.match(css,/--ui-action-text:#111111/);
 assert.match(css,/border:1px solid var\(--brand-logo-gold,#B69A58\)!important/);
 assert.match(planning,/--plan-action:#5B348E;--plan-action-text:#FFFFFF/);
 assert.match(planning,/--plan-action:#D6B76A;--plan-action-text:#111111/);
 assert.match(css,/@media screen/);
 assert.match(css,/--gold-table-line:#9b7317/);
 assert.match(css,/border:1px solid var\(--gold-table-line\)/);
 assert.match(css,/background:var\(--status-bg\)!important/);
});
