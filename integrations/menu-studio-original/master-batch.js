/* Excel-style Master Registry controls. Batch changes are reviewed before the
   authenticated API writes them. Filter and selection state never changes records. */
(() => {
'use strict';
const names={category:'Category',subcategory:'Sub-category',name:'Dish',diet:'Dietary',desc:'Description',
 allergens:'Contains',mayContain:'May contain',dietaryType:'Dietary classification',dietaryExtras:'Additional dietary labels',dietaryExtraDetail:'Other details'};
const listKeys=['allergens','mayContain','dietaryExtras'];
const fieldKeys=['category','subcategory','desc','allergens','mayContain','dietaryType','dietaryExtras','dietaryExtraDetail'];
const $=id=>document.getElementById(id);
const safely=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cmp=(a,b)=>a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'});
const selected=new Set(),filters=new Map();
let visible=[],filterKey='',order=null,editing=[],reviewed=[],busy=false,opened=false;
const allowed=()=>window.RagaMasterRegistryApi?.canWrite()===true;
const canonical=(r,key)=>key==='dietaryExtras'?window.RagasaanDietary.normalizeExtras(r[key]):key==='allergens'||key==='mayContain'?window.RagaAllergens.list(r[key]):key==='dietaryType'?window.RagasaanDietary.normalize(r[key]):String(r[key]??'');
const reviewNeeded='Needs allergen review';
const noMayContain='None listed';
const recognisedAllergens=new Set(window.RagaAllergens.names);
function allergenFilterValues(row,key){
 const values=canonical(row,key);
 if(!values.length)return [key==='allergens'?reviewNeeded:noMayContain];
 // Group unverified values in the filter only. The dish row and publish
 // preconditions retain the original values so they can be checked and corrected.
 return [...new Set(values.map(value=>recognisedAllergens.has(value)?value:reviewNeeded))];
}
const vals=(r,key)=>key==='diet'?
 [window.RagasaanDietary.labels[canonical(r,'dietaryType')],...canonical(r,'dietaryExtras')]:
 key==='allergens'||key==='mayContain'?allergenFilterValues(r,key):
 listKeys.includes(key)?canonical(r,key).length?canonical(r,key):[noMayContain]:
 [canonical(r,key)||'(Blank)'];
const selectionId=r=>String(r.id);
function applyView(rows){
 return rows.filter(r=>[...filters].every(([k,set])=>vals(r,k).some(v=>set.has(v))))
  .sort(order?(a,b)=>cmp(vals(a,order.key).join(', '),vals(b,order.key).join(', '))*order.dir:()=>0);
}
function sync(rows=visible){
 visible=rows;
 const ids=new Set(state.masterDB.map(selectionId));
 for(const id of selected)if(!ids.has(id))selected.delete(id);
 const count=rows.filter(r=>selected.has(selectionId(r))).length;
 const md=$('master-batch-count');
 if(!md)return;
 const hidden=selected.size-count;
 md.textContent=rows.length+' shown · '+count+' selected'+(hidden?' · '+hidden+' outside current filters':'');
 const all=$('master-batch-all'),canEdit=allowed();
 all.hidden=!canEdit;all.checked=!!rows.length&&count===rows.length;all.indeterminate=count>0&&count<rows.length;all.disabled=!rows.length;
 $('master-batch-select').hidden=!canEdit;$('master-batch-select').disabled=!rows.length;
 $('master-batch-open').hidden=!canEdit;$('master-batch-open').disabled=!count;
 $('tab-master').querySelectorAll('[data-master-column]').forEach(btn=>{
  const k=btn.dataset.masterColumn;btn.setAttribute('aria-pressed',String(filters.has(k)||filterKey===k));
  btn.setAttribute('aria-expanded',String(filterKey===k));
  const th=btn.closest('th');if(order?.key===k)th.setAttribute('aria-sort',order.dir===1?'ascending':'descending');else th.removeAttribute('aria-sort');
 });
}
function refreshSelection(){
 $('master-table-body').querySelectorAll('[data-master-row]').forEach(n=>{
  n.checked=selected.has(n.dataset.masterRow);n.closest('tr').classList.toggle('master-row-selected',n.checked);
 });sync();
}
function filterMenu(){
 const panel=$('master-column-panel');panel.hidden=!filterKey;
 if(!filterKey){sync();return;}
 $('master-column-title').textContent=names[filterKey];
 const term=$('master-column-search').value.toLowerCase().trim();
 const choices=[...new Set(state.masterDB.flatMap(r=>vals(r,filterKey)))].sort(cmp).filter(v=>v.toLowerCase().includes(term));
 $('master-column-values').innerHTML=choices.map(v=>'<label class="master-check"><input type="checkbox" data-master-filter-value="'+safely(v)+'" '+(filters.get(filterKey)?.has(v)?'checked':'')+'> '+safely(v)+'</label>').join('')||'<p>No matching values</p>';
 sync();
}
const dialog=()=>$('master-batch-dialog'),form=()=>$('master-batch-form');
function message(text){$('master-batch-error').textContent=text;}
function editor(){
 const categories=[...new Set(state.masterDB.map(r=>r.category).filter(Boolean))].sort(cmp);
 const subcats=[...new Set(state.masterDB.map(r=>r.subcategory).filter(Boolean))].sort(cmp);
 const options=rows=>rows.map(v=>'<option value="'+safely(v)+'"></option>').join('');
 $('master-batch-categories').innerHTML=options(categories);$('master-batch-subcategories').innerHTML=options(subcats);
 const f=form();f.reset();
 f.querySelectorAll('[data-master-choices]').forEach(slot=>{
  const key=slot.dataset.masterChoices;
  const labels=key==='dietaryExtras'?window.RagasaanDietary.extraOptions:
    [...new Set([...window.RagaAllergens.names,...editing.flatMap(row=>canonical(row,key))])].sort(cmp);
  slot.innerHTML=labels.map(v=>'<label class="master-check"><input type="checkbox" name="'+key+'" value="'+safely(v)+'" disabled> '+safely(v)+'</label>').join('');
 });
 $('master-batch-title').textContent='Batch edit · '+editing.length+' selected dishes';
 setStage(false);syncFields();
}
function setStage(review){
 const f=form();
 f.hidden=review;$('master-batch-review').hidden=!review;
 $('master-batch-back').hidden=!review;$('master-batch-save').hidden=!review;
 $('master-batch-save').disabled=true;
 $('master-batch-confirm').checked=false;
 message('');
}
function syncFields(){
 const f=form(),data=new FormData(f);
 for(const k of listKeys){
  const mode=data.get(k+'Mode');
  f.querySelectorAll('input[name="'+k+'"]').forEach(el=>el.disabled=!mode||mode==='clear');
 }
 for(const k of ['category','subcategory','desc']){
  f.elements[k].disabled=data.get(k+'Mode')!=='set';
  f.elements[k].required=!f.elements[k].disabled;
 }
 const mode=data.get('dietaryExtrasMode');
 const other=mode==='add'||mode==='replace';
 const wrap=$('master-batch-other');
 wrap.hidden=!other||!f.querySelector('[name=dietaryExtras][value=Other]')?.checked;
 f.elements.dietaryExtraDetail.disabled=wrap.hidden;
}
function open(){
 if(!allowed())return;
 editing=visible.filter(r=>selected.has(selectionId(r))).map(r=>JSON.parse(JSON.stringify(r)));
 if(!editing.length)return;
 reviewed=[];opened=true;editor();dialog().showModal();
}
function compute(e){
 e.preventDefault();if(!opened||!allowed())return;
 const d=new FormData(form());
 for(const k of listKeys)if(['add','remove','replace'].includes(d.get(k+'Mode'))&&!d.getAll(k).length){message('Tick at least one '+names[k]+' option or choose Clear.');return;}
 for(const k of ['category','subcategory','desc'])if(d.get(k+'Mode')==='set'&&!String(d.get(k)||'').trim()){message('Enter a value for '+names[k]+'.');return;}
 const confirmed=new Map(visible.map(r=>[selectionId(r),r]));
 if(editing.some(r=>!confirmed.has(selectionId(r)))){message('The filtered selection changed. Close and reopen Batch edit.');return;}
 const patch=(old,k)=>{
  const mode=d.get(k+'Mode'),ticks=d.getAll(k);
  if(mode==='add')return [...new Set([...old,...ticks])];
  if(mode==='remove')return old.filter(v=>!ticks.includes(v));
  if(mode==='replace')return ticks;
  if(mode==='clear')return [];
  return old;
 };
 reviewed=editing.map(row=>{
  const before=Object.fromEntries(fieldKeys.map(k=>[k,canonical(row,k)]));
  const after={...before};
  for(const k of listKeys)after[k]=patch(before[k],k);
  for(const k of ['category','subcategory','desc']){
   const mode=d.get(k+'Mode');
   if(mode==='set')after[k]=String(d.get(k)).trim();
   if(mode==='clear'&&k!=='category')after[k]='';
  }
  if(d.get('dietaryType'))after.dietaryType=d.get('dietaryType');
  if(d.get('dietaryExtrasMode')){
   if(!after.dietaryExtras.includes('Other'))after.dietaryExtraDetail='';
   else if(d.get('dietaryExtraDetail')?.trim())after.dietaryExtraDetail=d.get('dietaryExtraDetail').trim();
  }
  after.dietaryExtras=window.RagasaanDietary.normalizeExtras(after.dietaryExtras);
  const fields={};
  for(const k of fieldKeys){
   const a=before[k],b=after[k];
   // Sorting a checklist without changing membership is not an edit.
   if(JSON.stringify(Array.isArray(a)?[...a].sort():a)!==JSON.stringify(Array.isArray(b)?[...b].sort():b))fields[k]={before:a,after:b};
  }
  return {id:selectionId(row),name:row.name,fields};
 }).filter(row=>Object.keys(row.fields).length);
 if(!reviewed.length){message('No selected dishes would change.');return;}
 const sensitive=reviewed.some(row=>Object.keys(row.fields).some(k=>!['category','subcategory','desc'].includes(k)));
 const fmt=(v,k)=>k==='dietaryType'?window.RagasaanDietary.labels[v]:((Array.isArray(v)?v.join(', '):v)||'—');
 $('master-batch-review-list').innerHTML=reviewed.map(row=>'<section class="master-diff"><strong>'+safely(row.name)+'</strong>'+
  Object.entries(row.fields).map(([k,{before,after}])=>'<div>'+safely(names[k])+': '+safely(fmt(before,k))+' → <b>'+safely(fmt(after,k))+'</b></div>').join('')+'</section>').join('');
 $('master-batch-title').textContent='Review changes · '+reviewed.length+' dishes';
 setStage(true);
 $('master-batch-confirm-wrap').hidden=!sensitive;
 $('master-batch-save').disabled=sensitive;
}
async function publish(){
 const save=$('master-batch-save');
 if(!allowed()||busy||!reviewed.length||save.disabled)return;
 busy=true;save.disabled=true;
 $('master-batch-close').disabled=$('master-batch-back').disabled=$('master-batch-confirm').disabled=true;
 message('Saving the reviewed batch…');
 try{
  const api=window.RagaMasterRegistryApi;
  const current=await api.read();
  if(current?.contract!=='registry-v1'||!/^([a-f0-9]{40})$/i.test(current.sha||''))throw Error('The GitHub and D1 registry service is not ready. No changes were sent.');
  const response=await api.publish({expectedSha:current.sha,changes:reviewed.map(({id,name,fields})=>({id,name,fields})),verified:$('master-batch-confirm').checked});
  if(response?.githubVerified!==true||response?.d1Verified!==true||!Array.isArray(response.records)||!/^[a-f0-9]{40}$/i.test(response.sha||''))throw Error('Both saves could not be verified. Refresh the registry to check the latest published changes.');
  githubMasterRevision=response.sha;
  // Apply only reviewed records to the current browser. Other browser-local
  // drafts remain untouched and are never included in this publish.
  const saved=new Map(response.records.map(r=>[selectionId(r),window.RagaAllergens.record(r)]));
  const old=state.masterDB.map(r=>saved.get(selectionId(r))||r);
  const present=new Set(old.map(selectionId));for(const r of saved.values())if(!present.has(selectionId(r)))old.push(r);
  state.masterDB=old;saveMasterDBToStorage();updateCategoryFilters();populateBuilderDropdown();
  reviewed.forEach(row=>selected.delete(row.id));
  dialog().close();renderMasterDB();window.ragaRenderMealCards?.();
  $('master-batch-status').textContent='Published '+response.records.length+' changed dishes. GitHub and D1 both verified.';
 }catch(err){
  message(err?.message||'The team registry could not be saved.');
  save.disabled=!$('master-batch-confirm-wrap').hidden&&!$('master-batch-confirm').checked;
 }finally{busy=false;$('master-batch-close').disabled=$('master-batch-back').disabled=$('master-batch-confirm').disabled=false;}
}
function attach(){
 const host=$('tab-master');if(!host)return;
 host.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.masterColumn){filterKey=filterKey===b.dataset.masterColumn?'':b.dataset.masterColumn;$('master-column-search').value='';filterMenu();if(filterKey)$('master-column-search').focus();}
  if(b.dataset.masterSort&&filterKey){order={key:filterKey,dir:Number(b.dataset.masterSort)};renderMasterDB();}
  if(b.id==='master-column-clear'&&filterKey){filters.delete(filterKey);filterMenu();renderMasterDB();}
  if(b.id==='master-column-done'){const focus=host.querySelector('[data-master-column="'+filterKey+'"]');filterKey='';filterMenu();focus?.focus();}
  if(b.id==='master-batch-select'&&allowed()){visible.forEach(r=>selected.add(selectionId(r)));refreshSelection();}
  if(b.id==='master-batch-open')open();
 });
 host.addEventListener('change',e=>{
  const n=e.target;
  if(n.id==='master-batch-all'&&allowed()){for(const r of visible)n.checked?selected.add(selectionId(r)):selected.delete(selectionId(r));refreshSelection();}
  if(n.hasAttribute('data-master-row')&&allowed()){n.checked?selected.add(n.dataset.masterRow):selected.delete(n.dataset.masterRow);refreshSelection();}
  if(n.hasAttribute('data-master-filter-value')&&filterKey){
   const set=filters.get(filterKey)||new Set();
   n.checked?set.add(n.dataset.masterFilterValue):set.delete(n.dataset.masterFilterValue);
   if(set.size)filters.set(filterKey,set);else filters.delete(filterKey);
   renderMasterDB();
  }
 });
 $('master-column-search').addEventListener('input',filterMenu);
 form().addEventListener('change',syncFields);form().addEventListener('submit',compute);
 $('master-batch-close').addEventListener('click',()=>{if(!busy)dialog().close();});
 $('master-batch-back').addEventListener('click',()=>{if(!busy){setStage(false);$('master-batch-title').textContent='Batch edit · '+editing.length+' selected dishes';}});
 $('master-batch-confirm').addEventListener('change',e=>$('master-batch-save').disabled=busy||!e.target.checked);
 $('master-batch-save').addEventListener('click',publish);
 dialog().addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 dialog().addEventListener('close',()=>{opened=false;reviewed=[];$('master-batch-open')?.focus();});
 document.addEventListener('ragasaan:master-role',()=>{if(!allowed()){selected.clear();if(opened&&!busy)dialog().close();}renderMasterDB();});
 renderMasterDB();
}
window.RagaRegistry=Object.freeze({applyView,sync,isSelected:id=>selected.has(String(id)),canSelect:allowed});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',attach);else attach();
})();
