// Shared rate-history domain rules. Dates are event-local calendar dates. Amounts are integer pence; null means unrecorded, not zero.
// No historical dates are fabricated. Existing finalised Finance snapshots must not be repriced.
function validDate(date){
 return typeof date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date+"T00:00:00Z"))&&new Date(date+"T00:00:00Z").toISOString().slice(0,10)===date;
}
export function cleanRateSnapshot(rates){
 if(!rates||typeof rates!=="object"||Array.isArray(rates))throw Error("INVALID_STAFF_RATE_SNAPSHOT");
 const out={};for(const [k,v] of Object.entries(rates)){
  if(!["hourlyPence","singlePence","doublePence","drivingAllowancePence","porterSinglePence","porterDoublePence"].includes(k)||v!==null&&(!Number.isSafeInteger(v)||v<0||v>10000000))throw Error("INVALID_STAFF_RATE");
  out[k]=v;
 }
 return out;
}

export function appendEffectiveRate(history,{effectiveDate,rates}){
 if(!validDate(effectiveDate)||!Array.isArray(history))throw Error("INVALID_STAFF_RATE_DATE");
 const rows=history.map(x=>{if(!validDate(x.effectiveDate))throw Error("INVALID_STAFF_RATE_DATE");return {...x,rates:cleanRateSnapshot(x.rates)};}).sort((a,b)=>a.effectiveDate.localeCompare(b.effectiveDate));
 if(new Set(rows.map(x=>x.effectiveDate)).size!==rows.length)throw Error("DUPLICATE_STAFF_RATE_DATE");
 if(rows.length&&effectiveDate<=rows.at(-1).effectiveDate)throw Error("STAFF_RATE_HISTORY_REVIEW_REQUIRED");
 const next=cleanRateSnapshot(rates);
 if(rows.length&&Object.keys(rows.at(-1).rates).some(k=>!Object.hasOwn(next,k)))throw Error("INCOMPLETE_STAFF_RATE_SNAPSHOT");
 return [...rows,{effectiveDate,rates:next}];
}

export function effectiveRateAt(history,eventDate){
 if(!validDate(eventDate)||!Array.isArray(history))throw Error("INVALID_STAFF_RATE_DATE");
 if(history.some(x=>!validDate(x.effectiveDate))||new Set(history.map(x=>x.effectiveDate)).size!==history.length)throw Error("INVALID_STAFF_RATE_HISTORY");
 const entry=history.filter(x=>x.effectiveDate<=eventDate).sort((a,b)=>b.effectiveDate.localeCompare(a.effectiveDate))[0];
 return entry?{effectiveDate:entry.effectiveDate,rates:cleanRateSnapshot(entry.rates)}:null;
}
