// Read-only conversion. Never grants print approval or writes a master record.
const str=x=>typeof x==='string'?x.trim():'';
const key=x=>str(x).replace(/\s+/g,' ').toLowerCase();
const styles=new Map([['buffet','Buffet'],['thali','Thali'],['plated','Plated Service'],['plated service','Plated Service'],['table service','Plated Service'],['bowl food','Bowl Food'],['passed canapés','Canapé'],['canapé','Canapé'],['canapés','Canapé'],['live station','Live Station'],['other','Other'],['others','Other']]);
const courseNames=new Map([['canapé','Canapé'],['canapés','Canapé'],['starter','Starter'],['main course','Main Course'],['dessert','Dessert'],['live station','Live Station']]);
const validLabels=x=>Array.isArray(x)&&x.every(v=>typeof v==='string'&&v.trim());
export function buildDesignerDraft(handoff,masters){
 const {event,menu,source}=handoff;
 const issues=[],excludedSessions=[],sessions=[],items=[],mappingNotes=[];
 const issue=(code,context)=>issues.push({code,...context});
 const rows=Array.isArray(menu.menus)?menu.menus:[];
 const meals=Array.isArray(event.sessions)?event.sessions:[];
 const seen=new Set();
 for(const [i,meal] of meals.entries()){
  const name=str(meal.name),k=key(name);
  if(!k||seen.has(k)){issue('INVALID_OR_DUPLICATE_SESSION',{session:name});continue;}
  seen.add(k);
  const courses=rows.filter(r=>key(r.session)===k);
  const active=courses.filter(r=>r.dishes?.length);
  if(k==='reception'){
   excludedSessions.push({name,pax:meal.pax,hall:meal.hall,reason:'Original renderer excludes Reception'});
   if(active.length)issue('RECEPTION_MENU_REQUIRES_MAPPING',{session:name});
   continue;
  }
  // Empty course rows are not food selections. Never let them change a meal's service.
  if(!active.length)continue;
  const modeFor=row=>styles.get(key(row.servingType));
  const courseFor=row=>courseNames.get(key(row.course));
  const general=row=>['single menu','other',''].includes(key(row.course));
  const nativeCourse=row=>{
   const c=courseFor(row),m=modeFor(row);
   return ['Starter','Main Course','Dessert'].includes(c)&&['Plated Service','Buffet','Bowl Food','Thali'].includes(m)||c==='Canapé'&&m==='Canapé'||c==='Live Station'&&m==='Live Station';
  };
  const modes=new Set(active.map(modeFor));
  if(modes.has(undefined)){for(const row of active.filter(r=>!modeFor(r)))issue('SERVICE_STYLE_REQUIRES_REVIEW',{session:name,course:row.course});continue;}
  const id=new Map([['breakfast','breakfast'],['lunch','lunch'],['dinner','dinner'],['hi tea','hi-tea'],['late night snack','late-night']]).get(k)||`planning-meal-${i+1}`;
  // Native course-wise mode supports different services for Starter/Main/Dessert.
  // Other combinations remain separate, clearly named sections of the same meal.
  const nativeStyles=new Map();
  let canUseNative=active.every(nativeCourse);
  for(const row of active){const c=courseFor(row),m=modeFor(row);if(nativeStyles.has(c)&&nativeStyles.get(c)!==m)canUseNative=false;nativeStyles.set(c,m);}
  const groups=new Map();
  const addGroup=(groupKey,groupName,mode,groupId,row,course)=>{
   if(!groups.has(groupKey))groups.set(groupKey,{session:{id:groupId,name:groupName,time:'',serviceMode:mode,courseTimes:{},courseServices:{},formatSelection:[]},rows:[]});
   groups.get(groupKey).rows.push({row,course});
  };
  const singleMode=modes.size===1?[...modes][0]:null;
  if(canUseNative&&(modes.size>1||singleMode==='Plated Service'||active.some(r=>['Starter','Main Course','Dessert'].includes(courseFor(r))))){
   for(const row of active)addGroup('native',name,'Plated Service',id,row,courseFor(row));
  }else if(singleMode&&active.every(r=>general(r)||singleMode==='Canapé'&&courseFor(r)==='Canapé'||singleMode==='Live Station'&&courseFor(r)==='Live Station')&&singleMode!=='Plated Service'){
   for(const row of active)addGroup('single',name,singleMode,id,row,singleMode==='Canapé'?'Canapé':singleMode==='Live Station'?'Live Station':'Other');
  }else{
   for(const row of active){
    const mode=modeFor(row),c=courseFor(row),isGeneral=general(row);
    if(!c&&!isGeneral){issue('COURSE_REQUIRES_MAPPING',{session:name,course:row.course});continue;}
    if(mode==='Plated Service'&&!['Starter','Main Course','Dessert'].includes(c)){issue('COURSE_REQUIRES_MAPPING',{session:name,course:row.course});continue;}
    const section=isGeneral?'General':str(row.course);
    const gkey=JSON.stringify([section,mode]);
    const native=mode==='Plated Service'?c:mode==='Canapé'?'Canapé':mode==='Live Station'?'Live Station':'Other';
    const groupId=groups.has(gkey)?groups.get(gkey).session.id:`planning-meal-${i+1}-section-${groups.size+1}`;
    addGroup(gkey,`${name} — ${section} (${mode})`,mode,groupId,row,native);
   }
   if(groups.size)mappingNotes.push({session:name,message:'Original renderer uses separately named course/service sections for this meal; Planning sessions remain unchanged.'});
  }
  for(const {session:s,rows:groupRows} of groups.values()){
   sessions.push(s);
   for(const {row,course} of groupRows){
    const mode=modeFor(row),time=str(row.time);
    if(s.serviceMode==='Plated Service'&&['Starter','Main Course','Dessert'].includes(course))s.courseServices[course]=mode;
    if(time){
     if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)){issue('INVALID_COURSE_TIME',{session:name,course:row.course});continue;}
     const prior=s.serviceMode==='Plated Service'?s.courseTimes[course]:s.time;
     if(prior&&prior!==time){issue('CONFLICTING_COURSE_TIME',{session:name,course:row.course});continue;}
     if(s.serviceMode==='Plated Service')s.courseTimes[course]=time;else s.time=time;
    }
    for(const dish of row.dishes){
     const matches=masters.filter(m=>!m.archived&&key(m.name)===key(dish));
     const context={session:name,course:row.course,dish};
     if(matches.length!==1){issue(matches.length?'AMBIGUOUS_DISH':'UNMATCHED_DISH',context);continue;}
     const m=matches[0];
     if(!str(m.id)||!validLabels(m.allergens)||!validLabels(m.mayContain)||!['vegan','vegetarian','not_specified','none'].includes(m.dietaryType)){
      issue('DISH_DECLARATION_REQUIRES_REVIEW',context);continue;
     }
     items.push({id:m.id,name:m.name,category:str(m.category),subcategory:str(m.subcategory),desc:str(m.desc),allergens:[...m.allergens],mayContain:[...m.mayContain],dietaryType:m.dietaryType==='not_specified'?'none':m.dietaryType,eventUid:`handoff-${items.length+1}`,sessionId:s.id,menuCourse:course,serviceType:'',printFormats:[],tagCopies:{}});
    }
   }
  }
 }
 for(const row of rows)if(!seen.has(key(row.session)))issue('MENU_SESSION_NOT_IN_PLANNING',{session:row.session});
 if(!source.saved)issue('SAVE_EVENT_SHEET_FIRST',{});
 // A new saved Event Sheet with no dishes may start the builder, but is not
 // a valid renderer preview or a released menu until dishes have been saved.
 const initialSnapshot=source.saved&&source.status==='Draft'&&issues.length===0&&rows.every(r=>!r.dishes?.length)&&meals.length<=50?(()=>{
  const initial=meals.filter(m=>key(m.name)!=='reception').map((m,i)=>{
   const name=str(m.name),matching=rows.filter(r=>key(r.session)===key(name)),configured=Array.isArray(m.courseSelection)?m.courseSelection:[],courseWise=["Buffet Multi","Mixed"].includes(m.style)||m.style==="Other"&&configured.length>1;
   const mode=styles.get(key(matching[0]?.servingType))||(courseWise?'Plated Service':styles.get(key(m.style)))|| (key(name)==='dinner'?'Plated Service':'Buffet');
   const courseServices=mode==='Plated Service'?Object.fromEntries(configured.filter(c=>['Starter','Main Course','Dessert'].includes(c.course)&&['Plated Service','Buffet','Bowl Food','Thali'].includes(c.style)).map(c=>[c.course,c.style])):{};
   const time=str(matching.find(r=>r.time)?.time||m.time||m.start);
   return {id:'initial-meal-'+(i+1),name,serviceMode:mode,time:/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(time)?time:'',courseTimes:{},courseServices,formatSelection:[]};
  });
  return initial.length?{format:'ragasaan-event-v2',name:event.title||event.no,title:event.title||'',date:event.date,venue:event.venue,partyNo:'',planningEventNo:str(event.no),includeClientSummary:false,sessions:initial,items:[],pageTextSizes:[]}:null;
 })():null;
 if(!sessions.length)issue('NO_SUPPORTED_MEALS',{});
 if(!items.length)issue('NO_MATCHED_DISHES',{});
 if(sessions.length>50||items.length>5000)issue('MENU_PREVIEW_LIMIT_EXCEEDED',{});
 return {ok:true,readyForDesignerDraft:issues.length===0,printApproval:false,issues,excludedSessions,mappingNotes,source,...(initialSnapshot?{initialSnapshot}:{}),personalisation:{brideName:menu.brideName,groomName:menu.groomName,welcomeNote:menu.welcomeNote,logoUrl:menu.logoUrl,printWording:menu.printWording,specialRequests:menu.specialRequests},snapshot:issues.length?null:{format:'ragasaan-event-v2',name:event.title||event.no,title:event.title||'',date:event.date,venue:event.venue,partyNo:'',planningEventNo:str(event.no),includeClientSummary:false,sessions,items,pageTextSizes:[]}};
}
