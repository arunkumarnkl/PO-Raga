import {saveNotice,errorPopup} from "./save-notice.mjs";
/* Admin additional-record interface; module types beyond warehouse packing are staged references until their native adapters are available. */
export function mountAdditionalRecordsUI({call,$,say}){
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 let data=null,categories=[],units=[],selectedType="Blue Zone",filter="All",showArchived=false;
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
  const records=data.records.filter(r=>(filter==="All"||r.recordType===filter)&&(showArchived||r.active));
  const itemRows=records.map(r=>`<tr><td><strong>${esc(r.name)}</strong><small>${esc(r.category)}</small></td>
   <td>${esc(r.recordType)}</td><td>${esc(r.scope)}${r.eventId?" · "+esc(r.eventId):""}${r.validTo?" · until "+esc(r.validTo):""}</td>
   <td>${esc(r.nativeStatus)}</td><td>${r.active?"Active":"Archived"}</td>
   <td>${r.active?`<button type="button" data-archive-extra="${esc(r.id)}">Archive</button>`:"—"}</td></tr>`).join("");
  root().innerHTML=`<section class="ops-work-panel"><h3>Add an additional record</h3>
   <p class="ops-work-note">Permanent = catalogue item. Temporary = event-only or expires by date. Existing records are checked to avoid duplication.</p>
   <form id="admin-additional-form" class="ops-work-fields">
    <label>Record type<select id="additional-type" name="recordType">${choices(data.types,selectedType)}</select></label>
    <label>Name<input name="name" required maxlength="150" placeholder="Extra serving accessory"></label>
    <label>Category / department<select name="category"><option value="">Choose category</option>${choices(categories,"")}</select></label>
    <label>Unit<select name="unit" required>${choices(units,units.includes("Each")?"Each":"")}</select></label>
    <label>Duration<select id="additional-scope" name="scope">${choices(["Permanent","Temporary"],"Permanent")}</select></label>
    <label data-additional-temporary hidden>Event<select name="eventId"><option value="">All eligible events in date window</option>${data.events.map(e=>`<option value="${esc(e.id)}">${esc(e.no)} · ${esc(e.date)} · ${esc(e.venueId)}</option>`).join("")}</select></label>
    <label data-additional-temporary hidden>Start date<input type="date" name="validFrom"></label>
    <label data-additional-temporary hidden>Expiry date<input type="date" name="validTo"></label>
    <label class="ops-work-full">Notes<textarea name="description" rows="2" maxlength="750"></textarea></label>
    <p id="additional-destination-note" class="ops-work-note ops-work-full"></p>
    <button type="submit" class="primary">Create Record</button>
   </form><p id="admin-additional-status" class="ops-work-note" role="status" aria-live="polite"></p></section>
   <section class="ops-work-panel"><div class="ops-work-panel-head"><h3>Additional Records (${records.length})</h3>
    <div class="ops-work-tools"><label>Filter<select id="additional-filter">${choices(["All",...data.types],filter)}</select></label>
    <label><input id="additional-show-archived" type="checkbox"${showArchived?" checked":""}> Show archived</label></div></div>
    <div class="ops-work-grid"><table class="ops-portfolio-table"><thead><tr><th>Record</th><th>Type</th><th>Scope</th><th>Integration</th><th>Status</th><th></th></tr></thead><tbody>${itemRows||'<tr><td colspan="6">No additional records.</td></tr>'}</tbody></table></div></section>`;
  const form=$("admin-additional-form"),scope=$("additional-scope"),type=$("additional-type");
  const typeNote=()=>{
   selectedType=type.value;
   $("additional-destination-note").textContent=integrated.has(selectedType)?
    "Integrated: item is available for Blue/Purple/Green packing only when in scope. Quantity starts blank.":
    "Reference only: safely staged for Admin review; not automatically published into Product, Menu Studio, Drinks Recipe, Venue, Supplier or Staff master data.";
  };
  const adjust=()=>{
   const temp=scope.value==="Temporary";
   for(const n of root().querySelectorAll("[data-additional-temporary]"))n.hidden=!temp;
   if(!temp)for(const f of ["eventId","validFrom","validTo"])form.elements.namedItem(f).value="";
  };
  type.addEventListener("change",typeNote);scope.addEventListener("change",adjust);
  $("additional-filter").addEventListener("change",e=>{filter=e.target.value;render();});
  $("additional-show-archived").addEventListener("change",e=>{showArchived=e.target.checked;render();});
  typeNote();adjust();
  form.addEventListener("submit",async e=>{
   e.preventDefault();const v=Object.fromEntries(new FormData(form).entries());
   if(v.scope==="Temporary"&&!v.eventId&&!v.validTo)return errorPopup("A temporary record requires an event or expiry date.");
   const payload={recordType:v.recordType,name:v.name,category:v.category||"",unit:v.unit||"Each",description:v.description||"",scope:v.scope};
   if(v.scope==="Temporary"){if(v.eventId)payload.eventId=v.eventId;if(v.validFrom)payload.validFrom=v.validFrom;if(v.validTo)payload.validTo=v.validTo;}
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
 return {open};
}
