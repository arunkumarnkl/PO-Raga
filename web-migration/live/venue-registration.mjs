// Persistent registration for new manually entered Planning venues. Legacy one-time venues stay scoped.
export function venueNameKey(v){return String(v??"").normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ")}
export function venueMatchesName(venue,name){const key=venueNameKey(name);return !!key&&[venue.name,venue.originalName,...(venue.previousNames||[])].some(v=>venueNameKey(v)===key);}
export function findVenueRegistration(existing,id,name){
 const key=venueNameKey(name),byId=id?existing.find(v=>v.id===id):null;
 if(!key)return byId?{venue:byId}:{error:"UNKNOWN_EVENT_VENUE"};
 if(byId&&venueMatchesName(byId,name))return {venue:byId};
 const matches=existing.filter(v=>venueMatchesName(v,name));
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

export function venueArchived(data,id){return Object.hasOwn(data?.venueArchive||{},id)&&data.venueArchive[id]===true}
export function venueAssignmentAllowed(data,id,old,date){return !venueArchived(data,id)||old?.venueId===id&&old.date===date}
export function archiveVenueChange(data,venue,archive,today){
 if(!venue||venue.temporary&&venue.registered!==true)return {ok:false,error:"VENUE_NOT_REGISTERED"};
 if(typeof archive!=="boolean")return {ok:false,error:"INVALID_ARCHIVE_STATUS"};
 if(archive&&(data.events||[]).some(e=>e.venueId===venue.id&&(!e.date||e.date>=today)))return {ok:false,error:"VENUE_HAS_CURRENT_OR_FUTURE_EVENTS"};
 if(venueArchived(data,venue.id)===archive)return {ok:true,unchanged:true};
 const next={...data.venueArchive};
 if(archive)Object.defineProperty(next,venue.id,{value:true,enumerable:true,configurable:true,writable:true});else delete next[venue.id];
 return {ok:true,data:{...data,venueArchive:next}};
}
