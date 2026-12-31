// Rates are selling prices including VAT, in pence. No markup is added here.
export const DEFAULT_ALCOHOL_LOGISTICS=Object.freeze({
 barRate:22500,barPerGuests:75,barMinimum:2,barMinimumThrough:200,
 transportRate:75000,mixologistRate:40000,mixologistMinutes:180,
 wineWaiterRate:20000,tablesPerWineWaiter:3,sessionNote:"Bar staff rate covers one session of up to 8 hours."
});
export const BAR_LOGISTICS_SLOT="bar-logistics";
export const BAR_SERVICE_MODES=["none","reception","dinner"];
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
// One service settings record in the existing master revision, not a chosen package.
export const eventBarSettings=packages=>alcoholLogisticsSettings({...((packages?.find(p=>p.id==="silver-soft")?.barLogisticsSettings)??packages?.find(p=>p.id==="standard-soft")?.barLogisticsSettings),mixologistMinutes:180});
export function barLogisticsSessions(selection,sessions,policy){
 const chosen=new Set((selection?.soft||[]).filter(x=>x.packageId!=="no-drinks").map(x=>x.session));
 if(selection?.alcohol)for(const name of ["Reception","Dinner"])chosen.add(name);
 if(policy)for(const name of [...(policy.sharedSessions||[]),...(policy.earlyExceptions||[])])chosen.add(name);
 return sessions.filter(s=>s.name!=="Breakfast"&&s.pax>0&&chosen.has(s.name)).map(({name,pax})=>({name,pax}));
}
// Final-carriage time is the existing itinerary/Planning source. Never add
// service hours to the itinerary or Proposal, nor infer a missing clock.
export function dinnerCocktailTiming(calc={}){
 const parse=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v||"")?Number(v.slice(0,2))*60+Number(v.slice(3)):null;
 const dinnerStart=calc.dinnerStart||"",eventFinish=calc.eventFinish||"";
 let start=parse(dinnerStart),finish=parse(eventFinish);
 if(start===null||finish===null||finish===start)return {dinnerStart,eventFinish,minutes:null};
 if(finish<start)finish+=1440;
 if(finish-start<60||finish-start>18*60)return {dinnerStart,eventFinish,minutes:null};
 const end=Math.min(start+180,finish-60);
 return {dinnerStart,eventFinish,minutes:end-start};
}
export function alcoholLogisticsQuote(settings, input, sessions, vatBasisPoints){
 const s=alcoholLogisticsSettings(settings);
 if(!input||typeof input!=="object"||Array.isArray(input)||typeof input.transport!=="boolean"||!Array.isArray(input.sessions))fail();
 integer(vatBasisPoints,10000);
 if(input.sessions.length!==sessions.length||new Set(input.sessions.map(x=>x.name)).size!==sessions.length)fail();
 const eventWide=input.mode==="event-wide";
 if(eventWide&&(!BAR_SERVICE_MODES.includes(input.cocktailMode)||input.transport!==true||sessions.some(x=>x.name==="Breakfast")))fail();
 if(eventWide&&input.cocktailMode==="dinner"&&(!input.timing||!Number.isSafeInteger(input.timing.minutes)||input.timing.minutes<0||input.timing.minutes>180))throw Error("BAR_SERVICE_TIMING_REVIEW_REQUIRED");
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
  const mixMinutes=eventWide?(input.cocktailMode==="dinner"&&session.name==="Dinner"?input.timing.minutes:0):minutes;
  const suggestedMix=cocktails&&mixMinutes>=s.mixologistMinutes?cocktails:0;
  const bar=x.barStaff==null?suggestedBar:integer(x.barStaff,1000);
  const mix=x.mixologists==null?suggestedMix:integer(x.mixologists,1000);
  if(mix&&(mixMinutes<s.mixologistMinutes||!cocktails))fail();
  const suggestedWine=Math.ceil(tables/s.tablesPerWineWaiter);
  rows.push({name:session.name,pax,tables,cocktails,minutes,wineWaiters,barStaff:x.barStaff??null,mixologists:x.mixologists??null,suggestedBar,suggestedMix,suggestedWine,bar,mix});
  if(!eventWide||!["Reception","Dinner"].includes(session.name))line("Bar staff",bar,s.barRate,session.name);
  line("Mixologist",mix,s.mixologistRate,session.name);
  line("Wine waiter",wineWaiters,s.wineWaiterRate,session.name);
 }
 if(eventWide){
  const evening=rows.filter(x=>["Reception","Dinner"].includes(x.name));
  if(evening.length)line("Bar staff",Math.max(...evening.map(x=>x.bar)),s.barRate,evening.length===2?"Reception & Dinner (shared team)":evening[0].name);
 }
 if(input.transport&&(!eventWide||sessions.length))line("Transport",1,s.transportRate,"Event");
 const sum=k=>lines.reduce((n,l)=>n+l[k],0);
 return {settings:s,...(eventWide?{mode:"event-wide",cocktailMode:input.cocktailMode,timing:input.cocktailMode==="dinner"?input.timing:null}:{}),transport:input.transport,sessions:rows,lines,netPence:sum("netPence"),vatPence:sum("vatPence"),grossPence:sum("grossPence")};
}
// Only the editable inputs are reused; suggestions and money are always recalculated.
export function alcoholLogisticsInput(quote){
 return quote?{...(quote.mode==="event-wide"?{mode:quote.mode,cocktailMode:quote.cocktailMode,timing:quote.timing}:{}),transport:quote.transport,sessions:quote.sessions.map(({name,tables,cocktails,minutes,wineWaiters,barStaff,mixologists})=>({name,tables,cocktails,minutes,wineWaiters,barStaff,mixologists}))}:null;
}

/** Informational selling rates. Actual charges require a reviewed quotation. */
export function alcoholChargeNotes(pkg){
 if(!pkg||pkg.id==="no-drinks"||!["alcohol","soft"].includes(pkg.type))return [];
 if(Array.isArray(pkg.chargeNotes))return pkg.chargeNotes;
 const s=alcoholLogisticsSettings(pkg.eventBarSettings||pkg.barLogisticsSettings||pkg.serviceSettings||{});
 const gbp=p=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP",maximumFractionDigits:p%100?2:0}).format(p/100);
 return [
  "Bar staff · "+gbp(s.barRate)+" per person per shift (Reception and Dinner share one team; Breakfast excluded). Minimum "+s.barMinimum+" up to "+s.barMinimumThrough+" guests, then 1 per "+s.barPerGuests+" guests, rounded up.",
  "Transport · "+gbp(s.transportRate)+" once per event when beverages are served outside Breakfast.",
  "Mixologist · "+gbp(s.mixologistRate)+" per person for eligible Dinner cocktail service; one per selected cocktail variety. Reception only: no mixologist.",
  "Wine waiter · "+gbp(s.wineWaiterRate)+" per person per session, optional. Suggested 1 per "+s.tablesPerWineWaiter+" tables.",
  ...(s.sessionNote?[s.sessionNote]:[]),
  "Rates include markup and VAT. Applicable quantities and charges require confirmation."
 ];
}
