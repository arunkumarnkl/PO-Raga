const types=["Call","Email","Meeting","Venue visit","Tasting follow-up","Proposal follow-up","Other"];
const dateTime=v=>typeof v==="string"&&/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d$/.test(v)&&
 Number.isFinite(Date.parse(v+"Z"))&&new Date(v+"Z").toISOString().slice(0,16)===v;
const text=(v,n,min=0)=>typeof v==="string"&&v.length<=n&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v)&&v.trim().length>=min;
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v);
export const FOLLOWUP_TYPES=types;
export function cleanFollowup(x){
 if(!x||!uuid(x.id)||!Number.isSafeInteger(x.revision)||x.revision<0||x.revision>=2147483647)return null;
 if(x.action==="delete")return x.revision>0?{id:x.id,revision:x.revision,action:x.action}:null;
 if(!["save","complete","reopen"].includes(x.action)||x.action!=="save"&&x.revision===0)return null;
 if(x.action!=="save")return {id:x.id,revision:x.revision,action:x.action};
 if(!text(x.title,160,1)||!types.includes(x.type)||!["Sales","Planner"].includes(x.ownerRole)||
    !dateTime(x.start)||!dateTime(x.end)||x.end<=x.start||x.reminder!==null&&(!dateTime(x.reminder)||x.reminder>x.start)||!text(x.notes,1000))return null;
 return {id:x.id,revision:x.revision,action:x.action,title:x.title.trim(),type:x.type,ownerRole:x.ownerRole,start:x.start,end:x.end,reminder:x.reminder,notes:x.notes.trim()};
}
export function londonMinute(now=new Date()){
 const p=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now).map(x=>[x.type,x.value]));
 return p.year+"-"+p.month+"-"+p.day+"T"+p.hour+":"+p.minute;
}
export async function readFollowups(db,keys,now=londonMinute()){
 if(!keys.length)return [];
 const rows=(await db.prepare("SELECT id,revision,title,task_type AS type,owner_role AS ownerRole,starts_local AS start,ends_local AS end,reminder_local AS reminder,notes,status FROM raga_followup_tasks WHERE scope_key IN (SELECT value FROM json_each(?)) AND status<>'Deleted' ORDER BY starts_local,id").bind(JSON.stringify(keys)).all()).results||[];
 return rows.map(r=>({...r,reminderDue:r.status==="Open"&&!!r.reminder&&r.reminder<=now}));
}
// Keys are supplied by the authorised caller, never accepted from task input.
export async function writeFollowup(db,{keys,actor,input}){
 const x=cleanFollowup(input);if(!x||!keys.length)return {ok:false,error:"Check the task title, dates, reminder and owner.",status:422};
 const key=keys[0],scope=JSON.stringify(keys);
 let stmt;
 if(x.action==="save"&&x.revision===0){
  stmt=db.prepare("INSERT OR IGNORE INTO raga_followup_tasks(id,scope_key,revision,title,task_type,owner_role,starts_local,ends_local,reminder_local,notes,status,created_by,updated_by) SELECT ?,?,1,?,?,?,?,?,?,?,'Open',?,? WHERE (SELECT count(*) FROM raga_followup_tasks WHERE scope_key IN (SELECT value FROM json_each(?)) AND status<>'Deleted')<200")
   .bind(x.id,key,x.title,x.type,x.ownerRole,x.start,x.end,x.reminder,x.notes,actor,actor,scope);
 }else if(x.action==="save"){
  stmt=db.prepare("UPDATE raga_followup_tasks SET revision=revision+1,title=?,task_type=?,owner_role=?,starts_local=?,ends_local=?,reminder_local=?,notes=?,updated_by=?,updated_at=unixepoch() WHERE id=? AND revision=? AND status='Open' AND scope_key IN (SELECT value FROM json_each(?))")
   .bind(x.title,x.type,x.ownerRole,x.start,x.end,x.reminder,x.notes,actor,x.id,x.revision,scope);
 }else{
  const status=x.action==="delete"?"Deleted":x.action==="complete"?"Completed":"Open";
  const prior=x.action==="reopen"?"Completed":x.action==="complete"?"Open":null;
  stmt=db.prepare("UPDATE raga_followup_tasks SET revision=revision+1,status=?,updated_by=?,updated_at=unixepoch() WHERE id=? AND revision=? AND status<>'Deleted' AND (? IS NULL OR status=?) AND scope_key IN (SELECT value FROM json_each(?))")
   .bind(status,actor,x.id,x.revision,prior,prior,scope);
 }
 const result=await stmt.run();
 return result.meta?.changes?{ok:true,revision:x.revision+1}:{ok:false,error:"Task changed or limit reached. Refresh and try again.",status:409};
}
export const followupKeys=(eventId,saleId)=>eventId?["planning:"+eventId,...(saleId?["sales:"+saleId]:[])]:saleId?["sales:"+saleId]:[];
export async function plannerFollowupTasks(db,events,today){
 if(!events.length)return [];
 const rows=(await db.prepare(`SELECT t.id,t.title,t.starts_local start,t.reminder_local reminder,t.scope_key,
  coalesce(s.event_id,substr(t.scope_key,10)) eventId
  FROM raga_followup_tasks t LEFT JOIN sales_cases s ON t.scope_key='sales:'||s.id AND s.stage='Confirmed'
  WHERE t.status='Open' AND t.owner_role='Planner' AND
  (t.scope_key IN (SELECT 'planning:'||value FROM json_each(?)) OR s.event_id IN (SELECT value FROM json_each(?)))`).bind(JSON.stringify(events.map(e=>e.id)),JSON.stringify(events.map(e=>e.id))).all()).results||[];
 return rows.flatMap(r=>{
  const e=events.find(e=>e.id===r.eventId);if(!e)return [];
  const dueDate=(r.reminder||r.start).slice(0,10),key='followup:'+r.id;
  return [{id:JSON.stringify([e.id,key]),key,eventId:e.id,eventNo:e.no||e.id,eventDate:e.date,plannerId:e.plannerId||'',owner:'Planner',workspace:'event',label:r.title,status:'Pending',dueDate,overdue:dueDate<today,dueToday:dueDate===today,canEditDeadline:false}];
 });
}
export async function salesFollowupReminders(db,{actor,allAccess=false,now=londonMinute()}){
 const rows=(await db.prepare(`SELECT t.id,t.title,t.reminder_local reminder,s.id caseId FROM raga_followup_tasks t
 JOIN sales_cases s ON t.scope_key='sales:'||s.id OR t.scope_key='planning:'||s.event_id
 OR EXISTS(SELECT 1 FROM json_each(s.data,'$.planningIds') WHERE t.scope_key='planning:'||value)
 WHERE t.status='Open' AND t.owner_role='Sales' AND t.reminder_local IS NOT NULL
 AND t.reminder_local<=? AND s.stage<>'Deleted' AND (s.owner=? OR ?=1)
 ORDER BY t.reminder_local LIMIT 50`).bind(now,actor,Number(allAccess)).all()).results||[];
 return rows;
}
