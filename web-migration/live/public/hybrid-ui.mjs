// Guided Option C editor. Converts simple business inputs to explicit individual-unit
// rules; the server validates and applies these without changing legacy rules.
export function mountHybridDesigner({call,$,status,refreshGrid}){
 const bands=[100,200,300,400,500,600,700];
 let row=null,meal="Dinner",revision=0,original=null,tableRatio=12;
 const make=(tag,content="")=>{const node=document.createElement(tag);node.textContent=String(content);return node;};
 const numeric=(x,max)=>x!==""&&x!==null&&x!==undefined&&Number.isFinite(Number(x))&&Number(x)>=0&&Number(x)<=max;
 function formValue(){
  const method=$("admin-hybrid-method").value,rate=Number($("admin-hybrid-rate").value||0),fixed_units=Number($("admin-hybrid-fixed").value||0);
  const entered={};
  for(const input of document.querySelectorAll("[data-hybrid-band]"))entered[input.dataset.hybridBand]=input.value;
  return {ingredient_id:row.id,meal,method,rate,fixed_units,bands:entered,active:true,expectedRevision:revision};
 }
 function eligible(form){
  if(!["per_guest","per_table","fixed","guest_band"].includes(form.method))return false;
  if(!numeric(form.rate,100000)||!numeric(form.fixed_units,1000000))return false;
  if(form.method==="guest_band")return bands.every(n=>numeric(form.bands[n],1000000));
  return true;
 }
 function previewValue(form,guest){
  if(!eligible(form))return null;
  const tables=Math.ceil(guest/tableRatio);
  let single=0;
  if(form.method==="per_guest")single=guest*form.rate;
  if(form.method==="per_table")single=tables*form.rate;
  if(form.method==="fixed")single=form.fixed_units;
  if(form.method==="guest_band")single=Number(form.bands[guest]);
  const divisor=row.unit==="Case"||String(row.rawCategory).toLowerCase()==="glasses"?Number(row.caseSize):1;
  return Math.ceil(single/Math.max(1,divisor)-1e-10);
 }
 function renderPreview(){
  if(!row)return;
  const target=$("admin-hybrid-preview");target.replaceChildren();
  const form=formValue();
  const table=make("table"),head=make("thead"),body=make("tbody"),headers=make("tr");
  for(const title of ["Guest count",...bands.map(String)])headers.append(make("th",title));head.append(headers);
  for(const [title,calc] of [["Current",g=>row.quantity[g]],["Proposed",g=>previewValue(form,g)]]){
   const tr=make("tr");tr.append(make("th",title));
   for(const guest of bands){const n=calc(guest),td=make("td",n===null||n===undefined?"—":String(n));tr.append(td);}
   body.append(tr);
  }
  const diff=make("tr");diff.append(make("th","Difference"));
  let changed=0;
  for(const g of bands){
   const proposed=previewValue(form,g),before=Number(row.quantity[g]);
   const td=make("td",proposed===null||Number.isNaN(before)?"—":(proposed-before>0?"+":"")+(proposed-before));
   if(proposed!==null&&!Number.isNaN(before)&&proposed!==before){changed++;td.className="hybrid-difference";}
   diff.append(td);
  }
  body.append(diff);table.append(head,body);target.append(table);
  $("admin-hybrid-save").disabled=!eligible(form);
  $("admin-hybrid-save-note").textContent=!eligible(form)?
   "Enter valid quantities for the selected method.":changed>0?
    changed+" guest-band figures would change. Check before saving.":"No guest-band quantity differences in this preview.";
 }
 function syncForm(){
  const m=$("admin-hybrid-method").value;
  $("admin-hybrid-rate-wrap").hidden=!["per_guest","per_table"].includes(m);
  $("admin-hybrid-fixed-wrap").hidden=m!=="fixed";
  $("admin-hybrid-bands").hidden=m!=="guest_band";
  const text=m==="per_guest"?"individual items per guest":m==="per_table"?"individual items per table":m==="fixed"?"items required for the meal":"individual items for each listed guest count";
  $("admin-hybrid-summary").textContent=row.name+" · "+row.category+" · "+meal+" · "+text+". The current "+row.mode+" rule stays available if you return to the original formula.";
  renderPreview();
 }
 async function open(selected,selectedMeal,ratio=12){
  row=selected;meal=selectedMeal;tableRatio=Number(ratio)>0?Number(ratio):12;
  const doc=await call("/api/admin/studio/hybrid");
  original=doc.guides.find(g=>String(g.ingredient_id)===row.id&&g.meal===meal)||null;
  revision=Number(original?.revision||0);
  $("admin-hybrid-title").textContent="Edit · "+row.name+" · "+meal;
  $("admin-hybrid-meta").textContent="ID "+row.id+" · Supplier "+row.source+" · Case size "+row.caseSize+" · Unit "+row.unit+" · Yield "+row.yield;
  $("admin-hybrid-method").value=original?.method||"per_guest";
  $("admin-hybrid-rate").value=String(original?.rate||0);
  $("admin-hybrid-fixed").value=String(original?.fixed_units||0);
  for(const input of document.querySelectorAll("[data-hybrid-band]")){
   const previous=original?.bands?.[input.dataset.hybridBand];
   input.value=previous===undefined?"":String(previous);
  }
  $("admin-hybrid-disable").hidden=!original||![true,1,"1"].includes(original.active);
  $("admin-hybrid-designer").hidden=false;
  syncForm();
  $("admin-hybrid-designer").scrollIntoView({behavior:"smooth",block:"start"});
 }
 async function save(disable=false){
  if(!row)return;
  const obj=formValue();
  if(disable&&original){obj.method=original.method;obj.rate=Number(original.rate)||0;obj.fixed_units=Number(original.fixed_units)||0;obj.bands=original.bands||{};obj.active=false;}
  if(!disable&&!eligible(obj)){status("Please complete the required quantity fields.",true);return;}
  if(!window.confirm(disable?"Return to the original formula for this ingredient and session?":"Apply this hybrid rule to future calculations? Saved PO snapshots are unchanged."))return;
  const button=disable?$("admin-hybrid-disable"):$("admin-hybrid-save");button.disabled=true;
  try{
   const result=await call("/api/admin/studio/hybrid","POST",obj);
   revision=result.revision;status(disable?"Original formula restored.":"Hybrid calculation rule saved.",false);
   $("admin-hybrid-designer").hidden=true;
   await refreshGrid();
  }catch(e){status("Hybrid rule was not saved: "+e.message,true);}
  finally{button.disabled=false;}
 }
 $("admin-hybrid-close").addEventListener("click",()=>{$("admin-hybrid-designer").hidden=true;});
 $("admin-hybrid-method").addEventListener("change",syncForm);
 for(const input of [$("admin-hybrid-rate"),$("admin-hybrid-fixed"),...document.querySelectorAll("[data-hybrid-band]")])input.addEventListener("input",renderPreview);
 $("admin-hybrid-save").addEventListener("click",()=>save(false));
 $("admin-hybrid-disable").addEventListener("click",()=>save(true));
 return {open,close:()=>{$("admin-hybrid-designer").hidden=true;}};
}
