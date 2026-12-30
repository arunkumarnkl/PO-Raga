import {saveNotice,errorPopup} from './save-notice.mjs';
import {validateRendererPreviewPackage} from '/menu-renderer-preview-package.mjs';
import {MAIN,PROTOCOL,validNonce,match,stagingProofAllowed,productionPrintAllowed,proofFormatEntry} from '/menu-renderer-direct.mjs';
import {prepareRendererDraft,mergeSavedMenuMeal,normalizeSavedDraft,draftDesigns,quickDesignPatch,buildDraftCatalog,searchDraftCatalog,builderCourses,builderCourseService,createBuilderDish,createManualBuilderDish,liveStationList,liveStationFor,changeDraftMeal,draftPrintPlan,reorderPrintItems,bulkMenuItems,AI_ART_FORMATS,validFramePng} from '/menu-saved-draft.mjs';
import {chooseMealFormats} from '/menu-master-defaults.mjs';
// All rendering uses the original functions, not a replacement print template.
const $=id=>document.getElementById(id);
const status=$('lab-status'),selector=$('lab-format'),output=$('po-raga-lab-output');
let active=null,editing=false,initialDesigns=null,linkedRevision=null,printReviewOnly=false;
let masterDefaults=null,savedBaseline=null,pendingDraft=null,pendingMeal="";
let hostWelcomeNote=null,workingPresentation=null;
let instructionBaseline=new Map(),instructionValues=new Map(),formattedInstructions=new Set(),pendingInstructions=[];
const instructionChanges=(onlyName=null)=>[...instructionValues].filter(([name,note])=>(onlyName===null||name===onlyName)&&note!==instructionBaseline.get(name)).map(([session,note])=>({session,note}));
const instructionsDirty=()=>instructionChanges().length>0;
let liveSave=false,liveTimer=null,liveFingerprint="",liveFailed=false;
let workspaceMode='',printStudio=false,menuBuildOnly=false,summaryOnly=false,draftProof=false,workingPrintReady=false,clientPreview=false;
const sharedFormats=(meal,native,course)=>chooseMealFormats(masterDefaults,meal,course,ragaInitialFormats(native,course));
const saveButton=$('lab-save-draft'),saveStatus=$('lab-save-status');
const saveMealButton=document.createElement('button');saveMealButton.type='button';saveMealButton.textContent='Save selected meal only';saveMealButton.hidden=true;saveButton.after(saveMealButton);
const workspace=$('lab-workspace'),editor=$('lab-editor'),toggle=$('lab-edit-toggle');
const summarySlot=$('lab-summary-editor-slot'),styleSlot=$('lab-style-editor-slot');
const summaryRail=document.querySelector('.summary-editor-rail'),styleControls=$('contextual-format-controls');
// Move native controls, retaining the original listeners and renderers.
if(summaryRail){const nativeDetails=document.createElement('details');nativeDetails.id='lab-native-details';const title=document.createElement('summary');title.textContent='Review or edit dish details & allergens';nativeDetails.append(title,summaryRail);summarySlot.append(nativeDetails);}
if(styleControls){
 const advanced=document.createElement('details');advanced.id='lab-advanced-design';
 const label=document.createElement('summary');label.textContent='Advanced design settings';
 advanced.append(label,styleControls);styleSlot.append(advanced);
}

// Basic/Pro are two views over the same original draft, not separate copies.
let designMode='basic';
const modeBar=document.createElement('div');modeBar.className='lab-mode-bar';
const button=(label)=>{const b=document.createElement('button');b.type='button';b.textContent=label;return b;};
const basic=button('Basic design'),pro=button('Pro design'),details=button('Edit menu details');
const quick=document.createElement('div');quick.id='lab-quick-design';
modeBar.append(basic,pro,details);styleSlot.prepend(modeBar,quick);
const controls=new Map();
const fields=[
 ['titleFontSize','Title size','number'],['dishNameFontSize','Dish size','number'],['allergenFontSize','Allergen size','number'],
 ['textColor','Text colour','color'],['borderColor','Border colour','color'],['borderStyle','Border style','select'],
 ['showDescription','Show descriptions','checkbox'],['autoFitText','Auto-fit text','checkbox']
];
for(const [key,label,type] of fields){
 const row=document.createElement('label');row.className='lab-quick-field';
 const name=document.createElement('span');name.textContent=label;
 const input=document.createElement(type==='select'?'select':'input');
 if(type==='select'){for(const value of ['double','solid','dashed','triple','none']){const opt=document.createElement('option');opt.value=value;opt.textContent=value;input.append(opt);}}
 else {input.type=type;if(type==='number'){input.min='10';input.max='72';input.step='1';}}
 input.setAttribute('aria-label',label);
 input.addEventListener('change',()=>{
  if(!active||!editing||selector.value==='summary'||designMode!=='basic')return;
  const value=type==='checkbox'?input.checked:type==='number'?(input.value===''?NaN:Number(input.value)):input.value;
  try{Object.assign(state.design,quickDesignPatch(selector.value,key,value));renderPreview();}
  catch(error){status.textContent='Design change not applied: '+error.message;}
  syncQuickDesign();
 });
 controls.set(key,{input,type});row.append(name,input);quick.append(row);
}
function syncQuickDesign(){
 if(selector.value==='summary')return;
 for(const [key,{input,type}] of controls){const value=state.design[key];if(type==='checkbox')input.checked=key==='autoFitText'?value!==false:value===true;else input.value=String(value??(type==='color'?'#000000':type==='number'?10:'double'));}
}
function chooseDesignMode(mode){designMode=mode;if(mode==='pro')renderContextualControls();showEditors();}
basic.addEventListener('click',()=>chooseDesignMode('basic'));
pro.addEventListener('click',()=>chooseDesignMode('pro'));
details.addEventListener('click',()=>{selector.value='summary';draw();});


// Linked draft builder: operates on existing Planning sections only.
// All selection data arrives through the authenticated parent handoff.
let dishCatalogue=[],catalogueExcluded=0;
const builder=document.createElement('section');builder.id='lab-dish-builder';
const heading=document.createElement('h3');heading.textContent='Build event menu';builder.append(heading);
const hint=document.createElement('p');hint.textContent='Select a meal, choose serving style and course, then add dishes from the master.';builder.append(hint);
const field=(label,control)=>{const wrap=document.createElement('label');wrap.className='lab-quick-field';const name=document.createElement('span');name.textContent=label;control.setAttribute('aria-label',label);wrap.append(name,control);builder.append(wrap);return control;};
const mealPick=field('Meal / section',document.createElement('select')),coursePick=field('Course',document.createElement('select')),servicePick=field('Course service',document.createElement('select'));
const dishSearch=field('Search dishes',document.createElement('input'));dishSearch.type='search';dishSearch.placeholder='Dish, category or subcategory';
const dishPick=field('Master dish',document.createElement('select'));
const count=document.createElement('p');count.setAttribute('role','status');builder.append(count);
const addDish=button('Add selected dish'),applyService=button('Apply course service');builder.append(addDish,applyService);summarySlot.prepend(builder);
const bulk=document.createElement('details');bulk.id='lab-bulk-menu';const bulkTitle=document.createElement('summary');bulkTitle.textContent='Selected dishes · bulk change';bulk.append(bulkTitle);
const selectedItems=new Set(),selectedRows=document.createElement('div'),bulkLabel=document.createElement('input');bulkLabel.placeholder='Printed heading e.g. Dessert';bulkLabel.maxLength=100;bulkLabel.setAttribute('aria-label','Printed category heading');
const selectAll=button('Select all'),clearAll=button('Clear selection'),bulkMove=button('Move to selected meal / course'),bulkHeading=button('Apply printed heading');
bulk.append(selectAll,clearAll,bulkLabel,bulkHeading,bulkMove,selectedRows);builder.append(bulk);
function refreshBulkRows(){
 selectedRows.replaceChildren();const ids=new Set(eventRecords.map(i=>i.eventUid));for(const id of selectedItems)if(!ids.has(id))selectedItems.delete(id);
 for(const item of eventRecords){const row=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=selectedItems.has(item.eventUid);check.onchange=()=>{if(check.checked)selectedItems.add(item.eventUid);else selectedItems.delete(item.eventUid);};row.append(check,document.createTextNode(' '+item.name+' · '+(eventSessions.find(m=>m.id===item.sessionId)?.name||'')+' · '+item.menuCourse+(item.printCategory?' · '+item.printCategory:'')));selectedRows.append(row);}
}
selectAll.onclick=()=>{eventRecords.forEach(i=>selectedItems.add(i.eventUid));refreshBulkRows();};clearAll.onclick=()=>{selectedItems.clear();refreshBulkRows();};
function applyBulk(move){if(!active||!editing||linkedRevision===null||printReviewOnly)return;try{const meal=move?baseMeal():null;if(move&&!mealReady(meal))throw Error('Choose the destination meal session and serving style before moving dishes');eventRecords=bulkMenuItems(eventRecords,[...selectedItems],meal,coursePick.value,move?undefined:bulkLabel.value,move&&coursePick.value==='Live Station'?liveStationPick.value:undefined);selectedItems.clear();onEventRecordsChanged();draw();refreshBuilder();count.textContent='Selected dishes updated. Save linked draft to retain the changes.';}catch(e){count.textContent=e.message;}}
bulkMove.onclick=()=>applyBulk(true);bulkHeading.onclick=()=>applyBulk(false);
const fill=(select,rows,selected=select.value)=>{select.replaceChildren();for(const [id,label] of rows){const opt=document.createElement('option');opt.value=id;opt.textContent=label;select.append(opt);}if(rows.some(row=>row[0]===selected))select.value=selected;};
const baseMeal=()=>active?.snapshot.sessions.find(s=>s.id===mealPick.value);
const mealReady=meal=>!!meal?.id&&!!meal?.name?.trim()&&!!meal?.serviceMode;
const setupMessage=document.createElement('p');setupMessage.className='lab-meal-required';setupMessage.setAttribute('role','status');
const setupButton=button('Set meal time & serving type');setupButton.className='lab-meal-required-button';
mealPick.closest('label').after(setupMessage,setupButton);
setupButton.onclick=()=>{if(!active||!baseMeal())return;manageMeal.value=mealPick.value;refreshMealControls();mealBox.open=true;mealBox.scrollIntoView({block:'nearest'});mealTime.focus();};
function updateMealGate(){
 const meal=baseMeal(),ready=mealReady(meal);
 setupMessage.textContent=ready?meal.name+' · '+(eventSessions.find(m=>m.id===meal.id)?.time||meal.time||'Time not set')+' · '+meal.serviceMode:'Choose a meal and serving style.';
 setupButton.textContent='Meal timing / stations';
 dishSearch.disabled=!ready;dishPick.disabled=!ready;
 resultList.hidden=!ready;
 if(!ready)addDish.disabled=true;
 return ready;
}

const mealChips=document.createElement('div'),courseChips=document.createElement('div');
mealChips.className=courseChips.className='lab-chip-row';mealChips.setAttribute('role','group');mealChips.setAttribute('aria-label','Meal sections');courseChips.setAttribute('role','group');courseChips.setAttribute('aria-label','Courses and stations');
mealPick.closest('label').after(mealChips);coursePick.closest('label').after(courseChips);
mealPick.closest('label').hidden=true;coursePick.closest('label').hidden=true;dishPick.closest('label').hidden=true;addDish.hidden=true;
const resultList=document.createElement('div');resultList.className='lab-search-results';resultList.setAttribute('aria-label','Matching master dishes');
const mealStyle=document.createElement('select');mealStyle.setAttribute('aria-label','Meal serving style');
const styleRow=document.createElement('label');styleRow.className='lab-quick-field';styleRow.append('Serving style',mealStyle);
mealChips.after(styleRow,setupMessage,setupButton,courseChips);
const serviceBar=document.createElement('div');serviceBar.className='lab-course-service';courseChips.after(serviceBar);serviceBar.append(servicePick.closest('label'),applyService);
const liveStationBar=document.createElement('div');liveStationBar.className='lab-action-row';liveStationBar.hidden=true;serviceBar.after(liveStationBar);
const liveStationPick=document.createElement('select');liveStationPick.setAttribute('aria-label','Choose Live Station');
const liveStationName=document.createElement('input');liveStationName.type='text';liveStationName.maxLength=100;liveStationName.placeholder='Station name';liveStationName.setAttribute('aria-label','Live Station name');
const addLiveStation=button('+ Add Live Station'),renameLiveStation=button('Rename'),removeLiveStation=button('×');
removeLiveStation.setAttribute('aria-label','Remove empty Live Station');renameLiveStation.setAttribute('aria-label','Rename Live Station');
liveStationBar.append(liveStationPick,liveStationName,addLiveStation,renameLiveStation,removeLiveStation);
const chosenLiveStation=new Map();
function refreshLiveStations(){
 const meal=baseMeal(),isLive=coursePick.value==='Live Station'&&liveStationList(meal).length>0;
 liveStationBar.hidden=!isLive;if(!isLive)return;
 const list=liveStationList(meal),selected=chosenLiveStation.get(meal.id);
 fill(liveStationPick,list.map(st=>[st.id,st.name]),selected);
 chosenLiveStation.set(meal.id,liveStationPick.value);
 liveStationName.value=list.find(st=>st.id===liveStationPick.value)?.name||'';
 const editable=editing&&linkedRevision!==null&&!printReviewOnly;
 addLiveStation.disabled=renameLiveStation.disabled=!editable;
 removeLiveStation.disabled=!editable||list.length<=1||eventRecords.some(i=>i.sessionId===meal.id&&i.menuCourse==='Live Station'&&liveStationFor(i,meal)===liveStationPick.value);
}
function editLiveStation(type){
 if(!editing||linkedRevision===null||printReviewOnly||!baseMeal()||coursePick.value!=='Live Station')return;
 const meal=baseMeal(),list=liveStationList(meal),id=type==='add-live-station'?eventUid():liveStationPick.value;
 let name=liveStationName.value.trim();
 if(type==='add-live-station'){
  let n=list.length+1;while(list.some(st=>st.name.toLowerCase()===('Live Station '+n).toLowerCase()))n++;
  name='Live Station '+n;
 }
 try{
  const result=changeDraftMeal(active,eventSnapshot(),state.designs,{type,id,mealId:meal.id,name});
  active.snapshot=structuredClone(result.snapshot);eventSessions=structuredClone(result.snapshot.sessions);eventRecords=structuredClone(result.snapshot.items);
  chosenLiveStation.set(meal.id,type==='remove-live-station'?liveStationList(active.snapshot.sessions.find(s=>s.id===meal.id))[0].id:id);
  selectedItems.clear();updateSessionPicker();onEventRecordsChanged();draw();refreshBuilder();
  liveStationName.focus();liveStationName.select();count.textContent='Live Stations updated. Save & sync the menu to retain changes.';
 }catch(error){count.textContent=error.message;}
}
liveStationPick.onchange=()=>{const meal=baseMeal();if(meal)chosenLiveStation.set(meal.id,liveStationPick.value);refreshLiveStations();updateBuilderSearch();};
addLiveStation.onclick=()=>editLiveStation('add-live-station');
renameLiveStation.onclick=()=>editLiveStation('edit-live-station');
removeLiveStation.onclick=()=>editLiveStation('remove-live-station');
const compactMenu=document.createElement('section');compactMenu.id='lab-compact-menu';compactMenu.hidden=true;builder.before(compactMenu);
const legacyMenu=document.createElement('details');legacyMenu.id='lab-advanced-menu';const legacyTitle=document.createElement('summary');legacyTitle.textContent='Advanced menu tools';legacyMenu.append(legacyTitle);builder.before(legacyMenu);
const cardPickers=new Map();let compactMealFilter='',compactSelectMode=false;
 // Anchor editor popovers to their actual trigger rather than a scaled print canvas.
 function positionCompactDropdowns(){
  for(const details of compactMenu.querySelectorAll('details[open]')){
   const trigger=details.querySelector(':scope > summary'),panel=details.querySelector(':scope > .lab-card-picker-panel,:scope > .lab-card-dish-fields,:scope > p');
   if(!trigger||!panel)continue;
   const r=trigger.getBoundingClientRect(),width=Math.min(310,Math.max(0,window.innerWidth-16));
   panel.style.position='fixed';panel.style.width=width+'px';panel.style.maxHeight='none';
   const height=panel.scrollHeight,below=window.innerHeight-r.bottom-8,above=r.top-8,up=below<Math.min(height,180)&&above>below,available=Math.max(0,up?above:below);
   panel.style.maxHeight=available+'px';panel.style.overflowY='auto';
   panel.style.left=Math.max(8,Math.min(r.right-width,window.innerWidth-width-8))+'px';panel.style.right='auto';
   panel.style.top=Math.max(4,up?r.top-4-Math.min(height,available):r.bottom+4)+'px';
  }
 }
 compactMenu.addEventListener('toggle',e=>{if(e.target.matches('details[open]')){for(const other of compactMenu.querySelectorAll('details[open]'))if(other!==e.target&&!other.contains(e.target)&&!e.target.contains(other))other.open=false;positionCompactDropdowns();}},true);
 window.addEventListener('resize',positionCompactDropdowns);
 window.addEventListener('scroll',positionCompactDropdowns,{passive:true});

const cEl=(tag,txt)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;return n;};
const cButton=(symbol,label,handler)=>{const b=button(symbol);b.className='lab-card-icon';b.title=label;b.setAttribute('aria-label',label);b.onclick=handler;return b;};
const cInput=(type,label,value)=>{const n=cEl('input');n.type=type;n.value=value||'';n.setAttribute('aria-label',label);return n;};
const cSelect=(label,rows,value)=>{const n=cEl('select');n.setAttribute('aria-label',label);fill(n,rows,value);return n;};
const cHelp=note=>{const d=cEl('details'),h=cEl('summary','?');d.className='lab-card-help';h.setAttribute('aria-label','Menu help');d.append(h,cEl('p',note));return d;};
const compactEditable=()=>!!active&&editing&&linkedRevision!==null&&!printReviewOnly;
function compactChanged(){onEventRecordsChanged();draw();refreshBuilder();}
function compactStructure(meal,action){
 if(!compactEditable())return false;
 try{
  const result=changeDraftMeal(active,eventSnapshot(),state.designs,{mealId:meal.id,...action});
  active.snapshot=structuredClone(result.snapshot);eventSessions=structuredClone(result.snapshot.sessions);eventRecords=structuredClone(result.snapshot.items);
  selectedItems.clear();if(!eventSessions.some(m=>m.id===currentBuilderSession))currentBuilderSession=eventSessions[0].id;updateSessionPicker();compactChanged();publishTimingPreview();return true;
 }catch(error){saveStatus.textContent=error.message;return false;}
}
function compactStyle(meal,value){
 if(!compactEditable())return;
 mealPick.value=meal.id;updateBuilderCourses();mealStyle.value=value;mealStyle.dispatchEvent(new Event('change'));
 renderCompactMenu();
}
function automaticDinner(meal){
 return meal.name.trim().toLowerCase()==="dinner"&&mealStyleValue(meal)==="Plated Service";
}
function dinnerCourseStart(times={}){
 return ["Starter","Main Course","Dessert"].map(k=>times[k]).find(Boolean)||"";
}
function compactTiming(meal,course,value){
 if(!compactEditable())return;
 const native=eventSessions.find(m=>m.id===meal.id);if(!native)return;
 if(course){native.courseTimes={...(native.courseTimes||{}),[course]:value};}else native.time=value;
 if(course&&automaticDinner(meal))native.time=dinnerCourseStart(native.courseTimes);
 compactChanged();
}
function compactCourseStyle(meal,course,value){
 if(!compactEditable())return;
 try{
  const current=active.snapshot.sessions.find(m=>m.id===meal.id),native=eventSessions.find(m=>m.id===meal.id);if(!current||!native)throw Error('Meal unavailable');
  const next=builderCourseService(current,course,value);current.courseServices=next.courseServices;native.courseServices={...next.courseServices};
  for(const item of eventRecords.filter(i=>i.sessionId===meal.id&&i.menuCourse===course))Object.assign(item,draftPrintPlan(item,current,sharedFormats(current,native,course)));
  compactChanged();
 }catch(error){saveStatus.textContent=error.message;renderCompactMenu();}
}
function compactAddDish(meal,course,station,id){
 if(!compactEditable())return;
 try{
  const current=active.snapshot.sessions.find(m=>m.id===meal.id),native=eventSessions.find(m=>m.id===meal.id);
  if(!mealReady(current)||!native)throw Error('Choose a meal and serving style first');
  const item=createBuilderDish(dishCatalogue,id,current,course,eventRecords,eventUid(),station?.id);
  if(!state.masterDB.some(x=>x.id===item.id))state.masterDB.push(structuredClone(dishCatalogue.find(x=>x.id===item.id)));
  item.printFormats=sharedFormats(current,native,course);Object.assign(item,draftPrintPlan(item,current,item.printFormats));
  cardPickers.clear();eventRecords.push(item);compactChanged();
 }catch(error){saveStatus.textContent=error.message;}
}
function compactDishEditor(item,items){
 const details=cEl('details');details.className='lab-card-dish-edit';const trigger=cEl('summary','✎');trigger.title='Edit '+item.name;trigger.setAttribute('aria-label','Edit '+item.name);details.append(trigger);
 const fields=cEl('div');fields.className='lab-card-dish-fields';const name=cInput('text','Dish name',item.name);name.maxLength=180;
 const dietary=cSelect('Dietary declaration',[['none','Not specified'],['vegetarian','Vegetarian'],['vegan','Vegan']],item.dietaryOverride||item.dietaryType||'none');
 const description=cEl('textarea');description.value=item.desc||'';description.maxLength=3000;description.rows=2;description.setAttribute('aria-label','Dish description');
 const declaration=cEl('div');declaration.innerHTML=ragaTickMarkup(item.eventUid,'allergens',item.allergens,'compact')+ragaTickMarkup(item.eventUid,'mayContain',item.mayContain,'compact');
 const apply=cButton('✓','Apply event-only dish changes',()=>{
  if(!compactEditable())return;
  const current=eventRecords.find(i=>i.eventUid===item.eventUid);if(!current)return;
  if(!name.value.trim()){saveStatus.textContent='Enter a dish name';return;}
  const selected=key=>[...declaration.querySelectorAll('[data-raga-uk14-group="'+key+'"] input:checked')].map(x=>x.value);
  const updated={...current,name:name.value.trim(),desc:description.value,dietaryType:dietary.value,dietaryOverride:dietary.value,allergens:selected('allergens'),mayContain:selected('mayContain')};
  try{const snapshot=eventSnapshot();normalizeSavedDraft({sourceRevision:active.sourceRevision,snapshot:{...snapshot,items:snapshot.items.map(i=>i.eventUid===item.eventUid?updated:i)},designs:state.designs},{allowEmpty:true});Object.assign(current,updated);compactChanged();}catch(error){saveStatus.textContent=error.message;}
 });
 const order=cEl('div');order.className='lab-card-order';const index=items.indexOf(item);
 for(const [label,delta] of [['↑',-1],['↓',1]]){const move=cButton(label,(delta<0?'Move up ':'Move down ')+item.name,()=>{if(compactEditable()){eventRecords=reorderPrintItems(eventRecords,item.eventUid,items[index+delta].eventUid);compactChanged();}});move.disabled=!items[index+delta];order.append(move);}
 fields.append(name,dietary,description,declaration,apply,order);details.append(fields);return details;
}
function compactPicker(meal,course,station,items,key){
 const details=cEl('details');details.className='lab-card-picker';const title=cEl('summary','+');title.title='Add dish';title.setAttribute('aria-label','Add dish to '+(station?.name||course)+' · '+meal.name);details.append(title);
 const saved=cardPickers.get(key)||{open:false,query:'',category:''};details.open=saved.open;
 const panel=cEl('div');panel.className='lab-card-picker-panel';
 const search=cInput('search','Search and select dish',saved.query);search.placeholder='Search or select dish…';search.autocomplete='off';search.setAttribute('role','combobox');search.setAttribute('aria-autocomplete','list');search.setAttribute('aria-expanded','true');
 const category=cSelect('Dish category',[['','All categories'],...[...new Set(dishCatalogue.map(d=>d.category).filter(Boolean))].sort().map(c=>[c,c])],saved.category||'');
 const results=cEl('div');results.className='lab-instant-dish-results';results.id='dish-results-'+eventUid();results.setAttribute('role','listbox');search.setAttribute('aria-controls',results.id);
 const count=cEl('small');count.setAttribute('aria-live','polite');let matches=[],selected=-1;
 const master=cEl('div'),manual=cEl('div');manual.className='lab-manual-dish-form';manual.hidden=true;
 const switcher=cEl('div');switcher.className='lab-dish-picker-tabs';const masterBtn=button('Select from master'),manualBtn=button('+ Manual entry');masterBtn.setAttribute('aria-pressed','true');manualBtn.setAttribute('aria-pressed','false');switcher.append(masterBtn,manualBtn);
 const name=cInput('text','Manual dish name','');name.maxLength=180;name.placeholder='Dish name *';
 const desc=cEl('textarea');desc.rows=2;desc.maxLength=3000;desc.placeholder='Description (optional)';desc.setAttribute('aria-label','Dish description');
 const dietary=cSelect('Dietary type',[['none','Not specified'],['vegetarian','Vegetarian'],['vegan','Vegan']],'none');
 const declaration=cEl('div');declaration.className='lab-manual-declarations';const uid=eventUid();declaration.innerHTML=ragaTickMarkup(uid,'allergens',[],'compact')+ragaTickMarkup(uid,'mayContain',[],'compact');
 const checked=(label)=>{const wrap=cEl('label'),input=cEl('input');input.type='checkbox';wrap.append(input,document.createTextNode(' '+label));return {wrap,input};};
 const reviewed=checked('I have reviewed the allergen and dietary declarations'),request=checked('Flag for master database review');
 const error=cEl('small');error.className='lab-manual-error';error.setAttribute('role','alert');
 const add=button('Add manual dish');add.onclick=()=>{
  if(!compactEditable())return;
  try{
   const current=active.snapshot.sessions.find(m=>m.id===meal.id),native=eventSessions.find(m=>m.id===meal.id);
   if(!mealReady(current)||!native)throw Error('Choose a meal and serving style first');
   const chosen=k=>[...declaration.querySelectorAll('[data-raga-uk14-group="'+k+'"] input:checked')].map(x=>x.value);
   const item=createManualBuilderDish({name:name.value,desc:desc.value,dietaryType:dietary.value,allergens:chosen('allergens'),mayContain:chosen('mayContain'),reviewed:reviewed.input.checked,masterReview:request.input.checked},current,course,eventRecords,eventUid(),station?.id);
   item.printFormats=sharedFormats(current,native,course);Object.assign(item,draftPrintPlan(item,current,item.printFormats));
   cardPickers.delete(key);eventRecords.push(item);compactChanged();
  }catch(e){error.textContent=e.message;}
 };
 const resetReview=()=>{reviewed.input.checked=false;};for(const node of [name,desc,dietary,declaration])node.addEventListener('input',resetReview);declaration.addEventListener('change',resetReview);
 manual.append(name,dietary,desc,declaration,reviewed.wrap,request.wrap,cEl('small','Event only. A review flag does not publish a master record. Empty declarations do not confirm allergen-free status.'),add,error);
 function selectMode(isManual){manual.hidden=!isManual;master.hidden=isManual;masterBtn.setAttribute('aria-pressed',String(!isManual));manualBtn.setAttribute('aria-pressed',String(isManual));if(isManual){if(!name.value)name.value=search.value.trim();name.focus();}else search.focus();positionCompactDropdowns();}
 masterBtn.onclick=()=>selectMode(false);manualBtn.onclick=()=>selectMode(true);
 function choose(index){const dish=matches[index];if(!dish)return;cardPickers.delete(key);compactAddDish(meal,course,station,dish.id);}
 function highlight(){[...results.children].forEach((row,i)=>row.setAttribute('aria-selected',String(i===selected)));const row=results.children[selected];if(row){search.setAttribute('aria-activedescendant',row.id);row.scrollIntoView({block:'nearest'});}else search.removeAttribute('aria-activedescendant');}
 function update(){
  const found=searchDraftCatalog(dishCatalogue.filter(d=>(!category.value||d.category===category.value)&&!items.some(i=>i.id===d.id)),search.value);matches=found.items;selected=-1;results.replaceChildren();
  for(const [i,d] of matches.entries()){const row=button('');row.className='lab-instant-dish-option';row.id=results.id+'-'+i;row.setAttribute('role','option');row.setAttribute('aria-selected','false');row.tabIndex=-1;row.append(cEl('strong',d.name),cEl('small',[d.category,d.subcategory].filter(Boolean).join(' · ')));row.onclick=()=>choose(i);results.append(row);}
  count.textContent=found.total?matches.length+' of '+found.total+' matches · select a dish to add':'No matching dishes. Use Manual entry for a new dish.';
  cardPickers.set(key,{open:details.open,query:search.value,category:category.value});
  if(details.open)positionCompactDropdowns();
 }
 search.oninput=category.onchange=update;
 search.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();details.open=false;title.focus();return;}if(!matches.length)return;if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();selected=e.key==='ArrowDown'?Math.min(matches.length-1,selected+1):Math.max(0,selected-1);highlight();}else if(e.key==='Enter'){e.preventDefault();if(selected>=0||matches.length===1)choose(selected>=0?selected:0);}};
 details.addEventListener('toggle',()=>{cardPickers.set(key,{open:details.open,query:search.value,category:category.value});if(details.open&&!manual.hidden)name.focus();else if(details.open)search.focus();});
 master.append(category,search,results,count);panel.append(switcher,master,manual);details.append(panel);update();return details;
}
function compactGroup(card,meal,native,course,station,number){
 const title=station?.name||(course==='Other'?'Single Menu':course==='Canapé'?'Canapés':course.startsWith('station:')?(meal.stations?.find(st=>'station:'+st.id===course)?.name||course):course);
 const items=eventRecords.filter(i=>i.sessionId===meal.id&&i.menuCourse===course&&(!station||liveStationFor(i,meal)===station.id));
 const section=cEl('section');section.className='lab-card-course';const heading=cEl('div');heading.className='summary-course-heading lab-card-course-head';
 const name=cEl('strong',title);heading.append(name);
 if(course.startsWith('station:')){const st=meal.stations?.find(x=>'station:'+x.id===course);if(st){const field=cInput('text','Buffet station name',st.name);field.maxLength=100;const remove=cButton('×','Remove empty '+st.name,()=>compactStructure(meal,{type:'remove-station',id:st.id}));remove.disabled=items.length>0||meal.stations.length<=1;heading.append(compactTools('⋯','Manage '+st.name,[field,cButton('✓','Rename buffet station',()=>compactStructure(meal,{type:'edit-station',id:st.id,name:field.value})),remove]));}}
 if(meal.serviceMode==='Plated Service'&&namedCourses.includes(course)){
  const style=cSelect(title+' serving type',['Plated Service','Buffet','Bowl Food','Thali'].map(v=>[v,v]),meal.courseServices?.[course]||'Plated Service');style.onchange=()=>compactCourseStyle(meal,course,style.value);heading.append(style);
 }
 if(meal.serviceMode==='Plated Service'&&!station&&!course.startsWith('station:')){
  const time=cInput('time',title+' time',native.courseTimes?.[course]);time.onchange=()=>compactTiming(meal,course,time.value);heading.append(time);
 }
 if(station){
  const edit=cEl('details');edit.className='lab-card-help';const trigger=cEl('summary','✎');trigger.setAttribute('aria-label','Rename '+station.name);
  const field=cInput('text','Live Station name',station.name);field.maxLength=100;
  const box=cEl('div');box.className='lab-card-picker-panel';box.append(field,cButton('✓','Save station name',()=>compactStructure(meal,{type:'edit-live-station',id:station.id,name:field.value})));
  edit.append(trigger,box);heading.append(edit);
  const remove=cButton('×','Remove empty '+station.name,()=>compactStructure(meal,{type:'remove-live-station',id:station.id}));remove.disabled=items.length>0||liveStationList(meal).length<=1;heading.append(remove);
 }
 const key=JSON.stringify([meal.id,course,station?.id||'']);heading.append(compactPicker(meal,course,station,items,key));section.append(heading);
 if(items.length){
  // Use the actual Kitchen Summary row renderer, including the allergen/dietary wording.
  const nativeRows=cEl('div');nativeRows.innerHTML=summaryBox(native,items.map(item=>({item,sl:++number.value})));
  const rows=[...nativeRows.querySelectorAll('.summary-item-row')];
  items.forEach((item,index)=>{
   const row=rows[index]||cEl('div',item.name);row.classList.add('lab-card-dish');
   const tools=cEl('span');tools.className='lab-card-dish-actions';tools.append(compactDishEditor(item,items),cButton('×','Remove '+item.name,()=>{if(compactEditable()){removeEventRecord(item.eventUid);draw();refreshBuilder();}}));if(compactSelectMode){const check=cInput('checkbox','Select '+item.name,'');check.checked=selectedItems.has(item.eventUid);check.onchange=()=>{if(check.checked)selectedItems.add(item.eventUid);else selectedItems.delete(item.eventUid);renderCompactMenu();};tools.prepend(check);}if(item.category==='Manual'){const mark=cEl('small',item.subcategory==='Master review requested'?'Manual · master review requested':'Manual · event only');mark.className='lab-manual-dish-marker';row.append(mark);}row.append(tools);section.append(row);
  });
 }else section.append(cEl('small','No dishes selected'));
 card.append(section);
}
function compactTools(label,accessible,fields){
 const d=cEl('details'),trigger=cEl('summary',label),panel=cEl('div');d.className='lab-card-help';trigger.setAttribute('aria-label',accessible);trigger.title=accessible;panel.className='lab-card-picker-panel';panel.append(...fields);d.append(trigger,panel);return d;
}
function compactMealTools(meal,native){
 const name=cInput('text','Meal session name',meal.name);name.maxLength=100;
 const update=cButton('✓','Rename meal',()=>compactStructure(meal,{type:'edit-meal',id:meal.id,name:name.value,mode:meal.serviceMode,time:native.time||'',reassign:true}));
 const remove=cButton('×','Remove empty meal',()=>compactStructure(meal,{type:'remove-meal',id:meal.id}));
 remove.disabled=active.snapshot.sessions.length<=1||eventRecords.some(i=>i.sessionId===meal.id);
 return compactTools('⋯','Manage '+meal.name,[name,update,remove]);
}
function compactNewMeal(meal){
 const name=cInput('text','New meal name','');name.placeholder='Meal session name';name.maxLength=100;
 const mode=cSelect('New meal serving style',['Buffet','Plated Service','Thali','Bowl Food','Multi Stations','Live Station','Other'].map(v=>[v,v]),'Buffet'),time=cInput('time','New meal time','');
 const save=cButton('✓','Add meal',()=>{const id=eventUid();if(compactStructure(meal,{type:'add-meal',id,name:name.value,mode:mode.value,time:time.value})){compactMealFilter=id;renderCompactMenu();}});
 return compactTools('+','Add new meal',[name,mode,time,save]);
}
function compactBulkBar(meals,visible){
 const bar=cEl('div');bar.className='lab-compact-bulk';const count=cEl('strong',selectedItems.size+' selected');
 const select=cButton('All','Select visible dishes',()=>{const ids=new Set(visible.map(m=>m.id));eventRecords.filter(i=>ids.has(i.sessionId)).forEach(i=>selectedItems.add(i.eventUid));renderCompactMenu();});
 const clear=cButton('Clear','Clear selection',()=>{selectedItems.clear();renderCompactMenu();});
 const meal=cSelect('Move to meal',meals.map(m=>[m.id,m.name]),meals[0]?.id),course=cSelect('Move to course',[]),station=cSelect('Move to Live Station',[]),heading=cInput('text','Printed category heading','');heading.placeholder='Printed category heading';heading.maxLength=100;
 const target=()=>meals.find(m=>m.id===meal.value);
 const update=()=>{fill(course,builderCourses(target()).map(c=>[c,c.startsWith('station:')?target().stations?.find(st=>'station:'+st.id===c)?.name||c:c]));fill(station,liveStationList(target()).map(st=>[st.id,st.name]));station.hidden=course.value!=='Live Station';};meal.onchange=update;course.onchange=()=>{station.hidden=course.value!=='Live Station';};update();
 const apply=(move)=>{try{eventRecords=bulkMenuItems(eventRecords,[...selectedItems],move?target():null,move?course.value:undefined,move?undefined:heading.value,move&&course.value==='Live Station'?station.value:undefined);selectedItems.clear();compactChanged();}catch(e){saveStatus.textContent=e.message;}};
 const move=cButton('Move','Move selected dishes',()=>apply(true)),rename=cButton('Apply','Apply printed category heading',()=>apply(false));move.disabled=rename.disabled=!selectedItems.size;
 const format=cSelect('Tag format',[...tagFormatsForPrint].map(f=>[f,formatLabels[f]]),'a8-grid');
 const copies=cSelect('Copies per selected dish',[1,2,3,4].map(n=>[String(n),n+' per dish']),'1');
 const message=cEl('span');message.setAttribute('role','status');
 const assign=cButton('Apply copies','Apply tag copies to selected dishes',()=>{
  if(!compactEditable())return;
  try{
   const updates=[];
   for(const item of eventRecords.filter(i=>selectedItems.has(i.eventUid))){
    const meal=meals.find(m=>m.id===item.sessionId),native=eventSessions.find(m=>m.id===item.sessionId);
    if(!meal||!native||!ragaAllowedFormats(native,item.menuCourse).includes(format.value))throw Error(item.name+' cannot use '+formatLabels[format.value]+'. Deselect it and try again.');
    const formats=[...new Set([...(item.draftPrintFormats??sharedFormats(meal,native,item.menuCourse)),format.value])];
    const plan=draftPrintPlan(item,meal,formats,{...item.draftTagCopies,[format.value]:Number(copies.value)});
    updates.push({item,plan});
   }
   for(const {item,plan} of updates)Object.assign(item,plan);
   compactChanged();
   saveStatus.textContent=updates.length+' dishes · '+formatLabels[format.value]+' × '+copies.value+' each. Sync & Save to keep changes.';
  }catch(error){message.textContent=error.message;}
 });
 for(const action of [move,rename,assign,select,clear])action.classList.remove('lab-card-icon');
 assign.disabled=!selectedItems.size;
 bar.append(count,select,clear,meal,course,station,move,heading,rename,format,copies,assign,message);return bar;

}
function renderCompactMenu(){
 if(!menuBuildOnly||!compactEditable()){compactMenu.hidden=true;return;}
 compactMenu.hidden=false;compactMenu.replaceChildren();
 const rank=name=>{const n=String(name||'').toLowerCase();return n.includes('breakfast')?0:n.includes('lunch')?1:/hi.?tea|high.?tea|afternoon.?tea/.test(n)?2:n.includes('reception')?3:n.includes('dinner')?4:n.includes('late night')?5:6;};
 const meals=active.snapshot.sessions.slice().sort((a,b)=>rank(a.name)-rank(b.name));
 if(!meals.some(m=>m.id===compactMealFilter))compactMealFilter='';
 const tabs=cEl('nav');tabs.className='lab-card-meal-tabs';tabs.setAttribute('aria-label','Filter meal sessions');
 for(const [id,label] of [['','All meals'],...meals.map(m=>[m.id,m.name])]){
  const b=button(label);b.setAttribute('aria-pressed',String(id===compactMealFilter));b.onclick=()=>{compactMealFilter=id;cardPickers.clear();renderCompactMenu();};tabs.append(b);
 }
 if(meals.length)tabs.append(compactNewMeal(meals[0]));const selection=button(compactSelectMode?'Done selecting':'Select dishes');selection.setAttribute('aria-pressed',String(compactSelectMode));selection.onclick=()=>{compactSelectMode=!compactSelectMode;if(!compactSelectMode)selectedItems.clear();renderCompactMenu();};tabs.append(selection);
 tabs.append(cHelp('Choose dishes, timings and serving styles. Edits are event-specific; master records are unchanged. Print layouts are available separately in Event Sheet Documents and Menu Studio.'));
 compactMenu.append(tabs);
 const visible=compactMealFilter?meals.filter(m=>m.id===compactMealFilter):meals,number={value:0};if(compactSelectMode&&meals.length)compactMenu.append(compactBulkBar(meals,visible));const all=cEl('div');all.className='lab-card-pages';
 const page=cEl('section');page.className='lab-card-page';const grid=cEl('div');grid.className='lab-card-session-grid';grid.classList.toggle('lab-single-meal',!!compactMealFilter||visible.length===1);page.append(grid);
 const kind=name=>{const n=String(name||'').trim().toLowerCase().replace(/[-\s]+/g,' ');return /^breakfast\b/.test(n)?'breakfast':/^lunch\b/.test(n)?'lunch':/^(hi tea|high tea|afternoon tea)\b/.test(n)?'hi-tea':/^(reception|canap[eé]s?)\b/.test(n)?'reception':/^dinner\b/.test(n)?'dinner':'other';};
 const day=visible.filter(m=>['breakfast','lunch','hi-tea'].includes(kind(m.name))),evening=visible.filter(m=>['reception','dinner'].includes(kind(m.name)));
 const left=cEl('div'),right=cEl('div'),other=cEl('div');left.className=right.className=other.className='lab-meal-stack';other.classList.add('lab-meal-full');
 const two=visible.length>1&&day.length>0&&(evening.length>0||day.length>1);grid.classList.toggle('lab-single-meal',!two);
 if(two)grid.append(left,right,other);else grid.append(left);
 for(const meal of visible){
   const native=eventSessions.find(m=>m.id===meal.id)||meal,card=cEl('section');card.className='summary-session-card lab-card-session';
   const mealKind=kind(meal.name);card.dataset.mealKind=mealKind;
   const head=cEl('div');head.className='summary-session-heading lab-card-session-head';head.append(cEl('strong',meal.name));
   const time=cInput('time',meal.name+' time',native.time);time.onchange=()=>compactTiming(meal,null,time.value);
   const styles=[['Buffet','Buffet'],['course-buffet','Course-wise buffet'],['Plated Service','Plated / mixed'],...['Bowl Food','Thali','Multi Stations','Live Station','Other',...(meal?.serviceMode==='Canapé'?['Canapé']:[])].map(v=>[v,v==='Multi Stations'?'Multi station Buffet':v==='Canapé'?'Canapé (saved menu)':v])];
   const style=cSelect(meal.name+' serving style',styles,mealStyleValue(meal));style.onchange=()=>compactStyle(meal,style.value);if(automaticDinner(meal)){
    const start=dinnerCourseStart(native.courseTimes);
    const label=cEl("small",start?"Dinner starts "+start:"Set the first course after Canapés");
    label.title="Dinner starts with the first timed Starter, Main Course or Dessert";
    head.append(label,style);
   }else head.append(time,style);const count=cEl('small',eventRecords.filter(i=>i.sessionId===meal.id).length+' dishes');count.className='lab-meal-dish-count';head.append(count,compactMealTools(meal,native));card.append(head);
   const courses=builderCourses(meal).slice().sort((a,b)=>{const order=['Canapé','Live Station','Starter','Main Course','Dessert'];return (order.includes(a)?order.indexOf(a):99)-(order.includes(b)?order.indexOf(b):99);});
   const courseGrid=cEl('div');courseGrid.className='lab-reference-courses';card.append(courseGrid);
   if(meal.serviceMode==='Multi Stations'){const field=cInput('text','New buffet station name','');field.placeholder='Station name';field.maxLength=100;head.append(compactTools('+','Add buffet station',[field,cButton('✓','Add station',()=>compactStructure(meal,{type:'add-station',id:eventUid(),name:field.value}))]));}
   const groupFor=course=>{const group=cEl('div');group.className='lab-reference-course';group.dataset.course=course;courseGrid.append(group);return group;};
   // All courses flow vertically; no separate evening course grid.
   for(const course of courses){const group=groupFor(course);
    if(course==='Live Station'){
     const stationHead=cEl('div');stationHead.className='lab-card-station-head';stationHead.append(cEl('strong','Live Stations'));
     stationHead.append(cButton('+','Add Live Station to '+meal.name,()=>{const list=liveStationList(meal);let n=list.length+1;while(list.some(st=>st.name.toLowerCase()===('Live Station '+n).toLowerCase()))n++;compactStructure(meal,{type:'add-live-station',id:eventUid(),name:'Live Station '+n});}));group.append(stationHead);
     for(const station of liveStationList(meal))compactGroup(group,meal,native,course,station,number);
    }else compactGroup(group,meal,native,course,null,number);
   }
   if(instructionValues.has(meal.name)){
    const label=cEl('label','Special instructions');label.className='lab-meal-instruction';
    const note=cEl('textarea');note.value=instructionValues.get(meal.name);note.rows=2;note.maxLength=4000;note.placeholder='Optional meal-specific instructions';note.setAttribute('aria-label',meal.name+' special instructions');note.style.width='100%';note.style.boxSizing='border-box';
    if(formattedInstructions.has(meal.name)){const hint=cEl('small','Editing this text replaces the existing formatting.');label.append(hint);}
    note.oninput=()=>{instructionValues.set(meal.name,note.value);queueLiveSave();};
    label.append(note);card.append(label);
   }
   const declarations=eventRecords.filter(i=>i.sessionId===meal.id);
   const total=cEl('div');total.className='lab-card-declarations';total.append(cEl('strong','Meal allergen summary'),cEl('span','Declared: '+(window.RagaAllergens.list(declarations.flatMap(i=>i.allergens||[])).join(', ')||'⚠')),cEl('span','May contain: '+(window.RagaAllergens.list(declarations.flatMap(i=>i.mayContain||[])).join(', ')||'-')));card.append(total);const stack=!two?left:day.includes(meal)?(!evening.length&&meal!==day[0]?right:left):evening.includes(meal)?right:other;stack.append(card);
  }
 all.append(page);
 compactMenu.append(all);const note=cEl('p','Allergens must be checked against the ingredients, recipes and cross-contact risks for this event. Empty declarations do not confirm allergen-free status.');note.className='lab-card-warning';compactMenu.append(note);
}
const columns=document.createElement('div');columns.className='lab-menu-columns';
const masterPane=document.createElement('section'),chosenPane=document.createElement('section');masterPane.className=chosenPane.className='lab-menu-pane';
const masterTitle=document.createElement('h3'),chosenTitle=document.createElement('h3');masterTitle.textContent='Dish Master';chosenTitle.textContent='Selected menu';
const categoryFilter=document.createElement('select');categoryFilter.setAttribute('aria-label','Dish category filter');
const subcategoryFilter=document.createElement('select');subcategoryFilter.setAttribute('aria-label','Dish subcategory filter');
const selectedCourseRows=document.createElement('div');selectedCourseRows.className='lab-selected-course';selectedCourseRows.setAttribute('aria-label','Selected course dishes');
masterPane.append(masterTitle,dishSearch.closest('label'),categoryFilter,subcategoryFilter,resultList,count);chosenPane.append(chosenTitle,selectedCourseRows);columns.append(masterPane,chosenPane);builder.insertBefore(columns,bulk);
bulkTitle.textContent='More options · move dishes / printed headings';
const filterState=new Map();let lastFilterKey='';
const filterKey=()=>JSON.stringify([mealPick.value,baseMeal()?.serviceMode,coursePick.value,baseMeal()?.courseServices?.[coursePick.value]||'']);
const groupName=d=>d.category||'Uncategorised';
const grouped=items=>{const groups=new Map();for(const d of items){const key=groupName(d);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(d);}return groups;};
function categoryHeading(parent,name){const h=document.createElement('h4');h.className='lab-category-heading';h.textContent=name;parent.append(h);}
function activeCourseItems(){const meal=baseMeal();return eventRecords.filter(i=>i.sessionId===mealPick.value&&i.menuCourse===coursePick.value&&(coursePick.value!=='Live Station'||liveStationFor(i,meal)===liveStationPick.value));}
function refreshSelectedCourse(){
 const items=activeCourseItems();chosenTitle.textContent='Selected menu · '+items.length;selectedCourseRows.replaceChildren();
 if(!items.length){const p=document.createElement('p');p.textContent='Add dishes from the master.';selectedCourseRows.append(p);return;}
 for(const [category,rows] of grouped(items)){categoryHeading(selectedCourseRows,category);for(const item of rows){
 const row=document.createElement('div');row.className='lab-search-item';const info=document.createElement('div');const name=document.createElement('strong');name.textContent=item.name;const meta=document.createElement('small');meta.textContent=item.subcategory||'';info.append(name,meta);
 row.draggable=true;row.addEventListener('dragstart',e=>{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',item.eventUid);});row.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='move';});row.addEventListener('drop',e=>{e.preventDefault();if(!editing||linkedRevision===null||printReviewOnly)return;const from=e.dataTransfer.getData('text/plain');if(from===item.eventUid||!rows.some(x=>x.eventUid===from))return;eventRecords=reorderPrintItems(eventRecords,from,item.eventUid);onEventRecordsChanged();draw();refreshBuilder();});
 const index=rows.indexOf(item);for(const [label,offset] of [['↑',-1],['↓',1]]){const move=button(label);move.setAttribute('aria-label',(offset<0?'Move up ':'Move down ')+item.name);move.disabled=!rows[index+offset];move.onclick=()=>{if(!editing||linkedRevision===null||printReviewOnly)return;eventRecords=reorderPrintItems(eventRecords,item.eventUid,rows[index+offset].eventUid);onEventRecordsChanged();draw();refreshBuilder();};row.append(move);}
 const remove=button('×');remove.setAttribute('aria-label','Remove '+item.name);remove.onclick=()=>{if(!editing||linkedRevision===null||printReviewOnly)return;removeEventRecord(item.eventUid);draw();refreshBuilder();};row.prepend(info);row.append(remove);selectedCourseRows.append(row);
 }}
}
const namedCourses=['Starter','Main Course','Dessert'];
const mealStyleValue=meal=>meal?.serviceMode==='Plated Service'&&namedCourses.every(c=>meal.courseServices?.[c]==='Buffet')?'course-buffet':meal?.serviceMode||'';
mealStyle.addEventListener('change',()=>{
 const meal=baseMeal();if(!meal||!editing||linkedRevision===null)return;const desired=mealStyle.value,prior=mealStyleValue(meal);
 if(desired===prior)return;
 manageMeal.value=meal.id;refreshMealControls();mealMode.value=desired==='course-buffet'?'Plated Service':desired;
 if(!editStructure('edit-meal')){count.textContent=mealNote.textContent;mealStyle.value=prior;return;}
 const updated=baseMeal(),native=eventSessions.find(m=>m.id===updated?.id);
 if(updated?.serviceMode==='Plated Service'&&native){
 for(const c of namedCourses){const next=builderCourseService(updated,c,desired==='course-buffet'?'Buffet':'Plated Service');updated.courseServices=next.courseServices;native.courseServices={...next.courseServices};}
 for(const item of eventRecords.filter(i=>i.sessionId===updated.id&&namedCourses.includes(i.menuCourse)))Object.assign(item,draftPrintPlan(item,updated,sharedFormats(updated,native,item.menuCourse)));
 onEventRecordsChanged();draw();refreshBuilder();
 }
});
categoryFilter.addEventListener('change',()=>{subcategoryFilter.value='';updateBuilderSearch();});subcategoryFilter.addEventListener('change',updateBuilderSearch);
function chips(select,container){
 container.replaceChildren();for(const opt of select.options){const n=eventRecords.filter(i=>select===mealPick?i.sessionId===opt.value:i.sessionId===mealPick.value&&i.menuCourse===opt.value).length;const b=button(opt.textContent+' ('+n+')');b.setAttribute('aria-pressed',String(opt.value===select.value));b.addEventListener('click',()=>{select.value=opt.value;select.dispatchEvent(new Event('change'));});container.append(b);}
}
function quickResults(result){
 resultList.replaceChildren();for(const [category,rows] of grouped(result.items)){categoryHeading(resultList,category);for(const dish of rows){const row=document.createElement('div');row.className='lab-search-item';const info=document.createElement('div'),name=document.createElement('strong'),meta=document.createElement('small');name.textContent=dish.name;meta.textContent=[dish.category,dish.subcategory,dish.dietaryType==='vegan'?'VG':dish.dietaryType==='vegetarian'?'V':''].filter(Boolean).join(' · ');info.append(name,meta);
 const already=activeCourseItems().some(i=>i.id===dish.id);const add=button(already?'Added':'+ Add');add.disabled=already||!mealReady(baseMeal())||!coursePick.value;add.setAttribute('aria-label','Add '+dish.name);add.addEventListener('click',()=>{dishPick.value=dish.id;updateBuilderService();addDish.click();});row.append(info,add);resultList.append(row);}}
 if(!result.items.length){const n=document.createElement('p');n.textContent='No matching dishes. Try another name or category.';resultList.append(n);}
}

function updateBuilderService(){
 const meal=baseMeal(),course=coursePick.value,enabled=meal?.serviceMode==='Plated Service'&&['Starter','Main Course','Dessert'].includes(course);
 fill(servicePick,enabled?['Plated Service','Buffet','Bowl Food','Thali'].map(v=>[v,v]):[[meal?.serviceMode||'',meal?.serviceMode||'Select meal']],enabled?(meal.courseServices?.[course]||'Plated Service'):(meal?.serviceMode||''));
 servicePick.disabled=!enabled;applyService.disabled=!enabled;serviceBar.hidden=!enabled;
 addDish.disabled=!mealReady(meal)||!course||!dishPick.value||!dishCatalogue.length;updateMealGate();
}
function updateBuilderCourses(){const meal=baseMeal();fill(mealStyle,[['Buffet','Buffet · single menu'],['course-buffet','Buffet · course-wise'],['Plated Service','Plated service / mixed courses'],...['Bowl Food','Thali','Multi Stations','Live Station','Other',...(meal?.serviceMode==='Canapé'?['Canapé']:[])].map(v=>[v,v==='Multi Stations'?'Multi station Buffet':v==='Canapé'?'Canapé (saved menu)':v])],mealStyleValue(meal));fill(coursePick,builderCourses(meal).slice().sort((a,b)=>{const order=['Canapé','Live Station','Starter','Main Course','Dessert'];return (order.includes(a)?order.indexOf(a):99)-(order.includes(b)?order.indexOf(b):99);}).map(c=>[c,c==='Other'?'Single Menu':c==='Canapé'?'Canapés':c.startsWith('station:')?(meal.stations?.find(st=>'station:'+st.id===c)?.name||c):c]));updateBuilderService();chips(mealPick,mealChips);chips(coursePick,courseChips);refreshLiveStations();updateBuilderSearch();}
function updateBuilderSearch(){
 const key=filterKey();const stored=filterState.get(key)||{query:'',category:'',subcategory:''};
 const changed=key!==lastFilterKey;if(changed){dishSearch.value=stored.query;lastFilterKey=key;}
 const names=[...new Set(dishCatalogue.map(groupName))].sort((a,b)=>a.localeCompare(b));
 fill(categoryFilter,[['','All categories'],...names.map(x=>[x,x])],changed?stored.category:categoryFilter.value);
 const pool=dishCatalogue.filter(d=>!categoryFilter.value||groupName(d)===categoryFilter.value);
 const subs=[...new Set(pool.map(d=>d.subcategory||'').filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 fill(subcategoryFilter,[['','All subcategories'],...subs.map(x=>[x,x])],changed?stored.subcategory:subcategoryFilter.value);
 filterState.set(key,{query:dishSearch.value,category:categoryFilter.value,subcategory:subcategoryFilter.value});
 const result=searchDraftCatalog(pool.filter(d=>!subcategoryFilter.value||d.subcategory===subcategoryFilter.value),dishSearch.value);
 fill(dishPick,result.items.map(d=>[d.id,[d.name,d.category,d.subcategory].filter(Boolean).join(' · ')]));count.textContent='Showing '+result.items.length+' of '+result.total+' matching dishes. '+catalogueExcluded+' master records excluded for review.';updateBuilderService();quickResults(result);refreshSelectedCourse();
}
function refreshBuilder(){if(!active)return;refreshBulkRows();fill(mealPick,active.snapshot.sessions.map(s=>[s.id,s.name]));updateBuilderCourses();refreshMealControls();refreshPrintPicker();renderCompactMenu();}
mealPick.addEventListener('change',updateBuilderCourses);coursePick.addEventListener('change',()=>{updateBuilderService();chips(coursePick,courseChips);refreshLiveStations();updateBuilderSearch();});dishSearch.addEventListener('input',updateBuilderSearch);dishPick.addEventListener('change',updateBuilderService);
addDish.addEventListener('click',()=>{
 if(!active||!editing||linkedRevision===null)return;
 try{
  const meal=baseMeal(),native=eventSessions.find(s=>s.id===meal?.id);if(!native)throw Error('Meal section unavailable');
  if(!mealReady(meal))throw Error('Choose a meal session and serving style before adding dishes.');
  const item=createBuilderDish(dishCatalogue,dishPick.value,meal,coursePick.value,eventRecords,eventUid(),coursePick.value==='Live Station'?liveStationPick.value:undefined);
  // Preserve the master record for inherited dietary labels, not as an edit.
  if(!state.masterDB.some(x=>x.id===item.id))state.masterDB.push(structuredClone(dishCatalogue.find(x=>x.id===item.id)));
  item.printFormats=sharedFormats(meal,native,item.menuCourse);Object.assign(item,draftPrintPlan(item,meal,item.printFormats));eventRecords.push(item);onEventRecordsChanged();draw();refreshPrintPicker();
  refreshBuilder();count.textContent=item.name+' added to '+meal.name+' · '+item.menuCourse+'. Save linked draft to retain it.';
 }catch(error){count.textContent=error.message;}
});
applyService.addEventListener('click',()=>{
 if(!active||!editing||linkedRevision===null)return;
 try{
  const meal=baseMeal(),native=eventSessions.find(s=>s.id===meal?.id);if(!native)throw Error('Meal section unavailable');
  const next=builderCourseService(meal,coursePick.value,servicePick.value);
  // Only explicit user edits update the canonical handoff; native renderer
  // defaults remain excluded from the V3 save contract.
  meal.courseServices=next.courseServices;native.courseServices={...(native.courseServices||{}),...next.courseServices};
  for(const item of eventRecords.filter(i=>i.sessionId===meal.id&&i.menuCourse===coursePick.value))Object.assign(item,draftPrintPlan(item,meal,sharedFormats(meal,native,item.menuCourse)));
  onEventRecordsChanged();draw();refreshBuilder();count.textContent=coursePick.value+' service updated; original print defaults reapplied for this course. Save linked draft to retain it.';
 }catch(error){count.textContent=error.message;}
});


const workTabs=document.createElement('nav');workTabs.id='lab-work-tabs';workTabs.setAttribute('aria-label','Menu Studio sections');workTabs.hidden=true;
const workBuild=button('Build Menu'),workSummary=button('Allergen Summary'),workStyle=button('4. Styling & Graphics'),workPrint=button('5. Print & Format Studio');workTabs.append(workBuild,workSummary,workStyle,workPrint);$('lab-format').closest('label').before(workTabs);
let workView='build',lastFormat='a4';
function workSelect(view){
 if(!active||linkedRevision===null)return;
 if(workspaceMode==='combined'&&view==='print')view='style';
 if(workspaceMode==='style'&&view!=='style'||workspaceMode==='print'&&view!=='print')return;
 if(printStudio&&!['style','print'].includes(view))return;
 if(menuBuildOnly&&view!=='build')return;
 workView=view;editing=view!=='summary';
 selector.value=(view==='style'||(printStudio&&view==='print'))?lastFormat:'summary';if(view==='style'&&selector.value==='summary')selector.value='a4';
 draw();if(view==='print'){printBox.open=!printStudio;if(!printStudio)printBox.scrollIntoView({block:'nearest'});}
 if(view==='build'){editor.scrollTop=0;if(mealReady(baseMeal()))dishSearch.focus();else setupButton.focus();}
}
for(const [b,view] of [[workBuild,'build'],[workSummary,'summary'],[workStyle,'style'],[workPrint,'print']])b.addEventListener('click',()=>workSelect(view));
function syncWorkTabs(){workTabs.hidden=linkedRevision===null||workspaceMode==='style'||workspaceMode==='print';workBuild.hidden=printStudio;workSummary.hidden=printStudio||menuBuildOnly;workStyle.hidden=workPrint.hidden=menuBuildOnly;for(const [b,view] of [[workBuild,'build'],[workSummary,'summary'],[workStyle,'style'],[workPrint,'print']])b.setAttribute('aria-pressed',String(workView===view));}

// Compact meal, buffet station and print planning controls. No native modal
// prompts are needed in the isolated frame.
const mealBox=document.createElement('details');mealBox.id='lab-meal-structure';
const mealTitle=document.createElement('summary');mealTitle.textContent='Meal & station management';mealBox.append(mealTitle);builder.after(mealBox);
const labelled=(container,label,type)=>{const row=document.createElement('label');row.className='lab-quick-field';const name=document.createElement('span');name.textContent=label;const control=document.createElement(type==='select'?'select':'input');if(type!=='select')control.type=type;control.setAttribute('aria-label',label);row.append(name,control);container.append(row);return control;};
const manageMeal=labelled(mealBox,'Meal to manage','select'),mealName=labelled(mealBox,'Meal / live station name','text'),mealTime=labelled(mealBox,'Meal time','time'),mealMode=labelled(mealBox,'Serving style','select');mealName.maxLength=100;mealName.required=mealMode.required=true;
fill(mealMode,['Buffet','Thali','Multi Stations','Plated Service','Bowl Food','Live Station','Other','Canapé'].map(x=>[x,x==='Multi Stations'?'Multi station Buffet':x==='Canapé'?'Canapé (legacy)':x]));
const mealActions=document.createElement('div');mealActions.className='lab-action-row';const newMeal=button('Add new meal'),editMeal=button('Update meal'),removeMeal=button('Remove empty meal');mealActions.append(newMeal,editMeal,removeMeal);mealBox.append(mealActions);
const stationBox=document.createElement('div');stationBox.id='lab-stations';mealBox.append(stationBox);
const stationPick=labelled(stationBox,'Buffet station','select'),stationName=labelled(stationBox,'Station name','text');stationName.maxLength=100;
const stationActions=document.createElement('div');stationActions.className='lab-action-row';const newStation=button('Add station'),editStation=button('Rename station'),removeStation=button('Remove empty station');stationActions.append(newStation,editStation,removeStation);stationBox.append(stationActions);
const mealNote=document.createElement('p');mealNote.setAttribute('role','status');mealBox.append(mealNote);
function refreshMealControls(){
 if(!active)return;fill(manageMeal,active.snapshot.sessions.map(m=>[m.id,m.name]));const m=active.snapshot.sessions.find(x=>x.id===manageMeal.value);
 if(!m)return;mealName.value=m.name;mealTime.value=eventSessions.find(x=>x.id===m.id)?.time||m.time||'';mealMode.value=m.serviceMode;
 stationBox.hidden=m.serviceMode!=='Multi Stations'||!Array.isArray(m.stations);fill(stationPick,(m.stations||[]).map(x=>[x.id,x.name]));stationName.value=m.stations?.find(x=>x.id===stationPick.value)?.name||'';
}
manageMeal.addEventListener('change',refreshMealControls);stationPick.addEventListener('change',()=>{stationName.value=active?.snapshot.sessions.find(x=>x.id===manageMeal.value)?.stations?.find(x=>x.id===stationPick.value)?.name||'';});
function publishTimingPreview(){
 if(!active||!peer||!validNonce(nonce)||printReviewOnly||!menuBuildOnly)return;
 const snapshot=eventSnapshot(),sessions=(snapshot.sessions||[]).map(m=>({id:m.id,name:m.name,time:m.time||"",courseTimes:m.courseTimes||{},stations:(m.stations||[]).map(x=>({id:x.id,name:x.name}))}));
 const items=(snapshot.items||[]).map(i=>({sessionId:i.sessionId,menuCourse:i.menuCourse}));
 peer.postMessage({protocol:PROTOCOL,nonce,type:'timing-preview',snapshot:{sessions,items}},MAIN);
}
function editStructure(type){
 if(!active||!editing||linkedRevision===null)return;
 try{
  const station=type.endsWith('station'),adding=type.startsWith('add-');const id=adding?eventUid():station?stationPick.value:manageMeal.value;
  if(['add-meal','edit-meal'].includes(type)&&(!mealName.value.trim()||!mealMode.value||mealTime.value&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(mealTime.value)))throw Error('Enter meal session and serving type, and a valid time if available.');
  const result=changeDraftMeal(active,eventSnapshot(),state.designs,{type,id,mealId:manageMeal.value,name:station?stationName.value:mealName.value,mode:mealMode.value,time:mealTime.value,reassign:true});
  active.snapshot=structuredClone(result.snapshot);eventSessions=structuredClone(result.snapshot.sessions);eventRecords=structuredClone(result.snapshot.items);selectedItems.clear();if(type==='add-meal')manageMeal.value=id;
  if(!eventSessions.some(m=>m.id===currentBuilderSession))currentBuilderSession=eventSessions[0].id;
  updateSessionPicker();onEventRecordsChanged();draw();refreshBuilder();if(type==='add-meal'){manageMeal.value=id;mealPick.value=id;refreshMealControls();updateBuilderCourses();}
  mealNote.textContent='Draft structure updated. Dishes retained; incompatible courses reassigned (Main Course for plated service). Save linked draft to retain changes.';publishTimingPreview();return true;
 }catch(error){mealNote.textContent=error.message;return false;}
}
// Original meal ribbon, builder and summary controls update eventSessions in their own handlers.
document.addEventListener('change',e=>{
 if(e.target?.matches('input[type="time"]'))queueMicrotask(publishTimingPreview);
});
mealTime.addEventListener('change',()=>{
 const m=active?.snapshot.sessions.find(x=>x.id===manageMeal.value);
 if(m&&m.name===mealName.value&&m.serviceMode===mealMode.value&&/^([01]\d|2[0-3]):[0-5]\d$/.test(mealTime.value))editStructure('edit-meal');
});
for(const [btn,cmd] of [[newMeal,'add-meal'],[editMeal,'edit-meal'],[removeMeal,'remove-meal'],[newStation,'add-station'],[editStation,'edit-station'],[removeStation,'remove-station']])btn.addEventListener('click',()=>editStructure(cmd));
 
// Print Studio planning: explicit format assignments and tag copies are stored
// separately from the original preview's temporary format routing.
const printBox=document.createElement('details');printBox.id='lab-print-plan';const printTitle=document.createElement('summary');printTitle.textContent='Dish format assignments & tag copies';printBox.append(printTitle);summarySlot.append(printBox);
const printPick=labelled(printBox,'Dish to configure','select');const fmtBox=document.createElement('div');fmtBox.className='lab-format-options';printBox.append(fmtBox);
const printActions=document.createElement('div');printActions.className='lab-action-row';const applyPrint=button('Apply formats & copies'),defaultsPrint=button('Apply shared defaults to all dishes'),removeDish=button('Remove selected dish from draft');printActions.append(applyPrint,defaultsPrint,removeDish);printBox.append(printActions);
const printNote=document.createElement('p');printNote.setAttribute('role','status');printBox.append(printNote);
const formatLabels={'a4':'A4 Menu','a4-live':'Live Station A4','half-a4':'Table Menu Card','a8-grid':'A8 Tags','foldtags-grid':'Fold Tags','a6-grid':'A6 Tags','canape-grid':'Canapé Labels'};
function selectedPrintDish(){return eventRecords.find(x=>x.eventUid===printPick.value);}
function refreshPrintPicker(){
 if(!active)return;fill(printPick,eventRecords.map(i=>[i.eventUid,(eventSessions.find(m=>m.id===i.sessionId)?.name||'')+' · '+i.name]));refreshPrintOptions();
}
function refreshPrintOptions(){
 defaultsConfirmation=false;defaultsPrint.textContent='Apply shared defaults to all dishes';
 fmtBox.replaceChildren();const item=selectedPrintDish();if(!item)return;const meal=eventSessions.find(x=>x.id===item.sessionId);if(!meal)return;
 const chosen=item.draftPrintFormats||sharedFormats(meal,meal,item.menuCourse);
 for(const fmt of ragaAllowedFormats(meal,item.menuCourse)){
  const row=document.createElement('label');row.className='lab-format-option';const check=document.createElement('input');check.type='checkbox';check.value=fmt;check.checked=chosen.includes(fmt);const label=document.createElement('span');label.textContent=formatLabels[fmt]||fmt;row.append(check,label);
  if(['a8-grid','foldtags-grid','a6-grid','canape-grid'].includes(fmt)){const n=document.createElement('input');n.type='number';n.min='1';n.max='4';n.step='1';n.value=String(item.draftTagCopies?.[fmt]||1);n.setAttribute('aria-label',(formatLabels[fmt]||fmt)+' copies');n.disabled=!check.checked;check.addEventListener('change',()=>{n.disabled=!check.checked;});row.append(n);}
  fmtBox.append(row);
 }
}
printPick.addEventListener('change',refreshPrintOptions);
applyPrint.addEventListener('click',()=>{if(!active||!editing||linkedRevision===null)return;try{const item=selectedPrintDish(),meal=active.snapshot.sessions.find(x=>x.id===item?.sessionId);if(!item||!meal)throw Error('Select a dish');const formats=[],copies={};for(const row of fmtBox.children){const c=row.querySelector('input[type=checkbox]'),n=row.querySelector('input[type=number]');if(c.checked){formats.push(c.value);if(n)copies[c.value]=Number(n.value);}}Object.assign(item,draftPrintPlan(item,meal,formats,copies));draw();printNote.textContent='Draft format selections updated. Save to retain them.';}catch(error){printNote.textContent=error.message;}});
let defaultsConfirmation=false;
 defaultsPrint.addEventListener('click',()=>{if(!active||!editing||linkedRevision===null)return;if(!defaultsConfirmation){defaultsConfirmation=true;defaultsPrint.textContent='Confirm replace all print choices';printNote.textContent='This will replace manual format choices and tag copies. Click again to confirm; changing the dish or format cancels confirmation.';return;}defaultsConfirmation=false;defaultsPrint.textContent='Apply shared defaults to all dishes';try{const plans=eventRecords.map(i=>{const native=eventSessions.find(m=>m.id===i.sessionId),meal=active.snapshot.sessions.find(m=>m.id===i.sessionId);return draftPrintPlan(i,meal,sharedFormats(meal,native,i.menuCourse));});eventRecords.forEach((i,n)=>Object.assign(i,plans[n]));draw();refreshPrintOptions();printNote.textContent='Compatible shared print defaults applied to every dish; original defaults used where not configured. Save to retain them.';}catch(error){printNote.textContent=error.message;}});
removeDish.addEventListener('click',()=>{if(!active||!editing||linkedRevision===null)return;const item=selectedPrintDish();if(!item||eventRecords.length<=1){printNote.textContent='Keep at least one dish in the draft.';return;}removeEventRecord(item.eventUid);draw();refreshPrintPicker();printNote.textContent='Dish removed from this draft only. Save to retain the change.';});
const printFields=document.createElement('fieldset');printFields.className='lab-action-row';printFields.hidden=true;
const dateToggle=document.createElement('input');dateToggle.type='checkbox';const dateLabel=document.createElement('label');dateLabel.append(dateToggle,' Show event date');
const welcomeLabel=document.createElement('label');welcomeLabel.textContent='Welcome / host note (print only)';const welcomeInput=document.createElement('textarea');welcomeInput.maxLength=1800;welcomeInput.rows=2;welcomeLabel.append(welcomeInput);const welcomeReset=button('Use Event Sheet note');printFields.append(welcomeLabel,welcomeReset);
welcomeInput.addEventListener('change',()=>{if(!canEditCanvas()||selector.value!=='half-a4')return;Object.assign(state.designs['half-a4'],{clientWelcomeMessage:welcomeInput.value,printWelcomeOverride:true});draw();});
welcomeReset.addEventListener('click',()=>{if(!canEditCanvas())return;delete state.designs['half-a4'].printWelcomeOverride;draw();});
const venueDateBox=document.createElement('details');venueDateBox.className='lab-venue-date';const venueDateTitle=document.createElement('summary');venueDateTitle.textContent='Welcome, venue & date styling';venueDateBox.append(venueDateTitle);printFields.append(venueDateBox);
const headingFields=[];
for(const kind of ['Venue','Date','Welcome']){
 const cap=document.createElement('h4');cap.textContent=kind;venueDateBox.append(cap);
 if(kind!=='Welcome'){const showKey='showEvent'+kind,show=labelled(venueDateBox,'Show '+kind.toLowerCase(),'checkbox');headingFields.push({input:show,key:showKey,type:'checkbox'});}
 if(kind!=='Welcome'){const wording=labelled(venueDateBox,'Printed '+kind.toLowerCase(),'text');wording.maxLength=180;headingFields.push({input:wording,key:'print'+kind,type:'text'});}
 const fontPick=labelled(venueDateBox,kind+' font','select');fill(fontPick,[['','Follow theme'],['font-serif','Serif'],['font-cormorant','Cormorant'],['font-script','Script'],['font-montserrat','Montserrat'],['font-sans','Sans']]);headingFields.push({input:fontPick,key:'print'+kind+'Font',type:'select'});
 const size=labelled(venueDateBox,kind+' size','number');size.min='10';size.max='72';size.placeholder='Theme';headingFields.push({input:size,key:'print'+kind+'Size',type:'number'});
 const colour=labelled(venueDateBox,kind+' colour','text');colour.placeholder='Theme / #123456';colour.maxLength=7;headingFields.push({input:colour,key:'print'+kind+'Color',type:'text'});
 const align=labelled(venueDateBox,kind+' alignment','select');fill(align,[['','Default'],['left','Left'],['center','Centre'],['right','Right']]);headingFields.push({input:align,key:'print'+kind+'Align',type:'select'});
}
for(const {input,key,type} of headingFields)input.addEventListener('change',()=>{
 if(!canEditCanvas()||selector.value!=='half-a4')return;
 const d=state.designs['half-a4'];const value=type==='checkbox'?input.checked:type==='number'?Number(input.value):input.value;
 if(type!=='checkbox'&&!input.value){delete d[key];draw();return;}
 const clean=draftDesigns({'half-a4':{[key]:value}})['half-a4'];
 if(Object.hasOwn(clean,key)){Object.assign(d,clean);draw();}else{status.textContent='Invalid venue/date setting. Use valid plain text, size or hexadecimal colour.';}
});
const headingTextBox=document.createElement('fieldset');headingTextBox.className='lab-printed-headings';const headingTextLegend=document.createElement('legend');headingTextLegend.textContent='Printed headings';headingTextBox.append(headingTextLegend);printFields.prepend(headingTextBox);
const printHeadingFields=[
 ['a4','printEventTitle','Event title',()=>state.event.title||''],
 ['a4','menuHeading','Menu heading',()=> 'Menu'],
 ['a4-live','liveTitle','Live station heading',()=> 'Live Station'],
 ['half-a4','clientCoupleTitle','Couple / event title',()=>state.event.title||''],
 ['half-a4','tableMenuHeading','Table menu heading',()=> 'Menu']
].map(([format,key,label,fallback])=>{
 const input=labelled(headingTextBox,label,'text');input.maxLength=180;
 input.addEventListener('change',()=>{if(!canEditCanvas()||selector.value!==format)return;const patch=draftDesigns({[format]:{[key]:input.value}})[format];if(!patch||!Object.hasOwn(patch,key)){status.textContent='Use plain text up to 180 characters.';return;}Object.assign(state.designs[format],patch);draw();});
 const reset=button('Use default');input.closest('label').append(reset);reset.addEventListener('click',()=>{if(!canEditCanvas()||selector.value!==format)return;delete state.designs[format][key];draw();});
 return {format,key,input,fallback};
});
const headingReset=button('Restore default headings');printFields.append(dateLabel,headingReset);styleSlot.prepend(printFields);
dateToggle.addEventListener('change',()=>{if(!canEditCanvas()||selector.value!=='half-a4')return;state.designs['half-a4'].showEventDate=dateToggle.checked;draw();});
headingReset.addEventListener('click',()=>{if(!canEditCanvas())return;const fmt=selector.value,d=state.designs[fmt];delete d.printCourseHeadings;if(fmt==='a4'){delete d.printEventTitle;d.menuHeading='Menu';d.showMenuHeading=true;for(const m of eventSessions)m.printHeading=m.name;}else if(fmt==='half-a4'){delete d.clientCoupleTitle;d.tableMenuHeading='Menu';for(const {key} of headingFields)delete d[key];}draw();});
function showEditors(){
 printFields.hidden=!printStudio||printReviewOnly||!editing||workView!=='style'||!['a4','a4-live','half-a4'].includes(selector.value);
 for(const {format,key,input,fallback} of printHeadingFields){input.closest('label').hidden=selector.value!==format;input.value=state.designs[format]?.[key]??fallback();}
 headingReset.hidden=selector.value==='a4-live';
 dateLabel.hidden=true;venueDateBox.hidden=selector.value!=='half-a4';for(const {input,key,type} of headingFields){const d=state.designs['half-a4']||{};if(type==='checkbox')input.checked=d[key]!==false;else input.value=d[key]??'';if(key==='printVenue')input.placeholder=state.event.venue||'Event venue';if(key==='printDate')input.placeholder=state.event.date||'Event date';}dateToggle.checked=state.designs['half-a4']?.showEventDate!==false;welcomeLabel.hidden=welcomeReset.hidden=selector.value!=='half-a4';welcomeInput.value=state.designs['half-a4']?.printWelcomeOverride?state.designs['half-a4'].clientWelcomeMessage||'':hostWelcomeNote??state.designs['half-a4']?.clientWelcomeMessage??'';
 if(clientPreview){editor.hidden=true;workTabs.hidden=true;toggle.hidden=true;saveButton.hidden=true;return;}
 if(printReviewOnly){editing=false;editor.hidden=true;workspace.dataset.editing='no';workspace.dataset.studioView=printStudio?'review':'';canvasTools.hidden=!printStudio||selector.value==='summary';themeRail.hidden=true;workTabs.hidden=true;toggle.hidden=true;saveButton.hidden=true;return;}
 if(workspaceMode==='print'){
  editing=false;editor.hidden=false;workspace.dataset.editing='no';workspace.dataset.studioView='print';canvasTools.hidden=selector.value==='summary';themeRail.hidden=true;workTabs.hidden=true;toggle.hidden=true;saveButton.hidden=true;
  summarySlot.hidden=false;styleSlot.hidden=true;builder.hidden=true;mealBox.hidden=true;printBox.hidden=true;details.hidden=true;removeDish.hidden=true;legacyMenu.hidden=true;compactMenu.hidden=true;modeBar.hidden=true;quick.hidden=true;
  const native=$('lab-native-details');if(native)native.hidden=true;
  printRail.hidden=false;formatPickers.hidden=true;selector.closest('label').hidden=true;$('lab-editor-heading').textContent='Print & Format Studio';return;
 }
 const isSummary=selector.value==='summary';
 editor.hidden=!editing;workspace.dataset.editing=editing?'yes':'no';syncWorkTabs();
 const printPanel=printStudio&&workView==='print';workspace.dataset.studioView=printStudio?(printPanel?'print':'style'):'';
 const header=document.querySelector('#po-raga-lab > header');if(printStudio&&!printPanel&&header&&canvasTools.parentElement!==header)header.append(canvasTools);else if((!printStudio||printPanel)&&canvasTools.parentElement!==workspace.parentElement)workspace.before(canvasTools);
 canvasTools.hidden=!printStudio||isSummary;themeRail.hidden=!printStudio||printPanel||isSummary;
 summarySlot.hidden=!isSummary&&!printPanel;styleSlot.hidden=isSummary||printPanel;
 builder.hidden=printStudio||!isSummary||linkedRevision===null;mealBox.hidden=builder.hidden;printBox.hidden=menuBuildOnly||(!isSummary&&!printPanel)||linkedRevision===null;
 if(summaryRail){const wrap=$('lab-native-details');if(wrap)wrap.hidden=printStudio;}
 details.hidden=printStudio;removeDish.hidden=printStudio;
 if(menuBuildOnly){if(compactMenu.parentElement===summarySlot)summarySlot.before(compactMenu);selector.closest('label').hidden=true;output.hidden=true;workTabs.hidden=true;toggle.hidden=true;bulkLabel.hidden=bulkHeading.hidden=true;styleSlot.hidden=true;details.hidden=true;if(builder.parentElement!==legacyMenu)legacyMenu.append(builder,mealBox);legacyMenu.hidden=true;builder.hidden=true;mealBox.hidden=true;summarySlot.hidden=true;}else{legacyMenu.hidden=true;if(builder.parentElement===legacyMenu)legacyMenu.after(builder,mealBox);compactMenu.hidden=true;}
 if(printStudio){toggle.hidden=true;modeBar.hidden=true;designMode='pro';selector.closest('label').hidden=true;printRail.hidden=!printPanel;formatPickers.hidden=printPanel;}
 basic.setAttribute('aria-pressed',String(designMode==='basic'));pro.setAttribute('aria-pressed',String(designMode==='pro'));
 quick.hidden=designMode!=='basic';if(styleControls)styleControls.hidden=designMode!=='pro';
 if(!isSummary&&editing&&designMode==='basic')syncQuickDesign();
 if(workspaceMode==='combined'){
  workspace.dataset.combined='yes';workTabs.hidden=true;
  if(studioPrint.parentNode!==styleSlot){setupCompactPrint();formatPickers.prepend(sessionPick);formatPickers.after(studioPrint);studioPrint.append(batchNote,batchRows,batchStart,batchNext,batchStatus);studioPrint.after(printBox);canvasTools.append(galleryToggle);}
  positionGallery();printRail.hidden=printBox.hidden=false;
  if(sessionPick.options.length===1)for(const m of eventSessions)sessionPick.add(new Option(m.name,m.id));
 }
 $('lab-editor-heading').textContent=workspaceMode==='combined'?'Design & Print':printPanel?'Print formats & quantities':isSummary?'Event-only summary editing':designMode==='basic'?'Basic format design':'Pro format design';
 toggle.textContent=editing?'Hide editing controls':'Build / edit menu';toggle.setAttribute('aria-pressed',String(editing));
 if(editing&&isSummary&&!summaryRail)summarySlot.textContent='Original summary controls are unavailable.';
 if(editing&&!isSummary&&!styleControls)styleSlot.textContent='Original styling controls are unavailable.';
 // Central company logo is not an event-level editing control.
 if(styleControls)for(const input of styleControls.querySelectorAll('input[type=file]')){
  if((input.getAttribute('onchange')||'').includes('handleLogoUpload')){
   input.disabled=true;const label=input.closest('label');if(label)label.hidden=true;
  }
 }
}
summarySlot.addEventListener('change',e=>{if(e.target.closest('.summary-editor-rail'))refreshPrintPicker();});
toggle.addEventListener('click',()=>{if(!active)return;editing=!editing;showEditors();});
 if(styleControls)new MutationObserver(()=>{
  for(const input of styleControls.querySelectorAll('input[type=file]'))if((input.getAttribute('onchange')||'').includes('handleLogoUpload')){
   input.disabled=true;const label=input.closest('label');if(label)label.hidden=true;
  }
 }).observe(styleControls,{childList:true,subtree:true});
// Do not navigate to the hidden original Print Studio from styling controls.
styleSlot.addEventListener('click',e=>{const button=e.target.closest('button');if(button&&(button.getAttribute('onclick')||'').includes('switchTab(')){e.preventDefault();e.stopImmediatePropagation();}},true);

const summary=$('summary-display-preview'),paper=$('paper-render-target');

const originalThemePresets=[{"id":"executive-ivory","name":"Executive Ivory","kind":"professional","titleFont":"font-serif","bodyFont":"font-sans","textColor":"#24272d","accentColor":"#8b7551","borderColor":"#b5a78b","borderStyle":"solid","borderWidth":0.7,"frameMotif":"fine-line","titleFontSize":20,"dishNameFontSize":13,"descFontSize":11,"allergenFontSize":10,"weightGroup":"bold"},{"id":"midnight-premier","name":"Midnight Premier","kind":"professional","titleFont":"font-montserrat","bodyFont":"font-sans","textColor":"#18243a","accentColor":"#2d5172","borderColor":"#456982","borderStyle":"double","borderWidth":1.1,"frameMotif":"art-deco","titleFontSize":20,"dishNameFontSize":13,"descFontSize":11,"allergenFontSize":10,"weightGroup":"bold"},{"id":"modern-minimal","name":"Modern Minimal","kind":"professional","titleFont":"font-sans","bodyFont":"font-sans","textColor":"#111827","accentColor":"#475569","borderColor":"#64748b","borderStyle":"solid","borderWidth":0.3,"frameMotif":"none","titleFontSize":19,"dishNameFontSize":13,"descFontSize":11,"allergenFontSize":10,"weightGroup":"bold"},{"id":"heritage-burgundy","name":"Heritage Burgundy","kind":"professional","titleFont":"font-serif","bodyFont":"font-cormorant","textColor":"#38252b","accentColor":"#70283c","borderColor":"#a47483","borderStyle":"double","borderWidth":1,"frameMotif":"corner-flourish","titleFontSize":22,"dishNameFontSize":14,"descFontSize":11,"allergenFontSize":10,"weightGroup":"bold"},{"id":"botanical-emerald","name":"Botanical Emerald","kind":"professional","titleFont":"font-cormorant","bodyFont":"font-sans","textColor":"#20392e","accentColor":"#33755e","borderColor":"#7d9e8d","borderStyle":"solid","borderWidth":0.8,"frameMotif":"botanical","titleFontSize":21,"dishNameFontSize":14,"descFontSize":11,"allergenFontSize":10,"weightGroup":"bold"},{"id":"slate-gold","name":"Slate & Gold","kind":"professional","titleFont":"font-montserrat","bodyFont":"font-sans","textColor":"#202835","accentColor":"#987637","borderColor":"#aa904f","borderStyle":"double","borderWidth":1.2,"frameMotif":"art-deco","titleFontSize":20,"dishNameFontSize":13,"descFontSize":11,"allergenFontSize":10,"weightGroup":"bold"},{"id":"romantic-blush","name":"Romantic Blush","kind":"wedding","titleFont":"font-script","bodyFont":"font-cormorant","textColor":"#573d47","accentColor":"#b67789","borderColor":"#cfa5b0","borderStyle":"double","borderWidth":0.9,"frameMotif":"corner-flourish","titleFontSize":25,"dishNameFontSize":14,"descFontSize":12,"allergenFontSize":10,"weightGroup":"mild"},{"id":"royal-wedding","name":"Royal Wedding","kind":"wedding","titleFont":"font-serif","bodyFont":"font-cormorant","textColor":"#2c2532","accentColor":"#a07b35","borderColor":"#beaa76","borderStyle":"double","borderWidth":1.3,"frameMotif":"art-deco","titleFontSize":23,"dishNameFontSize":14,"descFontSize":12,"allergenFontSize":10,"weightGroup":"mild"},{"id":"garden-ceremony","name":"Garden Ceremony","kind":"wedding","titleFont":"font-script","bodyFont":"font-cormorant","textColor":"#2e4736","accentColor":"#698868","borderColor":"#92aa8e","borderStyle":"solid","borderWidth":0.9,"frameMotif":"botanical","titleFontSize":25,"dishNameFontSize":14,"descFontSize":12,"allergenFontSize":10,"weightGroup":"mild"},{"id":"monarch-navy","name":"Monarch Navy","kind":"professional","weightGroup":"bold","titleFont":"font-montserrat","bodyFont":"font-serif","textColor":"#f1f5f9","accentColor":"#0f3563","borderColor":"#284b73","borderStyle":"double","borderWidth":1,"frameMotif":"art-deco","titleFontSize":24,"dishNameFontSize":14,"descFontSize":11,"allergenFontSize":10},{"id":"crimson-gala","name":"Crimson Gala","kind":"wedding","weightGroup":"bold","titleFont":"font-serif","bodyFont":"font-cormorant","textColor":"#562a32","accentColor":"#9d283b","borderColor":"#b95b69","borderStyle":"double","borderWidth":1,"frameMotif":"corner-flourish","titleFontSize":24,"dishNameFontSize":14,"descFontSize":11,"allergenFontSize":10},{"id":"copper-regency","name":"Copper Regency","kind":"wedding","weightGroup":"bold","titleFont":"font-serif","bodyFont":"font-cormorant","textColor":"#4b3027","accentColor":"#a24d30","borderColor":"#b88f78","borderStyle":"double","borderWidth":1,"frameMotif":"corner-flourish","titleFontSize":24,"dishNameFontSize":14,"descFontSize":11,"allergenFontSize":10},{"id":"golden-celebration","name":"Golden Celebration","kind":"wedding","weightGroup":"bold","titleFont":"font-script","bodyFont":"font-cormorant","textColor":"#533c1d","accentColor":"#a57a19","borderColor":"#c9af63","borderStyle":"double","borderWidth":1,"frameMotif":"art-deco","titleFontSize":24,"dishNameFontSize":14,"descFontSize":11,"allergenFontSize":10},{"id":"linen-serif","name":"Linen Serif","kind":"professional","weightGroup":"mild","titleFont":"font-serif","bodyFont":"font-sans","textColor":"#333335","accentColor":"#8a847f","borderColor":"#cabfb1","borderStyle":"solid","borderWidth":0.6,"frameMotif":"fine-line","titleFontSize":20,"dishNameFontSize":13,"descFontSize":11,"allergenFontSize":10},{"id":"sage-elegance","name":"Sage Elegance","kind":"wedding","weightGroup":"mild","titleFont":"font-cormorant","bodyFont":"font-cormorant","textColor":"#364c40","accentColor":"#78927e","borderColor":"#a9bbaa","borderStyle":"solid","borderWidth":0.6,"frameMotif":"botanical","titleFontSize":20,"dishNameFontSize":13,"descFontSize":11,"allergenFontSize":10},{"id":"powder-blue","name":"Powder Blue","kind":"professional","weightGroup":"mild","titleFont":"font-sans","bodyFont":"font-sans","textColor":"#304156","accentColor":"#718ea4","borderColor":"#afc1d0","borderStyle":"solid","borderWidth":0.6,"frameMotif":"fine-line","titleFontSize":20,"dishNameFontSize":13,"descFontSize":11,"allergenFontSize":10},{"id":"blush-linen","name":"Blush Linen","kind":"wedding","weightGroup":"mild","titleFont":"font-script","bodyFont":"font-cormorant","textColor":"#62464d","accentColor":"#bf9ca5","borderColor":"#d2b9be","borderStyle":"solid","borderWidth":0.6,"frameMotif":"corner-flourish","titleFontSize":20,"dishNameFontSize":13,"descFontSize":11,"allergenFontSize":10},{"id":"soft-pearl","name":"Soft Pearl","kind":"professional","weightGroup":"mild","titleFont":"font-cormorant","bodyFont":"font-sans","textColor":"#4c5158","accentColor":"#87929b","borderColor":"#c8ced3","borderStyle":"solid","borderWidth":0.6,"frameMotif":"fine-line","titleFontSize":20,"dishNameFontSize":13,"descFontSize":11,"allergenFontSize":10},{"id":"almond-garden","name":"Almond Garden","kind":"wedding","weightGroup":"mild","titleFont":"font-cormorant","bodyFont":"font-sans","textColor":"#514e3e","accentColor":"#a59d75","borderColor":"#cbc5a5","borderStyle":"double","borderWidth":0.6,"frameMotif":"botanical","titleFontSize":20,"dishNameFontSize":13,"descFontSize":11,"allergenFontSize":10},{"id":"lavender-mist","name":"Lavender Mist","kind":"wedding","weightGroup":"mild","titleFont":"font-serif","bodyFont":"font-cormorant","textColor":"#534f65","accentColor":"#8b86a8","borderColor":"#bdb8d0","borderStyle":"solid","borderWidth":0.6,"frameMotif":"corner-flourish","titleFontSize":20,"dishNameFontSize":13,"descFontSize":11,"allergenFontSize":10}];
const themeRail=document.createElement('aside');themeRail.id='lab-original-theme-gallery';themeRail.hidden=true;themeRail.setAttribute('aria-label','Design theme gallery');
const themeTitle=document.createElement('h2');themeTitle.textContent='Design Theme Gallery';
const themeHint=document.createElement('p');themeHint.textContent='Select a theme to preview it on the current format.';
const themeGrid=document.createElement('div');themeGrid.className='lab-theme-grid';themeRail.append(themeTitle,themeHint,themeGrid);workspace.append(themeRail);
const wideStudio=window.matchMedia('(min-width: 1040px)');
const galleryToggle=button('Hide themes');
galleryToggle.id='studio-theme-toggle';galleryToggle.hidden=true;
galleryToggle.setAttribute('aria-controls',themeRail.id);
let galleryClosed=false;
function positionGallery(){
 if(workspaceMode!=='combined'||printReviewOnly)return;
 const right=wideStudio.matches;
 const parent=right?workspace:styleSlot;
 if(themeRail.parentElement!==parent)parent.append(themeRail);
 galleryToggle.hidden=!right;
 workspace.dataset.gallery=right?(galleryClosed?'closed':'right'):'inline';
 galleryToggle.textContent=galleryClosed?'Show themes':'Hide themes';
 galleryToggle.setAttribute('aria-expanded',String(!galleryClosed));
 themeRail.hidden=right&&galleryClosed;
}
galleryToggle.onclick=()=>{galleryClosed=!galleryClosed;positionGallery();schedulePrintFit();};
wideStudio.addEventListener('change',()=>{positionGallery();schedulePrintFit();});
const safeThemeKeys=['frameMotif','titleFont','bodyFont','textColor','accentColor','borderColor','borderStyle','borderWidth','titleFontSize','dishNameFontSize','descFontSize','allergenFontSize','bgColor'];
const galleryIds=['royal-wedding','heritage-burgundy','botanical-emerald','midnight-premier','romantic-blush','modern-minimal','executive-ivory','sage-elegance','copper-regency','lavender-mist'];
for(const id of galleryIds){
 const theme=originalThemePresets.find(preset=>preset.id===id);
 const b=document.createElement('button');b.type='button';b.className='lab-theme-choice';b.setAttribute('aria-pressed','false');
 const sample=document.createElement('span');sample.className='lab-theme-sample';sample.textContent='MENU';sample.style.color=theme.accentColor;sample.style.borderColor=theme.borderColor;sample.style.borderStyle=theme.borderStyle==='none'?'solid':theme.borderStyle;sample.style.fontFamily=({'font-serif':'Georgia, serif','font-sans':'Arial, sans-serif','font-script':'cursive','font-cormorant':'Cormorant Garamond, Georgia, serif','font-montserrat':'Montserrat, Arial, sans-serif'})[theme.titleFont]||'Georgia, serif';sample.style.fontWeight=theme.weightGroup==='bold'?'700':'400';sample.style.fontSize='18px';
 const title=document.createElement('strong');title.textContent=theme.name;const info=document.createElement('small');info.textContent=theme.kind==='wedding'?'Wedding':'Professional';b.append(sample,title,info);
 b.addEventListener('click',()=>{if(!printStudio||printReviewOnly||workView!=='style'||selector.value==='summary')return;const fmt=selector.value,patch={};for(const k of safeThemeKeys)if(Object.hasOwn(theme,k))patch[k]=theme[k];Object.assign(state.designs[fmt],draftDesigns({[fmt]:patch})[fmt]);state.design=state.designs[fmt];for(const node of themeGrid.children)node.setAttribute('aria-pressed',String(node===b));draw();});themeGrid.append(b);
}
// Import a previously AI-generated border; no external service, login or network request.
const artPanel=document.createElement('section');artPanel.id='lab-import-art';const artTitle=document.createElement('h2');artTitle.textContent='AI Design Gallery';
const artHelp=document.createElement('p');artHelp.textContent='Generate five frame treatments from one AI image, or import a saved PNG. A4, Live Station and Table Menu Cards are supported. Up to five generations per profile per UTC day. Do not enter client names or personal information.';
const artInput=document.createElement('input');artInput.type='file';artInput.accept='image/png';artInput.setAttribute('aria-label','Import generated PNG frame');const artClear=button('Remove frame'),artMessage=document.createElement('p');artMessage.setAttribute('role','status');artPanel.append(artTitle,artHelp,artInput,artClear,artMessage);themeRail.append(artPanel);
function applyImportedArt(png){if(!printStudio||printReviewOnly||!editing||!AI_ART_FORMATS.includes(selector.value))throw Error('Choose A4, Live Station or Table Menu Card in an editable draft.');if(!validFramePng(png))throw Error('Use an exported PNG frame under 45,000 characters (up to 1024 px).');const fmt=selector.value;Object.assign(state.designs[fmt],{aiBorderImage:png,aiBorderRef:'',frameMotif:png?'ai-hires':'none',aiFrameBandMm:6,borderStyle:'none'});draw();artMessage.textContent=png?'Frame applied to selected format. Save print design to retain it.':'Frame removed. Save print design to retain the change.';}
artInput.addEventListener('change',async()=>{try{const f=artInput.files?.[0];if(!f)return;if(f.type!=='image/png'||f.size>33700)throw Error('Select a compact exported PNG frame (up to 33 KB).');const fmt=selector.value;const png=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('Unable to read artwork'));r.readAsDataURL(f);});if(fmt!==selector.value)throw Error('Format changed. Select the artwork again.');applyImportedArt(png);}catch(e){artMessage.textContent=e.message;}finally{artInput.value='';}});
artClear.addEventListener('click',()=>{try{applyImportedArt('');}catch(e){artMessage.textContent=e.message;}});
let artworkImages={},aiPending=false;
const aiPrompt=document.createElement('textarea');aiPrompt.rows=3;aiPrompt.maxLength=600;aiPrompt.placeholder='Floral gold wedding border';aiPrompt.setAttribute('aria-label','Describe AI frame theme');
const aiGenerate=button('Generate 5 frame styles'),aiChoices=document.createElement('div');aiChoices.className='lab-theme-grid';artPanel.insertBefore(aiPrompt,artInput);artPanel.insertBefore(aiGenerate,artInput);artPanel.insertBefore(aiChoices,artInput);
const aiStyles=[['Gold · Fine','#a67c32',4],['Royal Blue · Double','#315697',7],['Emerald · Bold','#34794d',9],['Rose · Soft','#ad657c',5],['Charcoal · Deco','#34343e',8]];
// Preserve the generated corners and side artwork; the center remains transparent.
async function frameVariants(data){
 const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('AI image could not be decoded.'));img.src=data;});
 if(!img.naturalWidth||!img.naturalHeight)throw Error('Empty generated frame.');const result=[];
 for(const [name,color,band] of aiStyles){let png='';for(const size of [768,640,512,384,256]){
  const c=document.createElement('canvas');c.width=c.height=size;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,size,size);
  const pixels=ctx.getImageData(0,0,size,size),edge=Math.round(size*.1);const tint=[parseInt(color.slice(1,3),16),parseInt(color.slice(3,5),16),parseInt(color.slice(5,7),16)];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4,v=pixels.data;if(x>=edge&&x<size-edge&&y>=edge&&y<size-edge){v[i+3]=0;continue;}const l=(v[i]*.25+v[i+1]*.65+v[i+2]*.1)/255;if(l>.97){v[i+3]=0;continue;}for(let j=0;j<3;j++)v[i+j]=Math.round((255-(255-tint[j])*(1-l)*1.6)/24)*24;}
  ctx.putImageData(pixels,0,0);ctx.strokeStyle=color;ctx.lineWidth=Math.max(1,size*band/1800);ctx.strokeRect(size*.015,size*.015,size*.97,size*.97);if(band>=7)ctx.strokeRect(size*.05,size*.05,size*.90,size*.90);
  png=c.toDataURL('image/png');if(validFramePng(png))break;png='';}
  if(!png)throw Error('Generated frame exceeds print image limit. Try a simpler design.');result.push({name,png,color,band});}
 return result;
}

// A shared event logo is separate from native company branding. Temporary
// image bytes are never included in the normal saved design contract.
let storedLogo='',localLogo='',logoChange=null;
const logoPanel=document.createElement('section');logoPanel.id='lab-couple-logo';logoPanel.hidden=true;
const logoTitle=document.createElement('h3');logoTitle.textContent='Bride & Groom logo';
const logoInput=document.createElement('input');logoInput.type='file';logoInput.accept='image/png,image/jpeg,image/webp';logoInput.setAttribute('aria-label','Upload Bride and Groom logo');
const logoMode=document.createElement('select');for(const [value,text] of [['cloud','Save privately with event (R2)'],['local','Temporary preview only']]){const opt=document.createElement('option');opt.value=value;opt.textContent=text;logoMode.append(opt);}logoMode.setAttribute('aria-label','Logo storage');
const removeLogo=button('Remove saved logo'),clearLocal=button('Clear temporary logo'),logoVisible=document.createElement('input');logoVisible.type='checkbox';const logoLabel=document.createElement('label');logoLabel.append(logoVisible,' Show logo on selected format');
const logoNote=document.createElement('p');logoNote.setAttribute('role','status');logoPanel.append(logoTitle,logoMode,logoInput,logoLabel,removeLogo,clearLocal,logoNote);styleSlot.prepend(logoPanel);
function applyLogoPreview(){
 if(!clientPreview&&!printStudio&&!storedLogo)return;
 const image=localLogo||storedLogo;state.sharedCoupleLogo=image;
 for(const f of Object.keys(state.designs))state.designs[f].coupleLogoUrl=image;
 if(workingPresentation&&!printReviewOnly){
  if(typeof workingPresentation.company_logo==="string"){state.sharedCompanyLogo=workingPresentation.company_logo;for(const f of Object.keys(state.designs))state.designs[f].logoUrl=state.sharedCompanyLogo;}
  if(typeof workingPresentation.feedback_qr==="string")window.ragaFeedbackQrData=workingPresentation.feedback_qr;
  if(workingPresentation.feedback_copy&&state.designs['half-a4']){state.designs['half-a4'].feedbackTitle=workingPresentation.feedback_copy.title;state.designs['half-a4'].feedbackMessage=workingPresentation.feedback_copy.message;}
  if(workingPresentation.dietary_logos_v1)window.RagasaanDietary?.setLogoConfig(workingPresentation.dietary_logos_v1);
 }
}
function syncLogoPanel(){logoPanel.hidden=!printStudio||printReviewOnly||!editing||workView!=='style'||!['a4','a4-live','half-a4'].includes(selector.value);logoVisible.checked=state.design?.showCoupleLogo===true;}
async function optimizeLogo(file){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8_000_000)throw Error('Choose PNG, JPG or WebP, up to 8 MB.');
 const bitmap=await createImageBitmap(file);try{for(const limit of [1600,1200,900,600,400]){const ratio=Math.min(1,limit/Math.max(bitmap.width,bitmap.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(bitmap.width*ratio));c.height=Math.max(1,Math.round(bitmap.height*ratio));c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);const image=c.toDataURL('image/png');if(image.length<=333354)return image;}throw Error('Logo is too complex to optimise to 250 KB. Use a simpler transparent logo.');}finally{bitmap.close();}
}
logoInput.addEventListener('change',async()=>{try{if(logoPanel.hidden||saveButton.disabled||!logoInput.files?.[0])return;const mode=logoMode.value,fmt=selector.value;const image=await optimizeLogo(logoInput.files[0]);if(!canEditCanvas()||saveButton.disabled||fmt!==selector.value)throw Error('Return to an editable print draft.');if(mode==='local'){localLogo=image;logoNote.textContent='Temporary preview only; the image will not be saved.';}else{storedLogo=image;localLogo='';logoChange={action:'replace',image};logoNote.textContent='Save print design to upload this logo privately.';}if(mode==='cloud'){for(const f of ['a4','a4-live','half-a4'])state.designs[f].showCoupleLogo=true;}else state.designs[selector.value].showCoupleLogo=true;draw();}catch(e){logoNote.textContent=e.message;}finally{logoInput.value='';}});
removeLogo.addEventListener('click',()=>{if(!canEditCanvas()||saveButton.disabled)return;storedLogo='';localLogo='';logoChange={action:'remove'};draw();logoNote.textContent='Save print design to remove the reference. Older approved versions are preserved.';});
clearLocal.addEventListener('click',()=>{if(saveButton.disabled)return;localLogo='';draw();logoNote.textContent='Temporary logo cleared.';});
logoVisible.addEventListener('change',()=>{if(!canEditCanvas()||saveButton.disabled)return;state.designs[selector.value].showCoupleLogo=logoVisible.checked;draw();});
const canvasTools=document.createElement('div');canvasTools.id='lab-canvas-tools';canvasTools.hidden=true;canvasTools.setAttribute('aria-label','Live canvas preview zoom');
const canvasLabel=document.createElement('strong');canvasLabel.textContent='Live preview';
const zoomOut=document.createElement('button'),zoomIn=document.createElement('button'),fitBtn=document.createElement('button'),widthBtn=document.createElement('button'),expandBtn=document.createElement('button'),zoomText=document.createElement('span');
for(const [b,label,aria] of [[zoomOut,'−','Zoom out'],[zoomIn,'+','Zoom in'],[fitBtn,'Fit Page','Fit whole page'],[widthBtn,'Fit Width','Fit available canvas width'],[expandBtn,'Expand preview','Expand preview']]){b.type='button';b.textContent=label;b.setAttribute('aria-label',aria);}
zoomText.setAttribute('aria-live','polite');canvasTools.append(canvasLabel,zoomOut,zoomText,zoomIn,fitBtn,widthBtn,expandBtn);workspace.before(canvasTools);
let canvasZoom=null,pageIndex=0,canvasFitMode='page';
const prevPage=button('‹'),nextPage=button('›'),pageLabel=document.createElement('span');
prevPage.setAttribute('aria-label','Previous preview page');nextPage.setAttribute('aria-label','Next preview page');pageLabel.setAttribute('aria-live','polite');
canvasTools.append(prevPage,pageLabel,nextPage);
prevPage.addEventListener('click',()=>{pageIndex=Math.max(0,pageIndex-1);fitPrintCanvas();});
nextPage.addEventListener('click',()=>{pageIndex++;fitPrintCanvas();});
// Fit against the stable outer viewport, not the scrollbars created by zoom.
let printFitFrame=0;
function schedulePrintFit(){if(!printStudio||selector.value==='summary'||printFitFrame)return;printFitFrame=requestAnimationFrame(()=>{printFitFrame=0;fitPrintCanvas();});}
function fitPrintCanvas(){
 if(!printStudio||selector.value==='summary'||!output.isConnected)return;
 const viewport=output.getBoundingClientRect();
 if(viewport.width<50||viewport.height<50)return;
 const pages=[...paper.querySelectorAll(':scope > .print-sheet')];
 prevPage.hidden=nextPage.hidden=pageLabel.hidden=false;zoomIn.hidden=zoomOut.hidden=false;
 if(!pages.length){if(pageLabel.textContent!=='No pages')pageLabel.textContent='No pages';return;}
 pageIndex=Math.max(0,Math.min(pageIndex,pages.length-1));
 const page=pages[pageIndex];
 pages.forEach((node,i)=>{const inactive=i!==pageIndex;if(node.hasAttribute('data-lab-page-inactive')!==inactive)node.toggleAttribute('data-lab-page-inactive',inactive);});
 const width=page.offsetWidth||794,height=page.offsetHeight||1123;
 // Allow fixed padding and scrollbar space regardless of current scrollbar visibility.
 const widthFit=Math.max(.05,(viewport.width-24)/width),heightFit=Math.max(.05,(viewport.height-24)/height);
 const fitted=canvasFitMode==='width'?Math.min(2.5,widthFit):Math.min(2.5,widthFit,heightFit);
 const scale=canvasZoom===null?Math.floor(fitted*1000)/1000:canvasZoom;
 if(Math.abs((Number(paper.style.zoom)||1)-scale)>.0005||!paper.style.zoom)paper.style.zoom=String(scale);
 const zoomLabel=Math.round(scale*100)+'%',label=(pageIndex+1)+' / '+pages.length;
 for(const [b,mode] of [[fitBtn,'page'],[widthBtn,'width']]){const pressed=String(canvasZoom===null&&canvasFitMode===mode);if(b.getAttribute('aria-pressed')!==pressed)b.setAttribute('aria-pressed',pressed);}
 if(zoomText.textContent!==zoomLabel)zoomText.textContent=zoomLabel;
 if(pageLabel.textContent!==label)pageLabel.textContent=label;
 if(prevPage.disabled!==(pageIndex===0))prevPage.disabled=pageIndex===0;
 if(nextPage.disabled!==(pageIndex>=pages.length-1))nextPage.disabled=pageIndex>=pages.length-1;
}
const setZoom=delta=>{const prior=Number(paper.style.zoom)||1;canvasZoom=Math.max(.2,Math.min(2.5,prior+delta));fitPrintCanvas();};
zoomOut.addEventListener('click',()=>setZoom(-.1));zoomIn.addEventListener('click',()=>setZoom(.1));fitBtn.addEventListener('click',()=>{canvasFitMode='page';canvasZoom=null;fitPrintCanvas();});widthBtn.addEventListener('click',()=>{canvasFitMode='width';canvasZoom=null;fitPrintCanvas();});
expandBtn.addEventListener('click',()=>{const expanded=workspace.dataset.expanded!=='yes';workspace.dataset.expanded=expanded?'yes':'no';expandBtn.setAttribute('aria-pressed',String(expanded));expandBtn.textContent=expanded?'Show controls':'Expand preview';canvasFitMode='width';canvasZoom=null;schedulePrintFit();});
window.addEventListener('resize',schedulePrintFit);
if(typeof ResizeObserver==='function')new ResizeObserver(schedulePrintFit).observe(output,{box:'border-box'});


const liveTotals=document.createElement('section');liveTotals.id='lab-live-totals';
function refreshLiveTotals(){
 liveTotals.replaceChildren();const heading=document.createElement('h3');heading.textContent='Meal-wise consolidated declarations';liveTotals.append(heading);
 const labels=values=>[...new Map(values.filter(v=>typeof v==='string'&&v.trim()&&!/^[-–—]+$/.test(v.trim())).map(v=>[v.trim().toLowerCase(),v.trim()])).values()].sort((a,b)=>a.localeCompare(b));
 for(const meal of eventSessions){const rows=eventRecords.filter(i=>i.sessionId===meal.id);if(!rows.length)continue;const p=document.createElement('p'),name=document.createElement('strong');name.textContent=meal.name+': ';p.append(name,document.createTextNode('Declared: '+(labels(rows.flatMap(i=>i.allergens||[])).join(', ')||'⚠')+' · May contain: '+(labels(rows.flatMap(i=>i.mayContain||[])).join(', ')||'-')));liveTotals.append(p);}
 const note=document.createElement('p');note.textContent='Draft only. Empty or missing declarations must be verified; not confirmation of absence.';liveTotals.append(note);
}
function fitWorkingSummary(){if(selector.value!=='summary'||!active||!output.clientWidth)return;try{ragaSummaryZoomMode='manual';ragaSummaryZoomScale=Math.max(.2,Math.min(1,(output.clientWidth-20)/794));fitSummaryScreen();}catch{}}
new ResizeObserver(fitWorkingSummary).observe(output);
new MutationObserver(()=>{if(active&&selector.value==='summary'){refreshLiveTotals();fitWorkingSummary();}}).observe(summary,{childList:true,subtree:true});

const nativeProofPrint=window.print.bind(window);
window.print=()=>{status.textContent='Printing disabled in local QA preview.';};
let proofReview=null,proofPending='',proofVerified='',proofExpires=0;
const proofButton=document.createElement('button');proofButton.type='button';proofButton.id='lab-print-selected';proofButton.hidden=true;proofButton.textContent='Verify staging print proof';saveStatus.after(proofButton);
const proofNote=document.createElement('span');proofNote.hidden=true;saveStatus.after(proofNote);
const formatCopies=new Map(),copyField=document.createElement('label'),copyInput=document.createElement('input');copyField.hidden=true;copyField.className='lab-action-row';copyField.append(document.createTextNode('Print Qty '),copyInput);copyInput.type='number';copyInput.min='1';copyInput.max='100';copyInput.step='1';copyInput.value='1';copyInput.setAttribute('aria-label','Complete format copies');copyInput.style.width='64px';proofButton.before(copyField);
copyInput.addEventListener('input',()=>syncQuantity(selector.value,copyInput.value,false));
const tagFormatsForPrint=new Set(['a8-grid','foldtags-grid','a6-grid','canape-grid']);
function repeatPrintSheets(root,sheets){
 const n=Number(formatCopies.get(selector.value)??'1');if(!Number.isInteger(n)||n<1||n>100)throw Error('Enter a whole print quantity from 1 to 100.');if(n*sheets.length>500)throw Error('Print up to 500 pages in a batch. Reduce Print Qty.');
 for(let i=1;i<n;i++)for(const sheet of sheets)root.append(sheet.cloneNode(true));
}
const formatActions=document.createElement('div');formatActions.className='lab-format-actions';formatActions.hidden=true;formatActions.setAttribute('aria-label','Print menu formats');proofNote.after(formatActions);
const draftProofEnabled=()=>draftProof&&printStudio&&!printReviewOnly&&(productionPrintAllowed(new URL(location.href).origin,true)||stagingProofAllowed(new URL(location.href).origin,true))&&new URLSearchParams(location.search).get('draft-proof')==='1';
const formatHasDishes=f=>eventRecords.some(i=>{const m=eventSessions.find(x=>x.id===i.sessionId);return matchesSession(i)&&m&&ragaAllowedFormats(m,i.menuCourse).includes(f)&&(!Array.isArray(i.draftPrintFormats)||i.draftPrintFormats.includes(f));});
const currentFormatHasDishes=()=>selector.value!=='summary'&&(state.formatMenus?.[selector.value]||[]).length>0;
const selectedFormatName=()=>selector.selectedOptions[0]?.textContent||'selected format';
// Original-style format tiles in Design, individual format jobs in Print.
const formatPickers=document.createElement('section');formatPickers.id='lab-design-formats';const formatHeading=document.createElement('h3');formatHeading.textContent='Type of Menu Card/Tags';formatPickers.append(formatHeading);const tileGrid=document.createElement('div');tileGrid.className='lab-format-tiles';formatPickers.append(tileGrid);styleSlot.prepend(formatPickers);
const printRail=document.createElement('section');printRail.id='lab-print-rail';printRail.hidden=true;summarySlot.prepend(printRail);
const printHeading=document.createElement('h3');printHeading.textContent='Print & Downloads';printRail.append(printHeading);
const individual=document.createElement('section');individual.className='lab-print-block';const individualTitle=document.createElement('h4');individualTitle.textContent='Print individual formats';individual.append(individualTitle);printRail.append(individual);
const finalPreview=document.createElement('section');finalPreview.className='lab-print-block';const previewTitle=document.createElement('h4');previewTitle.textContent='Final Preview';finalPreview.append(previewTitle);const previewSelect=labelled(finalPreview,'Preview format','select');printRail.append(finalPreview);
const batch=document.createElement('details');batch.className='lab-print-block';const batchTitle=document.createElement('summary');batchTitle.textContent='Batch Print & Save';batch.append(batchTitle);const batchNote=document.createElement('p');batchNote.textContent='Quantity repeats the complete set. Tags per dish replaces saved counts for this print only. Each format opens separately.';batch.append(batchNote);const batchRows=document.createElement('div');batch.append(batchRows);const batchStart=button('Prepare print jobs'),batchNext=button('Print next job / PDF'),batchStatus=document.createElement('p');batchNext.hidden=true;batch.append(batchStart,batchNext,batchStatus);printRail.append(batch);
const studioPrint=document.createElement('details'),studioHeading=document.createElement('summary');
studioHeading.textContent='Print, PDF & batch quantities';studioPrint.append(studioHeading);studioPrint.id='studio-jobs';
const sessionPick=document.createElement('select');sessionPick.setAttribute('aria-label','Preview and print meal session');sessionPick.add(new Option('All meal sessions',''));
formatHeading.textContent='Menu format';
sessionPick.onchange=()=>{
 invalidateBatch();
 if(!formatHasDishes(selector.value))selector.value=Object.keys(formatLabels).find(formatHasDishes)||selector.value;
 selectFormat(selector.value);
};
const matchesSession=i=>workspaceMode!=='combined'||printReviewOnly||!sessionPick.value||sessionPick.value===i.sessionId;
const formatUI=new Map();let printJobs=[];
function selectFormat(f){selector.value=f;selector.dispatchEvent(new Event('change'));}
function invalidateBatch(){
 printJobs=[];batchNext.hidden=true;batchStatus.textContent='';
}
function syncQuantity(f,value,include){
 formatCopies.set(f,value);
 const u=formatUI.get(f);
 if(u){u.qty.value=value;if(include)u.check.checked=true;}
 if(selector.value===f)copyInput.value=value;
 invalidateBatch();
}
function startFormatPrint(f){
 selectFormat(f);
 if(!draftProofEnabled()||proofButton.disabled||selector.value!==f)throw Error('Select a printable format with assigned dishes.');
 printDraftProof();
 proofNote.textContent=workingPrintReady?'Print dialogue opened.':'Watermarked draft proof only.';
}
let compactPrint=false;
const symbols={
 'a4':'M5 2H15L19 6V22H5Z M14 2V7H19 M8 11H16 M8 15H16 M8 19H13',
 'a4-live':'M3 16H21 M5 16A7 7 0 0 1 19 16 M12 9V6 M10 6H14 M2 19H22 M6 5L5 3 M18 5L19 3',
 'half-a4':'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20 M5 9H9 M15 9H19 M5 13H9 M15 13H19',
 'foldtags-grid':'M2 19L7 5H18L22 19Z M7 5L11 19 M12 11H17 M13 14H18',
 'a8-grid':'M3 6H21V18H3Z','a6-grid':'M5 3H19V21H5Z',
 'canape-grid':'M5 22V2L21 6L5 12 M2 22H8'
};
const tagQuick=document.createElement('label'),quickCount=document.createElement('select');
function setupCompactPrint(){
 compactPrint=true;
 studioHeading.textContent='Batch print';printTitle.textContent='Dish formats & saved copies';
 tagQuick.className='tag-quick';tagQuick.append('Tags per dish',quickCount);formatPickers.append(tagQuick);
 for(const v of ['','1','2','3','4'])quickCount.add(new Option(v||'Saved counts',v));
 quickCount.onchange=()=>{const input=formatUI.get(selector.value).perDish;input.value=quickCount.value;input.dispatchEvent(new Event('change'));};
 batchNote.textContent='One print dialogue per selected format.';
 const head=document.createElement('div');head.className='lab-batch-row batch-head';
 for(const title of ['','Format','Sets','Per dish']){const span=document.createElement('span');span.textContent=title;head.append(span);}
 batchRows.prepend(head);
 for(const [f,{tile,perDish,check}] of formatUI){
  const label=formatLabels[f];
  if(perDish){const field=perDish.parentNode;perDish.options[0].text='Saved';check.parentNode.append(perDish);field.remove();perDish.addEventListener('change',()=>{if(selector.value===f){quickCount.value=perDish.value;draw();}});}
  tile.title=label;tile.setAttribute('aria-label',label);
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  for(const [key,val] of Object.entries({viewBox:'0 0 24 24',width:25,height:25,fill:'none',stroke:'currentColor','stroke-width':1.5,'stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(key,val);
  path.setAttribute('d',symbols[f]);svg.append(path);
  if(f==='a8-grid'||f==='a6-grid'){const t=document.createElementNS(ns,'text');t.setAttribute('x','12');t.setAttribute('y','15');t.setAttribute('text-anchor','middle');t.setAttribute('style','font:bold 8px Arial;fill:currentColor;stroke:none');t.textContent=label.slice(0,2);svg.append(t);}
  tile.replaceChildren(svg);
 }
}
for(const [f,label] of Object.entries(formatLabels)){
 const tile=button(label);tile.dataset.printFormat=f;tile.addEventListener('click',()=>selectFormat(f));tileGrid.append(tile);
 const row=document.createElement('div');row.className='lab-individual-format';
 const name=document.createElement('span');name.textContent=label;
 const pdf=button('PDF'),print=button('Print');pdf.title='Choose Save as PDF in the system print dialogue';
 for(const btn of [pdf,print])btn.addEventListener('click',()=>{try{startFormatPrint(f);}catch(error){proofNote.textContent=error.message;}});
 row.append(name,pdf,print);individual.append(row);
 const opt=document.createElement('option');opt.value=f;opt.textContent=label;previewSelect.append(opt);
 const job=document.createElement('label');job.className='lab-batch-row';
 const check=document.createElement('input');check.type='checkbox';check.addEventListener('change',invalidateBatch);
 const qty=document.createElement('input');qty.type='number';qty.min='1';qty.max='100';qty.value='1';qty.setAttribute('aria-label',label+' batch quantity');
 qty.addEventListener('input',()=>syncQuantity(f,qty.value,true));
 const text=document.createElement('span');text.textContent=label;job.append(check,text,qty);batchRows.append(job);
 let perDish=null;
 if(tagFormatsForPrint.has(f)){
  const field=document.createElement('label');field.className='lab-tag-count';field.textContent='Tags per dish ';
  perDish=document.createElement('select');perDish.setAttribute('aria-label',label+' per dish');
  for(const v of ['','1','2','3','4'])perDish.add(new Option(v||'Saved counts',v));
  perDish.addEventListener('change',()=>{check.checked=true;invalidateBatch();});
  field.append(perDish);batchRows.append(field);
 }
 formatUI.set(f,{tile,pdf,print,opt,check,qty,perDish});
}
previewSelect.addEventListener('change',()=>selectFormat(previewSelect.value));
batchStart.addEventListener('click',()=>{
 invalidateBatch();
 const pending=[];
 for(const [f,u] of formatUI){
  if(!u.check.checked||u.check.disabled)continue;
  const n=Number(u.qty.value);
  if(!Number.isInteger(n)||n<1||n>100){batchStatus.textContent='Enter whole quantities from 1 to 100.';u.qty.focus();return;}
  pending.push({f,n});
 }
 printJobs=pending;batchNext.hidden=!printJobs.length;
 batchStatus.textContent=printJobs.length?printJobs.map(({f,n})=>formatLabels[f]+' × '+n).join(' · '):'Select at least one non-empty format.';
});
batchNext.addEventListener('click',()=>{
 const job=printJobs[0];if(!job)return;
 try{
  startFormatPrint(job.f);
  printJobs.shift();batchNext.hidden=!printJobs.length;
  batchStatus.textContent=formatLabels[job.f]+' × '+job.n+' opened. '+printJobs.length+' jobs remaining.';
 }catch(error){batchStatus.textContent=formatLabels[job.f]+' paused. '+error.message;}
});
function showFormatActions(){
 formatActions.hidden=true;formatPickers.hidden=!printStudio||workView!=='style'||printReviewOnly;printRail.hidden=!printStudio||(workspaceMode!=='combined'&&workView!=='print')||printReviewOnly;
 previewSelect.value=selector.value;
 if(compactPrint){
  formatHeading.textContent=formatLabels[selector.value]||'Format';
  const current=formatUI.get(selector.value)?.perDish;
  tagQuick.hidden=!current;quickCount.value=current?.value||'';
  for(const [f,u] of formatUI)u.check.parentNode.hidden=!formatHasDishes(f);
 }
 for(const [f,u] of formatUI){u.tile.hidden=workspaceMode==='combined'&&!formatHasDishes(f);u.tile.setAttribute('aria-pressed',String(f===selector.value));const okay=draftProofEnabled()&&formatHasDishes(f);u.pdf.disabled=u.print.disabled=u.check.disabled=u.qty.disabled=!okay;if(u.perDish)u.perDish.disabled=!okay;if(!okay)u.check.checked=false;}
}
const servicePrint=()=>productionPrintAllowed(new URL(location.href).origin,printReviewOnly)&&proofReview?.productionPrintReady===true&&new URLSearchParams(location.search).get('production-print')==='1';
const proofEnabled=()=>servicePrint()||stagingProofAllowed(new URL(location.href).origin,printReviewOnly)&&new URLSearchParams(location.search).get('staging-proof')==='1';
function resetProof(){proofPending='';proofVerified='';proofExpires=0;proofButton.disabled=false;proofButton.textContent=servicePrint()?'Verify approved service print':'Verify staging print proof';}
function proofControls(){
 if(workspaceMode==='style'||(workspaceMode!=='combined'&&!printReviewOnly&&workView==='style')){showFormatActions();proofButton.hidden=proofNote.hidden=copyField.hidden=formatActions.hidden=true;return;}
 const entry=proofFormatEntry(proofReview,selector.value),enabled=proofEnabled(),draft=draftProofEnabled();
 proofButton.hidden=!printStudio&&!enabled;proofNote.hidden=!printStudio&&!enabled;copyField.hidden=!(draft||enabled)||selector.value==='summary';copyInput.value=formatCopies.get(selector.value)??'1';showFormatActions();
 proofButton.disabled=draft?!currentFormatHasDishes():!enabled||!entry||!!proofPending;
 if(draft){proofButton.textContent='Print '+selectedFormatName()+(workingPrintReady?' / Save PDF':' — draft proof / PDF');proofNote.textContent=workingPrintReady?(workspaceMode==='combined'?'':'Current menu print. Operational handover approval remains separate.'):'Watermarked DRAFT — NOT FOR SERVICE. Clean working-menu printing is not enabled in this deployment.';}
 else if(!enabled){proofButton.textContent='Print '+selectedFormatName()+' (unavailable)';proofNote.textContent='Printing is not enabled in this environment.';}
 else if(!entry){proofButton.textContent='Print '+selectedFormatName();proofNote.textContent='Select a non-empty service format with complete saved assignments.';}
 else if(!proofPending&&!proofVerified){proofButton.textContent=(servicePrint()?'Verify & print ':'Verify proof: ')+selectedFormatName();proofNote.textContent='Verify this saved format before printing or saving PDF.';}
}
// The original single-format preview renders one card per item. Expand only
// for print, then restore the editor even if the layout check fails.
function renderPrintCopies(root){
 const fmt=selector.value;
 if(!['a8-grid','foldtags-grid','a6-grid','canape-grid'].includes(fmt))return renderPreview(root);
 const original=state.formatMenus[fmt],items=state.event.items;
 const expanded=original.flatMap(item=>{
  const perDish=draftProofEnabled()&&formatUI.get(fmt)?.perDish?.value;
  const copies=perDish?Number(perDish):item.tagCopies?.[fmt]??1;
  if(!Number.isInteger(copies)||copies<1||copies>4)throw Error('Check the saved tag copy count.');
  return Array.from({length:copies},()=>item);
 });
 try{state.formatMenus[fmt]=expanded;state.event.items=expanded;renderPreview(root);}
 finally{state.formatMenus[fmt]=original;state.event.items=items;}
}
function printDraftProof(){
 if(!draftProofEnabled()||!currentFormatHasDishes())throw Error('Choose a non-empty draft format.');
 draw();
 const root=document.createElement('div');root.id='raga-single-print-root';document.getElementById(root.id)?.remove();document.body.append(root);document.body.classList.add('lab-staging-proof-print');
 const cleanup=()=>{root.remove();document.body.classList.remove('lab-staging-proof-print');window.removeEventListener('afterprint',cleanup);proofControls();};
 try{
  renderPrintCopies(root);
  const sheets=[...root.querySelectorAll(':scope > .print-sheet')];
  if(!sheets.length)throw Error('No pages to print for this selection.');
  if(hasMenuPrintOverflow(root)){
   const dish=root.querySelector('[data-overflow-warning][data-label-dish-uid] [data-print-dish-field="name"]');
   throw Error(dish?'Text does not fit. Shorten the print name for '+dish.textContent:'Text exceeds the page. Adjust the layout before printing.');
  }
  const cards=[...root.querySelectorAll('.paper-a8-single,.paper-foldtags-single,.paper-a6-single,.paper-canape-single')];
  if(!workingPrintReady)for(const node of [...sheets,...cards]){
   const stamp=document.createElement('span');stamp.className='lab-proof-stamp';stamp.textContent='DRAFT — NOT FOR SERVICE';node.style.position='relative';node.append(stamp);
  }
  repeatPrintSheets(root,sheets);readOnly(root);proofButton.disabled=true;window.addEventListener('afterprint',cleanup,{once:true});nativeProofPrint();
 }catch(e){cleanup();throw e;}
}
function printStagingProof(){
 const fmt=selector.value,entry=proofFormatEntry(proofReview,fmt);
 if(!proofEnabled()||!entry||proofVerified!==fmt||Date.now()>proofExpires)throw Error('Verify the approved snapshot again.');
 // Restore the verified snapshot instead of trusting a mutable preview.
 const design=proofReview.savedDraft.designs||{};
 if(servicePrint()){for(const d of Object.values(design)){if(d.coupleLogoRef&&!proofReview.logoImages?.[d.coupleLogoRef]||d.aiBorderRef&&!proofReview.artworkImages?.[d.aiBorderRef])throw Error('Approved image unavailable. Printing blocked.');}}
 loadDraft(validateRendererPreviewPackage(proofReview.savedDraft),design);selector.value=fmt;draw();
 if((state.formatMenus[fmt]||[]).length!==entry.dishes)throw Error('Original renderer dish count differs from the approved manifest.');
 const root=document.createElement('div');root.id='raga-single-print-root';document.getElementById(root.id)?.remove();document.body.append(root);document.body.classList.add('lab-staging-proof-print');
 const cleanup=()=>{root.remove();document.body.classList.remove('lab-staging-proof-print');window.removeEventListener('afterprint',cleanup);resetProof();};
 try{
  renderPrintCopies(root);
  const sheets=[...root.querySelectorAll(':scope > .print-sheet')];if(!sheets.length||hasMenuPrintOverflow(root))throw Error('Original layout is empty or text overflows. Correct the design before service printing.');
  const tags={'a8-grid':'.paper-a8-single','foldtags-grid':'.paper-foldtags-single','a6-grid':'.paper-a6-single','canape-grid':'.paper-canape-single'};
  const cards=tags[fmt]?[...root.querySelectorAll(tags[fmt])]:[];
  if(entry.tagCopies!==null&&cards.length!==entry.tagCopies)throw Error('Original tag count differs from the approved manifest.');
  if(!servicePrint())for(const node of [...sheets,...cards]){const stamp=document.createElement('span');stamp.className='lab-proof-stamp';stamp.textContent='STAGING PROOF — NOT FOR SERVICE';node.style.position='relative';node.append(stamp);}
  repeatPrintSheets(root,sheets);readOnly(root);resetProof();proofButton.disabled=true;window.addEventListener('afterprint',cleanup,{once:true});nativeProofPrint();
 }catch(e){cleanup();throw e;}
}

window.open=()=>null;
document.addEventListener('click',e=>{if(e.target.closest('a'))e.preventDefault();},true);
document.addEventListener('submit',e=>e.preventDefault(),true);
function readOnly(target){for(const el of target.querySelectorAll('[contenteditable]'))el.setAttribute('contenteditable','false');target.inert=true;}
// Native renderer nodes are regenerated after every style change. Reapply the same
// narrow editing policy every time, including after the original event handlers.
const canEditCanvas=()=>workspaceMode!=='print'&&workView==='style'&&printStudio&&editing&&!printReviewOnly&&(linkedRevision!==null||draftProof)&&selector.value!=='summary';
function enableDraftCanvas(){
 if(!canEditCanvas()){readOnly(paper);return;}
 paper.inert=false;
 for(const n of paper.querySelectorAll('[contenteditable],[data-print-copy],[data-print-dish-field]')){
  if(!n.dataset.printCopy&&n.getAttribute('onblur')?.includes('state.design.menuHeading='))n.dataset.printCopy='menuHeading';
  const key=n.dataset.printCopy;
  if(n.dataset.printDishField&&n.dataset.printDishUid&&['name','desc'].includes(n.dataset.printDishField)){
   n.setAttribute('contenteditable','plaintext-only');n.removeAttribute('oninput');n.removeAttribute('onblur');n.title='Edit printed wording only — verify it accurately describes the dish';continue;
  }
  n.setAttribute('contenteditable',['printEventTitle','clientCoupleTitle','tableMenuHeading','menuHeading','liveTitle','mealHeading','printVenue','printDate','clientWelcomeMessage','courseHeading'].includes(key)?'plaintext-only':'false');
  if(key){n.dataset.headingFormat=state.layout;n.removeAttribute('oninput');n.removeAttribute('onblur');n.title='Edit printed heading only';}
 }
 for(const n of paper.querySelectorAll('.canvas-remove-class'))n.hidden=true;
 for(const n of paper.querySelectorAll('[data-preview-drag-uid]'))n.title='Drag to reorder within the same meal and course';
}
new MutationObserver(()=>{if(paper.isConnected)enableDraftCanvas();}).observe(paper,{childList:true,subtree:true});
function captureHeading(n){
 const key=n.dataset.printCopy,value=key==='clientWelcomeMessage'?n.innerText.trim():n.innerText.replace(/\s+/g,' ').trim(),fmt=n.dataset.headingFormat||state.layout;
 if(key==='clientWelcomeMessage'){
  if(value.length>1800||/[<>\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value))return false;
  Object.assign(state.designs[fmt],{clientWelcomeMessage:value,printWelcomeOverride:true});return true;
 }
 if(value.length>180||/[<>\x00-\x1f]/.test(value))return false;
 if(key==='courseHeading'){
  const sessionId=n.dataset.courseSession,course=n.dataset.courseOriginal;
  if(!eventSessions.some(m=>m.id===sessionId)||!course)return false;
  const headings=(state.designs[fmt].printCourseHeadings||[]).filter(x=>x.sessionId!==sessionId||x.course!==course);
  const patch=draftDesigns({[fmt]:{printCourseHeadings:[...headings,{sessionId,course,label:value}]}})[fmt];
  if(!patch?.printCourseHeadings?.some(x=>x.sessionId===sessionId&&x.course===course))return false;
  Object.assign(state.designs[fmt],patch);return true;
 }
 if(key==='mealHeading'){const session=eventSessions.find(s=>s.id===n.dataset.printSession);if(!session)return false;session.printHeading=value;return true;}
 const patch=draftDesigns({[fmt]:{[key]:value}})[fmt];if(!patch||!Object.hasOwn(patch,key))return false;Object.assign(state.designs[fmt],patch);return true;
}
function capturePrintDish(n){
 const item=eventRecords.find(i=>String(i.eventUid)===n.dataset.printDishUid),key=n.dataset.printDishField,fmt=selector.value;
 if(!item||!['name','desc'].includes(key)||!['a4','a4-live','half-a4','a8-grid','foldtags-grid','a6-grid','canape-grid'].includes(fmt))return false;
 const value=n.innerText.replace(/\s+/g,' ').trim();
 if((key==='name'&&!value)||value.length>(key==='name'?180:3000)||/[<>\x00-\x1f]/.test(value))return false;
 item.printText={...(item.printText||{}),[fmt]:{...(item.printText?.[fmt]||{}),[key]:value}};
 return true;
}
paper.addEventListener('input',e=>{const n=e.target.closest('[data-print-dish-field]');if(!canEditCanvas()||!n)return;e.stopImmediatePropagation();if(!capturePrintDish(n))status.textContent='Enter valid printed dish wording; the original dish and allergens are retained.';},true);
paper.addEventListener('focusout',e=>{const n=e.target.closest('[data-print-dish-field]');if(!canEditCanvas()||!n)return;e.stopImmediatePropagation();const ok=capturePrintDish(n);draw();if(!ok)status.textContent='Invalid printed wording — previous valid value retained.';else saveStatus.textContent='Printed wording changed. Save the design to retain it. Dish identity and allergens are unchanged.';},true);
paper.addEventListener('keydown',e=>{if(canEditCanvas()&&e.key==='Enter'&&e.target.closest('[data-print-dish-field]')){e.preventDefault();e.target.blur();}},true);
paper.addEventListener('input',e=>{const n=e.target.closest('[data-print-copy]');if(!canEditCanvas()||!n)return;e.stopImmediatePropagation();if(!captureHeading(n))status.textContent=n.dataset.printCopy==='clientWelcomeMessage'?'Use plain text up to 1800 characters.':'Use plain text up to 180 characters.';},true);
paper.addEventListener('focusout',e=>{const n=e.target.closest('[data-print-copy]');if(!canEditCanvas()||!n)return;e.stopImmediatePropagation();const ok=captureHeading(n);draw();if(!ok)status.textContent='Invalid printed wording — previous valid value retained.';else saveStatus.textContent='Design wording changed · Save design';},true);
paper.addEventListener('keydown',e=>{if(canEditCanvas()&&e.key==='Enter'&&e.target.closest('[data-print-copy]:not([data-print-copy="clientWelcomeMessage"])')){e.preventDefault();e.target.blur();}},true);
let draggingPrintUid='';
paper.addEventListener('dragstart',e=>{const h=e.target.closest('[data-preview-drag-uid]');if(!h||!canEditCanvas())return;e.stopImmediatePropagation();draggingPrintUid=h.dataset.previewDragUid;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',draggingPrintUid);},true);
paper.addEventListener('dragover',e=>{if(canEditCanvas()&&draggingPrintUid&&e.target.closest('[data-preview-drop-item-uid]')){e.preventDefault();e.stopImmediatePropagation();e.dataTransfer.dropEffect='move';}},true);
paper.addEventListener('drop',e=>{if(!draggingPrintUid||!canEditCanvas())return;e.preventDefault();e.stopImmediatePropagation();const target=e.target.closest('[data-preview-drop-item-uid]');try{if(target){eventRecords=reorderPrintItems(eventRecords,draggingPrintUid,target.dataset.previewDropItemUid);draw();refreshPrintPicker();}}catch(err){status.textContent=err.message;}finally{draggingPrintUid='';}},true);
paper.addEventListener('dragend',()=>{draggingPrintUid='';},true);
function draw(){
 if(!active)return;
 publishTimingPreview();
 queueLiveSave();
 const fmt=selector.value;
 if(fmt==='summary'){
  if(menuBuildOnly){if(output.contains(paper)||output.contains(summary))output.replaceChildren();showEditors();renderCompactMenu();status.textContent='';return;}
  if(summary.parentNode!==output||liveTotals.parentNode!==output)output.replaceChildren(summary,liveTotals);renderEventSummary();refreshLiveTotals();fitWorkingSummary();readOnly(summary);showEditors();
  status.textContent='Original summary · revision '+active.sourceRevision+' · '+($('summary-page-count')?.textContent||'fit not checked')+(printReviewOnly?' · READ-ONLY REVIEW':' · DRAFT');return;
 }
 // Only render dishes eligible for the selected format according to original rules.
 for(const item of eventRecords){const meal=eventSessions.find(s=>s.id===item.sessionId);item.printFormats=matchesSession(item)&&meal&&ragaAllowedFormats(meal,item.menuCourse).includes(fmt)&&(printReviewOnly?Array.isArray(item.draftPrintFormats)&&item.draftPrintFormats.includes(fmt):!Array.isArray(item.draftPrintFormats)||item.draftPrintFormats.includes(fmt))?[fmt]:[];item.tagCopies={...(item.draftTagCopies||{})};}
 normalizeEventFormatRecords();if(paper.parentNode!==output)output.replaceChildren(paper);applyLogoPreview();
 if(workspaceMode==='combined'&&draftProofEnabled()&&tagFormatsForPrint.has(fmt))paper.dataset.tagPreview=formatUI.get(fmt)?.perDish?.value||'saved';
 else delete paper.dataset.tagPreview;
 setLayout(fmt);if(canEditCanvas())enableDraftCanvas();else readOnly(paper);showEditors();syncLogoPanel();if(printStudio)schedulePrintFit();
 const n=eventRecords.filter(x=>x.printFormats.includes(fmt)).length;
 status.textContent=n?('Original '+selector.selectedOptions[0].text+' · '+n+' selected / eligible dishes'+(printReviewOnly?' · READ-ONLY REVIEW':' · DRAFT')):'No dishes in this saved menu are eligible for this format. Choose another menu or format.';
 if(n&&workspaceMode==='combined'&&!printReviewOnly)status.textContent='';
 if(!n&&!printStudio)output.replaceChildren();
 if(printStudio)proofControls();
}
function loadDraft(value,designs={}){
 if(!initialDesigns)initialDesigns=structuredClone(state.designs);
 const candidate=structuredClone(value.snapshot);
 candidate.designs=structuredClone(initialDesigns);
 for(const [fmt,design] of Object.entries(draftDesigns(designs))){Object.assign(candidate.designs[fmt]||{},design);if(design.aiBorderRef&&artworkImages[design.aiBorderRef])candidate.designs[fmt].aiBorderImage=artworkImages[design.aiBorderRef];}
 if(!restoreEventSnapshot(candidate))throw Error('Draft loading cancelled');
 state.event.planningEventNo=value.snapshot.planningEventNo||'';if(hostWelcomeNote!==null)state.event.hostWelcomeNote=hostWelcomeNote;
 state.masterDB=structuredClone(value.snapshot.items);
 active=structuredClone(value);editing=false;toggle.disabled=false;selector.disabled=false;selector.value=printStudio?'a4':'summary';draw();
}
const nonce=new URLSearchParams(location.hash.slice(1)).get('handoff');
const peer=window.opener;
function liveCandidate(allowEmpty=false){return prepareRendererDraft(active,eventSnapshot(),state.designs,{allowEmpty});}
function queueLiveSave(){
 if(!liveSave||!active||linkedRevision===null||printReviewOnly||!peer||!validNonce(nonce))return;
 let dirty=true;try{dirty=JSON.stringify(liveCandidate(true))!==liveFingerprint||instructionsDirty();}catch{}
 peer.postMessage({protocol:PROTOCOL,nonce,type:'draft-state',live:true,dirty},MAIN);
 clearTimeout(liveTimer);
 if(!dirty||liveFailed)return;
 liveTimer=setTimeout(()=>{
  if(saveButton.disabled){queueLiveSave();return;}
  try{if(JSON.stringify(liveCandidate(true))!==liveFingerprint||instructionsDirty()){liveCandidate();saveButton.click();}}
  catch{saveStatus.textContent='Complete the menu selections before automatic save.';}
 },700);
}
if(peer&&validNonce(nonce)){
 const reply=(type,message)=>peer.postMessage({protocol:PROTOCOL,nonce,type,message},MAIN);
 const receive=e=>{
  if(!match(e,MAIN,peer,nonce,'draft'))return;
  window.removeEventListener('message',receive);
  history.replaceState(null,'',location.pathname+location.search);
  try{
   const envelope=e.data.draft;workspaceMode=['style','print','combined'].includes(envelope?.workspaceMode)?envelope.workspaceMode:'';
   const initialFormat=typeof envelope?.initialPrintFormat==='string'&&[...selector.options].some(o=>o.value===envelope.initialPrintFormat&&o.value!=='summary')?envelope.initialPrintFormat:'';if(initialFormat&&Number.isInteger(envelope.initialPrintCopies)&&envelope.initialPrintCopies>=1&&envelope.initialPrintCopies<=100)syncQuantity(initialFormat,String(envelope.initialPrintCopies),false);
   const saved=envelope?.savedDraft;hostWelcomeNote=typeof envelope?.hostWelcomeNote==='string'?envelope.hostWelcomeNote:null;
   clientPreview=envelope?.clientPreview===true;
   summaryOnly=envelope?.summaryOnly===true&&!clientPreview;printReviewOnly=envelope?.printReviewOnly===true||summaryOnly;printStudio=!summaryOnly&&envelope?.printStudio===true;menuBuildOnly=envelope?.menuBuildOnly===true&&!printStudio&&!summaryOnly;workspace.toggleAttribute('data-menu-build-only',menuBuildOnly);draftProof=envelope?.draftProof===true&&!printReviewOnly&&printStudio;workingPrintReady=draftProof&&envelope?.workingPrintReady===true;document.body.classList.toggle('raga-clean-print-preview',workingPrintReady);
   if(menuBuildOnly&&!printReviewOnly&&Array.isArray(envelope.hostMealInstructionSessions)){
    const notes=Array.isArray(envelope.hostMealInstructions)?envelope.hostMealInstructions:[];
    for(const name of envelope.hostMealInstructionSessions.filter(n=>typeof n==='string'&&n.length<=80).slice(0,20)){
     const existing=notes.find(n=>n.session===name),note=typeof existing?.note==='string'?existing.note.slice(0,4000):'';
     instructionBaseline.set(name,note);instructionValues.set(name,note);if(existing?.formatted===true)formattedInstructions.add(name);
    }
   }
   if(printReviewOnly&&!summaryOnly&&(!saved||!Number.isSafeInteger(envelope.sheetRevision)||!Number.isSafeInteger(envelope.menuRevision)||saved.sourceRevision!==envelope.sheetRevision||!Array.isArray(envelope.manifest?.formats)))throw Error('Invalid locked print review');
   workingPresentation=printStudio&&!printReviewOnly&&!clientPreview&&envelope.presentation&&typeof envelope.presentation==='object'?envelope.presentation:null;
   artworkImages=envelope.artworkImages||{};const logoRef=Object.values(saved?.designs||{}).find(d=>d.coupleLogoRef)?.coupleLogoRef;storedLogo=logoRef?envelope.logoImages?.[logoRef]||'':'';localLogo='';logoChange=null;
   const allowEmpty=menuBuildOnly&&envelope.initialEmptyDraft===true&&envelope.draftRevision===0&&!saved;
    loadDraft(validateRendererPreviewPackage(saved||envelope,{allowEmpty}),saved?.designs||{});
   if(clientPreview){
    linkedRevision=null;editing=false;printStudio=false;printReviewOnly=false;draftProof=false;workingPrintReady=false;
    toggle.hidden=true;toggle.disabled=true;saveButton.hidden=true;saveButton.disabled=true;saveMealButton.hidden=true;workTabs.hidden=true;editor.hidden=true;$('lab-file').disabled=true;$('lab-file').closest('label').hidden=true;
    for(const o of [...selector.options])if(!['a4','half-a4'].includes(o.value))o.remove();
    const h=document.querySelector('#po-raga-lab header h1');if(h)h.textContent='Menu card design';
    const notice=document.querySelector('#po-raga-lab header p');if(notice)notice.textContent='Client preview only · not approved for service printing';
    const style=document.createElement('style');style.textContent='#lab-editor,#lab-print-plan,.lab-format-actions,#lab-edit-toggle,#lab-save-draft{display:none!important}#lab-workspace{display:block!important}#po-raga-lab-output{background:#f8f5ee!important;max-height:none!important;overflow:auto!important}';document.head.append(style);
    selector.value='a4';draw();reply('rendered');return;
   }
   if(summaryOnly){
    linkedRevision=null;editing=false;toggle.disabled=true;saveButton.disabled=true;
    const header=document.querySelector('#po-raga-lab > header');if(header)header.hidden=true;
    document.documentElement.dataset.eventSummaryOnly='yes';
    const style=document.createElement('style');style.textContent='html[data-event-summary-only] #po-raga-lab{min-height:0!important;height:auto!important;padding:0!important}html[data-event-summary-only] #po-raga-lab-output{max-height:none!important;overflow:visible!important;background:white!important;align-items:center!important;padding:0!important}html[data-event-summary-only] #lab-workspace{display:block!important}html[data-event-summary-only] #po-raga-lab>header{display:none!important}html[data-event-summary-only] .summary-a4-page{box-shadow:none!important}';document.head.append(style);
    if(envelope.summaryFinal===true){const finalStyle=document.createElement('style');finalStyle.textContent='#po-raga-lab-output .summary-a4-page::after{content:"FINAL SNAPSHOT — VERIFY INGREDIENTS" !important;color:#176438}';document.head.append(finalStyle);}
    selector.value='summary';draw();fitWorkingSummary();
    const totalsNote=liveTotals.lastElementChild;if(totalsNote&&envelope.summaryFinal===true)totalsNote.textContent='Approved snapshot. Empty or missing declarations must still be verified; not confirmation of absence.';
    let height=0;const resize=()=>{fitWorkingSummary();const next=Math.ceil(output.getBoundingClientRect().bottom+8);if(next>0&&next!==height){height=next;peer.postMessage({protocol:PROTOCOL,nonce,type:'summary-size',height},MAIN);}};
    if(typeof ResizeObserver==='function')new ResizeObserver(resize).observe(output);window.addEventListener('resize',resize);
    reply('rendered');requestAnimationFrame(resize);return;
   }
   if(printReviewOnly){
    linkedRevision=null;editing=false;toggle.hidden=true;toggle.disabled=true;saveButton.hidden=true;saveButton.disabled=true;$('lab-file').disabled=true;$('lab-file').closest('label').hidden=true;
    const h=document.querySelector('#po-raga-lab header h1');if(h)h.textContent='Original Print Studio · approved snapshot review';
    saveStatus.textContent='Event Sheet revision '+envelope.sheetRevision+' · Menu revision '+envelope.menuRevision+' · READ ONLY — '+(envelope.productionPrintReady===true?'verify approved service print':'printing restricted');
    const manifest=document.createElement('section');manifest.className='lab-print-manifest';const label=document.createElement('strong');label.textContent='Saved format assignments';manifest.append(label);
    for(const f of envelope.manifest.formats){const row=document.createElement('p');row.textContent=f.name+': '+f.dishes+' dish(es)'+(f.tagCopies===null?'':' · '+f.tagCopies+' tag copies');manifest.append(row);}
    const missing=envelope.manifest.unassigned||[];if(missing.length){const info=document.createElement('p');info.textContent=missing.length+' dish(es) have no explicit print assignments. They will not appear in the original service format previews.';manifest.append(info);const detail=document.createElement('details');const sum=document.createElement('summary');sum.textContent='Review missing assignments';detail.append(sum);for(const item of missing){const row=document.createElement('p');row.textContent=[item.meal,item.course,item.dish,item.reason].join(' · ');detail.append(row);}manifest.append(detail);}
    saveStatus.after(manifest);proofReview=structuredClone(envelope);delete proofReview.printStudio;
    if(printStudio){selector.querySelector('option[value="summary"]')?.remove();selector.value=envelope.manifest.formats.find(f=>f.id===initialFormat&&f.dishes>0)?.id||envelope.manifest.formats.find(f=>f.dishes>0)?.id||'a4';if(!envelope.manifest.formats.some(f=>f.dishes>0)){const warning=document.createElement('p');warning.textContent='No saved service-format assignments. This final snapshot is locked; use a controlled amendment and reapprove before printing.';manifest.append(warning);}}
    else selector.value='summary';
    draw();proofControls();reply('rendered');return;
   }
   const standalone=typeof envelope.standaloneFormat==='string'&&[...selector.options].some(o=>o.value===envelope.standaloneFormat&&o.value!=='summary');
   if(standalone){
    workView='style';lastFormat=envelope.standaloneFormat;
    basic.hidden=false;pro.hidden=true;designMode='basic';saveButton.hidden=true;editing=true;saveStatus.textContent='Standalone Basic preview — not saved or approved.';$('lab-file').disabled=true;
    for(const option of selector.options)option.hidden=option.value!=='summary'&&option.value!==envelope.standaloneFormat;
    selector.value=envelope.standaloneFormat;draw();proofControls();
   }else{basic.hidden=true;pro.hidden=false;designMode='pro';}
   if(Number.isSafeInteger(envelope?.draftRevision)&&envelope.draftRevision>=0){
    linkedRevision=envelope.draftRevision;saveButton.disabled=false;$('lab-file').disabled=true;
    savedBaseline=normalizeSavedDraft({...validateRendererPreviewPackage(saved||envelope,{allowEmpty}),designs:saved?.designs||{}},{allowEmpty});
    saveMealButton.hidden=true;
    if(menuBuildOnly){
     document.documentElement.dataset.liveMenuEditor='yes';
     if(!document.getElementById('lab-reference-document-style')){
      const referenceStyle=document.createElement('style');referenceStyle.id='lab-reference-document-style';
      referenceStyle.textContent=`
html[data-live-menu-editor=yes],html[data-live-menu-editor=yes] body{height:auto!important;min-height:0!important;overflow:auto!important}
html[data-live-menu-editor=yes] #po-raga-lab,html[data-live-menu-editor=yes] #lab-workspace,html[data-live-menu-editor=yes] #lab-editor,html[data-live-menu-editor=yes] #lab-advanced-menu{height:auto!important;max-height:none!important;min-height:0!important;overflow:visible!important}
html[data-live-menu-editor=yes] #po-raga-lab .lab-card-page{background:#fff!important;padding:4px!important}
html[data-live-menu-editor=yes] #po-raga-lab .lab-card-session-grid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px!important;align-items:start}
html[data-live-menu-editor=yes] #po-raga-lab .lab-card-session-grid.lab-single-meal{grid-template-columns:minmax(0,1fr)}
html[data-live-menu-editor=yes] #po-raga-lab .lab-meal-stack{display:grid;gap:5px;align-content:start;min-width:0}
html[data-live-menu-editor=yes] #po-raga-lab .lab-meal-full{grid-column:1/-1}
html[data-live-menu-editor=yes] #po-raga-lab .lab-meal-stack:empty{display:none}
html[data-live-menu-editor=yes] #po-raga-lab .lab-card-session{background:#fff!important;color:#222!important;border:1px solid #555!important;border-radius:0!important;padding:0!important;min-width:0}
html[data-live-menu-editor=yes] #po-raga-lab :is(.lab-card-session-head,.lab-card-course-head,.lab-card-station-head){background:#d5c5a0!important;color:#222!important;border:0!important;border-bottom:1px solid #666!important;border-radius:0!important;padding:3px 5px!important;font:700 12px/1.3 Arial,sans-serif!important;gap:4px!important;flex-wrap:wrap}
html[data-live-menu-editor=yes] #po-raga-lab .lab-reference-courses{display:grid;grid-template-columns:minmax(0,1fr);gap:0;align-items:start}
html[data-live-menu-editor=yes] #po-raga-lab .lab-card-session[data-meal-kind=breakfast] .lab-card-session-head{background:#D7E4CE!important;color:#29462B!important}
html[data-live-menu-editor=yes] #po-raga-lab .lab-card-session[data-meal-kind=lunch] .lab-card-session-head{background:#D8E4EF!important;color:#244663!important}
html[data-live-menu-editor=yes] #po-raga-lab .lab-card-session[data-meal-kind=hi-tea] .lab-card-session-head{background:#EADFCB!important;color:#594629!important}
html[data-live-menu-editor=yes] #po-raga-lab .lab-card-session[data-meal-kind=reception] .lab-card-session-head{background:#E3D9ED!important;color:#58406D!important}
html[data-live-menu-editor=yes] #po-raga-lab .lab-card-session[data-meal-kind=dinner] .lab-card-session-head{background:#CBB78D!important;color:#513D20!important}
html[data-live-menu-editor=yes] #po-raga-lab :is(.lab-card-course-head,.lab-card-station-head){background:#E9DEC4!important;color:#513D20!important}
html[data-live-menu-editor=yes] #po-raga-lab .lab-reference-course{min-width:0;border:1px solid #777}
html[data-live-menu-editor=yes] #po-raga-lab .lab-card-course{background:#fff!important;color:#222!important;border:0!important;border-radius:0!important;margin:0!important;padding:0!important}
html[data-live-menu-editor=yes] #po-raga-lab .lab-card-dish{background:#fff!important;color:#222!important;border-bottom:1px solid #ddd!important;padding:3px 4px!important;font-size:12px!important}
html[data-live-menu-editor=yes] #po-raga-lab .lab-card-declarations{background:#fff!important;color:#222!important;border-top:1px solid #666!important;padding:4px!important;font-size:11px!important}
html[data-live-menu-editor=yes] #po-raga-lab :is(.lab-card-session-head,.lab-card-course-head) :is(input,select,button){max-width:100%;min-width:0;min-height:24px!important;padding:2px 4px!important;font-size:11px!important}
@media(max-width:680px){html[data-live-menu-editor=yes] #po-raga-lab :is(.lab-card-session-grid,.lab-reference-courses){grid-template-columns:minmax(0,1fr)}}
`;document.head.append(referenceStyle);
      let menuHeight=0;const reportMenuHeight=()=>{const root=document.getElementById('po-raga-lab');const next=Math.ceil(root.getBoundingClientRect().bottom+window.scrollY+12);if(next>=200&&next<=12000&&next!==menuHeight){menuHeight=next;peer.postMessage({protocol:PROTOCOL,nonce,type:'menu-editor-size',height:next},MAIN);}};
      if(typeof ResizeObserver==='function')new ResizeObserver(reportMenuHeight).observe(document.getElementById('po-raga-lab'));window.addEventListener('resize',reportMenuHeight);reportMenuHeight();
     }

     for(const key of ['bg','surface','soft','text','muted','border','action','action-text','input','input-text','input-border','header']){
      const value=envelope.editorPalette?.[key];if(typeof value==='string'&&(/^#[0-9a-f]{3,8}$/i.test(value)||/^rgba?\([0-9.,%\s]+\)$/.test(value)))document.documentElement.style.setProperty('--menu-'+key,value);
     }
     const h=document.querySelector('#po-raga-lab header h1');if(h)h.textContent='Menu & Allergens';const p=document.querySelector('#po-raga-lab header p');if(p)p.hidden=true;
     saveButton.textContent='Sync & Save';$('lab-file').closest('label').hidden=true;
    }
    masterDefaults=envelope.catalog?.defaults||null;
    const defaultsNotice=document.createElement('p');defaultsNotice.className='lab-defaults-note';defaultsNotice.textContent=masterDefaults?.status==='configured'?'Master Settings meal defaults loaded · revision '+masterDefaults.revision+' · New dishes only unless you apply defaults to all.':masterDefaults?.status==='unavailable'?'Master Settings unavailable — original print defaults are used.':'No shared meal defaults configured — original print defaults are used.';printBox.prepend(defaultsNotice);
    const catalog=buildDraftCatalog(envelope.catalog?.items||[]);dishCatalogue=catalog.items;catalogueExcluded=(envelope.catalog?.excluded||0)+catalog.excluded;editing=true;refreshBuilder();showEditors();fitWorkingSummary();
    saveStatus.textContent=saved?'Restored unified D1 draft, revision '+linkedRevision:'New linked draft — not yet saved. (Save contract v3)';
    if(envelope.liveSave===true&&menuBuildOnly&&!printReviewOnly){liveFingerprint=JSON.stringify(liveCandidate(true));liveSave=true;saveStatus.textContent='Automatic save enabled. Valid edits sync to the Event Sheet.';}
    // Images are not part of this first save contract. Do not offer linked
    // image uploads that would be silently lost on reopening.
    const lockImages=()=>{for(const input of styleControls?.querySelectorAll('input[type=file]')||[]){input.disabled=true;const label=input.closest('label');if(label)label.hidden=true;}};
    lockImages();if(styleControls)new MutationObserver(lockImages).observe(styleControls,{childList:true,subtree:true});
    if(printStudio){
     const h=document.querySelector('#po-raga-lab header h1');if(h)h.textContent='Menu Studio';canvasFitMode=workspaceMode==='style'?'width':'page';
     const formats=Array.from(selector.options).map(o=>o.value).filter(f=>f!=='summary');
     const eligible=f=>eventRecords.some(i=>{const m=eventSessions.find(x=>x.id===i.sessionId);return m&&ragaAllowedFormats(m,i.menuCourse).includes(f)&&(!Array.isArray(i.draftPrintFormats)||i.draftPrintFormats.includes(f));});
     lastFormat=formats.includes(initialFormat)&&eligible(initialFormat)?initialFormat:formats.find(eligible)||formats[0]||'a4';
     const summaryOption=Array.from(selector.options).find(o=>o.value==='summary');if(summaryOption)summaryOption.remove();const notice=document.querySelector('#po-raga-lab header p');if(notice)notice.textContent='Draft menu · verify declarations before service.';
     saveButton.textContent='Save design';saveStatus.textContent=workspaceMode==='combined'?'':'Design & print settings';
     if(workspaceMode==='print'||initialFormat&&workspaceMode!=='style')workSelect('print');else workSelect('style');proofControls();
    }
   }
   reply('rendered');if(liveSave)queueLiveSave();
  }
  catch(error){status.textContent='Preview unavailable: '+error.message;reply('error',error.message);}
 };
 window.addEventListener('message',receive);
 proofButton.addEventListener('click',()=>{
  if(draftProofEnabled()){
   try{printDraftProof();proofNote.textContent=workingPrintReady?'Current menu sent to the print dialogue.':'Watermarked draft proof. Review the physical layout; not approved for service.';}catch(error){proofNote.textContent=error.message;}
   return;
  }
  if(!proofEnabled()||!proofFormatEntry(proofReview,selector.value))return;
  if(proofVerified===selector.value&&Date.now()<=proofExpires){try{printStagingProof();proofNote.textContent=servicePrint()?'Approved snapshot sent to print dialogue. Verify physical layout.':'Watermarked staging proof only. Check the PDF or physical layout.';}catch(error){resetProof();proofNote.textContent=error.message;}return;}
  resetProof();proofPending=selector.value;proofButton.disabled=true;proofNote.textContent='Rechecking approved revision and print manifest…';peer.postMessage({protocol:PROTOCOL,nonce,type:'proof-check',format:proofPending},MAIN);const requested=proofPending;setTimeout(()=>{if(proofPending===requested){resetProof();proofNote.textContent='Verification timed out. Try again.';}},15000);
 });
 window.addEventListener('message',e=>{
  if(!proofEnabled())return;
  if(match(e,MAIN,peer,nonce,'proof-checked')&&proofPending&&e.data.format===proofPending&&selector.value===proofPending){proofVerified=proofPending;proofPending='';proofExpires=Date.now()+30000;proofButton.disabled=false;proofButton.textContent=servicePrint()?'Print '+selectedFormatName()+' / Save as PDF':'Print '+selectedFormatName()+' watermarked proof / PDF';proofNote.textContent=servicePrint()?'Verified. Print within 30 seconds.':'Verified. Print within 30 seconds; proof is not for service.';}
  if(match(e,MAIN,peer,nonce,'proof-error')){resetProof();errorPopup(e.data.message||'Proof verification failed',proofNote);}
 });
 window.addEventListener('message',e=>{
  if(match(e,MAIN,peer,nonce,'saved')){
   linkedRevision=e.data.result.revision;if(Number.isSafeInteger(e.data.result.sourceRevision)&&e.data.result.sourceRevision>=active.sourceRevision){active={...active,sourceRevision:e.data.result.sourceRevision};if(pendingDraft)pendingDraft.sourceRevision=active.sourceRevision;}if(pendingDraft){savedBaseline=normalizeSavedDraft(pendingDraft);liveFingerprint=JSON.stringify(savedBaseline);pendingDraft=null;}for(const {session,note} of pendingInstructions){instructionBaseline.set(session,note);formattedInstructions.delete(session);}pendingInstructions=[];if(e.data.result.artworkRefs){for(const [fmt,ref] of Object.entries(e.data.result.artworkRefs)){const d=state.designs[fmt];if(d){d.aiBorderRef=ref;if(ref&&d.aiBorderImage)artworkImages[ref]=d.aiBorderImage;}}}if(Object.hasOwn(e.data.result,'coupleLogoRef')){for(const d of Object.values(state.designs))d.coupleLogoRef=e.data.result.coupleLogoRef;logoChange=null;}saveButton.disabled=false;saveMealButton.disabled=false;saveNotice(saveStatus,{anchor:pendingMeal?saveMealButton:saveButton});if(pendingMeal)saveStatus.textContent='Other meal edits remain unsaved.';pendingMeal='';if(liveSave)queueLiveSave();
  }else if(match(e,MAIN,peer,nonce,'save-error')){liveFailed=true;pendingDraft=null;pendingInstructions=[];pendingMeal='';saveButton.disabled=false;saveMealButton.disabled=false;errorPopup('Save failed: '+e.data.message,saveStatus);if(liveSave)queueLiveSave();}
 });
 aiGenerate.addEventListener('click',()=>{if(!stagingProofAllowed(new URL(location.href).origin,true)&&!productionPrintAllowed(new URL(location.href).origin,true)){artMessage.textContent='AI generation requires an enabled HTTPS deployment.';return;}if(!canEditCanvas()||!AI_ART_FORMATS.includes(selector.value)||aiPending||saveButton.disabled)return;const prompt=aiPrompt.value.trim();if(prompt.length<3){artMessage.textContent='Describe your theme first.';return;}aiPending=true;aiGenerate.disabled=true;saveButton.disabled=true;aiChoices.replaceChildren();artMessage.textContent='Generating artwork…';peer.postMessage({protocol:PROTOCOL,nonce,type:'ai-generate',prompt,format:selector.value,expectedRevision:linkedRevision},MAIN);});
 window.addEventListener('message',async e=>{
  if(!aiPending)return;
  if(match(e,MAIN,peer,nonce,'ai-error')){aiPending=false;aiGenerate.disabled=false;saveButton.disabled=false;artMessage.textContent=e.data.message;return;}
  if(!match(e,MAIN,peer,nonce,'ai-generated'))return;
  try{const fmt=e.data.format,styles=await frameVariants(e.data.image);if(!canEditCanvas()||selector.value!==fmt)throw Error('Format changed. Generate again on the selected format.');for(const v of styles){const b=button(v.name),sample=document.createElement('span');b.className='lab-theme-choice';sample.className='lab-theme-sample';sample.textContent='Menu';sample.style.color=v.color;sample.style.fontFamily='Georgia, serif';sample.style.fontSize='18px';b.prepend(sample);b.addEventListener('click',()=>{if(selector.value!==fmt||saveButton.disabled)return;applyImportedArt(v.png);Object.assign(state.designs[fmt],{accentColor:v.color,aiFrameBandMm:v.band});draw();});aiChoices.append(b);}artMessage.textContent='Choose a frame, then save the print design to retain it privately.';}
  catch(error){artMessage.textContent=error.message;}finally{aiPending=false;aiGenerate.disabled=false;saveButton.disabled=false;}
 });
 const saveDraft=(onlyMeal=false)=>{
  if(printReviewOnly||!active||linkedRevision===null||peer.closed||aiPending||saveButton.disabled)return;
  liveFailed=false;clearTimeout(liveTimer);
  try{
   let draft=prepareRendererDraft(active,eventSnapshot(),state.designs);
   if(onlyMeal){
    if(!menuBuildOnly||!savedBaseline||!mealPick.value)throw Error('Select an existing meal in the menu builder');
    const name=active.snapshot.sessions.find(m=>m.id===mealPick.value)?.name;
    draft=mergeSavedMenuMeal(savedBaseline,draft,mealPick.value);pendingMeal=name||'Selected meal';
   }else{pendingMeal='';if(printStudio&&logoChange)draft.logoChange=logoChange;}
   pendingInstructions=menuBuildOnly?instructionChanges(onlyMeal?(active.snapshot.sessions.find(m=>m.id===mealPick.value)?.name||''):null):[];pendingDraft=structuredClone(draft);saveButton.disabled=true;saveMealButton.disabled=true;saveNotice(saveStatus,{state:'Saving…',anchor:onlyMeal?saveMealButton:saveButton});
   peer.postMessage({protocol:PROTOCOL,nonce,type:'save',draft,expectedRevision:linkedRevision,...(pendingInstructions.length?{mealInstructionChanges:pendingInstructions}:{})},MAIN);
  }catch(error){pendingDraft=null;pendingInstructions=[];pendingMeal='';errorPopup(error,saveStatus);}
 };
 saveButton.addEventListener('click',()=>saveDraft());
 saveMealButton.addEventListener('click',()=>saveDraft(true));
 document.addEventListener('change',queueLiveSave);
 reply('ready');
}
selector.addEventListener('change',()=>{pageIndex=0;canvasZoom=null;if(clientPreview){if(!['a4','half-a4'].includes(selector.value))selector.value='a4';draw();return;}resetProof();proofControls();try{if(linkedRevision!==null){if(menuBuildOnly)selector.value='summary';workView=selector.value==='summary'?(printStudio?'print':editing?'build':'summary'):(printStudio&&workView==='print'?'print':'style');if(selector.value!=='summary')lastFormat=selector.value;}draw();}catch(e){status.textContent='Renderer error: '+e.message;}});
$('lab-file').addEventListener('change',async e=>{
 if(printReviewOnly)return;
 try{
  const file=e.target.files?.[0];if(!file)return;if(file.size>5_000_000)throw Error('Preview file too large');
  const value=validateRendererPreviewPackage(JSON.parse(await file.text()));
  loadDraft(value);
 }catch(error){status.textContent='Preview unavailable: '+error.message;}
 finally{e.target.value='';}
});
