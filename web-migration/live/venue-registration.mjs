// Persistent registration for new manually entered Planning venues. Legacy one-time venues stay scoped.
export function venueNameKey(v){return String(v??"").normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ")}
export function findVenueRegistration(existing,id,name){
 const key=venueNameKey(name),byId=id?existing.find(v=>v.id===id):null;
 if(!key)return byId?{venue:byId}:{error:"UNKNOWN_EVENT_VENUE"};
 if(byId&&venueNameKey(byId.name)===key)return {venue:byId};
 const matches=existing.filter(v=>venueNameKey(v.name)===key);
 return matches.length>1?{error:"AMBIGUOUS_VENUE_NAME"}:matches.length===1?{venue:matches[0]}:{venue:null};
}
export function retainRegisteredVenues(incoming,previous,events){
 const used=new Set(events.map(e=>e.venueId)),old=new Map(previous.map(v=>[v.id,v]));
 const rows=incoming.map(v=>old.get(v.id)?.registered===true?{...v,registered:true}:v);
 for(const v of previous)if(v.registered===true&&!rows.some(r=>r.id===v.id))rows.push(v);
 return rows.filter(v=>v.registered===true||used.has(v.id));
}
export function visiblePlanningVenues(venues,events){
 const used=new Set(events.map(e=>e.venueId));
 return venues.filter(v=>v.registered===true||used.has(v.id));
}
