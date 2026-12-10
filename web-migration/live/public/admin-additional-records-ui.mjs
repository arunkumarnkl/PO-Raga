import {saveNotice,errorPopup} from "./save-notice.mjs";
/* Admin additional-record interface; module types beyond warehouse packing are staged references until their native adapters are available. */
export function mountAdditionalRecordsUI({call,$,say}){
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 let data=null,categories=[],units=[],selectedType="Blue Zone",filter="All",showArchived=false;const expanded=new Set();
 const root=()=>$("admin-additional-root");
 const choices=(arr,selected)=>arr.map(x=>`<option value="${esc(x)}"${selected===x?" selected":""}>${esc(x)}</option>`).join("");
 const integrated=new Set(["Blue Zone","Purple Zone","Green Zone"]);
 const alert=s=>{const n=$("admin-additional-status");if(n)n.textContent=s;say(s);};
 async function open(type=""){
  if(type)selectedType=type;
  if(!root())return;
  root().textContent="Loading additional records…";
  try{const [records,master]=await Promise.all([call("/api/admin/extra-records"),call("/api/admin/studio/master/ingredients").catch(()=>null)]);data=records;const values=key=>[...new Set((master?.rows||[]).map(r=>String(r[master.headers.indexOf(key)]||"").trim()).filter(Boolean))].sort();categories=values("category");units=values("unit");if(!data.types.includes(selectedType))selectedType=data.types[0];render();}
  catch(e){root().textContent="Could not load: "+e.message;say(e.message);}
 }
 function render(){
  if(!data)return;
  const records=data.records.filter(r=>!integrated.has(r.recordType)&&(filter==="All"||r.recordType===filter)&&(showArchived||r.active));
  const itemRows=records.map(r=>`<tr><td><strong>${esc(r.name)}</strong><small>${esc(r.category)}</small></td>
   <td>${esc(r.recordType)}</td><td>${esc(r.scope)}${r.eventId?" · "+esc(r.eventId):""}${r.validTo?" · until "+esc(r.validTo):""}</td>
   <td>${esc(r.nativeStatus)}</td><td>${r.active?"Active":"Archived"}</td>
   <td>${r.active?`<button type="button" data-archive-extra="${esc(r.id)}">Archive</button>`:"—"}</td></tr>`).join("");
  root().innerHTML=`<section class="ops-work-panel"><h3>Other additional references</h3>
   <p class="ops-work-note">New records are permanent catalogue entries. Duplicate records are checked automatically.</p>
   <form id="admin-additional-form" class="ops-work-fields additional-record-row">
    <label>Record type<select id="additional-type" name="recordType">${choices(data.types.filter(t=>!integrated.has(t)),integrated.has(selectedType)?"Products":selectedType)}</select></label>
    <label>Name<input name="name" required maxlength="150" placeholder="Extra serving accessory"></label>
    <label>Category / department<select name="category"><option value="">Choose category</option>${choices(categories,"")}</select></label>
    <label>Unit<select name="unit" required>${choices(units,units.includes("Each")?"Each":"")}</select></label>
    <label>Notes<input name="description" maxlength="750" placeholder="Optional"></label>
    <button type="submit" class="primary">+ Add record</button>
   </form><p id="additional-destination-note" class="ops-work-note"></p><p id="admin-additional-status" class="ops-work-note" role="status" aria-live="polite"></p></section>
   <section class="ops-work-panel"><div class="ops-work-panel-head"><h3>Additional Records (${records.length})</h3>
    <div class="ops-work-tools"><label>Filter<select id="additional-filter">${choices(["All",...data.types.filter(t=>!integrated.has(t))],filter)}</select></label>
    <label><input id="additional-show-archived" type="checkbox"${showArchived?" checked":""}> Show archived</label></div></div>
    <div class="ops-work-grid"><table class="ops-portfolio-table"><thead><tr><th>Record</th><th>Type</th><th>Scope</th><th>Integration</th><th>Status</th><th></th></tr></thead><tbody>${itemRows||'<tr><td colspan="6">No additional records.</td></tr>'}</tbody></table></div></section>`;
  const form=$("admin-additional-form"),type=$("additional-type");
  const typeNote=()=>{
   selectedType=type.value;
   $("additional-destination-note").textContent=integrated.has(selectedType)?
    "Integrated: item is available for Blue/Purple/Green packing only when in scope. Quantity starts blank.":
    "Reference only: safely staged for Admin review; not automatically published into Product, Menu Studio, Drinks Recipe, Venue, Supplier or Staff master data.";
  };
  type.addEventListener("change",typeNote);
  $("additional-filter").addEventListener("change",e=>{filter=e.target.value;render();});
  $("additional-show-archived").addEventListener("change",e=>{showArchived=e.target.checked;render();});
  typeNote();
  renderPacking();
  form.addEventListener("submit",async e=>{
   e.preventDefault();const v=Object.fromEntries(new FormData(form).entries());
   const payload={recordType:v.recordType,name:v.name,category:v.category||"",unit:v.unit||"Each",description:v.description||"",scope:"Permanent"};
   const submit=form.querySelector('button[type="submit"]');submit.disabled=true;
   try{const result=await call("/api/admin/extra-records","POST",payload);await open(selectedType);
    saveNotice($("admin-additional-status"),{anchor:$("admin-additional-form")?.querySelector('button[type="submit"]')});
   }catch(err){errorPopup(err,$("admin-additional-status"));}finally{submit.disabled=false;}
  });
  root().querySelectorAll("[data-archive-extra]").forEach(b=>b.addEventListener("click",async()=>{
   const r=data.records.find(x=>x.id===b.dataset.archiveExtra);
   if(!r||!window.confirm("Archive "+r.name+"? Existing event history and quantities will be retained."))return;
   b.disabled=true;
   try{await call("/api/admin/extra-records/"+encodeURIComponent(r.id),"PATCH",{action:"archive",expectedRevision:r.revision});
    await open(selectedType);saveNotice($("admin-additional-status"),{state:"Archived"});
   }catch(err){errorPopup(err,$("admin-additional-status"));b.disabled=false;}
  }));
 }
 function renderPacking(){
  const host=document.createElement("section");host.className="ops-work-panel";
  const packing=data.packing||[],extras=new Map(data.records.map(r=>[r.id,r]));
  const zones=[...integrated],groupKey=(zone,category)=>JSON.stringify([zone,category]);
  const fields=(r={})=>'<td><input name="name" aria-label="Item name" maxlength="150" required value="'+esc(r.name||"")+'" placeholder="Item name"></td><td><input name="category" aria-label="Category" maxlength="90" required value="'+esc(r.category||"")+'" placeholder="Category"></td><td><input name="unit" aria-label="Unit" maxlength="35" required value="'+esc(r.unit||"Each")+'"></td>';
  const makeGroup=(zone,category,items)=>{
   const key=groupKey(zone,category);
   const rows=items.map(r=>'<tr data-packing-id="'+esc(r.id)+'">'+fields(r)+'<td>'+esc(r.active?"Active":"Archived")+'</td><td><button type="button" data-packing-save'+(r.active?"":" disabled")+'>Save</button>'+(extras.get(r.id)?.active?'<button type="button" data-packing-archive>Archive</button>':"")+'</td></tr>').join("");
   return '<details data-packing-group="'+esc(key)+'"'+(expanded.has(key)?" open":"")+'><summary>'+esc(category)+' ('+items.length+')</summary><div class="ops-work-grid"><table class="ops-portfolio-table"><thead><tr><th>Item</th><th>Category</th><th>Unit</th><th>Status</th><th>Actions</th></tr></thead><tbody>'+rows+'<tr data-packing-add="'+esc(zone)+'">'+fields({category})+'<td>New</td><td><button type="button" data-packing-create>+ Add</button></td></tr></tbody></table></div></details>';
  };
  host.innerHTML='<h3>Zone-wise packing catalogue</h3><p class="ops-work-note">Edit item metadata inline. Existing item IDs and event quantities are retained. Expand categories to add or edit items.</p><p data-packing-status role="status" aria-live="polite"></p>'+zones.map(zone=>{
   const list=packing.filter(r=>r.recordType===zone&&(showArchived||r.active)),groups=new Map();
   for(const r of list){const category=r.category||"Uncategorised";if(!groups.has(category))groups.set(category,[]);groups.get(category).push(r);}
   const newRow='<div class="ops-work-grid"><table class="ops-portfolio-table"><tbody><tr data-packing-add="'+esc(zone)+'">'+fields({})+'<td><button type="button" data-packing-create>+ Add to new category</button></td></tr></tbody></table></div>';
   return '<section class="ops-work-panel"><h4>'+esc(zone)+' · '+list.length+' items</h4>'+[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([category,items])=>makeGroup(zone,category,items)).join("")+newRow+'</section>';
  }).join("");
  root().prepend(host);const output=host.querySelector("[data-packing-status]");
  for(const detail of host.querySelectorAll("[data-packing-group]"))detail.addEventListener("toggle",()=>{if(detail.open)expanded.add(detail.dataset.packingGroup);else expanded.delete(detail.dataset.packingGroup);});
  const values=row=>Object.fromEntries([...row.querySelectorAll("input[name]")].map(n=>[n.name,n.value.trim()]));
  const valid=row=>[...row.querySelectorAll("input[name]")].every(n=>n.reportValidity()&&n.value.trim());
  let busy=false;
  const run=async(button,fn,message)=>{if(busy)return;busy=true;button.disabled=true;try{await fn();await open(selectedType);const next=root().querySelector("[data-packing-status]");if(next)saveNotice(next,{state:message});}catch(e){errorPopup(e,output);}finally{busy=false;button.disabled=false;}};
  for(const b of host.querySelectorAll("[data-packing-save]"))b.onclick=()=>{
   const row=b.closest("tr"),r=packing.find(x=>x.id===row.dataset.packingId);if(!r||!r.active||!valid(row))return;
   const next=values(row);if(next.name===r.name&&next.category===r.category&&next.unit===r.unit){output.textContent="No changes.";return;}
   expanded.add(groupKey(r.recordType,next.category));
   run(b,()=>call("/api/admin/extra-records/packing","PATCH",{id:r.id,recordType:r.recordType,...next,before:{name:r.name,category:r.category,unit:r.unit}}),"Saved");
  };
  for(const b of host.querySelectorAll("[data-packing-create]"))b.onclick=()=>{
   const row=b.closest("tr");if(!valid(row))return;const next=values(row),zone=row.dataset.packingAdd;
   expanded.add(groupKey(zone,next.category));run(b,()=>call("/api/admin/extra-records","POST",{recordType:zone,...next,scope:"Permanent"}),"Saved");
  };
  for(const b of host.querySelectorAll("[data-packing-archive]"))b.onclick=()=>{
   const row=b.closest("tr"),r=extras.get(row.dataset.packingId);if(!r||!window.confirm("Archive "+r.name+"? Existing event history is retained."))return;
   run(b,()=>call("/api/admin/extra-records/"+encodeURIComponent(r.id),"PATCH",{action:"archive",expectedRevision:r.revision}),"Archived");
  };
 }
 return {open};
}
