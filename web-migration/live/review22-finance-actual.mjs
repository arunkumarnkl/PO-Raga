// Actual paid attendance is a separate finance record. Final snapshots never recalculate.
import {sha256Hex} from "./auth.mjs";
export async function labourBasis(event,labour,kitchenRevision){
 return sha256Hex(JSON.stringify([event.id,event.date,event.venueId,event.staffing,event.waiterShifts,event.barShifts,event.specialShifts,kitchenRevision,labour]));
}
export function actualLabour(labour,input,finalise=false){
 if(!Array.isArray(input)||input.length!==labour.rows.length)throw Error("ACTUAL_ROWS_CHANGED");
 const rows=labour.rows.map((row,i)=>{
  const actual=input[i];
  if(!actual||typeof actual!=="object")throw Error("INVALID_ACTUAL_ROW");
  let actualMinutes=null,actualShift=null,actualRatePence=null,actualCostPence=null;
  if(row.payBasis==="shift"){
   actualShift=actual.actualShift??null;
   if(![null,"Single","Double","Not worked"].includes(actualShift))throw Error("INVALID_ACTUAL_SHIFT");
   if(actualShift==="Not worked")actualCostPence=0;
   else if(actualShift){actualRatePence=row.shiftRates?.[actualShift]??null;if(actualRatePence!=null&&row.quantity===1)actualCostPence=actualRatePence;}
  }else{
   actualMinutes=actual.actualMinutes??null;
   if(actualMinutes!==null&&(!Number.isSafeInteger(actualMinutes)||actualMinutes<0||actualMinutes>1440*row.quantity))throw Error("INVALID_ACTUAL_MINUTES");
   actualRatePence=row.ratePence;
   if(actualMinutes===0)actualCostPence=0;
   else if(actualMinutes!==null&&actualRatePence!==null)actualCostPence=Math.round(actualRatePence*actualMinutes/60);
  }
  if(actualCostPence!==null&&!Number.isSafeInteger(actualCostPence))throw Error("INVALID_ACTUAL_COST");
  return {...row,actualShift,actualMinutes,actualRatePence,actualCostPence};
 });
 const incomplete=rows.some(r=>r.actualCostPence===null);
 if(finalise&&(labour.incomplete||incomplete))throw Error("LABOUR_REVIEW_REQUIRED");
 const totals=Object.fromEntries(["operations","kitchen"].map(d=>[d,{actualMinutes:rows.filter(r=>r.department===d).reduce((a,r)=>a+(r.actualMinutes??0),0),actualCostPence:rows.filter(r=>r.department===d).reduce((a,r)=>a+(r.actualCostPence??0),0)}]));
 const sourceTotals=labour.sourceTotals?Object.fromEntries(["standard","financeExtras"].map(key=>{const group=rows.filter(r=>key==="financeExtras"?!!r.financeExtraId:!r.financeExtraId);return [key,{actualMinutes:group.reduce((n,r)=>n+(r.actualMinutes??0),0),actualCostPence:group.reduce((n,r)=>n+(r.actualCostPence??0),0)}];})):undefined;
 return {rows,totals,...(sourceTotals?{sourceTotals}:{}),actualCostPence:rows.reduce((a,r)=>a+(r.actualCostPence??0),0),incomplete};
}
