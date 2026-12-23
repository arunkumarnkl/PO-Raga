import {deliveryProblem} from "./public/cclg-engine.mjs";
import {getManualTemplates,readManualStatus,recordManualStatus} from "./manual-whatsapp-status.mjs";
import {normalizeWhatsApp,manualPOText,renderManualTemplate} from "./public/whatsapp-contact.mjs";
import {prepareReviewedOffers} from "./po-reviewed-offers.mjs";
import {supplierRevision,supplierMailHistory,stageSupplierMailSnapshot} from "./supplier-mail-revisions.mjs";
import {mixerSupplierReissuePlan,mixerReissueHeld} from "./mixer-supplier-reissue.mjs";
import {resolvePOPackagePolicy} from "./po-package-policy.mjs";
import {protectedPO,assertProtectedPOEdit,assertProtectedProcurementSnapshot,assertProtectedSavedOrder,protectedPOAmendment,assertProtectedArchive} from "./po-protected-order.mjs";
import {sha256Hex} from "./auth.mjs";
import {validPOSource,warehouseSource,namedVendorId,routingChanges,routingAlert} from "./warehouse-items.mjs";
import {vendorMailGroup,warehouseMailGroup,sendSavedPO,sendRoutedMail,getLiveMailSettings} from "./email-routing.mjs";
import {getMailTemplates,renderMail} from "./mail-templates.mjs";
import {getPlanningEvent,syncPlanningFromPO,plannerOwnsEvent,plannerMayAccessLinkedPO,plannerOrderScopeSQL,kitchenBlueCatalogue} from "./weekly-planning.mjs";
import {readOfficeWarehouseDemand,officePOSupplement} from "./office-warehouse-demand.mjs";
import {can} from "./public/permissions.mjs";
import {loadCompanyLogo} from "./company-logo.mjs";
// D1-backed draft purchase order history. Every saved snapshot is server-calculated.
import {loadMasters,validatePlan,loadLookupMasters,cleanSourceAllocation,warehouseRecipeGlasses,orderLocations,validateOrderLocations,orderDestinations,orderAvailabilityWarnings} from "./po-api.mjs";
import {masterText,masterSelection} from "./po-master-options.mjs";
import {calculateOrder,records,indexIngredients,resolveHalls} from "./po-engine.mjs";
import {createSupplierDocx,supplierDocxFilename,validExportFields,exportSuppliers,supplierExportTable} from "./supplier-docx.mjs";
const send=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff"}});
const refuse=(code,status,details)=>send({ok:false,error:code,...(Array.isArray(details)&&details.length?{details:details.filter(x=>typeof x==="string").slice(0,200).map(x=>x.slice(0,500))}:{})},status);
const clock=()=>Math.floor(Date.now()/1000);
const year=()=>Number(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",year:"numeric"}).format(new Date()));
function checkDelivery(input,event){
 // Historical drafts without delivery metadata remain readable.
 if(input.floorArrival===undefined&&!event?.waiterShifts?.length&&!event?.firstArrival)return "";
 return deliveryProblem(event||{date:input.eventDate},input,true);
}
export function validMetadata(input){
 const eventDate=String(input.eventDate||"").trim(),venue=String(input.venue||"").trim();
 const eventName=String(input.eventName||"").trim()||venue.slice(0,120);
 if(eventName.length<2||eventName.length>120||venue.length<2||venue.length>180||!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)||!Number.isFinite(Date.parse(eventDate+"T12:00:00")))throw Error("INVALID_EVENT_METADATA");
 const deliveryDate=String(input.deliveryDate??"").trim(),deliveryTime=String(input.deliveryTime??"").trim();
 const canonicalDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+"T12:00:00Z"))&&new Date(value+"T12:00:00Z").toISOString().slice(0,10)===value;
 if(deliveryDate&&!canonicalDate(deliveryDate))throw Error("INVALID_DELIVERY_DATE");
 if(deliveryTime&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(deliveryTime))throw Error("INVALID_DELIVERY_TIME");
 const extra={};
 if(input.floorArrival)extra.floorArrival=String(input.floorArrival);
 for(const [key,max] of [["eventNumber",60],["contactOnDayId",60],["contactOnDayName",130],["contactOnDayPhone",45],["deliveryAddress",350]]){
  const value=String(input[key]??"").trim();
  if(value.length>max||/[\u0000-\u001f]/.test(value))throw Error("INVALID_EVENT_CONTACT");
  extra[key]=value;
 }
 return {eventName,eventDate,venue,deliveryDate,deliveryTime,...extra};
}
const owns=(record,user)=>record.created_by===user.id||user.role==="Admin"||user.finance;
async function exportMasters(db){
 const query=await db.prepare("SELECT dataset,payload FROM po_master_snapshots WHERE dataset='ingredients'").all();
 const source=(query.results||[])[0];
 if(!source)throw Error("EXPORT_MASTER_NOT_IMPORTED");
 const lookup=await loadLookupMasters(db);
 // Venue/contact masters are optional for export: users can enter delivery details manually.
 return {ingredients:indexIngredients(records(JSON.parse(source.payload))),vendors:lookup.vendors,venues:lookup.venues,contacts:lookup.contacts};
}
const exportOptions=(record,snapshot,masters,routes,corrections=[])=>{
 const sources=exportSuppliers(snapshot),vendors=masters.vendors.filter(x=>masterText(x.vendor_name)).map(x=>({
  id:String(x.id),name:masterText(x.vendor_name),mailGroup:vendorMailGroup(x,routes),whatsapp:normalizeWhatsApp(x.whatsapp)||""
 }));
 const defaults={},sourceLabels={};
 for(const source of sources){
  const matching=masters.vendors.find(v=>namedVendorId(source)?String(v.id)===namedVendorId(source):String(v.vendor_name||"").trim().toLowerCase()===(source==="Majestics"?"majestic":source==="Supplier"?"champers":source).toLowerCase());
  if(matching&&!warehouseSource(source))defaults[source]=String(matching.id);
  sourceLabels[source]=matching?.vendor_name||(source==="warehouse-alc"?"Warehouse-ALC":source==="Unit"?"Warehouse":source);
 }
 const venue=masters.venues.find(v=>String(v.name||"").trim().toLowerCase()===String(record.venue||"").trim().toLowerCase());
 const saved=JSON.parse(record.plan_json||"{}");
 const contact=masterSelection(masters.contacts,saved.contactOnDayName,saved.contactOnDayPhone,saved.contactOnDayId);
 const deliveryContact=[contact.name,contact.phone].filter(Boolean).join(" · ");
 return {ok:true,sources,blueZoneSources:sources.filter(warehouseSource),supplierSources:sources.filter(s=>!warehouseSource(s)),sourceLabels,corrections,routingUpdates:snapshot.routingUpdates||[],vendors,warehouseMailGroup:warehouseMailGroup(masters.vendors,routes),defaultVendorIds:defaults,eventDate:record.event_date,venue:record.venue,
  deliveryDate:saved.deliveryDate||record.event_date,deliveryTime:saved.deliveryTime||"",deliveryAddress:masterText(saved.deliveryAddress,350)||venue?.address||"",
  halls:resolveHalls(saved.halls),eventNumber:saved.eventNumber||"",deliveryContact,contactName:contact.name,contactPhone:contact.phone,
  poNumber:record.po_number,revision:record.revision};
};

// Send a complete replacement schedule only to an already issued supplier.
async function notifyDrinksRevision(env,session,record,nextRecord,snapshot){
 const report={submitted:0,warnings:[]};
 try{
  const issued=await env.DB.prepare("SELECT dispatch_key,recipients FROM po_mail_dispatch WHERE state='submitted' AND CASE WHEN json_valid(dispatch_key) THEN json_extract(dispatch_key,'$[0]')=? ELSE 0 END").bind(record.id).all();
  const sources=new Map();
  for(const row of issued.results||[]){
   const [id,revision,source,vendorId]=JSON.parse(row.dispatch_key);
   if(id!==record.id||!Number.isSafeInteger(revision)||revision>record.revision||!validPOSource(source)||warehouseSource(source)||!vendorId)continue;
   const list=sources.get(source)||new Map(),previous=list.get(String(vendorId));
   if(!previous||revision>previous.revision)list.set(String(vendorId),{revision,recipients:row.recipients});
   sources.set(source,list);
  }
  if(!sources.size)return report;
  const [masters,routes,templates]=await Promise.all([exportMasters(env.DB),getLiveMailSettings(env),getMailTemplates(env)]);
  if(!routes.directMail){report.warnings.push("PO saved; revision email not sent: connect Gmail.");return report;}
  const saved=JSON.parse(nextRecord.plan_json),active=new Set(exportSuppliers(snapshot)),info=exportOptions(nextRecord,snapshot,masters,routes);
  for(const [source,vendors] of sources){
   if(vendors.size!==1){report.warnings.push(source+" · multiple previous suppliers; confirm recipient before revision.");continue;}
   const [vendorId,prior]=[...vendors][0],vendor=masters.vendors.find(v=>String(v.id)===vendorId),to=vendorMailGroup(vendor,routes);
   const norm=s=>String(s||"").split(",").map(x=>x.trim().toLowerCase()).sort().join(",");
   if(!vendor||!to||norm(to)!==norm(prior.recipients)){report.warnings.push(source+" · supplier email group changed or missing; review before sending.");continue;}
   if(namedVendorId(source)&&namedVendorId(source)!==vendorId||active.has(source)&&info.defaultVendorIds[source]&&info.defaultVendorIds[source]!==vendorId){report.warnings.push(source+" · supplier mapping changed; review.");continue;}
   if([...sources].some(([other,ids])=>other!==source&&ids.has(vendorId))||[...active].some(other=>other!==source&&info.defaultVendorIds[other]===vendorId)){report.warnings.push(source+" · supplier has multiple routes on this PO; review combined allocation before emailing.");continue;}
   const prev=await env.DB.prepare("SELECT plan_json,snapshot_json FROM po_order_revisions WHERE order_id=? AND revision=?").bind(record.id,prior.revision).first();
   if(!prev){report.warnings.push(source+" · issued revision unavailable; review manually.");continue;}
   const oldPlan=JSON.parse(prev.plan_json),oldSnapshot=JSON.parse(prev.snapshot_json);
   const oldTable=supplierExportTable(oldSnapshot,source,masters.ingredients,resolveHalls(oldPlan.halls),oldPlan.halls?.Default);
   const table=supplierExportTable(snapshot,source,masters.ingredients,resolveHalls(saved.halls),saved.halls?.Default);
   const logistics=p=>[p.eventName,p.eventDate,p.venue,p.deliveryDate,p.deliveryTime,p.deliveryAddress,p.contactOnDayName,p.contactOnDayPhone,p.contactOnDayId];
   if(JSON.stringify([oldTable,logistics(oldPlan)])===JSON.stringify([table,logistics(saved)]))continue;
   if(!oldTable.items.length&&!table.items.length)continue;
   const current=await env.DB.prepare("SELECT revision,status FROM po_orders WHERE id=?").bind(record.id).first();
   if(current?.revision!==nextRecord.revision||current.status!=="Draft"){report.warnings.push("PO changed again; review latest revision before emailing.");return report;}
   let fields;
   if(table.items.length){
    try{fields=validExportFields({source,vendorId,deliveryDate:info.deliveryDate,deliveryTime:info.deliveryTime,deliveryAddress:info.deliveryAddress,deliveryContact:info.deliveryContact,eventNumber:info.eventNumber});}
    catch(e){report.warnings.push(source+" · "+e.message+"; complete delivery details before sending.");continue;}
   }
   const label=masterText(vendor.vendor_name),type=table.items.length?"Revised Drinks":"Drinks cancellation";
   const items=table.items.map(item=>{const halls=table.locations.map((hall,i)=>item.locationQuantities?.[i]?hall+" "+item.locationQuantities[i]:"").filter(Boolean);return item.item+" · "+item.quantity+" "+item.unit+(halls.length?" · "+halls.join(", "):"")+(item.remarks?" · "+item.remarks:"");});
   const details=[type+" purchase order "+record.po_number+" · revision "+nextRecord.revision,"Supplier: "+label,"Order route: "+source,"Event: "+nextRecord.event_name+" · "+nextRecord.event_date,"Venue: "+nextRecord.venue,
    ...(fields?["Delivery: "+fields.deliveryDate+" "+fields.deliveryTime,"Delivery address: "+fields.deliveryAddress,"Contact on the day: "+fields.deliveryContact]:[]),
    table.items.length?"This replaces the complete previously issued allocation for this supplier and route. Remove all items not listed below.":"Cancel the entire previous allocation for this supplier and route. No items remain on this allocation.",
    ...items,"Please acknowledge receipt."].join("\n");
   const draft={from:routes.gmailSender,replyTo:routes.poFrom,to,...renderMail(templates,"po",{type,reference:record.po_number,venue:nextRecord.venue,date:nextRecord.event_date,recipient:label,details})};
   try{await sendSavedPO(env,{order:nextRecord,source,vendorId,...draft,actor:session.id});report.submitted++;}
   catch(e){if(e.message!=="PO_ALREADY_SUBMITTED_OR_PENDING")report.warnings.push(label+" · "+(e.message||"Email status unknown; check Sent Items."));}
  }
  for(const source of active)if(!warehouseSource(source)&&!sources.has(source))report.warnings.push(source+" · new supplier allocation requires first issue confirmation.");
 }catch(e){report.warnings.push("PO saved; automatic revision email requires review ("+(e.message||"mail unavailable")+").");}
 return report;
}

async function removedSupplierNotices(db,record,snapshot,masters,routes){
 const changes=snapshot.routingUpdates||[];
 const history=await supplierMailHistory(db,record.id,"Drinks"),activeSources=new Set((snapshot.order||[]).filter(x=>Number(x.quantity)>0).map(x=>x.source));
 const corrections=[];
 for(const [key,prior] of history.history){
  if(!prior.snapshot||history.pending.has(key))continue;
  const [source,vendorId]=JSON.parse(key);
  if(warehouseSource(source)||activeSources.has(source))continue;
  // A replacement route to this supplier is not a whole-supplier cancellation.
  if([...activeSources].some(s=>!warehouseSource(s)&&(namedVendorId(s)===vendorId||!namedVendorId(s))))continue;
  const vendor=masters.vendors.find(v=>String(v.id)===vendorId),to=vendorMailGroup(vendor,routes);
  if(!to||to!==prior.to)continue;
  const diff=supplierRevision(null,prior);
  corrections.push({vendorId,vendor:vendor.vendor_name,to,subject:"CANCEL · Drinks PO "+record.po_number+" · "+record.venue,body:"Cancel the previous Drinks PO "+record.po_number+" for "+prior.snapshot.venue+" ("+prior.snapshot.date+").\n\n"+diff.removed.map(x=>"- "+x).join("\n"),supplierSnapshot:{orderId:record.id,kind:"Drinks",key,to,next:null},previousKey:prior.dispatchKey});
 }
 if(!changes.length)return Promise.all(corrections.map(async d=>({...d,correctionKey:await sha256Hex(JSON.stringify(d))})));
 // For a historical generic route, identify the actual previously emailed supplier.
 const issued=await db.prepare("SELECT dispatch_key,recipients FROM po_mail_dispatch WHERE state='submitted' AND CASE WHEN json_valid(dispatch_key) THEN json_extract(dispatch_key,'$[0]')=? ELSE 0 END").bind(record.id).all();
 const previous=new Map(),previousRecipients=new Map();
 for(const r of issued.results||[]){
  const [, ,source,id]=JSON.parse(r.dispatch_key);
  if(id){if(!previous.has(source))previous.set(source,new Set());previous.get(source).add(String(id));previousRecipients.set(JSON.stringify([source,String(id)]),r.recipients);}
 }
 const active=new Set((snapshot.order||[]).map(x=>x.source)),grouped=new Map();
 for(const item of changes)for(const source of item.fromSources||[]){
  if(active.has(source)||warehouseSource(source))continue;
  const id=namedVendorId(source),confirmed=previous.get(source)||new Set();
  for(const v of masters.vendors.filter(v=>id?String(v.id)===id:confirmed.has(String(v.id)))){
   const key=String(v.id),to=vendorMailGroup(v,routes);
   if(!to||!confirmed.has(key)||previousRecipients.get(JSON.stringify([source,key]))!==to||history.history.has(JSON.stringify([source,key]))||active.has("vendor:"+key)||[...active].some(s=>previous.get(s)?.has(key)))continue;
   const entry=grouped.get(key)||{vendorId:key,vendor:v.vendor_name,to,items:new Set()};
   entry.items.add(item.name);grouped.set(key,entry);
  }
 }
 return Promise.all([...corrections,...[...grouped.values()].map(({items,...entry})=>({...entry,subject:"Order correction · "+record.po_number+" · "+record.venue,
  body:"Please remove these items from your previous order "+record.po_number+" for "+record.venue+" ("+record.event_date+").\n\n"+[...items].map(x=>"- "+x).join("\n")}))].map(async d=>({...d,correctionKey:await sha256Hex(JSON.stringify(d))})));
}
// Compare saved warehouse allocations, not supplier prices or unsaved calculations.
// Keep units, destinations, quantities and hall breakdown in the comparison.
function warehouseAllocationChanged(before,after){
 const key=snapshot=>JSON.stringify((snapshot.order||[]).filter(r=>warehouseSource(r.source)&&Number(r.quantity)>0).map(r=>JSON.stringify([String(r.id),r.source,r.unit,Number(r.packFactor)||1,Number(r.quantity),(r.orderHallQuantities||[]).map(h=>JSON.stringify([h.hall,Number(h.quantity)])).sort()])).sort());
 return key(before)!==key(after);
}
const dispatchNotice="Warehouse PO allocations changed. Review Warehouse Dispatch, prepare the revised sheet and replace any previously printed copy.";
async function recordRoutingChanges(db,before,after){
 const lookup=await loadLookupMasters(db),names=new Map(lookup.vendors.map(v=>[String(v.id),v.vendor_name]));
 const display=source=>warehouseSource(source)?(source==="Unit"?"Warehouse":"Warehouse-ALC"):names.get(namedVendorId(source))||(source==="Supplier"?"Champers":source);
 const changes=routingChanges(before.order,after.order,display);
 after.routingUpdates=changes.length?changes:before.routingUpdates||[];
 return changes;
}
const display=r=>({id:r.id,number:r.po_number,eventName:r.event_name,eventDate:r.event_date,venue:r.venue,status:r.status,revision:r.revision,createdAt:r.created_at,updatedAt:r.updated_at,createdBy:r.created_by});
async function readJSON(request){if(!String(request.headers.get("Content-Type")||"").includes("application/json"))throw Error("JSON_REQUIRED");const s=await request.text();if(s.length>65536)throw Error("BODY_TOO_LARGE");return JSON.parse(s);}
export async function calculateSnapshot(env,input,session=null,{previewMixerQuote=null}={}){const plan=validatePlan(input);const meta=validMetadata(input);const data=await loadMasters(env.DB);
 await resolvePOPackagePolicy(env.DB,input,plan,session);
 // The fourth argument is supplied exclusively by the authorised server-side read-only amendment preview, never by request JSON.
 if(previewMixerQuote){if(!input.planningEventId||!plan.packagePolicy||plan.packagePolicy.alcoholService||previewMixerQuote.approvalRequired!==true)throw Error("MIXER_AMENDMENT_PO_REVIEW_REQUIRED");plan.packagePolicy.premiumMixerUpgrade=previewMixerQuote;}
 if(protectedPO(plan)){plan.planningEventId=String(input.planningEventId);plan.planningInputStamp=input.planningInputStamp;}
 const lookup=await loadLookupMasters(env.DB);
 const venue=lookup.venues.find(v=>v.name.trim().toLowerCase()===meta.venue.trim().toLowerCase());
 const contact=masterSelection(lookup.contacts,meta.contactOnDayName,meta.contactOnDayPhone,meta.contactOnDayId);
 if(await warehouseRecipeGlasses(env.DB,meta.venue,lookup))plan.warehouseRecipeGlasses=true;
 const locations=await orderLocations(env.DB,data.ingredients,lookup.vendors),destinations=orderDestinations(lookup.vendors);
 validateOrderLocations(plan,data.ingredients,locations,destinations);
 await prepareReviewedOffers(env.DB,data,plan,meta.eventDate);
 Object.assign(meta,{contactOnDayId:lookup.contacts.some(x=>x.id===meta.contactOnDayId)?meta.contactOnDayId:"",contactOnDayName:contact.name,contactOnDayPhone:contact.phone,deliveryAddress:meta.deliveryAddress||venue?.address||""});const result=calculateOrder(data,plan);result.availabilityWarnings=orderAvailabilityWarnings(result.order,locations,destinations);assertProtectedProcurementSnapshot(plan,result);if(result.unresolvedGuides.length)throw Error("MANUAL_GUIDE_QUANTITY_REQUIRED");if(result.issues.length)throw Object.assign(Error("CALCULATION_WARNINGS_MUST_BE_RESOLVED"),{details:result.issues});const vat=result.meta.vat;result.totals.vat=Math.round(result.totals.net*vat)/100;result.totals.gross=Math.round((result.totals.net+result.totals.vat)*100)/100;return {plan:{...plan,...meta},snapshot:result};}
// Auto-send only to an exact previously submitted source/vendor pair.
export function drinksAmendmentLogistics(previous,saved,oldSaved,record){
 const p=previous.logistics||{},changed=k=>JSON.stringify(saved[k]??"")!==JSON.stringify(oldSaved[k]??"");
 return {eventNumber:changed("eventNumber")?saved.eventNumber||"":p.eventNumber||"",deliveryDate:changed("deliveryDate")?saved.deliveryDate||record.event_date:p.deliveryDate||record.event_date,deliveryTime:changed("deliveryTime")?saved.deliveryTime||"":p.deliveryTime||"",deliveryAddress:changed("deliveryAddress")?saved.deliveryAddress||"":p.deliveryAddress||"",deliveryContact:["contactOnDayId","contactOnDayName","contactOnDayPhone"].some(changed)?[saved.contactOnDayName,saved.contactOnDayPhone].filter(Boolean).join(" · "):p.deliveryContact||""};
}
async function notifyDrinksAmendments(env,session,record,previousRecord,snapshot,saved){
 const outcomes=[];
 try{
  const history=await supplierMailHistory(env.DB,record.id,"Drinks");
  if(!history.history.size&&!history.pending.size)return outcomes;
  const [masters,routes,templates]=await Promise.all([exportMasters(env.DB),getLiveMailSettings(env),getMailTemplates(env)]);
  const active=new Set((snapshot.order||[]).filter(x=>Number(x.quantity)>0&&!warehouseSource(x.source)).map(x=>x.source));
  const oldSaved=JSON.parse(previousRecord.plan_json||"{}");
  for(const [key,prior] of history.history){
   if(!prior.snapshot)continue;
   const [source,vendorId]=JSON.parse(key);
   if(warehouseSource(source))continue;
   if(history.pending.has(key)){outcomes.push({status:"Review required",message:"Previous supplier email unresolved."});continue;}
   const vendor=masters.vendors.find(v=>String(v.id)===vendorId),to=vendorMailGroup(vendor,routes);
   if(!to||to!==prior.to){outcomes.push({status:"Review required",message:"Previous supplier recipient changed."});continue;}
   let current=null;
   if(active.has(source)){
    if([...history.history.entries()].filter(([k,v])=>v.snapshot&&JSON.parse(k)[0]===source).length>1){outcomes.push({status:"Review required",message:"Multiple previously submitted suppliers share the same route; review manually."});continue;}
    if(namedVendorId(source)&&namedVendorId(source)!==vendorId){outcomes.push({status:"Review required",message:"Supplier route changed."});continue;}
    const table=supplierExportTable(snapshot,source,masters.ingredients,resolveHalls(saved.halls),saved.halls?.Default);
    if(!table.items.length)continue;
    const lines=table.items.map(item=>{const locations=table.locations.map((hall,i)=>item.locationQuantities?.[i]?hall+" "+item.locationQuantities[i]:"").filter(Boolean);return item.item+" · "+item.quantity+" "+item.unit+(locations.length?" · "+locations.join(", "):"")+(item.remarks?" · "+item.remarks:"");}).sort();
    current={reference:record.po_number,date:record.event_date,venue:record.venue,event:record.event_name,logistics:drinksAmendmentLogistics(prior.snapshot,saved,oldSaved,record),lines};
   }else if([...active].some(s=>!namedVendorId(s)||namedVendorId(s)===vendorId)){outcomes.push({status:"Review required",message:"Supplier routing ambiguous; review cancellation manually."});continue;}
   const diff=supplierRevision(current,prior);if(!diff)continue;
   if(!routes.directMail){outcomes.push({status:"Not sent",message:"Gmail not connected."});continue;}
   const fresh=await env.DB.prepare("SELECT revision,status FROM po_orders WHERE id=?").bind(record.id).first();
   if(fresh?.revision!==record.revision||fresh.status!==record.status){outcomes.push({status:"Not sent",message:"PO changed again."});break;}
   const base=current||prior.snapshot,label=masterText(vendor.vendor_name),details=[diff.type.toUpperCase()+" · Drinks PO "+base.reference,"Event: "+base.event+" · "+base.date,"Venue: "+base.venue,"Supplier: "+label,...(current?["Replace previous order with the full current order:","Delivery: "+[base.logistics.deliveryDate,base.logistics.deliveryTime].filter(Boolean).join(" "),"Delivery address: "+base.logistics.deliveryAddress,"Contact: "+base.logistics.deliveryContact,...base.lines]:["Cancel the previous supplier order in full."]),...(diff.removed.length?["Remove / supersede previous lines:",...diff.removed]:[])].join("\n");
   const draft=renderMail(templates,"po",{type:diff.type+" Drinks",reference:base.reference,venue:base.venue,date:base.date,recipient:label,details});
   const dispatchKey=current?JSON.stringify([record.id,record.revision,source,vendorId]):"routing-update:"+await sha256Hex(JSON.stringify([record.id,key,prior.dispatchKey,diff.next]));
   try{await stageSupplierMailSnapshot(env.DB,dispatchKey,{orderId:record.id,kind:"Drinks",key,to,next:diff.next});await sendRoutedMail(env,{kind:"drinks",dispatchKey,...draft,from:routes.gmailSender,replyTo:routes.poFrom,to,actor:session.id});outcomes.push({status:"Submitted",message:diff.type+" · "+label});}catch(e){outcomes.push({status:"Check email",message:e.message});}
  }
  for(const source of active)if(![...history.history.keys()].some(k=>JSON.parse(k)[0]===source))outcomes.push({status:"Review required",message:"New supplier route: "+source+" · first issue requires review."});
 }catch(e){outcomes.push({status:"Not sent",message:e.message||"MAIL_REVIEW_REQUIRED"});}
 return outcomes;
}
async function linkedOfficePOSupplement(db,record){
 const saved=JSON.parse(record.plan_json||"{}");
 if(!saved.planningEventId)return null;
 const link=await getPlanningEvent(db,saved.planningEventId);
 if(!link||link.order?.id!==record.id||link.order.revision!==record.revision)return null;
 const entries=await readOfficeWarehouseDemand(db,[link.event],await kitchenBlueCatalogue(db));
 return {...officePOSupplement(entries.get(link.event.id)),planningRevision:link.stateRevision,stale:link.order.stale};
}
async function reviewedMixerSupplierPlan(env,record){
 const db=env.DB,saved=JSON.parse(record.plan_json),snapshot=JSON.parse(record.snapshot_json),requestId=saved.mixerReissuePending;
 const proposal=await db.prepare("SELECT prior_plan,order_revision FROM ops_mixer_po_proposal WHERE request_id=? AND order_id=?").bind(requestId,record.id).first();
 if(!proposal||record.revision!==proposal.order_revision+1)throw Error("MIXER_SUPPLIER_REISSUE_REVIEW_REQUIRED");
 const oldSaved=JSON.parse(proposal.prior_plan);
 const [masters,routes,templates,mail,offline,legacy]=await Promise.all([exportMasters(db),getLiveMailSettings(env),getMailTemplates(env),supplierMailHistory(db,record.id,"Drinks"),
 db.prepare("SELECT 1 AS ok FROM manual_whatsapp_status m,json_each(m.event_ids) j WHERE m.document_kind='drinks' AND j.value=? LIMIT 1").bind(record.id).first(),
 db.prepare("SELECT 1 AS ok FROM po_mail_dispatch d WHERE d.state IN ('pending','submitted') AND CASE WHEN json_valid(d.dispatch_key) THEN json_extract(d.dispatch_key,'$[0]')=? ELSE 0 END AND NOT EXISTS(SELECT 1 FROM ops_supplier_mail_snapshots s WHERE s.dispatch_key=d.dispatch_key AND s.order_id=? AND s.order_kind='Drinks') LIMIT 1").bind(record.id,record.id).first()]);
 const info=exportOptions(record,snapshot,masters,routes);
 const plan=mixerSupplierReissuePlan({activeSources:info.supplierSources,defaults:info.defaultVendorIds,vendors:info.vendors,...mail,offline:!!offline,legacy:!!legacy,buildCurrent:(source,vendorId,prior)=>{
  const table=supplierExportTable(snapshot,source,masters.ingredients,resolveHalls(saved.halls),saved.halls?.Default);
  const lines=table.items.map(item=>{const locations=table.locations.map((hall,i)=>item.locationQuantities?.[i]?hall+" "+item.locationQuantities[i]:"").filter(Boolean);return item.item+" · "+item.quantity+" "+item.unit+(locations.length?" · "+locations.join(", "):"")+(item.remarks?" · "+item.remarks:"");}).sort();
  const logistics=prior?.snapshot?drinksAmendmentLogistics(prior.snapshot,saved,oldSaved,record):{eventNumber:info.eventNumber,deliveryDate:info.deliveryDate,deliveryTime:info.deliveryTime,deliveryAddress:info.deliveryAddress,deliveryContact:info.deliveryContact};
  return {reference:record.po_number,date:record.event_date,venue:record.venue,event:record.event_name,logistics,lines};
 }});
 const tasks=[];
 for(const task of plan.tasks){
  const base=task.next||mail.history.get(task.key)?.snapshot;
  if(!base)throw Error("MIXER_SUPPLIER_REISSUE_REVIEW_REQUIRED");
  const details=[task.type.toUpperCase()+" · Drinks PO "+record.po_number+" · revision "+record.revision,"Supplier: "+task.vendor,"Route: "+task.source,"Event: "+base.event+" · "+base.date,"Venue: "+base.venue,...(task.next?["This is the complete revised allocation. Replace all previous lines for this route.","Delivery: "+[base.logistics.deliveryDate,base.logistics.deliveryTime].filter(Boolean).join(" "),"Delivery address: "+base.logistics.deliveryAddress,"Contact: "+base.logistics.deliveryContact,...base.lines]:["Cancel the entire previous allocation for this route."]),...(task.removed.length?["Remove / supersede:",...task.removed]:[]),"Please acknowledge receipt."].join("\n");
  const draft={from:routes.gmailSender,replyTo:routes.poFrom,to:task.to,...renderMail(templates,"po",{type:task.type+" Drinks",reference:record.po_number,venue:record.venue,date:record.event_date,recipient:task.vendor,details})};
  const reviewKey=await sha256Hex(JSON.stringify([record.id,record.revision,requestId,task.key,task.priorKey,task.next,draft]));
  tasks.push({...task,draft,reviewKey});
 }
 return {requestId,tasks,blockers:plan.blockers,directMail:routes.directMail};
}
export async function historyRoute(request,env,session,csrfOkay){
 if(!can(session,"orders"))return refuse("ROLE_FORBIDDEN",403);
 // The Worker routes /api/po/orders; remove only the leading api segment before matching.
 const method=request.method,planner=session.planningRole==="Planner"?session:null,url=new URL(request.url),segments=url.pathname.split("/").filter(Boolean).slice(1);
 if(session.finance&&method!=="GET"&&!["add","edit","delete"].some(a=>can(session,"orders",a)))return refuse("ROLE_FORBIDDEN",403);
 if(method!=="GET"&&!csrfOkay(request,session))return refuse("CSRF_CHECK_FAILED",403);
 if(segments.length===2&&method==="POST"&&!can(session,"orders","add"))return refuse("ROLE_FORBIDDEN",403);
 if(segments.length===3&&method==="PATCH"&&!can(session,"orders","edit"))return refuse("ROLE_FORBIDDEN",403);
 if(segments.length===4&&["cancel","restore","purge"].includes(segments[3])&&!can(session,"orders","delete"))return refuse("ROLE_FORBIDDEN",403);
 if(segments.length===4&&segments[3]==="purge"&&session.role!=="Admin")return refuse("ROLE_FORBIDDEN",403);
 if(segments.length===4&&["docx","send-mail","whatsapp","routing-email","preview","export-options"].includes(segments[3])&&!can(session,"word"))return refuse("ROLE_FORBIDDEN",403);
 if(segments.length===2&&method==="GET"){
  const offset=Number(url.searchParams.get("offset")||0);
  if(!Number.isSafeInteger(offset)||offset<0)return refuse("INVALID_ARCHIVE_OFFSET",422);
  const admin=session.role==="Admin"||session.finance,status=url.searchParams.get("deleted")==="1"?"Cancelled":"Draft";
  const venue=(url.searchParams.get("venue")||"").trim();
  if(venue.length>180)return refuse("INVALID_ARCHIVE_VENUE",422);
  const where=(admin?"WHERE status=? ":"WHERE created_by=? AND status=? ")+(planner?"AND "+plannerOrderScopeSQL+" ":"");
  const scope=admin?[status]:[session.id,status,...(planner?[planner.id,planner.planner_contact_id||""]:[])];
  const query="SELECT id,po_number,created_by,event_name,event_date,venue,status,revision,created_at,updated_at FROM po_orders "+where+(venue?"AND venue COLLATE NOCASE = ? ":"")+"ORDER BY event_date DESC, venue COLLATE NOCASE, id LIMIT 101 OFFSET ?";
  const [page,facets]=await Promise.all([
   env.DB.prepare(query).bind(...scope,...(venue?[venue]:[]),offset).all(),
   url.searchParams.get("facets")==="1"?env.DB.prepare("SELECT DISTINCT venue COLLATE NOCASE AS venue FROM po_orders "+where+"ORDER BY venue COLLATE NOCASE").bind(...scope).all():null
  ]);
  const rows=page.results||[];
  return send({ok:true,orders:rows.slice(0,100).map(display),nextOffset:rows.length>100?offset+100:null,...(facets?{venues:(facets.results||[]).map(x=>x.venue)}:{})});
 }
 if(segments.length===2&&method==="POST"){
  let input,calculated;try{input=await readJSON(request);calculated=await calculateSnapshot(env,input,session);}catch(e){if(e?.status===503||e?.status===409)return refuse(e.message,e.status);return refuse(["CALCULATION_WARNINGS_MUST_BE_RESOLVED","MANUAL_GUIDE_QUANTITY_REQUIRED","INVALID_DELIVERY_TIME","INVALID_DELIVERY_DATE","PRODUCT_NOT_AVAILABLE_AT_LOCATION"].includes(e.message)?e.message:"INVALID_DRAFT",422,e.message==="CALCULATION_WARNINGS_MUST_BE_RESOLVED"?e.details:undefined);}
  if(!calculated.snapshot.order.length)return refuse("EMPTY_PURCHASE_ORDER",422);
  const id=crypto.randomUUID();
  let link=null,planningSync=null,planningStatements=[];
  if(input.planningEventId){
   if(session.role!=="Admin"&&!planner)return refuse("ROLE_FORBIDDEN",403);
   link=await getPlanningEvent(env.DB,String(input.planningEventId));
   if(!link)return refuse("PLANNING_EVENT_NOT_FOUND",404);
   if(planner&&!plannerOwnsEvent(planner,link.event))return refuse("ROLE_FORBIDDEN",403);
   if(link.order||input.planningInputStamp!==link.stamp)return refuse("PLANNING_EVENT_CHANGED_OR_LINKED",409);
   planningSync={status:"linked",matchMethod:"planning-sheet",eventId:link.event.id,planId:link.event.planId,stamp:link.stamp,event:link.event,venue:link.venue,message:"PO linked to the selected Planning event."};
   planningStatements=planner?
    [env.DB.prepare("INSERT INTO weekly_planning_po_links(event_id,order_id,input_stamp) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)").bind(link.event.id,id,link.stamp,link.stateRevision)]:
    [env.DB.prepare("INSERT INTO weekly_planning_po_links(event_id,order_id,input_stamp) VALUES (?,?,?)").bind(link.event.id,id,link.stamp)];
  }else{
   planningSync=await syncPlanningFromPO(env.DB,calculated.plan,id,session.id,{planner});
   if(planningSync.status==="review"&&planningSync.candidates?.length===1&&planningSync.candidates[0].existingPO)return refuse("PLANNING_EVENT_CHANGED_OR_LINKED",409);
   if(["linked","created"].includes(planningSync.status))planningStatements=planningSync.statements||[];
  }
  const deliveryIssue=checkDelivery(input,planningSync?.event);
  if(deliveryIssue)return refuse(deliveryIssue,422);
  const y=year(),increment=await env.DB.prepare("INSERT INTO po_number_counters(year,last_value) VALUES (?,1) ON CONFLICT(year) DO UPDATE SET last_value=last_value+1 RETURNING last_value").bind(y).first();
  const number="RAG-"+y+"-"+String(increment.last_value).padStart(5,"0"),ts=clock(),p=JSON.stringify(calculated.plan),s=JSON.stringify(calculated.snapshot);
  try{
   const batch=await env.DB.batch([
    env.DB.prepare("INSERT INTO po_orders(id,po_number,created_by,event_name,event_date,venue,status,plan_json,snapshot_json,revision,created_at,updated_at) VALUES (?,?,?,?,?,?, 'Draft',?,?,1,?,?)").bind(id,number,session.id,calculated.plan.eventName,calculated.plan.eventDate,calculated.plan.venue,p,s,ts,ts),
    env.DB.prepare("INSERT INTO po_order_revisions(order_id,revision,changed_by,plan_json,snapshot_json,changed_at) VALUES (?,1,?,?,?,?)").bind(id,session.id,p,s,ts),
    ...planningStatements
   ]);
   if(planningStatements.length&&!batch.at(-1)?.meta?.changes){
    planningSync={status:"conflict",message:"The PO was saved, but Planning changed concurrently. Reload Planning and link the PO after review."};
   }else if(["linked","created"].includes(planningSync?.status)){
    calculated.plan.planningEventId=planningSync.eventId;calculated.plan.planningInputStamp=planningSync.stamp;
    await env.DB.prepare("UPDATE po_orders SET plan_json=? WHERE id=? AND revision=1").bind(JSON.stringify(calculated.plan),id).run();
   }
  }catch(e){if(link&&String(e.message).includes("weekly_planning_po_links.event_id"))return refuse("PLANNING_EVENT_CHANGED_OR_LINKED",409);throw e;}
  const publicSync=planningSync?Object.fromEntries(Object.entries(planningSync).filter(([key])=>key!=="statements")):null;
  return send({ok:true,order:{id,number,revision:1,status:"Draft"},snapshot:calculated.snapshot,message:"DRAFT_SAVED_NOT_ISSUED",planningSync:publicSync},201);
 }
 const id=segments[2];if(!id||!/^[0-9a-f-]{36}$/i.test(id))return refuse("NOT_FOUND",404);
 const record=await env.DB.prepare("SELECT * FROM po_orders WHERE id=?").bind(id).first();
 if(!record)return refuse("NOT_FOUND",404);
 if(!owns(record,session))return refuse("ROLE_FORBIDDEN",403);
 if(planner&&!await plannerMayAccessLinkedPO(env.DB,planner,id))return refuse("ROLE_FORBIDDEN",403);
 if(method!=="GET"&&await env.DB.prepare("SELECT 1 FROM ops_event_removal_archive WHERE po_id=? AND restored_at IS NULL").bind(id).first())return refuse("EVENT_ARCHIVED_RESTORE_FIRST",409);
 // The linked amendment has been released, but its supplier changes must still be reviewed and reissued. Prevent ordinary edits or dispatch from bypassing that review.
 const reissueHeld=await mixerReissueHeld(env.DB,record);
 if(segments.length===4&&segments[3]==="mixer-reissue"&&["GET","POST"].includes(method)){
  if(!can(session,"orders","edit")||!can(session,"word"))return refuse("ROLE_FORBIDDEN",403);
  if(!reissueHeld||record.status!=="Draft")return refuse("MIXER_SUPPLIER_REISSUE_REVIEW_REQUIRED",409);
  try{
   const saved=JSON.parse(record.plan_json),link=await getPlanningEvent(env.DB,saved.planningEventId);
   assertProtectedSavedOrder(saved,JSON.parse(record.snapshot_json),link,id);
   const review=await reviewedMixerSupplierPlan(env,record);
   if(method==="GET")return send({ok:true,...review});
   const input=await readJSON(request);
   if(input.expectedRevision!==record.revision||input.confirm!==true)return refuse("REVISION_CONFLICT",409);
   if(review.blockers.length)return refuse("MIXER_SUPPLIER_REISSUE_REVIEW_REQUIRED",409,review.blockers);
   const fresh=await env.DB.prepare("SELECT revision,status,plan_json,snapshot_json FROM po_orders WHERE id=?").bind(id).first();
   if(fresh?.revision!==record.revision||fresh.status!==record.status||fresh.plan_json!==record.plan_json||fresh.snapshot_json!==record.snapshot_json)return refuse("REVISION_CONFLICT",409);
   if(input.action==="complete"){
    const evidence=typeof input.evidence==="string"?input.evidence.trim():"";
    if(review.tasks.length||!evidence||evidence.length>500||/[\x00-\x1f]/.test(evidence))return refuse("MIXER_SUPPLIER_REISSUE_REVIEW_REQUIRED",409);
    const done=await env.DB.prepare("INSERT INTO ops_mixer_reissue_completion(request_id,order_id,order_revision,evidence,reviewed_by) VALUES(?,?,?,?,?) ON CONFLICT(request_id) DO NOTHING").bind(review.requestId,id,record.revision,evidence,session.id).run();
    if(!done.meta?.changes)return refuse("REVISION_CONFLICT",409);
    return send({ok:true,completed:true});
   }
   const task=review.tasks.find(t=>t.reviewKey===input.reviewKey);
   if(input.action!=="send"||!task||!review.directMail)return refuse("MAIL_RECIPIENTS_CHANGED_REFRESH",409);
   const dispatchKey=JSON.stringify([id,record.revision,task.source,task.vendorId]);
   await stageSupplierMailSnapshot(env.DB,dispatchKey,{orderId:id,kind:"Drinks",key:task.key,to:task.to,next:task.next});
   const staged=await env.DB.prepare("SELECT recipient,snapshot_json FROM ops_supplier_mail_snapshots WHERE dispatch_key=? AND order_id=? AND order_kind='Drinks' AND recipient_key=?").bind(dispatchKey,id,task.key).first();
   if(!staged||staged.recipient!==task.to||staged.snapshot_json!==JSON.stringify(task.next))return refuse("MAIL_RECIPIENTS_CHANGED_REFRESH",409);
   await sendRoutedMail(env,{kind:"drinks",dispatchKey,...task.draft,actor:session.id});
   return send({ok:true,submitted:true});
  }catch(e){return refuse(/^[A-Z_]+$/.test(e.message)?e.message:"MIXER_SUPPLIER_REISSUE_REVIEW_REQUIRED",409);}
 }
 if(reissueHeld&&method!=="GET")return refuse("MIXER_SUPPLIER_REISSUE_REVIEW_REQUIRED",409);

 if(segments.length===4&&segments[3]==="planning-sync"&&method==="POST"){
  if(!can(session,"orders","edit"))return refuse("ROLE_FORBIDDEN",403);
  if(record.status!=="Draft")return refuse("ONLY_DRAFTS_CAN_BE_EDITED",409);
  let input;try{input=await readJSON(request);}catch{return refuse("INVALID_LINK_REQUEST",422);}
  if(input.expectedRevision!==record.revision)return refuse("REVISION_CONFLICT",409);
  const savedPlan=JSON.parse(record.plan_json||"{}");
  if(protectedPO(savedPlan))return refuse("PROTECTED_PO_PLANNING_REVIEW_REQUIRED",409);
   const sync=await syncPlanningFromPO(env.DB,savedPlan,id,session.id,{planner});
  if(!["linked","created"].includes(sync.status)){
   const publicSync=Object.fromEntries(Object.entries(sync).filter(([key])=>key!=="statements"));
   return send({ok:true,order:{id,number:record.po_number,revision:record.revision,status:"Draft"},planningSync:publicSync});
  }
  savedPlan.planningEventId=sync.eventId;savedPlan.planningInputStamp=sync.stamp;
  const next=record.revision+1,ts=clock(),p=JSON.stringify(savedPlan);
  const statements=[
   ...(sync.statements||[]),
   env.DB.prepare("UPDATE po_orders SET plan_json=?,revision=?,updated_at=? WHERE id=? AND revision=? AND status='Draft' AND EXISTS(SELECT 1 FROM weekly_planning_po_links WHERE order_id=? AND event_id=? AND input_stamp=?)").bind(p,next,ts,id,record.revision,id,sync.eventId,sync.stamp),
   env.DB.prepare("INSERT INTO po_order_revisions(order_id,revision,changed_by,plan_json,snapshot_json,changed_at) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(id,next,session.id,p,record.snapshot_json,ts)
  ];
  const result=await env.DB.batch(statements),updated=result[(sync.statements||[]).length];
  if(!updated?.meta?.changes)return refuse("REVISION_CONFLICT",409);
  const publicSync=Object.fromEntries(Object.entries(sync).filter(([key])=>key!=="statements"));
  return send({ok:true,order:{id,number:record.po_number,revision:next,status:"Draft"},planningSync:publicSync,message:"PLANNING_SYNCED"});
 }
 if(segments.length===4&&segments[3]==="planning-link"&&method==="POST"){
  if(!can(session,"orders","edit"))return refuse("ROLE_FORBIDDEN",403);
  if(record.status!=="Draft")return refuse("ONLY_DRAFTS_CAN_BE_EDITED",409);
  let input;try{input=await readJSON(request);}catch{return refuse("INVALID_LINK_REQUEST",422);}
  if(input.expectedRevision!==record.revision)return refuse("REVISION_CONFLICT",409);
  const savedPlan=JSON.parse(record.plan_json||"{}");
  if(protectedPO(savedPlan))return refuse("PROTECTED_PO_PLANNING_REVIEW_REQUIRED",409);
   const sync=await syncPlanningFromPO(env.DB,savedPlan,id,session.id,{eventId:String(input.eventId||""),planner});
  if(sync.status!=="linked")return send({ok:false,error:"PLANNING_LINK_REVIEW",message:sync.message||"The event could not be linked.",candidates:sync.candidates||[]},409);
  savedPlan.planningEventId=sync.eventId;savedPlan.planningInputStamp=sync.stamp;
  const next=record.revision+1,ts=clock(),p=JSON.stringify(savedPlan);
  const statements=[
   ...(sync.statements||[]),
   env.DB.prepare("UPDATE po_orders SET plan_json=?,revision=?,updated_at=? WHERE id=? AND revision=? AND status='Draft' AND EXISTS(SELECT 1 FROM weekly_planning_po_links WHERE order_id=? AND event_id=?)").bind(p,next,ts,id,record.revision,id,sync.eventId),
   env.DB.prepare("INSERT INTO po_order_revisions(order_id,revision,changed_by,plan_json,snapshot_json,changed_at) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(id,next,session.id,p,record.snapshot_json,ts)
  ];
  const result=await env.DB.batch(statements),updated=result[(sync.statements||[]).length];
  if(!updated?.meta?.changes)return refuse("REVISION_CONFLICT",409);
  const publicSync=Object.fromEntries(Object.entries(sync).filter(([key])=>key!=="statements"));
  return send({ok:true,order:{id,number:record.po_number,revision:next,status:"Draft"},planningSync:publicSync,message:"PLANNING_LINKED"});
 }
 if(segments.length===4&&segments[3]==="routing"&&method==="POST"){
  if(session.role!=="Admin"||!can(session,"orders","edit"))return refuse("ROLE_FORBIDDEN",403);
  if(record.status!=="Draft")return refuse("ONLY_DRAFTS_CAN_BE_EDITED",409);
  let input,changes;
  try{input=await readJSON(request);changes=cleanSourceAllocation(input.changes);}
  catch{return refuse("INVALID_SOURCE_ALLOCATION",422);}
  if(input.expectedRevision!==record.revision)return refuse("REVISION_CONFLICT",409);
  const linked=await getPlanningEvent(env.DB,String(input.eventId||""));
  if(linked?.order?.id!==id)return refuse("PLANNING_EVENT_NOT_LINKED",409);
  if(linked.order.stale)return refuse("APPLY_LATEST_PLANNING_DETAILS_FIRST",409);
  const before=JSON.parse(record.snapshot_json),saved=JSON.parse(record.plan_json);
   let amendment;try{assertProtectedSavedOrder(saved,before,linked,id);amendment=protectedPOAmendment(saved,input,{revision:record.revision,actor:session.id,kind:"routing",at:clock()});}catch(e){return refuse(e.message,409);}
  const oldRows=new Map(before.order.map(row=>[String(row.id),row]));
  if(!Object.keys(changes).length||Object.keys(changes).some(key=>!oldRows.has(key)||/garnish/i.test(oldRows.get(key).category)))return refuse("INVALID_SOURCE_ALLOCATION",422);
  let updatedPlan,snapshot;
  try{
   updatedPlan=validatePlan({...saved,sourceAllocation:{...saved.sourceAllocation,...changes}});
   if(protectedPO(saved)){
     await resolvePOPackagePolicy(env.DB,saved,updatedPlan,session);
     assertProtectedPOEdit(saved,saved,updatedPlan);
    }else if(saved.packagePolicy)updatedPlan.packagePolicy=saved.packagePolicy;
   if(saved.eventCustomRecipes)updatedPlan.eventCustomRecipes=saved.eventCustomRecipes;
   if(saved.customPORecipes)updatedPlan.customPORecipes=saved.customPORecipes;
   if(saved.standalonePackageSelection)updatedPlan.standalonePackageSelection=saved.standalonePackageSelection;
   const data=await loadMasters(env.DB);
   const {vendors}=await loadLookupMasters(env.DB);
   const locations=await orderLocations(env.DB,data.ingredients,vendors),destinations=orderDestinations(vendors);
   validateOrderLocations({sourceOverrides:Object.fromEntries(Object.entries(changes).filter(([,x])=>x.warehouseQty>0).map(([id])=>[id,"Unit"]))},data.ingredients,locations,destinations);
   if(saved.warehouseRecipeGlasses===true)updatedPlan.warehouseRecipeGlasses=true;
   await prepareReviewedOffers(env.DB,data,updatedPlan,saved.eventDate);
   snapshot=calculateOrder(data,updatedPlan);assertProtectedProcurementSnapshot(updatedPlan,snapshot);
  }catch(e){if(e?.status===409)return refuse(e.message,409);return refuse(e?.status===503||e.message==="PRODUCT_NOT_AVAILABLE_AT_LOCATION"?e.message:"INVALID_SOURCE_ALLOCATION",e?.status===503?503:422);}
  if(snapshot.issues.length||snapshot.unresolvedGuides.length)
   return send({ok:false,error:"ROUTING_REQUIRES_REVIEW",message:snapshot.issues[0]||"Open Build PO and check the existing quantities before allocating."},422);
  const totals=rows=>{
   const result=new Map();
   for(const row of rows)result.set(String(row.id),(result.get(String(row.id))||0)+row.quantity*(row.packFactor||1));
   return result;
  };
  const newDestinations=snapshot.order.filter(row=>Object.hasOwn(changes,String(row.id))&&!before.order.some(old=>String(old.id)===String(row.id)&&old.source===row.source));
  let routingLocations,routingDestinations;
  try{
   const data=await loadMasters(env.DB),{vendors}=await loadLookupMasters(env.DB);
   routingLocations=await orderLocations(env.DB,data.ingredients,vendors);routingDestinations=orderDestinations(vendors);
   for(const row of newDestinations)validateOrderLocations({sourceOverrides:{[row.id]:row.source}},data.ingredients,routingLocations,routingDestinations);
  }catch(e){return refuse(e.message==="PRODUCT_NOT_AVAILABLE_AT_LOCATION"?e.message:"INVALID_SOURCE_ALLOCATION",422);}
  const old=totals(before.order),fresh=totals(snapshot.order);
  if(old.size!==fresh.size||[...old].some(([key,qty])=>fresh.get(key)!==qty))
   return send({ok:false,error:"PO_CALCULATION_CHANGED",message:"Saved quantities differ from the current calculation. Review and save them in Build PO before reallocating."},409);
  const hallTotals=(rows,key)=>{
   const items=rows.filter(x=>String(x.id)===key);
   if(!items.every(x=>x.orderHallQuantities?.length))return null;
   const values=new Map();
   for(const x of items)for(const h of x.orderHallQuantities)
    values.set(h.hall,(values.get(h.hall)||0)+h.quantity*(x.packFactor||1));
   return values;
  };
  for(const key of Object.keys(changes)){
   const oldHalls=hallTotals(before.order,key),newHalls=hallTotals(snapshot.order,key);
   if(oldHalls&&(!newHalls||newHalls.size!==oldHalls.size||[...oldHalls].some(([hall,qty])=>newHalls.get(hall)!==qty)))
    return send({ok:false,error:"PO_HALL_ALLOCATION_CHANGED",message:"The latest hall allocation differs from the saved PO. Review and save it in Build PO before reallocating."},409);
  }
  // Routing changes only the selected destinations. Keep all other saved lines as they were.
  snapshot.order=[...before.order.filter(row=>!Object.hasOwn(changes,String(row.id))),...snapshot.order.filter(row=>Object.hasOwn(changes,String(row.id)))].sort((a,b)=>a.source.localeCompare(b.source)||a.ingredient.localeCompare(b.ingredient));
  snapshot.availabilityWarnings=orderAvailabilityWarnings(snapshot.order,routingLocations,routingDestinations);
  const recalculated=new Map(snapshot.breakdownRows.map(row=>[String(row.id),row]));
  snapshot.breakdownRows=(before.breakdownRows||[]).map(row=>Object.hasOwn(changes,String(row.id))?recalculated.get(String(row.id))||row:row);
  snapshot.meta=before.meta||snapshot.meta;
  const net=Math.round(snapshot.order.reduce((sum,row)=>sum+(Number(row.net)||0),0)*100)/100;
  const vat=Math.round(net*(snapshot.meta.vat||0))/100;
  snapshot.totals={net,vat,gross:Math.round((net+vat)*100)/100,unpriced:snapshot.order.filter(row=>row.priceMissing).length};
  const changesForNotice=await recordRoutingChanges(env.DB,before,snapshot);
  updatedPlan={...saved,sourceAllocation:updatedPlan.sourceAllocation,...(amendment?{protectedAmendment:amendment}:{})};
  const next=record.revision+1,ts=clock(),p=JSON.stringify(updatedPlan),s=JSON.stringify(snapshot);
  const [changed]=await env.DB.batch([
   env.DB.prepare("UPDATE po_orders SET plan_json=?,snapshot_json=?,revision=?,updated_at=? WHERE id=? AND revision=? AND status='Draft'").bind(p,s,next,ts,id,record.revision),
   env.DB.prepare("INSERT INTO po_order_revisions(order_id,revision,changed_by,plan_json,snapshot_json,changed_at) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(id,next,session.id,p,s,ts)
  ]);
  if(!changed.meta?.changes)return refuse("REVISION_CONFLICT",409);
  const mailOutcomes=await notifyDrinksAmendments(env,session,{...record,revision:next},record,snapshot,updatedPlan);
  return send({ok:true,mailOutcomes,order:{id,number:record.po_number,revision:next,status:"Draft"},snapshot,routingAlert:routingAlert(changesForNotice),dispatchAlert:warehouseAllocationChanged(before,snapshot)?dispatchNotice:""});
 }
 // A protected historical snapshot remains viewable, but cannot be issued
 // against a stale or missing Planning link or altered service policy.
 if(segments.length===4&&["export-options","routing-email","preview","docx","send-mail","whatsapp"].includes(segments[3])){
  const saved=JSON.parse(record.plan_json||"{}");
  if(protectedPO(saved)){
   try{
    const link=saved.planningEventId?await getPlanningEvent(env.DB,saved.planningEventId):null;
    assertProtectedSavedOrder(saved,JSON.parse(record.snapshot_json),link,id);
   }catch(e){return refuse(e.message||"PROTECTED_PO_PLANNING_REVIEW_REQUIRED",409);}
  }
 }
 if(segments.length===4&&segments[3]==="export-options"&&method==="GET"){
  if(record.status!=="Draft")return refuse("ONLY_ACTIVE_DRAFTS_CAN_EXPORT",409);
  const snapshot=JSON.parse(record.snapshot_json);
  let masters;try{masters=await exportMasters(env.DB);}catch{return refuse("EXPORT_MASTERS_UNAVAILABLE",503);}
  const routes=await getLiveMailSettings(env);
  return send({...exportOptions(record,snapshot,masters,routes,await removedSupplierNotices(env.DB,record,snapshot,masters,routes)),mixerReissueHeld:reissueHeld,officeSupplement:await linkedOfficePOSupplement(env.DB,record)});
 }
 if(segments.length===4&&segments[3]==="routing-email"&&method==="POST"){
  if(!can(session,"orders","edit"))return refuse("ROLE_FORBIDDEN",403);
  if(record.status!=="Draft")return refuse("ONLY_ACTIVE_DRAFTS_CAN_EXPORT",409);
  let input;try{input=await readJSON(request);}catch{return refuse("INVALID_EXPORT",422);}
  if(input.expectedRevision!==record.revision)return refuse("REVISION_CONFLICT",409);
  const snapshot=JSON.parse(record.snapshot_json);
  const routes=await getLiveMailSettings(env);
  const draft=(await removedSupplierNotices(env.DB,record,snapshot,await exportMasters(env.DB),routes)).find(x=>x.vendorId===input.vendorId&&x.to===input.recipients&&x.correctionKey===input.correctionKey);
  if(!draft)return refuse("MAIL_RECIPIENTS_CHANGED_REFRESH",409);
  const dispatchKey="routing-update:"+await sha256Hex(JSON.stringify([id,draft.vendorId,draft.to,draft.body,draft.previousKey||""]));
  try{await stageSupplierMailSnapshot(env.DB,dispatchKey,draft.supplierSnapshot);await sendRoutedMail(env,{kind:"drinks",dispatchKey,...draft,from:routes.gmailSender,replyTo:routes.poFrom,actor:session.id});}
  catch(e){return refuse(/^[A-Z_]+$/.test(e.message)?e.message:"MAIL_STATUS_UNKNOWN_CHECK_SENT_ITEMS",409);}
  return send({ok:true,submitted:true});
 }
 if(segments.length===4&&segments[3]==="preview"&&method==="GET"){
  if(record.status!=="Draft")return refuse("ONLY_ACTIVE_DRAFTS_CAN_EXPORT",409);
  const source=url.searchParams.get("source")||"";
  if(!validPOSource(source))return refuse("INVALID_SUPPLIER_SOURCE",422);
  const snapshot=JSON.parse(record.snapshot_json);
  let masters;try{masters=await exportMasters(env.DB);}catch{return refuse("EXPORT_MASTERS_UNAVAILABLE",503);}
  const saved=JSON.parse(record.plan_json||"{}"),halls=resolveHalls(saved.halls);
  let table;
  try{table=supplierExportTable(snapshot,source,masters.ingredients,halls,saved.halls?.Default);}
  catch{return refuse("INVALID_SAVED_SNAPSHOT",422);}
  return send({ok:true,poNumber:record.po_number,revision:record.revision,eventName:record.event_name,
   eventDate:record.event_date,deliveryDate:saved.deliveryDate||record.event_date,deliveryTime:saved.deliveryTime||"",halls,eventNumber:saved.eventNumber||"",venue:record.venue,source,...table});
 }
 if(segments.length===4&&["docx","send-mail","whatsapp"].includes(segments[3])&&method==="POST"){
  if(record.status!=="Draft")return refuse("ONLY_ACTIVE_DRAFTS_CAN_EXPORT",409);
  const saved=JSON.parse(record.plan_json||"{}");
  let input,fields,masters;
  try{
   input=await readJSON(request);
   if(input.expectedRevision!==record.revision)return refuse("REVISION_CONFLICT",409);
   fields=validExportFields({...input,deliveryTime:saved.deliveryTime||input.deliveryTime});
   if(warehouseSource(fields.source))return refuse("WAREHOUSE_ROUTED_TO_BLUE_ZONE_NO_WORD_OR_EMAIL",409);
   const deliveryEvent=saved.planningEventId?(await getPlanningEvent(env.DB,saved.planningEventId))?.event:null;
   const issue=checkDelivery({...saved,deliveryDate:fields.deliveryDate,deliveryTime:fields.deliveryTime},deliveryEvent);
   if(issue)return refuse(issue,422);
   masters=await exportMasters(env.DB);
  }catch(e){return refuse(["EXPORT_MASTER_NOT_IMPORTED"].includes(e.message)?"EXPORT_MASTERS_UNAVAILABLE":e.message||"INVALID_EXPORT",422);}
  const vendor=masters.vendors.find(v=>String(v.id)===fields.vendorId);
  if(!warehouseSource(fields.source)&&!vendor)return refuse("SUPPLIER_NOT_IN_MASTER",422);
  let bytes;
  const snapshot=JSON.parse(record.snapshot_json);
  if(segments[3]==="whatsapp"){
   if(!can(session,"orders","edit"))return refuse("ROLE_FORBIDDEN",403);
   if(!["manual-review","manual-sent","manual-acknowledged"].includes(input.action))return refuse("MANUAL_REVIEW_REQUIRED",422);
   const whatsapp=normalizeWhatsApp(vendor?.whatsapp);if(!whatsapp)return refuse("WHATSAPP_NUMBER_REQUIRED",422);
   const halls=resolveHalls(saved.halls);
   let table;try{table=supplierExportTable(snapshot,fields.source,masters.ingredients,halls,saved.halls?.Default);}catch{return refuse("INVALID_SAVED_SNAPSHOT",422);}
   if(!table.items.length)return refuse("SUPPLIER_HAS_NO_ITEMS",422);
   const label=masterText(vendor.vendor_name),templates=await getManualTemplates(env.DB);
   const message=renderManualTemplate(templates.po,manualPOText({...table,poNumber:record.po_number,eventName:record.event_name,venue:record.venue},{...fields,eventDate:record.event_date,supplier:label}));
   const reviewKey=await sha256Hex(JSON.stringify(["manual-whatsapp","drinks",record.id,record.revision,fields.source,fields.vendorId,whatsapp,message]));
   const route={kind:"drinks",id:fields.vendorId,eventIds:[record.id],whatsapp,reviewKey};
   if(input.action==="manual-review")return send({ok:true,body:message,whatsapp,reviewKey,manualStatus:await readManualStatus(env.DB,reviewKey)});
   if(input.reviewKey!==reviewKey)return refuse("MANUAL_MESSAGE_CHANGED_REFRESH",409);
   try{return send({ok:true,manualStatus:await recordManualStatus(env.DB,route,session.id,input.action)});}catch(e){return refuse(e.message,409);}
  }
  if(segments[3]==="send-mail"){
   if(!can(session,"orders","edit"))return refuse("ROLE_FORBIDDEN",403);
   if(!["review","send"].includes(input.action))return refuse("MAIL_REVIEW_REQUIRED",422);
   const [routes,templates]=await Promise.all([getLiveMailSettings(env),getMailTemplates(env)]);
   const unit=warehouseSource(fields.source),label=unit?(fields.source==="Unit"?"Warehouse / Unit":"Warehouse-ALC"):masterText(vendor.vendor_name);
   const to=unit?warehouseMailGroup(masters.vendors,routes):vendorMailGroup(vendor,routes);
   if(!to)return refuse("MAIL_GROUP_REQUIRED",422);
   const halls=resolveHalls(saved.halls);
   let table;
   try{table=supplierExportTable(snapshot,fields.source,masters.ingredients,halls,saved.halls?.Default);}
   catch(e){return refuse(/^[A-Z_]+$/.test(e.message)?e.message:"INVALID_SAVED_SNAPSHOT",422);}
   if(!table.items.length)return refuse("SUPPLIER_HAS_NO_ITEMS",422);
   const items=table.items.map(item=>{
    const locations=table.locations.map((hall,i)=>item.locationQuantities?.[i]?hall+" "+item.locationQuantities[i]:"").filter(Boolean);
    return item.item+" · "+item.quantity+" "+item.unit+(locations.length?" · "+locations.join(", "):"")+(item.remarks?" · "+item.remarks:"");
   });
   const details=[
    (snapshot.routingUpdates?.length?"Revised drinks purchase order ":"Drinks purchase order ")+record.po_number,"Supplier: "+label,"Event: "+record.event_name+" · "+record.event_date,
    fields.eventNumber&&"Event number: "+fields.eventNumber,"Venue: "+record.venue,
    "Delivery: "+[fields.deliveryDate||record.event_date,fields.deliveryTime].filter(Boolean).join(" "),
    fields.deliveryAddress&&"Delivery address: "+fields.deliveryAddress,fields.deliveryContact&&"Contact on the day: "+fields.deliveryContact
   ].filter(Boolean).join("\n")+"\n\n"+items.join("\n");
   const key=JSON.stringify([fields.source,fields.vendorId]),history=await supplierMailHistory(env.DB,record.id,"Drinks"),prior=history.history.get(key);
   if(history.pending.has(key))return refuse("PREVIOUS_MAIL_STATUS_UNKNOWN",409);
   if(prior&&prior.to!==to)return refuse("PREVIOUS_SUPPLIER_RECIPIENT_CHANGED",409);
   const current={reference:record.po_number,date:record.event_date,venue:record.venue,event:record.event_name,logistics:{eventNumber:fields.eventNumber||"",deliveryDate:fields.deliveryDate||record.event_date,deliveryTime:fields.deliveryTime||"",deliveryAddress:fields.deliveryAddress||"",deliveryContact:fields.deliveryContact||""},lines:[...items].sort()};
   const diff=supplierRevision(current,prior);
   if(!diff)return refuse("SUPPLIER_ORDER_ALREADY_SUBMITTED",409);
   const revisionDetails=diff.type==="New"?details:[diff.type.toUpperCase()+" · Replace previous supplier order with the full order below.",details,...(diff.removed.length?["","Remove / supersede previous lines:",...diff.removed]:[])].join("\n");
   const draft={from:routes.gmailSender,replyTo:routes.poFrom,to,...renderMail(templates,"po",{type:diff.type==="New"?"Drinks":diff.type+" Drinks",reference:record.po_number,venue:record.venue,date:record.event_date,recipient:label,details:revisionDetails})};
   const reviewKey=await sha256Hex(JSON.stringify([record.id,record.revision,fields.source,fields.vendorId,prior?.dispatchKey||"",draft]));
   if(input.action==="review")return send({ok:true,draft,reviewKey,directMail:routes.directMail});
   if(input.reviewKey!==reviewKey)return refuse("MAIL_RECIPIENTS_CHANGED_REFRESH",409);
   // Do not stage a supplier snapshot when no mailbox can submit the reviewed draft.
   if(!routes.directMail)return refuse("MAILBOX_CONNECTION_REQUIRED",409);
   try{const dispatchKey=JSON.stringify([record.id,record.revision,fields.source,fields.vendorId]);await stageSupplierMailSnapshot(env.DB,dispatchKey,{orderId:record.id,kind:"Drinks",key,to,next:current});await sendSavedPO(env,{order:record,source:fields.source,vendorId:fields.vendorId,...draft,actor:session.id});}
   catch(e){return refuse(/^[A-Z_]+$/.test(e.message)?e.message:"MAIL_STATUS_UNKNOWN_CHECK_SENT_ITEMS",409);}
   return send({ok:true,submitted:true});
  }
  const companyLogo=await loadCompanyLogo(env.DB);
  let companyProfile=null;
  try{companyProfile=await env.DB.prepare("SELECT company_name,address,phone,email,website,vat_number,registration_number,purchasing_contact,po_footer FROM po_company_profile WHERE singleton=1").first();}catch{/* Older test/development databases may not have migration 0011 yet. */}
  try{bytes=createSupplierDocx({order:record,snapshot,source:fields.source,vendor,companyLogo,companyProfile,
   delivery:{...fields,halls:resolveHalls(saved.halls),defaultHall:saved.halls?.Default},masters:masters.ingredients});}
  catch(e){return refuse(["SUPPLIER_HAS_NO_ITEMS","INVALID_SAVED_SNAPSHOT","INVALID_SNAPSHOT_ITEM","SUPPLIER_MASTER_INCOMPLETE","DOCUMENT_TOO_LARGE","INVALID_PO_METADATA"].includes(e.message)?e.message:"WORD_EXPORT_FAILED",422);}
  const name=supplierDocxFilename({number:record.po_number,source:fields.source,vendorName:warehouseSource(fields.source)?(fields.source==="Unit"?"Warehouse":"Warehouse-ALC"):vendor?.vendor_name,venue:record.venue});
  return new Response(bytes,{status:200,headers:{
   "Content-Type":"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
   "Content-Disposition":'attachment; filename="'+name+'"',
   "Content-Length":String(bytes.byteLength),
   "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY"
  }});
 }
 if(segments.length===3&&method==="GET")return send({ok:true,order:display(record),plan:JSON.parse(record.plan_json),snapshot:JSON.parse(record.snapshot_json)});
 if(segments.length===4&&segments[3]==="revisions"&&method==="GET"){
  const rows=await env.DB.prepare("SELECT revision,changed_by,changed_at FROM po_order_revisions WHERE order_id=? ORDER BY revision DESC LIMIT 100").bind(id).all();
  return send({ok:true,revisions:rows.results||[]});
 }
 if(segments.length===3&&method==="PATCH"){
  if(record.status!=="Draft")return refuse("ONLY_DRAFTS_CAN_BE_EDITED",409);
  let input,calculated;try{input=await readJSON(request);if(!Number.isInteger(input.expectedRevision)||input.expectedRevision!==record.revision)return refuse("REVISION_CONFLICT",409);const previous=JSON.parse(record.plan_json);assertProtectedPOEdit(previous,input);if(previous.packagePolicy&&!input.planningEventId&&!input.standalonePackageSelection)return refuse("PACKAGE_SELECTION_REQUIRED",409);if(previous.standalonePackageSelection&&!input.standalonePackageSelection&&!input.planningEventId)return refuse("PACKAGE_SELECTION_REQUIRED",409);calculated=await calculateSnapshot(env,input,session);assertProtectedPOEdit(previous,input,calculated.plan);const amendment=protectedPOAmendment(previous,input,{revision:record.revision,actor:session.id,at:clock()});if(amendment)calculated.plan.protectedAmendment=amendment;}catch(e){if(e?.status===503||e?.status===409)return refuse(e.message,e.status);return refuse(["CALCULATION_WARNINGS_MUST_BE_RESOLVED","MANUAL_GUIDE_QUANTITY_REQUIRED","INVALID_DELIVERY_TIME","INVALID_DELIVERY_DATE","PRODUCT_NOT_AVAILABLE_AT_LOCATION"].includes(e.message)?e.message:"INVALID_DRAFT",422,e.message==="CALCULATION_WARNINGS_MUST_BE_RESOLVED"?e.details:undefined);}
  const warehouseChanged=warehouseAllocationChanged(JSON.parse(record.snapshot_json),calculated.snapshot);
  let linked=null;
   if(input.planningEventId&&input.planningInputStamp){
    if(!can(session,"orders","edit"))return refuse("ROLE_FORBIDDEN",403);
    const current=await getPlanningEvent(env.DB,String(input.planningEventId));
    if(current?.order?.id!==id||current.stamp!==input.planningInputStamp)return refuse("PLANNING_EVENT_CHANGED_OR_LINKED",409);
    const issue=checkDelivery(input,current.event);
    if(issue)return refuse(issue,422);
    linked=await syncPlanningFromPO(env.DB,calculated.plan,id,session.id,{eventId:String(input.planningEventId),planner,warehouseChanged});
    if(linked.status!=="linked")return refuse("PLANNING_EVENT_CHANGED_OR_LINKED",409);
    calculated.plan.planningEventId=linked.eventId;calculated.plan.planningInputStamp=linked.stamp;
   }
   if(!linked&&checkDelivery(input))return refuse(checkDelivery(input),422);
   const changesForNotice=await recordRoutingChanges(env.DB,JSON.parse(record.snapshot_json),calculated.snapshot);
   const next=record.revision+1,p=JSON.stringify(calculated.plan),s=JSON.stringify(calculated.snapshot),ts=clock();
   const update=linked
    ?env.DB.prepare("UPDATE po_orders SET event_name=?,event_date=?,venue=?,plan_json=?,snapshot_json=?,revision=?,updated_at=? WHERE id=? AND revision=? AND status='Draft' AND EXISTS(SELECT 1 FROM weekly_planning_po_links WHERE order_id=? AND event_id=? AND input_stamp=?)").bind(calculated.plan.eventName,calculated.plan.eventDate,calculated.plan.venue,p,s,next,ts,id,record.revision,id,linked.eventId,linked.stamp)
    :env.DB.prepare("UPDATE po_orders SET event_name=?,event_date=?,venue=?,plan_json=?,snapshot_json=?,revision=?,updated_at=? WHERE id=? AND revision=? AND status='Draft'").bind(calculated.plan.eventName,calculated.plan.eventDate,calculated.plan.venue,p,s,next,ts,id,record.revision);
   const revisionStatement=env.DB.prepare("INSERT INTO po_order_revisions(order_id,revision,changed_by,plan_json,snapshot_json,changed_at) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(id,next,session.id,p,s,ts);
   if(linked){
    const batch=await env.DB.batch([...(linked.statements||[]),update,revisionStatement]);
    const updated=batch[(linked.statements||[]).length];
    if(!updated?.meta?.changes)return refuse("REVISION_CONFLICT",409);
   }else{
    const updated=await update.run();
    if(!updated.meta?.changes)return refuse("REVISION_CONFLICT",409);
    await env.DB.prepare("INSERT INTO po_order_revisions(order_id,revision,changed_by,plan_json,snapshot_json,changed_at) VALUES (?,?,?,?,?,?)").bind(id,next,session.id,p,s,ts).run();
   }
   const publicSync=linked?Object.fromEntries(Object.entries(linked).filter(([key])=>key!=="statements")):null;
   const mailOutcomes=await notifyDrinksAmendments(env,session,{...record,revision:next,event_name:calculated.plan.eventName,event_date:calculated.plan.eventDate,venue:calculated.plan.venue},record,calculated.snapshot,calculated.plan);
   return send({ok:true,mailOutcomes,order:{id,number:record.po_number,revision:next,status:"Draft"},snapshot:calculated.snapshot,message:"DRAFT_UPDATED",routingAlert:routingAlert(changesForNotice),dispatchAlert:warehouseChanged?dispatchNotice:"",planningSync:publicSync});
  }
if(segments.length===4&&segments[3]==="purge"&&method==="POST"){
  let input;try{input=await readJSON(request);}catch{return refuse("INVALID_ARCHIVE_REQUEST",422);}
  if(record.status!=="Cancelled"||input?.expectedRevision!==record.revision)return refuse("REVISION_CONFLICT",409);
  try{assertProtectedArchive(JSON.parse(record.plan_json));}catch(e){return refuse(e.message,409);}
  // D1 batch is transactional. Both statements use the same cancelled revision guard.
  const guard="id=? AND revision=? AND status='Cancelled'";
  const [,linkDeleted,deleted]=await env.DB.batch([
    env.DB.prepare("DELETE FROM po_order_revisions WHERE order_id=? AND EXISTS (SELECT 1 FROM po_orders WHERE "+guard+")").bind(id,id,record.revision),
    env.DB.prepare("DELETE FROM weekly_planning_po_links WHERE order_id=? AND EXISTS (SELECT 1 FROM po_orders WHERE "+guard+")").bind(id,id,record.revision),
    env.DB.prepare("DELETE FROM po_orders WHERE "+guard).bind(id,record.revision)
   ]);
   if(!deleted.meta?.changes)return refuse("REVISION_CONFLICT",409);
   return send({ok:true,message:"DRAFT_PERMANENTLY_DELETED"});
 }
 if(segments.length===4&&["cancel","restore"].includes(segments[3])&&method==="POST"){
  const deleting=segments[3]==="cancel",from=deleting?"Draft":"Cancelled",to=deleting?"Cancelled":"Draft";
  let input;try{input=await readJSON(request);}catch{return refuse("INVALID_ARCHIVE_REQUEST",422);}
  if(record.status!==from||input?.expectedRevision!==record.revision)return refuse("REVISION_CONFLICT",409);
  try{assertProtectedArchive(JSON.parse(record.plan_json));}catch(e){return refuse(e.message,409);}
  const changed=await env.DB.prepare("UPDATE po_orders SET status=?,updated_at=? WHERE id=? AND revision=? AND status=?")
   .bind(to,clock(),id,record.revision,from).run();
  if(!changed.meta?.changes)return refuse("REVISION_CONFLICT",409);
  const mailOutcomes=deleting?await notifyDrinksAmendments(env,session,{...record,status:to},record,{order:[]},JSON.parse(record.plan_json||"{}")):[];
  return send({ok:true,mailOutcomes,message:deleting?"DRAFT_DELETED":"DRAFT_RESTORED"});
 }
 return refuse("NOT_FOUND",404);
}
