// Additional drinks receivables are derived from commercial gross totals and actual
// allocated receipts, not from the original contract or a second ledger.
export function drinksPaymentSummary(row){
 const p=JSON.parse(row.payload),gross=row.status==="Cancelled"?0:p.amounts.grossPence,received=Number(row.paid_pence||0),refunded=Number(row.refunded_pence||0),paid=received-refunded,confirmed=row.status==="Confirmed",syncStatus=row.sync_status||"Current",balance=confirmed||row.status==="Cancelled"?gross-paid:0;
 return {id:row.id,eventId:row.event_id,revision:row.revision,packageName:p.labels.package,...(p.amounts.services&&row.status!=="Cancelled"?{services:p.amounts.services.lines,serviceNote:p.amounts.services.settings.sessionNote}:{}),status:row.status,syncStatus,pax:p.terms.pax,netPence:row.status==="Cancelled"?0:p.amounts.netPence,vatPence:row.status==="Cancelled"?0:p.amounts.vatPence,grossPence:gross,receivedPence:received,refundedPence:refunded,paidPence:paid,provisionalPence:row.status==="Provisional"?gross:0,outstandingPence:Math.max(0,balance),overpaidPence:Math.max(0,-balance),paymentStatus:syncStatus!=="Current"?"PAX review required":row.status==="Provisional"?"Provisional":balance<0?"Overpaid":balance===0?(gross===0?"No charge":"Paid"):paid?"Part paid":"Unpaid"};
}
export async function readDrinksReceivables(db,ids,{scopeProof=false}={}){
 if(!ids.length)return [];
 const rows=await db.prepare("SELECT c.*,COALESCE(s.sync_status,'Current') AS sync_status,COALESCE((SELECT SUM(l.amount_pence) FROM ops_drinks_payment_allocation a JOIN ops_finance_ledger l ON l.id=a.ledger_id WHERE a.commercial_id=c.id),0) AS paid_pence,COALESCE((SELECT SUM(r.amount_pence) FROM ops_drinks_payment_refund r JOIN ops_drinks_payment_allocation a ON a.ledger_id=r.ledger_id WHERE a.commercial_id=c.id),0) AS refunded_pence"+(scopeProof?",EXISTS(SELECT 1 FROM ops_drinks_commercial_acceptance a JOIN ops_drinks_commercial_history h ON h.commercial_id=a.commercial_id AND h.revision=a.accepted_revision WHERE a.commercial_id=c.id AND a.accepted_revision=c.revision-1 AND h.status=\'Provisional\' AND h.package_id=c.package_id AND h.classification=c.classification AND h.payload=c.payload) AS accepted_predecessor":"")+" FROM ops_drinks_commercial c LEFT JOIN ops_drinks_pax_state s ON s.id=c.id WHERE c.event_id IN ("+ids.map(()=>"?").join(",")+") ORDER BY c.event_id,c.scope_type,c.scope_slot").bind(...ids).all();
 return (rows.results||[]).map(row=>scopeProof?{...drinksPaymentSummary(row),scopeBasis:{id:row.id,revision:row.revision,status:row.status,payload:row.payload,acceptedPredecessor:Number(row.accepted_predecessor)===1}}:drinksPaymentSummary(row));
}
export async function recordDrinksPayment(db,{eventId,commercialId,expectedRevision,amountPence,entryDate,reference,actor}){
 if(!["Finance","OPM"].includes(actor?.role)||!actor.id)throw Error("FINANCE_ROLE_REQUIRED");
 if(typeof commercialId!=="string"||!/^[a-f0-9-]{36}$/i.test(commercialId)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1||!Number.isSafeInteger(amountPence)||amountPence<1||amountPence>1e9||typeof reference!=="string"||!reference.trim()||reference.length>120||/[\x00-\x1f]/.test(reference)||typeof entryDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(entryDate)||!Number.isFinite(Date.parse(entryDate+"T00:00:00Z"))||new Date(entryDate+"T00:00:00Z").toISOString().slice(0,10)!==entryDate)throw Error("INVALID_DRINKS_PAYMENT");
 const id=crypto.randomUUID(),ref=reference.trim();
 const ledger=db.prepare("INSERT INTO ops_finance_ledger(id,event_id,entry_type,amount_pence,entry_date,reference,description,created_by) VALUES(?,?,'Payment',?,?,?,?,?)").bind(id,eventId,amountPence,entryDate,ref,"Drinks package payment",actor.id);
 const allocation=db.prepare("INSERT INTO ops_drinks_payment_allocation(ledger_id,commercial_id,charge_revision,allocated_by) VALUES(?,?,?,?)").bind(id,commercialId,expectedRevision,actor.id);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),eventId,"drinks-payment",id,"recorded",JSON.stringify({commercialId,expectedRevision,amountPence,reference:ref,entryDate}),actor.id);
 await db.batch([ledger,allocation,audit]);
 return {id};
}
export async function recordDrinksRefund(db,{eventId,commercialId,ledgerId,expectedRevision,amountPence,entryDate,reference,reason,actor}){
 if(!["Finance","OPM"].includes(actor?.role)||!actor.id)throw Error("FINANCE_ROLE_REQUIRED");
 const uuid=v=>typeof v==="string"&&/^[a-f0-9-]{36}$/i.test(v);
 const validText=(v,max)=>typeof v==="string"&&v.trim().length>0&&v.length<=max&&!/[\x00-\x1f]/.test(v);
 if(!uuid(commercialId)||!uuid(ledgerId)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1||!Number.isSafeInteger(amountPence)||amountPence<1||amountPence>1e9||!validText(reference,120)||!validText(reason,500)||typeof entryDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(entryDate)||!Number.isFinite(Date.parse(entryDate+"T00:00:00Z"))||new Date(entryDate+"T00:00:00Z").toISOString().slice(0,10)!==entryDate)throw Error("INVALID_DRINKS_REFUND");
 const match=await db.prepare("SELECT 1 FROM ops_drinks_payment_allocation a JOIN ops_drinks_commercial c ON c.id=a.commercial_id WHERE a.ledger_id=? AND c.id=? AND c.event_id=? AND c.revision=?").bind(ledgerId,commercialId,eventId,expectedRevision).first();
 if(!match)throw Error("DRINKS_REFUND_CONFLICT_OR_EXCESS");
 const id=crypto.randomUUID();
 const insert=db.prepare("INSERT INTO ops_drinks_payment_refund(id,ledger_id,amount_pence,reference,entry_date,reason,charge_revision,recorded_by) VALUES(?,?,?,?,?,?,?,?)").bind(id,ledgerId,amountPence,reference.trim(),entryDate,reason.trim(),expectedRevision,actor.id);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),eventId,"drinks-refund",id,"recorded",JSON.stringify({commercialId,ledgerId,amountPence,reference:reference.trim(),reason:reason.trim(),entryDate,expectedRevision}),actor.id);
 await db.batch([insert,audit]);return {id};
}
export function projectDrinksPaymentTasks(event,receivables){
 return receivables.filter(r=>r.eventId===event.id&&(r.syncStatus!=="Current"||r.outstandingPence>0||r.overpaidPence>0)).map(r=>{
  const key="drinks-payment:"+r.id;
  return {id:JSON.stringify([event.id,key]),eventId:event.id,eventNo:event.no||event.id,eventDate:event.date,plannerId:"",key,label:r.syncStatus!=="Current"?"Review changed drinks PAX · "+r.packageName:(r.overpaidPence?"Review overpayment · ":"Follow up drinks payment · ")+r.packageName+" · £"+((r.overpaidPence||r.outstandingPence)/100).toFixed(2),status:r.syncStatus!=="Current"||r.overpaidPence?"Needs review":"Pending",owner:"Finance",workspace:"finance",dueDate:null,overdue:false,canEditDeadline:false};
 });
}
