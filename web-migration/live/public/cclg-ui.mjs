import {cleanOrder,deliveryRows,items,rules,cclgQuantity,cclgFacilities,venueFacility,suggestedRoute,reuseWithinHall,unitRoute,venueRoute,defaultCCLGLogistics,renderCCLGPrintDocument} from "./cclg-engine.mjs";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const options=(values,current)=>values.map(([value,label,disabled])=>`<option value="${esc(value)}"${value===current?" selected":""}${disabled?" disabled":""}>${esc(label)}</option>`).join("");
const patterns=[/high.?ball|hi.?ball|slim.?jim/i,/white wine/i,/red wine/i,/champagne|flute/i,/lassi/i,/coupe/i,/rock/i,/mule/i,/hurricane/i,/sling/i,/martini/i,/whisk/i,/shot/i,/pint/i];
const stages=["Event setup","Service choices","Edit quantities","Review & save"];
const categories=["Cutlery","Crockery","Linen","Glass Ware","Service Gears","Coffee/Tea","Furniture","Warehouse"];
const categoryName={ "Glass Ware":"Glassware","Service Gears":"Service equipment","Coffee/Tea":"Tea & coffee" };
const auto="__venue_profile__";
export function openCCLG({event,venue,products,equipmentProducts=[],suppliers,locations,formulaRules={},show,host,save,close,standalone=false,kind="CCLG"}){
 const linen=kind==="Linen",title="Build "+kind+" PO";
 const order=cleanOrder(event.cclg,kind)||{sessions:{},lines:{},reuseService:true};
 order.logistics=defaultCCLGLogistics(event,venue,order.logistics);
 const sessions=event.sessions,glassInputs=linen?{}:event.cclgInputs||{};
 if(!sessions.length){
  show(title,'<p class="notice warning">Add a meal session to this event in Weekly Planning before building its CCLG order.</p>');
  return;
 }
 const supplierNames=[...new Set((suppliers||[]).map(v=>String(v.name||"").trim()).filter(v=>v&&v!==unitRoute&&v!==venueRoute&&!/^suppliers?$/i.test(v)))];
 const sourceList=[unitRoute,...supplierNames,venueRoute];
 for(const s of sessions){
  const settings=order.sessions[s.name]||={style:"Buffet",hall:"",qty:{}};
  if(settings.tables==null)settings.tables=glassInputs.tables?.[s.name]??(Number(event.calc?.tables)||Math.ceil(s.pax/(Number(event.calc?.guestsPerTable)||12)));
 }
 const rows=categories.filter(c=>!linen||c==="Linen").flatMap(category=>Object.entries(items).filter(([,row])=>row[0]===category));
 for(const [id,[cat,,varieties,reusable]] of rows){
  if(order.lines[id])continue;
  const isGlass=cat==="Glass Ware",matchPattern=patterns[Number(id.slice(1))-100],matches=isGlass?products.filter(p=>matchPattern?.test(p.name)):[];
  order.lines[id]={source:"",autoRoute:true,variety:varieties.split(",")[0],sku:matches[0]?.id||"",reuse:reusable};
 }
 const assignedGlassSkus=new Set(),linkedGlassSkus=new Set((glassInputs.glassDemand||[]).map(d=>d.id));
 for(const [id,[category]] of rows){
  const line=order.lines[id];
  if(line.autoRoute===undefined&&!line.source)line.autoRoute=true;
  // This formerly required an exposed Product/variety field. Match the appropriate
  // Products SKU internally so crate size and linked Drinks counts still work.
  if(category==="Glass Ware"){
   const matchPattern=patterns[Number(id.slice(1))-100];
   const candidates=products.filter(p=>matchPattern?.test(p.name));
   const current=products.find(p=>p.id===line.sku);
   const keepCurrent=current&&(!candidates.length||matchPattern?.test(current.name))&&!assignedGlassSkus.has(current.id);
   const match=(keepCurrent?current:null)||
    candidates.find(p=>linkedGlassSkus.has(p.id)&&!assignedGlassSkus.has(p.id))||
    candidates.find(p=>!assignedGlassSkus.has(p.id));
   line.sku=match?.id||"";
   if(line.sku)assignedGlassSkus.add(line.sku);
  }
 }
 let receiptId="",filter=linen?"*":"",preview="",problems=[],deliverySnapshot=[],venueSnapshot=[],step=0,sessionIndex=0,busy=false;
 const logisticsField=(name,label,type="text",hint="")=>`<label>${esc(label)}<input data-logistics="${name}" type="${type}" value="${esc(order.logistics[name]||"")}" ${type==="text"?'maxlength="'+(name==="deliveryAddress"||name==="instructions"?350:name==="contactName"?100:40)+'"':""} ${hint?'placeholder="'+esc(hint)+'"':""}></label>`;
 const logisticsEditor=()=>`<section class="cclg-logistics"><h4>Delivery & pickup details</h4><div class="cclg-logistics-grid">
 ${logisticsField("deliveryDate","Delivery date","date")}${logisticsField("deliveryTime","Delivery time","time")}
 ${logisticsField("pickupDate","Pickup date","date")}${logisticsField("pickupTime","Pickup time · closing / carriages","time")}
 ${logisticsField("deliveryAddress","Venue delivery address","text","Venue address or delivery entrance")}
 ${logisticsField("contactName","Contact on the day")}${logisticsField("contactPhone","Contact telephone","tel")}
 ${logisticsField("instructions","Delivery / pickup instructions","text","Access, loading, collection notes")}
 </div><p class="muted">Editable. Pickup is suggested from Final Carriages or Bar Close when recorded; check actual collection arrangements with the venue and supplier.</p></section>`;
 const supplierDocument=lines=>renderCCLGPrintDocument({kind,event,venue,order:{...order,deliveries:lines}});

 const col=(s)=>order.sessions[s.name];
 const hall=s=>col(s).hall||s.hall||event.hall||venue?.name||"";
 const table=(heads,body)=>`<div class="grid"><table><thead><tr>${heads.map(h=>"<th>"+esc(h)+"</th>").join("")}</tr></thead><tbody>${body}</tbody></table></div>`;
 const field=(i,p,v,type="number")=>`<input aria-label="${esc(p)}" data-i="${i}" data-p="${p}" type="${type}" ${type==="number"?'min="0" max="1000000" step="1"':'maxlength="65"'} value="${esc(v)}">`;
 const check=(i,p,label,v)=>`<label><input type="checkbox" data-i="${i}" data-p="${p}" ${v?"checked":""}>${esc(label)}</label>`;
 const effective=(id,line)=>{
  if(!line.autoRoute)return line.source;
  const candidate=suggestedRoute(id,event,venue,line);
  const assigned=linen?(event.bookings?.Linen?.supplier||event.bookings?.CCG?.supplier):event.bookings?.CCG?.supplier;
  return candidate||assigned||unitRoute;
 };
 function recommended(id,s){
  const c=col(s);
  const line=order.lines[id];
  const drink=glassInputs.glassDemand?.find(d=>d.id===line.sku);
  return cclgQuantity(id,s,c,formulaRules).quantity+(drink?.sessions?.[s.name]||0);
 }
 const total=(id,s)=>col(s).qty[id]??recommended(id,s);
 function calculate(includeRows=true){
  const output=[],groups=new Map(),issues=new Set();
  const summaries=new Map(),candidateRows=new Map();
  deliverySnapshot=[];venueSnapshot=[];
  for(const d of glassInputs.glassDemand||[])if(!Object.values(order.lines).some(l=>l.sku===d.id))issues.add("Match Drinks PO glass "+(products.find(p=>p.id===d.id)?.name||d.id)+" to a glass row.");

  for(const [id,[category,name,varieties,reusable]] of rows){
   const line=order.lines[id],glass=category==="Glass Ware",typed=id==="THALI"||id==="KATORI",product=(glass?products:typed?equipmentProducts:[]).find(p=>p.id===line.sku);
   // Known glass SKUs order in their crate size; unknown/loose sizes order by each.
   // Never interrupt PO creation or display a crate-size warning.
   const pack=glass&&Number.isSafeInteger(product?.pack)&&product.pack>1?product.pack:1;
   const counts=sessions.map(s=>({qty:total(id,s),hall:hall(s)}));
   const active=counts.some(c=>c.qty>0);
   const route=effective(id,line),provided=route===venueRoute;
   const deliveries=deliveryRows(counts,provided?1:pack,reuseWithinHall(id,line,order));
   const source=route||unitRoute;
   if(active&&!route)issues.add("Choose a route for "+name+".");

   if(active&&typed&&!line.sku&&!String(line.variety||"").trim())issues.add("Choose or specify the "+(id==="THALI"?"Thali plate":"Katori")+" type before ordering.");
   for(const d of deliveries){
    if(!d.hall)issues.add("Enter the delivery hall.");
    if(provided){venueSnapshot.push({hall:d.hall,name:product?.name||name,qty:d.qty});continue;}
    if(route&&d.order!==null)deliverySnapshot.push({id,hall:d.hall,name:product?.name||name,variety:line.variety,source,qty:d.qty,pack,order:d.order});
    const loc=source+" · "+d.hall;
    if(!groups.has(loc))groups.set(loc,[]);
    groups.get(loc).push([product?.name||name,line.variety,d.qty,glass?(pack>1?d.order+" crate(s) × "+pack:d.order+" each"):d.order]);
   }
   const summary=provided?(active?"Venue provided":"—"):deliveries.reduce((sum,d)=>sum+(d.order||0),0)+(glass?(pack>1?" crates":" each"):"");
   summaries.set(id,summary);
   if(!includeRows||(filter&&filter!=="*"&&filter!==category)||(filter===""&&!active&&!linen))continue;
   const available=locations?(glass?product?.locations||[]:typed&&product?.locations?.length?product.locations:locations[id]||[]):sourceList;
   const qty=col(sessions[sessionIndex]).qty[id],s=sessions[sessionIndex];
   const supplierChoices=[...new Set([unitRoute,...supplierNames,...(route===venueRoute?[venueRoute]:[]),...(route&&!sourceList.includes(route)?[route]:[]),...(line.source&&!sourceList.includes(line.source)?[line.source]:[])])];
   // Show the complete supplier list. Do not offer unavailable mapped locations
   // for an item when Product availability has specified the allowed sources.
   const routeOptions=supplierChoices.map(v=>[v,v,available.length>0&&!available.includes(v)&&v!==route&&v!==venueRoute]);
   const typedChoices=typed?equipmentProducts.filter(p=>new RegExp("\\b"+(id==="THALI"?"thali":"katori")+"\\b","i").test(p.name)&&!/^\s*(thali|katori)\s*$/i.test(p.name)):[];
   const typedSelector=typed?`<select data-id="${id}" data-line="sku" aria-label="${esc(name+" type")}">${options([["","Specify type below or select Product SKU"],...typedChoices.map(p=>[p.id,p.name])],line.sku)}</select>`:"";
   const detail=typed?typedSelector+`<input aria-label="${esc(name+" other type")}" data-id="${id}" data-line="variety" value="${esc(line.variety)}" maxlength="120" placeholder="Other type / colour / size">`:
    linen?`<input aria-label="${esc(name+" style or colour")}" data-id="${id}" data-line="variety" value="${esc(line.variety)}" maxlength="120" placeholder="Style / colour (optional)">`:"";
   if(!candidateRows.has(category))candidateRows.set(category,[]);
   candidateRows.get(category).push(`<tr><td><strong>${esc(name)}</strong> <small>${esc(id)}</small><button type="button" class="quiet" data-receipt="${id}" aria-label="Why this quantity for ${esc(name)}?" title="Why this quantity?">ⓘ</button>${detail?`<div class="cclg-inline-detail">${detail}</div>`:""}</td><td><select aria-label="${esc(name+" route")}" data-id="${id}" data-line="source">${options(routeOptions,route)}</select></td><td class="num"><input aria-label="${esc(name+" "+s.name+" quantity")}" type="number" min="0" max="1000000" step="1" data-i="${sessionIndex}" data-qty="${id}" placeholder="${recommended(id,s)}" value="${qty??""}"></td><td class="num" data-summary="${id}">${esc(summary)}</td><td class="cclg-reuse">${reusable||glass?`<input type="checkbox" aria-label="${esc("Reuse "+name+" in the same hall")}" data-id="${id}" data-line="reuse" ${line.reuse?"checked":""} ${order.reuseService?"":"disabled"}>`:"—"}</td></tr>`);
  }
  preview=[...groups].map(([loc,lines])=>"<section><h3>"+esc(loc)+"</h3>"+table(["Item","Variety","Required","Order"],lines.map(l=>"<tr>"+l.map(v=>"<td>"+esc(v)+"</td>").join("")+"</tr>").join(""))+"</section>").join("");
  problems=[...issues];
  if(!includeRows)return summaries;
  const head=["Item","Route","Session qty","Order total","Reuse"];
  for(const [category,list] of candidateRows)output.push(`<tbody><tr class="cclg-category"><th scope="rowgroup" colspan="5">${esc(categoryName[category]||category)}</th></tr>${list.join("")}</tbody>`);
  return `<div class="grid cclg-items"><table><thead><tr>${head.map(h=>`<th scope="col">${h}</th>`).join("")}</tr></thead>${output.join("")||'<tbody><tr><td colspan="5">No active quantities. Select a category to add an item.</td></tr></tbody>'}</table></div>`;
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
  const switcher=`<div class="cclg-session-tabs" role="group" aria-label="Meal session">${sessions.map((row,j)=>`<button type="button" data-session="${j}" aria-pressed="${i===j}">${esc(row.name)}</button>`).join("")}<span>${esc(hall(s)||"Delivery hall not set")} · ${esc(s.pax)} guests</span></div>`;
  const facilityNames=cclgFacilities.filter(k=>k!=="CCLG"||venueFacility(venue,k).status!=="Unknown");
  const facilities=`<section class="cclg-facilities"><h4>From venue profile · ${esc(venue?.hire||venue?.hireType||"Hire type not set")}</h4><div>${facilityNames.map(k=>{
   const f=venueFacility(venue,k);
   return `<span class="cclg-facility" title="${esc(f.note||"")}"><strong>${esc(k)}</strong> ${esc(f.status==="Unknown"?"Not recorded":f.status)}${f.amount?" · "+esc(f.amount):""}</span>`;
  }).join("")}</div></section>`;
  const eventSetup=logisticsEditor()+table(["Session","Delivery hall","Guests","Tables"],sessions.map(row=>`<tr><th scope="row">${esc(row.name)}</th><td>${esc(hall(row)||"Not set")}</td><td class="num">${esc(row.pax)}</td><td class="num">${esc(col(row).tables)}</td></tr>`).join(""));
  const services=facilities+switcher+`<div class="cclg-form"><label>Service style<select data-i="${i}" data-p="style">${options(Object.keys(rules).map(k=>[k,k]),c.style)}</select></label><label>Tables${field(i,"tables",c.tables)}</label><label>Delivery hall${field(i,"hall",hall(s),"text")}</label></div><div class="cclg-toggles">${check(i,"coffee","Tea & coffee",c.coffee)}${check(i,"dessert","Dessert crockery & cutlery",c.dessert)}${check(i,"lassi","Lassi",c.lassi)}${c.style==="Table service"?check(i,"buffetDessert","Buffet dessert",c.buffetDessert):""}${c.style==="Buffet"&&/lunch|dinner/i.test(s.name)?check(i,"thali","Steel thali",c.thali)+(c.thali?"<label>Katori per thali"+field(i,"katori",c.katori||0)+"</label>":""):""}${c.style==="Bowl food"?"<label>White bowls"+field(i,"white",c.white||0)+"</label><label>Coloured bowls"+field(i,"colour",c.colour||0)+"</label>":""}</div><div class="cclg-reuse-settings"><label><input type="checkbox" data-reuse-service ${order.reuseService?"checked":""}> Service equipment re-used for all sessions</label><p class="muted">For approved items such as water jugs, trays and tubs in the same hall. Different halls are ordered separately.</p></div>`;
  const quantities=step===2?calculate():null;
  if(!quantities)calculate(false);
  const low=[];
  if(step===3&&!linen)for(const row of sessions)if(col(row).style==="Table service"&&!/reception|drinks/i.test(row.name)){
   for(const id of ["C102","C103","C104","C110s","C111s","C112s","C113s","C114s","C115s","C116s"]){
    const ratio=col(row).buffetDessert?(id==="C112s"?0.7:id==="C116s"?1.1:1):1;
    if(total(id,row)<Math.ceil(row.pax*ratio-1e-8))low.push(row.name+" · "+items[id][1]);
   }
  }
  const reroute=(event.cclg?.routingUpdates||[]).map(x=>esc(x.name)+" · "+esc(x.from.join(", "))+" → "+esc(x.to.join(", "))).join("<br>");
  const pendingLogistics=Object.entries({deliveryTime:"Delivery time",pickupTime:"Pickup time",deliveryAddress:"Delivery address",contactName:"Contact on the day"}).filter(([key])=>!order.logistics[key]).map(([,name])=>name);
  const body=[eventSetup,services,step===2?switcher+`<div class="cclg-tools"><label>Category <select data-filter>${options([["","Active items"],["*","All items"],...categories.filter(c=>!linen||c==="Linen").map(k=>[k,categoryName[k]||k])],filter)}</select></label><span>Routes apply to all sessions for each item. Alternate locations come from Products availability.</span></div><p class="muted">${standalone?"Enter glassware quantities by session. ":glassInputs.drinksReady?"Linked Drinks PO glass counts included. ":"No current Drinks PO. Enter any cocktail or mocktail glassware you need. "}Blank = suggested quantity. Crates round up for each hall.</p>`+receipt()+quantities:"",
   (reroute?'<p class="notice warning">Routing changed after save. Notify Operations to replace affected lists and review revised supplier emails.<br>'+reroute+'</p>':"")+
   (pendingLogistics.length?'<p class="notice warning">Confirm before sending to supplier: '+esc(pendingLogistics.join(", "))+'. Return to Event setup to complete these details.</p>':"")+
   `<div class="cclg-preview">${supplierDocument(deliverySnapshot)}${venueSnapshot.length?`<details><summary>Venue-provided items · ${venueSnapshot.length} lines (excluded from PO)</summary>${table(["Item","Hall","Required"],venueSnapshot.map(d=>`<tr><td>${esc(d.name)}</td><td>${esc(d.hall)}</td><td class="num">${d.qty}</td></tr>`).join(""))}</details>`:""}</div>${low.length?"<p>Below three-course allowance: "+esc(low.join(", "))+"</p>":""}${problems.length?`<ul class="cclg-problems">${problems.map(p=>"<li>"+esc(p)+"</li>").join("")}</ul>`:""}`][step];
  const nav=stages.map((label,j)=>`<button type="button" data-step="${j}" ${j===step?'aria-current="step"':""}><span>0${j+1}</span> ${label}</button>`).join("");
  const printRoutes=[...new Set((order.deliveries||[]).map(x=>x.source))];
  const printChoice=printRoutes.length>1?`<label>Print location <select data-print-route>${options([["","All locations (internal copy)"],...printRoutes.map(x=>[x,x])],"")}</select></label>`:"";
  const buttons=`<div class="cclg-actions"><button type="button" data-save>Save draft</button>${step>0?`<button type="button" data-step="${step-1}">Back</button>`:""}${step<3?`<button type="button" class="primary" data-step="${step+1}">${step===0?"Confirm event":step===2?"Review PO":"Continue"}</button>`:`${order.deliveries?.length?printChoice+'<button type="button" class="icon-action" data-saved-print aria-label="Print saved PO" title="Print saved PO"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 9V3h12v6M6 18H3V9h18v9h-3M6 14h12v7H6z"/><path d="M16 12h2"/></svg></button>':""}<button type="button" class="primary" data-final>Save PO</button>`}</div>`;
  show(title,`<div id="cclg-work"><header class="cclg-event"><div><h3>${esc(venue?.name||"Venue not set")}</h3><p>${esc(event.date)} · Event ${esc(event.no)}${event.title?" · "+esc(event.title):""}</p></div><span class="badge blue">${standalone?"Standalone order":"From Weekly Planning"}</span></header><div class="cclg-layout"><nav aria-label="CCLG steps">${nav}</nav><section class="cclg-panel" aria-label="${stages[step]}"><h3>${stages[step]}</h3>${body}<p role="status" class="cclg-status"></p>${buttons}</section></div></div>`);
  const root=host("cclg-work");
  const status=root.querySelector('[role="status"]');
  const update=t=>{
   if(t.hasAttribute("data-logistics"))order.logistics[t.dataset.logistics]=t.value;
   else if(t.hasAttribute("data-filter"))filter=t.value;
   else if(t.hasAttribute("data-reuse-service"))order.reuseService=t.checked;
   else if(t.dataset.line){
    const line=order.lines[t.dataset.id];
    if(t.dataset.line==="source"){
     line.autoRoute=t.value===auto;
     if(!line.autoRoute)line.source=t.value;
    }else line[t.dataset.line]=t.type==="checkbox"?t.checked:t.value;
   }else{
    const settings=col(sessions[Number(t.dataset.i)]);
    if(t.dataset.qty){if(t.value==="")delete settings.qty[t.dataset.qty];else settings.qty[t.dataset.qty]=Number(t.value);}
    else if(t.dataset.p)settings[t.dataset.p]=t.type==="checkbox"?t.checked:t.type==="number"?(t.value===""?undefined:Number(t.value)):t.value;
   }
  };
  const valid=()=>{
   const invalid=[...root.querySelectorAll("input, select")].find(t=>!t.checkValidity());
   if(!invalid)return true;
   invalid.reportValidity();return false;
  };
  const isText=t=>t.tagName==="INPUT"&&t.type!=="checkbox";
  root.oninput=({target:t})=>{
   if(!isText(t)||!t.checkValidity())return;
   update(t);
   if(t.dataset.qty){
    const summaries=calculate(false);
    const cell=root.querySelector('[data-summary="'+t.dataset.qty+'"]');
    if(cell)cell.textContent=summaries.get(t.dataset.qty);
    const explanation=root.querySelector("#active-cclg-receipt");if(explanation&&receiptId===t.dataset.qty)explanation.outerHTML=receipt();
   }
  };
  root.onchange=({target:t})=>{
   if(busy||isText(t)||t.hasAttribute("data-print-route")||!valid())return;
   update(t);
   render(t.dataset.id?'[data-id="'+t.dataset.id+'"][data-line="'+t.dataset.line+'"]':t.dataset.p?'[data-p="'+t.dataset.p+'"]':t.hasAttribute("data-filter")?"[data-filter]":"[data-reuse-service]");
  };
  root.onclick=async ev=>{
   const t=ev.target.closest("button");
   if(!t||busy||!valid())return;
   if(t.hasAttribute("data-receipt")){receiptId=receiptId===t.dataset.receipt?"":t.dataset.receipt;render('[data-receipt="'+t.dataset.receipt+'"]');return;}
   if(t.hasAttribute("data-session")){sessionIndex=Number(t.dataset.session);render('[data-session="'+sessionIndex+'"]');return;}
   if(t.hasAttribute("data-step")){step=Number(t.dataset.step);render('[aria-current="step"]');return;}
   if(t.hasAttribute("data-saved-print")){
    const route=root.querySelector("[data-print-route]")?.value||"";
    const saved=route?order.deliveries.filter(x=>x.source===route):order.deliveries;
    host("print-area").innerHTML=supplierDocument(saved);
    window.print();return;
   }
   if(!t.matches("[data-save],[data-final]"))return;
   calculate(false);
   if(!t.hasAttribute("data-save")&&(problems.length||!deliverySnapshot.length&&!venueSnapshot.length)){status.textContent=problems[0]||"No warehouse or supplier quantities to order.";return;}
   busy=true;t.disabled=true;
   try{
    const payload=cleanOrder({...order,lines:Object.fromEntries(Object.entries(order.lines).map(([id,line])=>[id,{...line,source:effective(id,line)||""}]))},kind);
    if(t.hasAttribute("data-final")){
     payload.deliveries=deliverySnapshot;payload.finalised=true;
     payload.linkedGlassSkus=(glassInputs.glassDemand||[]).map(d=>d.id).filter(sku=>deliverySnapshot.some(d=>payload.lines[d.id]?.sku===sku));
    }
    if(await save(cleanOrder(payload,kind))===false)status.textContent="Unable to save. Reopen the order and try again.";
    else {order.deliveries=payload.deliveries;order.finalised=payload.finalised;order.linkedGlassSkus=payload.linkedGlassSkus;}
   }catch(e){status.textContent=e.message;}
   finally{busy=false;t.disabled=false;}
  };
  if(focus)root.querySelector(focus)?.focus({preventScroll:true});
 }
 render();
}
