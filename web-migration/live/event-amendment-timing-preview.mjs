import {prepareMealTiming,prepareBarTiming} from "./event-timing-model.mjs";
// Read-only reconciliation. No approved, Planning, staffing, PO or dispatch records are written.
export function classifyTimingAmendment(event,original,proposed){
 const norm=v=>String(v??"").trim().toLowerCase().replace(/\s+/g," ");
 const fields=["activity","session","hall","team","notes"],times=["start","end","endDay"];
 const before=Array.isArray(original)?original:[],after=Array.isArray(proposed)?proposed:[];
 const result={changes:[],blockers:[]};
 const add=(index,reason)=>result.blockers.push({row:index+1,reason});
 if(before.length!==after.length){result.blockers.push({row:null,reason:"ITINERARY_ROW_ADDED_OR_REMOVED"});return result;}
 for(let i=0;i<before.length;i++){
  const a=before[i],b=after[i];
  if(fields.some(k=>(a[k]??"")!==(b[k]??""))){add(i,"ACTIVITY_OR_SCOPE_CHANGED");continue;}
  if(times.every(k=>(a[k]??(k==="endDay"?0:""))===(b[k]??(k==="endDay"?0:""))))continue;
  const name=norm(b.session),activity=norm(b.activity),matches=(event.sessions||[]).filter(s=>norm(s.name)===name);
  if(matches.length!==1){add(i,"SESSION_NOT_UNIQUE");continue;}
  const hall=matches[0].hall||event.hall||"";
  if(b.hall&&norm(b.hall)!==norm(hall)){add(i,"HALL_CHANGED");continue;}
  const kind=activity==="bar service"?"bar":[name,name+" service"].includes(activity)?"meal":null;
  if(!kind){add(i,"ACTIVITY_TIMING_NOT_MAPPED");continue;}
  const validTime=v=>typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  if(!validTime(b.start)||!validTime(b.end)||![undefined,0,1].includes(b.endDay)||(b.endDay===1?b.end>=b.start:b.end<=b.start)){add(i,"INVALID_OR_UNCONFIRMED_INTERVAL");continue;}
  const same=after.filter(r=>norm(r.session)===name&&(!r.hall||norm(r.hall)===norm(hall))&&(kind==="bar"?norm(r.activity)==="bar service":[name,name+" service"].includes(norm(r.activity))));
  if(same.length!==1){add(i,"AMBIGUOUS_SERVICE_ROWS");continue;}
  result.changes.push({row:i+1,kind,session:matches[0].name,hall,before:{start:a.start||"",end:a.end||"",endDay:a.endDay===1?1:0},after:{start:b.start,end:b.end,endDay:b.endDay===1?1:0}});
 }
 return result;
}
export function previewAmendmentTiming(event,original,proposal){
 const classified=classifyTimingAmendment(event,original?.itinerary,proposal?.itinerary);
 let candidate=event,sheet={...original,itinerary:proposal.itinerary};
 const changes=[],blockers=[...classified.blockers];
 for(const c of classified.changes){
  const input={session:c.session,...c.after};
  const r=c.kind==="bar"?prepareBarTiming(candidate,sheet,input):prepareMealTiming(candidate,sheet,input);
  if(!r.ok){blockers.push({row:c.row,reason:r.error});continue;}
  changes.push(c);candidate=r.event;sheet=r.sheet;
 }
 return {changes,blockers,requiresOperationalSync:changes.length>0,planningPreview:{calc:candidate.calc||{},barSessionTimings:candidate.barSessionTimings||[]}};
}
