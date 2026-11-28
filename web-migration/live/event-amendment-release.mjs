import {amendmentHandoverPlan,amendmentHandoverProof} from "./event-amendment-handover.mjs";
import {sectionModels,readSectionRows} from "./event-section-progress.mjs";
import {amendmentApprovalId} from "./event-amendment-approval.mjs";
import {previewAmendmentTiming} from "./event-amendment-timing-preview.mjs";
// Narrow automatic promotion: notes and explicitly mapped same-day Breakfast/Lunch timing.
export function eligibleMealTimingChanges(event,changes,blockers){
 if(blockers.length||!changes.length)return {ok:false,reason:"STRUCTURED_TIMINGS_REQUIRE_SYNCHRONISATION"};
 for(const c of changes){
  const name=String(c.session).trim().toLowerCase();
  if(c.kind!=="meal"||!["breakfast","lunch"].includes(name)||c.before.endDay!==0||c.after.endDay!==0)return {ok:false,reason:"DOWNSTREAM_TIMING_MAPPING_NOT_READY"};
  const calc=event.calc||{};
  if(calc[name+"Start"]!==c.before.start||calc[name+"End"]!==c.before.end||calc[name+"TimingDay"])return {ok:false,reason:"APPROVED_PLANNING_TIMING_MISMATCH"};
 }
 return {ok:true};
}
function normalizedItinerary(v){
 if(!Array.isArray(v))return [];
 return v.map(r=>Object.fromEntries(["start","end","activity","session","hall","team","notes","endDay"].map(k=>[k,r[k]??(k==="endDay"?0:"")])));
}
function canonical(v){return Array.isArray(v)?v.map(canonical):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v}
export function releaseCandidate(base,draft,history,event,receipts,{allowTiming=false}={}){
 const fail=reason=>({ok:false,reason});
 if(!base||base.status!=="Final"||!base.planner_approved_at||!base.client_approved_at||!draft||draft.base_revision!==base.revision)return fail("APPROVED_BASE_CHANGED");
 if(!history||history.sheet_payload!==base.payload||!history.planning_event_payload)return fail("APPROVED_SNAPSHOT_UNAVAILABLE");
 const original=JSON.parse(base.payload),patch=JSON.parse(draft.patch),snapshot=JSON.parse(history.planning_event_payload);
 if(snapshot.id!==event.id||JSON.stringify(canonical(snapshot))!==JSON.stringify(canonical(event)))return fail("PLANNING_DEPENDENCIES_CHANGED");
 const structured=JSON.stringify(normalizedItinerary(original.itinerary))!==JSON.stringify(normalizedItinerary(patch.itinerary));
 let timing=null,nextEvent=event;
 if(structured){
  if(!allowTiming)return fail("STRUCTURED_TIMINGS_REQUIRE_SYNCHRONISATION");
  timing=previewAmendmentTiming(event,original,patch);
  const eligible=eligibleMealTimingChanges(event,timing.changes,timing.blockers);
  if(!eligible.ok)return fail(eligible.reason);
  nextEvent={...event,calc:timing.planningPreview.calc};
 }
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
 const payload={...original,...(structured?{itinerary:patch.itinerary}:{}),runSheet:patch.runSheet,clientApprovalEvidence:sides.client.evidence};
 if(JSON.stringify(payload).length>1150000)return fail("EVENT_SHEET_TOO_LARGE");
 return {ok:true,payload,planner:sides.planner,client:sides.client,revision:base.revision+1,nextEvent,timingChanges:timing?.changes||[]};
}
export async function tryReleaseAmendment(db,event,planningRevision,baseRevision,revision,actor,{allowTiming=false,planningData=null}={}){
 const hold=reason=>({released:false,reason});
 const [base,draft,history,approvalRows]=await Promise.all([
  db.prepare("SELECT event_id,revision,status,payload,planner_approved_at,client_approved_at FROM ops_event_sheet WHERE event_id=?").bind(event.id).first(),
  db.prepare("SELECT base_revision,revision,reason,patch FROM ops_event_amendment_drafts WHERE event_id=?").bind(event.id).first(),
  db.prepare("SELECT sheet_payload,planning_event_payload FROM ops_event_release_history WHERE event_id=? AND sheet_revision=?").bind(event.id,baseRevision).first(),
  db.prepare("SELECT id,action,payload,recorded_at FROM ops_operations_audit WHERE event_id=? AND record_type='event-amendment-approval' AND id IN (?,?)").bind(event.id,amendmentApprovalId(event.id,baseRevision,revision,"planner"),amendmentApprovalId(event.id,baseRevision,revision,"client")).all()
 ]);
 if(base?.revision!==baseRevision||draft?.revision!==revision)return hold("AMENDMENT_REVISION_CONFLICT");
 const c=releaseCandidate(base,draft,history,event,approvalRows.results,{allowTiming});if(!c.ok)return hold(c.reason);
 const structured=c.timingChanges.length>0;
 if(structured&&(!Array.isArray(planningData?.events)||planningData.events.filter(e=>e.id===event.id).length!==1))return hold("PLANNING_SNAPSHOT_REQUIRED");
 const payload=JSON.stringify(c.payload),releaseId=crypto.randomUUID();
 const next={...base,revision:c.revision,payload,planner_approved_at:c.planner.recorded_at,client_approved_at:c.client.recorded_at};
 const rows=await readSectionRows(db,[event.id]);
 if(rows.sheets.get(event.id)?.revision!==baseRevision||rows.sheets.get(event.id)?.payload!==base.payload)return hold("AMENDMENT_REVISION_CONFLICT");
 const oldModels=await sectionModels(event,base,rows.drafts.get(event.id),rows.releases);
 const models=await sectionModels(c.nextEvent,next,rows.drafts.get(event.id),rows.releases);
 const handoverPlan=amendmentHandoverPlan(models,oldModels,{structured});
 const targets=handoverPlan.promote;
 const releaseProof=JSON.stringify(rows.releases.map(r=>({id:r.section_id,fingerprint:r.fingerprint,state:r.state})));
 // Guard both the proposal and exact receipt bytes, current Planning revision, and archived base.
 const sheetGuard="event_id=? AND status='Final' AND revision=? AND payload=? AND planner_approved_at IS NOT NULL AND client_approved_at IS NOT NULL AND EXISTS(SELECT 1 FROM ops_event_amendment_drafts WHERE event_id=? AND base_revision=? AND revision=? AND patch=? AND reason=?) AND EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=? AND event_id=? AND payload=?) AND EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=? AND event_id=? AND payload=?) AND NOT EXISTS(SELECT 1 FROM ops_event_release_history WHERE event_id=? AND sheet_revision=?) AND (SELECT COUNT(*) FROM ops_event_section_release WHERE event_id=?)=json_array_length(?) AND NOT EXISTS(SELECT 1 FROM ops_event_section_release x WHERE x.event_id=? AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE json_extract(j.value,\'$.id\')=x.section_id AND json_extract(j.value,\'$.fingerprint\')=x.fingerprint AND json_extract(j.value,\'$.state\')=x.state))";
 const guardArgs=[event.id,baseRevision,base.payload,event.id,baseRevision,revision,draft.patch,draft.reason,c.planner.id,event.id,c.planner.payload,c.client.id,event.id,c.client.payload,event.id,c.revision,event.id,releaseProof,event.id,releaseProof];
 const nextPlanningRevision=planningRevision+(structured?1:0);
 const planningPayload=structured?JSON.stringify({...planningData,events:planningData.events.map(e=>e.id===event.id?c.nextEvent:e)}):null;
 // Planning first, so the existing final-sheet history trigger captures the new Planning bytes.
 const planningWrite=structured?db.prepare("UPDATE weekly_planning_state SET revision=?,payload=?,updated_by=?,updated_at=unixepoch() WHERE singleton=1 AND revision=? AND EXISTS(SELECT 1 FROM ops_event_sheet WHERE "+sheetGuard+")").bind(nextPlanningRevision,planningPayload,actor,planningRevision,...guardArgs):null;
 const update=db.prepare("UPDATE ops_event_sheet SET revision=?,payload=?,planner_approved_at=?,client_approved_at=?,updated_by=?,updated_at=unixepoch() WHERE "+sheetGuard+" AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)"+(structured?" AND changes()=1":"")).bind(c.revision,payload,c.planner.recorded_at,c.client.recorded_at,actor,...guardArgs,nextPlanningRevision);
 // Force a transaction rollback if the intended Planning bytes exist but the final
 // sheet update did not succeed. sheet_revision is NOT NULL in the archive schema.
 const atomicGuard=structured?db.prepare("INSERT INTO ops_event_release_history(event_id,sheet_revision,sheet_payload,planner_approved_at,client_approved_at,released_by,provenance) SELECT ?,NULL,'{}',1,1,?,'at-final-approval' WHERE EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=? AND payload=?) AND changes()<>1").bind(event.id,actor,nextPlanningRevision,planningPayload):null;
 const receipt=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(releaseId,event.id,"event-amendment",event.id,"automatically-released",JSON.stringify({baseRevision,amendmentRevision:revision,sheetRevision:c.revision,scope:structured?"meal-timings":"run-sheet-notes",reviewIssuedDocuments:true}),actor);
 const mark=targets.map(t=>db.prepare("INSERT INTO ops_event_section_release(event_id,section_id,fingerprint,state,reason,updated_by) SELECT ?,?,?,'released',?,? WHERE EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=?) ON CONFLICT(event_id,section_id) DO UPDATE SET fingerprint=excluded.fingerprint,state='released',reason=excluded.reason,updated_by=excluded.updated_by,updated_at=unixepoch()").bind(event.id,t.id,t.hash,"Dual-approved run-sheet amendment",actor,releaseId));
 const remove=db.prepare("DELETE FROM ops_event_amendment_drafts WHERE event_id=? AND base_revision=? AND revision=? AND EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=?)").bind(event.id,baseRevision,revision,releaseId);
 const alerts=c.timingChanges.map(t=>db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=?)").bind(crypto.randomUUID(),event.id,"shared-timing",event.id,"approved-meal-timing-confirmed",JSON.stringify({session:t.session,...t.after,planningRevision:nextPlanningRevision,sheetRevision:c.revision,operationalReviewRequired:true}),actor,releaseId));
 const review=handoverPlan.withdraw.map(t=>db.prepare("UPDATE ops_event_section_release SET state='review',reason=?,updated_at=unixepoch() WHERE event_id=? AND section_id=? AND EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=?)").bind("Amendment requires departmental review",event.id,t.id,releaseId));
 const handover=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=?)").bind(crypto.randomUUID(),event.id,"event-handover",event.id,"final-department-release",JSON.stringify(amendmentHandoverProof(handoverPlan,{revision:c.revision,baseRevision,planningRevision:nextPlanningRevision})),actor,releaseId);
 const writes=await db.batch([...(planningWrite?[planningWrite]:[]),update,receipt,...(atomicGuard?[atomicGuard]:[]),...mark,...alerts,...review,handover,remove]);
 const written=writes[structured?1:0];
 return written.meta?.changes===1?{released:true,sheetRevision:c.revision,planningRevision:nextPlanningRevision,timingChanges:c.timingChanges.length,handover:{affectedDepartments:handoverPlan.affectedDepartments,released:handoverPlan.release.length,withheld:handoverPlan.withheld.length,emailSent:false}}:{released:false,reason:"AMENDMENT_REVISION_CONFLICT"};
}
