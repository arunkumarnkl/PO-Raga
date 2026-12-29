// Public-facing reference only. The stable relational keys never change.
export function venueCode(name){
 const words=String(name||'').normalize('NFKD').toUpperCase().match(/[A-Z]+/g)||[];
 if(!words.length)return '';
 if(words.join(' ')==='ADDINGTON PALACE')return 'ADP';
 const initials=words.map(w=>w[0]).join('');
 return (words.length>=3?initials:words.length===2?words[0].slice(0,2)+words[1][0]+words[0].slice(2):words[0]).padEnd(3,'X').slice(0,3)
}
export function eventCode(date,venue,last,override){
 const code=/^[A-Z]{3,4}$/.test(override)?override:venueCode(venue),surname=String(last||'').normalize('NFKC').trim().toUpperCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,'');
 return /^\d{4}-\d\d-\d\d$/.test(date)&&code&&surname?date.slice(2).replaceAll('-','')+'-'+code+'-'+surname:''
}
export const bookingName=d=>d?.lead?.last?.trim()||d?.client?.trim().split(/\s+/).at(-1)||'';
export const proposalCode=d=>eventCode(d.date,d.venue,bookingName(d),d.shortCode);
export async function withReferences(response,db){
 if(!response.ok)return response;
 const result=await response.clone().json();
 const events=result?.state?.events;
 if(!events?.length||!['OPM','Finance','GM','Planner'].includes(result.role))return response;
 const refs=await bookingReferences(db,events,result.state.venues);
 for(const e of events)e.bookingCode=refs.get(e.id)||'';
 return Response.json(result,{headers:{'Cache-Control':'private,no-store'}})
}

export async function bookingReferences(db,events,venues=[]){
 const refs=new Map();
 if(!events.length)return refs;
 try{
 const ids=JSON.stringify(events.map(x=>x.id));
 const rows=(await db.prepare("SELECT event_id,json_extract(data,'$.planningIds') children, json_extract(data,'$.date') date,json_extract(data,'$.shortCode') shortCode,json_extract(data,'$.venue') venue,json_extract(data,'$.lead.last') last,json_extract(data,'$.client') client FROM sales_cases WHERE event_id IS NOT NULL").all()).results;
 const names=(await db.prepare("SELECT substr(account,3) id,json_extract(detail,'$.surname') surname FROM event_account_entries WHERE action='Identity' AND substr(account,3) IN (SELECT value FROM json_each(?)) ORDER BY revision").bind(ids).all()).results;
 const codes=new Map(rows.map(r=>[r.event_id,proposalCode({...r,lead:{last:r.last}})])),direct=new Map(names.map(r=>[r.id,r.surname]));
 for(const r of rows)if(r.children&&codes.get(r.event_id))JSON.parse(r.children).forEach((id,i)=>codes.set(id,proposalCode({...r,lead:{last:r.last}})+'-'+String(i+1).padStart(2,'0')));
 for(const e of events){
  const venue=venues?.find(v=>v.id===e.venueId);
  const code=codes.get(e.id)||eventCode(e.date,venue?.name,direct.get(e.id),venue?.shortCode);if(code)refs.set(e.id,code)
 }
 }catch(e){if(!/no such table: (sales_cases|event_account_entries)/i.test(e.message))throw e}
 return refs
}

// Only pass events already filtered by the calling workflow's access checks.
export async function searchDetails(db,events,venues){
 const result=new Map();
 if(!events.length)return result;
 const codes=await bookingReferences(db,events,venues);
 const ids=JSON.stringify(events.map(e=>e.id));
 const sheets=await db.prepare(`SELECT event_id,
 json_extract(payload,'$.brideName') bride,json_extract(payload,'$.groomName') groom,
 json_extract(payload,'$.eventInfo.venueName') venue
 FROM ops_event_sheet WHERE event_id IN (SELECT value FROM json_each(?))`).bind(ids).all();
 const byId=new Map(sheets.results.map(s=>[s.event_id,s]));
 const places=new Map(venues.map(v=>[v.id,v.name]));
 for(const e of events){
  const s=byId.get(e.id);
  result.set(e.id,{bookingCode:codes.get(e.id)||e.bookingCode||'',number:e.no||'',importRef:e.importRef||'',
   venue:places.get(e.venueId)||s?.venue||e.venue||'',brideName:s?.bride||e.brideName||'',groomName:s?.groom||e.groomName||''});
 }
 return result
}
