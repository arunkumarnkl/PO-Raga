import test from "node:test";
import assert from "node:assert/strict";
import {defaultState,loadPreferences,savePreferences,validateEvent,calculateDemoOrder,groupBySupplier} from "../src/wizard-model.mjs";
import {createSampleDocx,xmlEscape} from "../src/docx-export.mjs";
const memory=()=>{const d=new Map();return {getItem:k=>d.get(k)||null,setItem:(k,v)=>d.set(k,v)};};
test("defaults persist only allowed demo choices, not event/contact data",()=>{
 const storage=memory(),s=defaultState();s.venue="Demo Hall";s.eventName="Private wedding";s.contact="Sensitive";
 s.softPackage="Glass";s.sourceOverrides.W="Unit";savePreferences(storage,s);
 const loaded=loadPreferences(storage);assert.equal(loaded.venue,"Demo Hall");assert.equal(loaded.softPackage,"Glass");assert.equal(loaded.sourceOverrides.W,"Unit");
 assert.equal(loaded.eventName,"");assert.equal(loaded.contact,"");
});
test("invalid or malicious stored source values are ignored",()=>{
 const storage=memory();storage.setItem("ragasaan-demo-preferences-v1",JSON.stringify({sourceOverrides:{W:"Unknown",bad:"Supplier"},softPackage:"Malicious"}));
 const p=loadPreferences(storage);assert.deepEqual(p.sourceOverrides,{});assert.equal(p.softPackage,"Regular");
});
test("event requires name, valid date, venue and selected guests",()=>{
 const s=defaultState();assert.equal(validateEvent(s).length,3);
 s.eventName="Test Event";s.venue="Test Hall";s.eventDate="2026-11-22";assert.deepEqual(validateEvent(s),[]);
 s.meals={Breakfast:0,Lunch:0,Dinner:0};assert.equal(validateEvent(s).length,1);
});
test("supplier group, source and quantity overrides are reflected in preview",()=>{
 const s=defaultState();s.quantities.W=7;s.sourceOverrides.W="Unit";
 const r=calculateDemoOrder(s).rows.find(x=>x.ingredient_id==="W");
 assert.equal(r.Quantity,7);assert.equal(r.Source,"Unit");assert.equal(r.Supplier,"Demo Unit Purchases");
 assert.ok(groupBySupplier(calculateDemoOrder(s).rows)["Demo Unit Purchases"]);
});
test("drink selection uses recipe qty and garnish yield",()=>{
 const s=defaultState();s.drinks=[["Demo Vodka Tonic",8]];
 const rows=calculateDemoOrder(s).rows;
 assert.equal(rows.find(x=>x.ingredient_id==="L").Quantity,1);
 assert.equal(rows.find(x=>x.ingredient_id==="V").Quantity,1);
});
test("sample DOCX is a valid ZIP container with escaped XML and label",()=>{
 const event={eventName:'Wedding <Demo> & "Co"',eventDate:"2026-11-22",venue:"Demo Hall",address:"A & B",deliveryTime:"09:00"};
 const rows=[{Supplier:"Demo Supplier",ingredient_id:"A",Ingredient:"Water & Ice",Quantity:2,Unit:"Case",Net:15}];
 const zip=createSampleDocx(event,rows);
 assert.deepEqual([...zip.slice(0,4)],[0x50,0x4b,0x03,0x04]);
 assert.deepEqual([...zip.slice(-22,-18)],[0x50,0x4b,0x05,0x06]);
 const decoded=new TextDecoder().decode(zip);
 assert.ok(decoded.includes("DEMONSTRATION ONLY"));
 assert.ok(decoded.includes("Wedding &lt;Demo&gt; &amp; &quot;Co&quot;"));
 assert.ok(decoded.includes("Water &amp; Ice"));
 assert.equal(xmlEscape("<x>"),"&lt;x&gt;");
});

test("Alcohol Package OFF removes alcoholic cocktail components, keeps mixers/garnish and selections",()=>{
 const a=defaultState();a.drinks=[["Demo Vodka Tonic",8]];a.alcohol=[{id:"G",quantity:3}];
 const on=calculateDemoOrder(a).rows;
 assert.ok(on.some(x=>x.ingredient_id==="V"));assert.ok(on.some(x=>x.ingredient_id==="G"));
 a.alcoholPackage=false;
 const off=calculateDemoOrder(a).rows;
 assert.ok(!off.some(x=>x.ingredient_id==="V"));assert.ok(!off.some(x=>x.ingredient_id==="G"));
 assert.ok(off.some(x=>x.ingredient_id==="S"));assert.ok(off.some(x=>x.ingredient_id==="L"));
 assert.deepEqual(a.drinks,[["Demo Vodka Tonic",8]]);
 assert.deepEqual(a.alcohol,[{id:"G",quantity:3}]);
 a.alcoholPackage=true;
 const restored=calculateDemoOrder(a).rows;
 assert.ok(restored.some(x=>x.ingredient_id==="V"));
 assert.ok(restored.some(x=>x.ingredient_id==="G"));
});
test("Alcohol Package preference survives a browser restart",()=>{
 const storage=memory();const a=defaultState();a.alcoholPackage=false;
 savePreferences(storage,a);assert.equal(loadPreferences(storage).alcoholPackage,false);
});
