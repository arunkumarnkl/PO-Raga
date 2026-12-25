// Read the evidence afresh. The original owner, notes and approval audit remain intact.
import {lockedSummary} from './menu-approval-lock.mjs';
import {operationalTaskSources} from './weekly-planning.mjs';

export function verifiedTasks(e,sheet,source){
 const verified=new Map();
 if(sheet?.status==='Final'&&sheet.planner_approved_at&&sheet.client_approved_at){
  verified.set('event_sheet','Client and planner approved');
  try{
   if(lockedSummary(JSON.parse(sheet.payload),sheet)?.approvalStatus==='Final')verified.set('menu_client','Approved menu snapshot');
  }catch{/* A broken pin must go through manual review. */}
 }
 if(e.staffing?.status==='Confirmed')verified.set('staffing','Staffing confirmed');
 if(source?.externalOrders?.Drinks&&['Ready','Draft'].includes(source.drinkStatus)&&['Order sent','Confirmed'].includes(e.drinkOrder))verified.set('drinks_po','Current drinks order issued');
 for(const [kind,key] of [['CCLG','cclg'],['Linen','linen'],['Ice','ice'],['Furniture','furniture']]){
  const order=e[key],proof=source?.supplierTasks,orders=proof?.orders?.filter(o=>o.kind===kind);
  if(source?.externalOrders?.[kind]&&order?.finalised&&!order.routingUpdates?.length&&!proof?.unresolved?.includes(kind)&&orders?.length&&orders.every(o=>o.status==='confirmed'||o.mailState==='submitted'&&o.status!=='revoked'))verified.set(key+'_po','All current supplier orders issued');
 }
 return verified
}
export function responsibility(rule,record,role,id){
 if(id&&record.assignedUserId===id&&(rule.ownerRole===role||role==="Admin"))return 'assigned';
 if(record.status==='Ready for review'&&(rule.reviewerRole===role||!rule.reviewerRole&&role==='Admin'))return 'review';
 if(!record.assignedUserId&&rule.ownerRole===role)return 'team';
 return 'other'
}
export function taskView(rule,raw,role,id,proof){
 const record=raw||{status:'Not started',assignedUserId:null,note:'',revision:0};
 const evidence=record.status==='Blocked'||record.status==='Not required'?'':proof.get(rule.taskKey)||'';
 const lane=responsibility(rule,record,role,id);
 return {...rule,record:evidence?{...record,status:'Completed'}:record,evidence,lane,isMine:lane==='assigned'||lane==='review'}
}
async function bookingChecks(db,ids){
 const query=async sql=>(await db.prepare(sql).bind(ids).all()).results||[];
 const rows=await query(`SELECT c.id,c.event_id,json_extract(c.data,'$.planningIds') children,
 json_extract(c.data,'$.schedule[0].amount') deposit,json_extract(c.data,'$.schedule[0].due') due,
 json_extract(c.data,'$.signature.at') signed,
 coalesce((SELECT sum(amount) FROM sales_receipts r WHERE r.case_id=c.id),0)+
 coalesce((SELECT sum(json_extract(detail,'$.amount')) FROM event_account_entries a WHERE a.account='s:'||c.id AND a.action IN ('Payment','Refund')),0) paid
 FROM sales_cases c WHERE c.stage='Confirmed' AND EXISTS
 (SELECT 1 FROM json_each(?) e WHERE e.value=c.event_id OR e.value IN (SELECT value FROM json_each(c.data,'$.planningIds')))`);
 const byId=new Map();
 if(!rows.length)return byId;
 const payments=(await db.prepare(`SELECT event_id,sum(amount) paid FROM (
 SELECT event_id,amount_pence amount FROM ops_finance_ledger WHERE entry_type='Payment'
 UNION ALL SELECT l.event_id,-r.amount_pence FROM ops_drinks_payment_refund r JOIN ops_finance_ledger l ON l.id=r.ledger_id
 UNION ALL SELECT l.event_id,-r.amount_pence FROM ops_mixer_refund r JOIN ops_finance_ledger l ON l.id=r.ledger_id
 ) WHERE event_id IN (SELECT value FROM json_each(?)) GROUP BY event_id`).bind(JSON.stringify(rows.flatMap(r=>r.children?JSON.parse(r.children):[r.event_id]))).all()).results||[];
 const paid=new Map(payments.map(r=>[r.event_id,r.paid]));
 for(const r of rows){
  const members=r.children?JSON.parse(r.children):[r.event_id];
  const total=members.reduce((n,k)=>n+(paid.get(k)||0),r.paid);
  for(const id of members)byId.set(id,{signed:!!r.signed,deposit:r.deposit>0?total>=r.deposit:null,due:r.due})
 }
 return byId
}
export async function evidenceFor(db,data,events,role){
 const map=new Map(),issues=[];
 if(!events.length)return {map,issues};
 const ids=JSON.stringify(events.map(e=>e.id));
 let sheets=new Map(),sources=new Map(),bookings=new Map();
 try{
  const rows=(await db.prepare("SELECT event_id,status,revision,client_approved_at,planner_approved_at,payload FROM ops_event_sheet WHERE status='Final' AND event_id IN (SELECT value FROM json_each(?))").bind(ids).all()).results||[];
  sheets=new Map(rows.map(r=>[r.event_id,r]));
 }catch{issues.push('Event approvals')}
 if(['Admin','Management','Finance'].includes(role))try{bookings=await bookingChecks(db,ids)}catch{issues.push('Booking and deposit')}
 const needed=events.filter(e=>['Prepared','Printed'].includes(e.dispatch)||['Order sent','Confirmed'].includes(e.drinkOrder)||['cclg','linen','furniture','ice'].some(k=>e[k]?.finalised));
 if(needed.length)try{sources=await operationalTaskSources(db,{data},needed)}catch{issues.push('Supplier and warehouse checks')}
 for(const e of events){
  const source=sources.get(e.id);
  map.set(e.id,{verified:verifiedTasks(e,sheets.get(e.id),source),booking:bookings.get(e.id),dispatch:source?.dispatch});
 }
 return {map,issues}
}
