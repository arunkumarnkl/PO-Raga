/* Security-conscious Event Sheet duplicate detection.
   A same-day venue match is a warning, while overlapping session/hall is
   a stronger warning. Returning candidates must be scoped by the caller. */
const norm=v=>String(v||"").normalize("NFKC").trim().replace(/\s+/g," ").toLocaleLowerCase("en-GB");
const hallOf=(s,e)=>norm(s?.hall||e?.hall||"");
export function eventSheetConflicts(events,candidate,{excludeId="",canView=()=>false}={}){
 if(!candidate||!candidate.date||!candidate.venueId)return [];
 const result=[];
 for(const event of events||[]){
  if(!event||event.id===excludeId||event.date!==candidate.date||event.venueId!==candidate.venueId)continue;
  const sessions=Array.isArray(event.sessions)?event.sessions:[];
  const proposed=Array.isArray(candidate.sessions)?candidate.sessions:[];
  let overlap=[];
  for(const x of proposed)for(const y of sessions){
   if(norm(x.name)!==norm(y.name))continue;
   const h1=hallOf(x,candidate),h2=hallOf(y,event);
   if(h1&&h2&&h1!==h2)continue;
   overlap.push(x.name);
  }
  overlap=[...new Set(overlap)];
  const hidden=!canView(event);
  const strong=overlap.length>0;
  const kind=strong?"SESSION_OVERLAP":"SAME_VENUE_DATE";
  result.push({
   kind,level:strong?"high":"notice",restricted:hidden,
   ...(hidden?{}:{eventId:event.id,eventNo:event.no||"",date:event.date,
     title:event.title||"",venueId:event.venueId,
     overlappingSessions:overlap,existingSessions:sessions.map(s=>s.name)})
  });
 }
 return result.sort((a,b)=>Number(b.level==="high")-Number(a.level==="high")).slice(0,12);
}
export function eventSheetConflictSummary(conflicts){
 if(!conflicts.length)return "No matching event at this venue/date.";
 if(conflicts.some(x=>x.kind==="SESSION_OVERLAP"))
  return "Another event already uses this venue, date and one or more meal sessions. Check hall, guest counts and event identity before creating a new record.";
 return "A separate event already exists on this date at this venue. Verify that this is a different event.";
}

// Historical event numbers can repeat. Identity is the immutable event ID.
// An edit must not introduce a new duplicate number; unchanged references stay valid.
export function eventNumberInUse(events,existing,requested){
 const normalize=v=>String(v??"").trim().toLowerCase();
 const next=normalize(requested),prior=normalize(existing?.no);
 if(!next||next===prior)return false;
 return (events||[]).some(e=>e&&e.id!==existing?.id&&normalize(e.no)===next);
}
