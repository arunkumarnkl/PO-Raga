const validDate=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
const revision=v=>Number.isSafeInteger(v)&&v>=0&&v<2147483647;
export function cleanDeadlineOverride(input){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).length!==5||!["key","expectedRevision","mode","dueDate","daysBefore"].every(k=>Object.hasOwn(input,k)))return null;
 if(typeof input.key!=="string"||!input.key.length||input.key.length>256||/[\x00-\x1f\x7f]/.test(input.key)||!revision(input.expectedRevision))return null;
 const {key,expectedRevision,mode,dueDate,daysBefore}=input;
 if(mode==="fixed"?!(validDate(dueDate)&&daysBefore===null):mode==="relative"?!(dueDate===null&&Number.isInteger(daysBefore)&&daysBefore>=0&&daysBefore<=365):!["inherit","none"].includes(mode)||dueDate!==null||daysBefore!==null)return null;
 return {key,expectedRevision,mode,dueDate,daysBefore};
}
export function applyDeadlineOverride(task,row,today,canEdit=false){
 let dueDate=task.dueDate;
 const mode=row?.mode||"inherit";
 if(mode==="fixed")dueDate=validDate(row.due_date)?row.due_date:null;
 else if(mode==="relative")dueDate=validDate(task.eventDate)&&Number.isInteger(row.days_before)&&row.days_before>=0&&row.days_before<=365?new Date(Date.parse(task.eventDate+"T00:00:00Z")-row.days_before*86400000).toISOString().slice(0,10):null;
 else if(mode==="none")dueDate=null;
 return {...task,dueDate,overdue:!!dueDate&&validDate(today)&&dueDate<today,dueToday:!!dueDate&&dueDate===today,deadlineOverride:{revision:row?.revision||0,mode,dueDate:mode==="fixed"?row.due_date:null,daysBefore:mode==="relative"?row.days_before:null},canEditDeadline:canEdit};
}
export async function readDeadlineOverrides(db,ids){
 if(!ids.length)return new Map();
 const rows=(await db.prepare("SELECT event_id,task_key,revision,mode,due_date,days_before FROM ops_event_task_deadline_override WHERE event_id IN ("+ids.map(()=>"?").join(",")+")").bind(...ids).all()).results||[];
 return new Map(rows.map(r=>[JSON.stringify([r.event_id,r.task_key]),r]));
}
export async function saveDeadlineOverride(db,{eventId,input,planningRevision,actor}){
 const value=cleanDeadlineOverride(input);
 if(!value)return {ok:false,error:"INVALID_TASK_DEADLINE_OVERRIDE",status:422};
 const next=value.expectedRevision+1;
 const write=db.prepare("INSERT INTO ops_event_task_deadline_override(event_id,task_key,revision,mode,due_date,days_before,updated_by) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND (?=0 OR EXISTS(SELECT 1 FROM ops_event_task_deadline_override WHERE event_id=? AND task_key=? AND revision=?)) ON CONFLICT(event_id,task_key) DO UPDATE SET revision=excluded.revision,mode=excluded.mode,due_date=excluded.due_date,days_before=excluded.days_before,updated_by=excluded.updated_by,updated_at=unixepoch() WHERE ops_event_task_deadline_override.revision=?").bind(eventId,value.key,next,value.mode,value.dueDate,value.daysBefore,actor,planningRevision,value.expectedRevision,eventId,value.key,value.expectedRevision,value.expectedRevision);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),eventId,"task-deadline-override",value.key,"updated",JSON.stringify({revision:next,mode:value.mode,dueDate:value.dueDate,daysBefore:value.daysBefore}),actor);
 const [result]=await db.batch([write,audit]);
 return result.meta?.changes?{ok:true,revision:next}:{ok:false,error:"REVISION_CONFLICT",status:409};
}
