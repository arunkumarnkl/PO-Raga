import {searchDetails} from './event-identity.mjs';
// Independent accountability assignment; does not grant PO/Staffing data permissions.
// Existing API permission checks continue to control actual document creation.
import {workflowFor,completeEvent} from "./event-workflow.mjs";
import {can} from "./public/permissions.mjs";
import {taskView,evidenceFor} from './portfolio-readiness.mjs';
import {plannerOwnsEvent} from "./weekly-planning.mjs";
import {loadLookupMasters} from "./po-api.mjs";
const ROLES=["Planner","Operations","Kitchen","Finance","Management"];
const STATUSES=["Not started","In progress","Ready for review","Completed","Blocked","Not required"];
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
const error=(msg,status=422)=>response({ok:false,error:msg},status);
const key=x=>typeof x==="string"&&/^[a-z0-9][a-z0-9-]{0,63}$/i.test(x);
const taskKey=x=>typeof x==="string"&&/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(x);
const integer=x=>Number.isSafeInteger(x)&&x>=0&&x<=1000000;
const short=(x,max)=>typeof x==="string"&&x.length<=max&&!/[\x00-\x08\x0e-\x1f]/.test(x);
async function me(db,s){
 if(s.generalManager||s.role==="Admin")return "Admin";
 if(s.policyRole==="Kitchen")return "Kitchen";
 if(s.policyRole==="Finance"||s.finance)return "Finance";
 if(s.policyRole==="GM")return "Management";
 if(s.policyRole==="Planner"||s.role==="Standard user")return "Planner";
 if(s.role==="Bartenders"){
  const ops=await db.prepare("SELECT 1 FROM ops_portfolio_members WHERE user_id=?").bind(s.id).first();
  if(ops)return "Operations";
 }
 return "";
}
// Each setting revision is itself an immutable audit entry, scoped to the department.
const latestLead="SELECT id,payload FROM ops_operations_audit WHERE event_id='' AND record_type='portfolio-lead' AND record_id='Operations' ORDER BY rowid DESC LIMIT 1";
const eligibleLead=u=>u&&["Operations","Admin"].includes(u.portfolioRole);
async function directory(db){
 const accounts=(await db.prepare("SELECT u.id,u.username,a.planner_contact_id,l.contact_id AS teamContact,u.role,CASE WHEN u.role='Admin' THEN 'Admin' WHEN COALESCE(a.finance,0)=1 THEN 'Finance' WHEN k.user_id IS NOT NULL THEN 'Kitchen' WHEN o.user_id IS NOT NULL THEN 'Operations' WHEN p.role='GM' THEN 'Management' WHEN u.role='Standard user' THEN 'Planner' ELSE '' END AS portfolioRole FROM auth_users u LEFT JOIN team_login_links l ON l.account=u.id LEFT JOIN auth_staff_access a ON a.user_id=u.id LEFT JOIN ops_team_access k ON k.user_id=u.id LEFT JOIN ops_portfolio_members o ON o.user_id=u.id LEFT JOIN weekly_planning_members p ON p.user_id=u.id WHERE NOT EXISTS(SELECT 1 FROM auth_user_deletions d WHERE d.user_id=u.id) ORDER BY u.username").all()).results||[];
 const saved=await db.prepare(latestLead).first();
 if(saved)accounts.lead={id:JSON.parse(saved.payload).userId,revision:saved.id};
 return accounts
}
// Only explicit staff links are eligible. Missing and ambiguous mappings remain shared.
export function automaticOwner(accounts,event,role){
 if(role==="Operations"&&accounts.lead){
  return accounts.find(u=>u.id===accounts.lead.id&&eligibleLead(u))?.id||null
 }
 if(role==="Planner"&&!event.plannerId)return null;
 const candidates=accounts.filter(u=>{
  if(role!=="Planner")return u.portfolioRole===role;
  if(u.portfolioRole==="Planner")return plannerOwnsEvent(u,event);
  if(u.portfolioRole!=="Admin")return false;
  const contact=u.teamContact||u.planner_contact_id;
  if(!contact||u.teamContact&&u.planner_contact_id&&u.teamContact!==u.planner_contact_id)return false;
  return String(contact).replace(/\.0+$/,"")===String(event.plannerId).replace(/\.0+$/,"");
 });
 return candidates.length===1?candidates[0].id:null
}
function effective(rule,raw,accounts,event,role,id,proof){
 const auto=automaticOwner(accounts,event,rule.ownerRole);
 const manual=raw?.assignedUserId;
 const assignedUserId=manual||(["Completed","Not required"].includes(raw?.status)?null:auto);
 const t=taskView(rule,{status:"Not started",revision:0,note:"",...raw,assignedUserId},role,id,proof);
 return {...t,automatic:!!assignedUserId&&!manual,...(role==="Admin"?{defaultOwner:auto}:{})}
}
async function planning(db){
 const row=await db.prepare("SELECT payload FROM weekly_planning_state WHERE singleton=1").first();
 return row?JSON.parse(row.payload):{events:[],venues:[]};
}
const eventList=d=>Array.isArray(d.events)?d.events:[];
// Edit eligibility only. Personal assignments and reviews are computed separately.
export function isMyPortfolioTask(role,userId,rule,record={}){
 return role==="Admin"||rule.reviewerRole===role||rule.ownerRole===role&&(!record.assignedUserId||record.assignedUserId===userId);
}
async function visible(db,s,role,data,e){
 if(!e)return false;
 if(["Admin","Management","Finance"].includes(role))return true;
 if(role==="Planner")return plannerOwnsEvent(s,e);
 if(["Kitchen","Operations"].includes(role)){
  const row=await db.prepare("SELECT status FROM ops_event_sheet WHERE event_id=?").bind(e.id).first();
  return row?.status==="Final";
 }
 return false;
}
async function portfolioVenueNames(db,data){
 // The saved weekly state contains events and temporary venues, not the registered master.
 // Use the same revisioned master/overlay projection as Planning and Drinks PO.
 const {venues}=await loadLookupMasters(db),names=new Map();
 for(const v of [...venues,...(data.temporaryVenues||[]),...(data.venues||[])]){
  if(v.id==null)continue;
  const id=String(v.id),name=String(data.venueProfiles?.[id]?.name||v.name||"").trim();
  if(id&&name&&!names.has(id))names.set(id,name);
 }
 return names;
}
const eventInfo=(e,names)=>({
 id:e.id,no:e.no||e.id,date:e.date||"",planId:e.planId||"",
 venue:names.get(String(e.venueId))||(e.venueName&&String(e.venueName)!==String(e.venueId)?e.venueName:e.venueId?"Venue unavailable":"Venue not set"),
 planner:e.plannerId||"",hireType:e.hireType||""
});
async function audit(db,eventId,type,id,action,user,payload){
 await db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) VALUES(?,?,?,?,?,?,?)")
 .bind(crypto.randomUUID(),eventId||"",type,id,action,JSON.stringify(payload),user).run();
}
async function allRules(db){
 return (await db.prepare("SELECT task_key AS taskKey,label,category,owner_role AS ownerRole,reviewer_role AS reviewerRole,due_label AS dueLabel,requirement,enabled,revision FROM ops_portfolio_rules ORDER BY category,label").all()).results||[];
}
async function taskRows(db,id){
 return (await db.prepare("SELECT task_key AS taskKey,status,assigned_user_id AS assignedUserId,note,revision,completed_at AS completedAt,reviewed_at AS reviewedAt,updated_by AS updatedBy,updated_at AS updatedAt FROM ops_portfolio_event_tasks WHERE event_id=?").bind(id).all()).results||[];
}
async function actor(db,id){
 const u=await db.prepare("SELECT id,username,role FROM auth_users WHERE id=?").bind(id).first();
 if(!u)return "";
 const status=await db.prepare("SELECT finance FROM auth_staff_access WHERE user_id=?").bind(id).first();
 if(u.role==="Admin")return "Admin";
 if(status?.finance)return "Finance";
 if(u.role==="Standard user"){
  const member=await db.prepare("SELECT role FROM weekly_planning_members WHERE user_id=?").bind(id).first();
  return member?.role==="GM"?"Management":"Planner";
 }
 if(u.role==="Bartenders"){
  const ops=await db.prepare("SELECT 1 FROM ops_portfolio_members WHERE user_id=?").bind(id).first();
  if(ops)return "Operations";
  const kitchen=await db.prepare("SELECT 1 FROM ops_team_access WHERE user_id=? AND team_role='Kitchen'").bind(id).first();
  if(kitchen)return "Kitchen";
 }
 return "";
}
export async function portfolioRoute(request,env,session,csrfOkay){
 const db=env.DB,p=new URL(request.url).pathname,method=request.method,admin=session.role==="Admin"||session.generalManager&&(method==="GET"||p==="/api/portfolio/task");
 if(method!=="GET"&&!csrfOkay(request,session))return error("CSRF_CHECK_FAILED",403);
 let role;try{role=await me(db,session);}catch(e){return error("PORTFOLIO_SETUP_REQUIRED",503);}
 if(!role)return error("PORTFOLIO_ROLE_NOT_ASSIGNED",403);
 if(p==="/api/portfolio/config"&&method==="GET"){
  if(!admin)return error("ADMIN_REQUIRED",403);
  const roster=await directory(db);
  const accounts=roster.map(({planner_contact_id,teamContact,...user})=>user);
  const lead=roster.lead||{id:null,revision:""};
  const members=(await db.prepare("SELECT user_id AS userId,role FROM ops_portfolio_members").all()).results||[];
  return response({ok:true,rules:await allRules(db),members,accounts,lead});
 }
 if(p==="/api/portfolio/operations-lead"&&method==="POST"){
  if(!admin)return error("ADMIN_REQUIRED",403);
  let x;try{x=await request.json()}catch{return error("INVALID_JSON")}
  if(!short(x?.expectedRevision,64)||x.userId!==null&&!key(x.userId))return error("INVALID_LEAD");
  const accounts=await directory(db);
  if(x.userId&&!eligibleLead(accounts.find(u=>u.id===x.userId)))return error("INELIGIBLE_OPERATIONS_LEAD",409);
  const revision=crypto.randomUUID();
  const result=await db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,'','portfolio-lead','Operations','set',?,? WHERE COALESCE((SELECT id FROM ("+latestLead+")),'')=?")
   .bind(revision,JSON.stringify({userId:x.userId}),session.id,x.expectedRevision).run();
  if(!result.meta?.changes)return error("REVISION_CONFLICT",409);
  return response({ok:true,lead:{id:x.userId,revision}});
 }
 if(p==="/api/portfolio/config"&&method==="POST"){
  if(!admin)return error("ADMIN_REQUIRED",403);
  let x;try{x=await request.json();}catch{return error("INVALID_JSON");}
  if(!taskKey(x?.taskKey)||!ROLES.includes(x.ownerRole)||!["",...ROLES].includes(x.reviewerRole)||
     !short(x.dueLabel,80)||!x.dueLabel.trim()||!["Required","When required","Full Hire"].includes(x.requirement)||
     typeof x.enabled!=="boolean"||!integer(x.expectedRevision))return error("INVALID_PORTFOLIO_RULE");
  const res=await db.prepare("UPDATE ops_portfolio_rules SET owner_role=?,reviewer_role=?,due_label=?,requirement=?,enabled=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE task_key=? AND revision=?")
   .bind(x.ownerRole,x.reviewerRole,x.dueLabel,x.requirement,Number(x.enabled),session.id,x.taskKey,x.expectedRevision).run();
  if(!res.meta?.changes)return error("REVISION_CONFLICT",409);
  await audit(db,"","portfolio-rule",x.taskKey,"updated",session.id,{ownerRole:x.ownerRole,reviewerRole:x.reviewerRole,requirement:x.requirement});
  return response({ok:true,revision:x.expectedRevision+1});
 }
 if(p==="/api/portfolio/members"&&method==="POST"){
  if(!admin)return error("ADMIN_REQUIRED",403);
  let x;try{x=await request.json();}catch{return error("INVALID_JSON");}
  if(!key(x?.userId)||typeof x.enabled!=="boolean")return error("INVALID_MEMBER");
  const u=await db.prepare("SELECT u.id,u.role,COALESCE(a.finance,0) AS finance FROM auth_users u LEFT JOIN auth_staff_access a ON a.user_id=u.id WHERE u.id=? AND NOT EXISTS(SELECT 1 FROM auth_user_deletions d WHERE d.user_id=u.id)").bind(x.userId).first();
  if(!u||u.role!=="Bartenders"||u.finance)return error("ACCOUNT_NOT_ELIGIBLE_FOR_OPERATIONS",403);
  const kitchen=await db.prepare("SELECT 1 FROM ops_team_access WHERE user_id=?").bind(x.userId).first();
  if(kitchen)return error("KITCHEN_ACCOUNT_CANNOT_BECOME_OPERATIONS",409);
  if(x.enabled)await db.prepare("INSERT INTO ops_portfolio_members(user_id,role,assigned_by) VALUES(?,'Operations',?) ON CONFLICT(user_id) DO UPDATE SET assigned_by=excluded.assigned_by,assigned_at=unixepoch()").bind(x.userId,session.id).run();
  else await db.prepare("DELETE FROM ops_portfolio_members WHERE user_id=?").bind(x.userId).run();
  await audit(db,"","portfolio-member",x.userId,"assigned",session.id,{operations:x.enabled});
  return response({ok:true});
 }
 if(p==="/api/portfolio/events"&&method==="GET"){
  const data=await planning(db),out=[],venueNames=await portfolioVenueNames(db,data);
  const rows=eventList(data).sort((a,b)=>String(a.date||"").localeCompare(String(b.date||"")));
  const active=(await allRules(db)).filter(r=>r.enabled&&(role==="Admin"||role==="Management"||r.ownerRole===role||r.reviewerRole===role));
  const taskStatuses=(await db.prepare("SELECT event_id,task_key,status,assigned_user_id AS assignedUserId FROM ops_portfolio_event_tasks").all()).results||[];
  const byEvent=new Map();
  for(const row of taskStatuses){if(!byEvent.has(row.event_id))byEvent.set(row.event_id,[]);byEvent.get(row.event_id).push(row);}
  const finalEvents=["Operations","Kitchen"].includes(role)?
   new Set(((await db.prepare("SELECT event_id FROM ops_event_sheet WHERE status='Final'").all()).results||[]).map(x=>x.event_id)):null;
  const allowed=[];
  for(const e of rows){
   const canSee=finalEvents?finalEvents.has(e.id):await visible(db,session,role,data,e);
   if(canSee)allowed.push(e);
  }
  const work=new URL(request.url).searchParams.has("work");
  const accounts=active.length?await directory(db):[];
  const {map:proofs,issues}=work?await evidenceFor(db,data,allowed,role):{map:new Map(),issues:[]};
  const weeks=new Map((data.plans||[]).map(p=>[p.id,p.start]));
  const details=await searchDetails(db,allowed,Array.from(venueNames,([id,name])=>({id,name})));
  for(const e of allowed){
   const assignments=byEvent.get(e.id)||[];
   const map=new Map(assignments.map(x=>[x.task_key,x]));
   const proof=proofs.get(e.id);
   const items=active.map(r=>effective(r,map.get(r.taskKey),accounts,e,role,session.id,proof?.verified||new Map()));
   const mine=items.filter(t=>t.isMine);
   const done=mine.filter(t=>["Completed","Not required"].includes(t.record.status)).length;
   const actions=items.filter(t=>!["Completed","Not required"].includes(t.record.status)&&
    (t.lane!=="other"||admin||role===t.reviewerRole&&t.record.status==="Ready for review"||role==="Management"&&t.record.status==="Blocked"||role===t.reviewerRole&&t.record.status==="Blocked"))
    .map(t=>({key:t.taskKey,label:t.label,owner:t.ownerRole,lane:t.lane,approval:t.record.status==="Ready for review"&&(t.reviewerRole===role||!t.reviewerRole&&admin),status:t.record.status,due:t.dueLabel,unassigned:!t.record.assignedUserId}));
   out.push({...details.get(e.id),...eventInfo(e,venueNames),pending:mine.length-done,total:mine.length,done,records:assignments.length,...(work?{actions,...(["Admin","Management"].includes(role)?{needsPlanner:!automaticOwner(accounts,e,"Planner")} :{}),weekStart:weeks.get(e.planId),booking:proof?.booking,dispatch:proof?.dispatch}:{})});
  }
  let approvals=[];
  if(work&&role==="Management"&&session.policyRole==="GM")try{
   approvals=(await db.prepare(`SELECT id,json_extract(data,'$.title') title,json_extract(data,'$.date') date,stage
    FROM sales_cases WHERE (stage='Signed' AND json_extract(data,'$.approval.at') IS NULL)
    OR (stage IN ('Signed','Confirmed') AND EXISTS (SELECT 1 FROM json_each(data,'$.requests') q
       WHERE json_type(q.value,'$.change')='object' AND json_extract(q.value,'$.quote.status')='reviewed'))
    ORDER BY date`).all()).results||[];
  }catch{issues.push("Proposal approvals")}
  return response({ok:true,role,events:out,issues,approvals});
 }
 const found=p.match(/^\/api\/portfolio\/event\/([a-z0-9-]{1,64})(\/complete)?$/i);
 if(found&&(found[2]?method==="POST":method==="GET")){
  if(found[2]&&!admin&&session.policyRole!=="GM")return error("MANAGEMENT_REQUIRED",403);
  const data=await planning(db),e=eventList(data).find(e=>e.id===found[1]);
  if(!(await visible(db,session,role,data,e)))return error("EVENT_NOT_FOUND",404);
  const rules=(await allRules(db)).filter(x=>x.enabled&&
   (role==="Admin"||x.ownerRole===role||x.reviewerRole===role||
    role==="Planner"||role==="Management"||role==="Finance"));
  const tasks=await taskRows(db,e.id),map=new Map(tasks.map(x=>[x.taskKey,x]));
  const accounts=rules.length?await directory(db):[];
  const evidence=rules.length?await evidenceFor(db,data,[e],role):null,proof=evidence?.map.get(e.id);
  const items=rules.map(x=>{const t=effective(x,map.get(x.taskKey),accounts,e,role,session.id,proof.verified);
     const routing=t.record.assignedUserId?"":x.ownerRole==="Planner"?e.plannerId?"No unique eligible planner login":"Planner not set in Event Planning":x.ownerRole==="Operations"?"No eligible Operations lead":"Department queue";
     return {...t,routing,canEdit:!t.evidence&&isMyPortfolioTask(role,session.id,x,t.record)}});
  const linked=automaticOwner(accounts,e,"Planner");
  const workflow=["Admin","Management","Planner","Finance"].includes(role)?await workflowFor(db,session,e,items,proof,linked):null;
  if(found[2]){
   let input;try{input=await request.json()}catch{return error("INVALID_JSON")}
   if(!workflow?.guard||input?.completionKey!==workflow.completionKey||!await completeEvent(db,session,e.id,workflow.guard))return error("REFRESH_EVENT_CHECKS",409);
   return response({ok:true,completed:true})
  }
  if(workflow){
   const {contacts}=await loadLookupMasters(db);
   workflow.plannerName=contacts.find(c=>String(c.id)===String(e.plannerId))?.name||"";
   if(["Admin","Management"].includes(role)&&can(session,"planning","edit")&&can(session,"batchAssign","edit")&&!e.plannerId){
    workflow.planners=contacts.filter(c=>automaticOwner(accounts,{plannerId:String(c.id)},"Planner")).map(c=>({id:String(c.id),name:c.name}));
   }
  }
  return response({ok:true,event:eventInfo(e,await portfolioVenueNames(db,data)),role,issues:evidence?.issues||[],
    booking:proof?.booking,dispatch:proof?.dispatch,tasks:items,workflow});
 }
 if(p==="/api/portfolio/task"&&method==="POST"){
  let x;try{x=await request.json();}catch{return error("INVALID_JSON");}
  if(!key(x?.eventId)||!taskKey(x.taskKey)||!STATUSES.includes(x.status)||!integer(x.expectedRevision)||
   !short(x.note||"",1000)||(["Blocked","Not required"].includes(x.status)&&!x.note?.trim()))return error("INVALID_TASK_UPDATE");
  const data=await planning(db),e=eventList(data).find(e=>e.id===x.eventId);
  if(!(await visible(db,session,role,data,e)))return error("EVENT_NOT_FOUND",404);
  const rule=await db.prepare("SELECT owner_role,reviewer_role,enabled FROM ops_portfolio_rules WHERE task_key=?").bind(x.taskKey).first();
  if(!rule?.enabled)return error("TASK_DISABLED",404);
  const old=await db.prepare("SELECT * FROM ops_portfolio_event_tasks WHERE event_id=? AND task_key=?").bind(x.eventId,x.taskKey).first();
  if((old?.revision||0)!==x.expectedRevision)return error("REVISION_CONFLICT",409);
  const owns=admin||role===rule.owner_role,reviewer=admin||(rule.reviewer_role===role&&role!=="");
  if(!owns&&!reviewer)return error("TASK_NOT_ASSIGNED_TO_ROLE",403);
  if(x.status==="Completed"&&!reviewer)return error("REVIEWER_CONFIRMATION_REQUIRED",403);
  if(!admin&&old?.status==="Completed"&&!reviewer)return error("REVIEWED_TASK_LOCKED",409);
  if(!admin&&x.status==="Completed"&&old?.status!=="Ready for review")return error("SUBMIT_FOR_REVIEW_FIRST",409);
  if(x.status==="Completed"&&old?.status==="Completed"&&x.assignedUserId!==undefined&&x.assignedUserId!==old.assigned_user_id)return error("REOPEN_BEFORE_REASSIGN",409);
  if(!admin&&old?.assigned_user_id&&old.assigned_user_id!==session.id&&owns&&!reviewer)return error("TASK_ASSIGNED_TO_ANOTHER_USER",403);
  if(x.assignedUserId!==undefined&&!admin)return error("ADMIN_ASSIGNMENT_REQUIRED",403);
  if(!admin&&owns&&!old?.assigned_user_id){
   const target=automaticOwner(await directory(db),e,rule.owner_role);
   if(target&&target!==session.id&&!(reviewer&&old?.status==="Ready for review"))return error("TASK_ASSIGNED_TO_ANOTHER_USER",403);
  }
  const assigned=x.assignedUserId===undefined?old?.assigned_user_id||null:x.assignedUserId;
  if(assigned!==null){
   if(!key(assigned))return error("UNKNOWN_ASSIGNEE");
   const assignedRole=await actor(db,assigned);
   if(assignedRole!==rule.owner_role)return error("ASSIGNEE_ROLE_MISMATCH",409);
  }
  const routed=assigned||automaticOwner(await directory(db),e,rule.owner_role);
  const changedAt=Math.floor(Date.now()/1000),rev=x.expectedRevision+1;
  const completed=x.status==="Completed"?session.id:null;
  if(!old){
   if(x.expectedRevision!==0)return error("REVISION_CONFLICT",409);
   const result=await db.prepare("INSERT OR IGNORE INTO ops_portfolio_event_tasks(event_id,task_key,status,assigned_user_id,note,revision,completed_by,completed_at,reviewed_by,reviewed_at,updated_by) VALUES(?,?,?,?,?,1,?,?,?,?,?)")
    .bind(x.eventId,x.taskKey,x.status,assigned,x.note||"",completed,completed?changedAt:null,completed,completed?changedAt:null,session.id).run();
   if(!result.meta?.changes)return error("REVISION_CONFLICT",409);
  }else{
   const result=await db.prepare("UPDATE ops_portfolio_event_tasks SET status=?,assigned_user_id=?,note=?,revision=revision+1,completed_by=?,completed_at=?,reviewed_by=?,reviewed_at=?,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND task_key=? AND revision=?")
    .bind(x.status,assigned,x.note||"",completed,completed?changedAt:null,completed,completed?changedAt:null,session.id,x.eventId,x.taskKey,x.expectedRevision).run();
   if(!result.meta?.changes)return error("REVISION_CONFLICT",409);
  }
  await audit(db,x.eventId,"portfolio-task",x.taskKey,"status",session.id,{status:x.status,assignee:routed,automatic:!assigned&&!!routed,revision:rev});
  return response({ok:true,revision:rev});
 }
 return error("NOT_FOUND",404);
}
