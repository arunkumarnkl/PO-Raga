import {COMMUNICATION_MODES} from "./communication-preferences.mjs";
import {normalizeWhatsApp,whatsappContact,whatsappAnchor} from "./whatsapp-contact.mjs";
// Staff directory management, using existing master records and a narrow API.
export async function mountStaffProfiles({root,call,active}){
 const endpoint="/api/planning/staff-profiles";
 const el=(tag,text)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=String(text);return x;};
 const button=(label,fn)=>{const b=el("button",label);b.type="button";b.className="secondary";b.onclick=fn;return b;};
 const select=(values,value)=>{const s=el("select");for(const entry of values){const [k,label]=Array.isArray(entry)?entry:[entry,entry];const o=el("option",label);o.value=k;s.append(o);}s.value=value??"";return s;};
 const input=(type,value)=>{const n=el("input");n.type=type;n.value=value??"";return n;};
 const field=(parent,label,n)=>{const l=el("label",label+" ");l.append(n);parent.append(l);return n;};
 const money=v=>v===""||v==null||!Number.isFinite(Number(v))?"—":new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(Number(v));
 let data,busy=false;
 const search=input("search",""),filter=select(["All profiles","Agencies","Chef","Kitchen Porter","Event Manager","Driver","Planner","Independent"],"All profiles");
 search.placeholder="Search name, agency or role";search.setAttribute("aria-label","Search staff profiles");filter.setAttribute("aria-label","Staff profile category");
 const bar=el("div");bar.className="ops-work-actions";
 const editor=el("section"),grid=el("div"),note=el("p");
 editor.className="ops-work-panel";editor.hidden=true;grid.className="ops-work-grid";note.setAttribute("role","status");
 const refresh=button("Refresh",()=>load()),add=button("+ Staff",()=>edit("staff")),agencyAdd=button("+ Agency",()=>edit("agency"));
 bar.append(el("h2","Staff Profiles"),filter,search,add,agencyAdd,refresh);
 root.replaceChildren(bar,note,editor,grid);
 function setBusy(v){busy=v;for(const b of [refresh,add,agencyAdd])b.disabled=v;}
 async function load(){
  if(busy||!active())return;
  setBusy(true);note.textContent="Loading Staff Profiles…";editor.hidden=true;
  try{const result=await call(endpoint);if(!active())return;data=result;note.textContent="Existing profiles retain their IDs and legacy baseline rates. Use Rate history for dated changes.";render();}
  catch(e){if(active())note.textContent=e.message;}
  finally{setBusy(false);}
 }
 async function save(directory){
  if(busy||!active())return;
  setBusy(true);
  try{const result=await call(endpoint,"POST",{revision:data.revision,staffRecords:directory.staffRecords,teams:directory.teams});if(!active())return;data=result;editor.hidden=true;note.textContent="Staff profile saved.";render();}
  catch(e){if(active())note.textContent=e.message;}
  finally{setBusy(false);}
 }
 function render(){
  if(!data||!active())return;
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
  const table=el("table"),head=table.createTHead().insertRow(),body=table.createTBody();
  for(const label of ["Name","Role / type","Contact","WhatsApp","Communication","Hourly","Single","Double","Driving allowance","Status","Actions"])head.append(el("th",label));
  for(const p of rows.filter(p=>(kind==="All profiles"||kind==="Agencies"&&p.kind==="agency"||kind==="Independent"&&p.independent===true||p.roles.includes(kind))&&[p.name,p.kind,p.contact,...p.roles].join(" ").toLowerCase().includes(q)).sort((a,b)=>String(a.name).localeCompare(String(b.name)))){
   const tr=body.insertRow();
   for(const v of [p.name,p.kind==="agency"?"Agency · "+p.roles.join(", "):p.roles.join(" / "),p.contact||"—"])tr.insertCell().textContent=v;
   const profile=findProfile(data,p.kind,p.id,p.parent),linked=profile?.role==="Planner"?data.people?.find(x=>x.id===profile.plannerContactId):null;
   const number=whatsappContact(profile?.whatsapp,profile?.phone||linked?.phone),chat=tr.insertCell(),link=whatsappAnchor(document,number,p.name);if(link)chat.append(link);else chat.textContent="—";
   tr.insertCell().textContent=profile?.communicationMode||"Email";
   for(const v of [money(p.rate),money(p.single),money(p.double),money(p.allowance),p.active?"Active":"Inactive"])tr.insertCell().textContent=v;
   const actions=tr.insertCell();actions.append(button("Edit",()=>edit(p.kind,p.id,p.parent)));
   actions.append(button("Rate history",()=>editRates(p.kind,p.id,p.parent)));
   const source=findProfile(data,p.kind,p.id,p.parent);
   actions.append(button(source?.active===false?"Restore":"Deactivate",()=>toggleStatus(p.kind,p.id,p.parent)));
   if(p.kind==="agency"&&p.active)actions.append(button("+ Manager",()=>edit("manager",null,p.id)));
  }
  if(!body.rows.length){const td=body.insertRow().insertCell();td.colSpan=11;td.textContent="No matching profiles.";}
  grid.replaceChildren(table);
 }
 function findProfile(directory,kind,id,parent){
  return (kind==="staff"?directory.staffRecords:kind==="agency"?directory.teams:directory.teams?.find(t=>t.id===parent)?.managerProfiles)?.find(p=>p.id===id);
 }
 function toggleStatus(kind,id,parent){
  if(busy||!data||!active())return;
  const directory=structuredClone({staffRecords:data.staffRecords||[],teams:data.teams||[]}),p=findProfile(directory,kind,id,parent);
  if(!p)return;
  const restore=p.active===false;
  if(!window.confirm((restore?"Restore ":"Deactivate ")+p.name+"? Existing records will be retained."))return;
  p.active=restore;
  void save(directory);
 }
 function editRates(kind,id,parent){
  if(busy||!data||!active())return;
  const p=findProfile(data,kind,id,parent);if(!p)return;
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
   try{const result=await call(endpoint,"POST",{action:"append-rate",kind,profileId:id,parentId:parent||"",revision:data.revision,effectiveDate:date.value,rates});if(!active())return;data=result;note.textContent="New dated rate saved.";render();editRates(kind,id,parent);}
   catch(e){if(active())note.textContent=e.message;}
   finally{setBusy(false);commit.disabled=false;if(active()&&note.textContent==="New dated rate saved.")editRates(kind,id,parent);}
  });
  editor.replaceChildren(el("h3",p.name+" · Rate history"),el("p","Historical rates are preserved. Choose today or a future date after the most recently scheduled rate."),scroll,box,commit,button("Close",()=>{editor.hidden=true;}));editor.hidden=false;
 }
 function edit(kind,id,parent){
  if(busy||!data||!active())return;
  const directory=structuredClone({staffRecords:data.staffRecords||[],teams:data.teams||[]});
  const team=directory.teams.find(t=>t.id===parent);
  if(team)team.managerProfiles??=[];
  const records=kind==="agency"?directory.teams:kind==="manager"?team?.managerProfiles:directory.staffRecords;
  if(!records)return;
  const old=id?records.find(r=>r.id===id):null;if(id&&!old)return;
  const p=old||{id:crypto.randomUUID(),name:""};
  const box=el("div");box.className="ops-work-tools";editor.replaceChildren(el("h3",(old?"Edit ":"Add ")+(kind==="manager"?"agency Event Manager":kind==="agency"?"agency":"staff profile")),box);editor.hidden=false;
  const name=field(box,"Name",input("text",p.name));name.maxLength=90;
  const whatsapp=field(box,"WhatsApp number",input("tel",p.whatsapp||""));whatsapp.maxLength=45;whatsapp.placeholder="+44… (optional)";
  const communication=field(box,"Communication",select(COMMUNICATION_MODES,p.communicationMode||"Email"));
  const optIn=field(box,"WhatsApp permission recorded",select([["no","No"],["yes","Yes"]],p.whatsappOptIn===true?"yes":"no"));
  let role,phone,email,planner,canDrive,vehicle,licence,allowance,roleChecks=[];
  const payFields=[];
  const pay=(key,label,divisor=1)=>{const n=field(box,label,input("number",p[key]==null||p[key]===""?"":Number(p[key])/divisor));n.min="0";n.step=".01";n.disabled=!!old;payFields.push({key,n,divisor});return n;};
  if(kind==="agency"){
   email=field(box,"Agency email group",input("text",p.mailGroup||""));
   const roles=el("fieldset");roles.append(el("legend","Roles supplied"));
   for(const r of [...new Set([...(data.agencyRoles||[]),...(p.roles||[])])]){const n=input("checkbox","");n.checked=(p.roles||[]).includes(r);field(roles,r,n);roleChecks.push([r,n]);}
   box.append(roles);pay("hourlyRate","Hourly £");pay("porterSingleShiftRate","Porter single £");pay("porterDoubleShiftRate","Porter double £");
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
   if(kind==="agency"){p.mailGroup=email.value.trim();p.roles=roleChecks.filter(([,n])=>n.checked).map(([r])=>r);if((p.managerProfiles||[]).length&&!p.roles.includes("Event Manager"))p.roles.push("Event Manager");p.managerProfiles??=[];p.managers??=[];if(!p.roles.length){note.textContent="Select at least one agency role.";return;}}
   if(kind==="manager"&&!(team.roles||[]).includes("Event Manager"))team.roles=[...(team.roles||[]),"Event Manager"];
   if(kind==="staff"){
    if(!role.value){note.textContent="Select a role.";return;}
    p.role=role.value;p.phone=phone.value.trim();p.email=email.value.trim();
    if(p.role==="Planner"){if(!planner.value){note.textContent="Link the Planner to a Ragasaan Team contact.";return;}p.plannerContactId=planner.value;}
    if(p.role==="Chef"||p.role==="Driver"){p.canDrive=p.role==="Driver"||canDrive.value==="yes";p.vehicle=vehicle.value.trim();p.licenceExpiry=licence.value;}
    if(!old){p.agency="";p.agencyId="";p.active=true;}
   }
   for(const {key,n,divisor} of payFields){if(n.disabled)continue;if(n.value!==""&&(!Number.isFinite(Number(n.value))||Number(n.value)<0)){note.textContent="Enter valid pay rates.";return;}p[key]=n.value===""?(divisor===100?null:""):Math.round(Number(n.value)*100)*divisor/100;}
   if(!old)records.push(p);
   void save(directory);
  });
  editor.append(commit,button("Cancel",()=>{editor.hidden=true;note.textContent="";}));
 }
 search.oninput=render;filter.onchange=render;await load();
}
