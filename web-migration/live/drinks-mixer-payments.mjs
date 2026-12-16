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
 return {...drinksPaymentSummary({id:prefix+row.finance_extra_id,event_id:row.event_id,revision:row.mixer_revision,status:"Confirmed",sync_status:matches?"Current":"Needs review",paid_pence:row.paid_pence,refunded_pence:row.refund_pence,payload:JSON.stringify({labels:{package:"Premium mixer · "+q.format},terms:{pax:q.pax},amounts:{netPence:q.netPence-Number(row.credit_net_pence||0),vatPence:q.vatPence-Number(row.credit_vat_pence||0),grossPence:q.grossPence-Number(row.credit_pence||0)}})}),kind:"mixer",originalGrossPence:q.grossPence,creditPence:Number(row.credit_pence||0),creditNetPence:Number(row.credit_net_pence||0),creditVatPence:Number(row.credit_vat_pence||0),billingStatus:row.billing_status||"Unbilled",invoiceReference:row.invoice_reference||""};
}
export async function readMixerReceivables(db,ids,{scopeProof=false}={}){
 if(!ids.length)return [];
 const rows=await db.prepare("SELECT a.*,m.finance_extra_id,e.billing_status,(SELECT l.reference FROM ops_mixer_invoice i JOIN ops_finance_ledger l ON l.id=i.ledger_id WHERE i.event_id=a.event_id) AS invoice_reference,(SELECT v.value FROM weekly_planning_state w,json_each(w.payload,'$.events') v WHERE w.singleton=1 AND json_extract(v.value,'$.id')=a.event_id) AS planning_event,b.paid_pence,b.refund_pence,b.credit_pence,b.credit_net_pence,b.credit_vat_pence FROM ops_mixer_upgrade_activation a JOIN ops_mixer_finance_balance b ON b.event_id=a.event_id JOIN ops_mixer_upgrade_draft m ON m.event_id=a.event_id JOIN ops_finance_extras e ON e.id=m.finance_extra_id AND e.client_status='Accepted' WHERE a.event_id IN ("+ids.map(()=>"?").join(",")+") ORDER BY a.event_id").bind(...ids).all();
 return (rows.results||[]).map(row=>scopeProof?{...mixerPaymentSummary(row),activation:JSON.parse(row.payload)}:mixerPaymentSummary(row));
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

const validText=(v,max)=>typeof v==="string"&&v.trim().length>0&&v.length<=max&&!/[\x00-\x1f]/.test(v);
const validDate=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
const validMoney=v=>Number.isSafeInteger(v)&&v>=0&&v<=1e9;
export async function recordMixerCredit(db,{eventId,commercialId,expectedRevision,entryDate,reference,netPence,vatPence,reason,evidence,confirm,actor}){
 if(!["Finance","OPM"].includes(actor?.role)||!actor.id)throw Error("FINANCE_ROLE_REQUIRED");
 if(confirm!==true||!isMixerReceivable(commercialId)||!Number.isSafeInteger(expectedRevision)||expectedRevision<1||!validDate(entryDate)||!validText(reference,120)||!validText(reason,500)||!validText(evidence,500)||!validMoney(netPence)||!validMoney(vatPence)||!validMoney(netPence+vatPence)||netPence+vatPence<=0)throw Error("INVALID_MIXER_CREDIT");
 const row=(await readMixerReceivables(db,[eventId])).find(r=>r.id===commercialId);
 if(!row||row.revision!==expectedRevision||row.billingStatus!=="Invoiced"||row.syncStatus!=="Current"||netPence>row.netPence||vatPence>row.vatPence)throw Error("MIXER_CREDIT_CONFLICT");
 const id=crypto.randomUUID(),ref=reference.trim(),grossPence=netPence+vatPence;
 const ledger=db.prepare("INSERT INTO ops_finance_ledger(id,event_id,entry_type,amount_pence,entry_date,reference,description,created_by) VALUES(?,?,'Credit',?,?,?,?,?)").bind(id,eventId,grossPence,entryDate,ref,"Premium mixer price credit",actor.id);
 const credit=db.prepare("INSERT INTO ops_mixer_credit(ledger_id,event_id,mixer_revision,net_pence,vat_pence,reason,evidence,recorded_by) VALUES(?,?,?,?,?,?,?,?)").bind(id,eventId,expectedRevision,netPence,vatPence,reason.trim(),evidence.trim(),actor.id);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),eventId,"mixer-credit",id,"recorded",JSON.stringify({commercialId,expectedRevision,reference:ref,entryDate,netPence,vatPence,reason:reason.trim(),evidence:evidence.trim()}),actor.id);
 await db.batch([ledger,credit,audit]);return {id};
}
export async function recordMixerRefund(db,{eventId,commercialId,expectedRevision,ledgerId,entryDate,reference,amountPence,reason,actor}){
 if(!["Finance","OPM"].includes(actor?.role)||!actor.id)throw Error("FINANCE_ROLE_REQUIRED");
 if(!isMixerReceivable(commercialId)||typeof ledgerId!=="string"||!Number.isSafeInteger(expectedRevision)||expectedRevision<1||!validDate(entryDate)||!validText(reference,120)||!validText(reason,500)||!validMoney(amountPence)||amountPence<=0)throw Error("INVALID_DRINKS_REFUND");
 const row=(await readMixerReceivables(db,[eventId])).find(r=>r.id===commercialId);
 const match=await db.prepare("SELECT 1 FROM ops_mixer_payment_allocation WHERE ledger_id=? AND event_id=?").bind(ledgerId,eventId).first();
 if(!row||!match||row.revision!==expectedRevision||row.syncStatus!=="Current"||row.overpaidPence<amountPence)throw Error("DRINKS_REFUND_CONFLICT_OR_EXCESS");
 const id=crypto.randomUUID(),ref=reference.trim();
 const refund=db.prepare("INSERT INTO ops_mixer_refund(id,ledger_id,amount_pence,reference,entry_date,reason,mixer_revision,recorded_by) VALUES(?,?,?,?,?,?,?,?)").bind(id,ledgerId,amountPence,ref,entryDate,reason.trim(),expectedRevision,actor.id);
 const audit=db.prepare("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) VALUES(?,?,?,?,?,?,?)").bind(crypto.randomUUID(),eventId,"mixer-refund",id,"recorded",JSON.stringify({commercialId,expectedRevision,ledgerId,amountPence,reference:ref,entryDate,reason:reason.trim()}),actor.id);
 await db.batch([refund,audit]);return {id};
}
export async function readMixerRefunds(db,eventId){
 const r=await db.prepare("SELECT r.id,r.ledger_id,r.entry_date,r.reference,r.amount_pence,r.reason,'mixer:'||m.finance_extra_id AS commercial_id FROM ops_mixer_refund r JOIN ops_mixer_payment_allocation p ON p.ledger_id=r.ledger_id JOIN ops_mixer_upgrade_draft m ON m.event_id=p.event_id WHERE p.event_id=?").bind(eventId).all();return r.results||[];
}
export async function readMixerCredits(db,eventId){
 const r=await db.prepare("SELECT l.id,l.entry_date,l.reference,l.amount_pence,c.net_pence,c.vat_pence,c.reason,'mixer:'||m.finance_extra_id AS commercial_id FROM ops_mixer_credit c JOIN ops_finance_ledger l ON l.id=c.ledger_id JOIN ops_mixer_upgrade_draft m ON m.event_id=c.event_id WHERE c.event_id=? ORDER BY l.entry_date DESC,l.id").bind(eventId).all();return r.results||[];
}
