import {prepareMealTiming,prepareBarTiming,prepareOperationalSchedule} from "./event-timing-model.mjs";
import {PIN,draftRow,approvalGuard} from "./menu-approval-lock.mjs";
import {prepareItineraryMenuSync,itineraryMenuWrite} from "./itinerary-menu-sync.mjs";
// Two existing records, one D1 batch; no issued snapshots or released sections edited.
export async function saveDraftMealTiming(db,rec,event,prior,input,actor){
 if(input?.kind==="schedule")return saveOperationalSchedule(db,rec,event,prior,input,actor);
 const fail=(error,status=422)=>({ok:false,error,status});
 const keys=["expectedPlanningRevision","expectedSheetRevision","session","start","end","endDay","confirm","kind"];
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).some(k=>!keys.includes(k))||input.confirm!==true)return fail("TIMING_CONFIRMATION_REQUIRED");
 if(!Number.isSafeInteger(input.expectedPlanningRevision)||!Number.isSafeInteger(input.expectedSheetRevision)||input.expectedPlanningRevision!==rec.revision||!prior||input.expectedSheetRevision!==prior.revision)return fail("TIMING_REVISION_CONFLICT",409);
 if(prior.status!=="Draft"||prior.planner_approved_at!=null||prior.client_approved_at!=null)return fail("TIMING_APPROVED_REVISION_LOCKED",409);
 const raw=JSON.parse(prior.payload);
 if(raw[PIN])return fail("TIMING_MENU_PIN_LOCKED",409);
 const released=await db.prepare("SELECT 1 FROM ops_event_section_release WHERE event_id=? AND state='released' LIMIT 1").bind(event.id).first();
 if(released)return fail("TIMING_RELEASED_SECTION_LOCKED",409);
 if(input.kind!==undefined&&!["meal","bar"].includes(input.kind))return fail("INVALID_TIMING_KIND");
 const bar=input.kind==="bar",result=bar?prepareBarTiming(event,raw,input):prepareMealTiming(event,raw,input);if(!result.ok)return fail(result.error);
 if(!result.changed)return {ok:true,unchanged:true,planningRevision:rec.revision,sheetRevision:prior.revision};
 const payload=JSON.stringify(result.sheet);if(payload.length>80000)return fail("EVENT_SHEET_TOO_LARGE",413);
 const data={...rec.data,events:rec.data.events.map(e=>e.id===event.id?result.event:e)};
 const stamp=Math.floor(Date.now()/1000),nextSheet=prior.revision+1,nextPlan=rec.revision+1;
 // First statement checks BOTH versions and release state in the transaction.
 // Subsequent statements are conditional on the immediately preceding write.
 const writes=await db.batch([
  db.prepare("UPDATE ops_event_sheet SET revision=?,payload=?,updated_by=?,updated_at=? WHERE event_id=? AND revision=? AND payload=? AND status='Draft' AND planner_approved_at IS NULL AND client_approved_at IS NULL AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND NOT EXISTS(SELECT 1 FROM ops_event_section_release WHERE event_id=? AND state='released')").bind(nextSheet,payload,actor,stamp,event.id,prior.revision,prior.payload,rec.revision,event.id),
  db.prepare("UPDATE weekly_planning_state SET revision=?,payload=?,updated_by=?,updated_at=? WHERE singleton=1 AND revision=? AND changes()=1").bind(nextPlan,JSON.stringify(data),actor,stamp,rec.revision),
  db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),event.id,"shared-timing",event.id,bar?"draft-bar-timing-confirmed":"draft-meal-timing-confirmed",JSON.stringify({session:input.session,start:input.start,end:input.end,endDay:input.endDay,planningRevision:nextPlan,sheetRevision:nextSheet,operationalReviewRequired:true}),actor)
 ]);
 if(!writes[0]?.meta?.changes||!writes[1]?.meta?.changes)return fail("TIMING_REVISION_CONFLICT",409);
 return {ok:true,planningRevision:nextPlan,sheetRevision:nextSheet,operationalReviewRequired:true,message:(bar?"Session bar":"Meal")+" timing saved in both drafts. Review staffing suggestions and any issued operational documents before reissue."};
}

async function saveOperationalSchedule(db,rec,event,prior,input,actor){
 const fail=(error,status=422)=>({ok:false,error,status});
 const keys=["kind","confirm","expectedPlanningRevision","expectedSheetRevision","expectedMenuRevision","access","meals","bars","lastOrders","carriages","clearance"];
 if(Object.keys(input).some(k=>!keys.includes(k))||input.confirm!==true)return fail("TIMING_CONFIRMATION_REQUIRED");
 if(input.expectedPlanningRevision!==rec.revision||!prior||input.expectedSheetRevision!==prior.revision)return fail("TIMING_REVISION_CONFLICT",409);
 if(prior.status!=="Draft"||prior.planner_approved_at!=null||prior.client_approved_at!=null)return fail("TIMING_APPROVED_REVISION_LOCKED",409);
 const raw=JSON.parse(prior.payload);
 if(raw[PIN])return fail("TIMING_MENU_PIN_LOCKED",409);
 const released=await db.prepare("SELECT 1 FROM ops_event_section_release WHERE event_id=? AND state='released' LIMIT 1").bind(event.id).first();
 if(released)return fail("TIMING_RELEASED_SECTION_LOCKED",409);
 // Do not sync against an Event Sheet whose session structure is not yet
 // synchronised with Planning.
 if(Array.isArray(raw.eventInfo?.sessions)){
  const clean=xs=>JSON.stringify(xs.map(s=>JSON.stringify([s.name,Number(s.pax),s.hall||event.hall||""])).sort());
  if(clean(raw.eventInfo.sessions)!==clean(event.sessions||[]))return fail("SYNC_MEAL_SESSIONS_BEFORE_TIMINGS",409);
 }
 const result=prepareOperationalSchedule(event,raw,input);
 if(!result.ok)return fail(result.error);
 if(!result.changed)return {ok:true,unchanged:true,planningRevision:rec.revision,sheetRevision:prior.revision};
 const payload=JSON.stringify(result.sheet);
 if(payload.length>80000)return fail("EVENT_SHEET_TOO_LARGE",413);
 let guard,sync=null;
 try{
  const row=await draftRow(db,event.id);
  if(row&&input.expectedMenuRevision!==row.revision)return fail("MENU_DRAFT_REVISION_CONFLICT",409);
  guard=approvalGuard(event.id,row);
  sync=prepareItineraryMenuSync({eventId:event.id,previous:prior,raw,next:result.sheet,row,expectedMenuRevision:input.expectedMenuRevision});
 }catch(e){return fail(e.message==="MENU_DRAFT_TOO_LARGE"?e.message:"MENU_DRAFT_REVISION_CONFLICT",e.message==="MENU_DRAFT_TOO_LARGE"?413:409);}
 const data={...rec.data,events:rec.data.events.map(e=>e.id===event.id?result.event:e)};
 const stamp=Math.floor(Date.now()/1000),nextSheet=prior.revision+1,nextPlan=rec.revision+1;
 const end=result.event.calc.barClose||input.meals[input.meals.length-1].end;
 const writes=await db.batch([
  db.prepare("UPDATE ops_event_sheet SET revision=?,payload=?,updated_by=?,updated_at=? WHERE event_id=? AND revision=? AND payload=? AND status='Draft' AND planner_approved_at IS NULL AND client_approved_at IS NULL AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND NOT EXISTS(SELECT 1 FROM ops_event_section_release WHERE event_id=? AND state='released')"+guard.sql).bind(nextSheet,payload,actor,stamp,event.id,prior.revision,prior.payload,rec.revision,event.id,...guard.args),
  db.prepare("UPDATE weekly_planning_state SET revision=?,payload=?,updated_by=?,updated_at=? WHERE singleton=1 AND revision=? AND changes()=1").bind(nextPlan,JSON.stringify(data),actor,stamp,rec.revision),
  db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),event.id,"shared-timing",event.id,"draft-operational-timing-confirmed",JSON.stringify({session:"Event schedule",start:input.access,end,endDay:end<input.access?1:0,planningRevision:nextPlan,sheetRevision:nextSheet,operationalReviewRequired:true}),actor),
  ...(sync?[itineraryMenuWrite(db,event.id,sync,nextSheet,payload)]:[])
 ]);
 if(!writes[0]?.meta?.changes||!writes[1]?.meta?.changes)return fail("TIMING_REVISION_CONFLICT",409);
 return {ok:true,planningRevision:nextPlan,sheetRevision:nextSheet,operationalReviewRequired:true,message:"Operational timings saved in Planning and Event Sheet. Review dependent staff, POs and issued documents."};
}
