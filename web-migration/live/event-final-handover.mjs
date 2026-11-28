import {sectionModels} from "./event-section-progress.mjs";
export function finalDepartmentTargets(models){
 const release=[],withheld=[];
 for(const section of models){
  const units=section.units?.length?section.units:[section];
  for(const unit of units){
   const row={id:unit.key||section.id,hash:unit.hash,departments:section.departments};
   if(section.blocked||unit.blocked)withheld.push({...row,reason:"REVIEW_REQUIRED"});
   else if(!unit.contentPresent)withheld.push({...row,reason:"NO_CONTENT"});
   else release.push(row);
  }
 }
 return {release,withheld};
}
export async function finalDepartmentStatements(db,{event,sheet,planningRevision,actor}){
 if(sheet.status!=="Final"||!sheet.planner_approved_at||!sheet.client_approved_at)throw Error("DUAL_APPROVAL_REQUIRED");
 const targets=finalDepartmentTargets(await sectionModels(event,sheet,null,[])),receipt=crypto.randomUUID();
 const proof=JSON.stringify({revision:sheet.revision,planningRevision,sections:targets.release.map(r=>({id:r.id,departments:r.departments})),withheld:targets.withheld.map(r=>({id:r.id,reason:r.reason})),documentsReissued:false,emailSent:false});
 // First statement follows the guarded sheet write inside the same batch.
 const statements=[db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(receipt,event.id,"event-handover",event.id,"final-department-release",proof,actor)];
 for(const r of targets.release)statements.push(db.prepare("INSERT INTO ops_event_section_release(event_id,section_id,fingerprint,state,reason,updated_by) SELECT ?,?,?,'released',?,? WHERE EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=?) ON CONFLICT(event_id,section_id) DO UPDATE SET fingerprint=excluded.fingerprint,state='released',reason=excluded.reason,updated_by=excluded.updated_by,updated_at=unixepoch()").bind(event.id,r.id,r.hash,"Dual-approved Event Sheet revision "+sheet.revision,actor,receipt));
 // Withdraw stale preliminary releases only when validation requires review;
 // empty optional sections are not manufactured into released documents.
 for(const r of targets.withheld)statements.push(db.prepare("UPDATE ops_event_section_release SET state='review',reason=?,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND section_id=? AND EXISTS(SELECT 1 FROM ops_operations_audit WHERE id=?)").bind(r.reason==="REVIEW_REQUIRED"?"Current section requires review":"No current content to release",actor,event.id,r.id,receipt));
 return {statements,summary:{released:targets.release.length,withheld:targets.withheld.length}};
}
