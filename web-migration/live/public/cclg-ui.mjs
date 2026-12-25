import {poDefaults,orderedPOMeals,poClock,poProgress,saveNotice,errorPopup} from "./save-notice.mjs";
import {deliveryHint,firstFloorArrival,deliveryLimit,confirmPODelivery,cclgTableReference,cclgSessionSettings,serviceChoiceKeys,missingServiceChoices} from "./cclg-engine.mjs";
import {quantityCellState,paintQuantityCell} from "./quantity-cell.mjs";
import {mountSupplierQuotes,reviewedDelivery,cclgDeliveryKey} from "./cclg-supplier-quote.mjs";
import "./planning-engine.mjs";
import {reusableItem,financeCustomDeliveries,cleanFinanceCustomLines,hallRouteDecision,routedHallDeliveries,cleanOrder,deliveryRows,items,rules,cclgQuantity,cclgFacilities,venueFacility,venueItemException,suggestedRoute,reuseWithinHall,unitRoute,venueRoute,isDryHire,defaultCCLGLogistics,renderCCLGPrintDocument,isWarehouseBlueRoute,thaliTypes,defaultKatoriPerThali} from "./cclg-engine.mjs";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const options=(values,current)=>values.map(([value,label,disabled])=>`<option value="${esc(value)}"${value===current?" selected":""}${disabled?" disabled":""}>${esc(label)}</option>`).join("");
import {cclgVariantLabel,defaultCCLGVariant,cclgRouteAvailable,cclgRouteLabel,resolveThaliProduct,typedCCLGItem,typedCCLGMaterial,explicitTypedCCLGProduct,thaliLineMaterialError,cclgAvailabilityWarnings} from "./cclg-variant-selection.mjs";
import {halfHourChoices} from "./staffing-summary.mjs";
export {cclgVariantLabel} from "./cclg-variant-selection.mjs";
const patterns=[/high.?ball|hi.?ball|slim.?jim/i,/white wine/i,/red wine/i,/champagne|flute/i,/lassi/i,/coupe/i,/rock/i,/mule/i,/hurricane/i,/sling/i,/martini/i,/whisk/i,/shot/i,/pint/i];

const categories=["Cutlery","Crockery","Linen","Glass Ware","Service Gears","Coffee/Tea","Furniture","Ice","Warehouse"];
const categoryName={ "Glass Ware":"Glassware","Service Gears":"Service equipment","Coffee/Tea":"Tea & coffee" };
const auto="__venue_profile__";
export function openCCLG({event,venue,products,suppliers,locations,unitInventory={},productLinks={},formulaRules={},supplierCatalogue=null,show,host,save,reviewEmail,close,standalone=false,kind="CCLG"}){
 const linen=kind==="Linen",furniture=kind==="Furniture",ice=kind==="Ice",singleCategory=linen||furniture||ice,mealMatrix=kind==="CCLG",title="Build "+kind+" PO";
 const order=cleanOrder(event.cclg,kind)||{sessions:{},lines:{},extraLines:[],reuseService:true};
 let savedOrder=order.finalised?structuredClone(order):null,savedNumber=event.no||event.reference||"";
 order.extraLines||=[];
 order.customLines||=[];
 order.logistics=defaultCCLGLogistics(event,venue,order.logistics);
 const sessions=orderedPOMeals(event.sessions,event.calc),glassInputs=singleCategory?{}:event.cclgInputs||{};
 if(!sessions.length){
  show(title,'<p class="notice warning">Add a meal session to this event in Weekly Planning before building its CCLG order.</p>');
  return;
 }
 const serviceType=linen?"LINEN":furniture?"FURNITURE":ice?"ICE":"CCLG";
 const supplierNames=[...new Set((suppliers||[]).filter(v=>(v.types||v.routing||[v.type]).includes(serviceType)||(linen&&(v.types||v.routing||[v.type]).includes("CCLG"))).map(v=>String(v.name||"").trim()).filter(v=>v&&v!==unitRoute&&v!==venueRoute&&!/^suppliers?$/i.test(v)))];
 const assignedSupplier=linen?(event.bookings?.Linen?.supplier||event.bookings?.CCG?.supplier):furniture?event.bookings?.Furniture?.supplier:ice?event.bookings?.Ice?.supplier:event.bookings?.CCG?.supplier;
 let defaultSupplier=order.defaultSupplier||assignedSupplier||"";
 const routeLabel=cclgRouteLabel;
 const allowVenueSource=ice||!isDryHire(venue);
 const sourceList=[unitRoute,...supplierNames,...(allowVenueSource?[venueRoute]:[])];
 for(const s of sessions){
  order.sessions[s.name]=cclgSessionSettings(singleCategory?{...event,cclgInputs:{floorBasis:event.cclgInputs?.floorBasis}}:event,s,order.sessions[s.name]);
  if(mealMatrix&&!order.sessions[s.name].choiceReview){
   const c=order.sessions[s.name];c.choiceReview=order.finalised?Object.fromEntries(serviceChoiceKeys(c.style,s.name).map(k=>[k,["white","colour","bowlFork"].includes(k)?Number(c[k])>0:c[k]===true])):{};
  }
 }
 const rows=categories.filter(c=>singleCategory?c===kind:c!=="Ice").flatMap(category=>Object.entries(items).filter(([,row])=>row[0]===category));
 for(const [id,[cat,,varieties,reusable]] of rows){
  if(order.lines[id])continue;
  const isGlass=cat==="Glass Ware",matchPattern=patterns[Number(id.slice(1))-100],matches=isGlass?products.filter(p=>matchPattern?.test(p.name)):[];
  order.lines[id]={source:ice?assignedSupplier||"":"",autoRoute:!ice,variety:"",sku:matches.length===1?matches[0].id:"",reuse:poDefaults.reuseIds.includes(id)&&reusableItem(id,order)};
 }
 const mapped=id=>productLinks[id]||null;
 const variantCandidates=id=>{
  const candidates=mapped(id)||(items[id]?.[0]==="Glass Ware"?products.filter(p=>patterns[Number(id.slice(1))-100]?.test(p.name)):[]);
  return typedCCLGItem(id)?candidates.filter(p=>typedCCLGMaterial(id,p)):candidates;
 };
 const typedChoices=id=>[["","Choose "+(id==="THALI"?"Thali plate":"Katori")+" product"],...variantCandidates(id).map(p=>[String(p.id),p.name+" · "+(p.variant||typedCCLGMaterial(id,p))+" · "+p.id])];
 const setTypedProduct=(id,line,sku)=>{
  const product=variantCandidates(id).find(p=>String(p.id)===String(sku));
  line.sku=product?String(product.id):"";line.variety=typedCCLGMaterial(id,product);
 };
 const iceTypes=[["","Choose ice type"],["Cubed","Cubed ice"],["Crushed","Crushed ice"]];
 const iceTypeOptions=value=>options([...iceTypes,...(value&&!iceTypes.some(([id])=>id===value)?[[value,value+" (legacy — review)"]]:[])],value||"");
 const variantHint=id=>items[id]?.[0]==="Linen"?"e.g. White, Damask":"e.g. Gold, Silver, Black";
 const explicitReview=new Set(["C100b","G101","G102","G104","G106","G112","IC10"]);
 const assignedGlassSkus=new Set();
 for(const [id,[category,name]] of rows){
  const line=order.lines[id];
  if(line.autoRoute===undefined&&!line.source)line.autoRoute=true;
  if(typedCCLGItem(id)){
   // No generic or single-candidate default for Katori. A prior explicit
   // material may resolve uniquely, and Thali is matched to the session below.
   const sku=explicitTypedCCLGProduct(id,variantCandidates(id),{savedSku:line.sku,savedVariety:line.variety});
   const before=line.variety;
   setTypedProduct(id,line,sku);
   if(!sku)line.variety=before;
   continue;
  }
  if(mapped(id)){
   const candidates=mapped(id);
   if(!line.sku)line.sku=defaultCCLGVariant(candidates,name,{savedVariety:line.variety,allowSingle:!explicitReview.has(id)});
   continue;
  }
  if(category==="Glass Ware"){
   // Variety is free text (Gold, Silver, Black...), never a SKU selector.
   // Preserve a compatible saved SKU; use a new SKU only if the matching
   // catalogue entry is unambiguous. Do not guess or substitute other glass types.
   const matchPattern=patterns[Number(id.slice(1))-100];
   const candidates=products.filter(p=>matchPattern?.test(p.name));
   const saved=products.find(p=>p.id===line.sku);
   const compatible=saved&&matchPattern?.test(saved.name)&&!assignedGlassSkus.has(saved.id);
   const single=candidates.length===1&&!assignedGlassSkus.has(candidates[0].id)?candidates[0]:null;
   const chosen=compatible?saved:single;
   line.sku=chosen?.id||"";
   if(chosen)assignedGlassSkus.add(chosen.id);
  }
 }
 const quoteSelections=new Map();
 let receiptId="",filter="*",preview="",problems=[],deliverySnapshot=[],venueSnapshot=[],step=0,sessionIndex=0,busy=false;
 let availabilityNotices=[];
 const logisticsField=(name,label,type="text",hint="")=>name==="deliveryAddress"?`<label>${esc(label)}<textarea rows="2" data-logistics="${name}" maxlength="350" placeholder="${esc(hint)}">${esc(order.logistics[name]||"")}</textarea></label>`:name==="floorArrival"||name==="deliveryTime"?`<label>${esc(label)}<input type="time" data-logistics="${name}" value="${esc(order.logistics[name]||"")}"></label>`:type==="time"?`<label>${esc(label)}<select data-logistics="${name}">${options(halfHourChoices(order.logistics[name]),order.logistics[name]||"")}</select></label>`:`<label>${esc(label)}<input data-logistics="${name}" type="${type}" value="${esc(order.logistics[name]||"")}" ${type==="text"?'maxlength="'+(name==="deliveryAddress"||name==="instructions"?350:name==="contactName"?100:40)+'"':""} ${hint?'placeholder="'+esc(hint)+'"':""}></label>`;
 let proposedDelivery=deliveryLimit(event.date,order.logistics.floorArrival);
 const logisticsEditor=()=>`<section class="cclg-logistics"><h4>Delivery & pickup details</h4><div class="cclg-logistics-grid">
 ${firstFloorArrival(event)?'<label>First floor staff arrival <strong>'+esc(firstFloorArrival(event))+'</strong></label>':logisticsField("floorArrival","First floor staff arrival","time")}
 ${logisticsField("deliveryDate","Delivery date","date")}${logisticsField("deliveryTime","Delivery time","time")}
 ${logisticsField("pickupDate","Pickup date","date")}${logisticsField("pickupTime","Pickup time · closing / carriages","time")}
 ${logisticsField("deliveryAddress","Venue delivery address","text","Venue address or delivery entrance")}
 ${logisticsField("contactName","Contact on the day")}${logisticsField("contactPhone","Contact telephone","tel")}
 ${logisticsField("instructions","Delivery / pickup instructions","text","Access, loading, collection notes")}
 </div><p class="muted">${esc(deliveryHint(event,proposedDelivery))}</p>${proposedDelivery&&!order.logistics.deliveryTime?`<button type="button" data-apply-delivery>Use planning suggestion · ${esc(proposedDelivery.date)} ${esc(proposedDelivery.time)}</button>`:""}<p class="muted">Editable. Pickup is suggested from Final Carriages or Bar Close when recorded; check actual collection arrangements with the venue and supplier.</p></section>`;
 const supplierDocument=lines=>renderCCLGPrintDocument({kind,event,venue,order:{...order,deliveries:lines}});

 const col=(s)=>order.sessions[s.name];
 const hall=s=>col(s).hall||s.hall||event.hall||venue?.name||"";
 const table=(heads,body)=>`<div class="grid"><table><thead><tr>${heads.map(h=>"<th>"+esc(h)+"</th>").join("")}</tr></thead><tbody>${body}</tbody></table></div>`;
 const field=(i,p,v,type="number")=>`<input aria-label="${esc(p)}" data-i="${i}" data-p="${p}" type="${type}" ${type==="number"?'min="0" max="1000000" step="1"':'maxlength="65"'} value="${esc(v)}">`;
 const check=(i,p,label,v)=>`<label><input type="checkbox" data-i="${i}" data-p="${p}" ${v?"checked":""}>${esc(label)}</label>`;
 const quantityChoiceKeys=["white","colour","bowlFork"];
 const choice=(i,p,label,c)=>`<label>${esc(label)} <select aria-label="${esc(label)} required" data-i="${i}" data-choice="${p}" data-p="${p}">${options([["","Choose…"],["yes","Yes"],["no","No"]],typeof c.choiceReview?.[p]==="boolean"?(c.choiceReview[p]?"yes":"no"):"")}</select></label>`;
 const qtyChoice=(i,p,label,c)=>choice(i,p,label,c)+(c.choiceReview?.[p]===true?`<label>Qty${field(i,p,c[p]??"")}</label>`:"");
 const occupiedCells=(id,line)=>sessions.map(s=>({hall:hall(s),qty:line.key?Number(line.qty?.[s.name])||0:total(id,s)}));
 const hallProfile=h=>globalThis.WeeklyPlanning.hallVenue(venue,h);
 const autoRouteForHall=(id,line,h)=>{
  const profile=hallProfile(h);
  const candidate=suggestedRoute(id,event,profile,line);
  if(id==="BOWLFORK")return unitRoute;
  // Never purchase items already supplied by the venue unless explicitly overridden.
  if(candidate===venueRoute&&allowVenueSource&&(ice||!isDryHire(profile)))return venueRoute;
  if(defaultSupplier&&supplierNames.includes(defaultSupplier))return defaultSupplier;
  const assigned=linen?(event.bookings?.Linen?.supplier||event.bookings?.CCG?.supplier):furniture?event.bookings?.Furniture?.supplier:ice?event.bookings?.Ice?.supplier:event.bookings?.CCG?.supplier;
  // Do not offer a venue route prohibited by the existing Dry Hire rules.
  return candidate===venueRoute&&(!allowVenueSource||(!ice&&isDryHire(profile)))?unitRoute:candidate||assigned||unitRoute;
 };
 const routeDecision=(id,line,cells=occupiedCells(id,line))=>hallRouteDecision(cells,h=>autoRouteForHall(id,line,h));
 const effective=(id,line,cells)=>{
  if(!line.autoRoute)return line.source;
  const d=routeDecision(id,line,cells);
  return d.routes.length?d.source:autoRouteForHall(id,line,event.hall||"");
 };
 const splitEligible=!standalone&&kind==="CCLG"&&!order.finalised&&!event.po?.id&&!glassInputs.drinksReady&&!(glassInputs.glassDemand||[]).length&&!["Prepared","Printed","Needs review","Needs reprint"].includes(event.dispatch);
 const checkHallRoute=(id,line,cells,name,issues)=>{
  if(cells.some(c=>c.qty>0)){const routes=line.autoRoute?routeDecision(id,line,cells).routes.map(r=>r.source):[line.source];if(routes.some(r=>r&&!sourceList.includes(r)))issues.add(name+": review supplier service classification before finalising.");}
  if(line.autoRoute){
   const d=routeDecision(id,line,cells);
   if(d.mixed&&!splitEligible)issues.add(name+": split hall preview ready ("+d.routes.map(r=>(r.hall||"Unspecified hall")+": "+r.source).join("; ")+"). Split-source finalisation is not enabled yet; existing saved deliveries are unchanged.");
  }
  if(cells.some(c=>c.qty>0&&sourceForHall(id,line,c.hall)===venueRoute&&venueItemException(hallProfile(c.hall),id)==="Not provided"))issues.add(name+": Venue item marked N; review the selected route.");
  if(!ice&&effective(id,line,cells)===venueRoute&&cells.some(c=>c.qty>0&&isDryHire(hallProfile(c.hall))))issues.add(name+": Venue provided is not valid for an occupied Dry Hire hall.");
 };
 function recommended(id,s){
  const c=col(s);
  const line=order.lines[id];
  const drink=glassInputs.glassDemand?.find(d=>d.id===line.sku);
  return ice&&id==="IC10"?(s===sessions[0]?Number(event.bookings?.Ice?.unitQty)||0:0):cclgQuantity(id,s,c,formulaRules).quantity+(drink?.sessions?.[s.name]||0);
 }
 const total=(id,s)=>col(s).qty[id]??recommended(id,s);
 const reviewed=new Map(),visited=new Set();
 const mealValues=s=>[...rows.map(([id])=>total(id,s)),...order.extraLines.map(l=>Number(l.qty[s.name])||0)];
 // Ignore key ordering and default fields inserted by cleanOrder during save.
 const stamp=s=>{
  const c=col(s),choices=serviceChoiceKeys(c.style,s.name).map(k=>[c.choiceReview?.[k],c[k]||false]);
  return JSON.stringify([c.style,hall(s),c.tables,c.thaliType||"Steel",c.katori,choices,mealValues(s)]);
 };
 const missingFor=s=>mealMatrix?missingServiceChoices(col(s),s.name):[];
 const statusFor=s=>!hall(s)||missingFor(s).length?"missing":reviewed.get(s)===stamp(s)?"done":visited.has(s)||reviewed.has(s)?"check":"todo";
 for(const s of sessions)if(order.finalised||order.reviewedMeals?.includes(s.name))reviewed.set(s,stamp(s));
 function reuseInfo(id,line,counts,issues){
  if(!mealMatrix||!reuseWithinHall(id,line,order))return {hide:false,label:""};
  const first=counts.findIndex(c=>c.qty>0);
  if(first<0)return {hide:false,label:""};
  const used=counts.map((c,i)=>({...c,clock:poClock(sessions[i],event.calc)})).filter(c=>c.qty>0);
  const overlapping=used.some(({hall,clock:[a,b]},i)=>a!==null&&b!==null&&used.slice(i+1).some(({hall:h,clock:[x,y]})=>hall===h&&x!==null&&y!==null&&a<y&&x<b));
  if(overlapping)issues.add(items[id][1]+": overlapping sessions in the same hall. Untick Reuse before finalising.");
  const stock=deliveryRows(counts,1,true).reduce((n,c)=>n+c.qty,0);
  return {hide:step===2&&sessionIndex!==first,label:'<small class="reuse-note">Reuse · '+stock+' pcs'+(overlapping?' · overlap':'')+'</small>'};
 }
 function refreshProgress(root){
  for(const b of root.querySelectorAll("[data-meal]"))poProgress(b,statusFor(sessions[Number(b.dataset.meal)]));
  const remaining=sessions.filter(s=>statusFor(s)!=="done").length;
  const summary=root.querySelector("[data-progress-summary]");
  if(summary)summary.textContent=remaining?remaining+" of "+sessions.length+" meals to review":"All meals reviewed";
  const setup=root.querySelector('[data-step="0"]');
  const required=["deliveryDate","deliveryTime",...(!firstFloorArrival(event)?["floorArrival"]:[])];
  poProgress(setup,required.some(k=>!order.logistics[k])?"missing":"done");
  poProgress(root.querySelector('[data-step="3"]'),problems.length?"missing":remaining?"check":"done");
  const confirm=root.querySelector("[data-meal-confirm]");
  if(confirm){
   const s=sessions[sessionIndex],done=statusFor(s)==="done";
   confirm.textContent=done?"Reviewed ✓":mealValues(s).some(n=>n>0)?"Confirm meal":"Nothing required";
   confirm.setAttribute("aria-pressed",String(done));
  }
  for(const n of root.querySelectorAll("[data-variety-choice],[data-extra-line=variety],[data-line=source],[data-extra-line=source]")){
   const line=n.dataset.extraKey?extraLine(n.dataset.extraKey):order.lines[n.dataset.id];
   if(!line)continue;
   const counts=occupiedCells(n.dataset.id||line.baseId,line);
   const active=step===3?counts.some(c=>c.qty>0):counts[sessionIndex]?.qty>0;
   const route=(n.dataset.line||n.dataset.extraLine)==="source";
   const missing=active&&(route?(!n.value||ice&&line.autoRoute):ice?!["Cubed","Crushed"].includes(n.value):!!line.key&&!n.value.trim());
   if(missing)n.setAttribute("aria-invalid","true");else n.removeAttribute("aria-invalid");
  }
  for(const n of root.querySelectorAll("[data-choice],[data-p],[data-logistics]")){
   const key=n.dataset.p;
   const missing=n.dataset.logistics?required.includes(n.dataset.logistics)&&!n.value:
    key==="hall"?!n.value.trim():missingFor(sessions[sessionIndex]).includes(key)&&(n.type!=="select-one"||!n.value);
   if(missing)n.setAttribute("aria-invalid","true");else n.removeAttribute("aria-invalid");
  }
 }
 function syncThaliSelection(){
  if(singleCategory||!order.lines.THALI)return [];
  const line=order.lines.THALI,types=[...new Set(sessions.filter(s=>total("THALI",s)>0&&col(s).thali&&sourceForHall("THALI",line,hall(s))!==venueRoute).map(s=>col(s).thaliType||"Steel"))];
  if(types.length===1){setTypedProduct("THALI",line,resolveThaliProduct(variantCandidates("THALI"),types[0],line.sku));if(!line.sku)line.variety=types[0];}
  return types;
 }
 const extraLine=key=>order.extraLines.find(x=>x.key===key);
 const extraNextKey=()=>{let n=1;while(order.extraLines.some(x=>x.key==="v"+n))n++;return "v"+n;};
 const availableFor=(id,product,glass,typed)=>locations?(glass?product?.locations||[]:(typed||mapped(id))&&product?.locations?product.locations:locations[id]||[]):sourceList;
 const routeChoices=(line,route,available)=>[...new Set([unitRoute,...supplierNames,...(allowVenueSource?[venueRoute]:[]),...(!line.autoRoute&&line.source&&!sourceList.includes(line.source)?[line.source]:[])])]
  .filter(v=>allowVenueSource||v!==venueRoute)
  .map(v=>[v,sourceList.includes(v)?routeLabel(v):"Saved route · review required",!sourceList.includes(v)]);
 const automaticChoice=route=>[auto,"Auto · "+(route&&!sourceList.includes(route)?"Review supplier":routeLabel(route||"Split by hall"))];
 const sourceForHall=(id,line,h)=>line.autoRoute?autoRouteForHall(id,line,h):line.source;
 const externalSummary=(deliveries,glass,pack,active)=>{const external=deliveries.filter(d=>d.source!==venueRoute);if(external.some(d=>d.order===null))return "Confirm crate size";return !external.length?(active?"Venue provided":"—"):external.reduce((n,d)=>n+(d.order||0),0)+(glass?(pack>1?" crates":" each"):"")+(deliveries.some(d=>d.source===venueRoute)?" + venue":"");};
 function checkMapped(id,line,product,deliveries,name,issues){
  if(!deliveries.some(d=>d.qty>0&&d.source!==venueRoute))return;
  if(typedCCLGItem(id)&&!typedCCLGMaterial(id,product)){issues.add("Choose a classified linked product for "+name+" in Products before finalising.");return;}
  if(id==="BOWLFORK"&&!product){issues.add("Map Small / Oyster Forks in Products to Raga-Unit before finalising.");return;}
  if(!mapped(id)&&!typedCCLGItem(id))return;
  if(!product){issues.add("Choose a linked product variety for "+name);return;}
  if(product.requiresCrateConfirmation)
   issues.add("Confirm glassware crate size in Products: "+product.name);
 }
 function calculate(includeRows=true){
  const output=[],groups=new Map(),issues=new Set();
  const summaries=new Map(),candidateRows=new Map(),availabilityRows=[];
  deliverySnapshot=[];venueSnapshot=[];
  const serviceThaliTypes=syncThaliSelection();
  for(const d of glassInputs.glassDemand||[])if(!Object.values(order.lines).some(l=>l.sku===d.id))issues.add("Match Drinks PO glass "+(products.find(p=>p.id===d.id)?.name||"unmatched product")+" to a glass row.");

  for(const [id,[category,name,varieties,reusable]] of rows){
   const line=order.lines[id],glass=category==="Glass Ware",typed=id==="THALI"||id==="KATORI",product=variantCandidates(id).find(p=>String(p.id)===String(line.sku));
   // Known glass SKUs order in their crate size; unknown/loose sizes order by each.
   // Never interrupt PO creation or display a crate-size warning.
   const pack=glass&&Number.isSafeInteger(product?.pack)&&product.pack>1?product.pack:1;
   const counts=sessions.map(s=>({qty:total(id,s),hall:hall(s)}));
   const requiredTotal=counts.reduce((sum,c)=>sum+c.qty,0);
   const active=counts.some(c=>c.qty>0);
   const route=effective(id,line,counts);
   checkHallRoute(id,line,counts,name,issues);
   const deliveries=routedHallDeliveries(counts,
    product?.requiresCrateConfirmation?0:pack,
    reuseWithinHall(id,line,order),h=>sourceForHall(id,line,h));
   checkMapped(id,line,product,deliveries,name,issues);
   for(const d of deliveries)availabilityRows.push({...d,name:product?.name||name,sku:line.sku,...(typed&&product?{variety:typedCCLGMaterial(id,product)}:{}),locations:locations?availableFor(id,product,glass,typed):null});
   if(deliveries.some(d=>!d.source))issues.add("Choose a route for "+name+".");

   if(deliveries.some(d=>d.qty>0&&d.source!==venueRoute)&&id==="THALI"&&serviceThaliTypes.length===1&&!line.sku)issues.add("No unique "+serviceThaliTypes[0]+" Thali product linked. Add or classify the correct product in Products before finalising.");
   if(ice&&active&&!["Cubed","Crushed"].includes(line.variety))issues.add("Select Cubed or Crushed ice for each positive quantity.");
   if(ice&&active&&(line.autoRoute||!line.source))issues.add("Select the ice supplier, Warehouse or venue explicitly.");
   if(typed&&product)line.variety=typedCCLGMaterial(id,product);
   for(const d of deliveries){
    if(!d.hall)issues.add("Enter the delivery hall.");
    if(d.source===venueRoute){venueSnapshot.push({hall:d.hall,name:product?.name||name,qty:d.qty});continue;}
    if(!d.source)continue;
    if(d.order!==null)deliverySnapshot.push({id,hall:d.hall,name:product?.name||name,variety:line.variety,source:d.source,qty:d.qty,pack:d.pack,order:d.order});
    const loc=d.source+" · "+d.hall;
    if(!groups.has(loc))groups.set(loc,[]);
    groups.get(loc).push([product?.name||name,line.variety,d.qty,glass?(pack>1?d.order+" crate(s) × "+pack:d.order+" each"):d.order]);
   }
   const exceptions=[...new Set(counts.filter(c=>c.qty>0).map(c=>venueItemException(hallProfile(c.hall),id)).filter(Boolean))];
   const exceptionLabel=exceptions.includes("Limited")?"LTD · Confirm availability":exceptions.includes("Not provided")?"N · Not provided":exceptions.includes("Provided")?"Y · Available":"";
   const summary=externalSummary(deliveries,glass,pack,active);
   summaries.set(id,summary);
   const reuseView=reuseInfo(id,line,counts,issues);
   if(!includeRows||reuseView.hide||(step===3?!active:(filter&&filter!=="*"&&filter!==category)||(filter===""&&!counts[sessionIndex].qty)))continue;
   const available=availableFor(id,product,glass,typed);
   const qty=col(sessions[sessionIndex]).qty[id],s=sessions[sessionIndex];
   
   // Registered suppliers remain selectable even without a product availability record.
   const routeOptions=routeChoices(line,route,available);
   const masterTypes=variantCandidates(id);
   const link=typed||masterTypes.length?`<select data-id="${esc(id)}" data-line="sku" aria-label="Link ${esc(name)} to product">${options(typed?typedChoices(id):[["","Choose linked product"],...masterTypes.map(p=>[String(p.id),p.name+" · "+p.id])],String(line.sku||""))}</select>`:"";
   const detail=typed?(masterTypes.length?"":`<small class="muted">Add a classified ${esc(name)} product in Products.</small>`):ice?`<select data-variety-choice data-id="${esc(id)}" aria-label="Ice type">${iceTypeOptions(line.variety)}</select>`:`<input data-variety-choice data-id="${esc(id)}" list="variant-${esc(id)}" maxlength="120" aria-label="${esc(name+" product or variety")}" value="${esc(line.variety|| (product?cclgVariantLabel(product,name):""))}" placeholder="${esc(variantHint(id))}"><datalist id="variant-${esc(id)}">${masterTypes.map(p=>`<option value="${esc(cclgVariantLabel(p,name))}"></option>`).join("")}</datalist>`;
   if(!candidateRows.has(category))candidateRows.set(category,[]);
   const baseSessionInputs=(step===3?sessions.map((meal,j)=>({meal,j})):[{meal:s,j:sessionIndex}]).map(({meal,j})=>{
    const quantity=quantityCellState(recommended(id,meal),col(meal).qty[id]);
    return `<td class="num cclg-meal-cell"><input data-quantity-mode="${quantity.mode}" aria-label="${esc(name+" · "+meal.name+" quantity")}" type="number" min="0" max="1000000" step="1" data-i="${j}" data-qty="${esc(id)}" value="${esc(quantity.value)}" title="${esc(meal.name+" · "+meal.pax+" guests · calculated: "+recommended(id,meal)+" · clear to reset")}"></td>`;
   }).join("");
   candidateRows.get(category).push(`<tr><td><strong>${esc(name)}</strong>${reuseView.label}${exceptionLabel?`<small class="muted" title="Venue item exception"> · ${esc(exceptionLabel)}</small>`:""}<button type="button" class="quiet" data-receipt="${id}" aria-label="Why this quantity for ${esc(name)}?" title="Why this quantity?">ⓘ</button></td><td>${link}${detail}</td><td><select aria-label="${esc(name+" route")}" data-id="${id}" data-line="source">${options([automaticChoice(route),...routeOptions],line.autoRoute?auto:route)}</select></td>${baseSessionInputs}${step===3?`<td class="num cclg-required" data-required="${esc(id)}">${requiredTotal}</td>`:""}<td class="num cclg-order-total" data-summary="${esc(id)}">${esc(summary)}</td><td class="cclg-reuse">${reusableItem(id,order)?`<input type="checkbox" aria-label="${esc("Reuse "+name+" in the same hall")}" data-id="${id}" data-line="reuse" ${line.reuse?"checked":""} ${order.reuseService?"":"disabled"}>`:"—"}</td></tr>`);
  }

  if(!singleCategory&&order.lines.THALI){
   const types=serviceThaliTypes;
   const chosen=variantCandidates("THALI").find(p=>String(p.id)===String(order.lines.THALI.sku));
   const mismatch=thaliLineMaterialError(chosen,types);if(mismatch)issues.add(mismatch);
  }
  // Additional varieties are separate saved lines, not overrides of the base
  // formula row. They never inherit an automatic quantity.
  for(const extra of order.extraLines){
   const {key,category,baseId:id}=extra;
   const selected=!!id&&items[id]?.[0]===category,name=selected?items[id][1]:"";
   const glass=category==="Glass Ware",typed=id==="THALI"||id==="KATORI";
   const catalogSku=extra.sku||(!typed&&!mapped(id)&&selected?order.lines[id]?.sku:"")||"";
   const product=(typed?variantCandidates(id):mapped(id)||(glass?products:[])).find(p=>String(p.id)===String(catalogSku));
   if(typed&&product)extra.variety=typedCCLGMaterial(id,product);
   const pack=glass&&Number.isSafeInteger(product?.pack)&&product.pack>1?product.pack:1;
   const counts=sessions.map(sess=>({hall:hall(sess),qty:Number(extra.qty?.[sess.name])||0}));
   const requiredTotal=counts.reduce((sum,c)=>sum+c.qty,0);
   const active=counts.some(c=>c.qty>0),route=selected?effective(id,extra,counts):unitRoute;
   if(selected)checkHallRoute(id,extra,counts,name+" (additional row)",issues);
   const deliveries=selected?routedHallDeliveries(counts,
    product?.requiresCrateConfirmation?0:pack,
    reuseWithinHall(id,extra,order),h=>sourceForHall(id,extra,h)):[];
   if(selected)checkMapped(id,extra,product,deliveries,name,issues);
   for(const d of deliveries)availabilityRows.push({...d,name:product?.name||name,sku:catalogSku,...(typed&&product?{variety:typedCCLGMaterial(id,product)}:{}),locations:locations?availableFor(id,product,glass,typed):null});
   if(active&&!selected)issues.add("Choose an item for the added "+(categoryName[category]||category)+" row.");
   if(active&&!typed&&!extra.variety.trim())issues.add("Enter a separate variety for "+name+" (additional row).");
   if(id==="THALI"){
    const types=sessions.filter(s=>Number(extra.qty?.[s.name])>0&&col(s).thali&&sourceForHall(id,extra,hall(s))!==venueRoute).map(s=>col(s).thaliType||"Steel");
    const mismatch=thaliLineMaterialError(product,types);if(mismatch)issues.add(mismatch);
   }
   if(ice&&active&&!["Cubed","Crushed"].includes(extra.variety))issues.add("Choose a separate Cubed or Crushed ice type for the additional row.");
   if(ice&&active&&(extra.autoRoute||!extra.source))issues.add("Manually select the route for additional ice.");
   if(deliveries.some(d=>!d.source))issues.add("Choose a route for "+name+" (additional row).");
   for(const d of deliveries){
    if(!d.hall)issues.add("Enter the delivery hall.");
    if(d.source===venueRoute){venueSnapshot.push({hall:d.hall,name:product?.name||name,qty:d.qty,variety:extra.variety});continue;}
    if(!d.source)continue;
    if(d.order!=null)deliverySnapshot.push({id,lineKey:key,hall:d.hall,name:product?.name||name,variety:extra.variety,source:d.source,qty:d.qty,pack:d.pack,order:d.order});
    const loc=d.source+" · "+d.hall;
    if(!groups.has(loc))groups.set(loc,[]);
    groups.get(loc).push([product?.name||name,extra.variety,d.qty,glass?(pack>1?d.order+" crate(s) × "+pack:d.order+" each"):d.order]);
   }
   const sum=externalSummary(deliveries,glass,pack,active);
   summaries.set(key,sum);
   const reuseView=reuseInfo(id,extra,counts,issues);
   if(!includeRows||reuseView.hide||(step!==3&&filter&&filter!=="*"&&filter!==category))continue;
   if(!candidateRows.has(category))candidateRows.set(category,[]);
   const itemChoices=[["","Choose item…"],...rows.filter(([,r])=>r[0]===category).map(([itemId,r])=>[itemId,r[1]])];
   const available=selected?availableFor(id,product,glass,typed):sourceList;
   const routeOptions=routeChoices(extra,route,available);
   const qty=extra.qty?.[sessions[sessionIndex].name];
   const itemCell=`<select data-extra-base="${esc(key)}" aria-label="Additional ${esc(categoryName[category]||category)} item">${options(itemChoices,id)}</select>
    <button type="button" class="cclg-extra-remove" data-remove-extra="${esc(key)}" aria-label="Remove additional variety" title="Remove this variety">×</button>`;
   const extraTypes=variantCandidates(id);
   const variety=typed?`<select data-extra-key="${esc(key)}" data-extra-line="sku" aria-label="Additional ${esc(name)} product">${options(typedChoices(id),String(extra.sku||""))}</select>${extraTypes.length?"":`<small class="muted">Add a classified ${esc(name)} product in Products.</small>`}`:ice?`<select data-variety-choice data-extra-key="${esc(key)}" aria-label="Additional ice type">${iceTypeOptions(extra.variety)}</select>`:`<input data-variety-choice data-extra-key="${esc(key)}" list="variant-${esc(key)}" maxlength="120" aria-label="Additional ${esc(name||category)} variety" value="${esc(extra.variety||(product?cclgVariantLabel(product,name):""))}" placeholder="${esc(variantHint(id))}"><datalist id="variant-${esc(key)}">${extraTypes.map(p=>`<option value="${esc(cclgVariantLabel(p,name))}"></option>`).join("")}</datalist>`;
   const routeSelect=`<select data-extra-key="${esc(key)}" data-extra-line="source" aria-label="Additional ${esc(name||category)} route" ${selected?"":"disabled"}>${options([automaticChoice(route),...routeOptions],extra.autoRoute?auto:route)}</select>`;
   const extraSessionInputs=(step===3?sessions:[sessions[sessionIndex]]).map(meal=>{
    const mealQty=extra.qty?.[meal.name];
    return `<td class="num cclg-meal-cell"><input data-quantity-mode="manual" data-extra-key="${esc(key)}" data-extra-qty data-extra-session="${esc(meal.name)}" type="number" min="0" max="1000000" step="1" aria-label="Additional ${esc(name||category)} · ${esc(meal.name)} quantity" value="${mealQty??""}" placeholder="0" ${selected?"":"disabled"}></td>`;
   }).join("");
   const reuse=selected&&reusableItem(id,order)?`<input type="checkbox" data-extra-key="${esc(key)}" data-extra-line="reuse" aria-label="Reuse additional ${esc(name)} in the same hall" ${extra.reuse?"checked":""} ${order.reuseService?"":"disabled"}>`:"—";
   candidateRows.get(category).push(`<tr class="cclg-extra-row" data-extra-row="${esc(key)}"><td>${itemCell}${reuseView.label}</td><td>${variety}</td><td>${routeSelect}</td>${extraSessionInputs}${step===3?`<td class="num cclg-required" data-extra-required="${esc(key)}">${requiredTotal}</td>`:""}<td class="num cclg-order-total" data-extra-summary="${esc(key)}">${esc(sum)}</td><td class="cclg-reuse">${reuse}</td></tr>`);
  }
  deliverySnapshot.push(...financeCustomDeliveries(order.customLines));
  preview=[...groups].map(([loc,lines])=>"<section><h3>"+esc(loc)+"</h3>"+table(["Item","Variety","Required","Order"],lines.map(l=>"<tr>"+l.map(v=>"<td>"+esc(v)+"</td>").join("")+"</tr>").join(""))+"</section>").join("");
  problems=[...issues];availabilityNotices=cclgAvailabilityWarnings(availabilityRows,unitInventory);
  if(!includeRows)return summaries;
  const head=["Item","Product / variety","Route",...(step===3?sessions.map(meal=>meal.name+" · "+meal.pax+" pax"):[sessions[sessionIndex].name+" qty"]),...(step===3?["Total use"]:[]),"PO qty","Reuse"];
  const colCount=head.length;
  for(const [category,list] of candidateRows)output.push(`<tbody><tr class="cclg-category"><th scope="rowgroup" colspan="${colCount}"><span>${esc(categoryName[category]||category)}</span><input data-category-variety maxlength="120" placeholder="Category variety" aria-label="Category variety"><button type="button" data-apply-category="${esc(category)}">Apply all</button><button type="button" class="cclg-category-add" data-add-category="${esc(category)}" aria-label="Add item in ${esc(categoryName[category]||category)}" title="Add another item / variety">+</button></th></tr>${list.join("")}</tbody>`);
  return `<div class="grid cclg-items${step===3?" cclg-meal-matrix":""}"><table><thead><tr>${head.map(h=>`<th scope="col">${esc(h)}</th>`).join("")}</tr></thead>${output.join("")||`<tbody><tr><td colspan="${colCount}">No active quantities. Select a category to add an item.</td></tr></tbody>`}</table></div>`;
 }

 function receipt(){
  if(!receiptId)return "";
  const id=receiptId,line=order.lines[id],route=effective(id,line);
  const savedPack=products.find(p=>p.id===line.sku)?.pack;
  const pack=items[id][0]==="Glass Ware"&&route!==venueRoute&&Number.isSafeInteger(savedPack)&&savedPack>1?savedPack:1;
  const reuse=reuseWithinHall(id,line,order);
  const breakdown=sessions.map(s=>{
   const c=col(s),rule=cclgQuantity(id,s,c,formulaRules),extra=recommended(id,s)-rule.quantity;
   return "<tr><td>"+esc(s.name)+" · "+esc(hall(s))+"</td><td>"+esc(s.pax+" guests, "+c.tables+" tables")+"</td><td>"+esc(rule.basis+(extra?" · Drinks PO +"+extra:"")+(c.qty[id]!=null?" · Manual override":""))+"</td><td>"+total(id,s)+"</td></tr>";
  }).join("");
  const packed=deliveryRows(sessions.map(s=>({hall:hall(s),qty:total(id,s)})),pack,reuse);
  return `<section class="cclg-receipt" id="active-cclg-receipt"><h4>Why this quantity? · ${esc(items[id][1])}</h4>${table(["Session / hall","Inputs","Rule applied","Item qty"],breakdown)}
   <p>${reuse?"Reuse uses the highest requirement in each hall. ":"Session quantities are added within each hall. "}${pack>1?esc("Crates of "+pack+" round up separately by hall. "):""}${esc(packed.map(d=>d.hall+": "+d.order+(pack>1?" crate(s)":" each")).join(" · "))}</p></section>`;
 }
 function render(focus){
  const s=sessions[sessionIndex],c=col(s),i=sessionIndex;
  const heading=step===0?"Event & delivery":step===3?"Combined PO":s.name+" · "+s.pax+" guests";
  if(step===2)visited.add(s);
  const parent=venueFacility(venue,"CCLG");
  const facilityNames=ice?["Ice"]:parent.status!=="Unknown"?
   ["CCLG",...(!isDryHire(venue)?cclgFacilities.filter(k=>k!=="CCLG"&&venue?.facilities?.[k]?.status&&venue.facilities[k].status!=="Unknown"&&venue.facilities[k].status!==parent.status):[])]:
   cclgFacilities.filter(k=>venueFacility(venue,k).status!=="Unknown");
  const facilities=`<section class="cclg-facilities"><h4>From venue profile · ${esc(venue?.hire||venue?.hireType||"Hire type not set")}</h4><p class="muted">${ice?"Ice availability is managed separately from CCLG and Dry Hire. Enter manual bag quantities separately for Cubed and Crushed ice; use + to add a second type. Select the supplier or Warehouse manually. Review any client charge in Finance extras.": "CCLG covers tableware, linen, service accessories and furniture. "+(isDryHire(venue)?"Dry Hire: venue supplies none of these items.":"")}</p><div>${facilityNames.map(k=>{
   const f=venueFacility(venue,k);
   return `<span class="cclg-facility" title="${esc(f.note||"")}"><strong>${esc(k)}</strong> ${esc(f.status==="Unknown"?"Not recorded":f.status)}${f.amount?" · "+esc(f.amount):""}</span>`;
  }).join("")}</div></section>`;
  const eventSetup=`<label>Default PO supplier <select data-default-supplier>${options([["","Use venue routing"],...supplierNames.map(n=>[n,n]),...(defaultSupplier&&!supplierNames.includes(defaultSupplier)?[[defaultSupplier,defaultSupplier+" (saved)"]]:[])],defaultSupplier)}</select></label>`+logisticsEditor()+table(["Session","Delivery hall","Guests","PO tables","Drinks PO tables","Saved floor plan"],sessions.map((row,j)=>{const f=event.cclgInputs?.floorBasis?.find(x=>x.session===row.name),ref=cclgTableReference(event,row);return `<tr><th scope="row">${esc(row.name)}</th><td>${esc(hall(row)||"Not set")}</td><td class="num">${esc(row.pax)}</td><td class="num">${esc(col(row).tables)}</td><td>${ref.drinks===null?"—":esc(ref.drinks)}${!ice&&ref.source==="Drinks PO"&&ref.drinks!==Number(col(row).tables)?` <button type="button" data-apply-drinks-tables="${j}">Apply ${esc(ref.drinks)}</button>`:""}</td><td>${f?.complete&&f.hasLayout?`${esc(f.chairs)} seats · ${esc(f.roundTables)} round/cabaret · ${esc(f.rectangularTables)} rectangular${!ice&&Number(col(row).tables)!==f.tables?` <button type="button" data-apply-floor-basis="${j}">Apply ${esc(f.tables)} tables</button>`:""}`:f?.hasLayout?"Review guest/hall mismatch or incomplete seating":"No complete saved layout"}</td></tr>`;}).join(""))+`<p class="muted">Floor plan counts are references for equipment and linen. Confirm table dimensions, chair type and supplier availability before ordering. Existing manual quantities are retained.</p>`;
  const serviceFields=ice?`<div class="cclg-form"><label>Delivery hall${field(i,"hall",hall(s),"text")}</label></div>`:`<div class="cclg-form"><label>Service style<select data-i="${i}" data-p="style">${options(Object.keys(rules).map(k=>[k,k]),c.style)}</select></label><label>Tables${field(i,"tables",c.tables)}</label><label>Delivery hall${field(i,"hall",hall(s),"text")}</label></div>`+(mealMatrix?`<div class="cclg-toggles">${mealMatrix?choice(i,"coffee","Tea & coffee",c)+choice(i,"dessert","Dessert crockery & cutlery",c)+choice(i,"lassi","Lassi",c):check(i,"coffee","Tea & coffee",c.coffee)+check(i,"dessert","Dessert crockery & cutlery",c.dessert)+check(i,"lassi","Lassi",c.lassi)}${c.style==="Table service"?(mealMatrix?choice(i,"buffetDessert","Buffet dessert",c):check(i,"buffetDessert","Buffet dessert",c.buffetDessert)):""}${c.style==="Buffet"&&/lunch|dinner/i.test(s.name)?(mealMatrix?choice(i,"thali","Thali service",c):check(i,"thali","Thali service",c.thali))+(c.thali?`<label>Thali type<select data-i="${i}" data-p="thaliType">${options(thaliTypes.map(t=>[t,t]),c.thaliType||"Steel")}</select></label><label>Katoris per Thali (editable)${field(i,"katori",c.katori??defaultKatoriPerThali(c.thaliType||"Steel"))}</label>`:""):""}${c.style==="Bowl food"?(mealMatrix?qtyChoice(i,"white","White bowls",c)+qtyChoice(i,"colour","Coloured bowls",c)+qtyChoice(i,"bowlFork","Small / Oyster Forks · Unit",c):"<label>White bowls"+field(i,"white",c.white||0)+"</label><label>Coloured bowls"+field(i,"colour",c.colour||0)+"</label>"):""}</div>`:"");
  const reuseSettings=mealMatrix?`<div class="cclg-reuse-settings"><label><input type="checkbox" data-reuse-service ${order.reuseService?"checked":""}> Allow reuse between sessions</label><label><input type="checkbox" data-washing ${order.washingConfirmed?"checked":""}> Venue can wash and return martini and whisky glasses before next service</label><p class="muted">Tick eligible lines only when sessions allow turnaround. Jugs, trays, ramekins, urns and flasks are eligible in the same hall. Different halls are ordered separately.</p></div>`:"";
  const quantities=step>=2?calculate():null;
  if(!quantities)calculate(false);
  function outputPanel(){
  const low=[];
  if(poDefaults.advisory&&step===3&&kind==="CCLG")for(const row of sessions)if(col(row).style==="Table service"&&!/reception|drinks/i.test(row.name)){
   for(const id of ["C102","C103","C104","C110s","C111s","C112s","C113s","C114s","C115s","C116s"]){
    const ratio=col(row).buffetDessert?(id==="C112s"?0.7:id==="C116s"?1.1:1):1;
    if(total(id,row)<Math.ceil(row.pax*ratio-1e-8))low.push(row.name+" · "+items[id][1]);
   }
  }
  const warehouseBlueLines=kind==="CCLG"?deliverySnapshot.filter(d=>isWarehouseBlueRoute(d.source)):[];
  const blueZoneReview=warehouseBlueLines.length?`<section class="cclg-blue-zone"><h4>Warehouse → Blue Zone Dispatch · ${warehouseBlueLines.length} item lines</h4><p>These quantities are saved with this order, stay visible for review, and appear on the internal Blue Zone sheet. No separate Warehouse PO or Word file is generated.</p>${table(["Item","Variety","Delivery hall","Quantity","Unit"],warehouseBlueLines.map(d=>`<tr><td>${esc(d.name)}</td><td>${esc(d.variety||"—")}</td><td>${esc(d.hall||"—")}</td><td class="num">${esc(d.order)}</td><td>${d.pack>1?"Crate × "+esc(d.pack):"Each"}</td></tr>`).join(""))}</section>`:"";
  const reroute=(event.cclg?.routingUpdates||[]).map(x=>esc(x.name)+" · "+esc(x.from.join(", "))+" → "+esc(x.to.join(", "))).join("<br>");
  const pendingLogistics=Object.entries({deliveryTime:"Delivery time",pickupTime:"Pickup time",deliveryAddress:"Delivery address",contactName:"Contact on the day"}).filter(([key])=>!order.logistics[key]).map(([,name])=>name);
  return (availabilityNotices.length?'<details class="notice warning cclg-availability-summary"><summary>⚠ '+availabilityNotices.length+' availability warnings · saving permitted</summary><ul>'+availabilityNotices.map(w=>'<li>'+esc(w)+'</li>').join("")+'</ul></details>':"")+
   (reroute?'<p class="notice warning">Routing changed after save. Notify Operations to replace affected lists and review revised supplier emails.<br>'+reroute+'</p>':"")+
   (pendingLogistics.length?'<p class="notice warning">Confirm before sending to supplier: '+esc(pendingLogistics.join(", "))+'. Return to Event setup to complete these details.</p>':"")+
   `<div class="cclg-preview">${blueZoneReview}${problems.some(p=>p.includes("Split-source finalisation is not enabled yet"))?'<p class="notice warning">DRAFT SPLIT-SOURCE PREVIEW · Not an issued order</p>':""}${supplierDocument(deliverySnapshot)}${venueSnapshot.length?`<details><summary>Venue-provided items · ${venueSnapshot.length} lines (excluded from PO)</summary>${table(["Item","Hall","Required"],venueSnapshot.map(d=>`<tr><td>${esc(d.name)}</td><td>${esc(d.hall)}</td><td class="num">${d.qty}</td></tr>`).join(""))}</details>`:""}</div>${low.length?"<p>Below three-course allowance: "+esc(low.join(", "))+"</p>":""}${problems.length?`<details class="cclg-problems"><summary>${problems.length} order checks</summary><ul>${problems.map(p=>{
 const id=Object.keys(items).find(k=>p==="Choose a linked product variety for "+items[k][1]||p==="Choose a classified linked product for "+items[k][1]+" in Products before finalising.");
 if(!id)return "<li>"+esc(p)+"</li>";
 return "<li>"+esc(p)+(variantCandidates(id).length?` <button type="button" data-link-product="${esc(id)}">Choose product →</button>`:' · Products → CCLG → link an available variety and confirm its supplier, then reopen the draft.')+"</li>";
}).join("")}</ul></details>`:""}`;
  }
  const body=step===0?eventSetup+reuseSettings+'<details><summary>Venue facilities</summary>'+facilities+'</details>':step===2?serviceFields+`<div class="cclg-tools"><label>Category <select data-filter>${options([["","Active items"],["*","All items"],...categories.filter(c=>singleCategory?c===kind:c!=="Ice").map(k=>[k,categoryName[k]||k])],filter)}</select></label><span>Routes apply across meals. Clear a quantity to reset.</span></div><p class="muted">${ice?"Enter ice bags by delivery hall and session. No warehouse stock count is required.":standalone?"Enter glassware quantities by session. ":glassInputs.drinksReady?(glassInputs.glassDemand?.length?"Linked Drinks PO glass counts included. ":"Current Drinks PO has no linked warehouse recipe glass demand. "):glassInputs.drinksStatus==="Needs review"?"Linked Drinks PO is out of date. Refresh its planning details before relying on glass quantities. ":glassInputs.drinksStatus==="Cancelled"?"Linked Drinks PO was cancelled. Confirm manual glass quantities. ":"No linked Drinks PO. Enter any cocktail or mocktail glassware you need. "}${ice?"":mealMatrix?"Reusable lines appear at first use. Edit all meal quantities in Combined PO.":""}</p>`+receipt()+quantities:
   '<div class="meal-review"><strong data-progress-summary></strong><button type="button" data-review-next>Review next</button></div>'+quantities+
   '<div data-order-output>'+outputPanel()+'</div>';
  const advisory=step===2&&availabilityNotices.length?'<details class="notice warning cclg-availability-summary"><summary>⚠ '+availabilityNotices.length+' availability warnings · saving permitted</summary><ul>'+availabilityNotices.map(w=>'<li>'+esc(w)+'</li>').join("")+'</ul></details>':"";
  const page=(attr,label,active)=>'<button type="button" '+attr+(active?' aria-current="step"':'')+'>'+esc(label)+'</button>';
  const nav=page('data-step="0"','Event',step===0)+sessions.map((meal,j)=>page('data-meal="'+j+'"',meal.name,step===2&&i===j)).join("")+page('data-step="3"','Combined PO',step===3);
  const printRoutes=[...new Set((savedOrder?.deliveries||[]).filter(x=>x.source!=="Venue provided"&&(kind!=="CCLG"||!isWarehouseBlueRoute(x.source))).map(x=>x.source))];
  const printChoice=printRoutes.length>1?`<label>Print location <select data-print-route>${options([["","All locations (internal copy)"],...printRoutes.map(x=>[x,x])],"")}</select></label>`:"";
  const canEmail=!!reviewEmail&&printRoutes.some(source=>!isWarehouseBlueRoute(source));
  const savedActions=savedOrder?'<p class="muted">Saved PO actions use the confirmed saved version, not unsaved changes.</p>':'';
  const buttons=`<div class="cclg-actions"><button type="button" data-sheet-preview="${esc(event.id)}">Event Sheet preview</button><button type="button" data-save>Save draft</button>${step>0?'<button type="button" data-back>‹ Previous</button>':""}${step===2?'<button type="button" data-meal-confirm></button>':""}${step<3?`<button type="button" class="primary" data-next>Next ›</button>`:`${printRoutes.length?printChoice+'<button type="button" data-saved-print>Print saved PO</button>':""}${canEmail?'<button type="button" data-review-email>Review PO email</button>':""}<button type="button" class="primary" data-final>Save PO</button>`}</div>${step===3?savedActions:""}`;
  const linkedExtras=(event.financeExtraDemand||[]).filter(x=>x.target===kind);
  const customEditor=linkedExtras.filter(x=>x.custom).map(x=>{
   const added=order.customLines.find(l=>l.extraId===x.extraId);
   if(added)return '<tr><td>'+esc(added.name)+'</td><td>'+esc(added.category)+'</td><td>'+esc(added.qty)+" "+esc(added.unit)+'</td><td>'+esc(added.hall)+'</td><td>'+esc(added.source)+'</td><td>'+(event.cclg?.finalised?"Saved":'<button type="button" data-remove-finance="'+esc(x.extraId)+'">Remove</button>')+'</td></tr>';
   return '<tr data-finance-review="'+esc(x.extraId)+'"><td>'+esc(x.name)+'</td><td>'+esc(x.category)+'</td><td><input data-finance-field="qty" type="number" min="1" max="1000000" value="'+esc(x.quantity)+'" aria-label="Custom quantity"><input data-finance-field="unit" maxlength="24" placeholder="Unit" aria-label="Purchase unit"></td><td><select data-finance-field="hall" aria-label="Delivery hall">'+options([["","Select hall"],...[...new Set(sessions.map(hall).filter(Boolean))].map(h=>[h,h])],"")+'</select></td><td><select data-finance-field="source" aria-label="Supplier">'+options([["","Choose supplier"],...supplierNames.filter(n=>!isWarehouseBlueRoute(n)).map(n=>[n,n])],"")+'</select></td><td>'+(event.cclg?.finalised?"Amendment required":'<button type="button" data-add-finance="'+esc(x.extraId)+'">Review &amp; add</button>')+'</td></tr>';
  }).join("");
  const orphaned=order.customLines.filter(l=>!linkedExtras.some(x=>x.extraId===l.extraId)).map(l=>'<tr><td>'+esc(l.name)+'</td><td>'+esc(l.category)+'</td><td>'+esc(l.qty)+" "+esc(l.unit)+'</td><td>'+esc(l.hall)+'</td><td>'+esc(l.source)+'</td><td>Source extra changed / unavailable'+(event.cclg?.finalised?"":' <button type="button" data-remove-finance="'+esc(l.extraId)+'">Remove</button>')+'</td></tr>').join("");
  const customPanel=customEditor||orphaned?'<details open><summary>Custom / combined products</summary>'+table(["Item","Category","Qty / unit","Hall","Supplier",""],customEditor+orphaned)+'</details>':"";
  const extraReview=linkedExtras.length?'<details open><summary>Post-contract additions · review</summary>'+table(["Item","Category","Qty","Status"],linkedExtras.map(x=>"<tr><td>"+esc(x.name)+"</td><td>"+esc(x.category||kind)+"</td><td>"+esc(x.quantity)+"</td><td>"+esc(x.status)+(x.custom?" · Custom item requires review":"")+"</td></tr>").join(""))+'</details>':"";
  show(title,`<div id="cclg-work"><header class="cclg-event"><div><p><strong>${esc(event.no||event.reference||"—")}</strong></p><h3 title="${esc(event.title||"")}">${esc(venue?.name||"Venue not set")}</h3><p>${esc(event.date)}</p></div><span class="badge blue">${standalone?"Standalone order":"From Weekly Planning"}</span></header>${step===0||step===3?extraReview+customPanel:""}<div class="cclg-layout"><nav class="meal-track" aria-label="${esc(kind)} purchase order steps">${nav}</nav><section class="cclg-panel" aria-label="${esc(heading)}"><h3>${esc(heading)}</h3>${advisory}${body}<p role="status" class="cclg-status"></p>${buttons}</section></div></div>`);
  const root=host("cclg-work");
  if(poDefaults.navigation==="wizard")root.querySelectorAll(".meal-track button").forEach((b,j)=>b.textContent=(j+1)+" · "+b.textContent);
  refreshProgress(root);
  const status=root.querySelector('[role="status"]');
  if(poDefaults.navigation==="workbench")for(const panel of root.querySelectorAll(".cclg-availability-summary,.cclg-problems"))panel.open=true;
  // Comparative quote creation removed; existing saved offer details remain protected.
  const update=t=>{
   if(t.hasAttribute("data-default-supplier")){defaultSupplier=t.value;order.defaultSupplier=t.value;return;}
   if(t.hasAttribute("data-category-variety"))return;
   if(t.hasAttribute("data-variety-choice")){const line=t.dataset.extraKey?extraLine(t.dataset.extraKey):order.lines[t.dataset.id];if(line)line.variety=t.value;return;}
   if(t.hasAttribute("data-finance-field"))return;
   if(t.hasAttribute("data-extra-base")){
    const extra=extraLine(t.dataset.extraBase),id=t.value;
    if(!extra||id&&items[id]?.[0]!==extra.category)return;
    extra.baseId=id;extra.qty={};extra.sku=id&&!typedCCLGItem(id)?order.lines[id]?.sku||"":"";if(typedCCLGItem(id))extra.variety="";extra.source="";extra.autoRoute=true;
    extra.reuse=false;
   }else if(t.hasAttribute("data-extra-qty")){
    const extra=extraLine(t.dataset.extraKey),session=t.dataset.extraSession||sessions[sessionIndex]?.name;
    if(!extra||!session)return;
    if(t.value==="")delete extra.qty[session];else extra.qty[session]=Number(t.value);
   }else if(t.dataset.extraLine){
    const extra=extraLine(t.dataset.extraKey);if(!extra)return;
    if(t.dataset.extraLine==="source"){extra.autoRoute=t.value===auto;if(!extra.autoRoute)extra.source=t.value;}
    else if(t.dataset.extraLine==="sku"&&typedCCLGItem(extra.baseId))setTypedProduct(extra.baseId,extra,t.value);
    else extra[t.dataset.extraLine]=t.type==="checkbox"?t.checked:t.value;
   }else if(t.hasAttribute("data-logistics"))order.logistics[t.dataset.logistics]=t.value;
   else if(t.hasAttribute("data-filter"))filter=t.value;
   else if(t.hasAttribute("data-washing")){
    order.washingConfirmed=t.checked;
    for(const id of ["G110","G111"])if(order.lines[id])order.lines[id].reuse=false;
    for(const x of order.extraLines)if(["G110","G111"].includes(x.baseId))x.reuse=false;
   }
   else if(t.hasAttribute("data-reuse-service"))order.reuseService=t.checked;
   else if(t.dataset.line){
    const line=order.lines[t.dataset.id];
    if(t.dataset.line==="sku"){
     if(typedCCLGItem(t.dataset.id))setTypedProduct(t.dataset.id,line,t.value);else {line.sku=t.value;line.variety="";}
    }else if(t.dataset.line==="source"){
     line.autoRoute=t.value===auto;
     if(!line.autoRoute)line.source=t.value;
    }else line[t.dataset.line]=t.type==="checkbox"?t.checked:t.value;
   }else{
    const settings=col(sessions[Number(t.dataset.i)]);
    if(t.dataset.qty){if(t.value==="")delete settings.qty[t.dataset.qty];else settings.qty[t.dataset.qty]=Number(t.value);}
    else if(t.dataset.p){
     const key=t.dataset.p;
     if(t.hasAttribute("data-choice")){
      settings.choiceReview||={};
      if(t.value==="")delete settings.choiceReview[key];else settings.choiceReview[key]=t.value==="yes";
      if(quantityChoiceKeys.includes(key)){if(t.value!=="yes")settings[key]=0;}else settings[key]=t.value==="yes";
     }else{
      if(key==="style"&&settings.style!==t.value&&mealMatrix){settings.choiceReview={};}
      settings[key]=t.type==="checkbox"?t.checked:t.type==="number"?(t.value===""?undefined:Number(t.value)):t.value;
     }
     if(t.dataset.p==="thaliType"){settings.katori=defaultKatoriPerThali(t.value);if(order.lines.THALI){order.lines.THALI.sku="";order.lines.THALI.variety=t.value;}}
    }
   }
  };
  const valid=()=>{
   const invalid=[...root.querySelectorAll("input, select")].find(t=>!t.checkValidity());
   if(!invalid)return true;
   invalid.reportValidity();return false;
  };
  const isText=t=>t.tagName==="TEXTAREA"||t.tagName==="INPUT"&&t.type!=="checkbox";
  // Update every visible subtotal without replacing focused inputs.
  // Preserve session-wise overrides, same-hall reuse and crate rounding.
  function updateLiveTotals(){
   const summaries=calculate(false);
   for(const [id] of rows){
    const summary=root.querySelector('[data-summary="'+id+'"]');
    const note=summary?.closest?.("tr")?.querySelector(".reuse-note");
    if(note)note.outerHTML=reuseInfo(id,order.lines[id],occupiedCells(id,order.lines[id]),new Set()).label;
    if(summary)summary.textContent=summaries.get(id)??"—";
    const required=root.querySelector('[data-required="'+id+'"]');
    if(required)required.textContent=String(sessions.reduce((n,meal)=>n+total(id,meal),0));
    for(const [j,meal] of sessions.entries()){
     const input=root.querySelector('[data-qty="'+id+'"][data-i="'+j+'"]');
     if(input){
      const q=quantityCellState(recommended(id,meal),col(meal).qty[id]);
      paintQuantityCell(input,q.mode==="manual");
      input.title=meal.name+" · calculated: "+recommended(id,meal)+" · clear to reset";
      // Do not interrupt typing a replacement or a temporarily blank quantity.
      if(input!==root.ownerDocument?.activeElement)input.value=String(q.value);
     }
    }
   }
   for(const extra of order.extraLines){
    const summary=root.querySelector('[data-extra-summary="'+extra.key+'"]');
    const note=summary?.closest?.("tr")?.querySelector(".reuse-note");
    if(note)note.outerHTML=reuseInfo(extra.baseId,extra,occupiedCells(extra.baseId,extra),new Set()).label;
    if(summary)summary.textContent=summaries.get(extra.key)??"—";
    const required=root.querySelector('[data-extra-required="'+extra.key+'"]');
    if(required)required.textContent=String(sessions.reduce((n,meal)=>n+(Number(extra.qty?.[meal.name])||0),0));
   }
   if(step===3){
    const panel=root.querySelector("[data-order-output]");
    if(panel)panel.innerHTML=outputPanel();
   }
   refreshProgress(root);
   const explanation=root.querySelector("#active-cclg-receipt");
   if(explanation&&receiptId)explanation.outerHTML=receipt();
  }
  root.oninput=({target:t})=>{
   if(!isText(t)||!t.checkValidity())return;
   update(t);
   if(t.dataset.qty)paintQuantityCell(t,t.value!=="");
   if(t.dataset.qty||t.hasAttribute("data-extra-qty")||["hall","tables","katori","white","colour","bowlFork"].includes(t.dataset.p))updateLiveTotals();else refreshProgress(root);
  };
  root.onfocusout=({target:t})=>{
   if(!t.dataset?.qty)return;
   const meal=sessions[Number(t.dataset.i)];
   if(!meal)return;
   const q=quantityCellState(recommended(t.dataset.qty,meal),col(meal).qty[t.dataset.qty]);
   t.value=String(q.value);paintQuantityCell(t,q.mode==="manual");
  };
  root.onchange=({target:t})=>{
   if(!busy&&t.dataset.logistics==="floorArrival"){
    update(t);
    const next=deliveryLimit(event.date,t.value),l=order.logistics;
    if(next&&(!l.deliveryTime||!proposedDelivery||l.deliveryDate===proposedDelivery.date&&l.deliveryTime===proposedDelivery.time)){
     l.deliveryDate=next.date;l.deliveryTime=next.time;
    }
    if(!next&&proposedDelivery&&l.deliveryDate===proposedDelivery.date&&l.deliveryTime===proposedDelivery.time){
     l.deliveryDate=event.date;l.deliveryTime="";
    }
    proposedDelivery=next;render();return;
   }
   if(!busy&&t.hasAttribute("data-variety-choice")&&t.checkValidity()){
    const line=t.dataset.extraKey?extraLine(t.dataset.extraKey):order.lines[t.dataset.id];if(!line)return;
    const id=t.dataset.extraKey?line.baseId:t.dataset.id,name=items[id]?.[1],value=t.value.trim();
    const exact=variantCandidates(id).filter(p=>cclgVariantLabel(p,name).toLowerCase()===value.toLowerCase()||String(p.name).toLowerCase()===value.toLowerCase());
    if(value&&exact.length===1){line.sku=String(exact[0].id);line.variety=t.dataset.extraKey?value:"";}else {line.variety=value;if(id==="THALI"||id==="KATORI")line.sku="";}
    updateLiveTotals();return;
   }
   if(busy||isText(t)||t.hasAttribute("data-finance-field")||t.hasAttribute("data-print-route")||!valid())return;
   update(t);
   render(t.hasAttribute("data-extra-base")?'[data-extra-base="'+t.dataset.extraBase+'"]':
    t.dataset.extraLine?'[data-extra-key="'+t.dataset.extraKey+'"][data-extra-line="'+t.dataset.extraLine+'"]':
    t.dataset.id?'[data-id="'+t.dataset.id+'"][data-line="'+t.dataset.line+'"]':
    t.dataset.p?'[data-p="'+t.dataset.p+'"]':t.hasAttribute("data-filter")?"[data-filter]":"[data-reuse-service]");
  };
  root.onclick=async ev=>{
   const t=ev.target.closest("button");
   if(!t||busy)return;
   if(t.dataset.linkProduct){
    const id=t.dataset.linkProduct;step=3;filter=items[id][0];render('[data-line="sku"][data-id="'+id+'"]');return;
   }
   if(t.hasAttribute("data-add-finance")){
    if(event.cclg?.finalised){status.textContent="Review an amendment to the saved order first.";return;}
    const x=linkedExtras.find(r=>r.extraId===t.dataset.addFinance),row=t.closest("[data-finance-review]");if(!x||!row||order.customLines.some(l=>l.extraId===x.extraId))return;
    const value=k=>row.querySelector('[data-finance-field="'+k+'"]').value;
    try{const line={extraId:x.extraId,extraRevision:x.revision,category:x.category,name:x.name,qty:Number(value("qty")),unit:value("unit"),hall:value("hall"),source:value("source")};
     if(x.status!=="Confirmed"&&!confirm("This extra is provisional. Add it to the PO draft for review?"))return;
     order.customLines=cleanFinanceCustomLines([...order.customLines,line],kind);render();
    }catch(e){errorPopup(e,status);}return;
   }
   if(t.hasAttribute("data-remove-finance")){if(!event.cclg?.finalised){order.customLines=order.customLines.filter(l=>l.extraId!==t.dataset.removeFinance);render();}return;}
   if(!valid())return;
   if(t.hasAttribute("data-apply-delivery")){if(proposedDelivery&&!order.logistics.deliveryTime){order.logistics.deliveryDate=proposedDelivery.date;order.logistics.deliveryTime=proposedDelivery.time;render();}return;}
   if(t.hasAttribute("data-apply-drinks-tables")){const row=sessions[Number(t.dataset.applyDrinksTables)],ref=row&&cclgTableReference(event,row);if(ref?.source==="Drinks PO"&&confirm("Apply the current Drinks PO table count to this draft? Manual quantities are retained.")){col(row).tables=ref.drinks;render();}return;}
   if(t.hasAttribute("data-apply-floor-basis")){const row=sessions[Number(t.dataset.applyFloorBasis)],f=event.cclgInputs?.floorBasis?.find(x=>x.session===row?.name&&x.complete&&x.hasLayout);if(f&&confirm("Apply the saved floor plan table count to this draft? Review calculated quantities before saving. Manual quantities are retained.")){col(row).tables=f.tables;render();}return;}
   if(t.hasAttribute("data-apply-category")){const category=t.dataset.applyCategory,v=t.parentElement.querySelector("[data-category-variety]").value.trim();for(const [id,row] of rows)if(row[0]===category&&!typedCCLGItem(id))order.lines[id].variety=v;for(const line of order.extraLines)if(line.category===category&&!typedCCLGItem(line.baseId))line.variety=v;render();return;}
   if(t.hasAttribute("data-add-category")){
    const category=t.dataset.addCategory;
    if(!categories.includes(category)||singleCategory&&category!==kind||!singleCategory&&category==="Ice")return;
    if(order.extraLines.length>=100){status.textContent="Maximum 100 additional variety rows.";return;}
    const key=extraNextKey();
    order.extraLines.push({key,category,baseId:ice?"IC10":"",variety:"",source:ice?assignedSupplier||"":"",sku:"",autoRoute:!ice,reuse:false,qty:{}});
    filter=category;render('[data-extra-base="'+key+'"]');return;
   }
   if(t.hasAttribute("data-remove-extra")){
    order.extraLines=order.extraLines.filter(x=>x.key!==t.dataset.removeExtra);
    render();return;
   }
   if(t.hasAttribute("data-receipt")){receiptId=receiptId===t.dataset.receipt?"":t.dataset.receipt;render('[data-receipt="'+t.dataset.receipt+'"]');return;}
   const visit=j=>{
    sessionIndex=Math.max(0,Math.min(j,sessions.length-1));
    step=j<0?0:j>=sessions.length?3:2;filter="*";receiptId="";
    render('[aria-current="step"]');
    host("cclg-work")?.querySelector('[aria-current="step"]')?.scrollIntoView({block:"nearest",inline:"nearest"});
   };
   if(t.hasAttribute("data-meal"))return visit(Number(t.dataset.meal));
   if(t.hasAttribute("data-step"))return visit(t.dataset.step==="0"?-1:sessions.length);
   if(t.hasAttribute("data-next"))return visit(step===0?0:i+1);
   if(t.hasAttribute("data-back"))return visit(step===3?sessions.length-1:i-1);
   if(t.hasAttribute("data-review-next")){
    const j=sessions.findIndex(row=>statusFor(row)!=="done");
    if(j>=0)return visit(j);
    const input=root.querySelector('[aria-invalid="true"]');
    if(input){input.focus();input.scrollIntoView({block:"center"});}
    status.textContent=problems[0]||"All meals reviewed.";return;
   }
   if(t.hasAttribute("data-meal-confirm")){
    if(statusFor(s)==="missing"){
     root.querySelector('[aria-invalid="true"]')?.focus();status.textContent="Complete highlighted fields first.";return;
    }
    reviewed.set(s,stamp(s));visit(i+1);return;
   }
   if(t.hasAttribute("data-saved-print")){
    if(!savedOrder)return;
    const route=root.querySelector("[data-print-route]")?.value||"";
    host("print-area").innerHTML=renderCCLGPrintDocument({kind,event:{...event,no:savedNumber},venue,order:savedOrder,source:route});
    window.print();return;
   }
   if(t.hasAttribute("data-review-email")){if(savedOrder&&reviewEmail)await reviewEmail();return;}
   if(!t.matches("[data-save],[data-final]"))return;
   const issue=confirmPODelivery(event,order.logistics,msg=>window.confirm(msg));
   if(issue){
    step=0;render();const setup=host("cclg-work");
    setup.querySelector('[role="status"]').textContent=issue;
    (setup.querySelector('[aria-invalid=true]')||setup.querySelector('[data-logistics=deliveryTime]'))?.focus();return;
   }
   if(t.hasAttribute("data-final")){
    const j=sessions.findIndex(row=>statusFor(row)!=="done");
    if(j>=0){visit(j);const panel=host("cclg-work");panel.querySelector('[role="status"]').textContent="Confirm this meal before finalising.";panel.querySelector('[aria-invalid="true"]')?.focus();return;}
   }
   calculate(false);
   if(problems.some(p=>p.includes("Split-source finalisation is not enabled yet"))){status.textContent="Split-source preview only. Existing saved order is unchanged. Resolve split routes before saving.";return;}
   if(!t.hasAttribute("data-save")&&order.customLines.some(l=>!linkedExtras.some(x=>x.extraId===l.extraId&&x.revision===l.extraRevision&&x.status==="Confirmed"))){status.textContent="Confirm the current client-approved finance extras before finalising.";return;}
   if(!t.hasAttribute("data-save")&&(problems.length||!deliverySnapshot.length&&!venueSnapshot.length)){root.querySelector('[aria-invalid=true]')?.focus();status.textContent=problems[0]||"No warehouse or supplier quantities to order.";return;}
   const splitRequested=[...Object.entries(order.lines).map(([id,line])=>({id,line})),...order.extraLines.filter(l=>l.baseId).map(line=>({id:line.baseId,line}))].some(({id,line})=>line.autoRoute&&routeDecision(id,line).mixed);
   if(splitRequested&&t.hasAttribute("data-save")){status.textContent="Split routes require Finalise so the server can verify all deliveries. Draft save has not changed the order.";return;}
   busy=true;t.disabled=true;
   try{
    const saveLine=(id,line)=>{const {hallRoutes,...rest}=line;const d=id&&line.autoRoute?routeDecision(id,line):null;return {...rest,source:id?effective(id,line)||"":"",...(d?.mixed?{hallRoutes:d.routes}:{})};};
    const payload=cleanOrder({...order,defaultSupplier,reviewedMeals:sessions.filter(row=>statusFor(row)==="done").map(row=>row.name),
     lines:Object.fromEntries(Object.entries(order.lines).map(([id,line])=>[id,saveLine(id,line)])),
     extraLines:order.extraLines.map(x=>saveLine(x.baseId,x))
    },kind);
    if(t.hasAttribute("data-final")){
     if(kind==="CCLG"&&quoteSelections.size&&!order.finalised){
      if(splitRequested)throw Error("Reviewed supplier packs require a non-split CCLG order.");
      const seen=new Set();
      payload.deliveries=deliverySnapshot.map(d=>{
       const k=cclgDeliveryKey(d),selection=quoteSelections.get(k);if(!selection)return d;
       seen.add(k);
       const line=d.lineKey?payload.extraLines.find(x=>x.key===d.lineKey):payload.lines[d.id];
       return reviewedDelivery(d,line,supplierCatalogue,event.date,selection);
      });
      if([...quoteSelections.keys()].some(k=>!seen.has(k)))throw Error("Supplier delivery changed. Clear or review the selected offer.");
     }else if(order.finalised&&(order.deliveries||[]).some(d=>d.supplierOffer)){
      const saved=new Map(order.deliveries.map(d=>[cclgDeliveryKey(d),d]));
      payload.deliveries=deliverySnapshot.map(d=>{
       const prior=saved.get(cclgDeliveryKey(d));
       if(prior?.supplierOffer){if(prior.qty!==d.qty)throw Error("Review an amendment to change a saved supplier offer.");return prior;}
       return d;
      });
      if(order.deliveries.some(d=>d.supplierOffer&&!payload.deliveries.some(x=>cclgDeliveryKey(x)===cclgDeliveryKey(d))))throw Error("Review an amendment to remove a saved supplier offer.");
     }else payload.deliveries=deliverySnapshot;
     payload.finalised=true;
     payload.linkedGlassSkus=(glassInputs.glassDemand||[]).map(d=>d.id).filter(sku=>deliverySnapshot.some(d=>{
      const line=d.lineKey?payload.extraLines.find(x=>x.key===d.lineKey):payload.lines[d.id];
      return line?.sku===sku;
     }));
    }
    const result=await save(cleanOrder(payload,kind));
    if(result===false)status.textContent="Save not confirmed. Keep this draft open, check the error and retry only after resolving it.";
    else {const confirmed=result?.order||payload;Object.assign(order,structuredClone(confirmed));savedNumber=result?.number||savedNumber;savedOrder=confirmed.finalised?structuredClone(confirmed):null;if(t.hasAttribute("data-final"))step=3;render();const note=host("cclg-work")?.querySelector('[role="status"]');if(note)note.textContent=confirmed.finalised?"PO saved. Print or review supplier email below.":"Draft saved."; }
   }catch(e){errorPopup(e,status);}
   finally{busy=false;t.disabled=false;}
  };
  if(focus)root.querySelector(focus)?.focus({preventScroll:true});
 }
 render();
}
