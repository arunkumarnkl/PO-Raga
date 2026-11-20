import {items,rules} from "./cclg-rules.mjs";
export {items,rules};
const cleanText=(v,max=120)=>{
 if(v==null)return "";
 if(typeof v!=="string"||v.length>max||/[\x00-\x1F]/.test(v))throw Error("Invalid CCLG text.");
 return v.trim();
};
const number=v=>{
 if(!Number.isSafeInteger(v)||v<0||v>1000000)throw Error("Enter a whole CCLG quantity between 0 and 1,000,000.");
 return v;
};
function entries(value,limit){
 const list=Object.entries(value??{});
 if(list.length>limit||list.some(([k])=>["__proto__","constructor","prototype"].includes(k)))throw Error("Invalid CCLG entries.");
 return list;
}
export function cleanOrder(raw,kind="CCLG"){
 if(!raw)return null;
 const sessions=Object.fromEntries(entries(raw.sessions,20).map(([k,s])=>{
  const out={style:cleanText(s.style),hall:cleanText(s.hall,65)};
  if(!Object.hasOwn(rules,out.style))throw Error("Choose a service style.");
  for(const p of ["tables","katori","white","colour"])if(s[p]!=null)out[p]=number(s[p]);
  for(const p of ["coffee","dessert","lassi","thali","buffetDessert"])out[p]=s[p]===true;
  out.qty=Object.fromEntries(entries(s.qty,100).map(([id,v])=>{
   if(!Object.hasOwn(items,id))throw Error("Unknown CCLG item.");
   return [id,number(v)];
  }));
  return [cleanText(k,48),out];
 }));
 const lines=Object.fromEntries(entries(raw.lines,100).map(([id,l])=>{
  if(!Object.hasOwn(items,id))throw Error("Unknown CCLG item.");
  return [id,{source:cleanText(l.source,160),variety:cleanText(l.variety),sku:cleanText(l.sku,64),reuse:l.reuse===true,...(typeof l.autoRoute==="boolean"?{autoRoute:l.autoRoute}:{})}];
 }));
 if(kind==="Linen"&&[...Object.keys(lines),...Object.values(sessions).flatMap(s=>Object.keys(s.qty)),...(raw.deliveries||[]).map(d=>d.id)].some(id=>items[id]?.[0]!=="Linen"))throw Error("Linen orders can only contain linen items.");
 const deliveries=(raw.deliveries??[]).map(d=>({id:cleanText(d.id,20),hall:cleanText(d.hall,120),name:cleanText(d.name,200),variety:cleanText(d.variety),source:cleanText(d.source,160),qty:number(d.qty),pack:number(d.pack),order:number(d.order)}));
 if(deliveries.length>2000)throw Error("Too many CCLG deliveries.");
 const linkedGlassSkus=Array.isArray(raw.linkedGlassSkus)?[...new Set(raw.linkedGlassSkus.filter(x=>typeof x==="string"&&/^\d{1,24}$/.test(x)))].slice(0,100):[];
 return {sessions,lines,deliveries,reuseService:raw.reuseService!==false,...(raw.finalised===true?{finalised:true,linkedGlassSkus}:{})};
}
export const unitRoute="Warehouse / Unit",venueRoute="Venue provided";
const coreFacilities=["Cutlery","Crockery","Linen","Glassware"];
export const cclgFacilities=["CCLG",...coreFacilities,"Jugs","Hot water","Tables","Chairs"];
export function venueFacility(venue,name){
 const facility=venue?.facilities?.[name];
 if(facility?.status&&facility.status!=="Unknown")return facility;
 const hire=venue?.hire||venue?.hireType;
 const group=coreFacilities.includes(name)&&venue?.facilities?.CCLG?.status;
 const status=hire==="Dry Hire"?"Not provided":name==="Linen"&&hire==="Only Linen"?"Provided":
  ["Provided","Not provided","Limited"].includes(group)?group:"Unknown";
 return {...facility,status};
}
export function suggestedRoute(id,event,venue,line={}){
 const [category]=items[id],glass=category==="Glass Ware";
 const facility=({SG10:"Jugs",FR12:"Tables",FR13:"Tables",FR14:"Chairs"})[id]||
  ({Linen:"Linen",Cutlery:"Cutlery",Crockery:"Crockery","Glass Ware":"Glassware"})[category];
 const hire=venue?.hire||venue?.hireType;
 // Specialist drinks glassware still needs a Warehouse route for venue-supplied events.
 const specialistGlass=glass&&(/^G10[4-9]$|^G11[0-2]$/.test(id)||Boolean(line.sku&&event.cclgInputs?.glassDemand?.some(d=>d.id===line.sku)));
 if(specialistGlass&&["Full Hire","Limited Availability"].includes(hire))return unitRoute;
 if(facility&&venueFacility(venue,facility).status==="Provided")return venueRoute;
 if(["Warehouse","Service Gears","Coffee/Tea"].includes(category))return unitRoute;
 return (category==="Linen"?event.bookings?.Linen?.supplier:event.bookings?.CCG?.supplier)||"";
}
export function reuseWithinHall(id,line,order){
 return order.reuseService!==false&&line.reuse===true&&(items[id][3]||items[id][0]==="Glass Ware");
}
export function formula(expr,g,t){
 const f=(expr||"").replace(/GET INPUT|[()\s]/g,"");
 if(!f||f==="C")return 0;
 if(/^\d+$/.test(f))return Number(f);
 if(f.startsWith("UPTO"))return g<=250?2:3;
 const m=/^(GST|TBL)(?:([+\-/*X])(\d+)(%)?)?$/.exec(f);
 if(!m)return 0;
 const base=m[1]==="GST"?g:t,n=Number(m[3]);
 if(!m[2])return base;
 if(m[4])return Math.ceil(base*(m[2]==="/"?n:m[2]==="+"?100+n:100-n)/100);
 return Math.ceil(m[2]==="/"?base/n:m[2]==="+"?base+n:base*n);
}
export function suggestion(id,session,s){
 const g=session.pax,t=s.tables||0,style=s.style,name=session.name.toLowerCase();
 if(!g)return 0;
 const meal=Object.keys(rules.Buffet).find(k=>k.toLowerCase()===name)||(/reception|drinks/.test(name)?"Drinks":"");
 if(id==="SG16"&&(meal==="Dinner"||style==="Gurudwara"))return g<=250?2:3;
 if(style==="Buffet"&&s.thali&&["Lunch","Dinner"].includes(meal)){
  if(id==="THALI")return Math.ceil(g*105/100);
  if(id==="KATORI")return g*(s.katori||0);
  if(items[id][0]==="Crockery")return id==="C103"?Math.max(30,Math.ceil(g/5)):0;
 }
 if(style==="Bowl food"){
  if(id==="WHITE")return s.white||0;
  if(id==="COLOUR")return s.colour||0;
  if(id==="BOWLTS")return (s.white||0)+(s.colour||0);
 }
 if(items[id][0]==="Coffee/Tea"){
  if(!s.coffee)return 0;
  const ref=rules[style][meal]?.[id]||Object.values(rules[style]).map(c=>c[id]).find(Boolean);
  return formula(ref,g,t);
 }
 if(id==="G104"&&!s.lassi)return 0;
 if(style==="Table service"&&meal!=="Drinks"&&s.buffetDessert){
  if(id==="C112s")return Math.ceil(g*70/100);
  if(id==="C116s")return Math.ceil(g*110/100);
 }
 const cols=style==="Table service"&&meal!=="Drinks"?["Starter","Main","Dessert"]:[meal];
 const values=cols.map(k=>rules[style][k]?.[id]).filter(Boolean);
 const qty=values.reduce((a,v)=>a+((v.includes("GET INPUT")&&["C104","C116s","C112s"].includes(id)&&!s.dessert)?0:formula(v,g,t)),0);
 return id==="C103"&&qty?Math.max(30,qty):qty;
}
export function deliveryRows(cells,pack,reuse){
 const halls=new Map();
 for(const {hall,qty} of cells)halls.set(hall,reuse?Math.max(qty,halls.get(hall)||0):(halls.get(hall)||0)+qty);
 return [...halls].filter(([,qty])=>qty>0).map(([hall,qty])=>({hall,qty,order:pack>0?Math.ceil(qty/pack):null}));
}


export function glassCrateSize(product){
 const pack=Number(product["case size"]);
 if(!Number.isSafeInteger(pack)||pack<1)return 0;
 if(pack===1&&!/crate/i.test(product.unit||""))return 0;
 return pack;
}

export const ruleSessions=["Breakfast","Lunch","Reception","Dinner","Hi Tea","Late Night Snack"];
export const ruleCourses=["Starter","Main","Dessert"];
export const ruleBases=["guests","tables","fixed"];
export const cclgRuleKey=(style,session,course,id)=>[style,session,course,id].join("|");
export function cleanCCLGRules(raw){
 const output={};
 for(const [key,entry] of entries(raw,3000)){
  const [style,session,course,id,...rest]=key.split("|");
  if(rest.length||!Object.hasOwn(rules,style)||!ruleSessions.includes(session)||!Object.hasOwn(items,id)||
   !(course===""||style==="Table service"&&session!=="Reception"&&ruleCourses.includes(course))||
   !entry||!ruleBases.includes(entry.base)||typeof entry.factor!=="number"||!Number.isFinite(entry.factor)||entry.factor<0||entry.factor>10000)
   throw Error("Invalid CCLG formula rule.");
  output[key]={base:entry.base,factor:entry.factor,min:number(entry.min??0)};
 }
 return output;
}
export function evaluateCCLGRule(entry,guests,tables){
 if(!guests)return 0;
 const basis=entry.base==="guests"?guests:entry.base==="tables"?tables:1;
 return Math.max(entry.min||0,Math.ceil(basis*entry.factor-1e-8));
}
export function explainCCLGRule(entry){
 if(!entry)return "Built-in rule";
 const base=entry.base==="fixed"?String(entry.factor):(entry.base==="guests"?"Guests":"Tables")+" × "+entry.factor;
 return entry.min?base+" · min "+entry.min:base;
}
export function cclgQuantity(id,session,settings,overrides={},course=null){
 const style=settings.style,name=session.name;
 const activeRule=c=>overrides[cclgRuleKey(style,name,c,id)];
 const evaluate=r=>evaluateCCLGRule(r,session.pax,settings.tables||0);
 const plated=style==="Table service"&&name!=="Reception";
 const builtinPart=c=>{
  const expr=rules[style]?.[c]?.[id];
  return expr?.includes("GET INPUT")&&["C104","C116s","C112s"].includes(id)&&!settings.dessert?0:formula(expr,session.pax,settings.tables||0);
 };
 if(course){
  const override=activeRule(course);
  return {quantity:override?evaluate(override):builtinPart(course),basis:override?explainCCLGRule(override):rules[style]?.[course]?.[id]||"Built-in rule · no course quantity"};
 }
 if(activeRule(""))return {quantity:evaluate(activeRule("")),basis:explainCCLGRule(activeRule(""))};
 if(plated&&ruleCourses.some(c=>activeRule(c))){
  const parts=ruleCourses.map(c=>({course:c,...cclgQuantity(id,session,settings,overrides,c)}));
  return {quantity:parts.reduce((n,p)=>n+p.quantity,0),basis:parts.map(p=>p.course+": "+p.quantity).join(" · ")};
 }
 const meal=Object.keys(rules.Buffet).find(k=>k.toLowerCase()===name.toLowerCase())||(name==="Reception"?"Drinks":"");
 const basis=plated?ruleCourses.map(c=>rules[style]?.[c]?.[id]).filter(Boolean).join(" + "):rules[style]?.[meal]?.[id];
 return {quantity:suggestion(id,session,settings),basis:basis?("Built-in · "+basis):"Built-in service rules"};
}
