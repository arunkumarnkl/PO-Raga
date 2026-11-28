// Mirror the authenticated Finance account mapping; no new access rights are granted.
const eligibility="u.role='Bartenders' AND a.finance=1 AND NOT EXISTS(SELECT 1 FROM auth_user_deletions d WHERE d.user_id=u.id)";
export async function financeTaskOwners(db){
 const result=await db.prepare("SELECT u.id,u.username FROM auth_users u JOIN auth_staff_access a ON a.user_id=u.id WHERE "+eligibility+" ORDER BY u.username COLLATE NOCASE").all();
 return result.results||[];
}
export function cleanFinanceOwner(input){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).length!==4||input.action!=="assign"||typeof input.id!=="string"||! /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(input.id)||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<1||input.expectedRevision>=2147483647)return null;
 if(input.assigneeUserId!==null&&(typeof input.assigneeUserId!=="string"||!input.assigneeUserId.length||input.assigneeUserId.length>128||/[\x00-\x1f\x7f]/.test(input.assigneeUserId)))return null;
 return {id:input.id,expectedRevision:input.expectedRevision,assigneeUserId:input.assigneeUserId};
}
export function financeOwnerView(row,owners){
 const assigned=row.assignee_user_id||null,owner=owners.find(u=>u.id===assigned);
 return {assigneeUserId:assigned,assigneeName:owner?.username||"",assignmentNeedsReview:!!assigned&&!owner};
}
export async function assignFinanceTask(db,{eventId,input,planningRevision,actor}){
 const v=cleanFinanceOwner(input);if(!v)return {ok:false,error:"INVALID_FINANCE_TASK_OWNER",status:422};
 const next=v.expectedRevision+1;
 const write=db.prepare("UPDATE ops_finance_custom_task SET assignee_user_id=?,revision=?,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND id=? AND revision=? AND status='pending' AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND (? IS NULL OR EXISTS(SELECT 1 FROM auth_users u JOIN auth_staff_access a ON a.user_id=u.id WHERE u.id=? AND "+eligibility+"))").bind(v.assigneeUserId,next,actor,eventId,v.id,v.expectedRevision,planningRevision,v.assigneeUserId,v.assigneeUserId);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),eventId,"finance-custom-task",v.id,"assigned",JSON.stringify({revision:next,assigneeUserId:v.assigneeUserId}),actor);
 const [result]=await db.batch([write,audit]);
 return result.meta?.changes?{ok:true,revision:next}:{ok:false,error:"OWNER_OR_REVISION_CHANGED",status:409};
}
