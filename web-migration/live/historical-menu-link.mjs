const norm=v=>String(v??"").trim().toLowerCase().replace(/\s+/g," ");
export function historicalMenuCandidates(legacy,events){
 const date=String(legacy.event_date||"").slice(0,10),venue=norm(legacy.venue);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!venue)return [];
 return events.filter(e=>e.date===date&&norm(e.venue)===venue).map(e=>({id:e.id,date:e.date,venue:e.venue,title:e.title,planner:e.planner,titleMatch:!!norm(legacy.name)&&norm(legacy.name)===norm(e.title),referenceMatch:!!norm(legacy.party_no)&&norm(legacy.party_no)===norm(e.no)})).sort((a,b)=>Number(b.referenceMatch)-Number(a.referenceMatch)||Number(b.titleMatch)-Number(a.titleMatch)||a.id.localeCompare(b.id));
}
export async function linkHistoricalMenu(db,row,input,actor){
 // Preserve original payload, ownership, status, invitations and approvals.
 // An existing historical link is not replaced; unified drafts may coexist.
 const guard="id=? AND revision=? AND planning_event_id IS NULL AND status<>'archived' AND COALESCE(json_extract(event_json,'$.kind'),'') <> 'po-raga-unified-designer-draft-v1' AND EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND NOT EXISTS(SELECT 1 FROM ms_events WHERE planning_event_id=? AND COALESCE(json_extract(event_json,'$.kind'),'') <> 'po-raga-unified-designer-draft-v1')";
 const args=[row.id,row.revision,input.planningRevision,input.eventId],details=JSON.stringify({planningEventId:input.eventId,previousRevision:row.revision,evidence:input.evidence.trim()});
 const [audit,updated]=await db.batch([
  db.prepare("INSERT INTO ms_audit_log(id,menu_event_id,actor_po_user_id,actor_type,action,target_type,target_id,details_json) SELECT ?,?,?,'admin','historical-menu-linked','planning-event',?,? WHERE EXISTS(SELECT 1 FROM ms_events WHERE "+guard+")").bind(crypto.randomUUID(),row.id,actor,input.eventId,details,...args),
  db.prepare("UPDATE ms_events SET planning_event_id=?,revision=revision+1,updated_at=unixepoch() WHERE "+guard).bind(input.eventId,...args)
 ]);
 if(updated.meta?.changes!==1||audit.meta?.changes!==1)return {ok:false,error:"HISTORICAL_MENU_LINK_CONFLICT"};
 return {ok:true,planningEventId:input.eventId,revision:row.revision+1};
}
