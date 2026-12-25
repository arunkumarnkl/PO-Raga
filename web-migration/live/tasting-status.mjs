// One projection for the event sheet, planner tasks and the calendar.
export function tastingStatus(records,now){
 const current=records.find(b=>!b.cancelled&&b.slot);
 const request=records.find(b=>!b.cancelled&&b.review)?.review;
 const cancelled=records.filter(b=>b.cancelled).at(-1);
 const status=current?(current.doneAt?'Done':current.slot<=now?'Awaiting outcome':'Booked'):
  request?(request.status==='Pending'?'Pending Operations':'Declined'):cancelled?'Cancelled':'Not booked';
 return {status,slot:current?.slot,requested:request?.slot,manualTime:request?.manualTime,decision:request?.status,reason:request?.reason,
  cuisine:current?.approvedCuisine||current?.cuisine,requestedCuisine:request?.requestedCuisine,
  table:current?.table,decisions:current?.decisions||{},id:current?.id,doneAt:current?.doneAt,
  canComplete:!!current&&current.slot<=now&&!current.doneAt&&request?.status!=='Pending'};
}
