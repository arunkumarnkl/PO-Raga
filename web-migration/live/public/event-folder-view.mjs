// Defaults follow the authenticated Planning role, not the previous browser user.
export function defaultEventPlanningView(role){return role==="Planner"?"folder":"planning";}
export function renderEventFolder({folderSearch,folderEventId,folderYear="",folderMonth="",calendarYear=new Date().getFullYear(),state,E,chooseFolder,html,button,dateText,cfg,role,editOwn,canCCLG,canEditEvent,nameOf}){
 const q=folderSearch.trim().toLowerCase();
 const all=state.events.filter(e=>/^\d{4}-\d{2}-\d{2}$/.test(e.date||"")).slice().sort((a,b)=>b.date.localeCompare(a.date)||String(E.venueFor(state,a)?.name||"").localeCompare(String(E.venueFor(state,b)?.name||""))||String(a.id).localeCompare(String(b.id)));
 const years=[...new Set([String(calendarYear+1),String(calendarYear),String(calendarYear-1),...all.map(e=>e.date.slice(0,4)),...(folderYear?[folderYear]:[])])].sort((a,b)=>b.localeCompare(a));
 const months=Array.from({length:12},(_,i)=>String(i+1).padStart(2,"0"));
 const monthName=m=>new Intl.DateTimeFormat("en-GB",{month:"long",timeZone:"UTC"}).format(E.parseDay("2000-"+m+"-01"));
 const visible=all.filter(e=>(!folderYear||e.date.startsWith(folderYear+"-"))&&(!folderMonth||e.date.slice(5,7)===folderMonth)&&(!q||[E.venueFor(state,e)?.name,e.no,e.title,e.date].some(v=>String(v||"").toLowerCase().includes(q))));
 const opt=(value,label,selected)=>'<option value="'+html(value)+'"'+(value===selected?' selected':'')+'>'+html(label)+'</option>';
 const selected=visible.find(e=>e.id===folderEventId)||visible.find(e=>e.planId===state.selected)||visible[0];
 if(selected&&selected.id!==folderEventId)chooseFolder(selected);
 const tree=new Map();
 const displayedYears=folderYear?[folderYear]:[...new Set([String(calendarYear),...all.map(e=>e.date.slice(0,4))])].sort((a,b)=>b.localeCompare(a));
 for(const y of displayedYears){const monthMap=new Map();for(const m of (folderMonth?[folderMonth]:months))monthMap.set(y+"-"+m,new Map());tree.set(y,monthMap);}
 for(const e of visible){
  const y=e.date.slice(0,4),m=e.date.slice(0,7);
  if(!tree.has(y))tree.set(y,new Map());
  const months=tree.get(y);if(!months.has(m))months.set(m,new Map());
  const days=months.get(m);if(!days.has(e.date))days.set(e.date,[]);
  days.get(e.date).push(e);
 }
 const activeYear=selected?.date.slice(0,4)||folderYear||String(calendarYear);
 const nav=[...tree].map(([y,monthMap])=>{
  const yearCount=[...monthMap.values()].reduce((n,days)=>n+[...days.values()].reduce((k,rows)=>k+rows.length,0),0);
  return '<details class="event-folder-year"'+(y===activeYear||q?' open':'')+'><summary><span>▱ '+html(y)+'</span><small>'+yearCount+'</small></summary>'+[...monthMap].map(([m,days])=>{
   const count=[...days.values()].reduce((n,rows)=>n+rows.length,0);
   const dayMarkup=[...days].map(([d,rows])=>'<details class="event-folder-day"'+(selected?.date===d||q?' open':'')+'><summary><span>'+html(dateText(d))+'</span><small>'+rows.length+'</small></summary>'+rows.map(e=>button("▱ "+(E.venueFor(state,e)?.name||"Venue not set")+" · "+(e.no||e.id),"event-folder-select",e.id,selected?.id===e.id?"primary":"secondary").replace('data-op=','aria-current="'+(selected?.id===e.id?"true":"false")+'" data-op=')).join("")+'</details>').join("");
   return '<details class="event-folder-month"'+(selected?.date.startsWith(m)||folderMonth||q&&count?' open':'')+'><summary><span>▱ '+html(monthName(m.slice(5)))+'</span><small>'+count+'</small></summary>'+(dayMarkup||'<p class="event-folder-empty">No accessible events</p>')+'</details>';
  }).join("")+'</details>';
 }).join("");
 const left='<aside class="panel event-folder-tree"><h2>Event folders</h2><div class="event-folder-period"><label>Year<select id="event-folder-year" aria-label="Folder year">'+opt("","All years",folderYear)+years.map(y=>opt(y,y,folderYear)).join("")+'</select></label><label>Month<select id="event-folder-month" aria-label="Folder month">'+opt("","All months",folderMonth)+months.map(m=>opt(m,monthName(m),folderMonth)).join("")+'</select></label></div><div class="event-folder-search-row"><input id="event-folder-search" class="event-folder-search" type="search" aria-label="Search event folders" placeholder="Venue, event no. or date" value="'+html(folderSearch)+'">'+button("Find","event-folder-search")+'</div><small class="event-folder-count">'+visible.length+' accessible events</small><div class="event-folder-nav">'+nav+'</div></aside>';
 if(!selected)return '<div class="bar event-folder-title"><h1>Event Planning · Folder View</h1></div><div class="event-folder-layout">'+left+'<section class="panel event-folder-empty-panel"><h2>No events in this view</h2><p>'+(all.length?'Choose another year or month, or clear the search.':'There are no accessible events in this database yet. The calendar folders remain available.')+'</p>'+button("Clear filters","event-folder-reset","", "secondary")+'</section></div>';
 const e=selected,tasks=cfg.eventTasks?.()||{},venue=E.venueFor(state,e)?.name||"Venue not set";
 const task=(label,key)=>button(label,"event-task",e.id+"|"+key,"secondary");
 const card=(title,body)=>'<section class="event-folder-card"><h3>▱ '+html(title)+'</h3>'+body+'</section>';
 const purchase=[];
 if(cfg.plannerPO&&(role==="OPM"||editOwn(e))){
  if(e.po&&e.po.status!=="Deleted")purchase.push('<div class="tools">'+button("Drinks PO","po",e.id,"secondary")+'<small>'+html(E.orderCompletion(e,"Drinks"))+'</small></div>');
  if(canCCLG(e))for(const [key,label] of [["cclg","CCLG"],["linen","Linen"],["furniture","Furniture"],["ice","Ice"]]){
   if(e[key]&&(e[key].finalised||e[key].deliveries?.length||e[key].lines))purchase.push('<div class="tools">'+button(label+" PO","match-cclg",e.id+"|"+label,"secondary")+'<small>'+html(E.orderCompletion(e,label))+'</small></div>');
  }
 }
 const cards=[];
 if(tasks.event){
  cards.push(card("Event documents",'<div class="tools">'+task("Full Event Sheet & allergen summary","event")+task("Floor Plan","floor")+'</div><small>Open the saved event record.</small>'));
  cards.push(card("Menu designs",'<div class="tools">'+task("Menu Studio","menu")+(tasks.print?task("Print Studio","print"):"")+'</div><small>Saved designs and print formats remain in their source workspace.</small>'));
 }
 if(cfg.plannerPO)cards.push(card("Purchase orders",purchase.join("")||'<p class="muted">No saved orders available to open with your permissions.</p>'));
 if(tasks.finance){
  cards.push(card("Contracts",'<div class="tools">'+task("Contract reference / original contract","finance")+'</div>'));
  cards.push(card("Finance & extras",'<div class="tools">'+task("Invoices, payments & extras","finance")+'</div>'));
 }
 if(cfg.plannerPO)cards.push(card("Supplier documents",'<p class="muted">Supplier records and issued orders remain in their original PO workspace. General attachment uploads are not enabled here.</p>'));
 const right='<section class="event-folder-content"><div class="panel"><small>'+html(e.date.slice(0,4)+" / "+new Intl.DateTimeFormat("en-GB",{month:"long",timeZone:"UTC"}).format(E.parseDay(e.date))+" / "+dateText(e.date))+'</small><h2>'+html(venue)+'</h2><p>'+html("Event "+(e.no||e.id)+" · "+(e.title||"")+" · "+nameOf(state.people,e.plannerId))+'</p><div class="tools">'+button("Event details","event",e.id)+(canEditEvent(e)?button("Edit event","edit-event",e.id):"")+(tasks.print?task("Print Studio","print"):"")+'</div><p class="sub">'+html((e.sessions||[]).map(x=>x.name+" · "+x.pax+" PAX").join(" / "))+'</p></div><div class="event-folder-grid">'+(cards.join("")||'<p class="muted">No document workspaces are available to your role.</p>')+'</div></section>';
 return '<div class="bar event-folder-title"><h1>Event Planning · Folder View</h1></div><div class="event-folder-layout">'+left+right+'</div>';
}


const equipmentKeys=["cclg","linen","furniture","ice"];
const binNames={sheet:"Event Sheet",files:"Floor plans",menu:"Menu",po:"Drinks PO",cclg:"CCLG PO",linen:"Linen PO",furniture:"Furniture PO",ice:"Ice PO",finance:"Finance drafts"};
export function binButton(e,html){
 const title="Delete event or drafts · "+html(e.no||e.id);
 return '<button type="button" class="quiet" data-op="remove" data-id="'+html(e.id)+'" title="'+title+'" aria-label="'+title+'"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#9c261c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg></button>';
}
export function binForm(preview,html,form){
 if(form){
  const event=form.elements.namedItem("event"),items=[...form.querySelectorAll('[name="selection"]')];
  form.addEventListener("change",()=>{
   for(const item of items){
    if(equipmentKeys.includes(item.value)){
     if(event.checked)item.checked=true;
     item.disabled=event.checked;
    }
    if(item.value==="files"){
     item.disabled=items.some(x=>x.value==="sheet"&&x.checked);
     if(item.disabled)item.checked=false;
    }
   }
  });
  return;
 }
 const group=(label,keys)=>'<fieldset><legend>'+label+'</legend>'+(
  preview.choices.filter(c=>keys.includes(c.key)).map(c=>'<label><input type="checkbox" name="selection" value="'+html(c.key)+'"> '+html(c.label)+'</label>').join("")||'<small>No eligible drafts</small>')+'</fieldset>';
 return '<label><input type="checkbox" name="event"> Remove planning event and its embedded equipment POs</label><p>Leave unchecked to keep the event. Selected records can be restored together for 30 days. Only one open bin entry per event.</p>'+
 group("Event documents",["sheet","files","menu"])+group("Purchase orders",["po",...equipmentKeys])+group("Finance",["finance"])+
 '<p>Private files and audit history are retained. Issued orders and posted finance are protected.</p><label><input type="checkbox" required name="confirm"> Confirm removal of the selected items</label>';
}
export function binList(events,{html,td,dateText,button}){
 const day=t=>html(new Date(t*1000).toLocaleDateString("en-GB",{timeZone:"Europe/London",day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}));
 return '<p>Restore selected items together before expiry. Times are shown in UK time.</p>'+(events.length?'<div class="table-scroll"><table><thead><tr><th>Event</th><th>Contents</th><th>Removed</th><th>Expires</th><th>Action</th></tr></thead><tbody>'+events.map(e=>'<tr>'+td(html(e.no||"—")+" · "+html(dateText(e.date)))+td(html([...(e.partial?[]:["Event"]),...e.selected.map(k=>binNames[k])].join(", ")))+td(day(e.removedAt))+td(e.expires?day(e.expires):"Legacy entry")+td(e.canRestore?button("Restore","restore-event",e.id):"Permission required")+'</tr>').join("")+'</tbody></table></div>':'<p>Recycle Bin is empty.</p>')+button("Close","close");
}
