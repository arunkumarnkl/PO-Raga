import {agencyAtDate,staffTravel,floorTravel,floorCoverage,buildEventFloorPlan} from "./multi-session-floor-batches.mjs";
export function combinedFloorUI({E,M,html,byId,roleAgency,getState,showCalculation}){
const minute=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t||"")?Number(t.slice(0,2))*60+Number(t.slice(3)):null;
const floorSessions=[["B","Breakfast"],["L","Lunch"],["HT","Hi Tea"],["D","Dinner"]];
function floorSummary(e,result,editable=false){
 const state=getState();
 const same=(a,b)=>M.norm(a).replace("high tea","hi tea")===M.norm(b);
 const matrix=M.cleanStaffMatrix(state.staffMatrix);
 const countInput=(field,name,value,label)=>'<input type="number" min="0" max="100000" step="1" inputmode="numeric" class="plan-pax-input" aria-label="'+html(label)+'" data-plan-count="'+field+'" data-event="'+html(e.id)+'" data-session="'+html(name)+'" data-original="'+html(value??"")+'" value="'+html(value??"")+'" placeholder="–">';
 return floorSessions.map(([code,name])=>{
  const sessions=(e.sessions||[]).filter(r=>same(r.name,name));
  const pax=sessions.reduce((a,r)=>a+Number(r.pax||0),0);
  let need=result.rows.filter(r=>same(r.session,name)).reduce((a,r)=>a+(Number(r.staff)||0),0);
  if(!need&&code==="HT"&&pax&&matrix.batchSettings?.teaGuests)need=Math.max(matrix.minimumFloorStaff,Math.ceil(pax/matrix.batchSettings.teaGuests));
  const input=editable&&sessions.length<=1?countInput("sessionPax",sessions[0]?.name||name,sessions[0]?.pax, name+" total guests"):(pax||"–");
  const child=editable&&sessions.length===1?'<details class="plan-pax-breakdown"><summary aria-label="Optional '+html(name)+' child count">+</summary><label>Children '+countInput("sessionChildren",sessions[0].name,sessions[0].children,"Optional "+name+" children")+'</label></details>':"";
  return '<div class="rp-meal" title="'+name+'"><span class="rp-meal-label">'+code+'</span><span class="rp-pax">'+input+child+'</span><span class="rp-staff">'+(showCalculation()&&pax?need||"?":"–")+'</span></div>';
 }).join("");
}
function shiftClock(t){
 const m=t%1440,h=Math.floor(m/60);
 return (h%12||12)+"."+String(m%60).padStart(2,"0")+(h>=12?"pm":"am")+(t>=1440?" +1d":"");
}
function numericShifts(e){
 return (e.waiterShifts||[]).filter(r=>r.count>0).map(r=>{
  const start=minute(r.start),pause=minute(r.breakStart),s=M.actualShift(r);
  return {...r,start,end:start+s.clockMinutes,breakMinutes:s.breakMinutes,breakStart:pause==null?null:pause+(pause<start?1440:0)};
 });
}
function floorList(e){
 const state=getState();
 const saved=numericShifts(e),groups=new Map();
 let draft;
 if(!saved.length&&showCalculation())try{draft=buildEventFloorPlan(state,e,M)}catch{}
 for(const r of saved.length?saved:draft?.complete?draft.shifts:[]){
  const key=JSON.stringify([r.start,r.end,r.agencyId||""]);
  if(!groups.has(key))groups.set(key,{...r,count:0});
  groups.get(key).count+=r.count;
 }
 const lines=[...groups.values()].sort((a,b)=>a.start-b.start).map(r=>r.count+" × "+shiftClock(r.start)+"–"+shiftClock(r.end));
 const source=saved.length?"Saved":"Suggested";
 return '<button type="button" data-op="staffing" data-id="'+html(e.id)+'" class="rp-shifts '+(saved.length?"rp-saved":"rp-suggested")+'" title="'+source+' · Review floor staffing">'+(lines.map(s=>'<span>'+html(s)+'</span>').join("")||"Review shifts")+'</button>';
}
function journeyReview(e,result){
 const saved=numericShifts(e),fallback=roleAgency(e.staffing||{},"Floor waiter")||e.staffing?.teamId;
 const money=n=>"£"+(n/100).toFixed(2);
 const site=E.venueFor(state,e);
 const render=(title,rows)=>{
  if(site?.transportArea!=="outside")return "";
  if(!rows.length)return "";
  const m=floorTravel(rows,state.teams,fallback);
  let pay=0;
  for(const load of m.loads.filter(l=>l.direction==="start")){
   const amount=staffTravel(site,agencyAtDate(byId(state.teams,load.agencyId),e.date),load.people);
   if(amount==null){pay=null;break}
   pay+=amount;
  }
  return '<details><summary>'+title+" · "+m.runs+" one-way runs · "+m.roundTrips+" round trips · "+(m.pence==null?"Fare unavailable":money(m.pence)+" estimated")+(pay==null?" · One-way pay pending · check agency policy, rate and venue journey":" · One-way pay "+money(pay))+(pay!=null&&m.pence!=null?" · Transport total "+money(pay+m.pence):"")+'</summary><small>Round trips use the larger vehicle count of arrivals or returns per agency. Enter agreed costs separately.</small>'+m.loads.map(r=>'<div>'+html(byId(state.teams,r.agencyId)?.name||"Agency required")+" · "+(r.direction==="start"?"Arrive ":"Leave ")+shiftClock(r.time)+" · "+r.people+" staff · "+r.vehicles+" vehicles × "+r.seats+" seats"+(Number.isInteger(r.rate)?" · "+money(r.rate)+" / round trip":"")+'</div>').join("")+'</details>';
 };
 const agreed=(e.staffing?.journeys||[]).filter(r=>r.id.startsWith("agency:"));
 let out=render("Saved floor shifts",saved)+(result.complete?render("Proposed floor shifts",result.shifts):"");
 if(site?.transportArea!=="outside")out+=site?.transportArea==="local"?"<p>Greater London · no staff transport or travel pay.</p>":"<p>Confirm the transport area in Venue details. Travel costs pending.</p>";
 if(site?.transportArea==="outside"&&agreed.length)out+='<p>Recorded agency journey charges · '+money(agreed.reduce((a,r)=>a+(r.agreed??0),0))+(agreed.some(r=>r.agreed==null)?" · Incomplete":"")+' (separate from projections)</p>';
 if(saved.length){
  const {gaps,warnings}=floorCoverage(result.tasks||[],saved);
  if(!result.tasks?.length)warnings.push("Timeline or batch settings incomplete. Coverage unverified.");
  if(gaps.length)warnings.push("Short by "+gaps[0].missing+" at "+shiftClock(gaps[0].time)+" including breaks. Review floor timings.");
  if(warnings.length)out+='<p class="notice">'+html(warnings.join(" "))+'</p>';
 }
 return out;
}
return {floorSummary,floorList,journeyReview};
}
