// Restricted read-only archive of original Menu Studio events.
// Never exposes archived menus to a planner without an explicitly reconciled
// Planning-event assignment, and never returns old client invitation tokens.
import {mountBasicMenu} from "./menu-basic-workspace.mjs";
export function mountMenuArchive({call,$,getProfile,can}){
 const basic=mountBasicMenu({call,$,getProfile,can});
 const table=$("ops-menu-archive-rows"),detail=$("ops-menu-archive-detail");
 const status=$("ops-menu-status"),content=$("ops-menu-archive-content");
 const elt=(tag,value)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=String(value);return e;};
 let current=[],busy=false;
 const allowed=()=>{const user=getProfile();return user&&can(user,"menuAdmin","view");};
 const date=x=>/^\d{4}-\d{2}-\d{2}/.test(String(x||""))?new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(x.slice(0,10)+"T12:00:00Z")):String(x||"—");
 const note=(target,text)=>{target.textContent=text;};
 const emptyRow=message=>{const tr=elt("tr"),td=elt("td",message);td.colSpan=5;tr.append(td);table.replaceChildren(tr);};
 function paragraph(label,value){
  const row=elt("div");row.className="ops-menu-meta";
  row.append(elt("strong",label),elt("span",typeof value==="object"?JSON.stringify(value):value??"—"));
  return row;
 }
 function listGroup(title,items,format){
  const section=elt("section");section.className="ops-menu-items-group";
  section.append(elt("h4",title));
  if(!items.length){section.append(elt("p","No entries saved in this section."));return section;}
  const ul=elt("ul");
  for(const item of items.slice(0,120)){
   const li=elt("li",format(item));ul.append(li);
  }
  section.append(ul);
  if(items.length>120)section.append(elt("p","Additional entries are preserved in the original event record."));
  return section;
 }
 async function inspect(id){
  if(!allowed()){note(status,"Restricted: legacy event ownership must be verified before staff access.");return;}
  detail.hidden=false;content.replaceChildren();content.append(elt("p","Reading preserved menu record…"));
  try{
   const result=await call("/api/menu/admin/events/"+encodeURIComponent(id));
   const x=result.event||{},data=x.eventData||{};
   $("ops-menu-archive-detail-title").textContent=x.name||"Historical Menu Studio event";
   $("ops-menu-archive-detail-subtitle").textContent=[x.venue,date(x.eventDate),x.status].filter(Boolean).join(" · ");
   content.replaceChildren();
   const meta=elt("div");meta.className="ops-menu-archive-meta";
   for(const [label,value] of [["Original event ID",x.id],["Party number",x.partyNo],["Event status",x.status],["Planning mapping",result.mapped?"Linked":"Unmatched — restricted to admin"]])
    meta.append(paragraph(label,value));
   content.append(meta);
   const sessions=Array.isArray(data.sessions)?data.sessions:[];
   const dishes=Array.isArray(data.eventRecords)?data.eventRecords:Array.isArray(data.items)?data.items:[];
   content.append(listGroup("Meal sessions ("+sessions.length+")",sessions,item=>[item.name,item.time,item.serviceMode].filter(Boolean).join(" · ")||"Untitled session"));
   content.append(listGroup("Saved menu dishes ("+dishes.length+")",dishes,item=>[item.dishName,item.name,item.category].filter(Boolean).join(" · ")||"Menu dish"));
   const hint=elt("p","The full Menu Studio print designer and legacy client invitations remain on the original service until permissions and output parity are verified.");
   hint.className="po-hint";content.append(hint);
  }catch(error){content.replaceChildren(elt("p",error.message||"Historical menu could not be opened."));}
 }
 async function refresh(){
  if(busy)return;
  busy=true;
  detail.hidden=true;
  if(!allowed()){
   emptyRow("Historical event records are restricted to Master Settings administrators until Planning assignments are verified.");
   note(status,"Sign in with an administrator account to review imported menus. Other roles remain restricted.");
   busy=false;return;
  }
  emptyRow("Reading preserved Menu Studio events…");
  try{
   const q=$("ops-menu-archive-filter").value.trim();
   const data=await call("/api/menu/admin/events?q="+encodeURIComponent(q));
   current=data.events||[];
   table.replaceChildren();
   if(!current.length)emptyRow("No imported events match this search.");
   for(const e of current){
    const tr=elt("tr");tr.append(elt("td",e.name),elt("td",e.venue||"—"),elt("td",date(e.event_date)),elt("td",e.status));
    const td=elt("td"),b=elt("button","View");b.type="button";b.className="secondary";b.addEventListener("click",()=>inspect(e.id));td.append(b);tr.append(td);table.append(tr);
   }
   note(status,"Preserved historical menus: "+current.length+". Administrator review only; original event IDs and data are retained.");
  }catch(error){emptyRow("Menu archive unavailable.");note(status,error.message||"Could not load historical records.");}
  finally{busy=false;}
 }
 $("ops-menu-archive-filter").addEventListener("change",refresh);
 $("ops-menu-archive-refresh").addEventListener("click",refresh);
 return {open:()=>{const admin=allowed();$("ops-menu-archive").hidden=!admin;$("ops-menu-status").hidden=!admin;$("ops-menu-master-open").hidden=!admin;$("menu-workspace").querySelector(".ops-menu-original-entry").hidden=true;return Promise.all([admin?refresh():Promise.resolve(),basic.refresh()]);}};
}
