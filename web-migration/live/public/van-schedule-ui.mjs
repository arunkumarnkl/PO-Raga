// Weekly Van Schedule uses shared event/staffing records, not a separate staff directory.
export async function mountVanSchedule({host,week,call,active}){
 const endpoint="/api/ops/kitchen/van-schedule?week="+encodeURIComponent(week);
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};
 const button=(text,fn)=>{const b=el("button",text);b.type="button";b.className="secondary";b.onclick=fn;return b;};
 const input=(type,value,label)=>{const n=el("input");n.type=type;n.value=value??"";n.setAttribute("aria-label",label);return n;};
 const fmt=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
 const when=v=>v==null?"Pending":fmt.format(v);
 const end=new Date(week+"T12:00:00Z");end.setUTCDate(end.getUTCDate()+6);
 const isoWeek=()=>{const d=new Date(week+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+3);return Math.ceil(((d-Date.UTC(d.getUTCFullYear(),0,1))/86400000+1)/7);};
 host.textContent="Loading Van Schedule…";
 let data;try{data=await call(endpoint);}catch(e){if(active())host.textContent=e.message;return;}if(!active())return;
 const header=el("div");header.className="ops-work-tools";
 header.append(el("strong","Week "+isoWeek()+" · "+week+" to "+end.toISOString().slice(0,10)),el("span","Travel duration currently entered manually; automatic traffic routing not connected."));
 const table=el("table"),thead=table.createTHead().insertRow(),body=table.createTBody(),message=el("p");message.setAttribute("role","status");
 ["Event / date","Venue & address","Driver","Travel min","Leaving time","Chef on duty","Porter on duty","Review",""].forEach(t=>thead.append(el("th",t)));
 function draw(e,tr){
  tr.replaceChildren();const record=e.record||{},calc=e.calculation,editable=data.canEdit;
  const add=(...nodes)=>{const td=tr.insertCell();td.append(...nodes);return td;};
  add(el("strong",e.no||e.id),el("div",e.date));add(el("strong",e.venue),el("div",e.address||"Address not recorded"));
  const driver=el("select");driver.setAttribute("aria-label","Driver · "+e.venue);
  const choices=[{id:"",name:"Choose driver"},...e.drivers];
  if(e.effectiveDriverId&&!choices.some(d=>d.id===e.effectiveDriverId))choices.push({id:e.effectiveDriverId,name:"Previous driver · review"});
  for(const d of choices){const o=el("option",d.name+(d.assignedChef?" · Chef on duty":""));o.value=d.id;driver.append(o);}driver.value=e.effectiveDriverId||"";driver.disabled=!editable||!!e.agreedDriverId;add(driver);if(e.agreedDriverId)driver.parentElement.append(el("div","Travel agreed · Kitchen Staffing"));
  const travel=input("number",record.travelMinutes,"Travel minutes · "+e.venue);travel.min="0";travel.max="1440";travel.step="1";travel.disabled=!editable;add(travel);
  const date=input("date",record.departureDate,"Manual leaving date · "+e.venue),time=input("time",record.departureTime,"Manual leaving time · "+e.venue);
  date.disabled=time.disabled=!editable;
  const leave=add(el("strong",when(calc.departureAt)),el("div","Target arrival: "+when(calc.arrivalAt)),date,time);
  const chef=input("text",record.chefOverride,"Transport Chef override · "+e.venue),porter=input("text",record.porterOverride,"Transport Porter override · "+e.venue);chef.placeholder="Override (optional)";porter.placeholder="Override (optional)";chef.maxLength=porter.maxLength=300;chef.disabled=porter.disabled=!editable;
  add(el("div",e.chefs.join(", ")||"Not allocated"),chef);add(el("div",e.porters.map(p=>p.name+" × "+p.quantity+(p.shift?" · "+p.shift:"")).join(", ")||"Not allocated"),porter);
  const reviews=[];if(e.stale)reviews.push("Source changed");if(e.driverReview)reviews.push("Driver review");if(calc.status!=="ready")reviews.push(calc.status.replaceAll("_"," "));if(calc.preparationShortfallMinutes>0)reviews.push("Prep shortfall "+calc.preparationShortfallMinutes+" min");if(calc.lateForTarget)reviews.push("Late for target");
  add(el("span",reviews.join(" · ")||"Ready"));
  const save=button("Save",async()=>{
   if(!active()||save.disabled)return;
   save.disabled=true;
   try{
    const fresh=await call(endpoint,"POST",{eventId:e.id,expectedRevision:e.revision,planningRevision:e.planningRevision,sheetRevision:e.sheetRevision,kitchenRevision:e.kitchenRevision,driverId:driver.value,travelMinutes:travel.value===""?null:Number(travel.value),departureDate:date.value,departureTime:time.value,chefOverride:chef.value,porterOverride:porter.value});
    if(!active())return;const next=fresh.events[0];data.events=data.events.map(x=>x.id===next.id?next:x);draw(next,tr);message.textContent="Van schedule saved.";
   }catch(err){if(active())message.textContent=err.message;}finally{save.disabled=!editable;}
  });save.disabled=!editable;add(save);
 }
 for(const e of data.events)draw(e,body.insertRow());
 if(!data.events.length){const td=body.insertRow().insertCell();td.colSpan=9;td.textContent="No accessible events for this week.";}
 const print=button("Print / Save PDF",()=>{
  if(!active())return;
  const win=window.open("","_blank");if(!win){message.textContent="Allow popups to print.";return;}
  const doc=win.document,make=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};
  doc.title="Ragasaan Van Schedule · Week "+isoWeek();
  const style=make("style","@page{size:A4 landscape;margin:10mm}body{font:11px Arial,sans-serif;color:#000}table{width:100%;border-collapse:collapse}th,td{border:1px solid #000;padding:5px;text-align:left;vertical-align:top}thead{display:table-header-group}tr{break-inside:avoid}h1{font-size:20px;margin-bottom:6px}");
  doc.head.append(style);doc.body.append(make("h1","RAGASAAN · Weekly Van Schedule"),make("p","Week "+isoWeek()+" · "+week+" to "+end.toISOString().slice(0,10)+" · Saved records only"));
  const t=make("table"),h=t.createTHead().insertRow(),b=t.createTBody();
  ["Event","Venue & address","Driver","Leaving time","Target arrival","Chef on duty","Porter on duty","Status"].forEach(x=>h.append(make("th",x)));
  for(const e of data.events){const r=e.record||{},c=e.calculation,row=b.insertRow();for(const x of [[e.no,e.date].filter(Boolean).join(" · "),[e.venue,e.address].filter(Boolean).join(" · "),e.drivers.find(d=>d.id===e.effectiveDriverId)?.name||"Pending",when(c.departureAt),when(c.arrivalAt),r.chefOverride||e.chefs.join(", "),r.porterOverride||e.porters.map(p=>p.name+" × "+p.quantity).join(", "),!e.record||!e.effectiveDriverId||c.departureAt==null||e.stale||e.driverReview||c.lateForTarget||c.preparationShortfallMinutes>0||c.status!=="ready"?"Review / Pending":"Ready"])row.insertCell().textContent=x;}
  doc.body.append(t);win.focus();win.print();
 });
 header.append(print);
 const wrap=el("div");wrap.className="ops-work-grid";wrap.append(table);host.replaceChildren(header,message,wrap);
}
