import {counterServiceKind,normalizeSessionService} from './public/session-service.mjs';
const assert=(ok,message)=>{if(!ok)throw Object.assign(Error(message),{status:409})};
export function mealRows(d){return [...d.sessions.map(m=>({name:m.name,pax:m.pax})),...(d.functions||[]).map((f,i)=>({name:String(i+2).padStart(2,'0')+' · '+f.name+' · '+f.meal,pax:f.pax}))]}
export function estimate(d,rows){
 const current=mealRows(d),minimum=d.minimumPax||current.map(m=>m.pax);
 return rows.reduce((sum,m,i)=>{
  const j=i-d.sessions.length,lines=j<0?d.lines:d.functions[j].charges||[];
  const rate=lines.filter(l=>!l.extra&&l.basis==='Per guest'&&l.meal===(j<0?m.name:d.functions[j].meal)).reduce((s,l)=>s+l.price,0);
  return sum+rate*(Math.max(minimum[i],m.pax)-Math.max(minimum[i],current[i].pax))
 },0)
}
export function applyUpdate(d,change){
 d.minimumPax??=mealRows(d).map(m=>m.pax);
 change.rows.forEach((m,i)=>{d.minimumPax[i]=Math.max(d.minimumPax[i],m.pax);(d.sessions[i]||d.functions[i-d.sessions.length]).pax=m.pax});
 d.menu=change.menu;delete d.guestCounts;delete d.guests;
}
export async function planWrites({sql,d,change,row,actor,eventMenu,mealService}){
 if(!row.event_id)return [];
 const next=structuredClone(d);applyUpdate(next,change);
 const state=await sql('SELECT revision,payload FROM weekly_planning_state WHERE singleton=1').first();
 const plan=JSON.parse(state.payload),out=[],ids=d.planningIds||[row.event_id];
 const message='Planning has separate edits or approvals. Reconcile the affected event with Operations before accepting.';
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 for(const [i,id] of ids.entries()){
  const e=plan.events.find(v=>v.id===id),f=i?next.functions[i-1]:null;
  const rows=f?[{name:f.meal,pax:f.pax}]:next.sessions;
  const key=m=>f?String(i+1).padStart(2,'0')+' · '+f.name+' · '+m.name:m.name;
  const before=eventMenu(d,i),after=eventMenu(next,i);
  const prior=i?[d.functions[i-1]]:d.sessions;
  if(same(before,after)&&rows.every((m,j)=>prior[j].pax===m.pax&&same(mealService(d,key(m)),mealService(next,key(m)))))continue;
  assert(e&&e.date===(f||d).date&&e.venueId===(f||d).venueId&&e.sessions.length===rows.length&&!e.approvedDrinksPackages,message);
  const sheet=await sql('SELECT revision,payload FROM ops_event_sheet WHERE event_id=?',id).first();
  assert(sheet,message);
  const payload=JSON.parse(sheet.payload);
  assert(payload.eventInfo&&same(payload.menus||[],before.menus||[])&&same(payload.mealInstructions||[],before.mealInstructions||[]),message);
  const drinkNotes=x=>(x.drinks||[]).map(v=>[v.session,v.name,...v.items].join(' · ')).join('\n').slice(0,1800);
  assert((payload.packageNotes||'')===drinkNotes(before),message);
  rows.forEach((m,j)=>{
   const v=e.sessions[j],s=payload.eventInfo.sessions[j];
   assert(v.name===m.name&&v.pax===prior[j].pax&&s?.name===v.name&&s.pax===v.pax,message);
   const prev=normalizeSessionService(mealService(d,key(m))),service=normalizeSessionService(mealService(next,key(m)));
   const shape=t=>[t?.style||"",t?.courseSelection||[]];assert(service&&same(shape(prev),shape(v))&&same(shape(prev),shape(s)),message);
   service.style??="";service.courseSelection??=[];
   Object.assign(v,service,{pax:m.pax});Object.assign(s,service,{pax:m.pax});
   if(counterServiceKind(v.style,v.courseSelection)){v.counters||=1;s.counters=v.counters}else{delete v.counters;delete s.counters}
  });
  Object.assign(payload,{menus:after.menus||[],mealInstructions:after.mealInstructions||[],packageNotes:drinkNotes(after)});
  out.push(sql(`UPDATE ops_event_sheet SET payload=?,revision=revision+1,updated_by=?
   WHERE event_id=? AND revision=? AND status='Draft' AND planner_approved_at IS NULL AND client_approved_at IS NULL
   AND NOT EXISTS(SELECT 1 FROM ops_event_section_release WHERE event_id=? AND state='released')
   AND NOT EXISTS(SELECT 1 FROM ms_events WHERE planning_event_id=?)
   AND NOT EXISTS(SELECT 1 FROM weekly_planning_po_links WHERE event_id=?)
   AND NOT EXISTS(SELECT 1 FROM ops_drinks_package_requests WHERE event_id=?)`,JSON.stringify(payload),actor,id,sheet.revision,id,id,id,id))
 }
 if(out.length)out.push(sql('UPDATE weekly_planning_state SET payload=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE singleton=1 AND revision=?',JSON.stringify(plan),actor,state.revision));
 return out
}
