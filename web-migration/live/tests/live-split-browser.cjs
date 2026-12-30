// Real browser smoke test using synthetic plans. No production credentials or writes.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {execFileSync}=require("node:child_process");
const http=require("node:http");
const path=require("node:path");
const {chromium}=require("playwright");
const root=path.join(__dirname,"../public");
const order={id:"22222222-2222-4222-8222-222222222222",number:"RAG-2026-00420",revision:1,status:"Draft",
 eventName:"Sample reception",eventDate:"2026-11-21",venue:"Sample Hall"};
const availableDrinkLocations=[{source:"Supplier",name:"Champers"},{source:"Majestics",name:"Majestics"},{source:"Unit",name:"Warehouse"}];
const options={orderDestinations:[{source:"vendor:19",name:"Example Drinks Ltd"}],venues:[{name:"Sample Hall",address:"Sample Hall, 14 Sample Road, London",contactName:"Duty Manager"}],
 contacts:[{id:"10",name:"Duty Manager",phone:"07700000002"},{id:"11",name:"Event Lead",phone:"07700000011"}],recipes:[{name:"Virgin Mojito",category:"Mocktails"}],
 alcohol:[{id:"705",name:"Example Vodka",category:"Vodka",categoryKey:"vodka",services:["Bar"]},{id:"706",name:"Second Vodka",category:"Vodka",categoryKey:"vodka",services:["Bar"]},{id:"999",name:"No Guide Gin",category:"Gin",categoryKey:"gin",services:[]},
  {id:"501",name:"Corona · 24 bottles per case",category:"Beers",categoryKey:"beers",services:["Bar"]},
  {id:"300",name:"Prosecco 750 ml",category:"Sparkling Wine / Champagne",categoryKey:"sparkling wine / champagne",services:["Reception Only"]},
  {id:"401",name:"Example Red Wine",category:"Red Wine",services:["From Bar","On Table"]},{id:"701",name:"Example Tequila",category:"Tequila",services:["Bar"]}],
 juices:[{id:"70",name:"Tropical Juice"},{id:"72",name:"Orange Juice"}],
 catalog:[{id:"54",name:"Still Water",source:"Supplier",category:"Water",softPackageProduct:true,locations:availableDrinkLocations},{id:"55",name:"Other Water",source:"Supplier",category:"Water",softPackageProduct:true},{id:"72",name:"Orange Juice",source:"Supplier",category:"Juices",softPackageProduct:true,locations:availableDrinkLocations}],defaults:{juiceIds:{Breakfast:"72",Lunch:"70",Dinner:"70"}}};
let accountPatch=null;
const tableLayouts=new Map();
let companyProfile={companyName:"Sample Company"}, directory={vendor_data:{rows:[["id","vendor_name","planning_types"],[19,"Example Drinks Ltd","DRINKS"]],revision:1},contacts:{rows:[["id","name","phone","email"],[11,"Event Lead","07700000011","lead@example.test"]],revision:1}};
let emailSettings={revision:0,gmailAddress:"test.person@gmail.com",gmailSetup:false,gmailConnected:false,
 outlookAddress:"kumar@ragasaan.com",outlookSetup:false,internalTo:""};
let companyLogo="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAwAAAAFCAIAAAD+GJp4AAAAxElEQVR4AQG5AEb/AF4thl4thl4thl4thl4thl4thl4thl4thl4thl4thl4thl4thgBeLYZeLYZeLYbEl0LEl0LEl0LEl0LEl0LEl0LEl0LEl0LEl0IAXi2GXi2GXi2GxJdCxJdCxJdCxJdCxJdCxJdCxJdCxJdCxJdCAF4thl4thl4thsSXQsSXQsSXQsSXQsSXQsSXQsSXQsSXQsSXQgBeLYZeLYZeLYbEl0LEl0LEl0LEl0LEl0LEl0LEl0LEl0LEl0KHu1OtCRCxGQAAAABJRU5ErkJggg==";
const allMeals=["Breakfast","Lunch","Dinner"];
let appearance={navigation:"tabs",theme:"plum"},priceRevision=1,priceRequest=null;
let priceRows=[["vendor:19","54",8,"Pack",""]];
let productRevision=1,lastProductEdit=null;
let productRows=[["id","item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis","available_locations"],
 [54,"Still Water","Water",1000,"ml","Supplier",1000,12,8,"Pack",""]];
let legacyPackageFixture=false,packageDraft=null,packageRevision=0,packageApproval=null;
const fixturePackages=[{id:"soft-fixture",name:"Fixture Soft Package",type:"soft",enabled:true,groups:[]},{id:"gold",name:"Gold",type:"alcohol",enabled:true,groups:[{id:"juice",name:"Fruit juice choices",limit:null,kind:"product",choices:["Orange","Apple","Lychee","Mango"].map(label=>({label,defaultSelected:label!=="Mango"}))},{id:"cocktail",name:"Cocktail choices",limit:2,kind:"recipe",choices:["Mojito","Martini","Daiquiri"].map(label=>({label,defaultSelected:label!=="Daiquiri"}))}]}];
let creates=0,updates=0;
let savedPlan=null,savedSnapshot=null,calcCount=0,slowStarted=false,deleted=false,photoSave=null,roleSave=null,removedUser=false;
const plannedEventId="event-handoff";
const plannedOrder={id:"33333333-3333-4333-8333-333333333333",number:"RAG-2026-00430",status:"Draft",revision:2,stale:true};
// Empty synthetic week for the purchase queue before the detailed event handoff fixture.
let planningState={plans:[{id:"period-test",mode:"Mon–Sun",start:"2026-11-16",end:"2026-11-22"}],events:[],
 venues:[{id:"test-venue",name:"Sample Hall",address:options.venues[0].address,hire:"",band:"",halls:[],facilities:{}}],
 fields:["Ice","Linen"],people:[{id:"11",name:"Event Lead"}],staffRecords:[],teams:[],users:[],managers:[],suppliers:[],supplierProfiles:[],customItems:[],stock:{},venueProfiles:{}},planningWrites=0,plannedCalculation=null;
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,"http://localhost"),p=url.pathname;
 const json=x=>{res.setHeader("Content-Type","application/json");res.end(JSON.stringify(x));};
 try{
  let data;
  if(req.method!=="GET"){const chunks=[];for await(const c of req)chunks.push(c);data=chunks.length?JSON.parse(Buffer.concat(chunks)):null;}
  if(p==="/api/auth/me"){
   const role=req.headers.cookie?.includes("test-admin=1")?"Admin":"Standard user";
   const {defaults}=await import("../public/permissions.mjs");
   return json({role,username:"tester",csrf:"local",...(legacyPackageFixture&&role==="Admin"?{permissions:{...defaults(role),eventSheets:["view"]}}:{})});
  }
  if(p==="/api/drinks-packages")return json({ok:true,revision:1,packages:fixturePackages,requests:[],canSelect:true,canEdit:true,options:{products:[{id:"product:54",label:"Example Water",size:"1000 ml",category:"Water"}],recipes:[{id:"recipe:Mocktail",label:"Mocktail",category:"Mocktails"}]}});
  if(p==="/api/ops/events")return json({ok:true,events:planningState.events.map(e=>({...e,venue:"Sample Hall"}))});
  // Master Settings opens Zone Instructions by default; mirror the read-only route.
  if(p==="/api/ops/zone-settings"){
   assert.equal(req.method,"GET");
   assert.ok(req.headers.cookie?.includes("test-admin=1"));
   const {ZONE_GUIDES}=await import("../public/warehouse-guidance.mjs"),zone=url.searchParams.get("zone");
   assert.ok(Object.hasOwn(ZONE_GUIDES,zone));
   return json({ok:true,zone,guide:ZONE_GUIDES[zone],settings:[]});
  }
  if(p==="/api/drinks-packages/event/"+plannedEventId){
   if(req.method==="POST"){
    assert.equal(data.expectedRevision,packageRevision);
    assert.equal(data.masterRevision,1);
    if(data.action==="approve"){assert.ok(packageDraft);assert.equal(data.reviewedSpecial,true);packageApproval=structuredClone(data);return json({ok:true,warnings:[]});}
    packageDraft=structuredClone(data.selection);packageRevision++;return json({ok:true,revision:packageRevision});
   }
   return json({ok:true,event:{id:plannedEventId,sessions:planningState.events[0].sessions.map(x=>x.name)},revision:packageRevision,draft:packageDraft?{selection:packageDraft}:null,packageRows:[]});
  }
  if(p==="/api/table-layouts"){
   if(req.method==="POST"){
    assert.equal(req.headers["x-csrf-token"],"local");
    const revision=(tableLayouts.get(data.grid)?.revision||0)+1;
    tableLayouts.set(data.grid,{grid:data.grid,columns:data.columns,revision});
    return json({revision});
   }
   return json({csrf:"local",layouts:[...tableLayouts.values()]});
  }
  if(p==="/api/po/workspace-settings"){
   if(req.method==="POST"){assert.ok(req.headers.cookie?.includes("test-admin=1"));appearance={navigation:data.navigation,theme:data.theme};}
   return json(appearance);
  }
  if(p==="/api/admin/studio/master/po_supplier_prices"){
   if(req.method==="POST"){
    assert.ok(req.headers.cookie?.includes("test-admin=1"));assert.equal(data.expectedRevision,priceRevision);priceRevision++;
    priceRequest=data;priceRows=data.rows.map(x=>[x.source,x.ingredientId,x.price,x.basis,""]);
    return json({updated:data.rows.length});
   }
   const {priceSupplierOptions}=await import("../admin-studio.mjs");
   const [header,...vendors]=directory.vendor_data.rows;
   const priceSuppliers=priceSupplierOptions(vendors.map(row=>Object.fromEntries(header.map((h,i)=>[h,row[i]]))));
   return json({headers:["Source","ingredient_id","net_price","price_basis","updated_at"],ingredientNames:{"54":"Still Water","72":"Orange Juice"},priceSuppliers,rows:priceRows,revision:priceRevision,rowStart:1});
  }
  if(p==="/api/po/company-profile"){
   if(req.method==="POST"){assert.equal(req.headers["x-csrf-token"],"local");companyProfile=data;}
   return json({profile:companyProfile});
  }
  if(p==="/api/po/email-routing")return json({staffingFrom:"eventsteam4@ragasaan.com",staffingCc:"staffing@ragasaan.com",poFrom:"kumar@ragasaan.com",directMail:false});
  if(p==="/api/po/email-templates"){
   const {DEFAULT_TEMPLATES}=await import("../mail-templates.mjs");
   return json({templates:data||DEFAULT_TEMPLATES});
  }
  if(p==="/api/planning/cclg")return json({orders:[]});
  if(p==="/api/admin/email-config/handover"){
   assert.ok(req.headers.cookie?.includes("test-admin=1"));
   assert.equal(req.method,"GET","This browser scenario must not enable automatic handover emails");
   return json({revision:0,recipients:{},automaticDepartments:[]});
  }
  if(p==="/api/admin/email-config"){
   assert.ok(req.headers.cookie?.includes("test-admin=1"));
   if(req.method==="POST"){
    assert.equal(data.revision,emailSettings.revision);
    emailSettings={...emailSettings,...data,revision:data.revision+1};
   }
   return json(emailSettings);
  }
  if(p==="/api/po/company-logo"){
   if(req.method==="POST"){
    assert.ok(req.headers.cookie?.includes("test-admin=1"));
    assert.equal(req.headers["x-csrf-token"],"local");
    companyLogo=data.logo;
   }
   return json({logo:companyLogo});
  }
  if(p==="/api/admin/diagnostics")return json({});
  if(p==="/api/admin/users")return json({users:[
   {id:"11111111-1111-4111-8111-111111111111",username:"tester",role:"Admin",protected:1,must_reset:0},
   ...(!removedUser?[{id:"22222222-2222-4222-8222-222222222222",username:accountPatch?.username||"event.team",role:"Standard user",planning_role:accountPatch?.planningRole||null,must_reset:0}]:[])
  ]});
  if(p==="/api/admin/users/22222222-2222-4222-8222-222222222222"&&req.method==="PATCH"){accountPatch=data;return json({ok:true});}
  if(p==="/api/admin/users/22222222-2222-4222-8222-222222222222"&&req.method==="DELETE"){removedUser=true;return json({ok:true});}
  if(p==="/api/admin/studio/overview")return json({masters:[]});
  if(p==="/api/admin/studio/audit")return json({events:[]});
  if(p==="/api/admin/roles"){
   if(req.method==="POST"){roleSave=data;return json({...data,revision:data.expectedRevision+1});}
   const {defaults}=await import("../public/permissions.mjs");
   return json({roles:["Admin","Standard user","Bartenders"].map(role=>({role,permissions:defaults(role),revision:0}))});
  }
  if(p==="/api/admin/studio/titles")return json({titles:{}});
  if(p==="/api/admin/studio/master/ingredients"){
   if(req.method!=="GET"){
    assert.ok(req.headers.cookie?.includes("test-admin=1"));
    assert.equal(data.expectedRevision,productRevision);
    const {applyMasterPatch}=await import("../admin-studio.mjs");
    productRows=applyMasterPatch("ingredients",productRows,req.method==="PATCH"?"patch":data.operation,data).rows;
    productRevision++;lastProductEdit=data;
    return json({ok:true,revision:productRevision});
   }
   const {buildProductAvailability}=await import("../warehouse-items.mjs");
   return json({headers:productRows[0],rows:productRows.slice(1),revision:productRevision,rowStart:1,
    productAvailability:buildProductAvailability(productRows,directory.vendor_data.rows)});
  }
  if(p==="/api/admin/studio/master/venue")return json({headers:["id","name"],rows:[["test-venue","Sample Hall"]],revision:1,rowStart:1});
  const dataset=p.split("/").at(-1);
  if(p.startsWith("/api/admin/studio/master/")&&Object.hasOwn(directory,dataset)){
   const doc=directory[dataset];
   if(req.method!=="GET"){
    assert.ok(req.headers.cookie?.includes("test-admin=1"));
    assert.equal(data.expectedRevision,doc.revision);
    const {applyMasterPatch}=await import("../admin-studio.mjs");
    doc.rows=applyMasterPatch(dataset,doc.rows,req.method==="PATCH"?"patch":data.operation,data).rows;
    doc.revision++;
    return json({ok:true,revision:doc.revision});
   }
   return json({headers:doc.rows[0],rows:doc.rows.slice(1),revision:doc.revision,rowStart:1});
  }
  if(p==="/api/admin/studio/master/recipe")return json({headers:["Category","Drink","52"],ingredientNames:{"52":"Lime Juice"},rows:[["Mocktails","Virgin Mojito",12],["","",""]],revision:1,rowStart:2});
  if(p==="/api/admin/studio/recipe-image"&&req.method==="POST"){photoSave=data;return json({ok:true});}
  if(p==="/api/po/options")return json(options);
  if(p==="/api/planning/mail"){
   assert.equal(req.headers["x-csrf-token"],"local");
   assert.equal(data.action,"review","Browser tests never send mail");
   await import("../public/planning-engine.mjs");
   await import("../public/planning-method.mjs");
   const {buildPlanningMail}=await import("../planning-mail.mjs");
   return json({ok:true,...await buildPlanningMail(data,planningState,planningState.venues,{vendors:[]}),directMail:false});
  }
  if(p==="/api/planning/staff-profiles"){
   const admin=Boolean(req.headers.cookie?.includes("test-admin=1"));
   if(!admin){res.statusCode=403;return json({ok:false,error:"ROLE_FORBIDDEN"});}
   await import("../public/planning-engine.mjs");
   await import("../public/planning-method.mjs");
   const agencyRoles=globalThis.WeeklyMethod.ROLES;
   if(req.method==="POST"){
    assert.equal(data.revision,planningWrites,"Staff directory saves use the current Planning revision");
    assert.ok(Array.isArray(data.staffRecords)&&Array.isArray(data.teams));
    assert.ok(planningState.teams.every(t=>data.teams.some(x=>x.id===t.id)),"Existing agency IDs are retained");
    assert.ok(planningState.staffRecords.every(t=>data.staffRecords.some(x=>x.id===t.id)),"Existing staff IDs are retained");
    assert.equal(data.action,undefined,"This scenario creates a profile; it does not overwrite historical rates");
    planningState.teams=structuredClone(data.teams);
    planningState.staffRecords=structuredClone(data.staffRecords);
    planningWrites++;
   }else assert.equal(req.method,"GET");
   return json({ok:true,revision:planningWrites,teams:planningState.teams,staffRecords:planningState.staffRecords,roles:[...new Set([...agencyRoles,"Planner","Driver"])],agencyRoles,people:planningState.people,audit:{duplicates:[]}});
  }
  if(p==="/api/planning/venue-profiles"){
   assert.ok(req.headers.cookie?.includes("test-admin=1"),"Only synthetic Admin may edit venue fixture");
   const E=globalThis.WeeklyPlanning;
   if(req.method==="POST"){
    assert.equal(data.revision,planningWrites);if(data.action==="batch"){assert.deepEqual(data.venueIds,["test-venue"]);assert.equal(data.kind,"status");planningState.venues[0].facilities[data.field]={status:data.value};planningWrites++;return json({ok:true,revision:planningWrites,fields:planningState.fields,displayFields:E.venueDisplayFields(planningState.fields),hireTypes:E.HIRE,facilityStates:E.FACILITY_STATES,items:[],venues:planningState.venues,canAdd:true,canEdit:true,canArchive:true,canBatch:true});}assert.equal(data.action,"edit");assert.equal(data.venueId,"test-venue");
    const venue=planningState.venues.find(v=>v.id===data.venueId);
    assert.ok(venue);
    const profile={...data.profile,name:data.name};
    planningState.venueProfiles[venue.id]={...planningState.venueProfiles[venue.id],...profile};
    Object.assign(venue,profile);
    planningWrites++;
   }else assert.equal(req.method,"GET");
   return json({ok:true,revision:planningWrites,fields:planningState.fields,displayFields:E.venueDisplayFields(planningState.fields),hireTypes:E.HIRE,facilityStates:E.FACILITY_STATES,items:[],venues:planningState.venues.map(v=>({...v,archived:!!v.archived})),canAdd:true,canEdit:true,canArchive:true,canBatch:true});
  }
  if(p==="/api/planning"){
   const admin=Boolean(req.headers.cookie?.includes("test-admin=1"));
   if(!planningState)return json({error:"TEST_NOT_SEEDED"});
   if(req.method==="POST"){
    assert.ok(admin,"Only synthetic Admin may mutate the planning fixture");
    assert.equal(data.revision,planningWrites);
    const next=data.state.events.find(e=>e.id===plannedEventId);
    planningWrites++;
    planningState.events[0]={...planningState.events[0],...next};
    if(data.staffingDirectoryEdit===true){
     planningState.teams=data.state.teams;
     planningState.staffRecords=data.state.staffRecords;
    }
    planningState.gridDefaults=data.state.gridDefaults||{};
    planningState.staffMatrix=data.state.staffMatrix||{};
    planningState.stock=data.state.stock;
    planningState.venueProfiles=data.state.venueProfiles||{};
    planningState.venues=planningState.venues.map(v=>({...v,...planningState.venueProfiles[v.id],facilities:{...v.facilities,...planningState.venueProfiles[v.id]?.facilities}}));
   }
   const scoped=admin?planningState:{...planningState,events:[]};
   return json({role:admin?"OPM":"Planner",csrf:"local",revision:planningWrites,rights:{edit:admin,add:admin,delete:admin,staffView:true,staffEdit:admin,reportView:true},state:{...scoped,reportEventIds:scoped.events.map(e=>e.id)}});
  }
  if(p==="/api/planning/event/"+plannedEventId)return json({
   event:planningState.events[0],venue:planningState.venues[0],stamp:"current-test-stamp",
   order:planningState.events[0].po?plannedOrder:null
  });
  if(p==="/api/po/calculate"){
   if(data.planningEventId===plannedEventId)plannedCalculation=data;
   calcCount++;
   if(data.guests.Breakfast===120){slowStarted=true;await new Promise(r=>setTimeout(r,950));}
   return json(snapshot(data));
  }
  if(p==="/api/po/orders"&&req.method==="POST"){creates++;savedPlan=data;savedSnapshot=snapshot(data);return json({order,snapshot:savedSnapshot});}
  if(p==="/api/po/orders"&&req.method==="GET"){
   const venue=url.searchParams.get("venue"),inScope=savedPlan&&deleted===(url.searchParams.get("deleted")==="1");
   return json({orders:inScope&&(!venue||venue===order.venue)?[{...order,status:deleted?"Cancelled":"Draft"}]:[],nextOffset:null,
    ...(url.searchParams.get("facets")==="1"?{venues:inScope?[order.venue]:[]}:{})});
  }
  if(p.endsWith("/cancel")||p.endsWith("/restore")){assert.equal(data.expectedRevision,order.revision);deleted=p.endsWith("/cancel");return json({ok:true});}
  if(p.endsWith("/purge")){assert.ok(req.headers.cookie?.includes("test-admin=1"));assert.ok(deleted);assert.equal(data.expectedRevision,order.revision);savedPlan=null;return json({ok:true});}
  if(p==="/api/po/orders/"+plannedOrder.id+"/routing"&&req.method==="POST"){
   assert.equal(data.eventId,plannedEventId);
   assert.equal(data.expectedRevision,2);
   assert.deepEqual(data.changes,{"54":{warehouseQty:1,directSource:"Supplier"}});
   assert.equal(data.amendmentReason,"Reviewed warehouse stock allocation");
   assert.equal(data.confirmAmendment,true);
   const po=planningState.events[0].po,old=po.lines.find(x=>x.productId==="54");
   po.lines=[{...old,qty:1},{...old,qty:1,source:"Unit",toUnit:true},...po.lines.filter(x=>x.productId!=="54")];
   po.revision=3;
   return json({ok:true,order:{id:po.id,number:po.number,revision:3}});
  }
  if(p==="/api/po/orders/"+plannedOrder.id){
   assert.equal(req.method,"GET","Opening Build PO must not change the saved PO");
   const plan={eventName:"Old event",eventNumber:"Old-1",eventDate:"2026-11-20",venue:"Sample Hall",deliveryAddress:"Saved manual entrance",
    guests:{Breakfast:20,Lunch:30,Dinner:40},guestsPerTable:10,tables:{},mealPackages:{Breakfast:"None",Lunch:"None",Dinner:"Full"},
    alcoholPackage:false,drinks:[],alcohol:[],halls:{},manualItems:[],quantityOverrides:{"54":22}};
   return json({order:plannedOrder,plan,snapshot:snapshot(plan)});
  }
  if(p==="/api/po/orders/"+order.id){
   if(req.method==="PATCH"){assert.equal(data.expectedRevision,order.revision);updates++;order.revision++;savedPlan=data;savedSnapshot=snapshot(data);}
   return json({order:{...order,status:deleted?"Cancelled":"Draft"},plan:savedPlan,snapshot:savedSnapshot});
  }
  if(p.endsWith("/export-options"))return json({sources:["Majestics","Unit"],vendors:[{id:"19",name:"Example Drinks Ltd"}],defaultVendorIds:{Majestics:"19"},eventDate:order.eventDate,eventNumber:savedPlan.eventNumber});
  const halls={Reception:savedPlan?.halls?.Reception,Dinner:savedPlan?.halls?.Default};
  const warehouse={order:[{id:"manual-extra",category:"Others",ingredient:"Extra boxes",quantity:2,unit:"boxes",source:"Unit",orderHallQuantities:[{hall:halls.Dinner,quantity:2}]}]};
  if(p.endsWith("/preview")){
   const {supplierExportTable}=await import("../supplier-docx.mjs");
   const source=url.searchParams.get("source");
   const exportSnapshot=source==="Unit"?warehouse:{order:savedSnapshot.breakdownRows.filter(row=>row.source===source)};
   return json({...supplierExportTable(exportSnapshot,source,{},halls),halls,deliveryTime:savedPlan.deliveryTime,
    revision:order.revision,poNumber:order.number,eventName:order.eventName,venue:order.venue,eventNumber:savedPlan.eventNumber});
  }
  if(p.endsWith("/docx")){
   assert.equal(data.source,"Unit");assert.equal(data.eventNumber,"EVT-24");assert.equal(data.vendorId,"");
   assert.equal(data.deliveryTime,savedPlan.deliveryTime);assert.equal(data.deliveryAddress,"");assert.equal(data.deliveryContact,"");
   const {createSupplierDocx}=await import("../supplier-docx.mjs");
   const bytes=createSupplierDocx({order:{po_number:order.number,event_name:order.eventName,venue:order.venue},
    snapshot:warehouse,source:"Unit",delivery:{...data,halls},companyLogo});
   res.setHeader("Content-Type","application/vnd.openxmlformats-officedocument.wordprocessingml.document");
   res.setHeader("Content-Disposition",'attachment; filename="warehouse.docx"');return res.end(bytes);
  }
  // Synthetic read-only Menu Studio admin fixtures.
  if(req.method==="GET" && p==="/api/menu/admin/dishes")
   return json({ok:true,dishes:[],limit:100,offset:0});

  if(req.method==="GET" && p==="/api/menu/admin/settings"){
   const section={key:"choices",label:"Menu choices & defaults",permission:"menuTemplates",canEdit:true};
   if(url.searchParams.get("key")==="choices")
    return json({ok:true,key:"choices",label:section.label,value:null,revision:0,updatedAt:null});
   return json({ok:true,sections:[section]});
  }

  if(req.method==="GET" && p==="/api/menu/admin/overview")
   return json({ok:true,counts:{dishes:0,settings:0,events:0,pendingMenus:0},migrated:false,writesEnabled:true});

  if(p==="/api/menu/food-catalog")return json({ok:true,items:[],total:0,dishAccess:{canEdit:false,canDelete:false}});
  if(p==="/api/menu/food-collections")return json({ok:true,menus:[]});
  if(p==="/api/catalog/recipes")return json({items:Array.from({length:10},(_,i)=>({name:i?"Sample Recipe "+i:"Virgin Mojito",category:i===9?"Seasonal":i===8?"Indian Drink":i===7?"Vodka":"Mocktails",ingredients:[],glassware:[{name:"Highball glass",qty:1}],garnish:[{name:"Lime wedge",qty:1}],...(i===0&&photoSave?.data?{photo:{path:photoSave.data}}:{})}))});
  if(p==="/api/auth/logout")return json({ok:true});
  if(p!=="/" && (!/^[a-zA-Z0-9_-]+[.](mjs|css|html)$/.test(p.slice(1)) || !fs.existsSync(path.join(root,p)))){res.statusCode=404;return res.end();}
  const f=p==="/"?"/index.html":p;
  res.setHeader("Content-Type",f.endsWith("html")?"text/html":f.endsWith("css")?"text/css":"text/javascript");
  res.setHeader("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:");
  res.end(fs.readFileSync(path.join(root,f)));
 }catch(e){res.statusCode=500;res.end(String(e));}
});
function snapshot(data){
 const make=(id,ingredient,quantity,category,source,components,unit="Case")=>({
  id,ingredient,quantity,computed:quantity,category,source,unit,components,
  editable:Object.fromEntries(Object.keys(components).map(k=>[k,true])),net:0
 });
 const {Breakfast:b,Lunch:l,Dinner:d}=Object.fromEntries(allMeals.map(meal=>[meal,data.mealPackages?.[meal]==="None"?0:data.guests[meal]])),rows=[];
 const water=data.mealColumnOverrides?.["54"]?.Breakfast??b;
 if(b||l||d)rows.push(make("54","Still Water",data.quantityOverrides?.["54"]??Math.ceil((water+l+d)/50),"Water","Supplier",{Breakfast:water,Lunch:l,Dinner:d}));
 if(data.drinks.length){
  const split=(data.halls.Reception||data.halls.Default||"")!==(data.halls.Dinner||data.halls.Default||"");
  let Reception=0,Dinner=0;
  for(const drink of data.drinks){
   if(!split||drink.session==="Reception")Reception+=drink.servings;
   else if(drink.session==="Dinner")Dinner+=drink.servings;
   else{Reception+=Math.ceil(drink.servings/2);Dinner+=Math.floor(drink.servings/2);}
  }
  rows.push({...make("72","Orange Juice",2,"Juices","Supplier",{RecDrinks:2}),
   sessionQuantities:{Reception,Dinner},sessionEditable:{Reception:Reception>0,Dinner:Dinner>0}});
 }
 if(data.alcoholPackage&&data.alcohol.some(x=>x.id==="705"))rows.push(make("705","Example Vodka",8,"Spirits","Majestics",{Alcohol:8},"Bottle"));
 if(data.alcoholPackage&&data.alcohol.some(x=>x.id==="501")){
  const receptionHall=data.halls.Reception||data.halls.Default||"",dinnerHall=data.halls.Dinner||data.halls.Default||"";
  const splitHalls=receptionHall!==dinnerHall,total=splitHalls?4:3;
  rows.push({...make("501","Corona · 24 bottles per case",total,"Beer","Supplier",{Alcohol:3}),
   sessionQuantities:{Reception:1.5,Dinner:1.5},sessionEditable:{Reception:true,Dinner:true},
   beerService:{splitHalls,receptionHall,dinnerHall},hallRounding:splitHalls?{allocations:[{hall:receptionHall,quantity:2},{hall:dinnerHall,quantity:2}],total,pooled:3,difference:1}:null});
 }
 if(data.alcoholPackage&&data.alcohol.some(x=>x.id==="300"))rows.push({...make("300","Prosecco 750 ml",24,"Sparkling Wine / Champagne","Majestics",{Alcohol:24},"Bottle"),
  sessionQuantities:{Reception:24,Dinner:0},sessionEditable:{Reception:true,Dinner:false}});
 const unresolvedGuides=[];
 if(data.alcoholPackage&&data.alcohol.some(x=>x.id==="999")){
  const qty=data.mealColumnOverrides?.["999"]?.Dinner;
  if(qty===undefined)unresolvedGuides.push("999");
  rows.push({...make("999","No Guide Gin",qty??0,"Spirits","Majestics",{Dinner:qty??0},"Bottle"),warning:qty===undefined?"No quantity guide. Enter a manual Dinner quantity.":undefined});
 }
 if(data.alcoholPackage&&data.alcohol.some(x=>x.id==="401"&&x.service))rows.push(make("401","Example Red Wine",9,"Wines","Supplier",{Dinner:9},"Bottle"));
 for(const item of data.manualItems)rows.push({...make(item.catalogId||"manual-"+item.key,item.name||options.catalog.find(x=>x.id===item.catalogId)?.name,Math.ceil(item.quantity),item.category||"Water",item.source||"Supplier",{},item.unit),
  priceMissing:true,manualQuantity:item.quantity});
 for(const row of rows){row.autoSource=row.source;row.source=data.sourceOverrides?.[row.id]||row.source;}
 return {breakdownRows:rows,totals:{net:0,vat:0,gross:0,unpriced:data.manualItems.length},issues:[],excludedAlcohol:[],unresolvedGuides,
  meta:{guestCount:data.guests,tableCount:Object.fromEntries(allMeals.map(m=>[m,data.tables[m]??Math.ceil(data.guests[m]/data.guestsPerTable)]))}};
}
async function verifyPlanningHandoff(page,base){
 page.on("pageerror",error=>console.error("Planning browser error:",error.message));
 await import("../public/planning-engine.mjs");
 const E=globalThis.WeeklyPlanning;
 const event={...E.blankEvent(plannedEventId,"period-test","2026-11-21"),no:"WP-21",title:"Planned reception",venueId:"test-venue",
  plannerId:"11",drinkSupplier:"Example Drinks Ltd",arrivalTime:"06:00",firstArrival:"00:20",hall:"Main Hall",calc:{lunchStart:"12:30",lunchEnd:"14:00"},
  sessions:[{name:"Breakfast",pax:75},{name:"Lunch",pax:90,hall:"Garden"},{name:"Reception",pax:110,hall:"Terrace"},{name:"Dinner",pax:130,hall:"Ballroom"}]};
 planningState={plans:[{id:"period-test",mode:"Mon–Sun",start:"2026-11-16",end:"2026-11-22"}],events:[event],
  venues:[{id:"test-venue",name:"Sample Hall",address:options.venues[0].address,hire:"",band:"",halls:[],facilities:{Ice:{status:"Provided"}}}],
  fields:["Ice","Linen"],people:[{id:"11",name:"Event Lead"}],staffRecords:[],teams:[],users:[],managers:[],suppliers:[],supplierProfiles:[],customItems:[],stock:{},venueProfiles:{}};
 // Exercise shortcuts on a separate page so the PO fixture keeps its initial state.
 const check=await page.context().newPage();
 try{
  await check.goto(base);
  await check.locator("#ops-search-open").click();
  await check.fill("#ops-search","Still Water");
  await check.locator(".ops-search-result").filter({hasText:"Still Water"}).first().click();
  const filter=check.locator('input[placeholder="Search product, category or location"]');
  await filter.waitFor();assert.equal(await filter.inputValue(),"Still Water");
  await check.locator("#ops-search-open").click();
  await check.fill("#ops-search","WP-21");
  await check.locator(".ops-search-result").filter({hasText:"WP-21"}).first().click();
  await check.locator("#shared-event-context").waitFor({state:"visible"});
  for(const width of [1280,390]){
   await check.setViewportSize({width,height:850});
   assert.match(await check.locator("#shared-event-title").innerText(),/Planned reception/);
   assert.match(await check.locator("#shared-event-facts").innerText(),/WP-21/);
   assert.ok(await check.locator("#shared-event-context").evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  }
  console.log("Event context and product search passed on desktop and mobile");
 }finally{await check.close();}
 let planningFailures=0;
 const transientPlanning=async route=>{
  if(route.request().method()==="GET"&&planningFailures<2){
   planningFailures++;return route.fulfill({status:503,contentType:"text/html",body:"Temporary upstream failure"});
  }
  await route.continue();
 };
 await page.route("**/api/planning",transientPlanning);
 const priorCreates=creates,priorUpdates=updates;
 await openSidebarTarget(page,'.ops-side-nav [data-ops-target="open-planning"]');
 await page.locator("#planning-workspace").waitFor({state:"visible"});
 await page.locator("#planning-workspace").locator("#screen").locator("button").first().waitFor({state:"attached",timeout:15000});
 assert.equal(planningFailures,2);
 await page.unroute("**/api/planning",transientPlanning);
 console.log("Planning recovered after two simulated 503 responses");
 assert.equal(await page.locator("#dashboard-home").isVisible(),false,"Planning never embeds the home dashboard");
 await openSidebarTarget(page,'.ops-side-nav [data-ops-target="open-dashboard"]');
 await page.locator("#dashboard-home").waitFor({state:"visible"});
 assert.equal(await page.locator("#planning-workspace").isVisible(),false,"Home hides the Planning workspace");
 const openPackages=async()=>{
  const returning=await page.locator("#po-workspace").isVisible();
  if(!await page.locator("#planning-workspace").isVisible()){
   if(returning)await page.locator("#close-po").click();
   else await page.goto(base+"/?workspace=planning");
  }
  // Return navigation refreshes Planning asynchronously before restoring its
  // event task drawer. Wait for that actual state rather than clicking behind it.
  const drawer=page.locator("#drawer[open]");
  if(returning)await drawer.waitFor({state:"visible"});
  if(await drawer.isVisible())await drawer.getByRole("button",{name:"Close",exact:true}).click();
  const view=page.locator("#planning-host #plan-mode");
  await view.waitFor({state:"attached"});
  if(await view.inputValue()==="five"){
   assert.equal(await page.locator("#planning-host .five-week-heading").count(),5,"Default Planning view displays five weeks");
   await page.locator('#planning-host [data-op="move-five-week"][data-id="-1"]').click();
   assert.equal(await page.locator("#planning-host .five-week-heading").count(),5,"Previous week retains five visible week groups");
   await selectPlanningWeek(page);
  }
  // The fixture date is intentionally historical; explicitly choose its saved period.
  await page.locator("#planning-host #active-plan").selectOption("period-test");
  await page.locator('#planning-host [data-op="assign-drinks-supplier"][data-id="'+plannedEventId+'"]').click();
  await page.locator("#drawer").getByRole("button",{name:"Review drinks packages",exact:true}).click();
 };
 const toBuilder=async()=>{
  const nextCalculation=page.waitForResponse(response=>response.url().endsWith("/api/po/calculate")&&response.request().postDataJSON()?.planningEventId===plannedEventId);
  await page.getByRole("button",{name:"Save packages & open Build PO",exact:true}).click();
  await nextCalculation;
  assert.equal(await page.locator("#po-delivery-date").inputValue(),"2026-11-20");
  assert.equal(await page.locator("#po-delivery-hour").inputValue(),"23");
  assert.equal(await page.locator("#po-delivery-minute").inputValue(),"50","Exact 30-minute lead is retained on the previous date");
  await page.locator("#po-ribbon").waitFor({state:"visible"});
  assert.equal(new URL(page.url()).searchParams.has("planningEvent"),false,"Planning opens the PO in-place without a route change");
  assert.equal(await page.locator("#planning-workspace").isVisible(),false,"PO workspace replaces Planning in the same shell");
 };
 await openPackages();
 // The current authorised route opens the named package workspace, not the
 // historical Breakfast + Lunch service-mode drawer. Verify its draft and
 // approval requests independently; this fixture does not simulate PO mapping.
 const packagePanel=page.locator("#drinks-package-panel");
 await packagePanel.getByRole("heading",{name:"Select drinks packages",exact:true}).waitFor();
 // The dropdown is nested in a label with option text; identify its unique meal row instead.
 for(const session of ["Breakfast","Lunch"]){
  const mealRow=packagePanel.locator(".dp-meal-row").filter({has:page.locator("strong").filter({hasText:new RegExp("^"+session+"$")})});
  await mealRow.waitFor({state:"visible"});
  assert.equal(await mealRow.count(),1,"Exactly one soft package row for "+session);
  const packageSelect=mealRow.getByRole("combobox");
  await packageSelect.selectOption("soft-fixture");
  assert.equal(await packageSelect.inputValue(),"soft-fixture",session+" soft package selected");
 }
 await packagePanel.getByRole("button",{name:/^Gold/}).click();
 const juiceGroup=packagePanel.locator(".dp-group").filter({has:page.locator(".dp-group-name").filter({hasText:/^Fruit juice choices$/})});
 await juiceGroup.locator("summary").click();
 // An unspecified juice limit now defaults to an optional maximum of two.
 // The fixture deliberately has three defaults to exercise review of legacy choices.
 assert.equal(await juiceGroup.locator(".dp-count").innerText(),"2 / 2 selected (optional)");
 assert.equal(await juiceGroup.getByRole("combobox").count(),2,"No third juice slot");
 assert.equal(await juiceGroup.getByRole("button",{name:"Remove Lychee from Fruit juice choices",exact:true}).count(),0);
 await juiceGroup.getByText(/Previous selection exceeds the current limit/).waitFor();
 await juiceGroup.getByRole("button",{name:"Remove Apple from Fruit juice choices",exact:true}).click();
 assert.equal(await juiceGroup.locator(".dp-count").innerText(),"1 / 2 selected (optional)");
 const juiceSlot=juiceGroup.getByRole("combobox",{name:"Fruit juice choices choice 2",exact:true});
 assert.equal(await juiceSlot.inputValue(),"");
 assert.equal(await juiceSlot.locator('option[value="Orange"]').isDisabled(),true,"Duplicate choice is disabled");
 await juiceSlot.selectOption("Mango");
 assert.equal(await juiceGroup.locator(".dp-count").innerText(),"2 / 2 selected (optional)");
 assert.equal(await juiceGroup.getByRole("combobox").count(),2,"Replacement cannot create a third slot");
 const cocktailGroup=packagePanel.locator(".dp-group").filter({has:page.locator(".dp-group-name").filter({hasText:/^Cocktail choices$/})});
 await cocktailGroup.locator("summary").click();
 await cocktailGroup.getByRole("button",{name:"Remove Martini from Cocktail choices",exact:true}).click();
 assert.equal(await cocktailGroup.locator(".dp-count").innerText(),"1 / 2 selected");
 assert.equal(await cocktailGroup.getByRole("combobox").count(),2,"Required group keeps its empty slot");
 await cocktailGroup.getByRole("combobox",{name:"Cocktail choices choice 2",exact:true}).selectOption("Daiquiri");
 await packagePanel.getByRole("button",{name:"Save draft",exact:true}).click();
 await packagePanel.getByText("All sessions saved · awaiting approval",{exact:true}).waitFor();
 assert.equal(packageDraft.alcohol.packageId,"gold");
 assert.deepEqual(packageDraft.alcohol.selected.juice,["Orange","Mango"],"Replacement is saved within the juice limit; removed defaults do not return");
 assert.deepEqual(packageDraft.alcohol.selected.cocktail,["Mojito","Daiquiri"],"Limited group saves replacement without removed item");
 assert.deepEqual(packageDraft.soft.map(x=>x.session),["Breakfast","Lunch"]);
 assert.equal(packageApproval,null,"Draft save must not approve");
 page.once("dialog",d=>d.accept());
 await packagePanel.getByRole("button",{name:"Approved List",exact:true}).click();
 await packagePanel.getByText(/Approved\. Linked PO requires review/).waitFor();
 assert.equal(packageApproval.expectedRevision,1);
 assert.equal(creates,priorCreates,"Package approval does not send or create a PO automatically");
 // The existing handoff assertions below exercise legacy service-mode
 // compatibility using an explicit view-only Event Sheet permission fixture.
 // No production permission or application route is changed.
 legacyPackageFixture=true;
 await page.goto(base+"/?workspace=planning");
 // The PO queue and Weekly Planning are separate workspaces. Return to the
 // planning sheet explicitly before opening an event's task drawer.
 await openSidebarTarget(page,'.ops-side-nav [data-ops-target="open-planning"]');
 await page.locator("#planning-host table.weekly").waitFor({state:"visible"});
 // The compact grid hides its duplicate Event No column. Open the visible
 // event action in the Date / event cell; both actions open the same drawer.
 const eventTask=page.locator('#planning-host table.weekly tr[data-plan-row="period-test"] td:first-child [data-op="event"][data-id="'+plannedEventId+'"]');
 await eventTask.waitFor({state:"visible"});
 // Planning can replace its rows while the asynchronous workspace refresh settles.
 // Re-resolve the locator if Chromium returns an empty style from a detached row.
 // Never accept a nonempty incorrect border or status colour.
 let planningGridStyle;
 for(let attempt=0;attempt<20;attempt++){
  planningGridStyle=await eventTask.evaluate(el=>{
   const row=el.closest("tr"),cell=el.closest("td"),status=row?.querySelector(".po-status-cell")?.closest("td");
   if(!cell?.isConnected||!el.isConnected)return {border:"",color:"",status:null};
   const style=getComputedStyle(cell);
   return {border:style.borderLeftWidth,color:style.borderLeftColor,status:status?getComputedStyle(status).backgroundColor:null};
  });
  if(planningGridStyle.border&&planningGridStyle.color&&planningGridStyle.status)break;
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 assert.equal(planningGridStyle.border,"1px","Planning rows keep thin gridlines");
 assert.equal(planningGridStyle.color,"rgb(206, 186, 134)","Planning uses the current gold grid border");
 assert.ok(["rgb(255, 235, 186)","rgb(216, 234, 210)","rgb(222, 235, 248)","rgb(246, 221, 221)","rgb(236, 233, 224)"].includes(planningGridStyle.status),"PO status colours fill the whole cell");
 await eventTask.click();
 await page.getByRole("button",{name:"Staffing Planner",exact:true}).waitFor();
 await page.getByRole("button",{name:"Close",exact:true}).click();
 await openPackages();
 await page.getByLabel("Breakfast + Lunch drinks",{exact:true}).selectOption("Soft Drink Package");
 await page.getByLabel("Dinner drinks",{exact:true}).selectOption("Table Drink Package");
 await page.getByLabel("Reception alcohol",{exact:true}).check();
 await toBuilder();
 assert.equal(planningWrites,1);
 for(const [id,value] of Object.entries({"po-event-no":"WP-21","po-date":"2026-11-21","po-venue":"Sample Hall","po-contact-name":"Event Lead","po-contact-phone":"07700000011",
  "po-b":"75","po-l":"90","po-d":"130","po-hall-Lunch":"Garden","po-hall-Reception":"Terrace","po-alcohol-enabled":"yes","po-alcohol-guests":"110","po-soft-Breakfast":"yes","po-soft-Lunch":"yes","po-table-only-Dinner":"yes"}))
  assert.equal(await page.locator("#"+id).inputValue(),value,id);
 assert.doesNotMatch(await page.locator("#po-planning-context").innerText(),/Planning headcounts|Shared package selection|CCLG to order|Back to this planning period/);
 assert.match(await page.locator("#po-package-session-summary").textContent(),/Reception · 110 guests/);
 assert.deepEqual(plannedCalculation.mealPackages,{Breakfast:"Full",Lunch:"Full",Dinner:"TableOnly"});
 assert.equal(plannedCalculation.planningInputStamp,"current-test-stamp");

 planningState.events[0].po={...plannedOrder,status:"Needs review",lines:[]};
 planningState.events[0].sessions[1].pax=95;
 await openPackages();
 await page.getByRole("button",{name:"Open saved PO as-is",exact:true}).click();
 await page.locator("#po-save-status").filter({hasText:"Review updated planning details before saving this PO."}).waitFor({state:"attached"});
 assert.equal(await page.locator("#po-l").inputValue(),"95","Stale draft is refreshed for review");

 await openPackages();
 await page.getByLabel("Dinner drinks",{exact:true}).selectOption("Soft Drink Package");
 await toBuilder();
 assert.equal(planningWrites,2);
 assert.equal(await page.locator("#po-l").inputValue(),"95");
 assert.equal(await page.locator("#po-soft-Dinner").inputValue(),"yes");
 assert.equal(await page.locator("#po-delivery-address").inputValue(),"Saved manual entrance");
 assert.equal(plannedCalculation.quantityOverrides["54"],22);
 await openPackages();
 await page.getByRole("button",{name:"Save packages only",exact:true}).click();
 await page.locator("#notice:visible, .raga-save-notice:visible").filter({hasText:/^\u2713 Saved$/}).first().waitFor();
 assert.equal(planningWrites,3);
 assert.equal(await page.locator("#planning-workspace").isVisible(),true,"Save packages only returns to Planning without navigation");
 assert.equal(creates,priorCreates);
 assert.equal(updates,priorUpdates);

 const {zipStore,xmlEscape}=await import("../docx-zip.mjs");
 const wordRows=[
  [["VENUE DETAILS","Sample Hall","Sample address"]],
  [["DATE OF EVENT: 21ST NOVEMBER 2026"]],
  [["HEADS:","DINNER: 630-700"]],
  [["TIME"],["ACTIVITY"],["OWNERSHIP"]],
  [["10:30 PM"],["MAIN COURSE FOLLOWED BY DESSERT"],["Staff"]],
  [["01:00 AM"],["CARRIAGES"]],
  [["BAR"],["DRINKS RECEPTION TIME 06:00 PM","440 NUMBER OF HEADS"]]
 ];
 const wordTable=wordRows.map(row=>"<w:tr>"+row.map(cell=>"<w:tc>"+cell.map(line=>
  "<w:p><w:r><w:t>"+xmlEscape(line)+"</w:t></w:r></w:p>").join("")+"</w:tc>").join("")+"</w:tr>").join("");
 const documentXml='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:tbl>'+wordTable+'</w:tbl></w:body></w:document>';
 await page.locator("#screen .rp-more > summary").click();
 await page.locator('#screen [data-op="event-sheet"]').click();
 await page.locator("#event-sheet-file").setInputFiles({name:"event-sheet.docx",
  mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  buffer:Buffer.from(zipStore({"word/document.xml":documentXml}))});
 const wordReview=page.locator("#event-sheet-review");
 const dinnerField=wordReview.getByLabel("Dinner guests (confirm exact count from 630–700)",{exact:true});
 assert.equal(await dinnerField.inputValue(),"");
 assert.equal(await wordReview.getByLabel("Apply Dinner guests (confirm exact count from 630–700)",{exact:true}).isChecked(),false);
 assert.equal(await wordReview.getByLabel("Reception guests",{exact:true}).inputValue(),"440");
 assert.equal(await wordReview.getByLabel("Final carriages",{exact:true}).inputValue(),"01:00");
 assert.equal(planningWrites,3,"Reviewing the Word sheet does not change saved events");

 legacyPackageFixture=false;
 await page.goto(base+"/?workspace=admin&section=staffing");
 await page.locator('#ops-workspace-tabs select[aria-label="Staff profiles"]').selectOption("open-staff-profiles");
 const directory=page.locator("#staff-profiles-workspace.staff-directory-inline");
 await directory.waitFor({state:"visible"});
 await page.locator("#ops-topbar").getByRole("heading",{name:"Resource",exact:true}).waitFor();
 assert.equal(await directory.locator(".ops-work-actions>h2").isVisible(),false,"Staff directory uses the single shared module title");
 await directory.getByLabel("New profile type",{exact:true}).selectOption("agency");
 await directory.getByRole("button",{name:"Add selected profile type",exact:true}).click();
 const row=directory.locator("[data-staff-editing]");
 await row.getByLabel("Name",{exact:true}).fill("Example Agency");
 await row.getByLabel("Agency email group",{exact:true}).fill("bookings@example.test");
 await row.getByLabel("Bar staff",{exact:true}).check();
 await row.getByLabel("Kitchen Porter",{exact:true}).check();
 await row.getByLabel("Chef",{exact:true}).check();
 await row.getByLabel("Hourly £",{exact:true}).fill("15.50");
 await row.getByLabel("Porter single £",{exact:true}).fill("80");
 await row.getByLabel("Porter double £",{exact:true}).fill("150");
 assert.equal(await row.getByLabel("Bartender",{exact:true}).count(),0);
 const profileSaved=page.waitForResponse(response=>response.url().endsWith("/api/planning/staff-profiles")&&response.request().method()==="POST");
 await row.getByRole("button",{name:"Save & Sync",exact:true}).click();
 assert.equal((await profileSaved).ok(),true);
 await directory.getByText("Staff profile saved.",{exact:true}).waitFor();
 const agencyRecord=directory.locator("tr").filter({has:page.getByRole("cell",{name:"Example Agency",exact:true})});
 assert.match(await agencyRecord.innerText(),/Example Agency.*Bar staff/s);
 assert.equal(planningState.teams.length,1);
 assert.equal(planningState.teams[0].mailGroup,"bookings@example.test");
 assert.equal(planningState.teams[0].hourlyRate,15.5);
 assert.equal(planningState.teams[0].porterSingleShiftRate,80);
 assert.equal(planningState.teams[0].porterDoubleShiftRate,150);
 assert.ok(["Bar staff","Kitchen Porter","Chef"].every(role=>planningState.teams[0].roles.includes(role)));
 assert.equal(planningWrites,4,"The profile is saved through the shared revisioned directory");
 assert.equal(await page.getByRole("button",{name:"Teams",exact:true}).count(),0);
 // Travel controls apply to venues outside the local transport area.
 planningState.venues[0].transportArea="outside";
 await page.goto(base+"/planning.html");
 const agency=page.locator("#planning-host #drawer");
 await page.locator("#screen table.weekly thead th").filter({hasText:"Bar Staff"}).waitFor();
 await page.getByRole("button",{name:"2 suggested",exact:true}).waitFor();
 await page.getByRole("button",{name:"Edit floor",exact:true}).click();
 assert.match(await page.locator("#drawer-title").innerText(),/Staffing Planner/);
 const barHint=agency.locator('[data-staff-suggestion="bar"]');
 await barHint.waitFor({state:"visible"});
 assert.equal(await agency.getByRole("heading",{name:"Managers",exact:true}).count(),1);
 assert.equal(await agency.locator("[data-coverage]").count(),1);
 assert.equal(await agency.locator("[data-staff-metrics] b").count(),4);
 assert.deepEqual(await agency.locator("table[data-combined] thead th").allTextContents().then(a=>a.slice(4,8)),["Break Hrs","Paid / person","Paid Total Hrs","Timeline"]);
 const mileagePanel=agency.locator("[data-mileage]");
 await mileagePanel.locator("summary").first().click();
 await mileagePanel.getByText("+ Journey",{exact:true}).click();
 for(const name of ["Mileage rate","Free miles","Minimum travel"])assert.equal(await mileagePanel.getByLabel(name,{exact:true}).isEditable(),false);
 assert.equal(await mileagePanel.getByRole("button",{name:"Save rate"}).count(),0);
 await mileagePanel.getByRole("button",{name:"Remove",exact:true}).click();
 await mileagePanel.locator("summary").first().click();
 assert.equal(await barHint.innerText(),"2");
 assert.equal(await barHint.evaluate(n=>getComputedStyle(n).fontStyle),"italic");
 assert.equal(await barHint.evaluate(n=>getComputedStyle(n.closest("td")).backgroundColor),"rgb(244, 243, 241)");
 assert.equal(await barHint.evaluate(n=>getComputedStyle(n.closest("td")).color),"rgb(153, 80, 82)");
 const barRow=agency.locator("[data-staff-primary]").filter({has:page.getByLabel("Bar Staff required",{exact:true})});
 const barCount=agency.getByLabel("Bar Staff required",{exact:true});
 const barShiftCount=barRow.getByLabel("Bar Staff shift staff",{exact:true});
 const targetToggle=barRow.locator("summary").filter({hasText:"Target"});
 await targetToggle.waitFor({state:"visible"});
 assert.equal(await barCount.isVisible(),false);
 assert.equal(await barRow.locator('input[name="allocationCount"]:visible').count(),1);
 await targetToggle.click();
 await barCount.waitFor({state:"visible"});
 assert.equal(await barCount.inputValue(),"","Advisory demand must not become a confirmed requirement");
 assert.equal(await barShiftCount.inputValue(),"2","Calculated count is visible in the editable primary shift");
 assert.equal(await barHint.evaluate(n=>n.closest("td").cellIndex===n.closest("tr").previousElementSibling.querySelector('input[name="allocationCount"]').closest("td").cellIndex),true,"Calculated row aligns under editable Staff quantity");
 assert.equal(await barHint.evaluate(n=>n.closest("tr").querySelectorAll("input,select").length),0,"Calculated rows are read-only");
 assert.equal(await barCount.evaluate(n=>n.closest("td").querySelector('input[name="allocationCount"]')!==null),true,"Target stays in the same Staff cell");
 assert.equal(await barRow.getAttribute("data-staff-state"),"pending");
 assert.equal(await barRow.locator('input[name="allocationDraft"]').inputValue(),"pending");
 assert.equal(await agency.locator(".staff-live-table").count(),1,"Only one staffing table");
 assert.equal(await agency.locator("#staff-settings,#staff-timing-preview,.staff-workbench-links").count(),0,"No duplicated calculation panels");
 assert.equal(await agency.getByRole("button",{name:"Use and confirm Bar Staff count",exact:true}).count(),0);
 const fieldStyle=await barShiftCount.evaluate(el=>({border:getComputedStyle(el).borderTopWidth,height:getComputedStyle(el).height}));
 assert.deepEqual(fieldStyle,{border:"0px",height:"22px"},"Compact borderless staffing input");
 await barCount.fill("1");
 assert.equal(await barHint.innerText(),"2","Target does not overwrite the calculated quantity");
 assert.match(await barHint.getAttribute("title"),/Target below calculation/);
 await barCount.fill("5");
 assert.match(await agency.locator("[data-day-plan]").innerText(),/Bar Staff target 5 exceeds calculated 2/);
 await targetToggle.click();
 assert.equal((await targetToggle.innerText()).trim(),"Target 5");
 await targetToggle.click();
 assert.equal(await barShiftCount.inputValue(),"5","Pending shift follows manually entered demand");
 await agency.getByLabel("Bar Staff agency",{exact:true}).selectOption({label:"Example Agency"});
 assert.equal(await agency.locator("[data-staff-tab]").count(),0,"No separate staffing tabs");
 await agency.getByRole("button",{name:"+ Add bar shift",exact:true}).click();
 assert.equal(await barRow.getAttribute("data-staff-state"),"active","Accepted suggestion changes row state");
 assert.equal(await agency.getByLabel("Bar Staff opening",{exact:true}).inputValue(),"11:00","Lunch package starts bar preparation 90 minutes before lunch");
 await agency.getByLabel("Bar Staff opening",{exact:true}).selectOption("20:00");
 await agency.getByLabel("Bar Staff closing",{exact:true}).selectOption("00:00");
 assert.match(await agency.locator("[data-day-plan]").innerText(),/Bar lunch · 2 short at 11:00/,"Manual time edits refresh bar coverage immediately");
 await agency.getByLabel("Bar Staff agency",{exact:true}).selectOption({label:"Example Agency"});
 assert.equal(await agency.locator(".staff-live-table-wrap").first().locator(".staff-live-table").count(),1,"All staffing allocation rows use one table");
 assert.equal(await agency.locator(".staff-live-table th").filter({hasText:"Suggested B / L / D"}).count(),0);
 assert.equal(await agency.locator(".staff-live-table").first().getByRole("columnheader",{name:"Staff",exact:true}).count(),1);
 assert.equal(await agency.locator('select[name="allocationRole"]').count(),0,"First shift activates the existing primary allocation");
 assert.equal(await agency.getByLabel("Bar Staff agency",{exact:true}).count(),1);
 assert.equal(await agency.getByLabel("Bartender required",{exact:true}).count(),0);
 assert.equal(await agency.locator(".staff-group-heading").count(),3);
 assert.equal(await agency.getByRole("button",{name:"+ Add Chef",exact:true}).count(),1,"Admin can open canonical Kitchen Staffing from the compact assignment panel");
 assert.equal(await agency.getByRole("button",{name:"+ Add Kitchen Porter",exact:true}).count(),0,"Porter assignments belong to Kitchen Staffing");
 assert.match(await agency.innerText(),/Chef and Kitchen Porter allocations are maintained separately in Kitchen Staffing/);
 await agency.getByRole("button",{name:"Save staffing",exact:true}).click();
 await page.locator("#notice:visible, .raga-save-notice:visible").filter({hasText:/^\u2713 Saved$/}).first().waitFor();
 assert.equal(planningState.events[0].staffing.counts["Bar staff"],5,"Bar staff entered manually");
 assert.equal(planningState.events[0].staffing.counts.Bartender,undefined);
 assert.equal(planningState.events[0].staffing.roleAgencies["Bar staff"],planningState.teams[0].id);
 assert.equal((planningState.events[0].staffing.chefAssignments||[]).length,0);
 assert.equal((planningState.events[0].specialShifts||[]).filter(x=>x.role==="Kitchen Porter").length,0);
 assert.equal(planningState.events[0].staffing.status,"To plan");
 assert.equal(planningState.events[0].staffing.countReview.bar.source,"manual");
 assert.equal(planningState.events[0].barShifts[0].end,"00:00");
 assert.equal(planningState.events[0].barShifts[0].count,5);
 assert.equal(await page.locator('[data-op="bar-staffing"]').innerText(),"5","Canonical Bar staff count");
 await page.evaluate(()=>{window.print=()=>{
  const area=document.querySelector("#planning-host").shadowRoot.getElementById("print-area");
  window.planningSheetPrinted=document.body.classList.contains("printing-planning")&&area.textContent.includes("Planning Sheet")&&!!area.querySelector("table.weekly");
 };});
 await page.locator("#screen .rp-more > summary").click();
 await page.getByRole("button",{name:"Print planning sheet",exact:true}).click();
 assert.equal(await page.evaluate(()=>window.planningSheetPrinted),true);
 await page.getByRole("button",{name:"View report",exact:true}).click();
 await page.locator("#screen").getByRole("heading",{name:"Reports",exact:true}).waitFor();
 await page.locator("#ops-topbar").getByRole("heading",{name:"Reports",exact:true}).waitFor();
 const reportPicker=page.locator('.raga-report-catalogue [data-op="report-view"]');
 const openReport=async(id)=>{
  const back=page.locator('[data-op="report-catalogue"]');
  if(await back.isVisible())await back.click();
  await page.locator('[data-op="report-view"][data-id="'+id+'"]').click();
 };
 assert.deepEqual(await reportPicker.evaluateAll(nodes=>nodes.map(n=>n.dataset.id)),
  ["packages","suppliers","planners","venues","event-types","staffing","managers","agency-labour","event-list"],"Only dedicated report views, no duplicate Planning Sheet report");
 await openReport("event-list");
 assert.match(await page.locator("#screen .planning-report").innerText(),/WP-21/);
 await openReport("staffing");
 await page.locator("#screen").getByRole("heading",{name:/Example Agency/}).waitFor();
 assert.match(await page.locator("#screen .planning-report").innerText(),/WP-21/);
 await page.evaluate(()=>{window.print=()=>{window.planningPrinted=document.body.classList.contains("printing-planning")&&document.querySelector("#planning-host").shadowRoot.getElementById("print-area").textContent.includes("Ragasaan · Reports");};});
 await page.locator('[data-op="report-print"][data-id="staffing"]').click();
 assert.equal(await page.evaluate(()=>window.planningPrinted),true);
 await page.getByLabel("Report period",{exact:true}).selectOption("month");
 await page.getByLabel("Month",{exact:true}).fill("2026-11");
 await openReport("packages");
 const report=page.locator("#screen");
 await report.getByRole("heading",{name:/Soft Drink Package/}).waitFor();
 await report.getByRole("heading",{name:/Alcohol Package/}).waitFor();
 assert.match(await report.innerText(),/1 unique event/);
 await openReport("suppliers");
 await page.getByLabel("Supplier service",{exact:true}).selectOption("Drinks");
 await report.getByRole("heading",{name:/Example Drinks Ltd/}).waitFor();
 assert.match(await report.innerText(),/WP-21/);
 await page.getByLabel("Report period",{exact:true}).selectOption("year");
 await page.getByLabel("Year",{exact:true}).fill("2026");
 await openReport("planners");
 await report.getByRole("heading",{name:/Event Lead/}).waitFor();
 assert.equal(await report.getByRole("button",{name:/WP-21/}).count(),1);
 await page.getByLabel("Show group",{exact:true}).selectOption("id:11");
 await page.locator('[data-op="report-print"][data-id="planners"]').click();
 const print=await page.evaluate(()=>document.querySelector("#planning-host").shadowRoot.getElementById("print-area").textContent);
 assert.match(print,/Events by Co-Ordinator.*Event Lead.*WP-21/s);
 await page.getByLabel("Report period",{exact:true}).selectOption("week");
 await page.locator('[data-op="report-catalogue"]').click();
 await page.getByRole("button",{name:"Back to Planning Sheet",exact:true}).click();
 await openPurchaseTab(page,"open-cclg");
 // Unified purchase navigation opens the PO queue. Explicitly start a standalone CCLG order.
 await expandStandalonePO(page);
 const standaloneCCLG=page.locator('#planning-host .standalone-po-menu [data-op="new-cclg"][data-id="CCLG"]');
 await standaloneCCLG.waitFor({state:"visible"});
 await standaloneCCLG.click();
 await agency.getByRole("heading",{name:"New CCLG PO",exact:true}).waitFor();
 await agency.getByLabel("Event name",{exact:true}).fill("Standalone browser order");
 await agency.getByLabel("Other venue",{exact:true}).fill("Example Hall");
 await agency.getByLabel("Event date",{exact:true}).fill("2026-11-28");
 await agency.getByLabel("Dinner guests",{exact:true}).fill("80");
 await agency.getByRole("button",{name:"Continue to calculation",exact:true}).click();
 await agency.getByText("Standalone order",{exact:true}).waitFor();
 const standaloneVenue=agency.locator('.cclg-event h3[title="Standalone browser order"]');
 await standaloneVenue.waitFor();
 assert.equal(await standaloneVenue.innerText(),"Example Hall");
 await agency.locator('.meal-track [data-meal="0"]').click();
 await agency.getByRole("heading",{name:/Dinner · 80 guests/}).waitFor();
 assert.ok(await agency.locator(".cclg-category").count()>0,"CCLG quantities are grouped by category");
 await agency.getByRole("button",{name:/Why this quantity for/}).first().click();
 await agency.getByRole("heading",{name:/Why this quantity/}).waitFor();
 await agency.getByRole("button",{name:/Why this quantity for/}).first().click();
 await agency.locator(".drawer-header").getByRole("button",{name:"Close",exact:true}).click();
 // The unified purchase queue returns to Planning through the main navigation.
 await openSidebarTarget(page,'.ops-side-nav [data-ops-target="open-planning"]');
 await page.locator("#planning-host table.weekly").waitFor({state:"visible"});
 await selectPlanningWeek(page);
 await page.locator("#planning-host #active-plan").selectOption("period-test");
 await page.locator("#screen .rp-more > summary").click();
 await page.getByRole("button",{name:"Email staffing plan",exact:true}).click();
 await agency.getByText("Review staffing emails",{exact:true}).waitFor();
 await agency.getByText("bookings@example.test",{exact:false}).first().waitFor();
 assert.match(await agency.innerText(),/Reply to eventsteam4@ragasaan\.com/);
 assert.match(await agency.innerText(),/CC staffing@ragasaan\.com/);
 assert.equal(await agency.getByRole("button",{name:"Send this email",exact:true}).isDisabled(),true);
 await agency.getByRole("button",{name:"Close",exact:true}).click();

 await page.getByRole("button",{name:"Staffing Details",exact:true}).click();
 await page.locator('[data-op="staff-calc"]').first().click();
 assert.equal(await agency.locator("[data-staff-tab]").count(),0);
 const shiftCount=await agency.locator("[data-live-shift]").count();
 await agency.getByRole("button",{name:"+ Add shift",exact:true}).click();
 assert.equal(await agency.locator("[data-live-shift]").count(),shiftCount,"First Add shift activates the primary row");
 // Playwright has-locators are relative to each candidate row, not the drawer.
 const floorRow=agency.locator("[data-staff-primary]").filter({has:page.locator('select[name="allocationStart"][aria-label="Floor Staff opening"]')});
 await floorRow.waitFor({state:"visible"});
 assert.equal(await floorRow.count(),1,"Exactly one primary Floor Staff row");
 assert.equal(await floorRow.locator('input[name="allocationRole"]').inputValue(),"Floor waiter");
 await floorRow.getByLabel("Floor Staff shift staff",{exact:true}).fill("4");
 await floorRow.getByLabel("Floor Staff opening",{exact:true}).selectOption("20:00");
 await floorRow.getByLabel("Floor Staff closing",{exact:true}).selectOption("02:00");
 assert.equal(await agency.getByLabel("Break start",{exact:true}).count(),0);
 assert.equal(await agency.getByLabel("Break end",{exact:true}).count(),0);
 assert.deepEqual(await floorRow.getByLabel("Floor Staff break minutes",{exact:true}).locator("option:not([hidden])").allTextContents(),["No break","0.5","1","1.5","2","2.5","3"]);
 await floorRow.getByLabel("Floor Staff break minutes",{exact:true}).selectOption("30");
 assert.equal(await floorRow.getByLabel("Floor Staff break minutes",{exact:true}).inputValue(),"30");
 assert.match(await agency.locator("#staff-live-totals").innerText(),/^22 \/ /);
 await agency.getByRole("button",{name:"Calculate and save",exact:true}).click();
 await agency.getByText("Calculation saved.",{exact:true}).waitFor();
 assert.deepEqual(planningState.events[0].waiterShifts[0],{role:"Floor waiter",label:"Floor Staff shift",agencyId:"",count:4,start:"20:00",end:"02:00",description:"",breakMinutes:30});
 assert.match(await agency.locator("#staff-calc-result").innerText(),/Calculation saved/);
 await agency.getByRole("button",{name:"Close",exact:true}).click();
 await page.reload();
 await page.getByRole("button",{name:"Staffing Details",exact:true}).click();
 const staffSummary=await page.locator(".staff-calc-cell .staff-shifts").innerText();
 assert.match(staffSummary,/Shift 1 · 4 staff\s+20:00–02:00 \(30 min break\)/);
 assert.equal(await page.locator('[data-op="staff-calc"].quiet').innerText(),"22 hrs");

 await page.goto(base+"/?workspace=planning&section=venues");
 const venuePanel=page.locator("#venue-profiles-workspace");
 const venueRow=venuePanel.locator("tbody tr").filter({hasText:"Sample Hall"});
 await venueRow.waitFor();
 assert.equal(await venueRow.locator('td:first-child .venue-address').innerText(),options.venues[0].address);
 await venuePanel.getByLabel("Show addresses",{exact:true}).uncheck();
 assert.equal(await venueRow.locator(".venue-address").isVisible(),false);
 await venuePanel.getByLabel("Show addresses",{exact:true}).check();
 const venueViewport=page.viewportSize();await page.setViewportSize({width:390,height:844});
 const scrollGrid=venuePanel.locator(".venue-inline-grid");
 const sticky=await scrollGrid.evaluate(async grid=>{const first=grid.querySelector("tbody tr:first-child td:first-child"),head=grid.querySelector("thead th:first-child");const body=grid.querySelector("tbody");for(let k=0;k<40;k++)body.append(body.rows[0].cloneNode(true));const a=first.getBoundingClientRect().left,b=head.getBoundingClientRect().top;grid.scrollTo({left:100,top:100,behavior:"instant"});await new Promise(resolve=>requestAnimationFrame(resolve));const result={width:grid.clientWidth,scrollWidth:grid.scrollWidth,height:grid.clientHeight,scrollHeight:grid.scrollHeight,overflow:getComputedStyle(grid).overflow,firstPosition:getComputedStyle(first).position,headPosition:getComputedStyle(head).position,x:grid.scrollLeft,y:grid.scrollTop,dx:Math.abs(first.getBoundingClientRect().left-a),dy:Math.abs(head.getBoundingClientRect().top-b)};while(body.rows.length>1)body.deleteRow(-1);grid.scrollTop=grid.scrollLeft=0;return result;});
 assert.ok(sticky.firstPosition==="sticky"&&sticky.headPosition==="sticky"&&sticky.x>0&&sticky.y>0&&sticky.dx<2&&sticky.dy<2,JSON.stringify(sticky));
 await page.setViewportSize(venueViewport);
 const iceBeforeDryHire=await venueRow.locator('[data-label="Ice"]').getAttribute("data-state");
 await venueRow.getByRole("button",{name:"Edit Sample Hall",exact:true}).click();
 const venueEditor=venuePanel.locator("tr[data-editing]");
 await venueEditor.getByLabel("Venue address",{exact:true}).fill("Updated Sample Road");
 await venueEditor.getByLabel("Hire type",{exact:true}).selectOption("Dry Hire");
 await venueEditor.getByRole("button",{name:"Save & Sync venue",exact:true}).click();
 await venuePanel.getByText(/Venue profile saved & synced/).waitFor();
 assert.equal(await venueRow.locator('[data-label="Ice"]').getAttribute("data-state"),iceBeforeDryHire,"Ice availability is independent of the Dry Hire CCLG rule");
 assert.equal(planningState.venues[0].hire,"Dry Hire");assert.equal(planningState.venues[0].address,"Updated Sample Road");
 await venuePanel.getByLabel("Hire type",{exact:true}).selectOption("Full Hire");
 await venuePanel.getByText("No venues match the filters.",{exact:true}).waitFor();
 await venuePanel.getByLabel("Hire type",{exact:true}).selectOption("Dry Hire");
 await venueRow.waitFor();
 await venuePanel.getByRole("button",{name:"Batch edit a column",exact:true}).click();
 const batchDialog=venuePanel.getByRole("region",{name:"Batch edit a venue column",exact:true});
 await batchDialog.getByLabel("Column",{exact:true}).selectOption("status|Ice");
 await batchDialog.getByLabel("New availability",{exact:true}).selectOption("Provided");
 await batchDialog.getByLabel("Select all visible venues",{exact:true}).check();
 await batchDialog.getByRole("button",{name:"Apply column changes",exact:true}).click();
 await page.getByText("Updated 1 venue profiles.",{exact:true}).waitFor();
 assert.equal(planningState.venues[0].facilities.Ice.status,"Provided");
 await venueRow.waitFor();
 assert.equal(await venueRow.locator('[data-label="Ice"]').getAttribute("data-state"),"Provided");

 // Both legacy links resolve to the same Venue module; the sidebar must still permit Settings.
 await openSidebarTarget(page,'.ops-side-nav [data-ops-target="open-admin-studio"]'); await page.getByRole("navigation",{name:"Settings groups"}).getByLabel("Settings section",{exact:true}).waitFor();
 await page.goto(base+"/?workspace=admin&section=venues"); await venueRow.waitFor();
 await openSidebarTarget(page,'.ops-side-nav [data-ops-target="open-admin-studio"]');  await page.getByRole("navigation",{name:"Settings groups"}).getByLabel("Settings section",{exact:true}).selectOption({label:"Appearance"});
 await page.goto(base+"/planning.html");
 const gridHeader=page.locator("#planning-host table.weekly thead th").first();
 await gridHeader.waitFor();
 await gridHeader.click({button:"right"});
 const layoutDialog=page.locator("dialog.rg-layout[open]");
 await layoutDialog.getByText("My table layout",{exact:true}).waitFor();
 const widthField=layoutDialog.locator('input[type="number"]').nth(1);
 await widthField.waitFor();
 const widthLabel=await widthField.getAttribute("aria-label");
 await widthField.fill("180");await widthField.press("Tab");
 await layoutDialog.getByRole("button",{name:"Save my layout",exact:true}).click();
 await layoutDialog.getByText("Saved to your account",{exact:true}).waitFor();
 assert.ok(tableLayouts.size>0,"Column preferences are saved to the account");
 await layoutDialog.getByRole("button",{name:"Close",exact:true}).click();
 await page.reload();
 await gridHeader.waitFor();
 await gridHeader.click({button:"right"});
 assert.equal(await layoutDialog.getByLabel(widthLabel,{exact:true}).inputValue(),"180","Saved width survives reload");
 await layoutDialog.getByRole("button",{name:"Defaults",exact:true}).click();
 await layoutDialog.getByRole("button",{name:"Save my layout",exact:true}).click();
 await layoutDialog.getByText("Saved to your account",{exact:true}).waitFor();
 await layoutDialog.getByRole("button",{name:"Close",exact:true}).click();

 const item={id:"stock-54-case-12",name:"Still Water",category:"Water",unit:"case",pack:12},mint={id:"stock-14-each-1",name:"Mint",category:"Garnishes",unit:"each",pack:1};
 planningState.events[0].po={...plannedOrder,status:"Draft",lines:[
  {productId:"54",item,warehouseItem:item,qty:2,toUnit:false,source:"Supplier",factor:12,directSource:"Supplier"},
  {productId:"14",item:mint,warehouseItem:mint,qty:3,toUnit:true,source:"Unit",factor:1}
 ]};
 await page.goto(base+"/planning.html?section=stock");
 await page.getByLabel("Still Water stock",{exact:true}).fill("1");
 await page.getByLabel("Still Water stock",{exact:true}).press("Tab");
 await page.locator("#notice:visible, .raga-save-notice:visible").filter({hasText:/^\u2713 Saved$/}).first().waitFor();
 await page.getByRole("button",{name:"Find warehouse matches",exact:true}).click();
 await agency.getByText("Best matches by category",{exact:true}).waitFor();
 await agency.getByRole("button",{name:"Review suggested allocation",exact:true}).first().click();
 assert.equal(await agency.getByLabel("Warehouse quantity for Still Water",{exact:true}).inputValue(),"1");
 await agency.getByLabel("Amendment reason (required for protected Drinks POs)",{exact:true}).fill("Reviewed warehouse stock allocation");
 await agency.getByLabel("Confirm revised PO; existing suppliers may receive amendment notifications",{exact:true}).check();
 await agency.getByRole("button",{name:"Save allocation to PO",exact:true}).click();
 await page.getByText("PO "+plannedOrder.number+" updated to revision 3.",{exact:true}).waitFor();
 assert.match(await page.locator("#screen").innerText(),/Supplier · 1 case.*Raga-Unit · 1 case/s);
 await page.evaluate(()=>{window.print=()=>{};});
 await page.getByRole("button",{name:"Print PO",exact:true}).click();
 const printed=await page.locator("#print-area").textContent();
 assert.match(printed,/Revision 3/);assert.match(printed,/Raga-Unit/);assert.match(printed,/Champers/);
 await page.getByRole("button",{name:"Print order-to-Unit shortages",exact:true}).click();
 await page.getByText("No Unit shortages for this period.",{exact:true}).waitFor();
}
async function expandStandalonePO(page){
 const menu=page.locator('#planning-host .standalone-po-menu');
 await menu.waitFor({state:"visible"});
 if(await menu.getAttribute("open")===null)await menu.locator("summary").click();
 assert.notEqual(await menu.getAttribute("open"),null,"Standalone PO dropdown expands");
}
async function selectPlanningWeek(page){
 await page.locator('#planning-host #plan-mode').selectOption("week");
}
async function openSidebarTarget(page,selector){
 const target=page.locator(selector);
 await target.evaluate(n=>{for(let p=n.parentElement;p;p=p.parentElement)if(p.tagName==="DETAILS")p.open=true;});
 await target.click();
}
async function selectWorkspaceTab(page,target){
 const picker=page.locator('#ops-workspace-tabs .raga-workspace-picker');
 if(await picker.count())await picker.selectOption(target);
 else await page.locator('[data-workspace-target="'+target+'"]').click();
}
async function selectEventSection(page,target){
 const group={details:"details",itinerary:"details",setup:"details",floor:"details",menu:"menu",drinks:"menu",personalisation:"menu",client:"menu",tasting:"menu","client-portal":"menu",finance:"finance"}[target]||"operations";
 const labels={details:"Details",menu:"Menu & Client",operations:"Operations",finance:"Finance"};
 const shared=page.locator("#shared-event-sections");
 const groups=await shared.isVisible()?shared:page.locator(".raga-event-groups");
 await groups.getByRole("button",{name:labels[group],exact:true}).click();
 // Deep links still use the existing section actions. Open the matching
 // disclosure after navigating to the main group.
 await page.locator('.ops-event-fixed-nav [data-ops-pro-tab="'+target+'"]').evaluate(n=>n.click());
 await page.locator("#ops-event-workspace").evaluate((root,target)=>{
  const section=root.querySelector('[data-doc-section="'+target+'"]');
  const disclosure=section?.querySelector(':scope > .raga-subsection');if(disclosure)disclosure.open=true;
 },target);
}
async function openPurchaseTab(page,target){
 await openSidebarTarget(page,'.ops-side-nav [data-ops-target="open-purchase-group"]');
 if(target==="po-history-open")await page.locator("#ops-workspace-tabs").getByRole("button",{name:"Saved POs"}).click();
 else await selectWorkspaceTab(page,target);
 if(target==="open-po"){
  // The current Drinks PO navigation opens the event/standalone queue, not a blank calculator.
  await expandStandalonePO(page);
  const standalone=page.locator('#planning-host .standalone-po-menu [data-op="new-standalone-drinks"]');
  await standalone.waitFor({state:"visible"});
  await standalone.click();
  await page.locator("#po-workspace").waitFor({state:"visible"});
 }
}
// Exercise the deployed shell interaction with actual pointer events and viewport
// dimensions. The surrounding HTTP fixture contains synthetic data only.
async function verifyWorkspaceShell(page,{admin=false}={}){
 const sidebar=page.locator("#ops-sidebar"),home=page.locator("#dashboard-home");
 const pressCollapsed=async(module)=>{
  const target=sidebar.locator('[data-ops-module="'+module+'"]');
  await target.evaluate(n=>{for(let p=n.parentElement;p;p=p.parentElement)if(p.tagName==="DETAILS")p.open=true;});
  await sidebar.hover();
  await target.click();
  assert.equal(await target.getAttribute("aria-current"),"page","Active module is identified");
 };
 await home.waitFor({state:"visible"});
 const initial=page.viewportSize();
 for(const width of admin?[1280]:[1100,1440]){
  await page.setViewportSize({width,height:900});
  await pressCollapsed("planning");
  await page.locator("#planning-workspace").waitFor({state:"visible"});
  await pressCollapsed("dashboard");
  await home.waitFor({state:"visible"});
 }
 for(const width of [320,390]){
  await page.setViewportSize({width,height:844});
  const mobile=page.locator("#ops-mobile-nav"),dialog=page.locator("#ops-more-dialog");
  await mobile.waitFor({state:"visible"});
  assert.equal(await sidebar.isVisible(),false,"Desktop navigation is hidden at phone width");
  const permissions=await page.evaluate(async()=>{
   const {navigationAreaFor,navigationAreas}=await import("/operations-dashboard.mjs");
   const allowed=[...document.querySelectorAll(".ops-side-nav [data-ops-module]")].filter(n=>!n.closest("[hidden]")).map(n=>n.dataset.opsModule);
   const areas=navigationAreas.map(([key])=>key).filter(key=>allowed.some(module=>navigationAreaFor(module)===key));
   const first=[...document.querySelectorAll("#ops-mobile-nav [data-mobile-module]")].map(n=>n.dataset.mobileModule);
   return {allowed,areas,first};
  });
  assert.equal(permissions.allowed.includes("admin"),admin,"Role-specific Master Settings visibility");
  assert.deepEqual(permissions.first,[...["home","events","operations"].filter(k=>permissions.areas.includes(k)),...(permissions.areas.length>1?["more"]:[])],"Mobile uses the same permitted areas");
  assert.ok(await mobile.evaluate(n=>n.scrollWidth<=n.clientWidth+1),"Mobile navigation fits its width");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+3),true,"Dashboard fits phone width "+width);
  const more=mobile.locator('[data-mobile-module="more"]');
  if(permissions.areas.length>1){
   await more.click();await dialog.waitFor({state:"visible"});
   assert.ok(await dialog.evaluate(n=>n.getBoundingClientRect().bottom<=innerHeight+1&&n.getBoundingClientRect().right<=innerWidth+1),"More sheet fits viewport");
   await dialog.getByRole("button",{name:"Events",exact:true}).click();
   await dialog.getByRole("button",{name:"← All areas",exact:true}).click();
   await page.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});
  }
  const search=page.locator("#ops-search-open"),searchDialog=page.locator("#ops-search-dialog");
  assert.ok(await search.isVisible(),"Search icon is visible on mobile");
  await search.click();await searchDialog.waitFor({state:"visible"});
  assert.equal(await page.locator("#ops-search").evaluate(n=>document.activeElement===n),true,"Search input receives focus");
  await page.keyboard.press("Escape");await searchDialog.waitFor({state:"hidden"});
 }
 await page.setViewportSize(initial);
 console.log("Workspace shell pointer, mobile and role navigation regression passed ("+(admin?"Admin":"Standard user")+")");
}
async function verify(){
 await new Promise(r=>server.listen(0,"127.0.0.1",r));
 const browser=await chromium.launch({headless:true,executablePath:process.env.PO_TEST_CHROMIUM||undefined,args:["--no-sandbox"]});
 try{
  if(process.env.PO_TEST_PLANNER_QA_ONLY==="1"){
   const context=await browser.newContext({viewport:{width:1600,height:900}}),base="http://127.0.0.1:"+server.address().port;
   try{await context.addCookies([{name:"test-admin",value:"1",url:base}]);await verifyLiveAcceptance(context,base);}finally{await context.close();}
   return;
  }
  const counterContext=await browser.newContext({viewport:{width:1600,height:900}});
  try{const base="http://127.0.0.1:"+server.address().port;await counterContext.addCookies([{name:"test-admin",value:"1",url:base}]);await verifyLiveAcceptance(counterContext,base,{counterOnly:true});}finally{await counterContext.close();}
  if(process.env.PO_TEST_EVENT_PREVIEW_ONLY==="1")return;
  const page=await browser.newPage({viewport:{width:1100,height:900}}),errors=[];page.setDefaultTimeout(8000);
  page.on("pageerror",e=>errors.push(String(e)));
  const $=s=>page.locator(s);
  const upToDate=()=>page.locator('#po-live-status[data-state="ready"]').waitFor({state:"attached"});
  await page.goto("http://127.0.0.1:"+server.address().port);
  try{await $("#dashboard-home").waitFor({state:"visible"});}
  catch(e){
   console.error("Dashboard initialization errors:",errors);
   console.error("Visible session view:",await page.evaluate(()=>({
    login:!document.getElementById("login")?.hidden,
    workspace:!document.getElementById("workspace")?.hidden,
    dashboard:!document.getElementById("dashboard-home")?.hidden,
    status:document.getElementById("status")?.textContent||""
   })));
   throw e;
  }
  assert.equal(await $(".topbar .logo").count(),0);
  assert.equal(await $("#dashboard-home").isVisible(),true,"Dashboard is the post-login home");
  assert.equal(await $("#planning-workspace").isVisible(),false,"Weekly Planning is a separate workspace");
  assert.equal(await $(".ops-side-nav").isVisible(),true,"Unified module navigation should be visible");
  await page.locator('[data-home-tool="account"]').click();
  await page.locator("#raga-account-dialog[open]").waitFor();
  assert.equal(await page.locator("#raga-account-dialog #raga-density").isVisible(),true);
  await page.locator("#raga-account-close").click();
  await page.locator(".raga-home-custom > summary").click();
  const activityPreference=page.locator("#home-card-preferences").getByLabel("Recent Activity");
  await activityPreference.uncheck();
  assert.equal(await page.locator('[data-home-card="activity"]').isVisible(),false);
  await activityPreference.check();
  assert.equal(await page.locator('[data-home-card="activity"]').isVisible(),true);
  await page.locator(".raga-home-custom > summary").click();
  await page.locator(".raga-hub-metrics > summary").click();
  assert.equal(await $("#ops-kpi-events").isVisible(),true,"Dashboard KPIs render from role-scoped data");
  assert.ok(await $("#ops-period").evaluate(node=>node.getBoundingClientRect().height)<=32,
   "Dashboard date-range dropdown must use compact desktop height");
  assert.ok(await $(".ops-side-nav [data-ops-target='open-planning']").evaluate(node=>node.getBoundingClientRect().height)<=38,
   "Sidebar buttons must be compact but legible");
  await page.setViewportSize({width:1100,height:900});
  await page.mouse.move(600,100);
  const moduleWidth=()=>$("#ops-sidebar").evaluate(n=>Math.round(n.getBoundingClientRect().width));
  const workspacePadding=()=>$("#workspace").evaluate(n=>parseFloat(getComputedStyle(n).paddingLeft));
  assert.ok(await moduleWidth()>42,"The seven areas are visible by default");
  assert.ok(await workspacePadding()>42,"Pinned navigation reserves its width");
  await $("#ops-module-pin").click();
  await page.mouse.move(600,100);
  assert.equal(await moduleWidth(),42,"Auto-hide collapses the sidebar");
  assert.equal(await workspacePadding(),42);
  await $("#ops-sidebar").hover();
  assert.ok(await moduleWidth()>42,"Hover reveals modules");
  assert.equal(await workspacePadding(),42,"Hover overlays without resizing content");
  await $("#ops-module-pin").click();
  await page.mouse.move(600,100);
  assert.ok(await moduleWidth()>42&&await workspacePadding()>42,"Pin restores the visible sidebar");
  await verifyWorkspaceShell(page);
  // Catch compact-layout clipping and unintentional page-wide overflow at
  // desktop/laptop/mobile sizes. Wide data tables may scroll inside their own
  // wrapper but dashboard content and card footers must stay in their borders.
  const initialViewport={width:1100,height:900};
  for(const width of [360,768,1100,1650]){
   await page.setViewportSize({width,height:900});
   const layout=await page.evaluate(()=>{
    const failures=[],visible=e=>{const c=getComputedStyle(e),r=e.getBoundingClientRect();return c.display!=="none"&&c.visibility!=="hidden"&&r.width>0&&r.height>0;};
    const inside=(node,parent,label)=>{
     if(!node||!parent||!visible(node)||!visible(parent))return;
     const n=node.getBoundingClientRect(),p=parent.getBoundingClientRect(),slack=2;
     if(n.left<p.left-slack||n.right>p.right+slack||n.top<p.top-slack||n.bottom>p.bottom+slack)
      failures.push(label+" outside container: "+Math.round(n.left)+","+Math.round(n.right)+" vs "+Math.round(p.left)+","+Math.round(p.right));
    };
    for(const control of document.querySelectorAll(".ops-hero-filters select"))
     inside(control,control.closest("label"),"dashboard filter");
    for(const card of document.querySelectorAll(".ops-module")){
     if(!visible(card))continue;
     inside(card.querySelector("strong"),card,"module heading");
     inside(card.querySelector("small"),card,"module footer");
    }
    for(const card of document.querySelectorAll(".ops-kpi")){
     if(!visible(card))continue;
     inside(card.querySelector("strong"),card,"KPI value");
     inside(card.querySelector("small"),card,"KPI supporting text");
    }
    const shell=document.getElementById("workspace"),viewport=window.innerWidth;
    if(shell&&shell.getBoundingClientRect().right>viewport+2)failures.push("Workspace exceeds viewport");
    if(document.documentElement.scrollWidth>viewport+3){
     failures.push("Document horizontal overflow: "+document.documentElement.scrollWidth+" > "+viewport);
     // Report overflowing visible elements outside intentional local scroll containers.
     const offenders=[...document.querySelectorAll("body *")].filter(e=>{
      if(!visible(e)||e.getBoundingClientRect().right<=viewport+3)return false;
      for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){
       if(/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)&&p.getBoundingClientRect().right<=viewport+3)return false;
      }
      return true;
     }).slice(0,12).map(e=>e.tagName+"#"+e.id+"."+String(e.getAttribute("class")||"").slice(0,100)+" right="+Math.round(e.getBoundingClientRect().right));
     if(offenders.length)failures.push("Overflow elements: "+offenders.join("; "));
    }
    return failures;
   });
   assert.deepEqual(layout,[],"No card/text/control border overlap at "+width+"px");
  }
  await page.setViewportSize(initialViewport);



  await openPurchaseTab(page,"open-po");
  await upToDate();
  assert.equal(await $(".po-table-scroller").count(),0,"no nested table scroller");
  assert.equal(await $("#po-name").count(),0);
  assert.equal(await $("#po-ribbon").isVisible(),true);
  for(const meal of allMeals){
   assert.equal(await $("#po-soft-"+meal).inputValue(),"yes");
   assert.equal(await $("#po-table-only-"+meal).isVisible(),false);
  }
  assert.equal(await $("#po-toggle-export").isVisible(),false);
  const visit=async key=>{await $(".meal-track [data-page=\""+key+"\"]").click();};
  const calc=async()=>visit("combined");
  const event=async()=>visit("event");
  const reviewText=async message=>{
   await page.waitForFunction(text=>document.querySelector("#po-review-banner")?.textContent.includes(text),message);
  };
  await calc();
  await reviewText("Enter the event date");
  await reviewText("Select or enter a venue");
  await $("#po-review-banner .raga-field-start").click();
  await page.waitForFunction(()=>document.activeElement?.id==="po-date");
  await $("#po-event-no").fill("EVT-24");
  await $("#po-venue").fill(order.venue);
  await $("#po-date").fill(order.eventDate);
  await $("#po-floor-arrival").fill("19:00");
  assert.equal(await $("#po-delivery-hour").inputValue(),"18");
  assert.equal(await $("#po-delivery-minute").inputValue(),"30");
  assert.equal(await $("#po-delivery-hour option[value=\"19\"]").isDisabled(),true);
  assert.deepEqual(await $("#po-delivery-minute option").evaluateAll(options=>options.map(o=>o.value)),["00","30"],"New delivery times must use half-hour slots");
  assert.equal(await $("#po-ribbon #po-delivery-hour").isVisible(),true);
  await $("#po-delivery-hour").selectOption("17");
  await $("#po-delivery-minute").selectOption("30");
  assert.equal(await $("#po-contact-phone").inputValue(),"","venue must not assign the event contact");
  await $("#po-contact-name").fill("Event");
  const choices=$("#po-contact-name-results");
  await choices.waitFor();
  assert.equal(await choices.getByRole("option").count(),1);
  await page.getByRole("option",{name:/Event Lead/}).click();
  assert.equal(await $("#po-contact-phone").inputValue(),"07700000011");
  assert.equal(calcCount,1,"metadata alone does not rerun quantities");
  await $("#po-b").fill("120");
  for(let i=0;i<30&&!slowStarted;i++)await new Promise(r=>setTimeout(r,40));
  assert.equal(slowStarted,true);
  await $("#po-b").fill("140");
  await calc();
  await page.getByText("Breakfast · 140 guests · 14 tables",{exact:true}).waitFor();
  await new Promise(r=>setTimeout(r,700));
  assert.equal(await $('[data-po-summary="Breakfast"]').textContent(),"Breakfast · 140 guests · 14 tables");
  await visit("Breakfast");
  await reviewText("Review breakfast table juice");
  assert.equal(await $("#po-calc-input-panel").isVisible(),true);
  await $("#po-confirm-juices").click();
  await visit("shared");
  await $("#po-no-small-water").check();
  await $("#po-drink-filter").fill("Virgin Mojito");
  await reviewText("Enter servings for Virgin Mojito");
  await $("#po-drink-servings").fill("50");
  await page.getByRole("button",{name:"Add cocktail or mocktail"}).click();
  await calc();
  const recipeRow=$("#po-order-table tr[data-product-id='72']");
  await recipeRow.getByText("Orange Juice",{exact:true}).waitFor();
  assert.equal(await recipeRow.getByLabel(/^Reception quantity/).inputValue(),"50");
  assert.equal(await recipeRow.getByLabel(/^Dinner quantity/).count(),0);
  await event();
  await $("#po-guests-per-table").fill("8");
  await $("#po-confirm-tables").click();
  await $("#po-hall-Default").fill("Main hall");
  await $("#po-hall-Reception").fill("Garden hall");
  await $("#po-alcohol-enabled").selectOption("yes");
  await calc();
  await page.getByText("Breakfast · 140 guests · 18 tables",{exact:true}).waitFor();
  await recipeRow.getByLabel(/^Dinner quantity/).waitFor();
  assert.equal(await recipeRow.getByLabel(/^Reception quantity/).inputValue(),"25");
  assert.equal(await recipeRow.getByLabel(/^Dinner quantity/).inputValue(),"25");
  await visit("shared");
  await $("#po-drink-reception").waitFor();
  await page.getByRole("button",{name:"Edit split for Virgin Mojito"}).click();
  assert.equal(await $("#po-drink-reception").inputValue(),"25");
  assert.equal(await $("#po-drink-dinner").inputValue(),"25");
  await $("#po-drink-reception").fill("15");
  await $("#po-drink-dinner").fill("35");
  assert.equal(await $("#po-drink-servings").inputValue(),"50");
  await page.getByRole("button",{name:"Update cocktail or mocktail"}).click();
  await $("#po-drink-selected").getByText(/Reception · 15 servings.*Dinner · 35 servings/).waitFor();
  await calc();
  await page.waitForFunction(()=>document.querySelector('[aria-label="Dinner quantity for Orange Juice"]')?.value==="35");
  await visit("shared");
  await $("#po-drink-filter").fill("Virgin Mojito");
  await $("#po-drink-servings").fill("11");
  assert.equal(await $("#po-drink-reception").inputValue(),"6");
  assert.equal(await $("#po-drink-dinner").inputValue(),"5");
  await $("#po-drink-filter").clear();await $("#po-drink-servings").clear();
  await calc();
  const pickerFor=(category,group="Champers")=>page.getByLabel(category+" product for "+group,{exact:true});
  const add=async(category,id)=>pickerFor(category).selectOption(id);
  const waterPicker=pickerFor("Water");
  const header=waterPicker.locator("..");
  assert.deepEqual(await header.evaluate(el=>[...el.children].map(x=>x.className)),["po-category-toggle","secondary po-category-add","po-category-picker"]);
  assert.equal(await header.evaluate(el=>{
   const [category,add,choose]=[...el.children].map(x=>x.getBoundingClientRect());
   return category.right<=add.left&&add.right<=choose.left&&Math.max(category.top,add.top,choose.top)<Math.min(category.bottom,add.bottom,choose.bottom);
  }),true,"category, Add and Choose item share the header row");
  // The native popup differs in headless browsers. Focus must still land on the adjacent select.
  await page.evaluate(()=>{HTMLSelectElement.prototype.showPicker=()=>{};});
  await header.getByRole("button",{name:"Add product to Water",exact:true}).click();
  assert.equal(await waterPicker.evaluate(el=>el===document.activeElement),true);
  assert.equal(await $(".po-product-picker-row").count(),0,"no separate empty picker rows");
  await add("Beer","501");
  const beerRow=$("#po-order-table tr[data-product-id='501']");
  const calcNote=beerRow.locator(".po-product-text .po-inline-calc-note");
  await calcNote.waitFor();
  assert.match(await calcNote.getAttribute("title"),/Garden hall.*1.5 before rounding/);
  assert.equal(await beerRow.locator(".po-num small").filter({hasText:"before rounding"}).count(),0);
  assert.equal(await calcNote.evaluate(node=>getComputedStyle(node).whiteSpace),"nowrap");
  assert.equal(await beerRow.getByLabel(/^Reception quantity/).inputValue(),"2");
  assert.equal(await beerRow.getByLabel(/^Dinner quantity/).inputValue(),"2");
  assert.equal(await beerRow.getByLabel(/^Order Qty quantity/).inputValue(),"4");
  await calcNote.click();
  await $("#po-item-calculation-details").getByText(/pooled: 3 \(\+1\)/).waitFor();
  await $("#po-item-calculation-close").click();
  await add("Sparkling Wine / Champagne","300");
  const sparklingRow=$("#po-order-table tr[data-product-id='300']");
  await sparklingRow.getByLabel(/^Reception quantity/).waitFor();
  assert.equal(await sparklingRow.getByLabel(/^Reception quantity/).inputValue(),"24");
  assert.equal(await sparklingRow.getByLabel(/^Dinner quantity/).count(),0);
  await add("Wine","401");
  const wine=$("#po-order-table tr[data-product-id='401']");
  await reviewText("Choose Bar or On tables for Example Red Wine");
  assert.equal(await wine.getByLabel(/^Order Qty quantity/).count(),0);
  await wine.getByLabel("Wine service for Example Red Wine").selectOption("On Table");
  await wine.getByLabel(/^Order Qty quantity/).waitFor();
  assert.equal(await wine.getByLabel(/^Order Qty quantity/).inputValue(),"9");
  await event();
  await $("#po-hall-Reception").fill("");
  await calc();
  await beerRow.locator(".po-hall-note").waitFor({state:"hidden"});
  await upToDate();
  assert.equal(await beerRow.getByLabel(/^Order Qty quantity/).inputValue(),"3");
  await event();
  await $("#po-hall-Reception").fill("Garden hall");
  // Package controls are only offered for active sessions. Provide guest counts
  // before exercising the Lunch and Dinner package settings.
  assert.equal(await $("#po-soft-Lunch").isVisible(),false);
  await $("#po-l").fill("50");
  await $("#po-d").fill("50");
  for(const meal of allMeals){
   await $("#po-soft-"+meal).waitFor({state:"visible"});
   await $("#po-soft-"+meal).selectOption("no");
  }
  assert.equal(await $("#po-table-only-Lunch").isVisible(),true);
  assert.equal(await $("#po-table-only-Lunch").inputValue(),"no");
  await calc();
  assert.equal(await $("#po-soft-options").isVisible(),false);
  await $("#po-order-table").getByText("Still Water",{exact:true}).waitFor({state:"hidden"});
  assert.equal(await recipeRow.isVisible(),true,"selected mocktail ingredients still remain");
  await event();
  await $("#po-table-only-Lunch").selectOption("yes");
  await $("#po-soft-Breakfast").selectOption("yes");
  await $("#po-soft-Dinner").selectOption("yes");
  await calc();
  await visit("Lunch");
  assert.equal(await $("#po-juice-field-Lunch").isVisible(),true);
  await calc();
  await add("Spirits","705");
  await $("#po-order-table").getByText("Example Vodka",{exact:true}).waitFor();
  const spiritsPicker=pickerFor("Spirits");
  assert.equal(await spiritsPicker.locator('option[value="705"]').count(),0,"selected products are not offered again");
  await spiritsPicker.locator("..").getByRole("button",{name:"Add product to Spirits",exact:true}).click();
  await page.waitForFunction(()=>document.activeElement?.getAttribute("aria-label")==="Spirits product for Champers");
  await page.getByRole("button",{name:"Remove Example Vodka",exact:true}).click();
  await $("#po-order-table").getByText("Example Vodka",{exact:true}).waitFor({state:"hidden"});
  await add("Spirits","999");

  const red=$("#po-order-table tr[data-product-id='999'] .po-row-warning-text");
  await red.waitFor();
  assert.match(await red.innerText(),/No quantity guide. Enter a manual Dinner quantity/);
  await page.getByLabel("Dinner quantity for No Guide Gin",{exact:true}).fill("3");
  await red.waitFor({state:"hidden"});
  await page.getByLabel("Dinner quantity for No Guide Gin",{exact:true}).fill("7");
  await page.waitForFunction(()=>document.querySelector('[aria-label="Order Qty quantity for No Guide Gin"]')?.value==="7");
  assert.equal(await page.getByLabel("Dinner quantity for No Guide Gin",{exact:true}).evaluate(el=>el===document.activeElement),true);
  await event();
  await $("#po-alcohol-enabled").selectOption("no");
  await calc();
  await $("#po-order-table").getByText("Example Red Wine",{exact:true}).waitFor({state:"hidden"});
  await add("Water","55");
  await $("#po-order-table").getByText("Other Water",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Remove Other Water",exact:true}).click();
  await $("#po-order-table").getByText("Other Water",{exact:true}).waitFor({state:"hidden"});
  const source=page.getByLabel("Source for Still Water",{exact:true});
  await source.waitFor({state:"visible"});
  const qtyBeforeUnmapped=await page.getByLabel("Order Qty quantity for Still Water",{exact:true}).inputValue();
  await source.selectOption("vendor:19");
  const availabilityWarning=page.locator('[data-po-group="vendor:19"]').getByRole("img",{name:"Availability not confirmed · quantity and route retained.",exact:true});
  await availabilityWarning.waitFor();
  assert.equal(await availabilityWarning.getAttribute("title"),"Availability not confirmed · quantity and route retained.");
  await upToDate();
  assert.equal(await source.inputValue(),"vendor:19");
  assert.equal(await page.getByLabel("Order Qty quantity for Still Water",{exact:true}).inputValue(),qtyBeforeUnmapped);
  await source.selectOption("Supplier");
  await upToDate();
  console.log("Drinks PO unmapped registered destination: Chromium acceptance passed");
  assert.ok(await source.evaluate(node=>node.getBoundingClientRect().height)<=31,
   "Drinks PO source selectors must use the same compact control height");

  const water=$("#po-order-table tr[data-product-id='54']");
  const verifyProductRows=async()=>{
   const productRows=await $("#po-order-table [data-product-id]").evaluateAll(rows=>rows.map(row=>{
    const line=row.querySelector(".po-product-line"),source=line.firstElementChild,name=line.querySelector(".po-product-name");
    const a=source.getBoundingClientRect(),b=name.getBoundingClientRect();
    return {id:row.dataset.productId,sourceFirst:source.matches("select.po-row-source")&&name.matches(".po-product-name")&&a.right<=b.left,onSameLine:Math.max(a.top,b.top)<Math.min(a.bottom,b.bottom),sourceWidth:a.width,layout:getComputedStyle(line).display};
   }));
   assert.ok(productRows.length>1);
   assert.ok(productRows.every(row=>row.sourceFirst&&row.onSameLine&&row.sourceWidth===productRows[0].sourceWidth),"sources and names align uniformly: "+JSON.stringify(productRows));
  };
  await verifyProductRows();
  await $("#po-filter-supplier").selectOption("Supplier");
  await source.selectOption("Unit");
  assert.equal(await $("#po-filter-supplier").inputValue(),"");
  await $(".po-live-warehouse tbody").filter({has:pickerFor("Water","Raga-Unit")}).getByText("Still Water",{exact:true}).waitFor();
  assert.equal(await water.locator(".po-unit-col").innerText(),"Case");
  await source.selectOption("Majestics");
  await $('[data-po-group="Majestics"]').getByText("Still Water",{exact:true}).waitFor();
  await source.selectOption("Supplier");
  await $('[data-po-group="Supplier"]').getByText("Still Water",{exact:true}).waitFor();
  const mealQty=water.getByLabel("Breakfast quantity for Still Water",{exact:true});
  await mealQty.fill("1234");
  await page.waitForFunction(()=>document.querySelector('[aria-label="Order Qty quantity for Still Water"]')?.value==="27");
  assert.ok((await mealQty.boundingBox()).width>=34,"four digits fit in the meal quantity");
  await mealQty.fill("40");
  await page.waitForFunction(()=>document.querySelector('[aria-label="Order Qty quantity for Still Water"]')?.value==="3");
  await $("#po-line-details").click();
  await $("#po-order-table.po-show-details").waitFor();
  assert.equal(await $("#po-line-details").getAttribute("aria-expanded"),"true");
  await page.getByLabel("Source for Still Water",{exact:true}).waitFor({state:"visible"});
  await $("#po-line-details").click();
  await visit("shared");
  await page.getByText("Add a manual item",{exact:true}).click();
  await $("#po-manual-kind").selectOption("custom");
  await $("#po-manual-name").fill("Extra boxes");
  await $("#po-manual-qty").fill("1.4");
  await $("#po-manual-add").click();
  await calc();
  await $("#po-order-table").getByText("Extra boxes",{exact:false}).waitFor();
  assert.ok(await $("#po-order-table").evaluate(el=>!!(el.compareDocumentPosition(document.getElementById("po-toggle-export"))&Node.DOCUMENT_POSITION_FOLLOWING)));
  assert.equal(await $("#po-order-table").evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length),1,
   "At laptop width, supplier groups stack to preserve readable product names beside the operations sidebar");
  await page.setViewportSize({width:1650,height:900});
  assert.equal(await $(".po-calculation-layout").evaluate(el=>getComputedStyle(el).display),"block","Combined PO uses full-width results");
  assert.ok(await $("#po-calc-input-panel").evaluate(el=>el.contains(document.getElementById("po-manual-qty"))));
  // The calculation-first unified table has four editable meal columns,
  // order quantity, unit and actions. Keep each supplier group full-width
  // within the right-hand calculation pane.
  assert.equal(await $("#po-order-table").evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length),1,
   "Calculation-first supplier tables remain full width at wide desktop sizes");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+3),true,
   "Full-width calculation tables must not introduce document horizontal overflow");
  const compactGeometry=await $("#po-order-table .po-unified-table").evaluateAll(tables=>tables.map(t=>({
   width:t.getBoundingClientRect().width,required:411+46*Number(t.dataset.mealColumns??4),
   products:[...t.querySelectorAll(".po-product-col")].map(c=>c.getBoundingClientRect().width)
  })));
  assert.ok(compactGeometry.every(t=>t.width>=t.required-1&&t.products.every(w=>w>=239)),
   "Supplier tables preserve the fixed product column and active meal widths: "+JSON.stringify(compactGeometry));
  await page.setViewportSize({width:1100,height:900});
  assert.equal(await $("#po-build-tabs").evaluate(el=>getComputedStyle(el).position),"sticky");
  const still=page.getByRole("checkbox",{name:"Select Still Water to move supplier",exact:true});
  const juice=page.getByRole("checkbox",{name:"Select Orange Juice to move supplier",exact:true});
  const beforeMove=await water.getByLabel("Order Qty quantity for Still Water").inputValue();
  await still.check();
  await $("#po-filter-search").fill("Orange");
  await $("#po-select-products").click();
  await $("#po-selected-count").getByText("2 selected",{exact:true}).waitFor();
  assert.equal(await juice.isChecked(),true);
  await $("#po-filter-search").fill("");
  await $("#po-bulk-destination").selectOption("Majestics");
  await $("#po-move-products").click();
  const moved=$('[data-po-group="Majestics"]');
  await moved.locator("tbody").filter({has:pickerFor("Water","Majestics")}).getByText("Still Water",{exact:true}).waitFor();
  await moved.locator("tbody").filter({has:pickerFor("Juices","Majestics")}).getByText("Orange Juice",{exact:true}).waitFor();
  assert.equal(await moved.getByLabel("Order Qty quantity for Still Water").inputValue(),beforeMove);
  await $("#po-selected-count").getByText("0 selected",{exact:true}).waitFor();
  await event();
  await $("#po-confirm-tables").click();
  for(const meal of ["Lunch","Dinner"]){
   await visit(meal);
   await $("#po-confirm-juices").click();
  }
  await calc();
  await $("#po-toggle-export").click();
  for(let i=0;i<8&&!await $("#po-save-export").isVisible();i++){
   const confirm=page.locator(".meal-review button[data-po-confirm]");
   if(await confirm.isVisible()){await upToDate();await confirm.click();}
   else{await calc();await upToDate();await $("#po-toggle-export").click();}
  }
  await $("#po-save-export").waitFor();
  if(await $("#po-review-popout").isVisible())await $("#po-review-continue").click();
  assert.equal(await $("#po-live-main").isVisible(),true);
  assert.equal(await $("#po-save-draft").isVisible(),false);
  await page.getByText("RAGA-UNIT → BLUE ZONE DISPATCH",{exact:true}).waitFor();
  assert.deepEqual(savedPlan.mealPackages,{Breakfast:"Full",Lunch:"TableOnly",Dinner:"Full"});
  assert.equal(savedPlan.eventName,undefined);assert.equal(savedPlan.review.water,"no");assert.equal(savedPlan.review.juices.Breakfast,"72");assert.equal(savedPlan.review.tables.Breakfast,"140:8");assert.equal(savedPlan.guestsPerTable,8);assert.equal(savedPlan.halls.Reception,"Garden hall");assert.deepEqual(savedPlan.drinks.map(x=>[x.session,x.servings]),[["Reception",15],["Dinner",35]]);assert.equal(savedPlan.contactOnDayId,"11");assert.equal(savedPlan.manualItems[0].quantity,1.4);
  assert.equal(creates,1);assert.equal(updates,0);
  assert.equal(savedPlan.sourceOverrides["54"],"Majestics");assert.equal(savedPlan.sourceOverrides["72"],"Majestics");
  await $("#po-save-status").getByText(order.number,{exact:false}).waitFor();
  assert.equal(await $("#po-export-sources select").count(),1);
  const supplier=$('[data-po-preview-source="Majestics"]'),warehouseCard=$('[data-po-preview-source="Unit"]');
  await supplier.getByText("Still Water",{exact:true}).waitFor();
  await supplier.getByText("Supplier: Example Drinks Ltd",{exact:true}).waitFor();
  await warehouseCard.getByText("Extra boxes",{exact:true}).waitFor();
  assert.equal(await $("#po-export-sources").evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length),2);
  await page.setViewportSize({width:390,height:844});
  assert.equal(await $("#po-export-sources").evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length),1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  await page.setViewportSize({width:1100,height:900});
  assert.equal(savedPlan.deliveryTime,"17:30");
  assert.equal(await $("#po-save-export #po-delivery-hour").count(),0);
  assert.equal(await $("#po-delivery-time-summary").innerText(),"Delivery time: 17:30");
  await $("#po-edit-delivery-time").click();
  assert.equal(await $("#po-delivery-hour").inputValue(),"17");
  assert.equal(await $("#po-delivery-minute").inputValue(),"30");
  await calc();
  await $("#po-toggle-export").click();
  if(await $("#po-review-popout").isVisible())await $("#po-review-continue").click();
  assert.equal(await $("#po-export-contact").isVisible(),true);
  assert.equal(await $("#po-export-address").isVisible(),true);
  assert.equal(creates,1);assert.equal(updates,0);
  await warehouseCard.locator(".po-word-company-logo").waitFor();
  assert.equal(await warehouseCard.locator(".po-word-company-logo").getAttribute("src"),companyLogo);
  await page.getByText("Event No: EVT-24",{exact:true}).waitFor();
  await warehouseCard.getByText("Delivery time: 17:30",{exact:true}).waitFor();
  assert.doesNotMatch(await warehouseCard.innerText(),/RAG-2026-/);
  assert.deepEqual(await warehouseCard.locator("th").allTextContents(),["Item Name","Garden hall","Main hall","Remarks"]);
  assert.deepEqual(await warehouseCard.locator("tr").last().locator("td").allTextContents(),["Extra boxes","","2 boxes",""]);
  assert.equal(await warehouseCard.getByRole("button",{name:"Download Word"}).count(),0);
  await $("#po-edit-delivery-time").click();await $("#po-delivery-hour").selectOption("18");
  await calc();
  await $("#po-toggle-export").click();
  if(await $("#po-review-popout").isVisible())await $("#po-review-continue").click();
  await warehouseCard.getByText("Delivery time: 18:30",{exact:true}).waitFor();
  assert.equal(creates,1);assert.equal(updates,1);
  await $("#po-save-status").getByText(order.number,{exact:false}).waitFor();
  await openPurchaseTab(page,"po-history-open");
  await $("#po-history").waitFor();
  await $("#po-workspace").waitFor({state:"hidden"});
  assert.equal(await $(".po-history-workspace").evaluate(el=>{
   const [left,right]=getComputedStyle(el).gridTemplateColumns.split(" ").map(parseFloat);
   return Math.abs(left/(left+right)-0.3)<0.001;
  }),true);
  const filtered=page.waitForResponse(r=>new URL(r.url()).pathname==="/api/po/orders"&&new URL(r.url()).searchParams.get("venue")==="Sample Hall");
  await $("#po-history-venue").selectOption("Sample Hall");
  await filtered;
  assert.equal(await $("#po-history-venue").inputValue(),"Sample Hall");
  const folders=target=>target.locator("#po-history-body summary");
  const openFolders=async target=>{
   // The en-GB date label may include or omit a comma after the weekday,
   // depending on the browser's ICU/CLDR version. Keep the actual date assertion.
   for(const label of [/^2026$/,/^November$/,/^Week of 16 Nov$/,/^Sat,?\s+21\s+Nov$/,/^Sample Hall$/]){
    const folder=folders(target).filter({hasText:label});
    if(await folder.evaluate(node=>!node.parentElement.open))await folder.click();
   }
  };
  await openFolders(page);
  await page.getByRole("button",{name:order.number,exact:true}).click();
  const historyPreview=$("#po-history-preview");
  await historyPreview.getByText("Extra boxes",{exact:true}).waitFor();
  await historyPreview.getByText("Delivery time: 18:30",{exact:true}).last().waitFor();
  assert.equal(await $("#po-workspace").isVisible(),false);
  assert.equal(await historyPreview.getByRole("button",{name:"Download Warehouse Word"}).count(),0);
  assert.equal(creates,1);assert.equal(updates,1);
  page.once("dialog",dialog=>dialog.accept());
  await page.getByRole("button",{name:"Delete "+order.number}).click();
  await page.getByText("No saved purchase orders.",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Deleted POs",exact:true}).click();
  await openFolders(page);
  assert.equal(await page.getByRole("button",{name:"Delete permanently "+order.number}).count(),0);
  await page.getByRole("button",{name:"Restore "+order.number}).click();
  await page.getByText("No deleted purchase orders.",{exact:true}).waitFor();
  await page.getByRole("button",{name:"Back to Stored POs",exact:true}).click();
  await openFolders(page);
  await page.getByRole("button",{name:order.number,exact:true}).click();
  await historyPreview.getByRole("button",{name:"Edit PO",exact:true}).click();
  await $("#po-live-main").waitFor();
  await event();
  assert.equal(await $("#po-delivery-hour").inputValue(),"18");
  assert.equal(await $("#po-delivery-minute").inputValue(),"30");
  await calc();
  await $("#po-order-table").getByText("Extra boxes",{exact:false}).waitFor();
  await page.getByText("Saved quantities shown",{exact:true}).waitFor();
  await openSidebarTarget(page,'.ops-side-nav [data-ops-target="open-menu-group"]');
  await selectWorkspaceTab(page,"open-recipes");
  await $("#recipe-catalogue").waitFor();
  await $("#recipe-results .recipe-card").filter({hasText:"Sample Recipe 7"}).waitFor();
  assert.equal(await $("#recipe-results .catalogue-choice").count(),1,"Cocktail tab excludes mocktails");
  await selectWorkspaceTab(page,"open-mocktails");
  await $("#recipe-results .recipe-card").filter({hasText:"Virgin Mojito"}).waitFor();
  assert.equal(await $("#recipe-results .catalogue-choice").count(),8,"Mocktails include Indian drinks");
  await $("#recipe-results .catalogue-choice").filter({hasText:"Sample Recipe 8"}).waitFor();
  await $("#recipe-results .catalogue-choice").filter({hasText:"Sample Recipe 1"}).click();
  await $("#recipe-results .recipe-card").filter({hasText:"Sample Recipe 1"}).waitFor();
  assert.equal(await $("#recipe-results .recipe-card").count(),1,"Only the selected card is previewed");
  assert.equal(await $("#recipe-results details").count(),0,"Menu Card must not expose recipe ingredients");
  assert.equal(await page.locator('.ops-side-nav [data-ops-target="open-event-print-studio"]').count(),0,"No duplicate print sidebar link");
   assert.equal(await page.locator('.ops-side-nav [data-ops-target="open-menu-studio"]').count(),0,"Print Studio is inside Menus");
   assert.equal(await page.locator('#ops-workspace-tabs .raga-workspace-picker option[value="open-menu-studio"]').count(),Number(!await page.locator("#open-menu-studio").evaluate(n=>n.hidden)),"Print Studio follows the existing permission");
   assert.equal(await page.locator('.ops-side-nav [data-ops-target="open-event-print-studio"]').count(),0,"No separate Print Studio module");
  await page.setViewportSize({width:1280,height:900});
  assert.equal(await $("#recipe-results .catalogue-split").evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length),2,"Desktop catalogue has left selection and right preview");
  assert.equal(await $("#po-workspace").isVisible(),false);
  for(const [id,n] of [["indian",8],["other",9]]){
   await selectWorkspaceTab(page,id);
   await $("#recipe-results .recipe-card").filter({hasText:"Sample Recipe "+n}).waitFor();
   assert.equal(await $("#recipe-results .catalogue-choice").count(),1);
  }
  assert.equal(await page.locator('[data-workspace-target="open-recipe-book"]').count(),0);
  await page.locator("#open-recipe-book").click();
  await $("#recipe-book-results .recipe-card").filter({hasText:"Virgin Mojito"}).waitFor();
  assert.equal(await $("#recipe-book-results .recipe-card").getByText("Glassware",{exact:true}).count(),1);
  assert.equal(await $("#recipe-book-results .recipe-card").getByText("Garnish",{exact:true}).count(),1);
  assert.match(await $("#recipe-book-results .recipe-card").innerText(),/Highball glass/);
  assert.equal(await page.locator('#ops-workspace-tabs [data-workspace-target="open-allergen-db"]').count(),0,"Unprivileged planner cannot open allergen master");
  await openPurchaseTab(page,"po-history-open");
  await openFolders(page);
  await page.getByRole("button",{name:order.number,exact:true}).click();
  await historyPreview.getByRole("button",{name:"Edit PO",exact:true}).click();
  await $("#po-workspace").waitFor();
  assert.equal(await $("#po-venue").inputValue(),order.venue,"Reopening stored Drinks PO preserves the saved venue");
  await $("#po-start-new").click();
  await upToDate();
  assert.equal(await $("#po-venue").inputValue(),"","Start new opens a blank order");
  assert.equal(await $("#po-b").inputValue(),"0");
  assert.equal(await $("#po-soft-Lunch").inputValue(),"yes");
  await $("#po-b").fill("120");
  await calc();
  await $("#po-order-table tr[data-product-id='54']").waitFor();
  await page.setViewportSize({width:390,height:844});
  assert.equal(await pickerFor("Water").locator("..").evaluate(el=>el.scrollWidth<=el.clientWidth),true,"mobile category controls fit on one line");
  const mobileOverflow=await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth?[]:
   [...document.querySelectorAll("#po-workspace *")].filter(el=>el.getBoundingClientRect().right>window.innerWidth+1).slice(0,12).map(el=>[el.id||el.className||el.tagName,Math.round(el.getBoundingClientRect().right)]));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,"mobile table scrolls inside its container "+JSON.stringify(mobileOverflow));
  assert.equal(await $("#po-live-main").isVisible(),true);
  assert.deepEqual(errors,[]);
  const context=await browser.newContext({viewport:{width:1280,height:900}});
  await context.addCookies([{name:"test-admin",value:"1",url:"http://127.0.0.1:"+server.address().port}]);
  const adminPage=await context.newPage();adminPage.setDefaultTimeout(8000);
  await adminPage.goto("http://127.0.0.1:"+server.address().port);
  await verifyWorkspaceShell(adminPage,{admin:true});
  await openPurchaseTab(adminPage,"po-history-open");
  await openFolders(adminPage);
  adminPage.once("dialog",dialog=>dialog.accept());
  await adminPage.getByRole("button",{name:"Delete "+order.number}).click();
  await adminPage.getByRole("button",{name:"Deleted POs",exact:true}).click();
  await openFolders(adminPage);
  const purge=adminPage.getByRole("button",{name:"Delete permanently "+order.number});
  adminPage.once("dialog",dialog=>dialog.dismiss());
  await purge.click();assert.ok(savedPlan);
  adminPage.once("dialog",dialog=>dialog.accept());
  await purge.click();
  await adminPage.getByText("No deleted purchase orders.",{exact:true}).waitFor();
  assert.equal(savedPlan,null);
  await openSidebarTarget(adminPage,'.ops-side-nav [data-ops-target="open-admin-studio"]');
  const settingsSearch=adminPage.getByRole("searchbox",{name:"Search settings"});
  await settingsSearch.fill("glassware");
  assert.equal(await adminPage.getByRole("navigation",{name:"Settings groups"}).getByLabel("Settings section",{exact:true}).locator("option").filter({hasText:"CCLG calculations"}).count(),1);
  assert.equal(await adminPage.getByRole("navigation",{name:"Settings groups"}).getByLabel("Settings section",{exact:true}).locator("option").filter({hasText:"Company profile"}).count(),0);
  await settingsSearch.fill("");
  await adminPage.locator("#admin-zone-root").getByText("Instructions only. Change supplier availability in Products.",{exact:true}).waitFor();
  assert.equal(await adminPage.locator('dialog[open][aria-labelledby="raga-error-title"]').count(),0);
  await adminPage.getByRole("searchbox",{name:"Search settings"}).waitFor();
  await adminPage.getByRole("navigation",{name:"Settings groups"}).getByLabel("Settings section",{exact:true}).selectOption({label:"Company profile"});
  await adminPage.locator("#admin-company-logo-preview").waitFor();
  await adminPage.locator("#admin-company-name").fill("Ragasaan QA Company");
  await adminPage.getByRole("button",{name:"Save company details",exact:true}).click();
  await adminPage.locator("#admin-company-profile-save + .raga-save-notice").getByText("✓ Saved",{exact:true}).waitFor();
  assert.equal(companyProfile.companyName,"Ragasaan QA Company");
  await adminPage.getByLabel("Choose logo").setInputFiles(path.join(root,"recipe-photos/rob-roy.jpg"));
  await adminPage.getByText("Logo preview ready to save.",{exact:true}).waitFor();
  await adminPage.getByRole("button",{name:"Save logo",exact:true}).click();
  await adminPage.locator("#admin-company-logo-save + .raga-save-notice").getByText("✓ Saved",{exact:true}).waitFor();
  assert.match(companyLogo,/^data:image\/jpeg;base64,/);
  assert.equal(await adminPage.locator("#po-company-header-logo").getAttribute("src"),companyLogo);
  await adminPage.getByRole("navigation",{name:"Settings groups"}).getByLabel("Settings section",{exact:true}).selectOption({label:"Users & permissions"});
  const deletePermission=adminPage.getByRole("checkbox",{name:"Purchase orders delete",exact:true});
  await deletePermission.waitFor();
  assert.equal(await deletePermission.isChecked(),true);
  await deletePermission.click();
  assert.equal(await deletePermission.isChecked(),false);
  adminPage.once("dialog",d=>d.accept());
  await adminPage.getByRole("button",{name:"Save permissions",exact:true}).click();
  await adminPage.getByText("Permissions saved for Co-Ordinator · Planning + PO.",{exact:true}).waitFor();
  assert.equal(roleSave.role,"Standard user");
  assert.ok(!roleSave.permissions.orders.includes("delete"));
  await adminPage.getByText("Login accounts & planning access",{exact:true}).click();
  assert.ok(await adminPage.getByRole("button",{name:"Delete user tester",exact:true}).isDisabled());
  await adminPage.getByRole("button",{name:"Edit account event.team",exact:true}).click();
  await adminPage.getByLabel("Access level for event.team",{exact:true}).selectOption("Director");
  adminPage.once("dialog",d=>d.accept());
  await adminPage.getByRole("button",{name:"Save access",exact:true}).click();
  // The access table and server mutation are asserted below; save feedback is transient and the edited row is replaced.
  await adminPage.locator("#users-body").getByRole("cell",{name:"Director",exact:true}).waitFor();
  assert.equal(accountPatch.role,"Standard user");
  assert.equal(accountPatch.planningRole,"GM");

  adminPage.once("dialog",d=>d.dismiss());
  await adminPage.getByRole("button",{name:"Delete user event.team",exact:true}).click();
  assert.equal(removedUser,false);
  adminPage.once("dialog",d=>d.accept());
  await adminPage.getByRole("button",{name:"Delete user event.team",exact:true}).click();
  await adminPage.getByText("User deleted. Their purchase orders were kept.",{exact:true}).waitFor();
  assert.equal(removedUser,true);
  assert.equal(await adminPage.locator('.ops-side-nav [data-ops-target="open-allergen-db"]').count(),0);
  await openSidebarTarget(adminPage,'.ops-side-nav [data-ops-target="open-menu-group"]');
  await selectWorkspaceTab(adminPage,"open-allergen-db");
  assert.equal(await adminPage.locator("#ops-workspace-tabs .raga-workspace-picker").inputValue(),"open-allergen-db");
  await adminPage.locator('[data-admin-pane="menustudio"]').waitFor({state:"visible"});
  assert.equal(await adminPage.locator("#admin-studio .workspace-head").isVisible(),false);
  assert.equal(await adminPage.locator("#admin-menu-dishes-panel .allergen-toolbar").count(),1);
  const allergenOutcome=await adminPage.waitForFunction(()=>{
   const error=document.querySelector('dialog[open] [data-error-detail]');
   if(error)return {error:error.textContent};
   const list=document.getElementById("admin-menu-list");
   if(list?.textContent.includes("No imported Menu Studio dishes"))return {loaded:true};
   return false;
  });
  assert.deepEqual(await allergenOutcome.jsonValue(),{loaded:true},"Allergen Database must finish loading without a blocking application error");
  await openSidebarTarget(adminPage,"#ops-resource-link");
  const resourceTab=id=>adminPage.locator('#ops-workspace-tabs [data-workspace-target="'+id+'"]');
  for(const id of ["ops-products-link","ops-suppliers-link","open-staff-profiles","open-venues"])await resourceTab(id).waitFor();
  await adminPage.locator('#admin-studio[data-admin-mode="products"]').waitFor();
  const productEditor=adminPage.locator("#admin-ingredient-editor");
  await productEditor.getByRole("columnheader",{name:"Raga-Unit",exact:true}).waitFor();
  assert.equal(await productEditor.getByRole("columnheader",{name:"Warehouse-ALC",exact:true}).count(),0);
  await productEditor.getByRole("columnheader",{name:"Example Drinks Ltd",exact:true}).waitFor();
  assert.equal(await adminPage.getByRole("button",{name:"Warehouse Items",exact:true}).count(),0);
  await productEditor.getByRole("button",{name:"Edit Still Water",exact:true}).click();
  await productEditor.getByLabel("Raga-Unit",{exact:true}).check();
  await productEditor.getByLabel("Example Drinks Ltd",{exact:true}).check();
  await productEditor.getByRole("button",{name:"Save changes",exact:true}).click();
  await productEditor.getByRole("cell",{name:"Raga-Unit available",exact:true}).waitFor();
  assert.deepEqual(lastProductEdit.changes,{available_locations:'["vendor:19","warehouse"]'});
  assert.equal(productRows[1][5],"Supplier");
  assert.equal(await productEditor.getByRole("button",{name:"+ Add warehouse item",exact:true}).count(),0,
   "There must be no hard-coded warehouse product shortcuts");
  await productEditor.getByRole("button",{name:"+ Add product",exact:true}).click();
  assert.equal(await productEditor.getByLabel("Raga-Unit",{exact:true}).isChecked(),false,
   "The generic Products editor must not assume a warehouse location");
  // Availability is authoritative. The old independent PO-source selector is removed.
  const availability=productEditor.locator("fieldset.product-availability");
  assert.equal(await productEditor.getByLabel("PO source (separate)",{exact:true}).count(),0);
  assert.equal(await availability.locator('input[type="checkbox"]:checked').count(),0,
   "New products start with no assumed availability");
  await productEditor.getByLabel("Product / variety name",{exact:true}).fill("Availability QA test");
  const categoryChoice=productEditor.locator('#admin-current-edit select:has(option[value="__new__"])');
  assert.equal(await categoryChoice.count(),1,"The new-product editor offers its category selector");
  await categoryChoice.selectOption("Water");
  await availability.getByText(/Leave all unchecked if availability is unconfirmed/).waitFor();
  const revisionBeforeMissingAvailability=productRevision;
  const added=adminPage.waitForResponse(r=>r.url().includes("/api/admin/studio/master/ingredients")&&r.request().method()==="POST");
  await productEditor.getByRole("button",{name:"Save changes",exact:true}).click();
  assert.ok((await added).ok());
  await productEditor.locator("#admin-current-edit").waitFor({state:"hidden"});
  assert.equal(productRevision,revisionBeforeMissingAvailability+1);
  assert.equal(lastProductEdit.values.available_locations,"[]");
  assert.equal(lastProductEdit.values.Source,"Supplier");
  await productEditor.getByRole("button",{name:"+ Add product",exact:true}).click();
  await availability.getByLabel("Example Drinks Ltd",{exact:true}).check();
  assert.equal(await availability.locator('input[type="checkbox"]:checked').count(),1);
  await productEditor.getByRole("button",{name:"Cancel",exact:true}).click();
  await openSidebarTarget(adminPage,'.ops-side-nav [data-ops-target="open-admin-studio"]');
  await adminPage.getByRole("searchbox",{name:"Search settings"}).waitFor();
  await adminPage.getByRole("navigation",{name:"Settings groups"}).getByLabel("Settings section",{exact:true}).selectOption({label:"Email configuration"});
  await adminPage.getByText("Google OAuth setup is required before connecting.",{exact:true}).waitFor();
  assert.equal(await adminPage.getByLabel("Gmail sender",{exact:true}).inputValue(),"test.person@gmail.com");
  assert.equal(await adminPage.getByRole("button",{name:"Send Gmail test",exact:true}).isDisabled(),true);
  assert.equal(await adminPage.getByRole("button",{name:"Send Outlook test",exact:true}).isDisabled(),true);
  await adminPage.getByLabel("Ragasaan test inbox",{exact:true}).fill("internal-test@ragasaan.com");
  await adminPage.getByRole("button",{name:"Save email settings",exact:true}).click();
  await adminPage.locator('[data-mail="notice"]').getByText("Email settings saved.",{exact:true}).waitFor();
  assert.equal(emailSettings.internalTo,"internal-test@ragasaan.com");
  assert.equal(await adminPage.locator("#admin-email-staffing").inputValue(),"eventsteam4@ragasaan.com");
  await adminPage.getByRole("button",{name:"Preview templates",exact:true}).click();
  await adminPage.getByText("Still water · 3 cases",{exact:false}).waitFor();
  await adminPage.getByRole("button",{name:"Save email templates",exact:true}).click();
  await adminPage.locator('#admin-email-templates button[type="submit"] + .raga-save-notice').getByText("✓ Saved",{exact:true}).waitFor();
  await adminPage.getByRole("button",{name:"Edit supplier recipients",exact:true}).click();
  await adminPage.locator("#admin-vendor-editor .admin-edit-toolbar").waitFor({state:"visible"});
  assert.equal(await adminPage.locator("#admin-studio[data-master-tab=vendors] [data-admin-pane=vendors]>h3").isVisible(),false,"Duplicate supplier heading removed");
  assert.equal(await adminPage.locator("#admin-vendor-editor .admin-edit-toolbar .directory-tabs").isVisible(),true,"Supplier categories and search share the toolbar");
  assert.equal(await adminPage.getByRole("button",{name:"Download JSON backup",exact:true}).isVisible(),true,"Compact backup retains accessible action");
  assert.equal(await adminPage.locator("#admin-studio .admin-title-edit:visible").count(),0,"Title editors moved out of operational master tables");
  assert.ok((await adminPage.locator("#ops-topbar").boundingBox()).height<=100,"Compact shared header remains within two lines");
  await adminPage.getByRole("button",{name:"Edit Example Drinks Ltd",exact:true}).click();
  const vendorForm=adminPage.locator("#admin-vendor-editor [data-edit-index='0']");
  const vendorBoundaryIssues=await vendorForm.evaluate(root=>{
   const bad=[];
   for(const control of root.querySelectorAll("input:not([type=hidden]),select,textarea")){
    const label=control.closest("label");if(!label)continue;
    const c=control.getBoundingClientRect(),p=label.getBoundingClientRect();
    if(c.width>0&&(c.left<p.left-2||c.right>p.right+2))bad.push(control.name||control.type||"unnamed");
   }
   return bad;
  });
  assert.deepEqual(vendorBoundaryIssues,[],"Vendor edit controls must stay inside their compact field borders");

  const vendorInputHeight=await vendorForm.getByRole("textbox",{name:"PO mail group",exact:true}).evaluate(el=>el.getBoundingClientRect().height);
  assert.ok(vendorInputHeight<=32,"Vendor editor textboxes should follow compact desktop field height");
  const vendorCheckboxWidth=await vendorForm.getByRole("checkbox",{name:"ICE",exact:true}).evaluate(el=>el.getBoundingClientRect().width);
  assert.ok(vendorCheckboxWidth<=18,"Vendor Planning types checkboxes must stay compact");
  await vendorForm.getByRole("checkbox",{name:"ICE",exact:true}).check();
  await vendorForm.getByRole("checkbox",{name:"DRINKS",exact:true}).check();
  await vendorForm.getByRole("textbox",{name:"PO mail group",exact:true}).fill("orders@example.test");
  await vendorForm.getByRole("button",{name:"Save changes",exact:true}).click();
  await adminPage.getByRole("cell",{name:"ICE · DRINKS",exact:true}).waitFor();
  assert.equal(directory.vendor_data.rows[1][directory.vendor_data.rows[0].indexOf("planning_types")],"ICE|DRINKS");
  assert.equal(directory.vendor_data.rows[1][directory.vendor_data.rows[0].indexOf("mail_group")],"orders@example.test");
  assert.equal(await resourceTab("open-resource-team").count(),0);
  await resourceTab("open-staff-profiles").click();
  await adminPage.locator('#ops-workspace-tabs select[aria-label="Staff profiles"]').selectOption("open-resource-team");
  await adminPage.locator("[data-admin-pane=staffing]").waitFor();
  await adminPage.getByRole("button",{name:"Edit Event Lead",exact:true}).click();
  const teamForm=adminPage.locator("#admin-team-editor [data-edit-index='0']");
  await teamForm.getByRole("combobox",{name:"Role",exact:true}).selectOption("Planner");
  await teamForm.getByRole("button",{name:"Save changes",exact:true}).click();
  await adminPage.getByRole("cell",{name:"Co-Ordinator",exact:true}).waitFor();
  assert.equal(directory.contacts.rows[1][directory.contacts.rows[0].indexOf("team_role")],"Planner");
  assert.equal(await adminPage.getByRole("button",{name:"Food & Drink Master",exact:true}).count(),0,"Duplicate master navigation must be removed");
  assert.equal(await adminPage.locator('.ops-side-nav [data-ops-target="open-recipe-book"]').count(),0);
  await openSidebarTarget(adminPage,'.ops-side-nav [data-ops-target="open-menu-group"]');
  assert.equal(await adminPage.locator('[data-admin-tab="drinkpackages"]').count(),0);
  for(const [tab,label] of [["open-soft-packages","Fixture Soft Package"],["open-drinks-packages","Gold"]]){
   await selectWorkspaceTab(adminPage,tab);
   await adminPage.getByRole("button",{name:"Manage packages",exact:true}).click();
   const cards=adminPage.locator(".raga-master-card");
   await cards.first().waitFor();
   assert.equal(await cards.count(),1);
   assert.ok((await cards.first().innerText()).includes(label));
   if(tab==="open-soft-packages"){
    await cards.first().click();
    await adminPage.getByRole("button",{name:"+ Add category",exact:true}).click();
    const group=adminPage.getByRole("group",{name:"New category",exact:true});
    await group.getByRole("button",{name:"+ Add from Products"}).click();
    const picker=adminPage.getByRole("dialog",{name:"Choose from Products"});
    await picker.getByRole("searchbox").fill("54 Water");
    await picker.getByRole("button",{name:/Example Water.*1000 ml.*ID 54/}).click();
    assert.equal(await group.getByLabel("Guest wording",{exact:true}).inputValue(),"Example Water");
    await group.getByRole("button",{name:"+ Add from Products"}).click();
    assert.ok(await picker.getByRole("button",{name:/Already added/}).isDisabled());
    await picker.getByRole("button",{name:"Close",exact:true}).click();
    await group.getByRole("button",{name:"Remove",exact:true}).click();
    await group.getByLabel("Item source").selectOption("recipe");
    await group.getByRole("button",{name:"+ Add from Recipe Book"}).click();
    await adminPage.getByRole("dialog",{name:"Choose from Recipe Book"}).getByRole("button",{name:/Mocktail · Mocktails/}).click();
    assert.equal(await group.getByLabel("Guest wording",{exact:true}).inputValue(),"Mocktail");
    adminPage.once("dialog",d=>d.accept());
   }
   await adminPage.getByRole("button",{name:"Back to package preview"}).click();
   await adminPage.locator(".raga-package-menu-main").waitFor();
  }
  await selectWorkspaceTab(adminPage,"open-recipes");
  await adminPage.locator("#open-recipe-book").click();
  await adminPage.locator("#recipe-book-workspace").waitFor({state:"visible"});
  await adminPage.locator("#recipe-book-edit").click();
  await adminPage.locator('[data-admin-pane="recipes"]').waitFor({state:"visible"});
  const lines=adminPage.locator("#admin-recipe-editor .admin-item-line");
  await lines.first().waitFor();
  assert.equal(await lines.count(),1);
  await adminPage.getByRole("button",{name:"Image for Virgin Mojito",exact:true}).click();
  await adminPage.getByLabel("Upload recipe photo (JPG, PNG or WebP)").setInputFiles(path.join(root,"recipe-photos/rob-roy.jpg"));
  await adminPage.getByRole("button",{name:"Save image",exact:true}).click();
  await adminPage.locator("#admin-recipe-editor .admin-form-actions .raga-save-notice").filter({hasText:/^\u2713 Saved$/}).waitFor();
  assert.equal(photoSave.fingerprint,"52:12");
  assert.match(photoSave.data,/^data:image\/jpeg;base64,/);
  await openSidebarTarget(adminPage,'.ops-side-nav [data-ops-target="open-menu-group"]');
  await selectWorkspaceTab(adminPage,"open-mocktails");
  await adminPage.locator("#recipe-catalogue").waitFor({state:"visible"});
  await adminPage.locator("#recipe-book-workspace").waitFor({state:"hidden"});
  const card=adminPage.locator("#recipe-results .recipe-card").filter({hasText:"Virgin Mojito"});
  await card.waitFor();
  assert.equal(await card.getByText("Glassware",{exact:true}).count(),1,"Selected mocktail displays the stored recipe");
  assert.equal(await card.getByText("Garnish",{exact:true}).count(),1);
  assert.match(await card.innerText(),/Highball glass/);
  assert.match(await card.innerText(),/Lime wedge/);
  assert.equal(await card.locator(".drink-recipe-details").count(),1,"The recipe appears in the same selected card");
  assert.equal(await card.locator("img").count(),1);
  assert.equal(await card.locator("a").count(),0);
  await openSidebarTarget(adminPage,'.ops-side-nav [data-ops-target="open-admin-studio"]');
  await adminPage.getByRole("searchbox",{name:"Search settings"}).waitFor();
  await adminPage.getByRole("navigation",{name:"Settings groups"}).getByLabel("Settings section",{exact:true}).selectOption({label:"Appearance"});
  await adminPage.locator("#admin-po-navigation").selectOption("wizard");
  assert.equal(await adminPage.locator("#admin-po-theme").count(),0,"Theme picker is removed");
  await adminPage.locator("#admin-po-save-appearance").click();
  await adminPage.locator("#admin-po-save-appearance + .raga-save-notice").filter({hasText:/^\u2713 Saved$/}).waitFor();
  assert.deepEqual(appearance,{navigation:"wizard",theme:"gold"});
  await openPurchaseTab(adminPage,"open-po");
  await adminPage.locator('#po-form[data-po-navigation="wizard"]').waitFor();
  assert.equal(await adminPage.locator("html").getAttribute("data-po-theme"),"gold");
  assert.equal(await adminPage.locator("#po-build-tabs").isVisible(),false);
  await adminPage.locator("#po-b").fill("25");
  await adminPage.locator('.meal-track [data-page="shared"]').click();
  await adminPage.locator("#po-live-main").waitFor();
  assert.equal(await adminPage.locator("#po-ribbon").isVisible(),false);
  await adminPage.locator('.meal-track [data-page="event"]').click();
  assert.equal(await adminPage.locator("#po-b").inputValue(),"25");
  await openSidebarTarget(adminPage,'.ops-side-nav [data-ops-target="open-admin-studio"]');
  await adminPage.getByRole("searchbox",{name:"Search settings"}).waitFor();
  await adminPage.getByRole("navigation",{name:"Settings groups"}).getByLabel("Settings section",{exact:true}).selectOption({label:"Appearance"});
  await adminPage.locator("#admin-po-navigation").selectOption("workbench");
  assert.equal(await adminPage.locator("#admin-po-theme").count(),0,"Theme picker is removed");
  await adminPage.locator("#admin-po-save-appearance").click();
  await adminPage.locator("#admin-po-save-appearance + .raga-save-notice").filter({hasText:/^\u2713 Saved$/}).waitFor();
  await openPurchaseTab(adminPage,"open-po");
  await adminPage.locator("#po-ribbon").waitFor();
  assert.equal(await adminPage.locator("html").getAttribute("data-po-theme"),"gold");
  await adminPage.locator("#po-b").fill("20");
  await adminPage.locator('.meal-track [data-page="combined"]').click();
  await adminPage.locator("#po-live-main").waitFor();
  assert.equal(await adminPage.locator("#po-ribbon").isVisible(),false);
  assert.equal(await adminPage.locator("#po-form").evaluate(n=>n.classList.contains("po-expanded-review")),true);
  await adminPage.getByRole("button",{name:"Edit event",exact:true}).click();
  assert.equal(await adminPage.locator("#po-b").inputValue(),"20");
  // Supplier records and their price list now have a dedicated workspace.
  await openSidebarTarget(adminPage,"#ops-resource-link");
  await resourceTab("ops-suppliers-link").click();
  await adminPage.locator('[data-directory-tab="po_supplier_prices"]').click();
  const uploadPanel=adminPage.locator("#admin-price-import");
  await uploadPanel.waitFor({state:"visible"});
  if(await uploadPanel.getAttribute("open")===null)await uploadPanel.locator(":scope > summary").click();
  assert.notEqual(await uploadPanel.getAttribute("open"),null,"Supplier upload panel is expanded independently of its nested field guide");
  const xlsx=execFileSync("python3",["-c",[
    "import io,sys,zipfile",
    "out=io.BytesIO()",
    "files={",
    "'xl/workbook.xml':'<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><sheets><sheet name=\"Price List\" sheetId=\"1\" r:id=\"rId1\"/></sheets></workbook>',",
    "'xl/_rels/workbook.xml.rels':'<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Target=\"worksheets/sheet1.xml\"/></Relationships>',",
    "'xl/worksheets/sheet1.xml':'<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><sheetData><row r=\"1\"><c r=\"A1\" t=\"inlineStr\"><is><t>Catalog prices</t></is></c></row><row r=\"2\"><c r=\"A2\" t=\"inlineStr\"><is><t>Description</t></is></c><c r=\"B2\" t=\"inlineStr\"><is><t>Net Price</t></is></c></row><row r=\"3\"><c r=\"A3\" t=\"inlineStr\"><is><t>Still Water</t></is></c><c r=\"B3\"><v>9.25</v></c></row><row r=\"4\"><c r=\"A4\" t=\"inlineStr\"><is><t>No master item</t></is></c><c r=\"B4\"><v>7</v></c></row></sheetData></worksheet>'}",
    "with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:",
    " for name,content in files.items(): z.writestr(name,content)",
    "sys.stdout.buffer.write(out.getvalue())"
   ].join("\n")]);
  await adminPage.getByLabel("Choose Excel or CSV",{exact:true}).setInputFiles({name:"Supplier Prices.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:xlsx});
  await adminPage.getByText("Check the detected header row and column matches.",{exact:true}).waitFor();
  assert.equal(await adminPage.getByLabel("Header row",{exact:true}).inputValue(),"2");
  assert.equal(await adminPage.getByLabel("Item Name column",{exact:true}).inputValue(),"0");
  await adminPage.getByLabel("Default source").selectOption("vendor:19");
  await adminPage.getByLabel("Default price basis").selectOption("Pack");
  await adminPage.getByRole("button",{name:"Review price changes",exact:true}).click();
  await adminPage.getByText("Update existing",{exact:true}).waitFor();
  await adminPage.getByText(/Ingredient not matched/).waitFor();
  await adminPage.getByRole("button",{name:"Apply 1 selected price",exact:true}).click();
  await adminPage.locator("#admin-price-import-status, [data-admin-pane=vendors] .raga-save-notice").filter({hasText:/^\u2713 Saved$/}).first().waitFor();
  assert.deepEqual(priceRequest.rows,[{ingredientId:"54",source:"vendor:19",basis:"Pack",price:9.25}]);
  await verifyPlanningHandoff(adminPage,"http://127.0.0.1:"+server.address().port);
  await verifyLiveAcceptance(context,"http://127.0.0.1:"+server.address().port);
  await context.close();
  console.log("Live Split browser smoke test passed");
 }finally{await browser.close();}
}

// Exercise the deployed Event Sheet renderer itself, not just its Planning link.
// A populated source-menu element and Office to Arrange table reproduce the
// production table-shadowing defect. Use synthetic data only.
async function verifySingleMenuEditor(context){
 const {buildLocalMenuAssets}=await import("../../../scripts/menu-local-build.mjs");
 buildLocalMenuAssets();
 const {MENU_LOCAL_ASSETS}=await import("../../../scripts/menu-local-assets.generated.mjs");
 const {localMenuResponse}=await import("../../../scripts/menu-local-route.mjs");
 const origin="http://127.0.0.1:8787",p=await context.newPage();p.setDefaultTimeout(12000);
 p.on("pageerror",e=>console.log("Single menu editor error:",e.message));
 try{
  // Use the actual isolated renderer asset builder on a fully intercepted loopback origin.
  // No app server, remote endpoint or persisted event is touched.
  await p.route(origin+"/**",async route=>{
   const url=new URL(route.request().url());
   if(url.pathname.startsWith("/__menu-local/")){
    const response=localMenuResponse(new Request(url),MENU_LOCAL_ASSETS);
    return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
   }
   if(url.pathname==="/qa-menu")return route.fulfill({contentType:"text/html",body:'<!doctype html><body><div id="qa-mount"></div></body>'});
   const name=url.pathname.slice(1);
   if(/^[a-z0-9-]+\.mjs$/.test(name)&&fs.existsSync(path.join(root,name)))return route.fulfill({contentType:"text/javascript",body:fs.readFileSync(path.join(root,name))});
   return route.fulfill({status:404,body:"Not found"});
  });
  await p.goto(origin+"/qa-menu");
  await p.evaluate(async()=>{
   const {openIntegratedRenderer}=await import("/menu-renderer-direct.mjs");
   const dish={id:"qa-dish",name:"QA dish",category:"Sample",dietaryType:"vegetarian",allergens:["Milk"],mayContain:[]};
   const extra={...dish,id:"qa-extra",name:"QA extra",category:"Dessert",allergens:[]};
   const draft={format:"po-raga-renderer-preview-v1",printApproval:false,sourceRevision:1,draftRevision:0,snapshot:{format:"ragasaan-event-v2",title:"QA menu",name:"QA menu",date:"2026-12-10",venue:"Sample Hall",sessions:[{id:"lunch",name:"Lunch",serviceMode:"Buffet",time:"12:00"},{id:"dinner",name:"Dinner",serviceMode:"Plated Service",time:"19:00"}],items:[{...dish,sessionId:"lunch",menuCourse:"Other"}]},catalog:{items:[dish,extra]},liveSave:false};
   window.qaEditor=await openIntegratedRenderer(async()=>draft,window,async()=>{throw Error("Unexpected test save");},{menuBuildOnly:true,mount:document.getElementById("qa-mount")});
  });
  const iframe=p.frameLocator("iframe[title='Isolated Menu Studio draft editor']");
  const compact=iframe.locator("#lab-compact-menu");await compact.waitFor({state:"visible"});
  assert.equal(await iframe.locator("#lab-advanced-menu").isVisible(),false);
  assert.equal(await iframe.locator("#lab-summary-editor-slot").isVisible(),false);
  assert.equal(await compact.locator(".lab-card-session").count(),2);
  const lunch=compact.locator('.lab-card-session[data-meal-kind="lunch"]');
  assert.match(await lunch.innerText(),/QA dish/);
  await lunch.getByLabel("Lunch time").fill("12:30");assert.equal(await lunch.getByLabel("Lunch time").inputValue(),"12:30");
  await lunch.getByLabel("Add dish to Other · Lunch").or(lunch.getByLabel("Add dish to Single Menu · Lunch")).click();
  await lunch.getByLabel("Dish category").selectOption("Dessert");await lunch.getByRole("option",{name:/QA extra/}).click();
  assert.match(await lunch.innerText(),/QA extra/);
  await compact.getByRole("button",{name:"Select dishes",exact:true}).click();await compact.getByLabel("Select visible dishes").click();
  await compact.getByLabel("Printed category heading",{exact:true}).fill("QA heading");await compact.getByLabel("Apply printed category heading").click();
  assert.equal(await compact.getByRole("button",{name:"Done selecting",exact:true}).isVisible(),true);assert.match(await compact.locator(".lab-compact-bulk").innerText(),/0 selected/);
  console.log("Single-section Event Sheet menu editor: real renderer acceptance passed");
 }finally{await p.close();}
}

async function verifyLiveAcceptance(context,base,{counterOnly=false}={}){
 const page=await context.newPage();page.setDefaultTimeout(8000);
 if(counterOnly){page.on("console",m=>{if(m.type()==="error"&&/Content Security Policy|event-sheet-reference/.test(m.text()))console.log("Preview console:",m.text());});page.on("requestfailed",r=>{if(r.url().includes("event-sheet-reference"))console.log("Preview stylesheet failed:",r.failure());});}
 try{
  await page.route(base+"/acceptance-harness.html",route=>route.fulfill({contentType:"text/html",...(counterOnly?{headers:{"Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}}:{}),body:'<!doctype html><html><head><link rel="stylesheet" href="/operations-workspaces.css">'+(counterOnly?'<link rel="stylesheet" href="/operations-theme.css">':'')+'</head><body'+(counterOnly?' class="ops-unified"':'')+'><main id="workspace"><button id="open-stock">Ops UNIT Prep</button><button id="open-ops-kitchen">Kitchen Dept</button><section id="ops-event-workspace"></section><section id="ops-kitchen-workspace" hidden></section><section id="ops-dispatch-workspace" hidden></section></main></body></html>'}));
  await page.goto(base+"/acceptance-harness.html");
  await page.evaluate(async()=>{
   const {mountOperationsWorkspaces}=await import("/operations-workspaces.mjs");
   const $=id=>document.getElementById(id),profile={role:"Admin",username:"acceptance"};
   const sessions=[{name:"Lunch",pax:100,hall:"Main Hall",style:"Buffet",pack:"Full"}];
   const e={id:"acceptance-event",no:"QA-1",title:"QA event",date:"2026-12-10",venue:"Sample Hall",hall:"Main Hall",sessions,planner:"QA Planner"};
   const sheet={ok:true,source:{sessions,serviceCatalogue:["Buffet","Buffet Multi","Thali","Live Station","Plated Service","Bowl Food","Canapé","Mixed","Other"].map(id=>({id,label:id})),bookings:[{type:"Drinks",supplier:"QA supplier",status:"Assigned"}]},sheet:{revision:1,status:"Draft",plannerApproved:false,clientApproved:false,data:{eventType:"Wedding",menus:[{session:"Lunch",course:"Single Menu",servingType:"Buffet",time:"12:00",dishes:["Sample dish"]}],seating:[],floorFixtures:[],floorAttachments:[]}}};
   const yellow={ok:true,eventId:e.id,editable:true,items:[{id:"YEL-1",name:"Acceptance tray",category:"Accessories",unit:"Each"}],sessions,quantities:[{itemId:"YEL-1",session:"Lunch",quantity:4,revision:1}],handover:{status:"Draft"}};
   const showWorkspace=id=>{for(const name of ["ops-event-workspace","ops-kitchen-workspace","ops-dispatch-workspace"])$(name).hidden=name!==id;};
   const call=async(path,method="GET")=>{
    if(method!=="GET")throw Error("Unexpected mutation in acceptance fixture: "+path);
    if(path==="/api/ops/events")return {ok:true,events:[e]};
    if(path==="/api/drinks-packages")return {ok:true,canSelect:true,revision:1,requests:[],packages:[{id:"qa-soft",name:"QA soft package",type:"soft",enabled:true,groups:[{id:"soft-drinks",name:"Soft drinks",kind:"product",fixed:true,limit:null,choices:[{id:"qa-lemonade",label:"QA lemonade"}]},{id:"optional",name:"Optional choices",kind:"product",fixed:false,limit:1,choices:[{id:"water",label:"QA water"}]}]},{id:"qa-alternate",name:"QA alternate package",type:"soft",enabled:true,groups:[{id:"soft-drinks",name:"Soft drinks",kind:"product",fixed:true,limit:null,choices:[{id:"qa-cola",label:"QA cola"}]}]}]};
    if(path==="/api/drinks-packages/event/"+e.id)return {ok:true,revision:1,event:{sessions:["Lunch"]},draft:{selection:{soft:[{session:"Lunch",packageId:"qa-soft",selected:{},mixersRequired:false}],special:[]}},packageRows:[]};
    if(path==="/api/ops/event-sheet/create/options")return {canCreate:true,venues:[],revision:1};
    if(path==="/api/ops/event-sheet/"+e.id)return sheet;
    if(path.startsWith("/api/ops/event-sheet/copy-sources"))return {sources:[]};
    if(path.startsWith("/api/ops/menu/dishes?"))return {available:true,items:[]};
    if(path.startsWith("/api/ops/menu/linked?"))return {linked:false,menus:[]};
    if(path.startsWith("/api/ops/menu/saved-draft?"))return {ok:true,sourceRevision:1,revision:0,saved:null,locked:false};
    if(path.startsWith("/api/ops/menu/designer-handoff?"))return {source:{revision:1,saved:true,status:"Draft"},readyForDesignerDraft:false,printApproval:false,issues:[{code:"NO_MATCHED_DISHES"}]};
    if(path==="/api/ops/kitchen-requirements/"+e.id)return {ok:true,eventId:e.id,revision:1,rows:[],linked:[{id:"YEL-1",zone:"YELLOW",name:"Acceptance tray",unit:"Each",qty:4,source:"Yellow Zone"}],editable:true,catalogue:[{id:"YEL-1",zone:"YELLOW",name:"Acceptance tray",unit:"Each",category:"Accessories"}],sessions,hall:e.hall};
    if(path.startsWith("/api/ops/venue-prep/"))return {fullHire:false};
    if(path.startsWith("/api/ops/finance/extras?"))return {extras:[]};
    if(path.startsWith("/api/ops/kitchen/mise-en-place?"))return {canEdit:true,planningRevision:1,items:[{id:"YEL-1",zone:"YELLOW",name:"Acceptance tray",department:"Accessories",unit:"Each"}],events:Array.from({length:9},(_,i)=>({id:"mise-"+i,no:"MISE-"+(i+1),date:e.date,venue:e.venue,sessions:["Lunch"],cells:{},completed:false,stale:false,revision:0}))};
    if(path.startsWith("/api/ops/blue-zone?"))return {ok:true,week:"2026-12-07",events:[e],rows:[],catalog:[],canEdit:true};
    if(path.startsWith("/api/ops/yellow/week?"))return {ok:true,canEdit:true,events:[e],categories:["Accessories"],rows:[{id:"YEL-1",name:"Acceptance tray",category:"Accessories",source:"Kitchen",unit:"Each",events:{[e.id]:{qty:4}}}]};
    if(path==="/api/ops/yellow/event/"+e.id)return yellow;
    if(path.startsWith("/api/ops/warehouse/finance-extras?"))return {rows:[]};
    throw Error("Optional fixture endpoint unavailable: "+path);
   };
   const ops=mountOperationsWorkspaces({call,$,getProfile:()=>profile,say:()=>{},navigate:()=>{},showWorkspace,canEventTask:task=>["drinks-po","cclg","remove-event","finance"].includes(task),openEventTask:async(task,event)=>{window.lastPOTask={task,id:event.id};}});
   window.acceptance={ops,showWorkspace,eventId:e.id};
   await ops.open("event",e.id);
  });
  const popup=page.locator("dialog[open][aria-labelledby='raga-error-title']");
  assert.equal(await popup.count(),0,await popup.count()?await popup.innerText():"Event Sheet render must not open an error dialog");
  if(counterOnly){
   await selectEventSection(page,"staffing");
   assert.equal(await page.locator('[data-doc-section="orders"]').isVisible(),true,"Operations includes purchase orders");
   assert.equal(await page.locator('[data-doc-section="information"]').isVisible(),false,"Details stays hidden in Operations");
   await selectEventSection(page,"details");
   assert.equal(await page.locator('[data-doc-section="itinerary"]').isVisible(),true,"Details includes itinerary");
   assert.equal(await page.locator('[data-doc-section="orders"]').isVisible(),false);
   const liveMode=page.locator('[data-event-preview-mode="live"]');
   assert.equal(await liveMode.getAttribute('aria-pressed'),'true');
   const headline=page.locator('.live-paper-heading h2'),liveName=page.locator('[name="eventTitle"]');
   assert.ok(await headline.isVisible(),"Live document heading must be visible");
   const originalTitle=await liveName.inputValue();
   await liveName.fill("Inline event test");
   assert.equal(await headline.innerText(),"Inline event test");
   await liveName.fill(originalTitle);
   assert.equal(await page.locator('.ops-event-live-preview').isVisible(),false);
   const split=page.locator('[data-event-preview-mode="split"]');
   await split.click();
   const preview=page.locator(".ops-event-live-preview");
   await preview.waitFor({state:"visible"});
   const frame=preview.locator("iframe");
   await frame.locator("xpath=..").waitFor();
   await page.waitForFunction(()=>document.querySelector(".ops-event-live-preview iframe")?.srcdoc.includes("LIVE REFERENCE PREVIEW"));
   assert.equal(await frame.getAttribute("sandbox"),"allow-same-origin");
   const documentFrame=page.frameLocator(".ops-event-live-preview iframe"),title=documentFrame.locator("h1");
   await title.waitFor();
   await page.waitForFunction(()=>{const f=document.querySelector(".ops-event-live-preview iframe"),h=f?.contentDocument?.querySelector("h1");return h&&f.contentWindow.getComputedStyle(h).backgroundColor==="rgb(213, 197, 160)";},{},{timeout:8000});
   assert.equal(await title.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(213, 197, 160)","CSP permits styled gold header");
   assert.equal(await title.evaluate(el=>getComputedStyle(el).fontSize),"18px","Readable unscaled document");
   const shell=page.locator(".ops-event-fixed-shell"),separator=page.getByRole("separator",{name:"Resize Event Sheet preview"});
   await separator.waitFor({state:"visible"});
   const initial=Number(await separator.getAttribute("aria-valuenow"));
   const box=await separator.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+25);await page.mouse.down();await page.mouse.move(box.x-70,box.y+25,{steps:5});await page.mouse.up();
   assert.ok(Number(await separator.getAttribute("aria-valuenow"))>initial,"Pointer adjusts preview width");
   const enlarged=Number(await separator.getAttribute("aria-valuenow"));await separator.focus();await page.keyboard.press("ArrowRight");assert.ok(Number(await separator.getAttribute("aria-valuenow"))<enlarged,"Keyboard adjusts preview width");
   assert.equal(await shell.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(" ").length),3,"Editor, divider and preview below the ribbon");
   const ribbon=page.locator(".ops-event-fixed-nav");
   const layout=await ribbon.evaluate(nav=>{
    const panel=nav.parentElement.querySelector(".ops-event-fixed-content");
    return {width:nav.offsetWidth,editorWidth:panel.offsetWidth,
     groups:[...nav.querySelectorAll(".raga-event-groups button:not([hidden])")].map(b=>b.textContent),
     active:nav.querySelector('.raga-event-groups button[aria-pressed="true"]')?.textContent};
   });
   assert.ok(layout.width>=layout.editorWidth,"Navigation spans the editor");
   assert.deepEqual(layout.groups,["Overview","Details","Menu & Client","Operations","Finance"]);
   assert.ok(layout.active,"Selected group is highlighted");
   const editor=page.locator(".ops-event-fixed-content").first();assert.ok((await editor.boundingBox()).width>=450,"Editor remains readable");
   const remove=page.locator(".ops-event-preview-tools [data-ops-action='event-workspace-task:remove-event']");
   await remove.click();assert.deepEqual(await page.evaluate(()=>window.lastPOTask),{task:"remove-event",id:"acceptance-event"},"Removal opens existing permission-gated review");
   await page.locator('[data-event-preview-mode="preview"]').click();assert.equal(await editor.isVisible(),false);assert.equal(await preview.isVisible(),true);
   await page.locator('[data-event-preview-mode="split"]').click();assert.equal(await editor.isVisible(),true);
   await page.setViewportSize({width:800,height:900});await separator.waitFor({state:"hidden"});assert.equal(await preview.isVisible(),true);
   await page.setViewportSize({width:1600,height:900});await separator.waitFor({state:"visible"});

   const name=page.locator('[name="eventTitle"]');
   await name.fill("Preview update only");
   await page.waitForFunction(()=>document.querySelector(".ops-event-live-preview iframe")?.srcdoc.includes("Preview update only"));
   await name.fill("QA event");
   await selectEventSection(page,"details");
   assert.equal(await name.inputValue(),"QA event","Section navigation retains the live event draft");
   // The session table is under the Meal / Session & Guests tile.
   await selectEventSection(page,"details");
   const mirror=page.locator(".ops-meal-session-table [data-event-package-mirror]");
   await mirror.waitFor({state:"visible"});
   await page.waitForFunction(()=>document.querySelector(".ops-event-live-preview iframe")?.srcdoc.includes("QA soft package · Draft — not approved"));
   await mirror.selectOption("soft:qa-alternate");
   await page.waitForFunction(()=>{const h=document.querySelector(".ops-event-live-preview iframe")?.srcdoc||"";return h.includes("QA alternate")&&h.includes("QA cola")&&!h.includes("QA lemonade");});
   await mirror.selectOption("");
   await page.waitForFunction(()=>{const h=document.querySelector(".ops-event-live-preview iframe")?.srcdoc||"";return h.includes("No Drinks · Not selected")&&!h.includes("QA cola");});
   await mirror.selectOption("soft:qa-soft");
   await page.waitForFunction(()=>document.querySelector(".ops-event-live-preview iframe")?.srcdoc.includes("QA lemonade"));
   await page.locator('[data-event-preview-mode="grid"]').click();
   assert.equal(await preview.isVisible(),false);
   const mealTable=page.locator(".ops-meal-session-table");
  // Exercise the actual Event Sheet meal counter controls with a real browser.
  const service=mealTable.locator('select[name="eventSessionStyle"]'),counters=mealTable.locator('input[name="mealCounters"]');
  await counters.waitFor({state:"visible"});
  for(const value of ["Buffet","Buffet Multi","Thali","Live Station"]){
   await service.selectOption(value);
   assert.equal(await counters.isEnabled(),true,value+" enables counters");
   assert.equal(await counters.inputValue(),"1",value+" defaults to one");
   assert.equal(await counters.evaluate(el=>el.required),true,value+" requires counters");
  }
  await counters.fill("4");
  assert.equal(await counters.evaluate(el=>el.checkValidity()),true);
  await counters.fill("1.5");
  assert.equal(await counters.evaluate(el=>el.checkValidity()),false,"Fractional counter quantities are invalid");
  await counters.fill("4");
  for(const value of ["Plated Service","Bowl Food","Canapé","Mixed","Other",""]){
   await service.selectOption(value);
   assert.equal(await counters.isEnabled(),false,value+" disables counters");
   assert.equal(await counters.inputValue(),"",value+" clears stale counter quantity");
  }
  await service.selectOption("Buffet");
  assert.equal(await counters.inputValue(),"1","Counter quantity resets when eligible service is reselected");
   // Check actual popup styles under the same restrictive CSP as the live app.
   await page.evaluate(async()=>{
    const {renderFoodGuestPreview,foodCardTheme,makeDrinkRecipeCard,mountFoodRecipeBook}=await import("/food-recipe-ui.mjs");
    const {openEventSheetPrint}=await import("/event-seating-ui.mjs");
    const guest=document.createElement("button");guest.id="qa-guest-print";guest.textContent="Guest card test";
    guest.onclick=()=>renderFoodGuestPreview(window.open("","_blank"),{title:"QA guest card",dishes:[{section:"Lunch",name:"Sample dish"}]},foodCardTheme({title:"QA guest card"},"Sapphire"));
    document.body.append(guest);
    const drink=makeDrinkRecipeCard({name:"QA drink",category:"Mocktails",ingredients:[{name:"Lime juice",qty:20,unit:"ml"}],glassware:[{name:"Highball",qty:1,unit:"each"}],garnish:[]});drink.id="qa-drink-recipe";document.body.append(drink);
    const mockRoot=document.createElement("div");mockRoot.id="qa-food-menu";for(const [tag,id] of [["div","recipe-drinks-panel"],["div","recipe-food-panel"],["div","food-recipe-results"],["input","food-recipe-filter"],["div","food-recipe-count"]]){const n=document.createElement(tag);n.id=id;mockRoot.append(n);}document.body.append(mockRoot);
    const mockBook=mountFoodRecipeBook({$:id=>document.getElementById(id),say:()=>{},call:async p=>p.startsWith("/api/menu/food-catalog")?{total:1,dishAccess:{canAdd:true},items:[{id:"qa1",name:"QA dish",category:"Sample",allergens:[],mayContain:[]}]}:{canEdit:true,menus:[{code:"qa-menu",title:"QA menu",dishes:[{entryId:"qa-entry",name:"QA dish",section:"Lunch",dishId:"qa1",matchStatus:"Exact Match",revision:1}]}]}});
    await mockBook.open();
    for(const kind of ["planner","client","venue","operations","staffing","hall-setup","drinks-package"]){
     const b=document.createElement("button");b.id="qa-print-"+kind;b.textContent="Test print "+kind;
     b.onclick=()=>openEventSheetPrint(kind,{id:"qa",no:"QA",title:"QA event",date:"2026-12-10",venue:"Sample Hall",sessions:[{name:"Lunch",pax:100,hall:"Main Hall",style:"Buffet"}]},{revision:1,status:"Final",plannerApproved:true,clientApproved:true,data:{}},window.open("","_blank"));document.body.append(b);
    }
   });
   const guestOpened=page.waitForEvent("popup");await page.locator("#qa-guest-print").click();const guest=await guestOpened;
   await guest.locator("main").waitFor();await guest.waitForFunction(()=>!document.querySelector("button")?.disabled||document.querySelector(".food-print-status")?.textContent,{},{timeout:10000});assert.equal(await guest.locator("button").isEnabled(),true,await guest.locator(".food-print-status").textContent());
   assert.equal(await guest.locator("main").evaluate(el=>getComputedStyle(el).borderTopStyle),"double");
   assert.equal(await guest.locator("main").evaluate(el=>getComputedStyle(el).color),"rgb(37, 78, 134)");
   assert.equal(await guest.locator('link[href$="/food-card-print.css"]').count(),1);await guest.close();
   assert.match(await page.locator("#qa-drink-recipe").innerText(),/Lime juice\s+20 ml/);assert.match(await page.locator("#qa-drink-recipe").innerText(),/Garnish\s+Not recorded/);
   const recipeOpened=page.waitForEvent("popup");await page.locator("#qa-drink-recipe button").click();const recipe=await recipeOpened;
   await recipe.waitForFunction(()=>document.querySelector("button")&&!document.querySelector("button").disabled||document.querySelector(".food-print-status")?.textContent,{},{timeout:10000});assert.equal(await recipe.locator("button").isEnabled(),true,await recipe.locator(".food-print-status").textContent());
   assert.match(await recipe.locator(".drink-recipe-card").innerText(),/Lime juice\s+20 ml/);
   assert.equal(await recipe.locator(".drink-recipe-card").evaluate(el=>getComputedStyle(el).borderTopWidth),"1px");await recipe.close();
   const food=page.locator("#qa-food-menu .catalogue-preview");
   assert.equal(await food.locator("details.food-menu-collection").evaluate(el=>el.open),false);
   assert.equal(await food.locator(".catalogue-food-card").evaluate(el=>el.nextElementSibling.matches("details.food-menu-collection")),true);
   await food.getByRole("button",{name:"Match dishes ↓"}).click();assert.equal(await food.locator("details.food-menu-collection").evaluate(el=>el.open),true);
   for(const kind of ["planner","client","venue","operations","staffing","hall-setup","drinks-package"]){
    const opened=page.waitForEvent("popup");await page.locator("#qa-print-"+kind).click();const doc=await opened;
    await doc.getByRole("button",{name:"Print",exact:true}).waitFor();
    await doc.waitForFunction(()=>/Saved document preview|could not load/.test(document.querySelector(".document-status")?.textContent||""),{},{timeout:10000});assert.equal(await doc.locator(".document-status").textContent(),"Saved document preview");
    assert.equal(await doc.locator("h1").evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(20, 44, 67)",kind+" print document uses themed heading");
    assert.equal(await doc.locator('link[href$="/event-document-print.css"]').count(),1);
    assert.equal(await doc.getByRole("button",{name:"Print",exact:true}).isEnabled(),true);
    await doc.emulateMedia({media:"print"});assert.equal(await doc.locator(".document-toolbar").isVisible(),false);await doc.close();
   }
   await page.evaluate(async()=>{
    const {eventMenuSummaryMarkup}=await import("/menu-event-summary.mjs");
    const sessions=[{id:"l",name:"Lunch",serviceMode:"Plated Service",courseServices:{Starter:"Buffet","Main Course":"Plated Service"},time:"12:00"}];
    const items=[{sessionId:"l",name:"QA prawn",menuCourse:"Starter",dietaryType:"unspecified",allergens:["Crustaceans","Gluten"],mayContain:["Sesame"]},{sessionId:"l",name:"QA rice",menuCourse:"Starter",dietaryType:"vegan",allergens:[],mayContain:[]},{sessionId:"l",name:"QA main",menuCourse:"Main Course",dietaryType:"vegetarian",allergens:["Milk"],mayContain:[]}];
    const root=document.createElement("div");root.id="qa-compact-allergens";root.innerHTML=eventMenuSummaryMarkup({ok:true,sourceRevision:1,revision:1,saved:{sourceRevision:1,printApproval:false,snapshot:{sessions,items}}},1,"",null,{reference:true});
    document.querySelector("#ops-event-workspace").append(root);
   });
   const compact=page.locator("#qa-compact-allergens");
   assert.deepEqual(await compact.locator(".reference-menu-course>h5").allTextContents(),["Starter · Buffet","Main Course · Plated Service"]);
   const firstDish=compact.locator(".reference-menu-dish").first(),firstLine=firstDish.locator(".ops-allergen-line");
   assert.equal(await firstLine.innerText(),"Crustaceans, Gluten · MC: Sesame");
   assert.equal(await firstLine.locator(".ops-menu-declared").evaluate(el=>getComputedStyle(el).display),"inline");
   assert.equal(await firstLine.locator(".ops-menu-may").evaluate(el=>getComputedStyle(el).display),"inline");
   assert.equal(await firstLine.locator(".ops-menu-declared").evaluate(el=>getComputedStyle(el).color),"rgb(160, 0, 0)");
   assert.equal(await firstLine.locator(".ops-menu-may").evaluate(el=>getComputedStyle(el).color),"rgb(128, 85, 0)");
   assert.equal(await compact.locator(".reference-menu-dish").nth(1).locator(".ops-menu-may").count(),0);
   assert.match(await compact.locator(".ops-allergen-legend").innerText(),/Blank MC = no entries recorded/);
   assert.doesNotMatch(await firstDish.innerText(),/Buffet|Plated Service/);
   await compact.evaluate(el=>el.remove());
   console.log("Compact course headings and inline allergen/MC in Chromium: passed");
   console.log("Food Menu guest and Event Sheet saved print styling: Chromium acceptance passed");
   await verifySingleMenuEditor(context);
   console.log("Event Sheet meal counter controls: Chromium acceptance passed");
   return;
  }
  await selectEventSection(page,"details");
  const office=page.locator("#ops-event-workspace .ops-reference-office");
  await office.waitFor({state:"attached"});
  assert.match(await office.innerText(),/Office to Arrange/);
  assert.match(await office.innerText(),/QA supplier/);
  const allocationTable=office.locator(".ops-office-allocation-table");
  assert.equal(await allocationTable.count(),1);
  assert.equal(await allocationTable.locator("input,select,textarea").count(),0,"Office allocations are read-only");
  assert.match(await allocationTable.innerText(),/CCLG/);
  const openDrinks=allocationTable.getByRole("button",{name:"Open Drinks PO: Drinks",exact:true});
  await openDrinks.click();
  assert.deepEqual(await page.evaluate(()=>window.lastPOTask),{task:"drinks-po",id:"acceptance-event"});
  assert.equal(await allocationTable.getByRole("button",{name:/Open Ice PO/}).count(),0,"Unavailable PO tasks remain plain text");
  assert.equal(await page.locator(".ops-po-status-table [data-ops-action='event-workspace-task:drinks-po']").count(),2,"Purchase Orders and Office share the same permitted shortcut");

  const overview=page.locator(".ops-reference-overview");
  assert.equal(await overview.locator(":scope > .ops-reference-card").count(),3,"Event Details has three separate boxes");
  assert.deepEqual(await overview.locator(":scope > .ops-reference-card > h4").allTextContents(),["Event Information","Contact Details","Office to Arrange"]);
  const contacts=overview.locator(".ops-reference-contacts");
  assert.equal(await contacts.locator('[name="eventDayName"],[name="eventDayPhone"],[name="eventVenueContactName"],[name="eventVenueContactPhone"],[name="eventClientContactName"],[name="eventClientContactPhone"]').count(),6,"All contact fields are in the middle box");
  assert.equal(await overview.locator(":scope > .ops-office-extras").count(),0,"No separate full-width requirements section");
  assert.equal(await office.locator(".ops-office-extras [data-office-requirements]").count(),1,"Additional item editor is inside the Office box");
  assert.equal(await office.locator('textarea[name="plannerArrangeNote"]').count(),1,"Existing persisted planner note is inside Office");
  const plannerNote=office.getByRole("textbox",{name:"Co-Ordinator to Arrange",exact:true});
  await plannerNote.waitFor({state:"visible"});
  assert.equal(await plannerNote.isEditable(),true,"Free-text Office note is editable for the coordinator");
  await selectEventSection(page,"details");
  const mealTable=page.locator(".ops-meal-session-table"),mirror=mealTable.locator("[data-event-package-mirror]");
  await mirror.waitFor({state:"visible"});
  assert.equal(await mirror.isEnabled(),true,"Planner package selector must be usable, not a hidden clone");
  assert.equal(await mirror.inputValue(),"soft:qa-soft");
  assert.equal(await mirror.locator('option[value="soft:qa-alternate"]').count(),1,"Catalogue alternatives are available");
  await mirror.selectOption("soft:qa-alternate");
  assert.equal(await mirror.inputValue(),"soft:qa-alternate");
  assert.equal(await mealTable.locator('[data-bev-select-cell],.dp-selected-drinks,button[aria-label^="Choose drinks for"]').count(),0,"Meal table has no beverage editing or copied item summary");
  const drinksSection=page.locator('[data-doc-section="drinks"]');
  await drinksSection.locator(".dp-drinks-actions").waitFor({state:"attached"});
  assert.match(await drinksSection.locator(".dp-selected-drinks").textContent(),/QA cola/,"Changing visible package selector refreshes Drinks item list");
  await mirror.selectOption("soft:qa-soft");
  assert.match(await drinksSection.locator(".dp-selected-drinks").textContent(),/QA lemonade/,"Switching back restores the original package");
  // The Drinks section is inactive while the Event Details tab is selected.
  // Exercise the actual navigation and editor rather than counting hidden roles.
  await selectEventSection(page,"drinks");
  await drinksSection.waitFor({state:"visible"});
  const chooseDrinks=drinksSection.getByRole("button",{name:"Choose drinks for Lunch",exact:true});
  await chooseDrinks.waitFor({state:"visible"});
  assert.equal(await chooseDrinks.count(),1,"Exactly one beverage editor in the active Drinks section");
  assert.equal(await mealTable.isVisible(),false,"Meal table is inactive in Drinks view");
  await chooseDrinks.click();
  const beverageDialog=page.getByRole("dialog",{name:"Beverage selection",exact:true});
  await beverageDialog.waitFor({state:"visible"});
  await beverageDialog.getByRole("button",{name:"Close beverage selection",exact:true}).click();
  await beverageDialog.waitFor({state:"hidden"});
  assert.equal(await page.locator('[data-doc-section="sessions"] .dp-event-package-actions').count(),0,"Commercial actions belong to Drinks");
  await selectEventSection(page,"details");
  await overview.waitFor({state:"visible"});
  assert.equal(await drinksSection.isVisible(),false,"Drinks list is hidden in Event Details");
  await selectEventSection(page,"details");
  assert.equal(await mirror.isVisible(),true,"Package dropdown remains visible after navigation");
  await selectEventSection(page,"details");
   const officeRequirements=office.locator(".ops-office-extras [data-office-requirements][data-kitchen-requirements]");
   assert.equal(await officeRequirements.count(),1,"Additional requirements are edited once in the Event Sheet Office to Arrange section");
   assert.equal(await page.locator("#ops-event-workspace [data-kitchen-requirements]").count(),1,"No duplicate requirements editor on Event Sheet");
  assert.equal(await page.locator('#ops-event-workspace [data-ops-form="event"]').count(),1);
  const search=officeRequirements.getByRole("searchbox",{name:"Search item catalogue"});
  await search.fill("Acceptance tray");
  await officeRequirements.getByRole("button",{name:/Acceptance tray.*Yellow Zone/}).waitFor();
  assert.match(await officeRequirements.locator(".ops-office-suggestions").innerText(),/Yellow Zone: 4 Each/);
  await search.press("Escape");
  await selectEventSection(page,"menu");
  const food=page.locator('[data-doc-section="food"]');
  assert.equal(await food.locator(".ops-menu-source").count(),1,"One retained source form");
  // Menu Entry opens directly. This incomplete synthetic handoff must safely show the
  // existing dish-mapping recovery form rather than a broken or empty native editor.
  await food.locator(".ops-menu-source").waitFor({state:"visible"});
  await food.getByText("Select dishes and save the menu draft to open Menu Builder.",{exact:true}).waitFor();
  assert.equal(await food.locator(".ops-saved-menu-summary").isVisible(),false,"Recovery never overlaps the saved summary");
  assert.equal(await food.locator(".ops-event-pro-panel").isVisible(),true,"Editable view is the default");
  await food.getByRole("button",{name:"Saved summary",exact:true}).click();
  assert.equal(await food.locator(".ops-menu-source").isVisible(),false,"Source closes when returning to summary");
  assert.equal(await food.locator(".ops-event-pro-panel").isVisible(),false);
  assert.equal(await food.locator(".ops-saved-menu-summary").isVisible(),true);
  await food.getByRole("button",{name:"Menu entry",exact:true}).click();
  await food.locator(".ops-menu-source").waitFor({state:"visible"});
  assert.equal(await food.locator(".ops-saved-menu-summary").isVisible(),false);
  await food.getByRole("button",{name:"Saved summary",exact:true}).click();
  assert.equal(await food.locator(".ops-menu-source").isVisible(),false);
  await page.evaluate(async()=>{const {ops,showWorkspace,eventId}=window.acceptance;showWorkspace("ops-kitchen-workspace");await ops.open("kitchen",eventId);});
  const kitchen=page.locator("#ops-kitchen-workspace");
  const tiles=kitchen.locator(".ops-kitchen-dashboard");
  await tiles.waitFor();
  assert.deepEqual(await tiles.locator("option").allTextContents(),["Today","Exceptions","Mise en Place","Menu","Warehouse dispatch","Staffing","Van Schedule"]);
  assert.equal(await kitchen.locator(".ops-mise-zone-nav").count(),0);
  assert.equal(await kitchen.locator('[data-department-staffing],[data-kitchen-requirements]').count(),0);
  assert.doesNotMatch(await kitchen.innerText(),/Meal sessions \/ serving information/);
  await tiles.locator("select").selectOption("kitchen-mise");
  await kitchen.locator(".ops-mise-zone-nav").waitFor();
  assert.deepEqual(await kitchen.locator(".ops-mise-zone-nav option").allTextContents(),["All zones","Purple Zone","Green Zone","Yellow Zone"]);
  assert.equal(await kitchen.locator("[data-mise-en-place]").count(),1,"All zones shows the weekly Mise en Place overview");
   assert.equal(await kitchen.locator("[data-kitchen-requirements]").count(),0,"No duplicate requirements editor in the all-zones overview");
  const mise=kitchen.locator("[data-mise-en-place]"),matrix=mise.locator(".mise-week-table");
  await matrix.waitFor();
  assert.equal(await matrix.locator("thead th").count(),10,"Eight fixed event slots plus Item / Unit");
  assert.equal(await matrix.locator("thead th .ops-dispatch-event-no").last().innerText(),"MISE-8");
  await mise.getByRole("button",{name:"Next",exact:true}).click();
  assert.equal(await matrix.locator("thead th").count(),10);
  assert.equal(await matrix.locator("thead th[aria-hidden=true]").count(),7);
  assert.equal(await matrix.locator("thead th .ops-dispatch-event-no").innerText(),"MISE-9");
  assert.equal(await matrix.locator("tfoot input[type=checkbox]").count(),1);
  await mise.getByRole("button",{name:"Previous",exact:true}).click();
  assert.equal(await matrix.locator("thead th .ops-dispatch-event-no").count(),8);

  await kitchen.locator(".ops-mise-zone-nav select").selectOption("kitchen-dispatch:YELLOW");
  await kitchen.locator(".ops-yellow-dispatch").waitFor();
   assert.equal(await kitchen.locator("[data-kitchen-requirements][data-zone-filter=YELLOW]").count(),1,"Yellow Zone retains its zone-filtered operational requests");
   assert.equal(await kitchen.locator("[data-office-requirements]").count(),0,"Kitchen must not expose the Office requirements editor");
  assert.equal(await page.locator("#ops-dispatch-workspace").isVisible(),false);
  assert.equal(await kitchen.locator(".ops-yellow-table [data-zone-filter=YELLOW]").count(),1);
  assert.match(await kitchen.locator(".ops-yellow-dispatch").innerText(),/Acceptance tray/);
  await kitchen.getByRole("button",{name:"Add item · Accessories",exact:true}).click();
  const requirements=kitchen.locator(".ops-yellow-table [data-zone-filter=YELLOW]");
  await requirements.getByLabel("Item",{exact:true}).waitFor();
  assert.equal(await requirements.getByLabel("Item",{exact:true}).locator("option").filter({hasText:"Acceptance tray"}).count(),1);
  assert.equal(await requirements.evaluate(n=>n.closest("tr").previousElementSibling.classList.contains("ops-dispatch-category")),true);
  assert.equal(await kitchen.locator(".ops-yellow-table [data-zone-filter=YELLOW]").count(),1);

  await kitchen.locator('[data-ops-action="yellow-open-kitchen"]').click();
  await kitchen.locator(".ops-yellow-kitchen").waitFor();
  assert.equal(await kitchen.locator('[data-yellow-qty="YEL-1"]').inputValue(),"4");
  await page.evaluate(async()=>{const {ops,showWorkspace,eventId}=window.acceptance;showWorkspace("ops-dispatch-workspace");await ops.open("dispatch",eventId);});
  await page.locator("#ops-dispatch-workspace [data-dispatch-zone=BLUE]").waitFor();
   assert.equal(await page.locator("#ops-dispatch-workspace [data-kitchen-requirements][data-zone-filter=BLUE]").count(),1,"UNIT Prep retains its Blue Zone operational requests");
   assert.equal(await page.locator("#ops-dispatch-workspace [data-office-requirements]").count(),0);
  assert.equal(await page.locator("#ops-dispatch-workspace .ops-blue-table [data-zone-filter=BLUE]").count(),1);
  assert.equal(await page.locator("#ops-kitchen-workspace").isVisible(),false);
  assert.equal(await page.locator("#ops-dispatch-workspace .ops-mise-zone-nav").count(),0);
  assert.equal(await popup.count(),0);
  console.log("Production acceptance: Event Sheet, Kitchen tiles, Mise en Place and Blue-only UNIT Prep passed");
 }finally{await page.close();}
}

verify().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
