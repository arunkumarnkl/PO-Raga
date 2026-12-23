import test from "node:test";
import assert from "node:assert/strict";
import {settingsGroups,SETTINGS_GROUPS,WORKSPACE_SETTINGS} from "../public/related-settings.mjs";

test("module settings expose the appropriate editors",()=>{
 assert.deepEqual(settingsGroups("staffing")[0].items.map(([id])=>id),["staffing","staffmatrix"]);
 assert.ok(settingsGroups("purchase")[0].items.some(([id])=>id==="drinksPackages"));
 assert.ok(settingsGroups("menu")[0].items.some(([id])=>id==="menustudio"));
 assert.equal(WORKSPACE_SETTINGS["po-workspace"],"purchase");
});
test("directory filters inaccessible entries and empty groups",()=>{
 const groups=settingsGroups("all",id=>id==="formulas");
 assert.equal(groups.length,1);
 assert.deepEqual(groups[0].items.map(([id])=>id),["formulas"]);
 assert.deepEqual(settingsGroups("purchase",()=>false),[]);
});
test("search is case insensitive and stays within the requested scope",()=>{
 assert.ok(settingsGroups("all",()=>true,"DRINKS PACKAGES").length);
 assert.deepEqual(settingsGroups("staffing",()=>true,"drinks"),[]);
 assert.deepEqual(settingsGroups("all",()=>true,"unmatched term"),[]);
});
test("master directory contains each editor once",()=>{
 const ids=settingsGroups().flatMap(g=>g.items.map(([id])=>id));
 assert.equal(new Set(ids).size,ids.length);
 assert.equal(new Set(SETTINGS_GROUPS.map(g=>g.id)).size,SETTINGS_GROUPS.length);
});
