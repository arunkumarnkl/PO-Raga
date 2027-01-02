import {items,rules} from "./cclg-rules.mjs";
export {items,rules};
export const thaliTypes=Object.freeze(["Steel","Compartment","EPNS","Copper"]);
export const defaultKatoriPerThali=type=>type==="Compartment"?2:0;
export const thaliQuantity=guests=>Math.ceil(Math.max(0,guests)*105/100);
export const katoriQuantity=(guests,settings={})=>(settings.thaliType==="Compartment"?thaliQuantity(guests):guests)*(settings.katori??defaultKatoriPerThali(settings.thaliType));
const cleanText=(v,max=120)=>{
 if(v==null)return "";
 if(typeof v!=="string"||v.length>max||/[\x00-\x1F]/.test(v))throw Error("Invalid CCLG text.");
 return v.trim();
};
const number=v=>{
 if(!Number.isSafeInteger(v)||v<0||v>1000000)throw Error("Enter a whole CCLG quantity between 0 and 1,000,000.");
 return v;
};
function entries(value,limit){
 const list=Object.entries(value??{});
 if(list.length>limit||list.some(([k])=>["__proto__","constructor","prototype"].includes(k)))throw Error("Invalid CCLG entries.");
 return list;
}

const validDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||"")&&!Number.isNaN(Date.parse(value+"T12:00:00Z"));
const validTime=value=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value||"");
// All PO types share the same local service day and delivery ceiling.
export function firstFloorArrival(event={}){
 const times=(event.waiterShifts||[]).filter(row=>row.count==null||Number(row.count)>0).map(row=>row.start).filter(validTime);
 return times.sort()[0]||(validTime(event.firstArrival)?event.firstArrival:"");
}
export function deliveryLimit(date,arrival){
 if(!validDate(date)||!validTime(arrival))return null;
 const day=new Date(date+"T00:00:00Z");
 if(day.toISOString().slice(0,10)!==date)return null;
 const minutes=Number(arrival.slice(0,2))*60+Number(arrival.slice(3));
 day.setUTCMinutes(minutes-30);
 return {date:day.toISOString().slice(0,10),time:day.toISOString().slice(11,16),crossesMidnight:minutes<30};
}
export function deliveryProblem(event,info,confirmed=false){
 const arrival=firstFloorArrival(event)||info.floorArrival;
 const limit=deliveryLimit(event.date,arrival);
 if(!limit)return "Enter the first floor staff arrival time and event date before saving.";
 if(!validDate(info.deliveryDate)||!validTime(info.deliveryTime))return "Enter the delivery date and time.";
 if(info.deliveryDate+" "+info.deliveryTime>limit.date+" "+limit.time)return "Choose delivery by "+limit.date+" at "+limit.time+" (30 minutes before floor staff arrive).";
 if(limit.crossesMidnight&&!confirmed)return "Confirm delivery on the evening before floor staff arrive.";
 return "";
}
export function confirmPODelivery(event,info,ask){
 const problem=deliveryProblem(event,info,true);
 if(problem)return problem;
 if(deliveryProblem(event,info)&&!ask("Floor staff arrive just after midnight. Confirm earlier delivery on "+info.deliveryDate+" at "+info.deliveryTime+"?"))return "Earlier delivery was not confirmed.";
 return "";
}
export function deliveryHint(event,limit){
 if(!limit)return "Enter the first floor staff arrival to calculate delivery.";
 const access=event.calc?.accessTime;
 return "Latest delivery "+limit.date+" at "+limit.time+" · 30 minutes before floor staff arrive."+
 (validTime(access)&&limit.date===event.date&&limit.time<access?" Check venue access at "+access+" before booking.":"");
}
export function cleanCCLGLogistics(raw={}){
 const x=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw:{};
 const deliveryDate=cleanText(x.deliveryDate,10),pickupDate=cleanText(x.pickupDate,10);
 const deliveryTime=cleanText(x.deliveryTime,5),pickupTime=cleanText(x.pickupTime,5);
 for(const d of [deliveryDate,pickupDate])if(d&&!validDate(d))throw Error("Enter a valid delivery or pickup date.");
 for(const t of [deliveryTime,pickupTime])if(t&&!validTime(t))throw Error("Enter delivery and pickup times in HH:MM format.");
 return {
  deliveryDate,deliveryTime,pickupDate,pickupTime,
  ...(validTime(x.floorArrival)?{floorArrival:x.floorArrival}:{}),
  deliveryAddress:cleanText(x.deliveryAddress,350),
  contactName:cleanText(x.contactName,100),
  contactPhone:cleanText(x.contactPhone,40),
  instructions:cleanText(x.instructions,350)
 };
}
// The planning arrival is not a supplier booking; offer an explicit draft suggestion.
export function cclgDeliverySuggestion(event={}){
 const limit=deliveryLimit(event.date,firstFloorArrival(event));
 if(limit)return {date:limit.date,time:limit.time};
 if(!validDate(event.date)||!validTime(event.sheetClocks?.guestArrival))return null;
 const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
 const access=event.operationalTimingVersion===1&&validTime(event.calc?.accessTime)?minutes(event.calc.accessTime):null;
 const suggested=Math.max(minutes(event.sheetClocks.guestArrival)-30,access??-30);
 const day=new Date(event.date+"T12:00:00Z");
 if(suggested<0)day.setUTCDate(day.getUTCDate()-1);
 const t=(suggested+1440)%1440;
 return {date:day.toISOString().slice(0,10),time:String(Math.floor(t/60)).padStart(2,"0")+":"+String(t%60).padStart(2,"0")};
}
export function defaultCCLGLogistics(event={},venue={},stored={}){
 // The saved order always wins. Defaults are suggestions, never invented times.
 const existing=cleanCCLGLogistics(stored);
 const day=validDate(event.date)?event.date:"";
 const floorArrival=firstFloorArrival(event)||existing.floorArrival,limit=deliveryLimit(day,floorArrival);
 const finish=validTime(event.calc?.eventFinish)?event.calc.eventFinish:validTime(event.calc?.barClose)?event.calc.barClose:"";
 let pickupDate=day;
 if(finish&&validTime(event.sheetClocks?.guestArrival)&&finish<=event.sheetClocks.guestArrival&&day){
  const next=new Date(day+"T12:00:00Z");next.setUTCDate(next.getUTCDate()+1);
  pickupDate=next.toISOString().slice(0,10);
 }
 return {
  ...(floorArrival?{floorArrival}:{}),
  deliveryDate:existing.deliveryDate||limit?.date||day,
  deliveryTime:existing.deliveryTime||limit?.time|| (validTime(event.deliveryTime)?event.deliveryTime:""),
  pickupDate:existing.pickupDate||pickupDate,
  pickupTime:existing.pickupTime||finish,
  deliveryAddress:existing.deliveryAddress||event.deliveryAddress||venue.address||"",
  contactName:existing.contactName||event.dayName||event.contactName||"",
  contactPhone:existing.contactPhone||event.dayPhone||event.contactPhone||"",
  instructions:existing.instructions
 };
}
const escapeDoc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateGB=value=>validDate(value)?value.slice(8,10)+"/"+value.slice(5,7)+"/"+value.slice(0,4):"To confirm";
const viewValue=value=>escapeDoc(value||"To confirm");
export const isWarehouseBlueRoute=source=>["warehouse","warehouseunit","warehousealc","ragasaanunit"].includes(String(source||"").toLowerCase().replace(/[^a-z]/g,""));
export function renderCCLGPrintDocument({kind="CCLG",event={},venue={},order={},source=""}={}){
 const logistic=defaultCCLGLogistics(event,venue,order.logistics);
 // CCLG Warehouse routes use Blue Zone; preserve existing Linen/Furniture/Ice export behaviour.
 const blueOnly=kind==="CCLG";
 const selected=(order.deliveries||[]).filter(x=>x.source!=="Venue provided"&&(!blueOnly||!isWarehouseBlueRoute(x.source))&&(!source||x.source===source));
 const sources=[...new Set(selected.map(x=>x.source))];
 const no=event.no||event.reference||"—",venueName=venue.name||event.venue||"Venue";
 const fields=[
  ["Event date",dateGB(event.date)],["Delivery date",dateGB(logistic.deliveryDate)],
  ["Delivery time",logistic.deliveryTime||"To confirm"],
  ["Pickup date",dateGB(logistic.pickupDate)],
  ["Pickup time (closing / carriages)",logistic.pickupTime||"To confirm"],
  ["Contact on the day",[logistic.contactName,logistic.contactPhone].filter(Boolean).join(" · ")||"To confirm"]
 ];
 return sources.map(supplier=>{
  const lines=selected.filter(x=>x.source===supplier);
  const grouped=new Map();
  for(const d of lines){
   const category=d.category||items[d.id]?.[0]||"Other items";
   if(!grouped.has(category))grouped.set(category,[]);
   grouped.get(category).push(d);
  }
  const rows=[...grouped].map(([category,ds])=>
   '<tr class="po-doc-category"><th scope="rowgroup" colspan="6">'+escapeDoc(category)+'</th></tr>'+
   ds.map(d=>'<tr><td>'+escapeDoc(d.name)+'</td><td>'+escapeDoc(d.variety||"—")+'</td><td>'+escapeDoc(d.hall||"—")+
   '</td><td class="po-doc-num">'+escapeDoc(d.qty)+'</td><td class="po-doc-num">'+escapeDoc(d.order)+
   '</td><td>'+escapeDoc(d.unit||(d.pack>1?"Crate × "+d.pack:"Each"))+'</td></tr>').join("")
  ).join("");
  return '<section class="po-document print-page" aria-label="'+escapeDoc(kind+' PO for '+supplier)+'">'+
   '<div class="po-doc-brand"><strong>RAGASAAN</strong><span>PURCHASE ORDER · '+escapeDoc(kind.toUpperCase())+'</span></div>'+
   '<div class="po-doc-top"><div><h2>'+escapeDoc(venueName)+'</h2><p class="po-doc-address">'+viewValue(logistic.deliveryAddress)+'</p></div>'+
   '<div class="po-doc-reference"><strong>Event '+escapeDoc(no)+'</strong><span>'+dateGB(event.date)+'</span></div></div>'+
   '<div class="po-doc-destination"><strong>Supplier / dispatch source:</strong> '+escapeDoc(supplier)+'</div>'+
   '<div class="po-doc-details">'+fields.map(([key,value])=>'<div><strong>'+escapeDoc(key)+'</strong><span>'+escapeDoc(value)+'</span></div>').join("")+'</div>'+
   '<h3>Items to supply</h3><table class="po-doc-lines"><thead><tr>'+
   ["Item","Variety","Hall / location","Required","Order qty","Unit"].map(x=>'<th scope="col">'+x+'</th>').join("")+
   '</tr></thead><tbody>'+rows+'</tbody></table>'+
   (logistic.instructions?'<div class="po-doc-instructions"><strong>Delivery / pickup instructions:</strong> '+escapeDoc(logistic.instructions)+'</div>':"")+
   '<p class="po-doc-footer">Check the item quantities, delivery and collection timings before dispatch.</p></section>';
 }).join("")||(blueOnly?'<section class="po-document print-page"><h2>No external supplier items to print</h2><p>Warehouse items are routed to Blue Zone dispatch.</p></section>':'<section class="po-document print-page"><h2>No supplier items to print</h2></section>');
}

export function cleanHallRoutes(raw,automatic){
 if(raw==null)return [];
 if(!Array.isArray(raw)||raw.length>20)throw Error("Invalid hall routes.");
 if(!raw.length)return [];
 if(automatic!==true)throw Error("Hall routes require automatic routing.");
 const rows=raw.map(r=>{
  if(!r||typeof r!=="object"||Array.isArray(r)||Object.keys(r).length!==2||typeof r.hall!=="string"||typeof r.source!=="string"||!r.hall.trim()||!r.source.trim()||r.hall.length>65||r.source.length>160||/[\x00-\x1f]/.test(r.hall+r.source))throw Error("Invalid hall route.");
  return {hall:r.hall.trim(),source:r.source.trim()};
 });
 const norm=h=>h.toLowerCase().replace(/\s+/g," ");
 if(new Set(rows.map(r=>norm(r.hall))).size!==rows.length||new Set(rows.map(r=>r.source)).size<2)throw Error("Hall routes must be distinct by hall and contain mixed sources.");
 return rows;
}
export function savedHallRoute(line,hall){
 if(!line)return "";
 return line.hallRoutes?.length?line.hallRoutes.find(r=>r.hall===hall)?.source||"":line.source||"";
}
export function validateHallRouteDeliveries(order,expected){
 const errors=[];
 const entries=[...Object.entries(order.lines||{}).map(([id,line])=>({id,line,key:""})),...(order.extraLines||[]).map(line=>({id:line.baseId,line,key:line.key}))];
 for(const {id,line,key} of entries){
  if(!line.hallRoutes?.length)continue;
  const hallRows=order.deliveries.filter(d=>d.id===id&&(d.lineKey||"")===key);
  for(const r of line.hallRoutes){
   if(expected(id,line,r.hall)!==r.source)errors.push("Hall routing changed: "+r.hall+" / "+id);
   const matching=hallRows.filter(d=>d.hall===r.hall);
   if(r.source==="Venue provided"?matching.length!==0:matching.length!==1||matching[0].source!==r.source||!(matching[0].qty>0)||!(matching[0].pack>0)||matching[0].order!==Math.ceil(matching[0].qty/matching[0].pack))errors.push("Invalid hall delivery: "+r.hall+" / "+id);
  }
  if(hallRows.some(d=>savedHallRoute(line,d.hall)!==d.source||d.source==="Venue provided"))errors.push("Unexpected hall delivery: "+id);
 }
 return errors;
}
export function compareSplitDeliveries(order,expectedLines){
 const errors=[];
 const keyOf=d=>JSON.stringify([d.id,d.lineKey||"",d.hall]);
 const expected=new Map(),actual=new Map();
 for(const line of expectedLines){
  const a=line.hallRoutes||[],b=line.saved?.hallRoutes||[];
  const sort=x=>JSON.stringify([...x].sort((r,s)=>r.hall.localeCompare(s.hall)));
  if(sort(a)!==sort(b))errors.push("Hall route map mismatch: "+line.id);
  for(const d of line.deliveries){
   if(d.source==="Venue provided")continue;
   const row={id:line.id,lineKey:line.lineKey||"",hall:d.hall,source:d.source,qty:d.qty,pack:d.pack,order:d.order};
   const key=keyOf(row);
   if(expected.has(key))errors.push("Duplicate expected hall delivery.");
   expected.set(key,row);
  }
 }
 for(const d of order.deliveries||[]){
  const row={id:d.id,lineKey:d.lineKey||"",hall:d.hall,source:d.source,qty:d.qty,pack:d.pack,order:d.order};
  const key=keyOf(row);
  if(actual.has(key))errors.push("Duplicate saved hall delivery.");
  actual.set(key,row);
 }
 if(actual.size!==expected.size)errors.push("Delivery count changed.");
 for(const [key,row] of expected)if(JSON.stringify(actual.get(key))!==JSON.stringify(row))errors.push("Delivery quantity or route changed: "+row.id+" / "+row.hall);
 return errors;
}
// Event-specific custom lines are not master SKUs. Keep their finance reference
// and reviewed unit, supplier and location separate from automatic item formulas.
export function cleanFinanceCustomLines(raw,kind){
 if(raw==null)return [];
 if(!Array.isArray(raw)||raw.length>100)throw Error("Invalid custom PO lines.");
 const categories=kind==="CCLG"?["Crockery","Cutlery","Glass Ware","Service Gears","Coffee/Tea"]:[kind];
 const seen=new Set();
 return raw.map(x=>{
  if(!x||typeof x!=="object")throw Error("Invalid custom PO line.");
  const extraId=cleanText(x.extraId,36);
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(extraId)||seen.has(extraId))throw Error("Duplicate or invalid finance extra.");
  seen.add(extraId);
  const category=cleanText(x.category,40),name=cleanText(x.name,180),unit=cleanText(x.unit,24),source=cleanText(x.source,160),hall=cleanText(x.hall,120),qty=number(x.qty);
  if(!categories.includes(category)||!name||!unit||!source||!hall||!qty||source===venueRoute||isWarehouseBlueRoute(source))throw Error("Confirm the custom item category, quantity, unit, hall and external supplier.");
  if(!Number.isSafeInteger(x.extraRevision)||x.extraRevision<1)throw Error("Review the current finance extra revision.");
  return {extraId,extraRevision:x.extraRevision,category,name,unit,source,hall,qty};
 });
}
export function financeCustomDeliveries(rows){
 return rows.map(x=>({id:"fx-"+x.extraId,financeExtraId:x.extraId,category:x.category,unit:x.unit,hall:x.hall,name:x.name,variety:"",source:x.source,qty:x.qty,pack:1,order:x.qty}));
}
export function serviceChoiceKeys(style,name){
 return ["coffee","dessert","lassi",...(style==="Table service"?["buffetDessert"]:[]),...(style==="Buffet"&&/lunch|dinner/i.test(name)?["thali"]:[]),...(style==="Bowl food"?["white","colour","bowlFork"]:[])];
}
export function missingServiceChoices(settings,name){
 const choices=settings.choiceReview||{};
 return serviceChoiceKeys(settings.style,name).filter(key=>typeof choices[key]!=="boolean"||(choices[key]===true&&["white","colour","bowlFork"].includes(key)&&!(Number.isSafeInteger(settings[key])&&settings[key]>0)));
}
// Preserve unchanged legacy orders, but require explicit reviews for every
// session when a CCLG order is finalised or amended.
export function assertFinalCCLGServiceChoices(order,previous,sessions=[],previousSessions=[]){
 if(!order?.finalised)return;
 const names=sessions.map(s=>s.name),priorNames=previousSessions.map(s=>s.name);
 if(previous?.finalised&&JSON.stringify(names)===JSON.stringify(priorNames)){
  try{
   if(JSON.stringify(cleanOrder(order,"CCLG"))===JSON.stringify(cleanOrder(previous,"CCLG")))return;
  }catch{/* An invalid historical order must be reviewed before amendment. */}
 }
 if(!names.length||new Set(names).size!==names.length)throw Error("Confirm CCLG service choices for every meal session.");
 for(const name of names){
  const settings=order.sessions?.[name];
  if(!settings||missingServiceChoices(settings,name).length)throw Error("Confirm all required service choices and quantities for "+name+".");
 }
 if(Object.keys(order.sessions||{}).some(name=>!names.includes(name)))throw Error("Review CCLG sessions against the current event.");
}
export function cleanOrder(raw,kind="CCLG"){
 if(!raw)return null;
 const sessions=Object.fromEntries(entries(raw.sessions,20).map(([k,s])=>{
  const out={style:cleanText(s.style),hall:cleanText(s.hall,65)};
  if(!Object.hasOwn(rules,out.style))throw Error("Choose a service style.");
  for(const p of ["tables","katori","white","colour","bowlFork"])if(s[p]!=null)out[p]=number(s[p]);
  out.thaliType=cleanText(s.thaliType||"Steel",30);
  if(!thaliTypes.includes(out.thaliType))throw Error("Choose a valid Thali type.");
  for(const p of ["coffee","dessert","lassi","thali","buffetDessert"])out[p]=s[p]===true;
  if(kind==="CCLG"&&s.choiceReview!=null){
   const keys=serviceChoiceKeys(out.style,k);
   out.choiceReview={};
   for(const [key,value] of entries(s.choiceReview,10)){
    if(!keys.includes(key)||typeof value!=="boolean")throw Error("Invalid service choice.");
    out.choiceReview[key]=value;
    if(["white","colour","bowlFork"].includes(key)){if(!value)out[key]=0;}
    else out[key]=value;
   }
   if(raw.finalised===true&&missingServiceChoices(out,k).length)throw Error("Confirm all required service choices and quantities for "+k+".");
  }
  out.qty=Object.fromEntries(entries(s.qty,100).map(([id,v])=>{
   if(!Object.hasOwn(items,id))throw Error("Unknown CCLG item.");
   return [id,number(v)];
  }));
  return [cleanText(k,48),out];
 }));
 const lines=Object.fromEntries(entries(raw.lines,100).map(([id,l])=>{
  if(!Object.hasOwn(items,id))throw Error("Unknown CCLG item.");
  const hallRoutes=cleanHallRoutes(l.hallRoutes,l.autoRoute);
  return [id,{source:cleanText(l.source,160),variety:cleanText(l.variety),sku:cleanText(l.sku,64),reuse:l.reuse===true,...(typeof l.autoRoute==="boolean"?{autoRoute:l.autoRoute}:{}),...(hallRoutes.length?{hallRoutes}:{})}];
 }));
 const extraLines=(Array.isArray(raw.extraLines)?raw.extraLines:[]).map(x=>{
  if(!x||typeof x!=="object"||Array.isArray(x))throw Error("Invalid additional PO line.");
  const key=cleanText(x.key,12),category=cleanText(x.category,40),baseId=cleanText(x.baseId,20);
  if(!/^v[1-9][0-9]{0,4}$/.test(key)||!Object.values(items).some(i=>i[0]===category))throw Error("Invalid additional PO line.");
  if(baseId&&(!Object.hasOwn(items,baseId)||items[baseId][0]!==category))throw Error("Additional item does not belong to the selected category.");
  const qty=Object.fromEntries(entries(x.qty,20).map(([session,q])=>[cleanText(session,48),number(q)]));
  if(!baseId&&Object.values(qty).some(q=>q>0))throw Error("Choose an item for each additional variety.");
  const hallRoutes=cleanHallRoutes(x.hallRoutes,x.autoRoute);
  return {key,category,baseId,variety:cleanText(x.variety),source:cleanText(x.source,160),sku:cleanText(x.sku,64),
   reuse:x.reuse===true,autoRoute:x.autoRoute!==false,qty,...(hallRoutes.length?{hallRoutes}:{})};
 });
 if(extraLines.length>100||new Set(extraLines.map(x=>x.key)).size!==extraLines.length)throw Error("Too many or duplicate additional PO lines.");
 if(["Linen","Furniture","Ice"].includes(kind)&&[...Object.keys(lines),...Object.values(sessions).flatMap(s=>Object.keys(s.qty)),...(raw.deliveries||[]).filter(d=>!String(d.id).startsWith("fx-")).map(d=>d.id),...extraLines.map(x=>x.baseId)].filter(Boolean).some(id=>items[id]?.[0]!==kind))throw Error(kind+" orders can only contain "+kind.toLowerCase()+" items.");
 const customLines=cleanFinanceCustomLines(raw.customLines,kind);
 const customDeliveries=financeCustomDeliveries(customLines),customById=new Map(customDeliveries.map(d=>[d.id,d]));
 const deliveries=(raw.deliveries??[]).map(d=>{
  if(typeof d.id==="string"&&d.id.startsWith("fx-")){
   const expected=customById.get(d.id);if(!expected||Object.keys(expected).some(k=>d[k]!==expected[k]))throw Error("Custom delivery differs from reviewed finance line.");return expected;
  }
  const id=cleanText(d.id,20),lineKey=cleanText(d.lineKey,12);
  if(lineKey&&!extraLines.some(x=>x.key===lineKey&&x.baseId===id))throw Error("Unknown additional PO delivery.");
  const o=d.supplierOffer;
  if(o!=null&&(!o||typeof o!=="object"||Array.isArray(o)||! /^[a-z0-9-]{1,64}$/i.test(o.offerId||"")||!Number.isSafeInteger(o.revision)||o.revision<1||! /^\d{1,24}$/.test(o.supplierId||"")||! /^\d+$/.test(o.masterSku||"")))throw Error("Invalid reviewed supplier offer.");
  return {id,...(lineKey?{lineKey}:{}),hall:cleanText(d.hall,120),name:cleanText(d.name,200),variety:cleanText(d.variety),source:cleanText(d.source,160),qty:number(d.qty),pack:number(d.pack),order:number(d.order),...(o?{supplierOffer:{offerId:o.offerId,revision:o.revision,supplierId:o.supplierId,masterSku:o.masterSku,minimumQuantity:number(o.minimumQuantity)}}:{})};
 });
 if(deliveries.length>2000||new Set(deliveries.filter(d=>d.financeExtraId).map(d=>d.id)).size!==deliveries.filter(d=>d.financeExtraId).length)throw Error("Too many or duplicate CCLG deliveries.");
 if(raw.finalised===true&&customDeliveries.some(d=>!deliveries.some(r=>r.id===d.id)))throw Error("Review all custom deliveries before finalising.");
 const linkedGlassSkus=Array.isArray(raw.linkedGlassSkus)?[...new Set(raw.linkedGlassSkus.filter(x=>typeof x==="string"&&/^\d{1,24}$/.test(x)))].slice(0,100):[];
 const reviewedMeals=Array.isArray(raw.reviewedMeals)?Object.keys(sessions).filter(name=>raw.reviewedMeals.includes(name)):null;
 return {sessions,lines,extraLines,...(reviewedMeals?{reviewedMeals}:{}),...(raw.defaultSupplier?{defaultSupplier:cleanText(raw.defaultSupplier,160)}:{}),...(customLines.length?{customLines}:{}),deliveries,reuseService:raw.reuseService!==false,...(raw.washingConfirmed===true?{washingConfirmed:true}:{}),logistics:cleanCCLGLogistics(raw.logistics),...(raw.finalised===true?{finalised:true,linkedGlassSkus}:{})};
}
export const unitRoute="Warehouse / Unit",venueRoute="Venue provided";
// CCLG is the parent venue facility for all hired tableware, service equipment
// and relevant furniture. Ice and cloakroom are independent bookings/facilities.
export const cclgCoveredFacilities=Object.freeze([
 "CCLG","Cutlery","Crockery","Linen","Glassware",
 "Ramekins","Jugs","Bowls","Trays","Trolleys","Thali","Katori",
 "Chilling tubs","Furniture","Chairs","Tables","Hot water"
]);
export const isCCLGCoveredFacility=name=>cclgCoveredFacilities.some(x=>x.toLowerCase()===String(name||"").toLowerCase());
export const isDryHire=venue=>String(venue?.hire||venue?.hireType||"").trim().toLowerCase()==="dry hire";
export const cclgFacilities=cclgCoveredFacilities;
export function venueFacility(venue,name){
 const facility=venue?.facilities?.[name]||{};
 // Dry Hire is a firm no-CCLG rule, even when stale venue or hall records
 // previously marked individual equipment as provided.
 if(isDryHire(venue)&&isCCLGCoveredFacility(name))return {...facility,status:"Not provided",amount:""};
 if(facility.status&&facility.status!=="Unknown")return facility;
 const parent=isCCLGCoveredFacility(name)&&name!=="CCLG"?venue?.facilities?.CCLG?.status:"";
 const hire=venue?.hire||venue?.hireType;
 const status=name==="Linen"&&hire==="Only Linen"?"Provided":
  ["Provided","Not provided","Limited"].includes(parent)?parent:"Unknown";
 return {...facility,status};
}
export function venueItemException(venue,id){
 const status=Object.hasOwn(venue?.itemExceptions||{},id)?venue.itemExceptions[id]:"";
 return ["Provided","Not provided","Limited"].includes(status)?status:"";
}
// Finalisation guard: an explicitly unavailable item cannot be silently omitted
// by marking its route as venue supplied. No quantity assumption for LTD.
export function unavailableVenueRoutes(event,order,venue,hallProfile=(v,h)=>v,formulaRules={}){
 if(!venue||!order?.finalised)return [];
 const conflicts=new Set(),rows=[...Object.entries(order.lines||{}).map(([id,line])=>({id,line,extra:false})),...(order.extraLines||[]).map(line=>({id:line.baseId,line,extra:true}))];
 for(const {id,line,extra} of rows){
  if(!Object.hasOwn(items,id))continue;
  for(const session of event.sessions||[]){
   const settings=order.sessions?.[session.name];if(!settings)continue;
   const hall=settings.hall||session.hall||event.hall||venue.name||"";
   if(savedHallRoute(line,hall)!==venueRoute||venueItemException(hallProfile(venue,hall),id)!=="Not provided")continue;
   const qty=extra?(line.qty?.[session.name]||0):(settings.qty?.[id]??cclgQuantity(id,session,settings,formulaRules).quantity);
   if(qty>0)conflicts.add(items[id][1]+" · "+(hall||"Venue"));
  }
 }
 return [...conflicts];
}
export function suggestedRoute(id,event,venue,line={}){
 const [category]=items[id],glass=category==="Glass Ware";
 if(id==="BOWLFORK")return unitRoute;
 const exception=venueItemException(venue,id),externalOnly=exception==="Not provided"||exception==="Limited";
 // An event-specific manual route is applied by the CCLG editor before this suggestion.
 // Admin routing rules: venue+hire > venue > hire > global product fallback.
 const matches=(event?.smartRoutingRules||[]).filter(r=>r.enabled!==0&&r.enabled!==false&&
  (String(r.product_sku)===String(line.sku||"")||String(r.product_sku)===String(id))&&
  (!r.venue_id||String(r.venue_id)===String(event?.venueId||venue?.id||""))&&
  (!r.hire_type||String(r.hire_type)===String(venue?.hire||venue?.hireType||""))
 ).sort((a,b)=>((!!b.venue_id?2:0)+(!!b.hire_type?1:0))-((!!a.venue_id?2:0)+(!!a.hire_type?1:0))||Number(b.priority||0)-Number(a.priority||0));
 if(matches.length){
  const source=matches[0].source;
  if(source==="Warehouse")return unitRoute;
  if(source==="Warehouse-ALC")return "Warehouse-ALC";
  if(source==="Venue provided"&&!externalOnly&&!isDryHire(venue))return venueRoute;
  if(source?.startsWith("Supplier: "))return source.slice("Supplier: ".length);
 }
 // Approved fixed venue exception: Sofitel Terminal 5 sends jugs, trays and
 // ramekins from Ragasaan Warehouse for every hire type, only when needed.
 if(/sofitel.*(?:terminal\s*5|t\s*5)/i.test(String(venue?.name||""))&&["SG10","SG11","C100b"].includes(id))return unitRoute;
 // Martini / whisky glasses from Warehouse at Full Hire venues only if required.
 if(String(venue?.hire||venue?.hireType||"")==="Full Hire"&&["G110","G111"].includes(id))return unitRoute;
 const facility=({SG10:"Jugs",FR12:"Tables",FR13:"Tables",FR14:"Chairs"})[id]||
  ({Linen:"Linen",Ice:"Ice",Cutlery:"Cutlery",Crockery:"Crockery","Glass Ware":"Glassware"})[category];
 const hire=venue?.hire||venue?.hireType;
 // Specialist drinks glassware still needs a Warehouse route for venue-supplied events.
 const specialistGlass=glass&&(/^G10[4-9]$|^G11[0-2]$/.test(id)||Boolean(line.sku&&event.cclgInputs?.glassDemand?.some(d=>d.id===line.sku)));
 if(specialistGlass&&["Full Hire","Limited Availability"].includes(hire))return unitRoute;
 // An explicitly selected Ice supplier or Unit route takes priority over venue suggestions.
 if(category==="Ice"&&event.bookings?.Ice?.supplier)return event.bookings.Ice.supplier;
 if(!isDryHire(venue)&&exception==="Provided")return venueRoute;
 if(!externalOnly&&facility&&venueFacility(venue,facility).status==="Provided")return venueRoute;
 if(["Warehouse","Service Gears","Coffee/Tea"].includes(category))return unitRoute;
 return (category==="Linen"?event.bookings?.Linen?.supplier:category==="Furniture"?event.bookings?.Furniture?.supplier:category==="Ice"?event.bookings?.Ice?.supplier:event.bookings?.CCG?.supplier)||"";
}
// Identify distinct automatic sources before generating delivery rows.
export function hallRouteDecision(cells,routeForHall){
 const halls=[...new Set(cells.filter(c=>c.qty>0).map(c=>c.hall))];
 const routes=halls.map(hall=>({hall,source:routeForHall(hall)}));
 const distinct=[...new Set(routes.map(r=>r.source))];
 return {routes,mixed:distinct.length>1,source:distinct.length===1?distinct[0]:""};
}
// Preview each hall independently, keeping venue quantities out of external order totals.
export function routedHallDeliveries(cells,pack,reuse,sourceForHall){
 return deliveryRows(cells,1,reuse).map(d=>{
  const source=sourceForHall(d.hall),size=source==="Venue provided"?1:pack;
  return {...d,source,pack:size,order:size>0?Math.ceil(d.qty/size):null};
 });
}
export function reusableItem(id,order){
 return ["SG10","SG22","SG11","C100b","SG19","SG20","SG21"].includes(id)||
  (order.washingConfirmed===true&&["G110","G111"].includes(id));
}
export function reuseWithinHall(id,line,order){
 return order.reuseService!==false&&line.reuse===true&&reusableItem(id,order);
}
export function formula(expr,g,t){
 const f=(expr||"").replace(/GET INPUT|[()\s]/g,"");
 if(!f||f==="C")return 0;
 if(/^\d+$/.test(f))return Number(f);
 if(f.startsWith("UPTO"))return g<=250?2:3;
 const m=/^(GST|TBL)(?:([+\-/*X])(\d+)(%)?)?$/.exec(f);
 if(!m)return 0;
 const base=m[1]==="GST"?g:t,n=Number(m[3]);
 if(!m[2])return base;
 if(m[4])return Math.ceil(base*(m[2]==="/"?n:m[2]==="+"?100+n:100-n)/100);
 return Math.ceil(m[2]==="/"?base/n:m[2]==="+"?base+n:base*n);
}
// Reference counts are advisory: never replace a saved manual table count.
export function cclgTableReference(event,session){
 const input=event.cclgInputs||{},floor=input.floorBasis?.find(x=>x.session===session.name);
 const drinks=input.drinksTables?.[session.name];
 const hasDrinks=Number.isSafeInteger(drinks)&&drinks>=0;
 const complete=!!(floor?.complete&&floor.hasLayout);
 return {drinks:hasDrinks?drinks:null,floor:complete?floor.tables:null,preferred:complete?floor.tables:hasDrinks?drinks:null,source:complete?"Floor plan":hasDrinks?"Drinks PO":""};
}
export function duplicateCCLGCategories(event,kind){
 const contains=(order,category)=>(order?.deliveries||[]).some(d=>Number(d.qty)>0&&items[d.id]?.[0]===category);
 return kind==="CCLG"?["Linen","Furniture"].filter(c=>contains(event[c.toLowerCase()],c)):["Linen","Furniture"].includes(kind)&&contains(event.cclg,kind)?[kind]:[];
}
// Shared session defaults for PO and independent venue preparation.
export function cclgSessionSettings(event,session,saved){
 const basis=event.cclgInputs?.floorBasis?.find(x=>x.session===session.name&&x.synced);
 const style=basis?.style||session.style||session.servingStyle||"";
 const mapped=["Table service","Plated"].includes(style)?"Table service":Object.hasOwn(rules,style)?style:"Buffet";
 const settings=saved?{...saved,qty:{...saved.qty}}:{style:mapped,hall:"",qty:{},...(style==="Thali"?{thali:true}:{})};
 if(settings.thali){settings.thaliType||="Steel";if(settings.katori==null)settings.katori=defaultKatoriPerThali(settings.thaliType);}
 if(settings.tables==null)settings.tables=(basis?.complete&&basis.hasLayout?basis.tables:null)??event.cclgInputs?.tables?.[session.name]??(Number(event.calc?.tables)||Math.ceil(Number(session.pax||0)/(Number(event.calc?.guestsPerTable)||12)));
 return settings;
}
export function suggestion(id,session,s){
 const g=session.pax,t=s.tables||0,style=s.style,name=session.name.toLowerCase();
 if(!g)return 0;
 const meal=Object.keys(rules.Buffet).find(k=>k.toLowerCase()===name)||(/reception|drinks/.test(name)?"Drinks":"");
 if(id==="SG16"&&(meal==="Dinner"||style==="Gurudwara"))return g<=250?2:3;
 if(style==="Buffet"&&s.thali&&["Lunch","Dinner"].includes(meal)){
  if(id==="THALI")return thaliQuantity(g);
  if(id==="KATORI")return katoriQuantity(g,s);
  if(items[id][0]==="Crockery")return id==="C103"?Math.max(30,Math.ceil(g/5)):0;
 }
 if(style==="Bowl food"){
  if(id==="WHITE")return s.white||0;
  if(id==="COLOUR")return s.colour||0;
  if(id==="BOWLTS")return (s.white||0)+(s.colour||0);
  if(id==="BOWLFORK")return s.bowlFork||0;
 }
 if(items[id][0]==="Coffee/Tea"){
  if(!s.coffee)return 0;
  const ref=rules[style][meal]?.[id]||Object.values(rules[style]).map(c=>c[id]).find(Boolean);
  return formula(ref,g,t);
 }
 if(id==="G104"&&!s.lassi)return 0;
 if(style==="Table service"&&meal!=="Drinks"&&s.buffetDessert){
  if(id==="C112s")return Math.ceil(g*70/100);
  if(id==="C116s")return Math.ceil(g*110/100);
 }
 const cols=style==="Table service"&&meal!=="Drinks"?["Starter","Main","Dessert"]:[meal];
 const values=cols.map(k=>rules[style][k]?.[id]).filter(Boolean);
 const qty=values.reduce((a,v)=>a+((v.includes("GET INPUT")&&["C104","C116s","C112s"].includes(id)&&!s.dessert)?0:formula(v,g,t)),0);
 return id==="C103"&&qty?Math.max(30,qty):qty;
}
export function deliveryRows(cells,pack,reuse){
 const halls=new Map();
 for(const {hall,qty} of cells)halls.set(hall,reuse?Math.max(qty,halls.get(hall)||0):(halls.get(hall)||0)+qty);
 return [...halls].filter(([,qty])=>qty>0).map(([hall,qty])=>({hall,qty,order:pack>0?Math.ceil(qty/pack):null}));
}


export function glassCrateSize(product){
 const pack=Number(product["case size"]);
 if(!Number.isSafeInteger(pack)||pack<1)return 0;
 if(pack===1&&!/crate/i.test(product.unit||""))return 0;
 return pack;
}

export const ruleSessions=["Breakfast","Lunch","Reception","Dinner","Hi Tea","Late Night Snack"];
export const ruleCourses=["Starter","Main","Dessert"];
export const ruleBases=["guests","tables","fixed","plates"];
export const cclgRuleKey=(style,session,course,id)=>[style,session,course,id].join("|");
export function cleanCCLGRules(raw){
 const output={};
 for(const [key,entry] of entries(raw,3000)){
  const [style,session,course,id,...rest]=key.split("|");
  if(rest.length||!(Object.hasOwn(rules,style)||thaliTypes.some(t=>style==="Thali:"+t)&&["Lunch","Dinner"].includes(session)&&!course&&["THALI","KATORI"].includes(id))||!ruleSessions.includes(session)||!Object.hasOwn(items,id)||
   !(course===""||style==="Table service"&&session!=="Reception"&&ruleCourses.includes(course))||
   !entry||!ruleBases.includes(entry.base)||typeof entry.factor!=="number"||!Number.isFinite(entry.factor)||entry.factor<0||entry.factor>10000)
   throw Error("Invalid CCLG formula rule.");
  const offset=entry.offset??0;if(typeof offset!=="number"||!Number.isSafeInteger(offset)||Math.abs(offset)>1000000||entry.base==="fixed"&&offset)throw Error("Invalid formula offset.");
  if(entry.base==="plates"&&!(style.startsWith("Thali:")&&id==="KATORI"))throw Error("Plate basis is only valid for Thali Katori rules.");
  output[key]={base:entry.base,factor:entry.factor,min:number(entry.min??0),...(offset?{offset}:{})};
 }
 return output;
}
export function evaluateCCLGRule(entry,guests,tables,plates=0){
 if(!guests)return 0;
 const basis=entry.base==="guests"?guests:entry.base==="tables"?tables:entry.base==="plates"?plates:1;
 return Math.max(entry.min||0,Math.ceil(basis*entry.factor+(entry.offset||0)-1e-8));
}
export function explainCCLGRule(entry){
 if(!entry)return "Built-in rule";
 const base=(entry.base==="fixed"?String(entry.factor):(entry.base==="guests"?"Guests":entry.base==="plates"?"Thali plates":"Tables")+" × "+entry.factor)+(entry.offset? (entry.offset>0?" + ":" − ")+Math.abs(entry.offset):"");
 return entry.min?base+" · min "+entry.min:base;
}
export function cclgQuantity(id,session,settings,overrides={},course=null){
 const style=settings.style,name=session.name;
 if(id==="BOWLFORK")return {quantity:style==="Bowl food"?settings.bowlFork||0:0,basis:"Manual Bowl Food fork requirement · Unit"};
 const activeRule=c=>overrides[cclgRuleKey(style,name,c,id)];
 const evaluate=r=>evaluateCCLGRule(r,session.pax,settings.tables||0);
 const plated=style==="Table service"&&name!=="Reception";
 const builtinPart=c=>{
  const expr=rules[style]?.[c]?.[id];
  return expr?.includes("GET INPUT")&&["C104","C116s","C112s"].includes(id)&&!settings.dessert?0:formula(expr,session.pax,settings.tables||0);
 };
 if(course){
  const override=activeRule(course);
  return {quantity:override?evaluate(override):builtinPart(course),basis:override?explainCCLGRule(override):rules[style]?.[course]?.[id]||"Built-in rule · no course quantity"};
 }
 const typed=style==="Buffet"&&settings.thali&&["Lunch","Dinner"].includes(name)&&["THALI","KATORI"].includes(id)?overrides[cclgRuleKey("Thali:"+(settings.thaliType||"Steel"),name,"",id)]:null;
 if(typed){const plates=id==="KATORI"?(settings.qty?.THALI??cclgQuantity("THALI",session,settings,overrides).quantity):0;return {quantity:evaluateCCLGRule(typed,session.pax,settings.tables||0,plates),basis:explainCCLGRule(typed)};}
 if(activeRule(""))return {quantity:evaluate(activeRule("")),basis:explainCCLGRule(activeRule(""))};
 if(style==="Buffet"&&settings.thali&&["Lunch","Dinner"].includes(name)){
  if(id==="THALI")return {quantity:thaliQuantity(session.pax),basis:"Thali · Guests × 1.05, rounded up"};
  if(id==="KATORI"){const per=settings.katori??defaultKatoriPerThali(settings.thaliType);const plates=settings.thaliType==="Compartment"?(settings.qty?.THALI??cclgQuantity("THALI",session,settings,overrides).quantity):session.pax;return {quantity:plates*per,basis:(settings.thaliType==="Compartment"?"Required Thali plates":"Guests")+" × "+per+" Katori"};}
 }
 if(plated&&ruleCourses.some(c=>activeRule(c))){
  const parts=ruleCourses.map(c=>({course:c,...cclgQuantity(id,session,settings,overrides,c)}));
  return {quantity:parts.reduce((n,p)=>n+p.quantity,0),basis:parts.map(p=>p.course+": "+p.quantity).join(" · ")};
 }
 const meal=Object.keys(rules.Buffet).find(k=>k.toLowerCase()===name.toLowerCase())||(name==="Reception"?"Drinks":"");
 const basis=plated?ruleCourses.map(c=>rules[style]?.[c]?.[id]).filter(Boolean).join(" + "):rules[style]?.[meal]?.[id];
 return {quantity:suggestion(id,session,settings),basis:basis?("Built-in · "+basis):"Built-in service rules"};
}

/** Deliberately bounded formula grammar; no dynamic execution. Empty restores the inherited rule. */
export function parseMatrixFormula(raw){
 const parts=String(raw??"").trim().toUpperCase().replace(/×/g,"*").replace(/÷/g,"/").replace(/−/g,"-").split(";");
 if(!parts[0].trim())return null;
 if(parts.length>2)throw Error("Use formula; min N.");
 const expr=parts[0].replace(/\s+/g,"");
 const min=parts.length===2?Number(/^\s*MIN\s*(\d+)\s*$/.exec(parts[1])?.[1]):0;
 if(!Number.isSafeInteger(min)||min<0||min>1000000)throw Error("Invalid minimum.");
 const n="(\\d+(?:\\.\\d+)?)";
 if(/^\d+(?:\.\d+)?$/.test(expr)){const factor=Number(expr);if(factor>10000)throw Error("Fixed quantity too large.");return {base:"fixed",factor,min};}
 const m=new RegExp("^(PAX|GST|TBL|PLATES)(?:([*/+-])"+n+"(%)?)?(?:([+-])(\\d+))?$").exec(expr);
 if(!m)throw Error("Use PAX, TBL, PLATES or fixed quantity; e.g. PAX+15%, TBL/3, TBL+5; min 30.");
 const [,unit,op,amount,pct,sign,tail]=m,x=Number(amount||0);
 let factor=1,offset=0;
 if(op==="*"&&!pct)factor=x;
 else if(op==="/"&&!pct&&x>0)factor=1/x;
 else if(op==="+"||op==="-"){if(pct)factor=1+(op==="+"?x:-x)/100;else offset=(op==="+"?x:-x);}
 else if(op)throw Error("Invalid formula operation.");
 if(sign)offset+=(sign==="+"?1:-1)*Number(tail);
 if(!Number.isFinite(factor)||factor<0||factor>10000||!Number.isSafeInteger(offset)||Math.abs(offset)>1000000)throw Error("Formula outside permitted range.");
 return {base:unit==="TBL"?"tables":unit==="PLATES"?"plates":"guests",factor,min,...(offset?{offset}:{})};
}
export function matrixFormulaText(rule){
 if(!rule)return "";
 const unit=rule.base==="tables"?"TBL":rule.base==="plates"?"PLATES":"PAX";
 return (rule.base==="fixed"?String(rule.factor):unit+(rule.factor===1?"":" × "+rule.factor))+(rule.offset?(rule.offset>0?" + ":" - ")+Math.abs(rule.offset):"")+(rule.min?"; min "+rule.min:"");
}
