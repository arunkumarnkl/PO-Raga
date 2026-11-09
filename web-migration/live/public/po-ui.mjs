// Secure live D1 calculation UI. Intentionally no export or order placement until parity approved.
export function mountPoUI({call,say,$,getProfile}){
 let options=null,drinks=[],alcohol=[],mealOverrides={},quantityOverrides={},sourceOverrides={},last=null,savedDraft=null;
 const el=(tag,txt)=>{const x=document.createElement(tag);x.textContent=String(txt??"");return x;};
 const value=id=>$(id).value;
 const number=id=>Math.max(0,Number(value(id)||0));
 const renderSelection=()=>{
  for(const [container,entries,describe] of [["po-drink-selected",drinks,x=>x.name+" · "+x.servings+" servings"],["po-alcohol-selected",alcohol,x=>{const item=options?.alcohol.find(a=>a.id===x.id);return (item?.name||x.id)+" · "+x.service+(x.override!==null?" · override "+x.override:" · guide");}]]){
   const target=$(container);target.replaceChildren();
   if(!entries.length)target.append(el("p","Nothing selected"));
   entries.forEach((item,i)=>{const row=el("div",describe(item)),remove=el("button","Remove");remove.type="button";remove.className="secondary";remove.addEventListener("click",()=>{entries.splice(i,1);renderSelection();});row.className="selection";row.append(remove);target.append(row);});
  }
 };
 const populateOptions=()=>{
  const drinkList=$("po-drink-list");drinkList.replaceChildren();
  for(const d of options.recipes){const o=document.createElement("option");o.value=d.name;drinkList.append(o);}
  const alcoholList=$("po-alcohol-list");alcoholList.replaceChildren();
  for(const a of options.alcohol){const o=document.createElement("option");o.value=a.name;alcoholList.append(o);}
 };
 const updateService=()=>{
  const selected=options?.alcohol.find(x=>x.name===value("po-alcohol-filter"));
  const select=$("po-alcohol-service");select.replaceChildren();
  const services=selected?.services?.length?selected.services:["Bar"];
  for(const name of services){const opt=el("option",name);opt.value=name;select.append(opt);}
 };
 const plan=()=>{
  const guests={Breakfast:number("po-b"),Lunch:number("po-l"),Dinner:number("po-d")},tables={};
  for(const [meal,field] of [["Breakfast","po-bt"],["Lunch","po-lt"],["Dinner","po-dt"]])if(value(field)!=="")tables[meal]=number(field);
  return {eventName:value("po-name").trim(),eventDate:value("po-date"),venue:value("po-venue").trim(),guests,tables,smallWater:$("po-small-water").checked,softPackage:value("po-soft"),mixerPackage:value("po-mixers"),alcoholPackage:value("po-alcohol-enabled")==="yes",drinks,alcohol,mealOverrides,quantityOverrides,sourceOverrides};
 };
 async function calculate(){
  const profile=getProfile();if(!profile||profile.role==="Bartenders")return say("Your account cannot create POs");
  const button=$("po-recalculate");button.disabled=true;
  try{const data=await call("/api/po/calculate","POST",plan());last=data;renderResult(data);say("Real D1 calculations refreshed. Staging only.",true);}
  catch(e){say("Purchase calculation: "+e.message);}
  finally{button.disabled=false;}
 }
 const numCell=(item,label,current,cb)=>{const td=document.createElement("td"),input=document.createElement("input");input.type="number";input.min="0";input.max="1000000";input.step="0.01";input.value=String(Number(current.toFixed(4)));input.setAttribute("aria-label",label+" for "+item);input.addEventListener("change",()=>{const n=Number(input.value);if(!Number.isFinite(n)||n<0)return say("Quantity must be positive");cb(n);calculate();});td.append(input);return td;};
 const renderResult=data=>{
  $("po-output").hidden=false;const mealBody=$("po-meal-body");mealBody.replaceChildren();
  for(const row of data.mealRows){const tr=document.createElement("tr");tr.append(el("td",row.id+" · "+row.ingredient));
   for(const meal of ["Breakfast","Lunch","Dinner"])tr.append(numCell(row.ingredient,meal,row[meal],n=>{(mealOverrides[row.id]??={})[meal]=n;}));
   tr.append(el("td",row.Total));mealBody.append(tr);}
  const body=$("po-order-body");body.replaceChildren();
  for(const row of data.order){const tr=document.createElement("tr");tr.append(el("td",row.id+" · "+row.ingredient),el("td",row.computed));
   tr.append(numCell(row.ingredient,"Order Qty",row.quantity,n=>{quantityOverrides[row.id]=n;}),el("td",row.unit));
   const sourceTd=document.createElement("td"),select=document.createElement("select");for(const src of ["Supplier","Majestics","Unit"]){const opt=el("option",src);opt.value=src;opt.selected=src===row.source;select.append(opt);}select.addEventListener("change",()=>{sourceOverrides[row.id]=select.value;calculate();});sourceTd.append(select);tr.append(sourceTd,el("td","£"+row.net.toFixed(2)));body.append(tr);
  }
  $("po-total").textContent="Calculated net £"+data.totals.net.toFixed(2)+" · VAT estimated £"+data.totals.vat.toFixed(2)+" · Gross £"+data.totals.gross.toFixed(2);
  const issues=$("po-issues");issues.replaceChildren();for(const warning of [...data.issues,...data.excludedAlcohol.map(x=>"Package OFF: excluded "+x)])issues.append(el("p",warning));
  const groups={};for(const row of data.order)(groups[row.source]??=[]).push(row);
  const preview=$("po-supplier-preview");preview.replaceChildren();preview.append(el("h3","Supplier-wise preview · staging only"));
  for(const [source,items] of Object.entries(groups)){const section=document.createElement("section");section.className="supplier-block";section.append(el("h3",source+" · "+items.length+" items"));const table=document.createElement("table"),tbody=document.createElement("tbody");for(const row of items){const tr=document.createElement("tr");tr.append(el("td",row.category),el("td",row.id+" · "+row.ingredient),el("td",row.quantity+" "+row.unit));tbody.append(tr);}table.append(tbody);section.append(table);preview.append(section);}
 };
 $("open-po").addEventListener("click",async()=>{
  if(getProfile()?.role==="Bartenders")return say("Bartenders have Recipe Book-only access.");
  try{if(!options){options=await call("/api/po/options");populateOptions();}renderSelection();$("po-workspace").hidden=false;$("po-workspace").scrollIntoView({behavior:"smooth",block:"start"});}
  catch(e){say("Cannot open PO calculator: "+e.message);}
 });
 $("close-po").addEventListener("click",()=>{$("po-workspace").hidden=true;});
 $("po-alcohol-enabled").addEventListener("change",()=>{$("po-alcohol-panel").hidden=value("po-alcohol-enabled")!=="yes";});
 $("po-alcohol-filter").addEventListener("input",updateService);
 $("po-add-drink").addEventListener("click",()=>{const name=value("po-drink-filter").trim(),qty=number("po-drink-servings");if(!options?.recipes.some(x=>x.name===name)||qty<=0||!Number.isInteger(qty))return say("Choose a listed recipe and whole-number servings");const old=drinks.find(x=>x.name===name);if(old)old.servings+=qty;else drinks.push({name,servings:qty});$("po-drink-filter").value="";renderSelection();});
 $("po-add-alcohol").addEventListener("click",()=>{const name=value("po-alcohol-filter").trim(),item=options?.alcohol.find(x=>x.name===name);if(!item)return say("Choose an alcohol product from the list");const q=value("po-alcohol-manual"),override=q===""?null:Number(q);if(q!==""&&(!Number.isFinite(override)||override<0))return say("Invalid guide override");const old=alcohol.find(x=>x.id===item.id);if(old){old.service=value("po-alcohol-service");old.override=override;}else alcohol.push({id:item.id,service:value("po-alcohol-service"),override});$("po-alcohol-filter").value="";$("po-alcohol-manual").value="";renderSelection();});
 $("po-save-draft").addEventListener("click",async()=>{const meta=plan();if(!meta.eventName||!meta.eventDate||!meta.venue)return say("Enter event name, date and venue before saving.");const btn=$("po-save-draft");btn.disabled=true;try{const data=await call(savedDraft?"/api/po/orders/"+savedDraft.id:"/api/po/orders",savedDraft?"PATCH":"POST",{...meta,...(savedDraft?{expectedRevision:savedDraft.revision}:{})});savedDraft=data.order;$("po-save-status").textContent="Saved STAGING draft "+savedDraft.number+" · revision "+savedDraft.revision;await loadHistory();say("Saved draft. Not a supplier-ready purchase order.",true);}catch(e){say("Could not save draft: "+e.message);}finally{btn.disabled=false;}});
 async function loadHistory(){const data=await call("/api/po/orders");const tbody=$("po-history-body");tbody.replaceChildren();for(const order of data.orders){const tr=document.createElement("tr");for(const value of [order.number,order.eventName,order.eventDate,order.status,order.revision])tr.append(el("td",value));const cell=document.createElement("td"),open=el("button","View");open.className="secondary";open.type="button";open.addEventListener("click",async()=>{try{const doc=await call("/api/po/orders/"+encodeURIComponent(order.id));savedDraft=doc.order.status==="Draft"?{id:doc.order.id,number:doc.order.number,revision:doc.order.revision}:null;const p=doc.plan;$("po-name").value=p.eventName;$("po-date").value=p.eventDate;$("po-venue").value=p.venue;for(const [meal,input] of [["Breakfast","po-b"],["Lunch","po-l"],["Dinner","po-d"]])$(input).value=p.guests?.[meal]||0;for(const [meal,input] of [["Breakfast","po-bt"],["Lunch","po-lt"],["Dinner","po-dt"]])$(input).value=p.tables?.[meal]??"";$("po-soft").value=p.softPackage;$("po-mixers").value=p.mixerPackage;$("po-alcohol-enabled").value=p.alcoholPackage?"yes":"no";$("po-alcohol-panel").hidden=!p.alcoholPackage;$("po-small-water").checked=!!p.smallWater;drinks=p.drinks||[];alcohol=p.alcohol||[];mealOverrides=p.mealOverrides||{};quantityOverrides=p.quantityOverrides||{};sourceOverrides=p.sourceOverrides||{};renderSelection();$("po-save-status").textContent="Opened "+order.number+" · revision "+order.revision+(order.status==="Cancelled"?" (read-only snapshot; new save creates another draft)":"");$("po-history").hidden=true;await calculate();}catch(e){say(e.message);}});cell.append(open);tr.append(cell);tbody.append(tr);}}
 $("po-history-open").addEventListener("click",async()=>{try{await loadHistory();$("po-history").hidden=!$("po-history").hidden;}catch(e){say(e.message);}});
 $("po-recalculate").addEventListener("click",calculate);
 $("po-reset-overrides").addEventListener("click",()=>{mealOverrides={};quantityOverrides={};sourceOverrides={};if(last)calculate();});
 $("po-form").addEventListener("submit",e=>e.preventDefault());
}
