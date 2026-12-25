// Project current records. Opening a workflow never issues a PO, takes payment or closes an account.
import {sha256Hex} from './auth.mjs';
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
 const ready=!!(closed&&paid&&!cancelled&&linked&&planned&&sheet&&menu&&allOrders);
 const stages=[
  ['Planner',!!linked,!e.plannerId?'Not assigned':linked?'Linked':'Check login'],
  ['Planning',planned,planned?'Scheduled':'Check date, venue and guests'],
  ['Event Sheet',sheet,sheet?'Approved':'Awaiting approval'],
  ['Menu final',menu,menu?'Resolved':'Awaiting final menu'],
  ['Purchase orders',allOrders,orders.filter(resolved).length+' / '+orders.length+' resolved'],
  ['Payment',paid,paid?'Settled':account?'Review account':'Unavailable'],
  ['Complete event',false,ready?'Awaiting sign-off':cancelled?'Cancelled':closed?'Account closed':reconciled?'Director closure due':'Reconcile and close']
 ];
 const next=stages.findIndex(s=>!s[1]);
 return {ready,source:account?.caseId?'Confirmed proposal':account?'Event Planning':'Event workflow',cancelled,next,stages};
}
export async function workflowFor(db,session,e,tasks,proof,linked){
 const {role}=await planningAccess(db,session);
 if(!['OPM','GM','Planner','Finance'].includes(role))return null;
 let account;
 try{[account]=await accounts(db,session,role,'e:'+e.id)}catch{/* Keep operational checks usable when account access is unavailable. */}
 const flow=eventProgress(e,tasks,proof?.verified||new Map(),linked,account);
 if(!flow.ready)return flow;
 const sheet=await db.prepare("SELECT revision FROM ops_event_sheet WHERE event_id=?").bind(e.id).first();
 if(!sheet){flow.ready=false;flow.stages[6][2]='Recheck approvals';return flow}
 const stamp={event:e.id,planner:e.plannerId,date:e.date,venue:e.venueId,plan:e.planId,sessions:e.sessions,sheet:sheet.revision,account:account.key,revision:account.rev,
  tasks:tasks.filter(t=>t.category==='Orders'||t.taskKey==='menu_client'||t.taskKey==='event_sheet').map(t=>[t.taskKey,t.record.status,t.record.revision]).sort()};
 const id=await sha256Hex(JSON.stringify(stamp));
 const saved=await db.prepare("SELECT recorded_at FROM ops_operations_audit WHERE id=? AND event_id=? AND record_type='event-completion'").bind(id,e.id).first();
 if(saved){
  flow.next=-1;flow.stages[6]=['Complete event',true,'Completed '+new Date(saved.recorded_at*1000).toISOString().slice(0,10)]
 }else if(['GM','OPM'].includes(role)){
  flow.completionKey=id;
  Object.defineProperty(flow,'guard',{value:{key:id,account:account.key,rev:account.rev,sheet:sheet.revision}})
 }
 return flow
}

// A reopened account gets a new revision. Its previous completion stays in the audit history.
export async function completeEvent(db,session,eventId,id){
 const result=await db.prepare(`INSERT OR IGNORE INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id)
 SELECT ?,?,'event-completion',?,'complete',?,?
 WHERE EXISTS(SELECT 1 FROM event_account_entries WHERE account=? AND revision=? AND action='Close'
 AND revision=(SELECT MAX(revision) FROM event_account_entries WHERE account=?))
 AND EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND revision=? AND status='Final' AND planner_approved_at IS NOT NULL AND client_approved_at IS NOT NULL)`)
 .bind(id.key,eventId,eventId,JSON.stringify({account:id.account,revision:id.rev,sheet:id.sheet}),session.id,id.account,id.rev,id.account,eventId,id.sheet).run();
 return !!result.meta.changes
}
