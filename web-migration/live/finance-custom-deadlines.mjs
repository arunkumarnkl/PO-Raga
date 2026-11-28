const day=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
const validTarget=(scope,subject)=>scope==="team"?subject==="Finance":scope==="user"&&typeof subject==="string"&&subject.length>0&&subject.length<=128&&!/[\x00-\x1f\x7f]/.test(subject);
export function cleanFinanceDeadlineRule(input){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).length!==5||!["scope","subject","revision","mode","days"].every(k=>Object.hasOwn(input,k)))return null;
 const {scope,subject,revision,mode,days}=input;
 if(!validTarget(scope,subject)||!Number.isSafeInteger(revision)||revision<0||revision>=2147483647||!["inherit","none","relative"].includes(mode)||scope==="team"&&mode==="inherit"||!(mode==="relative"?Number.isInteger(days)&&days>=0&&days<=365:days===null))return null;
 return {scope,subject,revision,mode,days};
}
export async function readFinanceDeadlineRule(db,scope,subject){
 if(!validTarget(scope,subject))throw Error("INVALID_FINANCE_DEADLINE_TARGET");
 const row=await db.prepare("SELECT revision,days,inherit FROM ops_finance_custom_deadline WHERE scope=? AND subject=?").bind(scope,subject).first();
 return {scope,subject,revision:row?.revision||0,mode:row?.inherit===1||!row&&scope==="user"?"inherit":row?.days==null?"none":"relative",days:row?.days??null};
}
export async function readFinanceDeadlineRules(db){
 const rows=(await db.prepare("SELECT scope,subject,days,inherit FROM ops_finance_custom_deadline").all()).results||[];
 return {team:rows.find(r=>r.scope==="team"&&r.subject==="Finance")?.days??null,users:new Map(rows.filter(r=>r.scope==="user"&&r.inherit===0).map(r=>[r.subject,r.days]))};
}
export async function saveFinanceDeadlineRule(db,input,actor){
 const v=cleanFinanceDeadlineRule(input);if(!v)return {ok:false,error:"INVALID_FINANCE_DEADLINE_RULE",status:422};
 const next=v.revision+1;
 const write=db.prepare("INSERT INTO ops_finance_custom_deadline(scope,subject,revision,days,inherit,updated_by) SELECT ?,?,?,?,?,? WHERE (?=0 OR EXISTS(SELECT 1 FROM ops_finance_custom_deadline WHERE scope=? AND subject=? AND revision=?)) AND (?='team' OR EXISTS(SELECT 1 FROM auth_users u JOIN auth_staff_access a ON a.user_id=u.id WHERE u.id=? AND u.role='Bartenders' AND a.finance=1 AND NOT EXISTS(SELECT 1 FROM auth_user_deletions d WHERE d.user_id=u.id))) ON CONFLICT(scope,subject) DO UPDATE SET revision=excluded.revision,days=excluded.days,inherit=excluded.inherit,updated_by=excluded.updated_by,updated_at=unixepoch() WHERE ops_finance_custom_deadline.revision=?").bind(v.scope,v.subject,next,v.days,v.mode==="inherit"?1:0,actor,v.revision,v.scope,v.subject,v.revision,v.scope,v.subject,v.revision);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),"","finance-custom-deadline",JSON.stringify([v.scope,v.subject]),"updated",JSON.stringify({revision:next,mode:v.mode,days:v.days}),actor);
 const [result]=await db.batch([write,audit]);return result.meta?.changes?{ok:true,revision:next}:{ok:false,error:"FINANCE_OWNER_OR_REVISION_CHANGED",status:409};
}
export function financeCustomDueDate(row,rules,owners){
 if(row.deadline_mode!=="inherit")return day(row.due_date)?row.due_date:null;
 const assigned=row.assignee_user_id,eligible=assigned&&owners.some(o=>o.id===assigned);
 // A stale named assignment must be reviewed, never inherit that former employee's rule.
 if(assigned&&!eligible)return null;
 const days=eligible&&rules.users.has(assigned)?rules.users.get(assigned):rules.team;
 if(!Number.isInteger(days)||days<0||days>365||!Number.isSafeInteger(row.created_at)||row.created_at<=0)return null;
 const instant=new Date(row.created_at*1000);if(!Number.isFinite(instant.getTime()))return null;
 const local=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(instant);
 return day(local)?new Date(Date.parse(local+"T00:00:00Z")+days*86400000).toISOString().slice(0,10):null;
}
export function financeCustomDeadlineProjection(task,row,rules,owners,today){
 const dueDate=financeCustomDueDate(row,rules,owners);
 return {...task,dueDate,overdue:!!dueDate&&day(today)&&dueDate<today,dueToday:!!dueDate&&dueDate===today,deadlineMode:row.deadline_mode||"fixed"};
}
export async function setFinanceDeadlineMode(db,{eventId,input,planningRevision,actor}){
 if(!input||Object.keys(input).length!==4||input.action!=="deadline-mode"||typeof input.id!=="string"||! /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(input.id)||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<1||input.expectedRevision>=2147483647||!["fixed","inherit"].includes(input.mode))return {ok:false,error:"INVALID_DEADLINE_MODE",status:422};
 const next=input.expectedRevision+1;
 const write=db.prepare("UPDATE ops_finance_custom_task SET deadline_mode=?,revision=?,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND id=? AND revision=? AND status='pending' AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)").bind(input.mode,next,actor,eventId,input.id,input.expectedRevision,planningRevision);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),eventId,"finance-custom-task",input.id,"deadline-mode",JSON.stringify({revision:next,mode:input.mode}),actor);
 const [result]=await db.batch([write,audit]);return result.meta?.changes?{ok:true,revision:next}:{ok:false,error:"REVISION_CONFLICT",status:409};
}
