// Money uses integer pence. Mileage uses tenths of a mile per vehicle.
const valid=(v,max,min=0)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
function requireValue(ok){if(!ok)throw Error("Review travel rates, distances and vehicle counts.");}
function policy(p){
 requireValue(p&&valid(p.rate,10000)&&valid(p.free,10000)&&valid(p.minimum,1000000));
 return {rate:p.rate,free:p.free,minimum:p.minimum};
}
export function travelRates(raw,teams,staff,previous={}){
 const ids=new Set([...teams.map(t=>"agency:"+t.id),...staff.map(t=>"staff:"+t.id),...teams.flatMap(t=>(t.managerProfiles||[]).map(m=>"manager:"+t.id+":"+m.id))]);
 requireValue(raw&&typeof raw==="object"&&!Array.isArray(raw)&&Object.keys(raw).length<=1800);
 return Object.fromEntries(Object.entries(raw).map(([id,p])=>{
  requireValue(ids.has(id)||Object.hasOwn(previous,id));
  return [id,policy(p)];
 }));
}
export function travelRows(rows,rates,old=[]){
 requireValue(Array.isArray(rows)&&rows.length<=100);
 const seen=new Set();
 return rows.map(r=>{
  requireValue(r&&typeof r.id==="string"&&typeof r.trip==="string"&&r.trip.trim()&&r.trip.length<=64&&["one","return"].includes(r.mode));
  requireValue(Object.hasOwn(rates,r.id)||old.some(o=>o.id===r.id));
  const same=p=>p&&p.rate===r.rate&&p.free===r.free&&p.minimum===r.minimum;
  requireValue(same(rates[r.id])||old.some(o=>o.id===r.id&&same(o)));
  const key=JSON.stringify([r.id,r.trip.trim().toLowerCase()]);
  requireValue(!seen.has(key));seen.add(key);
  requireValue(valid(r.miles,20000,1)&&valid(r.vehicles,100,1)&&valid(r.trips,100,1)&&(r.agreed===null||valid(r.agreed,100000000)));
  return {id:r.id,trip:r.trip.trim(),mode:r.mode,miles:r.miles,vehicles:r.vehicles,trips:r.trips,agreed:r.agreed,...policy(r)};
 });
}
export function estimate(r){
 const distance=r.miles*(r.mode==="return"?2:1);
 const paid=Math.max(0,distance-r.free);
 return (paid?Math.max(r.minimum,Math.round(paid*r.rate/10)):0)*r.vehicles*r.trips;
}
export function mountTravel(host,state,event){
 const money=p=>"£"+(p/100).toFixed(2);
 const rates=structuredClone(state.travelRates||{}),saved=event.staffing?.journeys||[];
 const people=new Map();
 for(const [kind,list] of [["agency",state.teams],["staff",state.staffRecords]]){
  for(const p of list||[]){
   const id=kind+":"+p.id;
   if(p.active!==false&&!p.archived||saved.some(r=>r.id===id))people.set(id,{label:(kind==="staff"?"Staff · ":"Agency · ")+p.name,allowance:p.drivingAllowancePence});
  }
 }
 for(const m of state.managers||[]){
  const id="manager:"+m.agencyId+":"+m.id;
  if(Object.hasOwn(rates,id)||saved.some(r=>r.id===id))people.set(id,{label:"Manager · "+m.name});
 }
 host.innerHTML='<details><summary style="font-weight:bold">Vehicle travel · <span data-total></span></summary><p>Enter one-way miles. Count shared vehicles once across shifts. Free miles and minimum apply per vehicle per trip. Agreed charges are for planning only. Check existing agency travel and driver allowances before payment.</p><div style="overflow:auto"><table style="width:100%;border:2px solid #a48235"><thead><tr></tr></thead><tbody></tbody></table></div><button type="button">+ Journey</button><p role="status"></p></details>';
 const make=(where,tag,label)=>{const n=document.createElement(tag);where.append(n);if(label)n.textContent=label;return n;};
 for(const h of ["Agency / staff","Journey","Route","Miles →","Vehicles","Trips","£ / mile","Free mi","Min £","Suggested","Agreed £",""])make(host.querySelector("tr"),"th",h);
 const body=host.querySelector("tbody"),total=host.querySelector("[data-total]"),status=host.querySelector("p[role]"),items=[];
 const update=()=>{
  let suggested=0,agreed=0,pending=0,unknown=false,planned=0;
  for(const x of items){
   const r=x.read(),ok=r.id&&r.rate!=null&&r.free!=null&&r.minimum!=null&&r.miles>0&&r.vehicles>0&&r.trips>0;
   const cost=ok?estimate(r):null;
   x.use.disabled=!ok;x.use.textContent=ok?money(cost):"⚠";
   x.use.title=ok?"Use suggested travel cost":"Select a rated profile and enter mileage and vehicles";
   x.agreed.style.background=r.agreed!==null&&ok&&r.agreed>cost?"#ffd79b":"";
   const allowance=people.get(r.id)?.allowance;
   x.note.textContent=allowance?"⚠ Driver allowance "+money(allowance):"";
   planned+=r.agreed??cost??0;unknown||=!ok;suggested+=cost||0;agreed+=r.agreed||0;if(r.agreed===null)pending++;
  }
  total.textContent="Suggested "+(unknown?"⚠":money(suggested))+" · Agreed "+money(agreed)+(pending?" · "+pending+" pending":"")+(pending&&!unknown?" · Budget "+money(planned):"");
  status.textContent="Manage rates in Master Settings or Finance. Select a suggested amount to agree it.";
 };
 function add(r={}){
  const tr=make(body,"tr"),cell=()=>make(tr,"td");
  const control=(name,tag="input")=>{const n=make(cell(),tag);n.setAttribute("aria-label",name);n.style.width=tag==="select"?"100%":"6em";return n;};
  const choice=(label,opts,v)=>{const n=control(label,"select");for(const [id,name] of opts)n.add(new Option(name,id));n.value=v;n.required=true;return n;};
  const num=(label,v,scale,max,min=0)=>{const n=control(label);n.type="number";n.min=min;n.max=max;n.step=1/scale;n.required=true;n.value=v==null?"":v/scale;return n;};
  if(r.id&&!people.has(r.id))people.set(r.id,{label:"Archived profile"});
  const owner=choice("Travel profile",[["","Select profile"],...[...people].map(([id,p])=>[id,p.label])],r.id||"");
  const note=make(owner.parentNode,"small");
  const trip=control("Journey name");trip.value=r.trip||"Whole day";trip.maxLength=64;trip.required=true;trip.style.width="9em";
  const mode=choice("Journey direction",[["return","Return"],["one","One way"]],r.mode||"return");
  const miles=num("One-way miles",r.miles,10,2000,0.1),vehicles=num("Vehicles",r.vehicles??1,1,100,1),trips=num("Trips",r.trips??1,1,100,1);
  const rate=num("Mileage rate",r.rate,100,100),free=num("Free miles",r.free??0,10,1000),min=num("Minimum travel",r.minimum??0,100,10000);
  for(const n of [rate,free,min]){n.readOnly=true;n.style.border="none";n.style.width="4em";n.tabIndex=-1;}
  const btn=(parent,label,fn)=>{const b=make(parent,"button",label);b.type="button";b.onclick=fn;return b;};
  const use=btn(cell(),"—",()=>{agreed.value=(estimate(read())/100).toFixed(2);update();});
  const agreed=num("Agreed travel",r.agreed,100,1000000);agreed.required=false;
  const value=(n,k)=>n.value===""?null:Math.round(Number(n.value)*k);
  const read=()=>({id:owner.value,trip:trip.value,mode:mode.value,miles:value(miles,10),vehicles:value(vehicles,1),trips:value(trips,1),rate:value(rate,100),free:value(free,10),minimum:value(min,100),agreed:value(agreed,100)});
  const entry={read,use,agreed,note};items.push(entry);
  const actions=cell();
  btn(actions,"Remove",()=>{items.splice(items.indexOf(entry),1);tr.remove();update();});
  owner.onchange=()=>{const p=rates[owner.value];rate.value=p?p.rate/100:"";free.value=p?p.free/10:0;min.value=p?p.minimum/100:0;agreed.value="";update();};
  tr.oninput=update;update();
 }
 host.querySelector("button").onclick=()=>add();
 saved.forEach(add);update();
 return ()=>{
  const rows=items.map(x=>x.read());
  for(const r of rows)if(!Object.hasOwn(rates,r.id)&&!saved.some(o=>o.id===r.id)){
   throw Error("Set this profile’s mileage rate in Master Settings or Finance first.");
  }
  return {rows:travelRows(rows,rates,saved)};
 };
}
