import {cleanTaskDeadlineRules,taskDeadline} from "./task-deadline-settings.mjs";
import {financeOwnerView} from "./finance-task-owner.mjs";
const keys=["extra-review","extra-invoice"];
const validId=v=>typeof v==="string"&&v.length>0&&v.length<=128&&!/[\x00-\x1f\x7f]/.test(v);
const validRevision=v=>Number.isSafeInteger(v)&&v>=0&&v<2147483647;
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
export function financeExtraPhase(row){
 return ["Draft","Sent"].includes(row.client_status)?"extra-review":row.client_status==="Accepted"&&row.billing_status==="Unbilled"?"extra-invoice":null;
}
export function financeExtraDate(timestamp){
 if(!Number.isSafeInteger(timestamp)||timestamp<=0)return null;
 const instant=new Date(timestamp*1000);if(!Number.isFinite(instant.getTime()))return null;
 return new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(instant);
}
export function cleanFinanceExtraRules(input){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).length!==3||!["userId","revision","rules"].every(k=>Object.hasOwn(input,k))||!validId(input.userId)||!validRevision(input.revision)||!input.rules||typeof input.rules!=="object"||Array.isArray(input.rules)||Object.keys(input.rules).some(k=>!keys.includes(k)))return null;
 const clean=cleanTaskDeadlineRules(input.rules);if(!clean)return null;
 return {userId:input.userId,revision:input.revision,rules:Object.fromEntries(keys.filter(k=>Object.hasOwn(input.rules,k)).map(k=>[k,clean[k]]))};
}
export async function readFinanceExtraRule(db,userId){
 if(!validId(userId))throw Error("INVALID_FINANCE_OWNER");
 const row=await db.prepare("SELECT revision,rules FROM ops_finance_extra_owner_rules WHERE user_id=?").bind(userId).first();
 const clean=cleanFinanceExtraRules({userId,revision:row?.revision||0,rules:row?JSON.parse(row.rules):{}});
 if(!clean)throw Error("INVALID_STORED_FINANCE_RULE");return clean;
}
export async function readFinanceExtraRules(db,ids){
 const rows=new Map(),unique=[...new Set(ids.filter(validId))];
 for(let i=0;i<unique.length;i+=40){
  const batch=unique.slice(i,i+40),result=(await db.prepare("SELECT user_id,revision,rules FROM ops_finance_extra_owner_rules WHERE user_id IN ("+batch.map(()=>"?").join(",")+")").bind(...batch).all()).results||[];
  for(const r of result){const clean=cleanFinanceExtraRules({userId:r.user_id,revision:r.revision,rules:JSON.parse(r.rules)});if(!clean)throw Error("INVALID_STORED_FINANCE_RULE");rows.set(r.user_id,clean.rules);}
 }
 return rows;
}
const activeFinance="EXISTS(SELECT 1 FROM auth_users u JOIN auth_staff_access a ON a.user_id=u.id WHERE u.id=? AND u.role='Bartenders' AND a.finance=1 AND NOT EXISTS(SELECT 1 FROM auth_user_deletions d WHERE d.user_id=u.id))";
export async function saveFinanceExtraRule(db,input,actor){
 const v=cleanFinanceExtraRules(input);if(!v)return {ok:false,error:"INVALID_FINANCE_EXTRA_RULE",status:422};
 const next=v.revision+1;
 const write=db.prepare("INSERT INTO ops_finance_extra_owner_rules(user_id,revision,rules,updated_by) SELECT ?,?,?,? WHERE (?=0 OR EXISTS(SELECT 1 FROM ops_finance_extra_owner_rules WHERE user_id=? AND revision=?)) AND "+activeFinance+" ON CONFLICT(user_id) DO UPDATE SET revision=excluded.revision,rules=excluded.rules,updated_by=excluded.updated_by,updated_at=unixepoch() WHERE ops_finance_extra_owner_rules.revision=?").bind(v.userId,next,JSON.stringify(v.rules),actor,v.revision,v.userId,v.revision,v.userId,v.revision);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),"","finance-extra-owner-rules",v.userId,"updated",JSON.stringify({revision:next,rules:v.rules}),actor);
 const [result]=await db.batch([write,audit]);return result.meta?.changes?{ok:true,revision:next}:{ok:false,error:"OWNER_OR_REVISION_CHANGED",status:409};
}
export async function readFinanceExtraTasks(db,ids){
 if(!ids.length)return [];
 const result=await db.prepare("SELECT e.id,e.event_id,e.revision,e.client_status,e.billing_status,t.revision AS task_revision,t.assignee_user_id,t.submitted_at,t.accepted_at FROM ops_finance_extras e LEFT JOIN ops_finance_extra_task t ON t.extra_id=e.id WHERE e.event_id IN ("+ids.map(()=>"?").join(",")+") AND (e.client_status IN ('Draft','Sent') OR (e.client_status='Accepted' AND e.billing_status='Unbilled'))").bind(...ids).all();
 return result.results||[];
}
export function financeExtraProjection(task,row,teamRules,userRules,owners,today){
 const owner=financeOwnerView(row,owners),phase=financeExtraPhase(row),rules={...teamRules,...(!owner.assignmentNeedsReview&&owner.assigneeUserId?userRules.get(owner.assigneeUserId):{})};
 const submissionDate=financeExtraDate(phase==="extra-invoice"?row.accepted_at:row.submitted_at);
 const missingDate=!!rules[phase]&&!submissionDate;
 const computed=taskDeadline(task,rules,today,{submissionDate:owner.assignmentNeedsReview?null:submissionDate});
 return {...computed,...owner,plannerId:"",status:owner.assignmentNeedsReview||missingDate?"Needs review":task.status,extraId:row.id,extraRevision:row.revision,extraTaskRevision:row.task_revision||0,deadlineSourceMissing:missingDate,canAssignExtra:true,canEditDeadline:false};
}
export function cleanFinanceExtraAssignment(input){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).length!==4||!["id","expectedRevision","extraRevision","assigneeUserId"].every(k=>Object.hasOwn(input,k))||!uuid(input.id)||!validRevision(input.expectedRevision)||!validRevision(input.extraRevision)||input.extraRevision===0||!(input.assigneeUserId===null||validId(input.assigneeUserId)))return null;
 return input;
}
export async function assignFinanceExtra(db,{eventId,input,planningRevision,actor}){
 const v=cleanFinanceExtraAssignment(input);if(!v)return {ok:false,error:"INVALID_EXTRA_ASSIGNMENT",status:422};
 const next=v.expectedRevision+1;
 const write=db.prepare("INSERT INTO ops_finance_extra_task(extra_id,revision,assignee_user_id,updated_by) SELECT ?,?,?,? WHERE (?=0 OR EXISTS(SELECT 1 FROM ops_finance_extra_task WHERE extra_id=? AND revision=?)) AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND EXISTS(SELECT 1 FROM ops_finance_extras e WHERE e.id=? AND e.event_id=? AND e.revision=? AND (e.client_status IN ('Draft','Sent') OR (e.client_status='Accepted' AND e.billing_status='Unbilled'))) AND (? IS NULL OR "+activeFinance+") ON CONFLICT(extra_id) DO UPDATE SET revision=excluded.revision,assignee_user_id=excluded.assignee_user_id,updated_by=excluded.updated_by,updated_at=unixepoch() WHERE ops_finance_extra_task.revision=?").bind(v.id,next,v.assigneeUserId,actor,v.expectedRevision,v.id,v.expectedRevision,planningRevision,v.id,eventId,v.extraRevision,v.assigneeUserId,v.assigneeUserId,v.expectedRevision);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),eventId,"finance-extra-task",v.id,"assigned",JSON.stringify({revision:next,assigneeUserId:v.assigneeUserId}),actor);
 const [result]=await db.batch([write,audit]);return result.meta?.changes?{ok:true,revision:next}:{ok:false,error:"EXTRA_OWNER_OR_REVISION_CHANGED",status:409};
}
