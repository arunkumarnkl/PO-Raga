import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {yellowCategory,YELLOW_CATEGORIES,splitWarehouseZoneRows,yellowRowConflict} from "../public/yellow-zone.mjs";
import {yellowRoute} from "../yellow-ops.mjs";

const read=relative=>readFileSync(new URL(relative,import.meta.url),"utf8");
const matrix=[
 ["id","item","category","Source","unit","sku","available_locations"],
 [10001,"Thali","Unit List","Unit","Each","360001",""],
 [201,"Whisky Tumbler (15)","Glasses","Unit","Crate","180001",""],
 [177,"Coffee Powder 100g","Coffee","Unit","Bag","130001",""],
 [151,"Fresh Mint Bunch","Garnish","Unit","Bunch","160013",""],
 [70,"Tropical Juice 1lit","Juices","Supplier","Bottle","190001",""],
 [10015,"Chivari Chairs","Furniture","Unit","Each","370001",""]
];
function database(){
 const prepared=[];
 const db={prepared,prepare(sql){
  let args=[];
  const result=()=>{
   if(sql.includes("dataset='ingredients'"))return {payload:JSON.stringify(matrix)};
   if(sql.includes("FROM ops_blue_accessories")&&sql.includes("active=1"))return {results:[
    {id:"WBA-0001",name:"Wooden Katoris",category:"Canapé & Service Accessories",unit:"Each",productSku:null,kitchenItemId:null}
   ]};
   if(sql.startsWith("INSERT OR IGNORE INTO ops_blue_accessories")){prepared.push({sql,args});return {meta:{changes:1}};}
   if(sql.startsWith("INSERT INTO ops_blue_accessory_qty")){prepared.push({sql,args});return {meta:{changes:1}};}
   if(sql.includes("FROM ops_blue_accessory_qty"))return {results:[]};
   if(sql.includes("FROM ops_blue_accessory_handover"))return null;
   throw Error("Unexpected SQL: "+sql);
  };
  return {bind(...a){args=a;return this},first:async()=>result(),all:async()=>result(),run:async()=>result()};
 }};
 return db;
}
const req=(path,method="GET",body=null)=>new Request("https://local.example.invalid"+path,{method,
 ...(body?{headers:{"content-type":"application/json"},body:JSON.stringify(body)}:{})});
const run=(db,request,kitchen=true)=>yellowRoute({db,request,session:{id:"test-kitchen"},access:{role:kitchen?"":"Planner"},kitchen,
 eventContext:async id=>id==="event-1"?{event:{sessions:[{name:"Dinner"},{name:"Reception"}]}}:null,
 canKitchenEdit:()=>kitchen,audit:async()=>{},
 blueView:async()=>({ok:true,week:"2026-11-23",weekEnd:"2026-11-29",events:[],yellowRows:[]})
});
test("Yellow has exactly four categories and excludes garnish, furniture and drinks",()=>{
 assert.equal(YELLOW_CATEGORIES.length,4);
 assert.equal(yellowCategory({name:"Thali",category:"Accessories and equipment"}),YELLOW_CATEGORIES[0]);
 assert.equal(yellowCategory({name:"Coffee Powder 100g",category:"Coffee"}),YELLOW_CATEGORIES[1]);
 assert.equal(yellowCategory({name:"Wooden Katoris"},{kitchenAccessory:true}),YELLOW_CATEGORIES[2]);
 assert.equal(yellowCategory({name:"Whisky Tumbler (15)",category:"Accessories and equipment"}),YELLOW_CATEGORIES[3]);
 assert.equal(yellowCategory({name:"Fresh Mint Bunch",category:"Garnish"}),"");
 assert.equal(yellowCategory({name:"Chivari Chairs",category:"Furniture"}),"");
 assert.equal(yellowCategory({name:"Coke 1.5 L",category:"Fizzy drinks"}),"");
});
test("A PO allocation is in one zone only, and quantities remain unchanged",()=>{
 const rows=[
  {item:{name:"Thali",category:"Accessories and equipment"},events:{a:{qty:30}},unit:10},
  {item:{name:"Coke 1.5 L",category:"Fizzy drinks"},events:{a:{qty:12}},unit:12}
 ];
 const split=splitWarehouseZoneRows(rows);
 assert.equal(split.yellow.length,0);
 assert.equal(split.blue.length,2);
 assert.equal(split.blue[0].events.a.qty,30);
 assert.equal(rows[0].events.a.qty,30);
 assert.ok(yellowRowConflict({name:"Thali"},{name:"THALI"}));
});
test("Kitchen Yellow catalogue retains master SKUs and migration accessory IDs",async()=>{
 const res=await run(database(),req("/api/ops/yellow/catalog"));
 assert.equal(res.status,200);
 const x=await res.json();
 assert.ok(x.items.find(i=>i.id==="YPR-10001"&&i.productSku==="360001"));
 assert.ok(x.items.find(i=>i.id==="YPR-201"&&i.category==="Glassware"));
 assert.ok(x.items.find(i=>i.id==="YPR-177"&&i.category==="Tea, coffee & creams"));
 assert.ok(x.items.find(i=>i.id==="WBA-0001"));
 assert.equal(x.items.some(i=>i.name==="Fresh Mint Bunch"),false);
 assert.equal(x.items.some(i=>i.name==="Chivari Chairs"),false);
});
test("Kitchen input saves a source-linked quantity with optimistic revision and permits blank",async()=>{
 const db=database(),post=(body)=>req("/api/ops/yellow/quantity","POST",body);
 const valid={eventId:"event-1",itemId:"YPR-10001",session:"Dinner",quantity:0,expectedRevision:0};
 const ok=await run(db,post(valid));
 assert.equal(ok.status,200);
 assert.equal((await ok.json()).revision,1);
 assert.ok(db.prepared.some(x=>x.sql.startsWith("INSERT OR IGNORE INTO ops_blue_accessories")));
 assert.ok(db.prepared.some(x=>x.sql.startsWith("INSERT INTO ops_blue_accessory_qty")&&x.args[3]===0));
 const invalid=await run(db,post({...valid,quantity:-1}));
 assert.equal(invalid.status,400);
 const invalidSession=await run(db,post({...valid,session:"Invented"}));
 assert.equal(invalidSession.status,422);
});
test("Yellow editing is denied to unauthorized non-Kitchen users",async()=>{
 const r=await run(database(),req("/api/ops/yellow/catalog"),false);
 assert.equal(r.status,403);
});
test("Kitchen and Operations screens keep Yellow separate from the legacy Blue print",()=>{
 const ui=read("../public/operations-workspaces.mjs");
 const planning=read("../public/planning.mjs");
 const api=read("../ops-core.mjs");
 // All three preparation zones belong inside Mise en Place; Blue stays in UNIT Prep.
 const tiles=ui.split("\n").find(l=>l.includes("const kitchenNav="));
 const zones=ui.split("\n").find(l=>l.includes("const miseNav="));
 assert.doesNotMatch(tiles,/kitchen-dispatch:/);
 for(const zone of ["PURPLE","GREEN","YELLOW"])assert.ok(zones.includes("kitchen-dispatch:"+zone));
 assert.ok(ui.includes('state.mode==="dispatch"&&state.zone==="BLUE"'));
 assert.doesNotMatch(ui,/"zone:YELLOW"/);
 assert.ok(ui.includes('state.mode==="dispatch"?(unitZone()?"dispatch":"kitchen"):state.mode'));
 const app=read("../public/app.mjs");
 assert.match(app,/showTool\("ops-dispatch-workspace"\);dashboard.highlight\("stock"\);operations.open\("dispatch"\)/);
 assert.match(ui,/if\(a\.startsWith\("kitchen-dispatch:"\)\)\{const zone=a\.split\(":"\)\[1\];[^\n]*state\.mode="dispatch";state\.zone=zone;/);
 assert.match(ui,/if\(state\.zone==="YELLOW"\)\{[\s\S]*?return out\+renderYellowDispatch\(/);
 assert.match(ui,/if\(a==="yellow-prepare"\|\|a==="yellow-print"\)\{[\s\S]*?printRoot\.innerHTML=yellowPrintMarkup\(/);
 assert.match(ui,/yellow-kitchen-input/);
 assert.match(ui,/yellow-open-kitchen/);
 assert.match(ui,/data-yellow-qty/);
 assert.match(planning,/r\.unit&&!isYellowDispatchRow\(r\)/);
 assert.match(api,/yellowRoute\(/);
 assert.match(api,/NOT IN \(SELECT source_kitchen_item_id FROM ops_blue_accessories/);
});

import {renderYellowDispatch,yellowPrintMarkup} from "../public/yellow-ui.mjs";
test("Yellow event, weekly and print retain all category headings and separate PO/Kitchen quantities",()=>{const data={ok:true,categories:YELLOW_CATEGORIES,events:[{id:"a",no:"1",date:"2026-11-26",venue:"Test venue"}],rows:[{id:"1",category:YELLOW_CATEGORIES[0],name:"Thali",source:"Saved PO",unit:"Each",events:{a:{qty:4}}},{id:"2",category:YELLOW_CATEGORIES[0],name:"Thali",source:"Kitchen",unit:"Each",events:{a:{qty:2}},possibleDuplicate:true},{id:"3",category:YELLOW_CATEGORIES[3],name:"Glass",source:"Saved PO",unit:"Crate",events:{a:{qty:1}}}]};for(const markup of [renderYellowDispatch({data,view:"event",eventId:"a",category:YELLOW_CATEGORIES[0]}),renderYellowDispatch({data,view:"weekly"}),yellowPrintMarkup(data,YELLOW_CATEGORIES[0])]){assert.equal((markup.match(/class="ops-dispatch-category"/g)||[]).length,2);assert.match(markup,/Glass/);assert.match(markup,/Saved PO/);assert.match(markup,/Kitchen/);assert.doesNotMatch(markup,/<th>Category<\/th>|data-ops-yellow-category/);} });

test("Event-wise Yellow Kitchen quantities are editable only with server permission; saved PO remains read-only",()=>{
 const event={id:"a",no:"1",date:"2026-11-26",venue:"Test venue"};
 const item={id:"YPR-10001",name:"Thali",category:YELLOW_CATEGORIES[0],unit:"Each"};
 const data={ok:true,events:[event],categories:YELLOW_CATEGORIES,rows:[{...item,source:"Kitchen",events:{a:{qty:5}}},{...item,id:"po-1",source:"Saved PO",events:{a:{qty:20}}}]};
 const eventDetail={ok:true,eventId:"a",editable:true,items:[item],quantities:[{itemId:item.id,session:"Dinner",quantity:5,revision:1}]};
 const args={data,view:"event",eventId:"a",eventDetail,mealSessions:[{name:"Dinner"},{name:"Lunch"}]};
 const markup=renderYellowDispatch(args);
 assert.equal((markup.match(/data-yellow-qty=/g)||[]).length,2);
 assert.match(markup,/data-yellow-qty="YPR-10001" data-yellow-session="Dinner" value="5"/);
 assert.doesNotMatch(markup,/data-yellow-qty="po-1"/);
 assert.doesNotMatch(markup,/<input[^>]* disabled>/);
 const readonly=renderYellowDispatch({...args,eventDetail:{...eventDetail,editable:false}});
 assert.equal((readonly.match(/<input[^>]* disabled>/g)||[]).length,2);
 assert.doesNotMatch(renderYellowDispatch({...args,eventDetail:{...eventDetail,eventId:"other"}}),/data-yellow-qty=/);
 assert.doesNotMatch(renderYellowDispatch({...args,view:"weekly"}),/data-yellow-qty=/);
});
test("Yellow dispatch uses the selected event's revision and refreshes totals after a save",()=>{
 const ui=read("../public/operations-workspaces.mjs");
 assert.ok(ui.includes("eventDetail:state.yellowEvent,mealSessions:event()?.sessions||[]"));
 assert.ok(ui.includes("detail?.eventId!==eventId||detail.editable!==true"));
 assert.ok(ui.includes('{eventId,itemId:id,session,quantity:value,expectedRevision:prior?.revision||0}'));
 assert.ok(ui.includes('if(active()){await refresh();if(active())say("Yellow Zone quantities saved."'));
 assert.ok(ui.includes('if(a==="yellow-save-quantities"){await saveYellowDraft(b);return;}'));
 assert.ok(ui.includes('if(t.hasAttribute("data-yellow-qty")){updateYellowDraftStatus();return;}'));
});


test("Yellow event detail supplies authoritative sessions and the entry grid uses them",async()=>{
 const response=await run(database(),req("/api/ops/yellow/event/event-1"));
 assert.equal(response.status,200);
 const detail=await response.json();
 assert.deepEqual(detail.sessions,[{name:"Dinner"},{name:"Reception"}]);
 const data={ok:true,events:[{id:"event-1"}],categories:YELLOW_CATEGORIES,rows:detail.items.map(item=>({...item,source:"Kitchen",events:{}}))};
 const markup=renderYellowDispatch({data,view:"event",eventId:"event-1",eventDetail:detail,mealSessions:[]});
 assert.match(markup,/data-yellow-session="Dinner"/);
 assert.match(markup,/data-yellow-session="Reception"/);
 assert.match(markup,/data-ops-action="yellow-save-quantities"/);
 assert.match(markup,/data-yellow-save-status/);
});

test("new Blue dispatch includes CCLG and glassware; Yellow retains tea and canape accessories",()=>{
 const rows=[{item:{name:"Thali",category:"Unit List"},unit:20},{item:{name:"Whisky Tumbler",category:"Glassware"},unit:5},{item:{name:"Coffee Powder",category:"Coffee"},unit:2},{item:{name:"Wooden Cones",category:"Accessories and equipment"},unit:50}];
 const split=splitWarehouseZoneRows(rows);
 assert.deepEqual(split.blue.map(r=>r.item.name),["Thali","Whisky Tumbler"]);
 assert.deepEqual(split.yellow.map(r=>r.item.name),["Coffee Powder","Wooden Cones"]);
 assert.equal(split.blue[0].unit,20);assert.equal(split.yellow[1].unit,50);
});

import {renderYellowKitchen} from "../public/yellow-ui.mjs";
test("Yellow custom items can be added and renamed in table cells only with edit permission",()=>{
 const event={id:"event-1",sessions:[{name:"Lunch"}]},data={ok:true,editable:true,items:[{id:"YEL-1",name:"Tray",category:YELLOW_CATEGORIES[0],unit:"Each"},{id:"YPR-1",name:"Master tray",category:YELLOW_CATEGORIES[0],unit:"Each"}],quantities:[]};
 const html=renderYellowKitchen({data,event});
 assert.match(html,/data-yellow-item-name[^>]*value="Tray"/);
 assert.match(html,/data-ops-action="yellow-add-inline"/);
 assert.match(html,/data-ops-action="yellow-edit:YEL-1"/);
 assert.doesNotMatch(html,/yellow-edit:YPR-1/);
 assert.doesNotMatch(renderYellowKitchen({data:{...data,editable:false},event}),/data-yellow-item-name|yellow-add-inline|yellow-edit:/);
});
