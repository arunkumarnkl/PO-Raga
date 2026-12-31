// Rates are selling prices including VAT, in pence. No markup is added here.
export const DEFAULT_ALCOHOL_LOGISTICS=Object.freeze({
 barRate:22500,barPerGuests:75,barMinimum:2,barMinimumThrough:200,
 transportRate:75000,mixologistRate:40000,mixologistMinutes:180,
 wineWaiterRate:20000,tablesPerWineWaiter:3,sessionNote:"Bar staff rate covers one session of up to 8 hours."
});
const fail=()=>{throw Error("INVALID_ALCOHOL_STAFF_LOGISTICS")};
const integer=(v,max,min=0)=>Number.isSafeInteger(v)&&v>=min&&v<=max?v:fail();
export function alcoholLogisticsSettings(raw={}){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))fail();
 const d=DEFAULT_ALCOHOL_LOGISTICS,s={...d,...raw};
 for(const k of ["barRate","transportRate","mixologistRate","wineWaiterRate"])integer(s[k],1000000);
 for(const k of ["barPerGuests","barMinimum","barMinimumThrough","mixologistMinutes","tablesPerWineWaiter"])integer(s[k],100000,1);
 if(typeof s.sessionNote!=="string"||s.sessionNote.length>500||/[\x00-\x1f]/.test(s.sessionNote))fail();
 return Object.fromEntries(Object.keys(d).map(k=>[k,s[k]]));
}
export function alcoholLogisticsQuote(settings, input, sessions, vatBasisPoints){
 const s=alcoholLogisticsSettings(settings);
 if(!input||typeof input!=="object"||Array.isArray(input)||typeof input.transport!=="boolean"||!Array.isArray(input.sessions))fail();
 integer(vatBasisPoints,10000);
 if(input.sessions.length!==sessions.length||new Set(input.sessions.map(x=>x.name)).size!==sessions.length)fail();
 const lines=[],rows=[];
 const line=(label,quantity,rate,scope)=>{if(!quantity)return;
  const grossPence=quantity*rate,vatPence=Math.round(grossPence*vatBasisPoints/(10000+vatBasisPoints));
  lines.push({label,scope,quantity,ratePence:rate,netPence:grossPence-vatPence,vatPence,grossPence});
 };
 for(const session of sessions){
  const x=input.sessions.find(r=>r.name===session.name);if(!x)fail();
  const pax=integer(session.pax,100000),tables=integer(x.tables,10000),cocktails=integer(x.cocktails,100),
   minutes=integer(x.minutes,1440),wineWaiters=integer(x.wineWaiters,1000);
  const suggestedBar=pax?Math.max(s.barMinimum,pax<=s.barMinimumThrough?s.barMinimum:Math.ceil(pax/s.barPerGuests)):0;
  const suggestedMix=cocktails&&minutes>=s.mixologistMinutes?cocktails:0;
  const bar=x.barStaff==null?suggestedBar:integer(x.barStaff,1000);
  const mix=x.mixologists==null?suggestedMix:integer(x.mixologists,1000);
  if(mix&&(minutes<s.mixologistMinutes||!cocktails))fail();
  const suggestedWine=Math.ceil(tables/s.tablesPerWineWaiter);
  rows.push({name:session.name,pax,tables,cocktails,minutes,wineWaiters,barStaff:x.barStaff??null,mixologists:x.mixologists??null,suggestedBar,suggestedMix,suggestedWine,bar,mix});
  line("Bar staff",bar,s.barRate,session.name);
  line("Mixologist",mix,s.mixologistRate,session.name);
  line("Wine waiter",wineWaiters,s.wineWaiterRate,session.name);
 }
 if(input.transport)line("Transport",1,s.transportRate,"Event");
 const sum=k=>lines.reduce((n,l)=>n+l[k],0);
 return {settings:s,transport:input.transport,sessions:rows,lines,netPence:sum("netPence"),vatPence:sum("vatPence"),grossPence:sum("grossPence")};
}
// Only the editable inputs are reused; suggestions and money are always recalculated.
export function alcoholLogisticsInput(quote){
 return quote?{transport:quote.transport,sessions:quote.sessions.map(({name,tables,cocktails,minutes,wineWaiters,barStaff,mixologists})=>({name,tables,cocktails,minutes,wineWaiters,barStaff,mixologists}))}:null;
}

/** Informational selling rates. Actual charges require a reviewed quotation. */
export function alcoholChargeNotes(pkg){
 if(pkg?.type!=="alcohol")return [];
 if(Array.isArray(pkg.chargeNotes))return pkg.chargeNotes;
 const s=alcoholLogisticsSettings(pkg.serviceSettings||{});
 const gbp=p=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP",maximumFractionDigits:p%100?2:0}).format(p/100);
 const hours=s.mixologistMinutes%60===0?s.mixologistMinutes/60+" hours":s.mixologistMinutes+" minutes";
 return [
  "Bar staff · "+gbp(s.barRate)+" per person per session. Minimum "+s.barMinimum+" up to "+s.barMinimumThrough+" guests, then 1 per "+s.barPerGuests+" guests, rounded up.",
  "Transport · "+gbp(s.transportRate)+" per event, if required.",
  "Mixologist · "+gbp(s.mixologistRate)+" per person per session. Suggested 1 per cocktail variety when served for "+hours+" or more.",
  "Wine waiter · "+gbp(s.wineWaiterRate)+" per person per session, optional. Suggested 1 per "+s.tablesPerWineWaiter+" tables.",
  ...(s.sessionNote?[s.sessionNote]:[]),
  "Rates include markup and VAT. Applicable quantities and charges require confirmation."
 ];
}
