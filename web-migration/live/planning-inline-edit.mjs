// Shared field edits used by the Planning table. Only explicitly supported fields are changed.
const normName=s=>String(s||"").trim().toLowerCase().replace(/\s+/g," ").replace(/^high tea$/,"hi tea");
const reject=message=>{throw Error(message);};
const text=(v,max)=>typeof v==="string"&&v.length<=max&&!/[\x00-\x1f]/.test(v)?v.trim():reject("INVALID_INLINE_VALUE");
const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=100000?v:reject("INVALID_INLINE_COUNT");
export const sharedInlineFields=new Set(["date","title","venueId","hall","sessionPax","sessionChildren"]);
export function applyPlanningInline(event,sheet,edit,{validDate,venues,people,events}){
 const next=structuredClone(event),payload=sheet?structuredClone(sheet):null;
 if(payload&&!payload.eventInfo&&sharedInlineFields.has(edit.field)){
  const {date,title,no,venueId,hall,arrivalTime,dayName,dayPhone,sessions}=event;
  payload.eventInfo={date,title:title||"",eventNo:no||"",venueId,venueName:"",hall:hall||"",arrivalTime:arrivalTime||"",dayName:dayName||"",dayPhone:dayPhone||"",
   sessions:(sessions||[]).map(({name,pax,children,drinksPax,hall,pack,style,courseSelection,counters,thali})=>Object.fromEntries(Object.entries({name,pax,children,drinksPax,hall,pack,style,courseSelection,counters,thali}).filter(([,v])=>v!==undefined)))};
 }
 const info=payload?.eventInfo;
 const {field,value,sessionName}=edit;
 let affectsPO=false;
 if(["title","hall","date","venueId"].includes(field)){
  if(field==="date"){if(!validDate(value))reject("INVALID_INLINE_DATE");next.date=value;affectsPO=true;}
  if(field==="title"){next.title=text(value,100);}
  if(field==="hall"){next.hall=text(value,65);affectsPO=true;}
  if(field==="venueId"){
   if(!venues.some(v=>v.id===value&&!v.archived&&(!v.temporary||v.registered)))reject("INVALID_INLINE_VENUE");
   next.venueId=value;affectsPO=true;
  }
  if(info){info[field]=next[field];if(field==="venueId")info.venueName="";}
 }else if(field==="plannerId"){
  if(value!==""&&!people.some(p=>p.id===value))reject("INVALID_INLINE_PERSON");
  next.plannerId=value;
 }else if(field==="sessionPax"||field==="sessionChildren"){
  const name=text(sessionName,48);
  if(!["breakfast","lunch","hi tea","dinner","reception","late night snack"].includes(normName(name)))reject("INVALID_INLINE_SESSION");
  const find=rows=>rows?.find(r=>normName(r.name)===normName(name));
  let session=find(next.sessions);
  if(!session){
   if(field==="sessionChildren"||value===null||value===0)return {next,payload,unchanged:true};
   if(next.sessions.length>=20)reject("INVALID_INLINE_SESSION");
   session={name,pax:0,hall:"",pack:"No drinks"};next.sessions.push(session);
  }
  if(field==="sessionPax"){
   const pax=count(value);
   if((session.children??0)>pax)reject("CHILDREN_EXCEED_PAX");
   session.pax=pax;
  }else{
   if(value===null)delete session.children;
   else {const children=count(value);if(children>session.pax)reject("CHILDREN_EXCEED_PAX");session.children=children;}
  }
  if(info){
   if(!Array.isArray(info.sessions))reject("SHEET_REVIEW_REQUIRED");
   let target=find(info.sessions);
   if(!target){target={...session};info.sessions.push(target);}
   if(field==="sessionPax")target.pax=session.pax;
   else if(value===null)delete target.children;
   else target.children=session.children;
  }
  affectsPO=true;
 }else reject("INVALID_INLINE_FIELD");
 const changed=JSON.stringify(next)!==JSON.stringify(event);
 return {next,payload,affectsPO,unchanged:!changed&&JSON.stringify(payload)===JSON.stringify(sheet||null)};
}
