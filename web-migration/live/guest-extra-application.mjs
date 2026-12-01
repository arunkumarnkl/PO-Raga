// An accepted guest extra is applied once, to explicitly selected meal sessions.
// Preserve all unrelated order, staffing, package and historical data.
export function guestExtraPlan(event,extra,sessionNames,sheetData){
 if(!extra||extra.category!=="Guests"||extra.client_status!=="Accepted"||extra.units!==1||!Number.isSafeInteger(extra.quantity)||extra.quantity<1||extra.quantity>10000)throw Error("ACCEPTED_GUEST_EXTRA_REQUIRED");
 if((event.appliedGuestExtras||[]).some(x=>x.extraId===extra.id))throw Error("GUEST_EXTRA_ALREADY_APPLIED");
 if(!Array.isArray(sessionNames)||!sessionNames.length||sessionNames.length>20||new Set(sessionNames).size!==sessionNames.length)throw Error("SELECT_GUEST_MEAL_SESSIONS");
 const source=event.sessions||[],changes=sessionNames.map(name=>{
  const matches=source.filter(s=>s.name===name);
  if(matches.length!==1||!Number.isSafeInteger(matches[0].pax)||matches[0].pax<0||matches[0].pax+extra.quantity>100000)throw Error("INVALID_GUEST_SESSION");
  return {session:name,before:matches[0].pax,after:matches[0].pax+extra.quantity};
 });
 const next=structuredClone(event),sheet=structuredClone(sheetData);
 if(sheet.eventInfo){
  if(!Array.isArray(sheet.eventInfo.sessions))throw Error("SYNC_EVENT_SHEET_FIRST");
  for(const change of changes){
   const rows=sheet.eventInfo.sessions.filter(s=>s.name===change.session);
   if(rows.length!==1||Number(rows[0].pax)!==change.before)throw Error("SYNC_EVENT_SHEET_FIRST");
   rows[0].pax=change.after;
  }
 }
 for(const change of changes)next.sessions.find(s=>s.name===change.session).pax=change.after;
 const application={extraId:extra.id,extraRevision:extra.revision,quantity:extra.quantity,changes};
 next.appliedGuestExtras=[...(next.appliedGuestExtras||[]),application];
 // Invalidate readiness without overwriting any issued order or manual shift.
 next.readyRevision=0;next.readyStamp="";
 if(next.po&&["Ready","Issued"].includes(next.po.status))next.po.status="Needs review";
 if(next.dispatch==="Printed")next.dispatch="Needs reprint";
 else if(next.dispatch==="Prepared")next.dispatch="Needs review";
 return {event:next,sheet,application};
}
