const CATEGORY_ORDER=["Event Sheet","Menu","Venue","Staffing","Orders","Warehouse","Finance"];
export function groupPortfolioTasks(tasks){
 const groups=new Map();
 for(const task of tasks){const key=String(task.category||"Other");if(!groups.has(key))groups.set(key,[]);groups.get(key).push(task);}
 const order=key=>CATEGORY_ORDER.includes(key)?CATEGORY_ORDER.indexOf(key):CATEGORY_ORDER.length;
 return [...groups.entries()].sort(([a],[b])=>order(a)-order(b)||a.localeCompare(b)).map(([category,items])=>({category,items,resolved:items.filter(t=>["Completed","Not required"].includes(t.record?.status)).length}));
}
export function mountPortfolioUI({call,$,say,getProfile=()=>null}){
 const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const roles=["Planner","Operations","Kitchen","Finance","Management"], statuses=["Not started","In progress","Ready for review","Completed","Blocked","Not required"];
 let config=null,events=[],eventId="",view=null,role="",showAll=false,profile=null,epoch=0;
 const targetPresets=["Before handover","Before venue handover","Before event approval","Before printing","1 week before event","3 days before event","48 hours before event","Event week","Event day","Monday 09:00","Tuesday 09:00","Friday 10:00","As changes arise","Per agreement"];
 const options=(values,selected,emptyLabel="")=>(emptyLabel?`<option value="">${esc(emptyLabel)}</option>`:"")+values.map(v=>`<option value="${esc(v)}"${v===selected?" selected":""}>${esc(v)}</option>`).join("");
 const fail=e=>{say(e.message||String(e));const node=$("portfolio-live-status")||$("portfolio-admin-status");if(node)node.textContent=e.message||String(e);};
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
  const assigned=new Set(config.members.map(x=>x.userId));
  const eligible=config.accounts.filter(x=>x.role==="Bartenders"&&["","Operations"].includes(x.portfolioRole||""));
  const people=eligible.map(u=>`<label class="ops-portfolio-person"><input type="checkbox" data-portfolio-member="${esc(u.id)}"${assigned.has(u.id)?" checked":""}><span>${esc(u.username)}</span><small>Operations assignment</small></label>`).join("");
  root.innerHTML=`<div class="ops-work-header"><div><h3>Portfolio Allocation · Admin Control</h3><p>Choose the accountable Owner role, Reviewer role and target for each deliverable.</p></div></div>
    <div class="ops-work-grid"><table class="ops-portfolio-table"><thead><tr><th>Task</th><th>Owner</th><th>Reviewer</th><th>Target</th><th>Applies when</th><th>On</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <p id="portfolio-admin-status" class="ops-work-note" role="status"></p>
    <section class="ops-work-panel"><h4>Operations Team · Login Assignments</h4><p>Allocate Operations responsibilities to eligible existing Bar Staff-type logins. This does not grant PO/Staffing edit permissions; those remain controlled separately in Roles &amp; Permissions.</p>
    <div class="ops-portfolio-people">${people||"<p>No eligible account. Create a separate Operations login using the existing Bar Staff account type, then assign it here.</p>"}</div></section>
    <p class="ops-work-note">Completion is manually reviewed. A saved purchase order is not automatically marked completed.</p>`;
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
   if(!dueLabel)return fail(new Error("Choose a target or enter a custom target before saving."));
   if(ownerRole===reviewerRole)return fail(new Error("Owner and Reviewer must be different roles."));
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
    $("portfolio-admin-status").textContent="Operations assignment updated; user should sign out and back in.";
   }catch(e){c.checked=!enabled;fail(e);}finally{c.disabled=false;}
  }));
 }
 function clear(){epoch++;profile=null;events=[];eventId="";view=null;role="";showAll=false;config=null;const root=$("dashboard-portfolio-root");if(root){root.replaceChildren();root.hidden=true;}}
 async function open(next=getProfile()){
  const root=$("dashboard-portfolio-root");if(!root)return;
  if(profile!==next){clear();profile=next;}
  const token=++epoch,active=()=>token===epoch&&profile===getProfile();
  if(!next?.portfolioRole){root.hidden=true;root.replaceChildren();return;}
  root.hidden=false;root.textContent="Loading your event portfolio…";
  try{
   const x=await call("/api/portfolio/events");if(!active())return;events=x.events||[];role=x.role;
   if(role==="Admin"&&!config){const fresh=await call("/api/portfolio/config");if(!active())return;config=fresh;}
   if(!events.some(e=>e.id===eventId))eventId=events.find(e=>e.pending>0&&e.date>=new Date().toISOString().slice(0,10))?.id||events.find(e=>e.pending>0)?.id||events[0]?.id||"";
   await openEvent();
  }catch(e){if(active()){root.textContent="Portfolio unavailable: "+e.message;fail(e);}}
 }
 async function openEvent(){
  const id=eventId,token=++epoch,current=profile;
  view=null;
  if(!id)return renderTasks();
  // Remove old event controls before loading another event.
  const root=$("dashboard-portfolio-root");if(root)root.textContent="Loading selected event deliverables…";
  try{const result=await call("/api/portfolio/event/"+encodeURIComponent(id));if(token!==epoch||current!==getProfile()||id!==eventId)return;view=result;renderTasks();}catch(e){if(token===epoch&&current===getProfile())fail(e);}
 }
 function renderTasks(){
  const root=$("dashboard-portfolio-root");if(!root)return;
  const eventOptions=events.map(e=>`<option value="${esc(e.id)}"${e.id===eventId?" selected":""}>${esc(e.no)} · ${esc(e.date)} · ${esc(e.venue)} · ${Number(e.pending||0)} outstanding</option>`).join("");
  const tasks=view?.tasks||[],mine=tasks.filter(t=>t.isMine===true),filtered=showAll?tasks:mine;
  const count=mine.filter(t=>t.record.status==="Completed").length;
  const pending=events.reduce((n,e)=>n+Number(e.pending||0),0),assigned=events.filter(e=>e.pending>0);
  const eventRows=assigned.map(e=>'<tr><td><button type="button" data-portfolio-event="'+esc(e.id)+'">'+esc(e.no)+'</button></td><td>'+esc(e.date)+'</td><td>'+esc(e.venue)+'</td><td>'+Number(e.pending||0)+'</td><td>'+Number(e.done||0)+' / '+Number(e.total||0)+'</td></tr>').join("");
  const renderRow=t=>{
   const rec=t.record,owns=role==="Admin"||role===t.ownerRole,review=role==="Admin"||!!t.reviewerRole&&role===t.reviewerRole;
   const readOnly=t.canEdit!==true||rec.status==="Completed"&&!review;
   const allowed=statuses.filter(v=>v!=="Completed"||review||rec.status==="Completed").filter(v=>v!=="Not required"||owns||review);
   const people=role==="Admin"?(config?.accounts||[]).filter(u=>u.portfolioRole===t.ownerRole):[];
   const assignedTo=role==="Admin"?'<select data-portfolio-assignee="'+esc(t.taskKey)+'"><option value="">Role queue (unassigned)</option>'+people.map(u=>'<option value="'+esc(u.id)+'"'+(u.id===rec.assignedUserId?' selected':'')+'>'+esc(u.username)+'</option>').join("")+'</select>':rec.assignedUserId?"Assigned team member":"Role queue";
   return `<tr data-portfolio-task="${esc(t.taskKey)}">
    <td><strong>${esc(t.label)}</strong></td><td><span>${esc(t.ownerRole)}</span><small>Review: ${esc(t.reviewerRole||"Admin")}</small></td><td>${esc(t.dueLabel)}</td>
    <td><select data-portfolio-status="${esc(t.taskKey)}"${(owns||review)&&!readOnly?"":" disabled"}>${options(allowed,rec.status)}</select></td>
    <td>${assignedTo}</td><td><input data-portfolio-note="${esc(t.taskKey)}" value="${esc(rec.note)}" maxlength="1000" placeholder="Reason / evidence"${(owns||review)&&!readOnly?"":" disabled"}></td>
    <td><button type="button" data-portfolio-update="${esc(t.taskKey)}"${(owns||review)&&!readOnly?"":" disabled"} aria-label="Save ${esc(t.label)}">Save</button></td></tr>`;
  };
  const groups=groupPortfolioTasks(filtered);
  const rows=groups.map(g=>'<tbody data-portfolio-category="'+esc(g.category)+'"><tr class="ops-portfolio-category"><th colspan="7" scope="rowgroup">'+esc(g.category)+' <small>'+g.resolved+'/'+g.items.length+' resolved</small></th></tr>'+g.items.map(renderRow).join("")+'</tbody>').join("");
  root.innerHTML=`<div class="ops-work-header"><div><h3>My Portfolio · Event Deliverables</h3><p>Role: <strong>${esc(role||"Not assigned")}</strong> · Owner prepares; Reviewer confirms completion after checking.</p></div></div>
    <div class="ops-portfolio-summary"><strong>${pending} outstanding tasks</strong><span>${assigned.length} event(s) requiring action · ${esc(role)}</span></div>
    <details class="ops-portfolio-queue"${assigned.length?" open":""}><summary>My event activity list</summary><div class="ops-work-grid"><table class="ops-portfolio-table"><thead><tr><th>Event</th><th>Date</th><th>Venue</th><th>Outstanding</th><th>Resolved / total</th></tr></thead><tbody>${eventRows||'<tr><td colspan="5">No outstanding portfolio tasks.</td></tr>'}</tbody></table></div></details>
    <div class="ops-work-tools"><label>Event<select id="portfolio-event-select">${eventOptions}</select></label>
    <label><input id="portfolio-show-all" type="checkbox"${showAll?" checked":""}> Show other tasks</label>
    <button type="button" id="portfolio-refresh">Refresh</button></div>
    <div class="ops-portfolio-summary"><strong>${count} of ${mine.length} personal tasks verified complete</strong><span>${esc(view?.event?.no||"")} · ${esc(view?.event?.venue||"")} · ${esc(view?.event?.date||"")}</span></div>
    <div class="ops-work-grid"><table class="ops-portfolio-table ops-portfolio-deliverables"><thead><tr><th>Task</th><th>Owner / Reviewer</th><th>Target</th><th>Status</th><th>Assigned to</th><th>Notes</th><th></th></tr></thead>
    ${rows||'<tbody><tr><td colspan="7">No assigned tasks for this event.</td></tr></tbody>'}</table></div>
    <p id="portfolio-live-status" class="ops-work-note" role="status"></p>
    <p class="ops-work-note">Not started means no completion is verified. Optional tasks can be marked Not required with a reason. Saved-PO auto completion is not enabled.</p>`;
  root.querySelectorAll("[data-portfolio-event]").forEach(b=>b.addEventListener("click",()=>{eventId=b.dataset.portfolioEvent;openEvent();}));
  $("portfolio-event-select")?.addEventListener("change",e=>{eventId=e.target.value;openEvent();});
  $("portfolio-show-all")?.addEventListener("change",e=>{showAll=e.target.checked;renderTasks();});
  $("portfolio-refresh")?.addEventListener("click",()=>open());
  root.querySelectorAll("[data-portfolio-update]").forEach(b=>b.addEventListener("click",async()=>{
   const t=tasks.find(x=>x.taskKey===b.dataset.portfolioUpdate),tr=b.closest("tr"),current=profile,selected=eventId;
   const status=tr.querySelector("[data-portfolio-status]").value,note=tr.querySelector("[data-portfolio-note]").value;
   if(["Blocked","Not required"].includes(status)&&!note.trim())return fail(new Error("Add a reason for "+status+"."));
   b.disabled=true; $("portfolio-live-status").textContent="Saving "+t.label+"…";try{
    const payload={eventId,taskKey:t.taskKey,status,note,expectedRevision:t.record.revision};
    if(role==="Admin")payload.assignedUserId=tr.querySelector("[data-portfolio-assignee]").value||null;
    await call("/api/portfolio/task","POST",payload);
    if(current!==getProfile()||selected!==eventId)return;await open();if(current===getProfile()&&selected===eventId&&$("portfolio-live-status"))$("portfolio-live-status").textContent=t.label+" · "+status+" saved.";
   }catch(e){if(current===getProfile()&&selected===eventId){fail(e);b.disabled=false;}}
  }));
 }
 return {open,adminOpen,clear};
}
