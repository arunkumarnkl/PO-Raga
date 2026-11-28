// Calendar dates, not elapsed hours. Unconfigured rules never make tasks overdue.
export const TASK_DEADLINE_KEYS=Object.freeze(["event-sheet","information","sessions","itinerary","setup","food","drinks","staffing","suppliers","instructions","approval","extra-review","extra-invoice","drinks-po","cclg-po","linen-po","furniture-po","ice-po","unit-list","supplier-send","supplier-confirmation"]);
const financeKeys=new Set(["extra-review","extra-invoice"]);
export const DEFAULT_TASK_DEADLINES=Object.freeze(Object.fromEntries(TASK_DEADLINE_KEYS.map(k=>[k,k==="staffing"?Object.freeze({basis:"week-friday",days:0}):k==="drinks-po"?Object.freeze({basis:"week-monday",days:0}):k==="unit-list"?Object.freeze({basis:"week-tuesday",days:0}):null])));
const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
export function cleanTaskDeadlineRules(raw){
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).some(k=>!TASK_DEADLINE_KEYS.includes(k)))return null;
 const out={};
 for(const key of TASK_DEADLINE_KEYS){
  const value=Object.hasOwn(raw,key)?raw[key]:DEFAULT_TASK_DEADLINES[key];
  if(value===null){out[key]=null;continue;}
  if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).length!==2||!Number.isSafeInteger(value.days)||value.days<0||value.days>365)return null;
  const specific={"staffing":"week-friday","drinks-po":"week-monday","unit-list":"week-tuesday"}[key];
  if(financeKeys.has(key)?value.basis!=="submission":value.basis!=="event"&&!(specific&&value.basis===specific&&value.days===0))return null;
  out[key]={basis:value.basis,days:value.days};
 }
 return out;
}
const offset=(d,n)=>new Date(Date.parse(d+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
export function taskDeadline(task,rules,today,{submissionDate=null,operationalWeekStart=null}={}){
 const key=task.key.split(":")[0],rule=rules?.[key];
 let dueDate=null;
 if(rule?.basis==="event"&&date(task.eventDate))dueDate=offset(task.eventDate,-rule.days);
 if(rule?.basis==="submission"&&date(submissionDate))dueDate=offset(submissionDate,rule.days);
 // Never guess an operational-week boundary; use the actual saved event plan start.
 if(rule?.basis==="week-friday"&&date(operationalWeekStart)){
  const dow=new Date(operationalWeekStart+"T00:00:00Z").getUTCDay();
  dueDate=offset(operationalWeekStart,-((dow+2)%7||7));
 }
 if(["week-monday","week-tuesday"].includes(rule?.basis)&&date(operationalWeekStart)){
  const dow=new Date(operationalWeekStart+"T00:00:00Z").getUTCDay();
  dueDate=offset(operationalWeekStart,-((dow+6)%7)+(rule.basis==="week-tuesday"?1:0));
 }
 return {...task,dueDate,overdue:!!dueDate&&date(today)&&dueDate<today,dueToday:!!dueDate&&dueDate===today};
}
export async function readTaskDeadlines(db){
 const row=await db.prepare("SELECT revision,rules FROM ops_task_deadline_settings WHERE singleton=1").first();
 if(!row)return {revision:0,rules:DEFAULT_TASK_DEADLINES};
 const rules=cleanTaskDeadlineRules(JSON.parse(row.rules));if(!rules)throw Error("INVALID_STORED_TASK_DEADLINES");
 return {revision:row.revision,rules};
}
export async function writeTaskDeadlines(db,input,actor){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).length!==2||!Number.isSafeInteger(input.revision)||input.revision<0||input.revision>=2147483647)return {ok:false,error:"INVALID_TASK_DEADLINES",status:422};
 const rules=cleanTaskDeadlineRules(input.rules);if(!rules||Object.keys(input.rules).length!==TASK_DEADLINE_KEYS.length)return {ok:false,error:"INVALID_TASK_DEADLINES",status:422};
 const revision=input.revision+1;
 const write=db.prepare("INSERT INTO ops_task_deadline_settings(singleton,revision,rules,updated_by) SELECT 1,?,?,? WHERE ?=0 OR EXISTS(SELECT 1 FROM ops_task_deadline_settings WHERE singleton=1 AND revision=?) ON CONFLICT(singleton) DO UPDATE SET revision=excluded.revision,rules=excluded.rules,updated_by=excluded.updated_by,updated_at=unixepoch() WHERE ops_task_deadline_settings.revision=?").bind(revision,JSON.stringify(rules),actor,input.revision,input.revision,input.revision);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),"","task-deadline-settings","global","updated",JSON.stringify({revision}),actor);
 const [result]=await db.batch([write,audit]);
 return result.meta?.changes?{ok:true,revision,rules}:{ok:false,error:"REVISION_CONFLICT",status:409};
}
