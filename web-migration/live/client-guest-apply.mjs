// Client guest requests are absolute counts, never additional sale deltas.
export function clientGuestPlan(event,sheet,evidence,selected){
 if(!event||!sheet?.eventInfo||sheet.proMenuApproval||evidence?.decision!=="changes"||evidence.reviewed!==true)throw Error("CLIENT_REVIEW_STALE");
 const requests=evidence.proposals?.guestCounts||[];
 if(!Array.isArray(selected)||!selected.length||selected.length>20||new Set(selected).size!==selected.length||selected.some(i=>!Number.isSafeInteger(i)||!requests.some(r=>r.sessionIndex===i)))throw Error("INVALID_GUEST_SELECTION");
 const next=structuredClone(event),data=structuredClone(sheet),changes=[];
 for(const i of selected){
  const r=requests.find(x=>x.sessionIndex===i),row=data.eventInfo.sessions?.[i],matches=next.sessions.filter(s=>s.name===r.name);
  if(!row||row.name!==r.name||String(row.hall||"")!==r.hall||matches.length!==1||String(matches[0].hall||event.hall||"")!==String(row.hall||event.hall||"")||row.pax!==r.previous||matches[0].pax!==r.previous)throw Error("GUEST_COUNTS_CHANGED");
  if(!Number.isSafeInteger(r.requested)||r.requested<0||r.requested>100000||r.previous===r.requested)throw Error("INVALID_GUEST_SELECTION");
  changes.push({session:r.name,hall:r.hall,before:r.previous,after:r.requested});row.pax=r.requested;matches[0].pax=r.requested;
 }
 next.readyRevision=0;next.readyStamp="";
 if(next.po&&["Ready","Issued"].includes(next.po.status))next.po.status="Needs review";
 if(next.dispatch==="Printed")next.dispatch="Needs reprint";
 else if(next.dispatch==="Prepared")next.dispatch="Needs review";
 delete data.clientApprovalEvidence;
 return {event:next,sheet:data,changes};
}
