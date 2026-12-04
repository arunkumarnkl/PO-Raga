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
function financeView(host,data,{call,endpoint,active}){
 const finalised=data.record?.status==="finalised",labour=finalised?data.record.planned:data.labour;
 if(!labour){host.replaceChildren(el("p","Finance labour calculation is unavailable. Refresh after updating."));return;}
 const money=p=>p==null?"Review":"£"+(p/100).toFixed(2),hours=n=>n==null?"—":(n/60).toFixed(2);
 const {wrap,body}=grid(["Department / role","Name / agency","Qty","Pay basis","Reporting","Finish","Break (min)","Planned hrs","Actual paid hrs / shift","Rate","Estimated pay","Actual pay"]);
 const add=(...v)=>{const r=body.insertRow();v.forEach(x=>cell(r,x));};
 const saved=data.record&&!data.record.stale||finalised?data.record?.actual:null,actual=labour.rows.map((r,i)=>({actualMinutes:saved?.rows[i]?.actualMinutes??null,actualShift:saved?.rows[i]?.actualShift??null,actualShiftCounts:saved?.rows[i]?.actualShiftCounts??null}));
 const controls=[];
 for(const department of ["operations","kitchen"]){
  for(const [i,r] of labour.rows.entries())if(r.department===department){
   const a=actual[i],n=r.payBasis==="shift"?select([["","Not recorded"],["Single","Single"],["Double","Double"],["Not worked","Not worked"]],a.actualShift||""):input("number",a.actualMinutes==null?"":(a.actualMinutes/60).toFixed(4),"Actual total paid staff-hours");
   if(r.payBasis==="hourly"){n.min="0";n.max=String(24*r.quantity);n.step="any";}
   n.disabled=!data.editable||finalised;controls.push(n);
   n.oninput=()=>{if(r.payBasis==="shift")a.actualShift=n.value||null;else a.actualMinutes=n.value===""?null:Math.round(Number(n.value)*60);};
   let attendance=n;
   if(r.role==="Kitchen Porter"&&r.payBasis==="shift"&&r.quantity>1){
    attendance=el("div");const fields={};
    for(const k of ["Single","Double","Not worked"]){const l=el("label",k+" "),v=input("number",a.actualShiftCounts?.[k]??"",k+" Porter quantity");v.min="0";v.max=String(r.quantity);v.step="1";v.disabled=!data.editable||finalised;controls.push(v);fields[k]=v;l.append(v);attendance.append(l);v.oninput=()=>{a.actualShiftCounts=Object.values(fields).every(x=>x.value!=="")?Object.fromEntries(Object.entries(fields).map(([k,x])=>[k,Number(x.value)])):null;};}
   }
   add((department==="operations"?"Operations":"Kitchen")+" · "+r.role+(r.financeExtraId?" · Extra":""),r.name,r.quantity,r.payBasis==="shift"?r.shift||"Review":"Hourly",r.start||"—",r.finish||"—",r.breakMinutes??"—",hours(r.plannedMinutes),attendance,money(r.ratePence),money(r.totalPence),saved?.rows[i]?.actualCostPence==null?"—":money(saved.rows[i].actualCostPence));
  }
  const total=labour.totals[department];
  add((department==="operations"?"Operations":"Kitchen")+" subtotal","Known costs only","—",total.singleShifts+" Single / "+total.doubleShifts+" Double","—","—","—",hours(total.plannedMinutes),"—","—",money(total.knownCostPence),saved?money(saved.totals[department].actualCostPence):"—");
 }
 host.replaceChildren(el("h3","Consolidated Staffing & Labour Costs · Event"),el("p","Operations: "+(data.operations?.staffing?.status||"Not planned")+" · Kitchen: "+(data.kitchen?.status||"Not planned")),wrap);
 if(labour.sourceTotals){const summary=grid(["Allocation","Planned hrs","Planned cost","Actual hrs","Actual cost"]);for(const [key,label] of [["standard","Standard allocations"],["financeExtras","Post-contract extras"]]){const total=labour.sourceTotals[key],a=saved?.sourceTotals?.[key],r=summary.body.insertRow();[label,hours(total.plannedMinutes),money(total.knownCostPence),a?hours(a.actualMinutes):"—",a?money(a.actualCostPence):"—"].forEach(v=>cell(r,v));}host.append(summary.wrap);}
 host.append(el("strong",(labour.incomplete?"Known planned costs (incomplete): ":"Estimated event labour cost: ")+money(labour.knownCostPence)));
 for(const warning of labour.warnings||[])host.append(el("p",warning));
 if(labour.rows.some(r=>r.reviewRequired))host.append(el("p","Rows marked Review are excluded from the known-cost subtotal until the shift, rate or allocation is resolved."));
 if(data.legacyReviewRequired)host.append(legacyView(data.legacyKitchen));
 if(data.record?.stale)host.append(el("p",finalised?"Finalised snapshot retained. Source allocations or rates changed after finalisation; review separately.":"Saved actual draft refers to an older staffing plan. Re-enter actual attendance against the current rows."));
 if(saved)host.append(el("strong",(finalised?"Finalised actual pay: ":"Recorded actual pay (known costs): ")+money(saved.actualCostPence)));
 host.append(el("p","Enter total paid staff-hours per hourly allocation, after breaks. For fixed pay select actual Single / Double / Not worked. Finalisation preserves the reviewed rates; ledger posting is separate."));
 if(data.editable&&!finalised){
  const save=button("Save actual attendance"),finish=button("Finalise labour costs"),note=el("p");
  note.setAttribute("role","status");finish.disabled=labour.incomplete;
  let busy=false;
  const submit=async action=>{
   if(!active()||busy)return;
   if(action==="finalise"&&!window.confirm("Finalise this event's actual labour costs and lock the Finance rate snapshot?"))return;
   busy=true;save.disabled=finish.disabled=true;controls.forEach(n=>n.disabled=true);
   try{const next=await call(endpoint,"POST",{action,basis:data.basis,expectedRevision:data.record?.revision||0,actual});if(active())financeView(host,next,{call,endpoint,active});}
   catch(e){if(active()){note.textContent=e.message;save.disabled=false;finish.disabled=labour.incomplete;controls.forEach(n=>n.disabled=false);}}
   finally{busy=false;}
  };
  save.onclick=()=>submit("draft");finish.onclick=()=>submit("finalise");host.append(save,finish,note);
 }
}
export async function mountDepartmentStaffing({host,eventId,mode,call,active,onSaved=()=>{}}){
 const endpoint="/api/ops/department-staffing/"+encodeURIComponent(eventId)+"/"+mode;
 const status=el("p","Loading staffing…");status.setAttribute("role","status");host.replaceChildren(status);
 let data;try{data=await call(endpoint);}catch(e){if(active())status.textContent=e.message;return;}
 if(!active())return;
 if(mode==="finance"){financeView(host,data,{call,endpoint,active});return;}
 let rows=structuredClone(data.plan?.rows||[]),editable=data.editable===true,ack=!!data.plan?.legacyAcknowledged,busy=false,dirty=false;
 const planStatus=el("p","Status: "+(data.plan?.status||"Not planned"));
 const {wrap,body}=grid(["Role","Qty","Agency (Porter only)","Chef name","Pay shift",""]);
 const check=input("checkbox","","Legacy Kitchen staffing reviewed");check.checked=ack;const review=el("label"," Legacy Kitchen staffing reviewed");review.prepend(check);check.onchange=()=>{ack=check.checked;dirty=true;};
 const add=button("+ Chef"),addPorter=button("+ Porter"),save=button("Save Kitchen Staffing"),confirm=button("Confirm Kitchen Staffing");
 const mail=button("Email staffing (optional)"),mailPanel=el("div");
 const actions=el("div");actions.className="ops-work-actions";actions.append(add,addPorter,save,confirm);
 const extraPanel=el("div");
 const draw=()=>{
  body.replaceChildren();
  extraPanel.replaceChildren();
  for(const x of data.financeExtraDemand||[]){const remaining=x.quantity-rows.filter(r=>r.financeExtraId===x.extraId).reduce((n,r)=>n+r.quantity,0),line=el("div"),apply=button("Add "+remaining+" · "+x.key.slice(6));line.append(el("span",x.name+" · "+x.quantity+" · "+x.status+" "),apply);apply.disabled=!editable||busy||x.status!=="Confirmed"||remaining<=0||(x.key==="staff:Chef"?remaining:1)+rows.length>100;apply.onclick=()=>{const role=x.key.slice(6);for(let i=0;i<(role==="Chef"?remaining:1);i++)rows.push({id:crypto.randomUUID(),role,quantity:role==="Chef"?1:remaining,agencyId:"",chefId:"",name:"",shift:"Single",payBasis:"shift",financeExtraId:x.extraId,financeExtraRevision:x.revision});dirty=true;draw();};extraPanel.append(line);}

  for(const r of rows){
   const tr=body.insertRow();
   if(r.role==="Kitchen Porter"&&r.payBasis==="hourly"){
    const convert=button("Convert to shifts");convert.disabled=!editable||busy;
    convert.onclick=()=>{if(!window.confirm("Convert this agency headcount to a fixed shift? Original Finance snapshots are retained."))return;rows=rows.map(x=>x===r?{id:r.id,role:r.role,quantity:r.quantity,agencyId:r.agencyId||"",name:"",shift:"",payBasis:"shift",...(r.financeExtraId?{financeExtraId:r.financeExtraId,financeExtraRevision:r.financeExtraRevision}:{})}:x);dirty=true;draw();};
    for(const n of [r.role,r.quantity,(data.agencies||[]).find(a=>a.id===r.agencyId)?.name||r.agencyId,r.name||"—","Legacy hourly · "+[r.start,r.finish].filter(Boolean).join("–"),convert])cell(tr,n);
    continue;
   }
   const role=select(roles.map(x=>[x,x]),r.role),qty=input("number",r.quantity,"Quantity"),name=input("text",r.name,"Name / reference"),start=input("time",r.start,"Reporting time"),finish=input("time",r.finish,"Finish time"),pause=input("number",r.breakMinutes,"Break minutes"),remove=button("Remove");
   role.setAttribute("aria-label","Kitchen role");qty.min="1";qty.max="1000";qty.step="1";pause.min="0";pause.max="1440";pause.step="1";
   const agency=select([["","Select Porter agency"],...(data.agencies||[]).filter(a=>a.roles.includes(r.role)).map(a=>[a.id,a.name])],r.agencyId);
   agency.setAttribute("aria-label","Agency");
   if(r.agencyId&&!agency.value){const old=el("option","Unavailable agency — review");old.value=r.agencyId;agency.append(old);agency.value=r.agencyId;}
   const chef=r.role==="Chef",shift=select([["","Select shift"],["Single","Single"],["Double","Double"]],r.shift||"");
   shift.setAttribute("aria-label","Pay shift");
   const profile=select([["","Select Chef name"],...(data.chefs||[]).map(p=>[p.id,p.name])],r.chefId||"");
   profile.setAttribute("aria-label","Chef name");
   if(chef&&(r.agencyId||r.quantity!==1||r.chefId&&!profile.value||!r.chefId&&r.name)){
    const old=el("option","Existing assignment — select named Chef");old.value="";profile.options[0].textContent=old.textContent;profile.value="";
   }
   profile.onchange=()=>{r.chefId=profile.value;r.name=(data.chefs||[]).find(p=>p.id===profile.value)?.name||"";r.agencyId="";r.quantity=1;dirty=true;draw();};
   role.onchange=()=>{r.role=role.value;r.agencyId="";r.chefId="";r.porterId="";r.name="";r.quantity=1;r.shift="Single";r.payBasis="shift";r.start="";r.finish="";r.breakMinutes=0;dirty=true;draw();};
   shift.onchange=()=>{r.shift=shift.value;dirty=true;};
   for(const [n,key,numeric] of [[qty,"quantity",true],[agency,"agencyId",false],[name,"name",false],[start,"start",false],[finish,"finish",false],[pause,"breakMinutes",true]])n.oninput=()=>{r[key]=numeric?Number(n.value):n.value;dirty=true;};
   agency.onchange=()=>{r.agencyId=agency.value;r.porterId="";r.name="";dirty=true;draw();};
   remove.onclick=()=>{rows=rows.filter(x=>x!==r);dirty=true;draw();};
   for(const n of [role,qty,agency,name,profile,shift,start,finish,pause,remove])n.disabled=!editable||busy;
   if(r.financeExtraId){role.disabled=qty.disabled=remove.disabled=true;const x=(data.financeExtraDemand||[]).find(x=>x.extraId===r.financeExtraId);const label=el("span",x&&x.revision===r.financeExtraRevision?"Finance extra":"Finance extra · review source change");tr.title=label.textContent;}
   for(const n of [role,chef?"1":qty,chef?"—":agency,chef?profile:"—",shift,remove])cell(tr,n);
  }
  addPorter.disabled=add.disabled=save.disabled=confirm.disabled=check.disabled=!editable||busy;
  mail.disabled=!editable||busy||dirty||data.plan?.status!=="confirmed";
 };
 const appendRole=role=>{if(rows.length>=100)return;rows.push({id:crypto.randomUUID(),role,quantity:1,agencyId:"",chefId:"",porterId:"",name:"",shift:"Single",payBasis:"shift"});dirty=true;draw();};
 add.onclick=()=>appendRole("Chef");addPorter.onclick=()=>appendRole("Kitchen Porter");
 const submit=async value=>{
  if(!active()||busy||!editable)return;
  if(value==="confirmed"&&!window.confirm("Confirm Kitchen staffing for this event?"))return;
  busy=true;draw();status.textContent="Saving…";
  try{const result=await call(endpoint,"POST",{expectedRevision:data.plan?.revision||0,planningRevision:data.planningRevision,status:value,rows,legacyAcknowledged:ack});
   if(!active())return;data={...data,...result};rows=structuredClone(result.plan.rows);dirty=false;planStatus.textContent="Status: "+result.plan.status;void Promise.resolve(onSaved(result.plan)).catch(()=>{});status.textContent=["Kitchen staffing "+(value==="confirmed"?"confirmed.":"saved."),...(result.mailOutcomes||[]).map(x=>x.status+": "+x.message)].join(" | ");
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
 host.replaceChildren(el("h3","Kitchen Staffing"),el("p","Chef: named profile. Porter: agency and quantity. Single / Double shifts only for new allocations."),planStatus);
 if(data.legacyReviewRequired||data.plan?.legacyAcknowledged)host.append(legacyView(data.legacy),review);
 const optional=el("details");optional.append(el("summary","Optional email · Chef / Kitchen Porter"),el("p","Save and confirm staffing without sending email. Open only if you need to notify a named Chef or a Porter agency."),mail,mailPanel);host.append(extraPanel,wrap,actions,status,optional);draw();host.hasUnsavedStaffing=()=>dirty;
}

export async function mountWeeklyFinanceLabour({host,week,call,active}){
 const heading=el("h3","Weekly staffing & labour payments"),status=el("p","Loading weekly labour costs…");host.replaceChildren(heading,status);
 const refresh=async()=>{
  const data=await call("/api/ops/finance/labour-week?week="+encodeURIComponent(week));if(!active())return;
  const money=n=>"£"+(n/100).toFixed(2),heads=["Qty","Hours","Known planned","Draft actual","Finalised actual","Review rows"];
  const values=r=>[r.quantity,(r.plannedMinutes/60).toFixed(2),money(r.plannedPence),money(r.draftActualPence),money(r.finalActualPence),r.unpricedRows+" unpriced / "+r.unrecordedRows+" unrecorded"];
  const draw=(labels,rows)=>{const {wrap,body}=grid([...labels,...heads]);for(const [keys,r] of rows){const tr=body.insertRow();[...keys,...values(r)].forEach(x=>cell(tr,x));}return wrap;};
  const totals=draw(["Department"],[...Object.entries(data.departments).map(([k,r])=>[[k==="kitchen"?"Kitchen":"Operations"],r]),[["Weekly total"],data.total]]);
  const events=draw(["Date","Event / venue","Attendance status"],data.events.map(e=>[[e.date,e.venue+" · "+e.title,e.status+(e.reviewRequired?" · Review":"")],e]));
  const groups=draw(["Department","Agency / person (saved label)","Role"],data.groups.map(r=>[[r.department,r.name,r.role],r]));
  const detail=el("details");detail.append(el("summary","Agency / individual breakdown"),groups);
  const eventDetail=el("details");eventDetail.open=true;eventDetail.append(el("summary","Event-wise breakdown"),events);
  const reload=button("Refresh report");reload.onclick=()=>{reload.disabled=true;refresh().catch(e=>{if(active())status.textContent=e.message;}).finally(()=>reload.disabled=false);};
  status.textContent="Week commencing "+week+" · "+data.events.length+" events. Known amounts only. Stale drafts excluded from actual pay; finalised snapshots retained.";
  host.replaceChildren(heading,status,reload,totals,eventDetail,detail);
 };
 await refresh();
}
