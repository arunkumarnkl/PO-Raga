import {alcoholLogisticsSettings,alcoholLogisticsInput,alcoholLogisticsQuote} from "./alcohol-staff-logistics.mjs";
const node=(parent,tag,text)=>{const n=parent.ownerDocument.createElement(tag);if(text!==undefined)n.textContent=text;parent.append(n);return n;};
function field(parent,label,value,kind="number",max=100000,min=0){
 const l=node(parent,"label",label),n=node(l,"input");n.type=kind;
 if(kind==="checkbox")n.checked=!!value;else n.value=value??"";
 if(kind==="number"){n.min=String(min);n.max=String(max);n.step="1";}
 return n;
}
export function mountAlcoholLogisticsSettings(parent,p,changed,settingKey="serviceSettings"){
 const s=alcoholLogisticsSettings(p[settingKey]||{}),box=node(parent,"details");
 node(box,"summary","Staffing & logistics · selling prices including VAT");
 const fields=node(box,"div");fields.className="ops-work-fields";
 const definitions=[["barRate","Bar staff £ / session",true],["barPerGuests","Guests per bar staff"],["barMinimum","Minimum bar staff"],["barMinimumThrough","Minimum applies up to PAX"],["transportRate","Transport £ / event",true],["mixologistRate","Mixologist £ / session",true],["mixologistMinutes","Minimum cocktail service minutes"],["wineWaiterRate","Wine waiter £ / session",true],["tablesPerWineWaiter","Tables per suggested wine waiter"]];
 for(const [key,label,money] of definitions.filter(([key])=>settingKey!=="barLogisticsSettings"||key!=="mixologistMinutes")){
  const n=field(fields,label,money?s[key]/100:s[key],"number",money?10000:100000,money?0:1);
  if(money)n.step="0.01";
  n.onchange=()=>{if(!n.reportValidity())return;p[settingKey]??=alcoholLogisticsSettings({});p[settingKey][key]=money?Math.round(Number(n.value)*100):Number(n.value);changed();};
 }
 const l=node(fields,"label","Charge note"),note=node(l,"input");note.value=s.sessionNote;note.maxLength=500;
 note.onchange=()=>{p[settingKey]??=alcoholLogisticsSettings({});p[settingKey].sessionNote=note.value;changed();};
 node(box,"p","The 8-hour limit is a note only. Rates already include markup and tax.");
}
export function mountEventBarLogisticsControls(parent,item,onMode=()=>{}){
 const box=node(parent,"section");box.className="dp-workflow-card";
 node(box,"h4","Bar staffing & logistics");
 node(box,"p","One charge per event. Breakfast excluded; Reception and Dinner share one bar team. Selling prices include VAT.");
 const s=alcoholLogisticsSettings(item.serviceSettings),saved=alcoholLogisticsInput(item.savedTerms?.services);
 const totalChoices=Math.max(0,...Object.values(item.cocktailCounts||{}));
 const label=node(box,"label","Cocktail service"),mode=node(label,"select");
 mode.setAttribute("aria-label","Cocktail service");
 const names=item.sessions.map(s=>s.name);
 for(const [value,text] of [["","Choose service"],["none","No cocktails"],["reception","Reception only"],["dinner","Dinner service (3 hours)"]]){
  const option=node(mode,"option",text);option.value=value;
  option.disabled=value==="reception"&&!names.includes("Reception")||value==="dinner"&&!names.includes("Dinner");
 }
 mode.value=saved?.cocktailMode??item.defaultCocktailMode??(totalChoices?"":"none");
 const timing=node(box,"p"),count=node(box,"p"),rows=[];
 const shared=item.sessions.filter(s=>["Reception","Dinner"].includes(s.name));
 const groups=item.sessions.filter(s=>!["Reception","Dinner"].includes(s.name)).map(s=>({label:s.name,sessions:[s]}));
 if(shared.length)groups.push({label:shared.length===2?"Reception & Dinner · shared evening team":shared[0].name,sessions:shared});
 const fields=node(box,"div");fields.className="ops-work-fields";
 for(const group of groups){
  const fs=node(fields,"fieldset"),pax=Math.max(...group.sessions.map(s=>s.pax));
  node(fs,"legend",group.label+" · "+pax+" PAX");
  const olds=group.sessions.map(s=>saved?.sessions.find(x=>x.name===s.name)).filter(Boolean);
  const override=olds.some(x=>x.barStaff!=null)?Math.max(...olds.map(x=>x.barStaff??0)):"";
  const bar=field(fs,"Bar staff override (blank = suggested)",override,"number",1000);
  const suggested=Math.max(s.barMinimum,pax<=s.barMinimumThrough?s.barMinimum:Math.ceil(pax/s.barPerGuests));
  node(fs,"small","Suggested "+suggested+" bar staff; one shift up to 8 hours.");
  for(const session of group.sessions){
   const old=saved?.sessions.find(x=>x.name===session.name);
   const ws=node(fs,"div");if(group.sessions.length>1)node(ws,"strong",session.name);
   const tables=field(ws,"Tables",old?.tables??0,"number",10000),wine=field(ws,"Wine waiters (optional)",old?.wineWaiters??0,"number",1000);
   const suggest=node(ws,"button","Use suggested wine waiters");suggest.type="button";
   const hint=node(ws,"small");
   const updateWine=()=>{hint.textContent="Suggested "+Math.ceil(Number(tables.value)/s.tablesPerWineWaiter)+" wine waiters";};
   tables.addEventListener("input",updateWine);updateWine();
   suggest.onclick=()=>{wine.value=String(Math.ceil(Number(tables.value)/s.tablesPerWineWaiter));wine.dispatchEvent(new Event("input",{bubbles:true}));};
   rows.push({name:session.name,bar,tables,wine});
  }
 }
 const summary=node(box,"p");summary.setAttribute("role","status");
 const number=n=>{if(!n.reportValidity())throw Error("Review staffing quantities.");return Number(n.value||0);};
 function read(){
  if(!["none","reception","dinner"].includes(mode.value))throw Error("Choose cocktail service in Bar staffing & logistics.");
  if(mode.value==="none"&&totalChoices)throw Error("Cocktails are selected. Choose Reception only or Dinner service, or remove the selections.");
  if(mode.value==="dinner"&&item.timing?.minutes==null)throw Error("Review required: Dinner start or event finish is missing.");
  return {mode:"event-wide",cocktailMode:mode.value,transport:true,timing:mode.value==="dinner"?item.timing:null,sessions:rows.map(r=>({name:r.name,cocktails:(mode.value==="dinner"&&r.name==="Dinner"||mode.value==="reception"&&r.name==="Reception")?item.cocktailCounts?.[r.name]||0:0,minutes:mode.value==="dinner"&&r.name==="Dinner"?item.timing.minutes:0,tables:number(r.tables),wineWaiters:number(r.wine),barStaff:r.bar.value===""?null:number(r.bar),mixologists:null}))};
 }
 function update(){
  onMode(mode.value);
  count.textContent="Selected cocktail varieties: "+totalChoices+" (actual selection)";
  timing.textContent=mode.value==="reception"?"Reception only · no mixologist":mode.value==="none"?"No cocktail service":mode.value==="dinner"?(item.timing?.minutes==null?"Review required · Dinner start/event finish missing":"Dinner service · "+Math.floor(item.timing.minutes/60)+"h "+item.timing.minutes%60+"m · "+(item.timing.minutes>=s.mixologistMinutes?"Mixologist required":"No mixologist charge")):"Choose cocktail service";
  try{const q=alcoholLogisticsQuote(s,read(),item.sessions,2000);summary.textContent="Additional charges incl. VAT: "+new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(q.grossPence/100);}catch{summary.textContent="Review required before saving charges.";}
 }
 box.addEventListener("input",update);box.addEventListener("change",update);update();
 return {read};
}
export function mountAlcoholLogisticsControls(parent,item,cocktailCount=0,onMode=()=>{}){
 if(item.eventBar)return mountEventBarLogisticsControls(parent,item,onMode);
 const box=node(parent,"details");box.className="dp-workflow-card";box.open=true;
 node(box,"summary","Alcohol staffing & logistics · "+item.name);
 const saved=item.savedTerms?.services,initial=alcoholLogisticsInput(saved);
 const enabled=field(box,"Include additional staffing and logistics",!!saved||!item.savedTerms,"checkbox");
 node(box,"p","Selling rates include markup and VAT. Transport is charged once per event. Confirm cocktail service duration and table counts.");
 const body=node(box,"div"),transport=field(body,"Transport · one per event",initial?.transport??true,"checkbox"),rows=[];
 const settings=alcoholLogisticsSettings(item.serviceSettings||{});
 for(const session of item.sessions){
  const old=initial?.sessions.find(s=>s.name===session.name),group=node(body,"fieldset");node(group,"legend",session.name+" · "+session.pax+" PAX");
  const cocktails=field(group,"Cocktail varieties",item.cocktailCounts?.[session.name]??old?.cocktails??cocktailCount,"number",100);
  const minutes=field(group,"Cocktail service minutes",old?.minutes??"","number",1440);
  const tables=field(group,"Tables",old?.tables??0,"number",10000);
  const bar=field(group,"Bar staff override (blank = suggested)",old?.barStaff??"","number",1000);
  const mix=field(group,"Mixologist override (blank = suggested)",old?.mixologists??"","number",1000);
  const wine=field(group,"Wine waiters (optional, enter manually)",old?.wineWaiters??0,"number",1000);
  const hint=node(group,"small");const suggest=node(group,"button","Use suggested wine waiters");suggest.type="button";
  const update=()=>{const b=session.pax?Math.max(settings.barMinimum,session.pax<=settings.barMinimumThrough?settings.barMinimum:Math.ceil(session.pax/settings.barPerGuests)):0;
   const m=Number(minutes.value)>=settings.mixologistMinutes?Number(cocktails.value):0,w=Math.ceil(Number(tables.value)/settings.tablesPerWineWaiter);
   hint.textContent="Suggested · "+b+" bar staff · "+m+" mixologists · "+w+" wine waiters";
   suggest.onclick=()=>{wine.value=String(w);wine.dispatchEvent(new Event("input",{bubbles:true}));};};
  group.addEventListener("input",update);update();rows.push({name:session.name,cocktails,minutes,tables,bar,mix,wine});
 }
 const toggle=()=>{body.hidden=!enabled.checked;};enabled.onchange=toggle;toggle();
 return {read(){if(!enabled.checked)return null;
  const number=n=>{if(!n.reportValidity())throw Error("Check staffing and logistics quantities.");return Number(n.value||0);};
  return {transport:transport.checked,sessions:rows.map(r=>{
   const cocktails=number(r.cocktails),minutes=number(r.minutes);
   if(cocktails&&!r.minutes.value)throw Error("Enter cocktail service minutes for "+r.name+".");
   return {name:r.name,cocktails,minutes,tables:number(r.tables),wineWaiters:number(r.wine),barStaff:r.bar.value===""?null:number(r.bar),mixologists:r.mix.value===""?null:number(r.mix)};
  })};}};
}
