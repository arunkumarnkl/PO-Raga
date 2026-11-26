/* Safe master import. File reading does not mutate the master, events or GitHub. */
(function(root){'use strict';
let pending=null;
const clean=x=>String(x??'').normalize('NFKC').trim().replace(/\s+/g,' ');
const key=(cat,name)=>clean(cat).toLocaleLowerCase('en-GB')+'\u0000'+clean(name).toLocaleLowerCase('en-GB');
const pick=(row,aliases)=>{for(const name of aliases)if(Object.prototype.hasOwnProperty.call(row,name))return row[name];return undefined;};
const populated=x=>x!==undefined&&x!==null&&clean(x)!=='';
const labels={category:'Category',subcategory:'Sub-category',name:'Item name',desc:'Description',price:'Price',allergens:'Declared allergens',mayContain:'May contain',dietaryType:'Dietary type',dietaryExtras:'Additional dietary labels',dietaryExtraDetail:'Other dietary details'};
function field(row,aliases,transform=x=>clean(x)){
 const val=pick(row,aliases);
 return populated(val)?transform(val):undefined;
}
function parseRow(row){
 const category=field(row,['Category','CATEGORY','category']);
 const name=field(row,['Item Name','ItemName','Name','name','Dish Name']);
 if(!category||!name)return {error:'Every nonempty imported row needs Category and Item Name.'};
 const item={category,name};
 for(const [target,aliases,transform] of [
  ['subcategory',['Sub-Category','Sub Category','Subcategory','subcategory'],clean],
  ['desc',['Description','description'],clean],
  ['price',['Price','price'],x=>x],
  ['allergens',['Allergens','allergens'],x=>root.RagaAllergens.list(x)],
  ['mayContain',['May Contain','MayContain','mayContain'],x=>root.RagaAllergens.list(x)],
  ['dietaryExtraDetail',['Other Dietary Details','dietaryExtraDetail'],x=>root.RagasaanDietary.normalizeExtraDetail(x)]
 ]){
  const val=field(row,aliases,transform);
  if(val!==undefined)item[target]=val;
 }
 const dietary=field(row,['Dietary Type','Dietary','dietaryType']);
 const core=new Map([['none','none'],['not specified','none'],['v','vegetarian'],['vegetarian (v)','vegetarian'],['vegetarian','vegetarian'],['vg','vegan'],['vegan (vg)','vegan'],['vegan','vegan']]);
 const dietaryValue=dietary?.toLowerCase();
 if(core.has(dietaryValue))item.dietaryType=core.get(dietaryValue);
 const extras=field(row,['Additional Dietary Labels','dietaryExtras']);
 const extrasInput=[dietary&&!core.has(dietaryValue)?dietary:'',extras||''].filter(Boolean).join(',');
 if(extrasInput){
  const entries=extrasInput.split(/[,;|]/).map(v=>v.trim().toLowerCase()).filter(Boolean);
  const options=root.RagasaanDietary.extraOptions.map(v=>v.toLowerCase());
  if(!entries.length||entries.some(v=>!options.includes(v)))
   return {error:'Unrecognised dietary value. Use Vegetarian, Vegan or Not specified for Dietary Type, and Jain, Kosher, Halal or Other for Additional Dietary Labels.'};
  item.dietaryExtras=root.RagasaanDietary.normalizeExtras(entries);
 }
 return {item};
}
function append(map,k,value){
 if(!map.has(k))map.set(k,[]);
 map.get(k).push(value);
}
function plan(existing,rawRows){
 const errors=[],index=new Map(),incoming=new Map();
 existing.forEach((item,i)=>append(index,key(item.category,item.name),i));
 rawRows.forEach((row,i)=>{
  if(!row||!Object.values(row).some(populated))return;
  const line=Number.isInteger(row.__rowNum__)?row.__rowNum__+1:i+2;
  const result=parseRow(row);
  if(result.error){errors.push('Row '+line+': '+result.error);return;}
  const item=result.item;
  append(incoming,key(item.category,item.name),{row:line,item});
 });
 const items=[],changes=[],adds=[],unchanged=[];
 for(const [k,rows] of incoming){
  const matches=index.get(k)||[];
  const {row,item}=rows[0],name=item.name+' / '+item.category;
  if(rows.length>1||matches.length>1){
   const issues=[];
   if(rows.length>1)issues.push('duplicate dish/category in this upload');
   if(matches.length>1)issues.push('multiple matching dishes in the master');
   errors.push((rows.length===1?'Row ':'Rows ')+rows.map(r=>r.row).join(', ')+': '+name+' — '+issues.join('; ')+'. No changes will be applied for this match.');
   continue;
  }
  if(!matches.length){const entry={kind:'add',row,item};adds.push(entry);items.push(entry);continue;}
  const position=matches[0],before=existing[position];
  const changed=Object.keys(item).filter(f=>JSON.stringify(before[f])!==JSON.stringify(item[f]));
  if(changed.length){
   const entry={kind:'update',row,item:{...before,...item,id:before.id},before,index:position,changed};
   changes.push(entry);items.push(entry);
  }else unchanged.push({row,item:before});
 }
 if(!items.length&&!unchanged.length&&!errors.length)errors.push('The spreadsheet contains no valid dish records.');
 return {errors,adds,changes,unchanged,items,canApply:items.length>0};
}
function merge(existing,preview,decisions,makeId){
 const next=existing.slice(),usedIds=new Set(existing.map(item=>item.id));
 let added=0,updated=0;
 for(const entry of preview.items){
  const selected=decisions.get(entry.row);
  if(entry.kind==='add'){
   if(selected!==true)continue;
   const id=makeId();
   if(usedIds.has(id))throw Error('Import generated an existing dish ID.');
   usedIds.add(id);
   next.push({allergens:[],mayContain:[],dietaryType:'none',desc:'',subcategory:'',price:'',...entry.item,id});
   added++;
  }else{
   const fields=entry.changed.filter(f=>selected?.has?.(f));
   if(!fields.length)continue;
   next[entry.index]={...existing[entry.index],...Object.fromEntries(fields.map(f=>[f,entry.item[f]]))};
   updated++;
  }
 }
 return {next,added,updated};
}
const byId=id=>document.getElementById('raga-excel-merge-'+id);
function el(tag,txt,cls){
 const node=document.createElement(tag);
 if(txt!==undefined)node.textContent=txt;
 if(cls)node.className=cls;
 return node;
}
function valueText(field,value){
 if(field==='dietaryType'&&value!==undefined)return root.RagasaanDietary.labels[value]||String(value);
 return (Array.isArray(value)?value.join(', '):String(value??''))||'—';
}
function setRow(entry,accept){
 pending.decisions.set(entry.row,accept?(entry.kind==='add'?true:new Set(entry.changed)):false);
}
function refreshStatus(){
 const decisions=pending.decisions;
 const selected=pending.items.filter(entry=>{const choice=decisions.get(entry.row);return choice===true||choice?.size;}).length;
 const declined=decisions.size-selected;
 byId('selection').textContent=selected+' selected · '+declined+' declined · '+(pending.items.length-decisions.size)+' unreviewed';
 byId('apply').disabled=selected===0;
}
function updateCard(entry,card){
 const choice=pending.decisions.get(entry.row);
 for(const check of card.querySelectorAll('input'))check.checked=!!choice?.has?.(check.value);
 card.querySelector('[data-import-decision]').textContent=choice===true?'Accepted':choice?.size?choice.size+' of '+entry.changed.length+' changes accepted':choice===false?'Declined':'Not reviewed';
}
function drawRows(){
 const list=byId('list');list.replaceChildren();
 const query=clean(byId('search').value).toLocaleLowerCase('en-GB');
 for(const entry of pending.items){
  const {item,before,row}=entry;
  const title=item.name+' · '+item.category+(item.subcategory?' / '+item.subcategory:'');
  if(query&&!title.toLocaleLowerCase('en-GB').includes(query))continue;
  const card=el('article',undefined,'raga-import-card');card.dataset.importRow=row;
  const header=el('div',undefined,'raga-import-row-head');
  header.append(el('strong',title),el('span',(entry.kind==='add'?'New dish':'Update')+' · Row '+row));
  const fields=el('div',undefined,'raga-import-fields');
  for(const field of entry.changed||Object.keys(item).filter(f=>f!=='name'&&f!=='category')){
   const line=el(entry.kind==='update'?'label':'div',undefined,'raga-import-field');
   if(entry.kind==='update'){
    const checkbox=el('input');
    checkbox.type='checkbox';checkbox.value=field;checkbox.setAttribute('aria-label','Accept '+labels[field]+' change for '+item.name);
    checkbox.addEventListener('change',()=>{
     const selected=new Set(pending.decisions.get(row)||[]);
     if(checkbox.checked)selected.add(field);else selected.delete(field);
     pending.decisions.set(row,selected.size?selected:false);
     updateCard(entry,card);refreshStatus();
    });
    line.append(checkbox);
   }
   const details=el('span');
   details.append(el('b',labels[field]+' '));
   if(before)details.append(el('span','Current: '+valueText(field,before[field]),'raga-import-current'),document.createTextNode(' → '));
   details.append(el('span',(before?'Proposed: ':'')+valueText(field,item[field])));
   line.append(details);fields.append(line);
  }
  const controls=el('div',undefined,'raga-import-controls');
  for(const [caption,accept] of [['Accept dish',true],['Decline dish',false]]){
   const button=el('button',caption,'raga-page-button');button.type='button';
   button.addEventListener('click',()=>{setRow(entry,accept);updateCard(entry,card);refreshStatus();});
   controls.append(button);
  }
  const decision=el('span');decision.dataset.importDecision='';decision.setAttribute('aria-live','polite');
  controls.append(decision);card.append(header,fields,controls);list.append(card);updateCard(entry,card);
 }
 if(!list.childElementCount)list.append(el('p',query?'No proposed changes match your search.':'No changes to review.'));
}
function display(preview){
 const panel=byId('preview');
 panel.classList.remove('hidden');
 byId('summary').textContent='Matched by Category + Item Name: '+preview.adds.length+' new; '+preview.changes.length+' updates; '+preview.unchanged.length+' unchanged. Existing dish IDs are preserved.';
 byId('issues-panel').hidden=!preview.errors.length;
 byId('issues-panel').open=false;
 byId('issues-count').textContent=preview.errors.length+' import issues · affected matches excluded';
 byId('issues').replaceChildren(...preview.errors.map(msg=>el('li',msg)));
 byId('notice').textContent='';
 byId('search').value='';
 byId('search').oninput=drawRows;
 byId('accept-all').onclick=()=>{pending.items.forEach(entry=>setRow(entry,true));drawRows();refreshStatus();};
 byId('decline-all').onclick=()=>{pending.items.forEach(entry=>setRow(entry,false));drawRows();refreshStatus();};
 byId('accept-all').disabled=byId('decline-all').disabled=!preview.canApply;
 drawRows();refreshStatus();
}
async function importFile(event){
 const input=event.target,file=input?.files?.[0];
 if(!file)return;
 cancel();
 if(typeof XLSX==='undefined'){alert('Excel library unavailable. Reload with internet access; no master records changed.');input.value='';return;}
 try{
  if(file.size>8_000_000)throw Error('Import file exceeds 8 MB. Export a smaller dish-only workbook.');
  const book=XLSX.read(new Uint8Array(await file.arrayBuffer()),{type:'array'});
  const sheet=book.Sheets[book.SheetNames[0]];
  if(!sheet)throw Error('No spreadsheet found.');
  const rows=XLSX.utils.sheet_to_json(sheet,{defval:''});
  const preview=plan(state.masterDB,rows);
  preview.masterFingerprint=JSON.stringify(state.masterDB);
  preview.decisions=new Map();
  pending=preview;display(preview);
 }catch(err){cancel();alert('Import preview failed: '+(err.message||err));}
 finally{input.value='';}
}
function apply(){
 if(!pending||!pending.canApply)return false;
 if(pending.masterFingerprint!==JSON.stringify(state.masterDB)){
  byId('notice').textContent='The master changed since this preview. Cancel and reimport the file to avoid overwriting newer edits.';
  return false;
 }
 const {next,added,updated}=merge(state.masterDB,pending,pending.decisions,()=>crypto.randomUUID());
 if(!added&&!updated)return false;
 pushUndoState('Safe Excel Merge',state.masterDB);
 state.masterDB=next;
 saveMasterDBToStorage();renderMasterDB();updateCategoryFilters();populateBuilderDropdown();
 cancel();
 alert('Applied locally: '+added+' new and '+updated+' updated. All other records were retained. Use Save to GitHub after checking the results.');
 return true;
}
function cancel(){
 pending=null;byId('preview')?.classList.add('hidden');
}
root.RagaExcelMerge={plan,merge,parseRow,importFile,apply,cancel,key};
})(window);
