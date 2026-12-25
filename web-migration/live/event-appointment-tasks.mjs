const validDate=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
const validTime=v=>typeof v==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
const cleanText=(v,max)=>typeof v==="string"&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
export function projectAppointmentTasks(event,sheet,visit,today,live){
 const result=[];
 const add=(key,label,status,due,appointmentTime="")=>{
  const dueDate=validDate(due)?due:null;
  result.push({id:JSON.stringify([event.id,key]),key,eventId:event.id,eventNo:event.no||event.id,eventDate:event.date,plannerId:event.plannerId||"",owner:"Planner",workspace:"event",label,status,dueDate,appointmentTime:validTime(appointmentTime)?appointmentTime:"",overdue:!!dueDate&&validDate(today)&&dueDate<today,dueToday:!!dueDate&&dueDate===today,canEditDeadline:false});
 };
 const legacy=JSON.parse(sheet?.payload||"{}").tasting;
 const tasting=live?{status:live.status==="Done"?(legacy?.finalisedDate?"Finalised":"Completed"):live.status==="Pending Operations"?"Requested":live.status,
  date:live.slot?.slice(0,10),time:live.slot?.slice(11),followupDate:legacy?.followupDate}:legacy;
 if(tasting?.status==="Awaiting outcome")add("tasting-attend","Record tasting outcome","Needs review",tasting.date,tasting.time);
 if(tasting?.status==="Requested")add("tasting-book","Arrange food tasting","Pending",null);
 if(tasting?.status==="Booked")add("tasting-attend","Attend food tasting",validDate(tasting.date)?"Pending":"Needs review",tasting.date,tasting.time);
 if(["Completed","Follow-up"].includes(tasting?.status))add("tasting-followup","Tasting follow-up / finalise menu",tasting.followupDate&&!validDate(tasting.followupDate)?"Needs review":"Pending",tasting.followupDate);
 if(visit?.status==="requested")add("venue-visit-book","Arrange venue visit","Pending",null);
 if(visit?.status==="booked")add("venue-visit-attend","Attend venue visit",visit.venue_id!==event.venueId||!validDate(visit.visit_date)?"Needs review":"Pending",visit.visit_date,visit.visit_time);
 if(visit?.status==="completed"&&visit.venue_id!==event.venueId)add("venue-visit-review","Review venue visit after venue change","Needs review",null);
 return result;
}
export function cleanVenueVisit(input){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).length!==6||!["revision","status","date","time","note","evidence"].every(k=>Object.hasOwn(input,k)))return null;
 if(!Number.isSafeInteger(input.revision)||input.revision<0||input.revision>=2147483647||!["not-required","requested","booked","completed"].includes(input.status)||!cleanText(input.note,500)||!cleanText(input.evidence,500))return null;
 if(input.date!==null&&!validDate(input.date)||input.time!==""&&!validTime(input.time))return null;
 if(input.time&&!input.date||["booked","completed"].includes(input.status)&&!input.date||input.status==="completed"&&!input.evidence.trim()||input.status!=="completed"&&input.evidence!=="")return null;
 if(["not-required","requested"].includes(input.status)&&(input.date!==null||input.time!==""))return null;
 return {...input,note:input.note.trim(),evidence:input.evidence.trim()};
}
export async function readVenueVisits(db,ids){
 if(!ids.length)return new Map();
 const rows=(await db.prepare("SELECT event_id,venue_id,revision,status,visit_date,visit_time,note,evidence FROM ops_event_venue_visit WHERE event_id IN ("+ids.map(()=>"?").join(",")+")").bind(...ids).all()).results||[];
 return new Map(rows.map(r=>[r.event_id,r]));
}
export async function saveVenueVisit(db,{event,planningRevision,input,actor}){
 const v=cleanVenueVisit(input);
 if(!v||!event.venueId)return {ok:false,error:"INVALID_VENUE_VISIT",status:422};
 const revision=v.revision+1;
 const write=db.prepare("INSERT INTO ops_event_venue_visit(event_id,venue_id,revision,status,visit_date,visit_time,note,evidence,updated_by) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND (?=0 OR EXISTS(SELECT 1 FROM ops_event_venue_visit WHERE event_id=? AND revision=?)) ON CONFLICT(event_id) DO UPDATE SET venue_id=excluded.venue_id,revision=excluded.revision,status=excluded.status,visit_date=excluded.visit_date,visit_time=excluded.visit_time,note=excluded.note,evidence=excluded.evidence,updated_by=excluded.updated_by,updated_at=unixepoch() WHERE ops_event_venue_visit.revision=?").bind(event.id,event.venueId,revision,v.status,v.date,v.time,v.note,v.evidence,actor,planningRevision,v.revision,event.id,v.revision,v.revision);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),event.id,"venue-visit",event.id,"updated",JSON.stringify({revision,venueId:event.venueId,status:v.status,date:v.date,time:v.time,evidence:v.evidence}),actor);
 const [result]=await db.batch([write,audit]);
 return result.meta?.changes?{ok:true,revision}:{ok:false,error:"REVISION_CONFLICT",status:409};
}

// Batch the calendar lookup so a planner's task list never depends on a copied date.
export async function calendarAppointments(db){
 const table=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='tasting_state'").first();
 if(!table)return null;
 const rows=(await db.prepare("SELECT value FROM tasting_state WHERE id LIKE 'book:%'").all()).results;
 const map=new Map();
 if(rows.length){
  const cases=(await db.prepare("SELECT id,event_id FROM sales_cases WHERE event_id IS NOT NULL").all()).results;
  const events=new Map(cases.map(v=>['s:'+v.id,v.event_id]));
  for(const row of rows){
   const b=JSON.parse(row.value),eventId=b.key.startsWith('e:')?b.key.slice(2):events.get(b.key);
   if(!eventId)continue;
   if(!map.has(eventId))map.set(eventId,[]);
   map.get(eventId).push(b);
  }
 }
 return map;
}
