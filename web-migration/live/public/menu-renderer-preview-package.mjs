// Local renderer QA only. No live save, master changes or print approval.
const modes=['Buffet','Thali','Multi Stations','Plated Service','Bowl Food','Canapé','Live Station','Other'];
const courses=['Other','Canapé','Live Station','Starter','Main Course','Dessert'];
const printFormats=['a4','a4-live','half-a4','a8-grid','foldtags-grid','a6-grid','canape-grid'];
const tagFormats=['a8-grid','foldtags-grid','a6-grid','canape-grid'];
export function allowedDraftFormats(session,course){
 let f;
 if(session.serviceMode==='Plated Service'){
  if(course==='Canapé')f=['canape-grid','a8-grid','a6-grid','foldtags-grid'];
  else if(course==='Live Station')f=['a4-live'];
  else if((session.courseServices?.[course]||'Plated Service')==='Plated Service')f=['half-a4'];
  else f=['a4','foldtags-grid','a8-grid','a6-grid','canape-grid'];
 }else if(session.serviceMode==='Canapé')f=['canape-grid','a8-grid','a6-grid','foldtags-grid'];
 else if(session.serviceMode==='Live Station')f=['a4-live'];
 else f=['a4','foldtags-grid','a6-grid','a8-grid','canape-grid'];
 if((session.id.toLowerCase()==='dinner'||session.name.toLowerCase()==='dinner')&&!f.includes('half-a4'))f.push('half-a4');
 return f;
}
function stationsOf(value){
 if(!Array.isArray(value)||!value.length||value.length>30)throw Error('Invalid buffet stations');
 const seen=new Set(),names=new Set();return value.map(row=>{
  const id=txt(row?.id,80),name=txt(row?.name,100).trim();
  if(!/^[a-zA-Z0-9-]+$/.test(id)||!name||/[<>\x00-\x1f]/.test(name)||seen.has(id)||names.has(name.toLowerCase()))throw Error('Invalid or duplicate buffet station');
  seen.add(id);names.add(name.toLowerCase());return {id,name};
 });
}
const txt=(v,max=3000)=>{if(typeof v!=='string'||v.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v))throw Error('Invalid preview text');return v;};
export function menuLabel(value,max=100){if(typeof value!=='string'||value.length>max||/[<>\x00-\x1f]/.test(value))throw Error('Invalid menu heading');return value.trim();}
// Event-specific print wording only, never a change to the underlying dish or allergen declarations.
export function validatePrintText(value){
 if(value===undefined)return {};
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid printed dish wording');
 const out={};
 for(const [fmt,fields] of Object.entries(value)){
  if(!printFormats.includes(fmt)||!fields||typeof fields!=='object'||Array.isArray(fields))throw Error('Invalid printed dish wording format');
  const clean={};
  for(const [key,raw] of Object.entries(fields)){
   if(!['name','desc'].includes(key))throw Error('Invalid printed dish wording field');
   const v=menuLabel(raw,key==='name'?180:3000);
   if(key==='name'&&!v)throw Error('Printed dish name cannot be blank');
   clean[key]=v;
  }
  if(Object.keys(clean).length)out[fmt]=clean;
 }
 return out;
}
const labels=v=>{if(!Array.isArray(v)||v.length>100)throw Error('Missing or invalid allergen declaration');return v.map(x=>txt(x,110));};
const time=v=>{v=txt(v??'',5);if(v&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))throw Error('Invalid meal time');return v;};
export function validateRendererPreviewPackage(value,{allowEmpty=false}={}){
 if(!value||value.format!=='po-raga-renderer-preview-v1'||value.printApproval!==false||!Number.isSafeInteger(value.sourceRevision)||value.sourceRevision<1)throw Error('Only an unapproved PO-Raga saved-menu preview file is accepted');
 const s=value.snapshot;
 if(!s||s.format!=='ragasaan-event-v2'||!Array.isArray(s.sessions)||!s.sessions.length||s.sessions.length>50||!Array.isArray(s.items)||(!allowEmpty&&!s.items.length)||s.items.length>5000)throw Error('Invalid or empty menu snapshot');
 const ids=new Set();
 const sessions=s.sessions.map(x=>{
  const id=txt(x.id,100),name=txt(x.name,100);
  if(!id||!name||ids.has(id)||(name.toLowerCase()==='reception'&&!['Canapé','Live Station'].includes(x.serviceMode))||!modes.includes(x.serviceMode))throw Error('Unsupported or duplicate preview meal');ids.add(id);
  const courseTimes={};for(const c of courses)if(Object.hasOwn(x.courseTimes||{},c))courseTimes[c]=time(x.courseTimes[c]);
  const courseServices={};
  const supplied=x.courseServices??{};
  if(!supplied||typeof supplied!=='object'||Array.isArray(supplied))throw Error('Invalid course service settings');
  // The original renderer injects all six defaults on rendering, even
  // for non-plated meals. Fixed courses never consume an override.
  const nativeDefaults={'Canapé':'Canapé','Live Station':'Live Station','Starter':'Plated Service','Main Course':'Plated Service','Dessert':'Plated Service','Other':'Buffet'};
  for(const [c,service] of Object.entries(supplied)){
   if(!Object.hasOwn(nativeDefaults,c))throw Error('Invalid course service settings');
   if(x.serviceMode==='Plated Service'&&['Starter','Main Course','Dessert'].includes(c)){
    if(!['Plated Service','Buffet','Bowl Food','Thali'].includes(service))throw Error('Invalid course service settings');
    courseServices[c]=service;
   }else if(service!==nativeDefaults[c])throw Error('Invalid course service settings');
   // Redundant renderer defaults are omitted from the canonical snapshot.
  }
  const stationData=x.serviceMode==='Multi Stations'&&Object.hasOwn(x,'stations')?{stations:stationsOf(x.stations)}:{};
  const liveData=['Live Station','Plated Service'].includes(x.serviceMode)&&Object.hasOwn(x,'liveStations')?{liveStations:stationsOf(x.liveStations)}:{};
  let selected={};
  if(Object.hasOwn(x,'selectedCourses')){
   const c=x.selectedCourses;
   if(x.serviceMode!=='Plated Service'||!Array.isArray(c)||!c.length||new Set(c).size!==c.length||c.some(v=>!['Canapé','Live Station','Starter','Main Course','Dessert'].includes(v)))throw Error('Invalid selected courses');
   selected={selectedCourses:[...c]};
  }
  const heading=Object.hasOwn(x,'printHeading')?{printHeading:menuLabel(x.printHeading,180)}:{};
  return {id,name,time:time(x.time),serviceMode:x.serviceMode,courseTimes,courseServices,formatSelection:[],...stationData,...liveData,...selected,...heading};
 });
 const items=s.items.map((x,i)=>{
  const session=sessions.find(row=>row.id===x.sessionId);
  const station=typeof x.menuCourse==='string'&&x.menuCourse.startsWith('station:');
  const courseOkay=station?session?.serviceMode==='Multi Stations'&&session.stations?.some(st=>'station:'+st.id===x.menuCourse):courses.includes(x.menuCourse)&&!(session?.serviceMode==='Multi Stations'&&session.stations);
  if(!ids.has(x.sessionId)||!courseOkay||(session.selectedCourses&&!session.selectedCourses.includes(x.menuCourse))||!['none','vegan','vegetarian'].includes(x.dietaryType))throw Error('Unsupported course or missing dietary declaration');
  let liveAssignment={};
  if(x.ragaLiveStationId!==undefined&&x.ragaLiveStationId!==null&&x.ragaLiveStationId!==''){
   if(x.menuCourse!=='Live Station'||!['Live Station','Plated Service'].includes(session.serviceMode))throw Error('Invalid Live Station assignment');
   if(session.liveStations){
    if(!session.liveStations.some(st=>st.id===x.ragaLiveStationId))throw Error('Unknown Live Station');
    liveAssignment={ragaLiveStationId:x.ragaLiveStationId};
   }else if(x.ragaLiveStationId!=='live-1')throw Error('Unknown Live Station');
  }
  let plan={};
  if(Object.hasOwn(x,'draftPrintFormats')){
   const f=x.draftPrintFormats;
   if(!Array.isArray(f)||f.length>printFormats.length||new Set(f).size!==f.length||!f.every(v=>printFormats.includes(v)&&allowedDraftFormats(session,x.menuCourse).includes(v)))throw Error('Invalid draft print selection');
   const copies=x.draftTagCopies??{};if(!copies||typeof copies!=='object'||Array.isArray(copies))throw Error('Invalid draft tag copies');
   const clean={};for(const [fmt,n] of Object.entries(copies)){if(!tagFormats.includes(fmt)||!f.includes(fmt)||!Number.isInteger(n)||n<1||n>4)throw Error('Invalid draft tag copies');clean[fmt]=n;}
   plan={draftPrintFormats:[...f],draftTagCopies:clean};
  }
  const id=txt(x.id,128),name=txt(x.name,180);if(!id||!name)throw Error('Missing master dish identity');
  return {id,name,category:txt(x.category??'',100),subcategory:txt(x.subcategory??'',100),desc:txt(x.desc??''),allergens:labels(x.allergens),mayContain:labels(x.mayContain),dietaryType:x.dietaryType,eventUid:'preview-'+(i+1),sessionId:x.sessionId,menuCourse:x.menuCourse,printFormats:[],tagCopies:{},serviceType:'',...plan,...liveAssignment,...(Object.hasOwn(x,'printText')?{printText:validatePrintText(x.printText)}:{}),...(Object.hasOwn(x,'printCategory')?{printCategory:menuLabel(x.printCategory)}:{})};
 });
 return {format:'po-raga-renderer-preview-v1',printApproval:false,sourceRevision:value.sourceRevision,snapshot:{format:'ragasaan-event-v2',name:txt(s.name??'',180),title:txt(s.title??'',180),date:txt(s.date??'',30),venue:txt(s.venue??'',180),partyNo:'',planningEventNo:txt(s.planningEventNo??'',48),includeClientSummary:false,sessions,items,pageTextSizes:[]}};
}
export function makeRendererPreviewPackage(result){
 if(result?.readyForDesignerDraft!==true||result?.printApproval!==false||!Array.isArray(result.issues)||result.issues.length||!result.source?.saved)throw Error('Resolve menu review issues and save the Event Sheet first');
 return validateRendererPreviewPackage({format:'po-raga-renderer-preview-v1',printApproval:false,sourceRevision:result.source.revision,snapshot:result.snapshot});
}
