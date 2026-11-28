import {TASK_DEADLINE_KEYS,cleanTaskDeadlineRules} from "./task-deadline-settings.mjs";
const finance=new Set(["extra-review","extra-invoice"]);
export function ownerDeadlineKeys(scope,subject){
 if(scope==="role"&&subject==="Finance")return TASK_DEADLINE_KEYS.filter(k=>finance.has(k));
 if(scope==="role"&&subject==="Planner"||scope==="planner"&&typeof subject==="string"&&subject.length>0&&subject.length<=128&&!/[\x00-\x1f\x7f]/.test(subject))return TASK_DEADLINE_KEYS.filter(k=>!finance.has(k));
 return null;
}
export function cleanOwnerDeadline(input){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).length!==4||!["scope","subject","revision","rules"].every(k=>Object.hasOwn(input,k)))return null;
 const {scope,subject,revision,rules}=input,keys=ownerDeadlineKeys(scope,subject);
 if(!keys||!Number.isSafeInteger(revision)||revision<0||revision>=2147483647||!rules||typeof rules!=="object"||Array.isArray(rules)||Object.keys(rules).some(k=>!keys.includes(k)))return null;
 const clean=cleanTaskDeadlineRules(rules);if(!clean)return null;
 return {scope,subject,revision,rules:Object.fromEntries(keys.filter(k=>Object.hasOwn(rules,k)).map(k=>[k,clean[k]]))};
}
export function effectiveOwnerDeadlines(base,roleRules,plannerRules,taskOwner){
 const keys=ownerDeadlineKeys("role",taskOwner);
 if(!keys)return {...base};
 const result={...base};
 for(const key of keys){
  if(roleRules&&Object.hasOwn(roleRules,key))result[key]=roleRules[key];
  if(taskOwner==="Planner"&&plannerRules&&Object.hasOwn(plannerRules,key))result[key]=plannerRules[key];
 }
 return result;
}
export async function readOwnerDeadline(db,scope,subject){
 if(!ownerDeadlineKeys(scope,subject))throw Error("INVALID_OWNER_DEADLINE_TARGET");
 const row=await db.prepare("SELECT revision,rules FROM ops_task_owner_deadline WHERE scope=? AND subject=?").bind(scope,subject).first();
 const result=cleanOwnerDeadline({scope,subject,revision:row?.revision||0,rules:row?JSON.parse(row.rules):{}});
 if(!result)throw Error("INVALID_STORED_OWNER_DEADLINE");return result;
}
export async function readOwnerDeadlines(db,plannerIds){
 const ids=[...new Set(plannerIds.filter(Boolean))];
 if(ids.length>40)throw Error("OWNER_DEADLINE_PAGE_LIMIT");
 const rows=(await db.prepare("SELECT scope,subject,revision,rules FROM ops_task_owner_deadline WHERE scope='role'"+(ids.length?" OR (scope='planner' AND subject IN ("+ids.map(()=>"?").join(",")+"))":"")).bind(...ids).all()).results||[];
 const map=new Map();
 for(const row of rows){const v=cleanOwnerDeadline({...row,rules:JSON.parse(row.rules)});if(!v)throw Error("INVALID_STORED_OWNER_DEADLINE");map.set(JSON.stringify([v.scope,v.subject]),v.rules);}
 return map;
}
export async function writeOwnerDeadline(db,input,actor){
 const v=cleanOwnerDeadline(input);if(!v)return {ok:false,error:"INVALID_OWNER_DEADLINE",status:422};
 const revision=v.revision+1;
 const write=db.prepare("INSERT INTO ops_task_owner_deadline(scope,subject,revision,rules,updated_by) SELECT ?,?,?,?,? WHERE ?=0 OR EXISTS(SELECT 1 FROM ops_task_owner_deadline WHERE scope=? AND subject=? AND revision=?) ON CONFLICT(scope,subject) DO UPDATE SET revision=excluded.revision,rules=excluded.rules,updated_by=excluded.updated_by,updated_at=unixepoch() WHERE ops_task_owner_deadline.revision=?").bind(v.scope,v.subject,revision,JSON.stringify(v.rules),actor,v.revision,v.scope,v.subject,v.revision,v.revision);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),"","task-owner-deadline",JSON.stringify([v.scope,v.subject]),"updated",JSON.stringify({revision,rules:v.rules}),actor);
 const [result]=await db.batch([write,audit]);return result.meta?.changes?{ok:true,revision}:{ok:false,error:"REVISION_CONFLICT",status:409};
}
