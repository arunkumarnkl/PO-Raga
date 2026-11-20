import test from "node:test";
import assert from "node:assert/strict";
import {deliveryRows,suggestion,items,cleanOrder,glassCrateSize,suggestedRoute,venueFacility,reuseWithinHall,unitRoute,venueRoute} from "../public/cclg-engine.mjs";
import {openCCLG} from "../public/cclg-ui.mjs";
test("Crates round upward per hall, including same-hall reuse and exact multiples",()=>{
 const cells=[{hall:"East",qty:25},{hall:"East",qty:23},{hall:"Grand",qty:1}];
 assert.deepEqual(deliveryRows(cells,24,false).map(d=>d.order),[2,1]);
 assert.deepEqual(deliveryRows(cells,24,true).map(d=>d.qty),[25,1]);
 assert.equal(deliveryRows(cells,0,false)[0].order,null);
});
test("Dinner bins by service and Gurudwara session plates",()=>{
 for(const style of ["Buffet","Table service","Multistation","Bowl food","Gurudwara"]){
  for(const [pax,want] of [[250,2],[251,3]])assert.equal(suggestion("SG16",{pax,name:"Dinner"},{style}),want);
 }
 for(const name of ["Breakfast","Lunch","Dinner"]){
  assert.equal(suggestion("C103",{pax:20,name},{style:"Gurudwara"}),30);
  assert.equal(suggestion("C103",{pax:260,name},{style:"Gurudwara"}),299);
 }
 assert.equal(Object.keys(items).some(id=>id.toUpperCase()==="LN14"),false);
 assert.throws(()=>cleanOrder({sessions:{Lunch:{style:"Buffet",qty:{C103:-1}}}}));
});


test("A legacy single glass needs its crate size before ordering",()=>{
 assert.equal(glassCrateSize({unit:"Each","case size":1}),0);
 assert.equal(glassCrateSize({unit:"Each","case size":24}),24);
 assert.equal(glassCrateSize({unit:"Crate","case size":1}),1);
});

test("CCLG route defaults use specific venue facilities and preserve specialist glass supply",()=>{
 const event={bookings:{CCG:{supplier:"Event Hire"},Linen:{supplier:"Linen Hire"}}};
 const venue={hire:"Full Hire",facilities:{CCLG:{status:"Provided"},Crockery:{status:"Limited",amount:"100"},Jugs:{status:"Provided"}}};
 assert.equal(venueFacility(venue,"Cutlery").status,"Provided");
 assert.equal(venueFacility(venue,"Crockery").amount,"100");
 assert.equal(suggestedRoute("C103",event,venue),"Event Hire");
 assert.equal(suggestedRoute("G104",event,venue),unitRoute);
 assert.equal(suggestedRoute("G101",event,venue),venueRoute);
 assert.equal(suggestedRoute("SG10",event,venue),venueRoute);
 assert.equal(suggestedRoute("SG11",event,venue),unitRoute);
 assert.equal(venueFacility({hire:"Only Linen"},"Linen").status,"Provided");
 assert.equal(venueFacility({hire:"Dry Hire"},"Glassware").status,"Not provided");
});

test("Reuse defaults to yes, can be turned off, and applies only to eligible items",()=>{
 const hallQty=[{hall:"House",qty:2},{hall:"House",qty:3},{hall:"Pavilion",qty:2}];
 const defaultOrder=cleanOrder({});
 assert.equal(defaultOrder.reuseService,true);
 assert.deepEqual(deliveryRows(hallQty,1,reuseWithinHall("SG10",{reuse:true},defaultOrder)).map(d=>d.qty),[3,2]);
 assert.deepEqual(deliveryRows(hallQty,1,reuseWithinHall("SG10",{reuse:true},cleanOrder({reuseService:false}))).map(d=>d.qty),[5,2]);
 assert.equal(reuseWithinHall("C103",{reuse:true},defaultOrder),false);
});

test("Guided CCLG keeps compact category groups, editable routes and venue-supplied items off the PO",async()=>{
 let html="",saved;
 const status={textContent:""},root={querySelectorAll:()=>[],querySelector:s=>s==='[role="status"]'?status:null};
 const quantities=(jugs,trays)=>({...Object.fromEntries(Object.keys(items).map(id=>[id,0])),SG10:jugs,SG11:trays});
 const event={no:"42",date:"2026-12-12",sessions:[{name:"Lunch",hall:"House",pax:120},{name:"Dinner",hall:"Pavilion",pax:150}],
  bookings:{CCG:{supplier:"Event Hire"}},cclg:{
   sessions:{Lunch:{style:"Buffet",qty:quantities(3,2)},Dinner:{style:"Buffet",qty:quantities(5,4)}},
   lines:{SG10:{source:"",autoRoute:true,reuse:true},SG11:{source:"Warehouse / Unit",autoRoute:false,reuse:true}}}};
 openCCLG({event,venue:{name:"Example",facilities:{Jugs:{status:"Provided"}}},products:[],suppliers:[{name:"Event Hire"}],
  show:(_title,body)=>{html=body;},host:()=>root,save:async order=>{saved=order;}});
 const click=(attrs,dataset={})=>root.onclick({target:{closest:()=>({dataset,hasAttribute:k=>attrs.includes(k),matches:()=>true})}});
 const setRoute=(id,value)=>root.onchange({target:{tagName:"SELECT",dataset:{line:"source",id},value,hasAttribute:()=>false}});
 assert.match(html,/aria-label="Event setup"/);
 await click(["data-step"],{step:"1"});
 assert.match(html,/Jugs<\/strong> Provided/);
 assert.match(html,/data-reuse-service checked/);
 await click(["data-step"],{step:"2"});
 assert.match(html,/class="cclg-category"><th scope="rowgroup" colspan="6">Service equipment/);
 assert.match(html,/Water Jugs route/);
 setRoute("SG11","Event Hire");
 assert.match(html,/value="Event Hire" selected/);
 await click(["data-step"],{step:"3"});
 assert.match(html,/Event Hire · House/);
 assert.match(html,/Venue-provided items/);
 await click(["data-save"]);
 assert.equal(saved.lines.SG11.source,"Event Hire");
 assert.equal(saved.lines.SG11.autoRoute,false);
 assert.equal(saved.lines.SG10.source,venueRoute);
 await click(["data-final"]);
 assert.deepEqual(saved.deliveries.map(d=>[d.id,d.hall,d.source,d.qty]),[
  ["SG11","House","Event Hire",2],["SG11","Pavilion","Event Hire",4]
 ]);
});

test("CCLG Admin overrides are scoped to session, style and plated course",async()=>{
 const {cleanCCLGRules,cclgRuleKey,cclgQuantity}=await import("../public/cclg-engine.mjs");
 const key=cclgRuleKey("Table service","Dinner","Main","C103"),rule={base:"guests",factor:1.12,min:30};
 const settings={style:"Table service",tables:9};
 const data=cleanCCLGRules({[key]:rule});
 assert.equal(cclgQuantity("C103",{name:"Dinner",pax:101},settings,data,"Main").quantity,114);
 assert.equal(cclgQuantity("C103",{name:"Lunch",pax:101},settings,data).quantity,cclgQuantity("C103",{name:"Lunch",pax:101},settings).quantity);
 assert.throws(()=>cleanCCLGRules({[key]:{base:"code",factor:1,min:0}}));
 assert.throws(()=>cleanOrder({lines:{C103:{}}},"Linen"),/only contain linen/);
});
