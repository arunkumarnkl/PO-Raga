// Read-only weekly aggregation of event labour and saved snapshots.
export function weeklyLabourReport(reports){
 const groups=new Map(),events=[];
 const fresh=()=>({quantity:0,plannedMinutes:0,plannedPence:0,draftActualPence:0,finalActualPence:0,unpricedRows:0,unrecordedRows:0});
 const total=fresh(),departments={operations:fresh(),kitchen:fresh()};
 function add(target,r,a,status){
  target.quantity+=r.quantity||0;target.plannedMinutes+=r.plannedMinutes||0;
  if(r.totalPence==null)target.unpricedRows++;else target.plannedPence+=r.totalPence;
  if(a?.actualCostPence==null)target.unrecordedRows++;
  else if(status==="finalised")target.finalActualPence+=a.actualCostPence;
  else if(status==="draft")target.draftActualPence+=a.actualCostPence;
 }
 for(const e of reports){
  const final=e.record?.status==="finalised",stale=!!e.record?.stale;
  const labour=final?e.record.planned:e.labour;
  const actual=final||!stale?e.record?.actual:null;
  const status=final?"finalised":actual?"draft":"not recorded",s=fresh();
  for(const [i,r] of labour.rows.entries()){
   const a=actual?.rows?.[i],key=JSON.stringify([r.department,r.role,r.name]);
   if(!groups.has(key))groups.set(key,{department:r.department,role:r.role,name:r.name,...fresh()});
   for(const target of [total,departments[r.department],s,groups.get(key)])add(target,r,a,status);
  }
  events.push({id:e.id,date:e.date,title:e.title,venue:e.venue,status:final?"Finalised":stale?"Stale draft":actual?"Attendance draft":"Not recorded",stale,reviewRequired:!!labour.incomplete||stale,warnings:labour.warnings||[],...s});
 }
 return {events:events.sort((a,b)=>a.date.localeCompare(b.date)||a.venue.localeCompare(b.venue)),groups:[...groups.values()].sort((a,b)=>a.department.localeCompare(b.department)||a.name.localeCompare(b.name)||a.role.localeCompare(b.role)),departments,total};
}
