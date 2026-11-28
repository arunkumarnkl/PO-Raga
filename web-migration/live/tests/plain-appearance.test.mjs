import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolvedPalette,resolvedAppearance} from "../public/appearance-preferences.mjs";
import {defaultAppearance,defaultPersonalAppearance} from "../appearance-settings.mjs";
const src=path=>readFileSync(new URL(path,import.meta.url),"utf8");

test("System is the default and resolves to the plain white / black light palette, not Sage",()=>{
 const app=src("../public/app.mjs");
 const worker=src("../worker.mjs");
 const admin=src("../public/admin-ui.mjs");
 const html=src("../public/index.html");
 assert.equal(defaultAppearance.mode,"system");
 const account={defaults:defaultAppearance,personal:defaultPersonalAppearance};
 assert.equal(resolvedAppearance({theme:"sage"},"workspace",account,false).theme,"grey");
 assert.equal(resolvedAppearance({theme:"sage"},"workspace",account,true).theme,"dark");
 assert.equal(resolvedAppearance({theme:"sage"},"workspace",{...account,personal:{mode:"light",density:"inherit"}},true).theme,"grey");
 assert.equal(resolvedPalette({theme:"unknown"},"workspace","inherit",false),"grey");
 assert.equal(resolvedAppearance({theme:"sage"},"workspace",{...account,defaults:{...defaultAppearance,mode:"legacy"}},false).theme,"sage");
 assert.match(app,/resolvedAppearance\(appearanceSettings,scope,accountAppearance,deviceAppearance\.matches,personalAppearance\)/);
 assert.match(app,/page\.dataset\.poTheme=theme/);
 assert.match(app,/host\.dataset\.poTheme=theme/);
 assert.match(app,/deviceAppearance\.addEventListener\("change"/);
 assert.match(app,/host\.dataset\.poTheme=document\.documentElement\.dataset\.poTheme\|\|"grey"/);
 assert.match(worker,/theme:sectionThemes\.workspace\|\|legacy\?\.theme\|\|"grey"/);
 assert.match(admin,/appearanceData\?\.theme\|\|"grey"/);
 assert.match(html,/<option value="grey">Plain White · Black Text \(Default\)<\/option>/);
});

test("White and black palette works on integrated modules and shadow DOM Planning",()=>{
 const css=src("../public/operations-theme.css"),planning=src("../public/planning.css");
 assert.match(css,/DEFAULT APPEARANCE: Plain White \/ Black Text/);
 assert.match(css,/:root\[data-po-theme="grey"\] body\.ops-unified/);
 assert.match(css,/--ui-bg:#fff;--ui-surface:#fff;--ui-soft:#fff/);
 assert.match(css,/--ui-text:#000;--ui-muted:#000/);
 assert.match(css,/body\.ops-unified #workspace \*:not\(svg\)/);
 assert.match(planning,/:host\(\[data-po-theme="grey"\]\)/);
 assert.match(planning,/--navy:#000;--text:#000;--muted:#000/);
 assert.match(css,/@media screen/);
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
