import {previewMixerUpgrade} from "./drinks-mixer-commercial.mjs";
export function mixerAmendmentQuote({approved,sessions,packages,products,format,vatBasis,vatBasisPoints}){
 if(!approved?.selection?.alcohol||approved.alcoholService)throw Error("MIXER_AMENDMENT_APPROVED_PACKAGE_REQUIRED");
 const prior=approved.mixerActivation?.quote;
 const previousFormat=prior?.format||"Regular";
 if(previousFormat===format)throw Error("MIXER_AMENDMENT_FORMAT_UNCHANGED");
 if(prior&&(vatBasis!==prior.vatBasis||vatBasisPoints!==prior.vatBasisPoints))throw Error("MIXER_AMENDMENT_VAT_REVIEW_REQUIRED");
 const next=previewMixerUpgrade({selection:approved.selection,packages,sessions,products,format,vatBasis,vatBasisPoints});
 const previous={format:previousFormat,netPence:prior?.netPence||0,vatPence:prior?.vatPence||0,grossPence:prior?.grossPence||0};
 return {kind:"Mixer format",previous,next,delta:{netPence:next.netPence-previous.netPence,vatPence:next.vatPence-previous.vatPence,grossPence:next.grossPence-previous.grossPence},notice:"Quotation comparison only. Existing credits, invoices, payments and supplier orders require separate reconciliation."};
}
export async function amendmentQuoteContext(db,{eventId,event,planning,current,masterRevision,actor,input},serviceReview=false){
 if(!actor?.authorised||!actor.id)throw Error("ROLE_FORBIDDEN");
 if(!current||!event?.approvedDrinksPackages||typeof input.requestId!=="string"||input.confirm!==true)throw Error("DRINKS_AMENDMENT_APPROVED_BASIS_REQUIRED");
 const r=await db.prepare("SELECT id,kind,basis FROM ops_drinks_amendment_request WHERE id=? AND event_id=?").bind(input.requestId,eventId).first();
 if(serviceReview){if(!r||!["Service","Cancellation","Rebooking"].includes(r.kind))throw Error("SERVICE_AMENDMENT_REQUEST_REQUIRED");}
 else if(!r||r.kind!=="Mixer format")throw Error("MIXER_AMENDMENT_REQUEST_REQUIRED");
 const b=JSON.parse(r.basis);
 if(b.planningRevision!==planning.revision||b.packageRevision!==current.revision||b.masterRevision!==masterRevision||JSON.stringify(b.approved)!==JSON.stringify(event.approvedDrinksPackages)||JSON.stringify(b.sessions)!==JSON.stringify(event.sessions.map(({name,pax})=>({name,pax}))))throw Error("DRINKS_AMENDMENT_REVISION_CONFLICT");
 const commercial=JSON.stringify(b.commercial),orders=JSON.stringify(b.orders);
 const guard=`EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=? AND payload=?)
 AND EXISTS(SELECT 1 FROM ops_drinks_package_requests WHERE event_id=? AND revision=? AND payload=?)
 AND COALESCE((SELECT revision FROM ops_drinks_package_master WHERE singleton=1),0)=?
 AND (SELECT COUNT(*) FROM ops_drinks_commercial WHERE event_id=?)=json_array_length(?)
 AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM ops_drinks_commercial c WHERE c.event_id=? AND c.id=json_extract(j.value,'$.id') AND c.revision=json_extract(j.value,'$.revision') AND c.status=json_extract(j.value,'$.status')))
 AND (SELECT COUNT(*) FROM weekly_planning_po_links WHERE event_id=?)=json_array_length(?)
 AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM weekly_planning_po_links l JOIN po_orders o ON o.id=l.order_id WHERE l.event_id=? AND o.id=json_extract(j.value,'$.id') AND o.revision=json_extract(j.value,'$.revision') AND o.status=json_extract(j.value,'$.status') AND l.input_stamp IS json_extract(j.value,'$.input_stamp')))`;
 return {request:r,guard,args:[planning.revision,planning.payload,eventId,current.revision,current.payload,masterRevision,eventId,commercial,commercial,eventId,eventId,orders,orders,eventId]};
}
export async function saveMixerAmendmentQuote(db,context,quote){
 const {eventId,actor,input}=context,{guard,args}=await amendmentQuoteContext(db,context);
 const payload=JSON.stringify(quote);
 const result=await db.prepare("INSERT INTO ops_drinks_amendment_quote(request_id,event_id,payload,quoted_by) SELECT ?,?,?,? WHERE "+guard+" ON CONFLICT(request_id) DO NOTHING").bind(input.requestId,eventId,payload,actor.id,...args).run();
 if(!result.meta?.changes)throw Error("DRINKS_AMENDMENT_REVISION_CONFLICT");
 return {quote,status:"Quoted · not released"};
}
export async function acceptMixerAmendmentQuote(db,context){
 const {eventId,actor,input}=context,{guard,args}=await amendmentQuoteContext(db,context);
 const evidence=typeof input.evidence==="string"?input.evidence.trim():"";
 if(!evidence||evidence.length>500||/[\x00-\x1f]/.test(evidence)||typeof input.quotePayload!=="string"||input.quotePayload.length>200000)throw Error("DRINKS_AMENDMENT_EVIDENCE_REQUIRED");
 const result=await db.prepare("INSERT INTO ops_drinks_amendment_acceptance(request_id,quote_payload,evidence,recorded_by) SELECT q.request_id,q.payload,?,? FROM ops_drinks_amendment_quote q WHERE q.request_id=? AND q.event_id=? AND q.payload=? AND "+guard+" ON CONFLICT(request_id) DO NOTHING").bind(evidence,actor.id,input.requestId,eventId,input.quotePayload,...args).run();
 if(!result.meta?.changes)throw Error("DRINKS_AMENDMENT_REVISION_CONFLICT");
 return {status:"Client agreement recorded · not released"};
}

export async function releaseFirstMixerAmendment(db,context,quote){
 const {eventId,event,planning,current,masterRevision,actor,input}=context,{guard,args}=await amendmentQuoteContext(db,context);
 if(quote?.previous?.format!=="Regular"||quote?.next?.approvalRequired!==true||quote.next.grossPence<=0||event.approvedDrinksPackages.mixerActivation||event.approvedDrinksPackages.alcoholService||event.approvedDrinksPackages.draftRevision!==current.revision||event.approvedDrinksPackages.masterRevision!==masterRevision)throw Error("MIXER_AMENDMENT_FIRST_RELEASE_REQUIRED");
 const payload=JSON.stringify(quote);
 if(input.quotePayload!==payload)throw Error("DRINKS_AMENDMENT_REVISION_CONFLICT");
 const activation={revision:1,masterRevision,draftRevision:current.revision,quote:quote.next};
 const result=await db.prepare("INSERT INTO ops_mixer_amendment_release(request_id,event_id,quote_payload,activation,finance_extra_id,planning_revision,approved_by) SELECT ?,?,?,?,?,?,? WHERE "+guard+" AND EXISTS(SELECT 1 FROM ops_drinks_amendment_quote q JOIN ops_drinks_amendment_acceptance a ON a.request_id=q.request_id AND a.quote_payload=q.payload WHERE q.request_id=? AND q.event_id=? AND q.payload=?) ON CONFLICT(request_id) DO NOTHING").bind(input.requestId,eventId,payload,JSON.stringify(activation),crypto.randomUUID(),planning.revision,actor.id,...args,input.requestId,eventId,payload).run();
 if(!result.meta?.changes)throw Error("DRINKS_AMENDMENT_REVISION_CONFLICT");
 return {status:"Released · first premium mixer activation",mixerActivated:true};
}

export async function releaseReplacementMixerAmendment(db,context,quote){
 const {eventId,event,planning,current,masterRevision,actor,input}=context,{guard,args}=await amendmentQuoteContext(db,context);
 const prior=event.approvedDrinksPackages.mixerActivation;
 if(!prior||!Number.isSafeInteger(prior.revision)||prior.revision<1||prior.revision>=Number.MAX_SAFE_INTEGER||!["Canned","Glass Btl"].includes(prior.quote?.format)||quote?.previous?.format!==prior.quote.format||!["Canned","Glass Btl"].includes(quote?.next?.format)||quote.next.format===prior.quote.format||quote.next.approvalRequired!==true||quote.next.grossPence<=0||event.approvedDrinksPackages.alcoholService||event.approvedDrinksPackages.draftRevision!==current.revision||event.approvedDrinksPackages.masterRevision!==masterRevision)throw Error("MIXER_REPLACEMENT_REVIEW_REQUIRED");
 const payload=JSON.stringify(quote);
 if(input.quotePayload!==payload)throw Error("DRINKS_AMENDMENT_REVISION_CONFLICT");
 const activation={revision:prior.revision+1,masterRevision,draftRevision:current.revision,quote:quote.next};
 const result=await db.prepare("INSERT INTO ops_mixer_replacement_release(request_id,event_id,prior_activation,activation,quote_payload,planning_revision,approved_by) SELECT ?,?,?,?,?,?,? WHERE "+guard+" AND EXISTS(SELECT 1 FROM ops_drinks_amendment_quote q JOIN ops_drinks_amendment_acceptance a ON a.request_id=q.request_id AND a.quote_payload=q.payload WHERE q.request_id=? AND q.event_id=? AND q.payload=?) ON CONFLICT(request_id) DO NOTHING").bind(input.requestId,eventId,JSON.stringify(prior),JSON.stringify(activation),payload,planning.revision,actor.id,...args,input.requestId,eventId,payload).run();
 if(!result.meta?.changes)throw Error("DRINKS_AMENDMENT_REVISION_CONFLICT");
 return {status:"Released · premium mixer replacement",mixerActivated:true};
}
