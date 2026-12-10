// Persistent operational timing review notices backed by existing immutable audit records.
export function timingAlert(row){
 try{
  const p=JSON.parse(row.payload);
  if(p.operationalReviewRequired!==true||!Number.isSafeInteger(p.sheetRevision)||typeof p.session!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(p.start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(p.end))return null;
  return {id:row.id,kind:row.action==="draft-operational-timing-confirmed"?"Schedule":row.action==="draft-bar-timing-confirmed"?"Bar":"Meal",session:p.session,start:p.start,end:p.end,endDay:p.endDay===1?1:0,sheetRevision:p.sheetRevision,recordedAt:row.recorded_at};
 }catch{return null;}
}
export function validateTimingReview(input){
 return !!input&&typeof input==="object"&&!Array.isArray(input)&&Object.keys(input).length===2&&typeof input.alertId==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(input.alertId)&&typeof input.note==="string"&&input.note.trim().length>0&&input.note.length<=500&&!/[\x00-\x1f]/.test(input.note);
}
export async function pendingTimingAlerts(db,eventId){
 const result=await db.prepare("SELECT a.id,a.action,a.payload,a.recorded_at FROM ops_operations_audit a WHERE a.event_id=? AND a.record_type='shared-timing' AND a.action IN ('draft-meal-timing-confirmed','draft-bar-timing-confirmed','approved-meal-timing-confirmed','draft-operational-timing-confirmed') AND NOT EXISTS(SELECT 1 FROM ops_operations_audit r WHERE r.event_id=a.event_id AND r.record_type='shared-timing-review' AND r.record_id=a.id AND r.action='review-recorded') ORDER BY a.recorded_at DESC,a.id DESC LIMIT 21").bind(eventId).all();
 const rows=(result.results||[]);return {alerts:rows.slice(0,20).map(timingAlert).filter(Boolean),more:rows.length>20};
}
export async function recordTimingReview(db,eventId,planningRevision,input,actor){
 if(!validateTimingReview(input))return {ok:false,error:"INVALID_TIMING_REVIEW",status:422};
 const result=await db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,a.event_id,'shared-timing-review',a.id,'review-recorded',?,? FROM ops_operations_audit a WHERE a.event_id=? AND a.record_type='shared-timing' AND a.action IN ('draft-meal-timing-confirmed','draft-bar-timing-confirmed','approved-meal-timing-confirmed','draft-operational-timing-confirmed') AND NOT EXISTS(SELECT 1 FROM ops_operations_audit r WHERE r.event_id=a.event_id AND r.record_type='shared-timing-review' AND r.record_id=a.id AND r.action='review-recorded') AND a.id=? AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?)").bind(crypto.randomUUID(),JSON.stringify({note:input.note.trim(),notAReissue:true}),actor,eventId,input.alertId,planningRevision).run();
 return result.meta?.changes===1?{ok:true,message:"Review note recorded. No document was reissued or approved."}:{ok:false,error:"TIMING_REVIEW_STALE_OR_ALREADY_RECORDED",status:409};
}
