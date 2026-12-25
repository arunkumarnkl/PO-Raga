// Hall changes belong to a single event. Never infer a session from its
// position or a room shared with a different meal.
const norm=v=>String(v??"").trim().toLowerCase().replace(/\s+/g," ");
export function sessionRooms(info={},event={}){
 const rooms=new Map();
 for(const s of info.sessions??event.sessions??[]){
  const key=norm(s.name);
  if(key)rooms.set(key,rooms.has(key)?null:{...s,hall:s.hall||(info.hall??event.hall??"")});
 }
 return rooms;
}
function linked(row){
 try{
  const [kind,name]=JSON.parse(row.timingLink);
  if(["meal","bar","course"].includes(kind)&&norm(name)===norm(row.session))return true;
 }catch{}
 const s=norm(row.session);
 return !!s&&[s,s+" service","formal "+s+" service","bar service","bar opening","bar","bar last orders"].includes(norm(row.activity));
}
export function alignHalls(data,previous={},event={}){
 const before=sessionRooms(previous.eventInfo,event),after=sessionRooms(data.eventInfo,event);
 const result={...data};
 // Old drafts can have a newer session hall than the read-only service row.
 // Use that row as evidence only for inherited setup rows, never free text.
 const stale=new Map();
 for(const r of previous.itinerary||[]){
  if(!r?.hall||!linked(r))continue;
  const key=norm(r.session),hall=norm(r.hall);
  if(!stale.has(key))stale.set(key,new Set());
  stale.get(key).add(hall);
 }
 for(const field of ["itinerary","hallSetup","seating","floorFixtures","barSessionTimings","customMealTimings"]){
  if(!Array.isArray(data[field]))continue;
  result[field]=data[field].map(r=>{
   if(!r||typeof r!=="object")return r;
   const key=norm(r.session),meal=after.get(key),was=before.get(key);
   if(!meal||meal.hall===r.hall)return r;
   const inherited=was&&norm(was.hall)===norm(r.hall)&&was.hall!==meal.hall;
   const staleLink=stale.get(key)?.size===1&&stale.get(key).has(norm(r.hall))&&
    (field==="seating"||field==="floorFixtures"||field==="hallSetup"&&!data.hallSetup.some(x=>norm(x?.session)===key&&norm(x?.hall)===norm(meal.hall)));
   if(field==="itinerary"&&!linked(r))return r;
   if(field!=="itinerary"&&!inherited&&!staleLink)return r;
   return {...r,hall:meal.hall};
  });
 }
 // Splitting a shared bar must reveal the retained interval in its new hall.
 if(Array.isArray(result.itinerary)&&result.itinerary.some((r,i)=>r!==data.itinerary[i])){
  const rows=result.itinerary;
  result.itinerary=rows.map(r=>r?.hidden&&norm(r.activity)==="bar service"&&!rows.some(x=>x&&!x.hidden&&norm(x.activity)==="bar service"&&norm(x.hall)===norm(r.hall)&&x.start===r.start&&x.end===r.end)?{...r,hidden:false}:r);
 }
 return result;
}

export function printRooms(sheet,event){
 const raw=sheet.data||{};
 if(sheet.archive||sheet.status==="Final"||sheet.plannerApproved||sheet.clientApproved)return raw;
 return alignHalls(raw,raw,event);
}
