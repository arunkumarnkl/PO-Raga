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
export function basicPreview(catalog,entries,format,meta={}){
 const session=basicMeal(format),items=[];
 if(!Array.isArray(entries)||!entries.length||entries.length>500)throw Error('Select between 1 and 500 dishes');
 for(const entry of entries){
  if(!basicCourses(format).includes(entry.course))throw Error('Select a compatible course');
  const item=createBuilderDish(catalog,entry.id,session,entry.course,items,'basic-'+(items.length+1));
  item.draftPrintFormats=[format];item.draftTagCopies={};items.push(item);
 }
 const snapshot={format:'ragasaan-event-v2',name:String(meta.title||'Quick Menu'),title:String(meta.title||''),date:String(meta.date||''),venue:String(meta.venue||''),sessions:[session],items};
 return {...validateRendererPreviewPackage({format:'po-raga-renderer-preview-v1',printApproval:false,sourceRevision:1,snapshot}),standaloneFormat:format};
}
export function mountBasicMenu({call,$,getProfile,can,w=window}){
 const d=w.document,host=$('menu-workspace');
 const el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const section=el('section');section.className='ops-work-panel';section.hidden=true;
 const hint=el('p','Quick menus without a Planning event. Local draft preview only; no database save or approved print output in this build.');hint.className='po-hint';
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
 const add=btn('Add selected dish'),preview=btn('Preview original format'),reset=btn('Clear menu');
 const status=el('p');status.setAttribute('role','status');const list=el('div');list.className='ops-work-grid';
 section.append(el('h3','Basic Menu Studio'),hint,fields,actions,status,list);host.querySelector('.ops-menu-original-entry')?.before(section);
 let catalog=[],entries=[],epoch=0,previous=fmt.value;
 const fill=(control,rows)=>{const before=control.value;control.replaceChildren();for(const [id,label] of rows){const o=el('option',label);o.value=id;control.append(o);}if(rows.some(r=>r[0]===before))control.value=before;};
 const update=()=>{const r=searchDraftCatalog(catalog,search.value);fill(pick,r.items.map(i=>[i.id,[i.name,i.category,i.subcategory].filter(Boolean).join(' · ')]));add.disabled=!pick.value;preview.disabled=!entries.length;status.textContent=r.total+' matching dishes · '+entries.length+' selected';};
 const render=()=>{list.replaceChildren();for(let i=0;i<entries.length;i++){const x=entries[i],dish=catalog.find(v=>v.id===x.id);if(!dish)continue;const row=el('div');row.className='ops-menu-meta';const info=el('span',dish.name+' · '+x.course+' · Declared: '+(dish.allergens.join(', ')||'No entries recorded — verify')+' · May contain: '+(dish.mayContain.join(', ')||'No entries recorded — verify'));const remove=el('button','Remove');remove.type='button';remove.addEventListener('click',()=>{entries.splice(i,1);render();});row.append(info,remove);list.append(row);}update();};
 const courses=()=>fill(course,basicCourses(fmt.value).map(c=>[c,c==='Other'?'General':c]));
 courses();fmt.addEventListener('change',()=>{if(entries.length&&!w.confirm('Change format and clear current selections?')){fmt.value=previous;return;}entries=[];previous=fmt.value;courses();render();});
 search.addEventListener('input',update);pick.addEventListener('change',update);
 add.addEventListener('click',()=>{try{const next=[...entries,{id:pick.value,course:course.value}];basicPreview(catalog,next,fmt.value);entries=next;render();}catch(e){status.textContent=e.message;}});
 reset.addEventListener('click',()=>{entries=[];render();});
 preview.addEventListener('click',async()=>{try{const data=basicPreview(catalog,entries,fmt.value,{title:title.value,date:date.value,venue:venue.value});preview.disabled=true;await openIntegratedRenderer(async()=>data,w,null,{returnLabel:'Return to Menu Studio',standalone:true});}catch(e){status.textContent=e.message;}finally{preview.disabled=!entries.length;}});
 async function refresh(){const token=++epoch;section.hidden=!basicMenuAccess(getProfile(),can,w.location.origin);catalog=[];entries=[];title.value='';date.value='';venue.value='';search.value='';render();if(section.hidden)return;status.textContent='Loading shared dish master…';try{const result=await call('/api/ops/menu/basic-catalog');if(token!==epoch)return;catalog=result.items||[];render();if(result.excluded)status.textContent+=' · '+result.excluded+' master entries require review';}catch(e){if(token===epoch)status.textContent=e.message||'Cannot load dish master';}}
 return {refresh};
}
