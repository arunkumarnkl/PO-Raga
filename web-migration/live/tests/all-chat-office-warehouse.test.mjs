import test from "node:test";
import assert from "node:assert/strict";
import "../public/planning-engine.mjs";
import {officeWarehouseDemand,officeDispatchRows,officeBlueAllocation,officePOSupplement,officeEquipmentStockDemand} from "../office-warehouse-demand.mjs";
const event={id:"event-1",hall:"Hall A",sessions:[{name:"Dinner",hall:"Hall A"}]};
const catalogue=[{id:"po-1",zone:"BLUE",name:"Water",unit:"case",pack:12},{id:"YPR-2",zone:"YELLOW",name:"Serving spoon",unit:"Each",pack:1}];
const water={zone:"BLUE",itemId:"po-1",name:"Water",unit:"case",qty:2,session:"Dinner",hall:"Hall A"};
const spoon={zone:"YELLOW",itemId:"YPR-2",name:"Serving spoon",unit:"Each",qty:3,session:"",hall:"Hall A"};
test("Office demand uses separate stable identities and replaces rather than accumulates edited quantities",()=>{
 const first=officeWarehouseDemand([water,spoon],event,catalogue),next=officeWarehouseDemand([{...water,qty:5},spoon],event,catalogue);
 const rows=x=>officeDispatchRows(new Map([[event.id,x]]),"BLUE");
 assert.equal(rows(first).length,1);
 assert.equal(rows(first)[0].id,rows(next)[0].id);
 assert.equal(rows(next)[0].events[event.id].qty,5);
 assert.equal(rows(next)[0].pack,12);
 assert.equal(rows(next)[0].officeRequirement,true);
 assert.equal(officeDispatchRows(new Map([[event.id,next]]),"YELLOW")[0].events[event.id].qty,3);
 assert.deepEqual(rows(officeWarehouseDemand([],event,catalogue)),[]);
});
test("Unmapped, duplicate, invalid-unit or stale hall requirements never become automatic packing quantities",()=>{
 for(const bad of [{...water,itemId:"missing"},{...water,unit:"bottle"},{...water,hall:"Other hall"},{...water,qty:0},{...water,session:"Lunch"}]){
  const result=officeWarehouseDemand([bad],event,catalogue);assert.equal(result.allocations.length,0);assert.equal(result.warnings.length,1);
 }
 const result=officeWarehouseDemand([water,water],event,catalogue);
 assert.equal(result.allocations.length,1);assert.equal(result.warnings.length,1);
});

test("Office and saved PO quantities share one canonical stock allocation; edited demand replaces the previous projection",()=>{
 const item={id:"stock-1-case-12",name:"Water",category:"Water",unit:"case",pack:12};
 const source={...event,planId:"p",date:"2026-12-16",extras:[],ccgUnit:[],po:{status:"Draft",lines:[{item,warehouseItem:item,productId:"1",factor:12,qty:3,source:"Unit",toUnit:true,halls:[{hall:"Hall A",qty:3}]}]}};
 const plan={id:"p",start:"2026-12-14",end:"2026-12-20"};
 const catalog=[{...item,zone:"BLUE"}];
 const office=q=>officeBlueAllocation(officeWarehouseDemand([{...water,itemId:item.id,qty:q}],source,catalog));
 const allocation=q=>globalThis.WeeklyPlanning.weeklyAllocation({plans:[plan],events:[{...source,officeBlueDemand:[...office(q),...office(q)]}],stock:{p:{[item.id]:4}},items:[],fields:[],customItems:[],venues:[],venueProfiles:{}},plan,{readyOnly:true});
 const before=allocation(2),after=allocation(5);
 assert.equal(before.length,1);assert.equal(before[0].unit,5);assert.equal(before[0].picked,4);assert.equal(before[0].topup,1);assert.equal(before[0].by[event.id].officeQty,2);
 assert.equal(after.length,1);assert.equal(after[0].unit,8);assert.equal(after[0].topup,4);assert.equal(after[0].by[event.id].officeKeys.length,1);
});

test("PO supplement mirrors authoritative Office revision without mutating either order or warehouse allocation",()=>{
 const entry={...officeWarehouseDemand([water,spoon],event,catalogue),revision:3};
 const original=JSON.stringify(entry),supplement=officePOSupplement(entry);
 assert.equal(supplement.revision,3);
 assert.deepEqual(supplement.rows.map(r=>[r.zone,r.quantity,r.itemId]),[["BLUE",2,"po-1"],["YELLOW",3,"YPR-2"]]);
 assert.equal(supplement.rows[0].key,entry.allocations[0].key);
 assert.equal(JSON.stringify(entry),original);
 assert.deepEqual(officePOSupplement(null),{revision:0,rows:[],warnings:[]});
});

test("Yellow Office inventory requires an exact product reference and a verified piece unit",()=>{
 const catalog=[{...catalogue[1],productId:"2"},{id:"custom-1",zone:"YELLOW",name:"Custom tray",unit:"Each",pack:1},{id:"YPR-3",zone:"YELLOW",name:"Glass crate",unit:"crate",productId:"3",pack:1},{id:"YPR-4",zone:"YELLOW",name:"Uncounted",unit:"Each",productId:"4",pack:1}];
 const rows=[spoon,{...spoon,itemId:"custom-1"},{...spoon,itemId:"YPR-3",unit:"crate"},{...spoon,itemId:"YPR-4"}];
 const entry=officeWarehouseDemand(rows,event,catalog);
 const inventory={"2":{name:"Serving spoon",qty:4},"3":{name:"Glass crate",qty:20}};
 const result=officeEquipmentStockDemand(new Map([[event.id,{allocations:[...entry.allocations,...entry.allocations]}]]),inventory);
 assert.deepEqual(result.demand.map(x=>[x.productId,x.quantity]),[["2",3]]);
 assert.deepEqual(result.unmatched.map(x=>x.reason),["No exact inventory product reference","Confirm individual-piece conversion","Inventory not counted"]);
});
test("Yellow PO, Finance and Office quantities share the same equipment inventory balance",()=>{
 const item={id:"stock-2-each-1",name:"Serving spoon",category:"Accessories and equipment",unit:"each",pack:1};
 const source={...event,planId:"p",date:"2026-12-16",extras:[],ccgUnit:[],po:{status:"Draft",lines:[{item,warehouseItem:item,productId:"2",factor:1,qty:3,source:"Unit",toUnit:true}]}};
 const plan={id:"p",start:"2026-12-14",end:"2026-12-20"};
 const office=officeWarehouseDemand([spoon],source,[{...catalogue[1],productId:"2"}]);
 const inventory={"2":{name:item.name,qty:5}};
 const officeInventory=officeEquipmentStockDemand(new Map([[event.id,office]]),inventory);
 const financeInventory={demand:[{eventId:event.id,productId:"2",extraId:"finance-extra-1",quantity:2}]};
 const state={plans:[plan],events:[source],stock:{},items:[],fields:[],customItems:[],venues:[],venueProfiles:{},unitInventory:inventory,officeInventory,financeInventory};
 const result=globalThis.WeeklyPlanning.unitInventoryAlerts(state,plan);
 assert.equal(result.length,1);assert.equal(result[0].required,8);assert.equal(result[0].available,5);assert.equal(result[0].shortage,3);assert.equal(result[0].officeRequired,3);assert.equal(result[0].financeRequired,2);
 assert.equal(result[0].byEvent[event.id],8);
});

test("Explicitly assigned non-catalogue items appear across events without assuming stock or unit conversion",()=>{
 const custom={zone:"BLUE",itemId:"",name:"Tea coffee flasks",unit:"each",qty:4,session:"Dinner",hall:"Hall A"};
 const first=officeWarehouseDemand([custom],event,catalogue);
 const second=officeWarehouseDemand([{...custom,qty:7}],{...event,id:"event-2"},catalogue);
 assert.equal(first.warnings.length,0);
 assert.equal(first.allocations[0].itemId,second.allocations[0].itemId);
 assert.equal(officeBlueAllocation(first)[0].item.officeZone,"BLUE");
 assert.equal(globalThis.WeeklyPlanning.countsStock(officeBlueAllocation(first)[0].item),false);
 const yellow=officeWarehouseDemand([{...custom,zone:"YELLOW"}],event,catalogue);
 const rows=officeDispatchRows(new Map([[event.id,yellow],["event-2",yellow]]),"YELLOW");
 assert.equal(rows.length,1);assert.equal(rows[0].events[event.id].qty,4);assert.equal(rows[0].events["event-2"].qty,4);
 assert.equal(officeWarehouseDemand([{...custom,zone:"REVIEW"}],event,catalogue).warnings.length,1);
});

test("Mapped Office rows keep their original stored fingerprint shape",()=>{
 const entry=officeWarehouseDemand([water],event,catalogue);
 assert.deepEqual(entry.allocations[0],{key:JSON.stringify([event.id,"BLUE","po-1","Dinner","Hall A"]),zone:"BLUE",itemId:"po-1",name:"Water",category:undefined,productId:null,unit:"case",pack:12,quantity:2,hall:"Hall A",session:"Dinner"});
});
