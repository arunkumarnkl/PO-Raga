import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {convertScopeSeating} from "../public/event-seating-ui.mjs";
import {floorSessionBasis,generateSessionTables,validateSeating} from "../public/event-seating.mjs";
import "../public/planning-engine.mjs";
const E=globalThis.WeeklyPlanning;
const event={venueId:"v",hall:"H",sessions:[{name:"Lunch",pax:43,hall:"H"},{name:"Dinner",pax:30,hall:"H"}]};
test("Cabaret and theatre preserve exact capacity; theatre contributes seats but no dining tables",()=>{
 let n=0,id=()=>`r-${++n}`;
 let seating=generateSessionTables([],event.sessions,"Lunch","H",10,"theatre",id);
 seating=generateSessionTables(seating,event.sessions,"Dinner","H",8,"cabaret",id);
 assert.ok(validateSeating(seating,event.sessions));
 const data={seating,menus:[{session:"Lunch",servingType:"Buffet"},{session:"Dinner",servingType:"Plated"}]};
 const [l,d]=floorSessionBasis(event,data);
 assert.equal(l.chairs,43);assert.equal(l.tables,0);assert.ok(l.complete);
 assert.equal(d.chairs,30);assert.equal(d.tables,4);assert.equal(d.style,"Table service");assert.ok(d.complete);
 const changed=floorSessionBasis(event,{...data,eventInfo:{sessions:[{name:"Lunch",pax:44,hall:"H"}]}});
 assert.ok(changed.every(x=>!x.synced&&!x.complete));
});
test("Incomplete work cannot show a print/email completion code",()=>{
 assert.equal(E.completionCode(false,true),"N");assert.equal(E.completionCode(true,false),"Y");
 assert.equal(E.completionCode(true,true),"PE");assert.equal(E.completionCode(false,false,false),"—");
 assert.equal(E.orderCompletion({po:{status:"Needs review"}},"Drinks"),"N");
 assert.equal(E.orderCompletion({po:{status:"Ready"}},"Drinks"),"Y");
});

test("Changing the seating type converts existing scoped layout without losing guest requirements",()=>{
 const scope=JSON.stringify(["Lunch","H"]);
 const req=[{seat:1,diet:"Vegan",allergy:"",notes:""}];
 const tables=[{id:"a",session:"Lunch",hall:"H",number:"1",capacity:10,requirements:req},
 {id:"b",session:"Lunch",hall:"H",number:"2",capacity:8,requirements:[],layout:{x:700,y:500,rotation:45,shape:"round"}},
 {id:"c",session:"Dinner",hall:"H",number:"1",capacity:10,requirements:[]}];
 const cabaret=convertScopeSeating(tables,scope,"cabaret");
 assert.equal(cabaret[0].layout.shape,"cabaret");
 assert.deepEqual(cabaret[1].layout,{x:700,y:500,rotation:45,shape:"cabaret"});
 assert.equal(cabaret[0].requirements,req);
 assert.equal(cabaret[0].capacity,10);
 assert.equal(cabaret[0].number,"1");
 assert.equal(cabaret[2],tables[2]);
 assert.equal(tables[0].layout,undefined);
 const theatre=convertScopeSeating(cabaret,scope,"theatre");
 assert.equal(theatre[0].layout.x,500);
 assert.equal(theatre[1].layout.x,500);
 assert.notEqual(theatre[0].layout.y,theatre[1].layout.y);
 const rectangular=convertScopeSeating(theatre,scope,"rectangle");
 assert.ok(rectangular.slice(0,2).every(t=>t.layout.shape==="rectangle"));
 assert.notEqual(rectangular[0].layout.x,rectangular[1].layout.x);
 assert.ok(validateSeating(rectangular,event.sessions));
 assert.throws(()=>convertScopeSeating(tables,scope,"invalid"));
});
test("Floor Plan seating type control converts and redraws existing rows",()=>{
 const ui=readFileSync(new URL("../public/event-seating-ui.mjs",import.meta.url),"utf8");
 assert.ok(ui.includes('querySelector("[data-floor-generate-shape]").addEventListener("change"'));
 assert.ok(ui.includes("convertScopeSeating(list,selector.value,shape)"));
 assert.ok(ui.includes('["x","y","rotation","shape"]'));
});
