import {prepareMealTiming,prepareBarTiming} from "./event-timing-model.mjs";
import {PIN} from "./menu-approval-lock.mjs";
// Two existing records, one D1 batch; no issued snapshots or released sections edited.
export async function saveDraftMealTiming(db,rec,event,prior,input,actor){
 const fail=(error,status=422)=>({ok:false,error,status});
 const keys=["expectedPlanningRevision","expectedSheetRevision","session","start","end","endDay","confirm","kind","entries"];
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).some(k=>!keys.includes(k))||input.confirm!==true)return fail("TIMING_CONFIRMATION_REQUIRED");
 if(!Number.isSafeInteger(input.expectedPlanningRevision)||!Number.isSafeInteger(input.expectedSheetRevision)||input.expectedPlanningRevision!==rec.revision||!prior||input.expectedSheetRevision!==prior.revision)return fail("TIMING_REVISION_CONFLICT",409);
 if(prior.status!=="Draft"||prior.planner_approved_at!=null||prior.client_approved_at!=null)return fail("TIMING_APPROVED_REVISION_LOCKED",409);
 const raw=JSON.parse(prior.payload);
 if(raw[PIN])return fail("TIMING_MENU_PIN_LOCKED",409);
 const released=await db.prepare("SELECT 1 FROM ops_event_section_release WHERE event_id=? AND state='released' LIMIT 1").bind(event.id).first();
 if(released)return fail("TIMING_RELEASED_SECTION_LOCKED",409);
 if(input.kind!==undefined&&!["meal","bar"].includes(input.kind))return fail("INVALID_TIMING_KIND");
 const entries=input.entries===undefined?[input]:input.entries;
 if(!Array.isArray(entries)||!entries.length||entries.length>40||input.entries!==undefined&&entries.some(x=>!x||typeof x!=="object"||Array.isArray(x)||Object.keys(x).some(k=>!["session","start","end","endDay","kind"].includes(k))))return fail("INVALID_TIMING_BATCH");
 const seen=new Set(),changed=[];
 let result={ok:true,changed:false,event,sheet:raw};
 for(const item of entries){
  if(item.kind!==undefined&&!["meal","bar"].includes(item.kind))return fail("INVALID_TIMING_KIND");
  const key=(item.kind||"meal")+":"+String(item.session||"").trim().toLowerCase();
  if(seen.has(key))return fail("DUPLICATE_TIMING_BATCH_ENTRY");seen.add(key);
  const next=item.kind==="bar"?prepareBarTiming(result.event,result.sheet,item):prepareMealTiming(result.event,result.sheet,item);
  if(!next.ok)return fail(next.error);
  if(next.changed)changed.push(item);
  result={...next,changed:changed.length>0};
 }
 if(!result.changed)return {ok:true,unchanged:true,planningRevision:rec.revision,sheetRevision:prior.revision};
 const payload=JSON.stringify(result.sheet);if(payload.length>80000)return fail("EVENT_SHEET_TOO_LARGE",413);
 const data={...rec.data,events:rec.data.events.map(e=>e.id===event.id?result.event:e)};
 const stamp=Math.floor(Date.now()/1000),nextSheet=prior.revision+1,nextPlan=rec.revision+1;
 // First statement checks BOTH versions and release state in the transaction.
 // Subsequent statements are conditional on the immediately preceding write.
 const writes=await db.batch([
  db.prepare("UPDATE ops_event_sheet SET revision=?,payload=?,updated_by=?,updated_at=? WHERE event_id=? AND revision=? AND payload=? AND status='Draft' AND planner_approved_at IS NULL AND client_approved_at IS NULL AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND NOT EXISTS(SELECT 1 FROM ops_event_section_release WHERE event_id=? AND state='released')").bind(nextSheet,payload,actor,stamp,event.id,prior.revision,prior.payload,rec.revision,event.id),
  db.prepare("UPDATE weekly_planning_state SET revision=?,payload=?,updated_by=?,updated_at=? WHERE singleton=1 AND revision=? AND changes()=1").bind(nextPlan,JSON.stringify(data),actor,stamp,rec.revision),
  ...changed.map(item=>db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),event.id,"shared-timing",event.id,item.kind==="bar"?"draft-bar-timing-confirmed":"draft-meal-timing-confirmed",JSON.stringify({session:item.session,start:item.start,end:item.end,endDay:item.endDay,planningRevision:nextPlan,sheetRevision:nextSheet,operationalReviewRequired:true}),actor))
 ]);
 if(!writes[0]?.meta?.changes||!writes[1]?.meta?.changes)return fail("TIMING_REVISION_CONFLICT",409);
 return {ok:true,planningRevision:nextPlan,sheetRevision:nextSheet,operationalReviewRequired:true,message:(input.entries?"Meal and bar":input.kind==="bar"?"Session bar":"Meal")+" timing saved in both drafts. Review staffing suggestions and any issued operational documents before reissue."};
}
