(function methodModule(root) {
"use strict";
const E = root.WeeklyPlanning;
const norm = s => String(s ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim();
const ROLES = [...E.STAFF,...E.LEGACY_STAFF];
const VALID_ROLES = [...new Set(ROLES.flatMap(E.roleKeys))];
const TYPES = ["CCLG","ICE","DRINKS","LINEN","FURNITURE","Warehouse"];
const roleFits = (eventRole, recordRole) => E.roleKeys(eventRole).some(x=>norm(x)===norm(recordRole));
const contactsFor = (s,t) => (s.suppliers||[]).filter(x=>x.type===t||x.types?.includes(t));
function init(s) {
  s.suppliers ||= [];
  s.staffRecords ||= [];
  s.users ||= [];
  if (!s.methodV2) {
    for(const ev of s.events){
      if(ev.no&&!ev.importRef)ev.importRef=ev.no;
      ev.manualNo=false;
    }
    autoNumbers(s);
    s.methodV2=true;
  }
  return s;
}
function supplierType(k) { return ({CCG:"CCLG",Linen:"LINEN",Ice:"ICE",Furniture:"FURNITURE",Drinks:"DRINKS"})[k]; }
function bookingDefault(s,e,k) {return E.statusDefault(s.workflow,"booking",venueBookingDefault(s,e,k));}
function venueBookingDefault(s,e,k) {
 const v=E.venueFor(s,e),r=(e.sessions||[]).filter(x=>x.pax>0).map(x=>hallBooking(s,E.hallVenue(v,x.hall||e.hall),k));
 return r.includes("To assign")?"To assign":r.includes("Check availability")?"Check availability":r.length?"Not required":hallBooking(s,E.hallVenue(v,e.hall),k);
}
function hallBooking(s,v,k){
  const p=E.facilityProfile(v,s.fields);
  if(k==="Linen"){const st=p.facilities.find(x=>x.name==="Linen")?.status;return st==="Provided"?"Not required":st==="Not provided"?"To assign":"Check availability";}
  if(k==="Furniture"){const st=p.facilities.find(x=>x.name==="Furniture")?.status;return st==="Provided"?"Not required":st==="Not provided"?"To assign":"Check availability";}
  if(k==="CCG"){
    if(p.cclgToOrder)return "To assign";
    const relevant=p.facilities.filter(x=>["CCLG","Cutlery","Crockery","Glassware","Ramekins","Jugs"].includes(x.name));
    if(v?.hire==="Limited Availability"||relevant.some(x=>["Limited","Not provided"].includes(x.status)))return "Check availability";
    return (v?.hire==="Full Hire"||relevant.some(x=>x.name==="CCLG"&&x.status==="Provided"))?"Not required":"Check availability";
  }
  const ice=p.facilities.find(x=>x.name==="Ice")?.status;
  return ice==="Provided"?"Not required":ice==="Not provided"?"To assign":"Check availability";
}
function autoNumbers(s) {
  const grouped=new Map();
  for(const event of s.events){if(!grouped.has(event.date))grouped.set(event.date,[]);grouped.get(event.date).push(event);}
  for(const rows of grouped.values()){
    const used=new Set(rows.filter(x=>x.manualNo&&x.no).map(x=>String(x.no).toLowerCase()));
    rows.sort((a,b)=>(E.venueFor(s,a)?.name||"").localeCompare(E.venueFor(s,b)?.name||"","en-GB",{sensitivity:"base"})||
      (a.hall||"").localeCompare(b.hall||"")||a.id.localeCompare(b.id));
    let n=1;
    for(const e of rows)if(!e.manualNo||!e.no){
      while(used.has(String(n)))n++;
      const next=String(n++);
      if(e.no&&e.no!==next)E.markChange(e,false);
      e.no=next;used.add(next);
    }
  }
}
const aliases={
  venue:["venue","venue name","location","event venue"],
  date:["event date","booking date","date of event","date"],
  lunch:["heads lunch","lunch guest nos","lunch guests","lunch pax","pax lunch","lunch"],
  dinner:["heads dinner","dinner guest nos","dinner guests","dinner pax","pax dinner","dinner"],
  breakfast:["heads breakfast","breakfast guests","breakfast pax","breakfast"],
  reception:["heads reception","reception guest nos","reception guests","reception pax","reception"],
  pax:["pax","guests","headcount","guest count","guest numbers","number of guests"],
  ref:["event reference","booking reference","reference","event ref","booking ref"],
  planner:["planner","planner name","sold by","event planner","sales","sales staff","sales person","salesperson","sales manager"],
  coordinator:["coordinator","cordinator","co ordinator","event coordinator","event cordinator","coordinator name","contact on the day"],
  title:["client name","event name","event title","client","booking name","title"],
  hall:["hall","hall name","room","function room"],
  hire:["venue hire","hire type","venue hire type"],
  arrivalTime:["event arrival time","guest arrival","guest arrival time","arrival time"],
  drinkSupplier:["drinks supplier","drink supplier","beverage supplier","wine supplier"],
  iceSupplier:["ice supplier"],linenSupplier:["linen supplier"],ccgSupplier:["cclg supplier","ccg supplier","equipment supplier"],
  drinkPackage:["drinks package","drinks pkg","dinner drinks package","drink package"]
};
function headerMatch(row) {
  const normalized=row.map(norm);
  return Object.fromEntries(Object.entries(aliases).flatMap(([key,choices])=>{
    for(const choice of choices){const i=normalized.indexOf(choice);if(i>=0)return [[key,i]];}
    return [];
  }));
}
function importDate(raw, date1904=false){
  const x=String(raw??"").trim();
  if(!x)return "";
  if(/^\d+(?:\.\d+)?$/.test(x)){
    const serial=Math.floor(Number(x));if(serial<(date1904?0:1)||serial>90000||!date1904&&serial===60)return "";
    return new Date(Date.UTC(date1904?1904:1899,date1904?0:11,date1904?1:31)+(serial-(!date1904&&serial>60?1:0))*86400000).toISOString().slice(0,10);
  }
  const iso=x.match(/^(\d{4}-\d\d-\d\d)(?:[T ].*)?$/);
  if(iso)return E.parseDay(iso[1])?iso[1]:"";
  const build=(y,m,d)=>{
    if(String(y).length===2)y=2000+Number(y);
    const s=[y,String(m).padStart(2,"0"),String(d).padStart(2,"0")].join("-");
    return E.parseDay(s)?s:"";
  };
  const a=x.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?:\s.*)?$/);
  if(a)return build(a[3],a[2],a[1]);
  const b=x.match(/^(\d{1,2})[-\s]([a-z]{3,9})[-\s](\d{2}|\d{4})$/i);
  if(b){const m=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(b[2].slice(0,3).toLowerCase())+1;return m?build(b[3],m,b[1]):"";}
  return "";
}
function pax(raw) {
  const s=String(raw??"").trim();
  if(!s)return null;
  const clean=s.replace(/\s+(?:pax|guests?|people)$/i,"").replace(/^(?=\d{1,3}(?:,\d{3})+(?:\.0+)?$)([\d,]+)/,x=>x.replace(/,/g,""));
  return /^\d+(?:\.0+)?$/.test(clean)&&Number(clean)<=100000?Number(clean):NaN;
}
function distance(a,b) {
  let d=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=0;i<a.length;i++){
    const next=[i+1];
    for(let j=0;j<b.length;j++)next.push(Math.min(d[j+1]+1,next[j]+1,d[j]+(a[i]!==b[j]?1:0)));
    d=next;
  }
  return d.at(-1);
}
function suggest(list,value) {
  const key=norm(value);if(!key)return {exact:null,near:[]};
  const exact=list.filter(x=>norm(x.name)===key);
  const near=list.map(x=>({x,d:distance(key,norm(x.name))})).filter(x=>x.d<=Math.max(1,Math.min(5,Math.floor(key.length*.32)))).sort((a,b)=>a.d-b.d).slice(0,4).map(x=>x.x);
  return {exact:exact.length===1?exact[0]:null,near};
}
const supplementalFields={planner:"Planner",coordinator:"Coordinator",title:"Event title",arrivalTime:"Arrival time",drinkPackage:"Drinks package",drinkSupplier:"Drinks supplier",iceSupplier:"Ice supplier",linenSupplier:"Linen supplier",ccgSupplier:"CCLG supplier"};
function supplementalRows(sheet){
 const header=sheet.rows.findIndex((row,i)=>{
  if(i>=40)return false;
  const m=headerMatch(row);
  return (m.ref!==undefined||m.venue!==undefined&&m.date!==undefined)&&Object.keys(supplementalFields).some(k=>m[k]!==undefined);
 });
 if(header<0)return [];
 const map=headerMatch(sheet.rows[header]);
 return sheet.rows.slice(header+1).flatMap((row,i)=>{
  const get=k=>String(row[map[k]]??"").trim();
  const values=Object.fromEntries(Object.keys(supplementalFields).filter(k=>get(k)).map(k=>[k,get(k)]));
  const ref=get("ref"),venue=get("venue"),date=importDate(get("date"),sheet.date1904);
  return Object.keys(values).length&&(ref||venue&&date)?[{line:header+i+2,ref,venue,date,hall:get("hall"),values}]:[];
 });
}
const importedArrival=x=>{
 if(/^\d+(?:\.\d+)?$/.test(x)&&Number(x)<1){
  const n=Math.round(Number(x)*1440)%1440;return [Math.floor(n/60),n%60].map(y=>String(y).padStart(2,"0")).join(":");
 }
 const m=String(x).match(/^(\d{1,2}):([0-5]\d)(?::[0-5]\d)?(?:\s+(AM|PM))?$/i);
 if(!m)return "";
 let hour=Number(m[1]);
 if(m[3]){if(hour<1||hour>12)return "";hour=hour%12+(m[3].toLowerCase()==="pm"?12:0);}
 return hour<=23?String(hour).padStart(2,"0")+":"+m[2]:"";
};
const importPackages=["Soft Drink Package","Table Drink Package","No drinks"];
function reconcileImport(s,rows,supplement=[]){
 return rows.map(r=>{
  const row={...r,notices:[...r.notices]},v={...r.importValues};
  const byRef=r.ref?supplement.filter(x=>x.ref&&norm(r.ref)===norm(x.ref)):[];
  const bySlot=supplement.filter(x=>!((r.ref&&x.ref)&&norm(r.ref)!==norm(x.ref))&&x.date===r.date&&norm(x.venue)===norm(r.venueText)&&(!x.hall||!r.hall||norm(x.hall)===norm(r.hall)));
  const matches=byRef.length?byRef:bySlot;
  if(matches.length>1)row.notices.push("More than one matching row in the second worksheet. Verify the details manually.");
  else if(matches.length===1){
   const x=matches[0];
   if(x.date&&r.date&&x.date!==r.date||x.venue&&r.venueText&&norm(x.venue)!==norm(r.venueText)||x.hall&&r.hall&&norm(x.hall)!==norm(r.hall)){
    row.notices.push("Second worksheet row "+x.line+" disagrees on event date, venue or hall. No values copied.");
   }else for(const [key,value] of Object.entries(x.values)){
    if(v[key]&&norm(v[key])!==norm(value))row.notices.push(supplementalFields[key]+" mismatch: booking "+v[key]+" / second worksheet "+value+". Choose the correct value.");
    else v[key]=value;
   }
  } else if(supplement.length)row.notices.push("No matching details in the second worksheet.");
  row.coordinatorText=v.coordinator||"";
  if(row.coordinatorText&&!suggest(s.people,row.coordinatorText).exact)
   row.notices.push("Confirm coordinator: "+row.coordinatorText);
  if(v.title&&!row.title)row.title=v.title;
  if(v.planner){
   const match=suggest(s.people,v.planner);
   Object.assign(row,{plannerText:v.planner,plannerId:match.exact?.id||"",plannerSuggestions:match.near.map(x=>x.name)});
   if(!match.exact&&!row.notices.includes("Confirm planner"))row.notices.push("Confirm planner");
  }
  row.arrivalTime=importedArrival(v.arrivalTime||"");
  if(v.arrivalTime&&!row.arrivalTime)row.notices.push("Check arrival time: "+v.arrivalTime);
  row.drinkPackage=importPackages.find(x=>norm(x)===norm(v.drinkPackage))||"";
  if(v.drinkPackage&&!row.drinkPackage)row.notices.push("Choose the correct drinks package for "+v.drinkPackage);
  for(const [key,type] of Object.entries({drinkSupplier:"DRINKS",iceSupplier:"ICE",linenSupplier:"LINEN",ccgSupplier:"CCLG"})){
   if(!v[key])continue;
   const match=suggest(contactsFor(s,type),v[key]);
   row[key]=match.exact?.name||"";
   if(!match.exact)row.notices.push("Confirm "+supplementalFields[key]+": "+v[key]+(match.near.length?" ("+match.near.map(x=>x.name).join(", ")+")":""));
  }
  return row;
 });
}
function importRows(s,sheet) {
  let header=-1, map={};
  for(let i=0;i<Math.min(sheet.rows.length,40);i++){
    const m=headerMatch(sheet.rows[i]);
    if(m.venue!==undefined&&m.date!==undefined){header=i;map=m;break;}
  }
  if(header<0)throw Error("Could not identify event headers. Include Event Date and Venue.");
  return sheet.rows.slice(header+1).flatMap((r,i)=>{
    const get=k=>String(r[map[k]]??"").trim();
    if(!Object.keys(map).some(k=>get(k)))return [];
    const venueText=get("venue"), date=importDate(get("date"),sheet.date1904);
    const vs=suggest(s.venues.filter(v=>!v.temporary),venueText), ps=suggest(s.people,get("planner"));
    const sessionRaw={Breakfast:get("breakfast"),Lunch:get("lunch"),Reception:get("reception"),Dinner:get("dinner")};
    const notices=[];
    if(get("pax")&&!Object.values(sessionRaw).some(Boolean))notices.push("General Pax: "+get("pax")+". Enter it in the correct session before approving.");
    if(!Object.values(sessionRaw).some(Boolean))notices.push("No session guest counts recorded. Enter counts or confirm they are pending.");
    if(!venueText)notices.push("Venue missing");
    else if(!vs.exact)notices.push(vs.near.length?"Check venue spelling":"Venue not in database");
    if(!date)notices.push("Correct the event date");
    if(get("planner")&&!ps.exact)notices.push("Confirm planner");
    if(map.planner!==undefined&&!get("planner"))notices.push("Sales staff missing · confirm or leave unassigned.");
    if(map.coordinator!==undefined&&!get("coordinator"))notices.push("Coordinator missing · confirm or ignore.");
    const counts=Object.fromEntries(Object.entries(sessionRaw).map(([k,v])=>{
      const n=pax(v);if(Number.isNaN(n))notices.push("Correct "+k+" guests");
      return [k,Number.isNaN(n)?v:n];
    }));
    return [{row:i+header+2,venueText,venueId:vs.exact?.id||"",venueSuggestions:vs.near.map(x=>x.name),date,dateRaw:get("date"),
      coordinatorText:get("coordinator"),
      ref:get("ref"),importValues:Object.fromEntries(Object.keys(supplementalFields).map(key=>[key,get(key)])),plannerText:get("planner"),plannerId:ps.exact?.id||"",plannerSuggestions:ps.near.map(x=>x.name),title:get("title"),hall:get("hall"),hire:get("hire"),counts,notices}];
  });
}
const guestSignature = sessions => JSON.stringify(["Breakfast","Lunch","Reception","Dinner"].map(k=>sessions.find(s=>norm(s.name)===norm(k))?.pax??null));
const countSessions = counts => Object.entries(counts).filter(([,v])=>v!==null).map(([name,pax])=>({name,pax}));
function duplicateCandidates(s,r) {
  const ref=norm(r.ref), byRef=ref?s.events.filter(e=>norm(e.importRef)===ref):[];
  if(byRef.length)return byRef.map(e=>({e,reason:"Same booking reference"}));
  const exact=guestSignature(countSessions(r.counts));
  const candidates=[];
  for(const e of s.events){
      const sameDate=!!r.date&&e.date===r.date;
      const sameVenue=!!r.venueId&&!r.venueId.startsWith("__")?e.venueId===r.venueId:!!norm(r.venueText)&&norm(E.venueFor(s,e)?.name)===norm(r.venueText);
      const samePlanner=!!r.plannerId&&e.plannerId===r.plannerId;
      const sameCoordinator=!!norm(r.coordinatorText)&&norm(e.dayName)===norm(r.coordinatorText);
      const sameTitle=!!norm(r.title)&&norm(e.title)===norm(r.title);
      const distanceDays=r.date&&e.date?Math.abs(Date.parse(e.date)-Date.parse(r.date))/86400000:Infinity;
      if(!(sameDate&&sameVenue||sameDate&&(samePlanner||sameCoordinator||sameTitle)||sameVenue&&(sameTitle||samePlanner&&sameCoordinator)&&distanceDays<=7))continue;
      const overlap=guestSignature(e.sessions)===exact;
      const hall=r.hall&&e.hall&&norm(r.hall)===norm(e.hall);
      const conflict=r.hall&&e.hall&&!hall;
      const labels=[sameDate&&"date",sameVenue&&"venue",samePlanner&&"sales staff",sameCoordinator&&"coordinator",sameTitle&&"title"].filter(Boolean);
      const reason=sameDate&&sameVenue
        ?overlap&&!conflict&&Object.values(r.counts).some(x=>x!==null)?"Same venue, date and guests"+(hall?", same hall":""):hall?"Same venue, date and hall":"Same venue and date · confirm whether separate"
        :"Matching "+labels.join(", ")+" · check differences";
      candidates.push({e,reason,score:labels.length});
  }
  return candidates.sort((a,b)=>b.score-a.score);
}
function mergeFields(s,row,event){
 const fields=[];
 const add=(key,label,incoming,saved)=>{
  if(incoming!==null&&incoming!==undefined&&incoming!==""&&saved!==null&&saved!==undefined&&saved!==""&&norm(incoming)!==norm(saved))
   fields.push({key,label,incoming:String(incoming),saved:String(saved)});
 };
 add("date","Event date",row.date,event.date);
 add("venueId","Venue",s.venues.find(v=>v.id===row.venueId)?.name||(row.venueId?row.venueText:""),E.venueFor(s,event)?.name);
 add("plannerId","Sales staff / planner",row.plannerId==="__new__"?row.plannerText:s.people.find(p=>p.id===row.plannerId)?.name,event.plannerId?s.people.find(p=>p.id===event.plannerId)?.name:"");
 add("coordinatorText","Coordinator / day contact",row.coordinatorText,event.dayName);
 add("title","Event title",row.title,event.title);
 add("hall","Hall",row.hall,event.hall);
 add("ref","Booking reference",row.ref,event.importRef);
 add("arrivalTime","Arrival time",row.arrivalTime,event.arrivalTime);
 add("drinkPackage","Dinner drinks package",row.drinkPackage,event.drinkPackages?.Dinner?.base);
 add("drinkSupplier","Drinks supplier",row.drinkSupplier,event.drinkSupplier);
 for(const [key,label] of [["iceSupplier","Ice"],["linenSupplier","Linen"],["ccgSupplier","CCLG"]]){
  const booking={iceSupplier:"Ice",linenSupplier:"Linen",ccgSupplier:"CCG"}[key];
  add(key,label+" supplier",row[key],event.bookings?.[booking]?.supplier);
 }
 for(const [name,value] of Object.entries(row.counts||{}))
  add("count:"+name,name+" guests",value,event.sessions?.find(x=>norm(x.name)===norm(name))?.pax);
 return fields;
}
function resolveMerge(s,row,event){
 const out={...row,counts:{...row.counts}};
 for(const field of mergeFields(s,row,event)){
  if(row.mergeChoices?.[field.key]==="import")continue;
  const k=field.key;
  if(k==="date")out.date=event.date;
  else if(k==="venueId"){out.venueId=event.venueId;out.venueText=E.venueFor(s,event)?.name||"";}
  else if(k.startsWith("count:"))out.counts[k.slice(6)]=null;
  else out[k]="";
 }
 return out;
}
function applyImport(s,approved,planId,id) {
  const work=E.clone(s);let changed=0,created=0,merged=0,venues=0;
  const plan=work.plans.find(p=>p.id===planId);
  if(planId!=="auto"&&!plan)throw Error("Choose a valid planning period.");
  const dates=[...work.events.map(e=>e.date),...approved.filter(r=>r.action&&r.action!=="skip"&&E.parseDay(r.date)).map(r=>r.date)];
  for(let row of [...approved].sort((a,b)=>a.date.localeCompare(b.date)||a.row-b.row)){
    if(row.action==="skip"||!row.action)continue;
    if(row.action!=="add"&&row.action!=="merge")throw Error("Choose Add, Merge or Skip.");
    const failure=text=>{throw Error("Row "+row.row+" · "+text);};
    const mergeTarget=row.action==="merge"?duplicateCandidates(work,row).find(x=>x.e.id===row.target)?.e:null;
    if(row.action==="merge"&&!mergeTarget)failure("select a matching event for the merge.");
    if(mergeTarget)row=resolveMerge(work,row,mergeTarget);
    if(!E.parseDay(row.date))failure("enter a valid date.");
    if(!Object.values(row.counts).every(x=>x===null||Number.isInteger(x)&&x>=0&&x<=100000))failure("correct the guest count.");
    if(!Object.values(row.counts).some(x=>x!==null)&&row.action==="add"&&!row.incompleteConfirmed)failure("enter at least one guest count or confirm guest counts are pending.");
    if(row.plannerId&&!work.people.some(x=>x.id===row.plannerId))failure("choose a saved planner or leave it unassigned.");
    let v=work.venues.find(x=>x.id===row.venueId);
    if(row.venueId==="__once__"){
      if(!norm(row.venueText))failure("enter the one-time venue name.");
      const matched=work.events.filter(e=>e.date===row.date).map(e=>E.venueFor(work,e)).filter(Boolean);
      v=matched.find(v=>v.temporary&&norm(v.name)===norm(row.venueText));
      if(!v){v={id:id("temp-"),name:row.venueText.trim(),halls:row.hall?[row.hall]:[],hire:"",temporary:true,facilities:{}};work.venues.push(v);}
    }
    if(row.venueId==="__new__"){
      if(!norm(row.venueText))failure("enter the new venue name.");
      v=work.venues.find(x=>!x.temporary&&norm(x.name)===norm(row.venueText));
      if(!v){
        v={id:id("venue-"), name:row.venueText.trim(), halls:row.hall?[row.hall]:[], hire:E.HIRE.find(x=>norm(x)===norm(row.hire))||"", facilities:{}};
        work.venues.push(v);venues++;
      }
    }
    if(!v)failure("select a saved venue or explicitly create one.");
    const resolved={...row,venueId:v.id},c=duplicateCandidates(work,resolved);
    if(row.action==="add"&&c.length&&!row.separate)failure("review possible duplicates and confirm it is a separate event, or choose Merge.");
    if(row.action==="add"&&row.ref&&c.some(x=>norm(x.e.importRef)===norm(row.ref)))failure("a booking reference already exists. Merge or skip.");
    let e;
    if(row.action==="merge"){
      e=mergeTarget;
      if(!e)failure("select a matching event for the merge.");
      merged++;
    } else {
      const targetPlan=plan||E.datePlan(work,row.date,dates,id);
      e=E.blankEvent(id("event-"),targetPlan.id,row.date,work.workflow);work.events.push(e);created++;
    }
    if(row.action==="merge"&&e.date!==row.date&&planId==="auto")E.moveEvent(work,e.id,E.datePlan(work,row.date,dates,id).id);
    e.date=row.date;e.venueId=v.id;
    if(row.title)e.title=row.title;
    if(row.ref)e.importRef=row.ref;
    if(row.hall)e.hall=row.hall;
    if(row.arrivalTime)e.arrivalTime=importedArrival(row.arrivalTime);
    if(row.drinkPackage&&importPackages.includes(row.drinkPackage))e.drinkPackages={...e.drinkPackages,Dinner:{...e.drinkPackages?.Dinner,base:row.drinkPackage,alcohol:e.drinkPackages?.Dinner?.alcohol===true}};
    if(row.drinkSupplier&&contactsFor(work,"DRINKS").some(x=>x.name===row.drinkSupplier))e.drinkSupplier=row.drinkSupplier;
    for(const [key,field] of Object.entries({CCG:"ccgSupplier",Linen:"linenSupplier",Ice:"iceSupplier"})){
     if(row[field]&&contactsFor(work,supplierType(key)).some(x=>x.name===row[field])){
      const old=e.bookings[key];
      e.bookings[key]={...old,supplier:row[field],userSet:old?.userSet===true};
     }
    }
    if(row.plannerId){
      e.plannerId=row.plannerId;
      if(!e.dayName||e.dayContactId===row.plannerId){const p=work.people.find(x=>x.id===row.plannerId);e.dayContactId=p.id;e.dayName=p.name;e.dayPhone=p.phone;}
    }
    if(row.coordinatorText){
      const p=suggest(work.people,row.coordinatorText).exact;
      e.dayContactId=p?.id||"";e.dayName=p?.name||String(row.coordinatorText).trim().slice(0,80);e.dayPhone=p?.phone||"";
    }
    for(const {name,pax:p} of countSessions(row.counts)){
      const old=e.sessions.find(x=>norm(x.name)===norm(name));
      if(old)old.pax=p;
      else e.sessions.push({name,pax:p,hall:"",pack:"No drinks"});
    }
    E.markChange(e,true);changed++;
  }
  autoNumbers(work);
  return {state:work,changed,created,merged,venues};
}
function hm(s){
  const m=String(s||"").match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  return m?Number(m[1])*60+Number(m[2]):null;
}
const STAFF_MATRIX=Object.freeze({
 breakfastGuests:30,breakfastMinutes:120,lunchGuests:20,lunchMinutes:255,
 regularNearRatio:0.5,regularFarRatio:2/3,premiumRatio:2/3,
 dinnerServiceMinutes:360,regularSetupMinutes:30,premiumSetupMinutes:40,regularClearMinutes:15,premiumClearMinutes:20,
 barFirstGuests:250,barFirstCount:2,barSecondGuests:350,barSecondCount:3
});
function cleanStaffMatrix(raw={}){
 const ratios=new Set(["regularNearRatio","regularFarRatio","premiumRatio"]);
 const matrix=Object.fromEntries(Object.entries(STAFF_MATRIX).map(([key,fallback])=>{
  const n=raw[key]===undefined?fallback:Number(raw[key]);
  const ratio=ratios.has(key),isGuests=key.endsWith("Guests");
  if(!Number.isFinite(n)||n>(ratio?10:isGuests?10000:1440)||n<(ratio?0.01:isGuests?1:0)||(!ratio&&!Number.isInteger(n)))
   throw Error("Enter a valid staffing matrix value for "+key+".");
  return [key,Math.round(n*100)/100];
 }));
 if(matrix.barSecondGuests<=matrix.barFirstGuests||matrix.barFirstCount<1||matrix.barSecondCount<matrix.barFirstCount||matrix.barSecondCount>1000)throw Error("Enter increasing bar guest thresholds and positive staffing counts up to 1,000.");
 if(raw.ratioOptions!==undefined)matrix.ratioOptions=cleanStaffRatioOptions(raw.ratioOptions);
 if(raw.batchSettings!==undefined)matrix.batchSettings=cleanBatchSettings(raw.batchSettings);
 return matrix;
}
function cleanBatchSettings(raw={}){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid batch settings");
 const number=(key,fallback,min,max,step=1)=>{
  const value=raw[key]==null||raw[key]===""?fallback:Number(raw[key]);
  if(value===null)return null;
  if(!Number.isFinite(value)||value<min||value>max||(step!==0&&value%step!==0))throw Error("Invalid "+key);
  return value;
 };
 const slots=(key)=>{
  const input=raw[key]??[];
  if(!Array.isArray(input)||input.length>48)throw Error("Invalid transport schedule");
  const seen=new Set();
  return input.map(r=>{
   const time=Number(r.time),capacity=Number(r.capacity);
   if(!Number.isSafeInteger(time)||time<0||time>2850||time%30||!Number.isSafeInteger(capacity)||capacity<1||capacity>1000||seen.has(time))throw Error("Use unique half-hour transport times and positive capacity");
   seen.add(time);return {time,capacity};
  }).sort((a,b)=>a.time-b.time);
 };
 const result={enabled:raw.enabled===true,arrivals:slots("arrivals"),departures:slots("departures"),minimumBreak:number("minimumBreak",30,30,60,30),maxContinuous:number("maxContinuous",360,60,720,30),maxSpan:number("maxSpan",720,60,1440,30),maxPaid:number("maxPaid",690,30,1440,30),guestSetupMinutes:number("guestSetupMinutes",null,0,120,0),guestClosingMinutes:number("guestClosingMinutes",null,0,120,0),openingStaff:number("openingStaff",null,1,1000)};
 if(result.maxPaid>result.maxSpan||result.minimumBreak>=result.maxContinuous)throw Error("Check shift and break limits");
 return result;
}
function actualShift(row){
 const start=hm(row.start),end=hm(row.end),count=row.count;
 if(!Number.isSafeInteger(count)||count<0||count>1000||start===null||end===null||start===end)
  throw Error("Enter a staff count and different start and end times for each shift.");
 const length=(end-start+1440)%1440;
 let pause=row.breakMinutes??0;
 // Older saved shifts have a clock-time pair. Keep their exact break length.
 if(row.breakMinutes==null&&(row.breakStart||row.breakEnd)){
  const a=hm(row.breakStart),b=hm(row.breakEnd);
  if(a===null||b===null||a===b)throw Error("Invalid saved break times.");
  const offset=(a-start+1440)%1440;pause=(b-a+1440)%1440;
  if(offset+pause>length)throw Error("Breaks must be within the shift.");
 }
 if(!Number.isSafeInteger(pause)||pause<0)throw Error("Enter a break duration in whole minutes, or 0 for no break.");
 if(pause>length)throw Error("Break duration cannot be longer than the shift.");
 return {clockMinutes:length,breakMinutes:pause,minutes:(length-pause)*count};
}
const usesSessionStaffBasis=e=>Array.isArray(e.floorBasis)&&e.floorBasis.some(x=>!x.synced||x.hasLayout||x.configuredTables>0||!!x.style);
const staffRatioOptions=Object.freeze({guests:Object.freeze(["1:10","1:15","1:20","1:25","1:30","1:35","1:40"]),tables:Object.freeze(["1:2","2:3","2:4","3:4","1:1"])});
function staffRatioKey(session,basis){
 const name=String(session||"").toLowerCase();
 if(!["breakfast","lunch","reception","dinner"].includes(name)||!Object.hasOwn(staffRatioOptions,basis))return "";
 return "staffRatio"+name[0].toUpperCase()+name.slice(1)+(basis==="tables"?"Tables":"Guests");
}
function validStaffRatio(value,basis){
 if(typeof value!=="string"||!/^([1-9][0-9]{0,2}):([1-9][0-9]{0,3})$/.test(value))return false;
 const [a,b]=value.split(":").map(Number);
 return a<=b&&a<=100&&b<=(basis==="tables"?100:1000);
}
function cleanStaffRatioOptions(raw={}){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid Admin ratio options");
 const out={};
 for(const session of ["Breakfast","Lunch","Reception","Dinner"])for(const basis of ["guests","tables"]){
  const key=staffRatioKey(session,basis);
  const input=raw[key]??staffRatioOptions[basis];
  if(!Array.isArray(input)||input.length<1||input.length>30||input.some(v=>!validStaffRatio(v,basis)))throw Error("Enter 1–30 valid staff: "+basis+" ratios for "+session);
  out[key]=[...new Set(input)];
 }
 return out;
}
function sessionStaffRatioOptions(matrix,session,basis){
 const key=staffRatioKey(session,basis);
 return matrix?.ratioOptions?.[key]||staffRatioOptions[basis]||[];
}
function cleanStaffRatios(raw={},matrix,previous={}){
 const out={};
 for(const session of ["Breakfast","Lunch","Reception","Dinner"])for(const basis of ["guests","tables"]){
  const key=staffRatioKey(session,basis),v=raw[key];
  if(v==null||v==="")continue;
  if(!validStaffRatio(v,basis)||(!sessionStaffRatioOptions(matrix,session,basis).includes(v)&&previous[key]!==v))throw Error("Invalid or unavailable session staffing ratio");
  out[key]=v;
 }
 return out;
}
function staffRatioOverride(opts,session,basis,quantity){
 const key=staffRatioKey(session,basis),ratio=key?opts[key]||"":"";
 if(!validStaffRatio(ratio,basis))return null;
 const [a,b]=ratio.split(":").map(Number);
 return {staff:Math.ceil(quantity*a/b),ratio};
}
function tableServiceRequirement(n,band,m,override=null){
 const near=Math.floor(n/2),far=n-near,premium=band==="Premium";
 const staff=override?.staff??Math.ceil(premium?n*m.premiumRatio:near*m.regularNearRatio+far*m.regularFarRatio);
 return {staff,minutes:staff*m.dinnerServiceMinutes+n*((premium?m.premiumSetupMinutes:m.regularSetupMinutes)+(premium?m.premiumClearMinutes:m.regularClearMinutes))};
}
 function staffCalc(s,e){
 const opts=e.calc||{},v=E.venueFor(s,e),m=cleanStaffMatrix(s.staffMatrix);
 const sessionHall=name=>e.sessions.find(x=>norm(x.name)===norm(name))?.hall||e.hall||"";
 const hallBand=hall=>E.hallVenue(v,hall)?.band||"";
 const tierNote=band=>band!==v?.band?" · "+band+" hall tier":"";
 const paxBy=k=>e.sessions.find(x=>norm(x.name)===norm(k))?.pax||0;
 const dinner=paxBy("Dinner"),lunch=paxBy("Lunch"),bf=paxBy("Breakfast");
 const rows=[],missing=[];
 const guestRow=(session,pax,divisor,minutes,label)=>{
  const override=staffRatioOverride(opts,session,"guests",pax),staff=override?.staff??Math.ceil(pax/divisor);
  return {name:label,session,staff,minutes:staff*minutes,formula:override?pax+" guests × "+override.ratio:pax+" guests ÷ "+divisor,ratioBasis:"guests",ratioQuantity:pax,ratioKey:staffRatioKey(session,"guests"),ratioDefault:"1:"+divisor};
 };
 const tableRow=(session,n,band,label,legacy=false)=>{
  const override=staffRatioOverride(opts,session,"tables",n),req=tableServiceRequirement(n,band,m,override);
  return {name:label,session,...req,formula:override?n+" tables × "+override.ratio:legacy?req.staff+" suggested floor waiters · includes setup and clearance"+tierNote(band):n+" session tables · existing table-service matrix"+tierNote(band),ratioBasis:"tables",ratioQuantity:n,ratioKey:staffRatioKey(session,"tables"),ratioDefault:band==="Premium"?"Premium "+m.premiumRatio:"Near "+m.regularNearRatio+" / Far "+m.regularFarRatio};
 };
 if(usesSessionStaffBasis(e)){
  let tables=0;
  for(const basis of e.floorBasis){
   if(!basis.pax)continue;
   const name=norm(basis.session),style=norm(basis.style),band=hallBand(basis.hall||sessionHall(basis.session));
   if(!basis.synced){missing.push(basis.session+": sync Event Sheet guest/hall changes to Planning.");continue;}
   if(["table service","plated"].includes(style)){
    const n=basis.complete&&basis.tables>0?basis.tables:!basis.hasLayout&&basis.configuredTables>0?basis.configuredTables:0;
    if(basis.complete&&basis.hasLayout&&basis.tables===0){missing.push(basis.session+": table service conflicts with a theatre-only layout. Confirm service style or dining tables.");continue;}
     if(!band||!n){missing.push(basis.session+": confirm venue staffing tier and session table count.");continue;}
    tables+=n;rows.push(tableRow(basis.session,n,band,basis.session+" table service"));
   }else if(name==="lunch"&&style==="buffet"){rows.push(guestRow(basis.session,basis.pax,m.lunchGuests,m.lunchMinutes,"Lunch buffet"));}
   else if(name==="breakfast"&&style==="buffet"){rows.push(guestRow(basis.session,basis.pax,m.breakfastGuests,m.breakfastMinutes,"Breakfast"));}
   else if(!["reception","canapes"].includes(name))missing.push(basis.session+": no confirmed staffing matrix for "+(basis.style||"unspecified service")+".");
  }
  let actual=0;const shifts=(e.waiterShifts||[]).map(shift=>{const r=actualShift(shift);actual+=r.minutes;return {...shift,...r};});
  return {rows,missing,total:rows.reduce((n,r)=>n+r.minutes,0),incomplete:missing.length>0,tables,actual,shifts};
 }
 const tablePax=dinner||lunch||bf,band=hallBand(sessionHall(dinner?"Dinner":lunch?"Lunch":"Breakfast"));
 const ratio=Number(opts.guestsPerTable)===10?10:12;
 const tables=opts.tables!==""&&opts.tables!=null?E.quantity(opts.tables):Math.ceil(tablePax/ratio);
 if(opts.tableService&&tablePax>0){
  if(!band)missing.push("Set Regular or Premium on the venue profile.");
  else if(!tables)missing.push("Enter a positive table count or a guest count.");
  else{
   rows.push(tableRow(dinner?"Dinner":lunch?"Lunch":"Breakfast",tables,band,"Table service",true));
  }
 }
 if(lunch>0&&opts.lunchBuffet!==false&&!(opts.tableService&&!dinner)){
  rows.push(guestRow("Lunch",lunch,m.lunchGuests,m.lunchMinutes,"Lunch buffet"));
 }
 if(bf>0){
  rows.push(guestRow("Breakfast",bf,m.breakfastGuests,m.breakfastMinutes,"Breakfast"));
 }
 if(!rows.length&&!missing.length)missing.push("Enter a supported service type and guest counts.");
 let actual=0,shifts=[];
 for(const shift of e.waiterShifts||[]){
  const result=actualShift(shift);shifts.push({...shift,...result});actual+=result.minutes;
 }
 return {rows,missing,total:rows.reduce((sum,x)=>sum+x.minutes,0),incomplete:missing.length>0,tables,actual,shifts};
}
const staffingRoles={floor:"Floor waiter",bar:"Bar staff"};
const specialistRoles=["Wine waiter","Flairtender","Butler","Hostess","Cloakroom attendant","Crew meal staff","Kitchen Porter"];
const barStaffTotal=staff=>["Bar staff","Mixologist","Flairtender"].reduce((sum,role)=>sum+E.staffCount(staff,role),0);
function specialistShift(e,role){
 if(!specialistRoles.includes(role)||role==="Kitchen Porter")return null;
 const timings=e.calc||{},startRaw=timings.receptionStart||timings.canapeStart||"";
 const reception=hm(startRaw);
 const count=E.staffCount(e.staffing,role);
 if(reception===null)return {role,count,start:"",end:"",reason:"Add Reception/Canapé start to calculate this shift."};
 const start=(reception-30+1440)%1440,cloak=role==="Cloakroom attendant";
 const endRaw=cloak?(timings.barClose||timings.eventFinish):(timings.dessertEnd||timings.dinnerFinish);
 const finish=hm(endRaw),duration=finish===null?(cloak?null:360):(finish-start+1440)%1440;
 if(duration===null)return {role,count,start:[Math.floor(start/60),start%60].map(n=>String(n).padStart(2,"0")).join(":"),end:"",reason:"Enter Bar Close or End of Event."};
 const minutes=cloak?duration:Math.min(360,duration),end=(start+minutes)%1440;
 const clock=n=>[Math.floor(n/60),n%60].map(x=>String(x).padStart(2,"0")).join(":");
 return {role,count,start:clock(start),end:clock(end),minutes,reason:cloak?"Until bar close/end of event":"Through dessert service; maximum 6 hours"};
}
function staffingSuggestions(s,e,calculated=null){
 const matrix=cleanStaffMatrix(s.staffMatrix);
 // Reuse a calculation only within the same synchronous render, never across state changes.
 const result=calculated||staffCalc(s,{...e,waiterShifts:[]});
 const sessions=(e.sessions||[]).map(x=>[norm(x.name),Number(x.pax)||0]);
 const pax=Math.max(0,...sessions.filter(([name])=>["reception","dinner","evening","late night snack"].includes(name)).map(([,n])=>n));
 const barCount=pax>0&&pax<=matrix.barFirstGuests?matrix.barFirstCount:pax>0&&pax<=matrix.barSecondGuests?matrix.barSecondCount:null;
 const floorCount=result.rows.length&&!result.incomplete?Math.max(...result.rows.map(row=>row.staff)):null;
 return {
  floor:{count:floorCount,basis:floorCount==null?"":JSON.stringify([floorCount,result.tables,...result.rows.map(r=>[r.name,r.formula,r.minutes])]),rows:result.rows,missing:result.missing},
  bar:{count:barCount,pax,basis:barCount==null?"":JSON.stringify([pax,matrix.barFirstGuests,matrix.barFirstCount,matrix.barSecondGuests,matrix.barSecondCount])}
 };
}
function staffingReviewState(staff,recommendation,kind){
 const review=staff?.countReview?.[kind],count=E.staffCount(staff,staffingRoles[kind]);
 if(review?.source==="formula")return review.basis===recommendation.basis&&recommendation.count===count?"confirmed":"stale";
 if(review?.source==="manual"||review?.source==="sheet"||count>0)return "set";
 return recommendation.count==null?"missing":"pending";
}
// One reception/canapé start, and dinner clearance begins after dessert.
function staffingTimingConfig(raw={}){
 const receptionStart=raw.receptionStart||raw.canapeStart||"";
 const dessert=hm(raw.dessertEnd||"");
 const end=dessert===null?null:(dessert+30)%1440;
 const dinnerFinish=end===null?"":[Math.floor(end/60),end%60].map(n=>String(n).padStart(2,"0")).join(":");
 return {...raw,receptionStart,canapeStart:receptionStart,dinnerFinish};
}
function suggestedShift(e,kind,count){
 const times=staffingTimingConfig(e.calc||{});
 const finish=times.eventFinish||times.barClose||(kind==="floor"?times.dinnerFinish:"")||"";
 const arrival=hm(e.arrivalTime);
 return {count:count??"",start:kind==="bar"&&arrival!==null?[Math.floor(((arrival+1425)%1440)/60),(arrival+1425)%60].map(n=>String(n).padStart(2,"0")).join(":"):"",end:finish};
}
const api={norm,ROLES,VALID_ROLES,TYPES,roleFits,init,contactsFor,supplierType,bookingDefault,autoNumbers,headerMatch,importDate,pax,suggest,importRows,supplementalRows,reconcileImport,importPackages,duplicateCandidates,mergeFields,resolveMerge,applyImport,STAFF_MATRIX,cleanStaffMatrix,cleanBatchSettings,staffRatioOptions,staffRatioKey,cleanStaffRatioOptions,sessionStaffRatioOptions,cleanStaffRatios,actualShift,usesSessionStaffBasis,staffCalc,staffingRoles,staffingSuggestions,staffingReviewState,staffingTimingConfig,suggestedShift,specialistRoles,specialistShift,barStaffTotal};
root.WeeklyMethod=api;
})(globalThis);

