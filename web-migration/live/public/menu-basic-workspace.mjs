import {validateRendererPreviewPackage} from './menu-renderer-preview-package.mjs';
import {createBuilderDish,normalizeSavedDraft} from './menu-saved-draft.mjs';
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
// Temporary menus reuse the exact Event Sheet menu-builder renderer. No Planning
// event, approval, warehouse demand or master record is created by this workflow.
export function basicInitialDraft({title,date='',venue='',meal,style,time=''}) {
 const mode=style==='course-buffet'?'Plated Service':style;
 const name=String(meal||'').trim(),heading=String(title||'').trim();
 if(!heading||!name||name.toLowerCase()==='reception')throw Error('Enter a menu title and meal session.');
 const sessions=[{id:'basic-meal',name,time,serviceMode:mode,courseServices:style==='course-buffet'?{'Starter':'Buffet','Main Course':'Buffet','Dessert':'Buffet'}:{},...(mode==='Multi Stations'?{stations:[{id:'station-1',name:'Station 1'}]}:{})}];
 return validateRendererPreviewPackage({format:'po-raga-renderer-preview-v1',printApproval:false,sourceRevision:1,snapshot:{format:'ragasaan-event-v2',name:heading,title:heading,date,venue,sessions,items:[]}},{allowEmpty:true});
}
export function mountBasicMenu({call,$,getProfile,can,w=window}){
 const d=w.document,host=$('ops-basic-menu-workspace'),path='/api/ops/menu/temporary';
 const el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const button=text=>{const b=el('button',text);b.type='button';return b;};
 const back=button('← Event Sheets'),studio=button('Open Menu Studio'),reload=button('Refresh saved Basic menus'),edit=button('Continue selected menu'),start=button('Start menu builder');
 const heading=el('h2','Basic Menu · menu creation');
 const hint=el('p','Independent menus use the same meal, serving style, course and dish editor as Event Sheet. Save the menu here, then use Menu Studio for design and printing.');hint.className='po-hint';
 const saved=el('select');saved.setAttribute('aria-label','Saved Basic menu');
 const tools=el('div');tools.className='ops-work-actions';tools.append(back,saved,edit,reload,studio);
 const fields=el('div');fields.className='ops-work-fields';
 const field=(label,control)=>{const n=el('label',label);n.append(control);fields.append(n);return control;};
 const title=field('Menu title',el('input'));title.maxLength=180;
 const date=field('Date (optional)',el('input'));date.type='date';
 const venue=field('Venue (optional)',el('input'));venue.maxLength=180;
 const meal=field('1 · Meal session',el('select'));
 const fill=(control,rows,placeholder)=>{control.replaceChildren();if(placeholder){const o=el('option',placeholder);o.value='';control.append(o);}for(const [id,label] of rows){const o=el('option',label);o.value=id;control.append(o);}};
 fill(meal,['Breakfast','Lunch','Hi Tea','Dinner','Late Night','Canapés','Other'].map(x=>[x,x]),'Choose meal');
 const custom=field('Custom meal name',el('input'));custom.maxLength=100;custom.closest('label').hidden=true;
 const style=field('2 · Serving style',el('select'));fill(style,[['Buffet','Buffet · single menu'],['course-buffet','Buffet · course-wise'],['Plated Service','Plated / mixed courses'],['Bowl Food','Bowl Food'],['Thali','Thali'],['Multi Stations','Multi Stations'],['Canapé','Canapé'],['Live Station','Live Station'],['Other','Other']],'Choose style');
 const time=field('Time (optional)',el('input'));time.type='time';
 const mount=el('div'),status=el('p');status.setAttribute('role','status');
 host.append(heading,hint,tools,fields,start,status,mount);
 let busy=false,epoch=0;
 const active=()=>!host.hidden&&basicMenuAccess(getProfile(),can,w.location.origin)&&can(getProfile(),'eventSheets');
 const close=()=>{const closer=mount.querySelector('[data-ops-close-editor]');if(closer){if(closer.disabled)return false;closer.click();}return !mount.firstElementChild;};
 const sync=()=>{custom.closest('label').hidden=meal.value!=='Other';style.disabled=!meal.value;start.disabled=busy||!title.value.trim()||!meal.value||!style.value||(meal.value==='Other'&&!custom.value.trim());edit.disabled=busy||!saved.value;studio.disabled=busy||!saved.value||$('open-menu-studio').hidden;reload.disabled=busy;};
 for(const n of [title,meal,custom,style,saved]){n.addEventListener('input',sync);n.addEventListener('change',sync);}
 async function loadList(){const token=++epoch,profile=getProfile();const selected=saved.value;try{const rows=await call(path);if(token!==epoch||!active()||getProfile()!==profile)return;fill(saved,(rows.menus||[]).map(x=>[x.id,x.title+' · r'+x.revision]),'Choose saved menu');if([...saved.options].some(o=>o.value===selected))saved.value=selected;status.textContent='Choose a saved menu or start a new one.';}catch(e){if(token===epoch&&active())status.textContent=e.message;}finally{sync();}}
 async function launch(id='',initial=null){
  if(!active()||busy||!close())return;
  busy=true;sync();const token=++epoch,profile=getProfile();
  const allowed=()=>active()&&epoch===token&&getProfile()===profile;
  let key=id,expected=0,menuTitle=initial?.snapshot.title||'Basic Menu';
  try{
   const catalogue=await call('/api/ops/menu/basic-catalog');if(!allowed())return;
   let draft=initial;
   if(key){const savedMenu=await call(path+'?id='+encodeURIComponent(key));if(!allowed())return;draft=savedMenu.draft;expected=savedMenu.revision;menuTitle=draft.snapshot.title||draft.snapshot.name;}
   await openIntegratedRenderer(async()=>{
    if(!allowed())throw Error('Basic menu selection changed.');
    if(key){const fresh=await call(path+'?id='+encodeURIComponent(key));if(!allowed()||fresh.revision!==expected)throw Error('Basic menu changed. Reopen it.');return {...fresh.draft,savedDraft:fresh.draft,draftRevision:expected,temporaryMenu:true,catalog:catalogue};}
    return {...draft,initialEmptyDraft:true,draftRevision:0,temporaryMenu:true,catalog:catalogue};
   },w,async(input,revision)=>{
    if(!allowed()||revision!==expected)throw Error('Basic menu revision changed.');
    const clean=normalizeSavedDraft(input),result=await call(path+(key?'?id='+encodeURIComponent(key):''),'POST',{expectedRevision:expected,draft:clean});
    if(!result?.ok||result.revision!==expected+1||!result.id)throw Error('Basic menu save failed.');
    key=result.id;expected=result.revision;menuTitle=clean.snapshot.title||clean.snapshot.name;
    let option=[...saved.options].find(o=>o.value===key);if(!option){option=el('option');option.value=key;saved.append(option);}option.textContent=menuTitle+' · r'+expected;saved.value=key;status.textContent='Basic menu saved. Open Menu Studio to design and print.';sync();return result;
   },{mount,menuBuildOnly:true,temporaryMenu:true,returnLabel:'Return to Basic menus'});
  }catch(e){if(allowed())status.textContent=e.message;}finally{busy=false;sync();}
 }
 start.onclick=()=>{try{const draft=basicInitialDraft({title:title.value,date:date.value,venue:venue.value,meal:meal.value==='Other'?custom.value:meal.value,style:style.value,time:time.value});void launch('',draft);}catch(e){status.textContent=e.message;}};
 edit.onclick=()=>{if(saved.value)void launch(saved.value);};
 reload.onclick=()=>{if(close())void loadList();};
 back.onclick=()=>{if(close())$('open-ops-event-sheet').click();};
 studio.onclick=()=>{if(!saved.value||!close())return;const target=$('open-menu-studio');if(!target.hidden){target.dataset.requestedTemporaryId=saved.value;target.click();}};
 sync();return {open:()=>{if(active()&&close())void loadList();}};
}
