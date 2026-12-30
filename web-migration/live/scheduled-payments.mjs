// Allocate recorded net receipts to instalments in due-date order.
export function scheduledPayments(accounts,today,through){
 const valid=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 if(!valid(today)||!valid(through)||through<today)throw Error('Invalid payment window');
 const result=[];
 for(const a of accounts){
  if(a.stage==='Cancelled'||a.accountCancelled||a.caseId&&!a.signed)continue;
  const gross=Math.max(0,Number(a.totals?.gross)||0),paid=Math.max(0,Number(a.totals?.paid)||0),balance=Math.max(0,Number(a.totals?.balance)||0);
  let credit=paid,cap=Math.min(gross,balance);
  const schedule=(a.schedule||[]).map((r,i)=>({...r,i})).filter(r=>valid(r.due)&&Number.isSafeInteger(r.amount)&&r.amount>0).sort((x,y)=>x.due.localeCompare(y.due)||x.i-y.i);
  for(const r of schedule){
   const applied=Math.min(credit,r.amount);credit-=applied;
   const remaining=Math.min(cap,r.amount-applied);cap-=remaining;
   if(remaining>0&&r.due<=through)result.push({key:a.key,eventId:a.eventId,no:a.no||'',title:a.title||'',name:r.name||'Instalment',due:r.due,scheduled:r.amount,remaining,status:r.due<today?'Overdue':r.due===today?'Due today':'Upcoming'});
  }
 }
 return result.sort((a,b)=>a.due.localeCompare(b.due)||a.key.localeCompare(b.key));
}
