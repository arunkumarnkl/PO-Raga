// Only project clock values. Never copy free text or persist derived shifts.
export function sheetClocks(rows){
 const times={},conflicts=new Set();
 function put(key,value){
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value||"")||conflicts.has(key))return;
  if(times[key]&&times[key]!==value){delete times[key];conflicts.add(key);return;}
  times[key]=value;
 }
 for(const row of Array.isArray(rows)?rows:[]){
  if(!row||row.hidden||row.review)continue;
  const a=String(row.activity||"").trim().toLowerCase().replace(/\s+/g," ");
  const session=String(row.session||"").trim().toLowerCase();
  const meal=a.match(/^(?:formal )?(breakfast|lunch|dinner|reception|canap[eé]s?)(?: service| starts?)?$/)?.[1];
  if(meal&&(!session||session===meal||meal.startsWith("canap"))){
   const k=meal.startsWith("canap")?"reception":meal;
   put(k+"Start",row.start);put(k+"End",row.end);
  }
  if(/^(crew access|crew arrival|staff arrival|crew access and set-up|crew access and setup)$/.test(a))put("arrivalTime",row.start);
  if(/^(supplier|venue|venue supplier) access$/.test(a))put("accessTime",row.start);
  if(session==="dinner"&&/^starters? service$/.test(a))put("starterStart",row.start);
  if(/^desserts?(?: course| service| course service)?$/.test(a)&&(!session||session==="dinner")){
   put("dessertStart",row.start);put("dessertEnd",row.end);
  }
  if(/^bar( service| opening| opens?| open)?$/.test(a)){
   if(session==="lunch")put("lunchBar",row.start);
   else put("barOpen",row.start);
   if(session!=="lunch")put("barClose",row.end);
  }
  if(/^bar clos(e|es|ing)$/.test(a))put("barClose",row.start||row.end);
  if(/^(event (finish|ends?|close)|carriages|guest departures?)$/.test(a))put("eventFinish",row.start||row.end);
  if(/^clearance( and collection| \/ collection)?$/.test(a))put("clearEnd",row.end);
 }
 return times;
}
