// Read-only task projection; saved source records determine status, never a duplicate task flag.
const day=/^\d{4}-\d{2}-\d{2}$/;
const date=v=>typeof v==="string"&&day.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
export function taskEventScope(events,role,session){
 if(!Array.isArray(events))return [];
 if(role==="Planner")return session?.planner_contact_id?events.filter(e=>!!e.plannerId&&e.plannerId===session.planner_contact_id):[];
 return ["OPM","GM","Finance"].includes(role)?events:[];
}
export function taskDateRange(today,from,to){
 if(!date(today))return null;
 const offset=(d,n)=>new Date(Date.parse(d+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
 from=from??offset(today,-30);to=to??offset(today,90);
 if(!date(from)||!date(to)||from>to||(Date.parse(to)-Date.parse(from))/86400000>366)return null;
 return {from,to};
}
export function projectEventTasks(event,sheet,models,extras,{includePlanner=false,includeFinance=false}={}){
 const result=[],eventId=event.id,base={eventId,eventNo:event.no||eventId,eventDate:event.date,plannerId:event.plannerId||""};
 const add=(key,label,status,owner,workspace)=>result.push({...base,id:JSON.stringify([eventId,key]),key,label,status,owner,workspace,dueDate:null});
 if(includePlanner){
  if(!sheet)add("event-sheet","Create Event Sheet","Pending","Planner","event");
  else{
   for(const section of models||[]){
    if(!["information","sessions","itinerary","setup","food","drinks","staffing","suppliers","instructions"].includes(section.id))continue;
    for(const unit of section.units?.length?section.units:[section]){
     const required=["information","sessions"].includes(section.id);
     const review=unit.status==="Needs review"||unit.blocked||section.blocked;
     if(!review&&(unit.status==="Complete"||!required&&!unit.contentPresent))continue;
     // Final sheets only expose actual review issues, not optional unfilled draft fields.
     if(sheet.status==="Final"&&!review)continue;
     add(unit.key||section.id,section.label+(unit.key?" · "+unit.label:""),review?"Needs review":"Pending","Planner","event");
    }
   }
   if(sheet.status!=="Final"||!sheet.planner_approved_at||!sheet.client_approved_at)add("approval","Final client and planner approval","Pending","Planner","event");
  }
 }
 if(includeFinance)for(const extra of extras||[]){
  if(extra.event_id!==eventId)continue;
  if(extra.client_status==="Draft"||extra.client_status==="Sent")add("extra-review:"+extra.id,"Review client extra","Pending","Finance","finance");
  else if(extra.client_status==="Accepted"&&extra.billing_status==="Unbilled")add("extra-invoice:"+extra.id,"Invoice accepted extra","Pending","Finance","finance");
 }
 return result;
}

export function projectOperationalTasks(event,source){
 if(!source)return [];
 const result=[],base={eventId:event.id,eventNo:event.no||event.id,eventDate:event.date,plannerId:event.plannerId||"",owner:"Planner",workspace:"event",dueDate:null};
 const add=(key,label,status)=>result.push({...base,id:JSON.stringify([event.id,key]),key,label,status});
 const packages=Object.values(event.drinkPackages||{});
 const drinksRequired=packages.some(p=>p?.alcohol===true||["Soft Drink Package","Table Drink Package"].includes(p?.base))||(event.sessions||[]).some(s=>Number(s.pax)>0&&["Full","Table drinks","Reception"].includes(s.pack));
 if(source.drinkStatus==="Needs review"||source.drinkStatus==="Deleted")add("drinks-po","Review Drinks PO","Needs review");
 else if(!source.drinkStatus&&drinksRequired&&event.drinkOrder!=="Not required")add("drinks-po","Prepare Drinks PO","Pending");
 for(const [booking,field,label] of [["CCG","cclg","CCLG"],["Linen","linen","Linen"],["Furniture","furniture","Furniture"],["Ice","ice","Ice"]]){
  const status=source.bookingStatus?.[booking],order=event[field];
  if(order?.routingUpdates?.length)add(field+"-po","Review "+label+" PO routing","Needs review");
  else if(!order?.finalised&&(order||status&&status!=="Not required"))add(field+"-po","Prepare "+label+" PO",status==="Check availability"?"Needs review":"Pending");
 }
 // Supplier flags are saved operational declarations, not proof of mail delivery.
 for(const [kind,booking] of [["Drinks",null],["CCLG","CCG"],["Linen","Linen"],["Furniture","Furniture"],["Ice","Ice"]]){
  const status=booking?source.bookingStatus?.[booking]:event.drinkOrder;
  const key=kind.toLowerCase();
  // Individual evidence applies to finalised non-Drinks orders. Legacy category flags
  // remain unchanged and cannot complete a supplier task without current evidence.
  if(kind!=="Drinks"&&source.supplierTasks){
   if(source.supplierTasks.unresolved.includes(kind))add("supplier-send:"+key+":unresolved","Resolve "+kind+" supplier routing","Needs review");
   for(const row of source.supplierTasks.orders.filter(o=>o.kind===kind)){
    if(row.status==="confirmed")continue;
    const suffix=key+":"+encodeURIComponent(row.supplierKey),label=kind+" · "+row.supplier;
    const uncertain=["ambiguous","pending-review"].includes(row.mailState);
    if(row.status==="revoked"||uncertain)add("supplier-confirmation:"+suffix,"Review confirmation · "+label,"Needs review");
    else if(row.mailState==="submitted")add("supplier-confirmation:"+suffix,"Follow up confirmation · "+label,"Pending");
    else if(["Order sent","Confirmed"].includes(status))add("supplier-confirmation:"+suffix,"Verify current supplier confirmation · "+label,"Needs review");
    else add("supplier-send:"+suffix,"Submit supplier order · "+label,status==="Supplier assigned"?"Pending":"Needs review");
   }
   continue;
  }
  if(source.externalOrders?.[kind]!==true)continue;
  if(status==="Confirmed")continue;
  if(status==="Order sent")add("supplier-confirmation:"+key,"Follow up "+kind+" supplier confirmation","Pending");
  else if(status==="Not required"||!["To order","Supplier assigned","To assign","Check availability"].includes(status))add("supplier-send:"+key,"Review "+kind+" supplier order status","Needs review");
  else add("supplier-send:"+key,"Submit "+kind+" supplier order",["Check availability","To assign"].includes(status)?"Needs review":"Pending");
 }
 if(source.hasUnit&&!["Prepared","Printed"].includes(source.dispatch))add("unit-list","Prepare UNIT List",["Needs review","Needs reprint"].includes(source.dispatch)?"Needs review":"Pending");
 else if(source.hasUnit&&source.dispatch==="Prepared")add("unit-list","Print UNIT List","Pending");
 else if(["Needs review","Needs reprint"].includes(source.dispatch))add("unit-list","Review previous UNIT List","Needs review");
 return result;
}
