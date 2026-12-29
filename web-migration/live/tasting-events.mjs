import {proposalCode,searchDetails} from './event-identity.mjs';
import {plannerOwnsEvent} from './weekly-planning.mjs';
import {loadLookupMasters} from './po-api.mjs';

const join=(...parts)=>parts.filter(Boolean).join(' · ');
export function choices(d,s,snapshot){
 const rows=[
  ...(d.lines||[]).filter(l=>!l.extra&&l.cuisine).map(l=>join(l.cuisine,l.title)),
  ...(d.menu?.plans||[]).flatMap(p=>(p.courses||[]).map(c=>join(p.session,c.course))),
  ...(d.menu?.food||[]).map(i=>join(i.session,i.course,i.name)),
  ...(s.menus||[]).flatMap(m=>[join(m.session,m.course),...(m.dishes||[]).map(i=>join(m.course,typeof i==='string'?i:i.name||i.dish))]),
  ...(snapshot?.items||[]).map(i=>join(snapshot.sessions?.find(m=>m.id===i.sessionId)?.name,i.menuCourse,i.name)),
  s.clientMenu?.notes
 ];
 return [...new Set(rows.filter(Boolean))].join('\n');
}
export async function tastingEvents(db,access,selected){
 const {session,client,sales,planner}=access;
 const data=JSON.parse((await db.prepare('SELECT payload FROM weekly_planning_state WHERE singleton=1').first())?.payload||'{}');
 const events=data.events||[],cases=(await db.prepare("SELECT id,owner,stage,event_id,data FROM sales_cases WHERE stage<>'Deleted'").all()).results;
 const {contacts=[],venues=[]}=await loadLookupMasters(db);
 const sources=[],busy={};
 const warn=date=>{if(date)busy[date]=(busy[date]||0)+1};
 function add(row,e){
  const d=JSON.parse(row?.data||'{}'),key=row?'s:'+row.id:'e:'+e.id,alias=e?'e:'+e.id:key;
  // A proposal remains an enquiry as it progresses through sharing and signature.
  // Imported planning records predate the status field and represent booked events.
  if(!row&&!e||e?.cancelled||e?.archived||d.archived||row?.event_id&&!e)return;
  if(row&&!['Enquiry','Draft','Shared','Viewed','Changes requested','Signed','Booking','Booked','Confirmed'].includes(row.stage))return;
  if(d.lead?.status&&!['Enquiry','Booking','Booked','Provisional','Confirmed'].includes(d.lead.status))return;
  if(row?.stage==='Draft'&&!d.lead?.status&&!e)return;
  if(e?.status&&!['Enquiry','Booking','Booked','Confirmed','Approved','Provisional'].includes(e.status))return;
  const date=e?.date||d.date,confirmed=!!(d.approval||row?.stage==='Confirmed'||e&&!['Enquiry','Tentative','Provisional','Pending'].includes(e.status));
  if(confirmed)warn(date);
  const own=!!(session?.id&&sales&&row?.owner===session.id);
  if(client?![key,alias].includes(client):!(own||planner&&plannerOwnsEvent(session,e)))return;
  sources.push({key,alias,assigned:!!(!client&&planner&&e?.plannerId&&plannerOwnsEvent(session,e)),title:e?.title||d.title||d.client||e?.no,date,confirmed,
   venue:venues.concat(data.temporaryVenues||[]).find(v=>v.id===e?.venueId)?.name||d.venue||e?.venueId,
   team:join(contacts.find(c=>c.id===e?.plannerId)?.name,d.profile?.display_name||d.lead?.manager),
   charge:!!(own||sales&&!row&&plannerOwnsEvent(session,e)),email:client||access.kitchen?'':d.email||'',eventId:e?.id,...(!client?{reference:e?.bookingCode||e?.no||d.shortCode||key}:{}),proposal:d});
 }
 for(const row of cases)add(row,events.find(e=>e.id===row.event_id));
 const linked=new Set(cases.map(r=>r.event_id));
 for(const e of events)if(!linked.has(e.id))add(null,e);
 if(!client&&!access.kitchen){
  const allowed=new Set(sources.map(r=>r.eventId).filter(Boolean));
  const details=await searchDetails(db,events.filter(e=>allowed.has(e.id)),venues.concat(data.temporaryVenues||[]));
  for(const r of sources){
   const info=details.get(r.eventId),d=r.proposal;
   r.reference=info?.bookingCode||proposalCode(d)||r.reference;
   r.number=info?.number;r.importRef=info?.importRef;r.shortCode=d.shortCode;
   r.brideName=info?.brideName||d.brideName||'';r.groomName=info?.groomName||d.groomName||'';
   r.venue=info?.venue||r.venue;
  }
 }
 const target=sources.find(r=>[r.key,r.alias].includes(client||selected));
 if(target){
  const id=target.eventId;
  const sheet=id?await db.prepare('SELECT payload,status,revision FROM ops_event_sheet WHERE event_id=?').bind(id).first():null;
  const s=JSON.parse(sheet?.payload||'{}');
  const menu=id?await db.prepare("SELECT event_json FROM ms_events WHERE planning_event_id=? AND status='draft' ORDER BY revision DESC LIMIT 1").bind(id).first():null;
  const draft=JSON.parse(menu?.event_json||'{}').draft;
  const linked=draft&&draft.sourceRevision===sheet?.revision?draft.snapshot:null;
  target.menu=client?.startsWith('s:')?choices(target.proposal,{},null):client?choices({}, {},linked):choices(target.proposal,s,linked);
  if(!client&&!access.kitchen){
   target.cuisine=[...new Set([...(target.proposal.lines||[]).filter(l=>!l.extra).map(l=>l.cuisine),...(target.proposal.menu?.plans||[]).map(m=>m.cuisine),...(s.menus||[]).map(m=>m.cuisine),s.cuisine,s.eventInfo?.cuisine].filter(v=>typeof v==='string'&&v.trim()))].join(', ');
  }
  target.staffMenu=choices(target.proposal,s,linked);
  if(!client&&!access.kitchen)target.email||=s.eventInfo?.clientEmail||s.clientEmail||s.clientContact?.email||'';
  if(sheet?.status==='Final')target.confirmed=true;
 }
 for(const r of sources)delete r.proposal;
 return {sources,busy:client?{}:busy,target};
}
