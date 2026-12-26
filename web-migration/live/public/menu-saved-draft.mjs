import {validateRendererPreviewPackage,allowedDraftFormats,menuLabel} from './menu-renderer-preview-package.mjs';
// Draft-only, allowlisted presentation properties. No external URLs, raw HTML,
// executable image formats, approval, master records or executable configuration.
// Only bounded PNG artwork is allowed for the three original full-sheet formats.
export const FORMATS=['a4','a4-live','half-a4','a8-grid','foldtags-grid','a6-grid','canape-grid'];
const one=(...values)=>v=>values.includes(v);
const num=(min,max)=>v=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const bool=v=>typeof v==='boolean';
const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const font=one('font-serif','font-cormorant','font-script','font-montserrat','font-sans');
const casing=one('title','upper','sentence','lower','original');
const plain=v=>typeof v==='string'&&v.length<=180&&!/[<>\x00-\x1f]/.test(v);
const rules={titleFont:font,bodyFont:font,textColor:color,accentColor:color,bgColor:color,borderColor:color,foldTagsDividerColor:color,
 titleFontSize:num(10,72),dishNameFontSize:num(10,72),descFontSize:num(10,72),allergenFontSize:num(10,72),autoFitText:bool,showDescription:bool,showMenuHeading:bool,showEventDate:bool,showEventVenue:bool,printWelcomeOverride:bool,printWelcomeFont:font,printWelcomeColor:color,printWelcomeSize:num(10,72),printWelcomeAlign:one('left','center','right'),printVenueFont:font,printDateFont:font,printVenueColor:color,printDateColor:color,printVenueSize:num(10,72),printDateSize:num(10,72),printVenueAlign:one('left','center','right'),printDateAlign:one('left','center','right'),
 dishTextCase:casing,descriptionTextCase:casing,allergenTextCase:casing,borderStyle:one('double','solid','dashed','triple','none'),borderWidth:num(.2,5),borderOutsetCm:num(.2,.5),
 logoWidth:num(20,400),a4LogoWidth:num(20,400),halfLogoWidth:num(20,400),canapeLogoWidth:num(20,400),coupleLogoWidth:num(20,400),showCoupleLogo:bool,coupleOffsetX:num(-250,250),coupleOffsetY:num(-250,250),coupleLogoRef:v=>typeof v==='string'&&(v===''||/^[a-f0-9]{64}$/.test(v)),
 halfTitleTop:num(0,150),halfVenueBottom:num(0,500),foldTagsPanelInsetMm:num(1,8),foldTagsDividerWidthMm:num(.2,2),foldTagsLogoWidth:num(20,120),liveTitle:plain};
export const AI_ART_FORMATS=Object.freeze(['a4','a4-live','half-a4']);
export function validFramePng(v){
 if(v==='')return true;
 if(typeof v!=='string'||v.length>45000||!/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(v))return false;
 try{const b=atob(v.slice(22));if(b.length<33||b.slice(12,16)!=='IHDR')return false;const n=i=>[0,1,2,3].reduce((a,j)=>a*256+b.charCodeAt(i+j),0);return n(16)>0&&n(16)<=1024&&n(20)>0&&n(20)<=1024;}catch{return false;}
}
export function reorderPrintItems(items,from,to){
 const a=items.findIndex(i=>i.eventUid===from),b=items.findIndex(i=>i.eventUid===to);
 if(a<0||b<0||a===b)return items.slice();
 const x=items[a],y=items[b];if(x.sessionId!==y.sessionId||x.menuCourse!==y.menuCourse)throw Error('Move dishes between courses in Event Sheet / Pro Menu Studio.');
 const slots=items.map((r,i)=>r.sessionId===x.sessionId&&r.menuCourse===x.menuCourse?i:-1).filter(i=>i>=0);
 const ordered=slots.map(i=>items[i]);ordered.splice(slots.indexOf(b),0,...ordered.splice(slots.indexOf(a),1));
 const out=items.slice();slots.forEach((i,j)=>out[i]=ordered[j]);return out;
}
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export function draftDesigns(designs){
 if(!object(designs))throw Error('Invalid design settings');
 const result={};
 for(const fmt of FORMATS){
  if(!Object.hasOwn(designs,fmt))continue;
  if(!object(designs[fmt]))throw Error('Invalid format settings');
  const clean={};for(const [key,valid] of Object.entries(rules)){
   if(!Object.hasOwn(designs[fmt],key))continue;
   const value=designs[fmt][key];
   // Older format defaults may be outside today’s editable control limits.
   // Never persist unsafe or unsupported values; unsupported fields stay defaults.
   if(valid(value))clean[key]=value;
  }
  for(const key of ['printEventTitle','menuHeading','tableMenuHeading','clientCoupleTitle','clientWelcomeMessage','printVenue','printDate'])if(plain(designs[fmt][key]))clean[key]=designs[fmt][key];
  if(typeof designs[fmt].clientWelcomeMessage==='string'&&designs[fmt].clientWelcomeMessage.length<=1800&&!/[<>\x00-\x08\x0b\x0c\x0e-\x1f]/.test(designs[fmt].clientWelcomeMessage))clean.clientWelcomeMessage=designs[fmt].clientWelcomeMessage;
  if(one('none','fine-line','corner-flourish','art-deco','botanical','ai-hires')(designs[fmt].frameMotif))clean.frameMotif=designs[fmt].frameMotif;
  if(AI_ART_FORMATS.includes(fmt)){const ref=designs[fmt].aiBorderRef;if(typeof ref==='string'&&/^[a-f0-9]{64}$/.test(ref))clean.aiBorderRef=ref;else if(validFramePng(designs[fmt].aiBorderImage))clean.aiBorderImage=designs[fmt].aiBorderImage;if(num(3,9)(designs[fmt].aiFrameBandMm))clean.aiFrameBandMm=designs[fmt].aiFrameBandMm;}
  // Printed course wording is presentation only: never rename actual operational courses.
  if(['a4','half-a4'].includes(fmt)&&Array.isArray(designs[fmt].printCourseHeadings)){
   const seen=new Set(),rows=[];
   for(const x of designs[fmt].printCourseHeadings.slice(0,150)){
    if(!object(x)||typeof x.sessionId!=='string'||!x.sessionId||x.sessionId.length>160||!plain(x.course)||!x.course||!plain(x.label)||/[<>\x00-\x1f]/.test(x.sessionId))continue;
    const key=JSON.stringify([x.sessionId,x.course]);if(seen.has(key))continue;seen.add(key);rows.push({sessionId:x.sessionId,course:x.course,label:x.label});
   }
   clean.printCourseHeadings=rows;
  }
  result[fmt]=clean;
 }return result;
}
export function normalizeSavedDraft(value,{allowEmpty=false}={}){
 if(!object(value)||!object(value.snapshot)||!Array.isArray(value.snapshot.items))throw Error('Invalid draft');
 const items=value.snapshot.items.map(item=>{
  if(!object(item))throw Error('Invalid item');
  const override=item.dietaryOverride;
  if(override!=null&&override!==''&&!['none','vegan','vegetarian'].includes(override))throw Error('Invalid dietary override');
  return {...item,dietaryType:override||item.dietaryType};
 });
 const clean=validateRendererPreviewPackage({format:'po-raga-renderer-preview-v1',printApproval:false,sourceRevision:value.sourceRevision,snapshot:{...value.snapshot,items}},{allowEmpty});
 // Require the user to review unknown labels before any future approval workflow.
 // This module does not grant approval, and never updates the dish master.
 return {...clean,designs:draftDesigns(value.designs)};
}

// A stale draft may be opened for editing against the current sheet revision.
 // This creates an in-memory review copy only; the previous database draft
 // and approval state remain unchanged until an explicit revision-guarded save.
export function recoverMenuDraft(response,revision){
 if(response?.ok!==true||response.sourceRevision!==revision||response.locked||!Number.isSafeInteger(revision)||revision<1)throw Error('Reload the editable Event Sheet before opening Menu Studio');
 if(!response.stale)return response.saved?normalizeSavedDraft(response.saved):null;
 const old=normalizeSavedDraft(response.previousDraft);
 if(old.sourceRevision>=revision||!Number.isSafeInteger(response.revision)||response.revision<1)throw Error('Invalid previous menu revision');
 return {...old,sourceRevision:revision};
}
// Meal-only saves retain the last server-acknowledged baseline for all other
// meals and for shared print design. The API still checks the full draft revision.
export function mergeSavedMenuMeal(previous,submitted,sessionId){
 const base=normalizeSavedDraft(previous,{allowEmpty:true}),next=normalizeSavedDraft(submitted);
 if(base.sourceRevision!==next.sourceRevision)throw Error('Event Sheet revision changed; reopen the menu');
 const oldMeal=base.snapshot.sessions.find(s=>s.id===sessionId),newMeal=next.snapshot.sessions.find(s=>s.id===sessionId);
 if(!oldMeal||!newMeal)throw Error('Save all meals after adding or removing meal sections');
 const sessions=base.snapshot.sessions.map(s=>s.id===sessionId?newMeal:s);
 const replacement=next.snapshot.items.filter(i=>i.sessionId===sessionId);
 const keep=base.snapshot.items.filter(i=>i.sessionId!==sessionId);
 // Insert the selected meal at its original position; leave other meals in order.
 const first=base.snapshot.items.findIndex(i=>i.sessionId===sessionId);
 const offset=first<0?keep.length:base.snapshot.items.slice(0,first).filter(i=>i.sessionId!==sessionId).length;
 const items=[...keep.slice(0,offset),...replacement,...keep.slice(offset)];
 return normalizeSavedDraft({...base,snapshot:{...base.snapshot,sessions,items}});
}

// Only draft fields exposed by this local editor are writable. The renderer
// mutates its session defaults as it renders each format; those are not edits.
export function prepareRendererDraft(active, snapshot, designs,{allowEmpty=false}={}){
 const base=validateRendererPreviewPackage(active,{allowEmpty:true});
 if(!object(snapshot)||!Array.isArray(snapshot.sessions)||!Array.isArray(snapshot.items))throw Error('Invalid renderer draft');
 const expected=new Map(base.snapshot.sessions.map(s=>[s.id,s]));
 if(snapshot.sessions.length!==expected.size)throw Error('Meal sections changed; reopen the Event Sheet draft');
 const seen=new Set();
 const sessions=snapshot.sessions.map(rendered=>{
  if(!object(rendered)||seen.has(rendered.id)||!expected.has(rendered.id))throw Error('Meal sections changed; reopen the Event Sheet draft');
  seen.add(rendered.id);
  const original=expected.get(rendered.id);
  if(rendered.serviceMode!==original.serviceMode)throw Error('Meal serving mode changed; reopen the Event Sheet draft');
  // The summary editor supports meal/course times but not service selection.
  // Reuse the immutable validated handoff, not the native internal map.
  return {...original,time:rendered.time??original.time,courseTimes:rendered.courseTimes??original.courseTimes,...(Object.hasOwn(rendered,'printHeading')&&rendered.printHeading!==undefined?{printHeading:menuLabel(rendered.printHeading,180)}:{})};
 });
 return normalizeSavedDraft({sourceRevision:base.sourceRevision,snapshot:{...base.snapshot,sessions,items:snapshot.items},designs},{allowEmpty});
}

// Compact Basic design controls use the same format-scoped save allowlist as Pro.

// Event-local dish builder. Only declared, unambiguous active master entries
// are offered. The catalogue is a read-only handoff, not a saved draft field.
const masterKey=v=>typeof v==='string'?v.trim().replace(/\s+/g,' ').toLowerCase():'';
export function buildDraftCatalog(masters){
 if(!Array.isArray(masters)||masters.length>5000)throw Error('Invalid dish catalogue');
 const active=masters.filter(m=>object(m)&&!m.archived),names=new Map(),ids=new Map();
 for(const m of active){const k=masterKey(m.name);names.set(k,(names.get(k)||0)+1);ids.set(m.id,(ids.get(m.id)||0)+1);}
 const rows=[];
 for(const m of active){
  const k=masterKey(m.name);if(!k||names.get(k)!==1||ids.get(m.id)!==1)continue;
  if(!['vegan','vegetarian','not_specified','none'].includes(m.dietaryType))continue;
  if(![m.allergens,m.mayContain].every(a=>Array.isArray(a)&&a.every(v=>typeof v==='string'&&v.trim())))continue;
  try{
   const item={id:m.id,name:m.name,category:m.category??'',subcategory:m.subcategory??'',desc:m.desc??'',allergens:m.allergens,mayContain:m.mayContain,dietaryType:m.dietaryType==='not_specified'?'none':m.dietaryType,sessionId:'catalogue',menuCourse:'Other'};
   const clean=validateRendererPreviewPackage({format:'po-raga-renderer-preview-v1',printApproval:false,sourceRevision:1,snapshot:{format:'ragasaan-event-v2',sessions:[{id:'catalogue',name:'Catalogue',serviceMode:'Buffet'}],items:[item]}}).snapshot.items[0];
   const {id,name,category,subcategory,desc,allergens,mayContain,dietaryType}=clean;
   rows.push({id,name,category,subcategory,desc,allergens,mayContain,dietaryType});
  }catch{ /* Exclude malformed master entries, never invent declarations. */ }
 }
 return {items:rows,excluded:masters.length-rows.length};
}
export function searchDraftCatalog(catalog,query){const q=masterKey(query);const matches=catalog.filter(d=>masterKey([d.name,d.category,d.subcategory].join(' ')).includes(q));return {items:matches.slice(0,80),total:matches.length};}
export function builderCourses(session){
 if(session?.serviceMode==='Plated Service')return Array.isArray(session.selectedCourses)?[...session.selectedCourses]:['Canapé','Live Station','Starter','Main Course','Dessert'];
 if(session?.serviceMode==='Canapé')return ['Canapé'];
 if(session?.serviceMode==='Live Station')return ['Live Station'];
 if(['Buffet','Thali','Bowl Food','Other'].includes(session?.serviceMode))return ['Other'];
 return session?.serviceMode==='Multi Stations'&&Array.isArray(session.stations)?session.stations.map(st=>'station:'+st.id):[];
}
const changeableCourses=['Starter','Main Course','Dessert'];
export function builderCourseService(session,course,service){
 if(session?.serviceMode!=='Plated Service'||!changeableCourses.includes(course)||!['Plated Service','Buffet','Bowl Food','Thali'].includes(service))throw Error('Unsupported course service');
 return {...session,courseServices:{...(session.courseServices||{}),[course]:service}};
}
export const liveStationList=session=>['Live Station','Plated Service'].includes(session?.serviceMode)&&(!session.selectedCourses||session.selectedCourses.includes('Live Station'))?(session.liveStations||[{id:'live-1',name:'Live Station 1'}]):[];
export const liveStationFor=(item,session)=>item.ragaLiveStationId||liveStationList(session)[0]?.id;
// Manual dishes use the same event-local snapshot and print plan as master dishes.
export function createManualBuilderDish(entry,session,course,items,uid,liveStationId){
 const name=menuLabel(String(entry?.name??''),180),desc=String(entry?.desc??'');
 if(!name||desc.length>3000||/[<>\x00-\x1f]/.test(name)||!/^[a-z0-9-]{1,100}$/i.test(uid))throw Error('Enter a valid dish name');
 if(entry.reviewed!==true||!['none','vegetarian','vegan'].includes(entry.dietaryType)||![entry.allergens,entry.mayContain].every(a=>Array.isArray(a)&&a.every(v=>typeof v==='string'&&v.trim())))throw Error('Review and confirm the dietary and allergen declarations before adding');
 const station=course==='Live Station'?liveStationId||liveStationList(session)[0]?.id:undefined;
 if(items.some(i=>i.sessionId===session.id&&i.menuCourse===course&&(!station||liveStationFor(i,session)===station)&&masterKey(i.name)===masterKey(name)))throw Error('Dish already selected for this course');
 const id='manual-event-'+uid;
 const master={id,name,desc,category:'Manual',subcategory:entry.masterReview===true?'Master review requested':'Event only',dietaryType:entry.dietaryType,allergens:entry.allergens,mayContain:entry.mayContain};
 return createBuilderDish([master],id,session,course,items,uid,station);
}
export function createBuilderDish(catalog,id,session,course,items,uid,liveStationId){
 if(!builderCourses(session).includes(course))throw Error('Unsupported meal course');
 if(!Array.isArray(items)||items.length>=5000)throw Error('Menu dish limit reached');
 const station=course==='Live Station'?liveStationId||liveStationList(session)[0]?.id:undefined;
 if(station&&!liveStationList(session).some(s=>s.id===station))throw Error('Choose a valid Live Station');
 if(items.some(x=>x.id===id&&x.sessionId===session.id&&x.menuCourse===course&&(!station||liveStationFor(x,session)===station)))throw Error('Dish already selected for this course');
 const master=catalog.find(x=>x.id===id);if(!master)throw Error('Choose a valid declared master dish');
 const clean=buildDraftCatalog([master]).items[0];if(!clean)throw Error('Master dish declaration requires review');
 return {...clean,eventUid:uid,sessionId:session.id,menuCourse:course,serviceType:'',printFormats:[],tagCopies:{},...(station&&session.liveStations?{ragaLiveStationId:station}:{})};
}

// Explicit structural edits are allowed only through these draft commands.
// The Event Sheet/Planning record is never changed by a designer save.
const mealModes=['Buffet','Thali','Multi Stations','Plated Service','Bowl Food','Canapé','Live Station','Other'];
const safeName=(v,max=100)=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[<>\x00-\x1f]/.test(v);
const safeKey=v=>typeof v==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(v);
export function changeDraftMeal(active,rendered,designs,action){
 const current=prepareRendererDraft(active,rendered,designs,{allowEmpty:true}),snap=current.snapshot;
 const sessions=snap.sessions,items=snap.items;
 const meal=sessions.find(m=>m.id===action.mealId);
 const mode=action.mode;
 const duplicateName=(name,id)=>sessions.some(m=>m.id!==id&&m.name.toLowerCase()===name.toLowerCase());
 if(action.type==='add-meal'){
  if(!safeKey(action.id)||!safeName(action.name)||!mealModes.includes(mode)||action.name.trim().toLowerCase()==='reception'||sessions.some(m=>m.id===action.id)||duplicateName(action.name.trim(),''))throw Error('Invalid or duplicate meal section');
  sessions.push({id:action.id,name:action.name.trim(),time:action.time||'',serviceMode:mode,courseTimes:{},courseServices:{},...(mode==='Multi Stations'?{stations:[{id:'station-1',name:'Station 1'}]}:{})});
 }else{
  if(!meal)throw Error('Choose a meal section');
  const used=items.filter(i=>i.sessionId===meal.id);
  if(action.type==='edit-meal'){
   if(!safeName(action.name)||!mealModes.includes(mode)||action.name.trim().toLowerCase()==='reception'||duplicateName(action.name.trim(),meal.id))throw Error('Invalid or duplicate meal section');
   if(meal.selectedCourses&&mode!==meal.serviceMode)throw Error('Change the service type in the Event Sheet first');
   if(mode!==meal.serviceMode&&used.length&&action.reassign!==true)throw Error('Remove or reassign the dishes before changing the meal service mode');
   meal.name=action.name.trim();meal.time=action.time||'';
   if(mode!==meal.serviceMode){
    meal.serviceMode=mode;meal.courseTimes={};meal.courseServices={};delete meal.stations;if(!['Live Station','Plated Service'].includes(mode))delete meal.liveStations;if(mode==='Multi Stations')meal.stations=[{id:'station-1',name:'Station 1'}];
    const courses=builderCourses(meal),destination=mode==='Plated Service'?'Main Course':courses[0],seen=new Set();
    for(const item of used){
     const course=courses.includes(item.menuCourse)?item.menuCourse:destination;
     const key=JSON.stringify([item.id,course,course==='Live Station'?liveStationFor(item,meal):null]);if(seen.has(key))throw Error('Duplicate dish after service change. Move or remove the duplicate before changing style.');seen.add(key);
     item.menuCourse=course;if(course!=='Live Station')delete item.ragaLiveStationId;const allowed=allowedDraftFormats(meal,course),prior=item.draftPrintFormats||[];const formats=prior.filter(f=>allowed.includes(f));
     Object.assign(item,draftPrintPlan(item,meal,formats.length?formats:allowed.slice(0,1),Object.fromEntries(Object.entries(item.draftTagCopies||{}).filter(([f])=>formats.includes(f)))));
    }
   }
  }else if(action.type==='remove-meal'){
   if(used.length||sessions.length===1)throw Error('Remove the dishes first and keep at least one meal section');
   snap.sessions=sessions.filter(m=>m.id!==meal.id);
  }else if(['add-live-station','edit-live-station','remove-live-station'].includes(action.type)){
   if(!['Live Station','Plated Service'].includes(meal.serviceMode))throw Error('Choose Live Station first');
   const list=liveStationList(meal).map(st=>({...st}));
   const currentId=item=>item.ragaLiveStationId||list[0]?.id;
   if(action.type==='add-live-station'){
    if(list.length>=30||!safeKey(action.id)||!safeName(action.name)||list.some(st=>st.id===action.id||st.name.toLowerCase()===action.name.trim().toLowerCase()))throw Error('Invalid or duplicate Live Station');
    meal.liveStations=[...list,{id:action.id,name:action.name.trim()}];
   }else{
    const st=list.find(x=>x.id===action.id);if(!st)throw Error('Choose a Live Station');
    if(action.type==='edit-live-station'){
     if(!safeName(action.name)||list.some(x=>x.id!==st.id&&x.name.toLowerCase()===action.name.trim().toLowerCase()))throw Error('Invalid or duplicate Live Station name');
     st.name=action.name.trim();meal.liveStations=list;
    }else{
     if(list.length===1||used.some(i=>i.menuCourse==='Live Station'&&currentId(i)===st.id))throw Error('Remove or move the station dishes first and keep at least one station');
     meal.liveStations=list.filter(x=>x.id!==st.id);
    }
   }
   for(const item of used)if(item.menuCourse==='Live Station')item.ragaLiveStationId=currentId(item);
  }else if(['add-station','edit-station','remove-station'].includes(action.type)){
   if(meal.serviceMode!=='Multi Stations'||!Array.isArray(meal.stations))throw Error('Choose a named multi-station buffet');
   if(action.type==='add-station'){
    if(!safeKey(action.id)||!safeName(action.name))throw Error('Invalid buffet station');meal.stations.push({id:action.id,name:action.name.trim()});
   }else{
    const st=meal.stations.find(x=>x.id===action.id);if(!st)throw Error('Choose a buffet station');
    if(action.type==='edit-station'){if(!safeName(action.name))throw Error('Invalid station name');st.name=action.name.trim();}
    else {if(meal.stations.length===1||used.some(i=>i.menuCourse==='station:'+st.id))throw Error('Remove the station dishes first and keep at least one station');meal.stations=meal.stations.filter(x=>x.id!==st.id);}
   }
  }else throw Error('Unsupported meal command');
 }
 return normalizeSavedDraft(current,{allowEmpty:true});
}
// Move only selected dishes. Category headings are presentation metadata, not
// master categories, extra dishes or serving modes.
export function bulkMenuItems(items,selected,session,course,category,liveStationId){
 const ids=new Set(selected);if(!ids.size||ids.size!==selected.length||selected.some(id=>!items.some(i=>i.eventUid===id)))throw Error('Select valid dishes');
 if(session&&!builderCourses(session).includes(course))throw Error('Choose a compatible meal and course');
 const heading=category===undefined?undefined:menuLabel(category);
 const next=items.map(i=>{
  if(!ids.has(i.eventUid))return {...i};
  const destinationStation=session&&course==='Live Station'?(liveStationId||liveStationList(session)[0]?.id):undefined;
  if(destinationStation&&!liveStationList(session).some(st=>st.id===destinationStation))throw Error('Choose a valid Live Station');
  const moved=session&&(i.sessionId!==session.id||i.menuCourse!==course||(destinationStation&&liveStationFor(i,session)!==destinationStation));
  const row={...i,...(heading!==undefined?{printCategory:heading}:{}),...(moved?{sessionId:session.id,menuCourse:course}:{})};
  if(moved){if(destinationStation&&session.liveStations)row.ragaLiveStationId=destinationStation;else delete row.ragaLiveStationId;const allowed=allowedDraftFormats(session,course),prior=i.draftPrintFormats||i.printFormats||[];const formats=prior.filter(f=>allowed.includes(f));const copies=Object.fromEntries(Object.entries(i.draftTagCopies||{}).filter(([f])=>formats.includes(f)));Object.assign(row,draftPrintPlan(row,session,formats.length?formats:allowed.slice(0,1),copies));}
  return row;
 });
 if(session){const destinationKey=row=>JSON.stringify([row.id,row.sessionId,row.menuCourse,row.menuCourse==='Live Station'?(row.ragaLiveStationId||(row.sessionId===session.id?liveStationList(session)[0]?.id:undefined)||'live-1'):null]);const seen=new Map();for(const row of next){const key=destinationKey(row),prior=seen.get(key);if(prior&&(ids.has(row.eventUid)||ids.has(prior.eventUid)))throw Error('Duplicate dish in destination course');seen.set(key,row);}}
 return next;
}
export function draftPrintPlan(item,session,formats,copies={}){
 if(!Array.isArray(formats)||new Set(formats).size!==formats.length||!formats.every(f=>allowedDraftFormats(session,item.menuCourse).includes(f)))throw Error('Invalid draft print selection');
 if(!copies||typeof copies!=='object'||Array.isArray(copies))throw Error('Invalid draft tag copies');
 const tag=['a8-grid','foldtags-grid','a6-grid','canape-grid'];
 for(const [f,n] of Object.entries(copies))if(!tag.includes(f)||!formats.includes(f)||!Number.isInteger(n)||n<1||n>4)throw Error('Invalid draft tag copies');
 return {draftPrintFormats:[...formats],draftTagCopies:{...copies}};
}
export const QUICK_DESIGN_FIELDS=Object.freeze(['titleFontSize','dishNameFontSize','allergenFontSize','textColor','borderColor','borderStyle','showDescription','autoFitText']);
export function quickDesignPatch(format,key,value){
 if(!FORMATS.includes(format)||!QUICK_DESIGN_FIELDS.includes(key))throw Error('Unsupported quick design field');
 const clean=draftDesigns({[format]:{[key]:value}})[format];
 if(!Object.hasOwn(clean,key))throw Error('Invalid quick design value');
 return clean;
}

// Reconcile a stale working copy with the current Event Sheet. Existing dishes
// remain intact. An incompatible course requires review before saving.
export function syncRecoveredCoursePlans(draft,plans){
 if(!draft||!Array.isArray(plans))throw Error('Current Event Sheet course selections are unavailable');
 const next=structuredClone(draft),sessions=next.snapshot.sessions,items=next.snapshot.items;
 const key=v=>String(v||'').trim().toLowerCase();
 const tableCourses=['Starter','Main Course','Dessert'];
 const fail=name=>{throw Error('Course selection changed for '+name+'. Review the Event Sheet and previous menu dishes before saving.');};
 for(const plan of plans){
  const reception=key(plan.name)==='reception';
  const matching=sessions.filter(s=>key(s.name)===key(plan.name)||key(s.name).startsWith(key(plan.name)+' — '));
  if(reception){
   const allowed=new Set(plan.courses.map(c=>c.course));
   for(const s of matching)for(const item of items.filter(i=>i.sessionId===s.id)){
    if(!allowed.has(item.menuCourse)||s.serviceMode!==item.menuCourse)fail(plan.name);
   }
   const used=new Set(matching.map(s=>s.serviceMode));
   for(const c of plan.courses)if(!used.has(c.course)){
    let id='sheet-reception-'+(c.course==='Canapé'?'canape':'live-station');
    if(sessions.some(s=>s.id===id))fail(plan.name);
    sessions.push({id,name:plan.name+' — '+c.course,serviceMode:c.course,time:'',courseTimes:{},courseServices:{},formatSelection:[]});
   }
  }else if(plan.style==='Plated Service'){
   if(matching.length!==1||matching[0].serviceMode!=='Plated Service')fail(plan.name);
   const s=matching[0],allowed=plan.courses.map(c=>c.course);
   if(items.some(i=>i.sessionId===s.id&&!allowed.includes(i.menuCourse)))fail(plan.name);
   s.selectedCourses=allowed;
   s.courseServices=Object.fromEntries(plan.courses.filter(c=>tableCourses.includes(c.course)).map(c=>[c.course,c.style]));
  }else if(matching.some(s=>s.selectedCourses))fail(plan.name);
 }
 return normalizeSavedDraft(next,{allowEmpty:true});
}
