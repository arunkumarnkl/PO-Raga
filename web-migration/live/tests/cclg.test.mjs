async function visitMeal(root,meal="0"){
 await root.onclick({target:{closest:()=>({dataset:{meal},hasAttribute:k=>k==="data-meal",matches:()=>false})}});
}
async function reviewMeals(root,event){
 await visitMeal(root);
 for(const s of event.sessions)await root.onclick({target:{closest:()=>({dataset:{},hasAttribute:k=>k==="data-meal-confirm",matches:()=>false})}});
}
import test from "node:test";
import assert from "node:assert/strict";
import {deliveryRows,suggestion,items,cleanOrder,glassCrateSize,suggestedRoute,venueFacility,unavailableVenueRoutes,reuseWithinHall,unitRoute,venueRoute} from "../public/cclg-engine.mjs";
import {openCCLG} from "../public/cclg-ui.mjs";
import {serviceChoiceKeys} from "../public/cclg-engine.mjs";
const reviewedBuffet=name=>Object.fromEntries(serviceChoiceKeys("Buffet",name).map(key=>[key,false]));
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
 assert.throws(()=>cleanOrder({sessions:{Lunch:{style:"Buffet",choiceReview:reviewedBuffet("Lunch"),qty:{C103:-1}}}}));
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
 const event={firstArrival:"07:00",no:"42",date:"2026-12-12",sessions:[{name:"Lunch",hall:"House",pax:120},{name:"Dinner",hall:"Pavilion",pax:150}],
  bookings:{CCG:{supplier:"Event Hire"}},cclg:{
   sessions:{Lunch:{style:"Buffet",choiceReview:reviewedBuffet("Lunch"),qty:quantities(3,2)},Dinner:{style:"Buffet",choiceReview:reviewedBuffet("Dinner"),qty:quantities(5,4)}},
   lines:{SG10:{source:"",autoRoute:true,reuse:true},SG11:{source:"Warehouse / Unit",autoRoute:false,reuse:true}}}};
 openCCLG({event,venue:{name:"Example",facilities:{Jugs:{status:"Provided"}}},products:[],suppliers:[{name:"Event Hire",types:["CCLG"]},{name:"Drinks Only",types:["DRINKS"]},{name:"Unclassified"}],
  show:(_title,body)=>{html=body;},host:()=>root,save:async order=>{saved=order;}});
 const click=(attrs,dataset={})=>root.onclick({target:{closest:()=>({dataset,hasAttribute:k=>attrs.includes(k),matches:()=>true})}});
 const setRoute=(id,value)=>root.onchange({target:{tagName:"SELECT",dataset:{line:"source",id},value,hasAttribute:()=>false}});
 assert.match(html,/aria-label="Event &amp; delivery"/);

 assert.match(html,/Jugs<\/strong> Provided/);
 assert.match(html,/data-reuse-service checked/);
 await visitMeal(root);
 assert.match(html,/class="cclg-category"><th scope="rowgroup" colspan="\d+"><span>Service equipment<\/span><input[^>]*data-category-variety[^>]*><button[^>]*data-apply-category="Service Gears"[^>]*>Apply all<\/button><button[^>]*data-add-category="Service Gears"/);
 assert.match(html,/data-variety-choice data-id="SG10"/);
 assert.match(html,/Water Jugs route/);
 assert.doesNotMatch(html,/value="Drinks Only"|value="Unclassified"/);
 assert.match(html,/value="Event Hire"/);
 setRoute("SG11","Event Hire");
 assert.match(html,/value="Event Hire" selected/);
 await click(["data-step"],{step:"3"});
 assert.match(html,/Supplier \/ dispatch source:<\/strong> Event Hire/);
 assert.match(html,/<td>House<\/td>/);
 assert.match(html,/Venue-provided items/);
 await click(["data-save"]);
 assert.equal(saved.lines.SG11.source,"Event Hire");
 assert.equal(saved.lines.SG11.autoRoute,false);
 assert.equal(saved.lines.SG10.source,venueRoute);
 await reviewMeals(root,event);await click(["data-final"]);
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


test("Glass quantities auto-round by catalogue crate size separately for each delivery hall without warnings",async()=>{
 let markup="",saved;
 const status={textContent:""},root={querySelectorAll:()=>[],querySelector:s=>s==='[role="status"]'?status:null};
 const allZero=()=>Object.fromEntries(Object.keys(items).map(id=>[id,0]));
 const event={firstArrival:"07:00",no:"GL-32",date:"2026-11-19",sessions:[{name:"Reception",hall:"Main",pax:120},{name:"Dinner",hall:"Terrace",pax:45}],
  cclg:{sessions:{
   Reception:{style:"Buffet",choiceReview:reviewedBuffet("Reception"),qty:{...allZero(),G100:49}},
   Dinner:{style:"Buffet",choiceReview:reviewedBuffet("Dinner"),qty:{...allZero(),G100:1}}
  },lines:{G100:{sku:"709",source:"Event Hire",autoRoute:false,reuse:false,variety:"Clear"}}}};
 const clicks=attrs=>root.onclick({target:{closest:()=>({dataset:attrs,hasAttribute:key=>key==="data-step"&&attrs.step!==undefined||key==="data-final"&&attrs.final===true,matches:()=>attrs.final===true})}});
 openCCLG({event,venue:{name:"Addington Palace",address:"Example Street"},products:[{id:"709",name:"Highball Glass",pack:24,locations:["Event Hire"]}],
  suppliers:[{name:"Event Hire",types:["CCLG"]},{name:"Drinks Only",types:["DRINKS"]},{name:"Unclassified"}],show:(_title,body)=>{markup=body;},host:()=>root,save:async data=>{saved=data;}});
 await visitMeal(root);
 assert.doesNotMatch(markup,/Set crate size|Choose a Products SKU with a whole glasses-per-crate size/);
 await clicks({step:"3"});
 assert.match(markup,/Crate × 24/);
 await reviewMeals(root,event);await clicks({final:true});
 assert.deepEqual(saved.deliveries.filter(x=>x.id==="G100").map(x=>[x.hall,x.qty,x.order,x.pack]),[
  ["Main",49,3,24],["Terrace",1,1,24]
 ]);
});
test("Unknown glass crate size silently uses individual units rather than blocking a PO",async()=>{
 let markup="",saved;
 const status={textContent:""},root={querySelectorAll:()=>[],querySelector:s=>s==='[role="status"]'?status:null};
 const qty=Object.fromEntries(Object.keys(items).map(id=>[id,0]));qty.G100=17;
 const event={firstArrival:"07:00",no:"GL-33",date:"2026-11-19",sessions:[{name:"Reception",hall:"Main",pax:20}],
  cclg:{sessions:{Reception:{style:"Buffet",choiceReview:reviewedBuffet("Reception"),qty}},lines:{G100:{sku:"710",source:"Event Hire",autoRoute:false,variety:"Clear"}}}};
 openCCLG({event,venue:{name:"Addington Palace"},products:[{id:"710",name:"Highball Glass",pack:0,locations:["Event Hire"]}],
  suppliers:[{name:"Event Hire",types:["CCLG"]},{name:"Drinks Only",types:["DRINKS"]},{name:"Unclassified"}],show:(_title,body)=>{markup=body;},host:()=>root,save:async data=>{saved=data;}});
 const click=async attrs=>root.onclick({target:{closest:()=>({dataset:attrs,hasAttribute:key=>key==="data-step"&&attrs.step!==undefined||key==="data-final"&&attrs.final===true,matches:()=>attrs.final===true})}});
 await click({step:"3"});assert.doesNotMatch(markup,/Set crate size|Choose a Products SKU with a whole glasses-per-crate size/);
 await reviewMeals(root,event);await click({final:true});
 assert.deepEqual(saved.deliveries.filter(x=>x.id==="G100").map(x=>[x.qty,x.order,x.pack]),[[17,17,1]]);
});
test("CCLG and Linen supplier-ready documents include address, contact, delivery and collection",async()=>{
 const {renderCCLGPrintDocument,cleanOrder}=await import("../public/cclg-engine.mjs");
 const order=cleanOrder({sessions:{},lines:{LN10:{source:"UKLinen"}},logistics:{
  deliveryDate:"2026-11-19",deliveryTime:"09:30",pickupDate:"2026-11-20",pickupTime:"01:00",
  deliveryAddress:"Venue access, Example Rd",contactName:"Operations Contact",contactPhone:"07123 000000",
 },deliveries:[{id:"LN10",hall:"Ballroom",name:"Napkins",variety:"White",source:"UKLinen",qty:400,pack:1,order:400}]},"Linen");
 const html=renderCCLGPrintDocument({kind:"Linen",event:{no:"12",date:"2026-11-19"},venue:{name:"Addington Palace"},order});
 for(const term of ["Addington Palace","Venue access, Example Rd","Operations Contact","07123 000000","09:30","01:00","20/11/2026","Napkins","UKLinen"])
  assert.ok(html.includes(term),"Missing PO document field "+term);
 assert.match(html,/PICKUP|Pickup time/);
});

test("Linen PO opens with every linen product even when no quantity was calculated",async()=>{
 let html="";const status={textContent:""},root={querySelectorAll:()=>[],querySelector:s=>s==='[role="status"]'?status:null};
 const event={firstArrival:"07:00",no:"LIN-001",date:"2026-11-21",sessions:[{name:"Breakfast",hall:"West",pax:80}],
  bookings:{Linen:{supplier:"UKLinen"},CCG:{supplier:"Celebration"}}};
 openCCLG({event,venue:{name:"Sample Venue"},products:[],suppliers:[{name:"UKLinen",types:["LINEN"]},{name:"Celebration",types:["CCLG"]}],
  kind:"Linen",show:(_title,body)=>{html=body;},host:()=>root,save:async()=>true});
 await visitMeal(root);
 assert.doesNotMatch(html,/Choose supplier|Choose glass SKU/);
 assert.match(html,/<th scope="col">Item<\/th><th scope="col">Product \/ variety<\/th><th scope="col">Route<\/th>/);
 for(const id of Object.keys(items).filter(id=>items[id][0]==="Linen"))
  assert.ok(html.includes('data-qty="'+id+'"'),"Linen row absent when there is no calculated quantity: "+id);
 assert.match(html,/value="__venue_profile__" selected>Auto · UKLinen<\/option>/);
 assert.match(html,/value="UKLinen">UKLinen<\/option>/);
 assert.match(html,/value="Celebration">Celebration<\/option>/);
 assert.match(html,/value="Warehouse \/ Unit"(?: disabled)?>Raga-Unit<\/option>/);
 assert.match(html,/placeholder="e.g. White, Damask"/);
 assert.match(html,/data-variety-choice data-id="LN10" list="variant-LN10" maxlength="120"/);
 assert.match(html,/data-apply-category="Linen"/);
});

test("CCLG glass selection is mapped internally to the correct SKU and routes list suppliers plus Warehouse",async()=>{
 let html="",saved;const status={textContent:""},root={querySelectorAll:()=>[],querySelector:s=>s==='[role="status"]'?status:null};
 const zero=Object.fromEntries(Object.keys(items).map(id=>[id,0]));zero.G100=41;
 const event={firstArrival:"07:00",no:"CC-002",date:"2026-11-21",sessions:[{name:"Dinner",hall:"Main",pax:80}],
  bookings:{CCG:{supplier:"Celebration"}},
  cclg:{sessions:{Dinner:{style:"Buffet",choiceReview:reviewedBuffet("Dinner"),qty:zero}},
   lines:{G100:{sku:"wrong",source:"",autoRoute:true,variety:"Regular"}}}};
 const products=[
  {id:"wrong",name:"JaggerBomb Glass",pack:50,locations:["Celebration"]},
  {id:"slim",name:"SlimJim Glass",pack:40,locations:["Celebration"]}
 ];
 openCCLG({event,venue:{name:"Sample Venue"},products,locations:{},suppliers:[{name:"Celebration",types:["CCLG"]},{name:"Second Hire",types:["CCLG"]}],
  show:(_title,body)=>{html=body;},host:()=>root,save:async o=>{saved=o;}});
 const click=async attrs=>root.onclick({target:{closest:()=>({dataset:attrs,hasAttribute:k=>k==="data-step"&&attrs.step!==undefined||k==="data-final"&&attrs.final===true,matches:()=>attrs.final===true})}});
 await visitMeal(root);
 assert.match(html,/<th scope="col">Product \/ variety<\/th>/);
 assert.doesNotMatch(html,/Choose supplier|Choose glass SKU|Glass product and crate size/);
 assert.match(html,/value="Warehouse \/ Unit"(?: disabled)?>Raga-Unit<\/option>/);
 assert.match(html,/value="__venue_profile__" selected>Auto · Celebration<\/option>/);
 assert.match(html,/value="Celebration">Celebration<\/option>/);
 assert.match(html,/value="Second Hire">Second Hire<\/option>/);
 assert.match(html,/placeholder="e.g. Gold, Silver, Black"/);
 const finish={tagName:"INPUT",type:"text",dataset:{id:"G100"},value:"Gold",checkValidity:()=>true,hasAttribute:k=>k==="data-variety-choice"};
 root.oninput({target:finish});root.onchange({target:finish});
 await click({step:"3"});
 assert.match(html,/Crate × 40/);
 await reviewMeals(root,event);await click({final:true});
 assert.equal(saved.lines.G100.sku,"slim");
 assert.equal(saved.lines.G100.variety,"Gold","Variety is a free-text finish and must not change the product SKU");
 assert.deepEqual(saved.deliveries.filter(x=>x.id==="G100").map(x=>[x.hall,x.qty,x.order,x.pack]),[["Main",41,2,40]]);
});

test("Unmatched glass products are not substituted into other SKU rows",async()=>{
 let html="",saved;
 const status={textContent:""},root={querySelectorAll:()=>[],querySelector:s=>s==='[role="status"]'?status:null};
 const qty=Object.fromEntries(Object.keys(items).map(id=>[id,0]));qty.G100=14;
 const event={firstArrival:"07:00",no:"NO-SWAP",date:"2026-11-21",sessions:[{name:"Dinner",hall:"Main",pax:14}],
  bookings:{CCG:{supplier:"Celebration"}},cclg:{sessions:{Dinner:{style:"Buffet",choiceReview:reviewedBuffet("Dinner"),qty}}}};
 openCCLG({event,venue:{name:"Example"},products:[
  {id:"glass-a",name:"Highball Glass Clear",pack:24,locations:["Celebration"]},
  {id:"glass-b",name:"Slim Jim Glass Black",pack:48,locations:["Celebration"]},
  {id:"unrelated",name:"JaggerBomb Glass",pack:50,locations:["Celebration"]}
 ],suppliers:[{name:"Celebration",types:["CCLG"]}],show:(_title,body)=>html=body,host:()=>root,save:async order=>{saved=order;}});
 assert.equal(event.cclg?.sessions?.Dinner?.qty?.G100,14);
 const click=async attrs=>root.onclick({target:{closest:()=>({dataset:attrs,hasAttribute:key=>key==="data-step"&&attrs.step!==undefined||key==="data-final"&&attrs.final===true,matches:()=>attrs.final===true})}});
 await visitMeal(root);
 assert.match(html,/placeholder="e.g. Gold, Silver, Black"/);
 assert.match(html,/id="variant-G100"/);assert.match(html,/Highball Glass Clear/);assert.match(html,/Slim Jim Glass Black/);assert.doesNotMatch(html,/JaggerBomb Glass/);
 await reviewMeals(root,event);await click({final:true});
 assert.equal(saved.lines.G100.sku,"","Multiple candidate SKUs must not be guessed or substituted");
 assert.equal(saved.lines.G100.variety,"");
 assert.deepEqual(saved.deliveries.filter(d=>d.id==="G100").map(d=>[d.order,d.pack]),[[14,1]]);
});

test("Dedicated Ice PO opens from a Planning event, prefills Unit bags and saves supplier-ready delivery lines",async()=>{
 let markup="",saved;const status={textContent:""},root={querySelectorAll:()=>[],querySelector:q=>q==='[role="status"]'?status:null};
 const event={firstArrival:"07:00",no:"ICE-42",date:"2026-11-21",sessions:[{name:"Dinner",pax:250,hall:"Ballroom"}],
  bookings:{Ice:{supplier:"Warehouse / Unit",unitQty:18,status:"Supplier assigned"}}};
 const venue={name:"Example Hotel",hire:"Dry Hire",facilities:{Ice:{status:"Provided"},CCLG:{status:"Not provided"}}};
 openCCLG({kind:"Ice",event,venue,products:[],suppliers:[{name:"Chill Supplies",types:["ICE"]}],
  show:(_title,body)=>{markup=body;},host:()=>root,save:async order=>{saved=order;}});
 const click=async attrs=>root.onclick({target:{closest:()=>({dataset:attrs,hasAttribute:key=>key==="data-step"&&attrs.step!==undefined||key==="data-final"&&attrs.final===true,matches:()=>attrs.final===true})}});

 assert.match(markup,/Ice availability is managed separately from CCLG and Dry Hire/);
 assert.match(markup,/Ice<\/strong> Provided/);
 await visitMeal(root);
 assert.match(markup,/data-qty="IC10"/);
 assert.doesNotMatch(markup,/data-qty="LN10"|data-qty="FR14"/);
 assert.match(markup,/value="__venue_profile__">Auto · Raga-Unit<\/option>/);
 assert.match(markup,/value="Warehouse \/ Unit" selected>Raga-Unit<\/option>/);
 await click({step:"3"});
 assert.match(markup,/Supplier \/ dispatch source/);
 await reviewMeals(root,event);await click({final:true});
 assert.equal(saved,undefined);
 assert.match(status.textContent,/Select Cubed or Crushed ice/);
 await visitMeal(root);
 root.onchange({target:{dataset:{id:"IC10"},value:"Cubed",hasAttribute:key=>key==="data-variety-choice",checkValidity:()=>true}});
 await click({step:"3"});
 await reviewMeals(root,event);await click({final:true});
 assert.equal(saved.lines.IC10.source,"Warehouse / Unit");
 assert.equal(saved.lines.IC10.variety,"Cubed");
 assert.equal(saved.lines.IC10.autoRoute,false);
 assert.deepEqual(saved.deliveries.map(d=>[d.id,d.qty,d.order,d.source,d.hall]),[["IC10",18,18,"Warehouse / Unit","Ballroom"]]);
 const {cleanOrder,renderCCLGPrintDocument}=await import("../public/cclg-engine.mjs");
 assert.throws(()=>cleanOrder({lines:{LN10:{source:"UKLinen"}}},"Ice"),/only contain ice/);
 assert.equal(cleanOrder(saved,"Ice").deliveries.length,1);
 const doc=renderCCLGPrintDocument({kind:"Ice",event,venue,order:saved});
 assert.match(doc,/PURCHASE ORDER · ICE/);
 assert.match(doc,/Ice bags/);
});

test("venue item exceptions override category default without inventing partial quantities",()=>{
 const venue={id:"v",name:"Sample venue",hire:"Full Hire",facilities:{CCLG:{status:"Provided"},Glassware:{status:"Provided"},Chairs:{status:"Not provided"}}};
 const event={venueId:"v",bookings:{CCG:{supplier:"Equipment Hire"},Furniture:{supplier:"Furniture Hire"}}};
 assert.equal(suggestedRoute("G101",event,venue),venueRoute);
 assert.equal(suggestedRoute("G101",event,{...venue,itemExceptions:{G101:"Not provided"}}),"Equipment Hire");
 assert.equal(suggestedRoute("G101",event,{...venue,itemExceptions:{G101:"Limited"}}),"Equipment Hire");
 assert.equal(suggestedRoute("FR14",event,{...venue,itemExceptions:{FR14:"Provided"}}),venueRoute);
 assert.notEqual(suggestedRoute("FR14",event,{...venue,hire:"Dry Hire",itemExceptions:{FR14:"Provided"}}),venueRoute);
 assert.equal(suggestedRoute("G101",{...event,smartRoutingRules:[{product_sku:"G101",source:"Venue provided"}]},{...venue,itemExceptions:{G101:"Not provided"}}),"Equipment Hire");
 assert.equal(suggestedRoute("G104",event,{...venue,itemExceptions:{G104:"Provided"}}),unitRoute);
});

test("explicit N prevents omission of required items on a newly finalised linked order",()=>{
 const event={sessions:[{name:"Dinner",pax:100,hall:"Main"}]},venue={name:"Example",itemExceptions:{G101:"Not provided",G102:"Limited"}};
 const order={finalised:true,sessions:{Dinner:{style:"Buffet",qty:{G101:100,G102:100}}},lines:{G101:{source:venueRoute},G102:{source:venueRoute}}};
 assert.equal(unavailableVenueRoutes(event,order,venue).length,1);
 assert.deepEqual(unavailableVenueRoutes(event,{...order,finalised:false},venue),[]);
 assert.deepEqual(unavailableVenueRoutes(event,{...order,sessions:{Dinner:{style:"Buffet",qty:{G101:0,G102:100}}}},venue),[]);
 assert.deepEqual(unavailableVenueRoutes(event,{...order,lines:{...order.lines,G101:{source:unitRoute}}},venue),[]);
});
