import {newVenueRegistrationMarkup,updateNewVenueRegistration,readNewVenueRegistration} from "./venue-profile-ui.mjs";
const refs=e=>[e.no,e.bookingCode,e.importRef,e.brideName,e.groomName,e.title,e.date,String(e.date||"").split("-").reverse().join("/")];
export function defaultEventPlanningView(role){return role==="Planner"?"folder":"planning";}
export function renderEventFolder({folderSearch,folderEventId,folderYear="",folderMonth="",calendarYear=new Date().getFullYear(),state,E,chooseFolder,html,button,dateText,cfg,role,editOwn,canCCLG,canEditEvent,nameOf}){
 const q=folderSearch.trim().toLowerCase();
 const all=state.events.filter(e=>/^\d{4}-\d{2}-\d{2}$/.test(e.date||"")).slice().sort((a,b)=>b.date.localeCompare(a.date)||String(E.venueFor(state,a)?.name||"").localeCompare(String(E.venueFor(state,b)?.name||""))||String(a.id).localeCompare(String(b.id)));
 const years=[...new Set([String(calendarYear+1),String(calendarYear),String(calendarYear-1),...all.map(e=>e.date.slice(0,4)),...(folderYear?[folderYear]:[])])].sort((a,b)=>b.localeCompare(a));
 const months=Array.from({length:12},(_,i)=>String(i+1).padStart(2,"0"));
 const monthName=m=>new Intl.DateTimeFormat("en-GB",{month:"long",timeZone:"UTC"}).format(E.parseDay("2000-"+m+"-01"));
 const visible=all.filter(e=>(!folderYear||e.date.startsWith(folderYear+"-"))&&(!folderMonth||e.date.slice(5,7)===folderMonth)&&(!q||[E.venueFor(state,e)?.name,...refs(e)].join(" ").toLowerCase().includes(q)));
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
 const left='<aside class="panel event-folder-tree"><h2>Event folders</h2><div class="event-folder-period"><label>Year<select id="event-folder-year" aria-label="Folder year">'+opt("","All years",folderYear)+years.map(y=>opt(y,y,folderYear)).join("")+'</select></label><label>Month<select id="event-folder-month" aria-label="Folder month">'+opt("","All months",folderMonth)+months.map(m=>opt(m,monthName(m),folderMonth)).join("")+'</select></label></div><div class="event-folder-search-row"><input id="event-folder-search" class="event-folder-search" type="search" aria-label="Search event folders" placeholder="Ref, venue, date, bride or groom" value="'+html(folderSearch)+'">'+button("Find","event-folder-search")+'</div><small class="event-folder-count">'+visible.length+' accessible events</small><div class="event-folder-nav">'+nav+'</div></aside>';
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
 const title="Recycle event, sheet or individual order · "+html(e.no||e.id);
 return '<button type="button" class="quiet" data-op="remove" data-id="'+html(e.id)+'" title="'+title+'" aria-label="'+title+'"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#9c261c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg></button>';
}
export function binForm(preview,html){
 const option=(key,title,note)=>'<label style="display:flex;gap:10px;align-items:flex-start;padding:12px;border:1px solid #cfbc8d;border-radius:7px;margin:8px 0"><input required type="radio" name="scope" value="'+html(key)+'"><span><strong>'+html(title)+'</strong><br><small>'+html(note)+'</small></span></label>';
 const one=c=>option(c.key,(c.key==="po"?c.label:(c.key==="sheet"?"Event Sheet + documents & designs":binNames[c.key]))+(c.key==="sheet"?"":" only"),c.key==="sheet"?"Includes documents, floor plans and Menu Studio designs. Keeps the booking, POs and finance. Client links must be reissued.":c.key==="po"||equipmentKeys.includes(c.key)?"Keep the event, Event Sheet and every other order.":"Keep the event and other records.");
 const section=(title,keys)=>{
  const rows=(preview.individual||preview.choices).filter(c=>keys.includes(c.key));
  return rows.length?"<h4>"+title+"</h4>"+rows.map(one).join(""):"";
 };
 return '<p>Choose one action. Recovery is available for 30 days.</p>'+
 section("Event documents",["sheet"])+section("Individual purchase orders",["po",...equipmentKeys])+
 (preview.complete===false?'<p>Additional permissions are required for the whole event.</p>':'<h4>Whole booking</h4>'+option("event","Entire event","Archive the booking, sheet, documents, floor plans, menu designs, orders, packages and event accounts. Issued orders and posted financial history are retained. Client links must be reissued."));
}
export function removalScope(preview,key){
 if(key==="event")return {scope:key,keepEvent:false,selected:[]};
 if(!(preview.individual||preview.choices).some(c=>c.key===key))throw Error("Choose a removal option.");
 return {scope:key,keepEvent:true,selected:[key]};
}
export function binList(events,{html,td,dateText,button}){
 const day=t=>html(new Date(t*1000).toLocaleDateString("en-GB",{timeZone:"Europe/London",day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}));
 return '<p>Restore selected items together before expiry. Times are shown in UK time.</p>'+(events.length?'<div class="table-scroll"><table><thead><tr><th>Event</th><th>Contents</th><th>Removed</th><th>Expires</th><th>Action</th></tr></thead><tbody>'+events.map(e=>'<tr>'+td(html(e.no||"—")+" · "+html(dateText(e.date)))+td(html([...(e.partial?[]:["Entire event"]),...e.selected.map(k=>binNames[k])].join(", ")))+td(day(e.removedAt))+td(e.expires?day(e.expires):"Legacy entry")+td(e.canRestore?button("Restore","restore-event",e.id)+(e.purgeAllowed?' <button type="button" class="danger" data-purge="'+html(e.id)+'">Delete permanently</button>':""):"Permission required")+'</tr>').join("")+'</tbody></table></div>':'<p>Recycle Bin is empty.</p>')+button("Close","close");
}

export function allocationOptions(state,M,key){
 const role=key==="floorAgency"?"Floor waiter":"Bar staff";
 const active=r=>r.active!==false;
 if(key==="barLead")return (state.staffRecords||[]).filter(r=>active(r)&&M.roleFits(role,r.role)).map(r=>[r.id,r.name]);
 if(["floorAgency","barAgency"].includes(key))return state.teams.filter(t=>active(t)&&M.agencySupportsRole(t,role)).map(t=>[t.id,t.name]);
}

export function eventRegister(root,filters,ctx){
 const {state,E,rights,html,button,td,table,dateText,roleAgency,month,canEditEvent,batchAssign,render}=ctx;
 if(!rights.eventView)return;
 filters.period??=month;
 const year=filters.period.slice(0,4),all=filters.period.length===4;
 const years=[...new Set([year,...state.events.map(e=>e.date.slice(0,4))])].sort();
 const opt=(v,label,current)=>'<option value="'+html(v)+'"'+(v===current?' selected':'')+'>'+html(label)+'</option>';
 const monthName=i=>new Date(Date.UTC(2020,i,1)).toLocaleString("en-GB",{month:"long",timeZone:"UTC"});
 const months=Array.from({length:12},(_,i)=>opt(String(i+1).padStart(2,"0"),monthName(i),filters.period.slice(5))).join("");
 const canChange=!!rights.batchFields?.length||rights.delete;
 root.innerHTML='<div class="tools"><select aria-label="Event year" data-year>'+years.map(y=>opt(y,y,year)).join("")+'</select><select aria-label="Event month" data-month>'+opt("","Full year",all?"":"month")+months+'</select><input type="search" aria-label="Filter events" placeholder="Ref, venue, date, bride, groom, person or supplier" value="'+html(filters.term||"")+'"><strong data-total></strong>'+
 (rights.batchFields?.length?'<button type="button" data-edit disabled>Batch edit</button>':'')+
 (rights.delete?'<button type="button" data-delete disabled>Move to bin</button>':'')+'</div><div data-rows></div>';
 const tools=root.querySelector(".tools");
 tools.insertAdjacentHTML("beforeend",(rights.edit?'<button type="button" data-upload>Upload Excel / CSV</button>':'')+'<button type="button" data-file="xlsx">Excel ↓</button><button type="button" data-file="csv">CSV ↓</button>');
 const q=s=>root.querySelector(s),change=()=>{filters.period=q("[data-year]").value+(q("[data-month]").value?"-"+q("[data-month]").value:"");render();};
 q("[data-year]").onchange=q("[data-month]").onchange=change;
 const byId=(list,id)=>list?.find(x=>x.id===id)?.name||"";
 const events=state.events.filter(e=>e.date.startsWith(filters.period)).sort((a,b)=>a.date.localeCompare(b.date));
 const records=events.map(e=>{
  const s=e.staffing||{},b=e.bookings||{};
  const fields=[E.venueFor(state,e)?.name,byId(state.people,e.plannerId),byId(state.managers,s.managerId),
   ...["Floor waiter","Bar staff"].map(role=>byId(state.teams,roleAgency(s,role))),byId(state.staffRecords,E.staffAssignment(s,"Bar staff")),
   e.drinkSupplier,b.CCG?.supplier,b.Linen?.supplierOverridden?b.Linen.supplier:b.CCG?.supplier||b.Linen?.supplier,b.Ice?.supplier,b.Furniture?.supplier];
  const pax=["Breakfast","Lunch","Dinner"].map(meal=>{
   const sessions=(e.sessions||[]).filter(s=>s.name===meal);
   return sessions.length?sessions.reduce((n,s)=>n+(Number(s.pax)||0),0):"—";
  }).join("/");
  const values=[e.date,e.title||e.bookingCode||e.no,fields[0],pax,...fields.slice(1)].map(v=>String(v||"—"));
  return {e,fields,pax,values,search:[...refs(e),...fields].join(" ").toLowerCase()};
 });
 const selected=new Set();
 const picked=()=>events.filter(e=>selected.has(e.id));
 const update=()=>{
  const boxes=[...root.querySelectorAll("[data-check]")],master=q("[data-all]");
  if(master){master.checked=boxes.length>0&&selected.size===boxes.length;master.indeterminate=!!selected.size&&!master.checked;}
  q("[data-total]").textContent=selected.size?selected.size+" selected":root.querySelectorAll("[data-record]").length+" events";
  for(const b of root.querySelectorAll("[data-edit],[data-delete]"))b.disabled=!selected.size;
 };
 const criteria={};
 let rows=[];
 const draw=()=>{
  selected.clear();
  rows=records.filter(x=>Object.entries(criteria).every(([i,v])=>x.values[i]===v)&&x.search.includes((filters.term||"").trim().toLowerCase()));
  const heads=["Date","Event title","Venue","BF/L/D","Co-Ordinator","Event manager","Floor agency","Bar agency","Bar lead","Drinks","CCLG","Linen","Ice","Furniture","Actions"];
  if(canChange)heads.unshift("Select");
  let prior="",week="",body="";
  for(const {e,fields,pax} of rows){
   const m=e.date.slice(5,7);
   if(all&&prior!==m)body+='<tr><th scope="rowgroup" colspan="'+heads.length+'">'+monthName(+m-1)+'</th></tr>';
   const nextWeek=E.periodRange("Mon–Sun",e.date).start;
   const border=prior&&prior!==m?"month-start":week&&week!==nextWeek?"week-start":"";
   week=nextWeek;prior=m;
   const editable=canEditEvent(e),name=e.bookingCode||e.no||e.id;
   body+=`<tr data-record="${html(e.id)}" class="${border}">`+(canChange?td(editable?'<input type="checkbox" data-check="'+html(e.id)+'" aria-label="Select event '+html(name)+'">':""):"")+
    td(html(dateText(e.date)))+td(button(name,"event",e.id,"row-title")+(e.title?'<small class="sub">'+html(e.title)+'</small>':""))+
    td(html(fields[0]||"—"))+td('<strong title="Breakfast / Lunch / Dinner">'+html(pax)+'</strong>',"meal-pax")+fields.slice(1).map(x=>td(html(x||"—"))).join("")+
    td((editable&&rights.edit?'<button type="button" data-single="'+html(e.id)+'">Edit</button>':"")+(editable&&rights.delete?binButton(e,html):""))+'</tr>';
  }
  q("[data-rows]").innerHTML=table(heads,body||'<tr><td colspan="'+heads.length+'">No matching events</td></tr>',"event-allocations");
  const titles=[...root.querySelectorAll("thead th")].slice(Number(canChange),-1);
  titles.forEach((th,i)=>{
   const label=th.textContent,select=document.createElement("select");
   select.setAttribute("aria-label","Filter "+label);select.dataset.column=i;
   select.add(new Option(label,""));
   for(const v of [...new Set(records.map(x=>x.values[i]))].sort((a,b)=>a.localeCompare(b,"en-GB",{numeric:true})))select.add(new Option(v,v));
   select.value=criteria[i]||"";select.title=label+" · "+(select.value||"All");
   th.replaceChildren(select);
  });
  q("thead th:last-child").innerHTML='<button type="button" data-reset>Clear filters</button>';
  if(body&&canChange)q("thead th").innerHTML='<input type="checkbox" data-all aria-label="Select all visible events">';
  update();
 };
 q("input[type=search]").oninput=ev=>{filters.term=ev.target.value;draw();};
 root.onchange=ev=>{
  const b=ev.target;
  if(b.hasAttribute("data-column")){
   if(b.value)criteria[b.dataset.column]=b.value;else delete criteria[b.dataset.column];
   draw();return;
  }
  if(b.hasAttribute("data-all"))for(const c of root.querySelectorAll("[data-check]")){c.checked=b.checked;if(c.checked)selected.add(c.dataset.check);else selected.delete(c.dataset.check);}
  else if(b.hasAttribute("data-check")){if(b.checked)selected.add(b.dataset.check);else selected.delete(b.dataset.check);}
  update();
 };
 root.onclick=ev=>{
  const b=ev.target.closest("button");if(!b)return;
  if(b.hasAttribute("data-reset")){filters.term="";q("input[type=search]").value="";for(const k of Object.keys(criteria))delete criteria[k];draw();}
  if(b.dataset.single)editRegisterRow(b.closest("tr"),rows.find(r=>r.e.id===b.dataset.single),ctx,draw);
  if(b.hasAttribute("data-upload"))ctx.importPanel();
  if(b.dataset.file)downloadEvents(rows,b.dataset.file,filters.period).catch(err=>ctx.say(err.message));
  if(b.hasAttribute("data-edit"))batchAssign(picked());
  if(b.hasAttribute("data-delete"))reviewRegisterRemoval(picked(),ctx);
 };
 draw();
}

function reviewRegisterRemoval(events,ctx){
 const {api,removalURL,html,form,show,button,table,td,setBusy,done,rights}=ctx;
 if(!rights.eventView||!rights.delete||!events.length)return;
 const url=e=>removalURL+"/"+encodeURIComponent(e.id);
 const label=e=>html(e.date+" · "+(e.bookingCode||e.no||e.id));
 form("Select records · "+events.length+" events",'<p>Choose one action for each selected event. Issued orders and posted financial history are retained.</p>'+
 [["event","Entire event and linked records"],["sheet","Event Sheet, documents, floor plans and menu designs"],...["po",...equipmentKeys].map(k=>[k,binNames[k]+" only"])].map(([k,v])=>'<label><input type="radio" required name="group" value="'+k+'"> '+v+'</label>').join(""),async f=>{
  const scope=f.get("group"),keepEvent=scope!=="event";
  const entries=[];
  setBusy(true);
  try{
   for(const e of events){
    const p=await api(url(e));
    const selected=keepEvent?[scope]:[];
    const reason=p.blockers.join(" · ")||(!keepEvent?!p.complete?"Additional permissions required":"":!p.individual?.some(c=>c.key===scope)?"Unavailable, protected or already recycled":"");
    entries.push({e,p,selected,reason});
   }
  }finally{setBusy(false);}
  const eligible=entries.filter(x=>!x.reason);
  const summary=table(["Event","Move to bin","Skip reason"],entries.map(({e,reason})=>"<tr>"+td(label(e))+td(reason?"—":html(!keepEvent?"Entire event and linked records · client links revoked":scope==="sheet"?"Sheet, attachments and designs · client links revoked":binNames[scope]+" only"))+td(html(reason))+"</tr>").join(""));
  if(!eligible.length)return show("No eligible events",summary+button("Close","close"));
  form("Review removal",summary+'<p class="auto-recovery">✓ 30-day recovery · '+eligible.length+' events</p>',async ()=>{
   let saved,count=0;
   const issues=[];
   setBusy(true);
   try{
    for(const {e,p,selected} of eligible){
     try{
      const fresh=await api(url(e));
      if(!fresh.fingerprint||fresh.fingerprint!==p.fingerprint||fresh.blockers.length){issues.push(label(e)+" · changed, skipped");continue;}
      saved=await api(url(e),{eventView:true,scope,token:fresh.token,revision:fresh.revision,keepEvent,selected,confirm:true});
      count++;
     }catch(err){issues.push(label(e)+" · "+html(err.message)+". Stopped. Refresh before retrying.");break;}
    }
   }finally{setBusy(false);}
   if(saved)await done(saved);
   show("Recycle Bin",'<p>'+count+' of '+events.length+' events processed.</p>'+issues.map(x=>'<p>'+x+'</p>').join("")+button("Close","close"));
  },{save:"Move to bin"});
 },{save:"Preview removal"});
}

export function openBookings({show,field,$,M,state,select,renderImport}){

  show("Import bookings · Review first",`<p>Choose an Excel booking export. Include <strong>Event Date</strong> and <strong>Venue</strong>. Keep Event ID for updates. Blank fields preserve saved values. Guest counts are optional. Add them later by uploading the updated workbook and merging the matching events.</p>
    <div class="panel">${field("booking-file","Booking workbook or CSV","","file",'id="booking-file" accept=".xlsx,.csv,.tsv"')}<div id="booking-import-status" class="booking-import-status" role="status" aria-live="polite" hidden></div><div id="workbook-tabs"></div><div id="import-preview"></div></div>
    <p class="muted">This reads the file in your browser. Use Edit in Event View for manager, staffing and furniture assignments.</p>`);
  const input=$("booking-file");let request=0;
  input.addEventListener("change",async ()=>{
    const current=++request,f=input.files?.[0];
    const spot=$("import-preview"),status=$("booking-import-status");
    $("workbook-tabs").replaceChildren();spot.replaceChildren();
    status.hidden=!f;status.dataset.kind="";status.textContent=f?"Reading booking rows…":"";if(!f)return;
    try{
   const sheets=await globalThis.WeeklyImport.load(f);
   if(current!==request)return;
   if(!spot.isConnected)return;
   const ready=sheets.map((sheet,i)=>{try{return {i,sheet,rows:M.importRows(state,sheet)};}catch{return null;}}).filter(Boolean);
   if(!ready.length)throw Error("No worksheet has recognised Event Date and Venue headers.");
   const details=sheets.map((sheet,i)=>({sheet,i,rows:M.supplementalRows(sheet)})).filter(s=>s.rows.length);
   const tabs=$("workbook-tabs");
      tabs.innerHTML=select("worksheet","Bookings worksheet",ready.map(x=>[x.i,x.sheet.name]),ready[0].i)+select("details","Co-Ordinator and supplier worksheet",[["","None"],...details.map(x=>[x.i,x.sheet.name])],"");
   const primary=tabs.querySelector('[name="worksheet"]'),secondary=tabs.querySelector('[name="details"]');
   const refresh=()=>{
       for(const opt of secondary.options)opt.disabled=opt.value===primary.value;
   if(secondary.selectedOptions[0]?.disabled)secondary.value="";
       renderImport(M.reconcileImport(state,ready.find(x=>String(x.i)===primary.value).rows,details.find(x=>String(x.i)===secondary.value)?.rows));
      };
      tabs.addEventListener("change",refresh);refresh();
    status.textContent="Workbook ready for review.";
    }catch(err){if(current===request&&spot.isConnected){status.hidden=false;status.dataset.kind="error";status.textContent=err.message||"Unable to read the workbook.";}}
  });
}

function editRegisterRow(tr,{e,fields},ctx,draw){
 const {state,M,E,rights,api,revision,done,setBusy,store,say}=ctx;
 const root=tr.closest("#event-register");
 if(root.querySelector("[data-inline]"))return;
 const keys=["plannerId","managerId","floorAgency","barAgency","barLead","drinkSupplier","CCG","Linen","Ice","Furniture"];
 const cells=[...tr.cells].slice(-15),actions=cells.at(-1);
 const select=(key)=>{
  const options=allocationOptions(state,M,key)??(key==="plannerId"?state.people:key==="managerId"?state.managers:M.contactsFor(state,M.supplierType(key==="drinkSupplier"?"Drinks":key))).map(x=>[["plannerId","managerId"].includes(key)?x.id:x.name,x.name]);
  return options;
 };
 const controls=[];
 let venueName,registration;
 const add=(cell,key,label,current,choices)=>{
  const input=document.createElement(choices?"select":"input");
  if(choices){
   input.add(new Option(current||"Unassigned",""));
   for(const [id,name] of choices)input.add(new Option(name,id));
  }else{input.value=current;input.maxLength=100;}
  input.setAttribute("aria-label",label);
  cell.replaceChildren(input);
  controls.push({key,input,current:input.value});
 };
 if(!e.approvedDrinksPackages){
  add(cells[1],"title","Event title",e.title||"");
  const venues=state.venues.filter(x=>x.id!==e.venueId&&!x.archived&&(!x.temporary||x.registered));
  add(cells[2],"venueId","Venue",fields[0],venues.map(x=>[x.id,x.name]));
  const venue=cells[2].firstChild;
  venue.add(new Option("+ Custom venue","__once__"));
  const search=document.createElement("input");
  search.type="search";search.placeholder="Find venue";search.setAttribute("aria-label","Find venue");
  search.oninput=()=>{
   const query=search.value.trim().toLowerCase();
   for(const option of venue.options)option.hidden=!!option.value&&option.value!=="__once__"&&!option.text.toLowerCase().includes(query);
  };
  venueName=document.createElement("input");venueName.hidden=true;venueName.maxLength=150;
  venueName.placeholder="Custom venue name";venueName.setAttribute("aria-label","Custom venue name");
  venue.onchange=()=>{
   if(registration){
    registration.hidden=venue.value!=="__once__";
    updateNewVenueRegistration(registration,!registration.hidden);
   }
   venueName.hidden=venue.value!=="__once__";
   if(!venueName.hidden)venueName.focus();
  };
  if(rights.venueAdd===true){
   registration=document.createElement("tr");registration.hidden=true;
   const panel=registration.insertCell();panel.colSpan=tr.cells.length;
   panel.innerHTML=newVenueRegistrationMarkup({fields:state.fields,hireTypes:E.HIRE,facilityStates:E.FACILITY_STATES,canRegister:true});
   tr.after(registration);
   updateNewVenueRegistration(registration,false);
   registration.querySelector("[data-new-venue-mode]").onchange=()=>updateNewVenueRegistration(registration,true);
  }
  cells[2].prepend(search);cells[2].append(venueName);
  const meals=["Breakfast","Lunch","Dinner"];
  const group=document.createElement("div");
  for(const name of meals){
   const sessions=e.sessions.filter(s=>s.name===name);
   if(sessions.length!==1)continue;
   const part=document.createElement("span");group.append(part);
   add(part,name,name+" guests",sessions[0].pax);
   const input=part.firstChild;input.type="number";input.min=0;input.max=100000;input.title=name;
   part.prepend(name==="Breakfast"?"BF":name[0]);
  }
  if(group.childElementCount)cells[3].replaceChildren(group);
 }
 keys.forEach((key,i)=>{if(rights.batchFields?.includes(key))add(cells[4+i],key,key,fields[i+1],select(key));});
 if(!controls.length)return say("This record has no editable fields.");
 const save=document.createElement("button"),cancel=document.createElement("button");
 save.type=cancel.type="button";save.textContent="Save";cancel.textContent="Cancel";cancel.onclick=draw;
 tr.dataset.inline="";actions.replaceChildren(save,cancel);
 controls[0]?.input.focus({preventScroll:true});
 save.onclick=async()=>{
  const changed=controls.filter(c=>c.input.value!==c.current);
  if(!changed.length)return draw();
  const assignments=changed.filter(c=>keys.includes(c.key));
  if(assignments.length&&changed.length!==assignments.length)return say("Save event details and staff or supplier assignments separately.");
  save.disabled=true;
  try{
   if(assignments.length){
    setBusy(true);
    const input={eventView:true,revision,eventIds:[e.id],allocations:Object.fromEntries(assignments.map(c=>[c.key,c.input.value])),overwrite:!!rights.batchOverwrite};
    const preview=await api("/api/planning/batch-assign",{...input,action:"preview"});
    if(preview.skippedFields)return say(preview.rows.filter(r=>r.reason).map(r=>r.label+" · "+r.reason).join(" / "));
    if(!window.confirm(preview.rows.map(r=>r.label+" · "+r.before+" → "+r.after).join("\n")))return;
    await done(await api("/api/planning/batch-assign",{...input,action:"apply",reviewKey:preview.reviewKey}));
   }else{
    const draft=structuredClone(e);
    for(const {key,input} of changed){
     if(key==="title"||key==="venueId")draft[key]=input.value.trim();
     else{
      if(input.value===""||!input.reportValidity())return say("Enter a whole guest count.");
      draft.sessions.find(s=>s.name===key).pax=Number(input.value);
     }
    }
    if(!tr.isConnected)return;
    if(draft.venueId!==e.venueId){
     const custom=draft.venueId==="__once__";
     const label=custom?venueName.value.trim().replace(/\s+/g," "):state.venues.find(v=>v.id===draft.venueId)?.name;
     if(!label)return say("Enter a venue name.");
     if(custom){
      if(state.venues.some(v=>(!v.temporary||v.registered||v.id===e.venueId)&&ctx.M.norm(v.name)===ctx.M.norm(label)))return say("This venue already exists. Choose it from the list.");
      if(registration){
       for(const field of registration.querySelectorAll("[required]"))if(!field.reportValidity())return;
       const choice=readNewVenueRegistration(registration);
       if(choice?.mode==="register")draft.customVenueProfile=choice.profile;
      }
      draft.customVenueName=label;
      draft.venueId=e.venueId;
     }
     if(!window.confirm("Change venue from "+(fields[0]||"Unassigned")+" to "+label+"?"+(draft.customVenueProfile?" Save this venue for future events.":custom?" This venue is for this event only.":"")+" Review halls, delivery details, staffing and POs after saving."))return;
    }
    if(changed.some(c=>c.key!=="title"))E.markChange(draft,true);
    Object.assign(e,draft);await store("Event updated.");
   }
  }catch(error){say(error.message);}finally{setBusy(false);save.disabled=false;}
 };
}

async function downloadEvents(records,format,period){
 const rows=[["Event ID","Event No","Event Reference","Event Date","Event Title","Venue","Hall","Breakfast","Lunch","Reception","Dinner","Co-Ordinator","Event Manager","Floor Agency","Bar Agency","Bar Lead","Drinks Supplier","CCLG Supplier","Linen Supplier","Ice Supplier","Furniture Supplier"]];
 for(const {e,fields} of records){
  const pax=["Breakfast","Lunch","Reception","Dinner"].map(name=>{
   const list=e.sessions.filter(s=>s.name===name);
   return list.length===1?list[0].pax:"";
  });
  rows.push([e.id,e.bookingCode||e.no,e.importRef,e.date,e.title,fields[0],e.hall,...pax,...fields.slice(1)].map(v=>v??""));
 }
 const quote=v=>'"'+String(v).replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"';
 const blob=format==="csv"?new Blob(["\ufeff",rows.map(r=>r.map(quote).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}):
  (await import("./department-staffing-ui.mjs")).sheetWorkbook([{name:"Events",rows}]);
 const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="Events-"+period+"."+format;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}

export function duplicateHints(box,row,matches,rows,M){
 const repeats=rows.filter(r=>r.row!==row.row&&((row.eventId&&r.eventId===row.eventId)||(row.ref&&M.norm(r.ref)===M.norm(row.ref))||(row.date&&r.date===row.date&&row.venueText&&M.norm(r.venueText)===M.norm(row.venueText))));
 box.classList.toggle("possible-match",!!(matches.length||repeats.length||row.eventId));
 let tag=box.querySelector("[data-match]");
 if(!tag){tag=document.createElement("strong");tag.dataset.match="";(box.querySelector("[data-row-label]")||box.firstElementChild).append(tag);}
 tag.textContent=[matches.length?"Possible duplicate · review before merging":row.eventId?"Unknown Event ID · check this row":"",repeats.length?"Similar upload rows "+repeats.map(r=>r.row).join(", "):""].filter(Boolean).join(" · ");
 const target=box.querySelector("[name=target]");
 if(matches.length===1&&row.action==="merge"&&!target.value)target.value=matches[0].e.id;
}

export async function reviewBookings(state,requested,proposed,E,form,html,rights){
 const active=requested.filter(r=>r.action!=="skip"),seen=new Set(),changes=[];
 if(!active.length)throw Error("Choose Add or Merge first.");
 const name=(list,id)=>list.find(x=>x.id===id)?.name||id;
 for(const r of active){
  if(r.action==="add"){
   if(!rights.add)throw Error("Adding events is unavailable for this account.");
   changes.push("Add · "+r.date+" · "+r.venueText+" · "+r.title);continue;
  }
  if(seen.has(r.target))throw Error("Two rows update the same event. Choose just one.");
  seen.add(r.target);
  const a=state.events.find(e=>e.id===r.target),b=proposed.state.events.find(e=>e.id===r.target);
  if(!a||!b||a.approvedDrinksPackages)throw Error("Review this event individually before merging.");
  const diff=[];
  const compare=(k,x,y)=>{if(String(x??"")!==String(y??""))diff.push(k+" · "+(x??"—")+" → "+(y??"—"));};
  for(const key of ["date","title","hall","importRef","drinkSupplier","dayName","dayPhone"])compare(key,a[key],b[key]);
  compare("Co-Ordinator",name(state.people,a.plannerId),name(state.people,b.plannerId));
  compare("Venue",E.venueFor(state,a)?.name,E.venueFor(proposed.state,b)?.name);
  for(const meal of Object.keys(r.counts)){
   const sessions=a.sessions.filter(s=>s.name===meal);
   if(sessions.length>1&&r.counts[meal]!=null)throw Error("Review duplicate "+meal+" sessions individually.");
   compare(meal,sessions[0]?.pax,b.sessions.find(s=>s.name===meal)?.pax);
  }
  compare("Dinner package",a.drinkPackages?.Dinner?.base,b.drinkPackages?.Dinner?.base);
  for(const k of ["CCG","Linen","Ice"])compare(k,a.bookings?.[k]?.supplier,b.bookings?.[k]?.supplier);
  if(a.po&&a.drinkSupplier!==b.drinkSupplier)throw Error("Review the saved Drinks PO before changing its supplier.");
  for(const [k,order] of [["CCG","cclg"],["Linen","linen"],["Ice","ice"]]){
   if(a.bookings?.[k]?.supplier!==b.bookings?.[k]?.supplier&&(a[order]?.finalised||a[order]?.deliveries?.length||["Sent","Confirmed"].includes(a.bookings?.[k]?.status)))throw Error("Review "+k+" order individually before changing supplier.");
  }
  if(diff.length)changes.push("Event "+a.no+" · "+a.date+" · "+diff.join(" / "));
  else r.action="skip";
 }
 if(!changes.length)throw Error("No changed fields found.");
 const dialog=document.createElement("dialog");dialog.className="booking-confirm";
 dialog.innerHTML='<h3>Review changes</h3><p>Confirm the following bookings before saving.</p>'+
  '<div class="booking-confirm-list">'+changes.map(x=>"<p>"+html(x)+"</p>").join("")+'</div>'+
  '<div class="actions"><button type="button" data-confirm-cancel>Back to editing</button><button type="button" class="primary" data-confirm-apply>Confirm and apply</button></div>';
 form.append(dialog);
 return await new Promise(resolve=>{
  dialog.addEventListener("close",()=>{const confirmed=dialog.returnValue==="apply";dialog.remove();resolve(confirmed);},{once:true});
  dialog.querySelector("[data-confirm-cancel]").onclick=()=>dialog.close("cancel");
  dialog.querySelector("[data-confirm-apply]").onclick=()=>dialog.close("apply");
  dialog.showModal();
 });
}

export function bindPurge(root,list,api,url,refresh,fail){
 let pending=false;
 for(const button of root.querySelectorAll("button[data-purge]")){
  const e=list.events.find(x=>x.id===button.dataset.purge);
  button.onclick=async()=>{
   if(pending||!e?.canRestore||!e.purgeAllowed)return;
   const contents=e.partial?e.selected.map(k=>binNames[k]||k).join(", "):"Entire event and linked recovery data";
   if(!window.confirm("Permanently delete the recovery copy for event "+e.no+" · "+e.date+"?\n\n"+contents+"\n\nThis cannot be undone. Active records and stored files will remain."))return;
   pending=true;
   const controls=[...root.querySelectorAll("button[data-purge],button[data-op='restore-event']")];
   controls.forEach(b=>b.disabled=true);
   try{
    await api(url+"/"+encodeURIComponent(e.id)+"/purge",{revision:list.revision,removedAt:e.removedAt,confirm:true});
    if(root.contains(button)){button.closest("tr")?.remove();if(root.closest("dialog")?.open)await refresh();}
   }catch(error){fail(error)}
   finally{pending=false;controls.forEach(b=>b.disabled=false)}
  };
 }
}


export function renderBookingImport(rows,ctx){
 const {$,html,field,fields,select,options,button,byId,lookup,M,E,cfg,eventLabel,dateText,range,say,isBusy,uid,api,store,rights,setState}=ctx;
 const state=ctx.state;
  const supplyFields=[["drinkSupplier","Drinks supplier","DRINKS"],["ccgSupplier","CCLG supplier","CCLG"],["iceSupplier","Ice supplier","ICE"],["linenSupplier","Linen supplier","LINEN"]];
  const node=$("import-preview");
  rows=[...rows].sort((a,b)=>(a.date||"9999").localeCompare(b.date||"9999")||a.row-b.row);
  if(!rows.length){node.textContent="The worksheet contains no event rows.";return;}
  if(rows.length>300){node.textContent="Select a smaller export (300 event rows maximum per review).";return;}
  const input=(name,value="",type="text",label=name)=>'<input name="'+html(name)+'" aria-label="'+html(label)+'" type="'+type+'" value="'+html(value??"")+'"'+(type==="number"?' min="0" max="100000" step="1"':"")+'>';
  const pick=(name,items,value,label=name)=>'<select name="'+html(name)+'" aria-label="'+html(label)+'">'+options(items,value)+'</select>';
  const cell=value=>"<td>"+value+"</td>";
  const venues=[["","Choose venue"],...lookup(state.venues.filter(v=>!v.archived&&(!v.temporary||v.registered))),["__new__","Add to venue master"],["__once__","One-time venue"]];
  const coordinators=[["use","Use as day contact"],["skip","Ignore / preserve saved"],["new","Add new staff to directory"]];
  const columns=[
   ["date","Date"],["source-venue","Venue from sheet"],["venue","Match venue"],["title","Event title"],
   ["source-planner","Sales from sheet"],["planner","Sales / planner"],["Breakfast","BF"],["Lunch","Lunch"],
   ["Reception","Reception"],["Dinner","Dinner"],["hall","Hall"],["coordinator","Coordinator"],
   ["coordinator-mode","Coordinator action"],["drinkPackage","Dinner drinks"],...supplyFields.map(([key,label])=>[key,label]),
   ["eventId","Event ID"],["target","Merge with"],["separate","Separate booking"],["action","Decision"]
  ];
  const rowHtml=(r,i)=>{
   const cells={
    date:input("date",r.date,"date","Event date row "+r.row),
    "source-venue":input("source-venue",r.venueText,"text","Venue from sheet"),
    venue:pick("venue",venues,r.venueId||(r.venueText?"__once__":""),"Match venue"),
    title:input("title",r.title,"text","Event title"),
    "source-planner":input("source-planner",r.plannerText,"text","Sales from sheet"),
    planner:pick("planner",[["","Unassigned"],...lookup(state.people),["__new__","Add new staff"]],r.plannerId,"Planner"),
    hall:input("hall",r.hall,"text","Hall"),coordinator:input("coordinator",r.coordinatorText,"text","Coordinator"),
    "coordinator-mode":pick("coordinator-mode",coordinators,r.coordinatorText?"use":"skip","Coordinator action"),
    drinkPackage:pick("drinkPackage",[["","Unchanged"],...M.importPackages],r.drinkPackage,"Dinner drinks package"),
    ...Object.fromEntries(supplyFields.map(([key,label,type])=>[key,pick(key,[["","Unchanged"],...M.contactsFor(state,type).map(x=>[x.name,x.name])],r[key],label)])),
    eventId:input("eventId",r.eventId,"text","Event ID"),
    target:'<select name="target" aria-label="Existing event to merge"></select>',
    separate:'<input type="checkbox" name="separate" aria-label="Confirm separate booking">',
    action:pick("action",[["skip","Skip"],["add","Add"],["merge","Merge"]],"skip","Decision")
   };
   for(const k of ["Breakfast","Lunch","Reception","Dinner"])cells[k]=input(k,r.counts[k],"number",k+" guests");
   return '<tr class="import-row" data-import-row="'+i+'">'+
    cell('<input type="checkbox" name="selected" aria-label="Select row '+r.row+'">')+
    cell('<span data-row-label>'+r.row+'</span><span data-match class="import-match"></span>')+
    columns.map(([key])=>cell(cells[key])).join("")+
    cell('<button type="button" data-edit-row>Review</button><div class="import-stored-details" hidden><div class="import-detail-fields">'+
     '<div class="import-merge-choices"></div><p class="import-candidates muted"></p>'+
     '<p class="notice warning">'+html(r.notices.filter(n=>!n.startsWith("No session guest counts")).join(" · "))+'</p></div></div>')+'</tr>';
  };
  node.innerHTML='<form id="import-form" class="booking-grid-form">'+
   '<p class="notice">Review '+rows.length+' rows in the grid. Guest counts may be left blank and added in a later merge. Nothing is saved until you confirm.</p>'+
   '<small>Planning is assigned automatically by event date.</small>'+
   '<div class="import-grid-tools">'+
   '<button type="button" id="import-select-all">Select visible</button><button type="button" id="import-select-none">Clear</button>'+
   '<button type="button" id="import-mark-new">Mark clear new rows</button><button type="button" id="import-mark-merge">Mark unique matches</button>'+
   '<select id="import-bulk-planner" aria-label="Batch planner">'+options([["","Choose planner"],...lookup(state.people)],"")+'</select><button type="button" id="import-assign-planner">Assign planner</button><button type="button" id="import-new-staff">Add selected as new staff</button>'+
   '<select id="import-bulk-venue" aria-label="Batch venue">'+options([["","Choose venue"],...lookup(state.venues.filter(v=>!v.archived&&!v.temporary))],"")+'</select><button type="button" id="import-assign-venue">Assign venue</button><button type="button" id="import-new-venues">Add selected as new venues</button>'+
   '<select id="import-bulk-action" aria-label="Batch decision">'+options([["","Choose action"],["add","Add"],["merge","Merge"],["skip","Skip"]],"")+'</select><button type="button" id="import-assign-action">Set decision</button>'+
   '<button type="button" id="import-batch-details">Batch edit details</button>'+
   '<select id="import-filter" aria-label="Filter rows">'+options([["all","All rows"],["issues","Needs review"],["matches","Possible matches"]],"all")+'</select>'+
   '<span id="import-selection-count" role="status"></span></div>'+
   '<div class="import-grid-scroll" tabindex="0" aria-label="Editable booking spreadsheet"><table class="import-grid"><thead><tr>'+
   ["Select","Row / status",...columns.map(([,label])=>label),"Review"].map(x=>"<th scope='col'>"+html(x)+"</th>").join("")+
   '</tr><tr class="import-filter-row"><th></th><th></th>'+
   columns.map(([key,label])=>'<th><input type="search" data-column-filter="'+html(key)+'" aria-label="Filter '+html(label)+'" placeholder="Filter"></th>').join("")+
   '<th></th>'+
   '</tr></thead><tbody>'+rows.map(rowHtml).join("")+'</tbody></table></div>'+
   '<section id="import-detail-panel" class="import-edit-panel" hidden><h3></h3><p class="import-panel-help"></p><div class="import-panel-fields"></div><div class="actions"><button type="button" data-panel-apply>Apply edits</button><button type="button" data-panel-cancel>Cancel</button></div></section>'+
   '<p id="import-error" class="notice warning" role="alert" hidden></p><div class="actions import-footer"><button type="submit" class="primary">Review approved rows</button>'+button("Cancel","close")+'</div></form>';
  const get=(box,k)=>box.querySelector(`[name="${k}"]`)?.value.trim()||"";
  const record=(box)=>{const r=rows[Number(box.dataset.importRow)];return {...r,eventId:get(box,"eventId"),venueText:get(box,"source-venue"),venueId:get(box,"venue"),date:get(box,"date"),
    hall:get(box,"hall"),plannerId:get(box,"planner"),plannerText:get(box,"source-planner"),
    coordinatorText:get(box,"coordinator-mode")==="skip"?"":get(box,"coordinator"),
    coordinatorMode:get(box,"coordinator-mode"),title:get(box,"title"),drinkPackage:get(box,"drinkPackage"),
    ...Object.fromEntries(supplyFields.map(([key])=>[key,get(box,key)])),counts:Object.fromEntries(Object.keys(r.counts).map(k=>[k,M.pax(get(box,k))])),
    action:get(box,"action"),target:get(box,"target"),separate:box.querySelector('[name="separate"]').checked,
    incompleteConfirmed:true,
    mergeChoices:Object.fromEntries([...box.querySelectorAll("[data-merge-field]")].map(x=>[x.dataset.mergeField,x.value]))};};
  const mergeReview=box=>{
    const row=record(box),area=box.querySelector(".import-merge-choices");
    const target=byId(state.events,row.target);
    if(row.action!=="merge"||!target){area.innerHTML="";return;}
    const previous=row.mergeChoices,differences=M.mergeFields(state,row,target);
    area.innerHTML=differences.length?'<p class="notice warning">Differences found. Choose which value to keep for each field.</p>'+
      differences.map(d=>'<label>'+html(d.label)+' · Saved: '+html(d.saved)+' / Sheet: '+html(d.incoming)+
       '<select data-merge-field="'+html(d.key)+'">'+options([["keep","Keep saved"],["import","Use sheet value"]],previous[d.key]||"import")+'</select></label>').join("") :
       '<p class="muted">No conflicting populated fields. Blank sheet fields preserve saved values.</p>';
  };
  const reflect=box=>{
    const row=record(box),matches=M.duplicateCandidates(state,row);
    box.querySelector("select[name=target]").innerHTML=options([["","Choose existing event"],...matches.map(x=>[x.e.id,eventLabel(x.e)+" · "+dateText(x.e.date)+" · "+x.reason])],row.target);
    cfg.picker?.(box.querySelector("[name=target]"),matches.map(x=>x.e));
    duplicateHints(box,row,matches,rows,M);
    const tag=box.querySelector("[data-match]"),hint=tag.textContent;
    const issue=!row.date||!row.venueId||Object.values(row.counts).some(Number.isNaN);
    box.dataset.issue=String(issue||!!hint);box.dataset.matches=String(!!matches.length||!!hint);
    tag.title=hint;tag.textContent=hint?"Review match":issue?"Needs review":"Ready";
    tag.className="import-match "+(issue||hint?"needs-review":"ready");
    box.querySelector(".import-candidates").textContent=matches.length?"Possible matches: "+matches.map(x=>eventLabel(x.e)+" ("+x.reason+")").join(" / "):"No match found with the current values.";
    mergeReview(box);
  };
  const boxes=[...node.querySelectorAll(".import-row")];
  const selected=()=>boxes.filter(b=>b.querySelector('[name="selected"]').checked);
  const updateTools=()=>{
   const mode=$("import-filter").value;
   const filters=[...node.querySelectorAll("[data-column-filter]")].map(x=>[x.dataset.columnFilter,x.value.trim().toLowerCase()]).filter(([,v])=>v);
   for(const box of boxes){
    const status=mode==="issues"?box.dataset.issue!=="true":mode==="matches"?box.dataset.matches!=="true":false;
    const filtered=filters.some(([key,q])=>{
     const control=box.querySelector('[name="'+key+'"]');
     const value=control?.type==="checkbox"?(control.checked?"yes":"no"):(control?.value||"");
     const label=control?.tagName==="SELECT"?control.selectedOptions[0]?.text||"":"";
     return !(value+" "+label).toLowerCase().includes(q);
    });
    box.hidden=status||filtered;
   }
   $("import-selection-count").textContent=selected().length+" selected · "+boxes.filter(b=>!b.hidden).length+" shown";
  };
  $("import-select-all").onclick=()=>{for(const b of boxes)if(!b.hidden)b.querySelector('[name="selected"]').checked=true;updateTools();};
  $("import-select-none").onclick=()=>{for(const b of boxes)b.querySelector('[name="selected"]').checked=false;updateTools();};
  $("import-filter").onchange=updateTools;
  node.querySelectorAll("[data-column-filter]").forEach(input=>input.addEventListener("input",updateTools));
  $("import-form").addEventListener("keydown",event=>{if(event.key==="Enter"&&event.target.matches("[data-column-filter]"))event.preventDefault();});
  const assign=(field,value)=>{if(!value)return;for(const box of selected()){
   const control=box.querySelector('[name="'+field+'"]');control.value=value;reflect(box);
  }updateTools();};
  $("import-assign-planner").onclick=()=>assign("planner",$("import-bulk-planner").value);
  $("import-assign-venue").onclick=()=>assign("venue",$("import-bulk-venue").value);
  $("import-assign-action").onclick=()=>assign("action",$("import-bulk-action").value);
  $("import-new-venues").onclick=()=>{for(const box of selected())if(box.querySelector('[name="source-venue"]').value.trim()){
   box.querySelector('[name="venue"]').value="__new__";reflect(box);
  }updateTools();};
  $("import-new-staff").onclick=()=>{for(const box of selected())if(box.querySelector('[name="source-planner"]').value.trim()){
   box.querySelector('[name="planner"]').value="__new__";reflect(box);
  }updateTools();};
  node.querySelector(".import-grid-tools").addEventListener("change",updateTools);
  $("import-mark-merge").addEventListener("click",()=>{
    let marked=0;
    for(const box of boxes){
      const row=record(box),matches=M.duplicateCandidates(state,row);
      if(row.action!=="skip"||matches.length!==1)continue;
      const e=matches[0].e;
      const exactId=!!row.eventId&&row.eventId===e.id;
      const exactRef=!!row.ref&&M.norm(row.ref)===M.norm(e.importRef);
      const exactSlot=!!row.date&&row.date===e.date&&!!row.venueId&&row.venueId===e.venueId;
      if(!exactId&&!exactRef&&!exactSlot)continue;
      box.querySelector('[name="action"]').value="merge";
      box.querySelector('[name="target"]').value=e.id;reflect(box);marked++;
    }
    updateTools();say(marked+" unique matches marked for Merge. Review differences before confirming.");
  });
  $("import-mark-new").addEventListener("click",()=>{
    let marked=0;
    for(const box of boxes){
      const row=record(box);
      if(row.action!=="skip"||!row.date||!row.venueId||(row.venueId.startsWith("__")&&!row.venueText)||
        M.duplicateCandidates(state,row).length)continue;
      box.querySelector('[name="action"]').value="add";reflect(box);marked++;
    }
    updateTools();say(marked+" clear new rows marked for Add. Review them before applying.");
  });
  boxes.forEach(box=>{
   const row=record(box),matches=M.duplicateCandidates(state,row);
   const exact=matches.filter(({e})=>
    (row.eventId&&row.eventId===e.id)||
    (row.ref&&M.norm(row.ref)===M.norm(e.importRef))||
    (row.date===e.date&&row.venueId&&row.venueId===e.venueId));
   if(row.date&&row.venueId&&matches.length===1&&exact.length===1&&!exact[0].e.approvedDrinksPackages){
    reflect(box);
    box.querySelector('[name="action"]').value="merge";
    box.querySelector('[name="target"]').value=exact[0].e.id;
   }else if(row.date&&row.venueId&&!matches.length&&!row.eventId){
    box.querySelector('[name="action"]').value="add";
   }
   reflect(box);box.addEventListener("change",ev=>{
    if(ev.target.name==="target")mergeReview(box);
    else if(!ev.target.hasAttribute("data-merge-field")){
      if(ev.target.name==="source-venue"){
        const match=M.suggest(state.venues.filter(v=>!v.archived&&!v.temporary),ev.target.value).exact;
        box.querySelector('[name="venue"]').value=match?.id||(ev.target.value.trim()?"__once__":"");
      }
      if(ev.target.name==="source-planner"){
        const match=M.suggest(state.people,ev.target.value).exact;
        box.querySelector('[name="planner"]').value=match?.id||"";
      }
      reflect(box);updateTools();
    }
  });});
  updateTools();
  // Detail controls live off-grid while editing, keeping every spreadsheet row compact.
  const panel=$("import-detail-panel"),panelFields=panel.querySelector(".import-panel-fields");
  let editing=null;
  const closePanel=()=>{editing=null;panel.hidden=true;panelFields.replaceChildren();};
  const controls=root=>[...root.querySelectorAll("input,select,textarea")];
  const transfer=(from,to)=>{
   if(from.type==="checkbox")to.checked=from.checked;
   else if(from.tagName==="SELECT"){
    if(![...to.options].some(o=>o.value===from.value))to.add(new Option(from.selectedOptions[0]?.text||from.value,from.value));
    to.value=from.value;
   }else to.value=from.value;
  };
  const openRow=box=>{
   closePanel();editing={box};
   panel.querySelector("h3").textContent="Row "+box.querySelector("[data-row-label]").textContent+" · Review";
   panel.querySelector(".import-panel-help").textContent="Review matching details and field differences, then apply changes to the grid.";
   const source=box.querySelector(".import-detail-fields"),copy=source.cloneNode(true);
   controls(source).forEach((c,i)=>transfer(c,controls(copy)[i]));
   panelFields.append(copy);panel.hidden=false;panel.scrollIntoView({block:"nearest"});
  };
  for(const box of boxes)box.querySelector("[data-edit-row]").onclick=()=>openRow(box);
  const batchFields=[
   ["hall","Hall"],["coordinator","Coordinator / day contact"],
   ["coordinator-mode","Coordinator action", [["use","Use as day contact"],["skip","Ignore / preserve saved"],["new","Add new staff to directory"]]],
   ["drinkPackage","Dinner drinks package",[["","Unchanged"],...M.importPackages]],
   ...supplyFields.map(([key,label,type])=>[key,label,[["","Unchanged"],...M.contactsFor(state,type).map(x=>[x.name,x.name])]])
  ];
  $("import-batch-details").onclick=()=>{
   const targets=selected();if(!targets.length){say("Select rows for batch editing first.");return;}
   closePanel();editing={targets};
   panel.querySelector("h3").textContent="Batch edit · "+targets.length+" selected rows";
   panel.querySelector(".import-panel-help").textContent="Check each field to apply it to the selected rows. Unchecked fields stay unchanged.";
   panelFields.innerHTML='<div class="import-batch-fields">'+batchFields.map(([key,label,choices])=>
    '<div class="import-batch-field"><label><input type="checkbox" data-batch-field="'+html(key)+'"> '+html(label)+'</label>'+
    (choices?pick(key,choices,choices[0][0],label):input(key,"","text",label))+'</div>').join("")+'</div>';
   panel.hidden=false;panel.scrollIntoView({block:"nearest"});
  };
  panel.querySelector("[data-panel-cancel]").onclick=closePanel;
  panel.querySelector("[data-panel-apply]").onclick=()=>{
   if(!editing)return;
   if(editing.box){
    const box=editing.box,source=box.querySelector(".import-detail-fields");
    const originals=controls(source),copies=controls(panelFields);
    copies.forEach(c=>{
     if(!c.name)return;
     const dest=originals.find(o=>o.name===c.name);if(dest)transfer(c,dest);
    });
    reflect(box);
    for(const c of copies.filter(c=>c.dataset.mergeField)){
     const dest=[...box.querySelectorAll("[data-merge-field]")].find(o=>o.dataset.mergeField===c.dataset.mergeField);
     if(dest)transfer(c,dest);
    }
   }else{
    const enabled=[...panelFields.querySelectorAll("[data-batch-field]:checked")].map(c=>c.dataset.batchField);
    if(!enabled.length){say("Check at least one field to apply.");return;}
    for(const box of editing.targets){
     for(const key of enabled){
      const src=panelFields.querySelector('[name="'+key+'"]'),dest=box.querySelector('[name="'+key+'"]');
      if(src&&dest)transfer(src,dest);
     }
     reflect(box);
    }
   }
   closePanel();updateTools();
  };
  const resolveNewStaff=async(requested,work,persist)=>{
    let counter=0,doc;
    const ensure=async(name,role)=>{
      name=String(name||"").trim();
      if(!name)throw Error("Enter the new staff member’s name.");
      const matches=work.people.filter(p=>M.norm(p.name)===M.norm(name));
      if(matches.length>1)throw Error("Multiple staff members named "+name+". Match an existing record instead.");
      if(matches.length)return matches[0];
      let person={id:"preview-staff-"+(++counter),name,phone:""};
      if(persist){
        const path="/api/admin/studio/master/contacts";
        doc=await api(path);
        const ni=doc.headers.indexOf("name"),ii=doc.headers.indexOf("id"),pi=doc.headers.indexOf("phone");
        let found=doc.rows.filter(r=>M.norm(r[ni])===M.norm(name));
        if(!found.length){
          await api(path,{operation:"add",expectedRevision:doc.revision,values:{name,team_role:role,team_status:"Active"}});
          doc=await api(path);found=doc.rows.filter(r=>M.norm(r[ni])===M.norm(name));
        }
        if(found.length!==1)throw Error("Could not verify the new staff directory entry for "+name+".");
        person={id:String(found[0][ii]),name:String(found[0][ni]),phone:String(found[0][pi]||"")};
      }
      work.people.push(person);return person;
    };
    const result=[];
    for(const original of requested){
      const row={...original};
      if(row.action!=="skip"){
        const target=row.action==="merge"?byId(work.events,row.target):null;
        const keep=target?M.mergeFields(work,row,target).filter(f=>row.mergeChoices?.[f.key]!=="import").map(f=>f.key):[];
        if(row.plannerId==="__new__"){
          if(keep.includes("plannerId"))row.plannerId="";
          else row.plannerId=(await ensure(row.plannerText,"Planner")).id;
        }
        if(row.coordinatorMode==="new"&&!keep.includes("coordinatorText"))
          row.coordinatorText=(await ensure(row.coordinatorText,"")).name;
      }
      result.push(row);
    }
    return result;
  };
  $("import-form").addEventListener("submit",async ev=>{
    ev.preventDefault();
    if(isBusy())return;
    try{
      if(editing)throw Error("Apply or cancel the open detail edits before reviewing.");
      const requested=boxes.map(record);
      if(requested.some(x=>x.action!=="skip"&&(!x.date||!x.venueId)))throw Error("Enter a date and venue for each approved row.");
      const submit=ev.currentTarget.querySelector('button[type="submit"]');
      if(submit.disabled)return;
      submit.disabled=true;
      try{
      const previewState=E.clone(state),previewRows=await resolveNewStaff(requested,previewState,false);
      const proposed=M.applyImport(previewState,previewRows,"auto",uid);
      if(!await reviewBookings(state,requested,proposed,E,$("import-form"),html,rights))return;
      const resolvedRows=await resolveNewStaff(requested,state,true);
      requested.splice(0,requested.length,...resolvedRows);
      if(requested.some(row=>row.action!=="skip"&&row.venueId==="__new__")){
       const path="/api/admin/studio/master/venue";
       let doc=await api(path);
       for(const row of requested.filter(r=>r.action!=="skip"&&r.venueId==="__new__")){
        const match=()=>doc.rows.find(v=>M.norm(v[doc.headers.indexOf("name")])===M.norm(row.venueText));
        if(!match()){await api(path,{operation:"add",expectedRevision:doc.revision,values:{name:row.venueText,hall_name:row.hall||""}});doc=await api(path);}
        const record=match();if(!record)throw Error("Could not verify the saved venue.");
        row.venueId=String(record[doc.headers.indexOf("id")]);
        if(!byId(state.venues,row.venueId))state.venues.push({id:row.venueId,name:row.venueText,halls:row.hall?[row.hall]:[],hire:"",facilities:{}});
       }
      }
      const r=M.applyImport(state,requested,"auto",uid);
      if(!r.changed)throw Error("No rows approved. Choose Add or Merge for the rows you want to apply.");
      r.state.plans.sort((a,b)=>a.start.localeCompare(b.start));setState(r.state);await store(`Import applied · ${r.created} added, ${r.merged} merged.`);
      }finally{submit.disabled=false;}
    }catch(err){const n=$("import-error");n.textContent=err.message;n.hidden=false;}
  });
}

export async function downloadPlanningEvents(events,{state,E,roleAgency},format,period){
 const name=(list,id)=>list?.find(x=>x.id===id)?.name||"";
 const records=events.map(e=>{
  const s=e.staffing||{},b=e.bookings||{};
  return {e,fields:[E.venueFor(state,e)?.name,name(state.people,e.plannerId),name(state.managers,s.managerId),
   ...["Floor waiter","Bar staff"].map(role=>name(state.teams,roleAgency(s,role))),name(state.staffRecords,E.staffAssignment(s,"Bar staff")),
   e.drinkSupplier,b.CCG?.supplier,b.Linen?.supplierOverridden?b.Linen.supplier:b.CCG?.supplier||b.Linen?.supplier,b.Ice?.supplier,b.Furniture?.supplier]};
 });
 return downloadEvents(records,format,period);
}
