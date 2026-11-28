import test from "node:test";
import assert from "node:assert/strict";
import {resolvedPalette,preferenceKey,readAppearance,saveAppearance} from "../public/appearance-preferences.mjs";
test("system follows current device while explicit modes remain fixed",()=>{
 assert.equal(resolvedPalette(null,"workspace","inherit",true),"dark");
 assert.equal(resolvedPalette({theme:"gold"},"workspace","system",false),"grey");
 assert.equal(resolvedPalette({theme:"gold"},"workspace","system",true),"dark");
 assert.equal(resolvedPalette({theme:"dark"},"workspace","light",true),"grey");
 assert.equal(resolvedPalette({theme:"grey"},"workspace","dark",false),"dark");
});
test("inherit preserves global and section-level legacy admin settings",()=>{
 const settings={theme:"sage",sectionThemes:{staffing:"gold"}};
 assert.equal(resolvedPalette(settings,"staffing","inherit",true),"gold");
 assert.equal(resolvedPalette(settings,"planning","inherit",true),"sage");
 assert.equal(resolvedPalette({theme:"invalid"},"workspace","invalid",true),"grey");
});
test("device preferences isolate account names and clear to admin default",()=>{
 const values=new Map();
 const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 assert.equal(saveAppearance(storage,"PlannerA","dark"),true);
 assert.equal(readAppearance(storage,"plannera"),"dark");
 assert.equal(readAppearance(storage,"PlannerB"),"inherit");
 assert.equal(saveAppearance(storage,"PlannerA","inherit"),true);
 assert.equal(readAppearance(storage,"PlannerA"),"inherit");
 assert.equal(saveAppearance(storage,"PlannerA","invalid"),false);
 assert.equal(preferenceKey(""),null);
});
test("blocked browser storage does not prevent workspace rendering",()=>{
 const storage={getItem(){throw Error("blocked")},setItem(){throw Error("blocked")}};
 assert.equal(readAppearance(storage,"PlannerA"),"inherit");
 assert.equal(saveAppearance(storage,"PlannerA","system"),false);
 assert.equal(saveAppearance(null,"PlannerA","dark"),false);
});
