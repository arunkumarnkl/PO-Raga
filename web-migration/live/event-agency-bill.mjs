// Event-specific agency invoice calculation; integer pence, explicit overnight offset.
// The server must derive OPS estimates, authorise edits, and retain prior revisions; this pure helper does not write records.
// Driving allowances belong to independent Chef pay, not manual agency additions.
export function reconcileEventAgencyBill(input){
 if(!input||typeof input!=="object"||Array.isArray(input))throw Error("INVALID_AGENCY_BILL");
 const integer=(v,min,max)=>{if(!Number.isSafeInteger(v)||v<min||v>max)throw Error("INVALID_BILL_AMOUNT_OR_QUANTITY");return v;};
 const money=(v)=>integer(v,0,10000000000);
 const clock=t=>{if(typeof t!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(t))throw Error("INVALID_BILLED_TIME");return Number(t.slice(0,2))*60+Number(t.slice(3));};
 if(typeof input.eventId!=="string"||!input.eventId.trim()||typeof input.agencyId!=="string"||!input.agencyId.trim()||typeof input.invoiceReference!=="string"||!input.invoiceReference.trim()||input.invoiceReference.length>120)throw Error("INVALID_BILL_IDENTITY");
 if(!["Paid","Unpaid"].includes(input.paymentStatus))throw Error("INVALID_PAYMENT_STATUS");
 if(!Array.isArray(input.rows)||!input.rows.length||input.rows.length>200)throw Error("INVALID_BILL_ROWS");
 const rows=input.rows.map(r=>{
  if(typeof r.role!=="string"||!r.role.trim()||r.role.length>90)throw Error("INVALID_BILL_ROLE");
  const quantity=integer(r.quantity,0,1000),ratePence=money(r.ratePence);
  let paidMinutes=null,labourPence;
  if(r.payBasis==="hourly"){
   const elapsed=clock(r.finish)+integer(r.finishDayOffset,0,1)*1440-clock(r.start);
   if(elapsed<0||elapsed>1440)throw Error("INVALID_BILLED_DURATION");
   const breaks=integer(r.breakMinutes,0,elapsed);
   paidMinutes=(elapsed-breaks)*quantity;
   labourPence=money(Math.round(paidMinutes*ratePence/60));
  }else if(r.payBasis==="shift"){
   if(!["Single","Double"].includes(r.shift))throw Error("INVALID_BILLED_SHIFT");
   labourPence=money(quantity*ratePence);
  }else throw Error("INVALID_BILL_PAY_BASIS");
  return {...r,quantity,ratePence,paidMinutes,labourPence};
 });
 const labourPence=money(rows.reduce((sum,r)=>sum+r.labourPence,0));
 const adjustmentPence=integer(input.adjustmentPence??0,-10000000000,10000000000);
 const billedLabourPence=money(labourPence+adjustmentPence);
 const travelPence=money(input.travelPence??0),additionalPence=money(input.additionalPence??0),vatPence=money(input.vatPence??0);
 const netPence=money(billedLabourPence+travelPence+additionalPence),grossPence=money(netPence+vatPence);
 const originalEstimatePence=input.originalEstimatePence==null?null:money(input.originalEstimatePence),latestEstimatePence=input.latestEstimatePence==null?null:money(input.latestEstimatePence);
 return {eventId:input.eventId,agencyId:input.agencyId,invoiceReference:input.invoiceReference.trim(),paymentStatus:input.paymentStatus,rows,labourPence,adjustmentPence,billedLabourPence,travelPence,additionalPence,netPence,vatPence,grossPence,originalEstimatePence,latestEstimatePence,originalVariancePence:originalEstimatePence===null?null:netPence-originalEstimatePence,latestVariancePence:latestEstimatePence===null?null:netPence-latestEstimatePence};
}
