// Department staffing workspace. Finance read-only until cost integration.
const el=(tag,text="")=>{const n=document.createElement(tag);n.textContent=text;return n;};
const roles=["Chef","Kitchen Porter"];
const button=text=>{const n=el("button",text);n.type="button";return n;};
const select=(entries,value)=>{const n=el("select");for(const [k,v] of entries){const opt=el("option",v);opt.value=k;n.append(opt);}n.value=value??"";return n;};
const input=(type,value,label)=>{const n=el("input");n.type=type;n.value=value??"";n.setAttribute("aria-label",label);return n;};
const grid=labels=>{const wrap=el("div");wrap.className="ops-work-grid";const t=el("table"),head=t.createTHead().insertRow();for(const l of labels)head.append(el("th",l));wrap.append(t);return {wrap,body:t.createTBody()};};
const cell=(row,value)=>{const c=row.insertCell();if(value instanceof Node)c.append(value);else c.textContent=String(value??"");};
function legacyView(legacy){
 const d=el("details");d.append(el("summary","Review existing Kitchen staffing"));
 const {wrap,body}=grid(["Role","Quantity","Agency / name","Shift"]);
 const add=(...v)=>{const r=body.insertRow();v.forEach(x=>cell(r,x));};
 for(const [role,n] of Object.entries(legacy?.counts||{}))if(n)add(role,n,legacy.roleAgencies?.[role],"Existing count");
 for(const x of legacy?.chefAssignments||[])add("Chef",x.count,x.name||x.agencyId,x.shift);
 for(const x of legacy?.porterShifts||[])add("Kitchen Porter",x.count,x.agencyId,[x.start,x.end].filter(Boolean).join(" – "));
 d.append(wrap,el("p","Legacy rows are shown for review, not added to labour totals."));return d;
}
function financeView(host,data){
 const {wrap,body}=grid(["Department / role","Qty","Pay shift","Reporting","Finish","Break (min)","Planned hours","Shift rate","Estimated shift pay"]);
 const add=(...v)=>{const r=body.insertRow();v.forEach(x=>cell(r,x));};
 const ops=data.operations||{};
 for(const [role,n] of Object.entries(ops.staffing?.counts||{}))if(n)add("Operations · "+role,n,"—","—","—","—","See shifts","—","—");
 for(const [rows,role] of [[ops.waiterShifts,"Floor waiter"],[ops.barShifts,"Bar staff"],[ops.specialShifts,"Specialist"]])for(const r of rows||[])add("Operations shift · "+(r.role||role),r.count,"Hourly",r.start,r.end,r.breakMinutes??0,"—","—","—");
 const money=p=>p==null?"Rate / shift needs review":"£"+(p/100).toFixed(2);
 const planner=data.plannerPay;if(planner?.quantity)add("Operations · Planner · "+(planner.name||planner.plannerId),1,planner.shift||"Review","—","—","—","—",money(planner.ratePence),money(planner.totalPence));
 for(const r of data.kitchen?.rows||[])if(r.role==="Chef")add("Kitchen · Chef · "+(r.chefName||r.name||"Select profile"),r.quantity,r.shift||"Review","—","—","—","—",money(r.ratePence),money(r.totalPence));
 else add("Kitchen · "+r.role,r.quantity,"Hourly",r.start,r.finish,r.breakMinutes,r.plannedMinutes==null?"Not entered":(r.plannedMinutes/60).toFixed(2),"—","—");
 const chefRows=(data.kitchen?.rows||[]).filter(r=>r.role==="Chef");
 const chefTotal=chefRows.reduce((n,r)=>n+(r.totalPence??0),0),missing=chefRows.filter(r=>r.totalPence==null).length;
 host.replaceChildren(el("h3","Consolidated Staffing · Event"),el("p","Operations: "+(ops.staffing?.status||"Not planned")+" · Kitchen: "+(data.kitchen?.status||"Not planned")),wrap);
 if(chefRows.length)host.append(el("p","Chef estimated shift pay: "+money(chefTotal)+(missing?" · "+missing+" row(s) excluded pending rate / shift review":"")));
 if(data.legacyReviewRequired)host.append(el("p","Legacy Kitchen staffing requires reconciliation."),legacyView(data.legacyKitchen));
 host.append(el("p","Chef pay uses configured Single / Double rates, not hours. Full consolidated actual costs and Operations rate integration are pending."));
}
export async function mountDepartmentStaffing({host,eventId,mode,call,active}){
 const endpoint="/api/ops/department-staffing/"+encodeURIComponent(eventId)+"/"+mode;
 const status=el("p","Loading staffing…");status.setAttribute("role","status");host.replaceChildren(status);
 let data;try{data=await call(endpoint);}catch(e){if(active())status.textContent=e.message;return;}
 if(!active())return;
 if(mode==="finance"){financeView(host,data);return;}
 let rows=structuredClone(data.plan?.rows||[]),editable=data.editable===true,ack=!!data.plan?.legacyAcknowledged,busy=false,dirty=false;
 const planStatus=el("p","Status: "+(data.plan?.status||"Not planned"));
 const {wrap,body}=grid(["Role","Qty","Agency (Porter only)","Chef name / Porter reference","Pay shift","Reporting","Finish","Break (min)",""]);
 const check=input("checkbox","","Legacy Kitchen staffing reviewed");check.checked=ack;const review=el("label"," Legacy Kitchen staffing reviewed");review.prepend(check);check.onchange=()=>{ack=check.checked;dirty=true;};
 const add=button("Add role"),save=button("Save Kitchen Staffing"),confirm=button("Confirm Kitchen Staffing");
 const mail=button("Email staffing (optional)"),mailPanel=el("div");
 const actions=el("div");actions.className="ops-work-actions";actions.append(add,save,confirm);
 const draw=()=>{
  body.replaceChildren();
  for(const r of rows){
   const tr=body.insertRow(),role=select(roles.map(x=>[x,x]),r.role),qty=input("number",r.quantity,"Quantity"),name=input("text",r.name,"Name / reference"),start=input("time",r.start,"Reporting time"),finish=input("time",r.finish,"Finish time"),pause=input("number",r.breakMinutes,"Break minutes"),remove=button("Remove");
   role.setAttribute("aria-label","Kitchen role");qty.min="1";qty.max="1000";qty.step="1";pause.min="0";pause.max="1440";pause.step="1";
   const agency=select([["","Select agency / named staff"],...(data.agencies||[]).filter(a=>a.roles.includes(r.role)).map(a=>[a.id,a.name])],r.agencyId);
   agency.setAttribute("aria-label","Agency");
   if(r.agencyId&&!agency.value){const old=el("option","Unavailable agency — review");old.value=r.agencyId;agency.append(old);agency.value=r.agencyId;}
   const chef=r.role==="Chef",shift=select([["","Select shift"],["Single","Single"],["Double","Double"]],r.shift||"");
   shift.setAttribute("aria-label","Chef pay shift");
   const profile=select([["","Select Chef name"],...(data.chefs||[]).map(p=>[p.id,p.name])],r.chefId||"");
   profile.setAttribute("aria-label","Chef name");
   if(chef&&(r.agencyId||r.quantity!==1||r.chefId&&!profile.value||!r.chefId&&r.name)){
    const old=el("option","Existing assignment — select named Chef");old.value="";profile.options[0].textContent=old.textContent;profile.value="";
   }
   profile.onchange=()=>{r.chefId=profile.value;r.name=(data.chefs||[]).find(p=>p.id===profile.value)?.name||"";r.agencyId="";r.quantity=1;dirty=true;draw();};
   role.onchange=()=>{r.role=role.value;r.agencyId="";r.chefId="";r.name="";if(r.role==="Chef")r.quantity=1;r.shift=r.role==="Chef"?"Single":"";r.start="";r.finish="";r.breakMinutes=0;dirty=true;draw();};
   shift.onchange=()=>{r.shift=shift.value;dirty=true;};
   for(const [n,key,numeric] of [[qty,"quantity",true],[agency,"agencyId",false],[name,"name",false],[start,"start",false],[finish,"finish",false],[pause,"breakMinutes",true]])n.oninput=()=>{r[key]=numeric?Number(n.value):n.value;dirty=true;};
   remove.onclick=()=>{rows=rows.filter(x=>x!==r);dirty=true;draw();};
   for(const n of [role,qty,agency,name,profile,shift,start,finish,pause,remove])n.disabled=!editable||busy;
   for(const n of [role,chef?"1":qty,chef?"—":agency,chef?profile:name,chef?shift:"Hourly",chef?"—":start,chef?"—":finish,chef?"—":pause,remove])cell(tr,n);
  }
  add.disabled=save.disabled=confirm.disabled=check.disabled=!editable||busy;
  mail.disabled=!editable||busy||dirty||data.plan?.status!=="confirmed";
 };
 add.onclick=()=>{rows.push({id:crypto.randomUUID(),role:"Chef",quantity:1,agencyId:"",chefId:"",name:"",shift:"Single",start:"",finish:"",breakMinutes:0});dirty=true;draw();};
 const submit=async value=>{
  if(!active()||busy||!editable)return;
  if(value==="confirmed"&&!window.confirm("Confirm Kitchen staffing for this event?"))return;
  busy=true;draw();status.textContent="Saving…";
  try{const result=await call(endpoint,"POST",{expectedRevision:data.plan?.revision||0,planningRevision:data.planningRevision,status:value,rows,legacyAcknowledged:ack});
   if(!active())return;data={...data,...result};rows=structuredClone(result.plan.rows);dirty=false;planStatus.textContent="Status: "+result.plan.status;status.textContent="Kitchen staffing "+(value==="confirmed"?"confirmed.":"saved.");
  }catch(e){if(active())status.textContent=e.message+" · Review before retrying.";}
  finally{busy=false;if(active())draw();}
 };
 save.onclick=()=>submit("draft");confirm.onclick=()=>submit("confirmed");
 mail.onclick=async()=>{
  if(!active()||dirty||busy)return;
  const endpointMail=endpoint+"/mail",base={kind:"staffing",department:"kitchen",eventIds:[eventId]};
  mail.disabled=true;mailPanel.replaceChildren(el("p","Preparing optional staffing email previews…"));
  try{
   const review=await call(endpointMail,"POST",{...base,action:"review"});
   if(!active())return;
   mailPanel.replaceChildren(...(review.warnings||[]).map(x=>el("p",x)));
   for(const draft of review.drafts||[]){
    const section=el("section"),send=button("Send this email"),note=el("p");
    section.append(el("h4",draft.label),el("p","To: "+draft.to+" · CC: "+(draft.cc||"—")),el("p","Subject: "+draft.subject),el("pre",draft.body),...((draft.attachments||[]).length?[el("p","Attachment: "+draft.attachments.map(a=>a.name).join(", "))]:[]),send,note);
    send.disabled=!review.directMail;
    send.onclick=async()=>{if(!active()||dirty||!window.confirm("Send this optional Kitchen staffing email?"))return;send.disabled=true;try{await call(endpointMail,"POST",{...base,action:"send",recipientId:draft.id,reviewKey:draft.reviewKey});if(active())note.textContent="Gmail accepted the email.";}catch(e){if(active()){note.textContent=e.message;send.disabled=false;}}};
    mailPanel.append(section);
   }
   if(!(review.drafts||[]).length)mailPanel.append(el("p","No optional emails ready. Staffing remains confirmed."));
  }catch(e){if(active())mailPanel.replaceChildren(el("p",e.message));}
  finally{if(active())mail.disabled=!editable||dirty||data.plan?.status!=="confirmed";}
 };
 host.replaceChildren(el("h3","Kitchen Staffing"),el("p","Select each Chef from named independent profiles. Single / Double shift only. Kitchen Porter remains hourly with role-filtered agencies."),planStatus);
 if(data.legacyReviewRequired||data.plan?.legacyAcknowledged)host.append(legacyView(data.legacy),review);
 const optional=el("details");optional.append(el("summary","Optional email · Chef / Kitchen Porter"),el("p","Save and confirm staffing without sending email. Open only if you need to notify a named Chef or a Porter agency."),mail,mailPanel);host.append(wrap,actions,status,optional);draw();host.hasUnsavedStaffing=()=>dirty;
}
