// Counts are over the authorised event range, not a separate task store.
export function summariseTaskPage(tasks){
 const counts={open:0,overdue:0,dueToday:0,review:0,noDeadline:0},owners=new Map();
 for(const task of tasks){
  const finance=task.owner==="Finance";
  const key=finance?(task.assigneeUserId&&!task.assignmentNeedsReview?"finance:"+task.assigneeUserId:task.assignmentNeedsReview?"finance-review":"finance"):task.plannerId?"planner:"+task.plannerId:"unassigned";
  if(!owners.has(key))owners.set(key,{key,ownerName:finance&&task.assigneeName?task.assigneeName:"",exampleEventId:task.eventId,open:0,overdue:0,dueToday:0,review:0,noDeadline:0});
  for(const target of [counts,owners.get(key)]){
   target.open++;
   if(task.overdue)target.overdue++;
   if(task.dueToday)target.dueToday++;
   if(task.status==="Needs review")target.review++;
   if(!task.dueDate)target.noDeadline++;
  }
 }
 return {counts,owners:[...owners.values()]};
}
export function combineTaskSummaries(pages){
 if(!pages.length)return summariseTaskPage([]);
 const counts={open:0,overdue:0,dueToday:0,review:0,noDeadline:0},owners=new Map();
 for(const page of pages){
  for(const key of Object.keys(counts))counts[key]+=page.counts[key];
  for(const row of page.owners){
   if(!owners.has(row.key))owners.set(row.key,{...row,open:0,overdue:0,dueToday:0,review:0,noDeadline:0});
   for(const key of Object.keys(counts))owners.get(row.key)[key]+=row[key];
  }
 }
 return {counts,owners:[...owners.values()].sort((a,b)=>b.overdue-a.overdue||b.open-a.open||a.key.localeCompare(b.key))};
}
export function sameSummaryScope(first,next,expectedPage){
 return next.page===expectedPage&&first.view===next.view&&first.scope===next.scope&&first.range.from===next.range.from&&first.range.to===next.range.to&&first.totalEvents===next.totalEvents&&first.planningRevision===next.planningRevision&&first.deadlineRevision===next.deadlineRevision&&first.ownerDeadlineRevision===next.ownerDeadlineRevision&&first.today===next.today;
}
export function taskMatchesStatus(task,status){
 return status==="all"||status==="overdue"&&task.overdue===true||status==="today"&&task.dueToday===true||status==="review"&&task.status==="Needs review"||status==="no-deadline"&&!task.dueDate;
}

// Derive notifications from authorised open tasks, not a separate completion flag.
export function taskAlertPage(tasks,{view,role,userId,today}){
 const rows=[];
 for(const t of tasks){
  if(view==="finance"&&role==="Finance"&&t.assigneeUserId&&!t.assignmentNeedsReview&&t.assigneeUserId!==userId)continue;
  if(!t.dueDate||!(t.overdue===true||t.dueToday===true))continue;
  rows.push({id:t.id,eventId:t.eventId,eventNo:t.eventNo,workspace:view==="finance"?"finance":"event",label:t.label,dueDate:t.dueDate,severity:t.overdue?"overdue":"today"});
 }
 rows.sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||String(a.id).localeCompare(String(b.id)));
 return {today,total:rows.length,overdue:rows.filter(t=>t.severity==="overdue").length,dueToday:rows.filter(t=>t.severity==="today").length,rows:rows.slice(0,20)};
}
export function combineTaskAlerts(pages){
 const rows=pages.flatMap(p=>p.rows).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||String(a.id).localeCompare(String(b.id)));
 return {total:pages.reduce((n,p)=>n+p.total,0),overdue:pages.reduce((n,p)=>n+p.overdue,0),dueToday:pages.reduce((n,p)=>n+p.dueToday,0),rows:rows.slice(0,20)};
}
