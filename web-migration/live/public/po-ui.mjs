// Ragasaan staging Compact Wizard. All purchasing decisions are calculated by the Worker.
export function mountPoUI({call,say,$,getProfile}){
 const MEALS=["Breakfast","Lunch","Dinner"],columns=["Breakfast","Lunch","Dinner","RecDrinks","Alcohol"];
 const CATEGORY_SEQUENCE=["Water","Juices","Soft Drinks","Mixers","Sparkling Wine / Champagne","Wines","Beer","Spirits","Liqueur","Puree & Syrups","Garnish","Unit List","Glassware","Others"];
 let options=null,drinks=[],alcohol=[],manualItems=[],mealOverrides={},componentOverrides={},quantityOverrides={},sourceOverrides={};
 let last=null,savedDraft=null,stage=1,requestSerial=0,dirty=true,historyOffset=null,historyOrders=[],autoContact=null;
 const el=(tag,content="")=>{const node=document.createElement(tag);node.textContent=String(content);return node;};
 const value=id=>$(id).value;
 const number=id=>Math.max(0,Number(value(id)||0));
 const integer=value=>{const v=Math.max(0,Number(value)||0),whole=Math.round(v);return whole>0&&Math.abs(v-whole)<=Number.EPSILON*Math.max(1,v)*2?whole:Math.ceil(v);};
 const edited=id=>Boolean(Object.keys(mealOverrides[id]||{}).length||Object.keys(componentOverrides[id]||{}).length||Object.hasOwn(quantityOverrides,id)||Object.hasOwn(sourceOverrides,id));
 const matchName=(list,name)=>list?.find(entry=>entry.name.trim().replace(/\s+/g," ").toLocaleLowerCase("en")===String(name||"").trim().replace(/\s+/g," ").toLocaleLowerCase("en"));
 const contactText=()=>[value("po-contact-name").trim(),value("po-contact-phone").trim()].filter(Boolean).join(" · ");
 function populateMasterChoices(){
  const venueList=$("po-venue-list"),contactList=$("po-contact-list");
  venueList.replaceChildren();contactList.replaceChildren();
  for(const venue of options.venues||[]){
   const o=el("option");o.value=venue.name;o.label=venue.address||"Saved venue";venueList.append(o);
  }
  for(const contact of options.contacts||[]){
   const o=el("option");o.value=contact.name;o.label=contact.phone||"Number not recorded";contactList.append(o);
  }
  const stats=options.masterSync||{};
  const summary=["Venues "+(stats.venues??0),"Contacts "+(stats.contacts??0),
   "Vendors "+(stats.vendors??0),"Ingredients "+(stats.ingredients??0),
   "Recipes "+(stats.recipes??0),"Meal Rules "+(stats.mealRules??0),
   "Alcohol Guides "+(stats.alcoholGuides??0)].join(" · ");
  $("po-master-sync").textContent="Protected D1 records loaded: "+summary+
   (stats.missing?.length?" · Missing masters: "+stats.missing.join(", "):"")+
   ". Updated when you reopen Purchase Orders.";
 }
 function useVenue(){
  const venue=matchName(options?.venues,value("po-venue"));
  if(!venue){
   if(autoContact?.venue&&value("po-contact-name")===autoContact.name&&value("po-contact-phone")===autoContact.phone){
    $("po-contact-name").value="";$("po-contact-phone").value="";$("po-export-contact").value="";
    autoContact=null;
   }
   return;
  }
  $("po-delivery-address").value=venue.address||"";
  $("po-export-address").value=venue.address||"";
  if(!value("po-contact-name")||(autoContact?.venue&&value("po-contact-name")===autoContact.name&&value("po-contact-phone")===autoContact.phone)){
   $("po-contact-name").value=venue.contactName||"";
   $("po-contact-phone").value=matchName(options?.contacts,venue.contactName)?.phone||venue.contactPhone||"";
   autoContact={name:value("po-contact-name"),phone:value("po-contact-phone"),venue:true};
   $("po-export-contact").value=contactText();
  }
 }
 function useContact(){
  const contact=matchName(options?.contacts,value("po-contact-name"));
  if(contact){
   $("po-contact-phone").value=contact.phone||"";
   autoContact={name:value("po-contact-name"),phone:value("po-contact-phone")};
  }
  $("po-export-contact").value=contactText();
 }

 function renderSelection(){
  for(const [id,entries,describe] of [
    ["po-drink-selected",drinks,x=>x.name+" · "+x.servings+" servings"],
    ["po-alcohol-selected",alcohol,x=>{const item=options?.alcohol.find(a=>a.id===x.id);return (item?.name||x.id)+" · "+x.service+(x.override!==null&&x.override!==undefined?" · override "+x.override:" · guide");}]
  ]){
   const target=$(id);target.replaceChildren();
   if(!entries.length)target.append(el("p","Nothing selected"));
   entries.forEach((item,index)=>{const row=el("div",describe(item)),remove=el("button","Remove");
    row.className="selection";remove.type="button";remove.className="secondary";remove.addEventListener("click",()=>{entries.splice(index,1);markUnsaved();renderSelection();});
    row.append(remove);target.append(row);
   });
  }
 }
 function renderManualItems(){
  const target=$("po-manual-list");target.replaceChildren();
  for(const item of manualItems){
   const name=item.name||options?.catalog?.find(x=>x.id===item.catalogId)?.name||"Catalog item";
   const row=el("div",name+" · +"+item.quantity+(item.unit?" "+item.unit:"")),remove=el("button","Remove");
   row.className="selection";remove.type="button";remove.className="secondary";
   remove.setAttribute("aria-label","Remove manual quantity for "+name);
   remove.addEventListener("click",()=>{manualItems=manualItems.filter(x=>x.key!==item.key);delete quantityOverrides["manual-"+item.key];delete sourceOverrides["manual-"+item.key];markUnsaved();renderManualItems();calculate();});
   row.append(remove);target.append(row);
  }
 }
 function manualKind(){
  const custom=value("po-manual-kind")==="custom";$("po-manual-catalog-wrap").hidden=custom;
  for(const label of document.querySelectorAll("[data-po-custom]"))label.hidden=!custom;
 }
 function populateOptions(){
  for(const [id,items] of [["po-drink-list",options.recipes],["po-alcohol-list",options.alcohol]]){
   const target=$(id);target.replaceChildren();
   for(const item of items){const opt=el("option");opt.value=item.name;target.append(opt);}
  }
  for(const meal of MEALS){
   const select=$("po-juice-"+meal),previous=select.value;select.replaceChildren();
   for(const juice of options.juices||[]){
    const option=el("option",juice.name);option.value=String(juice.id);select.append(option);
   }
   const preferred=previous||String(options.defaults?.juiceIds?.[meal]||"");
   if([...select.options].some(opt=>opt.value===preferred))select.value=preferred;
  }
  const catalog=$("po-manual-catalog");catalog.replaceChildren(new Option("Select a product",""));
  for(const item of options.catalog||[])catalog.append(new Option(item.name+" · "+(item.source==="Unit"?"Warehouse":item.source),item.id));
  const categories=$("po-manual-category");categories.replaceChildren(...CATEGORY_SEQUENCE.map(x=>new Option(x,x)));categories.value="Others";
  populateMasterChoices();
 }
 function updateService(){
  const selected=options?.alcohol.find(x=>x.name===value("po-alcohol-filter")),services=selected?.services?.length?selected.services:["Bar"],target=$("po-alcohol-service");
  target.replaceChildren();
  const labels={"Reception Only":"Reception","Whole Evening":"Whole eve","On Table":"Table","From Bar":"Bar","Bar":"Bar"};
  for(const service of services){const opt=el("option",labels[service]||service);opt.value=service;opt.title=service;target.append(opt);}
  target.title=selectServiceTooltip(target);
 }
 const selectServiceTooltip=select=>select.selectedOptions[0]?.title||select.value;
 function showAlcohol(){
  const enabled=value("po-alcohol-enabled")==="yes";
  $("po-alcohol-panel").hidden=!enabled;$("po-no-alcohol-note").hidden=enabled;
 }
 function plan(){
  const guests={Breakfast:number("po-b"),Lunch:number("po-l"),Dinner:number("po-d")},tables={};
  for(const [meal,id] of [["Breakfast","po-bt"],["Lunch","po-lt"],["Dinner","po-dt"]])if(value(id)!=="")tables[meal]=number(id);
  return {eventName:value("po-name").trim(),eventNumber:value("po-event-no").trim(),guestsPerTable:number("po-guests-per-table"),manualItems,eventDate:value("po-date"),venue:value("po-venue").trim(),
   contactOnDayName:value("po-contact-name").trim(),contactOnDayPhone:value("po-contact-phone").trim(),deliveryAddress:value("po-delivery-address").trim(),
   guests,tables,juiceIds:Object.fromEntries(MEALS.map(meal=>[meal,value("po-juice-"+meal)]).filter(([,id])=>id)),smallWater:$("po-small-water").checked,softPackage:value("po-soft"),
   mixerPackage:value("po-mixers"),alcoholPackage:value("po-alcohol-enabled")==="yes",
   drinks,alcohol,mealOverrides,componentOverrides,quantityOverrides,sourceOverrides};
 }
 function fillSelect(id,values,allLabel){
  const select=$(id),previous=select.value;select.replaceChildren();
  const first=el("option",allLabel);first.value="";select.append(first);
  for(const entry of values){const o=el("option",entry);o.value=entry;select.append(o);}
  select.value=values.includes(previous)?previous:"";
 }
 function renderTable(){
  const body=$("po-unified-body");body.replaceChildren();
  if(!last)return;
  const source=value("po-filter-supplier"),category=value("po-filter-category"),search=value("po-filter-search").trim().toLowerCase();
  const visible=last.breakdownRows.filter(row=>(!source||row.source===source)&&(!category||row.category===category)&&(!search||(row.id+" "+row.ingredient).toLowerCase().includes(search)));
  const makeInput=(row,key,amount)=>{
   const cell=el("td"),allowed=key==="Order Qty"||row.editable?.[key]===true;
   if(!allowed){cell.append(el("span","—"));cell.className="po-unavailable";return cell;}
   const input=el("input");input.type="number";input.step="1";input.min="0";input.max="1000000";
   input.value=String(integer(amount));input.setAttribute("aria-label",key+" quantity for "+row.ingredient);
   const hasOverride=key==="Order Qty"?Object.hasOwn(quantityOverrides,row.id):
       ["RecDrinks","Alcohol"].includes(key)?Object.hasOwn(componentOverrides[row.id]||{},key):Object.hasOwn(mealOverrides[row.id]||{},key);
   if(hasOverride)cell.classList.add("po-edited");
   if(key==="Order Qty"){
    input.title="Calculated "+row.computed+" "+row.unit+" before any manual override";
    input.setAttribute("aria-description","Automatic quantity: "+row.computed+" "+row.unit);
   }
   input.addEventListener("change",async()=>{
    const qty=Number(input.value);
    if(!Number.isSafeInteger(qty)||qty<0||qty>1000000){say("Please enter a whole number from 0 to 1,000,000.");input.value=String(integer(amount));return;}
    if(key==="Order Qty")quantityOverrides[row.id]=qty;
    else if(["RecDrinks","Alcohol"].includes(key))(componentOverrides[row.id]??={})[key]=qty;
    else(mealOverrides[row.id]??={})[key]=qty;
    markUnsaved();await calculate();
   });
   cell.append(input);
   if(key==="Order Qty"&&hasOverride){const note=el("small","Auto "+row.computed);note.className="po-auto-note";cell.append(note);}
   return cell;
  };
  for(const row of visible){
   const tr=el("tr");
   const ingredient=el("td",row.ingredient);
   if(row.manualQuantity){const note=el("small","Manual +"+row.manualQuantity);note.className="po-auto-note";ingredient.append(note);}
   tr.append(el("td",row.id.startsWith("manual-")?"—":row.id),el("td",row.category),ingredient);
   for(const col of columns)tr.append(makeInput(row,col,row.components?.[col]||0));
   tr.append(makeInput(row,"Order Qty",row.quantity),el("td",row.unit));
   const srcCell=el("td"),select=el("select");select.setAttribute("aria-label","Supplier for "+row.ingredient);
   for(const name of ["Supplier","Majestics","Unit"]){const option=el("option",name);option.value=name;option.selected=name===row.source;select.append(option);}
   if(Object.hasOwn(sourceOverrides,row.id))srcCell.classList.add("po-edited");
   select.addEventListener("change",async()=>{sourceOverrides[row.id]=select.value;markUnsaved();await calculate();});srcCell.append(select);
   tr.append(srcCell,el("td",row.priceMissing?"No price":"£"+Number(row.net||0).toFixed(2)));
   const resetCell=el("td"),reset=el("button","↺");reset.type="button";reset.className="po-row-reset secondary";reset.title="Reset this ingredient's editable quantities and supplier";reset.setAttribute("aria-label","Reset all edits for "+row.ingredient);reset.disabled=!edited(row.id);
   reset.addEventListener("click",async()=>{delete mealOverrides[row.id];delete componentOverrides[row.id];delete quantityOverrides[row.id];delete sourceOverrides[row.id];markUnsaved();await calculate();});
   resetCell.append(reset);tr.append(resetCell);body.append(tr);
  }
  if(!visible.length){const tr=el("tr"),td=el("td","No ingredients match this filter.");td.colSpan=13;tr.append(td);body.append(tr);}
  $("po-row-count").textContent=visible.length+" of "+last.breakdownRows.length+" ingredients · numbers shown as whole units; calculated from unrounded quantities.";
 }
 function renderResult(result){
  last=result;
  const rows=result.breakdownRows||[];
  fillSelect("po-filter-supplier",[...new Set(rows.map(r=>r.source))].sort(),"All suppliers");
  fillSelect("po-filter-category",[...new Set(rows.map(r=>r.category))].sort((a,b)=>CATEGORY_SEQUENCE.indexOf(a)-CATEGORY_SEQUENCE.indexOf(b)),"All categories");
  renderTable();
  $("po-total").textContent="All suppliers · Net £"+result.totals.net.toFixed(2)+" · VAT £"+result.totals.vat.toFixed(2)+" · Gross £"+result.totals.gross.toFixed(2)+(result.totals.unpriced?" · Excludes "+result.totals.unpriced+" unpriced line(s)":"");
  const issues=$("po-issues");issues.replaceChildren();
  const warnings=[...result.issues,...result.excludedAlcohol.map(x=>"Alcohol Package OFF — "+x+" excluded")];
  if(!warnings.length)issues.append(el("p","No calculation warnings."));
  else for(const warning of warnings)issues.append(el("p",warning));
  $("po-output").hidden=stage<3;
 }
 async function calculate(){
  if(!getProfile()||getProfile().role==="Bartenders"){say("This account has Recipe Book-only access.");return false;}
  const serial=++requestSerial;
  const recalc=$("po-recalculate");recalc.disabled=true;
  try{
   const result=await call("/api/po/calculate","POST",plan());
   if(serial===requestSerial){renderResult(result);say("Calculated consolidated quantities successfully. Review and save the purchase order to preview or download supplier Word files.",true);}
   return true;
  }catch(e){if(serial===requestSerial)say("Purchase calculation: "+e.message);return false;}
  finally{if(serial===requestSerial)recalc.disabled=false;}
 }
 async function navigate(target){
  if(target<1||target>4)return;
  if(target>=3&&(!savedDraft||dirty||!last)){
   const okay=await calculate();if(!okay)return;
  }
  stage=target;
  for(const pane of document.querySelectorAll("#po-workspace [data-po-panel]"))pane.hidden=Number(pane.dataset.poPanel)!==stage;
  for(const btn of document.querySelectorAll("#po-workspace [data-po-step]")){
   const active=Number(btn.dataset.poStep)===stage;
   btn.classList.toggle("current",active);
   if(active)btn.setAttribute("aria-current","step");else btn.removeAttribute("aria-current");
  }
  $("po-back").hidden=stage===1;$("po-next").hidden=stage===4;
  $("po-next").textContent=["","Next: Drinks & Alcohol","Next: Review & Edit","Next: Preview & Save"][stage]||"";
  $("po-step-label").textContent="Step "+stage+" of 4";
  $("po-output").hidden=stage<3||!last;
  if(stage===4){
   if(savedDraft&&!dirty)try{await loadExportOptions();}catch(e){exportStatus("Word options: "+e.message,true);}
   const source=value("po-filter-supplier");
   $("po-step-label").textContent=source?"Step 4 of 4 · Supplier: "+source:"Step 4 of 4 · All suppliers";
  }
 }

 function exportStatus(message,isError=false){
  const target=$("po-export-message");target.textContent=message;
  target.classList.toggle("error",isError);
 }
 function markUnsaved(){
  dirty=true;$("po-word-export").hidden=true;$("po-word-preview").hidden=true;
  $("po-export-message").textContent="Save the updated purchase order before downloading Word files.";
 }
 async function loadExportOptions(){
  if(!savedDraft||dirty){$("po-word-export").hidden=true;return;}
  const info=await call("/api/po/orders/"+encodeURIComponent(savedDraft.id)+"/export-options");
  const target=$("po-export-sources");target.replaceChildren();$("po-word-preview").hidden=true;
  if(!value("po-export-date"))$("po-export-date").value=info.eventDate||"";
  if(!value("po-export-address"))$("po-export-address").value=info.deliveryAddress||value("po-delivery-address")||"";
  if(!value("po-export-contact"))$("po-export-contact").value=info.deliveryContact||contactText();
  for(const source of info.sources){
   const row=el("div");row.className="po-export-supplier";
   const unit=source==="Unit",group=el("strong",unit?"Warehouse PO":"Source: "+source),label=el("label",unit?"Event No":"Supplier");
   const eventNo=el("input");eventNo.maxLength=60;eventNo.value=info.eventNumber||value("po-event-no");eventNo.placeholder="Required for warehouse PO";
   const select=el("select");select.setAttribute("aria-label","Supplier for "+source);
   const empty=el("option","Select a supplier");empty.value="";select.append(empty);
   for(const vendor of info.vendors){
    const option=el("option",vendor.name);
    option.value=vendor.id;
    select.append(option);
   }
   select.value=info.defaultVendorIds?.[source]||"";
   const preview=el("button","Preview");
   preview.type="button";preview.className="secondary";
   preview.setAttribute("aria-label","Preview saved purchase order for "+source);
   preview.addEventListener("click",async()=>previewSupplierWord(source,select,preview,eventNo.value.trim()));
   const button=el("button","Download Word");
   button.type="button";button.className="secondary";
   button.addEventListener("click",async()=>downloadSupplierWord(source,select.value,button,eventNo.value.trim()));
   label.append(unit?eventNo:select);row.append(group,label,preview,button);target.append(row);
  }
  $("po-word-export").hidden=false;
  exportStatus(info.sources.length
   ? "Save complete. Add delivery details, confirm each supplier and download its Word file."
   : "This saved purchase order has no supplier quantities.",!info.sources.length);
 }
 async function previewSupplierWord(source,supplierSelector,button,eventNumber){
  if(!savedDraft||dirty)return exportStatus("Save your purchase order before previewing.",true);
  const target=$("po-word-preview");
  button.disabled=true;exportStatus("Loading saved supplier quantities...");
  try{
   const data=await call("/api/po/orders/"+encodeURIComponent(savedDraft.id)+"/preview?source="+encodeURIComponent(source));
   if(data.revision!==savedDraft.revision)throw Error("The saved order changed. Reopen the latest revision.");
   target.replaceChildren();
   const header=el("div");header.className="po-word-preview-heading";
   const title=el("h4",source==="Unit"?"RAGASAAN · WAREHOUSE PURCHASE ORDER":"RAGASAAN · PURCHASE ORDER");
   const close=el("button","Close Preview");close.type="button";close.className="secondary";
   close.addEventListener("click",()=>{target.hidden=true;});
   header.append(title,close);target.append(header);
   target.append(el("p",data.poNumber+" · "+data.eventName+" · "+data.venue+" · "+(source==="Unit"?"Warehouse":source)));
   const selected=supplierSelector.selectedOptions[0];
   if(source==="Unit")target.append(el("p","Event No: "+(eventNumber||data.eventNumber||"Not entered")));
   else if(selected&&supplierSelector.value)target.append(el("p","Supplier: "+selected.textContent));
   const table=el("table"),head=el("thead"),heading=el("tr");
   for(const label of ["Item Name","Qty","Remarks"]){const th=el("th",label);heading.append(th);}
   head.append(heading);table.append(head);
   const body=el("tbody");let category="";
   for(const item of data.items){
    if(item.category!==category){
     const tr=el("tr");tr.className="po-word-category";
     const td=el("td",item.category.toUpperCase());td.colSpan=3;tr.append(td);body.append(tr);category=item.category;
    }
    const tr=el("tr");
    tr.append(el("td",item.item),el("td",String(item.quantity)+(item.unit?" "+item.unit:"")),el("td",item.remarks||""));
    body.append(tr);
   }
   if(!data.items.length){const tr=el("tr"),td=el("td","No items assigned to this supplier.");td.colSpan=3;tr.append(td);body.append(tr);}
   table.append(body);target.append(table);
   target.hidden=false;target.scrollIntoView({behavior:"smooth",block:"nearest"});
   exportStatus("Showing "+data.items.length+" saved line items. Select Download Word to generate the DOCX.");
  }catch(e){target.hidden=true;exportStatus("Preview unavailable: "+e.message,true);}
  finally{button.disabled=false;}
 }
 async function downloadSupplierWord(source,vendorId,button,eventNumber){
  if(!savedDraft||dirty)return exportStatus("Save the latest calculation first.",true);
  if(source==="Unit"&&!eventNumber)return exportStatus("Enter the Event No for the warehouse PO.",true);
  if(source!=="Unit"&&!vendorId)return exportStatus("Choose the actual supplier for "+source+".",true);
  const deliveryDate=value("po-export-date"),deliveryTime=value("po-export-time"),
   deliveryContact=value("po-export-contact").trim(),deliveryAddress=value("po-export-address").trim();
  if(!deliveryDate||!deliveryTime||deliveryAddress.length<8||deliveryContact.length<2)
   return exportStatus("Delivery date, time, full address and contact are required.",true);
  button.disabled=true;exportStatus("Preparing supplier document from saved PO "+savedDraft.number+"...");
  try{
   const response=await fetch("/api/po/orders/"+encodeURIComponent(savedDraft.id)+"/docx",{
    method:"POST",credentials:"same-origin",cache:"no-store",
    headers:{"Content-Type":"application/json","X-CSRF-Token":getProfile()?.csrf||""},
    body:JSON.stringify({expectedRevision:savedDraft.revision,source,vendorId,eventNumber,deliveryDate,deliveryTime,deliveryAddress,deliveryContact})
   });
   if(!response.ok){
    let message="Could not generate Word document.";
    try{const data=await response.json();message=data.error||message;}catch{}
    throw Error(message);
   }
   if(!String(response.headers.get("Content-Type")||"").includes("wordprocessingml.document"))
    throw Error("Unexpected document format");
   const blob=await response.blob();
   if(blob.size<1200||blob.size>4000000)throw Error("Invalid document size");
   const disposition=String(response.headers.get("Content-Disposition")||"");
   const matched=/filename="([^"]+\.docx)"/.exec(disposition);
   const filename=matched?.[1]||(savedDraft.number+"_"+source.replace(/[^\w-]/g,"")+"_"+value("po-venue").replace(/[^\w-]/g,"-")+".docx");
   const objectURL=URL.createObjectURL(blob),a=document.createElement("a");
   a.href=objectURL;a.download=filename;document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(objectURL),10000);
   exportStatus("Downloaded "+filename+" — check final supplier and delivery details before issuing.");
  }catch(e){exportStatus("Word export: "+e.message,true);}
  finally{button.disabled=false;}
 }
 async function saveDraft(){
  const info=plan();
  if(!info.eventName||!info.eventDate||!info.venue){say("Enter event name, date and venue before saving.");return;}
  const btn=$("po-save-draft");btn.disabled=true;
  try{
   const result=await call(savedDraft?"/api/po/orders/"+savedDraft.id:"/api/po/orders",savedDraft?"PATCH":"POST",{...info,...(savedDraft?{expectedRevision:savedDraft.revision}:{})});
   savedDraft=result.order;dirty=false;if(result.snapshot)renderResult(result.snapshot);
   $("po-save-status").textContent="Saved draft "+savedDraft.number+" · revision "+savedDraft.revision;
   say("Purchase order saved. Review the supplier Word preview and delivery details before sending.",true);
   try{await loadExportOptions();}catch(e){$("po-save-status").textContent="Draft saved, but Word options could not load: "+e.message;exportStatus("Word options: "+e.message,true);}
  }catch(e){const message="Could not save draft: "+e.message;$("po-save-status").textContent=message;say(message);}
  finally{btn.disabled=false;}
 }
 async function openDraft(item){
  const doc=await call("/api/po/orders/"+encodeURIComponent(item.id)),p=doc.plan;
  savedDraft=doc.order.status==="Draft"?{id:doc.order.id,number:doc.order.number,revision:doc.order.revision}:null;
  dirty=false;
  $("po-name").value=p.eventName;$("po-event-no").value=p.eventNumber||"";$("po-guests-per-table").value=p.guestsPerTable||10;$("po-date").value=p.eventDate;$("po-venue").value=p.venue;
  $("po-contact-name").value=p.contactOnDayName||"";
  const venue=matchName(options?.venues,p.venue);
  $("po-contact-name").value=p.contactOnDayName||venue?.contactName||"";
  $("po-contact-phone").value=p.contactOnDayPhone||matchName(options?.contacts,value("po-contact-name"))?.phone||(!p.contactOnDayName||matchName([{name:venue?.contactName||""}],p.contactOnDayName)?venue?.contactPhone:"")||"";
  autoContact=null;
  $("po-delivery-address").value=p.deliveryAddress||matchName(options?.venues,p.venue)?.address||"";
  $("po-export-date").value=p.eventDate||"";
  $("po-export-contact").value=contactText();
  $("po-export-address").value=$("po-delivery-address").value;
  for(const [meal,id] of [["Breakfast","po-b"],["Lunch","po-l"],["Dinner","po-d"]])$(id).value=p.guests?.[meal]||0;
  for(const [meal,id] of [["Breakfast","po-bt"],["Lunch","po-lt"],["Dinner","po-dt"]])$(id).value=p.tables?.[meal]??"";
  $("po-soft").value=p.softPackage;$("po-mixers").value=p.mixerPackage;
  $("po-alcohol-enabled").value=p.alcoholPackage?"yes":"no";showAlcohol();
  $("po-small-water").checked=!!p.smallWater;
  for(const meal of MEALS){
   const select=$("po-juice-"+meal);
   const requested=String(p.juiceIds?.[meal]||options?.defaults?.juiceIds?.[meal]||"");
   if([...select.options].some(opt=>opt.value===requested))select.value=requested;
  }
  drinks=p.drinks||[];alcohol=p.alcohol||[];manualItems=p.manualItems||[];renderManualItems();
  mealOverrides=p.mealOverrides||{};componentOverrides=p.componentOverrides||{};
  quantityOverrides=p.quantityOverrides||{};sourceOverrides=p.sourceOverrides||{};
  renderSelection();$("po-history").hidden=true;$("po-workspace").hidden=false;
  $("po-save-status").textContent="Opened "+item.number+" · revision "+item.revision+(item.status!=="Draft"?" (new save will create a new draft)":"");
  renderResult(doc.snapshot);
  await navigate(3);
  if(savedDraft)try{await loadExportOptions();}catch(e){exportStatus("Word options: "+e.message,true);}
 }
 function renderHistory(){
  const body=$("po-history-body"),open=new Set([...body.querySelectorAll("details[open]")].map(x=>x.dataset.folder));
  body.replaceChildren();
  const folders=new Map();
  for(const item of historyOrders){
   const date=new Date(item.eventDate+"T12:00:00Z");
   const year=item.eventDate.slice(0,4),monthKey=item.eventDate.slice(0,7);
   const month=Number.isNaN(date.valueOf())?"Undated":date.toLocaleDateString("en-GB",{month:"long",timeZone:"UTC"});
   const day=Number.isNaN(date.valueOf())?"Unknown date":date.toLocaleDateString("en-GB",{day:"numeric",month:"short",weekday:"short",timeZone:"UTC"});
   let parent=body,key="";
   for(const [part,label] of [[year,year],[monthKey,month],[item.eventDate,day],[item.venue,item.venue]]){
    key+=JSON.stringify(part);
    if(!folders.has(key)){const folder=el("details");folder.dataset.folder=key;folder.open=open.has(key);folder.append(el("summary",label));parent.append(folder);folders.set(key,folder);}
    parent=folders.get(key);
   }
   const row=el("div"),button=el("button","Open");row.className="po-archive-row";
   button.type="button";button.className="secondary";
   button.addEventListener("click",async()=>{try{options=await call("/api/po/options");populateOptions();await openDraft(item);$("po-workspace").scrollIntoView({block:"start"});}catch(e){say("Draft retrieval: "+e.message);}});
   row.append(el("span",item.number+" · "+item.eventName+" · "+item.status),button);parent.append(row);
  }
  if(!historyOrders.length)body.append(el("p","No saved purchase orders."));
  $("po-history-more").hidden=historyOffset===null;
 }
 async function loadHistory(reset){
  const button=$("po-history-more");button.disabled=true;
  try{const result=await call("/api/po/orders?offset="+(reset?0:historyOffset));historyOrders=reset?result.orders:[...historyOrders,...result.orders];historyOffset=result.nextOffset??null;renderHistory();}
  finally{button.disabled=false;}
 }
 $("open-po").addEventListener("click",async()=>{
  if(getProfile()?.role==="Bartenders")return say("Bartenders can view recipes only.");
  try{options=await call("/api/po/options");populateOptions();renderSelection();renderManualItems();showAlcohol();$("po-history").hidden=true;$("po-workspace").hidden=false;await navigate(stage);$("po-workspace").scrollIntoView({behavior:"smooth",block:"start"});}
  catch(e){say("Cannot open PO workspace: "+e.message);}
 });
 $("close-po").addEventListener("click",()=>{$("po-workspace").hidden=true;});
 $("po-venue").addEventListener("change",useVenue);
 $("po-venue").addEventListener("input",()=>{if(matchName(options?.venues,value("po-venue")))useVenue();});
 $("po-contact-name").addEventListener("change",useContact);
 $("po-contact-name").addEventListener("input",()=>{
  if(autoContact&&value("po-contact-name")!==autoContact.name){
   if(value("po-contact-phone")===autoContact.phone)$("po-contact-phone").value="";
   autoContact=null;
  }
  if(matchName(options?.contacts,value("po-contact-name")))useContact();
 });
 $("po-contact-phone").addEventListener("input",()=>{$("po-export-contact").value=contactText();});
 $("po-delivery-address").addEventListener("input",()=>{$("po-export-address").value=value("po-delivery-address");});
 $("po-alcohol-enabled").addEventListener("change",showAlcohol);
 $("po-alcohol-filter").addEventListener("input",updateService);
 $("po-alcohol-service").addEventListener("change",event=>{event.currentTarget.title=selectServiceTooltip(event.currentTarget);});
 $("po-add-drink").addEventListener("click",()=>{
  const name=value("po-drink-filter").trim(),servings=number("po-drink-servings");
  if(!options?.recipes.some(x=>x.name===name)||!Number.isSafeInteger(servings)||servings<=0)return say("Choose a listed drink and whole-number servings.");
  const existing=drinks.find(x=>x.name===name);
  if(existing)existing.servings+=servings;else drinks.push({name,servings});
  componentOverrides={};markUnsaved();$("po-drink-filter").value="";renderSelection();
 });
 $("po-add-alcohol").addEventListener("click",()=>{
  const item=options?.alcohol.find(x=>x.name===value("po-alcohol-filter").trim());
  if(!item)return say("Choose an alcohol item from the list.");
  const text=value("po-alcohol-manual"),override=text===""?null:Number(text);
  if(text!==""&&(!Number.isFinite(override)||override<0))return say("Enter a valid non-negative guide quantity.");
  const old=alcohol.find(x=>x.id===item.id);
  if(old){old.service=value("po-alcohol-service");old.override=override;}
  else alcohol.push({id:item.id,service:value("po-alcohol-service"),override});
  componentOverrides={};markUnsaved();$("po-alcohol-filter").value="";$("po-alcohol-manual").value="";renderSelection();
 });
 $("po-drink-selected").addEventListener("click",e=>{if(e.target?.textContent==="Remove")componentOverrides={};});
 $("po-alcohol-selected").addEventListener("click",e=>{if(e.target?.textContent==="Remove")componentOverrides={};});
 $("po-recalculate").addEventListener("click",()=>{markUnsaved();calculate();});
 $("po-reset-overrides").addEventListener("click",async()=>{mealOverrides={};componentOverrides={};quantityOverrides={};sourceOverrides={};markUnsaved();await calculate();});
 for(const id of ["po-filter-supplier","po-filter-category","po-filter-search"])$(id).addEventListener("input",renderTable);
 $("po-save-draft").addEventListener("click",saveDraft);
 $("po-history-open").addEventListener("click",async()=>{
  if(!getProfile()||getProfile().role==="Bartenders")return;
  try{await loadHistory(true);$("po-workspace").hidden=true;$("po-history").hidden=false;$("po-history").scrollIntoView({block:"start"});}
  catch(e){say("Could not load stored orders: "+e.message);}
 });
 $("po-history-close").addEventListener("click",()=>{$("po-history").hidden=true;});
 $("po-history-more").addEventListener("click",async()=>{try{await loadHistory(false);}catch(e){say("Could not load older orders: "+e.message);}});
 $("po-manual-kind").addEventListener("change",manualKind);
 $("po-manual-add").addEventListener("click",()=>{
  if(manualItems.length>=100)return say("A purchase order can hold up to 100 manual lines.");
  const quantity=number("po-manual-qty");
  if(!Number.isFinite(quantity)||quantity<=0||quantity>1000000)return say("Enter a positive purchase quantity up to 1,000,000.");
  const item={key:crypto.randomUUID(),quantity,remarks:value("po-manual-remarks").trim()};
  if(value("po-manual-kind")==="custom"){
   Object.assign(item,{name:value("po-manual-name").trim(),category:value("po-manual-category"),source:value("po-manual-source"),unit:value("po-manual-unit").trim(),unitPrice:value("po-manual-price")===""?null:Number(value("po-manual-price"))});
   if(!item.name||!item.unit||item.unitPrice<0||item.unitPrice>1000000)return say("Enter a name, unit, and a valid net price if known.");
  }else{
   item.catalogId=value("po-manual-catalog");
   if(!item.catalogId)return say("Choose a product from the catalog.");
  }
  manualItems.push(item);$("po-manual-remarks").value="";$("po-manual-name").value="";$("po-manual-price").value="";
  markUnsaved();renderManualItems();calculate();
 });
 $("po-next").addEventListener("click",()=>navigate(stage+1));
 $("po-back").addEventListener("click",()=>navigate(stage-1));
 for(const btn of document.querySelectorAll("#po-workspace [data-po-step]"))btn.addEventListener("click",()=>navigate(Number(btn.dataset.poStep)));
 // Delivery date/time/contact and supplier choices are export-only values, not changes
 // to the saved calculation. Do not hide Word download controls while they are entered.
 const onPoFormChange=event=>{if(event.target?.closest?.("#po-word-export, .po-manual-entry"))return;markUnsaved();};
 $("po-form").addEventListener("input",onPoFormChange);
 $("po-form").addEventListener("change",onPoFormChange);
 $("po-form").addEventListener("submit",event=>event.preventDefault());
}
