import {inspectEventRemoval,archiveEventRemoval,restoreEventRemoval,currentBin} from "./event-removal.mjs";
import {can} from "./public/permissions.mjs";
const fail=message=>{throw Error(message)};
export const canRemoveConfirmed=session=>!!(session&&(session.role==="Admin"||session.policyRole==="GM"||session.generalManager)&&can(session,"planning","delete")&&can(session,"eventSheets","edit"));
const guard=db=>db.prepare("SELECT CASE WHEN changes()=1 THEN 1 ELSE json('conflict') END");
export async function changeConfirmedSale(db,row,actor,session,{restore=false}={}){
 if(!canRemoveConfirmed(session))fail("Confirmed booking removal requires Planning deletion and Event Sheet permissions.");
 const d=JSON.parse(row.data),ids=[...new Set([row.event_id,...(d.planningIds||[])].filter(Boolean))];
 if(!row.event_id||!ids.length||ids.some(id=>typeof id!=="string"||!/^[a-z0-9-]{1,64}$/i.test(id)))fail("Linked event references need review.");
 const state=await db.prepare("SELECT revision,payload FROM weekly_planning_state WHERE singleton=1").first();
 if(!state)fail("Planning data is unavailable.");
 let rec={revision:state.revision,data:JSON.parse(state.payload)},statements=[];
 if(!Array.isArray(rec.data.events))fail("Planning data needs review.");
 const other=await db.prepare("SELECT id FROM sales_cases WHERE id<>? AND stage='Confirmed' AND (event_id IN (SELECT value FROM json_each(?)) OR EXISTS(SELECT 1 FROM json_each(data,'$.planningIds') WHERE value IN (SELECT value FROM json_each(?)))) LIMIT 1").bind(row.id,JSON.stringify(ids),JSON.stringify(ids)).first();
 if(other)fail("An event is linked to another confirmed booking. Review the links first.");
 const saved=d.confirmedRemoval;
 if(restore&&saved&&(saved.version!==1||!Array.isArray(saved.removedIds)||!Array.isArray(saved.missingIds)||saved.removedIds.length+saved.missingIds.length!==ids.length||new Set([...saved.removedIds,...saved.missingIds]).size!==ids.length||[...saved.removedIds,...saved.missingIds].some(id=>!ids.includes(id))))fail("Linked event recovery references need review.");
 const missingIds=restore?(saved?.missingIds||[]):ids.filter(id=>!rec.data.events.some(e=>e.id===id));
 const removedIds=restore?(saved?.removedIds||ids):ids.filter(id=>!missingIds.includes(id));
 // A missing Planning row may already be in its own recycle bin. Leave that
 // archive and any linked operational or financial records untouched.
 if(!restore&&missingIds.length)statements.push(db.prepare("SELECT CASE WHEN EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) THEN 1 ELSE json('conflict') END").bind(rec.revision));
 for(const id of removedIds){
  if(restore){
   const archive=await db.prepare("SELECT * FROM ops_event_removal_archive WHERE event_id=? AND restored_at IS NULL AND "+currentBin).bind(id).first();
   if(!archive||!JSON.parse(archive.venue_json||"{}").bin?.whole)fail("The linked event recovery copy is unavailable. Review the Planning Recycle Bin.");
   const prepared=await restoreEventRemoval(db,rec,archive,actor,{prepareOnly:true});
   statements.push(...prepared.statements);rec={data:prepared.data,revision:prepared.revision};
  }else{
   const event=rec.data.events.find(e=>e.id===id);
   if(!event)fail("Planning changed. Refresh and review the booking.");
   const info=await inspectEventRemoval(db,rec,event,false);
   if(info.po&&!can(session,"orders","delete"))fail("Planning order deletion permission is required for the linked PO.");
   // Keep every linked record and its audit trail. The whole-event recovery
   // path revokes client links and archives the event without deleting finance.
   if(!info.protectedCount){info.protectedCount=1;info.blockers.push("Linked confirmed booking");}
   const prepared=await archiveEventRemoval(db,rec,event,info,{scope:"event",keepEvent:false,selected:[],confirm:true,revision:rec.revision,token:"whole-"+info.token},actor,{prepareOnly:true});
   statements.push(...prepared.statements);rec={data:prepared.data,revision:prepared.revision};
  }
 }
 if(!restore&&missingIds.length){
  for(const id of missingIds){
   const links=await db.prepare("SELECT id FROM ms_client_links WHERE menu_event_id IN (SELECT id FROM ms_events WHERE planning_event_id=?) AND revoked_at IS NULL ORDER BY id").bind(id).all();
   const count=links.results.length;
   statements.push(db.prepare("UPDATE ms_client_links SET revoked_at=CURRENT_TIMESTAMP WHERE menu_event_id IN (SELECT id FROM ms_events WHERE planning_event_id=?) AND revoked_at IS NULL").bind(id),
    db.prepare("SELECT CASE WHEN changes()=? THEN 1 ELSE json('conflict') END").bind(count));
   statements.push(db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) VALUES(?,?,?,?,?,?,?)")
    .bind(crypto.randomUUID(),id,"sales-booking",row.id,"missing-planning-link",JSON.stringify({revokedClientLinks:count}),actor),guard(db));
  }
  statements.push(db.prepare("UPDATE sales_cases SET data=json_set(data,'$.confirmedRemoval',json(?)) WHERE id=? AND rev=? AND stage='Confirmed'")
   .bind(JSON.stringify({version:1,removedIds,missingIds}),row.id,row.rev),guard(db));
 }
 return statements;
}
export function confirmedSaleUpdate(db,row,restore,at){
 const data=restore?"json_remove(data,'$.inviteToken','$.confirmedRemoval')":"json_remove(data,'$.inviteToken')";
 return [db.prepare("UPDATE sales_cases SET stage=?,rev=rev+1,updated=?,invitation=NULL,expires=NULL,data="+data+" WHERE id=? AND rev=? AND stage=? AND event_id=?")
 .bind(restore?"Confirmed":"Deleted",at,row.id,row.rev,restore?"Deleted":"Confirmed",row.event_id),guard(db)];
}
