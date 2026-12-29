const stages=[
 ["Planning","open-planning","Weekly Planning"],
 ["Event","open-ops-event-sheet","Event Sheet"],
 ["Menus","open-event-print-studio","Print Studio"],
 ["Drinks","open-drinks-packages","Drinks Packages"],
 ["Purchasing","open-purchase-group","Purchase Orders"],
 ["Staffing","open-staffing","Staffing"],
 ["Finance","open-ops-finance","Finance"],
 ["Delivery","open-ops-kitchen","Kitchen Team"]
];
const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const button=(label,fn)=>{const b=node("button",label);b.type="button";b.className="secondary";b.addEventListener("click",fn);return b;};
export function mountRagaHub({call,$,can,getProfile}){
 if(!document.querySelector('link[href="./raga-hub.css"]')){const css=document.createElement("link");css.rel="stylesheet";css.href="./raga-hub.css";document.head.append(css);}
 let profile=null,records=[],events=[],offset=0,requestVersion=0,selected=null;
 const panel=node("section");panel.className="raga-hub-panel";panel.hidden=true;
 const home=$("dashboard-home");home?.prepend(panel);
 const dialog=node("dialog");dialog.className="raga-hub-dialog";document.body.append(dialog);
 const allowed=p=>Boolean(p&&!p.mustReset&&can(p,"planning")&&["Admin","GM","Planner","Standard user"].includes(p.policyRole||p.role));
 const visible=id=>{const target=$(id);return target&&!target.hidden;};
 function renderHome(){
  panel.replaceChildren();
  if(!profile)return;
  panel.append(node("h2","Raga Hub"),node("p","Open your existing workspaces or manage enquiries and proposals."));
  const links=node("div");links.className="raga-hub-links";
  if(allowed(profile))links.append(button("Enquiries & proposals",()=>{selected=null;void openRegister();}));
  for(const [stage,id,label] of stages){
   if(!visible(id))continue;
   links.append(button(stage+" · "+label,()=>{if(visible(id))$(id).click();}));
  }
  panel.append(links);
  if(visible("open-ops-event-sheet"))panel.append(node("small","Tasting, client access and menu review are available inside the selected Event Sheet."));
  panel.hidden=false;
 }
 const field=(form,label,name,type,value,options)=>{
  const wrap=node("label",label);let input;
  if(options){input=node("select");for(const [v,t] of options){const opt=node("option",t);opt.value=v;input.append(opt);}}
  else input=node(type==="textarea"?"textarea":"input");
  if(!options&&type!=="textarea")input.type=type;
  input.name=name;input.value=value??"";wrap.append(input);form.append(wrap);return input;
 };
 function frame(title){
  dialog.replaceChildren();const head=node("div");head.className="raga-hub-dialog-head";
  head.append(node("h2",title),button("Close",()=>dialog.close()));dialog.append(head);
  if(!dialog.open)dialog.showModal();
 }
 const message=(txt)=>{const n=node("p",txt);n.setAttribute("role","status");return n;};
 async function loadPage(append=false){
  const ticket=++requestVersion,current=profile;
  const data=await call("/api/hub/records?offset="+(append?offset:0));
  if(ticket!==requestVersion||current!==profile||getProfile()!==current)return false;
  records=append?[...records,...data.records]:data.records;events=data.events;offset=data.nextOffset;return true;
 }
 async function openRegister(){
  frame("Enquiries & proposals");dialog.append(message("Loading register…"));
  try{if(await loadPage())renderRegister();}catch(e){if(dialog.open)dialog.append(message(e.message||"Register unavailable."),button("Retry",()=>void openRegister()));}
 }
 function renderRegister(){
  frame("Enquiries & proposals");
  const search=node("input");search.type="search";search.placeholder="Search loaded records";search.setAttribute("aria-label","Search loaded records");
  const list=node("div");list.className="raga-hub-list";
  const draw=()=>{
   list.replaceChildren();const q=search.value.trim().toLowerCase();
   const found=records.filter(r=>[r.clientName,r.title,r.status,r.email].join(" ").toLowerCase().includes(q));
   for(const r of found){
    const row=node("article");row.append(node("strong",r.title),node("span",[r.clientName,r.status,r.date,r.eventId?"Event linked":""].filter(Boolean).join(" · ")),button(can(profile,"planning","edit")?"Open":"View",()=>{selected=r;edit(r);}));
    list.append(row);
   }
   if(!found.length)list.append(message("No matching loaded records."));
  };
  search.addEventListener("input",draw);draw();
  dialog.append(...(can(profile,"planning","edit")?[button("New enquiry",()=>{selected=null;edit(null);})]:[]),search,list);
  if(offset!==null)dialog.append(button("Load more",async()=>{try{if(await loadPage(true))renderRegister();}catch(e){dialog.append(message(e.message));}}));
 }
 function edit(record){
  frame(record?"Edit enquiry / proposal":"New enquiry");
  const form=node("form");form.className="raga-hub-form";const r=record||{};
  const name=field(form,"Client name","clientName","text",r.clientName);name.required=true;name.maxLength=120;
  const title=field(form,"Enquiry / proposal title","title","text",r.title);title.required=true;title.maxLength=160;
  field(form,"Email","email","email",r.email).maxLength=254;
  field(form,"Phone","phone","tel",r.phone).maxLength=40;
  field(form,"Event date","date","date",r.date);
  field(form,"Status","status","select",r.status||"Enquiry",["Enquiry","Proposal draft","Sent","Accepted","Closed"].map(x=>[x,x]));
  const amount=field(form,"Proposal amount (£)","amount","number",r.amountPence===undefined?"":(r.amountPence/100).toFixed(2));amount.min="0";amount.max="10000000";amount.step="0.01";
  field(form,"Linked planning event","eventId","select",r.eventId||"",[["","No linked event"],...(r.eventId&&!events.some(e=>e.id===r.eventId)?[[r.eventId,"Previously linked event"]]:[]),...events.map(e=>[e.id,[e.no,e.title,e.date].filter(Boolean).join(" · ")])]);
  field(form,"Marketing consent","consent","select",r.consent||"Not recorded",["Not recorded","Granted","Declined","Withdrawn"].map(x=>[x,x]));
  field(form,"Consent evidence / source","consentSource","text",r.consentSource||"").maxLength=250;
  field(form,"Notes","notes","textarea",r.notes||"").maxLength=2000;
  const save=node("button","Save record");save.type="submit";if(can(profile,"planning","edit"))form.append(save);else for(const input of form.querySelectorAll("input,select,textarea"))input.disabled=true;form.append(button("Back to register",()=>renderRegister()));
  const status=message("");dialog.append(form,status);
  form.addEventListener("submit",async e=>{
   e.preventDefault();save.disabled=true;status.textContent="Saving…";
   try{
    const f=Object.fromEntries(new FormData(form));const raw=String(f.amount||"0");
    if(!/^\d+(\.\d{1,2})?$/.test(raw))throw Error("Enter an amount with up to two decimal places.");
    const [whole,part=""]=raw.split(".");f.amountPence=Number(whole)*100+Number(part.padEnd(2,"0"));delete f.amount;
    const current=profile;
    await call("/api/hub/records"+(record?"/"+record.id:""),record?"PATCH":"POST",{record:f,revision:record?.revision});
    if(profile!==current||!dialog.open)return;
    if(await loadPage())renderRegister();
   }catch(e){status.textContent=e.message||"Unable to save.";}finally{save.disabled=false;}
  });
 }
 dialog.addEventListener("close",()=>{requestVersion++;selected=null;});
 return {
  open(p){profile=p;setTimeout(()=>{if(profile===p&&getProfile()===p)renderHome();},0);},
  clear(){profile=null;records=[];events=[];offset=0;requestVersion++;panel.hidden=true;panel.replaceChildren();if(dialog.open)dialog.close();},
  refresh(){if(profile)renderHome();}
 };
}
