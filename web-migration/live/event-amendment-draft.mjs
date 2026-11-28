import {readAmendmentApprovals} from "./event-amendment-approval.mjs";
// Draft-only amendment store. Current approved Event Sheet and issued documents are never written here.
export function cleanAmendment(input){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).some(k=>!["baseRevision","expectedRevision","reason","itinerary","runSheet"].includes(k)))return null;
 if(!Number.isSafeInteger(input.baseRevision)||input.baseRevision<1||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)return null;
 const text=(v,max)=>typeof v==="string"&&v.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v);
 if(!text(input.reason,500)||!input.reason.trim()||!text(input.runSheet,1800)||!Array.isArray(input.itinerary)||input.itinerary.length>80)return null;
 const limits={activity:180,session:80,hall:100,team:80,notes:500};
 const time=v=>typeof v==="string"&&(v===""||/^([01]\d|2[0-3]):[0-5]\d$/.test(v));
 const rows=[];
 for(const r of input.itinerary){
  if(!r||typeof r!=="object"||Array.isArray(r)||Object.keys(r).some(k=>!["start","end","endDay",...Object.keys(limits)].includes(k)))return null;
  if(!time(r.start)||!time(r.end)||Object.entries(limits).some(([k,max])=>!text(r[k]??"",max)))return null;
  if(r.endDay!==undefined&&r.endDay!==1)return null;
  if(r.endDay===1&&(!r.start||!r.end||r.end>=r.start)||r.endDay!==1&&r.start&&r.end&&r.end<r.start)return null;
  if(!r.activity?.trim()&&(r.start||r.end||r.session||r.hall||r.team||r.notes))return null;
  if(!r.activity?.trim())continue;
  rows.push({start:r.start,end:r.end,...(r.endDay===1?{endDay:1}:{}),...Object.fromEntries(Object.keys(limits).map(k=>[k,r[k]??""]))});
 }
 return {baseRevision:input.baseRevision,expectedRevision:input.expectedRevision,reason:input.reason.trim(),patch:{itinerary:rows,runSheet:input.runSheet}};
}
export function projectAmendment(base,row){
 if(!base||base.status!=="Final"||!base.planner_approved_at||!base.client_approved_at)return null;
 const data=JSON.parse(base.payload);
 const patch=row?JSON.parse(row.patch):{itinerary:Array.isArray(data.itinerary)?data.itinerary:[],runSheet:data.runSheet||""};
 return {baseRevision:base.revision,revision:row?.revision||0,reason:row?.reason||"",itinerary:patch.itinerary,runSheet:patch.runSheet,stale:!!row&&row.base_revision!==base.revision};
}
export async function readAmendment(db,eventId,base){
 if(base?.status!=="Final"||!base.planner_approved_at||!base.client_approved_at)return null;
 const captured=await db.prepare("SELECT 1 FROM ops_event_release_history WHERE event_id=? AND sheet_revision=?").bind(eventId,base.revision).first();
 if(!captured)return null;
 const row=await db.prepare("SELECT base_revision,revision,reason,patch FROM ops_event_amendment_drafts WHERE event_id=?").bind(eventId).first();
 const proposal=projectAmendment(base,row);
 return {...proposal,approvals:await readAmendmentApprovals(db,eventId,proposal.baseRevision,proposal.stale?0:proposal.revision)};
}
export async function saveAmendment(db,eventId,input,actor,planningRevision){
 const fail=(error,status=422)=>({ok:false,error,status});
 const x=cleanAmendment(input);if(!x)return fail("INVALID_AMENDMENT");
 const guard="EXISTS(SELECT 1 FROM ops_event_sheet s JOIN ops_event_release_history h ON h.event_id=s.event_id AND h.sheet_revision=s.revision WHERE s.event_id=? AND s.revision=? AND s.status='Final' AND s.planner_approved_at IS NOT NULL AND s.client_approved_at IS NOT NULL) AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)";
 const patch=JSON.stringify(x.patch);
 const write=x.expectedRevision===0?
  db.prepare("INSERT INTO ops_event_amendment_drafts(event_id,base_revision,revision,reason,patch,updated_by) SELECT ?,?,1,?,?,? WHERE "+guard+" ON CONFLICT(event_id) DO NOTHING").bind(eventId,x.baseRevision,x.reason,patch,actor,eventId,x.baseRevision,planningRevision):
  db.prepare("UPDATE ops_event_amendment_drafts SET revision=revision+1,reason=?,patch=?,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND base_revision=? AND revision=? AND "+guard).bind(x.reason,patch,actor,eventId,x.baseRevision,x.expectedRevision,eventId,x.baseRevision,planningRevision);
 const next=x.expectedRevision+1;
 const [result]=await db.batch([write,db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),eventId,"event-amendment",eventId,"draft-saved",JSON.stringify({baseRevision:x.baseRevision,revision:next,reason:x.reason}),actor)]);
 if(result.meta?.changes!==1)return fail("AMENDMENT_REVISION_CONFLICT",409);
 return {ok:true,amendment:{baseRevision:x.baseRevision,revision:next,reason:x.reason,...x.patch,stale:false,approvals:{planner:false,client:false,bothRecorded:false}},message:"Amendment draft saved. Approved service revision is unchanged."};
}
