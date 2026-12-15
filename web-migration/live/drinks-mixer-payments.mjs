// Premium mixer payments use the event ledger and the activated quotation only.
import {drinksPaymentSummary} from "./drinks-commercial-payments.mjs";
const prefix="mixer:";
export const isMixerReceivable=id=>typeof id==="string"&&/^mixer:[a-f0-9-]{36}$/i.test(id);
export function mixerPaymentSummary(row){
 const q=JSON.parse(row.payload).quote;
 const current=JSON.parse(row.planning_event||"null");
 const sessions=(current?.sessions||[]).filter(s=>["Reception","Dinner"].includes(s.name)).map(s=>({name:s.name,pax:s.pax})).sort((a,b)=>a.name.localeCompare(b.name));
 const expected=[...(q.sessions||[])].sort((a,b)=>a.name.localeCompare(b.name));
 const matches=JSON.stringify(sessions)===JSON.stringify(expected)&&JSON.stringify(current?.approvedDrinksPackages?.mixerActivation)===JSON.stringify(JSON.parse(row.payload));
 return {...drinksPaymentSummary({id:prefix+row.finance_extra_id,event_id:row.event_id,revision:row.mixer_revision,status:"Confirmed",sync_status:matches?"Current":"Needs review",paid_pence:row.paid_pence,payload:JSON.stringify({labels:{package:"Premium mixer · "+q.format},terms:{pax:q.pax},amounts:{netPence:q.netPence,vatPence:q.vatPence,grossPence:q.grossPence}})}),kind:"mixer",billingStatus:row.billing_status||"Unbilled",invoiceReference:row.invoice_reference||""};
}
export async function readMixerReceivables(db,ids){
 if(!ids.length)return [];
 const rows=await db.prepare("SELECT a.*,m.finance_extra_id,e.billing_status,(SELECT l.reference FROM ops_mixer_invoice i JOIN ops_finance_ledger l ON l.id=i.ledger_id WHERE i.event_id=a.event_id) AS invoice_reference,(SELECT v.value FROM weekly_planning_state w,json_each(w.payload,'$.events') v WHERE w.singleton=1 AND json_extract(v.value,'$.id')=a.event_id) AS planning_event,COALESCE((SELECT SUM(l.amount_pence) FROM ops_mixer_payment_allocation p JOIN ops_finance_ledger l ON l.id=p.ledger_id WHERE p.event_id=a.event_id),0) AS paid_pence FROM ops_mixer_upgrade_activation a JOIN ops_mixer_upgrade_draft m ON m.event_id=a.event_id JOIN ops_finance_extras e ON e.id=m.finance_extra_id AND e.client_status='Accepted' WHERE a.event_id IN ("+ids.map(()=>"?").join(",")+") ORDER BY a.event_id").bind(...ids).all();
 return (rows.results||[]).map(mixerPaymentSummary);
}
export async function readMixerPayments(db,eventId){
 const r=await db.prepare("SELECT l.id,l.entry_date,l.reference,l.amount_pence,'mixer:'||m.finance_extra_id AS commercial_id FROM ops_mixer_payment_allocation a JOIN ops_finance_ledger l ON l.id=a.ledger_id JOIN ops_mixer_upgrade_draft m ON m.event_id=a.event_id WHERE a.event_id=? ORDER BY l.entry_date DESC,l.created_at DESC,l.id").bind(eventId).all();
 return r.results||[];
}
export async function recordMixerPayment(db,{eventId,commercialId,expectedRevision,amountPence,entryDate,reference,actor}){
 if(!["Finance","OPM"].includes(actor?.role)||!actor.id)throw Error("FINANCE_ROLE_REQUIRED");
 if(!isMixerReceivable(commercialId)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1||!Number.isSafeInteger(amountPence)||amountPence<1||amountPence>1e9||typeof reference!=="string"||!reference.trim()||reference.length>120||/[\x00-\x1f]/.test(reference)||typeof entryDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(entryDate)||!Number.isFinite(Date.parse(entryDate+"T00:00:00Z"))||new Date(entryDate+"T00:00:00Z").toISOString().slice(0,10)!==entryDate)throw Error("INVALID_DRINKS_PAYMENT");
 const extraId=commercialId.slice(prefix.length);
 const match=await db.prepare("SELECT 1 FROM ops_mixer_upgrade_draft m JOIN ops_mixer_upgrade_activation a ON a.event_id=m.event_id WHERE m.finance_extra_id=? AND m.event_id=? AND a.mixer_revision=?").bind(extraId,eventId,expectedRevision).first();
 if(!match)throw Error("DRINKS_PAYMENT_CONFLICT_OR_EXCESS");
 const id=crypto.randomUUID(),ref=reference.trim();
 const ledger=db.prepare("INSERT INTO ops_finance_ledger(id,event_id,entry_type,amount_pence,entry_date,reference,description,created_by) VALUES(?,?,'Payment',?,?,?,?,?)").bind(id,eventId,amountPence,entryDate,ref,"Premium mixer payment",actor.id);
 const allocation=db.prepare("INSERT INTO ops_mixer_payment_allocation(ledger_id,event_id,mixer_revision,allocated_by) VALUES(?,?,?,?)").bind(id,eventId,expectedRevision,actor.id);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),eventId,"mixer-payment",id,"recorded",JSON.stringify({commercialId,expectedRevision,amountPence,reference:ref,entryDate}),actor.id);
 await db.batch([ledger,allocation,audit]);return {id};
}

export async function recordMixerInvoice(db,{eventId,commercialId,expectedRevision,entryDate,reference,confirm,actor}){
 if(!["Finance","OPM"].includes(actor?.role)||!actor.id)throw Error("FINANCE_ROLE_REQUIRED");
 if(confirm!==true||!isMixerReceivable(commercialId)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1||typeof reference!=="string"||!reference.trim()||reference.length>120||/[\x00-\x1f]/.test(reference)||typeof entryDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(entryDate)||!Number.isFinite(Date.parse(entryDate+"T00:00:00Z"))||new Date(entryDate+"T00:00:00Z").toISOString().slice(0,10)!==entryDate)throw Error("INVALID_MIXER_INVOICE");
 const row=(await readMixerReceivables(db,[eventId])).find(r=>r.id===commercialId);
 if(!row||row.revision!==expectedRevision||row.syncStatus!=="Current"||row.billingStatus!=="Unbilled"||!Number.isSafeInteger(row.grossPence)||row.grossPence<=0)throw Error("MIXER_INVOICE_CONFLICT");
 const id=crypto.randomUUID(),ref=reference.trim();
 const ledger=db.prepare("INSERT INTO ops_finance_ledger(id,event_id,entry_type,amount_pence,entry_date,reference,description,created_by) VALUES(?,?,'Invoice',?,?,?,?,?)").bind(id,eventId,row.grossPence,entryDate,ref,"Premium mixer invoice",actor.id);
 const allocation=db.prepare("INSERT INTO ops_mixer_invoice(event_id,ledger_id,mixer_revision,recorded_by) VALUES(?,?,?,?)").bind(eventId,id,expectedRevision,actor.id);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),eventId,"mixer-invoice",id,"recorded",JSON.stringify({commercialId,expectedRevision,amountPence:row.grossPence,reference:ref,entryDate}),actor.id);
 await db.batch([ledger,allocation,audit]);return {id};
}
