import {teamGrid} from "./v7.mjs";
import {teamDirectory,teamControls} from './team-login-ui.mjs';
import {mountPackageMaster} from "./drinks-package-ui.mjs";
import {COMMUNICATION_MODES} from "./communication-preferences.mjs";
import {normalizeWhatsApp,whatsappContact,whatsappAnchor} from "./whatsapp-contact.mjs";
import {SUPPLIER_GROUPS,supplierRecordMatches} from "./supplier-record-groups.mjs";
import {routineSaveMessage,saveNotice,errorPopup,loadWorkspaceModule} from "./save-notice.mjs";
import {mountCalculationGuide,openInlineMealBatch} from "./calculation-guide.mjs";
import {mountPriceImport} from "./price-import.mjs";
import {permissionModuleRows} from "./permission-modules.mjs";
import {ACTIONS,FEATURES,ROLE_DESCRIPTIONS,DATASET_FEATURE,PLANNING_ONLY_FEATURES,defaults,can,canManage} from "./permissions.mjs";
// Simple meal-rule input; keep the existing quantity basis and advanced expression.
export function simpleDrinkFormula(base,rate){
 if(!["GST","TBL","fixed"].includes(base)||String(rate).trim()===""||!Number.isFinite(Number(rate))||Number(rate)<0||Number(rate)>10000)throw Error("Enter a quantity between 0 and 10000.");
 const amount=Number(rate).toFixed(8).replace(/\.?0+$/,"")||"0";
 if(Number(amount)!==Number(rate))throw Error("Use up to 8 decimal places or the advanced formula.");
 return base==="fixed"?amount:base+"*"+amount;
}
export function explainDrink(raw){
 const f=String(raw||"").trim().toUpperCase().replace(/\s+/g,"");
 if(!f)return "No rule set";
 const m=/^(GST|TBL)(?:([*/])(\d+(?:\.\d+)?))?(?:\/(PACK|UNS))?$/.exec(f);
 if(m){
  const unit=m[1]==="GST"?"guest":"table";
  const how=m[2]==="/"?"1 per "+m[3]+" "+unit+"s":(m[3]||1)+" per "+unit;
  return how+(/\/(PACK|UNS)$/.test(f)?", then divide by the pack size":"");
 }
 if(/^\d+(\.\d+)?$/.test(f))return "Fixed quantity of "+f;
 return f.replace(/\b(GST|TBL|PACK|UNS|BOTTLE|YIELD|B_GST|L_GST)\b/g,k=>({GST:"Guests",TBL:"Tables",PACK:"Pack size",UNS:"Pack size",BOTTLE:"Bottle size",YIELD:"Yield",B_GST:"Breakfast guests",L_GST:"Lunch guests"})[k]).replaceAll("/"," ÷ ").replaceAll("*"," × ").replaceAll("+"," + ");
}
function describeDrink(td,input){
 const line=document.createElement("strong"),detail=document.createElement("details"),summary=document.createElement("summary");
 line.style.display="block";summary.textContent="Advanced formula";input.before(line,detail);detail.append(summary,input);
 const prior=input.oninput;
 const paint=()=>{line.textContent=explainDrink(input.value)};
 input.oninput=()=>{prior?.();paint()};paint();
}
function drinkRuleBuilder(td,input){
 const details=document.createElement("details"),summary=document.createElement("summary");
 summary.textContent="Build rule";details.append(summary);td.append(details);
 details.addEventListener("toggle",()=>{
  if(!details.open)return;
  summary.nextElementSibling?.remove();
  const box=document.createElement("div"),base=document.createElement("select"),rate=document.createElement("input"),apply=document.createElement("button"),status=document.createElement("small");
  for(const [value,label] of [["GST","Per guest"],["TBL","Per table"],["fixed","Fixed quantity"]])base.add(new Option(label,value));
  const m=input.value.trim().match(/^(GST|TBL)(?:\s*\*\s*(\d+(?:\.\d+)?))?$/i);
  const fixed=/^\d+(?:\.\d+)?$/.test(input.value.trim());
  base.value=m?m[1].toUpperCase():fixed?"fixed":"GST";rate.type="number";rate.min="0";rate.max="10000";rate.step="any";rate.value=m?m[2]||"1":fixed?input.value.trim():"";rate.setAttribute("aria-label","Quantity in existing rule basis");base.setAttribute("aria-label","Calculation basis");
  apply.type="button";apply.textContent="Apply to cell";apply.onclick=()=>{try{input.value=simpleDrinkFormula(base.value,rate.value);input.oninput();details.open=false;}catch(e){status.textContent=e.message;}};
  status.textContent=input.value&&!m&&!fixed?"Advanced rule retained until Apply.":"Uses current unit basis; save separately.";
  box.append(base,rate,apply,status);details.append(box);
 });
}
// Compare against the displayed price, not the original storage representation.
// Formatting or rounding an existing price for display must not dirty unrelated edits.
export function masterPriceInputValue(value){
 return value!==""&&value!=null&&Number.isFinite(Number(value))?Number(value).toFixed(2):String(value??"");
}
export function masterFieldChanged(name,original,entered){
 if(["unit_price","net_price"].includes(name)){
  const displayed=masterPriceInputValue(original);
  if(displayed!==""&&entered!==""&&Number.isFinite(Number(displayed))&&Number.isFinite(Number(entered)))return Number(displayed)!==Number(entered);
  return displayed!==entered;
 }
 return String(original??"")!==entered;
}
// Guided Option C editor. Converts simple business inputs to explicit individual-unit
// rules; the server validates and applies these without changing legacy rules.
function mountHybridDesigner({call,$,status,refreshGrid,canWrite=()=>true}){
 const bands=[100,200,300,400,500,600,700];
 let row=null,meal="Dinner",revision=0,original=null,tableRatio=10;
 const make=(tag,content="")=>{const node=document.createElement(tag);node.textContent=String(content);return node;};
 const numeric=(x,max)=>x!==""&&x!==null&&x!==undefined&&Number.isFinite(Number(x))&&Number(x)>=0&&Number(x)<=max;
 function formValue(){
  const method=$("admin-hybrid-method").value,rate=Number($("admin-hybrid-rate").value||0),fixed_units=Number($("admin-hybrid-fixed").value||0);
  const entered={};
  for(const input of document.querySelectorAll("[data-hybrid-band]"))entered[input.dataset.hybridBand]=input.value;
  return {ingredient_id:row.id,meal,method,rate,fixed_units,bands:entered,active:true,expectedRevision:revision};
 }
 function eligible(form){
  if(!["per_guest","per_table","fixed","guest_band"].includes(form.method))return false;
  if(!numeric(form.rate,100000)||!numeric(form.fixed_units,1000000))return false;
  if(form.method==="guest_band")return bands.every(n=>numeric(form.bands[n],1000000));
  return true;
 }
 function previewValue(form,guest){
  if(!eligible(form))return null;
  const tables=Math.ceil(guest/tableRatio);
  let single=0;
  if(form.method==="per_guest")single=guest*form.rate;
  if(form.method==="per_table")single=tables*form.rate;
  if(form.method==="fixed")single=form.fixed_units;
  if(form.method==="guest_band")single=Number(form.bands[guest]);
  const divisor=row.unit==="Case"||String(row.rawCategory).toLowerCase()==="glasses"?Number(row.caseSize):1;
  return Math.ceil(single/Math.max(1,divisor)-1e-10);
 }
 function renderPreview(){
  if(!row)return;
  const target=$("admin-hybrid-preview");target.replaceChildren();
  const form=formValue();
  const table=make("table"),head=make("thead"),body=make("tbody"),headers=make("tr");
  for(const title of ["Guest count",...bands.map(String)])headers.append(make("th",title));head.append(headers);
  for(const [title,calc] of [["Current",g=>row.quantity[g]],["Proposed",g=>previewValue(form,g)]]){
   const tr=make("tr");tr.append(make("th",title));
   for(const guest of bands){const n=calc(guest),td=make("td",n===null||n===undefined?"—":String(n));tr.append(td);}
   body.append(tr);
  }
  const diff=make("tr");diff.append(make("th","Difference"));
  let changed=0;
  for(const g of bands){
   const proposed=previewValue(form,g),before=Number(row.quantity[g]);
   const td=make("td",proposed===null||Number.isNaN(before)?"—":(proposed-before>0?"+":"")+(proposed-before));
   if(proposed!==null&&!Number.isNaN(before)&&proposed!==before){changed++;td.className="hybrid-difference";}
   diff.append(td);
  }
  body.append(diff);table.append(head,body);target.append(table);
  $("admin-hybrid-save").hidden=!canWrite(revision===0?"add":"edit");
  $("admin-hybrid-save").disabled=!eligible(form);
  $("admin-hybrid-save-note").textContent=!eligible(form)?
   "Enter valid quantities for the selected method.":changed>0?
    changed+" guest-band figures would change. Check before saving.":"No guest-band quantity differences in this preview.";
 }
 function syncForm(){
  const m=$("admin-hybrid-method").value;
  $("admin-hybrid-rate-wrap").hidden=!["per_guest","per_table"].includes(m);
  $("admin-hybrid-fixed-wrap").hidden=m!=="fixed";
  $("admin-hybrid-bands").hidden=m!=="guest_band";
  const text=m==="per_guest"?"individual items per guest":m==="per_table"?"individual items per table":m==="fixed"?"items required for the meal":"individual items for each listed guest count";
  $("admin-hybrid-summary").textContent=row.name+" · "+row.category+" · "+meal+" · "+text+". The current "+row.mode+" rule stays available if you return to the original formula.";
  renderPreview();
 }
 async function open(selected,selectedMeal,ratio=12){
  row=selected;meal=selectedMeal;tableRatio=Number(ratio)>0?Number(ratio):12;
  const doc=await call("/api/admin/studio/hybrid");
  original=doc.guides.find(g=>String(g.ingredient_id)===row.id&&g.meal===meal)||null;
  revision=Number(original?.revision||0);
  $("admin-hybrid-title").textContent="Edit · "+row.name+" · "+meal;
  $("admin-hybrid-meta").textContent="Supplier "+row.source+" · Case size "+row.caseSize+" · Unit "+row.unit+" · Yield "+row.yield;
  $("admin-hybrid-method").value=original?.method||"per_guest";
  $("admin-hybrid-rate").value=String(original?.rate||0);
  $("admin-hybrid-fixed").value=String(original?.fixed_units||0);
  for(const input of document.querySelectorAll("[data-hybrid-band]")){
   const previous=original?.bands?.[input.dataset.hybridBand];
   input.value=previous===undefined?"":String(previous);
  }
  $("admin-hybrid-disable").hidden=!canWrite("edit")||!original||![true,1,"1"].includes(original.active);
  $("admin-hybrid-designer").hidden=false;
  syncForm();
  $("admin-hybrid-designer").scrollIntoView({behavior:"smooth",block:"start"});
 }
 async function save(disable=false){
  if(!row||!canWrite(revision===0?"add":"edit"))return;
  const obj=formValue();
  if(disable&&original){obj.method=original.method;obj.rate=Number(original.rate)||0;obj.fixed_units=Number(original.fixed_units)||0;obj.bands=original.bands||{};obj.active=false;}
  if(!disable&&!eligible(obj)){status("Please complete the required quantity fields.",true);return;}
  if(!window.confirm(disable?"Return to the original formula for this ingredient and session?":"Apply this hybrid rule to future calculations? Saved PO snapshots are unchanged."))return;
  const button=disable?$("admin-hybrid-disable"):$("admin-hybrid-save");button.disabled=true;
  try{
   const result=await call("/api/admin/studio/hybrid","POST",obj);
   revision=result.revision;status(disable?"Original formula restored. GitHub JSON publishes automatically.":"Saved to live D1. GitHub JSON publishes automatically.",false);
   $("admin-hybrid-designer").hidden=true;
   await refreshGrid();
  }catch(e){status("Hybrid rule was not saved: "+e.message,true);}
  finally{button.disabled=false;}
 }
 $("admin-hybrid-close").addEventListener("click",()=>{$("admin-hybrid-designer").hidden=true;});
 $("admin-hybrid-method").addEventListener("change",syncForm);
 for(const input of [$("admin-hybrid-rate"),$("admin-hybrid-fixed"),...document.querySelectorAll("[data-hybrid-band]")])input.addEventListener("input",renderPreview);
 $("admin-hybrid-save").addEventListener("click",()=>save(false));
 $("admin-hybrid-disable").addEventListener("click",()=>save(true));
 return {open,close:()=>{$("admin-hybrid-designer").hidden=true;}};
}

// Cloudflare staging Admin workspace; all master writes use Admin-only CSRF-protected endpoints.

// Each editor has one home in the full directory. Module shortcuts can share editors.
export const settingsGroups={
 purchaseGroup:["Purchase Orders",["alcoholpackages","softpackages","formulas","cclgformulas","prices"]],
 planning:["Event Planning",["portfolio","workflow","arrangements"]],
 menuGroup:["Menus & Recipes",["menuconfig","recipes","menustudio","foodmenus"]],
 staffing:["Staffing",["staffmatrix","staffing"]],
 resource:["Resource",["ingredients","vendors","additional"]],
 kitchen:["Kitchen",["zones"]],
 global:["Organisation",["company","email","appearance","users"]]
};
const shortcuts={
 event:["Event Sheet",["arrangements","workflow","zones"]],
 menu:["Menu Studio",["menuconfig","menustudio"]],
 finance:["Finance",["company","email","prices"]],
 stock:["UNIT Dispatch",["additional","ingredients","zones"]],
 routing:["Routing",["ingredients","additional"]],
 reports:["Reports",["workflow","portfolio"]]
};
export function settingsSections(scope,allowed){
 const groups=scope==="all"?Object.values(settingsGroups):[settingsGroups[scope]||shortcuts[scope]].filter(Boolean);
 return groups.map(([name,keys])=>[name,keys.filter(allowed)]).filter(([,keys])=>keys.length);
}

export function mountAdminUI({call,say,$,getProfile,showTool,loadUsers,onRecipesChanged=()=>{},onCompanyLogo=()=>{},onWorkspaceAppearance=()=>{},onPortfolioOpen=()=>{},onAdditionalOpen=async()=>{},onRoutingOpen=async()=>{}}){
 const EDITABLE={
  ingredients:["item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis","unit_inventory_qty"],
  po_rules:["meal","group","package","ingredient_id","formula","enabled","quantity_basis"],
  po_settings:["Value"],
  po_alcohol_matrix:["category","service","bottles_per_guide_unit","guide_unit","100","200","300","400","500","600","700"],
  po_supplier_prices:["Source","ingredient_id","net_price","price_basis","updated_at"]
 };
 const ALLOW_ADD=new Set(["vendor_data","venue","contacts","ingredients","recipe","po_rules","po_alcohol_matrix","po_supplier_prices"]);
 const directoryFields={vendor_data:["vendor_name","contact1_name","Address","planning_types","mail_group","whatsapp","communication_mode"],contacts:["name","phone","whatsapp","communication_mode","email","team_role","team_status"]};
 const directoryLabels={vendor_name:"Vendor",contact1_name:"Primary contact",Address:"Address",planning_types:"Supplier categories",name:"Name",phone:"Phone",email:"Email",team_role:"Role",team_status:"Status",stock_location:"Stock locations",mail_group:"PO mail group",whatsapp:"WhatsApp",communication_mode:"Communication",whatsapp_opt_in:"WhatsApp permission recorded"};
 const routingTypes=["CCLG","ICE","DRINKS","LINEN","FURNITURE","Warehouse","FOOD","PRODUCTION","TRANSPORT","DJ","DECOR","MUSICIAN","MAGICIAN","ENTERTAINMENT","PHOTOGRAPHER","VIDEOGRAPHER","FLORIST","LIGHTING / AV","CAKE","STAFFING","OTHER"],teamRoles=["General Manager","Planner","Sales","Ops","Kitchen","Warehouse","Staffing","Director","Other","Admin","Management","Finance","Bar staff"];
 const ALLOW_DELETE=new Set(["vendor_data","venue","contacts","recipe"]);
 const el=(tag,text="")=>{const item=document.createElement(tag);item.textContent=String(text??"");return item;};
 const panes=["zones","alcoholpackages","softpackages","arrangements","vendors","ingredients","additional","recipes","formulas","menustudio","foodmenus","menuconfig","users","portfolio","company","email","appearance","staffing","staffmatrix","cclgformulas","workflow","prices"];
 const allowed=(feature,action)=>can(getProfile(),feature,action);
 const datasetAllowed=(dataset,action)=>allowed(DATASET_FEATURE[dataset]||"accounts",action);
 const paneAllowed=tab=>["alcoholpackages","softpackages"].includes(tab)?getProfile()?.role==="Admin":tab==="staffing"?getProfile()?.role==="Admin"||datasetAllowed("contacts"):["zones","workflow","arrangements"].includes(tab)?getProfile()?.role==="Admin":tab==="prices"?datasetAllowed("po_supplier_prices"):["company","email","appearance","staffing","staffmatrix","cclgformulas","portfolio","additional"].includes(tab)?getProfile()?.role==="Admin":tab==="menustudio"?allowed("menuMaster"):tab==="foodmenus"?allowed("menuMaster"):tab==="menuconfig"?["menuMaster","menuTemplates","menuClients"].some(f=>allowed(f)):tab==="vendors"?allowed("vendors")||allowed("prices"):tab==="ingredients"?allowed("ingredients")||allowed("supplierCatalogue"):allowed(({ingredients:"ingredients",recipes:"recipes",formulas:"formulas",users:"accounts",permissions:"accounts"})[tab]);
 let roleRows=[],roleSelected="Standard user",roleDraft=null,menuMasterUI=null,activeProductView="catalogue";
 const roleSet=()=>roleRows.find(row=>row.role===roleSelected);
 const roleLabels={"Admin":"Operations Manager (Admin)","Standard user":"Co-Ordinator","Bartenders":"Bar Staff","Kitchen":"Kitchen Team"};
 const planningRoles={"General Manager":{description:"Planning, team allocation, menus, sales and finance visibility. Director sign-off remains separate."},GM:{name:"Director",description:"Planning only, with edit access."},Planner:{name:"Co-Ordinator · Restricted profile",description:"Edit assigned events without PO, supplier or master-data access."},Finance:{name:"Finance",description:"Read all staffing and PO history."}};
 // Two underlying permission policies remain separate to prevent accidentally
 // upgrading existing planning-only staff when the UI shows one Co-Ordinator card.
 const roleProfileLabel=el("label","Co-Ordinator access profile");
 const roleProfileSelect=el("select");
 roleProfileSelect.setAttribute("aria-label","Co-Ordinator access profile");
 roleProfileSelect.append(
  new Option("Planning + Purchase Orders","Standard user"),
  new Option("Planning only · no PO","Planner")
 );
 roleProfileLabel.append(roleProfileSelect);
 roleProfileLabel.className="role-planner-profile";
 $("role-scope").insertAdjacentElement("afterend",roleProfileLabel);
 roleProfileSelect.addEventListener("change",()=>{
  const wanted=roleProfileSelect.value;
  if(wanted===roleSelected)return;
  if(JSON.stringify(roleDraft)!==JSON.stringify(roleSet()?.permissions)&&!window.confirm("Discard unsaved permission changes?")){
   roleProfileSelect.value=roleSelected;return;
  }
  roleSelected=wanted;roleDraft=structuredClone(roleSet().permissions);
  $("role-status").textContent="";updateRoleMatrix();
 });
 const collapsedPermissionModules=new Set();
 function updateRoleMatrix(){
  const entry=roleSet();if(!entry)return;
  const protectedRole=entry.role==="Admin",cards=$("role-cards");cards.replaceChildren();
  const roles=el("select");roles.setAttribute("aria-label","Permission role");
  for(const row of roleRows){
   if(row.role==="Planner")continue;
   roles.add(new Option(roleLabels[row.role]||planningRoles[row.role]?.name||row.role,row.role));
  }
  roles.value=roleSelected==="Planner"?"Standard user":roleSelected;
  roles.onchange=()=>{
   const row=roleRows.find(r=>r.role===roles.value);
   if(JSON.stringify(roleDraft)!==JSON.stringify(entry.permissions)&&!window.confirm("Discard unsaved permission changes?")){roles.value=roleSelected==="Planner"?"Standard user":roleSelected;return;}
   roleSelected=row.role;roleDraft=structuredClone(row.permissions);$("role-status").textContent="";updateRoleMatrix();
  };
  cards.append(roles);
  const allowed=(key,feature)=>feature.actions.filter(action=>!(key==="takeaway"&&roleSelected==="Kitchen"&&action!=="view")&&!feature.adminOnly&&(roleSelected!=="General Manager"||defaults(roleSelected)[key].includes(action))&&(roleSelected!=="Planner"||PLANNING_ONLY_FEATURES.includes(key)));
  const isPlanner=["Standard user","Planner"].includes(roleSelected);
  roleProfileLabel.hidden=!isPlanner;
  if(isPlanner)roleProfileSelect.value=roleSelected;
  $("role-selected").textContent=isPlanner?"Co-Ordinator":roleLabels[entry.role]||planningRoles[entry.role]?.name||entry.role;
  $("role-scope").textContent=entry.needsRepair?"Unreadable policy. Access stays restricted until repaired.":
   isPlanner?roleSelected==="Planner"?
   "Restricted Co-Ordinator profile: applies to planning-only accounts. PO, supplier and master-data access remain blocked.":
   "Full Co-Ordinator profile: assigned-event access and own POs, subject to the switches below.":
   "Changes apply to everyone with this role. PO ownership does not change.";
  const body=$("role-permissions-body");body.replaceChildren();
  for(const module of permissionModuleRows(FEATURES)){
   const groupRow=el("tr"),groupCell=el("th");groupCell.colSpan=ACTIONS.length+2;
   groupCell.style.border="0";groupCell.style.textAlign="left";
   if(!module.entries.length){
    groupCell.append(el("strong",module.label),el("small","No independent permission switches yet · existing access rules unchanged"));
    groupRow.append(groupCell);body.append(groupRow);continue;
   }
   const toggle=el("button",module.label+" ("+module.entries.length+")");toggle.type="button";toggle.className="secondary";
   toggle.style.border="0";toggle.style.background="transparent";toggle.style.textAlign="left";toggle.style.fontWeight="bold";
   toggle.setAttribute("aria-expanded",String(!collapsedPermissionModules.has(module.id)));
   toggle.addEventListener("click",()=>{
    if(collapsedPermissionModules.has(module.id))collapsedPermissionModules.delete(module.id);else collapsedPermissionModules.add(module.id);
    updateRoleMatrix();[...body.querySelectorAll("button")].find(b=>b.dataset.module===module.id)?.focus();
   });toggle.dataset.module=module.id;groupCell.append(toggle);groupRow.append(groupCell);body.append(groupRow);
   const preset=el("select");preset.style.cssText="float:right;width:auto";preset.setAttribute("aria-label",module.label+" access");
   const choices=["No access","View only","Full access","Custom"];
   for(const label of choices)preset.add(new Option(label,label));
   const editable=module.entries.filter(([k,f])=>allowed(k,f).length);
   function apply(level){
    const next=structuredClone(roleDraft);
    for(const [key,f] of editable)next[key]=allowed(key,f).filter(a=>level==="Full access"||level==="View only"&&a==="view");
    if(!next.orders.includes("view"))next.word=[];
    if(!next.planning.includes("view"))next.staffTiming=[];
    return next;
   }
   preset.disabled=!editable.length;
   preset.value=choices.slice(0,3).find(l=>{const next=apply(l);return editable.every(([k])=>ACTIONS.every(a=>next[k].includes(a)===roleDraft[k].includes(a)))})||"Custom";
   preset.onchange=()=>{
    if(preset.value!=="Custom"){roleDraft=apply(preset.value);$("role-status").textContent="Unsaved permissions";}
    collapsedPermissionModules.delete(module.id);updateRoleMatrix();
   };
   groupCell.append(preset);
   if(collapsedPermissionModules.has(module.id))continue;
   for(const [key,feature] of module.entries){
   const row=el("tr"),heading=el("th");heading.scope="row";heading.append(el("strong",feature.label),el("small",feature.description));row.append(heading);
   for(const action of ACTIONS){
    const cell=el("td");row.append(cell);
    if(!feature.actions.includes(action)||feature.adminOnly&&!protectedRole){cell.textContent="—";continue;}
    const checkbox=el("input");
    checkbox.type="checkbox";checkbox.checked=(roleDraft[key]||[]).includes(action);
    checkbox.disabled=!allowed(key,feature).includes(action)||roleSelected==="General Manager"&&!defaults(roleSelected)[key].includes(action)||feature.adminOnly||roleSelected==="Planner"&&!PLANNING_ONLY_FEATURES.includes(key)||key==="word"&&!roleDraft.orders.includes("view")||key==="staffTiming"&&!roleDraft.planning.includes("view");
    checkbox.setAttribute("aria-label",feature.label+" "+action);
    checkbox.addEventListener("change",()=>{
     const set=new Set(roleDraft[key]);
     if(checkbox.checked){set.add("view");set.add(action);}
     else if(action==="view")set.clear();else set.delete(action);
     roleDraft[key]=ACTIONS.filter(a=>set.has(a));
     if(key==="orders"&&!set.has("view"))roleDraft.word=[];
     if(key==="planning"&&!set.has("view"))roleDraft.staffTiming=[];
     $("role-status").textContent="Unsaved changes";
     updateRoleMatrix();
     [...body.querySelectorAll("input")].find(node=>node.getAttribute("aria-label")===checkbox.getAttribute("aria-label"))?.focus();
    });cell.append(checkbox);
   }
   row.append(el("td",feature.scope));body.append(row);
   }
  }
  $("role-reset").disabled=false;
  $("role-save").disabled=!entry.needsRepair&&JSON.stringify(roleDraft)===JSON.stringify(entry.permissions);
 }
 async function loadRoleMatrix(){
  const data=await call("/api/admin/roles");roleRows=data.roles;
  roleDraft=structuredClone(roleSet().permissions);updateRoleMatrix();
 }
 $("role-reset").addEventListener("click",()=>{roleDraft=defaults(roleSelected);$("role-status").textContent="Defaults ready to save";updateRoleMatrix();});
 $("role-save").addEventListener("click",async()=>{
  const entry=roleSet();if(!entry)return;
  const role=roleSelected;
  if(!window.confirm("Apply these permissions to everyone with the "+role+" role?"))return;
  $("role-save").disabled=true;
  try{
   const result=await call("/api/admin/roles","POST",{role,permissions:roleDraft,expectedRevision:entry.revision});
   Object.assign(entry,{revision:result.revision,permissions:result.permissions,needsRepair:false});
   if(role===roleSelected)roleDraft=structuredClone(result.permissions);
   $("role-status").textContent="Permissions saved for "+(role==="Planner"?"Co-Ordinator · Planning only":role==="Standard user"?"Co-Ordinator · Planning + PO":roleLabels[role]||role)+".";
  }catch(e){$("role-status").textContent=e.message;}
  finally{updateRoleMatrix();}
 });
 let formulaGroup="matrix",batchMode=false,formulaRevision=0,formulaRequest=0;
 let drinkMatrix=null,drinkEdits=new Map(),drinkSaving=false;
 const syncMessage="Saved";
 const codeLabel={vendor_data:"Vendor",venue:"Venue",contacts:"Contact",ingredients:"Product",recipe:"Recipe",po_rules:"Formula",po_alcohol_matrix:"Alcohol guide",po_supplier_prices:"Supplier price",po_settings:"Setting"};
 let activeTab="vendors",activeFormulaDataset="po_rules",currentEditor=null,latestGuide=null,priceVendorScope=null,legacyPriceView="matrix",supplierGroup="",supplierSubcategory="";
 const priceImport=mountPriceImport({call,$,allowed:action=>datasetAllowed("po_supplier_prices",action),
  onSaved:async()=>{if(activeTab==="prices"||activeTab==="vendors"&&$("admin-vendor-dataset").value==="po_supplier_prices")await showDataset("po_supplier_prices",parentFor("vendors"),true);}});

 const hybridDesigner=mountHybridDesigner({call,$,status:(text,error=false)=>status(text,error),refreshGrid:()=>refreshGrid(),canWrite:action=>allowed("formulas",action)});
 const masterPath=name=>"/api/admin/studio/master/"+encodeURIComponent(name);
 const fieldType=name=>["Bottle Size","Yield","case size","unit_price","bottles_per_guide_unit","net_price","100","200","300","400","500","600","700"].includes(name)?"number":"text";
 const shortText=(x,limit=60)=>{const s=String(x??"");return s.length>limit?s.slice(0,limit-1)+"…":s;};
 function status(message,isError=false){const n=$("admin-status");n.classList.toggle("error",isError);if(isError){errorPopup(message,n);return;}if(routineSaveMessage(message)){saveNotice(n);return;}n.hidden=false;n.textContent=message;}
 function parentFor(tab){return {vendors:$("admin-vendor-editor"),ingredients:$("admin-ingredient-editor"),recipes:$("admin-recipe-editor"),formulas:$("admin-formula-editor")}[tab];}

 function editableFields(dataset,header){
  if(dataset==="recipe")return [];
  const predefined=EDITABLE[dataset];if(predefined)return predefined;
  return header.filter(h=>h&&h!=="id"&&h!=="rule_id"&&h!=="code"&&h!=="Setting");
 }
 function displayRow(dataset,record,index){
  if(dataset==="recipe")return {key:index,description:String(record[0])+" · "+record[1],detail:record.filter((v,i)=>i>1&&Number(v)>0).length+" ingredients"};
  const header=currentEditor.headers,lookup=Object.fromEntries(header.map((name,i)=>[name,record[i]??""]));
  if(dataset==="po_supplier_prices"){const iid=String(lookup.ingredient_id||"").replace(/\.0+$/,"");return {key:currentEditor.priceSuppliers?.find(o=>o.value===lookup.Source)?.label||lookup.Source||"",description:currentEditor.ingredientNames?.[iid]||"Unmatched product",detail:[lookup.net_price!==""&&lookup.net_price!=null?Number(lookup.net_price).toFixed(2):"",lookup.price_basis].filter(Boolean).join(" · ")};}
  const key=lookup.id??lookup.rule_id??lookup.code??lookup.Setting??(index+1);
  const name=lookup.item??lookup.name??lookup.vendor_name??lookup.category??lookup.Source??lookup.recipe_name??lookup.Setting??"Item";
  return {key,description:String(name),detail:shortText(lookup.formula??lookup.service??lookup.address??lookup.category??lookup.Source??"",75)};
 }
 async function fetchMaster(dataset){return call(masterPath(dataset)+(dataset==="ingredients"?"?locations=1":""));}
 let productsUI;
 function makeInput(name,value,opts={}){
  const readable=({category:"Category",service:"When served",bottles_per_guide_unit:"Bottles in each guide unit",guide_unit:"Guide unit (e.g. Cases)",quantity_basis:"What the rule counts",ingredient_id:"Product ID"})[name]||(/^[1-7]00$/.test(name)?name+" guests · guide quantity":name);
  const label=el("label",readable),input=document.createElement("input");
  input.type=opts.type||fieldType(name);input.value=String(value??"");input.name=name;input.autocomplete="off";
  input.maxLength=opts.maxLength||2000;
  if(input.type==="number"){input.step="any";input.min="0";}
  label.append(input);return {label,input};
 }
 async function showDataset(dataset,container,keepPriceFile=false,reviewIds=[]){
  if(!container||!datasetAllowed(dataset))return;
  if(container===$("admin-vendor-editor")){
   $("admin-price-import").hidden=true;
   if(!keepPriceFile)priceImport.clear();
  }
  status("Reading protected "+(codeLabel[dataset]||dataset)+" records...");
  try{
   const accountAdmin=dataset==="contacts"&&getProfile()?.role==="Admin";
   const [doc,planning,accounts,links]=await Promise.all([fetchMaster(dataset),dataset==="vendor_data"&&getProfile()?.role==="Admin"?call("/api/planning").catch(()=>null):null,
    accountAdmin?call("/api/admin/users").catch(()=>null):null,
    accountAdmin&&getProfile().proposalsEnabled?call("/api/admin/team-logins").catch(()=>null):null]);
   if(dataset==="ingredients")productsUI??=await loadWorkspaceModule("./products-ui.mjs",()=>import("./products-ui.mjs"));
   const routing=new Map((planning?.state?.suppliers||[]).filter(x=>x.master).map(x=>[x.id,x.types||[x.type]]));
   currentEditor={...doc,dataset,container,routing,reviewIds:dataset==="ingredients"?reviewIds:[]};
   if(accounts&&getProfile()?.role==="Admin"){
    currentEditor.users=accounts.users;
    currentEditor.lookup=teamDirectory(accounts.users,links?.links||[]);
    currentEditor.linkable=!!links;
   }
   if(dataset==="vendor_data"&&!currentEditor.headers.includes("planning_types"))currentEditor.headers=[...currentEditor.headers,"planning_types"];
   const extra=dataset==="vendor_data"?["mail_group","whatsapp","communication_mode","whatsapp_opt_in"]:dataset==="contacts"?["team_role","team_status","whatsapp","communication_mode","whatsapp_opt_in"]:[];
   currentEditor.headers=[...currentEditor.headers,...extra.filter(name=>!currentEditor.headers.includes(name))];
   if(dataset==="po_supplier_prices"&&container===$("admin-vendor-editor")){
    const canImport=datasetAllowed(dataset,"add")||datasetAllowed(dataset,"edit");
    $("admin-price-import").hidden=!canImport;
    if(canImport){priceImport.setMaster(doc);if(activeTab==="vendors"&&priceVendorScope){const option=doc.priceSuppliers?.find(o=>o.vendorId===priceVendorScope.id);$("admin-price-default-source").value=option?.value||"";}}
   }
   if(dataset==="recipe")container.classList.add("admin-compact-recipes");
   renderMaster(container);status("Loaded "+doc.rows.length+" records. D1 master revision "+doc.revision+".");
   return doc;
  }catch(e){status("Could not load "+dataset+": "+e.message,true);return null;}
 }
 function makeToolbar(container){
  const toolbar=el("div");toolbar.className="admin-edit-toolbar";
  const search=makeInput("Find item","","search");search.label.className="admin-find";search.input.setAttribute("aria-label","Find item");
  search.input.type="search";search.input.placeholder=currentEditor.dataset==="ingredients"?"Search by product or category":"Search by ID or name";
  const backup=el("button","↓ Backup");backup.title="Download JSON backup";backup.setAttribute("aria-label",backup.title);backup.type="button";backup.className="secondary";
  backup.addEventListener("click",()=>{
   const m=currentEditor;if(!m)return;
   const payload=JSON.stringify({dataset:m.dataset,revision:m.revision,headers:m.headers,rows:m.rows,downloadedAt:new Date().toISOString()},null,2);
   const blob=new Blob([payload],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");
   a.href=url;a.download="Ragasaan-"+m.dataset+"-backup.json";document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);
  });
  const add=el("button",currentEditor.dataset==="recipe"?"+ New recipe":currentEditor.dataset==="ingredients"?"+ Add product":"+ New item");add.type="button";add.className="secondary";add.hidden=!ALLOW_ADD.has(currentEditor.dataset)||!datasetAllowed(currentEditor.dataset,"add");
  if(directoryFields[currentEditor.dataset])add.textContent=currentEditor.dataset==="contacts"?"+ Add team member":"+ Add supplier";
  add.addEventListener("click",()=>showEditForm(-1,true));
  const info=el("span",currentEditor.rows.length+" records · Revision "+currentEditor.revision);info.className="po-hint";
  toolbar.append(search.label,backup,add,info);
  container.append(toolbar);
  return search.input;
 }
 function directoryValue(m,row,key){
  if(m.lookup&&["login","access","proposal"].includes(key))return m.lookup(row[m.headers.indexOf("id")])[key];
  const raw=row[m.headers.indexOf(key)]??"";
  if(key==="team_role"&&raw==="Planner")return "Co-Ordinator";
  if(m.dataset==="po_supplier_prices"){if(key==="ingredient_id")return m.ingredientNames?.[String(raw).replace(/\.0+$/,"")]||raw;if(key==="Source")return m.priceSuppliers?.find(o=>o.value===raw)?.label||raw;if(key==="net_price")return raw===""?"":Number(raw).toFixed(2);}
  if(key==="planning_types"){
   if(raw)return String(raw).split(/[|,]/).filter(t=>routingTypes.includes(t)).join(" · ");
   return (m.routing.get("vendor-"+String(row[m.headers.indexOf("id")]).replace(/\.0+$/,""))||[]).filter(t=>routingTypes.includes(t)).join(" · ");
  }
  if(key==="whatsapp"){const get=k=>row[m.headers.indexOf(k)];return whatsappContact(raw,m.dataset==="contacts"?get("phone"):["contact1_phone","contact1_mobile","mobile","phone"].map(get).find(v=>whatsappContact("",v)));}
  if(key==="communication_mode")return raw||"Email";
  if(key==="team_status")return raw||"Active";
  return key==="phone"?String(raw).replace(/^(7[0-9]{9})(?:\.0+)?$/,"0$1"):raw;
 }
 function renderLegacyPriceMatrix(container,searchText){
  const m=currentEditor;container.replaceChildren();const search=makeToolbar(container);
  const tools=search.closest(".admin-edit-toolbar");for(const b of tools.querySelectorAll("button"))if(b.textContent==="+ New item")b.hidden=true;const listButton=el("button","Detailed records / add price");listButton.type="button";listButton.onclick=()=>{legacyPriceView="list";renderDirectory(container,search.value);};tools.append(listButton);
  const note=el("p","Prices per single item (£ net). Pack prices are converted for display only; saving a changed unit price stores a Single price. — means no recorded price.");container.append(note);
  const key=v=>String(v??"").replace(/\.0+$/,""),col=k=>m.headers.indexOf(k),supplierKey=o=>o.vendorId?"vendor:"+key(o.vendorId):o.value;
  const options=m.priceSuppliers||[],rows=new Map(),columns=new Map(options.map(o=>[supplierKey(o),o.label]));
  for(const [i,r] of m.rows.entries()){
   const source=r[col("Source")],stored=key(r[col("vendor_id")]),o=options.find(o=>o.value===source||source==="Supplier"&&o.value==="Champers"),sk=stored?"vendor:"+stored:o?supplierKey(o):String(source);
   if(!columns.has(sk))columns.set(sk,String(source)+" · historical");
   const id=key(r[col("ingredient_id")]);if(!rows.has(id))rows.set(id,new Map());const group=rows.get(id);if(!group.has(sk))group.set(sk,[]);group.get(sk).push({r,i});
  }
  const shown=[...columns].filter(([k])=>!priceVendorScope||k==="vendor:"+priceVendorScope.id);
  if(priceVendorScope){const back=el("button","← All suppliers");back.type="button";back.onclick=()=>{priceVendorScope=null;$("admin-vendor-dataset").value="vendor_data";showVendorDataset("vendor_data");};tools.append(back);}
  const wrap=el("div"),table=el("table"),head=table.createTHead().insertRow(),body=table.createTBody();wrap.className="admin-directory directory-filter-table";wrap.append(table);container.append(wrap);
  for(const label of ["Product","Category",...shown.map(x=>x[1])]){const th=el("th",label);th.scope="col";head.append(th);}
  let busy=false;
  function draw(){
   body.replaceChildren();const q=search.value.trim().toLowerCase();
   for(const [id,group] of [...rows].sort(([a],[b])=>String(m.ingredientNames?.[a]||a).localeCompare(String(m.ingredientNames?.[b]||b)))){
    const name=m.ingredientNames?.[id]||"Unmatched product "+id,details=m.ingredientPriceDetails?.[id]||{};
    if(q&&![name,id,details.category,...shown.filter(([k])=>group.has(k)).map(x=>x[1])].join(" ").toLowerCase().includes(q))continue;
    if(priceVendorScope&&!shown.some(([k])=>group.has(k)))continue;
    const tr=body.insertRow();tr.insertCell().textContent=name;tr.insertCell().textContent=details.category||"—";
    for(const [sk] of shown){const td=tr.insertCell(),entries=group.get(sk)||[];
     if(!entries.length){td.textContent="—";continue;}
     if(entries.length>1){td.textContent="Review duplicate records";continue;}
     const {r,i}=entries[0],raw=r[col("net_price")],basis=r[col("price_basis")],pack=Number(details.packSize),number=raw===""||raw==null?NaN:Number(raw);
     const valid=Number.isFinite(number)&&number>=0&&(basis==="Single"||basis==="Pack"&&pack>0);
     const value=valid?(number/(basis==="Pack"?pack:1)).toFixed(2):"";
     const option=options.find(o=>supplierKey(o)===sk),source=r[col("Source")];
     if(!valid||!option||!(option.value===source||source==="Supplier"&&option.value==="Champers")||!datasetAllowed(m.dataset,"edit")){td.textContent=value===""?"Review price / pack":("£"+value);continue;}
     const field=el("input");field.type="number";field.min="0";field.step=".01";field.value=value;field.setAttribute("aria-label",name+" · "+option.label+" · unit price GBP");
     const save=el("button","Save");save.type="button";save.disabled=true;
     field.oninput=()=>{save.disabled=busy||field.value===value;};
     save.onclick=async()=>{if(busy)return;if(!/^\d+(?:\.\d{1,2})?$/.test(field.value)||Number(field.value)>1000000){status("Enter a valid price with up to two decimals.",true);return;}
      busy=true;save.disabled=true;field.disabled=true;
      try{await call(masterPath(m.dataset),"PATCH",{index:i+m.rowStart,expectedRevision:m.revision,changes:{net_price:Number(field.value),price_basis:"Single"}});await showDataset(m.dataset,container,true);status("Saved unit price.");}
      catch(e){status(e.message,true);busy=false;field.disabled=false;save.disabled=false;}
     };td.append(field,save);
    }
   }
  }
  search.value=searchText;search.oninput=draw;draw();
 }

 function renderDirectory(container,searchText){
  const m=currentEditor;if(m.dataset==="po_supplier_prices"&&legacyPriceView==="matrix")return renderLegacyPriceMatrix(container,searchText);
  const cols=m.dataset==="po_supplier_prices"?["Source","ingredient_id","net_price","price_basis","updated_at"]:m.lookup?[...directoryFields.contacts,"login","access",...(m.linkable?["proposal"]:[])]:directoryFields[m.dataset];
  if(!cols.length)cols.push(...m.headers.filter(k=>k!=="id").slice(0,6));
  container.replaceChildren();
  const search=makeToolbar(container);
  if(m.dataset==="po_supplier_prices"){const b=el("button","Unit price matrix");b.type="button";b.onclick=()=>{legacyPriceView="matrix";renderDirectory(container,search.value);};search.closest(".admin-edit-toolbar").append(b);}
  const wrap=el("div"),table=el("table"),head=table.createTHead().insertRow(),body=table.createTBody();
  wrap.className="admin-directory directory-filter-table";wrap.append(table);container.append(wrap);
  const filters=new Map(),labels={...directoryLabels,login:"Login profile",access:"Access level",proposal:"Proposals",Source:"Supplier",ingredient_id:"Product",net_price:"Net price (£)",price_basis:"Price basis",updated_at:"Updated"};
  for(const col of cols){
   const label=labels[col]||col,th=el("th"),details=el("details");details.className="directory-header-filter";
   const title=el("summary",label+" ▾"),popup=el("div");popup.className="directory-filter-popup";
   const input=el("input");input.type="search";input.placeholder="Search "+label;input.setAttribute("aria-label","Search "+label);
   const select=el("select");select.setAttribute("aria-label","Filter "+label);select.append(new Option("All",""),...[...new Set(m.rows.map(row=>String(directoryValue(m,row,col)||"")))].filter(Boolean).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).map(v=>new Option(v,v)));
   const clear=el("button","Clear");clear.type="button";
   const update=()=>{title.textContent=label+(input.value||select.value?" • ▾":" ▾");list();};
   input.oninput=update;select.onchange=()=>{update();details.open=false;};clear.onclick=()=>{input.value=select.value="";update();details.open=false;};
   popup.append(input,select,clear);details.append(title,popup);th.append(details);head.append(th);
   filters.set(col,v=>(!select.value||String(v)===select.value)&&String(v).toLowerCase().includes(input.value.trim().toLowerCase()));
  }
  head.append(el("th","Actions"));
  if(m.dataset==="vendor_data"){
   const tabs=el("nav");tabs.className="admin-subnav directory-tabs";tabs.setAttribute("aria-label","Supplier Records categories");
   for(const [value,title] of [["","All suppliers"],...SUPPLIER_GROUPS.map(x=>[x,x]),["review","Review / unclassified"]]){
    const b=el("button",title);b.type="button";b.setAttribute("aria-pressed",String(supplierGroup===value));b.onclick=()=>{supplierGroup=value;supplierSubcategory="";renderDirectory(container,search.value);};tabs.append(b);
   }
   const options=supplierGroup==="CCLG"?["","Linen only","All equipment"]:supplierGroup==="Event Supply"?["",...routingTypes.filter(x=>!["CCLG","LINEN","DRINKS","ICE","FURNITURE","Warehouse"].includes(x))]:[];
   if(options.length){const sub=el("select");sub.setAttribute("aria-label","Supplier subcategory");for(const v of options)sub.add(new Option(v||"All subcategories",v));sub.value=supplierSubcategory;sub.onchange=()=>{supplierSubcategory=sub.value;list();};tabs.append(sub);}
   search.closest(".admin-edit-toolbar").prepend(tabs);
  }
  if(m.dataset==="po_supplier_prices"&&priceVendorScope){
   const scope=priceVendorScope,back=el("button","← Suppliers"),heading=el("strong",scope.label+" · Price list");back.type="button";back.onclick=()=>{priceVendorScope=null;$("admin-vendor-dataset").value="vendor_data";showVendorDataset("vendor_data");};
   const bar=el("div");bar.className="supplier-price-scope";bar.append(back,heading);container.prepend(bar);
  }
  const inline=m.dataset==="contacts"&&datasetAllowed("contacts","edit")?teamGrid({wrap,head,body,m,cols,labels,roles:teamRoles,modes:COMMUNICATION_MODES,save:async operations=>{
   await call(masterPath(m.dataset),"POST",{operation:"batch",expectedRevision:m.revision,operations});
   await showDataset(m.dataset,container);status("Team changes saved.");
  }}):null;
  const rowPanel=(idx,hidden=false)=>{
   const tr=body.insertRow(),cell=tr.insertCell(),panel=el("div");
   cell.colSpan=cols.length+1+Number(!!inline);panel.className="admin-edit-form";panel.dataset.editIndex=idx;tr.hidden=hidden;cell.append(panel);
  };
  const list=()=>{
   body.replaceChildren();
   inline?.reset();rowPanel(-1,true);
   const query=search.value.trim().toLowerCase();
   let found=0;
   m.rows.forEach((row,i)=>{
    if(!Array.isArray(row))return;
    const values=cols.map(col=>directoryValue(m,row,col));
    if(m.dataset==="vendor_data"&&!supplierRecordMatches(directoryValue(m,row,"planning_types"),supplierGroup,supplierSubcategory))return;
    if(m.dataset==="po_supplier_prices"&&priceVendorScope){const vendor=String(row[m.headers.indexOf("vendor_id")]||"");const source=row[m.headers.indexOf("Source")];const option=m.priceSuppliers?.find(o=>o.value===source);if((vendor||option?.vendorId)!==priceVendorScope.id)return;}
    if(cols.some((col,j)=>!filters.get(col)(values[j])))return;
    if(query&&![...row,...values].some(value=>String(value??"").toLowerCase().includes(query)))return;
    found++;
    const tr=body.insertRow();
    for(let j=0;j<values.length;j++){const cell=tr.insertCell(),value=values[j];if(cols[j]==="whatsapp"){const link=whatsappAnchor(document,value,values[0]);if(link)cell.append(link);else cell.textContent="—";}else cell.textContent=value||"—";}
    const actions=tr.insertCell(),editButton=el("button","Edit");
    editButton.className="secondary";editButton.type="button";
    editButton.hidden=!datasetAllowed(m.dataset,"edit")&&!datasetAllowed(m.dataset,"delete");
    editButton.setAttribute("aria-label","Edit "+values[0]);if(m.dataset==="vendor_data"){editButton.textContent="✎ Edit";editButton.classList.add("supplier-record-action");}
    editButton.addEventListener("click",()=>showEditForm(i,false));
    actions.append(editButton);
    if(m.lookup){
     const entry=m.lookup(row[m.headers.indexOf("id")]);
     const settings=async u=>{
      await showTab("users");
      if(!u){const form=$("new-user-form");form.closest("details").open=true;form.scrollIntoView();form.elements.username.focus();return}
      const button=Array.from($("users-body").querySelectorAll("button")).find(b=>b.getAttribute("aria-label")==="Edit account "+u.username);
      if(button){button.scrollIntoView({block:"center"});button.click()}
     };
     const toggle=el("button","Access");toggle.type="button";toggle.className="secondary";
     toggle.onclick=()=>{
      if(!m.linkable)return settings(entry.user);
      const old=actions.querySelector("div");if(old){old.remove();return}
      const root=el("div");actions.append(root);
      teamControls({root,entry,users:m.users,settings,el,report:status,save:async payload=>{
       await call("/api/admin/team-logins","POST",payload);
       await showDataset("contacts",container);status("Team login updated.");
      }});
     };
     actions.append(toggle);
    }
    if(m.dataset==="vendor_data"&&datasetAllowed("po_supplier_prices")){const price=el("button","£ Prices");price.type="button";price.className="secondary";price.setAttribute("aria-label","Price list for "+values[0]);price.onclick=()=>{legacyPriceView="matrix";priceVendorScope={id:String(row[m.headers.indexOf("id")]).replace(/\.0+$/,""),label:values[0]};$("admin-vendor-dataset").value="po_supplier_prices";showVendorDataset("po_supplier_prices");};actions.append(price);}
    inline?.row(tr,row,i,editButton);rowPanel(i,true);
   });
   if(!found){const cell=body.insertRow().insertCell();cell.colSpan=cols.length+1;cell.textContent="No matching records.";}
  };
  search.value=searchText;
  search.addEventListener("input",list);
  list();
 }
 function renderMaster(container,searchText=""){
  if(!currentEditor||currentEditor.container!==container)return;
  const m=currentEditor;
  if(m.dataset==="ingredients")return productsUI.renderProductCatalog({m,container,query:m.reviewIds?.length?"":searchText,reviewIds:m.reviewIds||[],toolbar:makeToolbar,
   mayAdd:datasetAllowed(m.dataset,"add"),mayEdit:datasetAllowed(m.dataset,"edit"),mayMatch:getProfile()?.role==="Admin",
   batch:async operations=>{
    const ids=[...new Set(operations.map(op=>String(m.rows[op.index-m.rowStart]?.[m.headers.indexOf("id")]??"").replace(/\.0+$/,"")).filter(Boolean))];
    await call(masterPath("ingredients"),"POST",{operation:"batch",expectedRevision:m.revision,operations});
    const fresh=await showDataset("ingredients",container,false,ids);
    if(!fresh||fresh.revision<=m.revision)throw Error("Changes were saved but the refreshed master could not be verified. Refresh Products and check D1 before editing again.");
    status("Saved "+operations.length+" products · D1 revision "+fresh.revision+". Showing the updated records below.");
   },
   openOffers:allowed("supplierCatalogue")?p=>showProductView("supplier",p).catch(e=>status(e.message,true)):null,
   edit:i=>showEditForm(i,false),add:seed=>showEditForm(-1,true,seed),match:(ref,id)=>productsUI.showProductMatch(m,ref,id,async(reference,productId)=>{
    try{await call("/api/planning/warehouse-catalog","PATCH",{expectedRevision:m.productAvailability.planningRevision,reference,productId});
     await showDataset("ingredients",container);status("Warehouse reference matched. PO routing is unchanged.");}
    catch(e){status("Warehouse match failed: "+e.message,true);}
   })});
  if(m.dataset==="venue"){container.replaceChildren();const b=el("button","Open Venue");b.type="button";b.onclick=()=>$("open-venues")?.click();container.append(b);return;}
  if(directoryFields[currentEditor.dataset]||["po_supplier_prices"].includes(currentEditor.dataset))return renderDirectory(container,searchText);
  container.replaceChildren();
  const search=makeToolbar(container),results=el("div");results.className="admin-list";
  const editPanel=el("div");editPanel.className="admin-edit-form";editPanel.id="admin-current-edit";
  container.append(results,editPanel);
  const rows=currentEditor.rows;
  const renderList=query=>{
   results.replaceChildren();let displayed=0,total=0;
   for(let i=0;i<rows.length;i++){
    const rec=rows[i];if(!Array.isArray(rec)||(currentEditor.dataset==="recipe"&&!String(rec[1]||"").trim())||(currentEditor.dataset==="po_settings"&&rec[0]==="Tables_Per_Guests"))continue;
    const description=currentEditor.dataset==="recipe"?String(rec[0])+" "+String(rec[1]):String(rec.join(" "));
    if(!description.toLowerCase().includes(query.toLowerCase()))continue;
    total++;if(displayed++>=160)continue;
    const meta=displayRow(currentEditor.dataset,rec,i),line=el("div");line.className="admin-item-line";
    const title=el("strong",currentEditor.dataset==="recipe"?meta.description:shortText(meta.description,65));
    if(currentEditor.dataset==="recipe")title.title=meta.description;
    line.append(el("span",shortText(meta.key,18)),title,el("small",shortText(meta.detail,75)));
    const edit=el("button","Edit");edit.className="secondary";edit.type="button";edit.hidden=!datasetAllowed(currentEditor.dataset,"edit")&&!datasetAllowed(currentEditor.dataset,"delete");edit.addEventListener("click",()=>showEditForm(i,false));
    line.append(edit);
    if(currentEditor.dataset==="recipe"){
     const photo=el("button","Image");photo.className="secondary";photo.type="button";photo.hidden=!allowed("recipes","edit")&&!allowed("recipes","delete");
     photo.setAttribute("aria-label","Image for "+rec[1]);photo.addEventListener("click",()=>showRecipeImage(i));
     line.append(photo);
    }
    results.append(line);
   }
   if(!total)results.append(el("p","No matching rows."));
   if(total>160)results.append(el("p","Showing 160 of "+total+" items. Narrow the search to edit others."));
  };
  search.value=searchText;search.addEventListener("input",()=>renderList(search.value));
  renderList(searchText);
 }
 async function uploadData(file){
  if(!file||!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>8000000)throw Error("Choose a JPG, PNG or WebP image under 8 MB.");
  const bitmap=await createImageBitmap(file),scale=Math.min(1,320/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const context=canvas.getContext("2d");context.fillStyle="#ffffff";context.fillRect(0,0,canvas.width,canvas.height);
  context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  for(const quality of [.85,.7,.55,.4,.25]){
   const result=canvas.toDataURL("image/jpeg",quality);
   if(result.length<=52000)return result;
  }
  throw Error("This photo could not be made small enough. Try a smaller image.");
 }
 async function showRecipeImage(index){
  const m=currentEditor,row=m?.rows[index];if(!row)return;
  const panel=m.container.querySelector(".admin-edit-form");panel.replaceChildren(el("h4","Recipe image · "+row[1]));
  const statusLine=el("p","Loading saved image…");statusLine.className="po-hint";panel.append(statusLine);
  panel.scrollIntoView({block:"nearest"});
  const digest=row.flatMap((qty,i)=>i>1&&m.headers[i]&&Number(qty)>0?[[String(m.headers[i]).replace(/\.0+$/,""),Number(qty)]]:[])
   .sort((a,b)=>a[0].localeCompare(b[0])||a[1]-b[1]).map(x=>x.join(":")).join(",");
  let photo;
  try{const doc=await call("/api/catalog/recipes?management=1");photo=doc.items.find(x=>x.name===row[1])?.photo;}catch(e){statusLine.textContent=e.message;}
  if(!statusLine.isConnected||currentEditor!==m)return;
  statusLine.textContent=photo?(photo.reference?"Matched reference photo":photo.illustration?"AI serving illustration":"Your uploaded photo"):"No image assigned";
  const img=el("img");img.className="admin-recipe-photo";img.alt="Recipe image preview";img.hidden=!photo;if(photo)img.src=photo.path;
  const label=el("label","Upload recipe photo (JPG, PNG or WebP)"),file=el("input");file.type="file";file.accept="image/jpeg,image/png,image/webp";label.append(file);
  const buttons=el("div");buttons.className="admin-form-actions";
  const save=el("button","Save image"),hide=el("button","Hide image"),revert=el("button","Use default image"),close=el("button","Close");
  for(const [button,action] of [[save,"upload"],[hide,"hide"],[revert,"reference"]]){
   button.type="button";button.className=action==="upload"?"":"secondary";button.hidden=!allowed("recipes",action==="hide"?"delete":"edit");
   button.addEventListener("click",async()=>{
    button.disabled=true;
    try{
     const data=action==="upload"?await uploadData(file.files[0]):undefined;
     await call("/api/admin/studio/recipe-image","POST",{name:String(row[1]),action,data,fingerprint:digest});
     onRecipesChanged();await showRecipeImage(index);if(panel.isConnected&&currentEditor===m)saveNotice($("admin-status"),{anchor:panel.querySelector(".admin-form-actions button")});
    }catch(e){status("Could not save recipe image: "+e.message,true);}
    finally{button.disabled=false;}
   });buttons.append(button);
  }
  file.addEventListener("change",async()=>{try{img.src=await uploadData(file.files[0]);img.hidden=false;}catch(e){status(e.message,true);}});
  close.type="button";close.className="secondary";close.addEventListener("click",()=>panel.replaceChildren());buttons.append(close);
  label.hidden=!allowed("recipes","edit");panel.append(img,label,buttons);
 }
 function showEditForm(index,isNew,seed={}){
  const m=currentEditor;if(!m)return;
  const inline=!!directoryFields[m.dataset]||["venue","po_supplier_prices"].includes(m.dataset);
  const p=inline?m.container.querySelector('[data-edit-index="'+index+'"]'):m.container.querySelector(".admin-edit-form");
  if(!p)return;
  if(inline){
   for(const panel of m.container.querySelectorAll("[data-edit-index]")){panel.replaceChildren();panel.closest("tr").hidden=panel!==p;}
  }
  const close=()=>{p.replaceChildren();if(inline)p.closest("tr").hidden=true;};
  p.replaceChildren();
  const row=isNew?m.headers.map(()=>""):[...m.rows[index]];
  const ref=seed.ref,preset=m.dataset==="ingredients"?productsUI.productPreset(seed):{};
  const absoluteIndex=index+m.rowStart;
  const heading=el("h4",(isNew?"Add":"Edit")+" "+(codeLabel[m.dataset]||m.dataset)+" · "+(isNew?"new":displayRow(m.dataset,row,index).description));
  const fields=el("div");fields.className="admin-fields";

  const inputs=new Map();
  let recipeAdded=null,routingInput=null,locations=null,categoryNewInput=null;
  const productName=j=>m.ingredientNames?.[String(m.headers[j]).replace(/\.0+$/,"")]||m.ingredientLabels?.[j]||"Unnamed product";
  if(m.dataset==="recipe"&&!isNew){
   for(const [field,pos] of [["Category",0],["Drink name",1]]){
    const {label,input}=makeInput(field,row[pos]);inputs.set(String(pos),input);fields.append(label);
   }
   const ingredientRows=[...row.entries()].filter(([j,value])=>j>=2&&m.headers[j]&&Number(value)>0);
   for(const [j,value] of ingredientRows){
    const field=productName(j)+" (qty per drink)";
    const {label,input}=makeInput(field,value,{type:"number"});
    inputs.set(String(j),input);fields.append(label);
   }
   const listLabel=el("label","Add ingredient");
   const sel=document.createElement("select");sel.id="admin-add-recipe-ingredient";
   const empty=el("option","Choose a product");empty.value="";sel.append(empty);
   for(let j=2;j<m.headers.length;j++)if(/^\d+(?:\.0+)?$/.test(m.headers[j])&&(!row[j]||Number(row[j])===0)){
    const opt=el("option",productName(j));opt.value=String(j);sel.append(opt);
   }
   const findProduct=el("input");findProduct.type="search";findProduct.placeholder="Search products";findProduct.setAttribute("aria-label","Search recipe ingredients");
   findProduct.oninput=()=>{const q=findProduct.value.trim().toLowerCase();for(const o of sel.options)o.hidden=!!o.value&&!o.textContent.toLowerCase().includes(q);if(sel.selectedOptions[0]?.hidden)sel.value="";};
   listLabel.append(sel);fields.append(findProduct,listLabel);
   const q=makeInput("New ingredient quantity","",{type:"number"});q.input.id="admin-new-recipe-qty";fields.append(q.label);
   recipeAdded={sel,qty:q.input};
  }else if(m.dataset==="recipe"&&isNew){
   for(const name of ["category","name"]){const f=makeInput(name,"");inputs.set(name,f.input);fields.append(f.label);}
  }else{
   let editable=isNew?m.headers.filter(name=>!(["ingredients","vendor_data","contacts","venue"].includes(m.dataset)&&name==="id")):editableFields(m.dataset,m.headers);
   if(m.dataset==="ingredients"){
     const candidate={item:row[m.headers.indexOf("item")]||"",category:row[m.headers.indexOf("category")]||""};
     // New products use the same editor for all categories. Inventory stays optional.
     const eligible=isNew||/unit list|accessor|equipment|glass|crockery|cutlery|utensil|tableware|linen|furniture/i.test(String(candidate.category))||
       /thali|katori|ramekin|remiken|bowls?|glasses|plates?|tubs?|trays?|jugs?|flasks?|urns?|trolleys|chairs?/i.test(String(candidate.item));
     editable=editable.filter(name=>name!=="Source"&&EDITABLE.ingredients.includes(name)&&(name!=="unit_inventory_qty"||eligible));
    }
   if(m.dataset==="venue"&&getProfile()?.role==="Admin")editable=editable.filter(name=>!["hire_type","hall_name","cclg","ice","linen","cutlery","crockery","glassware","cloakroom","furniture","chairs","tables","hot_water"].includes(name)&&!name.startsWith("facility:"));
   for(const name of editable){
    if(m.dataset==="vendor_data"&&name==="planning_types"){
     const typeSet=el("fieldset");typeSet.className="admin-routing-types";typeSet.append(el("legend","Supplier categories · select all applicable"));
     const prior=directoryValue(m,row,name).split(" · ");
     const checkboxes=routingTypes.map(type=>{
      const label=el("label",type),check=el("input");check.type="checkbox";check.value=type;check.checked=prior.includes(type);
      label.prepend(check);typeSet.append(label);return check;
     });
     routingInput={checkboxes,initial:checkboxes.filter(c=>c.checked).map(c=>c.value).join("|")};
     fields.append(typeSet);continue;
    }
    if(["vendor_data","contacts"].includes(m.dataset)&&["communication_mode","whatsapp_opt_in"].includes(name)){
     const label=el("label",directoryLabels[name]),select=el("select"),choices=name==="communication_mode"?COMMUNICATION_MODES:["No","Yes"];
     for(const choice of choices)select.add(new Option(choice,choice));
     select.value=row[m.headers.indexOf(name)]||choices[0];label.append(select);inputs.set(name,select);fields.append(label);continue;
    }
    if(m.dataset==="contacts"&&name==="team_role"){
     const label=el("label","Role"),select=el("select");
     for(const choice of ["",...teamRoles])select.append(new Option(choice==="Planner"?"Co-Ordinator":choice||"Not set",choice));
     select.value=row[m.headers.indexOf(name)]||"";
     label.append(select);inputs.set(name,select);fields.append(label);continue;
    }
    const raw=isNew?preset[name]??"":row[m.headers.indexOf(name)]??"";
    const value=m.dataset==="contacts"&&name==="phone"?String(raw).replace(/^(7[0-9]{9})(?:\.0+)?$/,"0$1"):["unit_price","net_price"].includes(name)?masterPriceInputValue(raw):raw;
    if(name==="700"&&m.headers.indexOf(name)<0){
     // Show extrapolation as an editable proposed anchor, but do not save unless changed.
     const p600=Number(row[m.headers.indexOf("600")]||0);const preview=(p600*700/600).toFixed(3);
     const f=makeInput("700 (projected)",preview,{type:"number"});f.input.dataset.column="700";f.input.dataset.auto700=preview;inputs.set(name,f.input);fields.append(f.label);
    }else{
     const f=makeInput(m.dataset==="ingredients"&&name==="unit_inventory_qty"?"Raga-Unit stock (pieces · optional)":
      m.dataset==="ingredients"&&name==="item"?"Product / variety name":m.dataset==="ingredients"&&name==="case size"?"Units per pack / glasses per crate":directoryLabels[name]||name,value,
      name==="unit_inventory_qty"?{type:"number"}:{}); 
      if(seed.beerKeg&&["unit_price","Bottle Size"].includes(name)){f.input.required=true;f.input.type="number";f.input.min="0.01";f.input.step="any";}
      if(["unit_price","net_price"].includes(name)){f.input.step="0.01";f.input.addEventListener("blur",()=>{if(f.input.value!==""&&Number.isFinite(Number(f.input.value)))f.input.value=Number(f.input.value).toFixed(2);});}
      if(name==="unit_inventory_qty"){
       f.input.min="0";f.input.step="1";f.input.max="1000000";f.input.placeholder="Blank = no shortage check";
       f.label.append(el("small","Leave blank to suppress equipment shortages. 0 = none available."));
      }
      if(m.dataset==="ingredients"&&name==="item")f.input.placeholder="Enter product / variety name";
     if(name==="mail_group"){
      f.input.maxLength=2000;f.input.placeholder="orders@example.com; ops@example.com";f.input.setAttribute("aria-label","PO mail group");
      f.label.append(el("small","Separate To addresses with commas or semicolons."));
     }
     const choices=m.dataset==="po_supplier_prices"&&name==="ingredient_id"?Object.keys(m.ingredientNames||{}):name==="team_status"?["Active","Inactive"]:(m.dataset==="ingredients"&&name==="category")?
      [...new Set([...m.rows.map(record=>record[m.headers.indexOf("category")]),...(ref?.category?[ref.category]:[]),...(seed.beerKeg?["Beer Keg"]:[])].filter(Boolean))].sort((a,b)=>a.localeCompare(b)):
      (["ingredients","po_supplier_prices"].includes(m.dataset)&&name==="price_basis")?["Single","Pack"]:
      name==="Source"&&m.dataset==="po_supplier_prices"?(m.priceSuppliers||[]).map(o=>o.value):(m.dataset==="ingredients"&&name==="Source")?["Supplier","Majestics","Unit"]:null;
     if(choices){
      const select=el("select");

      if(name==="price_basis")f.label.firstChild.textContent="Price is per";
      for(const choice of choices)select.append(new Option(m.dataset==="po_supplier_prices"&&name==="ingredient_id"?(m.ingredientNames?.[choice]||"Unmatched product"):name==="price_basis"?(choice==="Single"?"Single bottle / item":"Pack / case"):name==="Source"&&m.dataset==="po_supplier_prices"?(m.priceSuppliers||[]).find(o=>o.value===choice)?.label||choice:name==="Source"&&choice==="Supplier"?"Champers":name==="Source"&&choice==="Unit"?"Raga-Unit":choice,choice));
      if(m.dataset==="ingredients"&&isNew&&(name==="category"||name==="Source")){
       select.prepend(new Option(name==="Source"?"Choose PO source":"Choose a product category",""));select.required=true;
      }
      if(m.dataset==="po_supplier_prices"&&name==="Source"){select.prepend(new Option("Choose supplier",""));select.required=true;if(!isNew&&value&&!choices.includes(value))select.append(new Option(value+" · historical",value));select.value=isNew?(m.priceSuppliers?.find(o=>o.vendorId===priceVendorScope?.id)?.value||""):value;}else select.value=choices.includes(value)?value:select.required?"":name==="price_basis"?"Pack":name==="Source"?"Supplier":choices[0]||"";
      if(m.dataset==="ingredients"&&name==="category"){
        select.append(new Option("+ Add new category…","__new__"));
        categoryNewInput=el("input");categoryNewInput.type="text";categoryNewInput.maxLength=80;
        categoryNewInput.placeholder="New category name";categoryNewInput.hidden=true;
        select.addEventListener("change",()=>{
         const adding=select.value==="__new__";
         categoryNewInput.hidden=!adding;categoryNewInput.required=adding;
         if(adding)categoryNewInput.focus();
        });
        f.label.append(categoryNewInput);
       }
       f.input.replaceWith(select);f.input=select;
     }
     inputs.set(name,f.input);fields.append(f.label);
    }
   }
  }
  if(m.dataset==="ingredients"){
   locations=productsUI.productLocationEditor(m,row[m.headers.indexOf("id")],isNew,seed.warehouse);
   fields.append(locations.fieldset);
   if(isNew)locations.fieldset.append(el("small","⚠ Leave all unchecked if availability is unconfirmed. Assign a supplier before ordering."));
  }
  const buttons=el("div");buttons.className="admin-form-actions";
  const save=el("button","Save changes");save.type="button";
  const writable=datasetAllowed(m.dataset,isNew?"add":"edit");save.hidden=!writable;
  if(!writable)for(const field of fields.querySelectorAll("input,select,textarea"))field.disabled=true;
  save.addEventListener("click",async()=>{
   const incomplete=[...fields.querySelectorAll("[required]")].find(field=>!field.checkValidity());
   if(incomplete){incomplete.reportValidity();return;}
   const changes={};
   for(const [name,input] of inputs){
    const original=!isNew&&m.dataset==="recipe"?row[Number(name)]:
      !isNew?row[m.headers.indexOf(name)]:undefined;
    if(!isNew&&name==="700"&&input.dataset.auto700===input.value)continue;
    let entered=m.dataset==="ingredients"&&name==="category"&&input.value==="__new__"?categoryNewInput?.value.trim()||"":input.value;
    if(name==="whatsapp"){entered=normalizeWhatsApp(entered);if(entered===null){status("Enter a UK mobile or international WhatsApp number, e.g. +447700900123.",true);input.focus();return;}}
     if(m.dataset==="ingredients"&&name==="category"&&!entered)throw Error("Choose or enter a product category.");
     if(isNew||masterFieldChanged(name,original,entered))changes[name]=entered;
   }
   if(recipeAdded?.sel.value&&recipeAdded.qty.value!=="")changes[recipeAdded.sel.value]=recipeAdded.qty.value;
   if(routingInput){
    const value=routingInput.checkboxes.filter(c=>c.checked).map(c=>c.value).join("|");
    if(isNew||value!==routingInput.initial)changes.planning_types=value||"-";
   }
   if(locations&&(isNew||locations.value()!==locations.initial))changes.available_locations=locations.value();
   if(locations&&isNew){
    const keys=JSON.parse(changes.available_locations);
    // Legacy classification only. Actual PO options come from available_locations.
    const vendor=m.productAvailability?.columns?.find(c=>keys.includes(c.key)&&c.key.startsWith("vendor:"));
    changes.Source=!keys.length?"Supplier":vendor?(/^majestics?$/i.test(vendor.name.trim())?"Majestics":"Supplier"):"Unit";
   }
   if(!isNew&&!Object.keys(changes).length)return status("No unsaved changes.");
   save.disabled=true;
   try{
    let body;
    if(isNew&&m.dataset==="recipe")body={operation:"add",expectedRevision:m.revision,category:changes.category,name:changes.name};
    else if(isNew)body={operation:"add",expectedRevision:m.revision,values:changes,...(seed.beerKeg?{beerKeg:seed.beerKeg}:{})};
    else body={index:absoluteIndex,changes,expectedRevision:m.revision};
    const method=isNew?"POST":"PATCH";
    const find=m.container.querySelector(".admin-find input")?.value||"";
    await call(masterPath(m.dataset),method,body);
    if(m.dataset==="vendor_data"&&typeof BroadcastChannel==="function"){const channel=new BroadcastChannel("ragasaan-workspace-updates");channel.postMessage("supplier-master-saved");channel.close();}
    if(m.dataset==="recipe")onRecipesChanged();
    const editedId=m.dataset==="ingredients"&&!isNew?String(row[m.headers.indexOf("id")]??"").replace(/\.0+$/,""):"";
    const fresh=await showDataset(m.dataset,m.container,false,editedId?[editedId]:[]);
    if(!fresh){status("Saved to D1, but Products could not be refreshed. Reload before editing again.",true);return;}
    if(!editedId&&find&&m.container.querySelector(".admin-find input")){
     m.container.querySelector(".admin-find input").value=find;
     m.container.querySelector(".admin-find input").dispatchEvent(new Event("input"));
    }
    if(activeTab==="formulas")await refreshGrid();
    status(syncMessage);
   }catch(e){status("Save failed: "+(e.message==="DUPLICATE_WAREHOUSE_PRODUCT"?"That warehouse product already exists. Match to the existing product.":e.message),true);}finally{save.disabled=false;}
  });
  const cancel=el("button","Cancel");cancel.type="button";cancel.className="secondary";cancel.addEventListener("click",close);
  buttons.append(save,cancel);
  if(!isNew&&ALLOW_DELETE.has(m.dataset)&&datasetAllowed(m.dataset,"delete")){
   const del=el("button","Delete item");del.type="button";del.className="secondary";
   del.addEventListener("click",async()=>{
    if(!window.confirm("Delete this row from the live master? This cannot be undone except from a backup."))return;
    try{await call(masterPath(m.dataset),"POST",{operation:"delete",index:absoluteIndex,expectedRevision:m.revision});if(m.dataset==="recipe")onRecipesChanged();if(["venue","vendor_data"].includes(m.dataset))await showVendorDataset(m.dataset);else await showDataset(m.dataset,m.container);status("Deleted from live D1. GitHub JSON publishes automatically.");}
    catch(e){status("Delete failed: "+e.message,true);}
   });buttons.append(del);
  }
  p.append(heading,fields,buttons);p.scrollIntoView({behavior:"smooth",block:"nearest"});
 }
 async function refreshGrid(){
  if(["matrix","alcmatrix"].includes(formulaGroup))return refreshDrinkMatrix();
  const serial=++formulaRequest;
  const params=new URLSearchParams({includeMissing:"1",meal:$("admin-formula-meal").value,soft:$("admin-formula-soft").value,mixer:$("admin-formula-mixer").value,service:$("admin-formula-service").value||"Bar"});
  try{
   const [doc,matrix]=await Promise.all([call("/api/admin/studio/grid?"+params.toString()),formulaGroup==="alcohol"?fetchMaster("po_alcohol_matrix"):Promise.resolve(null)]);
   if(serial!==formulaRequest)return;
   latestGuide=doc;formulaRevision=matrix?.revision||0;latestGuide.matrix=matrix;
   $("admin-hybrid-designer").hidden=true;
   const dropdown=$("admin-formula-category"),selected=dropdown.value;
   const categories=[...new Set(doc.rows.filter(r=>formulaGroup==="alcohol"?r.group==="alcohol":r.group!=="alcohol"||r.ruleIds?.length||r.hybridMethod).map(r=>formulaCategory(r)))];
   dropdown.replaceChildren();
   const all=el("option","All categories");all.value="";dropdown.append(all);
   for(const category of categories){const opt=el("option",category);opt.value=category;dropdown.append(opt);}
   dropdown.value=categories.includes(selected)?selected:"";
   renderGuide();
   $("admin-formula-note").textContent=formulaGroup==="alcohol"?"Filter by service or category. To add a guide, select the specific service first. Bands use the stated guide unit.":formulaGroup==="category"?"Browse products grouped by category. The session filter tells you which meal’s rule you’re editing.":"Choose a meal to see its configured rules. Choose Not configured under Rule type to find products without a meal rule.";
   if(doc.issues.length)status("Projection warnings: "+doc.issues.slice(0,4).join("; "),true);
  }catch(e){status("Could not calculate 100–700 guide: "+e.message,true);}
 }
 const bands=[100,200,300,400,500,600,700];
 $("admin-matrix-pax").replaceChildren(...bands.map(v=>new Option(String(v),String(v))));$("admin-matrix-pax").value="200";
 const isDrinkMatrix=()=>["matrix","alcmatrix"].includes(formulaGroup);
 const indexedMaster=m=>m.rows.map((row,i)=>({index:i+m.rowStart,fields:Object.fromEntries(m.headers.map((key,j)=>[key,row[j]]))}));
 async function refreshDrinkMatrix(){
  if(drinkSaving)return;
  if(drinkEdits.size&&!confirm("Discard unsaved formula changes and reload?"))return;
  const serial=++formulaRequest,mode=formulaGroup,alcohol=mode==="alcmatrix";
  drinkEdits.clear();drinkMatrix=null;$("admin-formula-grid-body").replaceChildren();$("admin-hybrid-designer").hidden=true;
  try{
   const master=await fetchMaster(alcohol?"po_alcohol_matrix":"po_rules");
   const docs=alcohol?[]:await Promise.all(["Breakfast","Lunch","Dinner"].map(meal=>call("/api/admin/studio/grid?"+new URLSearchParams({includeMissing:"1",meal,soft:$("admin-formula-soft").value,mixer:$("admin-formula-mixer").value,service:"Bar"}))));
   if(serial!==formulaRequest||mode!==formulaGroup)return;
   drinkMatrix={master,docs,records:indexedMaster(master),alcohol};
   const cats=[...new Set(alcohol?drinkMatrix.records.map(x=>x.fields.category):docs.flatMap(d=>d.rows.filter(r=>r.group!=="alcohol").map(r=>r.category)))].filter(Boolean).sort();
   const category=$("admin-formula-category"),prior=category.value;category.replaceChildren(new Option("All categories",""),...cats.map(x=>new Option(x,x)));category.value=cats.includes(prior)?prior:"";
   drawDrinkMatrix();
  }catch(e){if(serial===formulaRequest)status("Could not load formula matrix: "+e.message,true);}
 }
 function drawDrinkMatrix(){
  const target=$("admin-formula-grid-body");target.replaceChildren();if(!drinkMatrix)return;
  const {records,docs,alcohol}=drinkMatrix,pax=$("admin-matrix-pax").value,search=$("admin-formula-search").value.toLowerCase(),category=$("admin-formula-category").value;
  const cols=alcohol?[...new Set(records.map(r=>r.fields.service).filter(Boolean))]:docs.map(d=>d.meal);
  $("admin-formula-columns").replaceChildren(...[alcohol?"Category / product guide":"Product",...cols].map(x=>el("th",x)));
  const match=(cat,label)=>(!category||cat===category)&&[cat,label].join(" ").toLowerCase().includes(search);
  const editable=allowed("formulas","edit");
  function cell(tr,record,field,label,detail,numeric=false,create=null){
   const td=el("td");tr.append(td);
   if(!record&&!create){td.append(el("strong",numeric?label:detail.startsWith("No guide")?"No saved rule":"Open detailed rules"),el("br"),el("small",detail.replace("No guide · ","").replace("No estimate — not zero","Quantity unavailable")));if(!numeric)td.classList.add("formula-needs-review");return;}
   if(create){
    const key="new:"+create.rule_id,input=el("input");input.className="admin-matrix-cell";input.type="text";input.placeholder="Enter formula";input.setAttribute("aria-label",label+" · new individual-unit formula");input.value=drinkEdits.get(key)?.values?.formula||"";
    input.oninput=()=>{const formula=input.value.trim();if(formula)drinkEdits.set(key,{values:{...create,formula}});else drinkEdits.delete(key);td.dataset.changed=String(drinkEdits.has(key));$("admin-matrix-save").disabled=!drinkEdits.size||drinkSaving;};
    td.classList.add("formula-needs-review");td.dataset.changed=String(drinkEdits.has(key));td.append(input,el("small","No rule · new formula returns individual items"));describeDrink(td,input);drinkRuleBuilder(td,input);return;
   }
   const key=record.index+":"+field,input=el("input");input.className="admin-matrix-cell";input.type=numeric?"number":"text";if(numeric){input.min="0";input.step="any";}
   input.value=drinkEdits.has(key)?String(drinkEdits.get(key).value):String(record.fields[field]??"");input.disabled=!editable;input.setAttribute("aria-label",label);
   input.oninput=()=>{const value=numeric?(input.value===""?"":Number(input.value)):input.value.trim();if(String(value)===String(record.fields[field]??""))drinkEdits.delete(key);else drinkEdits.set(key,{index:record.index,field,value});td.dataset.changed=String(drinkEdits.has(key));$("admin-matrix-save").disabled=!drinkEdits.size||drinkSaving;};
   td.dataset.changed=String(drinkEdits.has(key));td.append(input,el("small",detail));if(!numeric){describeDrink(td,input);if(editable)drinkRuleBuilder(td,input);}else{const hint=td.querySelector("small"),prior=input.oninput;input.oninput=()=>{prior();hint.textContent=detail+" · refresh to see saved totals"};}
  }
  let count=0;
  if(alcohol){
   // Preserve distinct guide codes when more than one record shares a service.
   const groups=new Map();for(const rec of records){const f=rec.fields,key=JSON.stringify([f.category,String(f.ingredient_id||"")]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(rec);}
   for(const rs of groups.values()){
    const f=rs[0].fields,label=f.category+(f.ingredient_id?" · Product "+f.ingredient_id:"");if(!match(f.category,label))continue;
    const tr=el("tr");tr.append(el("th",label));
    for(const service of cols){const matching=rs.filter(r=>r.fields.service===service);if(matching.length===1){const r=matching[0];cell(tr,r,pax,label+" · "+service+" · "+pax+" PAX",(r.fields.guide_unit||"Guide units")+" · "+r.fields.bottles_per_guide_unit+" bottles per unit · "+(String(r.fields[pax]??"").trim()&&Number(r.fields.bottles_per_guide_unit)>0?Number(r.fields[pax])*Number(r.fields.bottles_per_guide_unit):"—")+" bottles",true);}else cell(tr,null,pax,matching.length?"Multiple guides":"—",matching.length?"Use full guest-band guide":"Add in full guide");}
    target.append(tr);count++;
   }
  }else{
   const all=new Map();for(const d of docs)for(const row of d.rows)if(row.group!=="alcohol"&&!all.has(row.id))all.set(row.id,row);
   const sorted=[...all.values()].sort((a,b)=>a.category.localeCompare(b.category)||a.name.localeCompare(b.name));
   let prior="";for(const row of sorted){if(!match(row.category,row.name+" "+row.id))continue;
    if(prior!==row.category){const group=el("tr"),th=el("th",row.category);th.colSpan=cols.length+1;group.className="admin-category-heading";group.append(th);target.append(group);prior=row.category;}
    const tr=el("tr");tr.append(el("th",row.name+" · "+row.id));
    for(const d of docs){const r=d.rows.find(x=>x.id===row.id),ids=r?.ruleIds||[],record=ids.length===1&&!r.hybridMethod?records.find(x=>String(x.fields.rule_id)===String(ids[0])):null;
     const qty=r?.quantity?.[pax],detail=(qty==null?"No estimate — not zero":"For "+pax+" guests: "+qty+" "+r.unit+" (saved)")+(record?" · "+(record.fields.quantity_basis==="Individual"?"rule counts individual items":"rule counts purchase units"):"");
     // A missing projection can mean an inactive, alternate-package or inherited rule. Do not duplicate it.
     const raw=String(row.rawCategory||"").toLowerCase(),group=raw==="water"?"Water":raw==="juices"||raw==="juice"?"Juices":"";
     const hasExisting=records.some(x=>String(x.fields.ingredient_id)===String(row.id)&&(x.fields.meal===d.meal||x.fields.rule_id==="small-water")||group==="Juices"&&x.fields.meal===d.meal&&x.fields.ingredient_id==="TABLE_JUICE");
     const create=group&&r?.mode==="No guide"&&!hasExisting&&!r.hybridMethod&&allowed("formulas","add")?{rule_id:"matrix-"+d.meal.toLowerCase()+"-"+row.id,meal:d.meal,group,package:"Any",ingredient_id:row.id,enabled:"TRUE",quantity_basis:"Individual"}:null;
     cell(tr,record,"formula",row.name+" · "+d.meal,record?detail:(r?.formula||r?.mode||"Not configured")+" · "+detail,false,create);
    }target.append(tr);count++;
   }
  }
  $("admin-formula-count").textContent=count+" rows · "+pax+" PAX";
  $("admin-formula-note").textContent=alcohol?"Edit guide quantities at the selected guest band across services. Existing guide units and pack conversion are unchanged. Add or edit complete guides in Full guest-band guide.":"Choose Build rule for a quantity per guest, per table or a fixed amount. The estimate uses the last saved rule. Save and refresh to recalculate. Missing estimates do not mean zero.";
  $("admin-matrix-save").disabled=!drinkEdits.size||drinkSaving;
 }
 $("admin-matrix-pax").addEventListener("change",()=>{if(isDrinkMatrix())drawDrinkMatrix();});
 $("admin-matrix-save").addEventListener("click",async()=>{
  if(!drinkMatrix||!drinkEdits.size||drinkSaving)return;
  try{
   const byIndex=new Map(),adds=[];for(const {index,field,value,values} of drinkEdits.values()){if(values){if(!allowed("formulas","add"))throw Error("Add permission required.");adds.push({operation:"add",values});continue;}if(!allowed("formulas","edit"))throw Error("Edit permission required.");if(!byIndex.has(index))byIndex.set(index,{});byIndex.get(index)[field]=value;}
   if(byIndex.size+adds.length>50)throw Error("Save up to 50 modified master records at a time.");
   const operations=[...byIndex].map(([index,changes])=>({operation:"patch",index,changes})).concat(adds);
   drinkSaving=true;$("admin-matrix-save").disabled=true;
   await call(masterPath(drinkMatrix.alcohol?"po_alcohol_matrix":"po_rules"),"POST",{operation:"batch",operations,expectedRevision:drinkMatrix.master.revision});
   drinkEdits.clear();drinkSaving=false;await refreshDrinkMatrix();status(syncMessage);
  }catch(e){status(e.message,true);}finally{drinkSaving=false;$("admin-matrix-save").disabled=!drinkEdits.size;}
 });
 const categorySort=["Water","Juices","Soft Drinks","Mixers","Sparkling Wine / Champagne","Beer","Wines","Spirits","Tequila","Liqueur","Puree & Syrups","Garnish","Glassware"];
 const categoryPosition=category=>categorySort.includes(category)?categorySort.indexOf(category):categorySort.length;
 const formulaCategory=row=>formulaGroup==="alcohol"?
  (/prosecco|sparkling|champagne/i.test(row.rawCategory)?"Sparkling Wine / Champagne":row.rawCategory):
  /tequila/i.test(row.rawCategory)?"Tequila":row.category;
 const applyFormulaView=()=>{
  const matrix=isDrinkMatrix(),alcohol=formulaGroup==="alcohol"||formulaGroup==="alcmatrix";
  $("admin-matrix-pax-wrap").hidden=$("admin-matrix-save").hidden=!matrix;
  $("admin-formula-meal").parentElement.hidden=matrix||alcohol;
  $("admin-alcohol-scope-field").hidden=$("admin-formula-service").parentElement.hidden=!alcohol;
  for(const id of ["admin-formula-meal","admin-formula-soft","admin-formula-mixer","admin-formula-type"])$(id).parentElement.hidden=alcohol||matrix&&["admin-formula-meal","admin-formula-type"].includes(id);
  if(matrix){$("admin-alcohol-scope-field").hidden=true;$("admin-formula-service").parentElement.hidden=true;}
  $("admin-batch-guide").hidden=matrix||!allowed("formulas","add")&&!allowed("formulas","edit");
  $("admin-batch-guide").textContent=alcohol?"Edit guides as batch":"Apply rule to visible products";
  $("admin-formula-search").placeholder=alcohol?"Product, category or guide":"ID, product or category";
 };
 const normalizeCategory=name=>/prosecco|sparkling|champagne/i.test(String(name||""))?"sparkling wine / champagne":String(name||"").trim().toLowerCase();
 const matrixMatches=(category,service,iid)=>latestGuide.matrix.rows.map((values,index)=>({
  index:index+latestGuide.matrix.rowStart,fields:Object.fromEntries(latestGuide.matrix.headers.map((key,i)=>[key,values[i]]))
 })).filter(x=>normalizeCategory(x.fields.category)===normalizeCategory(category)&&(!service||String(x.fields.service).toLowerCase()===service.toLowerCase())&&String(x.fields.ingredient_id||"")===iid);
 async function commitGuideRows(trs){
  try{
   const operations=trs.map(tr=>{
    const existing=tr.dataset.guideIndex;
    const values={};
    for(const field of tr.querySelectorAll("[data-guide-field]")){
     if(!field.checkValidity()||(field.required&&field.value===""))throw Error("Enter the guide unit, pack size and all required quantities.");
     values[field.dataset.guideField]=field.type==="number"?(field.value===""?"":Number(field.value)):field.value;
    }
    if(existing)return {operation:"patch",index:Number(existing),changes:values};
    if(!bands.every(g=>values[g]!==undefined&&values[g]!==""))throw Error("Enter every 100–700 guest quantity for a new guide.");
    const category=tr.dataset.guideCategory,ingredient_id=tr.dataset.guideIngredient||"",service=tr.dataset.guideService;
    const code="G-"+category.toUpperCase().replace(/[^A-Z0-9]+/g,"-")+"-"+service.toUpperCase().replace(/[^A-Z0-9]+/g,"-")+(ingredient_id?"-"+ingredient_id:"");
    return {operation:"add",values:{...values,category,service,code,...(ingredient_id?{ingredient_id}:{})}};
   });
   if(!operations.length)return status("Choose at least one guide row.",true);
   await call(masterPath("po_alcohol_matrix"),"POST",{operation:"batch",operations,expectedRevision:formulaRevision});
   batchMode=false;$("admin-save-guide-batch").hidden=true;await refreshGrid();status(syncMessage);
  }catch(e){status("Could not save guides: "+e.message,true);}
 }
 function enableGuideRow(tr,fields,existing){
  if(tr.dataset.guideEditable==="true")return;
  tr.dataset.guideEditable="true";if(existing)tr.dataset.guideIndex=String(existing.index);
  for(const key of [...bands,"guide_unit","bottles_per_guide_unit"]){
   const td=tr.querySelector('[data-field="'+key+'"]'),input=el("input");
   input.type=key==="guide_unit"?"text":"number";
   input.value=fields?.[key]??(key==="guide_unit"?"Bottles":key==="bottles_per_guide_unit"?1:"");
   if(input.type==="number"){input.min=key==="bottles_per_guide_unit"?"1":"0";input.step=key==="bottles_per_guide_unit"?"1":"any";}
   input.required=!existing||!bands.includes(key);
   input.setAttribute("aria-label",tr.dataset.guideCategory+" · "+key);input.dataset.guideField=key;td.replaceChildren(input);
  }
 }
 function renderGuide(){
  if(isDrinkMatrix())return drawDrinkMatrix();
  const target=$("admin-formula-grid-body"),designer=$("admin-hybrid-designer");
  if(target.contains(designer)){designer.hidden=true;target.closest("table").parentElement.after(designer);}
  target.replaceChildren();if(!latestGuide)return;
  const search=$("admin-formula-search").value.trim().toLowerCase(),category=$("admin-formula-category").value,type=$("admin-formula-type").value;
  const alcohol=formulaGroup==="alcohol",byItem=$("admin-alcohol-scope").value==="item";
  const headings=alcohol?[byItem?"Product":"Category","Service",...bands,"Guide unit","Items / guide unit","Edit"]:
   ["Product","Category","Rule",...bands,"Order unit","Edit"];
  $("admin-formula-columns").replaceChildren(...headings.map(label=>el("th",label)));
  const rows=latestGuide.rows.filter(row=>(alcohol?row.group==="alcohol":row.group!=="alcohol"||row.ruleIds?.length||row.hybridMethod)&&
   (!category||formulaCategory(row)===category)&&(alcohol||(type?row.mode===type:formulaGroup!=="meal"||row.mode!=="No guide"))&&
   [row.id,row.name,row.rawCategory,row.mode,row.formula].join(" ").toLowerCase().includes(search));
  rows.sort((a,b)=>categoryPosition(formulaCategory(a))-categoryPosition(formulaCategory(b))||formulaCategory(a).localeCompare(formulaCategory(b))||a.name.localeCompare(b.name));
  let priorCategory="",count=0;
  if(formulaGroup==="alcohol"){
   const service=$("admin-formula-service").value;
   const entries=byItem?rows.map(row=>({category:row.rawCategory,id:row.id,name:row.name})):
    [...new Map(rows.map(row=>[normalizeCategory(row.rawCategory),row.rawCategory])).values()].map(category=>({category,id:"",name:""}));
   for(const item of entries){
    const cat=normalizeCategory(item.category)==="sparkling wine / champagne"?"Sparkling Wine / Champagne":item.category;
    const matches=matrixMatches(cat,service,item.id);
    const visibleMatches=matches.length?matches:service?[null]:[];
    for(const [index,record] of visibleMatches.entries()){
     const fields=record?.fields,tr=el("tr");tr.dataset.guideCategory=cat;tr.dataset.guideIngredient=item.id;tr.dataset.guideService=fields?.service||service;
     const select=el("input");select.type="checkbox";select.hidden=!batchMode||!allowed("formulas",record?"edit":"add");select.setAttribute("aria-label","Select "+cat+" "+(index+1));select.dataset.guideCheck="true";
     const first=el("td");first.append(select,el("span",item.name||cat));
     if(!item.name&&matches.filter(x=>x.fields.service===tr.dataset.guideService).length>1)first.append(el("small"," · "+(fields?.code||"Variant "+(index+1))));
     tr.append(first,el("td",tr.dataset.guideService));
     for(const key of [...bands,"guide_unit","bottles_per_guide_unit"]){const cell=el("td",fields?.[key]??"—");cell.dataset.field=key;tr.append(cell);}
     const action=el("td"),btn=el("button",record?"Edit":"Add guide");btn.type="button";btn.className="secondary";btn.hidden=!allowed("formulas",record?"edit":"add");
     btn.addEventListener("click",()=>{if(tr.dataset.guideEditable==="true")commitGuideRows([tr]);else{enableGuideRow(tr,fields,record);btn.textContent="Save";}});
     select.addEventListener("change",()=>{if(select.checked)enableGuideRow(tr,fields,record);});
     action.append(btn);tr.append(action);target.append(tr);count++;
    }
   }
  }else for(const row of rows){
   const cat=formulaCategory(row);
   if(formulaGroup==="category"&&cat!==priorCategory){
    const group=el("tr"),heading=el("th",cat);heading.colSpan=headings.length;heading.scope="rowgroup";group.className="admin-category-heading";group.append(heading);target.append(group);priorCategory=cat;
   }
   const tr=el("tr");tr.dataset.ingredient=row.id;tr.dataset.formulaCategory=row.category;
   const name=el("td",row.name),rule=el("td",row.mode);
   name.append(el("small"," · "+row.id));
   if(row.formula)rule.append(el("small"," · "+row.formula));
   tr.append(name,el("td",cat),rule);
   for(const g of latestGuide.guestBands){const v=row.quantity[g];tr.append(el("td",v===null?"—":v.toLocaleString("en-GB",{maximumFractionDigits:2})));}
   tr.append(el("td",row.unit));
   const cell=el("td"),button=el("button",row.mode==="No guide"?"Add rule":"Edit");button.type="button";button.className="secondary";button.hidden=!allowed("formulas",row.hybridMethod?"edit":"add")&&!allowed("formulas","edit");
   button.addEventListener("click",async()=>{
    const expanded=el("tr"),slot=el("td");slot.colSpan=headings.length;expanded.append(slot);tr.after(expanded);
    if(target.contains(designer)){const prior=designer.closest("tr");if(prior&&prior!==expanded)prior.remove();}
    slot.append(designer);
    try{await hybridDesigner.open(row,$("admin-formula-meal").value,latestGuide.tableRatio);}catch(e){status("Cannot open formula editor: "+e.message,true);}
   });
   cell.append(button);tr.append(cell);target.append(tr);count++;
  }
  $("admin-formula-count").textContent=count+" rows in this view.";
  if(!target.children.length){const tr=el("tr"),td=el("td","No products match these filters.");td.colSpan=headings.length;tr.append(td);target.append(tr);}
 }
 async function loadOverview(){
  try{
   const [counts,audit]=await Promise.all([call("/api/admin/studio/overview"),call("/api/admin/studio/audit")]);
   const div=$("admin-overview");div.replaceChildren();
   for(const item of counts.masters){const span=el("span",item.dataset+": "+item.row_count+" rows (rev "+(item.revision||0)+")");span.className="admin-master-pill";div.append(span);}
   const out=$("admin-audit");out.replaceChildren();
   if(!audit.events.length)out.append(el("p","No Admin master edits recorded yet."));
   for(const entry of audit.events.slice(0,25)){out.append(el("div",new Date(entry.changed_at*1000).toLocaleString()+" · "+entry.dataset+" · "+entry.operation+" · "+entry.record_key+" · rev "+entry.revision));}
  }catch(e){status("Could not load diagnostics: "+e.message,true);}
 }
 let pendingLogo=null,savedLogo=null,logoSerial=0;
 const logoFile=$("admin-company-logo-file"),logoSave=$("admin-company-logo-save"),logoStatus=$("admin-company-logo-status");
 function displayLogo(value){
  const image=$("admin-company-logo-preview");
  if(value)image.src=value;else image.removeAttribute("src");
  image.hidden=!value;$("admin-company-logo-empty").hidden=!!value;
 }
 async function showLogoSettings(){
  const serial=++logoSerial;
  pendingLogo=savedLogo=null;logoFile.value="";logoSave.disabled=true;logoStatus.textContent="Loading logo…";displayLogo(null);
  try{
   const result=await call("/api/po/company-logo");
   if(serial!==logoSerial)return;
   savedLogo=result.logo;displayLogo(savedLogo);logoStatus.textContent="";
  }catch(e){if(serial===logoSerial)logoStatus.textContent=e.message;}
 }
 logoFile.addEventListener("change",async()=>{
  const serial=++logoSerial,file=logoFile.files[0];
  pendingLogo=null;logoSave.disabled=true;logoStatus.textContent="";displayLogo(savedLogo);
  if(!file)return;
  if(!["image/png","image/jpeg"].includes(file.type)||file.size>384*1024){
   logoStatus.textContent="Choose a PNG or JPG up to 384 KB.";return;
  }
  try{
   const value=await new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);
   });
   const image=new Image();image.src=value;await image.decode();
   if(serial!==logoSerial)return;
   if(!image.naturalWidth||!image.naturalHeight||Math.max(image.naturalWidth,image.naturalHeight)>2400)throw Error("Image size");
   pendingLogo=value;displayLogo(value);logoSave.disabled=false;logoStatus.textContent="Logo preview ready to save.";
  }catch{if(serial===logoSerial)logoStatus.textContent="Choose a readable PNG or JPG no larger than 2,400 pixels in either direction.";}
 });
 logoSave.addEventListener("click",async()=>{
  if(!paneAllowed("company")||!pendingLogo)return;
  const serial=++logoSerial,value=pendingLogo;logoFile.disabled=logoSave.disabled=true;
  logoStatus.textContent="Saving logo…";
  try{
   const result=await call("/api/po/company-logo","POST",{logo:value});
   onCompanyLogo(result.logo);
   if(serial===logoSerial){savedLogo=result.logo;pendingLogo=null;logoFile.value="";displayLogo(savedLogo);saveNotice(logoStatus);}
  }catch(e){if(serial===logoSerial){logoStatus.textContent=e.message;logoSave.disabled=false;}}
  finally{logoFile.disabled=false;}
 });
 const navChoice=$("admin-po-navigation"),appearanceSave=$("admin-po-save-appearance"),appearanceStatus=$("admin-po-appearance-status");
 const navDescriptions={tabs:"Compact meal buttons",wizard:"Numbered meal pages",workbench:"Keep the full order review expanded"};
 const defaultsPanel=$("po-defaults");
 const showNavDescription=()=>$("admin-po-nav-description").textContent=navDescriptions[navChoice.value]||"";
 navChoice.addEventListener("change",showNavDescription);
 function lockAppearance(locked){for(const field of [navChoice,appearanceSave,defaultsPanel])field.disabled=locked;}
 async function showAppearanceSettings(){
  lockAppearance(true);appearanceStatus.textContent="Loading navigation…";
  try{
   const state=await call("/api/po/workspace-settings");
   navChoice.value=state.navigation;
   defaultsPanel.hidden=!state.wizardDefaults;
   if(state.wizardDefaults){
    $("po-advisory").checked=state.wizardDefaults.advisory;
    for(const n of defaultsPanel.querySelectorAll("[data-po-reuse]"))n.checked=state.wizardDefaults.reuseIds.includes(n.dataset.poReuse);
   }
   showNavDescription();appearanceStatus.textContent="";lockAppearance(false);
  }catch(e){appearanceStatus.textContent=e.message;}
 }
 appearanceSave.addEventListener("click",async()=>{
  if(!paneAllowed("appearance"))return;
  const request={navigation:navChoice.value,theme:"gold",scope:"workspace"};
  if(!defaultsPanel.hidden)request.wizardDefaults={advisory:$("po-advisory").checked,reuseIds:[...defaultsPanel.querySelectorAll("[data-po-reuse]:checked")].map(n=>n.dataset.poReuse)};
  lockAppearance(true);appearanceStatus.textContent="Saving PO settings…";
  try{const appearanceData=await call("/api/po/workspace-settings","POST",request);onWorkspaceAppearance(appearanceData);saveNotice(appearanceStatus);}
  catch(e){appearanceStatus.textContent=e.message;}
  finally{lockAppearance(false);}
 });
 const profileFields={companyName:"admin-company-name",address:"admin-company-address",phone:"admin-company-phone",email:"admin-company-email",website:"admin-company-website",vatNumber:"admin-company-vat",registrationNumber:"admin-company-registration",purchasingContact:"admin-company-purchasing-contact",poFooter:"admin-company-footer"};
 const profileSave=$("admin-company-profile-save"),profileStatus=$("admin-company-profile-status");
 function lockCompanyProfile(locked){for(const id of Object.values(profileFields))$(id).disabled=locked;profileSave.disabled=locked;}
 async function showCompanyProfile(){
  lockCompanyProfile(true);profileStatus.textContent="Loading company profile…";
  try{const result=await call("/api/po/company-profile"),profile=result.profile||{};
   for(const [key,id] of Object.entries(profileFields))$(id).value=profile[key]||"";
   profileStatus.textContent="";lockCompanyProfile(false);
  }catch(e){profileStatus.textContent=e.message;}
 }
 profileSave.addEventListener("click",async()=>{
  if(!paneAllowed("company"))return;
  const profile={};for(const [key,id] of Object.entries(profileFields))profile[key]=$(id).value;
  lockCompanyProfile(true);profileStatus.textContent="Saving company profile…";
  try{const saved=await call("/api/po/company-profile","POST",profile);
   for(const [key,id] of Object.entries(profileFields))$(id).value=saved.profile[key]||"";
   saveNotice(profileStatus);
  }catch(e){profileStatus.textContent=e.message;}
  finally{lockCompanyProfile(false);}
 });
 const emailStaffing=$("admin-email-staffing"),emailPO=$("admin-email-po"),emailStatus=$("admin-email-status");
 async function showEmailRouting(){
  emailStatus.textContent="Loading email routing…";
  try{
   const routing=await call("/api/po/email-routing");
   emailStaffing.value=routing.staffingFrom||"";
   $("admin-email-staffing-cc").value=routing.staffingCc||"";
   emailPO.value=routing.poFrom||"";
   emailStatus.textContent=routing.directMail?"Gmail sender: "+routing.gmailSender:"Connect Gmail above to send live staffing and PO emails.";
  }catch(e){emailStatus.textContent=e.message;}
 }
 $("admin-email-routing-save").addEventListener("click",async()=>{
  const btn=$("admin-email-routing-save");btn.disabled=true;
  emailStatus.textContent="Saving email routing…";
  try{
   const routing=await call("/api/po/email-routing","POST",{
    staffingFrom:emailStaffing.value.trim(),
    staffingCc:$("admin-email-staffing-cc").value.trim(),
    poFrom:emailPO.value.trim()
   });
   emailStaffing.value=routing.staffingFrom;
   $("admin-email-staffing-cc").value=routing.staffingCc;
   emailPO.value=routing.poFrom;
   saveNotice(emailStatus);
  }catch(e){emailStatus.textContent=e.message;}
  finally{btn.disabled=false;}
 });
 const templateForm=$("admin-email-templates"),templateStatus=$("admin-email-template-status"),templateSubmit=templateForm.querySelector('[type="submit"]');
 const templatePreview=$("admin-email-template-preview"),templateSamples=$("admin-email-template-samples");
 const templateFields=["poSubject","poBody","staffingSubject","staffingBody"];
 function setTemplateValues(values){for(const key of templateFields)templateForm.elements[key].value=values[key];}
 const welcome=document.createElement("form");
 welcome.id="welcome-settings";
 welcome.innerHTML=`<fieldset disabled class="po-appearance-options"><legend>Email settings &amp; message templates</legend>
 <h3>Welcome and Co-Ordinator introduction</h3>
 <p>Manual sending only. Save the sender and template, then open Event Planning → Email clients. The Director must approve each introduction before preview and confirmation.</p>
 <label>General Manager’s name<input name="manager" maxlength="100"></label>
 <label>General Manager’s email<input type="email" name="sender" maxlength="254"></label>
 <p data-mailbox></p>
 <label>Subject<input name="subject" required maxlength="180"></label>
 <label>Message<textarea name="body" required rows="10" maxlength="4000"></textarea></label>
 <small>Keep {{coordinator}} and {{manager}} in the message. You can also use {{client}}, {{email}} (Co-Ordinator’s work email), {{event}} and {{date}}.</small>
 <button type="button" data-preview>Preview with sample details</button> <button type="submit">Save welcome settings</button>
 <pre hidden></pre></fieldset><p role="status"></p>`;
 templateForm.before(welcome);
 const wf=welcome.elements,ws=welcome.querySelector('[role="status"]'),welcomePath="/api/admin/email-config/welcome";
 welcome.querySelector("[data-preview]").onclick=()=>{
  const values={manager:wf.manager.value||"General Manager",client:"Alex",coordinator:"Sam",email:"sam@example.invalid",event:"100",date:"12 June 2027"};
  const pre=welcome.querySelector("pre");pre.hidden=false;
  pre.textContent=(wf.subject.value+"\\n\\n"+wf.body.value).replace(/\\{\\{(\\w+)\\}\\}/g,(m,k)=>Object.hasOwn(values,k)?values[k]:m)
 };
 async function welcomeConfig(save=false){
  const data={enabled:false,manager:wf.manager.value,sender:wf.sender.value,subject:wf.subject.value,body:wf.body.value};
  const box=welcome.querySelector("fieldset");box.disabled=true;ws.textContent=save?"Saving…":"Loading…";
  welcome.querySelector("pre").hidden=true;
  try{
   const r=save?await call(welcomePath,"POST",data):await call(welcomePath);
   for(const k of ["manager","sender","subject","body"])wf[k].value=r.welcome[k];

   welcome.querySelector("[data-mailbox]").textContent="Connected mailbox: "+(r.gmailSender||"None")+". It must match the General Manager’s address to send.";
   ws.textContent=(save?"Saved. ":"")+"Manual sending only";box.disabled=false;
  }catch{ws.textContent=save?"Could not save. Check the template fields and connected General Manager mailbox.":"Welcome settings unavailable.";box.disabled=!save;}
 }
 welcome.onsubmit=ev=>{ev.preventDefault();void welcomeConfig(true)};
 const manualForm=document.createElement("form");
 manualForm.innerHTML='<fieldset class="po-appearance-options"><legend>WhatsApp templates · manual sending only</legend><p>Keep {{message}} exactly once. It contains all saved order or staffing details. Add your own greeting or closing around it.</p><label>Purchase orders<textarea name="po" rows="4" maxlength="2000" required></textarea></label><label>Staffing<textarea name="staffing" rows="4" maxlength="2000" required></textarea></label><button type="submit" disabled>Save WhatsApp templates</button><p role="status"></p></fieldset>';
 templateForm.after(manualForm);
 const manualStatus=manualForm.querySelector('[role="status"]'),manualSubmit=manualForm.querySelector('button');
 const paintManual=t=>{for(const key of ["po","staffing"])manualForm.elements[key].value=t[key];};
 async function loadManualTemplates(){manualSubmit.disabled=true;try{paintManual((await call("/api/po/whatsapp-templates")).templates);manualStatus.textContent="";manualSubmit.disabled=false;}catch(e){manualStatus.textContent=e.message;}}
 manualForm.onsubmit=async e=>{e.preventDefault();manualSubmit.disabled=true;try{paintManual((await call("/api/po/whatsapp-templates","POST",Object.fromEntries(new FormData(manualForm)))).templates);manualStatus.textContent="WhatsApp templates saved.";}catch(e){manualStatus.textContent=e.message;}finally{manualSubmit.disabled=false;}};
 async function showEmailTemplates(){
  void welcomeConfig();void loadManualTemplates();
  templateSubmit.disabled=templatePreview.disabled=true;
  templateSamples.hidden=true;templateStatus.textContent="Loading email templates…";
  try{setTemplateValues((await call("/api/po/email-templates")).templates);
   templateSubmit.disabled=templatePreview.disabled=false;templateStatus.textContent="";
  }catch(e){templateStatus.textContent=e.message;}
 }
 templateForm.addEventListener("submit",async ev=>{
  ev.preventDefault();templateSubmit.disabled=true;templateStatus.textContent="Saving email templates…";
  try{setTemplateValues((await call("/api/po/email-templates","POST",Object.fromEntries(new FormData(templateForm)))).templates);
   saveNotice(templateStatus);
  }catch(e){templateStatus.textContent=e.message;}
  finally{templateSubmit.disabled=false;}
 });
 templatePreview.addEventListener("click",()=>{
  templateSamples.replaceChildren();templateSamples.hidden=false;
  const samples=[
   ["po","Example purchase order",{type:"Drinks",reference:"PO-EXAMPLE",venue:"Example Hall",date:"28/11/2026",recipient:"Example Supplier",
    details:"Drinks purchase order PO-EXAMPLE\nVenue: Example Hall\n\nStill water · 3 cases\nOrange juice · 8 cartons"}],
   ["staffing","Example staffing plan",{recipient:"Example Agency",date:"28/11/2026",details:"28/11/2026 · Example Hall\nDinner · 120 guests\nFloor staff 8 · 17:00–23:30"}]
  ];
  for(const [kind,label,values] of samples){
   const render=key=>templateForm.elements[key].value.replace(/\{\{(\w+)\}\}/g,(token,name)=>Object.hasOwn(values,name)?values[name]:token);
   const block=document.createElement("section"),heading=document.createElement("h4"),subject=document.createElement("p"),body=document.createElement("div");
   block.className="po-appearance-options";heading.textContent=label;subject.textContent=render(kind+"Subject");
   body.textContent=render(kind+"Body");body.style.whiteSpace="pre-wrap";block.append(heading,subject,body);templateSamples.append(block);
  }
 });
 let opsNode,opsRoot,opsMount;
 async function showOperations(section,target){
  if(getProfile()?.role!=="Admin"||!target)return;
  if(!opsNode){
   opsNode=document.createElement("div");opsRoot=opsNode.attachShadow({mode:"open"});
   opsRoot.innerHTML='<link rel="stylesheet" href="/planning.css"><div id="role-label" hidden></div><nav id="navigation" hidden></nav><p id="notice" class="notice" role="status" hidden></p><div id="screen"></div><dialog id="drawer"><div class="drawer-header"><h2 id="drawer-title"></h2><button type="button" data-op="close">Close</button></div><div id="drawer-content"></div></dialog><div id="print-area"></div>';
  }
  target.hidden=false;target.append(opsNode);
  opsNode.dataset.poTheme="gold";
  if(!opsMount)opsMount=loadWorkspaceModule("./planning.mjs",()=>import("./planning.mjs")).then(module=>module.mountPlanning({host:opsRoot,section}));
  try{
   const panel=await opsMount;
   if(!panel)throw Error("Could not load the planning settings. Try opening this tab again.");
   await panel.show(section);
  }catch(e){opsMount=null;throw e;}
 }
 async function showVendorDataset(dataset){
  if(dataset==="contacts")return showTab("staffing");
  if(dataset!=="po_supplier_prices")priceVendorScope=null;
  for(const button of document.querySelectorAll("[data-directory-tab]")){button.hidden=!datasetAllowed(button.dataset.directoryTab);button.setAttribute("aria-pressed",String(button.dataset.directoryTab===dataset));}
  $("admin-vendor-editor-home").append($("admin-price-import"),$("admin-vendor-editor"));
  const target=$("admin-vendor-ops");
  target.hidden=true;
  if(dataset==="venue"){const link=$("open-venues");if(link&&!link.hidden)link.click();return;}
  await showDataset(dataset,parentFor("vendors"));
 }
 let productViewRequest=0;
 async function showProductView(view,productScope=null,returnId=null){
  const request=++productViewRequest;
  if(view==="routing"&&getProfile()?.role!=="Admin")return;
  if(view==="supplier"&&!allowed("supplierCatalogue"))return;
  if(view==="catalogue"&&!allowed("ingredients"))view="supplier";
  activeProductView=["routing","supplier"].includes(view)?view:"catalogue";
  const catalogue=$("admin-product-catalogue-panel"),routing=$("ops-routing-workspace"),offers=$("admin-supplier-catalogue-panel");
  catalogue.hidden=activeProductView!=="catalogue";routing.hidden=activeProductView!=="routing";offers.hidden=activeProductView!=="supplier";
  for(const button of document.querySelectorAll("[data-product-view]")){
   const v=button.dataset.productView;
   button.hidden=v==="routing"?getProfile()?.role!=="Admin":v==="supplier"?!allowed("supplierCatalogue"):!allowed("ingredients");
   button.setAttribute("aria-pressed",String(v===activeProductView));
  }
  if(activeProductView==="routing")await onRoutingOpen();
  else if(activeProductView==="supplier"){
   const profile=getProfile(),active=()=>request===productViewRequest&&activeTab==="ingredients"&&activeProductView==="supplier"&&!$("admin-studio").hidden&&profile===getProfile();
   const module=await loadWorkspaceModule("./supplier-catalogue-ui.mjs",()=>import("./supplier-catalogue-ui.mjs"));if(active())await module.mountSupplierCatalogue({host:offers,call,active,canCreateProduct:datasetAllowed("ingredients","add")&&datasetAllowed("ingredients"),productScope,onBack:()=>showProductView("catalogue",null,productScope?.id).catch(e=>status(e.message,true))});
  }else await showDataset("ingredients",parentFor("ingredients"),false,returnId?[returnId]:[]);
 }
 const adminGroups=[["Mise en Place",["zones"]],["Menu Studio Setup",["menuconfig"]],["Calculation settings",["formulas","cclgformulas","staffmatrix"]],["User Accounts & Access",["users"]],["Portfolio",["portfolio","workflow","arrangements"]],["Company & Email",["company","email","appearance"]]];
 const productGroup=["ingredients","additional","prices"];
 const detachedMasterTabs=new Set(["staffing","vendors","foodmenus","recipes","menustudio"]);
 const generalSettingsTab=t=>!productGroup.includes(t)&&!detachedMasterTabs.has(t)&&paneAllowed(t);
 const tabLabels={alcoholpackages:"Alcohol packages",softpackages:"Soft drink packages",zones:"Zone instructions",arrangements:"Event Arrangement Templates",vendors:"Supplier directory",menustudio:"Menu Allergen Master",foodmenus:"Food Menu",menuconfig:"Menu Studio Setup",recipes:"Cocktails & Mocktails",formulas:"Drinks formulas",cclgformulas:"CCLG calculations",staffmatrix:"Staffing matrix",staffing:"Staff Profiles",users:"Users & permissions",portfolio:"Allocation",workflow:"Workflow statuses",company:"Company profile",email:"Email configuration",appearance:"Appearance",ingredients:"Product master",additional:"Additional packing",prices:"Supplier price import"};
 const nav=document.querySelector("#admin-studio .admin-nav");
 const groupNav=el("nav");groupNav.className="admin-group-nav";groupNav.setAttribute("aria-label","Settings groups");nav.before(groupNav);
 const packageRoot=el("section");packageRoot.id="admin-drinks-package-root";packageRoot.className="admin-pane";packageRoot.hidden=true;nav.after(packageRoot);
 let scope="",search="",requestId=0;
 const canEnter=()=>{const p=getProfile();return p&&!p.mustReset&&!p.planningOnly&&canManage(p);};
 const canLeave=()=>packageRoot.hidden||!packageRoot.canLeavePackage||packageRoot.canLeavePackage();
 document.addEventListener("ops:settings-context",event=>queueMicrotask(()=>{
  const tabs=$("ops-workspace-tabs"),slot=$("ops-related-settings");
  $("module-settings-tab")?.remove();slot.hidden=true;
  const key=event.detail,sections=settingsSections(key,paneAllowed);
  if(!canEnter()||!sections.length)return;
  const button=el("button","Settings");button.id="module-settings-tab";button.type="button";button.className="ops-workspace-tab";
  button.setAttribute("aria-label",sections[0][0]+" settings");
  button.onclick=()=>{
   if(!canEnter()||!canLeave())return;
   const first=settingsSections(key,paneAllowed)[0]?.[1][0];if(!first)return;
   scope=key;search="";showTool("admin-studio");showTab(first);
  };
  if(tabs.hidden){slot.hidden=false;slot.append(button);}else tabs.append(button);
 }));
 let closeDirectoryMenu=()=>{};
 document.addEventListener("click",event=>{if(!event.composedPath().includes(groupNav))closeDirectoryMenu();});
 document.addEventListener("keydown",event=>{if(event.key==="Escape")closeDirectoryMenu(true);});
 function directory(tab,host){
  const groups=settingsSections(scope,paneAllowed);
  host.dataset.adminMode="settings";host.dataset.masterTab=tab;
  host.toggleAttribute("data-allergen-tab",tab==="menustudio");
  host.querySelector(".workspace-head h2").textContent=scope==="all"?"Master Settings":(groups[0]?.[0]||"Module")+" · Settings";
  host.querySelector(".workspace-head .po-hint").textContent=tabLabels[tab]||"Settings";
  nav.hidden=true;groupNav.hidden=false;groupNav.className="admin-group-nav settings-ribbon";groupNav.replaceChildren();
  const scroller=el("div"),ribbon=el("div"),menu=el("div"),searchArea=el("div"),box=el("input"),results=el("div");
  scroller.className="settings-ribbon-scroll";ribbon.className="settings-ribbon-titles";scroller.append(ribbon);
  menu.className="settings-ribbon-menu";menu.hidden=true;menu.id="settings-ribbon-menu";
  searchArea.className="settings-ribbon-search";box.type="search";box.placeholder="Search settings";box.value=search;box.setAttribute("aria-label","Search settings");
  const icon=document.createElementNS("http://www.w3.org/2000/svg","svg");
  icon.setAttribute("viewBox","0 0 24 24");icon.setAttribute("aria-hidden","true");icon.setAttribute("class","settings-search-icon");
  const shape=document.createElementNS("http://www.w3.org/2000/svg","path");
  shape.setAttribute("d","M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13M15.3 15.3L21 21");
  icon.append(shape);results.className="settings-ribbon-results";results.hidden=true;searchArea.append(icon,box,results);
  groupNav.append(scroller,searchArea,menu);
  let selectedButton=null;
  function close(restore=false){
   const previous=selectedButton;menu.hidden=true;results.hidden=true;selectedButton=null;
   for(const b of ribbon.querySelectorAll("button"))b.setAttribute("aria-expanded","false");
   if(restore&&previous)previous.focus();
  }
  closeDirectoryMenu=close;
  function place(){
   if(!selectedButton||menu.hidden)return;
   const parent=groupNav.getBoundingClientRect(),anchor=selectedButton.getBoundingClientRect();
   menu.style.left=Math.max(0,Math.min(anchor.left-parent.left,parent.width-menu.offsetWidth))+"px";
  }
  function open(button,title,keys){
   if(selectedButton===button&&!menu.hidden){close();return;}
   close();selectedButton=button;button.setAttribute("aria-expanded","true");menu.replaceChildren();
   const heading=el("div",title);heading.className="settings-ribbon-menu-title";menu.append(heading);
   for(const key of keys){
    const link=el("button",tabLabels[key]||key);link.type="button";
    if(key===tab)link.setAttribute("aria-current","true");
    link.onclick=()=>navigate(key);menu.append(link);
   }
   menu.hidden=false;place();
  }
  function navigate(key){
   if(!paneAllowed(key)||!canLeave())return;
   close();search="";box.value="";showTab(key);
  }
  if(scope!=="all"){const all=el("button","All settings");all.type="button";all.onclick=()=>{if(canLeave()){scope="all";search="";showTab(tab);}};ribbon.append(all);}
  for(const [title,keys] of groups){
   const b=el("button",title);b.type="button";b.setAttribute("aria-expanded","false");b.setAttribute("aria-controls",menu.id);
   if(keys.includes(tab))b.setAttribute("aria-current","true");
   const caret=el("span","⌄");caret.setAttribute("aria-hidden","true");b.append(caret);
   b.onclick=()=>open(b,title,keys);ribbon.append(b);
  }
  const keywords={alcoholpackages:"wine spirits champagne house varieties cocktails",softpackages:"juices mixers mocktails",formulas:"calculation drinks pax",cclgformulas:"cutlery crockery linen glassware",ingredients:"routing catalogue",company:"logo",users:"roles accounts access"};
  function filter(){
   search=box.value;results.replaceChildren();const q=search.trim().toLowerCase();
   if(!q){results.hidden=true;return;}
   if(!menu.hidden)close();
   const found=groups.flatMap(([title,keys])=>keys.filter(k=>q.split(/\s+/).every(word=>(title+" "+(tabLabels[k]||k)+" "+(keywords[k]||"")).toLowerCase().includes(word))).map(k=>[title,k]));
   for(const [title,key] of found){
    const b=el("button",title+" / "+(tabLabels[key]||key));b.type="button";b.onclick=()=>navigate(key);results.append(b);
   }
   if(!found.length)results.append(el("p","No matching settings."));
   results.hidden=false;
  }
  box.oninput=filter;box.onfocus=filter;
  scroller.addEventListener("scroll",place,{passive:true});
  groupNav.onfocusout=event=>{if(event.relatedTarget&&!groupNav.contains(event.relatedTarget))close();};
 }
 function paintAdminNav(tab){
  const studio=$("admin-studio");studio.toggleAttribute("data-settings-directory",!!scope);
  if(scope)return directory(tab,studio);
  closeDirectoryMenu=()=>{};groupNav.className="admin-group-nav";groupNav.onfocusout=null;
  const products=productGroup.includes(tab),group=adminGroups.find(([,tabs])=>tabs.includes(tab)),members=products?productGroup:group?.[1]||[];
  const host=$("admin-studio");host.dataset.adminMode=products?"products":"settings";host.querySelector(".workspace-head h2").textContent=products?"Products":"Master Settings";
  host.querySelector(".workspace-head .po-hint").textContent=products?"Product records, availability, routing and packing settings.":"Single control centre for Planning, POs, Staffing, Menu Studio and role-based permissions.";
  const standalone=detachedMasterTabs.has(tab);host.dataset.masterTab=tab;
  if(products||tab==="vendors"||tab==="staffing")document.dispatchEvent(new CustomEvent("ops:resource-tab",{detail:products?"ops-products-link":tab==="vendors"?"ops-suppliers-link":"open-resource-team"}));
  host.toggleAttribute("data-allergen-tab",tab==="menustudio");
  if(standalone){host.dataset.adminMode="products";host.querySelector(".workspace-head h2").textContent=tab==="staffing"?"Ragasaan Team":tab==="vendors"?"Supplier Records":tab==="menustudio"?"Allergen Database":tab==="recipes"?"Recipe Book · Manage recipes":"Menu Cards";host.querySelector(".workspace-head .po-hint").textContent=tab==="staffing"?"Ragasaan Team":tab==="vendors"?"Directory, recipients and prices":tab==="menustudio"?"Shared dish master · Allergen and dietary records":tab==="recipes"?"Shared cocktail and mocktail recipes":"Shared menu cards";}
  nav.hidden=standalone;
  groupNav.hidden=products||standalone;groupNav.replaceChildren();
  if(!products)for(const [title,tabs] of adminGroups){const allowedTabs=tabs.filter(paneAllowed);if(!allowedTabs.length)continue;const b=el("button",title);b.type="button";b.className="secondary";b.setAttribute("aria-pressed",String(group===adminGroups.find(g=>g[0]===title)));b.onclick=()=>showTab(allowedTabs[0]);groupNav.append(b);}
  for(const b of nav.querySelectorAll("[data-admin-tab]")){b.hidden=!members.includes(b.dataset.adminTab)||!paneAllowed(b.dataset.adminTab);b.textContent=tabLabels[b.dataset.adminTab]||b.textContent;}
 }
 async function zoneInstructions(zone="BLUE"){
  const host=$("admin-zone-root"),profile=getProfile(),panel=el("div");
  host.replaceChildren(panel);
  const nav=el("div");nav.className="admin-form-actions";panel.append(nav);
  for(const name of ["BLUE","YELLOW","PURPLE","GREEN"]){
   const b=el("button",name);b.type="button";b.disabled=name===zone;
   b.onclick=()=>zoneInstructions(name).catch(e=>status(e.message,true));nav.append(b);
  }
  const data=await call("/api/ops/zone-settings?zone="+zone);
  if(profile!==getProfile()||!panel.isConnected)return;
  panel.append(el("p",data.guide.route),el("small","Instructions only. Change supplier availability in Products."));
  const grid=el("table"),head=el("tr");panel.append(grid);grid.append(head);
  for(const name of ["Department","Routing","Packing","Print / dispatch",""])head.append(el("th",name));
  function row(r,adding=false){
   const tr=el("tr"),fields={};grid.append(tr);
   for(const key of ["department","routingNote","packingNote","printingNote"]){
    const cell=el("td"),input=el(key==="department"?"input":"textarea");input.value=r[key]||"";
    input.maxLength=key==="department"?90:600;input.setAttribute("aria-label",key);
    if(key==="department"){input.readOnly=!adding;input.placeholder=adding?"New department":"Zone-wide";}
    fields[key]=input;cell.append(input);tr.append(cell);
   }
   const save=el("button",adding?"+ Add":"Save"),cell=el("td");save.type="button";cell.append(save);tr.append(cell);
   save.onclick=async()=>{
    const body=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value.trim()]));
    if(adding&&!body.department)return fields.department.focus();
    save.disabled=true;
    try{
     const result=await call("/api/ops/zone-settings","POST",{zone,...body,expectedRevision:r.revision||0});
     r.revision=result.revision;
     if(adding){tr.remove();row({...body,revision:r.revision});row({},true);}
     status(zone+" instructions saved.");
    }catch(e){status(e.message,true);}finally{save.disabled=false;}
   };
  }
  if(!data.settings.some(r=>!r.department))row({});
  data.settings.forEach(r=>row(r));row({},true);
 }
 async function showTab(tab){
  if(!panes.includes(tab)||!paneAllowed(tab))return;
  if(tab==="foodmenus"&&!$("open-food-recipes").hidden){$("open-food-recipes").click();return;}
  const request=++requestId;
  packageRoot.dataset.adminPane=tab.endsWith("packages")?tab:"package-placeholder";
  packageRoot.canLeavePackage=null;packageRoot.replaceChildren();
  activeTab=tab;paintAdminNav(tab);
  for(const pane of document.querySelectorAll("[data-admin-pane]"))pane.hidden=pane.dataset.adminPane!==tab;
  if(tab==="menustudio")document.dispatchEvent(new CustomEvent("ops:allergen-tab-opened"));
  else if(tab==="recipes")document.dispatchEvent(new CustomEvent("ops:recipe-editor-opened"));
  $("admin").hidden=tab!=="users";
  for(const button of document.querySelectorAll("[data-admin-tab]"))button.classList.toggle("active",button.dataset.adminTab===tab);
  try{
   if(tab.endsWith("packages")){
    const profile=getProfile();
    await mountPackageMaster({host:packageRoot,call,type:tab==="softpackages"?"soft":"alcohol",active:()=>request===requestId&&profile===getProfile()&&!$("admin-studio").hidden});
   }else if(tab==="zones")await zoneInstructions();
   else if(tab==="vendors"){
    const select=$("admin-vendor-dataset");
    for(const item of select.options)item.hidden=item.disabled=!datasetAllowed(item.value);
    if(!datasetAllowed(select.value))select.value=[...select.options].find(item=>!item.disabled)?.value||"";
    await showVendorDataset(select.value);
   }
   else if(tab==="ingredients")await showProductView(activeProductView);
   else if(tab==="recipes"){await showDataset("recipe",parentFor(tab));}
   else if(tab==="formulas"){mountCalculationGuide(document.querySelector('[data-admin-pane="formulas"]'),"drinks");applyFormulaView();await refreshGrid();hybridDesigner.close();}
   else if(["menustudio","menuconfig","foodmenus"].includes(tab)){
    if(!menuMasterUI){const module=await loadWorkspaceModule("./admin-menu-ui.mjs",()=>import("./admin-menu-ui.mjs"));menuMasterUI=module.mountMenuMaster({call,$,allowed,openPermissions:()=>showTab("users")});}
    await menuMasterUI.open(tab);
   }
   else if(tab==="users"){
    $("admin-user-controls").append($("admin"));
    await Promise.allSettled([loadUsers(),loadOverview(),loadRoleMatrix()]);
   }
   else if(tab==="portfolio")await onPortfolioOpen();
   else if(tab==="arrangements"){const profile=getProfile(),active=()=>activeTab==="arrangements"&&!$("admin-studio").hidden&&profile===getProfile();const module=await loadWorkspaceModule("./event-arrangements.mjs",()=>import("./event-arrangements.mjs"));if(active())await module.mountArrangementMaster({host:$("admin-arrangement-root"),call,active});}
   else if(tab==="workflow")await showOperations("workflow",$("admin-workflow-root"));
   else if(tab==="prices"){ priceVendorScope=null;$("admin-prices-root").append($("admin-price-import"),$("admin-vendor-editor"));await showDataset("po_supplier_prices",parentFor("vendors")); }
   else if(tab==="additional")await onAdditionalOpen();
   else if(tab==="staffing"){
    const ops=$("admin-staffing-ops"),team=$("admin-team-section");ops.hidden=true;team.hidden=!datasetAllowed("contacts");
    if(!team.hidden)await showDataset("contacts",$("admin-team-editor"));
   }
   else if(tab==="cclgformulas"){mountCalculationGuide(document.querySelector('[data-admin-pane="cclgformulas"]'),"cclg");await showOperations(tab,$("admin-cclg-formulas"));}
   else if(tab==="staffmatrix"){mountCalculationGuide(document.querySelector('[data-admin-pane="staffmatrix"]'),"staffing");await showOperations(tab,$("admin-matrix-ops"));if(getProfile()?.role==="Admin")(await import("./staff-profile-ui.mjs")).mountRateSettings($("admin-matrix-ops"),call,()=>activeTab==="staffmatrix");}
   else if(tab==="company")await Promise.all([showCompanyProfile(),showLogoSettings()]);
   else if(tab==="email")await Promise.all([showEmailRouting(),showEmailTemplates(),loadWorkspaceModule("./email-config-ui.mjs",()=>import("./email-config-ui.mjs")).then(m=>m.showEmailAccounts($("admin-email-config"),call))]);
   else if(tab==="appearance")await showAppearanceSettings();

  }catch(e){status(e.message,true);}
 }
 document.addEventListener("ops:open-related-settings",async event=>{
  const {pane,dataset,view}=event.detail||{};
  if(!panes.includes(pane)||!paneAllowed(pane))return status("You do not have permission to open those settings.",true);
  scope="";search="";
  if(pane==="vendors"&&dataset==="venue"){const link=$("open-venues");if(link&&!link.hidden)link.click();return;}
  if(pane==="vendors"&&dataset){
   if(!datasetAllowed(dataset))return status("You do not have permission to open this master dataset.",true);
   if(dataset==="contacts"){showTool("admin-studio");await showTab("staffing");return;}
   $("admin-vendor-dataset").value=dataset;
  }
  if(pane==="ingredients"){
   if(view==="routing"&&getProfile()?.role!=="Admin")return status("Routing settings require administrator access.",true);
   activeProductView=["routing","supplier"].includes(view)?view:"catalogue";
  }
  showTool("admin-studio");
  for(const button of document.querySelectorAll("[data-admin-tab]"))button.hidden=!paneAllowed(button.dataset.adminTab);
  const account=getProfile();
  await showTab(pane);
  const query=event.detail?.productQuery;
  if(pane==="ingredients"&&typeof query==="string"&&query&&account===getProfile()&&activeTab===pane&&currentEditor?.dataset===pane&&activeProductView==="catalogue"){
   renderMaster(currentEditor.container,query);
  }
 });
 $("admin-edit-agency-recipients").addEventListener("click",()=>$("open-staff-profiles").click());
 $("admin-edit-supplier-recipients").addEventListener("click",()=>document.dispatchEvent(new CustomEvent("ops:open-related-settings",{detail:{pane:"vendors",dataset:"vendor_data"}})));
 $("admin-product-price-import").addEventListener("click",()=>{$("admin-vendor-dataset").value="po_supplier_prices";showTab("prices").then(()=>{$("admin-price-import").open=true;});});
 $("admin-open-additional-records").addEventListener("click",()=>showTab("additional"));
 for(const button of document.querySelectorAll("[data-product-view]"))button.addEventListener("click",()=>showProductView(button.dataset.productView).catch(e=>status(e.message,true)));
 $("open-admin-studio").addEventListener("click",async()=>{
  if(!canManage(getProfile()))return say("You do not have access to this section.");
  if(!canLeave())return;scope="all";search="";
  showTool("admin-studio");$("admin").hidden=true;
  for(const button of document.querySelectorAll("[data-admin-tab]"))button.hidden=!paneAllowed(button.dataset.adminTab);
  for(const button of document.querySelectorAll("[data-admin-formula-edit]"))button.hidden=!datasetAllowed(button.dataset.adminFormulaEdit);
  const query=new URL(location.href).searchParams;const requested=query.get("section");
  // Venue bookmarks are handled by app startup; they must not hijack manual Settings navigation.
  if(requested==="vendors"||requested==="contacts"){
   activeTab=requested==="contacts"?"staffing":"vendors";if(requested!=="contacts")$("admin-vendor-dataset").value="vendor_data";
  }else if(["warehouse","products"].includes(requested)&&paneAllowed("ingredients"))activeTab="ingredients";
  else if(panes.includes(requested)&&paneAllowed(requested))activeTab=requested;
  await showTab(requested==="vendors"&&paneAllowed("vendors")?"vendors":generalSettingsTab(activeTab)?activeTab:panes.find(generalSettingsTab)||panes.find(paneAllowed));
  if(!$("admin-studio").hidden)$("admin-studio").scrollIntoView({behavior:"smooth",block:"start"});
 });
 $("close-admin-studio").addEventListener("click",()=>{if(canLeave()){showTool(null);$("open-admin-studio").focus();}});
 for(const button of document.querySelectorAll("[data-admin-tab]"))button.addEventListener("click",()=>{
  if(!paneAllowed(button.dataset.adminTab))return;
  if($("admin-studio").hidden)showTool("admin-studio");
  showTab(button.dataset.adminTab);
 });
 for(const b of document.querySelectorAll("[data-directory-tab]"))b.onclick=()=>{priceVendorScope=null;$("admin-vendor-dataset").value=b.dataset.directoryTab;showVendorDataset(b.dataset.directoryTab).catch(e=>status(e.message,true));};
 $("admin-vendor-dataset").addEventListener("change",e=>showVendorDataset(e.target.value).catch(error=>status(error.message,true)));
 for(const button of document.querySelectorAll("[data-formula-group]"))button.addEventListener("click",()=>{
  if(drinkSaving)return;if(drinkEdits.size&&!confirm("Discard unsaved matrix changes?"))return;drinkEdits.clear();
  document.querySelector("[data-meal-batch]")?.remove();formulaGroup=button.dataset.formulaGroup;batchMode=false;
  for(const tab of document.querySelectorAll("[data-formula-group]"))tab.setAttribute("aria-pressed",String(tab===button));
  $("admin-formula-type").value="";applyFormulaView();
  $("admin-save-guide-batch").hidden=true;
  refreshGrid();
 });
 $("admin-batch-guide").addEventListener("click",async()=>{
  if(formulaGroup==="alcohol"){batchMode=!batchMode;$("admin-save-guide-batch").hidden=!batchMode;renderGuide();return;}
  const visible=()=>[...$("admin-formula-grid-body").querySelectorAll("tr[data-ingredient]")].map(tr=>({id:tr.dataset.ingredient,category:tr.dataset.formulaCategory,item:latestGuide.rows.find(r=>r.id===tr.dataset.ingredient)}));
  const rows=visible(),meal=$("admin-formula-meal").value,guide=latestGuide,group=formulaGroup,identity=JSON.stringify(rows.map(r=>[r.id,r.category]));
  await openInlineMealBatch({button:$("admin-batch-guide"),rows,meal,load:()=>fetchMaster("po_rules"),current:()=>activeTab==="formulas"&&guide===latestGuide&&group===formulaGroup&&meal===$("admin-formula-meal").value&&identity===JSON.stringify(visible().map(r=>[r.id,r.category])),save:async(operations,revision)=>{await call(masterPath("po_rules"),"POST",{operation:"batch",operations,expectedRevision:revision});await refreshGrid();status(syncMessage);},status});
 });
 $("admin-save-guide-batch").addEventListener("click",()=>commitGuideRows([...$("admin-formula-grid-body").querySelectorAll("[data-guide-check]:checked")].map(x=>x.closest("tr"))));
 for(const select of ["admin-formula-meal","admin-formula-soft","admin-formula-mixer","admin-formula-service"])$(select).addEventListener("change",refreshGrid);
 $("admin-alcohol-scope").addEventListener("change",renderGuide);
 $("admin-formula-search").addEventListener("input",renderGuide);
 $("admin-formula-category").addEventListener("change",renderGuide);
 $("admin-formula-type").addEventListener("change",renderGuide);
 $("admin-refresh-guide").addEventListener("click",refreshGrid);
 for(const button of document.querySelectorAll("[data-admin-formula-edit]"))button.addEventListener("click",async()=>{activeFormulaDataset=button.dataset.adminFormulaEdit;await showDataset(activeFormulaDataset,$("admin-formula-editor"));});
}


