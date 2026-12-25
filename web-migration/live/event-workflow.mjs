// Project current records. Opening a workflow never issues a PO, takes payment or closes an account.
import {accounts} from './event-accounts.mjs';
import {planningAccess} from './weekly-planning.mjs';

export function eventProgress(e,tasks,verified,linked,account){
 const resolved=t=>['Completed','Not required'].includes(t.record.status);
 const orders=tasks.filter(t=>t.category==='Orders');
 const blocked=key=>tasks.some(t=>t.taskKey===key&&t.record.status==='Blocked');
 const sheet=verified.has('event_sheet')&&!blocked('event_sheet');
 const menu=sheet&&!blocked('menu_client')&&(verified.has('menu_client')||tasks.some(t=>t.taskKey==='menu_client'&&resolved(t)));
 const allOrders=orders.length>0&&orders.every(resolved);
 const cancelled=account?.stage==='Cancelled';
 const closed=account?.status==='Closed',reconciled=account?.status==='Reconciled';
 const paid=!!account?.lines?.length&&(account.totals?.balance===0||account.totals?.paidInFull===true);
 const planned=!!(e.planId&&e.venueId&&e.date&&e.sessions?.some(s=>s.name&&Number(s.pax)>0));
 const stages=[
  ['Planner',!!linked,!e.plannerId?'Not assigned':linked?'Linked':'Check login'],
  ['Planning',planned,planned?'Scheduled':'Check date, venue and guests'],
  ['Event Sheet',sheet,sheet?'Approved':'Awaiting approval'],
  ['Menu final',menu,menu?'Resolved':'Awaiting final menu'],
  ['Purchase orders',allOrders,orders.filter(resolved).length+' / '+orders.length+' resolved'],
  ['Payment',paid,paid?'Settled':account?'Review account':'Unavailable'],
  ['Complete event',!!(closed&&paid&&!cancelled&&linked&&planned&&sheet&&menu&&allOrders),cancelled?'Cancelled':closed?'Account closed':reconciled?'Director closure due':'Reconcile and close']
 ];
 const next=stages.findIndex(s=>!s[1]);
 return {source:account?.caseId?'Confirmed proposal':account?'Event Planning':'Event workflow',cancelled,next,stages};
}
export async function workflowFor(db,session,e,tasks,proof,linked){
 const {role}=await planningAccess(db,session);
 if(!['OPM','GM','Planner','Finance'].includes(role))return null;
 let account;
 try{[account]=await accounts(db,session,role,'e:'+e.id)}catch{/* Keep operational checks usable when account access is unavailable. */}
 return eventProgress(e,tasks,proof?.verified||new Map(),linked,account)
}
