import {mountEventSelector} from './event-search.mjs';
import {portfolioAlert,deadlineSeverity,combineTaskAlerts,sameSummaryScope} from "./task-overview-summary.mjs";
import {errorPopup,eventAlertGroups,focusCorrectionField} from "./save-notice.mjs";
function pointTo(node){
 if(!node)return;
 if(node.tabIndex<0)node.tabIndex=-1;
 node.focus({preventScroll:true});node.scrollIntoView({block:"center",inline:"nearest"});
 node.animate?.([{outline:"4px solid #b54708"},{outline:"3px solid #d09b38"}],{duration:2800});
}
function correct(node,message,status){
 if(!focusCorrectionField(node,message,status))return;
 const link=document.createElement("button");link.type="button";link.textContent="Review field ›";
 link.onclick=()=>pointTo(node);status.append(" ",link);
 const clear=()=>{if(link.isConnected)status.replaceChildren()};
 node.addEventListener("input",clear,{once:true});node.addEventListener("change",clear,{once:true});
}
const CATEGORY_ORDER=["Event Sheet","Menu","Venue","Staffing","Orders","Warehouse","Finance"];
export function groupPortfolioTasks(tasks){
 const groups=new Map();
 for(const task of tasks){const key=String(task.category||"Other");if(!groups.has(key))groups.set(key,[]);groups.get(key).push(task);}
 const order=key=>CATEGORY_ORDER.includes(key)?CATEGORY_ORDER.indexOf(key):CATEGORY_ORDER.length;
 return [...groups.entries()].sort(([a],[b])=>order(a)-order(b)||a.localeCompare(b)).map(([category,items])=>({category,items,resolved:items.filter(t=>["Completed","Not required"].includes(t.record?.status)).length}));
}
export function mountPortfolioUI({call,$,say,can,openWork,openSelectedEventTask,eventWorkspaceTask,getProfile=()=>null}){
 const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const roles=["Planner","Operations","Kitchen","Finance","Management"], statuses=["Not started","In progress","Ready for review","Completed","Blocked","Not required"];
 let config=null,events=[],eventId="",view=null,role="",profile=null,epoch=0;
 const targetPresets=["Before handover","Before venue handover","Before event approval","Before printing","1 week before event","3 days before event","48 hours before event","Event week","Event day","Monday 09:00","Tuesday 09:00","Friday 10:00","As changes arise","Per agreement"];
 const options=(values,selected,emptyLabel="")=>(emptyLabel?`<option value="">${esc(emptyLabel)}</option>`:"")+values.map(v=>`<option value="${esc(v)}"${v===selected?" selected":""}>${esc(v==="Planner"?"Co-Ordinator":v)}</option>`).join("");
 const fail=e=>errorPopup(e,$("dashboard-portfolio-root")?.hidden?$("portfolio-admin-status"):$("portfolio-live-status"));
 const targetControl=r=>{
  const known=targetPresets.includes(r.dueLabel);
  return `<div class="portfolio-target-control"><select data-portfolio-target-select aria-label="Target preset for ${esc(r.label)}">${options(targetPresets,known?r.dueLabel:"")}<option value="__custom__"${known?"":" selected"}>Custom target…</option></select><input data-portfolio-field="dueLabel" value="${esc(r.dueLabel)}" maxlength="80" aria-label="Custom target for ${esc(r.label)}"${known?" hidden":""}></div>`;
 };
 async function adminOpen(){
  const root=$("admin-portfolio-root");if(!root)return;
  root.textContent="Loading responsibility matrix…";
  try{config=await call("/api/portfolio/config");renderAdmin();}catch(e){root.textContent=e.message;fail(e);}
 }
 function renderAdmin(){
  const root=$("admin-portfolio-root");if(!root||!config)return;
  const rows=config.rules.map(r=>`<tr data-portfolio-rule="${esc(r.taskKey)}">
    <td><strong>${esc(r.label)}</strong><small>${esc(r.category)}</small></td>
    <td><select data-portfolio-field="ownerRole">${options(roles,r.ownerRole)}</select></td>
    <td><select data-portfolio-field="reviewerRole">${options(roles,r.reviewerRole,"Admin only")}</select></td>
    <td>${targetControl(r)}</td>
    <td><select data-portfolio-field="requirement">${options(["Required","When required","Full Hire"],r.requirement)}</select></td>
    <td><input type="checkbox" data-portfolio-field="enabled"${r.enabled?" checked":""}></td>
    <td><button type="button" data-portfolio-save="${esc(r.taskKey)}">Save</button></td></tr>`).join("");
  const leads=config.accounts.filter(u=>["Operations","Admin"].includes(u.portfolioRole));
  const selected=config.lead?.id||"";
  const missing=selected&&!leads.some(u=>u.id===selected);
  const assigned=new Set(config.members.map(x=>x.userId));
  const eligible=config.accounts.filter(x=>x.role==="Bartenders"&&["","Operations"].includes(x.portfolioRole||""));
  const people=eligible.map(u=>`<label class="ops-portfolio-person"><input type="checkbox" data-portfolio-member="${esc(u.id)}"${assigned.has(u.id)?" checked":""}><span>${esc(u.username)}</span><small>Operations assignment</small></label>`).join("");
  root.innerHTML=`<div class="ops-work-header"><div><h3>Portfolio Allocation · Admin Control</h3><p>Choose the accountable Owner role, Reviewer role and target for each deliverable.</p></div></div>
    <section class="ops-work-panel"><h4>Department leads</h4>
    <div class="ops-work-tools"><label for="operations-lead">Operations lead</label><select id="operations-lead" aria-label="Operations lead"><option value="">Operations queue</option>
    ${leads.map(u=>'<option value="'+esc(u.id)+'"'+(selected===u.id?' selected':'')+'>'+esc(u.username)+' · '+(u.portfolioRole==="Admin"?"Operations Manager":"Operations")+'</option>').join("")}</select>
    <button type="button" id="save-operations-lead">Save lead</button></div>
    <p>Applies to Operations tasks across events. Manual assignments take priority. Co-Ordinator tasks follow the Co-Ordinator in Event Planning. This setting changes no permissions.</p>
    <p role="status" id="operations-lead-status">${missing?"The previous lead is unavailable. Tasks are in the Operations queue.":!config.lead?.revision?"Until you save a choice, a sole Operations team member is selected automatically.":""}</p></section>
    <div class="ops-work-grid"><table class="ops-portfolio-table"><thead><tr><th>Task</th><th>Owner</th><th>Reviewer</th><th>Target</th><th>Applies when</th><th>On</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <p id="portfolio-admin-status" class="ops-work-note" role="status"></p>
    <section class="ops-work-panel"><h4>Operations Team · Login Assignments</h4><p>Allocate Operations responsibilities to eligible existing Bar Staff-type logins. This does not grant PO/Staffing edit permissions; those remain controlled separately in Roles &amp; Permissions.</p>
    <div class="ops-portfolio-people">${people||"<p>No eligible account. Create a separate Operations login using the existing Bar Staff account type, then assign it here.</p>"}</div></section>
    <p class="ops-work-note">Completion is manually reviewed. A saved purchase order is not automatically marked completed.</p>`;
  $("save-operations-lead").onclick=async ev=>{
   const b=ev.currentTarget,field=$("operations-lead"),notice=$("operations-lead-status"),current=config;
   b.disabled=field.disabled=true;
   try{
    const result=await call("/api/portfolio/operations-lead","POST",{userId:field.value||null,expectedRevision:current.lead?.revision||""});
    current.lead=result.lead;
    notice.textContent=field.value?"Operations lead saved.":"Operations tasks will use the department queue.";
   }catch(e){notice.textContent="Unable to save. Reload settings and try again. "+e.message}
   finally{b.disabled=field.disabled=false}
  };
  root.querySelectorAll("[data-portfolio-target-select]").forEach(select=>select.addEventListener("change",()=>{
   const custom=select.closest("td").querySelector('[data-portfolio-field="dueLabel"]');
   custom.hidden=select.value!=="__custom__";
   if(!custom.hidden)custom.focus();
  }));
  root.querySelectorAll("[data-portfolio-save]").forEach(b=>b.addEventListener("click",async()=>{
   const r=config.rules.find(x=>x.taskKey===b.dataset.portfolioSave),tr=b.closest("tr"),input=k=>tr.querySelector('[data-portfolio-field="'+k+'"]');
   const selected=tr.querySelector("[data-portfolio-target-select]").value;
   const dueLabel=(selected==="__custom__"?input("dueLabel").value:selected).trim();
   const ownerRole=input("ownerRole").value,reviewerRole=input("reviewerRole").value;
   if(!dueLabel)return correct(selected==="__custom__"?input("dueLabel"):tr.querySelector("[data-portfolio-target-select]"),"Choose a target or enter a custom target before saving.",$("portfolio-admin-status"));
   const payload={taskKey:r.taskKey,ownerRole,reviewerRole,dueLabel,requirement:input("requirement").value,enabled:input("enabled").checked,expectedRevision:r.revision};
   b.disabled=true;try{
    const result=await call("/api/portfolio/config","POST",payload);
    Object.assign(r,payload,{revision:result.revision,enabled:Number(payload.enabled)});
    $("portfolio-admin-status").textContent="Saved "+r.label+" · revision "+r.revision;
   }catch(e){fail(e);}finally{b.disabled=false;}
  }));
  root.querySelectorAll("[data-portfolio-member]").forEach(c=>c.addEventListener("change",async()=>{
   const enabled=c.checked;c.disabled=true;
   try{
    await call("/api/portfolio/members","POST",{userId:c.dataset.portfolioMember,enabled});
    config.members=config.members.filter(x=>x.userId!==c.dataset.portfolioMember);
    if(enabled)config.members.push({userId:c.dataset.portfolioMember,role:"Operations"});
    await adminOpen();
   }catch(e){c.checked=!enabled;fail(e);}finally{c.disabled=false;}
  }));
 }
 let taskEvent="",mode="tasks",scope="assigned",issues=[],deadlines=[],ticket=0;
 const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/London"}).format(new Date());
 const date=x=>/^\d{4}-\d\d-\d\d$/.test(x||"")?new Date(x+"T12:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"}):"Date pending";
 const done=t=>["Completed","Not required"].includes(t.record.status);
 const names={overview:"Event Overview",tasks:"My Tasks",notifications:"Notifications"};
 function queue(data){
  $("planner-queue")?.remove();
  const missing=data?.events.filter(e=>e.needsPlanner);
  const heading=document.querySelector("#dashboard-home .ops-events .ops-panel-heading");
  if(!missing?.length||!heading)return;
  const b=document.createElement("button");
  b.id="planner-queue";b.type="button";b.textContent="Assign Co-Ordinator · "+missing.length+" across all dates";
  b.onclick=()=>openWork("overview",missing[0].id);heading.after(b)
 }
 function clear(){
  queue();
  epoch++;ticket++;taskEvent="";scope="assigned";profile=null;events=[];eventId="";view=null;role="";config=null;deadlines=[];issues=[];
  const root=$("dashboard-portfolio-root");if(root){root.replaceChildren();root.hidden=true}
  const count=$("notice-count");if(count)count.hidden=true;$("ops-priorities-toggle")?.setAttribute("aria-label","Notifications");
 }
 function updateCount(n){
  const mark=$("notice-count");if(!mark)return;
  mark.textContent=n>99?"99+":String(n);mark.hidden=!n;
  $("ops-priorities-toggle").setAttribute("aria-label","Notifications · "+n+" notifications");
 }
 async function load(next){
  const views=[];
  if(can(next,"planning")){
   if(["Admin","Planner","GM","Standard user"].includes(next.policyRole||next.role)&&can(next,"eventSheets"))views.push("planner");
   if(next.role==="Admin"||next.finance||next.policyRole==="Finance")views.push("finance");
  }
  const warnings=[];
  const [x,...lists]=await Promise.all([call("/api/portfolio/events?work=1"),...views.map(async v=>{
   const pages=[];let first;
   try{
    for(let i=0;i<5;i++){
     const result=await call("/api/ops/tasks?view="+v+"&notifications=1&upcoming=1&page="+i+(first?"&from="+encodeURIComponent(first.range.from)+"&to="+encodeURIComponent(first.range.to):""));
     if(next!==getProfile())return [];
     if(first&&!sameSummaryScope(first,result,i))throw Error();
     first??=result;pages.push(result.alerts);if(!result.hasMore)break;
     if(i===4)warnings.push(v+" deadlines (partial)");
    }
   }catch{warnings.push(v+" deadlines")}
   const combined=combineTaskAlerts(pages);
   if(combined.total>combined.rows.length)warnings.push(v+" deadlines (earliest 20 shown)");
   return combined.rows
  })]);
  const list=x.events||[],alerts=lists.flat();
  if(next.proposalAccess)for(const a of x.approvals||[])alerts.push({proposal:a.id,label:(a.stage==="Signed"?"Signed proposal":"Contract change")+" · "+a.title,severity:"Review",date:a.date});
  const clock=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",hour:"2-digit",minute:"2-digit"}).format(new Date()),day=today();
  for(const e of list){
   const a=e.actions||[];
   for(const t of a){
    const alert=portfolioAlert(e,t,day,clock);if(alert)alerts.push(alert);
   }
   const severity=deadlineSeverity(e.booking?.due,today());
   if(e.booking?.deposit===false&&severity)alerts.push({label:"Deposit outstanding",eventId:e.id,severity,workspace:"finance",dueDate:e.booking.due});
  }
  const priority=["overdue","today","Review","upcoming"];
  alerts.sort((a,b)=>priority.indexOf(a.severity)-priority.indexOf(b.severity));
  return {events:list,role:x.role,alerts,warnings:[...x.issues||[],...warnings]};
 }
 async function badge(){
  const who=getProfile(),n=++ticket;
  if(!who?.portfolioRole)return;
  try{const data=await load(who);if(n===ticket&&getProfile()===who){updateCount(eventAlertGroups(data.alerts).length);queue(data)}}
  catch{if(n===ticket)updateCount(0)}
 }
 async function open(next=getProfile(),page=mode,selected=""){
  const root=$("dashboard-portfolio-root");if(!root)return;
  if(profile!==next){clear();profile=next}
  if(page!==mode)taskEvent="";mode=page;ticket++;
  const token=++epoch,active=()=>token===epoch&&profile===getProfile();
  if(!next?.portfolioRole){root.hidden=true;root.replaceChildren();return}
  root.hidden=false;root.textContent="Checking event records…";
  try{
   const data=await load(next);if(!active())return;
   queue(data);events=data.events;role=data.role;deadlines=data.alerts;issues=data.warnings;updateCount(eventAlertGroups(deadlines).length);
   if(selected&&!events.some(e=>e.id===selected)){root.textContent="This event is unavailable for your account.";return}
   eventId=selected||events.find(e=>e.id===eventId)?.id||events.find(e=>e.date>=today())?.id||events.at(-1)?.id||"";
   if(mode==="overview"){
    if(role==="Admin"){const fresh=await call("/api/portfolio/config");if(!active())return;config=fresh}
    await openEvent();
   }else renderTasks()
  }catch(e){if(active()){root.textContent="Unable to load work · "+e.message;const retry=document.createElement("button");retry.textContent="Retry";retry.onclick=()=>open(next,page,selected);root.append(retry)}}
 }
 async function openEvent(){
  const id=eventId,token=++epoch,current=profile;
  view=null;
  if(!id)return renderTasks();
  const root=$("dashboard-portfolio-root");root.textContent="Loading event…";
  try{const result=await call("/api/portfolio/event/"+encodeURIComponent(id));if(token!==epoch||current!==getProfile()||id!==eventId)return;view=result;renderTasks()}catch(e){if(token===epoch&&current===getProfile())root.textContent=e.message}
 }
 const route={event_sheet:"event",menu_client:"menu",allergen_review:"menu",venue_miseenplace:"event",staffing:"staffing",drinks_po:"drinks-po",cclg_po:"cclg",linen_po:"linen",ice_po:"ice",furniture_po:"furniture",blue_dispatch:"dispatch",blue_kitchen_accessories:"kitchen",green_packing:"kitchen",purple_packing:"kitchen",finance_extras:"finance",finance_billing:"finance"};
 function bindAssignment(preview,event){
  const select=$("workflow-planner"),review=$("workflow-review"),token=epoch;
  const active=()=>epoch===token&&profile===getProfile()&&preview.isConnected;
  select.onchange=()=>review.replaceChildren();
  preview.onclick=async()=>{
   const plannerId=select.value;
   if(!plannerId){correct(select,"Choose a Co-Ordinator first.",review);return}
   preview.disabled=select.disabled=true;review.textContent="Checking…";
   try{
    const plan=await call("/api/planning");
    if(!active())return;
    const current=plan.state.events.find(x=>x.id===event.id);
    if(!current||current.plannerId||!plan.rights.batchFields?.includes("plannerId"))throw Error("Check the current assignment in Event Planning.");
    const payload={revision:plan.revision,eventIds:[event.id],allocations:{plannerId},overwrite:false};
    const assign=body=>call("/api/planning/batch-assign","POST",{...payload,...body});
    const checked=await assign({action:"preview"});
    if(!active())return;
    if(checked.changedFields!==1||!checked.reviewKey)throw Error(checked.rows?.[0]?.reason||"Review in Event Planning.");
    const confirm=document.createElement("button");
    confirm.className="workBtn";confirm.type="button";confirm.textContent="Confirm assignment";
    review.textContent="Event "+checked.rows[0].eventNo+" → "+checked.rows[0].after+" ";
    confirm.onclick=async()=>{
     if(!active()||select.value!==plannerId||!confirm.isConnected)return;
     preview.disabled=select.disabled=confirm.disabled=true;
     try{const saved=await assign({action:"apply",reviewKey:checked.reviewKey});if(active()){await open(profile,"overview",event.id);if(saved.mailOutcomes?.length&&$("portfolio-live-status"))$("portfolio-live-status").textContent+=" "+saved.mailOutcomes.map(x=>x.status+" · "+x.message).join(" | ")}}
     catch(err){review.textContent=err.message;preview.disabled=select.disabled=false}
    };
    review.append(confirm)
   }catch(err){review.textContent=err.message}
   finally{preview.disabled=select.disabled=false}
  }
 }
 function renderTasks(){
  const root=$("dashboard-portfolio-root");if(!root)return;
  const tasks=view?.tasks||[],links=[];
  const button=(text,action,active=false)=>'<button type="button" class="workBtn" data-jump="'+(links.push(action)-1)+'"'+(active?' aria-current="page"':'')+'>'+esc(text)+'</button>';
  const jump=(e,key)=>{
   const target=route[key]||key;
   if(!target)return openWork("overview",e.id);
   if(["drinks-po","cclg","linen","ice","furniture"].includes(target))return eventWorkspaceTask(target,e);
   return openSelectedEventTask(target,e)
  };
  const warning=[...new Set([...issues,...view?.issues||[]])];
  let html='<div class="workHead"><h2>'+names[mode]+'</h2><nav>'+Object.keys(names).map(k=>button(names[k],()=>openWork(k,k==="overview"?eventId:""),mode===k)).join("")+button("Refresh",()=>open())+'</nav></div><p id="portfolio-live-status" role="status">'+(warning.length?'Incomplete checks · '+esc(warning.join(", ")):'')+'</p>';
  const mount=()=>{
   root.innerHTML=html;
   mountEventSelector($("workflow-queue"),events);
   $("workflow-queue")?.addEventListener("change",ev=>{if(ev.target.value)openWork("overview",ev.target.value)});
   const preview=$("workflow-preview");
   if(preview)bindAssignment(preview,view.event);
   root.querySelectorAll("[data-jump]").forEach(b=>b.onclick=async()=>{try{await links[+b.dataset.jump]()}catch(e){say(e.message)}});
  };
  const taskRow=(t,e)=>{
   const level=t.severity||t.status,kind=level==="overdue"||level==="Blocked"?"urgent":level==="today"||level==="Review"?"attention":"";
   return '<div class="workRow"><span class="workState '+kind+'">'+esc(({today:"Due today",overdue:"Overdue",upcoming:"Due soon",Review:"Approval"})[level]||level)+'</span><div><strong>'+esc(t.label)+'</strong><small>'+esc([e.no,e.venue,date(e.date),t.owner,t.dueDate?"Due "+date(t.dueDate)+(t.dueTime?" "+t.dueTime:""):t.due].filter(Boolean).join(" · "))+'</small></div><div>'+(t.proposal?button("Review proposal",()=>location.assign("/api/sales?case="+encodeURIComponent(t.proposal))):(!t.allocate?button("Open",()=>jump(e,t.workspace||t.key)):"")+button(t.allocate?"Assign":"Details",async()=>{
    await openWork("overview",e.id);
    if(mode!=="overview"||e.id!==eventId)return;
    if(t.allocate&&$("workflow-planner"))return pointTo($("workflow-planner"));
    if(!t.key&&!t.allocate){
     const badge=[...root.querySelectorAll('.workTabs .workState')].find(n=>n.textContent===t.label);
     pointTo(badge||root.querySelector(".workHero"));
     return;
    }
    const panel=root.querySelector(".workAdvanced");if(!panel)return;
    panel.open=true;const tr=[...root.querySelectorAll("[data-portfolio-task]")].find(n=>n.dataset.portfolioTask===t.key);
    pointTo(tr?.querySelector("select:not(:disabled)")||tr||panel.querySelector("summary"));
   }))+'</div></div>'
  };
  if(mode!=="overview"){
   const byId=new Map(events.map(e=>[e.id,e]));
   let list=deadlines;
   if(mode==="notifications")html+="<p>Pending approvals, deadlines in the next 7 days and overdue work.</p>";
   if(mode==="tasks"){
    if(!byId.has(taskEvent))taskEvent="";
    html+='<select class="workFilter" aria-label="Filter tasks by event"><option value="">All events</option>'+events.map(v=>'<option value="'+esc(v.id)+'"'+(v.id===taskEvent?' selected':'')+'>'+esc(v.no+" · "+date(v.date)+" · "+v.venue)+'</option>').join("")+'</select>';
    const all=events.filter(e=>!taskEvent||taskEvent===e.id).flatMap(e=>(e.actions||[]).map(t=>({...t,eventId:e.id})));
    const lanes={assigned:"Assigned to me",review:"To review",team:"Team queue"};
    if(role==="Admin")lanes.other="All open";
    if(!lanes[scope])scope="assigned";
    const items=k=>all.filter(t=>k==="other"||t.lane===k);
    html+='<nav class="workTabs">'+Object.entries(lanes).map(([k,label])=>button(label+" · "+items(k).length,()=>{scope=k;renderTasks()},scope===k)).join("")+'</nav>';
    list=items(scope);
   }
   const sorted=eventAlertGroups(list).map((group,i)=>{
    const t=group[0],e=byId.get(t.eventId)||{id:t.eventId,no:t.eventNo,date:t.date};
    const rows=group.map(x=>taskRow(x,e));
    if(!e.id)return rows.join("");
    const title=[e.no||t.eventNo||"Event",e.venue,e.date&&date(e.date)].filter(Boolean).join(" · ");
    const preview=rows.slice(0,6).join("")+(rows.length>6?'<details><summary>Show '+(rows.length-6)+' more tasks</summary>'+rows.slice(6).join("")+'</details>':"");
    return '<details class="workEvent"'+(!i?' open':'')+'><summary style="padding:12px;cursor:pointer;background:#f5efdf;color:#154b45;font-weight:600">'+esc(title)+' · '+group.length+(group.length===1?' task':' tasks')+' · '+esc(t.severity||t.status||t.label)+'</summary>'+preview+'</details>';
   });
   html+='<section class="workList">'+(sorted.slice(0,6).join("")||'<p>'+(mode==="notifications"?"No pending approvals or deadlines due soon or overdue.":"No open items here. Check the other queues for shared work.")+'</p>')+(sorted.length>6?'<details><summary>Show '+(sorted.length-6)+' more</summary>'+sorted.slice(6).join("")+'</details>':'')+'</section>';
   mount();
   mountEventSelector(root.querySelector(".workFilter"),events);
  root.querySelector(".workFilter")?.addEventListener("change",ev=>{taskEvent=ev.target.value;renderTasks()});
   return
  }
  if(!view){html+='<section class="estate-empty"><small>EVENT OVERVIEW</small><h3>No accessible events.</h3><p>Department progress and approvals will appear here when an event is assigned to your account.</p>'+button("View my tasks",()=>openWork("tasks"))+'</section>';mount();return}
  const e=view.event;
  const groups=groupPortfolioTasks(tasks);
  const booking=view.booking;
  const steps=booking?[["Contract signed",booking.signed],...(booking.deposit===null?[]:[[booking.deposit?"Deposit received":"Deposit outstanding",booking.deposit]])]:[];
  if(view.dispatch)steps.push(["Current dispatch list printed",view.dispatch==="Printed"]);
  const total=tasks.length+steps.length,count=tasks.filter(done).length+steps.filter(x=>x[1]).length;
  const percent=total?Math.round(100*count/total):0;
  html+='<section class="workHero"><div><small>EVENT · '+esc(e.no)+'</small><h3>'+esc(e.venue)+'</h3><span>'+esc(date(e.date))+' · '+count+' of '+total+' checks resolved</span></div><div class="estate-score" style="--score:'+percent+'%"><strong>'+percent+'%</strong><progress max="100" value="'+percent+'"></progress></div><label>Choose event<select id="portfolio-event-select">'+events.map(v=>'<option value="'+esc(v.id)+'"'+(v.id===eventId?' selected':'')+'>'+esc(v.no+" · "+date(v.date)+" · "+v.venue)+'</option>').join("")+'</select></label></section>';
  const flow=view.workflow,missing=events.filter(x=>x.needsPlanner);
  if(missing.length)html+='<div class="workTabs"><label>Assign Co-Ordinator queue · '+missing.length+'<select id="workflow-queue"><option value="">Choose event across all dates</option>'+missing.map(x=>'<option value="'+esc(x.id)+'"'+(x.id===e.id?' selected':'')+'>'+esc([x.no,date(x.date),x.venue].join(" · "))+'</option>').join("")+'</select></label></div>';
  if(flow){
   const next=flow.next;
   const title=flow.cancelled?"Cancelled":next<0?"Complete":next===0?"Assign Co-Ordinator":"Next · "+flow.stages[next][0];
   html+='<section class="eventFlow" aria-label="Event workflow"><strong>'+esc(flow.source+" · "+title)+'</strong><ol>'+flow.stages.map(([label,ok,note],i)=>'<li class="'+(ok?'checked':i===next&&!flow.cancelled?'current':'')+'">'+(ok?'✓ ':i+1+'. ')+esc(label==='Planner'?'Co-Ordinator':label)+'<small>'+esc(i===0&&flow.plannerName?flow.plannerName+(ok?'':' · '+note):note)+'</small></li>').join("")+'</ol>';
   if(!flow.cancelled){
    html+='<div class="workTabs">';
    if(flow.planners?.length)html+='<label>Event Co-Ordinator<select id="workflow-planner"><option value="">Select a linked Co-Ordinator</option>'+flow.planners.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join("")+'</select></label><button class="workBtn" id="workflow-preview" type="button">Preview assignment</button><span role="status" id="workflow-review"></span>';
    else if(flow.planners)html+='<span>No eligible login linked. Check Co-Ordinator contacts.</span>';
    if([0,1].includes(next)&&can(profile,"planning","edit"))html+=button("Edit event",()=>eventWorkspaceTask("edit-event",e));
    if(next===2&&can(profile,"eventSheets"))html+=button("Open Event Sheet",()=>jump(e,"event"));
    if(next===3&&can(profile,"eventSheets"))html+=button("Open menu",()=>jump(e,"menu"));
    if(next===4)html+=button("Review purchase orders",()=>{
     const group=[...root.querySelectorAll(".workGroups details")].find(d=>d.querySelector("strong")?.textContent==="Orders");
     if(group){group.open=true;group.scrollIntoView({block:"center"})}
    });
    if(flow.completionKey)html+=button("Complete Event",async()=>{
     if(!window.confirm("Complete event "+e.no+" · "+e.venue+" · "+date(e.date)+"? This records your sign-off."))return;
     const token=epoch;
     await call("/api/portfolio/event/"+encodeURIComponent(e.id)+"/complete","POST",{completionKey:flow.completionKey});
     if(token===epoch&&getProfile()===profile)await open(profile,"overview",e.id)
    });
    else if(flow.ready&&next===6)html+='<span>Awaiting Admin or Director sign-off</span>';
    if(next>=5&&["Finance","Admin","Management"].includes(role))html+=button("Event Accounts",()=>jump(e,"finance"));
    html+='</div>';
   }
   html+='</section>'
  }
  if(steps.length)html+='<div class="workTabs">'+steps.map(([label,yes])=>'<span class="workState '+(yes?"good":"attention")+'">'+(yes?"✓ ":label==="Deposit outstanding"?"":"Pending · ")+esc(label)+'</span>').join("")+'</div>';
  html+='<div class="workGroups">'+groups.map(g=>{
   const blocked=g.items.some(t=>t.record.status==="Blocked"),complete=g.resolved===g.items.length;
   return '<details><summary><strong>'+esc(g.category)+'</strong><span class="workState '+(complete?"good":blocked?"urgent":"attention")+'">'+(blocked?"Blocked · ":"")+g.resolved+' / '+g.items.length+'</span></summary><progress value="'+g.resolved+'" max="'+g.items.length+'"></progress>'+g.items.map(t=>'<div class="workStep"><div>'+esc(t.label)+'<small>'+esc(t.evidence||t.routing||t.record.status)+' · '+esc(t.ownerRole==="Planner"?"Co-Ordinator":t.ownerRole)+'</small></div>'+(route[t.taskKey]?button("Open",()=>jump(e,t.taskKey)):"")+'</div>').join("")+'</details>'
  }).join("")+'</div>';
  const renderRow=t=>{
   const rec=t.record,owns=role==="Admin"||role===t.ownerRole,review=role==="Admin"||!!t.reviewerRole&&role===t.reviewerRole;
   const readOnly=t.canEdit!==true||rec.status==="Completed"&&!review;
   const allowed=statuses.filter(v=>v!=="Completed"||review||rec.status==="Completed").filter(v=>v!=="Not required"||owns||review);
   const people=role==="Admin"?(config?.accounts||[]).filter(u=>u.portfolioRole===t.ownerRole):[];
   const automaticName=(config?.accounts||[]).find(u=>u.id===t.defaultOwner)?.username;
   const assignedTo=role==="Admin"?'<select '+(readOnly?'disabled ':'')+'data-portfolio-assignee="'+esc(t.taskKey)+'"><option value="">Auto · '+esc(automaticName||(t.ownerRole==="Planner"?"Co-Ordinator":t.ownerRole)+" queue")+'</option>'+people.map(u=>'<option value="'+esc(u.id)+'"'+(!t.automatic&&u.id===rec.assignedUserId?' selected':'')+'>'+esc(u.username)+'</option>').join("")+'</select>':t.automatic?"Automatically assigned":rec.assignedUserId?"Assigned team member":esc(t.routing||"Role queue");
   return `<tr data-portfolio-task="${esc(t.taskKey)}">
    <td><strong>${esc(t.label)}</strong><small>${esc(t.evidence)}</small></td><td><span>${esc(t.ownerRole==="Planner"?"Co-Ordinator":t.ownerRole)}</span><small>Review: ${esc(t.reviewerRole==="Planner"?"Co-Ordinator":t.reviewerRole||"Admin")}</small></td><td>${esc(t.dueLabel)}</td>
    <td><select data-portfolio-status="${esc(t.taskKey)}"${(owns||review)&&!readOnly?"":" disabled"}>${options(allowed,rec.status)}</select></td>
    <td>${assignedTo}</td><td><input data-portfolio-note="${esc(t.taskKey)}" value="${esc(rec.note)}" maxlength="1000" placeholder="Reason / evidence"${(owns||review)&&!readOnly?"":" disabled"}></td>
    <td><button type="button" data-portfolio-update="${esc(t.taskKey)}"${(owns||review)&&!readOnly?"":" disabled"} aria-label="Save ${esc(t.label)}">Save</button></td></tr>`;
  };

  const rows=groups.map(g=>'<tbody data-portfolio-category="'+esc(g.category)+'"><tr class="ops-portfolio-category"><th colspan="7" scope="rowgroup">'+esc(g.category)+' <small>'+g.resolved+'/'+g.items.length+' resolved</small></th></tr>'+g.items.map(renderRow).join("")+'</tbody>').join("");
  html+='<details class="workAdvanced"><summary>Advanced · Task Management</summary><p>Auto follows Event Planning, the Operations lead and eligible department members. Choose a name to override. Shared queues need a staff mapping. Verified tasks follow the current source record. Review physical dispatch separately from printing.</p><div class="ops-work-grid"><table class="ops-portfolio-table ops-portfolio-deliverables"><thead><tr><th>Task</th><th>Owner / Reviewer</th><th>Target</th><th>Status</th><th>Assigned to</th><th>Notes</th><th></th></tr></thead>'+rows+'</table></div></details>';
  mount();
  mountEventSelector($("portfolio-event-select"),events);
  $("portfolio-event-select")?.addEventListener("change",e=>{eventId=e.target.value;openEvent();});
  root.querySelectorAll("[data-portfolio-update]").forEach(b=>b.addEventListener("click",async()=>{
   const t=tasks.find(x=>x.taskKey===b.dataset.portfolioUpdate),tr=b.closest("tr"),current=profile,selected=eventId;
   const status=tr.querySelector("[data-portfolio-status]").value,note=tr.querySelector("[data-portfolio-note]").value;
   if(["Blocked","Not required"].includes(status)&&!note.trim())return correct(tr.querySelector("[data-portfolio-note]"),"Add a reason for "+status+".",$("portfolio-live-status"));
   b.disabled=true; $("portfolio-live-status").textContent="Saving "+t.label+"…";try{
    const payload={eventId,taskKey:t.taskKey,status,note,expectedRevision:t.record.revision};
    if(role==="Admin")payload.assignedUserId=tr.querySelector("[data-portfolio-assignee]").value||null;
    await call("/api/portfolio/task","POST",payload);
    if(current!==getProfile()||selected!==eventId)return;await open();const panel=root.querySelector(".workAdvanced");if(panel)panel.open=true;if(current===getProfile()&&selected===eventId&&$("portfolio-live-status"))$("portfolio-live-status").textContent=t.label+" · "+status+" saved.";
   }catch(e){if(current===getProfile()&&selected===eventId){fail(e);b.disabled=false;}}
  }));
 }
 return {open,badge,adminOpen,clear};
}
