// Dedicated venue editor. Category defaults and item overrides remain separate.
import {suggestVenueCode} from './venue-code-suggestion.mjs';
export {suggestVenueCode};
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
export async function mountVenueProfiles({root,call,active,salesRates}){
 const endpoint="/api/planning/venue-profiles";
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};
 const button=(label,fn,title=label)=>{const b=el("button",label);b.type="button";b.className="secondary";b.title=title;b.setAttribute("aria-label",title);b.onclick=fn;return b;};
 const input=(type,value)=>{const n=el("input");n.type=type;n.value=value??"";return n;};
 const select=(choices,value)=>{const s=el("select");for(const v of choices){const [key,label]=Array.isArray(v)?v:[v,v||"—"];const o=el("option",label);o.value=key;s.append(o);}s.value=value??"";return s;};

 let data,busy=false,draft=null;
 const bar=el("div"),grid=el("div"),notice=el("p"),search=input("search",""),hireFilter=select([["","All hire types"]],""),tierFilter=select([["","All staffing tiers"],"Regular","Premium"],""),archiveFilter=select([["active","Active venues"],["archived","Archived venues"],["all","All venues"]],"active");
 bar.className="ops-work-actions";grid.className="venue-inline-grid";notice.setAttribute("role","status");
 search.placeholder="Search venue, address or hall";search.setAttribute("aria-label","Search venues");hireFilter.setAttribute("aria-label","Hire type");tierFilter.setAttribute("aria-label","Staffing tier");archiveFilter.setAttribute("aria-label","Venue status");
 const add=button("+ Add venue",()=>start(null)),refresh=button("Refresh",()=>{if(!draft||window.confirm("Discard unsaved venue edits?"))void load();});
 const addressToggle=input("checkbox",false),addressLabel=el("label","Show addresses");addressToggle.checked=true;addressToggle.setAttribute("aria-label","Show addresses");addressLabel.prepend(addressToggle);
 const fieldsButton=button("Facility fields",()=>fieldPopup()),batchButton=button("Batch edit a column",()=>batchPopup());
 bar.append(el("h2","Venue"),search,hireFilter,tierFilter,archiveFilter,addressLabel,add,fieldsButton,batchButton,refresh);root.replaceChildren(bar,notice,grid);
 const legend="Y = available · N = not available · LTD = limited · Ex = item exceptions · — = not recorded. Existing approved documents are protected.";
 async function load(){
  if(busy||!active())return;busy=true;notice.textContent="Loading venue profiles…";
  try{data=await call(endpoint);if(!active())return;draft=null;const filter=hireFilter.value;hireFilter.replaceChildren(...[["","All hire types"],...data.hireTypes.filter(Boolean).map(v=>[v,v])].map(([k,v])=>{const o=el("option",v);o.value=k;return o;}));hireFilter.value=filter;notice.textContent=legend;render();}
  catch(e){if(active())notice.textContent=e.message;}finally{busy=false;if(active())render();}
 }
 function start(v){
  if(busy||!data||!active()||v&&!data.canEdit||!v&&!data.canAdd)return;
  if(draft&&!window.confirm("Discard unsaved venue edits?"))return;
  draft={standingCapacity:v?.standingCapacity??"",sittingCapacity:v?.sittingCapacity??"",wasteManagement:v?.wasteManagement??"",transportArea:v?.transportArea||"",travelMiles:v?.travelMiles??"",travelMinutes:v?.travelMinutes??"",shortCode:v?.shortCode||"",id:v?.id||"",name:v?.name||"",address:v?.address||"",contactDetails:structuredClone(v?.contactDetails||{}),hire:v?.hire||"",band:v?.band||"",halls:(v?.halls||[]).join(", "),hallProfiles:structuredClone(v?.hallProfiles||[]),facilities:structuredClone(v?.facilities||{}),itemExceptions:structuredClone(v?.itemExceptions||{})};
  notice.textContent="Edit the highlighted row. Save & Sync applies all changes together.";render();
  grid.querySelector("tr[data-editing] input")?.focus();
 }
 function setDefault(v,field,status){v.facilities[field]={...(v.facilities[field]||{}),status};}
 function inlinePanel(v){
  grid.querySelectorAll("[data-inline-editor]").forEach(row=>row.remove());
  const table=grid.querySelector("table"),body=table.tBodies[0];
  const anchor=v&&[...body.rows].find(row=>row.dataset.venue===String(v.id||""));
  const row=body.insertRow(anchor?anchor.sectionRowIndex+1:0),cell=row.insertCell();
  row.dataset.inlineEditor="";cell.colSpan=table.tHead.rows[0].cells.length;
  const box=el("section");cell.append(box);box.close=()=>render();return box;
 }
 function exceptionPopup(v,field,editable){
  const items=venueExceptionItems(field,data.items||[]);if(!items.length)return;
  const dialog=inlinePanel(v),title=el("h3",v.name+" · "+field+" exceptions"),desc=el("p","Item-specific Y / N / LTD overrides. No quantities are assumed for limited availability.");
  dialog.className="venue-inline-editor";dialog.setAttribute("aria-label",field+" exceptions");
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
  dialog.append(title,desc,baseLabel,find,table,actions);
 }
 function batchPopup(){
  if(busy||draft||!data.canBatch)return;
  const dialog=inlinePanel();dialog.className="venue-inline-editor";dialog.setAttribute("aria-label","Batch edit a venue column");
  const fields=data.displayFields||data.fields,columns=[["hire","Hire type"],["band","Staffing tier"],["halls","Halls"],...fields.map(f=>["status|"+f,f+" availability"]),...fields.map(f=>["amount|"+f,f+" quantity"])];
  const column=select(columns,"hire"),valueHolder=el("div");column.setAttribute("aria-label","Column");let value;
  const list=el("div"),selectAll=input("checkbox",""),allLabel=el("label","Select all visible venues");allLabel.prepend(selectAll);
  const selected=[...grid.querySelectorAll("[data-batch-venue]")];
  for(const c of selected){c.hidden=false;c.checked=false;}
  for(const b of grid.querySelectorAll(".venue-row-actions button,.venue-ex-view"))b.disabled=true;
  batchButton.disabled=fieldsButton.disabled=add.disabled=true;
  selectAll.onchange=()=>selected.forEach(c=>c.checked=selectAll.checked);
  function draw(){const kind=column.value.split("|")[0];const label={hire:"New hire type",band:"New staffing tier",status:"New availability",amount:"New quantity (blank clears)",halls:"Halls (comma separated)"}[kind];
   value=kind==="hire"?select(data.hireTypes,""):kind==="band"?select(["","Regular","Premium"],""):kind==="status"?select(STATES,"Unknown"):input(kind==="amount"?"number":"text","");
   if(kind==="amount"){value.min=0;value.max=1000000;value.step=1;}else if(kind==="halls")value.maxLength=600;
   value.setAttribute("aria-label",label);const wrap=el("label",label);wrap.append(value);valueHolder.replaceChildren(wrap);
  }column.onchange=draw;draw();
  const info=el("p","Select a column and the venues to update.");info.setAttribute("role","status");
  const actions=el("div");actions.className="venue-ex-actions";
  actions.append(button("Apply column changes",async()=>{
   const venueIds=selected.filter(c=>c.checked).map(c=>c.value);if(!venueIds.length){info.textContent="Select at least one venue.";return;}
   if(!value.checkValidity()){value.reportValidity();return;}
   const [kind,field=""]=column.value.split("|");busy=true;
   for(const b of dialog.querySelectorAll("button"))b.disabled=true;
   try{data=await call(endpoint,"POST",{action:"batch",kind,field,value:value.value,venueIds,revision:data.revision});notice.textContent="Updated "+venueIds.length+" venue profiles.";dialog.close();}
   catch(e){info.textContent=e.message;}finally{busy=false;for(const b of dialog.querySelectorAll("button"))b.disabled=false;render();}
  }),button("Cancel",()=>dialog.close()));
  dialog.append(el("h3","Batch edit a column"),info,column,valueHolder,allLabel,list,actions);

 }
 function fieldPopup(){
  if(busy||draft||!data.canManageFields)return;
  const dialog=inlinePanel();dialog.className="venue-inline-editor";dialog.setAttribute("aria-label","Facility fields");
  const name=input("text","");name.maxLength=48;name.placeholder="New facility name";name.setAttribute("aria-label","New facility name");
  const info=el("p","Standard fields are protected. Archiving a custom field hides it from the Venue table without deleting historical values.");info.setAttribute("role","status");
  const list=el("div"),actions=el("div");actions.className="venue-ex-actions";
  async function change(operation,value){
   if(busy)return;busy=true;for(const b of dialog.querySelectorAll("button"))b.disabled=true;
   try{data=await call(endpoint,"POST",{action:"field",operation,name:value,revision:data.revision});name.value="";info.textContent="Facility fields updated.";draw();render();}
   catch(e){info.textContent=e.message;}finally{busy=false;for(const b of dialog.querySelectorAll("button"))b.disabled=false;render();}
  }
  function draw(){list.replaceChildren();for(const field of data.fieldCatalog||[]){const row=el("div");row.className="venue-ex-actions";row.append(el("span",field.name+(field.archived?" · Archived":"")),button(field.archived?"Restore":"Archive",()=>void change(field.archived?"restore":"archive",field.name)));list.append(row);}}
  draw();actions.append(button("Add field",()=>void change("add",name.value.trim())),button("Close",()=>dialog.close()));
  dialog.append(el("h3","Facility fields"),info,list,name,actions);
 }
 function detailsPopup(v,editable){
  const dialog=inlinePanel(v);dialog.className="venue-inline-editor";dialog.setAttribute("aria-label","Venue details");const staged=structuredClone(v);
  const heading=el("h3",v.name||"New venue"),contacts=el("div"),quantities=el("div"),hallPanel=el("div");contacts.className=quantities.className=hallPanel.className="venue-detail-fields";
  const control=(parent,label,n,change)=>{const wrap=el("label",label);n.disabled=!editable;n.setAttribute("aria-label",label);n.oninput=()=>change(n.value);wrap.append(n);parent.append(wrap);return n;};
  control(contacts,"Waste management",select([["","Select responsibility"],"By venue","To arrange"],staged.wasteManagement||""),val=>staged.wasteManagement=val);
  control(contacts,"Staff transport area",select([["","Confirm area"],["local","Greater London · no transport"],["outside","Outside Greater London · transport"]],staged.transportArea),val=>staged.transportArea=val);
  for(const [key,label,max,step] of [["standingCapacity","Standing capacity",10000,1],["sittingCapacity","Seated capacity",10000,1],["travelMiles","One-way miles",2000,0.1],["travelMinutes","One-way travel minutes",1440,1]]){
   const n=control(contacts,label,input("number",staged[key]),v=>staged[key]=v===""?"":Number(v));n.min=0;n.max=max;n.step=step;
  }
  const address=control(contacts,"Address",input("text",staged.address),val=>staged.address=val);address.maxLength=350;
  for(const key of data.contactFields||[]){const field=control(contacts,key.replaceAll("_"," "),input("text",staged.contactDetails?.[key]),val=>{staged.contactDetails??={};staged.contactDetails[key]=val;});field.maxLength=350;field.disabled=!editable||!data.canEditContacts;}
  const quantity=(parent,label,value,change)=>{const n=control(parent,label,input("number",value),change);n.min=0;n.max=1000000;n.step=1;return n;};
  for(const field of data.fields){quantity(quantities,field,staged.facilities?.[field]?.amount??"",val=>{staged.facilities[field]={status:staged.facilities?.[field]?.status||"Unknown",amount:val};});}
  const halls=Array.isArray(staged.halls)?staged.halls:staged.halls.split(",").map(s=>s.trim()).filter(Boolean),hallNames=[...new Set([...halls,...(staged.hallProfiles||[]).map(h=>h.name)])];
  const hallSelect=select([["","Choose a hall"],...hallNames],"");hallSelect.setAttribute("aria-label","Choose a hall");
  const drawHall=()=>{hallPanel.replaceChildren();const name=hallSelect.value;if(!name)return;const existing=(staged.hallProfiles||[]).find(h=>norm(h.name)===norm(name)),h=existing||{name,hire:"",band:"",facilities:{}};
   const stage=()=>{if(!existing&&!staged.hallProfiles.includes(h))staged.hallProfiles.push(h);};
   control(hallPanel,"Hall hire type",select([["","Venue default"],...data.hireTypes.filter(Boolean)],h.hire),value=>{h.hire=value;stage();});
   control(hallPanel,"Hall staffing tier",select([["","Venue default"],"Regular","Premium"],h.band),value=>{h.band=value;stage();});
   for(const f of data.fields){control(hallPanel,f+" (hall)",select([["","Venue default"],...STATES],h.facilities?.[f]?.status||""),value=>{if(value)h.facilities[f]={status:value,amount:h.facilities[f]?.amount??""};else delete h.facilities[f];stage();});quantity(hallPanel,f+" (hall quantity)",h.facilities?.[f]?.amount??"",value=>{h.facilities[f]={status:h.facilities?.[f]?.status||staged.facilities?.[f]?.status||"Unknown",amount:value};stage();});}
  };hallSelect.onchange=drawHall;
  const actions=el("div");actions.className="venue-ex-actions";
  if(editable)actions.append(button("Apply to row",()=>{if(!dialog.querySelectorAll("input:invalid").length){Object.assign(v,staged);dialog.close();render();}else dialog.querySelector("input:invalid")?.reportValidity();}));
  actions.append(button(editable?"Cancel":"Close",()=>dialog.close()));
  dialog.append(heading,el("h4","Address & contacts"),contacts,el("h4","Facility quantities"),quantities,el("h4","Hall settings"),hallSelect,hallPanel,actions);

 }
 async function save(){
  if(busy||!active()||!draft)return;
  const v=draft;if(!v.name.trim()){notice.textContent="Enter a venue name.";return;}
  const facilities={...v.facilities};for(const f of data.fields)facilities[f]={status:v.facilities[f]?.status||"Unknown",amount:v.facilities[f]?.amount??""};
  if(!v.id&&data.requireCompleteAdd&&(!v.hire||!v.band||!v.halls.trim()||data.fields.some(f=>facilities[f]?.status==="Unknown"))){notice.textContent="Complete hire type, staffing tier, halls and every availability field before registering a shared venue.";return;}
  busy=true;render();
  try{data=await call(endpoint,"POST",{action:v.id?"edit":"add",venueId:v.id,name:v.name.trim(),revision:data.revision,profile:{standingCapacity:v.standingCapacity,sittingCapacity:v.sittingCapacity,wasteManagement:v.wasteManagement,transportArea:v.transportArea,travelMiles:v.travelMiles,travelMinutes:v.travelMinutes,shortCode:v.shortCode.trim().toUpperCase(),address:v.address,...(data.canEditContacts?{contactDetails:v.contactDetails}:{}),hire:v.hire,band:v.band,halls:v.halls.split(",").map(x=>x.trim()).filter(Boolean),facilities,hallProfiles:v.hallProfiles,itemExceptions:v.itemExceptions}});if(!active())return;draft=null;notice.textContent="Venue profile saved & synced. "+legend;}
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
  add.hidden=!data.canAdd;add.disabled=busy;fieldsButton.hidden=!data.canManageFields;fieldsButton.disabled=busy||!!draft;batchButton.hidden=!data.canBatch;batchButton.disabled=busy||!!draft;refresh.disabled=busy;
  const table=el("table");table.className="venue-inline-table";
  const cols=el("colgroup"),fields=(draft&&!draft.id?data.fields:data.displayFields||data.fields)||[],widths=[200,72,100,85,125,...fields.map(label=>Math.max(66,...String(label).split(/\s+/).map(word=>word.length*9+14))),155];
  table.style.setProperty("--venue-table-width",widths.reduce((a,b)=>a+b,0)+"px");
  for(const width of widths){const col=el("col");col.style.width=width+"px";cols.append(col);}table.append(cols);
  const head=table.createTHead().insertRow(),body=table.createTBody(),columns=["Venue","Code","Hire type","Staff tier","Halls",...fields,"Actions"];
  columns.forEach(label=>{const th=el("th",label);th.title=label;head.append(th);});
  const q=norm(search.value);
  const visible=data.venues.filter(v=>v.id===draft?.id||(archiveFilter.value==="all"||v.archived===(archiveFilter.value==="archived")||!v.archived&&archiveFilter.value==="active")&&(!hireFilter.value||v.hire===hireFilter.value)&&(!tierFilter.value||v.band===tierFilter.value)&&norm([v.name,v.shortCode,v.address,...(v.halls||[])].join(" ")).includes(q)).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
  if(draft&&!draft.id)visible.unshift({id:""});
  for(const v of visible){
   const editing=draft&&draft.id===v.id,p=editing?draft:v,tr=body.insertRow();tr.dataset.venue=String(v.id||"");if(editing)tr.dataset.editing="";
   const cell=(label)=>{const td=tr.insertCell();td.dataset.label=label;return td;};
   const valueCell=(label,key,control)=>{const td=cell(label);if(editing){control.disabled=busy;control.setAttribute("aria-label",label);control.oninput=()=>{p[key]=control.value;};td.append(control);}else td.textContent=key==="halls"?(p.halls||[]).join(", ")||"—":p[key]||"—";return td;};
   const name=input("text",p.name);name.maxLength=150;const nameCell=valueCell("Venue","name",name);
   if(data.canBatch&&!editing&&!v.archived&&!v.venueIdentityConflict){
    const c=input("checkbox",v.id);c.dataset.batchVenue="";c.hidden=true;c.setAttribute("aria-label","Select "+v.name);nameCell.prepend(c);
   }
   if(editing){const address=input("text",p.address);address.maxLength=350;address.placeholder="Address";address.setAttribute("aria-label","Venue address");address.disabled=busy;address.oninput=()=>p.address=address.value;nameCell.append(address);}
   else if(p.address){const address=el("small",p.address);address.className="venue-address";address.title=p.address;address.hidden=!addressToggle.checked;nameCell.append(address);}
   if(!editing&&salesRates&&!p.archived&&!v.venueIdentityConflict&&v.id)nameCell.append(button('Sales rates',()=>salesRates(v.id)));
   if(!editing&&p.archived)nameCell.append(el("small"," · Archived"));
   if(v.venueIdentityConflict){nameCell.append(el("small"," · Shared ID — review"));nameCell.title="Venue identity requires reconciliation before staffing assignment.";}
   const code=input("text",p.shortCode||"");code.maxLength=4;code.size=5;code.placeholder="ABCD";code.style.textTransform="uppercase";valueCell("Code","shortCode",code);
   if(editing){
    code.readOnly=!!v.fixedCode;code.title=v.fixedCode?"Approved venue code":"Four unique letters. Clear to suggest a new code.";
    const auto=()=>{p.shortCode=code.value=suggestVenueCode(name.value,new Set([...(data.reservedCodes||[]),...data.venues.map(x=>x.shortCode)]))};
    name.oninput=()=>{p.name=name.value;if(!p.id&&!p.manualCode)auto()};
    code.oninput=()=>{p.manualCode=!!code.value;p.shortCode=code.value=code.value.toUpperCase()};
    code.onblur=()=>{if(!code.value&&!p.id)auto()}
   }
   valueCell("Hire type","hire",select(data.hireTypes,p.hire));
   valueCell("Staff tier","band",select(["","Regular","Premium"],p.band));
   const halls=el("textarea");halls.value=editing?p.halls:(p.halls||[]).join(", ");halls.rows=1;halls.title="Halls, separated by commas";valueCell("Halls","halls",halls);
   for(const field of fields){
    const td=cell(field),items=venueExceptionItems(field,data.items||[]),state=venueCellState(p,field,data.items||[]);
    const inherited=state==="Unknown"&&["Glassware","Linen","Crockery","Cutlery"].includes(field)&&p.facilities?.CCLG?.status;
    const labelInherited=inherited&&inherited!=="Unknown"?"Auto · "+symbol[inherited]:"—";
    td.dataset.state=state;td.title=field+": "+(state==="Ex"?"Item exceptions":state);
    if(editing){
     const status=select([["Unknown",labelInherited],...STATES.slice(1),...(items.length?[["Ex","Ex"]]:[])],state);status.className="venue-cell-select";status.dataset.state=state;status.disabled=busy;status.setAttribute("aria-label",field+" availability");td.append(status);
     status.onchange=()=>{if(status.value==="Ex"){exceptionPopup(p,field,true);return;}if(state==="Ex"){if(!window.confirm("Clear the item exceptions covered by "+field+" and use this category default?")){status.value=state;return;}for(const item of items)delete p.itemExceptions[item.id];}setDefault(p,field,status.value);render();};
     if(state==="Ex"){const inspect=button("…",()=>exceptionPopup(p,field,true),field+" — edit item exceptions");inspect.className="venue-ex-view";inspect.disabled=busy;td.append(inspect);}
    }else if(state==="Ex"){const ex=button("Ex",()=>exceptionPopup(p,field,false),field+" — view item exceptions");ex.className="venue-ex-view";td.append(ex);}
    else td.textContent=state==="Unknown"?labelInherited:symbol[state]||"—";
   }
   const actions=cell("Actions"),wrap=el("div");wrap.className="venue-row-actions";actions.append(wrap);
   wrap.append(button("Details",()=>detailsPopup(p,!!editing),"Details for "+(p.name||"new venue")));
   if(editing){const submit=button("✓",()=>void save(),"Save & Sync venue");submit.disabled=busy;const cancel=button("×",()=>{draft=null;notice.textContent=legend;render();},"Cancel venue edits");cancel.disabled=busy;wrap.append(submit,cancel);}
   else{
    if(data.canEdit&&!v.archived&&!v.venueIdentityConflict){const edit=button("✎",()=>start(v),"Edit "+v.name);edit.disabled=busy;wrap.append(edit);}
    if(data.canArchive&&!v.venueIdentityConflict){const archive=button(v.archived?"Restore":"Archive",()=>void archiveVenue(v),(v.archived?"Restore ":"Archive ")+v.name);archive.disabled=busy||!!draft;wrap.append(archive);}
   }
  }
  if(!body.rows.length){const td=body.insertRow().insertCell();td.colSpan=columns.length;td.textContent="No venues match the filters.";}
  const left=grid.scrollLeft,top=grid.scrollTop;grid.replaceChildren(table);grid.scrollLeft=left;grid.scrollTop=top;
 }
 addressToggle.onchange=render;search.oninput=render;hireFilter.onchange=render;tierFilter.onchange=render;archiveFilter.onchange=render;await load();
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
