import {mountEventSelector} from './event-search.mjs';
import {deliveryLimit,firstFloorArrival,deliveryHint,confirmPODelivery} from "./cclg-engine.mjs";
import {manualWhatsAppControls} from "./whatsapp-contact.mjs";
import {halfHourChoices} from "./staffing-summary.mjs";
import {mealConfirmation,poDefaults,orderedPOMeals,poProgress,fieldGuide,saveNotice,errorPopup} from "./save-notice.mjs";
import {renderPackagePicker,mountEventPackagePicker} from "./drinks-package-ui.mjs";
import {mountEventBeverages} from "./event-beverages.mjs";
import {paintQuantityCell} from "./quantity-cell.mjs";
import {can} from "./permissions.mjs";
import {packagePOPrefill,eventPackageRows,hasPlanningPackage,reconcilePackagePOSelection,procurementChoiceReview} from "./drinks-package-master.mjs";
import {hasSessionDemand,usesTableJuice,SERVICE_DRINK_SESSIONS,packageDrinkSessions,serviceRecipeOptions,groupServiceDrinks,isProcurementProduct} from "./po-service-view.mjs";
import "./planning-engine.mjs";
// Live Split purchase workspace. All purchasing decisions are calculated by the Worker.
export function poSessionMatches(row,session){
 if(!session)return true;
 if(row.pending)return false;
 const legacy=(row.components?.[session]||0)+(session==="Reception"?(row.components?.RecDrinks||0):session==="Dinner"?(row.components?.Alcohol||0):0);
 return Number(row.sessionQuantities?.[session]??legacy)>0||row.warningSession===session||row.sessionEditable?.[session]===true;
}
export function mountPoUI({call,say,$,getProfile,showTool,onReturnToPlanning,onOpenQueue,onOpenPackages}){
 const permitted=(feature,action)=>can(getProfile(),feature,action);
 const canSave=()=>!readOnlyOrder&&permitted("orders",savedDraft?"edit":"add");
 let readOnlyOrder=false,savedServiceLink=false;
 const MEALS=["Breakfast","Lunch","Dinner"],columns=["Breakfast","Lunch","Reception","Dinner"],hallFields=["Default",...columns];
 const CATEGORY_SEQUENCE=["Water","Juices","Soft Drinks","Mixers","Sparkling Wine / Champagne","Beer","Wines","Spirits","Tequila","Liqueur","Puree & Syrups","Garnish","Glassware","Unit List","Others"];
 let customPORecipes=[];
 let options=null,drinks=[],alcohol=[],manualItems=[],mealOverrides={},componentOverrides={},quantityOverrides={},sourceOverrides={},sourceAllocation={},mealColumnOverrides={},supplierOffers={};
 let last=null,savedDraft=null,requestSerial=0,dirty=true,historyOffset=null,historyOrders=[],autoContact=null,contactId="",showDeleted=false;
 let archiveItem=null,archiveListSerial=0,archivePreviewSerial=0;
 const selectedProducts=new Set();
 let syncBulk=()=>{},savingVersion=null,exportVersion=null;
 const collapsedCategories=new Set(),expandedCategories=new Set(),removedLines=new Set();
 const reviewMealIds={Breakfast:["po-b","po-bt"],Lunch:["po-l","po-lt"],Dinner:["po-d","po-dt"]};
 const steps=["event","calc","preview"],panels={event:"po-ribbon",calc:"po-live-main",preview:"po-save-export"};
 let navigation="tabs",activeTab="event",reviewedJuices={},reviewedTables={},drinksNone=false,priorEventName="";
 let editingDrink=null,drinkSplitVisible=false,sessionFilter="",standalonePackageSelection=null,standaloneCollect=null,standaloneModel=null;
 const drinkInputIds=["po-drink-filter","po-drink-servings",...SERVICE_DRINK_SESSIONS.map(s=>"po-drink-"+s.toLowerCase())];
 const categoryText=category=>({Wines:"Wine",Liqueur:"Liqueurs","Puree & Syrups":"Purées & Syrups",Garnish:"Garnishes",Glassware:"Glasses"}[category]||category);
 let calculationTimer=null,activeCalculation=null,editSerial=0,workspaceStartEdit=0,workspaceSerial=0,lookupSerial=0;
 const packageInputs=new Set(MEALS.flatMap(meal=>["po-soft-"+meal,"po-table-only-"+meal]));
 const calculationInputs=new Set([...packageInputs,...hallFields.map(x=>"po-hall-"+x),"po-b","po-l","po-d","po-bt","po-lt","po-dt","po-guests-per-table","po-soft","po-mixers","po-alcohol-enabled","po-alcohol-guests","po-small-water","po-no-small-water",...MEALS.map(meal=>"po-juice-"+meal)]);
 const timeFields=["po-delivery-hour","po-delivery-minute"];
 let hasSavedDeliveryTime=false;
 const metadataInputs=new Set([...timeFields,"po-floor-arrival","po-event-no","po-date","po-venue","po-contact-name","po-contact-phone","po-delivery-address","po-delivery-date"]);
 const validMinute=value=>/^[0-5]\d$/.test(value);
 const minuteInput=$(timeFields[1]);
 minuteInput.replaceChildren(new Option("00","00"),new Option("30","30"));
 const el=(tag,content="")=>{const node=document.createElement(tag);node.textContent=String(content);return node;};
 const value=id=>$(id).value;
 const number=id=>Math.max(0,Number(value(id)||0));
 const integer=value=>{const v=Math.max(0,Number(value)||0),whole=Math.round(v);return whole>0&&Math.abs(v-whole)<=Number.EPSILON*Math.max(1,v)*2?whole:Math.ceil(v);};
 const edited=id=>Boolean(Object.keys(mealOverrides[id]||{}).length||Object.keys(mealColumnOverrides[id]||{}).length||Object.keys(componentOverrides[id]||{}).length||Object.hasOwn(quantityOverrides,id)||Object.hasOwn(sourceOverrides,id)||Object.hasOwn(supplierOffers,id));
 const matchName=(list,name)=>list?.find(entry=>entry.name.trim().replace(/\s+/g," ").toLocaleLowerCase("en")===String(name||"").trim().replace(/\s+/g," ").toLocaleLowerCase("en"));
 const contactText=()=>[value("po-contact-name").trim(),value("po-contact-phone").trim()].filter(Boolean).join(" · ");
 const cleanName=name=>String(name||"").trim().replace(/\s+/g," ").toLowerCase();
 const findContact=name=>{
  const matches=(options?.contacts||[]).filter(item=>cleanName(item.name)===cleanName(name));
  return matches.length===1?matches[0]:null;
 };
 const warehouseSource=source=>source==="Unit"||source==="warehouse-alc";
 const routeMap=new Map();
 const routeChoices=id=>{
  if(manualItems.some(x=>!x.catalogId&&"manual-"+x.key===id))
   return Array.from($("po-manual-source").options,o=>({source:o.value,name:o.textContent}));
  const mapped=catalogItem(id)?.locations||[];
  return [...new Map([...mapped,...(options?.orderDestinations||[])].map(x=>[x.source,x])).values()];
 };
 const mappedRoute=(id,source)=>(catalogItem(id)?.locations||[]).some(x=>x.source===source||source==="Supplier"&&/^champers$/i.test(x.name)||source==="Majestics"&&/^majestics?$/i.test(x.name));
 const sourceLabel=source=>warehouseSource(source)?"Raga-Unit":routeMap.get(source)||(source==="Supplier"?"Champers":source);
 const destinationLabel=source=>source==="warehouse-alc"?"Warehouse · Alcohol":source==="Unit"?"Warehouse · General":sourceLabel(source);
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
   visible=(items()||[]).filter(item=>all||!query||cleanName([item.name,item.shortCode||"",searchMeta?item.detail:"",item.id||""].join(" ")).includes(query));
   list.replaceChildren();active=-1;field.removeAttribute("aria-activedescendant");
   visible.forEach((item,index)=>{
    const option=el("div",[item.shortCode,item.name].filter(Boolean).join(" · "));option.id=list.id+"-"+index;option.setAttribute("role","option");option.setAttribute("aria-selected","false");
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
 const serviceEvent=()=>planningContext?.order?.stale&&!planningContext.apply?null:planningContext?.event;
 const servicePolicy=()=>serviceEvent()?.approvedDrinksPackages?.alcoholService;
 const activeServiceSessions=()=>packageDrinkSessions(serviceEvent(),standalonePackageSelection);
 const allowedRecipes=()=>serviceRecipeOptions(serviceEvent(),options?.recipes||[]);
 function drinkGroups(){return groupServiceDrinks(drinks,activeServiceSessions());}
 function setDrinkSplit(total){
  if(activeServiceSessions())return;
  if(value("po-drink-servings")===""||!$("po-drink-servings").validity.valid){
   $("po-drink-reception").value=$("po-drink-dinner").value="";return;
  }
  const reception=Math.ceil(total/2);
  $("po-drink-reception").value=reception;$("po-drink-dinner").value=total-reception;
 }
 function endDrinkEdit(){
  editingDrink=null;$("po-add-drink").textContent="＋";
  $("po-add-drink").setAttribute("aria-label","Add cocktail or mocktail");
  $("po-cancel-drink-edit").hidden=true;
  for(const id of drinkInputIds)$(id).value="";
 }
 function renderSelection(){
  const target=$("po-drink-selected");target.replaceChildren();
  const customButton=el("button","+ Add custom cocktail / mocktail");customButton.type="button";customButton.className="secondary";customButton.disabled=!canSave()||!!servicePolicy();customButton.onclick=()=>void openCustomPORecipes();target.append(customButton);
  $("po-drinks-none").setAttribute("aria-pressed",String(drinksNone));
  if(!drinks.length)target.append(el("p",drinksNone?"No cocktails or mocktails needed":"Nothing selected"));
  const serviceSessions=activeServiceSessions(),split=!!serviceSessions||separateDrinkHalls();
  for(const recipe of allowedRecipes().filter(r=>servicePolicy()||r.eventRecipeId||planningContext?.event?.approvedDrinksPackages?.items?.some(i=>i.kind==="recipe"&&i.productName===r.name))){
   if(drinkGroups().has(recipe.name))continue;
   const row=el("div"),add=el("button","Enter servings");row.className="selection";row.append(el("span",recipe.name+" · "+recipe.category+" · "+(recipe.eventRecipeId?"Event recipe":"Approved recipe")+" · servings pending"));
   add.type="button";add.className="secondary";add.disabled=!canSave();add.onclick=()=>{endDrinkEdit();$("po-drink-filter").value=recipe.name;$("po-drink-servings").value="";$("po-drink-reception").value="";$("po-drink-dinner").value="";updateReview();(drinksFields()[0]&&$(drinksFields()[0][1])||$("po-drink-servings")).focus();};row.append(add);target.append(row);
  }
  for(const item of drinkGroups().values()){
   const row=el("div"),remove=el("button","Remove");row.className="selection";
   const detail=serviceSessions?[...SERVICE_DRINK_SESSIONS.filter(x=>item[x]>0).map(x=>x+" · "+item[x]+" servings"+(!serviceSessions.includes(x)?" (review session)":"")),...(item.unallocated?["Unallocated · "+item.unallocated+" servings (review required)"]:[])].join(" / "):split?[
    item.Reception>0?"Reception · "+item.Reception+" servings":"",
    item.Dinner>0?"Dinner · "+item.Dinner+" servings":""
   ].filter(Boolean).join(" / "):"Reception · "+item.total+" servings";
   row.append(el("span",item.name+" · "+detail));
   const edit=el("button",split?"Edit split":"Edit");edit.type="button";edit.className="secondary";
   edit.disabled=!canSave();edit.setAttribute("aria-label",(split?"Edit split for ":"Edit servings for ")+item.name);
   edit.addEventListener("click",()=>{
    editingDrink=item.name;
    $("po-drink-filter").value=item.name;$("po-drink-servings").value=item.total;
    for(const session of SERVICE_DRINK_SESSIONS)$("po-drink-"+session.toLowerCase()).value=item[session]||0;
    $("po-add-drink").textContent="Update";$("po-add-drink").setAttribute("aria-label","Update cocktail or mocktail");
    $("po-cancel-drink-edit").hidden=false;
    updateReview();(drinksFields()[0]&&$(drinksFields()[0][1])||$("po-drink-servings")).focus();
   });row.append(edit);
   remove.type="button";remove.className="secondary";remove.disabled=!canSave();
   remove.setAttribute("aria-label","Remove "+item.name);
   remove.addEventListener("click",()=>{
    drinks=drinks.filter(x=>x.name!==item.name);
    if(editingDrink===item.name)endDrinkEdit();
    for(const patch of Object.values(componentOverrides))delete patch.RecDrinks;
    markUnsaved();renderSelection();scheduleCalculation();
   });
   row.append(remove);target.append(row);
  }
 }
 async function openCustomPORecipes(){
  if(!canSave())return;
  const version=workspaceSerial,context=planningContext,id=context?.event?.id;
  try{
   const master=await call("/api/drinks-packages");if(version!==workspaceSerial)return;
   if(!master.options?.recipeProducts?.length)throw Error("Recipe product catalogue unavailable for this account.");
   if(id&&!master.canSelect)throw Error("Event recipe editing requires the authorised event package role.");
   const endpoint=id?"/api/drinks-packages/event/"+encodeURIComponent(id):null;
   const model=id?await call(endpoint):null;if(version!==workspaceSerial)return;
   const draft=model?.draft||{},initial=id?draft.customRecipes||model.approved?.customRecipes||[]:customPORecipes;
   const dialog=el("dialog"),host=el("div"),status=el("p"),save=el("button",id?"Save event recipe draft":"Apply to Drinks PO"),cancel=el("button","Close");
   dialog.className="ops-event-beverage-dialog";dialog.style.width="min(840px, calc(100vw - 24px))";dialog.style.maxHeight="88vh";dialog.style.overflow="auto";dialog.setAttribute("aria-label","Custom cocktail and mocktail recipes");save.type=cancel.type="button";status.setAttribute("role","status");
   const collect=mountEventBeverages({host,products:master.options.recipeProducts,masterRecipes:master.options.recipes||[],initial,editable:true,onChange:()=>{status.textContent="Recipe changes not saved";}});
   dialog.append(host,el("p",id?"Event recipes sync through the shared package draft. Approval is required before OPS can calculate them.":"Standalone PO recipes are saved with this purchase order, not the global Recipe Book."),status,save,cancel);
   document.body.append(dialog);dialog.addEventListener("close",()=>dialog.remove(),{once:true});cancel.onclick=()=>dialog.close();
   save.onclick=async()=>{
    if(version!==workspaceSerial||!canSave())return;
    const rows=collect();save.disabled=true;
    try{
     if(id){
      const selection=draft.selection||model.approved?.selection||model.legacySelection||{alcohol:null,soft:[],special:[]};
      await call(endpoint,"POST",{selection,customRecipes:rows,expectedRevision:model.revision,masterRevision:master.revision,shareWithClient:draft.shareWithClient===true,showPrices:false,...(draft.priceOverrides?{priceOverrides:draft.priceOverrides}:{})});
      if(version!==workspaceSerial)return;
      status.textContent="Event recipe draft saved. Review and approve in Event Details → Drinks Package, then refresh the linked PO.";
     }else{
      const removed=new Set(customPORecipes.map(r=>r.name).filter(n=>!rows.some(r=>r.name===n)));
      if(drinks.some(d=>removed.has(d.name))&&!window.confirm("Remove the old serving entries for deleted or renamed recipes?")){save.disabled=false;return;}
      drinks=drinks.filter(d=>!removed.has(d.name));customPORecipes=rows;
      options.recipes=[...(options.recipes||[]).filter(r=>!r.eventRecipeId),...rows.map(r=>({name:r.name,category:r.type,eventRecipeId:r.id}))];
      renderSelection();markUnsaved();scheduleCalculation();dialog.close();
     }
    }catch(error){status.textContent=error.message;save.disabled=false;}
   };
   dialog.showModal();
  }catch(error){say(error.message);}
 }
 function renderManualItems(){
  const target=$("po-manual-list");target.replaceChildren();
  for(const item of manualItems){
   const catalogItem=options?.catalog?.find(x=>x.id===item.catalogId);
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
   const select=$("po-juice-"+meal),previous=select.value;select.replaceChildren(new Option("Choose juice…",""));
   for(const juice of options.juices||[]){
    const option=el("option",juice.name);option.value=String(juice.id);select.append(option);
   }
   const preferred=previous||String(options.defaults?.juiceIds?.[meal]||"");
   if([...select.options].some(opt=>opt.value===preferred))select.value=preferred;
  }
  const categories=$("po-manual-category");categories.replaceChildren(...CATEGORY_SEQUENCE.map(x=>new Option(categoryText(x),x)));categories.value="Others";
  populateMasterChoices();
 }
 const isBeer=item=>/^beers?$/.test(cleanName(item?.categoryKey||item?.category||""));
 const isSparkling=item=>/prosecco|sparkling|champagne/i.test(item?.categoryKey||item?.category||"");
 const beerServiceLabel="50:50 · Reception (1.5 hrs) / Dinner";
 const isWine=item=>liveCategory(item?.category)==="Wines";
 const wineServiceOK=service=>/^(?:on table|from bar|bar)$/i.test(String(service||"").trim());
 const availableServices=item=>isSparkling(item)?["Reception Only"]:isBeer(item)?["Bar"]:isWine(item)?
   (item.services?.length?item.services.filter(wineServiceOK):["From Bar","On Table"]):
   item?.services?.length?item.services:["Bar"];
 const packageMode=meal=>value("po-soft-"+meal)==="yes"?"Full":value("po-table-only-"+meal)==="yes"?"TableOnly":"None";
 const alcoholOn=()=>value("po-alcohol-enabled")==="yes";
 const alcoholItem=id=>options?.alcohol?.find(item=>String(item.id)===String(id));
 const catalogItem=id=>options?.catalog?.find(item=>String(item.id)===String(id));
 const procurementAllowed=(id)=>isProcurementProduct(id,{service:servicePolicy(),excludedIds:last?.excludedSupplyProductIds||[],alcoholic:!!alcoholItem(id),alcoholEnabled:alcoholOn()});
 const availableCatalog=()=>options?.catalog?.filter(item=>procurementAllowed(item.id))||[];
 function liveCategory(category,fallback="Others"){
  const c=cleanName(category);
  if(/^(cocktail seasonings|coffee|tea|cream)$/.test(c))return "Unit List";
  if(c==="tequila"||c.includes("tequila"))return "Tequila";
  if(/sparkling|champagne|prosecco/.test(c))return "Sparkling Wine / Champagne";
  if(/beer/.test(c))return "Beer";
  if(/wine/.test(c))return "Wines";
  if(/liqueur|appretif|aperitif/.test(c))return "Liqueur";
  if(/whisky|whiskey|vodka|rum|gin|cognac|brandy|bourbon|spirits/.test(c))return "Spirits";
  if(/pur[eé]e|syrup/.test(c))return "Puree & Syrups";
  if(/garnish/.test(c))return "Garnish";
  if(/glass/.test(c))return "Glassware";
  if(/mixer/.test(c))return "Mixers";
  if(/juice/.test(c))return "Juices";
  if(/soft/.test(c))return "Soft Drinks";
  if(c==="water")return "Water";
  return CATEGORY_SEQUENCE.includes(category)?category:fallback;
 }
 function clearLineOverrides(id){
  for(const map of [mealOverrides,mealColumnOverrides,componentOverrides,quantityOverrides,sourceOverrides])delete map[id];
 }
 function showAlcohol(){$("po-no-alcohol-note").hidden=alcoholOn()&&!servicePolicy()&&!last?.externalAlcoholRequirements?.length;}
 function changedOrder(){markUnsaved();renderTable();scheduleCalculation();}
 function addCategoryProduct(id,focusKey){
  if(!id)return;
  removedLines.delete(id);
  const spirit=alcoholItem(id),item=catalogItem(id);
  if(spirit&&procurementAllowed(id)){
   if(alcohol.some(line=>line.id===id))return;
   if(alcohol.length>=200)return say("A purchase order can hold up to 200 alcohol products.");
   const service=isWine(spirit)?"":availableServices(spirit)[0]||"Bar";
   // Reset only a previous exclusion when the user explicitly adds the item back.
   if(quantityOverrides[id]===0)delete quantityOverrides[id];
   alcohol.push({id,service,override:null});
  }else if(item&&availableCatalog().some(x=>x.id===id)){
   if(quantityOverrides[id]===0){delete quantityOverrides[id];changedOrder();return;}
   if(manualItems.length>=100)return say("A purchase order can hold up to 100 manual lines.");
   manualItems.push({key:crypto.randomUUID(),catalogId:id,quantity:1,remarks:""});
   renderManualItems();
  }else return;
  changedOrder();
  [...document.querySelectorAll("[data-po-picker]")].find(node=>node.dataset.poPicker===focusKey)?.focus({preventScroll:true});
 }
 function removeCategoryProduct(row){
  const {id}=row;delete sourceAllocation[id];
  const guides=alcohol.filter(item=>item.id===id);
  const added=manualItems.filter(item=>item.catalogId===id||"manual-"+item.key===id);
  alcohol=alcohol.filter(item=>item.id!==id);
  manualItems=manualItems.filter(item=>!added.includes(item));
  clearLineOverrides(id);
  // A formula/package can recreate a removed manual line on recalculation.
  // Keep a persisted zero order override for these drink categories.
  const category=liveCategory(catalogItem(id)?.category||row.category);
  if(["Juices","Soft Drinks","Mixers","Water"].includes(category)||!guides.length&&!added.length)quantityOverrides[id]=0;else removedLines.add(id);
  renderManualItems();changedOrder();
 }
 const reviewedMeals=new Map(),seenMeals=new Set();
 let sharedPage=false;
 function mealPages(rows=last?.breakdownRows||[]){
  const e=planningContext?.event;
  const list=availableColumns(rows).map(name=>e?.sessions?.find(s=>s.name===name)||{name});
  return orderedPOMeals(list,e?.calc).map(s=>s.name);
 }
 const track=el("nav"),strip=el("div"),caption=el("strong"),message=el("span");
 track.className="meal-track";track.setAttribute("aria-label","Drinks purchase order steps");
 strip.className="meal-review";message.setAttribute("role","status");
 $("po-form").prepend(track);track.after(strip);
 const mealButton=(label,fn)=>{
  const b=el("button",label);b.type="button";b.onclick=fn;return b;
 };
 const currentPage=()=>activeTab==="event"?"event":sharedPage?"shared":sessionFilter||"combined";
 const journey=()=>["event","shared",...mealPages(),"combined"];
 function visit(page){
  if(!page)return;
  sharedPage=page==="shared";sessionFilter=columns.includes(page)?page:"";
  selectedProducts.clear();
  for(const id of ["po-filter-supplier","po-filter-category","po-filter-search"])$(id).value="";
  if(sessionFilter)seenMeals.add(sessionFilter);
  message.textContent="";
  setCalcInputs(true);
  setTab(page==="event"?"event":"calc",false);
  track.querySelector('[aria-current="step"]')?.scrollIntoView({block:"nearest",inline:"nearest"});
 }
 const advance=delta=>{const pages=journey();visit(pages[pages.indexOf(currentPage())+delta]);};
 const previous=mealButton("‹ Previous",()=>advance(-1)),next=mealButton("Next ›",()=>advance(1));
 const draftButton=mealButton("Save draft",async()=>{
  if(!canSave()||!dirty)return;
  message.textContent="Saving…";
  await saveDraft({draftOnly:true});
  message.textContent=$("po-save-status").textContent||"Check event and delivery details";
 });
 const mealRows=name=>(last?.breakdownRows||[]).filter(r=>!removedLines.has(r.id)&&poSessionMatches(r,name));
 function mealStamp(name){
  return JSON.stringify([reviewMealIds[name]?.map(value),value("po-hall-"+name),name==="Reception"?number("po-alcohol-guests"):value("po-juice-"+name),
   mealRows(name).map(r=>[r.id,r.sessionQuantities?.[name]??r.components?.[name],r.warningSession===name])]);
 }
 const completed=name=>readOnlyOrder||reviewedMeals.get(name)===mealStamp(name);
 function checkPage(check){
  if(check.tab==="event")return "event";
  if(check.wine)return "combined";
  const meal=MEALS.find(m=>check.field==="po-juice-"+m);
  return meal||"shared";
 }
 const confirmMeal=mealButton("Confirm meal",()=>{
  if(!sessionFilter)return;
  if(!last||calculationTimer||activeCalculation){message.textContent="Wait for updated quantities";return;}
  const check=reviewChecks().find(c=>checkPage(c)===sessionFilter);
  if(check){focusCheck(check)?.focus();return;}
  if(mealRows(sessionFilter).some(r=>r.warningSession===sessionFilter)){
   message.textContent="Enter missing quantities";$("po-order-table").querySelector('[aria-invalid=true]')?.focus();return;
  }
  reviewedMeals.set(sessionFilter,mealStamp(sessionFilter));advance(1);
 });
 strip.append(caption,message,previous,draftButton,confirmMeal,next);
 function refreshWizard(checks){
  const pages=journey(),page=currentPage(),combined=page==="combined",meal=columns.includes(page);
  const left=mealPages().filter(name=>!completed(name));
  const labels={event:"Event",shared:"Event-wide",combined:"Combined PO"};
  const keys=navigation+"|"+pages.join("|");
  if(track.dataset.keys!==keys){
   track.dataset.keys=keys;
   track.replaceChildren(...pages.map((key,i)=>{const b=mealButton((navigation==="wizard"?(i+1)+" · ":"")+(labels[key]||key),()=>visit(key));b.dataset.page=key;return b;}));
  }
  for(const b of track.children){
   const key=b.dataset.page;
   if(page===key)b.setAttribute("aria-current","step");else b.removeAttribute("aria-current");
   const blocking=checks.some(c=>checkPage(c)===key)||columns.includes(key)&&mealRows(key).some(r=>r.warningSession===key);
   poProgress(b,blocking?"missing":key==="combined"?(last?.issues?.length?"missing":left.length||!last?"check":"done"):
    !columns.includes(key)||completed(key)?"done":seenMeals.has(key)||reviewedMeals.has(key)?"check":"todo");
  }
  previous.hidden=page==="event";next.hidden=combined;
  confirmMeal.hidden=!meal||readOnlyOrder;
  draftButton.hidden=!canSave()||!dirty||activeTab==="preview";
  draftButton.disabled=savingVersion===workspaceSerial;
  if(meal)mealConfirmation(confirmMeal,completed(page),mealRows(page).some(r=>hasSessionDemand(r,page)));
  caption.textContent=combined?(left.length?left.length+" meals to review":"Combined PO"):meal?page+" · "+(planningContext?.event?.sessions?.find(s=>s.name===page)?.pax??number(reviewMealIds[page]?.[0]||"po-alcohol-guests"))+" guests":page==="shared"?"Shared drinks & manual items":"Event & delivery";
  const form=$("po-form");form.dataset.mealPage=page;
  form.classList.toggle("po-expanded-review",navigation==="workbench"&&combined);
  for(const chip of $("po-session-summary").querySelectorAll("[data-po-summary]"))chip.hidden=meal?chip.dataset.poSummary!==page:!pages.includes(chip.dataset.poSummary);
  for(const name of MEALS)$("po-juice-field-"+name).classList.toggle("other-meal",page!==name);
  $("po-confirm-juices").closest("fieldset").classList.toggle("other-meal",!meal||page==="Reception"||$("po-juice-field-"+page)?.hidden);
  $("po-small-water-field").classList.toggle("other-meal",page!=="shared");
  $("po-recipe-inputs").classList.toggle("other-meal",page!=="shared");
  $("po-manual-add").closest("details").classList.toggle("other-meal",page!=="shared");
  $("po-live-heading").textContent=combined?"Combined order":meal?page+" quantities":"Event-wide items";
  $("po-live-main").querySelector(".po-final-action").hidden=!combined||activeTab==="preview";
 }
 function availableColumns(rows=last?.breakdownRows||[]){
  const sessions=planningContext?.event?.sessions;
  if(sessions?.length)return columns.filter(col=>sessions.some(s=>s.name===col));
  return columns.filter(col=>
   (col==="Reception"?!planningContext&&alcoholOn():number(reviewMealIds[col][0])>0)||
   rows.some(r=>hasSessionDemand(r,col)));
 }
 // Service selections from procurement can be reviewed in the canonical package
 // editor. Do not equate zero stock/manual quantity changes with a service cancellation.
 let pendingProcurementReview=null,pickerSerial=0;
 function renderProcurementReview(){
  const host=$("po-linked-meals"),event=planningContext?.event;
  if(!host)return;host.querySelector("[data-po-service-review]")?.remove();
  if(!event||!options||!canSave())return;
  const review=procurementChoiceReview({plan:event.approvedDrinksPackages,alcohol,drinks,options,sessions:event.sessions});
  if(!review.lines.length)return;
  const tile=el("div");tile.className="po-package-card";tile.dataset.poServiceReview="";
  tile.append(el("strong","PO service choice review · "+review.lines.length),el("small",review.lines.slice(0,4).join(" · ")));
  const button=el("button",event.approvedDrinksPackages?"Review package amendment":"Review in package draft");button.type="button";button.className="secondary";
  button.onclick=()=>{const details=$("po-linked-editor"),picker=$("po-linked-picker");
   if(picker.hasPackageEdits?.()){say("Save or review the open package draft before importing PO choices.");return;}
   pendingProcurementReview=review;delete picker.dataset.loaded;delete picker.dataset.packagePending;
   details.open=true;void details.ontoggle?.();};
  tile.append(button);host.append(tile);
 }
 const juiceApplies=meal=>packageMode(meal)!=="None"&&usesTableJuice(serviceEvent()?.approvedDrinksPackages,meal);
 $("po-linked-picker").addEventListener("event-package-preview",()=>$("po-linked-picker").onPackagePreview?.());
 function showSoftPackage(){
  const available=availableColumns([]),event=planningContext?.event;
  const linked=event?eventPackageRows(planningContext.contractPackage&&!event.approvedDrinksPackages?{...event,approvedDrinksPackages:planningContext.contractPackage}:event):[];
  for(const name of columns)$("po-hall-"+name).closest(".po-session-line").hidden=!!event&&!available.includes(name);
  const alcohol=$("po-alcohol-enabled");
  alcohol.closest("label").hidden=!!event||!!standalonePackageSelection;
  $("po-alcohol-guests").closest("label").hidden=!alcoholOn();
  const summary=$("po-linked-meals");
  summary.replaceChildren();
  if(event?.id){
   const preview=el("button","Event Sheet preview");
   preview.type="button";preview.dataset.sheetPreview=event.id;summary.append(preview);
  }
  for(const row of linked){
   const tile=el("div");tile.className="po-package-card";
   tile.dataset.linkedMeal=row.session;tile.append(el("strong",row.session+" · "+row.pax+" guests"),el("span",row.label));
   summary.append(tile);
  }
  const editor=$("po-linked-editor"),packageHost=$("po-linked-picker");
  editor.hidden=!event;
  const baseKey=event?JSON.stringify([event.id,workspaceSerial]):"";
  const key=event?(packageHost.dataset.base===baseKey&&packageHost.hasPackageEdits?.()?packageHost.dataset.context:baseKey+":"+(planningContext.stamp||"")):"";
  packageHost.dataset.base=baseKey;
  if(packageHost.dataset.context!==key){pendingProcurementReview=null;editor.open=false;delete packageHost.hasPackageEdits;delete packageHost.readPackagePreview;delete packageHost.savePackageDraftIfDirty;packageHost.replaceChildren();packageHost.dataset.context=key;delete packageHost.dataset.loaded;}
  if(event){
   const items=event.approvedDrinksPackages?.items||[];
   for(const [i,row] of linked.entries()){
    const names=[...new Set(items.filter(x=>x.sessions?.includes(row.session)).map(x=>x.label))];
    if(names.length)summary.querySelectorAll("[data-linked-meal]")[i].append(el("small",names.join(" · ")));
   }
   const syncPreview=()=>{
    const rows=packageHost.readPackagePreview?.();
    if(!rows?.length||packageHost.dataset.context!==key)return;
    for(const tile of summary.querySelectorAll("[data-linked-meal]")){
     const row=rows.find(r=>r.session===tile.dataset.linkedMeal);if(!row)continue;
     tile.querySelector("span").textContent=row.name+" · "+row.status;
     tile.querySelector("small")?.remove();
    }
    renderSessionWorkbench();
   };
   packageHost.onPackagePreview=syncPreview;
   syncPreview();
   editor.ontoggle=async()=>{
    if(packageHost.dataset.loaded===key)return;
    packageHost.dataset.loaded=key;
    const request=++pickerSerial;
    const active=()=>request===pickerSerial&&packageHost.dataset.context===key&&!$("po-workspace").hidden&&planningContext?.event?.id===event.id;
    const procurementReview=pendingProcurementReview;pendingProcurementReview=null;
    await mountEventPackagePicker({host:packageHost,eventId:event.id,call,active,procurementReview,locked:!!event.sheetStatus&&event.sheetStatus!=="Draft",say,onApproved:async()=>{
     await checkLatestPlanningPackages();
     if(active()&&planningContext?.needsRefresh&&!planningContext.remoteOrderChanged){
      refreshPlanningDraft();
     }
    }});
   };
   queueMicrotask(()=>{if(packageHost.dataset.context===key&&!$("po-workspace").hidden)void editor.ontoggle?.();});
  }
  renderProcurementReview();
  for(const meal of MEALS)$("po-soft-"+meal).closest(".po-package-card").hidden=!!event||!!standalonePackageSelection||!available.includes(meal);
  for(const meal of MEALS){
   $("po-table-package-field-"+meal).hidden=value("po-soft-"+meal)==="yes";
   $("po-juice-field-"+meal).hidden=!available.includes(meal)||!juiceApplies(meal);
  }
  $("po-confirm-juices").closest("fieldset").hidden=MEALS.every(meal=>$("po-juice-field-"+meal).hidden);
  const off=MEALS.every(meal=>packageMode(meal)==="None");
  $("po-small-water-field").hidden=["Breakfast","Lunch"].every(meal=>packageMode(meal)==="None");
  $("po-soft-options").hidden=off;
  $("po-soft-format").hidden=!MEALS.some(meal=>packageMode(meal)==="Full");
  $("po-mixers-field").hidden=packageMode("Dinner")!=="Full";
  $("po-no-soft-note").hidden=!off;
 }
 const hallValues=()=>Object.fromEntries(hallFields.map(x=>[x,value("po-hall-"+x).trim()]).filter(([,v])=>v));
 function separateDrinkHalls(){
  const halls=hallValues(),base=halls.Default||"";
  return cleanName(halls.Reception||base)!==cleanName(halls.Dinner||base);
 }
 function updateHallControls(){
  const serviceSessions=activeServiceSessions(),split=!!serviceSessions||separateDrinkHalls();
  for(const session of SERVICE_DRINK_SESSIONS){const input=$("po-drink-"+session.toLowerCase());input.closest("label").hidden=serviceSessions?!serviceSessions.includes(session):!["Reception","Dinner"].includes(session);}
  $("po-drink-servings").hidden=!!serviceSessions;
  $("po-drink-split-note").textContent=serviceSessions?"Enter servings for each approved service session. Use 0 where not served.":"Different halls · initial 50:50 split.";
  $("po-drink-split").hidden=$("po-drink-split-note").hidden=!split;
  if(split&&!drinkSplitVisible&&value("po-drink-reception")===""&&value("po-drink-dinner")==="")setDrinkSplit(number("po-drink-servings"));
  drinkSplitVisible=split;
  const main=value("po-hall-Default").trim();
  for(const session of columns)$("po-hall-"+session).placeholder=main||"Same as default";
 }
 function deliveryTime(){
  const [hour,minute]=timeFields.map(value);
  return /^([01][0-9]|2[0-3])$/.test(hour)&&validMinute(minute)?hour+":"+minute:"";
 }
 function setDeliveryTime(time){
  const [hour,minute]=String(time||"").split(":");
  minuteInput.replaceChildren(new Option("00","00"),new Option("30","30"));
  if(validMinute(minute)&&!["00","30"].includes(minute))minuteInput.append(new Option(minute+" (existing)",minute));
  $(timeFields[0]).value=hour||"";minuteInput.value=validMinute(minute)?minute:"00";
 }
 let lastLimit=null;
 function refreshDelivery(){
  const e=planningContext?.event||{},field=$("po-floor-arrival"),date=value("po-date"),day=$("po-delivery-date");
  const shift=firstFloorArrival(e);
  field.readOnly=!!shift;
  if(shift)field.value=shift;
  const next=deliveryLimit(date,field.value);
  const auto=!deliveryTime()||lastLimit&&day.value===lastLimit.date&&deliveryTime()===lastLimit.time;
  if(next&&auto){day.value=next.date;setDeliveryTime(next.time);}
  else if(!next&&auto){day.value=date;setDeliveryTime("");}
  else if(!day.value)day.value=date;
  $("po-export-date").value=day.value;
  const note=$("po-delivery-suggestion");
  note.hidden=false;note.textContent=deliveryHint({...e,date},next);
  lastLimit=next;
  constrainDelivery();
 }
 function constrainDelivery(){
  const date=value("po-delivery-date"),limit=lastLimit;
  for(const id of ["po-delivery-date","po-export-date"])$(id).max=limit?.date||value("po-date");
  for(const [index,id] of timeFields.entries())for(const option of $(id).options){
   const hh=index?value(timeFields[0]):option.value;
   option.disabled=!!(limit&&hh&&date===limit.date&&hh+":"+(index?option.value:"00")>limit.time);
  }
 }
 function canSetDeliveryTime(){return canSave()||!!(readOnlyOrder&&savedDraft&&permitted("word")&&!hasSavedDeliveryTime);}
 let planningContext=null, planningReview=null, planningSyncNotice=null, planningSyncRetry=false, planningExports=null;
 let previousPackagePlan=null,previousPackagePrefill=null,planningRefreshSerial=0,checkingPlanning=false;
 const planningUpdates=typeof BroadcastChannel==="function"?new BroadcastChannel("ragasaan-workspace-updates"):null;
 async function checkLatestPlanningPackages(){
  const context=planningContext,version=workspaceSerial,profile=getProfile();
  if(checkingPlanning||!context?.event?.id||$("po-workspace").hidden||!canSave()||savingVersion===version)return;
  const serial=++planningRefreshSerial;checkingPlanning=true;
  try{
   const fresh=await call("/api/planning/event/"+encodeURIComponent(context.event.id));
   if(serial!==planningRefreshSerial||version!==workspaceSerial||context!==planningContext||profile!==getProfile()||$("po-workspace").hidden)return;
   const remoteChanged=!!savedDraft&&(!fresh.order||fresh.order.id!==savedDraft.id||fresh.order.revision!==savedDraft.revision)||!savedDraft&&!!fresh.order;
   if(!remoteChanged&&fresh.stamp===context.stamp)return;
   planningContext={...fresh,apply:false,needsRefresh:true,remoteOrderChanged:remoteChanged};
   cancelCalculation();$("po-word-export").hidden=true;renderPlanningContext();
   if(!remoteChanged&&!dirty&&hasPlanningPackage(fresh))refreshPlanningDraft();
   else liveStatus(remoteChanged?"Linked PO changed — reopen the saved order.":"Package changed — apply latest details before saving.","warning");
  }catch(e){if(version===workspaceSerial&&context===planningContext&&!$("po-workspace").hidden)liveStatus("Could not verify current Planning details · "+e.message,"warning");}finally{checkingPlanning=false;}
 }
 planningUpdates?.addEventListener("message",e=>{if(e.data==="planning-updated")void checkLatestPlanningPackages();});
 window.addEventListener("focus",()=>void checkLatestPlanningPackages());
 setInterval(()=>{if(!document.hidden&&!$("po-workspace").hidden)void checkLatestPlanningPackages();},30000);
 function returnToPlanning(marker){
  if(!planningContext)return;
  const planId=planningContext.event.planId;
  planningContext=null;planningReview=null;planningSyncNotice=null;planningSyncRetry=false;planningExports=null;
  if(typeof onReturnToPlanning==="function"){
   Promise.resolve(onReturnToPlanning(planId,marker)).catch(error=>say("Cannot return to Planning: "+error.message));
   return;
  }
  location.href="/planning.html?"+new URLSearchParams({plan:planId,returned:marker}).toString();
 }
 function plan(){
  const guests={Breakfast:number("po-b"),Lunch:number("po-l"),Dinner:number("po-d")},tables={};
  for(const [meal,id] of [["Breakfast","po-bt"],["Lunch","po-lt"],["Dinner","po-dt"]])if(value(id)!=="")tables[meal]=number(id);
  return {...(!planningContext&&customPORecipes.length?{customPORecipes}:{}),...(standalonePackageSelection&&!planningContext?.event?.approvedDrinksPackages?{standalonePackageSelection}:{}),...(planningContext&&planningContext.event&&(!planningContext.order?.stale||planningContext.apply)?{planningEventId:planningContext.event.id,planningInputStamp:planningContext.stamp}:{}),...(priorEventName?{eventName:priorEventName}:{}),review:{reviewedMeals:mealPages().filter(completed),drinksNone,juices:reviewedJuices,tables:reviewedTables,water:waterChoice()},eventNumber:value("po-event-no").trim(),guestsPerTable:number("po-guests-per-table"),manualItems,floorArrival:value("po-floor-arrival"),eventDate:value("po-date"),deliveryDate:value("po-delivery-date"),deliveryTime:deliveryTime(),venue:value("po-venue").trim(),
   contactOnDayId:contactId,contactOnDayName:value("po-contact-name").trim(),contactOnDayPhone:value("po-contact-phone").trim(),deliveryAddress:value("po-delivery-address").trim(),
   guests,tables,juiceIds:Object.fromEntries(MEALS.map(meal=>[meal,value("po-juice-"+meal)]).filter(([,id])=>id)),smallWater:$("po-small-water").checked,mealPackages:Object.fromEntries(MEALS.map(meal=>[meal,packageMode(meal)])),softPackage:value("po-soft"),
   mixerPackage:value("po-mixers"),...(value("po-alcohol-guests")!==""?{alcoholGuests:number("po-alcohol-guests")}:{}),alcoholPackage:value("po-alcohol-enabled")==="yes",
   halls:hallValues(),drinks,alcohol,mealColumnOverrides,mealOverrides,componentOverrides,quantityOverrides,sourceOverrides,sourceAllocation,supplierOffers};
 }
 function fillSelect(id,values,allLabel){
  const select=$(id),previous=select.value;select.replaceChildren();
  const first=el("option",allLabel);first.value="";select.append(first);
  for(const entry of values){const o=el("option",id==="po-bulk-destination"?destinationLabel(entry):id==="po-filter-supplier"?sourceLabel(entry):id==="po-filter-category"?categoryText(entry):entry);o.value=entry;select.append(o);}
  select.value=values.includes(previous)?previous:"";
 }
 function renderTable(){
  const body=$("po-order-table"),focused=document.activeElement;
  const activeKey=focused&&body.contains(focused)?focused.dataset.poCell:null,activeValue=activeKey?focused.value:null;
  const focusedProduct=focused&&body.contains(focused)?focused.dataset.poSelect:null;
  const focusedSelect=focused&&body.contains(focused)?focused.dataset.poSource||focused.dataset.poPicker||focused.dataset.poWine:null;
  const focusedType=focused?.dataset.poSource?"poSource":focused?.dataset.poPicker?"poPicker":"poWine";
  body.replaceChildren();
  if(!options){$("po-bulk-supplier").hidden=true;return;}
  const source=value("po-filter-supplier"),category=value("po-filter-category"),search=cleanName(value("po-filter-search"));
  const garnish=row=>liveCategory(catalogItem(row.id)?.category||row.category)==="Garnish";
  const latest=(last?.breakdownRows||[]).filter(row=>!removedLines.has(row.id)).map(row=>({...row,source:garnish(row)?"Unit":sourceOverrides[row.id]||row.autoSource||row.source}));
  const byId=new Map(latest.map(row=>[row.id,row]));
  if(alcoholOn()||servicePolicy())for(const selection of alcohol){
   if(!procurementAllowed(selection.id))continue;
   const item=alcoholItem(selection.id);
   if(!item)continue;
   if(!byId.has(selection.id)||isWine(item)&&!wineServiceOK(selection.service)){
    byId.set(selection.id,{id:selection.id,ingredient:item.name,category:item.category,source:sourceOverrides[selection.id]||catalogItem(selection.id)?.source||"Supplier",pending:true,net:0});
   }
  }
  for(const item of manualItems){
   const master=catalogItem(item.catalogId),id=item.catalogId||"manual-"+item.key;
   if(!byId.has(id))byId.set(id,{id,ingredient:master?.name||item.name,category:master?.category||item.category,source:liveCategory(master?.category||item.category)==="Garnish"?"Unit":sourceOverrides[id]||master?.source||item.source,pending:true,net:0});
  }
  const categoryOf=row=>liveCategory(catalogItem(row.id)?.category||alcoholItem(row.id)?.category||row.category,warehouseSource(row.source)?"Unit List":"Others");
  const rows=[...byId.values()].filter(row=>row.ingredient&&procurementAllowed(row.id));
  const meals=mealPages(rows);
  if(!meals.includes(sessionFilter))sessionFilter="";
  const displayed=sessionFilter?[sessionFilter]:sharedPage?[]:meals;
  for(const button of $("po-session-filters").querySelectorAll("[data-po-session-filter]")){
   const name=button.dataset.poSessionFilter;button.hidden=!!name&&!displayed.includes(name);
  }
  const visible=rows.filter(row=>(!source||row.source===source)&&(!category||categoryOf(row)===category)&&(!search||cleanName(row.id+" "+row.ingredient+" "+categoryText(categoryOf(row))).includes(search))&&(sharedPage?!columns.some(col=>hasSessionDemand(row,col)):poSessionMatches(row,sessionFilter)));
  const groupNames=[...new Set(["Supplier","Majestics","Unit",...rows.map(row=>row.source)])];
  for(const item of options.catalog||[])for(const loc of item.locations||[])routeMap.set(loc.source,loc.name);
  for(const loc of options.orderDestinations||[])routeMap.set(loc.source,loc.name);
  const left=el("div"),right=el("div");left.className="po-live-suppliers";right.className="po-live-warehouse";
  body.append(left,right);
  const groupKey=(group,name)=>group+"|"+name;
  const sections=new Map();
  const orderedIds=new Set(rows.map(row=>row.id));
  const eligible=rows.filter(row=>!row.routeParts?.length&&!garnish(row)&&!row.pending&&!row.warning&&Number(quantityOverrides[row.id]??row.quantity)>0);
  const byEligible=new Map(eligible.map(row=>[row.id,row]));
  for(const id of selectedProducts)if(!byEligible.has(id))selectedProducts.delete(id);
  const shown=[];
  syncBulk=()=>{
   const write=canSave(),count=selectedProducts.size;
   const shared=count?routeChoices([...selectedProducts][0]).map(x=>x.source).filter(source=>[...selectedProducts].every(id=>routeChoices(id).some(x=>x.source===source))):[];
   fillSelect("po-bulk-destination",shared,!count?"Select products first":shared.length?"Choose destination…":"No valid destination");
   $("po-bulk-destination").disabled=!write||!shared.length;
   $("po-bulk-destination").title=count&&!shared.length?"No valid common destination. Review registered supplier records.":"Availability warnings do not prevent quantities being retained.";
   $("po-bulk-supplier").hidden=!write||(!eligible.length&&!count);
   $("po-selected-count").textContent=count+" selected";
   $("po-select-products").disabled=!write||!shown.some(id=>!selectedProducts.has(id));
   $("po-clear-products").disabled=!write||!count;
   $("po-move-products").disabled=!write||!count||!shared.includes(value("po-bulk-destination"));
  };
  $("po-select-products").onclick=()=>{
   if(!canSave())return;
   for(const id of shown)selectedProducts.add(id);
   for(const box of body.querySelectorAll(".po-select-product"))box.checked=true;
   syncBulk();
  };
  $("po-clear-products").onclick=()=>{
   selectedProducts.clear();
   for(const box of body.querySelectorAll(".po-select-product"))box.checked=false;
   syncBulk();
  };
  $("po-move-products").onclick=()=>{
   const destination=value("po-bulk-destination");
   if(!canSave()||!destination||[...selectedProducts].some(id=>!routeChoices(id).some(x=>x.source===destination)))return;
   let moved=0;
   for(const id of selectedProducts){
    const row=byEligible.get(id);if(!row||row.source===destination||garnish(row))continue;
    delete supplierOffers[id];sourceOverrides[id]=destination;moved++;
    const key=groupKey(destination,categoryOf({...row,source:destination}));
    collapsedCategories.delete(key);expandedCategories.add(key);
   }
   selectedProducts.clear();$("po-bulk-destination").value="";
   if(moved){$("po-filter-supplier").value="";$("po-filter-category").value="";changedOrder();}
   else renderTable();
   say(moved?moved+" "+(moved===1?"item":"items")+" moved to "+sourceLabel(destination)+".":"Selected items already use "+sourceLabel(destination)+".",true);
  };
  let categoryIndex=0;
  const action=(label,handler,css="secondary")=>{
   const button=el("button",label);button.type="button";button.className=css;button.addEventListener("click",handler);return button;
  };
  function focusProductPicker(key){
   const picker=[...body.querySelectorAll("[data-po-picker]")].find(node=>node.dataset.poPicker===key);
   picker?.focus({preventScroll:true});
   return picker;
  }
  const catalog=new Map(availableCatalog().map(item=>[item.id,item]));
  if(alcoholOn()||servicePolicy())for(const item of options.alcohol||[]){
   if(!procurementAllowed(item.id))continue;
   if(!catalog.has(item.id))catalog.set(item.id,{...item,source:"Supplier"});
  }
  for(const group of groupNames){
   if(source&&source!==group)continue;
   const groups=CATEGORY_SEQUENCE.filter(name=>!category||name===category);
   const table=$("po-supplier-table-template").content.firstElementChild.cloneNode(true);
   table.dataset.mealColumns=String(displayed.length);
   table.style.setProperty("--meal-count",String(displayed.length));
   const headers=new Map([...table.querySelectorAll("thead th.po-num")].map(th=>[th.title,th]));
   for(const th of headers.values())th.remove();
   const orderHeader=table.querySelector("thead .po-order-qty");
   for(const name of displayed)orderHeader.before(headers.get(name));
   const productOptions=name=>[...catalog.values()].filter(item=>
    (sourceOverrides[item.id]||item.source)===group&&categoryOf({id:item.id,category:item.category,source:group})===name&&
    (!search||cleanName(item.id+" "+item.name+" "+categoryText(name)).includes(search)))
    .sort((a,b)=>a.name.localeCompare(b.name));
   for(const name of groups){
    const key=groupKey(group,name),idx=categoryIndex++;
    const products=productOptions(name),existing=visible.filter(row=>row.source===group&&categoryOf(row)===name);
    if(!products.length&&!existing.length)continue;
    const section=el("tbody");table.append(section);
    const header=el("tr"),label=el("th"),controls=el("div");
    header.className="po-category-header";label.colSpan=4+displayed.length;label.scope="rowgroup";controls.className="po-category-tools";
    const open=!!search||(!collapsedCategories.has(key)&&(existing.length>0||expandedCategories.has(key)||category===name));
    const toggle=action((open?"▾ ":"▸ ")+categoryText(name)+(existing.length?" · "+existing.length:""),()=>{
     if(open){collapsedCategories.add(key);expandedCategories.delete(key);}else{collapsedCategories.delete(key);expandedCategories.add(key);}renderTable();$("po-category-toggle-"+idx)?.focus();
    },"po-category-toggle");toggle.id="po-category-toggle-"+idx;toggle.setAttribute("aria-expanded",String(open));
    const choices=products.filter(item=>!orderedIds.has(item.id));
    const choose=el("select");choose.className="po-category-picker";choose.dataset.poPicker=key;
    choose.setAttribute("aria-label",categoryText(name)+" product for "+sourceLabel(group));
    choose.append(new Option(choices.length?"Choose item…":"No more items",""));
    for(const item of choices)choose.append(new Option(item.name,item.id));
    choose.disabled=!choices.length;
    choose.addEventListener("change",()=>{
     if(!choose.value)return;
     collapsedCategories.delete(key);expandedCategories.add(key);
     addCategoryProduct(choose.value,key);
    });
    const add=action("+",()=>{
     const picker=focusProductPicker(key);
     try{picker?.showPicker?.();}catch{}
    },"secondary po-category-add");
    add.setAttribute("aria-label","Add product to "+categoryText(name));add.title="Add product to "+categoryText(name);add.disabled=!choices.length;
    controls.append(toggle,add,choose);label.append(controls);header.append(label);section.append(header);
    if(open)sections.set(key,section);
   }
   if(!table.querySelector(".po-category-header")&&group==="Majestics")continue;
   const panel=el("section");panel.className="po-supplier-group po-category-table";panel.dataset.poGroup=panel.dataset.source=group;panel.dataset.poTone=String(groupNames.indexOf(group)%6);
   const heading=el("h4",warehouseSource(group)?sourceLabel(group)+" → Blue Zone Dispatch":sourceLabel(group));panel.append(heading);
   table.setAttribute("aria-label",sourceLabel(group)+" live calculation by product category");
   if(table.querySelector(".po-category-header"))panel.append(table);
   else panel.append(el("p","No products match these filters."));
   (warehouseSource(group)?right:left).append(panel);
  }
  const shortSession={Breakfast:"Bf",Lunch:"L",Reception:"Rec",Dinner:"Din"};
  const exactUnits=amount=>Number(Number(amount||0).toFixed(3));
  const numericNote=(row,key,amount)=>{
   if(key==="Order Qty")return Object.hasOwn(quantityOverrides,row.id)?{short:"Auto "+row.computed,full:"Automatic order quantity: "+row.computed+" "+row.unit}:null;
   const rounded=integer(amount),exact=exactUnits(amount),beer=row.beerService;
   const hall=beer?.splitHalls&&(key==="Reception"||key==="Dinner")?(key==="Reception"?beer.receptionHall:beer.dinnerHall)||"Main hall":"";
   if(exact===rounded&&!hall)return null;
   return {
    short:shortSession[key]+" "+exact,
    full:key+(hall?" ("+hall+")":"")+": "+exact+(exact!==rounded?" before rounding":"")
   };
  };
  const mealAmount=(row,col)=>{
   const legacy=(row.components?.[col]||0)+(col==="Reception"?(row.components?.RecDrinks||0):col==="Dinner"?(row.components?.Alcohol||0):0);
   return row.sessionQuantities?.[col]??legacy;
  };
  const makeInput=(row,key,amount)=>{
   const cell=el("td");cell.className="po-num";cell.dataset.label={Breakfast:"Bf",Lunch:"L",Reception:"Rec",Dinner:"Dinner","Order Qty":"Order"}[key];
   const legacyEditable=key==="Reception"?row.editable?.RecDrinks:key==="Dinner"?row.editable?.Dinner||row.editable?.Alcohol:row.editable?.[key];
   const allowed=!row.pending&&(key==="Order Qty"||(row.sessionEditable?.[key]??legacyEditable)===true);
   if(!allowed){cell.append(el("span","—"));cell.classList.add("po-unavailable");return cell;}
   const input=el("input");input.type="number";input.step="1";input.min="0";input.max="1000000";
   const empty=key===(row.warningSession||(row.warning&&!row.warning.startsWith("Selected package item:")?"Dinner":null));
   input.value=empty?"":String(integer(amount));if(empty){input.placeholder="Qty";input.setAttribute("aria-invalid","true");}
   input.dataset.poCell=row.id+"|"+key;input.setAttribute("aria-label",key+" quantity for "+row.ingredient);
   const hasOverride=key==="Order Qty"?Object.hasOwn(quantityOverrides,row.id):
       Object.hasOwn(mealColumnOverrides[row.id]||{},key)||Object.hasOwn(mealOverrides[row.id]||{},key);
   const component=key==="Reception"?["RecDrinks"]:key==="Dinner"?["Dinner","Alcohol"]:[key];
   const manual=hasOverride||key!=="Order Qty"&&component.some(k=>Object.hasOwn(componentOverrides[row.id]||{},k));
   paintQuantityCell(input,manual);
   if(empty)delete input.dataset.quantityMode;
   input.readOnly=!canSave();
   if(key==="Order Qty"){
    input.title="Calculated "+row.computed+" "+row.unit+" before any manual override";
    input.setAttribute("aria-description","Automatic quantity: "+row.computed+" "+row.unit);
   }
   input.addEventListener("input",()=>{
    if(!input.validity.valid)return;
    const order=key==="Order Qty",overrides=order?quantityOverrides:(mealColumnOverrides[row.id]??={});
    const field=order?row.id:key;
    if(input.value===""){if(!Object.hasOwn(overrides,field))return;delete overrides[field];}
    else {const qty=Number(input.value);if(overrides[field]===qty)return;overrides[field]=qty;}
    paintQuantityCell(input,input.value!=="");
    markUnsaved();scheduleCalculation();
   });
   input.addEventListener("blur",()=>{
    if(!input.isConnected)return;
    if(!input.validity.valid)say("Please enter a whole number from 0 to 1,000,000.");
    if(input.value===""||!input.validity.valid)input.value=empty?"":String(integer(amount));
   });
   cell.append(input);
   const calculation=numericNote(row,key,amount);
   if(calculation&&key!=="Order Qty"){
    input.title=calculation.full;input.setAttribute("aria-description",calculation.full);
   }
   if(key==="Order Qty")cell.classList.add("po-order-qty");
   return cell;
  };
  for(const row of visible){
   const tr=el("tr");
   const section=sections.get(groupKey(row.source,categoryOf(row)));if(!section)continue;
   const isExcluded=quantityOverrides[row.id]===0;
   tr.dataset.source=row.source;tr.dataset.productId=row.id;
   if(row.warning)tr.className="po-row-warning";
   if(isExcluded)tr.classList.add("po-excluded-product");
   const ingredient=el("td");ingredient.className="po-product-col";
   const line=el("div");line.className="po-product-line";
   const text=el("span");text.className="po-product-text";
   const title=el("span",row.ingredient);title.className="po-product-name";title.title=row.ingredient;
   text.append(title);ingredient.append(line);
   const choice=alcohol.find(item=>item.id===row.id),master=alcoholItem(row.id);
   const serviceSummary=row.beerService?beerServiceLabel:choice&&isSparkling(master)?"Reception Only":"";
   if(serviceSummary){const meta=el("small",serviceSummary);meta.className="po-product-meta";ingredient.append(meta);}
   if(choice&&isWine(master)){
    const service=el("select");service.setAttribute("aria-label","Wine service for "+row.ingredient);
    service.dataset.poWine=row.id;
    service.append(new Option("Choose service…",""));
    for(const item of availableServices(master))service.append(new Option(/^on table$/i.test(item)?"On tables":"Bar",item));
    service.value=availableServices(master).find(v=>cleanName(v)===cleanName(choice.service)||/^bar$/i.test(choice.service)&&/^from bar$/i.test(v))||"";
    service.className="po-wine-service";
    const approvedWine=planningContext?.event?.approvedDrinksPackages?.items?.some(i=>i.kind==="product"&&/^wine-(red|white|rose)$/.test(i.groupId)&&i.ref==="product:"+row.id);
    if(approvedWine){service.disabled=true;service.title="Linked to the approved drinks package. Change service in Event Details.";}
    if(!wineServiceOK(choice.service))service.classList.add("po-needs-review");
    service.addEventListener("change",()=>{choice.service=service.value;choice.override=null;const savedSource=sourceOverrides[row.id];clearLineOverrides(row.id);if(savedSource)sourceOverrides[row.id]=savedSource;changedOrder();[...document.querySelectorAll("[data-po-wine]")].find(input=>input.dataset.poWine===row.id)?.focus();});
    ingredient.append(service);
   }
   const calculations=row.pending?[]:[
    ...displayed.map(col=>numericNote(row,col,mealAmount(row,col))),
    numericNote(row,"Order Qty",row.quantity)
   ].filter(Boolean);
   if(row.manualQuantity)calculations.push({short:"Manual +"+exactUnits(row.manualQuantity),full:"Manual quantity added: "+row.manualQuantity});
   if(row.hallRounding?.difference>0){
    const h=row.hallRounding;
    calculations.push({short:"Halls "+h.total+" (+"+h.difference+")",full:"By hall: "+h.allocations.map(x=>x.hall+" "+x.quantity).join(" · ")+" = "+h.total+"; pooled: "+h.pooled+" (+"+h.difference+")."+(row.quantity!==h.total?" Ordered: "+row.quantity+" (manual).":"")});
   }
   if(!row.pending){
    const base=(last?.originalMealRows||[]).find(x=>String(x.id)===String(row.id));
    calculations.unshift({short:"Calc.",full:displayed.map(col=>col+": "+exactUnits(mealAmount(row,col))).join(" · ")+" · Calculated order: "+(row.computed??"—")+" "+(row.unit||"")+(base?" · Formula-based meal quantities before manual edits: Breakfast "+base.Breakfast+", Lunch "+base.Lunch+", Dinner "+base.Dinner:"")});
   }
   if(calculations.length){
    const full=calculations.map(item=>item.full).join(" · ");
    const note=el("button","ⓘ");
    note.className="po-inline-calc-note"+(row.hallRounding?.difference>0?" po-hall-note":"");
    note.type="button";note.title=full;note.setAttribute("aria-label","Calculation for "+row.ingredient+": "+full);
    note.setAttribute("popovertarget","po-item-calculation-details");
    note.addEventListener("click",()=>{
     $("po-item-calculation-title").textContent=row.ingredient;
     $("po-item-calculation-text").textContent=full;
    });
    text.append(note);
   }
   if(planningContext?.event&&currentPage()==="combined"){
    const other=columns.filter(name=>!displayed.includes(name)&&hasSessionDemand(row,name));
    if(other.length)ingredient.append(el("small","Review · "+other.map(name=>name+" "+mealAmount(row,name)).join(", ")+" included in order"));
   }
   if(row.warning){const note=el("small",row.warning);note.className="po-row-warning-text";ingredient.append(note);}
   const details=el("div");details.className="po-line-extra";
   details.append(el("small",[row.category,row.priceMissing?"No price":"£"+Number(row.net||0).toFixed(2)].filter(Boolean).join(" · ")));
   const splitActive=!!(row.routeParts?.length&&sourceAllocation[row.id]);
   if(splitActive){
    const split=el("small",row.routeParts.map(x=>sourceLabel(x.source)+" · "+x.quantity+" "+x.unit).join(" | "));
    split.className="po-row-allocation";text.append(split);
    const remove=el("button","Clear allocation");remove.type="button";remove.className="secondary";
    remove.addEventListener("click",()=>{delete sourceAllocation[row.id];changedOrder();});details.append(remove);
   }
   const select=el("select");select.setAttribute("aria-label","Source for "+row.ingredient);select.className="po-row-source";select.dataset.poSource=row.id;
   if(splitActive){
    const current=el("option","Split · change");current.value="";current.selected=true;current.disabled=true;
    select.append(current);select.title="Choose one destination to replace the split allocation.";
   }
   if(!canSave())select.disabled=true;
   if(garnish(row)){select.dataset.warehouseOnly="1";select.disabled=true;select.title="Garnishes are warehouse-only.";}
   const availableRoutes=routeChoices(row.id).map(c=>c.source);
   const validSaved=availableRoutes.includes(row.source)||row.source==="Supplier"&&availableRoutes.some(x=>/^champers$/i.test(sourceLabel(x)))||row.source==="Majestics"&&availableRoutes.some(x=>/^majestics?$/i.test(sourceLabel(x)));
   const shownRoutes=garnish(row)?["Unit"]:[...new Set([row.source,...availableRoutes].filter(Boolean))];
   for(const name of shownRoutes){const invalid=!garnish(row)&&name===row.source&&!validSaved;const option=el("option",invalid?destinationLabel(name)+" · review required":destinationLabel(name));option.value=name;option.selected=!splitActive&&name===row.source;option.disabled=invalid;select.append(option);}
   if(!garnish(row)&&!availableRoutes.length){
    const unavailable=el("option","No mapped location · review Products");unavailable.disabled=true;unavailable.value="";unavailable.selected=true;select.append(unavailable);select.disabled=true;
    select.title="No active supplier or warehouse location is mapped to this product. Review product availability in Products & Supplier Catalogue, then reopen the draft.";
   }
   select.addEventListener("change",()=>{
    if(!canSave()||!availableRoutes.includes(select.value))return;
    if(splitActive){
     if(!window.confirm("Replace the split for "+row.ingredient+" and route all quantities to "+destinationLabel(select.value)+"?")){
      select.value="";return;
     }
     delete sourceAllocation[row.id];
    }
    delete supplierOffers[row.id];sourceOverrides[row.id]=select.value;
    const name=categoryOf({...row,source:select.value}),destination=groupKey(select.value,name);
    if(source&&source!==select.value)$("po-filter-supplier").value="";
    if(category&&category!==name)$("po-filter-category").value="";
    collapsedCategories.delete(destination);expandedCategories.add(destination);
    changedOrder();
   });
   const availabilityWarnings=(last?.availabilityWarnings||[]).filter(w=>String(w.id)===String(row.id));
   if(!garnish(row)&&catalogItem(row.id)&&Number(row.quantity)>0&&!mappedRoute(row.id,row.source)&&!availabilityWarnings.length&&!row.routeParts?.length)
    availabilityWarnings.push({message:"Availability not confirmed · quantity and route retained."});
   if(availabilityWarnings.length){
    const message=availabilityWarnings.map(w=>w.message).join("\n");
    const hint=el("span","⚠");hint.className="po-availability-icon";hint.title=message;hint.tabIndex=0;hint.setAttribute("role","img");hint.setAttribute("aria-label",message);text.append(hint);
   }
   line.append(select,text);
   const offers=last?.supplierOfferChoices?.[row.id]||[],selectedOffer=supplierOffers[row.id];
   if(!row.routeParts?.length&&(offers.length||selectedOffer)){
    const picker=el("select");picker.setAttribute("aria-label","Supplier offer for "+row.ingredient);picker.append(new Option("Use master pack / rate",""));
    for(const o of offers)picker.append(new Option(o.name+(o.variety?" · "+o.variety:"")+" · "+o.packSize+"/pack · "+(o.pricePence==null?"No price":"£"+(o.pricePence/100).toFixed(2)),o.offerId));
    if(selectedOffer&&!offers.some(o=>o.offerId===selectedOffer.offerId))picker.append(new Option("Saved offer · revision "+selectedOffer.revision,selectedOffer.offerId));
    picker.value=selectedOffer?.offerId||"";picker.disabled=!canSave();
    picker.onchange=()=>{const next=offers.find(o=>o.offerId===picker.value);if(Object.hasOwn(quantityOverrides,row.id)&&!window.confirm("Change pack basis and reset this manual order quantity?")){picker.value=selectedOffer?.offerId||"";return;}delete quantityOverrides[row.id];if(next)supplierOffers[row.id]={offerId:next.offerId,revision:next.revision};else delete supplierOffers[row.id];changedOrder();};details.append(picker);
   }
   const reset=el("button","Reset");reset.type="button";reset.className="po-row-reset secondary";reset.setAttribute("aria-label","Reset all edits for "+row.ingredient);reset.disabled=!edited(row.id);
   reset.addEventListener("click",()=>{delete mealOverrides[row.id];delete mealColumnOverrides[row.id];delete componentOverrides[row.id];delete quantityOverrides[row.id];delete sourceOverrides[row.id];delete sourceAllocation[row.id];delete supplierOffers[row.id];markUnsaved();scheduleCalculation();});
   details.append(reset);
   if(choice&&(!isWine(master)||wineServiceOK(choice.service))){
    const override=el("input");override.type="number";override.min="0";override.max="100000";override.step="any";
    override.className="po-guide-override";override.placeholder="Guide qty";
    override.value=choice.override??"";override.setAttribute("aria-label","Guide quantity override for "+row.ingredient);
    override.dataset.poCell=row.id+"|Guide";
    override.addEventListener("input",()=>{
     if(!override.validity.valid)return;
     choice.override=override.value===""?null:Number(override.value);
     delete componentOverrides[row.id]?.Alcohol;delete quantityOverrides[row.id];markUnsaved();scheduleCalculation();
    });
    details.append(override);
   }
   ingredient.append(details);
   tr.append(ingredient);
   for(const col of displayed)tr.append(makeInput(row,col,mealAmount(row,col)));
   const orderCell=makeInput(row,"Order Qty",row.quantity);
   if(sessionFilter){
    const input=orderCell.querySelector("input");
    if(input){input.readOnly=true;input.tabIndex=-1;input.title="All meals · edit order quantity in Combined PO";}
   }
   tr.append(orderCell);
   const unitCell=el("td",row.unit||"—");unitCell.className="po-unit-col";unitCell.dataset.label="Unit";tr.append(unitCell);
   const actions=el("td");actions.className="po-row-action";
   const remove=action(isExcluded?"Restore":"Remove",()=>{
    if(isExcluded){delete quantityOverrides[row.id];changedOrder();}
    else removeCategoryProduct(row);
   },isExcluded?"secondary":"secondary po-delete");
   remove.setAttribute("aria-label",(isExcluded?"Restore ":"Remove ")+row.ingredient);
   remove.classList.add("po-visible-remove");if(!isExcluded)remove.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V3h6v4"/></svg>';remove.title=isExcluded?"Restore calculated order quantity":"Exclude from this order";
   if(canSave()&&byEligible.has(row.id)){
    shown.push(row.id);
    const box=el("input");box.type="checkbox";box.className="po-select-product";box.checked=selectedProducts.has(row.id);
    box.dataset.poSelect=row.id;box.setAttribute("aria-label","Select "+row.ingredient+" to move supplier");
    box.addEventListener("change",()=>{if(box.checked)selectedProducts.add(row.id);else selectedProducts.delete(row.id);syncBulk();});
    actions.append(box);
   }
   actions.append(remove);tr.append(actions);section.append(tr);
  }
  if(activeKey){
   const next=[...body.querySelectorAll("[data-po-cell]")].find(node=>node.dataset.poCell===activeKey);
   if(next){if(activeValue===""||next.dataset.quantityMode==="manual"||!next.dataset.quantityMode)next.value=activeValue;next.focus({preventScroll:true});}
  }else if(focusedProduct){
   [...body.querySelectorAll(".po-select-product")].find(box=>box.dataset.poSelect===focusedProduct)?.focus({preventScroll:true});
  }else if(focusedSelect){
   [...body.querySelectorAll("[data-po-picker],[data-po-wine],[data-po-source]")].find(node=>node.dataset[focusedType]===focusedSelect)?.focus({preventScroll:true});
  }
  $("po-row-count").textContent=visible.length+" of "+rows.length+" product lines."+(sessionFilter?" · "+sessionFilter+" view only; order totals include all sessions.":"");
  for(const b of $("po-session-filters").querySelectorAll("button"))b.setAttribute("aria-pressed",String(b.dataset.poSessionFilter===sessionFilter));
  applyPOControls();syncBulk();
 }
 function setCalcInputs(open){$("po-calc-input-panel").hidden=!open;const b=$("po-show-calc-inputs");b.setAttribute("aria-expanded",String(open));b.textContent=open?"Hide inputs":"Show inputs";}
 function renderSessionWorkbench(){
  $("po-standalone-packages").hidden=!!planningContext;
  const host=$("po-package-session-summary");host.replaceChildren();
  const event=planningContext?.event,packageRows=event?eventPackageRows(event):[];
  const preview=event?$("po-linked-picker").readPackagePreview?.():null;
  for(const item of preview||[]){
   const row=packageRows.find(r=>r.session===item.session);
   if(row)row.label=item.name+" · "+item.status;
  }
  const values={Breakfast:number("po-b"),Lunch:number("po-l"),Reception:event?.sessions?.find(s=>s.name==="Reception")?.pax??null,Dinner:number("po-d")};
  for(const session of mealPages().filter(s=>!sharedPage&&(!sessionFilter||s===sessionFilter))){const row=packageRows.find(s=>s.session===session),group=el("div");group.className="po-session-mini";group.append(el("strong",session+" · "+(values[session]===null?"Guest count not recorded":values[session]+" guests")),el("small",(standalonePackageSelection&&!event?.approvedDrinksPackages?((standalonePackageSelection.selection.alcohol&&["Reception","Dinner"].includes(session)?standalonePackageSelection.selection.alcohol.packageId:standalonePackageSelection.selection.soft.find(x=>x.session===session)?.packageId)||"no-drinks").split("-").map(x=>x.charAt(0).toUpperCase()+x.slice(1)).join(" "):row?.label)||(session==="Reception"?(alcoholOn()?"Alcohol tier review required":"Not selected"):{Full:"Standard Soft",TableOnly:"Table Only",None:"No Drinks"}[packageMode(session)])));
   for(const [key,label] of [["cocktailPortions","Cocktail"],["mocktailPortions","Mocktail"]]){
    const portions=last?.meta?.[key]?.filter(d=>d.session===session)||[];
    if(portions.length)group.append(el("small",label+" servings · "+portions.map(d=>d.name+" × "+d.servings).join(" · ")));
   }
   host.append(group);
  }
  if(sharedPage){
   const other=(event?.sessions||[]).filter(s=>!columns.includes(s.name)&&s.pax>0);
   if(other.length)host.append(el("p",other.map(s=>s.name+" · "+s.pax+" guests").join(" / ")+". These sessions have no separate drinks calculation. Review manual items here."));
  }
  const service=servicePolicy();
  if(service||last?.externalAlcoholRequirements?.length){
   const section=el("section");section.className="po-planning-review";
   section.append(el("h4","Client / external alcohol requirements — not for procurement"),el("p","Display only. These quantities are excluded from supplier and Warehouse orders and procurement cost."));
   const table=el("table"),head=table.createTHead().insertRow();
   for(const heading of ["Product","Required","Unit","Supplied by"])head.append(el("th",heading));
   const body=table.createTBody();
   for(const item of last?.externalAlcoholRequirements||[]){
    const row=body.insertRow();for(const value of [item.ingredient,item.requiresQuantityReview?"Quantity review required":String(item.quantity),item.unit,item.supplySource==="client"?"Client":"External supplier"])row.insertCell().textContent=value;
   }
   if(!body.rows.length){const row=body.insertRow(),cell=row.insertCell();cell.colSpan=4;cell.textContent="No external quantities calculated yet.";}
   section.append(table);
   if(last?.unassignedAlcoholRequirements?.length)section.append(el("p","Resolve unassigned alcohol supply before saving: "+last.unassignedAlcoholRequirements.map(r=>r.ingredient).join(", ")));
   host.append(section);
  }

  const ice=poDefaults.advisory&&planningContext?.iceReview;
  if(ice?.halls?.length){const note=el("p",ice.label+" · "+ice.halls.map(h=>(h.hall||"Unassigned hall")+": "+h.status).join(" | ")+". Confirm manual cubed/crushed quantities in Ice PO. Co-Ordinator to review charges.");note.className="notice warning";note.setAttribute("role","status");host.append(note);}

 }
 function renderResult(result){
  last=result;removedLines.clear();
  renderSessionWorkbench();updateReview();
  for(const chip of $("po-session-summary").querySelectorAll("[data-po-summary]")){
   const meal=chip.dataset.poSummary,guests=planningContext?.event?.sessions?.find(s=>s.name===meal)?.pax??result.meta?.guestCount?.[meal]??0,tables=result.meta?.tableCount?.[meal]??0;
   chip.textContent=meal+" · "+guests+" "+(guests===1?"guest":"guests")+" · "+tables+" "+(tables===1?"table":"tables");
  }
  for(const item of options?.catalog||[])for(const loc of item.locations||[])routeMap.set(loc.source,loc.name);
  for(const loc of options?.orderDestinations||[])routeMap.set(loc.source,loc.name);
  fillSelect("po-filter-supplier",[...new Set(["Supplier","Majestics","Unit",...(result.order||[]).map(x=>x.source)])],"All locations");
  fillSelect("po-filter-category",CATEGORY_SEQUENCE,"All categories");
  renderTable();
  $("po-total").textContent="All suppliers · Net £"+result.totals.net.toFixed(2)+" · VAT £"+result.totals.vat.toFixed(2)+" · Gross £"+result.totals.gross.toFixed(2)+(result.totals.unpriced?" · Excludes "+result.totals.unpriced+" unpriced line(s)":"");
  const issues=$("po-issues");issues.textContent=[...(result.issues||[]),...(result.availabilityWarnings||[]).map(w=>w.message)].join(" · ");issues.hidden=!issues.textContent;
  $("po-no-alcohol-note").textContent=result.externalAlcoholRequirements?.length?"Client/external alcohol excluded from procurement. See requirements above.":result.excludedAlcohol?.length?
   "Alcohol package off. Excluded from recipes: "+result.excludedAlcohol.join(", ")+".":"Alcohol package off. Alcoholic ingredients are excluded.";

 }
 function liveStatus(message,state="idle"){
  const status=$("po-live-status");status.dataset.state=state;if(state==="error"){errorPopup(message,status);return;}status.textContent=message;
 }
 function cancelCalculation(){
  clearTimeout(calculationTimer);calculationTimer=null;requestSerial++;
  activeCalculation?.abort();activeCalculation=null;
  $("po-recalculate").disabled=!canSave();
  $("po-output").removeAttribute("aria-busy");
 }
 function scheduleCalculation(){
  cancelCalculation();
  if($("po-workspace").hidden||!options||planningContext?.needsRefresh||planningContext?.order?.stale&&!planningContext.apply)return;
  liveStatus("Updating quantities…","busy");
  $("po-output").setAttribute("aria-busy","true");
  calculationTimer=setTimeout(()=>{calculationTimer=null;calculate();},325);
 }
 async function calculate(){
  if(!permitted("orders")||$("po-workspace").hidden||readOnlyOrder||planningContext?.needsRefresh||planningContext?.order?.stale&&!planningContext.apply)return;
  cancelCalculation();
  const serial=requestSerial,controller=new AbortController();activeCalculation=controller;
  $("po-recalculate").disabled=true;$("po-output").setAttribute("aria-busy","true");
  liveStatus("Calculating…","busy");
  try{
   const result=await call("/api/po/calculate","POST",plan(),{},controller.signal);
   if(serial===requestSerial){
    renderResult(result);
    const unresolved=result.unresolvedGuides?.length||0;
    liveStatus(result.issues.length?"Check calculation errors":unresolved?"Enter quantities on "+unresolved+" red "+(unresolved===1?"row":"rows"):"Quantities up to date",result.issues.length?"error":unresolved?"warning":"ready");
   }
  }catch(e){
   if(serial===requestSerial)liveStatus((last?"Quantities not updated · ":"Calculation unavailable · ")+e.message,"error");
  }finally{
   if(serial===requestSerial){
    activeCalculation=null;$("po-recalculate").disabled=!canSave();$("po-output").removeAttribute("aria-busy");
   }
  }
 }
 const waterChoice=()=>$("po-small-water").checked?"yes":$("po-no-small-water").checked?"no":"";
 const drinksFields=()=>activeServiceSessions()?.map(session=>[session,"po-drink-"+session.toLowerCase()])||(separateDrinkHalls()?[["Reception","po-drink-reception"],["Dinner","po-drink-dinner"]]:[[null,"po-drink-servings"]]);
 const tableStamp=meal=>[number(reviewMealIds[meal][0]),number("po-guests-per-table")].join(":");
 function reviewChecks(){
  const checks=[];
  const add=(tab,text,field,wine)=>checks.push({tab,text,field,wine});
  if(!value("po-date"))add("event","Enter the event date","po-date");
  if(!value("po-floor-arrival"))add("event","Enter the first floor staff arrival","po-floor-arrival");
  if(!value("po-delivery-date"))add("event","Choose a delivery date","po-delivery-date");
  if(!deliveryTime())add("event","Choose the delivery time",value("po-delivery-hour")?"po-delivery-minute":"po-delivery-hour");
  if(value("po-venue").trim().length<2)add("event","Select or enter a venue","po-venue");
  for(const [meal,[guests,tables]] of Object.entries(reviewMealIds)){
   if(number(guests)>0&&value(tables)===""&&reviewedTables[meal]!==tableStamp(meal))add("event","Review "+meal.toLowerCase()+" table count",tables);
   if(juiceApplies(meal)&&number(guests)>0&&(!value("po-juice-"+meal)||reviewedJuices[meal]!==value("po-juice-"+meal)))add("calc","Review "+meal.toLowerCase()+" table juice","po-juice-"+meal);
  }
  if(["Breakfast","Lunch"].some(meal=>packageMode(meal)!=="None"&&number(reviewMealIds[meal][0])>0)&&!waterChoice())add("calc","Confirm whether small water bottles are needed","po-small-water");
  const typed=value("po-drink-filter").trim();
  if(typed){
   const missing=drinksFields().filter(([,id])=>value(id)===""||!$(id).validity.valid);
   if(!matchName(allowedRecipes(),typed))add("calc","Choose a cocktail or mocktail from the list","po-drink-filter");
   else if(missing.length)for(const [session,id] of missing)add("calc","Enter "+(session?session.toLowerCase()+" ":"")+"servings for "+typed,id);
   else if(!drinksFields().some(([,id])=>number(id)>0))add("calc","Enter servings or choose None needed","po-drinks-none");
   else add("calc",editingDrink?"Apply the servings update for "+typed:"Add "+typed+" to the order","po-add-drink");
  }else if(!drinks.length&&!drinksNone)add("calc","Choose cocktails or mocktails, or confirm none needed","po-drink-filter");
  if(activeServiceSessions()){for(const row of drinkGroups().values())if(row.unallocated||SERVICE_DRINK_SESSIONS.some(s=>row[s]>0&&!activeServiceSessions().includes(s)))add("calc","Review session allocation for "+row.name,"po-drink-filter");if(servicePolicy())for(const recipe of allowedRecipes())if(!drinkGroups().has(recipe.name))add("calc","Enter approved recipe servings for "+recipe.name,"po-drink-filter");}
  if(alcoholOn()||servicePolicy())for(const item of alcohol){
   if(!procurementAllowed(item.id))continue;
   const master=alcoholItem(item.id);
   if(isWine(master)&&!wineServiceOK(item.service))add("calc","Choose Bar or On tables for "+master.name,null,item.id);
  }
  return checks;
 }
 function focusCheck(check){
  if(!check)return;
  visit(checkPage(check));
  let node=$(check.field);
  if(check.wine){
   $("po-filter-supplier").value="";$("po-filter-category").value="";$("po-filter-search").value="";
   for(const group of ["Supplier","Majestics","Unit"]){const key=group+"|Wines";collapsedCategories.delete(key);expandedCategories.add(key);}renderTable();
   node=[...document.querySelectorAll("[data-po-wine]")].find(el=>el.dataset.poWine===check.wine);
  }
  if(node?.closest("#po-calc-input-panel"))setCalcInputs(true);
  return node;
 }
 const reviewGuide=fieldGuide($("po-review-banner"),$("po-form"));
 const exportSlot=el("div");$("po-word-export").prepend(exportSlot);
 const exportGuide=fieldGuide(exportSlot,$("po-form"));
 function deliveryFields(start=false){
  const items=[];
  const add=(id,message,tab="preview")=>items.push({field:$(id),message,reveal:()=>focusCheck({tab,field:id})});
  if(!deliveryTime())add("po-delivery-hour","Choose a delivery time","event");
  if(!value("po-export-date"))add("po-export-date","Enter the delivery date");
  if(value("po-export-contact").trim().length<2)add("po-export-contact","Enter the delivery contact");
  if(value("po-export-address").trim().length<8)add("po-export-address","Enter the full delivery address");
  const count=exportGuide.update(items);
  if(start&&count)exportGuide.go(0);
  return count;
 }
 $("po-form").addEventListener("input",()=>{if(!exportSlot.hidden)deliveryFields();});
 exportSlot.hidden=true;
 function updateReview(){
  const venue=value("po-venue").trim()||"No venue selected",date=value("po-date");
  $("po-event-summary-main").textContent=date?venue+" · "+new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(date+"T00:00:00Z")):venue;
  const time=deliveryTime();
  $("po-delivery-time-summary").textContent=time?"Delivery time: "+time:"No delivery time set. Choose it in Event & Sessions before downloading Word.";
  $("po-edit-delivery-time").textContent=time?"Edit delivery time":"Set delivery time";
  const checks=reviewChecks();
  refreshWizard(checks);
  reviewGuide.update(readOnlyOrder?[]:checks.map(check=>({
   key:check.wine||check.field+"|"+check.text,message:check.text,
   field:check.wine?[...document.querySelectorAll("[data-po-wine]")].find(n=>n.dataset.poWine===check.wine):$(check.field),
   reveal:()=>focusCheck(check)
  })));
  for(const [guests,tables] of Object.values(reviewMealIds)){
   const ratio=number("po-guests-per-table");
   $(tables).placeholder=number(guests)&&ratio?"Auto: "+Math.ceil(number(guests)/ratio):"Auto";
  }
  return checks;
 }
 function openReview(){
  if(readOnlyOrder||!updateReview().length)return false;
  reviewGuide.go(0);return true;
 }
 function closeReview(){reviewGuide.close();}
 function presentNavigation(){
  $("po-form").dataset.poNavigation="wizard";
  $("po-build-tabs").hidden=true;
  $("po-wizard-progress").hidden=true;
  $("po-event-summary").hidden=activeTab==="event";
  const headings={event:"po-event-heading",calc:"po-live-heading",preview:"po-preview-heading"};
  for(const [name,id] of Object.entries(panels)){
   const selected=activeTab===name,pane=$(id),tab=$("po-tab-"+name);
   tab.setAttribute("aria-selected",String(selected));tab.tabIndex=selected?0:-1;
   pane.setAttribute("role","region");
   pane.setAttribute("aria-labelledby",headings[name]);
   pane.hidden=!selected&&!(name==="calc"&&activeTab==="preview");
   const wizardStep=$("po-wizard-progress").querySelector('[data-po-step-label="'+name+'"]');
   wizardStep.hidden=name==="preview"&&!canPreview();
   if(selected)wizardStep.setAttribute("aria-current","step");else wizardStep.removeAttribute("aria-current");
  }
  const edit=$("po-edit-event");
  edit.textContent="Edit event";
 }
 function canPreview(){return canSave()||!!(permitted("word")&&savedDraft);}
 function setTab(tab,warn=true,origin=null){
  if(!steps.includes(tab)||tab==="preview"&&!canPreview())return;
  if(tab!=="calc"){sharedPage=false;sessionFilter="";}
  activeTab=tab;
  presentNavigation();
  if(tab!=="event"){renderSessionWorkbench();renderTable();}
  applyPOControls();updateReview();
  if(origin){
   const region=$(panels[tab]);
   region.scrollIntoView({block:"start"});
   region.querySelector("h3")?.focus({preventScroll:true});
  }
 }
 function setNavigation(style){
  if(!["tabs","wizard","workbench"].includes(style))style="tabs";
  if(style===navigation)return;
  navigation=style;
  presentNavigation();applyPOControls();updateReview();
 }
 function applyPOControls(){
  const write=canSave();
  for(const host of [$("po-ribbon"),$("po-live-main")])for(const field of host.querySelectorAll("input,select,textarea,button")){
   if(field.closest("#po-save-export, .po-table-tools")||["po-go-calc","po-toggle-export","po-back-event","po-show-calc-inputs"].includes(field.id)||field.hasAttribute("data-po-session-filter")||(field.classList.contains("po-category-toggle")||field.classList.contains("po-inline-calc-note")))continue;
   const mayEdit=write||timeFields.includes(field.id)&&canSetDeliveryTime();
   if(!mayEdit){if(!field.disabled)field.dataset.permissionDisabled="1";field.disabled=true;}
   else if(field.dataset.permissionDisabled){delete field.dataset.permissionDisabled;field.disabled=false;}
  }
  $("po-save-draft").hidden=!write||activeTab!=="preview"||!dirty||savingVersion===workspaceSerial;
  draftButton.disabled=savingVersion===workspaceSerial;
  $("po-toggle-export").disabled=savingVersion===workspaceSerial;
  $("po-save-return").hidden=!planningContext||!write||activeTab!=="preview"||savingVersion===workspaceSerial;
  $("po-edit-delivery-time").hidden=!canSetDeliveryTime();
  $("po-recalculate").disabled=!write;
  $("po-toggle-export").hidden=!canPreview();$("po-tab-preview").hidden=!canPreview();
  $("po-toggle-export").textContent=write?"Preview & Save":"Supplier Word orders";
 }

 function exportStatus(message,isError=false){
  const target=$("po-export-message");target.classList.toggle("error",isError);if(isError){errorPopup(message,target);return;}target.textContent=message;
 }
 function markUnsaved(){
  exportGuide.update([]);editSerial++;dirty=true;$("po-word-export").hidden=true;applyPOControls();renderProcurementReview();
  $("po-export-message").textContent="Save the updated purchase order before downloading Word files.";
  updateReview();
 }
 async function loadExportOptions(){
  if(!permitted("word")||!savedDraft||dirty){$("po-word-export").hidden=true;return;}
  const draft=savedDraft,version=workspaceSerial;
  const [info,routing]=await Promise.all([
   call("/api/po/orders/"+encodeURIComponent(draft.id)+"/export-options"),
   call("/api/po/email-routing").catch(()=>({}))
  ]);
  if(savedDraft!==draft||dirty||version!==workspaceSerial)return;
  for(const [source,label] of Object.entries(info.sourceLabels||{}))routeMap.set(source,label);
  const target=$("po-export-sources");target.replaceChildren();
  const supplement=info.officeSupplement;
  if(supplement?.rows.length||supplement?.warnings.length){
   const box=el("details");box.append(el("summary","Office warehouse requirements · live"));
   for(const r of supplement.rows)box.append(el("p",[r.zone,r.name,r.quantity+" "+r.unit,r.hall,r.session].filter(Boolean).join(" · ")));
   for(const w of supplement.warnings)box.append(el("p",w.name+" · "+w.status));
   if(supplement.stale)box.append(el("p","Planning changed; review the linked PO."));
   target.append(box);
  }
  if(info.mixerReissueHeld){
   $("po-word-export").hidden=false;
   const path="/api/po/orders/"+encodeURIComponent(draft.id)+"/mixer-reissue",panel=el("div");panel.className="po-safety";target.append(panel);
   const refresh=async()=>{
    if(savedDraft!==draft||dirty||version!==workspaceSerial)return;
    panel.replaceChildren(el("strong","Mixer amendment · supplier reissue review"));
    try{
     const review=await call(path);
     if(savedDraft!==draft||dirty||version!==workspaceSerial)return;
     for(const msg of review.blockers||[])panel.append(el("p",msg));
     for(const t of review.tasks||[]){
      const details=el("details"),body=el("pre",t.draft.body),send=el("button","Submit reviewed "+t.type.toLowerCase());
      details.append(el("summary",t.type+" · "+t.vendor),el("p","To: "+t.draft.to),el("p",t.draft.subject));body.style.whiteSpace="pre-wrap";details.append(body,send);send.type="button";
      send.disabled=!review.directMail||!!review.blockers?.length||!permitted("orders","edit");
      send.onclick=async()=>{if(!window.confirm("Submit this exact supplier message to "+t.draft.to+"?"))return;send.disabled=true;try{await call(path,"POST",{action:"send",expectedRevision:draft.revision,reviewKey:t.reviewKey,confirm:true});await refresh();}catch(e){exportStatus(e.message,true);await refresh();}};
      panel.append(details);
     }
     if(!review.tasks?.length&&!review.blockers?.length){
      const evidence=el("input"),finish=el("button","Complete supplier reissue review");evidence.placeholder="Offline order reconciliation reference";evidence.maxLength=500;finish.type="button";panel.append(el("p","No outstanding tracked supplier messages. Confirm any manually issued orders have also been reconciled."),evidence,finish);
      finish.onclick=async()=>{if(!evidence.value.trim()||!window.confirm("Confirm all supplier allocations and any offline orders have been reconciled?"))return;finish.disabled=true;try{await call(path,"POST",{action:"complete",expectedRevision:draft.revision,evidence:evidence.value,confirm:true});await loadExportOptions();}catch(e){exportStatus(e.message,true);finish.disabled=false;}};
     }
    }catch(e){panel.append(el("p",e.message));}
   };
   await refresh();return;
  }
  if(!value("po-export-date"))$("po-export-date").value=info.deliveryDate||info.eventDate||"";
  if(!value("po-export-address"))$("po-export-address").value=info.deliveryAddress||value("po-delivery-address")||"";
  if(!value("po-export-contact"))$("po-export-contact").value=info.deliveryContact||contactText();
  if(planningContext&&planningExports?.revision!==draft.revision)planningExports={revision:draft.revision,needed:new Set(info.sources.filter(source=>!warehouseSource(source))),done:new Set()};
  const hasSupplier=info.sources.some(source=>!warehouseSource(source));
  $("po-export-contact-field").hidden=$("po-export-address-field").hidden=!hasSupplier;
  const branding=info.sources.length?call("/api/po/company-logo").catch(()=>({})):Promise.resolve({});
  if(info.routingUpdates?.length||info.corrections?.length){
   const notice=el("div");notice.className="po-safety";notice.setAttribute("role","status");
   notice.append(el("strong","Routing changed · replace old lists and update affected suppliers"));
   for(const change of info.routingUpdates||[])notice.append(el("div",change.name+" · "+change.from.join(", ")+" → "+change.to.join(", ")));
   target.append(notice);
   for(const correction of info.corrections||[]){
    const review=el("details");review.append(el("summary","Review update for "+correction.vendor));
    review.append(el("p","To: "+correction.to),el("p",correction.subject));
    const body=el("pre",correction.body);body.style.whiteSpace="pre-wrap";review.append(body);
    const send=el("button","Send supplier update");send.type="button";
    send.disabled=!permitted("orders","edit");
    send.title=routing.directMail?"Review and submit supplier correction":"Connect Gmail in Email configuration before sending";
    send.addEventListener("click",async()=>{
     if(!routing.directMail)return exportStatus("Connect Gmail in Email configuration before sending supplier corrections.",true);
     if(!window.confirm("Send this correction to "+correction.to+"?"))return;
     send.disabled=true;
     try{await call("/api/po/orders/"+encodeURIComponent(draft.id)+"/routing-email","POST",{expectedRevision:draft.revision,vendorId:correction.vendorId,recipients:correction.to,correctionKey:correction.correctionKey});exportStatus("Supplier update submitted to "+correction.to+".");}
     catch(e){exportStatus(e.message,true);send.disabled=false;}
    });
    review.append(send);notice.append(review);
   }
  }
  const previews=[];
  for(const source of info.sources){
   const card=el("article");card.className="po-export-supplier";card.dataset.poPreviewSource=source;
   const unit=warehouseSource(source),group=el("h4",unit?"Raga-Unit → Blue Zone Dispatch":sourceLabel(source)+" PO"),label=el("label",unit?"Event No":"Supplier");
   const toolbar=el("div");toolbar.className="po-export-toolbar";
   const eventNo=el("input");eventNo.maxLength=60;eventNo.value=info.eventNumber||value("po-event-no");eventNo.placeholder="Event reference";
   const select=el("select");select.setAttribute("aria-label","Supplier for "+source);
   select.append(new Option("Select a supplier",""));
   for(const vendor of info.vendors)select.append(new Option(vendor.name,vendor.id));
   select.disabled=source.startsWith("vendor:");
   const assigned=source==="Supplier"&&planningContext?.event?.drinkSupplier?info.vendors.find(v=>cleanName(v.name)===cleanName(planningContext.event.drinkSupplier)):null;
   select.value=assigned?.id||info.defaultVendorIds?.[source]||"";
   const button=el("button","Download Word");
   button.type="button";button.className="secondary";button.disabled=true;
   button.addEventListener("click",()=>downloadSupplierWord(source,select.value,button,eventNo.value.trim()));
   const send=el("button",info.routingUpdates?.length?"Review revised PO email":"Review PO email");send.type="button";send.disabled=true;
   send.hidden=!permitted("orders","edit");
   const manual=el("button","WhatsApp");manual.type="button";manual.className="secondary";manual.disabled=true;manual.hidden=!permitted("orders","edit");
   manual.onclick=async()=>{
    if(!previewData||!select.value||dirty||savedDraft!==draft||version!==workspaceSerial)return;
    const vendor=info.vendors.find(v=>v.id===select.value);if(!vendor)return;
    const input={expectedRevision:draft.revision,source,vendorId:vendor.id,eventNumber:eventNo.value.trim(),deliveryDate:value("po-export-date"),deliveryTime:deliveryTime(),deliveryAddress:value("po-export-address"),deliveryContact:value("po-export-contact")};
    if(deliveryFields(true))return;
    const path="/api/po/orders/"+encodeURIComponent(draft.id)+"/whatsapp";
    manual.disabled=true;
    try{
     const d=await call(path,"POST",{...input,action:"manual-review"});
     if(dirty||savedDraft!==draft||version!==workspaceSerial||select.value!==vendor.id)return;
     const dialog=el("dialog");dialog.className="po-mail-review";dialog.setAttribute("aria-label","Review WhatsApp purchase order");
     const close=el("button","Close");close.type="button";close.onclick=()=>dialog.close();
     const line=el("p"),sent=el("button","Mark as sent"),ack=el("button","Mark acknowledged");line.setAttribute("role","status");sent.type=ack.type="button";let status=d.manualStatus;
     const paint=()=>{line.textContent=status.state+(status.sentAt?" · Sent "+new Date(status.sentAt).toLocaleString():"")+(status.acknowledgedAt?" · Acknowledged "+new Date(status.acknowledgedAt).toLocaleString():"");sent.disabled=status.state!=="Not sent";ack.disabled=status.state!=="Sent";};
     const mark=async(action,prompt)=>{if(!window.confirm(prompt))return;sent.disabled=ack.disabled=true;try{status=(await call(path,"POST",{...input,action,reviewKey:d.reviewKey})).manualStatus;paint();}catch(e){paint();line.textContent+=" · "+e.message;}};
     sent.onclick=()=>mark("manual-sent","Confirm you manually sent this exact purchase order to "+d.whatsapp+"?");
     ack.onclick=()=>mark("manual-acknowledged","Confirm this recipient acknowledged the message?");
     dialog.append(el("h2","Manual WhatsApp · "+vendor.name),el("p","Complete current saved order. Check earlier orders separately before sending."),manualWhatsAppControls(document,{body:d.body,number:d.whatsapp}),line,sent,ack,close);paint();
     dialog.addEventListener("close",()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
    }catch(e){exportStatus(e.message,true);}finally{showMail();}
   };
   const emailNote=el("p");emailNote.className="po-hint";
   const recipients=()=>unit?info.warehouseMailGroup||"":info.vendors.find(v=>v.id===select.value)?.mailGroup||"";
   const preview=el("div","Loading saved quantities…");preview.className="po-word-preview";
   let previewData=null,sending=false,submittedFor=null;
   const showMail=()=>{
    if(unit){send.disabled=true;emailNote.textContent="Internal Blue Zone dispatch. No separate Warehouse Word PO or PO email is required.";return;}
    const to=recipients();
    manual.disabled=!previewData||!select.value||sending;
    send.disabled=!previewData||!select.value||sending;
    emailNote.textContent=to?("From: "+(routing.gmailSender||"Not connected")+" · To: "+to+(routing.directMail?"":" · Connect Gmail to send.")):
      (unit||select.value?"Set the PO mail group on the recipient’s Vendors record. No default recipient will be used.":"Choose a supplier to see its recipient group.");
   };
   send.addEventListener("click",async()=>{
    const to=recipients(),vendorId=unit?"":select.value;
    if(!previewData||!vendorId||sending)return;
    if(!to)return exportStatus("No valid PO mail group for this supplier. Update Vendors → PO mail group, then reopen the saved PO.",true);
    if(submittedFor===vendorId)return exportStatus("This saved revision was already submitted. Review Gmail Sent; save a changed revision before reissuing.",true);
    const path="/api/po/orders/"+encodeURIComponent(draft.id)+"/send-mail";
    const input={expectedRevision:draft.revision,source,vendorId,eventNumber:eventNo.value.trim(),
     deliveryDate:value("po-export-date"),deliveryTime:deliveryTime(),deliveryAddress:unit?"":value("po-export-address"),
     deliveryContact:unit?"":value("po-export-contact")};
    if(!unit&&deliveryFields(true))return;
    sending=true;showMail();
    try{
     const review=await call(path,"POST",{...input,action:"review"});
     if(savedDraft!==draft||dirty||version!==workspaceSerial)return;
     const message=review.draft,dialog=el("dialog"),heading=el("h2","Review PO email"),metadata=el("p");
     dialog.setAttribute("aria-label","Review PO email");dialog.className="po-mail-review";
     metadata.textContent="From: "+(message.from||"Gmail not connected")+" · To: "+message.to+" · Reply to: "+message.replyTo;
     const body=el("div",message.body);body.className="po-mail-body";
     const controls=el("div");controls.className="po-live-actions";
     const close=el("button","Close");close.type="button";close.onclick=()=>dialog.close();
     const submit=el("button","Send email");submit.type="button";submit.disabled=!review.directMail;
     const note=el("p",review.directMail?"The order is in the email body. No file will be attached.":"Connect Gmail in Email settings to send.");note.setAttribute("role","status");
     submit.onclick=async()=>{
      submit.disabled=true;note.textContent="Submitting…";
      try{
       await call(path,"POST",{...input,action:"send",reviewKey:review.reviewKey});
       submittedFor=vendorId;note.textContent="Gmail accepted this PO for sending to "+message.to+".";
      }catch(e){note.textContent=e.message;submit.disabled=false;}
     };
     const copy=el("button","Copy email");copy.type="button";copy.onclick=async()=>{try{await navigator.clipboard.writeText("To: "+message.to+"\nSubject: "+message.subject+"\n\n"+message.body);note.textContent="Email copied. Paste into your mail client; this does not record submission.";}catch{note.textContent="Clipboard unavailable; select and copy the preview text.";}};
     controls.append(close,copy,submit);
     dialog.append(heading,metadata,el("h3",message.subject),body,note,controls);
     const closed=new Promise(resolve=>dialog.addEventListener("close",()=>{dialog.remove();resolve();},{once:true}));
     document.body.append(dialog);dialog.showModal();await closed;
    }catch(e){exportStatus(e.message,true);}
    finally{sending=false;showMail();}
   });
   const path="/api/po/orders/"+encodeURIComponent(draft.id)+"/preview?source="+encodeURIComponent(source);
   async function load(){
    try{
     const [data,brand]=await Promise.all([call(path),branding]);
     if(savedDraft!==draft||dirty||version!==workspaceSerial||!preview.isConnected)return;
     if(data.revision!==draft.revision)throw Error("The saved order changed. Reopen its latest revision.");
     previewData=data;
     const paint=()=>renderSupplierPreview(preview,source,data,brand,select.selectedOptions[0]?.value?select.selectedOptions[0].textContent:"",eventNo.value.trim());
     paint();select.onchange=()=>{paint();showMail();};eventNo.oninput=paint;button.disabled=false;showMail();
    }catch(e){
     if(savedDraft!==draft||dirty||version!==workspaceSerial||!preview.isConnected)return;
     const retry=el("button","Retry preview");retry.type="button";retry.className="secondary";
     retry.addEventListener("click",()=>{preview.textContent="Loading saved quantities…";load();});
     preview.replaceChildren(el("p","Preview unavailable: "+e.message),retry);
    }
   }
   if(unit){const route=el("span","Items saved in this Drinks PO feed Warehouse Dispatch → Blue Zone. Print the consolidated Blue Zone sheet there.");route.className="po-hint";toolbar.append(group,route);}else{label.append(select);toolbar.append(group,label,button,send,manual);}
   card.append(toolbar,emailNote,preview);target.append(card);showMail();
   previews.push(load());
  }
  $("po-word-export").hidden=false;
  exportStatus(info.sources.length?(info.supplierSources?.length?"Warehouse-sourced items feed Blue Zone automatically. Download Word only for external suppliers.":"Warehouse-sourced items are routed directly to Blue Zone. No separate Warehouse Word document is needed."):"No supplier or warehouse quantities in this saved purchase order.");
  await Promise.all(previews);
 }
 function renderSupplierPreview(target,source,data,branding,supplier,eventNumber,fallbackTime=deliveryTime()){
   target.replaceChildren();
   const header=el("div");header.className="po-word-preview-heading";
   if(branding.logo){
    const logo=el("img");logo.className="po-word-company-logo";logo.alt="Company logo";logo.src=branding.logo;header.append(logo);
   }
   const title=el("h4",warehouseSource(source)?"RAGA-UNIT → BLUE ZONE DISPATCH":"SUPPLIER PURCHASE ORDER");
   header.append(title);target.append(header);
   const halls=Object.entries(data.halls||{}).filter(([,hall])=>hall);
   if(halls.length)target.append(el("p",halls.map(([session,hall])=>session+": "+hall).join(" · ")));
   const headerDetails=[...(warehouseSource(source)?[]:[data.poNumber]),data.eventName,data.venue,sourceLabel(source)];
   target.append(el("p",[...new Set(headerDetails.filter(Boolean))].join(" · ")));
   const time=data.deliveryTime||fallbackTime;
   if(time)target.append(el("p","Delivery time: "+time));
   if(warehouseSource(source))target.append(el("p","Event No: "+(eventNumber||"Not entered")));
   else {if(eventNumber)target.append(el("p","Event ref "+eventNumber));if(supplier)target.append(el("p","Supplier: "+supplier));}
   const table=el("table"),head=el("thead"),heading=el("tr");
   const locations=data.locations?.length?data.locations:[];
   if(locations.length)table.classList.add("po-word-locations");
   for(const label of ["Item Name",...(locations.length?locations:["Qty"]),"Remarks"]){const th=el("th",label);heading.append(th);}
   head.append(heading);table.append(head);
   const body=el("tbody");let category="";
   for(const item of data.items){
    if(item.category!==category){
     const tr=el("tr");tr.className="po-word-category";
     const td=el("td",item.category.toUpperCase());td.colSpan=heading.cells.length;tr.append(td);body.append(tr);category=item.category;
    }
    const tr=el("tr");
    const quantities=locations.length?item.locationQuantities:[item.quantity];
    tr.append(el("td",item.item),...quantities.map(qty=>el("td",qty?String(qty)+(item.unit?" "+item.unit:""):"")),el("td",""));
    body.append(tr);
   }
   if(!data.items.length){const tr=el("tr"),td=el("td","No items assigned to this supplier.");td.colSpan=heading.cells.length;tr.append(td);body.append(tr);}
   table.append(body);target.append(table);

 }
 async function downloadSupplierWord(source,vendorId,button,eventNumber,archive){
  const draft=archive?.draft||savedDraft,status=archive?.status||exportStatus;
  if(!draft||!archive&&dirty)return status("Save the latest calculation first.",true);
  if(warehouseSource(source))return status("Warehouse items are routed to Blue Zone. Print the internal dispatch sheet from Warehouse Dispatch instead.",true);
  if(!warehouseSource(source)&&!vendorId)return status("Choose the actual supplier for "+source+".",true);
  if(!archive&&deliveryFields(true))return;
  const deliveryDate=archive?.date??value("po-export-date"),time=archive?.time??deliveryTime(),warehouse=warehouseSource(source);
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return status("Choose a valid delivery time before downloading.",true);
  if(!deliveryDate)return status("Choose the delivery date.",true);
  if(!archive&&lastLimit&&deliveryDate+" "+time>lastLimit.date+" "+lastLimit.time)return status("Delivery must be at least 30 minutes before floor staff arrive.",true);
  const deliveryContact=warehouse?"":(archive?.contact??value("po-export-contact")).trim(),
   deliveryAddress=warehouse?"":(archive?.address??value("po-export-address")).trim();
  if(!warehouse&&(deliveryAddress.length<8||deliveryContact.length<2))
   return status("A full delivery address and contact are required for supplier POs.",true);
  button.disabled=true;status("Preparing supplier document from saved PO "+draft.number+"...");
  try{
   const response=await fetch("/api/po/orders/"+encodeURIComponent(draft.id)+"/docx",{
    method:"POST",credentials:"same-origin",cache:"no-store",
    headers:{"Content-Type":"application/json","X-CSRF-Token":getProfile()?.csrf||""},
    body:JSON.stringify({expectedRevision:draft.revision,source,vendorId,eventNumber,deliveryDate,deliveryTime:time,deliveryAddress,deliveryContact})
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
   const filename=matched?.[1]||(draft.number+"_"+source.replace(/[^\w-]/g,"")+"_"+(archive?.draft.venue||value("po-venue")).replace(/[^\w-]/g,"-")+".docx");
   const objectURL=URL.createObjectURL(blob),a=document.createElement("a");
   a.href=objectURL;a.download=filename;document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(objectURL),10000);
   status("Downloaded "+filename+" — check final supplier and delivery details before issuing.");
   if(!archive&&planningContext&&savedDraft===draft&&!dirty&&planningExports?.revision===draft.revision){
    planningExports.done.add(source);
    if([...planningExports.needed].every(name=>planningExports.done.has(name)))setTimeout(()=>{if(savedDraft===draft&&!dirty)returnToPlanning("generated");},180);
   }
  }catch(e){status("Word export: "+e.message,true);}
  finally{button.disabled=false;}
 }
 async function saveDraft({returnAfterSave=false,draftOnly=false}={}){
  const version=workspaceSerial;
  if(planningContext?.needsRefresh||planningContext?.order?.stale&&!planningContext.apply){exportStatus("Apply the latest Planning and package details or reopen the newer saved PO before saving.",true);return;}
  if(!canPreview()||savingVersion===version||exportVersion===version)return;
  if(savedDraft&&!dirty){
   if(returnAfterSave&&planningContext)returnToPlanning("saved");
   else if($("po-word-export").hidden)await showSavedPreviews();
   return;
  }
  if(!canSave())return;
  if(!draftOnly&&canSave()&&dirty){
   const remaining=mealPages().find(name=>!completed(name));
   if(remaining){visit(remaining);message.textContent="Confirm updated quantities";return;}
   if(reviewChecks().length){openReview();return;}
   if(activeCalculation||calculationTimer||!last||last.issues?.length||last.unresolvedGuides?.length){
    message.textContent="Check the latest calculation before export";return;
   }
  }
  const info=plan();
  if((savedServiceLink||planningContext?.event?.approvedDrinksPackages?.alcoholService||planningContext?.event?.approvedDrinksPackages?.mixerActivation)&&(!info.planningEventId||!info.planningInputStamp)){exportStatus("Refresh the linked planning event before saving this service order.",true);return;}
  if(!info.eventDate||info.venue.length<2||!info.floorArrival||!info.deliveryDate||!info.deliveryTime){
   $("po-save-status").textContent="";
   openReview();return;
  }
  const deliveryIssue=confirmPODelivery({date:info.eventDate},info,msg=>window.confirm(msg));
  if(deliveryIssue){
   closeReview();setTab("event",false);
   $("po-delivery-hour").focus();$("po-delivery-suggestion").hidden=false;
   $("po-delivery-suggestion").textContent=deliveryIssue;return;
  }
  let amendment={};
  if(savedDraft&&(savedServiceLink||planningContext?.event?.approvedDrinksPackages?.alcoholService||planningContext?.event?.approvedDrinksPackages?.mixerActivation)){
   const reason=window.prompt("Reason for revising this protected Drinks PO (up to 500 characters).");
   if(!reason?.trim()||reason.length>500)return;
   if(!window.confirm("Save this operational amendment as a new PO revision? Existing supplier orders may receive amendment notifications. The approved commercial configuration will remain unchanged."))return;
   amendment={amendmentReason:reason.trim(),confirmAmendment:true};
  }
  savingVersion=version;applyPOControls();
  const atEdit=editSerial;
  $("po-save-status").textContent="Saving purchase order…";
  try{
   const result=await call(savedDraft?"/api/po/orders/"+savedDraft.id:"/api/po/orders",savedDraft?"PATCH":"POST",{...info,...amendment,...(savedDraft?{expectedRevision:savedDraft.revision}:{})});
   planningUpdates?.postMessage("po-saved");
   if(version!==workspaceSerial)return;
   savedDraft=result.order;savedServiceLink=savedServiceLink||!!planningContext?.event?.approvedDrinksPackages?.alcoholService||!!planningContext?.event?.approvedDrinksPackages?.mixerActivation;hasSavedDeliveryTime=!!info.deliveryTime;applyPOControls();
    if(result.planningSync){
     const sync=result.planningSync;
     if(["linked","created"].includes(sync.status)&&sync.event&&sync.venue){
      planningContext={event:sync.event,venue:sync.venue,stamp:sync.stamp,order:{id:result.order.id,number:result.order.number,status:result.order.status,revision:result.order.revision,stale:false},apply:true,
       syncMessage:sync.status==="created"?"New event created and synced to Planning.":"PO linked and synced to Planning."};
      planningReview=null;planningSyncNotice=null;planningSyncRetry=false;
      }else if(sync.status==="review"){
      planningContext=null;planningReview={order:result.order,candidates:sync.candidates||[],message:sync.message};planningSyncNotice=null;planningSyncRetry=false;
     }else{
      planningContext=null;planningReview=null;planningSyncNotice=sync.message||"PO saved, but it could not sync to Planning.";planningSyncRetry=["unmatched","unavailable","conflict"].includes(sync.status);
     }
     renderPlanningContext();
    }
   if(atEdit!==editSerial){
    $("po-save-status").textContent="Saved draft "+savedDraft.number+". Newer edits are not saved yet.";
    return;
   }
   cancelCalculation();dirty=false;
   if(result.snapshot)renderResult(result.snapshot);
   liveStatus("Saved quantities shown","ready");
   saveNotice($("po-save-status"));
   // Keep the saved PO identity visible after the transient success notification.
   $("po-save-status").textContent="Saved draft "+savedDraft.number+" · revision "+savedDraft.revision;
   if(result.mail?.submitted)$("po-save-status").textContent+=" · "+result.mail.submitted+" supplier update email(s) submitted.";
   if(result.snapshot?.availabilityWarnings?.length)$("po-save-status").textContent+=" · "+result.snapshot.availabilityWarnings.map(w=>w.message).join(" ");
   const warnings=[result.dispatchAlert,result.routingAlert,...(result.mail?.warnings||[]),...(result.mailOutcomes||[]).map(x=>x.status+": "+x.message)].filter(Boolean);
   if(warnings.length){
    $("po-save-status").textContent+=" · "+warnings.join(" ");
    say(warnings.join(" "));
   }
   if(returnAfterSave&&planningContext&&!warnings.length)returnToPlanning("saved");
   else if(!draftOnly)await showSavedPreviews();
  }catch(e){if(version===workspaceSerial){const details=Array.isArray(e.details)?e.details:[];
   const message="Could not save draft: "+(details.length?details.join(" · "):e.message);
   $("po-save-status").textContent=message;say(message);
   if(details.length){const issues=$("po-issues");issues.textContent=details.join(" · ");issues.hidden=false;liveStatus("Resolve calculation warnings","error");}}}
  finally{if(savingVersion===version)savingVersion=null;if(version===workspaceSerial)applyPOControls();}
 }
 async function showSavedPreviews(){
  const version=workspaceSerial;
  if(exportVersion===version||!permitted("word"))return;
  exportVersion=version;
  try{await loadExportOptions();}
  catch(e){
   if(version!==workspaceSerial||dirty||!savedDraft)return;
   $("po-word-export").hidden=false;$("po-export-sources").replaceChildren();
   exportStatus("PO "+savedDraft.number+" saved. Could not load supplier previews: "+e.message,true);
   const retry=el("button","Retry previews");retry.type="button";retry.className="secondary";
   retry.addEventListener("click",showSavedPreviews);$("po-export-sources").append(retry);
  }finally{if(exportVersion===version)exportVersion=null;}
 }
 function enterPreview(origin){
  if(canSave()&&(dirty||mealPages().some(n=>!completed(n)))){
   if(calculationTimer||activeCalculation){message.textContent="Wait for updated quantities";return;}
   const checks=reviewChecks();
   if(checks.length){openReview();return;}
   const remaining=mealPages().find(name=>!completed(name));
   if(remaining){visit(remaining);message.textContent="Confirm this meal";return;}
   if(!last||last.issues?.length||last.unresolvedGuides?.length){message.textContent="Review quantities before export";$("po-issues").scrollIntoView({block:"center"});return;}
  }
  if(!canPreview())return;
  setTab("preview",true,origin);
  saveDraft();
 }
 async function openDraft(item,fromPlanning=false,context=null){
  const lookup=++lookupSerial;
  const [doc,lookupOptions]=await Promise.all([call("/api/po/orders/"+encodeURIComponent(item.id)),call("/api/po/options")]),p=doc.plan;
  if(lookup!==lookupSerial||!fromPlanning&&($("po-history").hidden||archiveItem?.id!==item.id))return false;
  if(fromPlanning&&doc.order.status!=="Draft")throw Error("Restore the deleted linked PO in Stored POs first.");
  if(fromPlanning){planningContext={...context,apply:false};planningReview=null;planningSyncNotice=null;planningSyncRetry=false;}
  else{
    planningContext=null;planningReview=null;planningSyncNotice=null;planningSyncRetry=false;
    if(p.planningEventId){
     try{planningContext={...await call("/api/planning/event/"+encodeURIComponent(p.planningEventId)),apply:false};}
     catch{planningSyncNotice="This saved PO is linked to Planning, but event details are unavailable for this account.";}
    }
    renderPlanningContext();
   }
  if(lookup!==lookupSerial)return false;
  options=lookupOptions;populateOptions();sessionFilter="";setCalcInputs(true);
  $("po-delivery-suggestion").hidden=true;
  reviewedMeals.clear();seenMeals.clear();sharedPage=false;message.textContent="";workspaceStartEdit=editSerial;workspaceSerial++;cancelCalculation();selectedProducts.clear();$("po-bulk-destination").value="";$("po-word-export").hidden=true;
  savedServiceLink=!!p.packagePolicy?.alcoholService||!!p.packagePolicy?.premiumMixerUpgrade||!!p.planningEventId&&!!doc.snapshot?.externalAlcoholRequirements&&!doc.snapshot?.softPackageAlcoholFilter;
  savedDraft=doc.order.status==="Draft"?{id:doc.order.id,number:doc.order.number,revision:doc.order.revision}:null;
  readOnlyOrder=savedDraft?!permitted("orders","edit"):!permitted("orders","add");
  dirty=false;
  priorEventName=p.eventName&&p.eventName!==p.venue?p.eventName:"";$("po-event-no").value=p.eventNumber||"";$("po-guests-per-table").value=p.guestsPerTable||10;$("po-date").value=p.eventDate;$("po-venue").value=p.venue;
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
  $("po-delivery-date").value=p.deliveryDate||"";$("po-export-date").value=p.deliveryDate||p.eventDate||"";hasSavedDeliveryTime=!!p.deliveryTime;setDeliveryTime(p.deliveryTime);
  lastLimit=null;$("po-floor-arrival").value=p.floorArrival||"";refreshDelivery();
  $("po-export-contact").value=contactText();
  $("po-export-address").value=$("po-delivery-address").value;
  for(const [meal,id] of [["Breakfast","po-b"],["Lunch","po-l"],["Dinner","po-d"]])$(id).value=p.guests?.[meal]||0;
  for(const [meal,id] of [["Breakfast","po-bt"],["Lunch","po-lt"],["Dinner","po-dt"]])$(id).value=p.tables?.[meal]??"";
  $("po-soft").value=p.softPackage==="None"||!p.softPackage?"Regular":p.softPackage;$("po-mixers").value=p.mixerPackage||"Regular";
  for(const meal of MEALS){
   const mode=p.mealPackages?.[meal]||(p.softPackage==="None"?"None":"Full");
   $("po-soft-"+meal).value=mode==="Full"?"yes":"no";
   $("po-table-only-"+meal).value=mode==="TableOnly"?"yes":"no";
  }
  $("po-alcohol-enabled").value=p.alcoholPackage?"yes":"no";$("po-alcohol-guests").value=p.alcoholGuests??"";
  $("po-small-water").checked=p.review?.water==="yes"||!!p.smallWater;
  $("po-no-small-water").checked=p.review?.water==="no";
  reviewedJuices=p.review?.juices||{};reviewedTables=p.review?.tables||{};drinksNone=p.review?.drinksNone===true;
  endDrinkEdit();
  for(const meal of MEALS){
   const select=$("po-juice-"+meal);
   const requested=String(p.juiceIds?.[meal]||options?.defaults?.juiceIds?.[meal]||"");
   if([...select.options].some(opt=>opt.value===requested))select.value=requested;
  }
  for(const session of hallFields)$("po-hall-"+session).value=p.halls?.[session]||"";
  standalonePackageSelection=p.standalonePackageSelection||null;updateHallControls();
  customPORecipes=p.customPORecipes||[];
  if(options?.recipes){const recipes=planningContext?.event?.approvedDrinksPackages?.customRecipes||customPORecipes;options.recipes=[...options.recipes.filter(r=>!r.eventRecipeId),...recipes.map(r=>({name:r.name,category:r.type,eventRecipeId:r.id}))];}
  previousPackagePlan=p.packagePolicy||null;
  previousPackagePrefill=previousPackagePlan?packagePOPrefill(previousPackagePlan,MEALS.map(name=>({name,pax:p.guests?.[name]})),options):null;
  drinks=p.drinks||[];alcohol=p.alcohol||[];manualItems=p.manualItems||[];expandedCategories.clear();collapsedCategories.clear();removedLines.clear();showAlcohol();showSoftPackage();renderManualItems();
  mealColumnOverrides=p.mealColumnOverrides||{};mealOverrides=p.mealOverrides||{};componentOverrides=p.componentOverrides||{};
  quantityOverrides={...p.quantityOverrides};sourceOverrides=p.sourceOverrides||{};sourceAllocation=p.sourceAllocation||{};supplierOffers=p.supplierOffers||{};
  // Keep historical saved quantities until edited. Carry legacy bottle/can
  // overrides into the new case basis when the draft is saved again.
  for(const row of doc.snapshot.order||[]){
   if(warehouseSource(row.source)&&row.packFactor===1&&row.caseSize>1&&quantityOverrides[row.id]>0&&
    ["Water","Juices","Soft Drinks","Mixers","Beer"].includes(liveCategory(catalogItem(row.id)?.category||row.category)))
    quantityOverrides[row.id]=integer(quantityOverrides[row.id]/row.caseSize);
  }
  renderSelection();showTool("po-workspace");closeReview(false);setTab("calc",false);
  $("po-save-status").textContent="Opened "+item.number+" · revision "+item.revision+(item.status!=="Draft"?" (new save will create a new draft)":"");
  renderResult(doc.snapshot);
  for(const name of mealPages())if(!Array.isArray(p.review?.reviewedMeals)||p.review.reviewedMeals.includes(name))reviewedMeals.set(name,mealStamp(name));
  updateReview();applyPOControls();
  liveStatus("Saved quantities shown","ready");
  if(!fromPlanning&&canSave()&&planningContext?.order?.stale&&(hasPlanningPackage(planningContext)||planningContext.order.status==="Draft"))refreshPlanningDraft();
  return true;
 }
 const archivePath=item=>"/api/po/orders/"+encodeURIComponent(item.id);
 const archiveDate=(date,options)=>date.toLocaleDateString("en-GB",{timeZone:"UTC",...options});
 const archiveButton=(label,handler,css="secondary")=>{
  const b=el("button",label);b.type="button";b.className=css;b.addEventListener("click",handler);return b;
 };
 function clearArchivePreview(){
  archiveItem=null;archivePreviewSerial++;lookupSerial++;
  const hint=el("p","Select a purchase order from the folder tree.");hint.className="po-hint";
  $("po-history-preview").replaceChildren(el("h3","PO Preview"),hint);
 }
 async function archiveChange(item,action,button){
  const purge=action==="purge",cancel=action==="cancel",path=archivePath(item);
  if(purge&&!window.confirm("Permanently delete "+item.number+" and its revision history? This cannot be undone."))return;
  const linked=cancel&&item.eventLink;
  if(cancel&&!window.confirm(linked?"Move only "+item.number+" to Event Planning → Recycle Bin for 30 days? The booking and other orders will stay.":"Move "+item.number+" to Deleted POs? You can restore it later."))return;
  button.disabled=true;const lookup=lookupSerial;
  try{
   if(linked){
    const url="/api/planning/event-removal/"+encodeURIComponent(linked),p=await call(url);
    if(p.blockers.length||p.orderId!==item.id||p.orderRevision!==item.revision||!p.individual?.some(x=>x.key==="po"))throw Error("This order is protected or changed. Review the event in Planning.");
    await call(url,"POST",{scope:"po",selected:["po"],keepEvent:true,confirm:true,revision:p.revision,token:p.token});
   }else await call(path+"/"+action,"POST",{expectedRevision:item.revision});
   if(lookup===lookupSerial&&!$("po-history").hidden){
    if(archiveItem?.id===item.id)clearArchivePreview();
    await loadHistory(true);
   }
   say(linked?"PO moved to Event Planning → Recycle Bin.":purge?"PO permanently deleted.":cancel?"PO moved to Deleted POs.":"PO restored to Stored POs.",true);
  }catch(e){say(e.message);}
  finally{button.disabled=false;}
 }
 async function selectArchiveOrder(item){
  lookupSerial++;archiveItem=item;
  const serial=++archivePreviewSerial,path=archivePath(item),host=$("po-history-preview");
  const current=()=>serial===archivePreviewSerial&&!$("po-history").hidden;
  for(const button of $("po-history-body").querySelectorAll(".po-archive-leaf"))
   button.setAttribute("aria-pressed",String(button.dataset.orderId===item.id));
  const heading=el("h3",item.number);heading.tabIndex=-1;
  const notice=el("p","Loading saved purchase order…");notice.setAttribute("role","status");
  host.replaceChildren(heading,notice);heading.focus({preventScroll:true});
  if(matchMedia("(max-width:760px)").matches)host.scrollIntoView({block:"start"});
  try{
   const doc=await call(path);if(!current())return;
   const {order:draft,plan,snapshot}=doc,active=draft.status==="Draft";
   heading.textContent=draft.number;
   const date=archiveDate(new Date(draft.eventDate+"T12:00:00Z"),{weekday:"short",day:"numeric",month:"long",year:"numeric"});
   const meta=el("p",[draft.venue,date,"Revision "+draft.revision,active?"Saved draft":"Deleted"].join(" · "));meta.className="po-hint";
   const fields=el("div");fields.className="po-export-header-fields";
   const cards=el("div");cards.className="po-export-suppliers";
   const footer=el("div");footer.className="po-history-footer";
   const edit=active&&permitted("orders","edit")?archiveButton("Edit PO",async()=>{
    edit.disabled=true;try{await openDraft(draft);}catch(e){status("Could not open PO: "+e.message,true);}
    finally{edit.disabled=false;}
   }):null;
   const status=(message,error=false)=>{if(current()){notice.classList.toggle("error",error);if(error)errorPopup(message,notice);else notice.textContent=message;}};
   if(edit)footer.append(edit);
   host.replaceChildren(heading,meta,fields,cards,footer,notice);
   const exportable=active&&permitted("word");
   let info=null,brand={};
   if(exportable){
    try{[info,brand]=await Promise.all([call(path+"/export-options"),call("/api/po/company-logo").catch(()=>({}))]);}
    catch(e){status("Word options unavailable: "+e.message,true);}
    if(!current())return;
    for(const [source,label] of Object.entries(info?.sourceLabels||{}))routeMap.set(source,label);
   }
   const field=(label,type,value,maxLength=350)=>{
    const wrapper=el("label",label),input=el("input");input.type=type;input.value=value||"";
    input.maxLength=maxLength;input.readOnly=!!getProfile()?.finance;if(type==="time")input.step=1800;wrapper.append(input);fields.append(wrapper);return input;
   };
   const deliveryDate=info&&field("Delivery date","date",info.deliveryDate||plan.deliveryDate||info.eventDate);
   const savedTime=info?.deliveryTime||plan.deliveryTime||"";
   let time=null;if(info&&!savedTime){const wrapper=el("label","Delivery time");time=el("select");for(const [v,label] of halfHourChoices())time.append(new Option(label,v));time.disabled=!!getProfile()?.finance;wrapper.append(time);fields.append(wrapper);}
   const hasSupplier=info?.sources.some(x=>!warehouseSource(x));
   const address=hasSupplier?field("Delivery address","text",info.deliveryAddress):null;
   const contact=hasSupplier?field("Delivery contact","text",info.deliveryContact,130):null;
   const groups=new Map();
   for(const row of snapshot.order||[]){
    if(!groups.has(row.source))groups.set(row.source,[]);
    groups.get(row.source).push({category:row.category||"Others",item:row.ingredient,quantity:row.quantity,unit:row.unit});
   }
   if(snapshot.routingUpdates?.length)status("Routing changed after save. Notify Operations to reprint and update suppliers. "+snapshot.routingUpdates.map(x=>x.name+" "+x.from.join(", ")+" → "+x.to.join(", ")).join(" · "));
   const sources=info?.sources||[...groups.keys()];
   await Promise.all(sources.map(async source=>{
    const unit=warehouseSource(source),card=el("article"),view=el("div"),title=sourceLabel(source);
    card.className="po-export-supplier";card.dataset.poArchiveSource=source;view.className="po-word-preview";
    card.append(el("h4",unit?"Raga-Unit → Blue Zone Dispatch":title+" PO"));
   if(unit)card.append(el("p","Warehouse items remain visible here and are included in the event-wise Blue Zone dispatch. No Warehouse Word PO is generated."));
    const select=el("select"),eventNo=el("input");
    eventNo.value=plan.eventNumber||info?.eventNumber||"";eventNo.maxLength=60;
    let download=null;
    if(info&&!unit){
     const label=el("label","Supplier");select.append(new Option("Select a supplier",""));
     for(const vendor of info.vendors)select.append(new Option(vendor.name,vendor.id));
     select.value=info.defaultVendorIds?.[source]||"";select.disabled=source.startsWith("vendor:");
     label.append(unit?eventNo:select);card.append(label);
     if(!getProfile()?.finance)download=archiveButton("Download "+title+" Word",()=>downloadSupplierWord(source,select.value,download,eventNo.value.trim(),{
      draft,status,date:deliveryDate.value,time:savedTime||time?.value||"",address:address?.value||"",contact:contact?.value||""
     }));if(download){download.disabled=true;footer.insertBefore(download,edit);}else select.disabled=eventNo.readOnly=true;
    }
    card.append(view);cards.append(card);
    const items=(groups.get(source)||[]).sort((a,b)=>(CATEGORY_SEQUENCE.indexOf(a.category)-CATEGORY_SEQUENCE.indexOf(b.category))||a.item.localeCompare(b.item));
    let data={items,venue:draft.venue,eventName:draft.eventName,poNumber:draft.number,deliveryTime:savedTime};
    const paint=()=>renderSupplierPreview(view,source,data,brand,select.value?select.selectedOptions[0]?.textContent:"",eventNo.value.trim(),savedTime||time?.value||"");
    paint();
    if(info){
     try{
      const preview=await call(path+"/preview?source="+encodeURIComponent(source));
      if(!current())return;
      if(preview.revision!==draft.revision)throw Error("The PO changed. Select it again to refresh.");
      data=preview;paint();select.onchange=paint;eventNo.oninput=paint;if(time)time.addEventListener("input",paint);if(download)download.disabled=false;
     }catch(e){if(current())view.append(el("p","Word preview unavailable: "+e.message));}
    }
   }));
   if(current()&&notice.textContent==="Loading saved purchase order…")status(sources.length?"":"No saved line items.");
  }catch(e){if(current())notice.textContent="Could not load PO: "+e.message;}
 }
 function renderHistory(){
  const body=$("po-history-body"),open=new Set([...body.querySelectorAll("details[open]")].map(x=>x.dataset.folder));
  body.replaceChildren();
  const folders=new Map();
  for(const item of historyOrders){
   const date=new Date(item.eventDate+"T12:00:00Z"),monday=new Date(date);
   monday.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
   const year=item.eventDate.slice(0,4),monthKey=item.eventDate.slice(0,7),valid=Number.isFinite(date.valueOf());
   const month=valid?archiveDate(date,{month:"long"}):"Undated";
   const weekKey=valid?monday.toISOString().slice(0,10):"undated";
   const week=valid?"Week of "+archiveDate(monday,{day:"numeric",month:"short"}):"Unknown week";
   const day=valid?archiveDate(date,{day:"numeric",month:"short",weekday:"short"}):"Unknown date";
   let parent=body,key="";
   for(const [part,label] of [[year,year],[monthKey,month],[weekKey,week],[item.eventDate,day],[cleanName(item.venue),item.venue]]){
    key+=JSON.stringify(part);
    if(!folders.has(key)){
     const folder=el("details"),branch=el("div");branch.className="po-archive-branch";folder.dataset.folder=key;folder.open=open.has(key);
     folder.append(el("summary",label),branch);parent.append(folder);folders.set(key,branch);
    }
    parent=folders.get(key);
   }
   const row=el("div");row.className="po-archive-row";
   const button=archiveButton(item.number,()=>selectArchiveOrder(item),"secondary po-archive-leaf");
   button.dataset.orderId=item.id;button.setAttribute("aria-pressed",String(archiveItem?.id===item.id));
   if(item.eventName!==item.venue)button.title=item.eventName;
   row.append(button);
   if(item.eventHistory)row.append(el("small","Archived · see Planning Recycle Bin"));
   else if(permitted("orders","delete")){
    const label=showDeleted?"Restore":"Delete";
    const archive=archiveButton(label,()=>archiveChange(item,showDeleted?"restore":"cancel",archive));
    archive.setAttribute("aria-label",label+" "+item.number);row.append(archive);
    if(showDeleted&&getProfile()?.role==="Admin"){
     const remove=archiveButton("Delete permanently",()=>archiveChange(item,"purge",remove),"secondary po-delete");
     remove.setAttribute("aria-label","Delete permanently "+item.number);row.append(remove);
    }
   }
   parent.append(row);
  }
  if(!historyOrders.length)body.append(el("p",value("po-history-venue")?"No purchase orders for this venue.":showDeleted?"No deleted purchase orders.":"No saved purchase orders."));
  $("po-history-more").hidden=historyOffset===null;
 }
 async function loadHistory(reset){
  const button=$("po-history-more"),serial=++archiveListSerial;
  button.disabled=true;
  const query=new URLSearchParams({offset:String(reset?0:historyOffset)});
  const picker=$("po-history-venue"),venue=picker.value;
  if(showDeleted)query.set("deleted","1");if(venue)query.set("venue",venue);if(reset)query.set("facets","1");
  try{
   const result=await call("/api/po/orders?"+query);
   if(serial!==archiveListSerial)return false;
   if(reset&&result.venues){
    picker.replaceChildren(new Option("All venues",""),...result.venues.map(v=>new Option(v,v)));
    picker.value=result.venues.includes(venue)?venue:"";
    if(venue&&!picker.value)return loadHistory(true);
   }
   historyOrders=reset?result.orders:[...historyOrders,...result.orders];historyOffset=result.nextOffset??null;renderHistory();
   return true;
  }
  finally{if(serial===archiveListSerial)button.disabled=false;}
 }
 function renderPlanningContext(){
  $("po-standalone-packages").hidden=!!planningContext;
  let panel=$("po-planning-context");
  if(!panel){panel=el("div");panel.id="po-planning-context";panel.className="po-hint";$("po-form").prepend(panel);}
  panel.hidden=!planningContext&&!planningReview&&!planningSyncNotice;panel.replaceChildren();
  if(planningReview){
   panel.append(el("p",planningReview.message||"The saved PO matches more than one Planning event. Select the correct event to link it."));
   const select=el("select");const first=el("option","Choose a Planning event");first.value="";select.append(first);
   for(const candidate of planningReview.candidates||[]){
    const detail=(candidate.sessions||[]).map(s=>s.name+" "+s.pax).join(", ")||"Session not recorded";
    const label="Event "+(candidate.eventNo||"—")+" · "+candidate.date+" · "+candidate.venue+" · "+detail+(candidate.existingPO?" · Existing PO "+candidate.existingPO.number:"");
    const option=el("option",label);option.value=candidate.eventId;option.disabled=!!candidate.existingPO;select.append(option);
   }
   const button=el("button","Link to selected event");button.type="button";button.className="secondary";button.disabled=true;
   select.addEventListener("change",()=>button.disabled=!select.value);
   button.addEventListener("click",async()=>{
    if(!select.value||!savedDraft)return;
    button.disabled=true;button.textContent="Linking…";
    try{
     const result=await call("/api/po/orders/"+encodeURIComponent(savedDraft.id)+"/planning-link","POST",{eventId:select.value,expectedRevision:savedDraft.revision});
     savedDraft=result.order;const sync=result.planningSync;
     planningContext={event:sync.event,venue:sync.venue,stamp:sync.stamp,order:{id:result.order.id,number:result.order.number,status:result.order.status,revision:result.order.revision,stale:false},apply:true,syncMessage:"PO linked to the selected Planning event."};
     planningReview=null;planningSyncNotice=null;renderPlanningContext();
     $("po-save-status").textContent="Linked to Planning · "+result.order.number+" · revision "+result.order.revision;
    }catch(e){button.disabled=false;button.textContent="Link to selected event";say("Could not link PO: "+e.message);}
   });
   panel.append(select,button);mountEventSelector(select,(planningReview.candidates||[]).map(e=>({...e,id:e.eventId,no:e.eventNo})));
   return;
  }
  if(planningSyncNotice){
   panel.append(el("p",planningSyncNotice));
   if(planningSyncRetry&&savedDraft){
    const button=el("button","Retry Planning sync");button.type="button";button.className="secondary";
    button.addEventListener("click",async()=>{
     button.disabled=true;button.textContent="Syncing…";
     try{
      const result=await call("/api/po/orders/"+encodeURIComponent(savedDraft.id)+"/planning-sync","POST",{expectedRevision:savedDraft.revision});
      savedDraft=result.order;const sync=result.planningSync;
      if(["linked","created"].includes(sync.status)&&sync.event&&sync.venue){
       planningContext={event:sync.event,venue:sync.venue,stamp:sync.stamp,order:{id:result.order.id,number:result.order.number,status:result.order.status,revision:result.order.revision,stale:false},apply:true,
        syncMessage:sync.status==="created"?"New event created and synced to Planning.":"PO linked and synced to Planning."};
       planningSyncNotice=null;planningSyncRetry=false;planningReview=null;
      }else if(sync.status==="review"){
       planningContext=null;planningReview={order:result.order,candidates:sync.candidates||[],message:sync.message};planningSyncNotice=null;planningSyncRetry=false;
      }else{
       planningContext=null;planningReview=null;planningSyncNotice=sync.message||"Planning sync could not be completed.";planningSyncRetry=["unmatched","unavailable","conflict"].includes(sync.status);
      }
      renderPlanningContext();$("po-save-status").textContent="Planning sync checked · "+result.order.number;
     }catch(e){button.disabled=false;button.textContent="Retry Planning sync";say("Could not sync to Planning: "+e.message);}
    });
    panel.append(button);
   }
   return;
  }
  if(!planningContext)return;
  const {event}=planningContext;
  const actions=el("div");actions.className="po-planning-actions";
  if(onOpenPackages){const button=el("button","Drinks Packages");button.type="button";button.className="secondary";button.onclick=()=>{if(dirty&&!window.confirm("Open package selection? Save current PO edits first to retain them."))return;onOpenPackages(event);};actions.append(button);}
  if(planningContext.mealSummary?.length){
   const detail=el("details");detail.append(el("summary","Event Sheet · food & drinks"));
   for(const line of planningContext.mealSummary)detail.append(el("p",line));
   panel.append(detail);
  }
  if(!event.approvedDrinksPackages){const note=el("span",planningContext.contractPackage?"Contract drinks loaded · review before issue":"Package approval pending");note.className="po-planning-warning";note.title="Legacy service modes remain available. Confirm the named package before issue.";actions.append(note);}
  if(actions.childElementCount)panel.append(actions);
  if(planningContext.needsRefresh||planningContext.order?.stale&&!planningContext.apply){
   const button=el("button","Apply latest planning details");button.type="button";button.className="secondary";
   button.disabled=!canSave()||!!planningContext.remoteOrderChanged;button.addEventListener("click",()=>refreshPlanningDraft());
   const note=el("span",planningContext.remoteOrderChanged?"The linked PO has a newer saved revision. Reopen the order.":"Planning/package changed · review latest details");note.className="po-planning-warning";panel.append(note,button);
  }
  for(const extra of planningContext.financeExtraDemand||[]){
   const key="fx-"+extra.extraId,added=manualItems.some(x=>x.key===key);
   const row=el("div");row.className="selection";
   row.append(el("span",extra.status+" · "+extra.name+" × "+extra.quantity+(added?" · Already in draft":"")));
   const add=el("button","Review and add");add.type="button";add.disabled=added||!canSave();add.className="secondary";
   add.onclick=()=>{
    if(manualItems.some(x=>x.key===key)||manualItems.length>=100)return;
    if(extra.status!=="Confirmed"&&!window.confirm("This extra is provisional. Add to the draft for review only?"))return;
    if(extra.custom){
     const category=extra.category;
     if(!CATEGORY_SEQUENCE.includes(category))return say("Review the custom item category.");
     const unit=window.prompt("Purchase unit (e.g. Each, Case, Set)","");if(!unit?.trim()||unit.trim().length>24)return;
     const source=window.prompt("Supplier, Majestics or Unit","Supplier");if(!["Supplier","Majestics","Unit"].includes(source))return say("Choose a valid purchase source.");
     manualItems.push({key,name:extra.name,category,source,unit:unit.trim(),quantity:extra.quantity,unitPrice:null,remarks:"Finance extra · "+extra.extraId});
    }else{
     const catalogId=extra.key.split(":")[1];if(!availableCatalog().some(x=>String(x.id)===catalogId))return say("Product unavailable in this order catalogue.");
     manualItems.push({key,catalogId,quantity:extra.quantity,remarks:"Finance extra · "+extra.extraId});
    }
    markUnsaved();renderManualItems();renderPlanningContext();scheduleCalculation();
   };
   row.append(add);panel.append(row);
  }
  const warnings=(planningContext.packageWarnings||[]).filter(w=>!w.startsWith("Review soft drinks, water and mixers against selected products;"));
  if(warnings.length){
   const details=el("details");details.className="po-planning-review";
   const summary=el("summary",warnings.length+" package "+(warnings.length===1?"item":"items")+" to review");
   const list=el("ul");for(const warning of warnings)list.append(el("li",warning));
   details.append(summary,list);panel.append(details);
  }
  if(planningContext.order?.stale&&planningContext.apply){const note=el("span","Planning updated · save to apply");note.className="po-planning-warning";panel.append(note);}
  panel.hidden=!panel.childElementCount;
 }
 function refreshPlanningDraft(){
  if(!planningContext||!canSave()||planningContext.remoteOrderChanged)return;
  planningContext.needsRefresh=false;planningContext.apply=true;
  applyPlanningInputs(planningContext);
  renderSelection();markUnsaved();renderPlanningContext();
  setTab("event",false);
  $("po-save-status").textContent="Review updated planning details before saving this PO.";
  scheduleCalculation();
 }
 function standaloneSessions(){return [...MEALS.map(name=>({name,pax:number(reviewMealIds[name][0])})).filter(x=>x.pax>0),...(number("po-alcohol-guests")>0?[{name:"Reception",pax:number("po-alcohol-guests")}]:[])];}
 async function loadStandalonePackages(){
  if(planningContext)return;const version=workspaceSerial,model=await call("/api/drinks-packages");if(version!==workspaceSerial||planningContext)return;
  const sessions=standaloneSessions();if(!sessions.length)throw Error("Enter session guest counts first.");
  standaloneModel=model;standaloneCollect=renderPackagePicker($("po-standalone-picker"),{packages:model.packages,categoryNavigation:true,sessions:sessions.map(x=>x.name),requests:[]},standalonePackageSelection?.selection||{});$("po-standalone-apply").hidden=false;
 }
 function applyStandalonePackages(){
  if(!canSave()||!standaloneCollect||!standaloneModel||planningContext)return;
  const selection=standaloneCollect(),sessions=standaloneSessions();
  if(selection.special.length)throw Error("Add special requests as reviewed manual PO items, not package choices.");
  standalonePackageSelection={selection,masterRevision:standaloneModel.revision,sessions};
  for(const meal of MEALS){const choice=selection.soft.find(x=>x.session===meal),mode=selection.alcohol&&(meal==="Dinner")?"Full":!choice||choice.packageId==="no-drinks"?"None":choice.packageId==="table-only"?"TableOnly":"Full";$("po-soft-"+meal).value=mode==="Full"?"yes":"no";$("po-table-only-"+meal).value=mode==="TableOnly"?"yes":"no";}
  $("po-alcohol-enabled").value=selection.alcohol?"yes":"no";showSoftPackage();showAlcohol();updateHallControls();renderSelection();markUnsaved();scheduleCalculation();$("po-standalone-package-status").textContent="Selection applied. Review mapped product quantities and recipes in calculation.";
 }
 function applyPlanningInputs({event:e,venue:v,contractPackage}){
  const contract=!e.approvedDrinksPackages&&contractPackage;
  if(contract)e={...e,approvedDrinksPackages:contract};
  const savedAddress=planningContext?.order&&cleanName(value("po-venue"))===cleanName(v.name)?value("po-delivery-address"):"";
  priorEventName=e.title||"";$("po-event-no").value=e.no;$("po-date").value=e.date;$("po-venue").value=v.name;
  useVenue();
  $("po-delivery-address").value=savedAddress||v.address||matchName(options?.venues,v.name)?.address||"";
  refreshDelivery();
  $("po-export-address").value=value("po-delivery-address");
  const assignedContact=(options?.contacts||[]).find(x=>String(x.id)===(e.dayContactId||e.plannerId||""));
  contactId=e.dayContactId||(!e.dayName?assignedContact?.id:"")||"";autoContact=null;
  $("po-contact-name").value=e.dayName||assignedContact?.name||"";
  $("po-contact-phone").value=e.dayPhone||(!e.dayName||e.dayContactId?assignedContact?.phone:"")||"";
  $("po-contact-status").textContent=value("po-contact-name")?"Contact prefilled from Planning.":"Select a Co-Ordinator/contact or enter the details manually.";
  $("po-export-contact").value=contactText();
  const packageRows=eventPackageRows(e);
  const keepDraftChoices=planningContext.order?.status==="Draft"&&!e.approvedDrinksPackages&&!previousPackagePlan;
  for(const meal of ["Default","Breakfast","Lunch","Reception","Dinner"]){
   const session=e.sessions.find(x=>x.name.toLowerCase()===meal.toLowerCase()),input=$("po-hall-"+meal);
   // The planning record may include separate halls and guest counts per meal.
   if(input)input.value=meal==="Default"?e.hall||"":session?.hall||"";
   if(meal==="Default"||meal==="Reception")continue;
   const id={Breakfast:"po-b",Lunch:"po-l",Dinner:"po-d"}[meal];
   $(id).value=session?.pax||0;
   if(keepDraftChoices&&session)continue;
   const mode=packageRows.find(x=>x.session===meal)?.mode||"None";
   if(mode!==packageMode(meal))delete reviewedJuices[meal];
   $("po-soft-"+meal).value=mode==="Full"?"yes":"no";
   $("po-table-only-"+meal).value=mode==="TableOnly"?"yes":"no";
  }
  const alcPax=packageRows.filter(x=>x.alcohol).map(x=>x.pax);
  if(!keepDraftChoices)$("po-alcohol-enabled").value=alcPax.length?"yes":"no";
  if(!keepDraftChoices)$("po-alcohol-guests").value=alcPax.length?Math.max(...alcPax):"";
  // Event-only approved recipe choices are available to OPS without any
  // planner-entered serving count or automatic guest-count multiplication.
  if(options?.recipes){options.recipes=options.recipes.filter(r=>!r.eventRecipeId);for(const r of e.approvedDrinksPackages?.customRecipes||[])if(!options.recipes.some(x=>x.name===r.name))options.recipes.push({name:r.name,category:r.type,eventRecipeId:r.id});}
  if(e.approvedDrinksPackages||previousPackagePlan){
   standalonePackageSelection=contract?{selection:contract.selection,masterRevision:contract.masterRevision,sessions:e.sessions}:null;
   const prefill=packagePOPrefill(e.approvedDrinksPackages,e.sessions,options);
   // The approved package is the authoritative serving choice. Preserve manual
   // quantity overrides and unrelated items; do not silently delete old selections.
   const reconciled=reconcilePackagePOSelection({alcohol,drinks,previous:previousPackagePlan,next:e.approvedDrinksPackages,previousPrefill:previousPackagePrefill,prefill,hasOverride:edited});
   alcohol=reconciled.alcohol;drinks=reconciled.drinks;
   for(const [meal,id] of Object.entries(prefill.juiceIds)){$("po-juice-"+meal).value=id;if(value("po-juice-"+meal)===id)reviewedJuices[meal]=id;}
   planningContext.packageWarnings=[...prefill.warnings,...reconciled.warnings];
   previousPackagePlan=e.approvedDrinksPackages;previousPackagePrefill=prefill;
  }
  updateHallControls();showSoftPackage();showAlcohol();updateReview();
 }
 async function openNew(context=null){
  if(!permitted("orders","add"))return;
  resetWorkspace();
  const lookup=++lookupSerial;
  try{
   const data=await call("/api/po/options");
   if(lookup!==lookupSerial)return;
   options=data;populateOptions();
   if(context){planningContext={...context,apply:true};applyPlanningInputs(planningContext);renderPlanningContext();}else refreshDelivery();
   renderSelection();renderManualItems();showAlcohol();showSoftPackage();showTool("po-workspace");applyPOControls();updateReview();
   if(!savedDraft||dirty||!last)scheduleCalculation();
  }catch(e){say("Cannot open PO workspace: "+e.message);}
 }
 async function openPlanning(context,{applyLatest=false}={}){
  if(!permitted("orders"))return;
  if(context.order?.status==="Cancelled")throw Error("Restore the deleted linked PO in Stored POs first.");
  if(context.order){
   if(!await openDraft(context.order,true,context))return;
   if(canSave()&&(applyLatest||context.event?.approvedDrinksPackages||context.order.status==="Draft")&&context.order.stale)refreshPlanningDraft();
   else{renderPlanningContext();renderSelection();showAlcohol();updateReview();}
  }else await openNew(context);
 }
 $("open-po").addEventListener("click",()=>onOpenQueue?onOpenQueue():openNew());
 $("po-start-new").addEventListener("click",()=>{
  if(dirty&&options&&!window.confirm("Start a new Drinks PO? Save the current draft before continuing to avoid losing unsaved changes."))return;
  openNew();
 });
  $("close-po").addEventListener("click",()=>{if(planningContext)returnToPlanning("closed");else{showTool(null);$("open-po").focus();}});
 for(const name of steps){
  const tab=$("po-tab-"+name);
  tab.addEventListener("click",()=>name==="preview"?enterPreview(tab):setTab(name,true,tab));
  tab.addEventListener("keydown",event=>{
   if(!["ArrowRight","ArrowLeft","Home","End"].includes(event.key))return;
   event.preventDefault();
   const available=steps.filter(step=>!$("po-tab-"+step).hidden),i=available.indexOf(name);
   const next=event.key==="Home"?available[0]:event.key==="End"?available.at(-1):available[(i+(event.key==="ArrowRight"?1:available.length-1))%available.length];
   setTab(next,true,tab);
   if(next==="preview"&&savedDraft&&!dirty&&$("po-word-export").hidden)showSavedPreviews();
  });
 }
 $("po-standalone-load").addEventListener("click",()=>loadStandalonePackages().catch(e=>$("po-standalone-package-status").textContent=e.message));
 $("po-standalone-apply").addEventListener("click",()=>{try{applyStandalonePackages();}catch(e){$("po-standalone-package-status").textContent=e.message;}});
 $("po-show-calc-inputs").addEventListener("click",()=>setCalcInputs($("po-calc-input-panel").hidden));
 $("po-session-filters").addEventListener("click",event=>{const b=event.target.closest("[data-po-session-filter]");if(!b)return;sessionFilter=b.dataset.poSessionFilter;selectedProducts.clear();renderTable();});
 $("po-go-calc").textContent="Event-wide ›";$("po-go-calc").addEventListener("click",()=>visit("shared"));
 $("po-back-event").textContent="‹ Previous";$("po-back-event").addEventListener("click",()=>advance(-1));
 $("po-back-calc").addEventListener("click",event=>setTab("calc",false,event.currentTarget));
 $("po-edit-delivery-time").addEventListener("click",()=>{setTab("event",false);$(timeFields[0]).scrollIntoView({block:"center"});$(timeFields[0]).focus({preventScroll:true});});
 $("po-edit-event").addEventListener("click",event=>{
  visit("event");
 });

 $("po-confirm-tables").addEventListener("click",()=>{
  for(const meal of MEALS)if(number(reviewMealIds[meal][0])>0&&value(reviewMealIds[meal][1])==="")reviewedTables[meal]=tableStamp(meal);
  markUnsaved();
 });
 $("po-confirm-juices").addEventListener("click",()=>{
  for(const meal of MEALS)if((!sessionFilter||meal===sessionFilter)&&juiceApplies(meal)&&number(reviewMealIds[meal][0])>0&&value("po-juice-"+meal))reviewedJuices[meal]=value("po-juice-"+meal);
  markUnsaved();
 });
 $("po-drinks-none").addEventListener("click",()=>{
  if(drinks.length){say("Remove the selected drinks before choosing None needed.");return;}
  drinksNone=!drinksNone;
  if(drinksNone){endDrinkEdit();pickers.get("po-drink-filter")?.close();}
  renderSelection();markUnsaved();
 });
 $("po-toggle-export").addEventListener("click",event=>enterPreview(event.currentTarget));
 $("po-bulk-destination").addEventListener("change",()=>syncBulk());
 $("po-item-calculation-close").addEventListener("click",()=>$("po-item-calculation-details").hidePopover());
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
 $("po-cancel-drink-edit").addEventListener("click",()=>{endDrinkEdit();updateReview();$("po-drink-filter").focus();});
 $("po-add-drink").addEventListener("click",()=>{
  const name=matchName(allowedRecipes(),value("po-drink-filter"))?.name,split=!!activeServiceSessions()||separateDrinkHalls();
  const fields=drinksFields(),inputs=fields.map(([session,id])=>[session,number(id)]);
  if(!name||fields.some(([,id])=>value(id)===""||!$(id).validity.valid)||!inputs.some(([,qty])=>qty>0)){
   updateReview();return say("Choose a listed drink and enter whole-number servings. Enter 0 for a session where it isn't served.");
  }
  if(editingDrink&&name!==editingDrink)return say("To add a different drink, cancel the current servings edit first.");
  const prior=editingDrink?null:drinkGroups().get(name);
  const lines=inputs.map(([session,servings])=>({name,servings:servings+(prior?.[session||"total"]||0),...(split?{session}:{})}));
  if(lines.some(row=>row.servings>100000))return say("Limit each drink to 100,000 servings per session.");
  drinks=[...drinks.filter(x=>x.name!==name),...lines.filter(row=>row.servings>0)];
  for(const patch of Object.values(componentOverrides))delete patch.RecDrinks;
  drinksNone=false;endDrinkEdit();
  pickers.get("po-drink-filter")?.close();renderSelection();markUnsaved();scheduleCalculation();
 });
 $("po-recalculate").addEventListener("click",()=>{markUnsaved();calculate();});
 $("po-reset-overrides").addEventListener("click",()=>{mealOverrides={};mealColumnOverrides={};componentOverrides={};quantityOverrides={};sourceOverrides={};sourceAllocation={};supplierOffers={};markUnsaved();scheduleCalculation();});
 for(const id of ["po-filter-supplier","po-filter-category","po-filter-search"])$(id).addEventListener("input",renderTable);
 $("po-save-draft").addEventListener("click",()=>saveDraft());
 $("po-save-return").addEventListener("click",()=>saveDraft({returnAfterSave:true}));
 $("po-studio-history").addEventListener("click",()=>$("po-history-open").click());
 $("po-history-open").addEventListener("click",async()=>{
  if(!permitted("orders"))return;
  clearArchivePreview();
  const lookup=lookupSerial;
  try{if(await loadHistory(true)&&lookup===lookupSerial)showTool("po-history");}
  catch(e){say("Could not load stored orders: "+e.message);}
 });
 $("po-history-deleted").addEventListener("click",async()=>{
  showDeleted=!showDeleted;clearArchivePreview();$("po-history-venue").value="";$("po-history-body").replaceChildren();
  $("po-history-deleted").setAttribute("aria-pressed",String(showDeleted));
  $("po-history-deleted").textContent=showDeleted?"Back to Stored POs":"Deleted POs";
  try{await loadHistory(true);}catch(e){say("Could not load orders: "+e.message);}
 });
 $("po-history-venue").addEventListener("change",async()=>{
  clearArchivePreview();try{await loadHistory(true);}catch(e){say("Could not filter by venue: "+e.message);}
 });
 $("po-history-close").addEventListener("click",()=>{if(options){showTool("po-workspace");applyPOControls();updateReview();if(dirty)scheduleCalculation();void checkLatestPlanningPackages();}else showTool("dashboard-home");});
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
  if(calculationInputs.has(id)){
   if(id.startsWith("po-hall-")&&event.type==="input"){updateHallControls();renderSelection();}
   if(id.startsWith("po-juice-"))reviewedJuices[id.slice(9)]=value(id);
   if(packageInputs.has(id)||["po-b","po-l","po-d","po-alcohol-enabled"].includes(id))showSoftPackage();
   if(id==="po-alcohol-enabled")renderTable();
   markUnsaved();scheduleCalculation();
  }
  else if(metadataInputs.has(id)){
   if(readOnlyOrder&&timeFields.includes(id)){updateReview();return;}
   markUnsaved();
   if(id==="po-date"||id==="po-floor-arrival")refreshDelivery();
   else constrainDelivery();
   if(id==="po-date"||id==="po-delivery-date")$("po-export-date").value=value("po-delivery-date")||value("po-date");
   updateReview();
  }
  else if(drinkInputIds.includes(id)){
   if(event.type==="input"){
    if(id==="po-drink-servings")setDrinkSplit(number(id));
    else if(SERVICE_DRINK_SESSIONS.some(session=>id==="po-drink-"+session.toLowerCase())){
     const sections=drinksFields().map(([,field])=>field);
     if(sections.every(field=>value(field)!==""&&$(field).validity.valid))$("po-drink-servings").value=sections.reduce((sum,field)=>sum+number(field),0);
    }
   }
   updateReview();
  }
 };
 $("po-form").addEventListener("input",onPoFormChange);
 $("po-form").addEventListener("change",onPoFormChange);
 $("po-form").addEventListener("submit",event=>event.preventDefault());
 searchable("po-venue",()=>options?.venues,item=>{useVenue();markUnsaved();});
 searchable("po-contact-name",()=>options?.contacts?.map(x=>({...x,detail:x.phone||"No phone saved"})),item=>{chooseContact(item);markUnsaved();},{showMeta:true,searchMeta:true});
 searchable("po-drink-filter",allowedRecipes,()=>updateReview());
 searchable("po-manual-catalog",()=>availableCatalog().map(x=>({...x,detail:sourceLabel(x.source)})),item=>{},{showMeta:true,searchMeta:true});
 function resetWorkspace(){
  workspaceStartEdit=editSerial;
   previousPackagePlan=null;previousPackagePrefill=null;customPORecipes=[];standalonePackageSelection=null;standaloneCollect=null;standaloneModel=null;$("po-standalone-picker").replaceChildren();$("po-standalone-apply").hidden=true;$("po-standalone-package-status").textContent="";
   sessionFilter="";setCalcInputs(true);planningContext=null;planningReview=null;planningSyncNotice=null;planningSyncRetry=false;planningExports=null;renderPlanningContext();
   readOnlyOrder=false;savedServiceLink=false;hasSavedDeliveryTime=false;
   reviewedMeals.clear();seenMeals.clear();sharedPage=false;message.textContent="";workspaceSerial++;lookupSerial++;cancelCalculation();
   options=last=savedDraft=autoContact=null;selectedProducts.clear();$("po-bulk-supplier").hidden=true;dirty=true;historyOrders=[];historyOffset=null;
   drinks=[];alcohol=[];expandedCategories.clear();collapsedCategories.clear();removedLines.clear();reviewedJuices={};reviewedTables={};drinksNone=false;priorEventName="";manualItems=[];mealOverrides={};mealColumnOverrides={};componentOverrides={};quantityOverrides={};sourceOverrides={};sourceAllocation={};supplierOffers={};
   lastLimit=null;$("po-floor-arrival").readOnly=false;
   exportGuide.update([]);$("po-form").reset();constrainDelivery();$("po-delivery-suggestion").hidden=true;endDrinkEdit();closeReview(false);setTab("event",false);
   archiveListSerial++;clearArchivePreview();$("po-history-venue").replaceChildren(new Option("All venues",""));
   $("po-history-body").replaceChildren();$("po-order-table").replaceChildren();
   contactId="";showDeleted=false;
   $("po-history-deleted").setAttribute("aria-pressed","false");$("po-history-deleted").textContent="Deleted POs";
   $("po-contact-status").textContent="";
   for(const id of ["po-total","po-row-count","po-save-status","po-export-message","po-issues"])$(id).textContent="";
   for(const id of ["po-word-export","po-history-more","po-detail-actions"])$(id).hidden=true;
   $("po-order-table").classList.remove("po-show-details");$("po-line-details").setAttribute("aria-expanded","false");
   for(const meal of MEALS)$("po-juice-"+meal).replaceChildren();
   for(const chip of $("po-session-summary").querySelectorAll("[data-po-summary]"))chip.textContent=chip.dataset.poSummary+" · 0 guests · 0 tables";
   for(const picker of pickers.values())picker.close();manualKind();
   liveStatus("Ready to calculate");showAlcohol();showSoftPackage();updateHallControls();
 }
 window.addEventListener("pageshow",event=>{if(event.persisted){resetWorkspace();showTool(null);}});
 return {reset:resetWorkspace,setNavigation,openPlanning,openNew,
  hasUnsavedEdits:()=>!!options&&dirty&&editSerial>workspaceStartEdit,
  async openStored(item){
   if(!permitted("orders")||!item?.id)return;
   clearArchivePreview();showDeleted=false;$("stored-po-type").value="Drinks";$("po-history-venue").value="";
   $("po-history-deleted").setAttribute("aria-pressed","false");$("po-history-deleted").textContent="Deleted POs";
   const lookup=lookupSerial;
   try{if(await loadHistory(true)&&lookup===lookupSerial){showTool("po-history");await selectArchiveOrder(item);}}
   catch(e){say("Could not open saved PO: "+e.message);}
  },
  resume(){
   if(!options)return openNew();
   showTool("po-workspace");
   applyPOControls();updateReview();
   if(dirty)scheduleCalculation();
  },
  leave(){lookupSerial++;exportGuide.update([]);closeReview(false);cancelCalculation();for(const picker of pickers.values())picker.close();}
 };
}


