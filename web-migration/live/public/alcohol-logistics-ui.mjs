import {alcoholLogisticsSettings,alcoholLogisticsInput} from "./alcohol-staff-logistics.mjs";
const node=(parent,tag,text)=>{const n=parent.ownerDocument.createElement(tag);if(text!==undefined)n.textContent=text;parent.append(n);return n;};
function field(parent,label,value,kind="number",max=100000,min=0){
 const l=node(parent,"label",label),n=node(l,"input");n.type=kind;
 if(kind==="checkbox")n.checked=!!value;else n.value=value??"";
 if(kind==="number"){n.min=String(min);n.max=String(max);n.step="1";}
 return n;
}
export function mountAlcoholLogisticsSettings(parent,p,changed){
 const s=alcoholLogisticsSettings(p.serviceSettings||{}),box=node(parent,"details");
 node(box,"summary","Staffing & logistics · selling prices including VAT");
 const fields=node(box,"div");fields.className="ops-work-fields";
 const definitions=[["barRate","Bar staff £ / session",true],["barPerGuests","Guests per bar staff"],["barMinimum","Minimum bar staff"],["barMinimumThrough","Minimum applies up to PAX"],["transportRate","Transport £ / event",true],["mixologistRate","Mixologist £ / session",true],["mixologistMinutes","Minimum cocktail service minutes"],["wineWaiterRate","Wine waiter £ / session",true],["tablesPerWineWaiter","Tables per suggested wine waiter"]];
 for(const [key,label,money] of definitions){
  const n=field(fields,label,money?s[key]/100:s[key],"number",money?10000:100000,money?0:1);
  if(money)n.step="0.01";
  n.onchange=()=>{if(!n.reportValidity())return;p.serviceSettings??=alcoholLogisticsSettings({});p.serviceSettings[key]=money?Math.round(Number(n.value)*100):Number(n.value);changed();};
 }
 const l=node(fields,"label","Charge note"),note=node(l,"input");note.value=s.sessionNote;note.maxLength=500;
 note.onchange=()=>{p.serviceSettings??=alcoholLogisticsSettings({});p.serviceSettings.sessionNote=note.value;changed();};
 node(box,"p","The 8-hour limit is a note only. Rates already include markup and tax.");
}
export function mountAlcoholLogisticsControls(parent,item){
 const box=node(parent,"details");box.className="dp-workflow-card";box.open=true;
 node(box,"summary","Alcohol staffing & logistics · "+item.name);
 const saved=item.savedTerms?.services,initial=alcoholLogisticsInput(saved);
 const enabled=field(box,"Include additional staffing and logistics",!!saved||!item.savedTerms,"checkbox");
 node(box,"p","Selling rates include markup and VAT. Transport is charged once per event. Cocktail varieties are taken from your selected cocktails. Confirm service duration and table counts.");
 const body=node(box,"div"),transport=field(body,"Transport · one per event",initial?.transport??true,"checkbox"),rows=[];
 const settings=alcoholLogisticsSettings(item.serviceSettings||{});
 for(const session of item.sessions){
  const old=initial?.sessions.find(s=>s.name===session.name),group=node(body,"fieldset");node(group,"legend",session.name+" · "+session.pax+" PAX");
  const count=item.cocktailCounts?.[session.name];
  if(!Number.isSafeInteger(count)||count<0)throw Error("Refresh the quotation to calculate selected cocktail varieties.");
  const cocktails=field(group,"Cocktail varieties",count,"number",100);cocktails.readOnly=true;
  if(old&&old.cocktails!==count)node(group,"small","Selected cocktail count changed from "+old.cocktails+" to "+count+". Review any saved mixologist override before saving.");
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
