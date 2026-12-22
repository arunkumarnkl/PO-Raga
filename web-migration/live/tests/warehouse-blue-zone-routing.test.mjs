import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import "../public/planning-engine.mjs";
import {isWarehouseBlueRoute,renderCCLGPrintDocument} from "../public/cclg-engine.mjs";

const source=(path)=>readFileSync(new URL(path,import.meta.url),"utf8");
const engine=globalThis.WeeklyPlanning;

const event={
 id:"event-1",planId:"plan-1",date:"2026-11-27",sessions:[],extras:[],ccgUnit:[],
 po:{status:"Draft",lines:[
   {productId:"water-1",qty:5,toUnit:true,source:"Unit",item:{id:"water-1",name:"Small Water Bottles",category:"Water",pack:1,unit:"case"}},
   {productId:"cola-1",qty:3,toUnit:false,source:"Supplier",item:{id:"cola-1",name:"Cola",category:"Fizzy drinks",pack:1,unit:"case"}}
 ]},
 cclg:{deliveries:[
   {id:"SG01",name:"Rectangular Trays",source:"Warehouse / Unit",qty:8,order:8,pack:1,hall:"Main Hall"},
   {id:"G100",name:"Wine Glasses",source:"External Supplier",qty:24,order:2,pack:12,hall:"Main Hall"}
 ]}
};
const plan={id:"plan-1",start:"2026-11-23",end:"2026-11-29"};
const state={plans:[plan],events:[event],stock:{},items:[],fields:[],venueProfiles:{},warehouses:[]};

test("saved Drinks draft warehouse items are routed immediately to Blue Zone by event",()=>{
 const rows=engine.weeklyAllocation(state,plan,{readyOnly:true});
 const water=rows.find(x=>x.item.name==="Small Water Bottles");
 assert.equal(water?.unit,5);
 assert.equal(water.by["event-1"].qty,5);
 assert.equal(rows.some(x=>x.item.name==="Cola"&&x.unit>0),false,"Supplier Cola must not reach Blue Zone");
});

test("saved CCLG Warehouse rows join the same Blue Zone dispatch matrix",()=>{
 const rows=engine.weeklyAllocation(state,plan,{readyOnly:true});
 assert.equal(rows.find(x=>x.item.name==="Rectangular Trays")?.by["event-1"].qty,8);
 assert.equal(rows.some(x=>x.item.name==="Wine Glasses"),false,"External supplier CCLG excluded");
});

test("CCLG warehouse sources are excluded from supplier print documents",()=>{
 assert.equal(isWarehouseBlueRoute("Warehouse / Unit"),true);
 assert.equal(isWarehouseBlueRoute("Warehouse-ALC"),true);
 assert.equal(isWarehouseBlueRoute("External Supplier"),false);
 const document=renderCCLGPrintDocument({event:{date:event.date,no:"E01"},venue:{name:"Example Venue"},order:{deliveries:event.cclg.deliveries}});
 assert.match(document,/Wine Glasses/);
 assert.doesNotMatch(document,/Rectangular Trays/);
 const only=renderCCLGPrintDocument({event:{date:event.date,no:"E01"},venue:{name:"Example Venue"},order:{deliveries:[event.cclg.deliveries[0]]}});
 assert.match(only,/No external supplier items/);
 assert.match(only,/Blue Zone/);
});

test("Drinks saved-PO screens keep warehouse quantities without Warehouse Word buttons",()=>{
 const ui=source("../public/po-ui.mjs");
 assert.match(ui,/Raga-Unit → Blue Zone Dispatch/);
 assert.match(ui,/if\(unit\)\{const route=/);
 assert.match(ui,/if\(info&&!unit\)/);
 assert.match(ui,/needed:new Set\(info\.sources\.filter\(source=>!warehouseSource\(source\)\)\)/);
 const api=source("../po-history.mjs");
 assert.match(api,/WAREHOUSE_ROUTED_TO_BLUE_ZONE_NO_WORD_OR_EMAIL/);
 assert.match(api,/blueZoneSources:sources\.filter\(warehouseSource\)/);
});

test("CCLG warehouse PO email drafts are suppressed; print remains supplier-only",()=>{
 const mail=source("../planning-mail.mjs");
 assert.match(mail,/kind==="CCLG"&&isWarehouseBlueRoute\(s\)/);
 const ui=source("../public/cclg-ui.mjs");
 assert.match(ui,/warehouseBlueLines=kind==="CCLG"\?deliverySnapshot\.filter/);
 assert.match(ui,/printRoutes=\[\.\.\.new Set\(\(savedOrder\?\.deliveries\|\|\[\]\)\.filter\(x=>x\.source!=="Venue provided"&&\(kind!=="CCLG"\|\|!isWarehouseBlueRoute\(x\.source\)\)/);
});

test("Linen warehouse document behaviour stays unchanged",()=>{
 const document=renderCCLGPrintDocument({
  kind:"Linen",event:{date:event.date,no:"E01"},venue:{name:"Example Venue"},
  order:{deliveries:[{id:"LN1",source:"Warehouse / Unit",name:"Table Linen",qty:12,order:12,pack:1,hall:"Main Hall"}]}
 });
 assert.match(document,/Table Linen/);
 assert.match(document,/Warehouse \/ Unit/);
});

import {blueDispatchMarkup,blueDispatchPrint} from "../public/operations-workspaces.mjs";
const blueData={ok:true,week:"2026-11-23",events:[{id:"a",no:"12",date:"2026-11-26",venue:"Addington Palace",dispatch:"Prepared"},{id:"b",no:"13",date:"2026-11-27",venue:"Other Venue",dispatch:"Prepared"}],rows:[{name:"Water <b>",category:"Water",unit:"case",pack:24,stockTracked:true,events:{a:{qty:5,picked:3,topup:2,topupKnown:true,halls:[{hall:"Main",qty:5}]},b:{qty:4,topupKnown:false}}}],yellowRows:[{name:"Thali"}]};
test("Blue Zone renders live event and weekly quantities without legacy redirects or Yellow rows",()=>{const event=blueDispatchMarkup(blueData,"event","a");assert.match(event,/Water &lt;b&gt;/);assert.match(event,/Case of 24/);assert.match(event,/Main · 5/);assert.match(event,/Still due in/);assert.doesNotMatch(event,/Thali|Other Venue/);const weekly=blueDispatchMarkup(blueData,"weekly");assert.match(weekly,/ops-dispatch-event-no[^>]*>12<\/span><span class="ops-dispatch-event-venue"[^>]*>Addington Palace<\/span><span class="ops-dispatch-event-date"[^>]*>26\/11<\/span>/);assert.match(weekly,/<strong>9<\/strong>/);assert.match(weekly,/Stock not counted/);assert.doesNotMatch(weekly,/Thali/);assert.match(blueDispatchMarkup(blueData,"event","missing"),/Select an event in this week/);const ui=source("../public/operations-workspaces.mjs");assert.doesNotMatch(ui,/Open existing Blue Zone dispatch|Open stock & shortages/);});
test("Blue Zone print requires preparation and uses saved quantities without product IDs",()=>{assert.match(blueDispatchPrint(blueData,"a"),/ops-porter-square/);assert.match(blueDispatchPrint(blueData,"a"),/Main · 5/);assert.doesNotMatch(blueDispatchPrint(blueData,"a"),/Thali|Other Venue/);assert.throws(()=>blueDispatchPrint({...blueData,events:[{...blueData.events[0],dispatch:"Needs review"}]}),/Prepare/);});

test("Blue Zone retains reference product rows without a saved PO and never prints blank rows",()=>{const empty={ok:true,week:"2026-11-23",events:[{id:"a",no:"12",date:"2026-11-26",venue:"Addington Palace",drinksPOStatus:"Not created"}],rows:[],catalog:[{id:"stock-1-case-24",name:"Water 500ml",unit:"case",pack:24,category:"Water",stockTracked:true,events:{}}]};const html=blueDispatchMarkup(empty,"event","a");assert.match(html,/Water 500ml/);assert.match(html,/Drinks PO not created or not linked/);assert.match(html,/0 allocated \/ 1 items/);assert.match(html,/<strong>—<\/strong>/);assert.doesNotMatch(blueDispatchMarkup(empty,"event","a","",0,true),/Water 500ml/);assert.throws(()=>blueDispatchPrint(empty,"a"),/No Blue Zone items/);});

test("Blue Zone displays prominent review warnings even if all previous allocations were removed",()=>{const d={...blueData,rows:[],events:[{...blueData.events[0],dispatch:"Needs reprint"}]};const html=blueDispatchMarkup(d,"event","a","",0,true);assert.match(html,/role="alert"/);assert.match(html,/Warehouse dispatch review required/);assert.match(html,/replace the previous packing sheet/);const ui=source("../public/po-ui.mjs");assert.match(ui,/result.dispatchAlert/);assert.match(ui,/warnings.length/);});

import {dispatchGroups,dispatchHeading} from "../public/warehouse-guidance.mjs";
test("Dispatch grouping keeps every category and item once, including safe heading text",()=>{const rows=[{id:"1",category:"Water"},{id:"2",category:"Juice"},{id:"3",category:"Water"},{id:"4",department:"Tandoor"}];assert.deepEqual(dispatchGroups(rows).map(([label,items])=>[label,items.map(x=>x.id)]),[["Water",["1","3"]],["Juice",["2"]],["Other",["4"]]]);assert.match(dispatchHeading("<Kitchen>",6),/colspan="6".*&lt;Kitchen&gt;/);assert.deepEqual(dispatchGroups([{department:"Mains"},{department:"Tandoor"}],"department").map(x=>x[0]),["Mains","Tandoor"]);});
test("Blue event, weekly and print show all categories with heading rows and no category controls",()=>{const d={...blueData,rows:[...blueData.rows,{id:"j",name:"Orange juice",category:"Juices",unit:"case",pack:6,events:{a:{qty:2}}}]};for(const markup of [blueDispatchMarkup(d,"event","a","Water"),blueDispatchMarkup(d,"weekly","","Water"),blueDispatchPrint(d,"a")]){assert.equal((markup.match(/class="ops-dispatch-category"/g)||[]).length,2);assert.match(markup,/Orange juice/);assert.doesNotMatch(markup,/<th>Category<\/th>|data-ops-blue-category/);}const ui=source("../public/operations-workspaces.mjs");assert.doesNotMatch(ui,/Category-wise|Section-wise|data-ops-dept|data-ops-yellow-category/);assert.match(ui,/grouped=dispatchGroups\(rows,"department"\)/);assert.match(ui,/departmentItems=items\(\)/);assert.match(ui,/dispatchHeading\(department,heads.length\)/);assert.match(ui,/data-dispatch-department/);});

test("Blue packing inputs retain source quantities, reset controls and stale print guard",()=>{const row={id:"water",name:"Water",category:"Water",unit:"case",pack:12,events:{a:{qty:7,sourceQty:5,manual:true,halls:[{hall:"Main",qty:7}]}}};const d={...blueData,canEdit:true,catalog:[row],rows:[row]};for(const html of [blueDispatchMarkup(d,"event","a"),blueDispatchMarkup(d,"weekly")]){assert.match(html,/data-blue-qty="water"/);assert.match(html,/value="7"/);assert.match(html,/Source: 5 · Manual/);assert.match(html,/blue-reset-quantity/);}assert.doesNotMatch(blueDispatchMarkup({...d,canEdit:false},"event","a"),/data-blue-qty/);assert.throws(()=>blueDispatchPrint({...d,events:[{...d.events[0],staleOverrides:1}]}),/outdated manual/);});


test("weekly Blue totals distinguish an explicit zero from an unentered allocation",()=>{
 const d={...blueData,rows:[
  {id:"zero",name:"Explicit zero",category:"Water",unit:"case",events:{a:{qty:0}}},
  {id:"blank",name:"Unentered",category:"Water",unit:"case",events:{}}
 ]};
 const html=blueDispatchMarkup(d,"weekly");
 assert.match(html,/<tr><td>.*?Explicit zero.*?<strong>0<\/strong><\/td><\/tr>/);
 assert.match(html,/<tr><td>.*?Unentered.*?<strong>—<\/strong><\/td><\/tr>/);
});
