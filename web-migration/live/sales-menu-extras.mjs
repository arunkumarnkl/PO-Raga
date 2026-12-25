import {requiresCourseSelection,defaultCourseSelection} from './public/session-service.mjs';
const assert=(v,message)=>{if(!v)throw Object.assign(Error(message),{status:422})};
const snack='Late Night Snack';
export function mapOffers(d,raw){
 const names=[...d.sessions.map(m=>m.name),...(d.functions||[]).map((f,j)=>String(j+2).padStart(2,'0')+' · '+f.name+' · '+f.meal)];
 const seen=new Set();
 for(const [index,line] of d.lines.entries()){
  const link=raw[index].menuSetup;
  if(!link)continue;
  const {kind,session}=link;
  const n=names.indexOf(session);
  assert(['Live Station','Dessert','Late Night Snack'].includes(kind)&&n>=0,'Select the add-on meal and function again');
  const functionIndex=Math.max(0,n-d.sessions.length+1);
  const key=kind+'|'+(kind===snack?functionIndex:session);
  assert(!seen.has(key),'This menu add-on already exists for the meal');
  seen.add(key);
  line.menuSetup={kind,session,functionIndex};
 }
}
export function pendingNotes(d,index,notes){
 for(const line of d.lines||[]){
  const setup=line.menuSetup;
  if(!setup||setup.functionIndex!==index)continue;
  const session=index?d.functions[index-1].meal:setup.session;
  const label=setup.kind==='Dessert'?'Dessert · Buffet':setup.kind;
  const marker=setup.confirmed?'Agreed setup · ':'Pending add-on · ';
  const text=marker+label+(setup.kind===snack&&!setup.confirmed?' · planner to set guests and service':'');
  const prior=notes.find(n=>n.session===session);
  if(prior)prior.note+='\n'+text;else notes.push({session,note:text});
 }
}
export function prepareSetups(d,raw,menu){
 assert(Array.isArray(raw)&&raw.length<=60,'Check menu add-ons');
 const setups=[],additional=[],seen=new Set();
 menu.plans??=[];
 for(const x of raw){
  const line=d.lines[x.index],link=line?.menuSetup;
  assert(Number.isInteger(x.index)&&link&&!link.confirmed&&!seen.has(x.index),'Review the selected menu add-on');
  seen.add(x.index);
  const {kind,session,functionIndex}=link;
  const f=functionIndex?d.functions[functionIndex-1]:null;
  const limit=x.limit;
  assert(Number.isSafeInteger(limit)&&limit>0&&limit<=100,'Enter a dish allowance for '+kind);
  const setup={index:x.index,kind,session,limit};
  if(kind===snack){
   assert(Number.isSafeInteger(x.pax)&&x.pax>0&&x.pax<=100000&&typeof x.style==='string'&&x.style,'Enter Late Night Snack guests and service');
   const name=f?String(functionIndex+1).padStart(2,'0')+' · '+f.name+' · '+snack:snack;
   assert(!(f?f.meal===snack:d.sessions.some(m=>m.name===snack))&&!d.additional?.some(m=>m.name===name)&&!menu.plans.some(m=>m.session===name),'Late Night Snack already exists. Edit that session instead.');
   const style=x.style;
   const courses=requiresCourseSelection(style)?defaultCourseSelection(style):[{course:['Live Station','Canapé'].includes(style)?style:'Single Menu',style}];
   menu.plans.push({session:name,style,courses:courses.map(c=>({...c,limit})),itemsLater:true});
   additional.push({name,meal:snack,functionIndex,pax:x.pax,hall:f?.hall||d.sessions.find(m=>m.name===session)?.hall||d.hall||''});
   Object.assign(setup,{pax:x.pax,style});
  }else{
   const plan=menu.plans.find(p=>p.session===session);
   assert(plan&&Array.isArray(plan.courses),'Define the main meal service before adding a station');
   const style=kind==='Dessert'?'Buffet':'Live Station';
   const old=plan.courses.find(c=>c.course===kind);
   if(old){old.style=style;old.limit=limit}
   else plan.courses.push({course:kind,style,limit});
   plan.style='Mixed';
  }
  setups.push(setup);
 }
 return {setups,additional}
}
export function planningSessions(d,i){
 const f=i?d.functions[i-1]:null;
 const base=f?[{name:f.meal,pax:f.pax,hall:f.hall}]:d.sessions;
 return [...base,...(d.additional||[]).filter(m=>m.functionIndex===i).map(m=>({name:m.meal,pax:m.pax,hall:m.hall}))];
}
