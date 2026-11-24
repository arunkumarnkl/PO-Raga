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
 assert.match(ui,/Warehouse → Blue Zone Dispatch/);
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
 assert.match(ui,/printRoutes=\[\.\.\.new Set\(\(order\.deliveries\|\|\[\]\)\.filter/);
});

test("Linen warehouse document behaviour stays unchanged",()=>{
 const document=renderCCLGPrintDocument({
  kind:"Linen",event:{date:event.date,no:"E01"},venue:{name:"Example Venue"},
  order:{deliveries:[{id:"LN1",source:"Warehouse / Unit",name:"Table Linen",qty:12,order:12,pack:1,hall:"Main Hall"}]}
 });
 assert.match(document,/Table Linen/);
 assert.match(document,/Warehouse \/ Unit/);
});
