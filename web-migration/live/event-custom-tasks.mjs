const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
const clean=(v,max,min=0)=>typeof v==="string"&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v)&&v.trim().length>=min?v.trim():null;
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export function cleanCustomTaskInput(input){
 if(!input||!uuid(input.id)||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0||input.expectedRevision>=2147483647)return null;
 const {id,expectedRevision,action}=input;
 if(action==="create"||action==="edit"){
  if(!exact(input,["id","expectedRevision","action","title","note","dueDate"])||(action==="create"?expectedRevision!==0:expectedRevision<1))return null;
  const title=clean(input.title,160,1),note=clean(input.note,500);
  if(title===null||note===null||!(input.dueDate===null||date(input.dueDate)))return null;
  return {id,expectedRevision,action,title,note,dueDate:input.dueDate};
 }
 if(["complete","reopen"].includes(action)&&expectedRevision>0&&exact(input,["id","expectedRevision","action","evidence"])){
  const evidence=clean(input.evidence,500,1);if(evidence!==null)return {id,expectedRevision,action,evidence};
 }
 return null;
}
const taskTable=scope=>{if(scope==="planner")return "ops_event_custom_task";if(scope==="finance")return "ops_finance_custom_task";throw Error("INVALID_CUSTOM_TASK_SCOPE");};
const columns="event_id,id,revision,title,note,due_date,status,completion_evidence,completed_at";
export async function readCustomTasks(db,ids,{includeCompleted=false,scope="planner"}={}){
 if(!ids.length)return [];
 const table=taskTable(scope);
 const result=await db.prepare("SELECT "+columns+(scope==="finance"?",assignee_user_id,created_at,deadline_mode":"")+" FROM "+table+" WHERE event_id IN ("+ids.map(()=>"?").join(",")+")"+(includeCompleted?"":" AND status='pending'")+" ORDER BY event_id,created_at,id").bind(...ids).all();
 return result.results||[];
}
export function projectCustomTasks(event,rows,today,canEdit=false,scope="planner"){
 taskTable(scope);const finance=scope==="finance";
 return rows.filter(r=>r.event_id===event.id&&r.status==="pending").map(r=>{
  const key=(finance?"finance-custom:":"custom:")+r.id,dueDate=date(r.due_date)?r.due_date:null;
  return {id:JSON.stringify([event.id,key]),key,eventId:event.id,eventNo:event.no||event.id,eventDate:event.date,plannerId:finance?"":event.plannerId||"",owner:finance?"Finance":"Planner",workspace:finance?"finance":"event",label:r.title,status:"Pending",dueDate,overdue:!!dueDate&&date(today)&&dueDate<today,dueToday:!!dueDate&&dueDate===today,custom:true,customId:r.id,customRevision:r.revision,canEditCustom:canEdit,canEditDeadline:false};
 });
}
export async function saveCustomTask(db,{eventId,input,planningRevision,actor,scope="planner"}){
 const table=taskTable(scope);
 const v=cleanCustomTaskInput(input);if(!v)return {ok:false,error:"INVALID_CUSTOM_TASK",status:422};
 const next=v.expectedRevision+1;
 const guard=" AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)";
 let write;
 if(v.action==="create"){
  write=db.prepare("INSERT OR IGNORE INTO "+table+"(event_id,id,revision,title,note,due_date,status,created_by,updated_by) SELECT ?,?,1,?,?,?,'pending',?,? WHERE (SELECT COUNT(*) FROM "+table+" WHERE event_id=?)<100"+guard).bind(eventId,v.id,v.title,v.note,v.dueDate,actor,actor,eventId,planningRevision);
 }else if(v.action==="edit"){
  write=db.prepare("UPDATE "+table+" SET revision=?,title=?,note=?,due_date=?"+(scope==="finance"?",deadline_mode='fixed'":"")+",updated_by=?,updated_at=unixepoch() WHERE event_id=? AND id=? AND revision=? AND status='pending'"+guard).bind(next,v.title,v.note,v.dueDate,actor,eventId,v.id,v.expectedRevision,planningRevision);
 }else if(v.action==="complete"){
  write=db.prepare("UPDATE "+table+" SET revision=?,status='completed',completion_evidence=?,completed_by=?,completed_at=unixepoch(),updated_by=?,updated_at=unixepoch() WHERE event_id=? AND id=? AND revision=? AND status='pending'"+guard).bind(next,v.evidence,actor,actor,eventId,v.id,v.expectedRevision,planningRevision);
 }else{
  write=db.prepare("UPDATE "+table+" SET revision=?,status='pending',completion_evidence=NULL,completed_by=NULL,completed_at=NULL,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND id=? AND revision=? AND status='completed'"+guard).bind(next,actor,eventId,v.id,v.expectedRevision,planningRevision);
 }
 const payload=JSON.stringify({revision:next,...(["complete","reopen"].includes(v.action)?{evidence:v.evidence}:{})});
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),eventId,scope==="finance"?"finance-custom-task":"custom-task",v.id,v.action,payload,actor);
 const [result]=await db.batch([write,audit]);
 return result.meta?.changes?{ok:true,revision:next}:{ok:false,error:v.action==="create"?"TASK_EXISTS_LIMIT_OR_REVISION_CONFLICT":"REVISION_CONFLICT",status:409};
}
