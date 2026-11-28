// Immutable approval receipts for a saved proposal. No active release mutation.
export function cleanAmendmentApproval(x){
 if(!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).length!==5||!["baseRevision","expectedRevision","side","confirm","evidence"].every(k=>Object.hasOwn(x,k)))return null;
 if(!Number.isSafeInteger(x.baseRevision)||x.baseRevision<1||!Number.isSafeInteger(x.expectedRevision)||x.expectedRevision<1||!["planner","client"].includes(x.side)||x.confirm!==true)return null;
 if(typeof x.evidence!=="string"||x.evidence.length>500||/[\x00-\x1f]/.test(x.evidence)||x.side==="client"&&!x.evidence.trim()||x.side==="planner"&&x.evidence!=="")return null;
 return {...x,evidence:x.evidence.trim()};
}
export function amendmentApprovalId(id,base,revision,side){return ["amendment-approval",id,base,revision,side].join(":")}
export function amendmentApprovalState(rows,id,base,rev){
 const state={planner:false,client:false};
 for(const row of rows||[])for(const side of ["planner","client"])if(row.id===amendmentApprovalId(id,base,rev,side)&&row.action===side+"-confirmed")state[side]=true;
 return {...state,bothRecorded:state.planner&&state.client};
}
export async function readAmendmentApprovals(db,eventId,base,rev){
 const empty=amendmentApprovalState([],eventId,base,rev);
 if(!rev)return empty;
 const rows=await db.prepare("SELECT id,action FROM ops_operations_audit WHERE event_id=? AND record_type='event-amendment-approval' AND id IN (?,?)").bind(eventId,amendmentApprovalId(eventId,base,rev,"planner"),amendmentApprovalId(eventId,base,rev,"client")).all();
 return amendmentApprovalState(rows.results,eventId,base,rev);
}
export async function recordAmendmentApproval(db,eventId,input,actor,planningRevision){
 const fail=(error,status=422)=>({ok:false,error,status});
 const x=cleanAmendmentApproval(input);if(!x)return fail("INVALID_AMENDMENT_APPROVAL");
 const id=amendmentApprovalId(eventId,x.baseRevision,x.expectedRevision,x.side);
 const sql="INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,d.event_id,'event-amendment-approval',d.event_id,?,json_object('baseRevision',d.base_revision,'revision',d.revision,'reason',d.reason,'patch',json(d.patch),'evidence',?,'releasePending',1),? FROM ops_event_amendment_drafts d JOIN ops_event_sheet s ON s.event_id=d.event_id AND s.revision=d.base_revision JOIN ops_event_release_history h ON h.event_id=d.event_id AND h.sheet_revision=d.base_revision WHERE d.event_id=? AND d.base_revision=? AND d.revision=? AND s.status='Final' AND s.planner_approved_at IS NOT NULL AND s.client_approved_at IS NOT NULL AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) ON CONFLICT(id) DO NOTHING";
 const r=await db.prepare(sql).bind(id,x.side+"-confirmed",x.evidence,actor,eventId,x.baseRevision,x.expectedRevision,planningRevision).run();
 if(r.meta?.changes!==1)return fail("AMENDMENT_APPROVAL_STALE_OR_RECORDED",409);
 return {ok:true,approvals:await readAmendmentApprovals(db,eventId,x.baseRevision,x.expectedRevision),message:"Approval receipt saved for this proposal only. Existing approved service revision remains active."};
}
