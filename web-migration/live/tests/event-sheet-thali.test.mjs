import test from "node:test";
import assert from "node:assert/strict";
import {normalizeSessionService,sheetThaliLines} from "../public/session-service.mjs";
import {thaliWarehouseDemand,readOfficeWarehouseDemand,officeDispatchRows} from "../office-warehouse-demand.mjs";
import {suggestEventSheet} from "../public/event-sheet-templates.mjs";
import {requiredTimeline} from "../public/run-sheet-model.mjs";
import {prepareOperationalSchedule} from "../event-timing-model.mjs";
const meal={name:"Dinner",pax:101,hall:"Main",style:"Thali",thali:{plate:"Compartment",bowl:"Steel",count:2}};
for(const [plate,bowl] of Object.entries({Steel:"Steel",Copper:"Copper",EPNS:"EPNS",Compartment:"Steel",Disposable:""})){
 test("Event Sheet pairing "+plate,()=>{
  const s={...meal,thali:{plate,bowl,count:bowl?2:0}};
  assert.deepEqual(normalizeSessionService(s).thali,s.thali);
  assert.deepEqual(sheetThaliLines(s),[{name:plate+" Thali",qty:107},...(bowl?[{name:bowl+" Katori",qty:214}]:[])]);
  assert.equal(normalizeSessionService({...s,thali:{plate,bowl:"Ceramic",count:1}}),null);
  assert.equal(normalizeSessionService({style:"Buffet"},s).thali,undefined);
  assert.equal(sheetThaliLines({...s,style:"Buffet"}).length,0);
  assert.equal(sheetThaliLines({...s,style:"Mixed",courseSelection:[{course:"Starter",style:"Thali"}]}).length,bowl?2:1);
 });
}
test("no negative or fractional counts, and zero means plates only",()=>{
 for(const count of [-1,0.1,null,"3"])assert.equal(normalizeSessionService({...meal,thali:{...meal.thali,count}}),null);
 assert.equal(sheetThaliLines({...meal,thali:{plate:"Steel",count:0,bowl:""}}).length,1);
});
test("Yellow dispatch requires no existing extras, does not append on reload and credits deliveries once",async()=>{
 const e={id:"event",sessions:[meal,{...meal,name:"Lunch"}]};
 const products=[["id","item","category","unit","Source"],["11","Compartment Thali","Unit List","Each","Unit"],["12","Steel Katori","Unit List","Each","Unit"]];
 const db={prepare:()=>({first:()=>({payload:JSON.stringify(products)}),all:()=>({results:[]}),bind(){return this}})};
 const rows=async()=>officeDispatchRows(await readOfficeWarehouseDemand(db,[e],[]),"YELLOW");
 assert.deepEqual((await rows()).map(r=>r.events.event.qty),[107,214,107,214]);
 e.cclg={deliveries:[{hall:"Main",name:"Thali",variety:"Compartment",order:120,pack:1}]};
 assert.deepEqual((await rows()).map(r=>r.events.event.qty),[214,94,214]);
 assert.equal(thaliWarehouseDemand(e,[]).warnings.length,4);
 e.sessions=[];assert.deepEqual(await rows(),[]);
});
test("new itinerary teams are blank and manually assigned teams survive rescheduling",()=>{
 const event={sessions:[meal]},input={access:"12:00",meals:[{session:"Dinner",start:"17:00",end:"21:00"}],bars:[{session:"Dinner",required:true,start:"17:00",end:"21:00"}],lastOrders:"20:30",carriages:"22:00",clearance:"23:00"};
 const a=prepareOperationalSchedule(event,{itinerary:[]},input);
 assert.ok(a.ok,a.error);
 for(const rows of [suggestEventSheet("Other",[meal],"13:00").itinerary,requiredTimeline([],[meal]),a.sheet.itinerary]){
  assert.ok(rows.length);assert.ok(rows.every(r=>r.team===""));
 }
 for(const row of a.sheet.itinerary)row.team="Floor";
 const b=prepareOperationalSchedule(a.event,a.sheet,input);
 assert.ok(b.sheet.itinerary.every(r=>r.team==="Floor"));
});
