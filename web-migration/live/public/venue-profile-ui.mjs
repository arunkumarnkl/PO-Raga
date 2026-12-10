// Dedicated shared operational Venue Profiles editor. No product/supplier permissions.
export async function mountVenueProfiles({root,call,active}){
 const endpoint="/api/planning/venue-profiles";
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};
 const button=(label,fn)=>{const b=el("button",label);b.type="button";b.className="secondary";b.onclick=fn;return b;};
 const input=(type,value)=>{const n=el("input");n.type=type;n.value=value??"";return n;};
 const select=(choices,value)=>{const s=el("select");for(const v of choices){const [key,label]=Array.isArray(v)?v:[v,v||"Not set"];const o=el("option",label);o.value=key;s.append(o);}s.value=value??"";return s;};
 const field=(parent,label,n)=>{const l=el("label",label+" ");l.append(n);parent.append(l);return n;};
 const symbol={Provided:"Y","Not provided":"N",Limited:"LTD",Unknown:"—"};
 let data,busy=false;
 const bar=el("div"),grid=el("div"),editor=el("section"),notice=el("p"),search=input("search",""),hireFilter=select([["","All hire types"]],"");
 bar.className="ops-work-actions";grid.className="ops-work-grid";editor.className="ops-work-panel";editor.hidden=true;notice.setAttribute("role","status");search.placeholder="Search venue or hall";search.setAttribute("aria-label","Search venues");hireFilter.setAttribute("aria-label","Hire type");
 const add=button("+ Add venue",()=>edit(null)),refresh=button("Refresh",load);
 bar.append(el("h2","Venue"),search,hireFilter,add,refresh);root.replaceChildren(bar,notice,editor,grid);
 async function load(){
  if(busy||!active())return;busy=true;editor.hidden=true;notice.textContent="Loading venue profiles…";
  try{data=await call(endpoint);if(!active())return;const filter=hireFilter.value;hireFilter.replaceChildren(...[["","All hire types"],...data.hireTypes.filter(Boolean).map(v=>[v,v])].map(([k,v])=>{const o=el("option",v);o.value=k;return o;}));hireFilter.value=filter;add.hidden=!data.canAdd;notice.textContent="Y = available · N = not available · LTD = limited. Blank = not recorded. Existing event records and approved documents are protected.";render();}
  catch(e){if(active())notice.textContent=e.message;}finally{busy=false;}
 }
 function render(){
  if(!data||!active())return;
  const table=el("table"),head=table.createTHead().insertRow(),body=table.createTBody();
  const categories=["CCLG","Cutlery","Crockery","Glassware","Linen","Furniture","Hot water"];
  const columns=["Venue","Hire type","Staffing tier","Halls",...categories,"Exceptions","Status",""];
  columns.forEach(x=>head.append(el("th",x)));
  const q=search.value.trim().toLowerCase();
  for(const v of data.venues.filter(v=>(!hireFilter.value||v.hire===hireFilter.value)&&[v.name,...(v.halls||[])].join(" ").toLowerCase().includes(q)).sort((a,b)=>String(a.name).localeCompare(String(b.name)))){
   const tr=body.insertRow();for(const x of [v.name,v.hire||"—",v.band||"—",(v.halls||[]).join(", ")||"—",...categories.map(f=>symbol[v.facilities?.[f]?.status]||"—"),Object.keys(v.itemExceptions||{}).length,v.archived?"Archived":"Active"])tr.insertCell().textContent=x;
   if(data.canEdit&&!v.archived)tr.insertCell().append(button("Edit",()=>edit(v)));else tr.insertCell();
  }
  grid.replaceChildren(table);
 }
 function edit(v){
  if(busy||!data||!active()||v&&!data.canEdit||!v&&!data.canAdd)return;
  const box=el("div");box.className="ops-work-tools";editor.replaceChildren(el("h3",v?"Edit "+v.name:"Register venue"),box);editor.hidden=false;
  const name=field(box,"Venue name",input("text",v?.name||""));name.maxLength=150;name.disabled=!!v;
  const hire=field(box,"Hire type",select(data.hireTypes,v?.hire||""));
  const band=field(box,"Staffing tier",select(["","Regular","Premium"],v?.band||""));
  const halls=field(box,"Halls (comma separated)",input("text",(v?.halls||[]).join(", ")));
  const table=el("table"),head=table.createTHead().insertRow(),body=table.createTBody();
  ["Category / facility","Availability"].forEach(x=>head.append(el("th",x)));
  const controls=[];
  for(const f of data.fields){
   const tr=body.insertRow();tr.insertCell().textContent=f;
   const status=select([["Unknown","—"],["Provided","Y"],["Not provided","N"],["Limited","LTD"]],v?.facilities?.[f]?.status||"Unknown");status.setAttribute("aria-label",f+" availability");
   tr.insertCell().append(status);controls.push({f,status});
  }
  const hallProfiles=structuredClone(v?.hallProfiles||[]),hallNote=el("p",hallProfiles.length?"Existing hall-specific profiles retained; use the existing hall profile editor for detailed changes until migration is complete.":"No hall-specific profiles saved.");
  const wrap=el("div");wrap.className="ops-work-grid";wrap.append(table);
  const exceptions={...(v?.itemExceptions||{})},exceptionSection=el("section"),exceptionTable=el("table"),exceptionBody=exceptionTable.createTBody(),exceptionHead=exceptionTable.createTHead().insertRow();
  for(const title of ["Item","Availability",""])exceptionHead.append(el("th",title));
  const picker=select([["","Choose existing item"],...(data.items||[]).map(x=>[x.id,x.category+" · "+x.name])],"");
  picker.setAttribute("aria-label","Select existing CCLG item exception");
  const addException=button("+ Add item exception",()=>{
   if(!picker.value)return;
   if(!Object.hasOwn(exceptions,picker.value))exceptions[picker.value]="Limited";
   picker.value="";drawExceptions();
  });
  const drawExceptions=()=>{
   exceptionBody.replaceChildren();
   for(const [id,value] of Object.entries(exceptions)){
    const item=(data.items||[]).find(x=>x.id===id),row=exceptionBody.insertRow();
    row.insertCell().textContent=item?item.category+" · "+item.name:id;
    const status=select([["Provided","Y"],["Not provided","N"],["Limited","LTD"]],value);
    status.setAttribute("aria-label",(item?.name||id)+" item availability");
    status.onchange=()=>{exceptions[id]=status.value;};
    row.insertCell().append(status);
    row.insertCell().append(button("Remove exception",()=>{delete exceptions[id];drawExceptions();}));
   }
   if(!exceptionBody.rows.length){const cell=exceptionBody.insertRow().insertCell();cell.colSpan=3;cell.textContent="No item exceptions. Use the category defaults.";}
  };
  exceptionSection.append(el("h4","Item exceptions"),el("p","Add only items that differ from the category default. LTD requires event-wise availability review; no inventory quantity is required."),picker,addException,exceptionTable);
  drawExceptions();
  const save=button("Save & Sync",async()=>{
   if(busy||!active())return;
   if(!name.value.trim()){notice.textContent="Enter a venue name.";return;}
   const facilities={};
   // Retain legacy amounts; the category-only interface neither edits nor deducts them.
   for(const {f,status} of controls)facilities[f]={status:status.value,amount:v?.facilities?.[f]?.amount??""};
   busy=true;save.disabled=true;
   try{const next=await call(endpoint,"POST",{action:v?"edit":"add",venueId:v?.id||"",name:name.value.trim(),revision:data.revision,profile:{hire:hire.value,band:band.value,halls:halls.value.split(",").map(x=>x.trim()).filter(Boolean),facilities,hallProfiles,itemExceptions:exceptions}});if(!active())return;data=next;editor.hidden=true;notice.textContent="Venue profile saved.";render();}
   catch(e){if(active())notice.textContent=e.message;}finally{busy=false;save.disabled=false;}
  });
  editor.append(hallNote,wrap,exceptionSection,save,button("Cancel",()=>{editor.hidden=true;}));
 }
 search.oninput=render;hireFilter.onchange=render;await load();
}
