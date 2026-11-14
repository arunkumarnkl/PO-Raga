// Live Split purchase workspace. All purchasing decisions are calculated by the Worker.
export function mountPoUI({call,say,$,getProfile,showTool}){
 const MEALS=["Breakfast","Lunch","Dinner"],columns=["Breakfast","Lunch","Reception","Dinner"],hallFields=["Default",...columns];
 const CATEGORY_SEQUENCE=["Water","Juices","Soft Drinks","Mixers","Sparkling Wine / Champagne","Wines","Beer","Spirits","Liqueur","Puree & Syrups","Garnish","Unit List","Glassware","Others"];
 let options=null,drinks=[],alcohol=[],manualItems=[],mealOverrides={},componentOverrides={},quantityOverrides={},sourceOverrides={},mealColumnOverrides={};
 let last=null,savedDraft=null,requestSerial=0,dirty=true,historyOffset=null,historyOrders=[],autoContact=null,contactId="",showDeleted=false;
 const alcoholSlots=new Map();
 let calculationTimer=null,activeCalculation=null,editSerial=0,workspaceSerial=0,lookupSerial=0;
 const calculationInputs=new Set([...hallFields.map(x=>"po-hall-"+x),"po-b","po-l","po-d","po-bt","po-lt","po-dt","po-guests-per-table","po-soft","po-mixers","po-alcohol-enabled","po-small-water",...MEALS.map(meal=>"po-juice-"+meal)]);
 const metadataInputs=new Set(["po-name","po-event-no","po-date","po-venue","po-contact-name","po-contact-phone","po-delivery-address"]);
 const el=(tag,content="")=>{const node=document.createElement(tag);node.textContent=String(content);return node;};
 const value=id=>$(id).value;
 const number=id=>Math.max(0,Number(value(id)||0));
 const integer=value=>{const v=Math.max(0,Number(value)||0),whole=Math.round(v);return whole>0&&Math.abs(v-whole)<=Number.EPSILON*Math.max(1,v)*2?whole:Math.ceil(v);};
 const edited=id=>Boolean(Object.keys(mealOverrides[id]||{}).length||Object.keys(mealColumnOverrides[id]||{}).length||Object.keys(componentOverrides[id]||{}).length||Object.hasOwn(quantityOverrides,id)||Object.hasOwn(sourceOverrides,id));
 const matchName=(list,name)=>list?.find(entry=>entry.name.trim().replace(/\s+/g," ").toLocaleLowerCase("en")===String(name||"").trim().replace(/\s+/g," ").toLocaleLowerCase("en"));
 const contactText=()=>[value("po-contact-name").trim(),value("po-contact-phone").trim()].filter(Boolean).join(" · ");
 const cleanName=name=>String(name||"").trim().replace(/\s+/g," ").toLowerCase();
 const findContact=name=>{
  const matches=(options?.contacts||[]).filter(item=>cleanName(item.name)===cleanName(name));
  return matches.length===1?matches[0]:null;
 };
 const sourceLabel=source=>source==="Unit"?"Warehouse":source;
 const pickers=new Map();
 function searchable(id,items,chosen,{showMeta=false,searchMeta=false}={}){
  const field=$(id),wrap=el("div"),toggle=el("button",""),list=el("div");
  wrap.className="po-picker";
  const label=field.closest("label");
  if(label){
   const group=el("div");group.className="po-picker-field";
   label.before(group);group.append(label,wrap);label.htmlFor=id;wrap.append(field,toggle,list);
  }else{field.before(wrap);wrap.append(field,toggle,list);}
  toggle.type="button";toggle.className="po-picker-arrow";
  toggle.setAttribute("aria-label","Show or hide "+(field.getAttribute("aria-label")||field.placeholder||"choices"));
  list.className="po-picker-list";list.id=id+"-results";list.hidden=true;list.setAttribute("role","listbox");
  field.setAttribute("role","combobox");field.setAttribute("aria-autocomplete","list");field.setAttribute("aria-controls",list.id);field.setAttribute("aria-expanded","false");field.autocomplete="off";
  toggle.setAttribute("aria-controls",list.id);toggle.setAttribute("aria-expanded","false");
  let visible=[],active=-1;
  function close(){list.hidden=true;field.setAttribute("aria-expanded","false");toggle.setAttribute("aria-expanded","false");field.removeAttribute("aria-activedescendant");}
  function select(index){
   const item=visible[index];if(!item)return;
   field.value=item.name;chosen(item);close();
  }
  function highlight(index){
   const nodes=[...list.querySelectorAll('[role="option"]')];
   if(!nodes.length)return;
   active=(index+nodes.length)%nodes.length;
   nodes.forEach((node,i)=>node.setAttribute("aria-selected",String(i===active)));
   field.setAttribute("aria-activedescendant",nodes[active].id);
   nodes[active].scrollIntoView({block:"nearest"});
  }
  function open(all=false){
   const query=cleanName(field.value);
   visible=(items()||[]).filter(item=>all||!query||cleanName([item.name,searchMeta?item.detail:"",item.id||""].join(" ")).includes(query));
   list.replaceChildren();active=-1;field.removeAttribute("aria-activedescendant");
   visible.forEach((item,index)=>{
    const option=el("div",item.name);option.id=list.id+"-"+index;option.setAttribute("role","option");option.setAttribute("aria-selected","false");
    if(showMeta&&item.detail){const detail=el("small",item.detail);option.append(detail);}
    option.addEventListener("pointerdown",event=>event.preventDefault());
    option.addEventListener("click",()=>select(index));list.append(option);
   });
   if(!visible.length){const empty=el("p","No matching saved entries");list.append(empty);}
   list.hidden=false;field.setAttribute("aria-expanded","true");toggle.setAttribute("aria-expanded","true");
  }
  field.addEventListener("focus",()=>open(true));
  field.addEventListener("input",()=>open());
  field.addEventListener("keydown",event=>{
   if(event.key==="Escape"){close();return;}
   if(event.key==="Tab"){close();return;}
   if(["ArrowDown","ArrowUp"].includes(event.key)){
    event.preventDefault();if(list.hidden)open();highlight(active<0&&event.key==="ArrowUp"?visible.length-1:active+(event.key==="ArrowDown"?1:-1));
   }else if(event.key==="Enter"&&!list.hidden&&active>=0){event.preventDefault();select(active);}
  });
  toggle.addEventListener("mousedown",event=>event.preventDefault());
  toggle.addEventListener("click",()=>{const wasHidden=list.hidden;field.focus();if(wasHidden)open(true);else close();});
  wrap.addEventListener("focusout",()=>{queueMicrotask(()=>{if(!wrap.contains(document.activeElement))close();});});
  pickers.set(id,{close});
 }
 function populateMasterChoices(){
  const stats=options.masterSync||{},count=options.contacts?.length||0;
  $("po-master-sync").textContent=stats.missing?.length?"Missing D1 masters: "+stats.missing.join(", "):"";
  const selected=contactId&&(options.contacts||[]).find(item=>String(item.id)===contactId);
  if(selected)chooseContact(selected);
  else if(contactId){contactId="";$("po-contact-status").textContent="Saved contact is no longer in the contact list. Review the name and phone.";}
  else if(value("po-contact-name")&&!value("po-contact-phone"))useContact();
  else if(!value("po-contact-name"))$("po-contact-status").textContent=count?"Choose from "+count+" saved contacts or enter details manually.":"No saved contacts are available. Enter details manually.";
 }
 function useVenue(){
  const venue=matchName(options?.venues,value("po-venue"));
  if(!venue)return;
  $("po-delivery-address").value=venue.address||"";
  $("po-export-address").value=venue.address||"";
 }
 function chooseContact(contact){
  contactId=String(contact.id??"");
  $("po-contact-name").value=contact.name;
  $("po-contact-phone").value=contact.phone||"";
  autoContact={name:contact.name,phone:contact.phone||""};
  $("po-export-contact").value=contactText();
  $("po-contact-status").textContent=contact.phone?"Synced from saved contacts.":"This saved contact has no phone number. Enter it if needed.";
 }
 function useContact(){
  const contact=(contactId&&(options?.contacts||[]).find(item=>String(item.id)===contactId&&cleanName(item.name)===cleanName(value("po-contact-name"))))||findContact(value("po-contact-name"));
  if(contact&&(!value("po-contact-phone")||autoContact))chooseContact(contact);
  else $("po-export-contact").value=contactText();
 }
 function renderSelection(){
  for(const [id,entries,describe] of [
    ["po-drink-selected",drinks,x=>x.name+" · "+(x.session||"Shared")+" · "+x.servings+" servings"],
    ["po-alcohol-selected",alcohol,x=>{const item=options?.alcohol.find(a=>a.id===x.id);return (item?.name||x.id)+" · "+(isBeer(item)?beerServiceLabel:isSparkling(item)?"Reception Only":x.service)+(x.override!==null&&x.override!==undefined?" · override "+x.override:" · guide");}]
  ]){
   const target=$(id);target.replaceChildren();
   if(!entries.length)target.append(el("p","Nothing selected"));
   entries.forEach((item,index)=>{const row=el("div"),remove=el("button","Remove");row.append(el("span",describe(item)));
    row.className="selection";remove.type="button";remove.className="secondary";remove.addEventListener("click",()=>{entries.splice(index,1);
    if(entries===alcohol){for(const slots of alcoholSlots.values())for(let i=0;i<slots.length;i++)if(slots[i]===item.id)slots[i]="";clearAlcoholOverride(item.id);renderAlcoholSlots();}
    else for(const patch of Object.values(componentOverrides))delete patch.RecDrinks;
    markUnsaved();renderSelection();scheduleCalculation();});
    if(entries===drinks&&separateDrinkHalls()&&!item.session){
    const split=el("button","Split servings");split.type="button";split.className="secondary";
    split.addEventListener("click",()=>{
     $("po-drink-filter").value=item.name;$("po-drink-reception").value=0;$("po-drink-dinner").value=item.servings;
     $("po-drink-reception").focus();
    });row.append(split);
   }
   row.append(remove);target.append(row);
   });
  }
 }
 function renderManualItems(){
  const target=$("po-manual-list");target.replaceChildren();
  for(const item of manualItems){
   const catalogItem=options?.catalog?.find(x=>x.id===item.catalogId);
   if(softPackageOff()&&(catalogItem?.softPackageProduct||["Water","Juices","Soft Drinks","Mixers"].includes(item.category)))continue;
   const name=item.name||catalogItem?.name||"Catalog item";
   const row=el("div",name+" · +"+item.quantity+(item.unit?" "+item.unit:"")),remove=el("button","Remove");
   row.className="selection";remove.type="button";remove.className="secondary";
   remove.setAttribute("aria-label","Remove manual quantity for "+name);
   remove.addEventListener("click",()=>{manualItems=manualItems.filter(x=>x.key!==item.key);delete quantityOverrides["manual-"+item.key];delete sourceOverrides["manual-"+item.key];markUnsaved();renderManualItems();scheduleCalculation();});
   row.append(remove);target.append(row);
  }
 }
 function manualKind(){
  const custom=value("po-manual-kind")==="custom";$("po-manual-catalog-wrap").closest(".po-picker-field").hidden=custom;
  for(const label of document.querySelectorAll("[data-po-custom]"))label.hidden=!custom;
 }
 function populateOptions(){
  for(const meal of MEALS){
   const select=$("po-juice-"+meal),previous=select.value;select.replaceChildren();
   for(const juice of options.juices||[]){
    const option=el("option",juice.name);option.value=String(juice.id);select.append(option);
   }
   const preferred=previous||String(options.defaults?.juiceIds?.[meal]||"");
   if([...select.options].some(opt=>opt.value===preferred))select.value=preferred;
  }
  const categories=$("po-manual-category");categories.replaceChildren(...CATEGORY_SEQUENCE.map(x=>new Option(x,x)));categories.value="Others";
  populateMasterChoices();
 }
 function updateService(){
  const selected=matchName(options?.alcohol,value("po-alcohol-filter")),services=availableServices(selected),target=$("po-alcohol-service");
  target.replaceChildren();
  const labels={"Reception Only":"Reception","Whole Evening":"Whole eve","On Table":"Table","From Bar":"Bar","Bar":"Bar"};
  for(const service of services){const opt=el("option",isBeer(selected)?"50:50":labels[service]||service);opt.value=service;opt.title=isBeer(selected)?beerServiceLabel:service;target.append(opt);}
  target.disabled=isBeer(selected)||isSparkling(selected);
  target.title=selectServiceTooltip(target);
 }
 const selectServiceTooltip=select=>select.selectedOptions[0]?.title||select.value;
 const alcoholCategory=item=>item.categoryKey||cleanName(item.category)||"other alcohol";
 const isBeer=item=>/^beers?$/.test(cleanName(item?.categoryKey||item?.category||""));
 const isSparkling=item=>/prosecco|sparkling|champagne/i.test(item?.categoryKey||item?.category||"");
 const beerServiceLabel="50:50 · Reception (1.5 hrs) / Dinner";
 const availableServices=item=>isSparkling(item)?["Reception Only"]:!isBeer(item)&&item?.services?.length?item.services:["Bar"];
 const softPackageOff=()=>value("po-soft")==="None";
 const availableCatalog=()=>options?.catalog?.filter(item=>!softPackageOff()||!item.softPackageProduct)||[];
 function clearAlcoholOverride(id){
  if(!id)return;
  delete quantityOverrides[id];
  if(componentOverrides[id]){
   delete componentOverrides[id].Alcohol;
   if(!Object.keys(componentOverrides[id]).length)delete componentOverrides[id];
  }
 }
 function hydrateAlcoholSlots(){
  alcoholSlots.clear();
  for(const selection of alcohol){
   const item=options?.alcohol?.find(entry=>entry.id===selection.id);
   if(!item)continue;
   const category=alcoholCategory(item),slots=alcoholSlots.get(category)||["",""];
   const position=slots.indexOf("");if(position>=0)slots[position]=selection.id;
   alcoholSlots.set(category,slots);
  }
 }
 function renderAlcoholSlots(focusKey){
  const target=$("po-alcohol-category-slots");target.replaceChildren();
  const categories=new Map();
  for(const item of options?.alcohol||[]){
   const key=alcoholCategory(item);
   if(!categories.has(key))categories.set(key,{name:item.category||"Other alcohol",items:[]});
   categories.get(key).items.push(item);
  }
  let restoreFocus;
  for(const [key,{name,items}] of categories){
   const slots=alcoholSlots.get(key)||["",""];
   alcoholSlots.set(key,slots);
   const group=el("fieldset");group.className="po-alcohol-category";group.append(el("legend",name));
   for(const [index,selectedId] of slots.entries()){
    const row=el("div"),product=el("select"),service=el("select");
    row.className="po-alcohol-slot";
    const selection=alcohol.find(entry=>entry.id===selectedId),selectedItem=items.find(entry=>entry.id===selectedId);
    product.setAttribute("aria-label",name+" product "+(index+1));
    product.append(new Option("Select product "+(index+1),""));
    const selectedElsewhere=new Set(alcohol.filter(x=>x.id!==selectedId).map(x=>x.id));
    for(const item of items){const choice=new Option(item.name,item.id);choice.disabled=selectedElsewhere.has(item.id);product.append(choice);}
    product.value=selectedItem?selectedId:"";
    service.setAttribute("aria-label",name+" service "+(index+1));
    const beer=isBeer(selectedItem),sparkling=isSparkling(selectedItem),fixed=beer||sparkling;
    for(const choice of availableServices(selectedItem))service.append(new Option(beer?"50:50":choice,choice));
    if(!fixed&&selection?.service&&!Array.from(service.options).some(o=>o.value===selection.service))service.append(new Option(selection.service,selection.service));
    service.value=fixed?service.options[0].value:selection?.service||service.options[0].value;service.disabled=!selectedItem||fixed;
    if(beer){service.title=beerServiceLabel;service.setAttribute("aria-description",beerServiceLabel);}
    product.addEventListener("change",()=>{
     const next=items.find(item=>item.id===product.value),oldIndex=alcohol.findIndex(entry=>entry.id===selectedId);
     if(next&&alcohol.some(entry=>entry.id===next.id&&entry.id!==selectedId))return;
     if(oldIndex>=0)alcohol.splice(oldIndex,1);
     clearAlcoholOverride(selectedId);
     if(next)alcohol.splice(oldIndex<0?alcohol.length:oldIndex,0,{id:next.id,service:availableServices(next)[0],override:null});
     slots[index]=next?.id||"";
     markUnsaved();renderSelection();renderAlcoholSlots([key,index]);scheduleCalculation();
    });
    service.addEventListener("change",()=>{
     if(!selection)return;
     selection.service=service.value;selection.override=null;clearAlcoholOverride(selection.id);
     markUnsaved();renderSelection();scheduleCalculation();
    });
    if(focusKey?.[0]===key&&focusKey[1]===index)restoreFocus=product;
    row.append(product,service);group.append(row);
   }
   target.append(group);
  }
  restoreFocus?.focus({preventScroll:true});
 }
 function showAlcohol(){
  const enabled=value("po-alcohol-enabled")==="yes";
  $("po-alcohol-panel").hidden=!enabled;$("po-no-alcohol-note").hidden=enabled;
  if(enabled)renderAlcoholSlots();
 }
 function showSoftPackage(){
  const off=softPackageOff();
  $("po-soft-options").hidden=off;$("po-mixers-field").hidden=off;$("po-no-soft-note").hidden=!off;pickers.get("po-manual-catalog")?.close();
  const selected=matchName(options?.catalog,value("po-manual-catalog"));
  if(off&&selected?.softPackageProduct)$("po-manual-catalog").value="";
  for(const option of $("po-manual-category").options){
   const excluded=off&&["Water","Juices","Soft Drinks","Mixers"].includes(option.value);
   option.disabled=excluded;option.hidden=excluded;
  }
  if($("po-manual-category").selectedOptions[0]?.disabled)$("po-manual-category").value="Others";
 }
 const hallValues=()=>Object.fromEntries(hallFields.map(x=>[x,value("po-hall-"+x).trim()]).filter(([,v])=>v));
 function separateDrinkHalls(){
  const halls=hallValues(),base=halls.Default||"";
  return cleanName(halls.Reception||base)!==cleanName(halls.Dinner||base);
 }
 function updateHallControls(){
  const split=separateDrinkHalls();
  $("po-drink-split").hidden=$("po-drink-split-note").hidden=!split;
  $("po-drink-servings").hidden=split;
  const main=value("po-hall-Default").trim();
  for(const session of columns)$("po-hall-"+session).placeholder=main||"Same as default";
 }
 function plan(){
  const guests={Breakfast:number("po-b"),Lunch:number("po-l"),Dinner:number("po-d")},tables={};
  for(const [meal,id] of [["Breakfast","po-bt"],["Lunch","po-lt"],["Dinner","po-dt"]])if(value(id)!=="")tables[meal]=number(id);
  return {eventName:value("po-name").trim(),eventNumber:value("po-event-no").trim(),guestsPerTable:number("po-guests-per-table"),manualItems,eventDate:value("po-date"),venue:value("po-venue").trim(),
   contactOnDayId:contactId,contactOnDayName:value("po-contact-name").trim(),contactOnDayPhone:value("po-contact-phone").trim(),deliveryAddress:value("po-delivery-address").trim(),
   guests,tables,juiceIds:Object.fromEntries(MEALS.map(meal=>[meal,value("po-juice-"+meal)]).filter(([,id])=>id)),smallWater:$("po-small-water").checked,softPackage:value("po-soft"),
   mixerPackage:value("po-mixers"),alcoholPackage:value("po-alcohol-enabled")==="yes",
   halls:hallValues(),drinks,alcohol,mealColumnOverrides,mealOverrides,componentOverrides,quantityOverrides,sourceOverrides};
 }
 function fillSelect(id,values,allLabel){
  const select=$(id),previous=select.value;select.replaceChildren();
  const first=el("option",allLabel);first.value="";select.append(first);
  for(const entry of values){const o=el("option",id==="po-filter-supplier"&&entry==="Unit"?"Warehouse":entry);o.value=entry;select.append(o);}
  select.value=values.includes(previous)?previous:"";
 }
 function renderTable(){
  const body=$("po-order-table"),focused=document.activeElement;
  const activeKey=focused&&body.contains(focused)?focused.dataset.poCell:null,activeValue=activeKey?focused.value:null;
  body.replaceChildren();
  if(!last)return;
  const source=value("po-filter-supplier"),category=value("po-filter-category"),search=value("po-filter-search").trim().toLowerCase();
  const visible=last.breakdownRows.filter(row=>(!source||row.source===source)&&(!category||row.category===category)&&(!search||(row.id+" "+row.ingredient).toLowerCase().includes(search)));
  const sections=new Map();
  for(const [source,name] of [["Supplier","Supplier"],["Majestics","Majestics"],["Unit","Warehouse"]]){
   const rows=visible.filter(row=>row.source===source);
   if(!rows.length)continue;
   const panel=el("section");panel.className="po-supplier-group";panel.dataset.source=source;
   const heading=el("h4",name);heading.id="po-source-"+source;panel.setAttribute("aria-labelledby",heading.id);
   const total=el("span",rows.length+" "+(rows.length===1?"item":"items"));total.className="po-supplier-count";heading.append(total);
   const table=$("po-supplier-table-template").content.firstElementChild.cloneNode(true);
   table.setAttribute("aria-labelledby",heading.id);panel.append(heading,table);body.append(panel);
   sections.set(source,table.tBodies[0]);
  }
  const makeInput=(row,key,amount)=>{
   const cell=el("td");cell.className="po-num";cell.dataset.label={Breakfast:"Bf",Lunch:"L",Reception:"Rec",Dinner:"Dinner","Order Qty":"Order"}[key];
   const allowed=key==="Order Qty"||(row.sessionEditable?.[key]??(key==="Dinner"?row.editable?.Dinner||row.editable?.RecDrinks||row.editable?.Alcohol:row.editable?.[key]))===true;
   if(!allowed){cell.append(el("span","—"));cell.classList.add("po-unavailable");return cell;}
   const input=el("input");input.type="number";input.step="1";input.min="0";input.max="1000000";
   const empty=key===(row.warningSession||(row.warning?"Dinner":null));
   input.value=empty?"":String(integer(amount));if(empty){input.placeholder="Qty";input.setAttribute("aria-invalid","true");}
   input.dataset.poCell=row.id+"|"+key;input.setAttribute("aria-label",key+" quantity for "+row.ingredient);
   const hasOverride=key==="Order Qty"?Object.hasOwn(quantityOverrides,row.id):
       Object.hasOwn(mealColumnOverrides[row.id]||{},key)||Object.hasOwn(mealOverrides[row.id]||{},key);
   if(hasOverride)cell.classList.add("po-edited");
   if(key==="Order Qty"){
    input.title="Calculated "+row.computed+" "+row.unit+" before any manual override";
    input.setAttribute("aria-description","Automatic quantity: "+row.computed+" "+row.unit);
   }
   input.addEventListener("change",()=>{
    const qty=input.value===""?NaN:Number(input.value);
    if(!Number.isSafeInteger(qty)||qty<0||qty>1000000){say("Please enter a whole number from 0 to 1,000,000.");input.value=empty?"":String(integer(amount));return;}
    if(key==="Order Qty")quantityOverrides[row.id]=qty;
    else(mealColumnOverrides[row.id]??={})[key]=qty;
    markUnsaved();scheduleCalculation();
   });
   cell.append(input);
   if(row.beerService&&["Reception","Dinner"].includes(key)){
    const hall=row.beerService.splitHalls?(key==="Reception"?row.beerService.receptionHall:row.beerService.dinnerHall)||"Main hall":"";
    const exact=Number(Number(amount).toFixed(3));
    if(hall||exact!==integer(amount)){
     const info=el("small",[hall,exact!==integer(amount)?exact+" before rounding":""].filter(Boolean).join(" · "));
     info.className="po-beer-hall";cell.append(info);
     input.setAttribute("aria-description",info.textContent);
    }
   }
   if(key==="Order Qty"){const unit=el("small",row.unit);unit.className="po-order-unit";cell.classList.add("po-order-qty");cell.append(unit);}
   if(key==="Order Qty"&&hasOverride){const note=el("small","Auto "+row.computed);note.className="po-auto-note";cell.append(note);}
   return cell;
  };
  for(const row of visible){
   const tr=el("tr");
   if(row.warning)tr.className="po-row-warning";
   const ingredient=el("td");ingredient.className="po-product-col";ingredient.append(el("span",row.ingredient));
   if(row.beerService){const info=el("small",beerServiceLabel);info.className="po-beer-service";ingredient.append(info);}
   if(row.manualQuantity){const note=el("small","Manual +"+row.manualQuantity);note.className="po-auto-note";ingredient.append(note);}
   if(row.hallRounding?.difference>0){
    const h=row.hallRounding,notes=el("small","By hall: "+h.allocations.map(x=>x.hall+" "+x.quantity).join(" · ")+" = "+h.total+"; pooled: "+h.pooled+" (+"+h.difference+")."+(row.quantity!==h.total?" Ordered: "+row.quantity+" (manual).":""));
    notes.className="po-hall-note";ingredient.append(notes);
   }
   if(row.warning){const note=el("small",row.warning);note.className="po-row-warning-text";ingredient.append(note);}
   const details=el("div");details.className="po-line-extra";
   details.append(el("small",[row.id.startsWith("manual-")?"":row.id,row.category,row.priceMissing?"No price":"£"+Number(row.net||0).toFixed(2)].filter(Boolean).join(" · ")));
   const select=el("select");select.setAttribute("aria-label","Source for "+row.ingredient);
   for(const name of ["Supplier","Majestics","Unit"]){const option=el("option",sourceLabel(name));option.value=name;option.selected=name===row.source;select.append(option);}
   select.addEventListener("change",()=>{sourceOverrides[row.id]=select.value;markUnsaved();scheduleCalculation();});
   const reset=el("button","Reset");reset.type="button";reset.className="po-row-reset secondary";reset.setAttribute("aria-label","Reset all edits for "+row.ingredient);reset.disabled=!edited(row.id);
   reset.addEventListener("click",()=>{delete mealOverrides[row.id];delete mealColumnOverrides[row.id];delete componentOverrides[row.id];delete quantityOverrides[row.id];delete sourceOverrides[row.id];markUnsaved();scheduleCalculation();});
   details.append(select,reset);ingredient.append(details);
   tr.append(ingredient);
   for(const col of columns){
    const legacy=(row.components?.[col]||0)+(col==="Dinner"?(row.components?.RecDrinks||0)+(row.components?.Alcohol||0):0);
    tr.append(makeInput(row,col,row.sessionQuantities?.[col]??legacy));
   }
   tr.append(makeInput(row,"Order Qty",row.quantity));
   sections.get(row.source)?.append(tr);
  }
  if(activeKey){
   const next=[...body.querySelectorAll("[data-po-cell]")].find(node=>node.dataset.poCell===activeKey);
   if(next){next.value=activeValue;next.focus({preventScroll:true});}
  }
  if(!visible.length)body.append(el("p",last.breakdownRows.length?"No products match these filters.":"Enter guest counts or add an item to start the order."));
  $("po-row-count").textContent=visible.length+" of "+last.breakdownRows.length+" ingredients · numbers shown as whole units; calculated from unrounded quantities.";
 }
 function renderResult(result){
  last=result;
  const rows=result.breakdownRows||[];
  for(const chip of $("po-session-summary").querySelectorAll("[data-po-summary]")){
   const meal=chip.dataset.poSummary,guests=result.meta?.guestCount?.[meal]??0,tables=result.meta?.tableCount?.[meal]??0;
   chip.textContent=meal+" · "+guests+" "+(guests===1?"guest":"guests")+" · "+tables+" "+(tables===1?"table":"tables");
  }
  fillSelect("po-filter-supplier",[...new Set(rows.map(r=>r.source))].sort(),"All sources");
  fillSelect("po-filter-category",[...new Set(rows.map(r=>r.category))].sort((a,b)=>CATEGORY_SEQUENCE.indexOf(a)-CATEGORY_SEQUENCE.indexOf(b)),"All categories");
  renderTable();
  $("po-total").textContent="All suppliers · Net £"+result.totals.net.toFixed(2)+" · VAT £"+result.totals.vat.toFixed(2)+" · Gross £"+result.totals.gross.toFixed(2)+(result.totals.unpriced?" · Excludes "+result.totals.unpriced+" unpriced line(s)":"");
  const issues=$("po-issues");issues.textContent=(result.issues||[]).join(" · ");issues.hidden=!issues.textContent;
  $("po-no-alcohol-note").textContent=result.excludedAlcohol?.length?
   "Alcohol package off. Excluded from recipes: "+result.excludedAlcohol.join(", ")+".":"Alcohol package off. Alcoholic ingredients are excluded.";

 }
 function liveStatus(message,state="idle"){
  const status=$("po-live-status");status.textContent=message;status.dataset.state=state;
 }
 function cancelCalculation(){
  clearTimeout(calculationTimer);calculationTimer=null;requestSerial++;
  activeCalculation?.abort();activeCalculation=null;
  $("po-recalculate").disabled=false;
  $("po-output").removeAttribute("aria-busy");
 }
 function scheduleCalculation(){
  cancelCalculation();
  if($("po-workspace").hidden||!options)return;
  liveStatus("Updating quantities…","busy");
  $("po-output").setAttribute("aria-busy","true");
  calculationTimer=setTimeout(()=>{calculationTimer=null;calculate();},325);
 }
 async function calculate(){
  if(!getProfile()||getProfile().role==="Bartenders"||$("po-workspace").hidden)return;
  cancelCalculation();
  const serial=requestSerial,controller=new AbortController();activeCalculation=controller;
  $("po-recalculate").disabled=true;$("po-output").setAttribute("aria-busy","true");
  liveStatus("Calculating…","busy");
  try{
   const result=await call("/api/po/calculate","POST",plan(),{},controller.signal);
   if(serial===requestSerial){
    renderResult(result);
    const unresolved=result.unresolvedGuides?.length||0;
    liveStatus(result.issues.length?"Check calculation errors":unresolved?"Enter quantities on "+unresolved+" red "+(unresolved===1?"row":"rows"):"Quantities up to date",result.issues.length||unresolved?"error":"ready");
   }
  }catch(e){
   if(serial===requestSerial)liveStatus((last?"Quantities not updated · ":"Calculation unavailable · ")+e.message,"error");
  }finally{
   if(serial===requestSerial){
    activeCalculation=null;$("po-recalculate").disabled=false;$("po-output").removeAttribute("aria-busy");
   }
  }
 }
 function setRibbon(open){
  $("po-ribbon").hidden=!open;$("po-form").classList.toggle("po-ribbon-collapsed",!open);
  const btn=$("po-toggle-ribbon");btn.setAttribute("aria-expanded",String(open));btn.textContent=open?"Hide input ribbon":"Show input ribbon";
 }
 function setExportPanel(open){
  $("po-save-export").hidden=!open;$("po-toggle-export").setAttribute("aria-expanded",String(open));
 }

 function exportStatus(message,isError=false){
  const target=$("po-export-message");target.textContent=message;
  target.classList.toggle("error",isError);
 }
 function markUnsaved(){
  editSerial++;dirty=true;$("po-word-export").hidden=true;$("po-word-preview").hidden=true;
  $("po-export-message").textContent="Save the updated purchase order before downloading Word files.";
 }
 async function loadExportOptions(){
  if(!savedDraft||dirty){$("po-word-export").hidden=true;return;}
  const draft=savedDraft,version=workspaceSerial;
  const info=await call("/api/po/orders/"+encodeURIComponent(draft.id)+"/export-options");
  if(savedDraft!==draft||dirty||version!==workspaceSerial)return;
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
   const halls=Object.entries(data.halls||{}).filter(([,hall])=>hall);
   if(halls.length)target.append(el("p",halls.map(([session,hall])=>session+": "+hall).join(" · ")));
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
  const version=workspaceSerial,atEdit=editSerial;
  try{
   const result=await call(savedDraft?"/api/po/orders/"+savedDraft.id:"/api/po/orders",savedDraft?"PATCH":"POST",{...info,...(savedDraft?{expectedRevision:savedDraft.revision}:{})});
   if(version!==workspaceSerial)return;
   savedDraft=result.order;
   if(atEdit!==editSerial){
    $("po-save-status").textContent="Saved draft "+savedDraft.number+". Newer edits are not saved yet.";
    return;
   }
   cancelCalculation();dirty=false;
   if(result.snapshot)renderResult(result.snapshot);
   liveStatus("Saved quantities shown","ready");
   $("po-save-status").textContent="Saved draft "+savedDraft.number+" · revision "+savedDraft.revision;
   say("Purchase order saved. Review the supplier Word preview and delivery details before sending.",true);
   try{await loadExportOptions();}catch(e){$("po-save-status").textContent="Draft saved, but Word options could not load: "+e.message;exportStatus("Word options: "+e.message,true);}
  }catch(e){const message="Could not save draft: "+e.message;$("po-save-status").textContent=message;say(message);}
  finally{btn.disabled=false;}
 }
 async function openDraft(item){
  const lookup=++lookupSerial;
  const doc=await call("/api/po/orders/"+encodeURIComponent(item.id)),p=doc.plan;
  if(lookup!==lookupSerial||$("po-history").hidden)return;
  workspaceSerial++;cancelCalculation();
  savedDraft=doc.order.status==="Draft"?{id:doc.order.id,number:doc.order.number,revision:doc.order.revision}:null;
  dirty=false;
  $("po-name").value=p.eventName;$("po-event-no").value=p.eventNumber||"";$("po-guests-per-table").value=p.guestsPerTable||10;$("po-date").value=p.eventDate;$("po-venue").value=p.venue;
  contactId=String(p.contactOnDayId||"");
  const linked=contactId&&(options?.contacts||[]).find(x=>String(x.id)===contactId);
  if(linked)chooseContact(linked);
  else{
   contactId="";autoContact=null;
   $("po-contact-name").value=p.contactOnDayName||"";
   $("po-contact-phone").value=p.contactOnDayPhone||findContact(value("po-contact-name"))?.phone||"";
   $("po-contact-status").textContent=$("po-contact-name").value?"Contact loaded from the saved PO.":"Choose a saved contact or enter details manually.";
  }
  $("po-delivery-address").value=p.deliveryAddress||matchName(options?.venues,p.venue)?.address||"";
  $("po-export-date").value=p.eventDate||"";$("po-export-time").value="";
  $("po-export-contact").value=contactText();
  $("po-export-address").value=$("po-delivery-address").value;
  for(const [meal,id] of [["Breakfast","po-b"],["Lunch","po-l"],["Dinner","po-d"]])$(id).value=p.guests?.[meal]||0;
  for(const [meal,id] of [["Breakfast","po-bt"],["Lunch","po-lt"],["Dinner","po-dt"]])$(id).value=p.tables?.[meal]??"";
  $("po-soft").value=p.softPackage;$("po-mixers").value=p.mixerPackage;
  $("po-alcohol-enabled").value=p.alcoholPackage?"yes":"no";
  $("po-small-water").checked=!!p.smallWater;
  for(const meal of MEALS){
   const select=$("po-juice-"+meal);
   const requested=String(p.juiceIds?.[meal]||options?.defaults?.juiceIds?.[meal]||"");
   if([...select.options].some(opt=>opt.value===requested))select.value=requested;
  }
  for(const session of hallFields)$("po-hall-"+session).value=p.halls?.[session]||"";updateHallControls();
  drinks=p.drinks||[];alcohol=p.alcohol||[];manualItems=p.manualItems||[];hydrateAlcoholSlots();showAlcohol();showSoftPackage();renderManualItems();
  mealColumnOverrides=p.mealColumnOverrides||{};mealOverrides=p.mealOverrides||{};componentOverrides=p.componentOverrides||{};
  quantityOverrides=p.quantityOverrides||{};sourceOverrides=p.sourceOverrides||{};
  renderSelection();showTool("po-workspace");setExportPanel(false);
  $("po-save-status").textContent="Opened "+item.number+" · revision "+item.revision+(item.status!=="Draft"?" (new save will create a new draft)":"");
  renderResult(doc.snapshot);
  liveStatus("Saved quantities shown","ready");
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
   button.addEventListener("click",async()=>{
    const lookup=++lookupSerial;
    try{
     const data=await call("/api/po/options");
     if(lookup!==lookupSerial||$("po-history").hidden)return;
     options=data;populateOptions();await openDraft(item);
    }catch(e){say("Draft retrieval: "+e.message);}
   });
   const archive=el("button",showDeleted?"Restore":"Delete");archive.type="button";archive.className="secondary po-delete";
   archive.setAttribute("aria-label",(showDeleted?"Restore ":"Delete ")+item.number);
   archive.addEventListener("click",async()=>{
    const deleting=!showDeleted;
    if(deleting&&!window.confirm("Move "+item.number+" to Deleted POs? You can restore it later."))return;
    archive.disabled=true;const lookup=lookupSerial;
    try{
     await call("/api/po/orders/"+encodeURIComponent(item.id)+(deleting?"/cancel":"/restore"),"POST",{expectedRevision:item.revision});
     if(deleting&&savedDraft?.id===item.id){savedDraft=null;markUnsaved();$("po-save-status").textContent="This order was deleted. Saving will create a new draft.";}
     if(lookup===lookupSerial)await loadHistory(true);
     say(deleting?"PO moved to Deleted POs.":"PO restored to Stored POs.",true);
    }catch(e){say(e.message);archive.disabled=false;}
   });
   const actions=el("div");actions.className="po-archive-actions";actions.append(showDeleted?archive:button);if(!showDeleted)actions.append(archive);
   row.append(el("span",item.number+" · "+item.eventName),actions);parent.append(row);
  }
  if(!historyOrders.length)body.append(el("p",showDeleted?"No deleted purchase orders.":"No saved purchase orders."));
  $("po-history-more").hidden=historyOffset===null;
 }
 async function loadHistory(reset){
  const button=$("po-history-more");button.disabled=true;
  const lookup=lookupSerial;
  try{
   const result=await call("/api/po/orders?offset="+(reset?0:historyOffset)+(showDeleted?"&deleted=1":""));
   if(lookup!==lookupSerial)return false;
   historyOrders=reset?result.orders:[...historyOrders,...result.orders];historyOffset=result.nextOffset??null;renderHistory();
   return true;
  }
  finally{button.disabled=false;}
 }
 $("open-po").addEventListener("click",async()=>{
  if(!getProfile()||getProfile().role==="Bartenders")return;
  const lookup=++lookupSerial;
  try{
   const data=await call("/api/po/options");
   if(lookup!==lookupSerial)return;
   options=data;populateOptions();renderSelection();renderManualItems();showAlcohol();showSoftPackage();showTool("po-workspace");
   if(!savedDraft||dirty||!last)scheduleCalculation();
  }catch(e){say("Cannot open PO workspace: "+e.message);}
 });
 $("close-po").addEventListener("click",()=>{showTool(null);$("open-po").focus();});
 $("po-toggle-ribbon").addEventListener("click",()=>setRibbon($("po-ribbon").hidden));
 $("po-toggle-export").addEventListener("click",async()=>{
  const open=$("po-save-export").hidden;setExportPanel(open);
  if(open){
   $("po-save-export").scrollIntoView({block:"nearest"});
   if(savedDraft&&!dirty&&$("po-word-export").hidden)try{await loadExportOptions();}catch(e){exportStatus("Word options: "+e.message,true);}
  }
 });
 $("po-line-details").addEventListener("click",()=>{
  const expanded=$("po-order-table").classList.toggle("po-show-details");
  $("po-line-details").setAttribute("aria-expanded",String(expanded));
  $("po-detail-actions").hidden=!expanded;renderTable();
 });
 $("po-venue").addEventListener("change",useVenue);
 $("po-venue").addEventListener("input",()=>{if(matchName(options?.venues,value("po-venue")))useVenue();});
 $("po-contact-name").addEventListener("change",useContact);
 $("po-contact-name").addEventListener("input",()=>{
  if(autoContact&&cleanName(value("po-contact-name"))!==cleanName(autoContact.name)){
   if(value("po-contact-phone")===autoContact.phone)$("po-contact-phone").value="";
   autoContact=null;contactId="";
   $("po-contact-status").textContent="Select a matching saved contact or enter the phone number.";
  }
  const match=findContact(value("po-contact-name"));
  if(match&&!value("po-contact-phone"))chooseContact(match);
 });
 $("po-contact-phone").addEventListener("input",()=>{
  if(autoContact&&value("po-contact-phone")!==autoContact.phone){contactId="";autoContact=null;$("po-contact-status").textContent="Phone entered manually.";}
  $("po-export-contact").value=contactText();
 });
 $("po-delivery-address").addEventListener("input",()=>{$("po-export-address").value=value("po-delivery-address");});
 $("po-alcohol-enabled").addEventListener("change",showAlcohol);
 $("po-soft").addEventListener("change",()=>{showSoftPackage();renderManualItems();});
 $("po-alcohol-filter").addEventListener("input",updateService);
 $("po-alcohol-service").addEventListener("change",event=>{event.currentTarget.title=selectServiceTooltip(event.currentTarget);});
 $("po-add-drink").addEventListener("click",()=>{
  const name=matchName(options?.recipes,value("po-drink-filter"))?.name,split=separateDrinkHalls();
  const inputs=split?[["Reception",number("po-drink-reception")],["Dinner",number("po-drink-dinner")]]:[[null,number("po-drink-servings")]];
  if(!name||inputs.some(([,qty])=>!Number.isSafeInteger(qty)||qty>100000)||!inputs.some(([,qty])=>qty>0))return say("Choose a listed drink and enter whole-number servings.");
  if(inputs.some(([session,servings])=>servings+(drinks.find(x=>x.name===name&&(x.session||null)===session)?.servings||0)>100000))return say("Limit each drink to 100,000 servings per session.");
  if(split)drinks=drinks.filter(x=>x.name!==name||x.session);
  for(const [session,servings] of inputs){
   if(!servings)continue;
   const existing=drinks.find(x=>x.name===name&&(x.session||null)===session);
   if(existing)existing.servings+=servings;else drinks.push({name,servings,...(session?{session}:{})});
  }
  for(const patch of Object.values(componentOverrides))delete patch.RecDrinks;
  markUnsaved();$("po-drink-filter").value="";$("po-drink-reception").value=0;$("po-drink-dinner").value=0;pickers.get("po-drink-filter")?.close();renderSelection();scheduleCalculation();
 });
 $("po-add-alcohol").addEventListener("click",()=>{
  const item=matchName(options?.alcohol,value("po-alcohol-filter"));
  if(!item)return say("Choose an alcohol item from the list.");
  const text=value("po-alcohol-manual"),override=text===""?null:Number(text);
  if(text!==""&&(!Number.isFinite(override)||override<0))return say("Enter a valid non-negative guide quantity.");
  const old=alcohol.find(x=>x.id===item.id);
  if(old){old.service=value("po-alcohol-service");old.override=override;}
  else alcohol.push({id:item.id,service:value("po-alcohol-service"),override});
  clearAlcoholOverride(item.id);renderAlcoholSlots();markUnsaved();$("po-alcohol-filter").value="";$("po-alcohol-manual").value="";pickers.get("po-alcohol-filter")?.close();renderSelection();scheduleCalculation();
 });
 $("po-recalculate").addEventListener("click",()=>{markUnsaved();calculate();});
 $("po-reset-overrides").addEventListener("click",()=>{mealOverrides={};mealColumnOverrides={};componentOverrides={};quantityOverrides={};sourceOverrides={};markUnsaved();scheduleCalculation();});
 for(const id of ["po-filter-supplier","po-filter-category","po-filter-search"])$(id).addEventListener("input",renderTable);
 $("po-save-draft").addEventListener("click",saveDraft);
 $("po-history-open").addEventListener("click",async()=>{
  if(!getProfile()||getProfile().role==="Bartenders")return;
  lookupSerial++;
  try{if(await loadHistory(true))showTool("po-history");}
  catch(e){say("Could not load stored orders: "+e.message);}
 });
 $("po-history-deleted").addEventListener("click",async()=>{
  showDeleted=!showDeleted;lookupSerial++;
  $("po-history-deleted").setAttribute("aria-pressed",String(showDeleted));
  $("po-history-deleted").textContent=showDeleted?"Back to Stored POs":"Deleted POs";
  try{await loadHistory(true);}catch(e){say("Could not load orders: "+e.message);}
 });
 $("po-history-close").addEventListener("click",()=>{showTool(null);$("po-history-open").focus();});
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
   item.catalogId=(matchName(availableCatalog(),value("po-manual-catalog"))||availableCatalog().find(x=>String(x.id)===value("po-manual-catalog").trim()))?.id;
   if(!item.catalogId)return say("Choose a product from the catalog.");
  }
  manualItems.push(item);$("po-manual-remarks").value="";$("po-manual-name").value="";$("po-manual-price").value="";
  markUnsaved();renderManualItems();scheduleCalculation();
 });
 // Only committed order inputs trigger a fresh server calculation. In-progress
 // search, manual-item entry and export-only delivery fields do not dirty a draft.
 const onPoFormChange=event=>{
  if(event.target?.closest?.("#po-word-export, .po-manual-entry"))return;
  const id=event.target?.id;
  if(calculationInputs.has(id)){if(id.startsWith("po-hall-")&&event.type==="input"){updateHallControls();renderSelection();}markUnsaved();scheduleCalculation();}
  else if(metadataInputs.has(id)){markUnsaved();if(id==="po-date")$("po-export-date").value=value("po-date");}
 };
 $("po-form").addEventListener("input",onPoFormChange);
 $("po-form").addEventListener("change",onPoFormChange);
 $("po-form").addEventListener("submit",event=>event.preventDefault());
 searchable("po-venue",()=>options?.venues,item=>{useVenue();markUnsaved();});
 searchable("po-contact-name",()=>options?.contacts?.map(x=>({...x,detail:x.phone||"No phone saved"})),item=>{chooseContact(item);markUnsaved();},{showMeta:true,searchMeta:true});
 searchable("po-drink-filter",()=>options?.recipes,item=>{});
 searchable("po-alcohol-filter",()=>options?.alcohol,item=>updateService());
 searchable("po-manual-catalog",()=>availableCatalog().map(x=>({...x,detail:sourceLabel(x.source)+" · "+x.id})),item=>{},{showMeta:true,searchMeta:true});
 return {
  leave(){lookupSerial++;cancelCalculation();for(const picker of pickers.values())picker.close();},
  reset(){
   workspaceSerial++;lookupSerial++;cancelCalculation();
   options=last=savedDraft=autoContact=null;dirty=true;historyOrders=[];historyOffset=null;
   drinks=[];alcohol=[];alcoholSlots.clear();manualItems=[];mealOverrides={};mealColumnOverrides={};componentOverrides={};quantityOverrides={};sourceOverrides={};
   $("po-form").reset();setRibbon(true);setExportPanel(false);
   $("po-history-body").replaceChildren();$("po-order-table").replaceChildren();
   contactId="";showDeleted=false;
   $("po-history-deleted").setAttribute("aria-pressed","false");$("po-history-deleted").textContent="Deleted POs";
   $("po-contact-status").textContent="";
   for(const id of ["po-total","po-row-count","po-save-status","po-export-message","po-issues"])$(id).textContent="";
   for(const id of ["po-word-export","po-word-preview","po-history-more","po-detail-actions"])$(id).hidden=true;
   $("po-order-table").classList.remove("po-show-details");$("po-line-details").setAttribute("aria-expanded","false");
   for(const meal of MEALS)$("po-juice-"+meal).replaceChildren();
   for(const chip of $("po-session-summary").querySelectorAll("[data-po-summary]"))chip.textContent=chip.dataset.poSummary+" · 0 guests · 0 tables";
   for(const picker of pickers.values())picker.close();manualKind();
   liveStatus("Ready to calculate");showAlcohol();showSoftPackage();updateHallControls();
  }
 };
}
