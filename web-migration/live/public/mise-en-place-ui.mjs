import {dispatchColumns,dispatchEventHeader,dispatchHeaderContent,dispatchWarning,zonePage} from "./warehouse-guidance.mjs";
// Weekly manual preparation quantities, backed by the existing session records.
export async function mountMiseEnPlace({host,week,call,active}){
 const endpoint="/api/ops/kitchen/mise-en-place?week="+encodeURIComponent(week),d=host.ownerDocument;
 const el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};
 const button=(label,fn)=>{const b=el("button",label);b.type="button";b.className="secondary";b.onclick=fn;return b;};
 const zones=[["PURPLE","Purple · Kitchen equipment"],["YELLOW","Yellow Zone · CCLG, Tea/Coffee, Canapé Accessories & Glassware"],["GREEN","Green · Food preparation"]];
 const key=item=>item.zone+"|"+item.id,cell=(e,item)=>e.cells[key(item)]||{quantity:null,rows:[],packOverride:false};
 const status=el("p","Loading Mise en Place…");status.setAttribute("role","status");
 const tools=el("div"),wrap=el("div"),editor=el("section");
 tools.className="ops-work-tools";wrap.className="mise-week-scroll";editor.className="ops-work-panel";editor.hidden=true;
 const search=el("input");search.type="search";search.placeholder="Find item or category";search.setAttribute("aria-label","Search preparation items");
 const populated=el("input");populated.type="checkbox";const label=el("label","Entered items only ");label.append(populated);
 const folded=new Set();let data=null,busy=false,editing=null,page=0;
 const refresh=button("Refresh",()=>load()),print=button("Print / Save PDF",()=>printSaved());
 const prev=button("Previous",()=>changePage(-1)),next=button("Next",()=>changePage(1)),pageText=el("span");
 tools.append(search,label,refresh,print,prev,pageText,next);host.replaceChildren(tools,status,editor,wrap);
 const headerFor=e=>[e.no||e.id,e.date,e.venue].filter(Boolean).join(" · ");
 const quantityInput=(value,label)=>{const n=el("input");n.type="number";n.min="0";n.max="1000000";n.step="1";n.inputMode="numeric";n.value=value??"";n.setAttribute("aria-label",label);return n;};
 const valueOf=n=>{if(n.validity.badInput||n.value!==""&&(!Number.isSafeInteger(Number(n.value))||Number(n.value)<0||Number(n.value)>1000000))throw Error("Enter a whole quantity between 0 and 1,000,000.");return n.value===""?null:Number(n.value);};
 const pages=()=>Math.max(1,Math.ceil((data?.events.length||0)/8));
 const updateNav=()=>{page=Math.min(page,pages()-1);pageText.textContent="Page "+(page+1)+" of "+pages();prev.disabled=busy||page===0;next.disabled=busy||page+1>=pages();};
 const setBusy=v=>{busy=v;refresh.disabled=print.disabled=v;updateNav();};
 function changePage(delta){if(busy)return;page=Math.max(0,Math.min(pages()-1,page+delta));editing=null;editor.hidden=true;draw();}
 async function load(){
  if(busy||!active())return;
  setBusy(true);status.textContent="Loading saved preparation quantities…";
  try{const fresh=await call(endpoint);if(!active())return;data=fresh;editing=null;editor.hidden=true;status.textContent="Blank = not entered; zero = none. Existing multi-meal quantities are preserved. Click a multi-meal cell to edit its meal breakdown.";draw();}
  catch(e){if(active())status.textContent=e.message;}
  finally{setBusy(false);}
 }
 async function saveQuantity(e,item,session,n){
  if(busy||!active()||!data.canEdit)return;
  let value;try{value=valueOf(n);}catch(err){status.textContent=err.message;return;}
  const prior=cell(e,item).rows.find(r=>r.session===session);
  if((prior?.quantity??null)===value)return;
  const url=item.zone==="YELLOW"?"/api/ops/yellow/quantity":"/api/ops/kitchen/quantity";
  setBusy(true);n.disabled=true;
  try{
   await call(url,"POST",{eventId:e.id,itemId:item.id,session,quantity:value,expectedRevision:prior?.revision||0});
   if(!active())return;
   data=await call(endpoint);if(!active())return;
   draw();status.textContent="Saved & synced. Any previous completion for the changed event requires review.";
   if(editing){const event=data.events.find(x=>x.id===editing.eventId),i=data.items.find(x=>key(x)===editing.itemKey);if(event&&i)openCell(event,i);}
  }catch(err){if(active()){status.textContent="Save or refresh failed: "+err.message+". Refresh before retrying.";n.disabled=false;}}
  finally{setBusy(false);if(n.isConnected)n.disabled=false;}
 }
 function openCell(e,item){
  editing={eventId:e.id,itemKey:key(item)};
  editor.replaceChildren(el("h3",item.name+" · "+headerFor(e)));
  const shown=cell(e,item);
  if(shown.packOverride)editor.append(el("p","Existing Purple packing override: "+shown.quantity+". The final pack quantity remains controlled by the existing packing override."));
  const old=shown.rows.filter(r=>!e.sessions.includes(r.session));
  if(old.length)editor.append(el("p","Historical meal quantities retained: "+old.map(r=>r.session+": "+(r.quantity??"—")).join(" · ")+". Review in the existing event preparation screen."));
  const group=el("div");group.className="ops-work-tools";
  for(const session of e.sessions){
   const l=el("label",session+" "),n=quantityInput(shown.rows.find(r=>r.session===session)?.quantity,item.name+" "+session);
   n.disabled=!data.canEdit;n.onchange=()=>saveQuantity(e,item,session,n);l.append(n);group.append(l);
  }
  editor.append(group,button("Close",()=>{editor.hidden=true;editing=null;}));editor.hidden=false;
 }
 async function complete(e,n){
  if(busy||!active()||!data.canEdit){n.checked=e.completed;return;}
  setBusy(true);n.disabled=true;
  try{
   await call(endpoint,"POST",{eventId:e.id,completed:n.checked,expectedRevision:e.revision,planningRevision:data.planningRevision,fingerprint:e.fingerprint});
   if(!active())return;data=await call(endpoint);if(!active())return;draw();status.textContent="Preparation status saved.";
  }catch(err){if(active()){status.textContent=err.message;n.checked=e.completed;}}
  finally{setBusy(false);if(n.isConnected)n.disabled=!data.canEdit;}
 }
 function shownItems(){
  const q=search.value.trim().toLowerCase();
  return data.items.filter(i=>(!q||[i.name,i.department,i.unit].join(" ").toLowerCase().includes(q))&&(!populated.checked||data.events.some(e=>cell(e,i).quantity!==null)));
 }
 function draw(){
  if(!active()||!data)return;
  updateNav();const grid=zonePage(data.events,page),shown=grid.shown;
  const t=el("table"),h=t.createTHead().insertRow(),b=t.createTBody(),f=t.createTFoot().insertRow();
  t.className="mise-week-table ops-dispatch-fixed";
  t.insertAdjacentHTML("afterbegin",dispatchColumns(["Item","Unit",...shown.map(dispatchEventHeader),...grid.empty]));
  const eventCell=(tr,i,header=false)=>{const td=header?el("th"):el("td");td.className="mise-event mise-col-"+(i%6);tr.append(td);return td;};
  h.append(el("th","Item"),el("th","Unit"));
  shown.forEach((e,i)=>{const td=eventCell(h,i,true);td.innerHTML=dispatchHeaderContent(dispatchEventHeader(e));td.title=headerFor(e);});
  const blank=(tr,header=false)=>grid.empty.forEach(()=>{const n=el(header?"th":"td");n.setAttribute("aria-hidden","true");tr.append(n);});blank(h,true);
  const rows=shownItems();
  for(const [zone,title] of zones){
   const tr=b.insertRow(),td=tr.insertCell();td.colSpan=10;td.className="mise-zone mise-zone-"+zone.toLowerCase();td.append(button((folded.has(zone)?"▸ ":"▾ ")+title,()=>{folded.has(zone)?folded.delete(zone):folded.add(zone);draw();}));
   if(folded.has(zone))continue;
   let category="";
   for(const item of rows.filter(i=>i.zone===zone)){
    if(category!==item.department){category=item.department;const r=b.insertRow(),c=r.insertCell();c.colSpan=10;c.className="mise-category";c.textContent=category;}
    const r=b.insertRow();const name=r.insertCell(),label=el("span",item.name);label.className="ops-dispatch-name";label.title=item.name;name.append(label);r.insertCell().textContent=item.unit;
    shown.forEach((e,i)=>{
     const td=eventCell(r,i),v=cell(e,item),direct=e.sessions.length===1&&!v.packOverride&&v.rows.every(x=>x.session===e.sessions[0]);
     if(direct&&data.canEdit){
      const n=quantityInput(v.quantity,item.name+" · "+headerFor(e));n.onchange=()=>saveQuantity(e,item,e.sessions[0],n);td.append(n);
     }else if(data.canEdit&&e.sessions.length){
      const btn=button(v.quantity===null?"—":String(v.quantity),()=>openCell(e,item));btn.className="mise-qty-button";btn.title=v.packOverride?"Existing final packing override; view meal quantities":"Edit meal quantities";td.append(btn);
     }else td.textContent=v.quantity??"";
    });blank(r);
   }
  }
  const title=f.insertCell();title.colSpan=2;title.textContent="Preparation completed";
  shown.forEach((e,i)=>{const td=eventCell(f,i),n=el("input");n.type="checkbox";n.checked=e.completed;n.disabled=!data.canEdit;n.setAttribute("aria-label","Preparation complete · "+headerFor(e));n.onchange=()=>complete(e,n);td.append(n);if(e.stale)td.insertAdjacentHTML("beforeend",dispatchWarning("Preparation changed; review before completion"));});blank(f);
  wrap.replaceChildren(t);
 }
 function printSaved(){
  if(!data||busy||!active())return;
  const win=d.defaultView.open("","_blank");if(!win){status.textContent="Allow popups to print.";return;}
  const doc=win.document,make=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};
  doc.title="Ragasaan Mise en Place · "+week;
  doc.head.append(make("style","@page{size:A3 landscape;margin:9mm}body{font:11px Arial,sans-serif;color:#172b3d}table{width:100%;border-collapse:collapse}th,td{border:1px solid #666;padding:4px;vertical-align:top}thead{display:table-header-group}tr{break-inside:avoid}h1{font-size:19px}td,th{print-color-adjust:exact;-webkit-print-color-adjust:exact}.ops-dispatch-event-header>span{display:block;text-align:center;overflow-wrap:anywhere}.ops-dispatch-event-no{font-weight:700}"));
  const colors=["#e0eefc","#e3f3e6","#fff0d5","#eee5fa","#fce4eb","#e0f4f2"];
  doc.body.append(make("h1","RAGASAAN · Kitchen Mise en Place"),make("p","Week beginning "+week+" · Saved quantities only"));
  for(let offset=0;offset<data.events.length;offset+=8){
   const events=data.events.slice(offset,offset+8),t=make("table"),h=t.createTHead().insertRow(),b=t.createTBody();
   ["Item","Unit",...events.map(dispatchEventHeader)].forEach((v,i)=>{const c=make("th");c.innerHTML=dispatchHeaderContent(v);if(i>=2)c.style.background=colors[(offset+i-2)%6];h.append(c);});
   for(const [zone,title] of zones){
    const r=b.insertRow(),c=r.insertCell();c.colSpan=events.length+2;c.textContent=title;c.style.fontWeight="bold";
    for(const item of data.items.filter(i=>i.zone===zone&&events.some(e=>Number(cell(e,i).quantity)>0))){
     const row=b.insertRow();row.insertCell().textContent=item.name;row.insertCell().textContent=item.unit;
     events.forEach((e,i)=>{const td=row.insertCell();td.style.background=colors[(offset+i)%6];td.style.color="#174b30";td.style.textAlign="right";td.textContent=cell(e,item).quantity??"";});
    }
   }
   const r=b.insertRow(),c=r.insertCell();c.colSpan=2;c.textContent="Preparation completed";events.forEach((e,i)=>{const td=r.insertCell();td.style.background=colors[(offset+i)%6];td.textContent=e.completed?"Yes":e.stale?"Review":"No";});doc.body.append(t);
  }
  win.focus();win.print();
 }
 search.oninput=draw;populated.onchange=draw;await load();
}
