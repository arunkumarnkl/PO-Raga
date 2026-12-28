import {COMMUNICATION_MODES} from "./communication-preferences.mjs";
import {normalizeWhatsApp,whatsappContact,whatsappAnchor} from "./whatsapp-contact.mjs";
// Staff directory management, using existing master records and a narrow API.
export async function mountStaffProfiles({root,call,active,onSaved=()=>{},ratesPanel=false,title="Staff Profiles"}){
 root.classList.add("staff-directory-inline");
 const endpoint="/api/planning/staff-profiles";
 const el=(tag,text)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=String(text);return x;};
 const button=(label,fn)=>{const b=el("button",label);b.type="button";b.className="secondary";b.onclick=fn;return b;};
 const select=(values,value)=>{const s=el("select");for(const entry of values){const [k,label]=Array.isArray(entry)?entry:[entry,entry];const o=el("option",label);o.value=k;s.append(o);}s.value=value??"";return s;};
 const input=(type,value)=>{const n=el("input");n.type=type;n.value=value??"";return n;};
 const field=(parent,label,n)=>{const l=el("label",label+" ");l.append(n);(parent.fieldCell?.(label)||parent).append(l);return n;};
 const money=v=>v===""||v==null||!Number.isFinite(Number(v))?"—":new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(Number(v));
 let data,busy=false,editingRow=null;
 const search=input("search",""),filter=select(["All profiles","Agencies","Chef","Kitchen Porter","Event Manager","Driver","Planner","Independent","Duplicates","Inactive","Deleted"],"All profiles");
 search.placeholder="Search name, agency or role";search.setAttribute("aria-label","Search staff profiles");filter.setAttribute("aria-label","Staff profile category");
 const bar=el("div");bar.className="ops-work-actions";
 const editor=el("section"),grid=el("div"),note=el("p");
 editor.className="ops-work-panel";editor.hidden=true;grid.className="ops-work-grid";note.setAttribute("role","status");
 const iconButton=(symbol,label,fn)=>{const b=button(symbol,fn);b.title=label;b.setAttribute("aria-label",label);return b;};

 grid.className="staff-inline-grid";
 const reload=button("↻",()=>load());reload.title="Reload Staff Profiles";reload.setAttribute("aria-label","Reload Staff Profiles");
 bar.append(el("h2",title),filter,search,reload);
 const mileage=el("div");mileage.hidden=!ratesPanel;
 root.replaceChildren(bar,note,mileage,editor,grid);
 function drawMileage(){
  if(!ratesPanel)return;
  const choices=[["","Choose agency, manager or staff"]];
  for(const [kind,list] of [["agency",data.teams],["staff",data.staffRecords]]){
   for(const p of list||[]){
    if(p.active===false||p.archived)continue;
    choices.push([kind+":"+p.id,(kind==="agency"?"Agency":p.role||"Staff")+" · "+p.name]);
    for(const m of p.managerProfiles||[])if(m.active!==false&&!m.archived)choices.push(["manager:"+p.id+":"+m.id,"Manager · "+m.name+" · "+p.name]);
   }
  }
  const box=el("fieldset");box.append(el("legend","Travel per vehicle"));
  box.style.cssText="display:flex;align-items:end;gap:10px;flex-wrap:wrap;border:1px solid #b2984e";
  const owner=field(box,"Travel profile",select(choices,""));
  const number=(name,step,max)=>{const n=field(box,name,input("number",""));n.min=0;n.max=max;n.step=step;n.required=true;n.style.width="7em";return n;};
  const rate=number("£ per mile",0.01,100),free=number("Free miles per trip",0.1,1000),min=number("Minimum £ per trip",0.01,10000);
  const message=el("p");message.setAttribute("role","status");
  const save=button("Save mileage",()=>commit(false)),clear=button("Clear default",()=>commit(true));
  box.append(save,clear);mileage.replaceChildren(box,message);
  owner.onchange=()=>{
   const p=data.travelRates?.[owner.value];rate.value=p?p.rate/100:"";free.value=p?p.free/10:0;min.value=p?p.minimum/100:0;
   clear.disabled=!p;save.disabled=!owner.value;
   message.textContent="Changes apply to new journeys. Use Rate history below for pay and driver allowances.";
  };
  owner.onchange();
  async function commit(reset){
   if(busy||!active()||!owner.value)return;
   if(editingRow){message.textContent="Finish editing the profile first.";return;}
   if(!reset&&![rate,free,min].every(n=>n.reportValidity()))return;
   const profileId=owner.value,policy=reset?null:{rate:Math.round(rate.value*100),free:Math.round(free.value*10),minimum:Math.round(min.value*100)};
   busy=true;save.disabled=clear.disabled=true;
   try{
    const result=await call(endpoint,"POST",{action:"set-mileage",revision:data.revision,profileId,rate:policy});
    if(!active())return;data=result;owner.value=profileId;owner.onchange();message.textContent=reset?"Mileage default cleared.":"Mileage default saved.";await onSaved();
   }catch(e){if(active()){owner.onchange();message.textContent=e.message;}}
   finally{busy=false;}
  }
 }
 function setBusy(v){busy=v;for(const b of grid.querySelectorAll("button"))b.disabled=v||!!editingRow&&!editingRow.contains(b);search.disabled=filter.disabled=reload.disabled=v||!!editingRow;}
 async function load(){
  if(busy||!active())return;
  setBusy(true);note.textContent="Loading Staff Profiles…";editor.hidden=true;
  let phase="request";
  try{const result=await call(endpoint);if(!active())return;
   if(!Array.isArray(result.staffRecords)||!Array.isArray(result.teams))throw Error("STAFF_DIRECTORY_RESPONSE_INVALID");
   phase="render";data=result;render();
   note.textContent=result.staffRecords.length+" staff · "+result.teams.length+" agencies. Existing profiles retain their IDs and legacy baseline rates. Use Rate history for dated changes.";
   if(!result.staffRecords.length&&!result.teams.length)note.textContent+=" No staff or agency records are stored in this environment.";
  }catch(e){if(active()){note.textContent=(phase==="render"?"Unable to display staff directory: ":"Unable to load staff directory: ")+(e.message||"Unknown error")+". Use Reload Staff Profiles to retry.";note.setAttribute("role","alert");}}
  finally{setBusy(false);}
 }
 async function save(directory){
  if(busy||!active())return;
  setBusy(true);
  try{const result=await call(endpoint,"POST",{revision:data.revision,staffRecords:directory.staffRecords,teams:directory.teams});if(!active())return;data=result;editor.hidden=true;editingRow=null;note.textContent="Staff profile saved.";render();onSaved(result);}
  catch(e){if(active())note.textContent=e.message;}
  finally{setBusy(false);}
 }
 function render(){
  if(!data||!active())return;
  if(mileage.dataset.revision!==String(data.revision)){drawMileage();mileage.dataset.revision=String(data.revision);}
  const rows=[...(data.teams||[]).map(t=>({id:t.id,name:t.name,kind:"agency",roles:t.roles||[],contact:t.mailGroup||"",active:t.active!==false,rate:t.hourlyRate,single:t.porterSingleShiftRate,double:t.porterDoubleShiftRate})),...(data.staffRecords||[]).map(p=>({id:p.id,name:p.name,kind:"staff",independent:!p.agency&&!p.agencyId,roles:[p.role,...(p.role==="Chef"&&p.canDrive?["Driver"]:[])],contact:[p.phone,p.email].filter(Boolean).join(" · "),active:p.active!==false,rate:p.rate,single:p.singleShiftRate,double:p.doubleShiftRate,allowance:p.drivingAllowancePence==null?null:p.drivingAllowancePence/100})),...(data.teams||[]).flatMap(t=>(t.managerProfiles||[]).map(p=>({id:p.id,parent:t.id,name:p.name,kind:"manager",roles:["Event Manager"],contact:t.name,active:t.active!==false&&p.active!==false,single:p.singleShiftRate,double:p.doubleShiftRate})))];
  const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  for(const row of rows){
   const p=findProfile(data,row.kind,row.id,row.parent),v=(p?.rateHistory||[]).filter(x=>x.effectiveDate<=today).sort((a,b)=>a.effectiveDate.localeCompare(b.effectiveDate)).at(-1)?.rates;
   if(!v)continue;
   const price=key=>v[key]==null?null:v[key]/100;
   if(Object.hasOwn(v,"hourlyPence"))row.rate=price("hourlyPence");
   if(Object.hasOwn(v,row.kind==="agency"?"porterSinglePence":"singlePence"))row.single=price(row.kind==="agency"?"porterSinglePence":"singlePence");
   if(Object.hasOwn(v,row.kind==="agency"?"porterDoublePence":"doublePence"))row.double=price(row.kind==="agency"?"porterDoublePence":"doublePence");
   if(Object.hasOwn(v,"drivingAllowancePence"))row.allowance=price("drivingAllowancePence");
  }
  const q=search.value.trim().toLowerCase(),kind=filter.value;
  const table=el("table");table.className="staff-inline-table";const cols=el("colgroup");
  for(const w of [15,12,16,9,10,6,6,6,7,6,7]){const c=el("col");c.style.width=w+"%";cols.append(c);}table.append(cols);
  const head=table.createTHead().insertRow(),body=table.createTBody(),labels=["Name","Role / type","Contact","WhatsApp","Communication","Hourly","Single","Double","Driving allowance","Status","Actions"];
  for(const label of labels)head.append(el("th",label));
  const dup=(data.audit?.duplicates||[]);
  const duplicateKeys=new Set(dup.flatMap(d=>d.profiles.map(p=>JSON.stringify([p.kind,p.parent||"",p.id]))));
  const addRow=body.insertRow();const addCell=addRow.insertCell();addCell.colSpan=11;
  const type=select([["staff","Staff"],["agency","Agency"]],kind==="Agencies"?"agency":"staff");type.setAttribute("aria-label","New profile type");type.style.maxWidth="150px";
  addCell.append(type,iconButton("+","Add selected profile type",()=>{if(editingRow)return;edit(type.value,null,null,addRow);}));

  for(const p of rows.filter(p=>{
   const source=findProfile(data,p.kind,p.id,p.parent),archived=source?.archived===true,duplicate=duplicateKeys.has(JSON.stringify([p.kind,p.parent||"",p.id]));
   return (kind==="Deleted"?archived:!archived&&(kind==="All profiles"||kind==="Inactive"&&!p.active||kind==="Duplicates"&&duplicate||kind==="Agencies"&&p.kind==="agency"||kind==="Independent"&&p.independent===true||p.roles.includes(kind)))&&[p.name,p.kind,p.contact,...p.roles].join(" ").toLowerCase().includes(q);
  }).sort((a,b)=>String(a.name).localeCompare(String(b.name)))){
   const tr=body.insertRow();
   for(const v of [p.name,p.kind==="agency"?"Agency · "+p.roles.join(", "):p.roles.join(" / "),p.contact||"—"])tr.insertCell().textContent=v;
   const profile=findProfile(data,p.kind,p.id,p.parent),linked=profile?.role==="Planner"?data.people?.find(x=>x.id===profile.plannerContactId):null;
   const number=whatsappContact(profile?.whatsapp,profile?.phone||linked?.phone),chat=tr.insertCell(),link=whatsappAnchor(document,number,p.name);if(link)chat.append(link);else chat.textContent="—";
   tr.insertCell().textContent=profile?.communicationMode||"Email";
   for(const v of [money(p.rate),money(p.single),money(p.double),money(p.allowance),p.active?"Active":"Inactive"])tr.insertCell().textContent=v;
   const actions=tr.insertCell(),wrap=el("div");wrap.className="staff-actions";actions.append(wrap);
   const source=findProfile(data,p.kind,p.id,p.parent);
   if(duplicateKeys.has(JSON.stringify([p.kind,p.parent||"",p.id]))){const flag=el("small","Possible duplicate");flag.className="staff-duplicate";flag.title="Same-name profile; compare contact, role and agency before deactivating.";tr.cells[0].append(flag);}
   if(source?.archived){tr.cells[9].textContent="Deleted";wrap.append(iconButton("↶","Restore deleted profile",()=>toggleStatus(p.kind,p.id,p.parent))); }
   else{
    wrap.append(iconButton("✎","Edit "+p.name,()=>edit(p.kind,p.id,p.parent,tr)),iconButton("◷","Rate history",()=>editRates(p.kind,p.id,p.parent,tr)),iconButton(source?.active===false?"↶":"⊘",source?.active===false?"Restore":"Deactivate",()=>toggleStatus(p.kind,p.id,p.parent)),iconButton("⌫","Delete (retain historical record)",()=>toggleStatus(p.kind,p.id,p.parent,true)));
    if(p.kind==="agency"&&p.active)wrap.append(iconButton("+","Add agency Event Manager",()=>{const row=body.insertRow(tr.sectionRowIndex+1);edit("manager",null,p.id,row);}));
   }
   [...tr.cells].forEach((td,i)=>td.dataset.label=labels[i]);
  }
  if(body.rows.length===1){const td=body.insertRow().insertCell();td.colSpan=11;td.textContent="No matching profiles.";}
  note.title=dup.length?dup.length+" potential duplicate pair(s); choose Duplicates in the filter.":"";
  if(dup.length){const review=el("p",dup.length+" potential duplicate pair(s) · use Duplicates filter to compare profiles.");review.className="staff-duplicate";grid.replaceChildren(review,table);}else grid.replaceChildren(table);
 }
 function findProfile(directory,kind,id,parent){
  return (kind==="staff"?directory.staffRecords:kind==="agency"?directory.teams:directory.teams?.find(t=>t.id===parent)?.managerProfiles)?.find(p=>p.id===id);
 }
 function toggleStatus(kind,id,parent,remove=false){
  if(busy||!data||!active())return;
  const directory=structuredClone({staffRecords:data.staffRecords||[],teams:data.teams||[]}),p=findProfile(directory,kind,id,parent);
  if(!p)return;
  if(editingRow)return;
  const restore=!remove&&p.active===false;
  if(!window.confirm((remove?"Delete ":restore?"Restore ":"Deactivate ")+p.name+"? Historical records and IDs will be retained."))return;
  p.active=restore;
  if(remove)p.archived=true;else if(restore)p.archived=false;
  void save(directory);
 }
 function editRates(kind,id,parent,recordRow){
  if(busy||!data||!active()||editingRow)return;
  const p=findProfile(data,kind,id,parent);if(!p||!recordRow?.isConnected)return;
  grid.querySelector("[data-staff-rate-row]")?.remove();
  const rateRow=recordRow.parentElement.insertRow(recordRow.sectionRowIndex+1);rateRow.dataset.staffRateRow="";const rateCell=rateRow.insertCell();rateCell.colSpan=11;
  const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const mapping=kind==="agency"?[["hourlyPence","Hourly","hourlyRate"],["porterSinglePence","Porter single","porterSingleShiftRate"],["porterDoublePence","Porter double","porterDoubleShiftRate"]]:kind==="manager"?[["singlePence","Single","singleShiftRate"],["doublePence","Double","doubleShiftRate"]]:[["hourlyPence","Hourly","rate"],["singlePence","Single","singleShiftRate"],["doublePence","Double","doubleShiftRate"],...(p.role==="Chef"?[["drivingAllowancePence","Driving allowance","drivingAllowancePence"]]:[])];
  const baseline=Object.fromEntries(mapping.map(([key,,prop])=>[key,p[prop]==null||p[prop]===""?null:Math.round(Number(p[prop])*(key==="drivingAllowancePence"?1:100))]));
  const history=[...(p.rateHistory||[])].sort((a,b)=>a.effectiveDate.localeCompare(b.effectiveDate));
  const table=el("table"),h=table.createTHead().insertRow(),body=table.createTBody();
  for(const name of ["Effective from",...mapping.map(x=>x[1]),"Status"])h.append(el("th",name));
  const version=history.filter(x=>x.effectiveDate<=today).at(-1);
  for(const row of [{effectiveDate:"Legacy · date unknown",rates:baseline},...history]){
   const tr=body.insertRow();
   for(const value of [row.effectiveDate,...mapping.map(([key])=>row.rates[key]==null?"—":money(row.rates[key]/100)),row.effectiveDate.startsWith("Legacy")?(version?"Previous":"Baseline"):row.effectiveDate>today?"Scheduled":row===version?"Current":"Previous"])tr.insertCell().textContent=value;
  }
  const scroll=el("div");scroll.className="ops-work-grid";scroll.append(table);
  const box=el("div");box.className="ops-work-tools";const date=field(box,"Effective from",input("date",today));date.min=today;
  const last=history.at(-1)?.rates||baseline;
  const entries=mapping.map(([key,label])=>{const n=field(box,label+" (£)",input("number",last[key]==null?"":(last[key]/100).toFixed(2)));n.min="0";n.step=".01";return [key,n];});
  const commit=button("Add new rate",async()=>{
   if(busy||!active())return;
   if(!date.value){note.textContent="Choose an effective date.";return;}
   const rates={};
   for(const [key,n] of entries){
    if(n.value!==""&&!/^\d+(\.\d{1,2})?$/.test(n.value)){note.textContent="Use nonnegative amounts with up to two decimal places.";return;}
    rates[key]=n.value===""?null:Math.round(Number(n.value)*100);
   }
   setBusy(true);commit.disabled=true;
   try{const result=await call(endpoint,"POST",{action:"append-rate",kind,profileId:id,parentId:parent||"",revision:data.revision,effectiveDate:date.value,rates});if(!active())return;data=result;note.textContent="New dated rate saved.";render();onSaved(result);}
   catch(e){if(active())note.textContent=e.message;}
   finally{setBusy(false);commit.disabled=false;}
  });
  rateCell.append(el("strong",p.name+" · Rate history"),el("p","Historical rates are preserved. Choose today or a future date after the most recently scheduled rate."),scroll,box,commit,iconButton("×","Close rate history",()=>rateRow.remove()));
 }
 function edit(kind,id,parent,tr){
  if(busy||!data||!active()||editingRow||!tr)return;
  const directory=structuredClone({staffRecords:data.staffRecords||[],teams:data.teams||[]});
  const team=directory.teams.find(t=>t.id===parent);
  if(team)team.managerProfiles??=[];
  const records=kind==="agency"?directory.teams:kind==="manager"?team?.managerProfiles:directory.staffRecords;
  if(!records)return;
  const old=id?records.find(r=>r.id===id):null;if(id&&!old)return;
  const p=old||{id:crypto.randomUUID(),name:""};
  grid.querySelector("[data-staff-rate-row]")?.remove();editingRow=tr;tr.dataset.staffEditing="";editor.hidden=true;tr.replaceChildren();
  const labels=["Name","Role / type","Contact","WhatsApp","Communication","Hourly","Single","Double","Driving allowance","Status","Actions"];
  const cells=labels.map(label=>{const td=tr.insertCell();td.dataset.label=label;return td;});
  const box=el("div");
  box.fieldCell=label=>cells[label==="Name"?0:label==="Role"||label==="Linked Ragasaan Team contact"||label==="Can drive"?1:/^(Phone|Email|Agency email|Assigned vehicle|Licence expiry)/.test(label)?2:label==="WhatsApp number"?3:/^(Communication|WhatsApp permission)/.test(label)?4:/Hourly/.test(label)?5:/single/i.test(label)?6:/double/i.test(label)?7:/allowance/i.test(label)?8:1];
  if(kind!=="staff")cells[1].append(el("strong",kind==="agency"?"Agency":"Agency Event Manager · "+(team?.name||"")));
  cells[9].textContent=old?.active===false?"Inactive":"Active";
  search.disabled=filter.disabled=true;
  for(const b of grid.querySelectorAll("button"))if(!tr.contains(b))b.disabled=true;
  note.textContent="Edit the highlighted row and save using ✓.";
  const name=field(box,"Name",input("text",p.name));name.maxLength=90;
  const whatsapp=field(box,"WhatsApp number",input("tel",p.whatsapp||""));whatsapp.maxLength=45;whatsapp.placeholder="+44… (optional)";
  const communication=field(box,"Communication",select(COMMUNICATION_MODES,p.communicationMode||"Email"));
  const optIn=field(box,"WhatsApp permission recorded",select([["no","No"],["yes","Yes"]],p.whatsappOptIn===true?"yes":"no"));
  let seats,fare,threshold,method,role,phone,email,planner,canDrive,vehicle,licence,allowance,roleChecks=[];
  const payFields=[];
  const pay=(key,label,divisor=1)=>{const n=field(box,label,input("number",p[key]==null||p[key]===""?"":Number(p[key])/divisor));n.min="0";n.step=".01";n.disabled=!!old;payFields.push({key,n,divisor});return n;};
  if(kind==="agency"){
   seats=field(box,"Staff per vehicle (excluding driver)",input("number",p.vehicleSeats??5));
   seats.min=1;seats.max=100;seats.step=1;
   fare=field(box,"Transport £ per vehicle · round trip",input("number",p.vehiclePence==null?"":p.vehiclePence/100));
   threshold=field(box,"One-way pay above miles (or over 60 min)",input("number",p.travelThreshold??30));
   threshold.min=0;threshold.max=2000;threshold.step="0.1";threshold.placeholder="Default 30";
   method=field(box,"Travel pay outside Greater London",select([["pending","Awaiting management decision"],["full","Full one-way time at hourly rate"],["excess","Only minutes over 60 at hourly rate"],["none","No additional travel pay"]],p.travelMethod||"pending"));
   fare.placeholder="Unpriced";fare.min=0;fare.step="0.01";fare.max=100000;
   email=field(box,"Agency email group",input("text",p.mailGroup||""));
   const roles=el("fieldset");roles.append(el("legend","Roles supplied"));
   for(const r of [...new Set([...(data.agencyRoles||[]),...(p.roles||[])])]){const n=input("checkbox","");n.checked=(p.roles||[]).includes(r);field(roles,r,n);roleChecks.push([r,n]);}
   cells[1].append(roles);pay("hourlyRate","Hourly £");pay("porterSingleShiftRate","Porter single £");pay("porterDoubleShiftRate","Porter double £");
  }else if(kind==="manager"){
   pay("singleShiftRate","Single shift £");pay("doubleShiftRate","Double shift £");
  }else{
   role=field(box,"Role",select(["",...new Set([...(data.roles||[]),...(p.role?[p.role]:[])])],p.role||""));
   if(old)role.disabled=true;
   phone=field(box,"Phone",input("tel",p.phone||""));email=field(box,"Email",input("email",p.email||""));
   planner=field(box,"Linked Ragasaan Team contact",select([["","Select contact"],...(data.people||[]).map(x=>[x.id,x.name])],p.plannerContactId||""));
   if(old)planner.disabled=true;
   pay("rate","Hourly £");pay("singleShiftRate","Single shift £");pay("doubleShiftRate","Double shift £");
   canDrive=field(box,"Can drive",select([["no","No"],["yes","Yes"]],p.role==="Driver"||p.canDrive?"yes":"no"));
   allowance=pay("drivingAllowancePence","Chef driving allowance £",100);
   vehicle=field(box,"Assigned vehicle",input("text",p.vehicle||""));
   licence=field(box,"Licence expiry",input("date",p.licenceExpiry||""));
   const toggle=()=>{const driver=role.value==="Chef"||role.value==="Driver";for(const n of [canDrive,allowance,vehicle,licence])n.parentElement.hidden=!driver;canDrive.disabled=role.value==="Driver";if(role.value==="Driver")canDrive.value="yes";allowance.disabled=!!old||role.value!=="Chef";planner.parentElement.hidden=role.value!=="Planner";};
   role.onchange=toggle;toggle();
  }
  const commit=button("Save & Sync",()=>{
   if(!name.value.trim()){note.textContent="Enter a profile name.";return;}
   const number=normalizeWhatsApp(whatsapp.value);if(number===null){note.textContent="Enter a valid UK mobile or international WhatsApp number.";return;}
   p.name=name.value.trim();p.whatsapp=number;p.communicationMode=communication.value;p.whatsappOptIn=optIn.value==="yes";
   if(kind==="agency"){if(!threshold.checkValidity()||!seats.value||!seats.checkValidity()||!fare.checkValidity()){note.textContent="Check vehicle capacity and transport price.";return}
    p.travelMethod=method.value;p.travelThreshold=threshold.value===""?30:Number(threshold.value);p.vehicleSeats=Number(seats.value);p.vehiclePence=fare.value===""?null:Math.round(Number(fare.value)*100);p.mailGroup=email.value.trim();p.roles=roleChecks.filter(([,n])=>n.checked).map(([r])=>r);if((p.managerProfiles||[]).length&&!p.roles.includes("Event Manager"))p.roles.push("Event Manager");p.managerProfiles??=[];p.managers??=[];if(!p.roles.length){note.textContent="Select at least one agency role.";return;}}
   if(kind==="manager"&&!(team.roles||[]).includes("Event Manager"))team.roles=[...(team.roles||[]),"Event Manager"];
   if(kind==="staff"){
    if(!role.value){note.textContent="Select a role.";return;}
    p.role=role.value;p.phone=phone.value.trim();p.email=email.value.trim();
    if(p.role==="Planner"){if(!planner.value){note.textContent="Link the Planner to a Ragasaan Team contact.";return;}p.plannerContactId=planner.value;}
    if(p.role==="Chef"||p.role==="Driver"){p.canDrive=p.role==="Driver"||canDrive.value==="yes";p.vehicle=vehicle.value.trim();p.licenceExpiry=licence.value;}
    if(!old){p.agency="";p.agencyId="";p.active=true;}
   }
   for(const {key,n,divisor} of payFields){if(n.disabled)continue;if(n.value!==""&&(!Number.isFinite(Number(n.value))||Number(n.value)<0)){note.textContent="Enter valid pay rates.";return;}p[key]=n.value===""?(divisor===100?null:""):Math.round(Number(n.value)*100)*divisor/100;}
   if(!old&&!records.some(r=>r.id===p.id))records.push(p);
   void save(directory);
  });
  commit.textContent="✓";commit.title="Save & Sync";commit.setAttribute("aria-label","Save & Sync");
  const actions=el("div");actions.className="staff-actions";actions.append(commit,iconButton("×","Cancel profile edits",()=>{editingRow=null;note.textContent="";search.disabled=filter.disabled=false;render();}));cells[10].append(actions);name.focus();
 }
 search.oninput=()=>{if(!editingRow)render();};filter.onchange=()=>{if(!editingRow)render();};await load();
}

export function mountRateSettings(container,call,valid){
 container.querySelector("[data-rate-settings]")?.remove();
 const box=document.createElement("details"),label=document.createElement("summary"),root=document.createElement("div");
 box.dataset.rateSettings="";box.style.cssText="padding:10px;border:2px solid #b59a50;margin:8px 0;background:#fffdf5";
 label.textContent="Staff, agency, manager & driver rates";label.style.cssText="cursor:pointer;font-weight:bold";
 box.append(label,root);container.prepend(box);
 const active=()=>valid()&&box.isConnected&&box.open;
 box.ontoggle=()=>{
  if(!active()){root.replaceChildren();return;}
  void mountStaffProfiles({root,call,active,ratesPanel:true,title:"Pay & mileage settings",onSaved:()=>{if(typeof BroadcastChannel==="function"){const c=new BroadcastChannel("ragasaan-workspace-updates");c.postMessage("staff-directory-saved");c.close();}}}).catch(e=>{if(active())root.textContent=e.message;});
 };
}
