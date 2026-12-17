// Dedicated venue editor. Category defaults and item overrides remain separate.
const STATES=[["Unknown","—"],["Provided","Y"],["Not provided","N"],["Limited","LTD"]];
const symbol=Object.fromEntries(STATES);
const norm=value=>String(value??"").trim().toLowerCase();
export function venueExceptionItems(field,items=[]){
 const name=norm(field);
 return items.filter(item=>{
  const cat=norm(item.category),id=item.id;
  if(name==="cclg")return cat!=="ice";
  if(name==="glassware")return cat==="glass ware"||cat==="glassware";
  if(name==="ramekins")return id==="C100b";
  if(name==="bowls")return ["C100b","C100c","C100a","WHITE","COLOUR"].includes(id);
  if(name==="jugs")return ["SG10","SG22"].includes(id);
  if(name==="trays")return id==="SG11";
  if(name==="thali")return id==="THALI";
  if(name==="katori")return id==="KATORI";
  if(name==="hot water")return ["SG20","SG21"].includes(id);
  if(name==="chairs")return id==="FR14";
  if(name==="tables")return ["FR12","FR13"].includes(id);
  return cat===name;
 });
}
export function venueCellState(profile,field,items){
 return venueExceptionItems(field,items).some(i=>Object.hasOwn(profile.itemExceptions||{},i.id))?"Ex":profile.facilities?.[field]?.status||"Unknown";
}
export async function mountVenueProfiles({root,call,active}){
 const endpoint="/api/planning/venue-profiles";
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};
 const button=(label,fn,title=label)=>{const b=el("button",label);b.type="button";b.className="secondary";b.title=title;b.setAttribute("aria-label",title);b.onclick=fn;return b;};
 const input=(type,value)=>{const n=el("input");n.type=type;n.value=value??"";return n;};
 const select=(choices,value)=>{const s=el("select");for(const v of choices){const [key,label]=Array.isArray(v)?v:[v,v||"—"];const o=el("option",label);o.value=key;s.append(o);}s.value=value??"";return s;};
 const style=el("style",`
 #venue-profiles-workspace .venue-inline-grid{width:100%;max-width:100%;min-width:0;container-type:inline-size;max-height:70vh;overflow:auto}
 #venue-profiles-workspace .venue-inline-table{table-layout:fixed;width:100%;min-width:0!important;border-collapse:collapse;font-size:11px;line-height:1.3}
 #venue-profiles-workspace .venue-inline-table th,#venue-profiles-workspace .venue-inline-table td{padding:3px 2px!important;min-width:0!important;overflow-wrap:anywhere;vertical-align:middle;text-align:center}
 #venue-profiles-workspace .venue-inline-table th{white-space:normal!important;position:sticky;top:0;z-index:1;background:var(--ui-surface,#fff)}
 #venue-profiles-workspace .venue-inline-table td:first-child,#venue-profiles-workspace .venue-inline-table th:first-child{text-align:left}
 #venue-profiles-workspace .venue-inline-table input,#venue-profiles-workspace .venue-inline-table select,#venue-profiles-workspace .venue-inline-table textarea{box-sizing:border-box;width:100%!important;min-width:0!important;max-width:100%;padding:3px 1px!important;font-size:11px!important;margin:0!important;min-height:25px!important;height:auto}
 #venue-profiles-workspace .venue-inline-table select.venue-cell-select{appearance:none;text-align:center;font-weight:700;cursor:pointer;border:1px solid var(--ui-border,#aaa);border-radius:3px}
 #venue-profiles-workspace .venue-inline-table td[data-state="Provided"],#venue-profiles-workspace .venue-inline-table select[data-state="Provided"]{color:#18743a}
 #venue-profiles-workspace .venue-inline-table td[data-state="Not provided"],#venue-profiles-workspace .venue-inline-table select[data-state="Not provided"]{color:#ad3030}
 #venue-profiles-workspace .venue-inline-table td[data-state="Limited"],#venue-profiles-workspace .venue-inline-table select[data-state="Limited"]{color:#936000}
 #venue-profiles-workspace .venue-inline-table td[data-state="Ex"],#venue-profiles-workspace .venue-inline-table select[data-state="Ex"]{color:#68459a}
 #venue-profiles-workspace .venue-inline-table button{padding:2px 4px!important;min-width:0!important;min-height:24px!important;font-size:12px!important;max-width:100%}
 #venue-profiles-workspace .venue-inline-table .venue-row-actions{display:flex;flex-wrap:wrap;gap:2px;justify-content:center}
 #venue-profiles-workspace .venue-inline-table .venue-ex-view{color:inherit;font-weight:700;background:transparent;border:0}
 #venue-profiles-workspace .venue-inline-table tr[data-editing]{outline:1px solid var(--ui-border,#a98c55)}
 .venue-ex-dialog{width:min(640px,calc(100vw - 30px));max-height:85vh;overflow:auto;padding:16px;border:1px solid #999;border-radius:8px;background:var(--ui-surface,#fff);color:var(--ui-text,#222)}
 .venue-ex-dialog::backdrop{background:rgba(0,0,0,.4)}
 .venue-ex-dialog table{width:100%;border-collapse:collapse;font-size:12px}
 .venue-ex-dialog td,.venue-ex-dialog th{padding:4px;text-align:left}
 .venue-ex-dialog select{min-width:100px}
 .venue-ex-dialog .venue-ex-actions{display:flex;gap:6px;justify-content:flex-end;margin-top:10px}
 @container (max-width:900px){
 #venue-profiles-workspace .venue-inline-grid{max-height:none;overflow:visible}
 #venue-profiles-workspace .venue-inline-table colgroup,#venue-profiles-workspace .venue-inline-table thead{display:none}
 #venue-profiles-workspace .venue-inline-table,#venue-profiles-workspace .venue-inline-table tbody{display:block}
 #venue-profiles-workspace .venue-inline-table tr{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:3px;margin-bottom:8px;border:1px solid var(--ui-border,#aaa);padding:4px}
 #venue-profiles-workspace .venue-inline-table td{display:flex;flex-direction:column;gap:2px;text-align:left}
 #venue-profiles-workspace .venue-inline-table td::before{content:attr(data-label);font-size:10px;font-weight:600}
 #venue-profiles-workspace .venue-inline-table td:first-child{grid-column:span 2}
 }
 @container (max-width:520px){#venue-profiles-workspace .venue-inline-table tr{grid-template-columns:repeat(2,minmax(0,1fr))}}
 `);
 let data,busy=false,draft=null;
 const bar=el("div"),grid=el("div"),notice=el("p"),search=input("search",""),hireFilter=select([["","All hire types"]],""),tierFilter=select([["","All staffing tiers"],"Regular","Premium"],""),archiveFilter=select([["active","Active venues"],["archived","Archived venues"],["all","All venues"]],"active");
 bar.className="ops-work-actions";grid.className="venue-inline-grid";notice.setAttribute("role","status");
 search.placeholder="Search venue or hall";search.setAttribute("aria-label","Search venues");hireFilter.setAttribute("aria-label","Hire type");tierFilter.setAttribute("aria-label","Staffing tier");archiveFilter.setAttribute("aria-label","Venue status");
 const add=button("+ Add venue",()=>start(null)),refresh=button("Refresh",()=>{if(!draft||window.confirm("Discard unsaved venue edits?"))void load();});
 bar.append(el("h2","Venue"),search,hireFilter,tierFilter,archiveFilter,add,refresh);root.replaceChildren(style,bar,notice,grid);
 const legend="Y = available · N = not available · LTD = limited · Ex = item exceptions · — = not recorded. Existing approved documents are protected.";
 async function load(){
  if(busy||!active())return;busy=true;notice.textContent="Loading venue profiles…";
  try{data=await call(endpoint);if(!active())return;draft=null;const filter=hireFilter.value;hireFilter.replaceChildren(...[["","All hire types"],...data.hireTypes.filter(Boolean).map(v=>[v,v])].map(([k,v])=>{const o=el("option",v);o.value=k;return o;}));hireFilter.value=filter;notice.textContent=legend;render();}
  catch(e){if(active())notice.textContent=e.message;}finally{busy=false;if(active())render();}
 }
 function start(v){
  if(busy||!data||!active()||v&&!data.canEdit||!v&&!data.canAdd)return;
  if(draft&&!window.confirm("Discard unsaved venue edits?"))return;
  draft={id:v?.id||"",name:v?.name||"",hire:v?.hire||"",band:v?.band||"",halls:(v?.halls||[]).join(", "),hallProfiles:structuredClone(v?.hallProfiles||[]),facilities:structuredClone(v?.facilities||{}),itemExceptions:structuredClone(v?.itemExceptions||{})};
  notice.textContent="Edit the highlighted row. Save & Sync applies all changes together.";render();
  grid.querySelector("tr[data-editing] input")?.focus();
 }
 function setDefault(v,field,status){v.facilities[field]={...(v.facilities[field]||{}),status};}
 function exceptionPopup(v,field,editable){
  const items=venueExceptionItems(field,data.items||[]);if(!items.length)return;
  const dialog=el("dialog"),title=el("h3",v.name+" · "+field+" exceptions"),desc=el("p","Item-specific Y / N / LTD overrides. No quantities are assumed for limited availability.");
  dialog.className="venue-ex-dialog";dialog.setAttribute("aria-label",field+" exceptions");
  const staged={...(v.itemExceptions||{})},base=select(STATES,v.facilities?.[field]?.status||"Unknown"),baseLabel=el("label","Category default ");
  base.disabled=!editable;base.setAttribute("aria-label",field+" category default");baseLabel.append(base);
  const find=input("search","");find.placeholder="Search items";find.setAttribute("aria-label","Search exception items");
  const table=el("table"),head=table.createTHead().insertRow(),body=table.createTBody();["Item","Availability"].forEach(label=>head.append(el("th",label)));
  const draw=()=>{body.replaceChildren();const q=norm(find.value);for(const item of items.filter(i=>norm(i.category+" "+i.name).includes(q)).sort((a,b)=>Number(Object.hasOwn(staged,b.id))-Number(Object.hasOwn(staged,a.id))||a.name.localeCompare(b.name))){
   const row=body.insertRow();row.insertCell().textContent=item.category+" · "+item.name;
   const status=select([["","Use default"],...STATES.filter(([k])=>k!=="Unknown")],staged[item.id]||"");status.disabled=!editable;status.setAttribute("aria-label",item.name+" availability");status.onchange=()=>{if(status.value)staged[item.id]=status.value;else delete staged[item.id];};row.insertCell().append(status);
  }};find.oninput=draw;draw();
  const actions=el("div");actions.className="venue-ex-actions";
  if(editable)actions.append(button("Apply",()=>{v.itemExceptions=staged;setDefault(v,field,base.value);dialog.close();render();}));
  actions.append(button(editable?"Cancel":"Close",()=>{dialog.close();render();}));
  dialog.append(title,desc,baseLabel,find,table,actions);root.append(dialog);dialog.addEventListener("close",()=>{dialog.remove();if(active())render();},{once:true});dialog.showModal();
 }
 async function save(){
  if(busy||!active()||!draft)return;
  const v=draft;if(!v.name.trim()){notice.textContent="Enter a venue name.";return;}
  const facilities={};for(const f of data.fields)facilities[f]={status:v.facilities[f]?.status||"Unknown",amount:v.facilities[f]?.amount??""};
  if(!v.id&&data.requireCompleteAdd&&(!v.hire||!v.band||!v.halls.trim()||Object.values(facilities).some(f=>f.status==="Unknown"))){notice.textContent="Complete hire type, staffing tier, halls and every availability field before registering a shared venue.";return;}
  busy=true;render();
  try{data=await call(endpoint,"POST",{action:v.id?"edit":"add",venueId:v.id,name:v.name.trim(),revision:data.revision,profile:{hire:v.hire,band:v.band,halls:v.halls.split(",").map(x=>x.trim()).filter(Boolean),facilities,hallProfiles:v.hallProfiles,itemExceptions:v.itemExceptions}});if(!active())return;draft=null;notice.textContent="Venue profile saved & synced. "+legend;}
  catch(e){if(active())notice.textContent=e.message;}finally{busy=false;if(active())render();}
 }
 async function archiveVenue(venue){
  if(busy||draft||!active()||!data?.canArchive)return;
  const archive=!venue.archived;
  if(!window.confirm(archive?"Archive "+venue.name+"? Historical documents and event links will be retained. Current or future events prevent archiving.":"Restore "+venue.name+" for new event bookings?"))return;
  busy=true;render();
  try{
   await call("/api/planning/venue-archive","POST",{venueId:venue.id,archive,revision:data.revision});
   if(!active())return;
   data=await call(endpoint);
   if(!active())return;
   notice.textContent=archive?"Venue archived. Historical records retained.":"Venue restored.";
   if(typeof BroadcastChannel==="function"){const channel=new BroadcastChannel("ragasaan-workspace-updates");channel.postMessage("planning-updated");channel.close();}
  }catch(e){if(active())notice.textContent=e.message==="VENUE_HAS_CURRENT_OR_FUTURE_EVENTS"?"This venue has current or future events. Reassign them before archiving.":e.message;}
  finally{busy=false;if(active())render();}
 }
 function render(){
  if(!data||!active())return;
  add.hidden=!data.canAdd;add.disabled=busy;refresh.disabled=busy;
  const table=el("table");table.className="venue-inline-table";
  const cols=el("colgroup"),fields=(draft&&!draft.id?data.fields:data.displayFields||data.fields)||[],fixed=[19,10,6,11],remaining=100-fixed.reduce((a,b)=>a+b,0)-9;
  for(const width of [...fixed,...fields.map(()=>remaining/Math.max(1,fields.length)),9]){const col=el("col");col.style.width=width+"%";cols.append(col);}table.append(cols);
  const head=table.createTHead().insertRow(),body=table.createTBody(),columns=["Venue","Hire type","Staff tier","Halls",...fields,"Actions"];
  columns.forEach(label=>{const th=el("th",label);th.title=label;head.append(th);});
  const q=norm(search.value);
  const visible=data.venues.filter(v=>v.id===draft?.id||(archiveFilter.value==="all"||v.archived===(archiveFilter.value==="archived")||!v.archived&&archiveFilter.value==="active")&&(!hireFilter.value||v.hire===hireFilter.value)&&(!tierFilter.value||v.band===tierFilter.value)&&norm([v.name,...(v.halls||[])].join(" ")).includes(q)).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
  if(draft&&!draft.id)visible.unshift({id:""});
  for(const v of visible){
   const editing=draft&&draft.id===v.id,p=editing?draft:v,tr=body.insertRow();if(editing)tr.dataset.editing="";
   const cell=(label)=>{const td=tr.insertCell();td.dataset.label=label;return td;};
   const valueCell=(label,key,control)=>{const td=cell(label);if(editing){control.disabled=busy;control.setAttribute("aria-label",label);control.oninput=()=>{p[key]=control.value;};td.append(control);}else td.textContent=key==="halls"?(p.halls||[]).join(", ")||"—":p[key]||"—";return td;};
   const name=input("text",p.name);name.maxLength=150;const nameCell=valueCell("Venue","name",name);
   if(!editing&&p.archived)nameCell.append(el("small"," · Archived"));
   if(v.venueIdentityConflict){nameCell.append(el("small"," · Shared ID — review"));nameCell.title="Venue identity requires reconciliation before staffing assignment.";}
   valueCell("Hire type","hire",select(data.hireTypes,p.hire));
   valueCell("Staff tier","band",select(["","Regular","Premium"],p.band));
   const halls=el("textarea");halls.value=editing?p.halls:(p.halls||[]).join(", ");halls.rows=1;halls.title="Halls, separated by commas";valueCell("Halls","halls",halls);
   for(const field of fields){
    const td=cell(field),items=venueExceptionItems(field,data.items||[]),state=venueCellState(p,field,data.items||[]);
    td.dataset.state=state;td.title=field+": "+(state==="Ex"?"Item exceptions":state);
    if(editing){
     const status=select([...STATES,...(items.length?[["Ex","Ex"]]:[])],state);status.className="venue-cell-select";status.dataset.state=state;status.disabled=busy;status.setAttribute("aria-label",field+" availability");td.append(status);
     status.onchange=()=>{if(status.value==="Ex"){exceptionPopup(p,field,true);return;}if(state==="Ex"){if(!window.confirm("Clear the item exceptions covered by "+field+" and use this category default?")){status.value=state;return;}for(const item of items)delete p.itemExceptions[item.id];}setDefault(p,field,status.value);render();};
     if(state==="Ex"){const inspect=button("…",()=>exceptionPopup(p,field,true),field+" — edit item exceptions");inspect.className="venue-ex-view";inspect.disabled=busy;td.append(inspect);}
    }else if(state==="Ex"){const ex=button("Ex",()=>exceptionPopup(p,field,false),field+" — view item exceptions");ex.className="venue-ex-view";td.append(ex);}
    else td.textContent=symbol[state]||"—";
   }
   const actions=cell("Actions"),wrap=el("div");wrap.className="venue-row-actions";actions.append(wrap);
   if(editing){const submit=button("✓",()=>void save(),"Save & Sync venue");submit.disabled=busy;const cancel=button("×",()=>{draft=null;notice.textContent=legend;render();},"Cancel venue edits");cancel.disabled=busy;wrap.append(submit,cancel);}
   else{
    if(data.canEdit&&!v.archived){const edit=button("✎",()=>start(v),"Edit "+v.name);edit.disabled=busy;wrap.append(edit);}
    if(data.canArchive){const archive=button(v.archived?"Restore":"Archive",()=>void archiveVenue(v),(v.archived?"Restore ":"Archive ")+v.name);archive.disabled=busy||!!draft;wrap.append(archive);}
   }
  }
  if(!body.rows.length){const td=body.insertRow().insertCell();td.colSpan=columns.length;td.textContent="No venues match the filters.";}
  grid.replaceChildren(table);
 }
 search.oninput=render;hireFilter.onchange=render;tierFilter.onchange=render;archiveFilter.onchange=render;await load();
}

// Shared entry controls for new-event forms. Keep the profile disabled until
// the user expressly chooses a shared registration, not merely a venue name.
const entryEscape=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function newVenueRegistrationMarkup({fields=[],hireTypes=[],facilityStates=[],canRegister=false},draft={}){
 const mode=canRegister&&draft?.mode==="register"?"register":"one-time",p=draft?.profile||{};
 const choices=(rows,value)=>rows.map(v=>'<option value="'+entryEscape(v)+'"'+(value===v?' selected':'')+'>'+entryEscape(v||"Choose")+'</option>').join("");
 return '<fieldset data-new-venue-registration><legend>New venue</legend>'+
 '<label>Use<select data-new-venue-mode>'+choices(["one-time",...(canRegister?["register"]:[])],mode).replace(">one-time<",">This event only<").replace(">register<",">Save to Venue Profiles<")+'</select></label>'+
 '<div data-new-venue-profile'+(mode!=="register"?' hidden':'')+'><p>Complete all availability fields to save a shared venue record.</p><div class="ops-work-fields field-grid">'+
 '<label>Hire type<select data-new-venue-hire>'+choices(["",...hireTypes.filter(Boolean)],p.hire||"")+'</select></label>'+
 '<label>Staffing tier<select data-new-venue-band>'+choices(["","Regular","Premium"],p.band||"")+'</select></label>'+
 '<label>Hall names (comma separated)<input data-new-venue-halls maxlength="600" value="'+entryEscape((p.halls||[]).join(", "))+'"></label>'+
 fields.map(f=>'<label>'+entryEscape(f)+'<select data-new-venue-facility="'+entryEscape(f)+'">'+choices(["",...facilityStates.filter(s=>s!=="Unknown")],p.facilities?.[f]?.status||"")+'</select></label>').join("")+'</div></div></fieldset>';
}
export function updateNewVenueRegistration(root,active){
 const fieldset=root?.querySelector("[data-new-venue-registration]");if(!fieldset)return;
 fieldset.hidden=!active;fieldset.disabled=!active;
 const profile=fieldset.querySelector("[data-new-venue-profile]"),show=active&&fieldset.querySelector("[data-new-venue-mode]").value==="register";
 profile.hidden=!show;for(const c of profile.querySelectorAll("input,select")){c.disabled=!show;c.required=show;}
}
export function readNewVenueRegistration(root){
 const fieldset=root?.querySelector("[data-new-venue-registration]");
 if(!fieldset||fieldset.disabled)return null;
 const mode=fieldset.querySelector("[data-new-venue-mode]").value;
 if(mode!=="register")return {mode:"one-time"};
 const value=s=>fieldset.querySelector(s).value.trim();
 const profile={hire:value("[data-new-venue-hire]"),band:value("[data-new-venue-band]"),halls:value("[data-new-venue-halls]").split(",").map(s=>s.trim()).filter(Boolean),facilities:Object.fromEntries([...fieldset.querySelectorAll("[data-new-venue-facility]")].map(n=>[n.dataset.newVenueFacility,{status:n.value,amount:""}]))};
 return {mode,profile};
}
