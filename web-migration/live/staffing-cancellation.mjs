// Compare saved allocations by role and shift; aggregate identical shifts first.
export function removedStaffingRows(previous=[],current=[]){
 const key=r=>JSON.stringify([r.role,r.start||"",r.end||""]);
 const group=rows=>{const map=new Map();for(const row of rows){const count=Number(row.count);if(!Number.isSafeInteger(count)||count<1)continue;const k=key(row),old=map.get(k);map.set(k,{role:row.role,start:row.start||"",end:row.end||"",count:(old?.count||0)+count});}return map;};
 const before=group(previous),after=group(current);
 return [...before].flatMap(([k,row])=>{const count=row.count-(after.get(k)?.count||0);return count>0?[{...row,count}]:[];});
}
export function removedManagerIds(previous,current){
 const ids=e=>new Set([e?.staffing?.managerId,...(e?.staffing?.managerAssignments||[]).map(x=>x.managerId)].filter(Boolean));
 const next=ids(current);return [...ids(previous)].filter(id=>!next.has(id));
}
export function cancellationText(eventLabel,rows,remaining,{individual=false}={}){
 return ["Staffing cancellation / revision",eventLabel,"Please cancel only the following allocation(s):",...rows.map(r=>r.role+" · "+r.count+(r.start?" · Reporting "+r.start:"")+(r.end?" · Finish "+r.end:"")),individual?"Your Event Manager assignment for this event is cancelled.":remaining?"All remaining allocations are unchanged by this cancellation notice. Refer to the latest revised staffing plan.":"No remaining allocation for your agency for this event.","Please acknowledge receipt."].join("\n");
}
