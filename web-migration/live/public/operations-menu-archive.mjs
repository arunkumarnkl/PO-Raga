// Restricted archive of original Menu Studio events; legacy contents remain read-only.
// Never exposes archived menus to a planner without an explicitly reconciled
// Planning-event assignment, and never returns old client invitation tokens.
export function mountMenuArchive({call,$,getProfile,can}){
 const table=$("ops-menu-archive-rows"),detail=$("ops-menu-archive-detail");
 const status=$("ops-menu-status"),content=$("ops-menu-archive-content"),archive=$("ops-menu-archive");
 const archivePanel=document.createElement("details"),archiveTitle=document.createElement("summary");archiveTitle.textContent="Historical menus · administrator archive";archivePanel.className="ops-work-panel";status.before(archivePanel);archivePanel.append(archiveTitle,status,archive);
 const elt=(tag,value)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=String(value);return e;};
 let current=[],busy=false;
 const filter=elt("select");
 for(const [value,label] of [["0","Active historical menus"],["1","Archived menus"]]){const o=elt("option",label);o.value=value;filter.append(o);}
 filter.setAttribute("aria-label","Historical menu status");$("ops-menu-archive-refresh").before(filter);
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
   if(x.status!=="archived"&&!result.mapped&&can(getProfile(),"menuAdmin","edit")){
    const box=elt("section");box.append(elt("h4","Link to Weekly Planning"),elt("p","Review same-date, same-venue candidates. Confirm the original event identity; this does not approve or import the menu."));
    const pick=elt("select"),note=elt("input"),link=elt("button","Confirm historical link"),feedback=elt("p");link.type="button";link.disabled=true;note.placeholder="Verification evidence / reference";note.maxLength=500;pick.setAttribute("aria-label","Matching Planning event");note.setAttribute("aria-label","Historical identity verification evidence");
    box.append(pick,note,link,feedback);content.append(box);
    const profile=getProfile(),active=()=>box.isConnected&&!detail.hidden&&allowed()&&getProfile()===profile;
    const path="/api/ops/menu/historical-link/"+encodeURIComponent(id);
    try{
     const review=await call(path);if(!active())return;
     for(const e of review.candidates||[]){const o=elt("option",[e.date,e.venue,e.title,e.planner,e.referenceMatch?"Reference matches":e.titleMatch?"Title matches":"Verify identity"].filter(Boolean).join(" · "));o.value=e.id;pick.append(o);}
     if(!pick.options.length)feedback.textContent="No exact date and venue candidate. Retain for manual reconciliation.";
     link.disabled=!pick.options.length||!!review.linkedEventId;
     link.onclick=async()=>{if(!active()||link.disabled||note.value.trim().length<10){feedback.textContent="Enter verification evidence before linking.";return;}if(!window.confirm("Link this historical menu to the selected Planning event? No existing menu or approval will be overwritten."))return;link.disabled=true;try{await call(path,"POST",{eventId:pick.value,evidence:note.value,expectedRevision:review.revision,planningRevision:review.planningRevision,confirm:true});if(active())await inspect(id);}catch(e){if(active())feedback.textContent=e.message+" · Refresh before retrying."; }};
    }catch(e){if(active())feedback.textContent=e.message;}
   }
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
   const data=await call("/api/menu/admin/events?q="+encodeURIComponent(q)+"&archived="+filter.value);
   current=data.events||[];
   table.replaceChildren();
   if(!current.length)emptyRow("No imported events match this search.");
   for(const e of current){
    const tr=elt("tr");tr.append(elt("td",e.name),elt("td",e.venue||"—"),elt("td",date(e.event_date)),elt("td",e.status));
    const td=elt("td"),b=elt("button","View");b.type="button";b.className="secondary";b.addEventListener("click",()=>inspect(e.id));td.append(b);
    if(e.can_archive&&data.archiveAccess||e.can_restore&&data.restoreAccess){
     const removing=e.status!=="archived",change=elt("button",removing?"Archive":"Restore");change.type="button";change.className="secondary";
     change.onclick=async()=>{
      if(busy||!allowed()||!window.confirm(removing?"Archive this unlinked draft menu? Its original contents and audit history will be retained.":"Restore this archived draft menu?"))return;
      busy=true;change.disabled=true;
      try{await call("/api/menu/admin/events/"+encodeURIComponent(e.id),"POST",{archive:removing,expectedRevision:e.revision,confirm:true});}
      catch(error){if(allowed())note(status,error.message==="HISTORICAL_MENU_PROTECTED_OR_STALE"?"This menu is protected or has changed. Refresh and review its current status.":error.message);return;}
      finally{busy=false;change.disabled=false;}
      if(allowed())await refresh();
     };
     td.append(change);
    }
    tr.append(td);table.append(tr);
   }
   note(status,"Historical menus: "+current.length+". Unlinked drafts without client evidence may be archived. Linked and approved menus remain protected.");
  }catch(error){emptyRow("Menu archive unavailable.");note(status,error.message||"Could not load historical records.");}
  finally{busy=false;}
 }
 filter.addEventListener("change",refresh);
 $("ops-menu-archive-filter").addEventListener("change",refresh);
 $("ops-menu-archive-refresh").addEventListener("click",refresh);
 return {open:()=>{const admin=allowed();archivePanel.hidden=!admin;archivePanel.open=false;$("ops-menu-archive").hidden=!admin;$("ops-menu-status").hidden=!admin;$("ops-menu-master-open").hidden=!admin;$("menu-workspace").querySelector(".ops-menu-original-entry").hidden=true;return admin?refresh():Promise.resolve();}};
}
