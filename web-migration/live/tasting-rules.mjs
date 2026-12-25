export const defaults={tables:[6,6,6,6,4],weekday:2,time:'12:00',tags:['Gujrati','Punjabi','Multicuisine','Afghan','Muslim','Veg']};
export const hours=['13:00','15:00','17:00','19:00'];
export const validDate=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d);
export function london(now=new Date()){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(v=>[v.type,v.value]));
 return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute;
}
export function deadline(date,config){
 const stamp=new Date(date),day=stamp.getUTCDay()||7;
 if(day<6)return null;
 stamp.setUTCDate(stamp.getUTCDate()-day+config.weekday);
 return stamp.toISOString().slice(0,10)+'T'+config.time;
}
// Only upgrade legacy days automatically when every session agrees.
export function dayCuisine(day){
 if(day.cuisine)return day.cuisine;
 const previous=new Set(day.slots.map(s=>s.tag));
 return previous.size===1?day.slots[0]?.tag||'':'';
}
export function schedule(days,config,bookings,now){
 return days.flatMap(day=>{
  const {date,slots}=day,cuisine=dayCuisine(day);
  let full=true;
  return hours.map((hour,i)=>{
   const slot=date+'T'+hour,used=bookings.filter(b=>b.slot===slot).map(b=>b.table);
   const free=config.tables.map((size,index)=>({size,table:index+1})).filter(t=>!used.includes(t.table)).sort((a,b)=>a.size-b.size);
   const {mode}=slots[i],end=deadline(date,config);
   const state=now>=slot?'Past':end&&now>=end?'Cutoff':!free.length?'Full':day.enabled===false||!cuisine||mode==='Closed'?'Closed':mode==='Auto'&&!full?'Waiting':'Open';
   full=full&&!free.length;
   return {slot,cuisine,enabled:day.enabled!==false,state,free,mode,end};
  });
 });
}
