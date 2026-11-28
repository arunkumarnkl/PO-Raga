import {sectionModels} from "./event-section-progress.mjs";
import {amendmentApprovalId} from "./event-amendment-approval.mjs";
// Narrow automatic promotion: no structured itinerary or linked Planning changes.
function normalizedItinerary(v){
 if(!Array.isArray(v))return [];
 return v.map(r=>Object.fromEntries(["start","end","activity","session","hall","team","notes","endDay"].map(k=>[k,r[k]??(k==="endDay"?0:"")])));
}
function canonical(v){return Array.isArray(v)?v.map(canonical):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v}
export function releaseCandidate(base,draft,history,event,receipts){
 const fail=reason=>({ok:false,reason});
 if(!base||base.status!=="Final"||!base.planner_approved_at||!base.client_approved_at||!draft||draft.base_revision!==base.revision)return fail("APPROVED_BASE_CHANGED");
 if(!history||history.sheet_payload!==base.payload||!history.planning_event_payload)return fail("APPROVED_SNAPSHOT_UNAVAILABLE");
 const original=JSON.parse(base.payload),patch=JSON.parse(draft.patch),snapshot=JSON.parse(history.planning_event_payload);
 if(snapshot.id!==event.id||JSON.stringify(canonical(snapshot))!==JSON.stringify(canonical(event)))return fail("PLANNING_DEPENDENCIES_CHANGED");
 if(JSON.stringify(normalizedItinerary(original.itinerary))!==JSON.stringify(normalizedItinerary(patch.itinerary)))return fail("STRUCTURED_TIMINGS_REQUIRE_SYNCHRONISATION");
 if(typeof patch.runSheet!=="string"||patch.runSheet.length>1800)return fail("INVALID_PROPOSAL");
 const sides={};
 for(const r of receipts||[]){
  const side=r.action==="planner-confirmed"?"planner":r.action==="client-confirmed"?"client":null;
  if(!side||r.id!==["amendment-approval",event.id,base.revision,draft.revision,side].join(":"))continue;
  const p=JSON.parse(r.payload);
  if(p.baseRevision!==base.revision||p.revision!==draft.revision||p.reason!==draft.reason||JSON.stringify(canonical(p.patch))!==JSON.stringify(canonical(patch))||!Number.isSafeInteger(r.recorded_at)||r.recorded_at<=0||side==="client"&&!p.evidence?.trim())continue;
  sides[side]={...r,evidence:p.evidence};
 }
 if(!sides.planner||!sides.client)return fail("BOTH_APPROVALS_REQUIRED");
 const payload={...original,runSheet:patch.runSheet,clientApprovalEvidence:sides.client.evidence};
 if(JSON.stringify(payload).length>1150000)return fail("EVENT_SHEET_TOO_LARGE");
 return {ok:true,payload,planner:sides.planner,client:sides.client,revision:base.revision+1};
}
export async function tryReleaseAmendment(db,event,planningRevision,baseRevision,revision,actor){
 const hold=reason=>({released:false,reason});
 const [base,draft,history,approvalRows]=await Promise.all([
  db.prepare("SELECT event_id,revision,status,payload,planner_approved_at,client_approved_at FROM ops_event_sheet WHERE event_id=?").bind(event.id).first(),
  db.prepare("SELECT base_revision,revision,reason,patch FROM ops_event_amendment_drafts WHERE event_id=?").bind(event.id).first(),
  db.prepare("SELECT sheet_payload,planning_event_payload FROM ops_event_release_history WHERE event_id=? AND sheet_revision=?").bind(event.id,baseRevision).first(),
  db.prepare("SELECT id,action,payload,recorded_at FROM ops_operations_audit WHERE event_id=? AND record_type='event-amendment-approval' AND id IN (?,?)").bind(event.id,amendmentApprovalId(event.id,baseRevision,revision,"planner"),amendmentApprovalId(event.id,baseRevision,revision,"client")).all()
 ]);
 if(base?.revision!==baseRevision||draft?.revision!==revision)return hold("AMENDMENT_REVISION_CONFLICT");
 const c=releaseCandidate(base,draft,history,event,approvalRows.results);if(!c.ok)return hold(c.reason);
 const payload=JSON.stringify(c.payload),releaseId=crypto.randomUUID();
 const next={...base,revision:c.revision,payload,planner_approved_at:c.planner.recorded_at,client_approved_at:c.client.recorded_at};
 const models=await sectionModels(event,next,null,[]);
 const itinerary=models.find(m=>m.id==="itinerary");
 const targets=itinerary.units.length?itinerary.units.map(u=>({id:u.key,hash:u.hash})):[{id:itinerary.id,hash:itinerary.hash}];
 // Guard both the proposal and exact receipt bytes, current Planning revision, and archived base.
 const update=db.prepare("UPDATE ops_event_sheet SET revision=?,payload=?,planner_approved_at=?,client_approved_at=?,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND status='Final' AND revision=? AND payload=? AND planner_approved_at IS NOT NULL AND client_approved_at IS NOT NULL AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND EXISTS(SELECT 1 FROM ops_event_amendment_drafts WHERE event_id=? AND base_revision=? AND revision=? AND patch=? AND reason=?) AND EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=? AND event_id=? AND payload=?) AND EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=? AND event_id=? AND payload=?) AND NOT EXISTS(SELECT 1 FROM ops_event_release_history WHERE event_id=? AND sheet_revision=?)").bind(c.revision,payload,c.planner.recorded_at,c.client.recorded_at,actor,event.id,baseRevision,base.payload,planningRevision,event.id,baseRevision,revision,draft.patch,draft.reason,c.planner.id,event.id,c.planner.payload,c.client.id,event.id,c.client.payload,event.id,c.revision);
 const receipt=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(releaseId,event.id,"event-amendment",event.id,"automatically-released",JSON.stringify({baseRevision,amendmentRevision:revision,sheetRevision:c.revision,scope:"run-sheet-notes",reviewIssuedDocuments:true}),actor);
 const mark=targets.map(t=>db.prepare("INSERT INTO ops_event_section_release(event_id,section_id,fingerprint,state,reason,updated_by) SELECT ?,?,?,'released',?,? WHERE EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=?) ON CONFLICT(event_id,section_id) DO UPDATE SET fingerprint=excluded.fingerprint,state='released',reason=excluded.reason,updated_by=excluded.updated_by,updated_at=unixepoch()").bind(event.id,t.id,t.hash,"Dual-approved run-sheet amendment",actor,releaseId));
 const remove=db.prepare("DELETE FROM ops_event_amendment_drafts WHERE event_id=? AND base_revision=? AND revision=? AND EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=?)").bind(event.id,baseRevision,revision,releaseId);
 const [written]=await db.batch([update,receipt,...mark,remove]);
 return written.meta?.changes===1?{released:true,sheetRevision:c.revision}:{released:false,reason:"AMENDMENT_REVISION_CONFLICT"};
}
