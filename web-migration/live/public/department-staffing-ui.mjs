import {manualWhatsAppControls,manualStatusControls} from "./whatsapp-contact.mjs";
import {zipStored} from "./document-export.mjs";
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
// Agency invoice reconciliation stays distinct from actual attendance until
// consolidated Finance reporting can select a single authoritative cost.
function mountAgencyBills(host,{call,eventId,active}){
 const endpoint="/api/ops/agency-bills/"+encodeURIComponent(eventId);
 const section=el("section"),open=button("Agency bills & travel charges"),panel=el("div");
 section.className="ops-work-panel";section.append(open,panel);host.append(section);
 const money=v=>v==null?"Not recorded":"£"+(v/100).toFixed(2);
 const pounds=v=>v==null?"":(v/100).toFixed(2);
 const pence=(v,signed=false)=>{
  const x=String(v).trim();
  if(!(signed?/^-?\d+(\.\d{1,2})?$/:/^\d+(\.\d{1,2})?$/).test(x))throw Error("Enter a valid amount with no more than two decimal places.");
  return Math.round(Number(x)*100);
 };
 let loading=false;
 const isActive=()=>active()&&section.isConnected;
 async function load(){
  if(loading||!isActive())return;
  loading=true;open.disabled=true;panel.textContent="Loading event agency bills…";
  try{const data=await call(endpoint);if(!isActive())return;render(data);}
  catch(e){if(isActive())panel.textContent=e.message;}
  finally{loading=false;if(isActive())open.disabled=false;}
 }
 function render(data){
  panel.replaceChildren(el("p","One invoice per agency per event. Travel, adjustments, additional amount and VAT are recorded separately. Saved invoices remain editable; every save retains a revision."));
  if(!data.agencies.length){panel.append(el("p","No agency staffing allocations or saved agency bills for this event."));return;}
  for(const agency of data.agencies){
   const saved=agency.record,details=el("details"),title=el("summary",agency.name+" · "+(saved?saved.invoiceReference+" · "+money(saved.grossPence)+" · "+saved.paymentStatus:"Awaiting bill"));
   details.append(title);details.open=data.agencies.length===1;
   details.append(el("p","First reconciliation estimate: "+money(saved?.originalEstimatePence??null)+" · Latest OPS estimate: "+money(agency.latestEstimatePence)));
   const meta=el("div");meta.className="ops-work-tools";
   function labeled(parent,label,n){const l=el("label",label+" ");l.append(n);parent.append(l);n.disabled=!data.editable;return n;}
   const ref=labeled(meta,"Invoice reference",input("text",saved?.invoiceReference||"","Invoice reference"));
   ref.maxLength=120;
   const payment=labeled(meta,"Payment",select([["Unpaid","Unpaid"],["Paid","Paid"]],saved?.paymentStatus||"Unpaid"));
   const addMoney=(parent,label,v)=>{const n=labeled(parent,label,input("number",pounds(v),label));n.step=".01";return n;};
   const adjustment=addMoney(meta,"Labour adjustment (£)",saved?.adjustmentPence??0);
   const travel=addMoney(meta,"Travel (£)",saved?.travelPence??0);travel.min="0";
   const additional=addMoney(meta,"Additional (£)",saved?.additionalPence??0);additional.min="0";
   const vat=addMoney(meta,"VAT (£)",saved?.vatPence??0);vat.min="0";
   details.append(meta);
   const g=grid(["Role","Pay basis","Qty","Start","Finish","Next day","Break min","Shift","Rate £","Labour £",""]);
   const initial=saved?.rows||agency.rows.map(r=>({role:r.role,payBasis:r.payBasis,quantity:r.quantity,start:r.start||"",finish:r.finish||"",finishDayOffset:r.finish<r.start?1:0,breakMinutes:r.breakMinutes||0,shift:r.shift||"Single",ratePence:r.ratePence}));
   const entries=[],totals=el("p"),message=el("p");
   totals.setAttribute("aria-live","polite");message.setAttribute("role","status");
   const readRows=()=>entries.map(x=>{
    const qty=Number(x.qty.value);
    if(x.qty.value===""||!Number.isSafeInteger(qty)||qty<0||qty>1000)throw Error("Enter valid actual staff quantity.");
    const base={role:x.role.value.trim(),payBasis:x.basis.value,quantity:qty,ratePence:pence(x.rate.value)};
    if(!base.role)throw Error("Enter staff role.");
    if(base.payBasis==="shift")return {...base,shift:x.shift.value};
    if(!x.start.value||!x.finish.value)throw Error("Enter actual start and finish.");
    if(x.breaks.value===""||!Number.isSafeInteger(Number(x.breaks.value))||Number(x.breaks.value)<0)throw Error("Enter valid break minutes.");
    return {...base,start:x.start.value,finish:x.finish.value,finishDayOffset:x.next.checked?1:0,breakMinutes:Number(x.breaks.value)};
   });
   const calc=r=>{
    if(r.payBasis==="shift")return r.quantity*r.ratePence;
    const min=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
    const elapsed=min(r.finish)+1440*r.finishDayOffset-min(r.start);
    if(elapsed<0||elapsed>1440||r.breakMinutes>elapsed)throw Error("Review actual shift duration and break.");
    return Math.round((elapsed-r.breakMinutes)*r.quantity*r.ratePence/60);
   };
   function update(){
    try{
     const rows=readRows(),labour=rows.reduce((sum,r,i)=>{const n=calc(r);entries[i].cost.textContent=money(n);return sum+n;},0);
     const net=labour+pence(adjustment.value,true)+pence(travel.value)+pence(additional.value),gross=net+pence(vat.value);
     if(net<0||labour+pence(adjustment.value,true)<0)throw Error("Negative bill amount.");
     totals.textContent="Labour "+money(labour)+" · Net "+money(net)+" · VAT "+money(pence(vat.value))+" · Gross "+money(gross)+" · Variance vs latest "+(agency.latestEstimatePence==null?"Not recorded":money(net-agency.latestEstimatePence))+" · Variance vs first reconciliation "+(saved?.originalEstimatePence==null?"Not recorded":money(net-saved.originalEstimatePence));
    }catch(e){for(const x of entries)x.cost.textContent="Review";totals.textContent=e.message;}
   }
   function row(r){
    const tr=g.body.insertRow(),role=input("text",r.role||"","Staff role"),basis=select([["hourly","Hourly"],["shift","Shift"]],r.payBasis||"hourly"),qty=input("number",r.quantity??1,"Actual quantity"),start=input("time",r.start||"","Actual start"),finish=input("time",r.finish||"","Actual finish"),next=input("checkbox","","Next day"),breaks=input("number",r.breakMinutes??0,"Break minutes"),shift=select([["Single","Single"],["Double","Double"]],r.shift||"Single"),rate=input("number",pounds(r.ratePence),"Billed rate in pounds"),cost=el("span"),remove=button("Remove");
    qty.min="0";qty.max="1000";qty.step="1";breaks.min="0";breaks.step="1";rate.min="0";rate.step=".01";next.checked=r.finishDayOffset===1;
    const x={tr,role,basis,qty,start,finish,next,breaks,shift,rate,cost};entries.push(x);
    const controls=[role,basis,qty,start,finish,next,breaks,shift,rate];
    const toggle=()=>{for(const n of controls)n.disabled=!data.editable;for(const n of [start,finish,next,breaks])n.disabled=!data.editable||basis.value!=="hourly";shift.disabled=!data.editable||basis.value!=="shift";};
    for(const n of controls){n.oninput=()=>{toggle();update();};n.onchange=()=>{toggle();update();};}
    remove.disabled=!data.editable;remove.onclick=()=>{entries.splice(entries.indexOf(x),1);tr.remove();update();};
    for(const n of [...controls,cost,remove])cell(tr,n);
    toggle();
   }
   for(const r of initial)row(r);
   const add=button("+ Add actual shift"),save=button(saved?"Update agency bill":"Save agency bill");
   add.disabled=save.disabled=!data.editable;add.onclick=()=>{row({role:"",payBasis:"hourly",quantity:1,breakMinutes:0});update();};
   for(const n of [adjustment,travel,additional,vat])n.oninput=update;
   save.onclick=async()=>{
    if(!isActive()||save.disabled)return;
    try{
     if(!ref.value.trim())throw Error("Enter invoice reference.");
     const rows=readRows();if(!rows.length)throw Error("Add at least one billed shift.");
     rows.forEach(calc);
     save.disabled=true;
     await call(endpoint,"POST",{agencyId:agency.id,invoiceReference:ref.value.trim(),paymentStatus:payment.value,rows,adjustmentPence:pence(adjustment.value,true),travelPence:pence(travel.value),additionalPence:pence(additional.value),vatPence:pence(vat.value),expectedRevision:saved?.revision||0,planningRevision:data.planningRevision,kitchenRevision:data.kitchenRevision});
     if(isActive())await load();
    }catch(e){if(isActive()){message.textContent=e.message;save.disabled=false;}}
   };
   const follow=button("WhatsApp · invoice follow-up"),followPanel=el("div");follow.disabled=!data.editable;
   follow.onclick=async()=>{
    if(!isActive()||follow.disabled)return;follow.disabled=true;followPanel.textContent="Preparing saved invoice follow-up…";
    try{
     const input={agencyId:agency.id},review=await call(endpoint,"POST",{...input,action:"manual-review"});
     if(!isActive()||!followPanel.isConnected)return;
     followPanel.replaceChildren(el("p","Registered agency: "+agency.name+" · "+review.whatsapp),manualWhatsAppControls(document,{body:review.body,number:review.whatsapp}),manualStatusControls(document,{review,onMark:action=>call(endpoint,"POST",{...input,action,reviewKey:review.reviewKey})}));
    }catch(e){if(isActive())followPanel.textContent=e.message;}
    finally{if(isActive())follow.disabled=!data.editable;}
   };
   details.append(g.wrap,add,totals,save,message,follow,followPanel);panel.append(details);update();
  }
 }
 open.onclick=load;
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
 mountAgencyBills(host,{call,eventId:data.eventId,active});
}
export async function mountDepartmentStaffing({host,eventId,mode,call,active,onSaved=()=>{},addChefOnOpen=false}){
 const endpoint="/api/ops/department-staffing/"+encodeURIComponent(eventId)+"/"+mode;
 const status=el("p","Loading staffing…");status.setAttribute("role","status");host.replaceChildren(status);
 let data;try{data=await call(endpoint);}catch(e){if(active())status.textContent=e.message;return;}
 if(!active())return;
 if(mode==="finance"){financeView(host,data,{call,endpoint,active});return;}
 let rows=structuredClone(data.plan?.rows||[]),editable=data.editable===true,ack=!!data.plan?.legacyAcknowledged,busy=false,dirty=false;
 const suggestedShift=data.suggestedPayShift==="Double"?"Double":"Single";
 const planStatus=el("p","Status: "+(data.plan?.status||"Not planned"));
 const {wrap,body}=grid(["Role","Qty","Agency (Porter only)","Named staff","Pay shift","Driver",""]);
 const check=input("checkbox","","Legacy Kitchen staffing reviewed");check.checked=ack;const review=el("label"," Legacy Kitchen staffing reviewed");review.prepend(check);check.onchange=()=>{ack=check.checked;dirty=true;};
 const add=button("+ Add Chef"),addPorter=button("+ Porter"),save=button("Save Kitchen Staffing"),confirm=button("Confirm Kitchen Staffing");add.dataset.addKitchenChef="";
 const mail=button("Email staffing"),whatsapp=button("WhatsApp · manual"),mailPanel=el("div");
 const actions=el("div");actions.className="ops-work-actions";actions.append(add,addPorter,save,confirm);
 const extraPanel=el("div");
 const draw=()=>{
  body.replaceChildren();
  extraPanel.replaceChildren();
  for(const x of data.financeExtraDemand||[]){const remaining=x.quantity-rows.filter(r=>r.financeExtraId===x.extraId).reduce((n,r)=>n+r.quantity,0),line=el("div"),apply=button("Add "+remaining+" · "+x.key.slice(6));line.append(el("span",x.name+" · "+x.quantity+" · "+x.status+" "),apply);apply.disabled=!editable||busy||x.status!=="Confirmed"||remaining<=0||(x.key==="staff:Chef"?remaining:1)+rows.length>100;apply.onclick=()=>{const role=x.key.slice(6);for(let i=0;i<(role==="Chef"?remaining:1);i++)rows.push({id:crypto.randomUUID(),role,quantity:role==="Chef"?1:remaining,agencyId:"",chefId:"",name:"",shift:suggestedShift,payBasis:"shift",financeExtraId:x.extraId,financeExtraRevision:x.revision});dirty=true;draw();};extraPanel.append(line);}

  for(const r of rows){
   const tr=body.insertRow();
   if(r.role==="Kitchen Porter"&&r.payBasis==="hourly"){
    const convert=button("Convert to shifts");convert.disabled=!editable||busy;
    convert.onclick=()=>{if(!window.confirm("Convert this agency headcount to a fixed shift? Original Finance snapshots are retained."))return;rows=rows.map(x=>x===r?{id:r.id,role:r.role,quantity:r.quantity,agencyId:r.agencyId||"",name:"",shift:"",payBasis:"shift",...(r.financeExtraId?{financeExtraId:r.financeExtraId,financeExtraRevision:r.financeExtraRevision}:{})}:x);dirty=true;draw();};
    for(const n of [r.role,r.quantity,(data.agencies||[]).find(a=>a.id===r.agencyId)?.name||r.agencyId,r.name||"—","Legacy hourly · "+[r.start,r.finish].filter(Boolean).join("–"),"—",convert])cell(tr,n);
    continue;
   }
   const role=select(roles.map(x=>[x,x]),r.role),qty=input("number",r.quantity,"Quantity"),name=input("text",r.name,"Name / reference"),start=input("time",r.start,"Reporting time"),finish=input("time",r.finish,"Finish time"),pause=input("number",r.breakMinutes,"Break minutes"),remove=button("Remove");
   role.setAttribute("aria-label","Kitchen role");qty.min="1";qty.max="1000";qty.step="1";pause.min="0";pause.max="1440";pause.step="1";
   const agency=select([["","Select Porter agency"],...(data.agencies||[]).filter(a=>a.roles.includes(r.role)&&(a.active!==false||a.id===r.agencyId)).map(a=>[a.id,a.name+(a.active===false?" · Inactive":"")])],r.agencyId);
   agency.setAttribute("aria-label","Agency");
   if(r.agencyId&&!agency.value){const old=el("option","Unavailable agency — review");old.value=r.agencyId;agency.append(old);agency.value=r.agencyId;}
   const chef=r.role==="Chef",shift=select([["","Select shift"],["Single","Single"],["Double","Double"]],r.shift||"");
   shift.setAttribute("aria-label","Pay shift");
   const profileList=chef?data.chefs||[]:data.porters||[],profileKey=chef?"chefId":"porterId";
   const profile=select([["",chef?"Select Chef name":"Select independent Porter"],...profileList.filter(p=>p.active!==false||p.id===r[profileKey]).map(p=>[p.id,p.name+(p.active===false?" · Inactive":"")])],r[profileKey]||"");
   profile.setAttribute("aria-label",chef?"Chef name":"Independent Porter name");
   if(!chef&&r.porterId&&!profile.value){const unavailable=el("option","Unavailable Porter — review");unavailable.value=r.porterId;profile.append(unavailable);profile.value=r.porterId;}
   if(chef&&(r.agencyId||r.quantity!==1||r.chefId&&!profile.value||!r.chefId&&r.name)){
    const old=el("option","Existing assignment — select named Chef");old.value="";profile.options[0].textContent=old.textContent;profile.value="";
   }
   profile.onchange=()=>{delete r.travelAgreed;r[profileKey]=profile.value;r.name=profileList.find(p=>p.id===profile.value)?.name||"";if(profile.value||chef){r.agencyId="";r.quantity=1;}dirty=true;draw();};
   role.onchange=()=>{delete r.travelAgreed;r.role=role.value;r.agencyId="";r.chefId="";r.porterId="";r.name="";r.quantity=1;r.shift=suggestedShift;r.payBasis="shift";r.start="";r.finish="";r.breakMinutes=0;dirty=true;draw();};
   const travel=input("checkbox","","Driver · Travel Agreed · "+(r.name||"Chef"));
   travel.checked=r.travelAgreed===true;
   travel.disabled=!editable||busy||!travel.checked&&(!chef||!profileList.some(p=>p.id===r.chefId&&p.canDrive&&p.active!==false));
   travel.title="One approved Chef per event. Changing Driver saves this draft and updates Van Schedule.";
   travel.onchange=()=>{
    if(data.plan?.status==="confirmed"&&!window.confirm("Changing Driver saves this plan as a draft. Confirm staffing again after reviewing. Continue?")){travel.checked=r.travelAgreed===true;return;}
    if(travel.checked)for(const row of rows)delete row.travelAgreed;
    if(travel.checked)r.travelAgreed=true;else delete r.travelAgreed;
    dirty=true;void submit("draft",true);
   };
   shift.onchange=()=>{r.shift=shift.value;dirty=true;};
   for(const [n,key,numeric] of [[qty,"quantity",true],[agency,"agencyId",false],[name,"name",false],[start,"start",false],[finish,"finish",false],[pause,"breakMinutes",true]])n.oninput=()=>{r[key]=numeric?Number(n.value):n.value;dirty=true;};
   agency.onchange=()=>{r.agencyId=agency.value;r.porterId="";r.name="";dirty=true;draw();};
   remove.onclick=()=>{rows=rows.filter(x=>x!==r);dirty=true;draw();};
   for(const n of [role,qty,agency,name,profile,shift,start,finish,pause,remove])n.disabled=!editable||busy;
   if(r.porterId)qty.disabled=true;
   if(r.financeExtraId){role.disabled=qty.disabled=remove.disabled=true;if(r.quantity>1)profile.disabled=true;const x=(data.financeExtraDemand||[]).find(x=>x.extraId===r.financeExtraId);const label=el("span",x&&x.revision===r.financeExtraRevision?"Finance extra":"Finance extra · review source change");tr.title=label.textContent;}
   for(const n of [role,chef||r.porterId?"1":qty,chef?"—":agency,profile,shift,chef?travel:"—",remove])cell(tr,n);
  }
  addPorter.disabled=add.disabled=save.disabled=confirm.disabled=check.disabled=!editable||busy;
  mail.disabled=whatsapp.disabled=!editable||busy||dirty||data.plan?.status!=="confirmed";
 };
 const appendRole=role=>{if(rows.length>=100)return;rows.push({id:crypto.randomUUID(),role,quantity:1,agencyId:"",chefId:"",porterId:"",name:"",shift:suggestedShift,payBasis:"shift"});dirty=true;draw();};
 add.onclick=()=>appendRole("Chef");addPorter.onclick=()=>appendRole("Kitchen Porter");
 const submit=async (value,driverChange=false)=>{
  if(!active()||busy||!editable)return;
  if(value==="confirmed"&&!window.confirm("Confirm Kitchen staffing for this event?"))return;
  busy=true;draw();status.textContent="Saving…";
  try{const result=await call(endpoint,"POST",{expectedRevision:data.plan?.revision||0,planningRevision:data.planningRevision,status:value,rows,legacyAcknowledged:ack});
   if(!active())return;data={...data,...result};rows=structuredClone(result.plan.rows);dirty=false;planStatus.textContent="Status: "+result.plan.status;void Promise.resolve(onSaved(result.plan)).catch(()=>{});status.textContent=[driverChange?"Driver saved · Van Schedule updated.":"Kitchen staffing "+(value==="confirmed"?"confirmed.":"saved."),...(result.mailOutcomes||[]).map(x=>x.status+": "+x.message)].join(" | ");
  }catch(e){if(active())status.textContent=e.message+" · Review before retrying.";}
  finally{busy=false;if(active())draw();}
 };
 save.onclick=()=>submit("draft");confirm.onclick=()=>submit("confirmed");
 whatsapp.onclick=async()=>{
  if(!active()||dirty||busy||whatsapp.disabled)return;
  const path=endpoint+"/mail",base={kind:"staffing",department:"kitchen",eventIds:[eventId]};
  whatsapp.disabled=true;mailPanel.textContent="Preparing confirmed Kitchen staffing…";
  try{const review=await call(path,"POST",{...base,action:"manual-review"});if(!active()||dirty)return;
   mailPanel.replaceChildren(...(review.warnings||[]).map(x=>el("p",x)));
   for(const draft of review.drafts||[]){const section=el("section");section.append(el("h4",draft.label),manualWhatsAppControls(document,{subject:draft.subject,body:draft.body,number:draft.whatsapp}),manualStatusControls(document,{review:draft,onMark:action=>{if(!active()||dirty)throw Error("Save and confirm staffing before reviewing again.");return call(path,"POST",{...base,action,recipientId:draft.id,reviewKey:draft.reviewKey});}}));mailPanel.append(section);}
   if(!review.drafts?.length)mailPanel.append(el("p","No registered WhatsApp recipients available."));
  }catch(e){if(active())mailPanel.textContent=e.message;}finally{if(active())whatsapp.disabled=!editable||dirty||data.plan?.status!=="confirmed";}
 };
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
 host.replaceChildren(el("h3","Kitchen Staffing"),el("p","Chef: named profile. Porter: agency and quantity or named independent profile. Single / Double shifts only for new allocations."),planStatus);
 if(data.legacyReviewRequired||data.plan?.legacyAcknowledged)host.append(legacyView(data.legacy),review);
 const optional=el("section");optional.append(el("h4","Staffing communication · Chef / Kitchen Porter"),el("p","Confirm saved staffing first. Email and manual WhatsApp are optional."),mail,whatsapp,mailPanel);host.append(extraPanel,wrap,actions,status,optional);draw();host.hasUnsavedStaffing=()=>dirty;if(addChefOnOpen&&editable)appendRole("Chef");
}

const xmlEscape=v=>String(v??"").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
export function weeklyLabourSheets(data){
 const heads=["Quantity","Planned hours","Known planned GBP","Draft actual GBP","Finalised actual GBP","Unpriced rows","Unrecorded rows"];
 const values=r=>[r.quantity,r.plannedMinutes/60,r.plannedPence/100,r.draftActualPence/100,r.finalActualPence/100,r.unpricedRows,r.unrecordedRows];
 return [
  {name:"Weekly summary",rows:[["Week commencing",data.week],["Known amounts only; draft and finalised actual are separate. Stale drafts excluded."],["Department",...heads],...Object.entries(data.departments).map(([k,r])=>[k==="kitchen"?"Kitchen":"Operations",...values(r)]),["Weekly total",...values(data.total)]]},
  {name:"Events",rows:[["Date","Venue","Event","Attendance status","Review required",...heads,"Warnings"],...data.events.map(e=>[e.date,e.venue,e.title,e.status,e.reviewRequired?"Yes":"No",...values(e),(e.warnings||[]).join("; ")])]},
  {name:"Agency and individual",rows:[["Department","Agency / person (saved label)","Role",...heads],...data.groups.map(r=>[r.department,r.name,r.role,...values(r)])]}
 ];
}
export function weeklyLabourWorkbook(data){
 return sheetWorkbook(weeklyLabourSheets(data));
}
export function sheetWorkbook(sheets){
 const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main",rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
 const entries={
  "[Content_Types].xml":'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+sheets.map((s,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")+'</Types>',
  "_rels/.rels":'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  "xl/workbook.xml":'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+sheets.map((s,i)=>'<sheet name="'+xmlEscape(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+'</sheets></workbook>',
  "xl/_rels/workbook.xml.rels":'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+sheets.map((s,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join("")+'</Relationships>'
 };
 for(const [i,s] of sheets.entries())entries["xl/worksheets/sheet"+(i+1)+".xml"]='<worksheet xmlns="'+ns+'"><sheetData>'+s.rows.map((r,j)=>'<row r="'+(j+1)+'">'+r.map((v,k)=>{
  const ref=String.fromCharCode(65+k)+(j+1);
  return typeof v==="number"&&Number.isFinite(v)?'<c r="'+ref+'"><v>'+v+'</v></c>':'<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+xmlEscape(v)+'</t></is></c>';
 }).join("")+'</row>').join("")+'</sheetData></worksheet>';
 return new Blob([zipStored(entries)],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
}
export function weeklyLabourPrintMarkup(data){
 const sheets=weeklyLabourSheets(data);
 return '<!doctype html><html><head><meta charset="utf-8"><title>Weekly Labour '+xmlEscape(data.week)+'</title><style>@page{size:A4 landscape;margin:10mm}body{font:11px Arial;color:#111}h1{font-size:18px}h2{font-size:14px}table{border-collapse:collapse;width:100%;margin-bottom:16px}td,th{border-bottom:1px solid #ccc;padding:5px;text-align:left;overflow-wrap:anywhere}th{background:#eee}thead{display:table-header-group}tr{break-inside:avoid}@media print{button{display:none}}</style></head><body><h1>Ragasaan · Weekly Staffing &amp; Labour Payments</h1><p>Week commencing '+xmlEscape(data.week)+' · Known amounts only. Stale drafts excluded; finalised snapshots retained. Not a ledger payment instruction.</p>'+sheets.map((s,i)=>{
 const rows=i===0?s.rows.slice(2):s.rows;
 return '<h2>'+xmlEscape(s.name)+'</h2><table><thead><tr>'+rows[0].map(v=>'<th>'+xmlEscape(v)+'</th>').join("")+'</tr></thead><tbody>'+rows.slice(1).map(r=>'<tr>'+r.map(v=>'<td>'+xmlEscape(typeof v==="number"&&!Number.isInteger(v)?v.toFixed(2):v)+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
 }).join("")+'</body></html>';
}
export async function mountWeeklyFinanceLabour({host,week,scope=null,call,active}){
 const url="/api/ops/finance/labour-week?"+(scope?new URLSearchParams(scope).toString():"week="+encodeURIComponent(week));
 const heading=el("h3","Weekly staffing & labour payments"),status=el("p","Loading weekly labour costs…");host.replaceChildren(heading,status);
 const refresh=async()=>{
  const data=await call(url);if(!active())return;
  const money=n=>"£"+(n/100).toFixed(2),heads=["Qty","Hours","Known planned","Draft actual","Finalised actual","Review rows"];
  const values=r=>[r.quantity,(r.plannedMinutes/60).toFixed(2),money(r.plannedPence),money(r.draftActualPence),money(r.finalActualPence),r.unpricedRows+" unpriced / "+r.unrecordedRows+" unrecorded"];
  const draw=(labels,rows)=>{const {wrap,body}=grid([...labels,...heads]);for(const [keys,r] of rows){const tr=body.insertRow();[...keys,...values(r)].forEach(x=>cell(tr,x));}return wrap;};
  const totals=draw(["Department"],[...Object.entries(data.departments).map(([k,r])=>[[k==="kitchen"?"Kitchen":"Operations"],r]),[["Weekly total"],data.total]]);
  const events=draw(["Date","Event / venue","Attendance status"],data.events.map(e=>[[e.date,e.venue+" · "+e.title,e.status+(e.reviewRequired?" · Review":"")],e]));
  const groups=draw(["Department","Agency / person (saved label)","Role"],data.groups.map(r=>[[r.department,r.name,r.role],r]));
  const detail=el("details");detail.append(el("summary","Agency / individual breakdown"),groups);
  const eventDetail=el("details");eventDetail.open=true;eventDetail.append(el("summary","Event-wise breakdown"),events);
  const reload=button("Refresh report");reload.onclick=()=>{reload.disabled=true;refresh().catch(e=>{if(active())status.textContent=e.message;}).finally(()=>reload.disabled=false);};
  status.textContent=(data.period?data.period.start+" – "+data.period.end:"Week commencing "+week)+" · "+data.events.length+" events. Known amounts only. Stale drafts excluded from actual pay; finalised snapshots retained.";
  const excel=button("Excel (.xlsx)"),pdf=button("Print / Save PDF");
  const fresh=async()=>{const next=await call(url);if(!active())throw Error("Report scope changed.");if(JSON.stringify(next)!==JSON.stringify(data))throw Error("Report changed. Refresh and review before exporting.");return next;};
  excel.onclick=async()=>{excel.disabled=true;try{const next=await fresh(),blob=weeklyLabourWorkbook(next),url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="Ragasaan-Labour-"+(next.period?.start||week)+".xlsx";host.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}catch(e){if(active())status.textContent=e.message;}finally{excel.disabled=false;}};
  pdf.onclick=async()=>{const popup=window.open("","_blank");if(!popup){status.textContent="Allow pop-ups to print the report.";return;}popup.opener=null;pdf.disabled=true;try{const next=await fresh();popup.document.write(weeklyLabourPrintMarkup(next));popup.document.close();const print=popup.document.createElement("button");print.textContent="Print / Save PDF";print.onclick=()=>popup.print();popup.document.body.prepend(print);}catch(e){popup.close();if(active())status.textContent=e.message;}finally{pdf.disabled=false;}};
  host.replaceChildren(heading,status,reload,excel,pdf,totals,eventDetail,detail);
 };
 await refresh();
}
