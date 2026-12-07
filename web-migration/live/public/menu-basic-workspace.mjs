import {validateRendererPreviewPackage} from './menu-renderer-preview-package.mjs';
import {createBuilderDish,searchDraftCatalog} from './menu-saved-draft.mjs';
import {openIntegratedRenderer} from './menu-renderer-direct.mjs';
import {menuOriginAllowed} from './menu-staging-origin.mjs';
export const BASIC_FORMATS=[['a4','A4 Menu'],['a4-live','Live Station'],['foldtags-grid','Fold Tags'],['canape-grid','Canapé Labels'],['a8-grid','A8 Tags'],['a6-grid','A6 Cards'],['half-a4','Table Menu Card']];
export function basicMenuAccess(profile,can,origin){
 return menuOriginAllowed(origin)&&!!profile&&(can(profile,'menuEvents','add')||can(profile,'eventSheets','edit'))&&(profile.role==='Admin'||profile.policyRole==='Admin'||profile.policyRole==='Planner'||profile.planningRole==='Planner'||profile.planningRole==='OPM');
}
export function basicMeal(format){
 if(!BASIC_FORMATS.some(f=>f[0]===format))throw Error('Choose a supported menu format');
 const serviceMode=format==='a4-live'?'Live Station':format==='canape-grid'?'Canapé':format==='half-a4'?'Plated Service':'Buffet';
 return {id:'basic-meal',name:format==='half-a4'?'Dinner':serviceMode==='Buffet'?'Quick Menu':serviceMode,serviceMode,time:'',courseServices:{}};
}
export function basicCourses(format){return format==='half-a4'?['Starter','Main Course','Dessert']:format==='a4-live'?['Live Station']:format==='canape-grid'?['Canapé']:['Other'];}
export function manualBasicDish(entry,session,items){
 const m=entry.manual,name=String(m?.name||'').trim(),id=String(entry.id||'');
 if(!name||name.length>180||/[<>\x00-\x1f]/.test(name)||!/^manual-basic-[a-z0-9-]{1,80}$/.test(id))throw Error('Enter a valid manual dish name');
 if(!['none','vegan','vegetarian'].includes(m.dietaryType)||!Array.isArray(m.allergens)||!Array.isArray(m.mayContain)||m.reviewed!==true)throw Error('Review the dietary and allergen declarations before adding the dish');
 if(items.some(i=>i.menuCourse===entry.course&&i.name.trim().toLowerCase()===name.toLowerCase()))throw Error('Dish already selected for this course');
 return {id,name,category:'Manual',subcategory:'',desc:String(m.desc||''),dietaryType:m.dietaryType,allergens:m.allergens,mayContain:m.mayContain,sessionId:session.id,menuCourse:entry.course};
}
export function moveBasicEntries(catalog,entries,indices,course,format){
 if(!indices.length||!basicCourses(format).includes(course))throw Error('Select dishes and a compatible category');
 const chosen=new Set(indices);const next=entries.map((e,i)=>chosen.has(i)?{...e,course}:e);basicPreview(catalog,next,format);return next;
}
export function basicPreview(catalog,entries,format,meta={}){
 const session=basicMeal(format),items=[];
 if(!Array.isArray(entries)||!entries.length||entries.length>500)throw Error('Select between 1 and 500 dishes');
 for(const entry of entries){
  if(!basicCourses(format).includes(entry.course))throw Error('Select a compatible course');
  const item=entry.manual?manualBasicDish(entry,session,items):createBuilderDish(catalog,entry.id,session,entry.course,items,'basic-'+(items.length+1));
  item.draftPrintFormats=[format];item.draftTagCopies={};if(entry.printCategory!==undefined)item.printCategory=entry.printCategory;items.push(item);
 }
 const snapshot={format:'ragasaan-event-v2',name:String(meta.title||'Quick Menu'),title:String(meta.title||''),date:String(meta.date||''),venue:String(meta.venue||''),sessions:[session],items};
 return {...validateRendererPreviewPackage({format:'po-raga-renderer-preview-v1',printApproval:false,sourceRevision:1,snapshot}),standaloneFormat:format};
}
export function mountBasicMenu({call,$,getProfile,can,w=window}){
 const d=w.document,host=$('menu-workspace');
 const el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const section=el('details');section.className='ops-work-panel';section.hidden=true;
 const hint=el('p','Quick menus without a Planning event. Local standalone draft; print a watermarked proof / PDF where enabled. No database save or approved event output.');hint.className='po-hint';
 const fields=el('div');fields.className='ops-work-fields';
 const field=(label,control)=>{const n=el('label',label);n.append(control);fields.append(n);return control;};
 const fmt=field('Print format',el('select'));for(const [id,label] of BASIC_FORMATS){const o=el('option',label);o.value=id;fmt.append(o);}
 const title=field('Menu title (optional)',el('input'));title.maxLength=180;
 const date=field('Date (optional)',el('input'));date.type='date';
 const venue=field('Venue (optional)',el('input'));venue.maxLength=180;
 const course=field('Course',el('select'));
 const search=field('Find dish',el('input'));search.type='search';search.placeholder='Dish, category or subcategory';
 const pick=field('Dish master',el('select'));
 const actions=el('div');actions.className='ops-work-actions';
 const btn=(text)=>{const b=el('button',text);b.type='button';actions.append(b);return b;};
 const add=btn('Add selected dish'),preview=btn('Preview & print draft / PDF'),reset=btn('Clear menu');
 const manual=el('details');manual.append(el('summary','+ Add manual dish'));
 const mf=el('div');mf.className='ops-work-fields';manual.append(mf);
 const input=(label,control)=>{const n=el('label',label);n.append(control);mf.append(n);return control;};
 const name=input('Dish name',el('input'));name.maxLength=180;
 const desc=input('Description (optional)',el('input'));desc.maxLength=500;
 const dietary=input('Dietary',el('select'));for(const [id,label] of [['none','No dietary claim'],['vegetarian','Vegetarian'],['vegan','Vegan']]){const o=el('option',label);o.value=id;dietary.append(o);}
 const allergens=input('Declared allergens (comma separated)',el('input')),may=input('May contain (comma separated)',el('input'));allergens.maxLength=800;may.maxLength=800;
 const reviewed=el('input');reviewed.type='checkbox';const reviewLabel=el('label',' I reviewed the ingredients and declarations. Blank does not establish absence.');reviewLabel.prepend(reviewed);manual.append(reviewLabel);
 const manualAdd=el('button','Add manual dish');manualAdd.type='button';manual.append(manualAdd);
 const labels=value=>[...new Set(value.split(',').map(x=>x.trim()).filter(Boolean))];
 let sequence=0;
 const selected=new Set(),bulk=el('div');bulk.className='ops-work-actions';
 const all=el('button','Select all'),none=el('button','Clear selection'),destination=el('select'),move=el('button','Change selected category');
 all.type=none.type=move.type='button';destination.setAttribute('aria-label','Move selected dishes to category');bulk.append(all,none,destination,move);
 const label=el('input');label.placeholder='Menu heading e.g. Dessert';label.maxLength=100;label.setAttribute('aria-label','Printed category heading');const applyHeading=el('button','Apply heading to selected');applyHeading.type='button';bulk.append(label,applyHeading);
 applyHeading.onclick=()=>{try{if(!selected.size)throw Error('Select dishes first');const next=entries.map((e,i)=>selected.has(i)?{...e,printCategory:label.value.trim()}:e);basicPreview(catalog,next,fmt.value);entries=next;selected.clear();render();}catch(e){status.textContent=e.message;}};
 all.onclick=()=>{entries.forEach((_,i)=>selected.add(i));render();};none.onclick=()=>{selected.clear();render();};
 move.onclick=()=>{try{entries=moveBasicEntries(catalog,entries,[...selected],destination.value,fmt.value);selected.clear();render();}catch(e){status.textContent=e.message;}};
 manualAdd.onclick=()=>{try{const entry={id:'manual-basic-'+(++sequence),course:course.value,manual:{name:name.value,desc:desc.value,dietaryType:dietary.value,allergens:labels(allergens.value),mayContain:labels(may.value),reviewed:reviewed.checked}};const next=[...entries,entry];basicPreview(catalog,next,fmt.value);entries=next;name.value=desc.value=allergens.value=may.value='';reviewed.checked=false;render();}catch(e){status.textContent=e.message;}};
 const status=el('p');status.setAttribute('role','status');const list=el('div');list.className='ops-work-grid';
 section.append(el('summary','Quick menu · Basic Menu Studio'),hint,fields,actions,manual,bulk,status,list);host.querySelector('.ops-menu-original-entry')?.before(section);
 let catalog=[],entries=[],epoch=0,previous=fmt.value;
 const fill=(control,rows)=>{const before=control.value;control.replaceChildren();for(const [id,label] of rows){const o=el('option',label);o.value=id;control.append(o);}if(rows.some(r=>r[0]===before))control.value=before;};
 const update=()=>{const r=searchDraftCatalog(catalog,search.value);fill(pick,r.items.map(i=>[i.id,[i.name,i.category,i.subcategory].filter(Boolean).join(' · ')]));add.disabled=!pick.value;preview.disabled=!entries.length;status.textContent=r.total+' matching dishes · '+entries.length+' selected';};
 const render=()=>{list.replaceChildren();fill(destination,basicCourses(fmt.value).map(c=>[c,c==='Other'?'General':c]));move.disabled=!selected.size;all.disabled=!entries.length;none.disabled=!selected.size;
 for(const category of basicCourses(fmt.value)){const group=entries.map((x,i)=>({x,i})).filter(r=>r.x.course===category);if(!group.length)continue;list.append(el('h4',category==='Other'?'General / Buffet items':category));
 for(const {x,i} of group){const dish=x.manual||catalog.find(v=>v.id===x.id);if(!dish)continue;const row=el('div');row.className='ops-menu-meta';const check=el('input');check.type='checkbox';check.checked=selected.has(i);check.setAttribute('aria-label','Select '+dish.name);check.onchange=()=>{if(check.checked)selected.add(i);else selected.delete(i);move.disabled=none.disabled=!selected.size;};const info=el('span',dish.name+' · '+(x.printCategory?x.printCategory+' · ':'')+(x.manual?'Manual · ':'')+'Declared: '+(dish.allergens.join(', ')||'No entries recorded — verify')+' · May contain: '+(dish.mayContain.join(', ')||'No entries recorded — verify'));const remove=el('button','Remove');remove.type='button';remove.onclick=()=>{entries.splice(i,1);selected.clear();render();};row.append(check,info,remove);list.append(row);}}update();};
 const courses=()=>fill(course,basicCourses(fmt.value).map(c=>[c,c==='Other'?'General':c]));
 courses();fmt.addEventListener('change',()=>{if(entries.length&&!w.confirm('Change format and clear current selections?')){fmt.value=previous;return;}entries=[];selected.clear();previous=fmt.value;courses();render();});
 search.addEventListener('input',update);pick.addEventListener('change',update);
 add.addEventListener('click',()=>{try{const next=[...entries,{id:pick.value,course:course.value}];basicPreview(catalog,next,fmt.value);entries=next;render();}catch(e){status.textContent=e.message;}});
 reset.addEventListener('click',()=>{if(entries.length&&!w.confirm('Clear this standalone menu?'))return;entries=[];selected.clear();render();});
 preview.addEventListener('click',async()=>{try{const data=basicPreview(catalog,entries,fmt.value,{title:title.value,date:date.value,venue:venue.value});preview.disabled=true;await openIntegratedRenderer(async()=>data,w,null,{returnLabel:'Return to Menu Studio',standalone:true,printStudio:true});}catch(e){status.textContent=e.message;}finally{preview.disabled=!entries.length;}});
 const linkedMenuAccessForBasic=()=>!$('ops-menu-design-workspace')?.hidden;
 async function refresh(){const token=++epoch;section.hidden=!basicMenuAccess(getProfile(),can,w.location.origin);catalog=[];entries=[];selected.clear();title.value='';date.value='';venue.value='';search.value='';render();section.open=!linkedMenuAccessForBasic();if(section.hidden)return;status.textContent='Loading shared dish master…';try{const result=await call('/api/ops/menu/basic-catalog');if(token!==epoch)return;catalog=result.items||[];render();if(result.excluded)status.textContent+=' · '+result.excluded+' master entries require review';}catch(e){if(token===epoch)status.textContent=e.message||'Cannot load dish master';}}
 return {refresh};
}
