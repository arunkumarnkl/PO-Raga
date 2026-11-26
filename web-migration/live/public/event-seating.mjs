/* Event-scoped seating and dietary requirements. Seat 0 denotes whole-table instructions. */
export function validateSeating(value,sessions=[],defaultHall=""){
 if(value===undefined)return true;
 if(!Array.isArray(value)||value.length>250)return false;
 const scopes=new Set(sessions.map(s=>JSON.stringify([s.name,s.hall||defaultHall||""])));
 const ids=new Set(),numbers=new Set();
 const str=(v,max,nonempty=false)=>typeof v==="string"&&v.length<=max&&!/[\x00-\x1f]/.test(v)&&(!nonempty||v.trim().length>0);
 const shape=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
 for(const t of value){
  if(!shape(t,["id","session","hall","number","capacity","requirements"])||!str(t.id,64,true)||!/^[a-z0-9-]+$/i.test(t.id)||ids.has(t.id)||!str(t.session,80,true)||!str(t.hall,100)||!scopes.has(JSON.stringify([t.session,t.hall]))||!str(t.number,20,true)||!Number.isInteger(t.capacity)||t.capacity<1||t.capacity>100||!Array.isArray(t.requirements)||t.requirements.length>t.capacity+1)return false;
  const key=JSON.stringify([t.session,t.hall,t.number.trim().toLowerCase()]);if(numbers.has(key))return false;ids.add(t.id);numbers.add(key);
  const seats=new Set();
  for(const r of t.requirements){
   if(!shape(r,["seat","diet","allergy","notes"])||!Number.isInteger(r.seat)||r.seat<0||r.seat>t.capacity||seats.has(r.seat)||!str(r.diet,120)||!str(r.allergy,180)||!str(r.notes,240)||![r.diet,r.allergy,r.notes].some(s=>s.trim()))return false;
   seats.add(r.seat);
  }
 }
 return true;
}
export function seatingReport(tables=[]){
 return tables.map(t=>({...t,requirements:[...t.requirements].sort((a,b)=>a.seat-b.seat),affected:t.requirements.some(r=>r.seat===0)?t.capacity:new Set(t.requirements.map(r=>r.seat)).size})).sort((a,b)=>a.session.localeCompare(b.session)||a.hall.localeCompare(b.hall)||a.number.localeCompare(b.number,undefined,{numeric:true}));
}
