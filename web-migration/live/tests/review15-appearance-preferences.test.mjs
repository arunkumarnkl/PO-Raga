import test from "node:test";
import assert from "node:assert/strict";
import {logoGold,resolvedPalette,preferenceKey,readAppearance,saveAppearance} from "../public/appearance-preferences.mjs";
test("Only the app-wide Violet or Gold theme resolves",()=>{
 assert.equal(resolvedPalette(null,"workspace","inherit",true),"sage");
 assert.equal(resolvedPalette({theme:"gold"},"workspace","system",false),"gold");
 assert.equal(resolvedPalette({theme:"gold"},"workspace","system",true),"gold");
 assert.equal(resolvedPalette({theme:"dark"},"workspace","light",true),"sage");
 assert.equal(resolvedPalette({theme:"grey"},"workspace","dark",false),"sage");
});
test("Legacy section-level themes cannot override the unified palette",()=>{
 const settings={theme:"sage",sectionThemes:{staffing:"gold"}};
 assert.equal(resolvedPalette(settings,"staffing","inherit",true),"sage");
 assert.equal(resolvedPalette(settings,"planning","inherit",true),"sage");
 assert.equal(resolvedPalette({theme:"invalid"},"workspace","invalid",true),"sage");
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

test("Logo gold sampling ignores backgrounds and transparent pixels",()=>{
 const gold=[194,156,77,255],white=[255,255,255,255],black=[0,0,0,255],transparent=[200,150,20,0];
 assert.equal(logoGold(new Uint8Array([...gold,...gold,...gold,...gold,...white,...black,...transparent])),"#c29c4d");
 assert.equal(logoGold(new Uint8Array([...white,...black,...transparent])),null);
});
