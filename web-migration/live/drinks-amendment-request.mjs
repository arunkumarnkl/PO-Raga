// Read proposal and decision history without applying operational changes.
export function normalizeDrinksAmendmentRequest(input){
 const clean=(v,max)=>{if(typeof v!=="string"||!v.trim()||v.length>max||/[\x00-\x1f]/.test(v))throw Error("INVALID_DRINKS_AMENDMENT_REQUEST");return v.trim();};
 if(!["Service","Mixer format","Cancellation","Rebooking"].includes(input?.kind))throw Error("INVALID_DRINKS_AMENDMENT_REQUEST");
 return {kind:input.kind,requestedChange:clean(input.requestedChange,2000),reason:clean(input.reason,500)};
}
export async function readDrinksAmendmentRequests(db,eventId){
 const r=await db.prepare("SELECT r.id,r.kind,r.requested_change,r.reason,r.basis,r.requested_at,q.payload AS quote_payload,a.recorded_at AS accepted_at,x.approved_at AS released_at,y.approved_at AS replaced_at,p.review_digest AS po_review_digest,z.approved_at AS linked_released_at,sp.payload AS service_proposal,sr.decision AS service_decision FROM ops_drinks_amendment_request r LEFT JOIN ops_drinks_service_proposal sp ON sp.request_id=r.id AND sp.event_id=r.event_id LEFT JOIN ops_drinks_service_response sr ON sr.request_id=r.id LEFT JOIN ops_drinks_amendment_quote q ON q.request_id=r.id LEFT JOIN ops_drinks_amendment_acceptance a ON a.request_id=r.id LEFT JOIN ops_mixer_amendment_release x ON x.request_id=r.id LEFT JOIN ops_mixer_replacement_release y ON y.request_id=r.id LEFT JOIN ops_mixer_po_proposal p ON p.request_id=r.id LEFT JOIN ops_mixer_linked_release z ON z.request_id=r.id WHERE r.event_id=? ORDER BY r.requested_at DESC,r.id LIMIT 20").bind(eventId).all();
 return (r.results||[]).map(v=>{const b=JSON.parse(v.basis);return {id:v.id,kind:v.kind,requestedChange:v.requested_change,reason:v.reason,requestedAt:v.requested_at,planningRevision:b.planningRevision,packageRevision:b.packageRevision,linkedOrders:b.orders.map(({po_number,status,revision})=>({reference:po_number,status,revision})),quotePayload:v.quote_payload||null,poReviewDigest:v.po_review_digest||null,serviceProposal:v.service_proposal||null,serviceDecision:v.service_decision||null,status:v.service_decision==="Declined"?"Declined · original service retained":v.service_decision==="Accepted"?"Accepted · pending release":v.service_proposal?"Proposed · awaiting client decision":v.linked_released_at!=null?"Released · linked PO revised; supplier reissue pending":v.replaced_at!=null?"Released · premium mixer replacement":v.released_at!=null?"Released · first premium mixer activation":v.accepted_at!=null?"Client agreement recorded · not released":v.quote_payload?"Quoted · not released":"Requested · not released"};});
}
export async function createDrinksAmendmentRequest(db,{eventId,event,planning,current,masterRevision,actor,input}){
 if(!actor?.authorised||!actor.id)throw Error("ROLE_FORBIDDEN");
 if(!current||!event?.approvedDrinksPackages||input.confirm!==true)throw Error("DRINKS_AMENDMENT_APPROVED_BASIS_REQUIRED");
 const request=normalizeDrinksAmendmentRequest(input);
 const commercial=(await db.prepare("SELECT id,revision,status FROM ops_drinks_commercial WHERE event_id=? ORDER BY id").bind(eventId).all()).results||[];
 const orders=(await db.prepare("SELECT o.id,o.po_number,o.status,o.revision,l.input_stamp FROM weekly_planning_po_links l JOIN po_orders o ON o.id=l.order_id WHERE l.event_id=? ORDER BY o.id").bind(eventId).all()).results||[];
 const basis=JSON.stringify({planningRevision:planning.revision,packageRevision:current.revision,masterRevision,approved:event.approvedDrinksPackages,sessions:event.sessions.map(({name,pax})=>({name,pax})),commercial,orders});
 const id=crypto.randomUUID();
 const write=db.prepare(`INSERT INTO ops_drinks_amendment_request(id,event_id,kind,requested_change,reason,basis,requested_by)
 SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=? AND payload=?)
 AND EXISTS(SELECT 1 FROM ops_drinks_package_requests WHERE event_id=? AND revision=? AND payload=?)
 AND COALESCE((SELECT revision FROM ops_drinks_package_master WHERE singleton=1),0)=?
 AND (SELECT COUNT(*) FROM ops_drinks_commercial WHERE event_id=?)=json_array_length(?)
 AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM ops_drinks_commercial c WHERE c.event_id=? AND c.id=json_extract(j.value,'$.id') AND c.revision=json_extract(j.value,'$.revision') AND c.status=json_extract(j.value,'$.status')))
 AND (SELECT COUNT(*) FROM weekly_planning_po_links WHERE event_id=?)=json_array_length(?)
 AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM weekly_planning_po_links l JOIN po_orders o ON o.id=l.order_id WHERE l.event_id=? AND o.id=json_extract(j.value,'$.id') AND o.revision=json_extract(j.value,'$.revision') AND o.status=json_extract(j.value,'$.status') AND l.input_stamp IS json_extract(j.value,'$.input_stamp')))`).bind(id,eventId,request.kind,request.requestedChange,request.reason,basis,actor.id,planning.revision,planning.payload,eventId,current.revision,current.payload,masterRevision,eventId,JSON.stringify(commercial),JSON.stringify(commercial),eventId,eventId,JSON.stringify(orders),JSON.stringify(orders),eventId);
 const r=await write.run();if(!r.meta?.changes)throw Error("DRINKS_AMENDMENT_REVISION_CONFLICT");
 return {id,status:"Requested · not released"};
}
