import {sheetData,lockedSummary} from "./menu-approval-lock.mjs";
import {approvedPackageSummary} from "./public/drinks-package-master.mjs";
// Read-only release history; never use live Planning details to reconstruct old revisions.
export function archiveEventMeta(eventId,snapshot,data){
 const e=snapshot&&snapshot.id===eventId?snapshot:{},info=data?.eventInfo||{};
 const sessions=Array.isArray(info.sessions)?info.sessions:Array.isArray(e.sessions)?e.sessions:[];
 return {id:eventId,no:info.eventNo||e.no||"",title:info.title||e.title||"",date:info.date||e.date||"",venue:info.venueName||info.venueId||e.venueId||"",hall:info.hall||e.hall||"",sessions:sessions.map(s=>({name:s.name,pax:s.pax??0,hall:s.hall||info.hall||e.hall||""}))};
}
export function archiveMetadata(row){
 return {revision:row.sheet_revision,planningRevision:row.planning_revision,capturedAt:row.captured_at,provenance:row.provenance,hasPlanningSnapshot:row.has_planning===1};
}
export async function listEventReleases(db,eventId){
 const result=await db.prepare("SELECT sheet_revision,planning_revision,captured_at,provenance,CASE WHEN planning_event_payload IS NULL THEN 0 ELSE 1 END AS has_planning FROM ops_event_release_history WHERE event_id=? ORDER BY sheet_revision DESC LIMIT 101").bind(eventId).all();
 const rows=result.results||[];
 return {releases:rows.slice(0,100).map(archiveMetadata),more:rows.length>100};
}
export async function readEventRelease(db,eventId,revision){
 if(!Number.isSafeInteger(revision)||revision<1)return null;
 const row=await db.prepare("SELECT * FROM ops_event_release_history WHERE event_id=? AND sheet_revision=?").bind(eventId,revision).first();
 if(!row)return null;
 const raw=JSON.parse(row.sheet_payload),snapshot=row.planning_event_payload?JSON.parse(row.planning_event_payload):null;
 const data=sheetData(raw);
 // Never supplement a historical record with live menu/Planning data.
 delete data.approvedDrinksPackages;
 if(snapshot?.id===eventId&&snapshot.approvedDrinksPackages)data.approvedDrinksPackages=approvedPackageSummary(snapshot.approvedDrinksPackages);
 const sheet={revision,status:"Final",plannerApproved:true,clientApproved:true,data,menuReview:lockedSummary(raw,{revision,status:"Final",planner_approved_at:row.planner_approved_at,client_approved_at:row.client_approved_at}),archive:{provenance:row.provenance,capturedAt:row.captured_at,hasPlanningSnapshot:!!snapshot}};
 return {event:archiveEventMeta(eventId,snapshot,data),sheet};
}
