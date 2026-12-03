// Compare only successfully submitted recipient-specific staffing orders.
export function staffingRevision(current,previous){
 if(!current&&!previous)return null;
 if(!current&&previous&&!previous.section)return null;
 if(current&&previous?.section&&JSON.stringify(current)===JSON.stringify(previous.section))return null;
 if(!current)return {type:"Cancellation",section:{...previous.section,details:[...previous.section.details,"CANCEL the previous staffing allocation for this event."],rows:previous.section.rows.map(r=>({...r,role:"CANCEL · "+r.role,line:"Cancel "+r.line}))},next:null};
 const type=previous?.section?"Revised":previous?"Reinstated":"New";
 const remaining=new Map(),key=r=>JSON.stringify([r.role,r.start||"",r.end||""]);
 for(const r of current.rows)remaining.set(key(r),(remaining.get(key(r))||0)+Number(r.count||0));
 const removed=[];
 for(const r of previous?.section?.rows||[]){
  const n=Number(r.count||0),available=remaining.get(key(r))||0,keep=Math.min(n,available);
  remaining.set(key(r),available-keep);
  if(n>keep)removed.push({...r,role:"CANCEL · "+r.role,count:n-keep,line:"Cancel "+r.role+" "+(n-keep)+(r.start?" · Reporting "+r.start:"")+(r.end?" · Finish "+r.end:"")});
 }
 const note=type==="Reinstated"?"REINSTATED allocation: book the following staff.":"REVISED allocation: replace the previous staffing order with the current allocation. Cancellation rows are removals, not additional staff.";
 return {type,section:type==="New"?current:{...current,details:[...current.details,note],rows:[...current.rows,...removed]},next:current};
}
export async function readStaffingMailHistory(db,eventIds,department="operations"){
 const history=new Map(),pending=new Set();
 for(let i=0;i<eventIds.length;i+=50){
  const ids=eventIds.slice(i,i+50);
  const rows=await db.prepare("SELECT s.*,d.state FROM ops_staffing_mail_snapshots s JOIN po_mail_dispatch d ON d.dispatch_key=s.dispatch_key WHERE s.event_id IN ("+ids.map(()=>"?").join(",")+") ORDER BY s.rowid").bind(...ids).all();
  for(const r of rows.results||[]){
   const kitchen=r.agency_id.startsWith("kitchen:");if(kitchen!==(department==="kitchen"))continue;
   const key=r.event_id+"|"+(kitchen?r.agency_id.slice(8):r.agency_id);
   if(r.state==="pending")pending.add(key);
   if(r.state==="submitted")history.set(key,{dispatchKey:r.dispatch_key,to:r.recipient,section:JSON.parse(r.section_json)});
  }
 }
 return {history,pending};
}
export async function stageStaffingMailSnapshot(db,dispatchKey,route){
 if(!route.staffingSnapshot)return;
 const x=route.staffingSnapshot;
 await db.prepare("INSERT OR IGNORE INTO ops_staffing_mail_snapshots(dispatch_key,event_id,agency_id,recipient,section_json) VALUES(?,?,?,?,?)").bind(dispatchKey,route.eventIds[0],route.department==="kitchen"?"kitchen:"+route.id:route.id,route.to,JSON.stringify(x.next)).run();
}
