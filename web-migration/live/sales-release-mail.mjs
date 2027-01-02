import {invitationText} from './portal-access.mjs';
import {connectedGmailSender,sendConnectedGmail} from './email-accounts.mjs';
import {productionMenuEnabled,PRODUCTION_ORIGIN} from './public/menu-staging-origin.mjs';
import {sha256Hex} from './auth.mjs';

// Release events are unique. A failed or ambiguous submission must not cause an
// automatic second message. The portal is authoritative regardless of delivery.
export async function notifyRelease(env,origin,event,transport={sender:connectedGmailSender,send:sendConnectedGmail}){
 if(!productionMenuEnabled(origin,env))return 'Disabled';
 try{
  const db=env.DB,sql=(q,...args)=>db.prepare(q).bind(...args);
  const menu=!!event.eventId;
  const row=menu?await sql(`SELECT s.* FROM sales_cases s JOIN ms_client_links l ON l.id=? AND l.menu_event_id=?
    WHERE s.stage='Confirmed' AND (s.event_id=? OR EXISTS(SELECT 1 FROM json_each(s.data,'$.planningIds') WHERE value=?))
    AND json_extract(l.label,'$.proposalBinding')=? AND l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now')`,
    event.link,'unified-draft:'+event.eventId,event.eventId,event.eventId,event.binding).first():
    await sql('SELECT * FROM sales_cases WHERE id=? AND rev=?',event.id,event.rev).first();
  if(!row?.invitation||!(Date.parse(row.expires)>Date.now()))return 'Expired';
  if(menu&&event.binding!==await sha256Hex(JSON.stringify([row.id,event.eventId,row.invitation])))return 'Expired';
  const d=JSON.parse(row.data),kind=menu?'Menu':event.kind;
  if(!menu&&(!['share','approveChange','wineRelease'].includes(kind)||!d.alerts?.some(a=>a.key==='r'+row.rev&&a.target===kind)))return 'Skipped';
  const key=menu?'Menu release '+(await sha256Hex(event.link)).slice(0,24):(kind==='wineRelease'?'Wine release R':'Proposal release R')+row.rev;
  const stamp=new Date().toISOString(),day=stamp.slice(0,10);
  const claim=await sql(`INSERT OR IGNORE INTO sales_delivery SELECT ?,?,?,?,'Pending'
    WHERE NOT EXISTS(SELECT 1 FROM sales_delivery WHERE case_id=? AND campaign=?)
    AND EXISTS(SELECT 1 FROM sales_cases WHERE id=? AND invitation=? AND rev=? AND expires>?)`,
   row.id,key,day,stamp,row.id,key,row.id,row.invitation,row.rev,stamp).run();
  if(!claim.meta.changes)return 'Skipped';
  let state='Failed';
  try{
   const sender=await transport.sender(env);
   if(!sender)state='Sender unavailable';
   else if(/^[^\s,;<>@]+@[^\s,;<>@]+\.[^\s,;<>@]+$/.test(d.email)&&/^[\w-]+$/.test(d.inviteToken||'')&&/^[\w-]+$/.test(row.id)){
    const title=menu?'Your updated Event Sheet is ready':kind==='wineRelease'?'Your wine menu is ready to view':kind==='approveChange'?'Please review your booking amendment':d.signature?'Your event portal link has changed':'Your proposal is ready for review';
    const url=PRODUCTION_ORIGIN+'/proposal#'+row.id+'/'+d.inviteToken;
    const access=!menu&&kind==='share'?await invitationText(env,row,PRODUCTION_ORIGIN):'';
    const intro=access?'Hello '+d.client+',\n\n'+title+'.\n\n'+access+'\n\nRagasaan':'';
    await transport.send(env,{expectedSender:sender,to:d.email,cc:'',replyTo:'',subject:'Ragasaan · '+title,body:intro||title+'.\n\nOpen your private event portal to review the details.\n'+url+'\n\nUse the access code provided separately by your event team. Please keep your invitation private.\n\nRagasaan'});
    state='Submitted'
   }
  }catch{state='Failed'}
  await sql('UPDATE sales_delivery SET state=? WHERE case_id=? AND campaign=? AND day=?',state,row.id,key,day).run();
  return state;
 }catch{return 'Failed'}
}
