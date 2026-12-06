export function renderEventFolder({folderSearch,folderEventId,state,E,chooseFolder,html,button,dateText,cfg,role,editOwn,canCCLG,canEditEvent,nameOf}){
 const q=folderSearch.trim().toLowerCase();
 const all=state.events.filter(e=>/^\d{4}-\d{2}-\d{2}$/.test(e.date||"")).slice().sort((a,b)=>b.date.localeCompare(a.date)||String(E.venueFor(state,a)?.name||"").localeCompare(String(E.venueFor(state,b)?.name||""))||String(a.id).localeCompare(String(b.id)));
 const visible=all.filter(e=>!q||[E.venueFor(state,e)?.name,e.no,e.title,e.date].some(v=>String(v||"").toLowerCase().includes(q)));
 const selected=visible.find(e=>e.id===folderEventId)||visible.find(e=>e.planId===state.selected)||visible[0];
 if(selected&&selected.id!==folderEventId)chooseFolder(selected);
 const tree=new Map();
 for(const e of visible){
  const y=e.date.slice(0,4),m=e.date.slice(0,7);
  if(!tree.has(y))tree.set(y,new Map());
  const months=tree.get(y);if(!months.has(m))months.set(m,new Map());
  const days=months.get(m);if(!days.has(e.date))days.set(e.date,[]);
  days.get(e.date).push(e);
 }
 const nav=[...tree].map(([y,months])=>'<details'+(selected?.date.startsWith(y)||q?' open':'')+'><summary>▱ '+html(y)+'</summary>'+[...months].map(([m,days])=>'<details'+(selected?.date.startsWith(m)||q?' open':'')+'><summary>▱ '+html(new Intl.DateTimeFormat("en-GB",{month:"long",timeZone:"UTC"}).format(E.parseDay(m+"-01")))+'</summary>'+[...days].map(([d,rows])=>'<details'+(selected?.date===d||q?' open':'')+'><summary>'+html(dateText(d))+'</summary>'+rows.map(e=>button("▱ "+(E.venueFor(state,e)?.name||"Venue not set")+" · "+(e.no||e.id),"event-folder-select",e.id,selected?.id===e.id?"primary":"secondary").replace('data-op=','aria-current="'+(selected?.id===e.id?"true":"false")+'" data-op=')).join("")+'</details>').join("")+'</details>').join("")+'</details>').join("");
 const left='<aside class="panel event-folder-tree"><h2>Event folders</h2><div class="tools"><input id="event-folder-search" class="event-folder-search" type="search" aria-label="Search event folders" placeholder="Venue, event no. or date" value="'+html(folderSearch)+'">'+button("Find","event-folder-search")+'</div><small>'+visible.length+' accessible events</small>'+nav+(!visible.length?'<p class="muted">No matching events.</p>':'')+'</aside>';
 if(!selected)return '<div class="bar"><h1>Event Planning · Folder View</h1></div><div class="event-folder-layout">'+left+'<section class="panel"><p>Select an accessible event.</p></section></div>';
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
 return '<div class="bar"><h1>Event Planning · Folder View</h1></div><div class="event-folder-layout">'+left+right+'</div>';
}

