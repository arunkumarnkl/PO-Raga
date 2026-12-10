// Dedicated shared operational Venue Profiles editor. No product/supplier permissions.
export async function mountVenueProfiles({root,call,active}){
 const endpoint="/api/planning/venue-profiles";
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};
 const button=(label,fn)=>{const b=el("button",label);b.type="button";b.className="secondary";b.onclick=fn;return b;};
 const input=(type,value)=>{const n=el("input");n.type=type;n.value=value??"";return n;};
 const select=(choices,value)=>{const s=el("select");for(const v of choices){const [key,label]=Array.isArray(v)?v:[v,v||"Not set"];const o=el("option",label);o.value=key;s.append(o);}s.value=value??"";return s;};
 const field=(parent,label,n)=>{const l=el("label",label+" ");l.append(n);parent.append(l);return n;};
 const symbol={Provided:"Y","Not provided":"X",Limited:"LTD",Unknown:"N/A"};
 let data,busy=false;
 const bar=el("div"),grid=el("div"),editor=el("section"),notice=el("p"),search=input("search",""),hireFilter=select([["","All hire types"]],"");
 bar.className="ops-work-actions";grid.className="ops-work-grid";editor.className="ops-work-panel";editor.hidden=true;notice.setAttribute("role","status");search.placeholder="Search venue or hall";search.setAttribute("aria-label","Search venues");hireFilter.setAttribute("aria-label","Hire type");
 const add=button("+ Add venue",()=>edit(null)),refresh=button("Refresh",load);
 bar.append(el("h2","Venue"),search,hireFilter,add,refresh);root.replaceChildren(bar,notice,editor,grid);
 async function load(){
  if(busy||!active())return;busy=true;editor.hidden=true;notice.textContent="Loading venue profiles…";
  try{data=await call(endpoint);if(!active())return;const filter=hireFilter.value;hireFilter.replaceChildren(...[["","All hire types"],...data.hireTypes.filter(Boolean).map(v=>[v,v])].map(([k,v])=>{const o=el("option",v);o.value=k;return o;}));hireFilter.value=filter;add.hidden=!data.canAdd;notice.textContent="Y = provided · X = not provided · LTD = limited · N/A = unknown. Existing event records and approved documents are protected.";render();}
  catch(e){if(active())notice.textContent=e.message;}finally{busy=false;}
 }
 function render(){
  if(!data||!active())return;
  const table=el("table"),head=table.createTHead().insertRow(),body=table.createTBody();
  const columns=["Venue","Hire type","Staffing tier","Halls","CCLG","Linen","Furniture","Hot water","Status",""];
  columns.forEach(x=>head.append(el("th",x)));
  const q=search.value.trim().toLowerCase();
  for(const v of data.venues.filter(v=>(!hireFilter.value||v.hire===hireFilter.value)&&[v.name,...(v.halls||[])].join(" ").toLowerCase().includes(q)).sort((a,b)=>String(a.name).localeCompare(String(b.name)))){
   const tr=body.insertRow();for(const x of [v.name,v.hire||"—",v.band||"—",(v.halls||[]).join(", ")||"—",...["CCLG","Linen","Furniture","Hot water"].map(f=>symbol[v.facilities?.[f]?.status]||"N/A"),v.archived?"Archived":"Active"])tr.insertCell().textContent=x;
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
  ["Facility","Availability","Qty"].forEach(x=>head.append(el("th",x)));
  const controls=[];
  for(const f of data.fields){
   const tr=body.insertRow();tr.insertCell().textContent=f;
   const status=select(data.facilityStates.map(x=>[x,symbol[x]||x]),v?.facilities?.[f]?.status||"Unknown"),qty=input("number",v?.facilities?.[f]?.amount??"");qty.min="0";qty.max="1000000";qty.step="1";status.setAttribute("aria-label",f+" availability");qty.setAttribute("aria-label",f+" quantity");
   tr.insertCell().append(status);tr.insertCell().append(qty);controls.push({f,status,qty});
  }
  const hallProfiles=structuredClone(v?.hallProfiles||[]),hallNote=el("p",hallProfiles.length?"Existing hall-specific profiles retained; use the existing hall profile editor for detailed changes until migration is complete.":"No hall-specific profiles saved.");
  const wrap=el("div");wrap.className="ops-work-grid";wrap.append(table);
  const save=button("Save & Sync",async()=>{
   if(busy||!active())return;
   if(!name.value.trim()){notice.textContent="Enter a venue name.";return;}
   const facilities={};
   for(const {f,status,qty} of controls){if(qty.value!==""&&(!Number.isSafeInteger(Number(qty.value))||Number(qty.value)<0||Number(qty.value)>1000000)){notice.textContent="Enter valid facility quantities.";return;}facilities[f]={status:status.value,amount:qty.value===""?"":Number(qty.value)};}
   busy=true;save.disabled=true;
   try{const next=await call(endpoint,"POST",{action:v?"edit":"add",venueId:v?.id||"",name:name.value.trim(),revision:data.revision,profile:{hire:hire.value,band:band.value,halls:halls.value.split(",").map(x=>x.trim()).filter(Boolean),facilities,hallProfiles}});if(!active())return;data=next;editor.hidden=true;notice.textContent="Venue profile saved.";render();}
   catch(e){if(active())notice.textContent=e.message;}finally{busy=false;save.disabled=false;}
  });
  editor.append(hallNote,wrap,save,button("Cancel",()=>{editor.hidden=true;}));
 }
 search.oninput=render;hireFilter.onchange=render;await load();
}
