export const REPORT_VIEWS=[["packages","Drinks package-wise events"],["suppliers","Supplier-wise event allotment"],["planners","Events by Co-Ordinator"],["venues","Venue-wise events"],["event-types","Event type-wise events"],["staffing","Staffing agency-wise events"],["managers","Event Manager shifts"],["agency-labour","Agency staffing hours"],["event-list","Event List"]];
export const SUPPLIER_SERVICES=["Drinks","CCLG","Linen","Ice","Furniture"];
const order=new Intl.Collator("en-GB",{numeric:true,sensitivity:"base"});
const label=value=>String(value??"").trim().replace(/\s+/g," ");
const key=value=>label(value).toLowerCase();
const missing={packages:"Package not set",suppliers:"No supplier recorded",planners:"Unassigned Co-Ordinator",venues:"Venue not set",staffing:"No staffing agency assigned","event-types":"Event type not set"};
const fallback=kind=>[{id:"missing",label:missing[kind]}];
const group=(name,detail)=>({id:"name:"+key(name),label:label(name),detail});
function packages(event){
 const saved=new Map(Object.entries(event.drinkPackages||{}).map(([meal,entry])=>[key(meal),entry])),rows=[];
 for(const session of event.sessions||[]){
  const meal=label(session.name),mealKey=key(meal),entry=saved.get(mealKey)??(["breakfast","lunch"].includes(mealKey)?saved.get("breakfast + lunch"):null);
  if(!entry||!meal)continue;
  const base=label(entry.base);
  if(base&&base!=="No drinks"&&(!entry.alcohol||!entry.tier))rows.push(group(entry.softTier||base,meal));
  if(entry.alcohol===true)rows.push(group(entry.tier?"Alcohol · "+entry.tier:"Alcohol Package",meal));
  if(base==="No drinks"&&!entry.alcohol)rows.push(group("No package selected",meal));
 }
 return rows.length?rows:fallback("packages");
}
function suppliers(event,service,directory){
 const bookings=event.bookings||{};
 const pairs=[
  ["Drinks",event.drinkSupplier],...(event.reportDrinkRoutes||[]).map(src=>["Drinks",src==="Unit"||src==="warehouse-alc"?"Raga-Unit":src==="Supplier"?"Champers":src.startsWith("vendor:")?directory.get("vendor-"+src.slice(7)):src]),["CCLG",bookings.CCG?.supplier],
  ["Linen",bookings.Linen?.supplier],["Ice",bookings.Ice?.supplier],["Furniture",bookings.Furniture?.supplier],
  ...(event.cclg?.deliveries||[]).map(line=>["CCLG",line.source]),...(event.linen?.deliveries||[]).map(line=>["Linen",line.source]),...(event.furniture?.deliveries||[]).map(line=>["Furniture",line.source]),...(event.ice?.deliveries||[]).map(line=>["Ice",line.source])
 ];
 const selected=pairs.filter(([kind,name])=>label(name)&&!["venue provided","unassigned"].includes(key(name))&&(!service||service===kind))
  .map(([kind,name])=>group(["warehouse","warehouse / unit","warehouse-alc","unit","ragasaan unit","raga-unit"].includes(key(name))?"Raga-Unit":name,kind));
 return selected.length?selected:fallback("suppliers");
}
function assigned(kind,id,lookup){
 if(!id)return fallback(kind);
 return [{id:"id:"+id,label:lookup.get(id)||({
  planners:"Co-Ordinator not in directory",venues:"Venue not in directory",staffing:"Agency not in directory"
 })[kind]}];
}
export function groupPlanningEvents(events,kind,{people=[],venues=[],teams=[],service="",supplierDirectory=[]}={}){
 // Work only with events already projected for the current account.
 const mapById=rows=>new Map(rows.map(row=>[String(row.id),row.name]));
 const plannerNames=mapById(people),venueNames=mapById(venues),teamNames=mapById(teams),groups=new Map(),supplierNames=mapById(supplierDirectory);
 for(const event of events){
  const entries=kind==="packages"?packages(event):kind==="suppliers"?suppliers(event,service,supplierNames):
   kind==="planners"?assigned(kind,event.plannerId,plannerNames):kind==="venues"?assigned(kind,event.venueId,venueNames):
   kind==="event-types"?(label(event.eventType)?[group(event.eventType)]:fallback(kind)):
   kind==="staffing"?(()=>{
    const staff=event.staffing||{},ids=[staff.teamId,...Object.values(staff.roleAgencies||{}),...(event.waiterShifts||[]).map(x=>x.agencyId),...(event.barShifts||[]).map(x=>x.agencyId),...(event.specialShifts||[]).map(x=>x.agencyId),...(staff.chefAssignments||[]).map(x=>x.agencyId)].filter(Boolean);
    return ids.length?[...new Set(ids)].flatMap(id=>assigned(kind,id,teamNames)):fallback(kind);
   })():[];
  for(const {id,label,detail} of entries){
   if(!groups.has(id))groups.set(id,{id,label,rows:new Map()});
   const rows=groups.get(id).rows;
   if(!rows.has(event.id))rows.set(event.id,{event,details:new Set()});
   if(detail)rows.get(event.id).details.add(detail);
  }
 }
 return [...groups.values()]
  .sort((a,b)=>(a.id==="missing")-(b.id==="missing")||order.compare(a.label,b.label)||order.compare(a.id,b.id))
  .map(({id,label,rows})=>({id,label,rows:[...rows.values()]
   .sort((a,b)=>a.event.date.localeCompare(b.event.date)||order.compare(a.event.no||"",b.event.no||"")||order.compare(a.event.id,b.event.id))
   .map(({event,details})=>({event,details:[...details]}))}));
}
export function renderGroupedReport(groups,{kind,html,table,td,dateText,eventLabel,venueName,plannerName,statusLabel}){
 const detail=kind==="packages"?"Package sessions":kind==="suppliers"?"Assigned services":"Session guests";
 return groups.map(({label,rows})=>{
  const content=rows.map(({event:e,details})=>{
   const sessions=(e.sessions||[]).map(s=>s.name+" · "+s.pax);
   return "<tr>"+td(html(dateText(e.date,true)))+td(eventLabel(e))+td(html(venueName(e)))+td(html(plannerName(e)))+
    td(html(e.eventType||"—"))+td((["packages","suppliers"].includes(kind)?details:sessions).map(s=>"<div>"+html(s)+"</div>").join("")||"—")+td(statusLabel(e,details).map(s=>"<div>"+html(s)+"</div>").join("")||"—")+"</tr>";
  }).join("");
  return '<section class="report-group"><h2>'+html(label)+' <small>'+rows.length+(rows.length===1?" event":" events")+'</small></h2>'+
   table(["Date","Event","Venue","Co-Ordinator","Event type",detail,"Status"],content,"planning-report")+"</section>";
 }).join("")||"<p>No events match this report.</p>";
}

export function eventListFields(e,state,agencyFor,staffCount){
 const st=e.staffing||{},unique=values=>[...new Set(values.filter(Boolean))].join(", ")||"—";
 const names=(rows,ids)=>unique(ids.map(id=>id&&rows?.find(r=>r.id===id)?.name));
 const agencies=(shifts,roles)=>{
  const assigned=shifts?.length?shifts.map(x=>x.agencyId||agencyFor(st,x.role||roles[0])||st.teamId):
   roles.map(role=>agencyFor(st,role)||(staffCount(st,role)?st.teamId:""));
  return names(state.teams,assigned);
 };
 const pax=["breakfast","lunch","dinner"].map(meal=>{
  const rows=(e.sessions||[]).filter(s=>key(s.name)===meal);
  return rows.length?rows.reduce((sum,s)=>sum+(Number(s.pax)||0),0):"—";
 });
 const directory=new Map((state.suppliers||[]).map(s=>[s.id,s.name]));
 return [names(state.managers,[st.managerId,...(st.managerAssignments||[]).map(x=>x.managerId)]),
  agencies(e.waiterShifts,["Floor waiter"]),agencies(e.barShifts,["Bar staff","Mixologist"]),
  pax.join(" / "),unique(packages(e).map(x=>x.label)),unique(suppliers(e,"CCLG",directory).map(x=>x.label))];
}
