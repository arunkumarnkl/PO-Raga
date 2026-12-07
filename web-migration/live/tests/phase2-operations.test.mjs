import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {convertScopeSeating} from "../public/event-seating-ui.mjs";
import {floorSessionBasis,generateSessionTables,validateSeating} from "../public/event-seating.mjs";
import "../public/planning-engine.mjs";
import "../public/planning-method.mjs";
const M=globalThis.WeeklyMethod;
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

test("An empty Event Sheet does not disable existing staffing calculation settings",()=>{
 const state={venues:[{id:"v",band:"Regular"}]};
 const legacy={...event,calc:{tableService:true,lunchBuffet:true,tables:3}};
 const blank={...legacy,floorBasis:floorSessionBasis(event,{})};
 assert.equal(M.usesSessionStaffBasis(blank),false);
 assert.deepEqual(M.staffCalc(state,blank),M.staffCalc(state,legacy));
});
test("Staffing uses saved session table counts and warns about theatre table-service conflicts",()=>{
 const state={venues:[{id:"v",band:"Regular"}]};
 let n=0;
 const seating=generateSessionTables([],event.sessions,"Dinner","H",10,"theatre",()=>`theatre-${++n}`);
 const data={seating,menus:[{session:"Lunch",servingType:"Buffet"},{session:"Dinner",servingType:"Plated"}],hallSetup:[{session:"Dinner",hall:"H",tables:3}]};
 const basis=floorSessionBasis(event,data);
 const result=M.staffCalc(state,{...event,floorBasis:basis});
 assert.ok(M.usesSessionStaffBasis({...event,floorBasis:basis}));
 assert.equal(result.rows.find(r=>r.session==="Lunch").staff,3);
 assert.equal(result.rows.some(r=>r.session==="Dinner"),false);
 assert.ok(result.missing.some(x=>x.includes("theatre-only")));
 const corrected=convertScopeSeating(seating,JSON.stringify(["Dinner","H"]),"round");
 const confirmed=M.staffCalc(state,{...event,floorBasis:floorSessionBasis(event,{...data,seating:corrected})});
 assert.equal(confirmed.tables,3);
 assert.equal(confirmed.incomplete,false);
 assert.ok(confirmed.rows.find(r=>r.session==="Dinner").staff>0);
});
test("Inline staffing suggestions preserve zero dining tables and flag incompatible theatre layouts",()=>{
 const server=readFileSync(new URL("../weekly-planning.mjs",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../public/planning.mjs",import.meta.url),"utf8");
 assert.ok(server.includes("filter(x=>x.complete&&x.hasLayout).map(x=>[x.session,x.tables])"));
 const state={venues:[{id:"v",band:"Regular"}]};
 let n=0;
 const seating=generateSessionTables([],event.sessions,"Dinner","H",10,"theatre",()=> "theatre-"+ ++n);
 const data={seating,menus:[{session:"Lunch",servingType:"Buffet"},{session:"Dinner",servingType:"Plated"}],hallSetup:[{session:"Dinner",hall:"H",tables:3}]};
 const basis=floorSessionBasis(event,data),dinner=basis.find(x=>x.session==="Dinner");
 assert.equal(dinner.tables,0);assert.equal(dinner.hasLayout,true);assert.ok(dinner.complete);
 const advice=M.staffingSuggestions(state,{...event,floorBasis:basis});
 assert.equal(advice.floor.count,null);
 assert.ok(advice.floor.missing.some(x=>x.includes("theatre-only")));
 const round=convertScopeSeating(seating,JSON.stringify(["Dinner","H"]),"round");
 const corrected=M.staffingSuggestions(state,{...event,floorBasis:floorSessionBasis(event,{...data,seating:round})});
 assert.ok(corrected.floor.count>0);
 assert.ok(ui.includes("Check floor plan / service"));
 assert.ok(ui.includes('html(rec.missing.join(" · "))'));
 assert.ok(!ui.includes('td(x.hasLayout?x.tables:x.configuredTables||"—")'));
});

test("Floor editor retains selection and layout history across draft redraws",()=>{
 const ui=readFileSync(new URL("../public/event-seating-ui.mjs",import.meta.url),"utf8");
 assert.ok(ui.includes("remembered.multi||[]"));
 assert.ok(ui.includes("remembered.undo||[]"));
 assert.ok(ui.includes("moveGroup(drag.positions"));
 assert.ok(ui.includes('canvas.addEventListener("lostpointercapture",end)'));
});
test("Floor studio prints the saved revision only and clears draft history on reload",()=>{
 const ui=readFileSync(new URL("../public/operations-workspaces.mjs",import.meta.url),"utf8");
 assert.ok(ui.includes("Save the Floor Plan draft before printing."));
 assert.ok(ui.includes("saved.sheet.revision!==sheet.revision"));
 assert.ok(ui.includes("selected:\"\",undo:[],redo:[]"));
 assert.ok(ui.includes("printPlan.dataset.floorStudioPrint"));
});
