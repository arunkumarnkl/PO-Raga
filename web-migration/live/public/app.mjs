import {mountEventSelector} from './event-search.mjs';
import {eventSearch} from './event-search.mjs';
import {installEventClock} from "./staffing-summary.mjs";
installEventClock(document);
import {applyPODefaults,routineSaveMessage,saveNotice,errorPopup,errorMessage,loadWorkspaceModule} from "./save-notice.mjs";
import {clearGuideCheckpoints} from "./guided-event-input.mjs";
import {can,canManage,ROLE_DESCRIPTIONS} from "./permissions.mjs";
import {resolvedAppearance,logoGold} from "./appearance-preferences.mjs";
import {mountPoUI} from "./po-ui.mjs";
import {mountAdminUI} from "./admin-ui.mjs";
import {installSales} from './sales-hub.mjs';
import {mountOperationsDashboard} from "./operations-dashboard.mjs";
import {mountMenuArchive} from "./operations-menu-archive.mjs";
import {mountEventPrintStudio,linkedMenuAccess} from "./menu-linked-library.mjs";
import {basicMenuAccess,mountBasicMenu} from "./menu-basic-workspace.mjs";
import {eventGroups,eventWorkspaceSummary} from "./raga-hub.mjs";
import {mountOperationsWorkspaces} from "./operations-workspaces.mjs";
import {mountDrinksPackages} from "./drinks-package-ui.mjs";
import {mountFoodRecipeBook,makeDrinkRecipeCard} from "./food-recipe-ui.mjs";
import {mountPortfolioUI} from "./portfolio-ui.mjs";
import {mountAdditionalRecordsUI} from "./admin-additional-records-ui.mjs";
import {settingsContextFor} from "./related-settings.mjs";
// Strip marketing-only query parameters before opening any application workspace.
// Preserve the original encoding, order, duplicate functional parameters and hash.
function removeTrackingParameters(w){
 try{
  const query=w.location.search;if(!query)return false;
  const parts=query.slice(1).split('&');
  const kept=parts.filter(part=>{
   const key=part.split('=',1)[0];
   try{return !/^utm_/i.test(decodeURIComponent(key.replace(/\+/g,' ')));}catch{return true;}
  });
  if(kept.length===parts.length)return false;
  w.history.replaceState(w.history.state,'',w.location.pathname+(kept.length?'?'+kept.join('&'):'')+w.location.hash);
  return true;
 }catch{return false;}
}
removeTrackingParameters(window);
// Authentication and role-based workspace UI.
const viewIds=["setup","login","password","workspace"];
const $=id=>document.getElementById(id);
 // Collapse explanatory guidance only; live status, data, warnings and approval gates stay visible.
 function installWorkspaceHelp(root){
  if(!root)return;
  const selectors='p[data-compact-help],p.po-hint,p.ops-work-note,p.admin-note,p.plan-hint';
  const guidance=/^(Choose|Select|Use|Enter|Set|Blank|This creates|These notes|When|To |For |Each |After |Before |Suppliers and|Compose |Table Only|Single control centre)/i;
  const critical=/\b(?:error|failed|failure|invalid|unavailable|missing|warning|blocked|required|must|cannot|not approved|not saved|pending|not for service|allergen|cross.contact|approval|review)\b/i;
  const group=new WeakMap();
  const collapse=note=>{
   if(!note.isConnected||note.id||note.hidden||note.hasAttribute('role')||note.hasAttribute('aria-live')||note.closest('.ops-heading-help,[data-event-help],[data-timing-notices],[data-current-allergen-controls]')||note.querySelector('a,button,input,select,textarea,output'))return;
   if([...note.attributes].some(a=>a.name.startsWith('data-')&&a.name!=='data-compact-help'))return;
   const text=note.textContent.trim();if(!text||critical.test(text)||(!note.hasAttribute('data-compact-help')&&!guidance.test(text)))return;
   const parent=note.parentElement;if(!parent)return;
   let help=group.get(parent);
   if(!help||!help.isConnected){
    help=document.createElement('details');help.className='ops-heading-help ops-shared-help';
    const trigger=document.createElement('summary');trigger.textContent='?';trigger.setAttribute('aria-label','Section guidance');trigger.title='Section guidance';
    const body=document.createElement('div');body.className='ops-heading-help-body';help.append(trigger,body);
    const heading=[...parent.children].find(n=>n.matches('h2,h3,h4,header,.workspace-head,.ops-event-section-head'));
    if(heading?.matches('header,.workspace-head,.ops-event-section-head'))heading.append(help);
    else if(heading)heading.before(help);else note.before(help);
    group.set(parent,help);
   }
   help.querySelector('.ops-heading-help-body').append(note);
  };
  const scan=node=>{if(node.nodeType!==1||node.closest('.ops-heading-help'))return;if(node.matches(selectors))collapse(node);for(const note of node.querySelectorAll(selectors))collapse(note);};
  scan(root);new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)scan(node);}).observe(root,{childList:true,subtree:true});
 }
 installWorkspaceHelp($('workspace'));
import {installTableLayouts} from './table-layouts.mjs';
import {installViewDensity} from './view-density.mjs';
const setDensityAccount=installViewDensity($("ops-user-menu").parentElement,$("ops-user-menu"));
const topbar=$("ops-topbar");new ResizeObserver(()=>topbar.parentElement.style.setProperty("--ops-header-height",topbar.offsetHeight+"px")).observe(topbar);
const modulePin=$("ops-module-pin"),moduleRibbon=$("ops-sidebar");
function pinModules(pinned){moduleRibbon.toggleAttribute("data-ribbon-pinned",pinned);modulePin.setAttribute("aria-pressed",String(pinned));const label=pinned?"Auto-hide module ribbon":"Keep module ribbon expanded";modulePin.setAttribute("aria-label",label);modulePin.title=label;modulePin.querySelector("span").textContent=pinned?"Auto-hide":"Pin modules";}
pinModules(true);
modulePin.onclick=()=>pinModules(!moduleRibbon.hasAttribute("data-ribbon-pinned"));
for(const button of moduleRibbon.querySelectorAll(".ops-side-nav button")){const label=button.textContent.replace(button.querySelector(".ops-icon")?.textContent||"","").trim();if(label){button.setAttribute("aria-label",label);button.title=label;}}
moduleRibbon.addEventListener("click",e=>{const button=e.target.closest(".ops-side-nav button");if(button&&!moduleRibbon.hasAttribute("data-ribbon-pinned"))moduleRibbon.setAttribute("data-ribbon-dismissed","");if(e.detail>0)e.target.closest("button")?.blur();});
moduleRibbon.addEventListener("pointerleave",()=>moduleRibbon.removeAttribute("data-ribbon-dismissed"));
moduleRibbon.addEventListener("focusin",e=>{if(e.target.matches(":focus-visible"))moduleRibbon.removeAttribute("data-ribbon-dismissed");});
moduleRibbon.addEventListener("keydown",e=>{if(e.key==="Escape"){pinModules(false);document.activeElement?.blur();}});

let signedIn=null,companyLogo=null,logoVersion=0;
let cachedRecipes=null;
const titleNodes=[...document.querySelectorAll("[data-section-title]")];
const defaultTitles=new Map(titleNodes.map(node=>[node.dataset.sectionTitle,node.textContent]));
function showTitles(titles={}){
 for(const node of titleNodes){
  const key=node.dataset.sectionTitle,title=titles[key]||defaultTitles.get(key);
  // Retain intentional custom titles, but retire saved headings for the removed Venue directory.
  node.textContent=key==="vendors"&&/^(?:Venues & Suppliers|Vendors, Venues, Contacts & Prices)$/i.test(title.trim())?defaultTitles.get(key):title;
 }
}
function installTitleEditors(admin){
 $("admin-title-settings")?.remove();
 document.querySelectorAll(".admin-title-edit").forEach(node=>node.remove());
 if(!admin)return;
 const settings=document.createElement("details");settings.id="admin-title-settings";settings.append(Object.assign(document.createElement("summary"),{textContent:"Custom section titles"}));document.querySelector('[data-admin-pane="company"]').append(settings);
 for(const node of titleNodes){
  const edit=document.createElement("button");edit.type="button";edit.className="secondary admin-title-edit";edit.textContent=defaultTitles.get(node.dataset.sectionTitle);
  edit.setAttribute("aria-label","Edit title for "+defaultTitles.get(node.dataset.sectionTitle));
  edit.addEventListener("click",async()=>{
   const title=window.prompt("Section title (up to 60 characters)",node.textContent);
   if(title===null||!title.trim())return;
   try{const result=await call("/api/admin/studio/titles","POST",{key:node.dataset.sectionTitle,title:title.trim()});showTitles(result.titles);say("Title saved. GitHub JSON publishes automatically.",true);}
   catch(e){say(e.message);}
  });
  settings.append(edit);
 }
}
let activeWorkspaceGroup="",activeWorkspaceTab="",recipeWorkspaceView="drinks";
let lastPurchaseTab="open-po",lastMenuTab="open-food-recipes";
const purchaseTabs=[
 ["open-po","Drinks"],["open-cclg","CCLG"],["open-linen","Linen"],
 ["open-furniture","Furniture"],["open-ice","Ice"]
];
const purchaseKinds=new Map(purchaseTabs.map(([id,kind])=>[id,kind]));
const menuTabs=[
 ["open-food-recipes","Food Menu"],
 ["open-recipes","Cocktails"],["open-mocktails","Mocktails"],["indian","Indian Drinks"],["other","Other Drinks"],["open-soft-packages","Soft Drink Package"],["open-drinks-packages","Alcohol Package"],["open-allergen-db","Allergen Database"],["open-recipe-book","Recipe Book"],["open-basic-menu","Basic Menu Studio"],["open-menu-studio","Print Studio"]
];
const resourceTabs=[["ops-products-link","Products"],["ops-suppliers-link","Suppliers"],["open-staff-profiles","Staff profiles"],["open-resource-team","Ragasaan Team"],["open-venues","Venue profiles"]];
function showSettingsContext(scope){
 document.dispatchEvent(new CustomEvent("ops:settings-context",{detail:scope}));
}
function showWorkspaceTabs(group,activeId=""){
 const nav=$("ops-workspace-tabs");if(!nav)return;
 showSettingsContext(settingsContextFor(group));
 activeWorkspaceGroup=group||"";
 activeWorkspaceTab=activeId||"";
 nav.replaceChildren();
 if(!group){nav.hidden=true;return;}
 const title=document.createElement("strong");
 title.className="ops-workspace-tabs-title";
 title.textContent=group==="resource"?"Resource":group==="purchase"?"Purchase Orders":group==="staffing"?"Staffing":"Menu Card";
 nav.setAttribute("aria-label",title.textContent+" sections");
 if(group==="staffing"){
  nav.replaceChildren();nav.hidden=true;dashboard.highlight("staffing");return;
 }
 const staff="open-staff-profiles",team="open-resource-team";
 const together=group==="resource"&&!$(staff).hidden&&!$(team).hidden;
 const entries=(group==="resource"?resourceTabs.filter(([id])=>!together||id!==team):group==="purchase"?purchaseTabs:[["open-ops-event-sheet","Event Menus"],...menuTabs]).filter(([id])=>availableTab(id));
 if(group==="purchase"||group==="menu"){
  const picker=document.createElement("select");picker.className="raga-workspace-picker";
  picker.setAttribute("aria-label",group==="purchase"?"Purchase order type":"Menu workspace");
  if(group==="menu"){
   const groups=[["Event Menus",["open-ops-event-sheet"]],["Menu Library",["open-basic-menu"]],["Recipes",["open-food-recipes","open-recipe-book","open-recipes","open-mocktails","indian","other","open-allergen-db"]],["Drinks Packages",["open-soft-packages","open-drinks-packages"]],["Print Studio",["open-menu-studio"]]];
   for(const [label,ids] of groups){const options=entries.filter(([id])=>ids.includes(id));if(!options.length)continue;const optgroup=document.createElement("optgroup");optgroup.label=label;for(const [id,name] of options)optgroup.append(new Option(id==="open-basic-menu"?"Basic menus":name,id));picker.append(optgroup);}
  }else for(const [id,label] of entries)picker.append(new Option(label,id));
  if(entries.some(([id])=>id===activeId))picker.value=activeId;
  picker.onchange=()=>{
   if(group==="purchase")void openPurchaseWorkspace(purchaseKinds.get(picker.value));
   else if(picker.value!==activeWorkspaceTab&&availableTab(picker.value)){if(picker.value==="open-ops-event-sheet")$(picker.value).dataset.requestedEventSection="menu";$(picker.value)?.click();}
  };
  nav.append(picker);
  if(group==="purchase"&&availableTab("po-history-open")){
   const history=document.createElement("button");history.type="button";history.textContent="Saved POs";
   history.setAttribute("aria-current",activeId==="po-history-open"?"page":"false");
   history.onclick=()=>$("po-history-open").click();nav.append(history);
  }
 }else for(const [id,label] of entries){
  if(together&&id===staff&&[staff,team].includes(activeId)){
   const picker=document.createElement("select");picker.className="ops-workspace-tab is-active";picker.setAttribute("aria-label","Staff profiles");
   picker.add(new Option("Staff profiles · Directory",staff));picker.add(new Option("Staff profiles · Ragasaan Team",team));picker.value=activeId;picker.onchange=()=>$(picker.value).click();nav.append(picker);continue;
  }
  const b=document.createElement("button");b.type="button";b.className="ops-workspace-tab"+(id===activeId?" is-active":"");b.textContent=label;b.dataset.workspaceTarget=id;b.setAttribute("aria-current",id===activeId?"page":"false");b.onclick=()=>$(id)?.click();nav.append(b);
 }
 nav.hidden=false;
 dashboard.highlight(group==="resource"?"resource":group==="purchase"?"purchaseGroup":"menuGroup",entries.find(([id])=>id===(together&&activeId===team?staff:activeId))?.[1]||"");
}
const workspaceRoutes=new Map([
 ["sales-hub",{button:"open-proposals",module:"dashboard"}],
 ["dashboard-portfolio-root",{button:"open-portfolio",module:"dashboard"}],
 ["dashboard-home",{button:"open-dashboard",module:"dashboard"}],
 ["planning-workspace",{button:"open-planning",module:"planning"}],
 ["po-workspace",{button:"open-po",module:"orders"}],
 ["po-history",{button:"po-history-open",module:"history"}],
 ["recipe-catalogue",{button:"open-recipes",module:"recipes"}],
 ["admin-studio",{button:"open-admin-studio",module:"admin"}],
 ["menu-workspace",{button:"open-menu-studio",module:"menu"}],
 ["ops-dispatch-workspace",{button:"open-stock",module:"stock"}],
 ["ops-kitchen-workspace",{button:"open-ops-kitchen",module:"kitchen"}],
 ["ops-event-workspace",{button:"open-ops-event-sheet",module:"event"}],
 ["ops-finance-workspace",{button:"open-ops-finance",module:"finance"}],
 ["ops-routing-workspace",{button:"open-ops-routing",module:"routing"}],
 ["ops-basic-menu-workspace",{button:"open-basic-menu",module:"event"}],
 ["recipe-book-workspace",{button:"open-recipe-book",module:"recipeBook"}],
 ["staff-profiles-workspace",{button:"open-staff-profiles",module:"staffProfiles"}],
 ["venue-profiles-workspace",{button:"open-venues",module:"venues"}]
]);
const toolPanels=[...workspaceRoutes.keys()];
const planningControls=new Map([
 ["Plan","open-planning"],["Build","open-po"],["Order history","po-history-open"],
 ["CCLG","open-cclg"],["Linen","open-linen"],["Furniture","open-furniture"],["Ice","open-ice"],
 ["Staffing","open-staffing"],["Report","open-planning-report"],["Stock","open-stock"],
 ["Dispatch","open-dispatch"],["Admin","open-planning-admin"]
]);
function markPlanningControl(tab){
 const current=planningControls.get(tab)||"open-planning";
 for(const id of planningControls.values()){
  if(id===current)$(id)?.setAttribute("aria-current","page");
  else $(id)?.removeAttribute("aria-current");
 }
}
function availableTab(id){return $(id)?.hidden===false;}
 // Header controls delegate to the existing visible controls; no duplicate save path.
 const pageActionSpecs={
  "ops-event-workspace":[],
  "po-workspace":[["Save & return","#po-save-return"],["Save","#po-save-draft"],["Preview & save","#po-toggle-export"]],
  "planning-workspace":[["Save PO","button[data-final]"],["Save draft","button[data-save]"],["Print",'button[data-op="print-planning"]'],["+ Event",'button[data-op="add-event"]']],
  "ops-kitchen-workspace":[["Save preparation",'button[data-ops-action="yellow-prepare"],button[data-ops-action="blue-prepare"],button[data-ops-action="zone-save"]'],["Print",'button[data-ops-action="yellow-print"],button[data-ops-action="blue-print-event"],button[data-ops-action="print-a3"]']],
  "ops-dispatch-workspace":[["Save preparation",'button[data-ops-action="yellow-prepare"],button[data-ops-action="blue-prepare"],button[data-ops-action="zone-save"]'],["Print",'button[data-ops-action="yellow-print"],button[data-ops-action="blue-print-event"],button[data-ops-action="print-a3"]']]
 };
 let headerObserver=null,headerActionPanel=null,headerActionShadow=null,headerFrame=0;
 const actionVisible=node=>!!node&&node.isConnected&&!node.closest("[hidden],[data-event-inactive]")&&node.getClientRects().length>0;
 function refreshHeaderActions(){
  const box=$("ops-page-actions");if(!box)return;
  const panel=headerActionPanel,scope=panel?.id==="planning-workspace"?$("planning-host")?.shadowRoot:panel;
  const specs=pageActionSpecs[panel?.id]||[],current=new Map();
  if(scope&&!panel.hidden)for(const [label,selector] of specs){
   const target=[...scope.querySelectorAll(selector)].find(actionVisible);
   if(target)current.set(label,{target,disabled:target.disabled===true});
  }
  let overflow=box.querySelector("[data-header-overflow]");
  if(current.size>3&&!overflow){overflow=document.createElement("details");overflow.dataset.headerOverflow="";overflow.className="raga-context-actions";const label=document.createElement("summary");label.textContent="More";overflow.append(label);box.append(overflow);}
  for(const b of box.querySelectorAll("[data-header-action]"))if(!current.has(b.dataset.headerAction))b.remove();
  for(const [label,{target,disabled}] of current){
   let b=[...box.querySelectorAll("[data-header-action]")].find(x=>x.dataset.headerAction===label);
   if(!b){b=document.createElement("button");b.type="button";b.className="secondary ops-page-action";b.dataset.headerAction=label;b.textContent=label;box.append(b);}
   if(current.size>3&&[...current.keys()].indexOf(label)>=3)overflow.append(b);
   else if(b.parentElement!==box)box.insertBefore(b,overflow||null);
   b.disabled=disabled;
   b.onclick=()=>{if(panel.hidden||!actionVisible(target)||target.disabled)return;if(label==="Re-use"){target.scrollIntoView({block:"start",behavior:"smooth"});target.querySelector("input,select,button")?.focus({preventScroll:true});}else target.click();};
  }
  if(current.size<=3)overflow?.remove();
 }
 function observeHeaderActions(panel){
  headerObserver?.disconnect();headerActionPanel=panel;headerActionShadow=null;
  cancelAnimationFrame(headerFrame);
  const refresh=()=>{cancelAnimationFrame(headerFrame);headerFrame=requestAnimationFrame(refreshHeaderActions);};
  if(panel){headerObserver=new MutationObserver(refresh);const opts={subtree:true,childList:true,attributes:true,attributeFilter:["hidden","disabled","data-event-inactive","aria-selected","style","open"]};headerObserver.observe(panel,opts);
   const shadow=panel.id==="planning-workspace"?$("planning-host")?.shadowRoot:null;if(shadow){headerObserver.observe(shadow,opts);headerActionShadow=shadow;}}
  refreshHeaderActions();
 }
 function showTool(active){
  const ta=$('takeaway-page');
  ta.hidden=active!=='takeaway-page';
  if(ta.hidden){ta.firstElementChild?.cleanup?.();ta.replaceChildren()}

  const direct=$("direct-event");
  direct.hidden=!["po-workspace","menu-workspace","ops-basic-menu-workspace","recipe-catalogue","ops-finance-workspace","ops-kitchen-workspace"].includes(active)||!can(signedIn,"planning","add");
  direct.onclick=async()=>{
   if(!can(signedIn,"planning","add"))return;
   await openPlanningPanel("Plan");if(!$("planning-workspace").hidden)planningUI?.startEvent();
  };
  if(active!=="sales-hub"&&!$("sales-hub").hidden)salesHub?.clear();
  if(active!=="planning-workspace")planningNavigation++;
  if(!active)rememberPlanningEvent(null);
  if(active==="dashboard-home"||!active||active==="ops-event-workspace")eventWorkspaceReturnId="";
  $("selected-event-return").hidden=!active||active==="dashboard-home"||(!eventWorkspaceReturnId&&active==="planning-workspace")||!selectedPlanningEvent;
  const returnButton=$("selected-event-return").querySelector("button");
  if(returnButton)returnButton.textContent=eventWorkspaceReturnId?"← Return to Event Sheet":"← Return to Event Planning / selected event";
  refreshEventShortcut(active);
  if(active!=="staff-profiles-workspace")$("staff-profiles-workspace").replaceChildren();
  if(active!=="venue-profiles-workspace")$("venue-profiles-workspace").replaceChildren();
  if(active!=="po-workspace")poUI.leave();
  if(active!=="recipe-catalogue")drinksPackages.close();
  for(const [id,{button}] of workspaceRoutes){
   $(id).hidden=id!==active;
   if(id===active)$(button).setAttribute("aria-current","page");
   else $(button).removeAttribute("aria-current");
  }
  for(const id of ["open-overview","open-staffing","open-planning-admin","open-cclg","open-linen","open-furniture","open-ice","open-planning-report","open-dispatch"])$(id).removeAttribute("aria-current");
  if(active!=="admin-studio")$("admin").hidden=true;
  const operation=active==="takeaway-page"?"takeaway":workspaceRoutes.get(active)?.module||"dashboard";
  dashboard.highlight(operation);
  if(active==="po-workspace"){lastPurchaseTab="open-po";showWorkspaceTabs("purchase","open-po");}
  else if(active==="po-history"){lastPurchaseTab="po-history-open";showWorkspaceTabs("purchase","po-history-open");}
  else if(active==="menu-workspace"){showWorkspaceTabs("menu","open-menu-studio");}
  else if(active==="recipe-book-workspace"){lastMenuTab="open-recipe-book";showWorkspaceTabs("menu",lastMenuTab);}
  else if(active==="ops-basic-menu-workspace"){showWorkspaceTabs("menu","open-basic-menu");}
  else if(active==="recipe-catalogue"){const target=({food:"open-food-recipes",drinks:"open-recipes",mocktails:"open-mocktails",indian:"indian",other:"other",soft:"open-soft-packages",packages:"open-drinks-packages"})[recipeWorkspaceView]||"open-recipes";lastMenuTab=target;showWorkspaceTabs("menu",target);}
  else if(operation==="staffProfiles"||operation==="venues")showWorkspaceTabs("resource",operation==="venues"?"open-venues":"open-staff-profiles");
  else showWorkspaceTabs(null);
  if(!activeWorkspaceGroup)showSettingsContext(settingsContextFor("",active));
  setThemeScope(active==="po-workspace"?"drinks":active==="planning-workspace"?"planning":"workspace");

  observeHeaderActions(active?$(active):null);
 }
function drinkGroup(c){
 c=(c||"").trim();
 return /mocktail/i.test(c)?"mocktails":/^indian drinks?$/i.test(c)?"indian":/^(cocktails?|vodka|gin|whisk[e]?y|rum|tequila|martini|bubbly|shots?|pimms)$/i.test(c)?"drinks":"other";
}
function recipeResults(book=false){
 book=book===true;
 const query=$(book?"recipe-book-filter":"recipe-filter").value.trim().toLowerCase(),out=$(book?"recipe-book-results":"recipe-results");
 out.replaceChildren();
 const allItems=recipe=>[...(recipe.ingredients||[]),...(recipe.glassware||[]),...(recipe.garnish||[])];
 const category=book?$("recipe-book-category").value:"";
 const filtered=(cachedRecipes||[]).filter(recipe=>(book?(!category||recipe.category===category):drinkGroup(recipe.category)===recipeWorkspaceView||recipeWorkspaceView==="mocktails"&&drinkGroup(recipe.category)==="indian")&&[recipe.name,recipe.category,...allItems(recipe).map(x=>x.name)].join(" ").toLowerCase().includes(query));
 $(book?"recipe-book-count":"recipe-count").textContent=filtered.length+" matching drinks";
 const node=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el;};
 const layout=node("div");layout.className="catalogue-split";const list=node("aside"),pane=node("section");list.className="catalogue-list";pane.className="catalogue-preview";layout.append(list,pane);out.append(layout);
 const choices=[];function show(item){pane.replaceChildren();for(const c of choices)c.button.setAttribute("aria-pressed",String(c.item===item));draw(item);}
 function draw(item){pane.append(makeDrinkRecipeCard(item,say));}
 for(const item of filtered){const button=node("button",item.name);button.type="button";button.className="catalogue-choice";button.append(node("small",item.category));button.addEventListener("click",()=>show(item));choices.push({item,button});list.append(button);}
 if(filtered.length)show(filtered[0]);else pane.append(node("p","No matching drinks."));
}
const errorText={
 FLOOR_ATTACHMENT_REVISION_CONFLICT:"The Event Sheet has changed. Save or retain your current edits, reload the saved sheet and select the floor plan again.",
 FLOOR_ATTACHMENT_SCOPE_CHANGED:"The selected meal or hall has changed. Save and reload Event Information before attaching the floor plan.",
 FLOOR_ATTACHMENT_NAME_INVALID:"Choose a filename of at most 150 characters, without path separators.",
 FLOOR_ATTACHMENT_TOO_LARGE:"Choose a floor plan file under 5 MB (PDF, PNG or JPEG).",
 FLOOR_ATTACHMENT_TYPE_INVALID:"The file contents do not match a supported PDF, PNG or JPEG file.",
 INVALID_FLOOR_ATTACHMENT:"The floor plan file could not be read. Select the original PDF, PNG or JPEG again.",
 SELECT_ACTIVE_ALLERGEN_MASTER_DISH:"Choose an active dish from the allergen database before saving.",
 CLIENT_REVIEW_STALE:"The saved Event Sheet or menu revision no longer matches. Save the current Event Sheet, review and save Menu & Allergens, then preview the portal again.",
 EVENT_REVIEW_EXPIRED:"This event date has passed. New client review links cannot be created for an expired event.",
 INVALID_EVENT_DATE:"Check the saved event date before creating a client review link.",
 LOGIN_REQUIRED:"Sign in to continue.",INVALID_CREDENTIALS:"Incorrect username or password.",PIN_LOGIN_FAILED:"PIN sign-in failed. After five failed attempts use your password to re-enrol.",PIN_WEAK:"Choose four digits, not a common or sequential PIN.",PIN_NOT_ALLOWED:"PIN access is not permitted for this account.",PIN_NOT_ENABLED:"PIN access has not been enabled.",
 TOO_MANY_ATTEMPTS:"Too many login attempts. Try again in 15 minutes.",
 SETUP_SECRET_REQUIRED:"The one-time Admin setup secret is not configured.",
 RATE_LIMIT_SECRET_REQUIRED:"Login rate limiting is not configured.",
 SETUP_KEY_INVALID:"Incorrect one-time setup key.",
 ALREADY_CONFIGURED:"The first Admin has already been created. Sign in instead.",
 CSRF_CHECK_FAILED:"Security token invalid. Refresh the page and sign in again.",
 PASSWORD_POLICY_FAILED:"Use a new password of 14–128 characters, without the username.",
 USE_USERNAME_3_TO_40_AND_PASSWORD_14_TO_128:"Username must be 3–40 letters/numbers/._- and password 14–128 characters.",
 USERNAME_ALREADY_EXISTS_OR_WRITE_FAILED:"Username already exists or account could not be created.",
 ROLE_FORBIDDEN:"This action isn’t allowed for your role.",
 MAILBOX_CONNECTION_REQUIRED:"Connect Gmail under Admin Settings → Email Configuration before sending.",
 GMAIL_RECONNECT_REQUIRED:"Reconnect Gmail under Admin Settings → Email Configuration before sending.",
 MAIL_RECIPIENTS_CHANGED_REFRESH:"The recipient, template or order changed. Review the email again.",
 PO_ALREADY_SUBMITTED_OR_PENDING:"This email was already submitted or is pending. Check Gmail Sent before retrying.",
 INVALID_MAIL_ROUTE:"Use one @ragasaan.com address per reply or CC field.",
 INVALID_MAIL_TEMPLATE:"Check the template placeholders. Each email body must contain {{details}} exactly once.",
 VIEW_PERMISSION_REQUIRED:"Turn on View for this feature first.",
 INVALID_PERMISSIONS:"Those permissions could not be saved.",
 INVALID_EMAIL_RECIPIENTS:"Enter valid email addresses separated by commas or semicolons.",
 INVALID_COMPANY_LOGO:"Choose a valid PNG or JPG no larger than 2,400 pixels in either direction.",
 COMPANY_LOGO_TOO_LARGE:"Choose a company logo up to 384 KB.",
 CANNOT_DELETE_SELF:"You can’t delete the account you’re signed in with.",
 PROTECTED_ADMIN_ACCOUNT:"The original administrator account is protected.",
 USER_NOT_FOUND:"This user is no longer available. Refresh the user list.",
  INVALID_USERNAME:"Enter a valid login name using 3–40 letters, numbers, dots, dashes or underscores.",
  USERNAME_ALREADY_EXISTS:"Login name already in use.",
  INVALID_EMAIL_RECIPIENTS:"Enter valid email addresses separated by commas or semicolons.",
 PASSWORD_CHANGE_REQUIRED:"You must change your password before continuing.",
 D1_NOT_CONFIGURED:"Secure database is not connected.",
 D1_SCHEMA_MISSING:"The purchase-order database is missing its tables. Apply the PO migrations to the correct D1 database.",
 PO_MASTER_NOT_READY:"The purchase-order master is missing or incomplete. Check the PO D1 binding and master import.",
 MANUAL_GUIDE_QUANTITY_REQUIRED:"Enter a manual Reception or Dinner quantity on each red row before saving.",
 REVISION_CONFLICT:"This order has changed. Refresh Stored POs and try again.",
 MENU_DRAFT_REVISION_CONFLICT:"The linked menu has changed. Reopen the event and review the latest menu and itinerary before saving.",
 SAVE_ITINERARY_BEFORE_OTHER_CHANGES:"Save the Itinerary section first, then save the other Event Sheet changes. Review the linked menu before approval.",
 SERVER_ERROR:"The server encountered an error. Check Cloudflare logs without sharing secrets."
};
function say(message,success=false){const target=$("status");target.classList.toggle("success",success);if(success&&routineSaveMessage(message)){saveNotice(target);return;}if(!success&&errorMessage(message)){errorPopup(message,target);return;}target.hidden=false;target.textContent=message;}
function paintCompanyLogo(){
 const image=$("po-company-header-logo");
 const visible=companyLogo&&!$("workspace").hidden;
 if(visible)image.src=companyLogo;else image.removeAttribute("src");
 image.hidden=!visible;
 const sidebar=$("ops-sidebar-logo"),fallback=$("ops-sidebar-logo-fallback");
 if(sidebar){if(visible)sidebar.src=companyLogo;else sidebar.removeAttribute("src");sidebar.hidden=!visible;}
 if(fallback)fallback.hidden=visible;
}
function setCompanyLogo(value){
 const version=++logoVersion;companyLogo=value||null;paintCompanyLogo();
 const root=document.documentElement;root.style.removeProperty("--brand-logo-gold");
 if(!companyLogo)return;
 const image=new Image();image.onload=()=>{
  if(version!==logoVersion||companyLogo!==value||!signedIn)return;
  try{const canvas=document.createElement("canvas"),scale=Math.min(1,240/Math.max(image.naturalWidth,image.naturalHeight));
   canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
   const context=canvas.getContext("2d",{willReadFrequently:true});context.drawImage(image,0,0,canvas.width,canvas.height);
   const gold=logoGold(context.getImageData(0,0,canvas.width,canvas.height).data);
   if(gold)root.style.setProperty("--brand-logo-gold",gold);
  }catch{/* Keep the safe fallback if logo pixels are unavailable. */}
 };image.src=companyLogo;
}
function show(id){if(id==="login"){window.ragaLayoutCleanup?.();void refreshPinLogin();}if(id==="workspace")void refreshPinSettings();for(const view of viewIds)$(view).hidden=view!==id;$("workspace-nav").hidden=id!=="workspace";document.body.classList.toggle("ops-unified",id==="workspace");if(id!=="workspace"){resetWarehouseAlert();companyLogo=null;document.documentElement.style.removeProperty("--brand-logo-gold");}paintCompanyLogo();}
async function call(path,method="GET",data=null,extra={},signal){
 // Share only overlapping identical workspace reads. Writes invalidate the
 // group before dispatch; completed results never persist as a cache.
 if(method!=="GET")call.inflight?.clear();
 if(signedIn&&method==="GET"&&data===null&&!signal&&extra&&Object.keys(extra).length===0&&
    (path.startsWith("/api/ops/tasks?view=")||["/api/auth/me","/api/ops/events","/api/portfolio/events","/api/po/workspace-settings","/api/appearance","/api/po/titles","/api/admin/studio/titles"].includes(path))){
  const group=call.inflight??=new Map(),prior=group.get(path);
  if(prior&&prior.profile===signedIn)return structuredClone(await prior.task);
  const entry={profile:signedIn,task:requestJSON(path,method,data,extra,signal)};
  group.set(path,entry);
  try{return structuredClone(await entry.task);}
  finally{if(group.get(path)===entry)group.delete(path);}
 }
 return requestJSON(path,method,data,extra,signal);
}
async function requestJSON(path,method,data,extra,signal){
 const headers={...extra};if(data!==null)headers["Content-Type"]="application/json";
 if(signedIn?.csrf&&method!=="GET")headers["X-CSRF-Token"]=signedIn.csrf;
 const request=()=>fetch(path,{method,signal,credentials:"same-origin",headers,body:data===null?undefined:JSON.stringify(data),cache:"no-store"});
 const profile=signedIn;
 let response=await request();
 // Bound retries to two for transient reads. Never replay a write with uncertain outcome.
 const transient=()=>[502,503,504].includes(response.status);
 const read=method==="GET";
 for(let attempt=0;attempt<2&&read&&transient()&&!signal?.aborted;attempt++){
  const hint=response.headers.get("retry-after")?.trim();
  const ms=!hint?(400+Math.random()*400)*2**attempt:/^\d+$/.test(hint)?Number(hint)*1000:Date.parse(hint)-Date.now();
  if(!Number.isFinite(ms)||ms>3000)break;
   response.body?.cancel().catch(()=>{});
   await new Promise(resolve=>setTimeout(resolve,Math.max(attempt?1000:350,ms)));
   if(signal?.aborted||profile!==signedIn)throw new DOMException("Cancelled","AbortError");
   response=await request();
 }
 const ray=response.headers.get("cf-ray")||"";
 const details="HTTP "+response.status+(response.redirected?" · redirected":"")+(/^[a-zA-Z0-9-]{1,80}$/.test(ray)?" · Ref "+ray:"");
 const advice=read?"Try loading again shortly.":"Action unconfirmed. Check the saved record before trying again.";
 let result;try{result=await response.json();}catch{
  // An upstream proxy error or sign-in redirect can return HTML rather than
  // the Worker's JSON error envelope. Keep diagnostics without leaking bodies.
  if(transient())throw Error("Service unavailable · "+details+" · "+advice);
  throw Error("Invalid server response · "+details+(response.redirected?" · Check sign-in":""));
 }
 if(!response.ok){const reason=errorText[result?.error]||(result?.error==="INVALID_INPUT"&&result.message?result.message:result?.error)||"Request failed";const e=Error(transient()?reason+" · "+details+" · "+advice:reason);if(Array.isArray(result?.details))e.details=result.details.filter(x=>typeof x==="string").slice(0,200);throw e;}
 return result;
}
// Cross-workspace preparation alerts. Poll only visible authenticated views;
 // same-origin saves refresh immediately. Existing stale alerts survive a read error.
let warehouseAlertProfile=null,warehouseAlertBusy=false,warehouseAlertKeys=null,warehouseAlertTimer=0,warehouseAlertAudio=null;
const warehouseAlertChannel=typeof BroadcastChannel==="function"?new BroadcastChannel("ragasaan-workspace-updates"):null;
function resetWarehouseAlert(){warehouseAlertProfile=null;warehouseAlertKeys=null;const root=$("ops-global-dispatch-alert");if(root){root.hidden=true;root.open=false;$("ops-global-dispatch-message").textContent="";}}
async function checkWarehouseAlerts(){
 const profile=signedIn,root=$("ops-global-dispatch-alert");
 if(!root||!profile||profile.mustReset||$("workspace").hidden||document.hidden)return;
 if(warehouseAlertProfile!==profile){resetWarehouseAlert();warehouseAlertProfile=profile;}
 if(warehouseAlertBusy||!(can(profile,"eventSheets")||can(profile,"kitchenDashboard"))||profile.finance)return;
 warehouseAlertBusy=true;
 try{
  const data=await call("/api/ops/dispatch-alerts");if(signedIn!==profile||warehouseAlertProfile!==profile||$("workspace").hidden)return;
  const rows=data.alerts||[],keys=new Set(rows.map(r=>r.eventId+":"+r.zone+":"+r.status)),newAlert=warehouseAlertKeys&&[...keys].some(k=>!warehouseAlertKeys.has(k));warehouseAlertKeys=keys;
  root.hidden=!rows.length&&!data.more;
  $("ops-global-dispatch-count").textContent=(rows.length+(data.more?"+":""))+" need review";if(root.hidden)root.open=false;
  $("ops-global-dispatch-message").textContent=rows.length?rows.slice(0,4).map(r=>r.zone+" · "+(r.eventNo||r.date)+" — "+r.status).join(" · ")+(rows.length>4||data.more?" · More in preparation":""):data.more?"More events not checked here.":"";
  const button=$("ops-global-dispatch-open"),kitchen=!$("open-ops-kitchen").hidden,stock=!$("open-stock").hidden&&(!kitchen||rows[0]?.zone==="BLUE");
  button.hidden=!stock&&!kitchen;button.textContent=stock?"Open UNIT Prep":"Open Kitchen";button.onclick=()=>{root.open=false;$(stock?"open-stock":"open-ops-kitchen").click();};
  if(newAlert&&warehouseAlertAudio?.state==="running"){const a=warehouseAlertAudio,o=a.createOscillator(),g=a.createGain();g.gain.value=.06;o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+.22);}
 }catch{/* Don't clear a verified warning when a read is unavailable. */}
 finally{warehouseAlertBusy=false;}
}
function scheduleWarehouseAlerts(){clearTimeout(warehouseAlertTimer);warehouseAlertTimer=setTimeout(()=>void checkWarehouseAlerts(),500);}
warehouseAlertChannel?.addEventListener("message",e=>{if(["po-saved","planning-updated","warehouse-requirements-saved"].includes(e.data))scheduleWarehouseAlerts();});
window.addEventListener("focus",scheduleWarehouseAlerts);document.addEventListener("visibilitychange",()=>{if(!document.hidden)scheduleWarehouseAlerts();});
setInterval(()=>void checkWarehouseAlerts(),60000);
document.addEventListener("pointerdown",()=>{if(!signedIn||warehouseAlertAudio?.state==="running")return;try{warehouseAlertAudio??=new AudioContext();void warehouseAlertAudio.resume().catch(()=>{});}catch{}},{passive:true});
const fields=form=>Object.fromEntries(new FormData(form).entries());
let pinLoginEpoch=0;
function pinLoginMode(pin){$("pin-login-form").hidden=!pin;$("login-form").hidden=pin;$("pin-login-toggle").textContent=pin?"Use password instead":"Use PIN instead";$("pin-login-form").elements.pin.value="";}
async function refreshPinLogin(){
 const epoch=++pinLoginEpoch;pinLoginMode(false);$("pin-login-toggle").hidden=true;
 try{const r=await call("/api/auth/pin/options");if(epoch!==pinLoginEpoch||signedIn||$("login").hidden)return;const select=$("pin-login-form").elements.id;select.replaceChildren();for(const account of r.accounts||[]){const option=document.createElement("option");option.value=account.id;option.textContent=account.label;select.append(option);}if(select.options.length){$("pin-login-toggle").hidden=false;pinLoginMode(true);}}catch{/* Password sign-in remains usable. */}
}
async function refreshPinSettings(){const profile=signedIn;const panel=$("pin-account-settings");panel.hidden=true;try{const r=await call("/api/auth/pin/options");if(signedIn===profile&&profile&&!profile.mustReset)panel.hidden=!r.canEnroll;}catch{}}
$("pin-login-toggle").addEventListener("click",()=>pinLoginMode($("pin-login-form").hidden));
$("pin-login-form").addEventListener("submit",async event=>{
 event.preventDefault();const form=event.currentTarget,values=fields(form);buttonBusy(form,true);
 try{const profile=await call("/api/auth/pin/login","POST",{id:values.id,pin:values.pin});++pinLoginEpoch;form.reset();say("Signed in.",true);await showProfile(profile);}
 catch(e){say(e.message);}
 finally{form.elements.pin.value="";buttonBusy(form,false);}
});
$("pin-enroll-form").addEventListener("submit",async event=>{
 event.preventDefault();const form=event.currentTarget,values=fields(form);if(values.pin!==values.confirmPin)return say("PIN entries do not match.");buttonBusy(form,true);
 try{await call("/api/auth/pin/enroll","POST",{password:values.password,pin:values.pin});say("PIN enabled on this device.",true);form.reset();}
 catch(e){say(e.message);}
 finally{form.reset();buttonBusy(form,false);}
});
$("pin-remove-device").addEventListener("click",async()=>{try{await call("/api/auth/pin/remove-device","POST",{});$("pin-enroll-form").reset();say("Device trust removed. Use your password next time.",true);}catch(e){say(e.message);}});

const buttonBusy=(form,yes)=>{const button=form.querySelector('button[type="submit"]');if(button)button.disabled=yes;};
async function start(){
 say("");try{
  const profile=await call("/api/auth/me");signedIn=profile;return showProfile(profile);
 }catch(e){
  if(e.message!=="Sign in to continue.")return say(e.message);
  clearGuideCheckpoints();document.querySelectorAll("dialog.luxMenu,dialog.sheet-history").forEach(d=>d.close());signedIn=null;
 }
 try{const status=await call("/api/setup/status");show(status.needsSetup?"setup":"login");}
 catch(e){say(e.message);}
}
let appearanceSettings=null,themeScope="workspace",accountAppearance=null;

function setThemeScope(scope=themeScope){
 themeScope=scope;
 const {theme,density,accent}=resolvedAppearance(appearanceSettings,scope,accountAppearance);
 const page=document.documentElement;page.dataset.poTheme=theme;page.dataset.poDensity=density;page.style.setProperty("--review-accent",accent);
 const host=$("planning-host");if(host){host.dataset.poTheme=theme;host.dataset.poDensity=density;host.dataset.opsUnified="true";}
}
function applyWorkspaceAppearance(settings){
 appearanceSettings=settings;
 applyPODefaults(settings?.wizardDefaults,settings?.navigation);
 poUI.setNavigation(settings?.navigation);
 setThemeScope();
}
function showAccountAppearance(data){
 accountAppearance=data?.defaults&&data?.personal?data:null;
 setThemeScope();
}
let selectedHistoryKind="CCLG",planningUI=null,planningMountPromise=null,planningEpoch=0,planningNavigation=0;
function resetPlanningWorkspace(){
 planningEpoch++;
 planningUI?.dispose();
 planningUI=planningMountPromise=null;
 const old=$("planning-host"),fresh=document.createElement("div");
 fresh.id=old.id;old.replaceWith(fresh);
}
async function openPlanningPanel(tab="Plan",planId=null,marker=null){
 if(tab==="Report"&&!can(signedIn,"reports")){say("Your account does not have Reports access.");return;}
 if(tab==="Admin"){if(signedIn?.role==="Admin")document.querySelector('[data-admin-tab="users"]').click();return;}
 const epoch=planningEpoch,visit=++planningNavigation;
 const outdated=()=>epoch!==planningEpoch||visit!==planningNavigation;
 try{
  showTool("planning-workspace");
  $("dashboard-portfolio-root").hidden=true;
  const control=planningControls.get(tab);
  const poTab=purchaseTabs.some(([id])=>id===control)?control:"";
  if(poTab){lastPurchaseTab=poTab;showWorkspaceTabs("purchase",poTab);}
  else if(tab==="Staffing")showWorkspaceTabs("staffing","open-staffing");
  if(!planningUI){
   const joining=!!planningMountPromise;
   if(!planningMountPromise){
    planningMountPromise=(async()=>{
     const host=$("planning-host"),shadow=host.shadowRoot||host.attachShadow({mode:"open"});
     if(headerActionPanel?.id==="planning-workspace"&&headerActionShadow!==shadow)observeHeaderActions(headerActionPanel);
     host.dataset.poTheme=document.documentElement.dataset.poTheme||"gold";
     host.dataset.poDensity=document.documentElement.dataset.poDensity||"compact";
     host.dataset.opsUnified="true";
     if(!shadow.querySelector("link[data-planning-style]")){
      const link=document.createElement("link");link.rel="stylesheet";link.href="/planning.css";link.dataset.planningStyle="true";shadow.append(link);
      const wizard=document.createElement("link");wizard.rel="stylesheet";wizard.href="/po-wizard.css";shadow.append(wizard);
     }
     if(!shadow.querySelector("#planning-shell")){
      const shell=document.createElement("div");shell.id="planning-shell";
      shell.innerHTML='<span id="role-label" hidden></span><nav id="navigation" aria-label="Planning view"></nav><div id="notice" role="status" aria-live="polite" hidden></div><div id="screen"><p>Loading event planning…</p></div><dialog id="drawer" aria-labelledby="drawer-title"><div class="drawer-header"><h2 id="drawer-title"></h2><button type="button" data-op="close">Close</button></div><div id="drawer-content"></div></dialog><section id="print-area" aria-label="Planning print layout"></section>';
      shadow.append(shell);
     }
     const module=await loadWorkspaceModule("./planning.mjs",()=>import("./planning.mjs"));
     if(epoch!==planningEpoch)return;
     const mounted=await module.mountPlanning({host:shadow,picker:mountEventSelector,workspace:true,takeawayButton,initialTab:tab,initialPlan:planId,getProfile:()=>signedIn,viewAccount:signedIn?.username||"",
      plannerPO:!signedIn?.planningOnly&&can(signedIn,"orders"),createDrinks:can(signedIn,"orders","add"),onStandaloneDrinks:()=>poUI.openNew(),
      eventTasks:()=>({event:!$("open-ops-event-sheet").hidden,packages:!$("open-drinks-packages").hidden&&can(signedIn,"eventSheets","edit"),finance:!$("open-ops-finance").hidden||signedIn?.planningRole==="Planner",kitchen:!$("open-ops-kitchen").hidden,dispatch:!$("open-stock").hidden,print:!$("open-menu-studio").hidden&&linkedMenuAccess(signedIn,can,location.origin)}),
      onEventTask:openSelectedEventTask,onSelectEvent:rememberPlanningEvent,onEventPlanningView:view=>{$("planning-workspace").dataset.eventPlanningView=view;if(!$("planning-workspace").hidden&&!activeWorkspaceGroup)dashboard.highlight("planning",view==="register"?"Event View · Monthly / yearly":String(view).toLowerCase().includes("folder")?"Folder view · Event records":"Planning view · Weekly / monthly / yearly");},
      standaloneCCLG:!signedIn?.planningOnly&&!signedIn?.finance&&can(signedIn,"orders"),
      getSelectedEvent:()=>selectedPlanningEvent,historyKind:()=>selectedHistoryKind,onDrinksHistory:()=>$("po-history-open").click(),createCCLG:can(signedIn,"orders","add"),editCCLG:can(signedIn,"orders","edit"),
      onPlanningTab:(next)=>{if(next==="Report"){showWorkspaceTabs(null);showSettingsContext("reports");dashboard.highlight("reports");}else if(next==="Plan"){showWorkspaceTabs(null);showSettingsContext("planning");dashboard.highlight("planning");}$("dashboard-portfolio-root").hidden=true;markPlanningControl(next);},
      onOpenPO:async(event,options={})=>{
       rememberPlanningEvent(event);
       const context=await call("/api/planning/event/"+encodeURIComponent(event.id));
       await poUI.openPlanning(context,options);
      },
      onReturnToPlanning:async(plan,returned)=>openPlanningPanel("Plan",plan,returned)
     });
     if(epoch!==planningEpoch){mounted?.dispose();return;}
     planningUI=mounted;
     return mounted;
    })();
   }
   await planningMountPromise;
   if(outdated())return;
   if(!planningUI){planningMountPromise=null;return;}
   if(joining||tab!=="Plan"||planId||marker)await planningUI.openTab(tab,planId);
  }else await planningUI.openTab(tab,planId);
  if(outdated())return;
  if(marker&&marker!=="fresh-order")await planningUI.refresh(planId,marker);
  if(outdated())return;
  if(poTab)showWorkspaceTabs("purchase",poTab);
  else if(tab==="Staffing")showWorkspaceTabs("staffing","open-staffing");
  else if(tab==="Report"){showWorkspaceTabs(null);showSettingsContext("reports");dashboard.highlight("reports");}
  else if(tab==="Stock"||tab==="Dispatch"){showWorkspaceTabs(null);showSettingsContext("stock");dashboard.highlight("stock",tab==="Stock"?"Warehouse stock":"Warehouse dispatch");}
  else if(tab==="Admin"){showWorkspaceTabs(null);dashboard.highlight("admin","Planning settings");}
  markPlanningControl(tab);
  setThemeScope(tab==="Staffing"?"staffing":tab==="CCLG"?"cclg":tab==="Linen"?"linen":tab==="Furniture"?"linen":tab==="Ice"?"linen":"planning");
  $("dashboard-portfolio-root").hidden=true;
  if(marker==="fresh-order")planningUI.startOrder?.(tab==="Linen"?"Linen":tab==="Furniture"?"Furniture":tab==="Ice"?"Ice":"CCLG");
 }catch(e){
  if(outdated())return;
  planningMountPromise=null;
  say("Planning workspace: "+e.message);
 }
}
let openedWorkspace=false,selectedPlanningEvent=null,eventWorkspaceReturnId="";
let selectedEventSession="",selectedEventGroup="overview",selectedEventSheet=null;
function rememberPlanningEvent(e,sheet=null){
 const previous=e?.id&&selectedPlanningEvent?.id===e.id?selectedPlanningEvent:null;
 if(!previous){selectedEventSession="";selectedEventGroup="overview";selectedEventSheet=null;
  for(const badge of $("shared-event-sections").querySelectorAll("[data-group-progress]"))badge.remove();
 }
 if(sheet)selectedEventSheet=sheet;
 selectedPlanningEvent=e?.id?{...previous,...e,planId:e.planId||previous?.planId||null,
  no:e.no||previous?.no||e.id,date:e.date||previous?.date||"",
  venue:e.venueName||e.dashboardVenue||e.venue||previous?.venue||""}:null;
 if(!selectedPlanningEvent){$("event-shortcuts").close();$("event-shortcuts-list").replaceChildren();}
 refreshEventShortcut(toolPanels.find(id=>!$(id).hidden));
}
function refreshEventShortcut(active){
 const e=selectedPlanningEvent,bar=$("shared-event-context"),trigger=$("event-context-trigger");
 const visible=!!e&&!!signedIn&&!!active;
 bar.hidden=!visible;trigger.hidden=true;$("selected-event-return").hidden=true;
 if(!visible)return;
 const summary=eventWorkspaceSummary(e,{},selectedEventSheet||{});
 $("shared-event-title").textContent=summary.title;
 const facts=$("shared-event-facts");facts.replaceChildren();
 for(const [label,value] of [["Event number",summary.number],["Date",summary.date],["Venue",summary.venue],["Guests",summary.guests],["Planner",summary.planner],["Status",summary.status]]){
  const div=document.createElement("div"),dt=document.createElement("dt"),dd=document.createElement("dd");
  dt.textContent=label;dd.textContent=String(value);div.append(dt,dd);facts.append(div);
 }
 const selector=$("shared-event-session"),sessions=summary.sessions;
 if(!sessions.includes(selectedEventSession))selectedEventSession=sessions[0]||"";
 selector.replaceChildren(...sessions.map(s=>new Option(s,s)));selector.value=selectedEventSession;
 $("shared-event-session-label").hidden=sessions.length<2;
 const permitted=!$("open-ops-event-sheet").hidden;
 $("shared-event-return").hidden=!permitted||active==="ops-event-workspace";
 $("shared-event-change").hidden=$("ops-search-open").hidden;
 $("shared-event-sections").hidden=!permitted||active!=="ops-event-workspace";
 for(const button of $("shared-event-sections").querySelectorAll("button")){
  const local=$("ops-event-workspace").querySelector('[data-event-group="'+button.dataset.eventGroup+'"]');
  button.hidden=active==="ops-event-workspace"&&!!local?.hidden;
  button.setAttribute("aria-current",button.dataset.eventGroup===selectedEventGroup?"page":"false");
 }
}
function leaveEventWithEdits(){
 const workspace=$("ops-event-workspace");
 if(workspace.hidden)return true;
 const mount=workspace.querySelector("[data-ops-pro-editor]");
 if(mount?.firstElementChild){
  const close=mount.querySelector("[data-ops-close-editor]");
  if(!close||close.disabled)return false;
  close.click();if(mount.firstElementChild)return false;
 }
 if(!operations.hasUnsavedEventEdits())return true;
 if(!window.confirm("This Event Sheet has unsaved changes. Discard them and leave? Select Cancel to keep editing and save."))return false;
 operations.discardEventEdits();return true;
}
async function openEventGroup(group="overview"){
 const e=selectedPlanningEvent;if(!e||$("open-ops-event-sheet").hidden)return;
 if(!$("ops-event-workspace").hidden){
  operations.showEventGroup(group);return;
 }
 if(!leaveEventWithEdits())return;
 showTool("ops-event-workspace");
 if(!operations.resumeEvent(e.id,group)){await operations.open("event",e.id);operations.showEventGroup(group);}
 if(selectedEventSession)operations.setEventSession(selectedEventSession,selectedPlanningEvent?.id);
 refreshEventShortcut("ops-event-workspace");
}
for(const [key,label] of eventGroups){
 const b=document.createElement("button");b.type="button";b.textContent=label;b.dataset.eventGroup=key;
 b.onclick=()=>void openEventGroup(key).catch(err=>say(err.message));$("shared-event-sections").append(b);
}
$("shared-event-change").onclick=()=>{if(leaveEventWithEdits())$("ops-search-open").click();};
$("shared-event-return").onclick=()=>void openEventGroup().catch(err=>say(err.message));
// Keep the event identifier visible below the application toolbar while scrolling.
const sharedBar=$("shared-event-context"),sharedTopbar=$("ops-topbar");
const sizeEventToolbar=()=>sharedBar.style.setProperty("--raga-toolbar-height",(sharedTopbar?.getBoundingClientRect().height||82)+"px");
if(typeof ResizeObserver!=="undefined"&&sharedTopbar)new ResizeObserver(sizeEventToolbar).observe(sharedTopbar);
sizeEventToolbar();
window.addEventListener("scroll",()=>sharedBar.classList.toggle("raga-event-scrolled",window.scrollY>180),{passive:true});
$("shared-event-session").onchange=()=>{selectedEventSession=$("shared-event-session").value;operations.setEventSession(selectedEventSession,selectedPlanningEvent?.id);};
document.addEventListener("raga-event-progress",ev=>{
 for(const button of $("shared-event-sections").querySelectorAll("button")){
  button.querySelector("[data-group-progress]")?.remove();
  const progress=ev.detail[button.dataset.eventGroup];if(!progress?.total)continue;
  const badge=document.createElement("small");badge.dataset.groupProgress="";badge.textContent=progress.label;
  button.append(badge);
 }
});
document.addEventListener("raga-event-group",ev=>{selectedEventGroup=ev.detail;refreshEventShortcut(toolPanels.find(id=>!$(id).hidden));});
$("close-event-shortcuts").onclick=()=>$("event-shortcuts").close();
$("event-context-trigger").onclick=()=>{
 const e=selectedPlanningEvent,account=signedIn;
 if(!e||!account)return;
 const dialog=$("event-shortcuts"),list=$("event-shortcuts-list");
 $("event-shortcuts-summary").textContent=$("event-context-trigger").title;
 list.replaceChildren();
 const add=(label,action)=>{
  const b=document.createElement("button");b.type="button";b.className="secondary";b.textContent=label;
  b.onclick=async()=>{
   if(account!==signedIn||selectedPlanningEvent?.id!==e.id)return;
   if(!$("po-workspace").hidden&&poUI.hasUnsavedEdits()&&!window.confirm("Leave this Drinks PO with unsaved changes? Save a draft first to keep your edits."))return;
   if(operations.hasPendingQuantities()){say("Save the Yellow Zone quantities before leaving.");return;}
   dialog.close();
   try{await action();}catch(err){say(err.message);}
  };
  list.append(b);
 };
 for(const [task,label,id] of [["event","Event Sheet","open-ops-event-sheet"],["print","Menu Studio","open-menu-studio"]]){
  if(!$(id).hidden)add(label,()=>openSelectedEventTask(task,e));
 }
 for(const [task,label] of [["drinks-po","Drinks PO"],["cclg","CCLG PO"],["linen","Linen PO"],["furniture","Furniture PO"],["ice","Ice PO"],["staffing","Staffing"],["kitchen","Kitchen"],["dispatch","UNIT Prep & Dispatch"],["finance","Finance"],["packages","Drinks packages"]]){
  if(eventWorkspaceTaskAllowed(task,e))add(label,()=>eventWorkspaceTask(task,e));
 }
 if(!$("open-planning").hidden||can(account,"kitchenDashboard"))add("Change event…",()=>{ $("ops-search-open").click(); });
 dialog.showModal();
};
function openDashboardHome(){
 if(!signedIn)return;
 showTool("dashboard-home");dashboard.open(signedIn);
 if(signedIn.portfolioRole)void portfolioUI.badge();
}
function openWork(mode,id){
 if(!signedIn?.portfolioRole)return openDashboardHome();
 showTool("dashboard-portfolio-root");dashboard.highlight(mode);
 if(mode!=="tasks")$("open-portfolio").removeAttribute("aria-current");
 if(mode==="overview")$("open-overview").setAttribute("aria-current","page");
 return portfolioUI.open(signedIn,mode,id||(mode==="overview"?selectedPlanningEvent?.id:""));
}
async function openSelectedEventTask(task,e){
 if(!signedIn||!e?.id)return;
 const allowed=id=>!$(id)?.hidden;
 if(["event","menu","floor"].includes(task)&&allowed("open-ops-event-sheet")&&selectedPlanningEvent?.id===e.id&&!$("ops-event-workspace").hidden){
  if(task==="menu")operations.showEventGroup("menu");
  if(task==="floor")$("ops-event-workspace").querySelector('[data-ops-pro-tab="floor"]')?.click();
  return;
 }
 if(!leaveEventWithEdits())return;rememberPlanningEvent(e);
 if((task==="event"||task==="menu"||task==="floor")&&allowed("open-ops-event-sheet")){showTool("ops-event-workspace");if(!operations.resumeEvent(e.id,task==="menu"?"menu":"overview"))await operations.open("event",e.id);if(task==="event")operations.showEventGroup("overview");if(task!=="event")$("ops-event-workspace").querySelector('[data-ops-pro-tab="'+task+'"]')?.click();return;}
 if(task==="packages"&&allowed("open-drinks-packages")&&can(signedIn,"eventSheets","edit")){recipeWorkspaceView="packages";showTool("recipe-catalogue");$("recipe-drinks-panel").hidden=true;$("recipe-food-panel").hidden=true;await drinksPackages.open(e.id);return;}
 if(task==="finance"&&!signedIn.proposalsEnabled&&allowed("open-ops-finance")){showTool("ops-finance-workspace");await operations.open("finance",e.id);return;}
 if(task==="finance"&&(allowed("open-ops-finance")||signedIn?.planningRole==="Planner")){location.assign("/api/event-accounts?key="+encodeURIComponent("e:"+e.id));return;}
 if(task==="kitchen"&&allowed("open-ops-kitchen")){showTool("ops-kitchen-workspace");await operations.open("kitchen",e.id);return;}
 if(task==="staffing"&&allowed("open-staffing")){await openPlanningPanel("Staffing",e.planId||null);await planningUI?.openEventAction(e.id,"staffing");return;}
 if(task==="dispatch"&&allowed("open-stock")){showTool("ops-dispatch-workspace");await operations.open("dispatch",e.id);return;}
 if(task==="print"&&allowed("open-menu-studio")&&linkedMenuAccess(signedIn,can,location.origin)){$("open-menu-studio").dataset.requestedEventId=e.id;$("open-menu-studio").click();return;}
 say("This event task is not available for your account.");
}
async function returnToSelectedPlanningEvent(){
 const selected=selectedPlanningEvent;
 if(!signedIn)return;
 if(eventWorkspaceReturnId&&selected?.id===eventWorkspaceReturnId&&!$("open-ops-event-sheet").hidden){const id=eventWorkspaceReturnId;eventWorkspaceReturnId="";showTool("ops-event-workspace");await operations.open("event",id);return;}
 if(!$("open-planning").hidden){await openPlanningPanel("Plan",selected?.planId||null);if(selected)await planningUI?.selectEvent(selected.id);}
 else openDashboardHome();
}
async function showProfile(profile){
 if(!Object.hasOwn(profile,"planningOnly")){try{profile={...profile,...await call("/api/auth/me")};}catch{}}
 if(!profile.mustReset)installTableLayouts();if(warehouseAlertProfile!==profile)resetWarehouseAlert();signedIn=profile;setDensityAccount?.(profile.username);const label=profile.username+" · "+(profile.generalManager?"General Manager":profile.policyRole==="Kitchen"?"Kitchen":profile.finance?"Finance":profile.role==="Admin"?"Operations Manager":profile.role==="Bartenders"?"Bar Staff":profile.planningRole==="GM"?"Director":"Co-Ordinator");
 if($("studio-library"))$("studio-library").hidden=profile.role!=="Admin";
 $("who").textContent=label;salesHub?.sync();
 if(profile.tastingAccess){
  const link=document.createElement('a');link.href='/api/tastings';link.textContent='Food tastings';$("who").append(" · ",link);
 }
 $("open-proposals").hidden=!(profile.proposalAccess&&!profile.mustReset);
 if(profile.proposalAccess&&!profile.mustReset){
  const proposals=document.createElement("a");proposals.href="/api/sales";proposals.textContent="Event proposals";
  $("who").append(" · ",proposals);
 }
 $("admin-proposal-settings")?.remove();
 $("admin-web-settings")?.remove();
 if(profile.proposalAccess&&profile.role==="Admin"&&!profile.mustReset){
  const a=document.createElement("a");a.id="admin-proposal-settings";a.href="/api/sales#settings";a.textContent="Event proposal settings";
  const site=document.createElement("a");site.id="admin-web-settings";site.href="/?workspace=website";site.textContent="Website integration · Credentials";
  document.querySelector('[data-admin-pane="company"]')?.append(a," · ",site);
 }
 $("self-account").hidden=profile.role==="Admin";
 $(profile.role==="Admin"?"admin-self-account":"self-account").append($("open-password"));
 if(profile.mustReset){show("password");$("cancel-password").hidden=true;return;}
 // Independent authenticated startup reads.
 const [appearance,portfolioRole,opsAccess,accountPrefs]=await Promise.all([
  call("/api/po/workspace-settings").catch(()=>null),
  call("/api/portfolio/events").then(r=>r.role||"",()=> ""),
  call("/api/ops/events").then(()=>true,()=>false),
  call("/api/appearance").catch(()=>null)
 ]);
 if(signedIn!==profile)return;
 applyWorkspaceAppearance(appearance);
 showAccountAppearance(accountPrefs);
 profile.portfolioRole=portfolioRole;
 $("open-overview").hidden=$("open-portfolio").hidden=!portfolioRole;
 for(const node of document.querySelectorAll('[data-ops-target="open-portfolio"]'))node.hidden=!portfolioRole;
 $("cancel-password").hidden=false;show("workspace");scheduleWarehouseAlerts();
 $("admin").hidden=true;
 $("admin-studio").hidden=true;
 $("open-admin-studio").hidden=profile.planningOnly||!canManage(profile);
 $("open-admin-studio").textContent=profile.role==="Admin"?"Master Settings":"Manage Records";
 $("open-staffing").hidden=!can(profile,"staffTiming");
 $("open-staff-profiles").hidden=!staffProfileAccess(profile);
 $("open-venues").hidden=!can(profile,"venueProfiles");
 $("open-planning").hidden=!can(profile,"planning");
 $("open-planning-report").hidden=!can(profile,"reports");
 $("open-planning-admin").hidden=true;
 for(const link of document.querySelectorAll("[data-operations-link]"))link.hidden=profile.role!=="Admin";
 const adminOps=profile.role==="Admin"||profile.policyRole==="Admin";
 const purchaseEnabled=can(profile,"orders");
 const menuEnabled=can(profile,"menuMaster")||can(profile,"recipeBook")||can(profile,"recipes")||can(profile,"eventSheets","edit")||can(profile,"menuAdmin","view")||basicMenuAccess(profile,can,location.origin)||linkedMenuAccess(profile,can,location.origin);
 $("open-purchase-group").hidden=!purchaseEnabled;
 $("open-menu-group").hidden=!menuEnabled;
 $("open-food-recipes").hidden=!can(profile,"recipeBook");
 $("indian").hidden=$("other").hidden=$("open-mocktails").hidden=$("open-food-recipes").hidden;
 $("open-drinks-packages").hidden=!(can(profile,"recipeBook")||can(profile,"eventSheets","edit"));
 $("open-soft-packages").hidden=$("open-drinks-packages").hidden;
 const kitchenOps=can(profile,"kitchenDashboard");
 const financeOps=adminOps||profile.finance===true||profile.policyRole==="Finance"||profile.planningRole==="GM"||profile.generalManager===true;
 const eventOps=opsAccess&&can(profile,"eventSheets");
 $("open-menu-studio").hidden=!(can(profile,"menuAdmin","view")||(opsAccess&&(basicMenuAccess(profile,can,location.origin)||linkedMenuAccess(profile,can,location.origin))));
 $("open-basic-menu").hidden=!(eventOps&&basicMenuAccess(profile,can,location.origin));
 $("open-kitchen-group").hidden=!(kitchenOps||adminOps||opsAccess&&can(profile,"kitchenPacking"));
 for(const [id,enabled] of [["open-stock",opsAccess&&can(profile,"kitchenPacking")||adminOps],["open-ops-kitchen",kitchenOps||adminOps],["open-ops-event-sheet",eventOps],["open-ops-finance",financeOps],["open-ops-routing",false]]){
  const control=$(id);if(control)control.hidden=!enabled;
  for(const side of document.querySelectorAll('[data-ops-target="'+id+'"]'))side.hidden=!enabled;
 }
 $("open-cclg").hidden=profile.planningOnly||!can(profile,"orders")||!can(profile,"planning");
 $("open-linen").hidden=$("open-cclg").hidden;
 $("open-furniture").hidden=$("open-cclg").hidden;
 $("open-ice").hidden=$("open-cclg").hidden;
 $("stored-po-type").hidden=$("open-cclg").hidden;
 $("open-po").hidden=profile.planningOnly||!can(profile,"orders","add");
 $("po-history-open").hidden=profile.planningOnly||!can(profile,"orders");
 $("open-recipes").hidden=profile.planningOnly||!can(profile,"recipeBook");
 $("open-recipe-book").hidden=!can(profile,"recipeBook");
 $("open-allergen-db").hidden=!can(profile,"menuMaster");
 for(const id of ["open-recipe-book","open-allergen-db"])for(const node of document.querySelectorAll('[data-ops-target="'+id+'"]'))node.hidden=$(id).hidden;
 if(!can(profile,"orders")){$("po-workspace").hidden=true;$("po-history").hidden=true;}
 dashboard.open(profile);
 installTitleEditors(profile.role==="Admin");
 const requestedLogoVersion=logoVersion;
 call("/api/po/company-logo").then(result=>{if(signedIn===profile&&requestedLogoVersion===logoVersion)setCompanyLogo(result.logo);}).catch(()=>{});
 await Promise.all([
  call("/api/po/titles").then(result=>{if(signedIn===profile)showTitles(result.titles);}).catch(()=>{}),
  profile.role==="Admin"?loadUsers():Promise.resolve()
 ]);
 if(signedIn!==profile)return;
 // All authenticated roles start with the shared home; access remains server-scoped.
 if(!openedWorkspace){
  openedWorkspace=true;
  const query=new URL(location.href).searchParams,planningEvent=query.get("planningEvent"),workspace=query.get("workspace");
  if(["food","drinks","soft","alcohol"].includes(workspace)){
   const button=$(({food:"open-food-recipes",drinks:"open-recipes",soft:"open-soft-packages",alcohol:"open-drinks-packages"})[workspace]);
   if(button&&!button.hidden){button.click();return}
   openDashboardHome();say("Catalogue access is unavailable for this role.");return;
  }
  if(planningEvent&&["menu","packages","print"].includes(workspace)){
   openDashboardHome();
   try{
    const data=await call("/api/planning");
    if(signedIn!==profile)return;
    const e=data.state?.events?.find(v=>v.id===planningEvent);
    if(e){await openSelectedEventTask(workspace,e);return}
   }catch{}
   say("This event task is unavailable for your account.");return;
  }
  if(workspace==="takeaway"){
   openDashboardHome();if(profile.takeaway)await takeawayPage("","");return;
  }
  if(workspace==="tastings"){
   if(profile.tastingAccess)await salesHub.go("Food tastings",{key:query.get("key")});
   else{openDashboardHome();say("Your account does not have Food tastings access. Contact your administrator.");}
   return;
  }
  if(workspace==="website"&&profile.role==="Admin"&&profile.proposalAccess){await salesHub.go("Website integration");return;}
  if(workspace==="proposals"){if(profile.proposalAccess){await salesHub.go();return;}say("Your account does not have Sales access. Contact your administrator.");openDashboardHome();return;}
  if(workspace==="event-sheet"&&!$("open-ops-event-sheet").hidden){showTool("ops-event-workspace");await operations.open("event",planningEvent||"");if(query.get("section")==="menu"&&planningEvent){$("ops-event-workspace").querySelector('[data-ops-pro-tab="menu"]')?.click();}
   if(planningEvent&&query.get("section")==="client-portal"){
    const root=$("ops-event-workspace");
    root.querySelector('[data-ops-pro-tab="client-portal"]')?.click();
    root.querySelector('[data-ops-client-review-result]')?.closest('section')?.scrollIntoView({block:"center"});
   }return;}
  if(workspace==="finance"&&!$("open-ops-finance").hidden){showTool("ops-finance-workspace");await operations.open("finance",planningEvent||"");return;}
  if(workspace==="cclg"&&!$("open-cclg").hidden){await openPlanningPanel("CCLG",query.get("plan")||null);return;}
  // Legacy Venue settings links resolve once at sign-in, not on every Master Settings click.
  if(workspace==="admin"&&["staffing","contacts"].includes(query.get("section"))&&!$("open-resource-team").hidden){$("open-resource-team").click();return;}
  if((workspace==="venues"||(["planning","admin"].includes(workspace)&&query.get("section")==="venues"))&&!$("open-venues").hidden){await openVenues();return;}
  if(workspace==="staff-profiles"&&!$("open-staff-profiles").hidden){await openStaffProfiles();return;}
  if(workspace==="staffing"&&!$("open-staffing").hidden){await openPlanningPanel("Staffing",query.get("plan")||null);return;}
  if(["portfolio","tasks","my-tasks","allocation"].includes(workspace)){openWork("tasks",planningEvent);return;}
  if(["overview","notifications"].includes(workspace)){openWork(workspace,planningEvent);return;}
  if(workspace==="planning"&&!$("open-planning").hidden){
   const section=query.get("section")||"Plan",tab=({report:"Report",cclg:"CCLG",stock:"Stock",dispatch:"Dispatch",admin:"Admin",plan:"Plan"})[section.toLowerCase()]||"Plan";
   if(section==="warehouse"&&!$("open-admin-studio").hidden&&can(profile,"ingredients")){$("open-admin-studio").click();return;}
   if(profile.role==="Admin"&&(section==="users"||section==="admin")){document.querySelector('[data-admin-tab="users"]').click();return;}
   await openPlanningPanel(tab,query.get("plan")||null,query.get("returned")||null);
   if(["venues","staffing","vendors","users","staffmatrix"].includes(section))try{await planningUI?.show(section);}catch(e){say(e.message);}
   return;
  }
  if(!profile.planningOnly&&can(profile,"orders")&&planningEvent&&!profile.finance){
   try{await poUI.openPlanning(await call("/api/planning/event/"+encodeURIComponent(planningEvent)),{applyLatest:query.get("planningMode")==="apply"});}
   catch(e){say("Cannot open the linked PO: "+e.message);}
  }else if(workspace==="build"&&!$("open-po").hidden)$("open-po").click();
  else if(workspace==="recipes"&&!$("open-recipe-book").hidden)$("open-recipe-book").click();
  else if(workspace==="allergens"&&!$("open-allergen-db").hidden)$("open-allergen-db").click();
  else if(workspace==="stored"&&!$("po-history-open").hidden)$("po-history-open").click();
  else if(["venues","admin"].includes(workspace)&&!$("open-admin-studio").hidden)$("open-admin-studio").click();
  // Explicit deep links take precedence over the saved landing page.
  else if(workspace||!dashboard.openPreferred())openDashboardHome();
 }
}
// This selector combines the existing login and Planning access levels without changing stored policy defaults.
const accountAccess={
 "General Manager":{role:"Standard user",planningRole:"",generalManager:true,description:"Planning, portfolio assignments, all zones, menus, recipes, sales and operational approvals. Reports and finance view. Director approval required for introductions."},
 "Planner":{role:"Standard user",planningRole:"",description:"Co-Ordinator with Purchase Orders: view and edit assigned events and manage own POs."},
 "Director":{role:"Standard user",planningRole:"GM",description:"View and edit Planning only."},
 "Planner · Planning only":{role:"Standard user",planningRole:"Planner",description:"Co-Ordinator without Purchase Orders: view and edit assigned events. No PO or supplier access."},
 "Finance":{role:"Bartenders",planningRole:"",finance:true,description:"View all staffing, rates and PO history."},
 "Bar Staff":{role:"Bartenders",planningRole:"",description:ROLE_DESCRIPTIONS.Bartenders},
 "Kitchen":{role:"Bartenders",planningRole:"",kitchen:true,description:ROLE_DESCRIPTIONS.Kitchen},
 "Operations Manager":{role:"Admin",planningRole:"",description:ROLE_DESCRIPTIONS.Admin}
};
function accountLevel(user){
 const role=user.role,planningRole=role==="Standard user"?user.planning_role||"":"";
 const matched=Object.entries(accountAccess).find(([,p])=>!!p.generalManager===!!user.generalManager&&p.role===role&&p.planningRole===planningRole&&!!p.finance===Boolean(user.finance)&&!!p.kitchen===Boolean(user.kitchen))?.[0]||"";
 return matched==="Planner · Planning only"?"Planner":matched;
}
function accountLevelOptions(select,chosen="Planner"){
 select.replaceChildren(...Object.keys(accountAccess).filter(label=>label!=="Planner · Planning only").map(label=>new Option(label==='Planner'?'Co-Ordinator':label,label)));
 select.value=chosen;
}
let plannerContacts=[];
function plannerOptions(select,value=""){
 select.replaceChildren(new Option("Not linked",""),...plannerContacts.map(c=>new Option(c.name,String(c.id))));select.value=String(value||"");
}
function accountNode(tag,text=""){
 const node=document.createElement(tag);node.textContent=text;return node;
}
let userLoadSerial=0;
async function loadUsers(){
 const serial=++userLoadSerial,body=$("users-body"),notice=$("user-accounts-status");
 notice.textContent="Loading login accounts…";
 const profile=signedIn;
 try{
  const {users,plannerContacts:contacts=[]}=await call("/api/admin/users");
  if(signedIn!==profile||serial!==userLoadSerial)return;
  if(!Array.isArray(users))throw Error("No account list returned.");
  plannerContacts=contacts;plannerOptions($("new-user-form").elements.plannerContactId);
  body.replaceChildren();notice.textContent=users.length+(users.length===1?" login account":" login accounts");
  for(const user of users){
   const row=body.insertRow(),canEdit=user.username!==profile.username,canRole=canEdit&&!user.protected;
   row.insertCell().textContent=user.username;
   row.insertCell().textContent=accountLevel(user)==="Planner"?"Co-Ordinator · "+(user.planning_role==="Planner"?"Planning only":"Planning + PO"):accountLevel(user)||user.role;
   row.insertCell().textContent=user.must_reset?"Required":"—";
   const actions=row.insertCell(),edit=accountNode("button","Edit"),remove=accountNode("button","Delete user");
   edit.type=remove.type="button";edit.className="secondary";remove.className="secondary po-delete";
   edit.setAttribute("aria-label","Edit account "+user.username);remove.setAttribute("aria-label","Delete user "+user.username);
   edit.disabled=!canEdit;remove.disabled=!canRole;
   if(remove.disabled)remove.title=user.protected?"Original Operations Manager account is protected":"You cannot delete your own account";
   edit.addEventListener("click",()=>{
    const open=body.querySelector("[data-account-editor]");
    const already=open?.previousElementSibling===row;if(open)open.remove();if(already)return;
    const editor=accountNode("tr");editor.dataset.accountEditor="";row.after(editor);
    const td=editor.insertCell();td.colSpan=4;
    const select=accountNode("select"),roleLabel=accountNode("label","Access level");
    accountLevelOptions(select,accountLevel(user));roleLabel.append(select);
    const plannerPOLabel=accountNode("label","Allow Purchase Orders");
    const plannerPO=accountNode("input");
    plannerPO.type="checkbox";
    plannerPO.checked=user.role==="Standard user"&&user.planning_role!=="Planner";
    plannerPOLabel.append(plannerPO);
    plannerPO.setAttribute("aria-label","Allow Purchase Orders for "+user.username);
    const effectiveLevel=()=>select.value==="Planner"&&!plannerPO.checked?"Planner · Planning only":select.value;
    select.setAttribute("aria-label","Access level for "+user.username);
    const details=accountNode("small",accountAccess[select.value]?.description||"");
    const save=accountNode("button","Save access"),dismiss=accountNode("button","Cancel");
    save.type=dismiss.type="button";dismiss.className="secondary";
    const savedLevel=select.value,savedPlannerPO=plannerPO.checked,login=accountNode("input"),loginLabel=accountNode("label","Login username");
    const contact=accountNode("select"),contactLabel=accountNode("label","Linked team contact");
    plannerOptions(contact,user.planner_contact_id);contactLabel.append(contact);
    login.value=user.username;login.maxLength=40;login.minLength=3;login.autocomplete="off";login.disabled=!canRole;
    loginLabel.append(login);select.disabled=!canRole;save.disabled=true;
    const reflect=()=>{
     const isPlanner=select.value==="Planner";
     plannerPOLabel.hidden=!isPlanner;
     plannerPO.disabled=!canRole||!isPlanner;
     contact.disabled=!canRole||!isPlanner;contactLabel.hidden=contact.disabled;
     save.disabled=!canRole||(select.value===savedLevel&&(!isPlanner||plannerPO.checked===savedPlannerPO)&&
      login.value.trim()===user.username&&(contact.disabled||contact.value===(user.planner_contact_id||"")));
     details.textContent=accountAccess[effectiveLevel()]?.description||"";
    };
    select.addEventListener("change",reflect);plannerPO.addEventListener("change",reflect);login.addEventListener("input",reflect);contact.addEventListener("change",reflect);reflect();
    save.addEventListener("click",async()=>{
     if(!canRole||!accountAccess[effectiveLevel()])return;
     if(!/^[A-Za-z0-9._-]{3,40}$/.test(login.value.trim())){notice.textContent=errorText.INVALID_USERNAME;return;}
     if(!window.confirm("Save changes for "+user.username+"? This signs the user out."))return;
     save.disabled=true;
     try{const selected=accountAccess[effectiveLevel()];await call("/api/admin/users/"+encodeURIComponent(user.id),"PATCH",{...selected,finance:!!selected.finance,kitchen:!!selected.kitchen,plannerContactId:contact.disabled?"":contact.value,...(login.value.trim()!==user.username?{username:login.value.trim()}:{})});say("Account access updated.",true);await loadUsers();}
     catch(e){notice.textContent=e.message;save.disabled=false;}
    });
    const newPassword=accountNode("input"),passLabel=accountNode("label","Temporary password"),reset=accountNode("button","Reset password");
    newPassword.type="password";newPassword.autocomplete="new-password";newPassword.maxLength=128;newPassword.setAttribute("aria-label","New temporary password for "+user.username);
    passLabel.append(newPassword);reset.type="button";reset.className="secondary";
    reset.addEventListener("click",async()=>{try{await call("/api/admin/users/"+encodeURIComponent(user.id)+"/reset-password","POST",{newPassword:newPassword.value});
     newPassword.value="";say("Temporary password set; user must change it at next login.",true);loadUsers();}
     catch(e){notice.textContent=e.message;}});
    dismiss.addEventListener("click",()=>{editor.remove();edit.focus();});
    const controls=accountNode("div");controls.className="po-live-actions";
    controls.append(loginLabel,roleLabel,plannerPOLabel,contactLabel,save,passLabel,reset,dismiss);td.append(controls,details);
    if(canRole&&user.role!=="Admin"){for(const [label,disabled] of [["Disable PIN & revoke devices",true],["Allow PIN enrolment",false]]){const b=accountNode("button",label);b.type="button";b.className="secondary";b.addEventListener("click",async()=>{if(!window.confirm(label+" for "+user.username+"?"))return;b.disabled=true;try{await call("/api/auth/pin/admin-disable","POST",{id:user.id,disabled});say("PIN access updated; existing trusted devices revoked.",true);}catch(e){notice.textContent=e.message;}finally{b.disabled=false;}});controls.append(b);}}
    if(canRole&&user.role!=="Admin"){
     const permissions=accountNode("button","Individual permissions"),restrictionHost=accountNode("div");
     permissions.type="button";permissions.className="secondary";
     permissions.setAttribute("aria-label","Individual permissions for "+user.username);
     permissions.addEventListener("click",async()=>{
      permissions.disabled=true;
      try{const module=await loadWorkspaceModule("./user-restrictions-ui.mjs",()=>import("./user-restrictions-ui.mjs"));await module.mountUserRestrictions({host:restrictionHost,user,call,notice});}
      catch(e){notice.textContent=e.message;}
      finally{permissions.disabled=false;}
     });
     controls.append(permissions);td.append(restrictionHost);
    }
    (canRole?select:newPassword).focus();
   });
   remove.addEventListener("click",async()=>{
    if(!window.confirm("Delete "+user.username+"? They will be signed out and lose access. Existing purchase orders and history will be kept."))return;
    remove.disabled=true;
    try{await call("/api/admin/users/"+encodeURIComponent(user.id),"DELETE");say("User deleted. Their purchase orders were kept.",true);await loadUsers();}
    catch(e){notice.textContent=e.message;remove.disabled=false;}
   });
   actions.className="role-account-actions";actions.append(edit," ",remove);
  }
 }catch(e){if(serial===userLoadSerial)notice.textContent="Could not load login accounts. "+e.message;}
}
$("reload-user-accounts").addEventListener("click",loadUsers);
$("setup-form").addEventListener("submit",async(event)=>{
 event.preventDefault();const form=event.currentTarget,values=fields(form);
 if(values.password!==values.confirmation)return say("Passwords do not match.");
 buttonBusy(form,true);try{
  await call("/api/setup/admin","POST",{username:values.username,password:values.password},{"X-Admin-Setup-Key":values.setupKey});
  form.reset();say("Administrator created. Please sign in.",true);show("login");
 }catch(e){say(e.message);}
 finally{form.elements.setupKey.value="";buttonBusy(form,false);}
});
$("login-form").addEventListener("submit",async(event)=>{
 event.preventDefault();const form=event.currentTarget,values=fields(form);buttonBusy(form,true);
 try{const profile=await call("/api/auth/login","POST",{username:values.username,password:values.password});
  form.reset();say("Signed in.",true);await showProfile(profile);
 }catch(e){say(e.message);}
 finally{form.elements.password.value="";buttonBusy(form,false);}
});
$("password-form").addEventListener("submit",async(event)=>{
 event.preventDefault();const form=event.currentTarget,values=fields(form);
 if(values.newPassword!==values.confirmation)return say("Passwords do not match.");
 buttonBusy(form,true);try{
  await call("/api/auth/password","POST",{currentPassword:values.currentPassword,newPassword:values.newPassword});
  showTool(null);dashboard.clear();portfolioUI.clear();resetPlanningWorkspace();poUI.reset();foodBook.invalidate();cachedRecipes=null;installTitleEditors(false);showTitles();clearGuideCheckpoints();document.querySelectorAll("dialog.luxMenu,dialog.sheet-history").forEach(d=>d.close());signedIn=null;accountAppearance=null;appearanceSettings=null;themeScope="workspace";document.documentElement.dataset.poTheme="gold";document.documentElement.removeAttribute("data-po-density");document.documentElement.style.removeProperty("--review-accent");selectedPlanningEvent=null;openedWorkspace=false;form.reset();say("Password updated. Please sign in again.",true);show("login");
 }catch(e){say(e.message);}finally{buttonBusy(form,false);}
});
$("cancel-password").addEventListener("click",()=>{if(signedIn&&!signedIn.mustReset)show("workspace");});
$("open-password").addEventListener("click",()=>{say("");show("password");});
$("ops-main-logout").addEventListener("click",()=>$("logout").click());
$("logout").addEventListener("click",async()=>{
 try{await call("/api/auth/logout","POST",{});showTool(null);dashboard.clear();portfolioUI.clear();resetPlanningWorkspace();poUI.reset();cachedRecipes=null;installTitleEditors(false);showTitles();clearGuideCheckpoints();document.querySelectorAll("dialog.luxMenu,dialog.sheet-history").forEach(d=>d.close());signedIn=null;accountAppearance=null;appearanceSettings=null;themeScope="workspace";document.documentElement.dataset.poTheme="gold";document.documentElement.removeAttribute("data-po-density");document.documentElement.style.removeProperty("--review-accent");selectedPlanningEvent=null;openedWorkspace=false;say("Signed out.",true);show("login");}
 catch(e){say(e.message);}
});
$("open-proposals").addEventListener("click",()=>{if(signedIn?.proposalAccess&&!signedIn.mustReset)salesHub.go();});
$("open-dashboard").addEventListener("click",()=>openDashboardHome());
$("selected-event-return").addEventListener("click",()=>returnToSelectedPlanningEvent().catch(e=>say(e.message)));
$("open-portfolio").onclick=()=>openWork("tasks");
$("open-overview").onclick=()=>openWork("overview");
async function openPurchaseWorkspace(kind="Drinks"){
 if(!signedIn||!can(signedIn,"orders")||signedIn.planningOnly)return;
 if(! $("po-workspace").hidden&&poUI.hasUnsavedEdits()&&!window.confirm("Leave the current Drinks PO with unsaved changes? Save a draft first to keep your edits."))return;
 await openPlanningPanel("Build");
 if(!$("planning-workspace").hidden){
  planningUI?.setPOType(kind);
  lastPurchaseTab=purchaseTabs.find(([,label])=>label===kind)?.[0]||"open-po";
  showWorkspaceTabs("purchase",lastPurchaseTab);
 }
}
$("open-purchase-group").addEventListener("click",()=>void openPurchaseWorkspace(purchaseKinds.get(lastPurchaseTab)||"Drinks"));
$("open-menu-group").addEventListener("click",()=>{
 if(activeWorkspaceGroup==="menu")return;
 const target=[lastMenuTab,"open-food-recipes","open-recipes","open-drinks-packages","open-allergen-db","open-recipe-book","open-menu-studio"].find(availableTab);
 if(target)$(target).click();
});
$("open-food-recipes").addEventListener("click",async()=>{
 if(!can(signedIn,"recipeBook"))return;
 try{
  drinksPackages.close();recipeWorkspaceView="food";showTool("recipe-catalogue");
  foodBook.invalidate();await foodBook.open();
 }catch(e){say(e.message);}
});

$("open-menu-studio").addEventListener("click",()=>{if(!signedIn||$("open-menu-studio").hidden)return;const target=$("open-menu-studio"),id=target.dataset.requestedEventId||"",temporaryId=target.dataset.requestedTemporaryId||"";delete target.dataset.requestedEventId;delete target.dataset.requestedTemporaryId;showTool("menu-workspace");$("ops-menu-design-workspace").hidden=!(linkedMenuAccess(signedIn,can,location.origin)||basicMenuAccess(signedIn,can,location.origin));menuArchive.open();if(!$("ops-menu-design-workspace").hidden)void menuDesignStudio.open(id,temporaryId);});
$("open-staffing").addEventListener("click",async()=>{if($("open-staffing").hidden)return;await openPlanningPanel("Staffing");});
const staffProfileAccess=p=>!!p&&(p.policyRole?["Admin","Finance"].includes(p.policyRole):p.role==="Admin"||p.finance===true||["OPM","Finance"].includes(p.planningRole));
let staffProfileLoad=0;
async function openStaffProfiles(){
 if(!staffProfileAccess(signedIn))return;
 showTool("staff-profiles-workspace");
 const root=$("staff-profiles-workspace"),profile=signedIn,epoch=++staffProfileLoad;
 const active=()=>!root.hidden&&signedIn===profile&&epoch===staffProfileLoad;
 root.textContent="Loading Staff Profiles…";
 try{const m=await loadWorkspaceModule("./staff-profile-ui.mjs",()=>import("./staff-profile-ui.mjs"));if(active())await m.mountStaffProfiles({root,call,active});}
 catch(e){if(active())root.textContent=e.message;}
}
$("open-staff-profiles").addEventListener("click",openStaffProfiles);
let venueLoad=0;
async function openVenues(){
 if(!can(signedIn,"venueProfiles"))return;
 showTool("venue-profiles-workspace");
 const root=$("venue-profiles-workspace"),profile=signedIn,epoch=++venueLoad;
 const active=()=>!root.hidden&&signedIn===profile&&epoch===venueLoad;
 root.textContent="Loading venues…";
 try{const m=await loadWorkspaceModule("./venue-profile-ui.mjs",()=>import("./venue-profile-ui.mjs"));if(active())await m.mountVenueProfiles({root,call,active,salesRates:profile.proposalAccess?(id)=>salesHub.go("Venue pricing",{venueId:String(id)}):null});}
 catch(e){if(active())root.textContent=e.message;}
}
$("open-venues").addEventListener("click",openVenues);
$("ops-menu-master-open").addEventListener("click",()=>{if($("open-admin-studio").hidden)return;$("open-admin-studio").click();document.querySelector('[data-admin-tab="menustudio"]')?.click();});
$("open-planning").addEventListener("click",()=>openPlanningPanel("Plan"));
$("open-cclg").addEventListener("click",()=>openPlanningPanel("CCLG"));
$("open-linen").addEventListener("click",()=>openPlanningPanel("Linen"));
$("open-furniture").addEventListener("click",()=>openPlanningPanel("Furniture"));
$("open-ice").addEventListener("click",()=>openPlanningPanel("Ice"));
$("po-history-open").addEventListener("click",()=>{$("stored-po-type").value="Drinks";});
$("stored-po-type").addEventListener("change",e=>{if(e.target.value!=="Drinks"){selectedHistoryKind=e.target.value;openPlanningPanel("Order history");}});
$("open-planning-report").addEventListener("click",()=>openPlanningPanel("Report"));
$("open-stock").addEventListener("click",()=>{if($("open-stock").hidden)return;showTool("ops-dispatch-workspace");dashboard.highlight("stock");operations.open("dispatch");});
$("open-kitchen-group").addEventListener("click",()=>{if(!$("open-ops-kitchen").hidden)$("open-ops-kitchen").click();else if(!$("open-stock").hidden)$("open-stock").click();});
$("open-ops-kitchen").addEventListener("click",()=>{if($("open-ops-kitchen").hidden){if(!$("open-stock").hidden)$("open-stock").click();return;}showTool("ops-kitchen-workspace");operations.open("kitchen");});
$("open-ops-event-sheet").addEventListener("click",async()=>{const target=$("open-ops-event-sheet");if(target.hidden)return;const id=target.dataset.requestedEventId||selectedPlanningEvent?.id||"",section=target.dataset.requestedEventSection||"overview";delete target.dataset.requestedEventId;delete target.dataset.requestedEventSection;showTool("ops-event-workspace");if(!operations.resumeEvent(id,section)){await operations.open("event",id);if(id)operations.showEventGroup(section);}if(selectedEventSession)operations.setEventSession(selectedEventSession, id);});
$("open-ops-finance").addEventListener("click",()=>{if(signedIn?.proposalsEnabled){location.assign("/api/event-accounts");return}showTool("ops-finance-workspace");operations.open("finance");});
$("open-ops-routing").addEventListener("click",()=>{$("open-admin-studio").click();document.querySelector('[data-admin-tab="ingredients"]')?.click();document.querySelector('[data-product-view="routing"]')?.click();});
$("open-dispatch").addEventListener("click",()=>openPlanningPanel("Dispatch"));
$("open-planning-admin").addEventListener("click",()=>openPlanningPanel("Admin"));

async function openDrinkCards(view){if(!can(signedIn,"recipeBook"))return;try{if(!cachedRecipes){const data=await call("/api/catalog/recipes");cachedRecipes=data.items;}drinksPackages.close();recipeWorkspaceView=view;showTool("recipe-catalogue");foodBook.drinks();recipeResults();}catch(e){say(e.message);}}
$("open-recipes").addEventListener("click",()=>openDrinkCards("drinks"));
for(const id of ["indian","other"])$(id).onclick=()=>openDrinkCards(id);
$("open-mocktails").addEventListener("click",()=>openDrinkCards("mocktails"));
$("close-recipes").addEventListener("click",()=>{const target="open-dashboard";$(target).click();$(target).focus();});
$("recipe-filter").addEventListener("input",recipeResults);
$("recipe-book-filter").addEventListener("input",()=>recipeResults(true));
$("recipe-book-category").addEventListener("change",()=>recipeResults(true));
$("open-recipe-book").addEventListener("click",async()=>{
 const profile=signedIn;if(!can(profile,"recipeBook"))return;
 showTool("recipe-book-workspace");$("recipe-book-results").replaceChildren();$("recipe-book-count").textContent="Loading recipes…";$("recipe-book-edit").hidden=!can(profile,"recipes");
 try{const result=await call("/api/catalog/recipes");if(profile!==signedIn||$("recipe-book-workspace").hidden)return;cachedRecipes=result.items||[];const select=$("recipe-book-category"),prior=select.value;select.replaceChildren(new Option("All categories",""),...[...new Set(cachedRecipes.map(r=>r.category).filter(Boolean))].sort().map(v=>new Option(v,v)));if([...select.options].some(o=>o.value===prior))select.value=prior;recipeResults(true);}
 catch(e){if(profile===signedIn&&!$("recipe-book-workspace").hidden){$("recipe-book-count").textContent="Recipe Book unavailable: "+e.message;say(e.message);}}
});
$("recipe-book-edit").addEventListener("click",()=>{if(can(signedIn,"recipes"))document.dispatchEvent(new CustomEvent("ops:open-related-settings",{detail:{pane:"recipes"}}));});
$("open-allergen-db").addEventListener("click",()=>{if(!can(signedIn,"menuMaster"))return;document.dispatchEvent(new CustomEvent("ops:open-related-settings",{detail:{pane:"menustudio",standalone:true}}));});
 document.addEventListener("ops:allergen-tab-opened",()=>{if(!can(signedIn,"menuMaster")||$("admin-studio").hidden)return;lastMenuTab="open-allergen-db";showWorkspaceTabs("menu",lastMenuTab);});
 document.addEventListener("ops:recipe-editor-opened",()=>{if(!can(signedIn,"recipeBook")||$("admin-studio").hidden)return;lastMenuTab="open-recipe-book";showWorkspaceTabs("menu","");});
const newUserForm=$("new-user-form");
accountLevelOptions(newUserForm.elements.role);
const newPlannerPOLabel=accountNode("label","Allow Purchase Orders");
const newPlannerPO=accountNode("input");
newPlannerPO.type="checkbox";
newPlannerPO.name="plannerPOAccess";
newPlannerPO.checked=true;
newPlannerPO.setAttribute("aria-label","Allow Purchase Orders for new Co-Ordinator");
newPlannerPOLabel.append(newPlannerPO);
newUserForm.elements.role.closest("label")?.insertAdjacentElement("afterend",newPlannerPOLabel);
function showNewRoleDescription(){
 const r=newUserForm.elements.role.value,c=newUserForm.elements.plannerContactId;
 const isPlanner=r==="Planner";
 newPlannerPOLabel.hidden=!isPlanner;
 newPlannerPO.disabled=!isPlanner;
 c.disabled=!isPlanner;c.parentElement.hidden=c.disabled;
 $("new-user-role-description").textContent=accountAccess[isPlanner&&!newPlannerPO.checked?"Planner · Planning only":r]?.description||"";
}
newUserForm.elements.role.addEventListener("change",showNewRoleDescription);newPlannerPO.addEventListener("change",showNewRoleDescription);showNewRoleDescription();
newUserForm.addEventListener("submit",async(event)=>{
 event.preventDefault();const form=event.currentTarget,values=fields(form);buttonBusy(form,true);
 try{const level=values.role==="Planner"&&!newPlannerPO.checked?"Planner · Planning only":values.role;
  const selected=accountAccess[level];
  await call("/api/admin/users","POST",{username:values.username,password:values.password,...selected,kitchen:!!selected.kitchen,plannerContactId:values.plannerContactId||""});
  form.reset();newPlannerPO.checked=true;showNewRoleDescription();say("User created. The user must change the temporary password at first sign-in.",true);await loadUsers();
 }catch(e){say(e.message);}finally{form.elements.password.value="";buttonBusy(form,false);}
});
const poUI=mountPoUI({call,say,$,getProfile:()=>signedIn,showTool,onOpenPackages:event=>openSelectedEventTask("packages",event),onOpenQueue:()=>can(signedIn,"planning")&&can(signedIn,"orders")&&!signedIn.planningOnly?openPlanningPanel("Build"):poUI.openNew(),onReturnToPlanning:async(plan,marker)=>{const selected=selectedPlanningEvent;await openPlanningPanel("Plan",plan,marker);if(selected&&plan===selected.planId)await planningUI?.selectEvent(selected.id);}});
window.addEventListener("beforeunload",event=>{
 if(signedIn&&(poUI.hasUnsavedEdits()||operations.hasUnsavedEventEdits())){event.preventDefault();event.returnValue=true;}
});
const portfolioUI=mountPortfolioUI({can,call,$,say,getProfile:()=>signedIn,openWork,openSelectedEventTask,eventWorkspaceTask});
const additionalRecordsUI=mountAdditionalRecordsUI({call,$,say});
mountAdminUI({call,say,$,getProfile:()=>signedIn,showTool,loadUsers,onCompanyLogo:setCompanyLogo,onWorkspaceAppearance:applyWorkspaceAppearance,onAccountAppearance:showAccountAppearance,onPortfolioOpen:()=>portfolioUI.adminOpen(),onAdditionalOpen:type=>additionalRecordsUI.open(type),onRoutingOpen:()=>operations.open("routing"),onRecipesChanged:()=>{cachedRecipes=null;foodBook.invalidate();}});
const dashboard=mountOperationsDashboard({call,$,can,openWork,getProfile:()=>signedIn,newDrinks:()=>{$("po-start-new").click();},newEvent:async()=>{if(!can(signedIn,"planning","add"))return;await openPlanningPanel("Plan");if(!$("planning-workspace").hidden)planningUI?.startEvent();},selectOrder:o=>poUI.openStored(o),selectRecipe:r=>{if(!can(signedIn,"recipeBook"))return;$("recipe-book-filter").value=r.name||"";$("recipe-book-category").value="";$("open-recipe-book").click();},selectTask:(workspace,e)=>openSelectedEventTask(workspace,e),navigate:id=>$(id)?.click(),selectEvent:async e=>{if(!$("open-ops-event-sheet").hidden){await openSelectedEventTask("event",e);return;}rememberPlanningEvent(e);if(!$("open-planning").hidden){await openPlanningPanel("Plan",e.planId||null);await planningUI?.selectEvent(e.id);}else if(can(signedIn,"kitchenDashboard"))await openSelectedEventTask("kitchen",e);}});
const salesHub=installSales({call,profile:()=>signedIn,root:$("sales-hub"),show:page=>{
 showTool("sales-hub");dashboard.highlight("proposals",page);
 const title=$("ops-topbar").querySelector("h1");if(title)title.textContent="Sales & CRM";
}});
document.addEventListener('raga-tastings',event=>salesHub.go('Food tastings',{path:event.detail?.path}));
$("ops-resource-link").addEventListener("click",()=>{const first=resourceTabs.find(([id])=>!$(id).hidden);if(first)$(first[0]).click();});
$("open-resource-team").addEventListener("click",()=>{if(can(signedIn,"vendors","view"))document.dispatchEvent(new CustomEvent("ops:open-related-settings",{detail:{pane:"staffing",dataset:"contacts"}}));});
document.addEventListener("ops:resource-tab",e=>{if(!$("admin-studio").hidden)showWorkspaceTabs("resource",e.detail);});
$("ops-suppliers-link").addEventListener("click",()=>{
 if(!can(signedIn,"vendors","view"))return;
 document.dispatchEvent(new CustomEvent("ops:open-related-settings",{detail:{pane:"vendors",dataset:"vendor_data"}}));

});
$("ops-products-link").addEventListener("click",()=>{
 if(!can(signedIn,"ingredients","view"))return;
 document.dispatchEvent(new CustomEvent("ops:open-related-settings",{detail:{pane:"ingredients",view:"catalogue"}}));

});
document.addEventListener("ops:event-section-title",e=>{if(!$("ops-event-workspace").hidden&&typeof e.detail?.title==="string")dashboard.highlight("event",e.detail.title.slice(0,120));});
const menuArchive=mountMenuArchive({call,$,can,getProfile:()=>signedIn});
const basicMenu=mountBasicMenu({call,$,can,getProfile:()=>signedIn});
const menuDesignStudio=mountEventPrintStudio({call,$,can,getProfile:()=>signedIn,designOnly:true});
// Planning uses an open shadow root. Open synchronously to preserve the click gesture.
document.addEventListener("click",async ev=>{
 const trigger=ev.composedPath().find(n=>n?.dataset?.sheetPreview);
 if(!trigger||!signedIn)return;
 const id=trigger.dataset.sheetPreview,account=signedIn;
 const popup=window.open("","_blank");
 if(!popup)return say("Allow pop-ups to preview the Event Sheet.");
 popup.opener=null;
 popup.document.body.textContent="Loading saved Event Sheet…";
 try{
  const [saved,ui]=await Promise.all([call("/api/ops/event-sheet/"+encodeURIComponent(id)),loadWorkspaceModule("./event-seating-ui.mjs",()=>import("./event-seating-ui.mjs"))]);
  if(popup.closed)return;
  if(account!==signedIn||saved.event?.id!==id)throw Error("Event or account changed. Reopen the preview.");
  if(!saved.sheet?.revision)throw Error("Save the Event Sheet before previewing it.");
  const picker=trigger.closest("#po-linked-meals")&&document.getElementById("po-linked-picker");
  const choices=picker&&trigger.isConnected&&picker.readPackagePreview?.();
  if(choices?.length&&saved.sheet.status!=="Final"&&!saved.sheet.plannerApproved&&!saved.sheet.clientApproved){
   // Preserve the preliminary Operations view. Draft choices are reference only.
   const doc=popup.document,frame=doc.createElement("iframe");
   frame.title="Event Sheet reference";frame.setAttribute("sandbox","");
   frame.srcdoc=ui.eventSheetPrintDocument("operations",saved.event,saved.sheet,{preview:true,previewOrigin:location.origin});
   frame.style.cssText="width:100%;height:75vh;border:0";
   const title=doc.createElement("h3");title.textContent="Drink package preview · reference only";
   doc.body.replaceChildren(title);
   for(const row of choices){
    const line=doc.createElement("details"),heading=doc.createElement("summary");
    heading.textContent=[row.session,row.name,row.status].join(" · ");
    line.append(heading);
    for(const item of [...row.labels,...row.tableItems]){
     const entry=doc.createElement("div");entry.textContent=(item.name||item.kind)+" · "+(item.value||item.label);line.append(entry);
    }
    doc.body.append(line);
   }
   doc.body.append(frame);return;
  }
  ui.openEventSheetPrint("operations",saved.event,saved.sheet,popup);
 }catch(err){popup.close();say(err.message);}
},true);
document.addEventListener("click",ev=>{
 if(!(ev.target instanceof Element))return;
 const nav=ev.target.closest('[data-ops-target],#event-shortcuts-list button,#selected-event-return,button[id^="open-"]');
 if(!nav)return;
 const menu=$("menu-workspace"),event=$("ops-event-workspace");
 if(!menu.hidden&&!menu.contains(nav)&&!menuDesignStudio.close()){ev.preventDefault();ev.stopImmediatePropagation();return;}
 if(!event.hidden&&!event.contains(nav)){
  if(!leaveEventWithEdits()){ev.preventDefault();ev.stopImmediatePropagation();return;}
  const mount=event.querySelector('[data-ops-pro-editor]');
  if(mount?.firstElementChild){const close=mount.querySelector('[data-ops-close-editor]');if(close&&!close.disabled)close.click();if(mount.firstElementChild){ev.preventDefault();ev.stopImmediatePropagation();}}
 }
},true);
$("open-basic-menu").addEventListener("click",()=>{if(!signedIn||$("open-basic-menu").hidden||!basicMenuAccess(signedIn,can,location.origin)||!can(signedIn,"eventSheets"))return;showTool("ops-basic-menu-workspace");basicMenu.open();});
 const foodBook=mountFoodRecipeBook({call,$,say});
 const drinksPackages=mountDrinksPackages({call,$,say,getProfile:()=>signedIn});
 function openPackageCards(type){if(!signedIn||$("open-drinks-packages").hidden)return;recipeWorkspaceView=type==="soft"?"soft":"packages";showTool("recipe-catalogue");$("recipe-drinks-panel").hidden=true;$("recipe-food-panel").hidden=true;void drinksPackages.open("","",type);}
 $("open-drinks-packages").addEventListener("click",()=>openPackageCards("alcohol"));
 $("open-soft-packages").addEventListener("click",()=>openPackageCards("soft"));
$("recipe-tab-food").addEventListener("click",()=>{recipeWorkspaceView="food";lastMenuTab="open-food-recipes";showWorkspaceTabs("menu","open-food-recipes");});
$("recipe-tab-drinks").addEventListener("click",()=>{recipeWorkspaceView="drinks";lastMenuTab="open-recipes";showWorkspaceTabs("menu","open-recipes");});
function eventWorkspaceTaskAllowed(task,e){
 if(!signedIn||!e?.id)return false;
 if(task==="packages")return !$( "open-drinks-packages").hidden&&can(signedIn,"eventSheets","edit");
 if(task==="finance")return !$( "open-ops-finance").hidden;
 if(task==="kitchen")return !$( "open-ops-kitchen").hidden;
 if(task==="dispatch")return !$( "open-stock").hidden;
 if(task==="tasting")return !!signedIn.tastingAccess;
 if(task==="recipe-book")return !$("open-recipe-book").hidden;
 if(task==="print")return !$("open-menu-studio").hidden&&linkedMenuAccess(signedIn,can,location.origin);
 if(task==="staffing")return can(signedIn,"staffTiming");
 if(["cclg","linen","furniture","ice"].includes(task))return can(signedIn,"planning","edit")&&can(signedIn,"orders","edit")&&!signedIn.planningOnly;
 if(task==="drinks-po")return can(signedIn,"orders")&&!signedIn.planningOnly&&can(signedIn,"planning","edit");
 if(["edit-event","upload-event"].includes(task))return can(signedIn,"planning","edit");
 if(["move-event","remove-event"].includes(task))return signedIn.role==="Admin"&&can(signedIn,"planning","edit");
 return false;
}
async function eventWorkspaceTask(task,e){
 if(!leaveEventWithEdits())return;
 if(!eventWorkspaceTaskAllowed(task,e))throw Error("Event action unavailable.");
 if(task==="tasting"){
  rememberPlanningEvent(e);eventWorkspaceReturnId=e.id;
  await salesHub.go("Food tastings",{key:"e:"+e.id});return;
 }
 if(task==="recipe-book"){
  $("recipe-book-filter").value=e.recipeName||"";$("recipe-book-category").value="";$("open-recipe-book").click();return;
 }
 rememberPlanningEvent(e);eventWorkspaceReturnId=e.id;
 if(["packages","finance","kitchen","dispatch","print"].includes(task)){await openSelectedEventTask(task,e);return;}
 await openPlanningPanel(task==="staffing"?"Staffing":"Plan",e.planId||null);
 if(!planningUI)throw Error("Planning editor unavailable.");
 await planningUI.openEventAction(e.id,task);
}
const operations=mountOperationsWorkspaces({call,say,$,showWorkspace:showTool,getProfile:()=>signedIn,onEventContext:rememberPlanningEvent,onEventSession:meal=>{selectedEventSession=meal;const n=$("shared-event-session");if([...n.options].some(o=>o.value===meal))n.value=meal;},openEventTask:eventWorkspaceTask,canEventTask:eventWorkspaceTaskAllowed,navigate:mode=>{
 if(mode.startsWith("drinksPackages:")){const [,id,...receipt]=mode.split(":");if(!$("open-drinks-packages").hidden){recipeWorkspaceView="packages";showTool("recipe-catalogue");$("recipe-drinks-panel").hidden=true;$("recipe-food-panel").hidden=true;void drinksPackages.open(id,receipt.join(":"));}}
 else if(mode==="blue")openPlanningPanel("Dispatch");
 else if(mode==="stock")openPlanningPanel("Stock");
 else if(mode==="menu")$("open-menu-studio").click();
 else if(mode==="dispatch")$("open-stock").click();
 else if(mode==="routing"){$("open-admin-studio").click();document.querySelector('[data-admin-tab="ingredients"]')?.click();document.querySelector('[data-product-view="routing"]')?.click();}
}});
start();

// Device preferences apply across the workspace and never affect form actions.
function installInterfaceSounds(){
 const pane=document.querySelector('[data-admin-pane="appearance"] h3');
 if(!pane)return;
 const key="raga.ui.sounds.v1",types=["Click","Warning","Navigation"];
 let prefs={},audio,last=-500;
 try{prefs=JSON.parse(localStorage.getItem(key))||{};}catch{}
 const box=document.createElement("fieldset");
 box.className="po-appearance-options";
 box.innerHTML='<legend>Sounds · this browser</legend>'+types.map(t=>'<label><input type="checkbox"> '+t+'</label> <button class="secondary" type="button" aria-label="Preview '+t+'">▶</button> ').join("")+'<label>Volume <input type="range" min="0" max="100" step="5"></label><small role="status"></small>';
 pane.after(box);
 const volume=box.querySelector('[type="range"]');
 volume.value=Number.isFinite(prefs.volume)?prefs.volume:30;
 const checks=[...box.querySelectorAll('[type="checkbox"]')];
 function play(i,preview=false){
  if(!volume.valueAsNumber||(!preview&&!checks[i].checked))return;
  if(i===1&&!preview){if(performance.now()-last<400)return;last=performance.now();}
  try{
   audio??=new (window.AudioContext||window.webkitAudioContext)();
   if(audio.state==="suspended")audio.resume().catch(()=>{});
   const o=audio.createOscillator(),g=audio.createGain(),s=audio.currentTime,d=[.045,.21,.12][i];
   o.frequency.setValueAtTime([980,490,360][i],s);
   o.frequency.exponentialRampToValueAtTime([460,260,610][i],s+d);
   g.gain.setValueAtTime(0,s);g.gain.linearRampToValueAtTime(volume.valueAsNumber*.0016,s+.006);
   g.gain.exponentialRampToValueAtTime(.0001,s+d);
   o.connect(g).connect(audio.destination);o.start(s);o.stop(s+d);
  }catch{if(preview)box.querySelector("small").textContent="Audio unavailable";}
 }
 checks.forEach((c,i)=>{c.checked=prefs[types[i]]===true;box.querySelectorAll("button")[i].onclick=()=>play(i,true);});
 box.onchange=()=>{
  const status=box.querySelector("small");
  try{localStorage.setItem(key,JSON.stringify({volume:volume.valueAsNumber,...Object.fromEntries(types.map((t,i)=>[t,checks[i].checked]))}));status.textContent="Saved on this browser";}
  catch{status.textContent="Session only";}
 };
 document.addEventListener("click",e=>{
  const b=e.target.closest?.("button,a[href],[role=tab]");
  if(!e.isTrusted||!b||box.contains(b)||b.disabled)return;
  play(b.matches(".ops-side-nav *,#ops-workspace-tabs *,[data-admin-tab],[data-op=event-view],[data-po-session-filter],[data-po-step-label],[role=tab],#po-go-calc,#po-back-event,#po-toggle-export")||/^(next|previous|back)\b/i.test(b.textContent.trim().replace(/^[‹←]\s*/,""))?2:0);
 },true);
 document.addEventListener("invalid",()=>play(1),true);
 new MutationObserver(records=>{
  if(!checks[1].checked)return;
  for(const r of records)if(r.target.matches?.('dialog[open][aria-labelledby="raga-error-title"],[aria-invalid="true"],[role="alert"]:not([hidden])')){play(1);break;}
 }).observe(document.body,{subtree:true,attributes:true,attributeFilter:["open","aria-invalid","hidden"]});
}
installInterfaceSounds();

for(const id of ["studio-library","studio-drinks"])$(id)?.addEventListener("click",async()=>{
 try{const ui=await import("./library-ui.mjs");if(signedIn)ui.openLibrary(call,id==="studio-drinks")}catch(e){alert(e.message)}
});
function takeawayButton(root,week='',zone=''){
 if(!signedIn?.takeaway)return;
 const button=document.createElement('button');button.type='button';button.className='secondary';
 button.textContent=week?'Weekly takeaways':'Takeaway orders';button.onclick=()=>takeawayPage(week,zone);
 root.append(button);
 if(!week)return;
 const profile=signedIn;
 call('/api/takeaway?week='+encodeURIComponent(week)).then(({orders})=>{
  if(profile!==signedIn||!root.isConnected)return;
  for(const d of orders){
   const items=d.lines.filter(l=>!zone||zone===l.zone);
   if(!items.length)continue;
   const row=document.createElement('p');row.textContent=['TA-'+d.id,(d.bookingCode||d.eventNo)&&'Event ref '+(d.bookingCode||d.eventNo),d.bookingCode&&d.eventNo,d.due,d.time,...items.map(l=>l.name+' × '+l.qty+' '+l.unit)].filter(Boolean).join(' · ');root.append(row);
  }
 }).catch(()=>{button.textContent='Takeaways · reload'});
}
document.addEventListener('raga-takeaway',()=>{if(signedIn?.takeaway)takeawayPage('','')});
document.addEventListener('takeaway-week',e=>takeawayButton(e.target,e.detail.week,e.detail.zone));
async function takeawayPage(week,zone){
 if(!signedIn?.takeaway)return;
 const page=$('takeaway-page');
 if(page.hidden)page.returnTo=toolPanels.find(id=>!$(id).hidden);
 const dialog=document.createElement('div');dialog.className='takeaway';
 page.firstElementChild?.cleanup?.();page.replaceChildren(dialog);showTool('takeaway-page');
 function leave(){if(page.returnTo&&['planning-workspace','ops-kitchen-workspace'].includes(page.returnTo))showTool(page.returnTo);else openDashboardHome()}
 const path='/api/takeaway',money=n=>'£'+(n/100).toFixed(2);
 function add(r,tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;r.append(n);return n}
 const bar=add(dialog,'div',null,'taBar'),msg=add(dialog,'p'),root=add(dialog,'div');
 msg.role='alert';
 function button(r,title,action){
  const b=add(r,'button',title);b.type='button';b.onclick=async()=>{msg.textContent='';b.disabled=true;try{await action()}catch(e){msg.textContent=e.message;msg.scrollIntoView({block:'nearest'})}finally{b.disabled=false}};return b
 }
 function input(r,label,row,key,type='text',opts=[]){
  const l=add(r,'label',label),n=add(l,type==='select'?'select':'input');
  if(type==='select')for(const v of opts)n.add(Array.isArray(v)?new Option(v[1],v[0]):new Option(v,v));
  else n.type=type==='money'?'number':type;
  if(type==='money'){n.step='0.01';n.min=0}
  n.value=type==='money'?(row[key]||0)/100:row[key]??'';
  n.oninput=()=>row[key]=type==='money'?Math.round(Number(n.value)*100):type==='number'?Number(n.value):n.value;
  return n
 }
 async function send(action,d,extra={}){
  await call(path,'POST',{action,id:d.id,revision:d.revision,...extra});await list()
 }
 async function list(){
  const {rights,orders}=await call(path+(week?'?week='+encodeURIComponent(week):''));
  dialog.cleanup?.();root.oninput=null;root.replaceChildren();bar.replaceChildren();
  add(bar,'h2',week?'Weekly kitchen menu · '+week:'Takeaway orders');
  button(bar,'← Back',leave);
  if(rights.create)button(bar,'New takeaway',()=>edit());
  if(rights.finance&&!week){
   const approved=orders.filter(d=>d.state==='Approved');
   const sum=key=>approved.reduce((n,d)=>n+d[key],0);
   add(root,'p','Approved orders · Internal cost '+money(sum('cost'))+' · Client charges '+money(sum('total'))+' · Received '+money(sum('paid'))+' · Outstanding including drafts '+money(sum('total')-sum('paid')));
  }
  if(!week)button(bar,'Weekly kitchen menu',()=>{const now=new Date();now.setUTCDate(now.getUTCDate()-(now.getUTCDay()+6)%7);week=now.toISOString().slice(0,10);return list()});
  if(week){
   button(bar,'All orders',()=>{week='';zone='';return list()});
   const date=input(bar,'Week starting',{week},'week','date');
   date.onchange=()=>{if(date.value)takeawayPage(date.value,zone)};
   const filter=input(bar,'Kitchen zone',{zone},'zone','select',[['','Both'],'GREEN','PURPLE']);
   filter.onchange=()=>takeawayPage(week,filter.value);
   button(bar,'Print kitchen menu',()=>{const copy=dialog.cloneNode(true);copy.classList.add('taPrint');document.body.append(copy);try{window.print()}finally{copy.remove()}});
  }
  for(const d of orders){
   const lines=d.lines.filter(l=>!zone||zone===l.zone);if(!lines.length)continue;
   const card=add(root,'article');
   add(card,'h3',['TA-'+d.id,(d.bookingCode||d.eventNo)&&'Event ref '+(d.bookingCode||d.eventNo),d.bookingCode&&d.eventNo,d.due,d.time,d.pax+' PAX',d.state].filter(Boolean).join(' · '));
   for(const l of lines)add(card,'p',l.zone+' · '+l.qty+' '+l.unit+' × '+l.name+' · Allergens '+(l.allergens||'none listed')+' · May contain '+(l.traces||'none listed'));
   if(week||rights.kitchen)continue;
   add(card,'strong',d.client+' · '+d.contact+' · '+d.reason);
   add(card,'p',[d.billing,'Internal cost '+money(d.cost),'Waived '+money(d.waiver),'Client '+money(d.total),d.invoice&&'Invoice '+d.invoice,d.invoice&&'Balance '+money(d.total-d.paid),d.note].filter(Boolean).join(' · '));
   for(const p of d.receipts)add(card,'small',p.reference+' · '+money(p.amount));
   if(rights.revise&&d.own&&d.state==='Returned')button(card,'Revise',()=>edit(d));
   if(rights.director&&!d.own&&d.state==='Pending'){
    button(card,'Approve',()=>send('approve',d));
    button(card,'Return for changes',()=>{const note=prompt('Reason for return');if(note)return send('return',d,{note})});
   }
   if(rights.finance&&d.invoice){
    const detail=add(card,'details');add(detail,'summary','Invoice breakdown');
    for(const l of lines)add(detail,'p',l.name+' · '+l.qty+' × '+money(l.price)+' = '+money(l.qty*l.price));
    add(detail,'strong','Gross '+money(d.gross)+' · Waived '+money(d.waiver)+' · Due '+money(d.total-d.paid));
   }
   if(rights.finance&&d.invoice==='Draft')button(card,'Issue invoice',()=>send('issue',d));
   if(rights.finance&&d.invoice?.startsWith('TA-INV-')&&d.total>d.paid){
    const p={amount:d.total-d.paid},g=add(card,'div',null,'taGrid');input(g,'Received £',p,'amount','money');input(g,'Reference',p,'reference');button(g,'Record payment',()=>send('pay',d,p));
   }
   const history=add(card,'div');button(card,'History',async()=>{const {results}=await call(path+'?history='+d.id);history.textContent=results.map(v=>'R'+v.revision+' · '+v.state+' · '+v.username+' · '+new Date(v.saved*1000).toLocaleString('en-GB')).join(' / ')});
  }
  if(!root.children.length)add(root,'p','No orders to display.');
 }
 async function edit(existing){
  const {events,items}=await call(path+'?new');if(!dialog.isConnected)return;
  const d=existing?structuredClone(existing):{lines:[],pax:1,eventId:'',billing:'Complimentary',reason:'Goodwill'};
  bar.replaceChildren();root.replaceChildren();add(bar,'h2',existing?'Revise TA-'+d.id:'New takeaway');button(bar,'Back',list);
  function group(name){const section=add(root,'article');add(section,'h3',name);return add(section,'div',null,'taGrid')}
  const g=group('1 · Event & collection');
  const event=input(g,'Event reference',d,'eventId','select',[['','Standalone'],...events.map(e=>[e.id,[e.no,e.date,e.title].join(' · ')])]);
  event.setAttribute('aria-label','Event reference');eventSearch(event,events);
  const client=input(g,'Client',d,'client'),contact=input(g,'Contact',d,'contact');
  input(g,'Collection date',d,'due','date');input(g,'Time',d,'time','time');const pax=input(g,'PAX',d,'pax','number');pax.min=1;pax.required=true;
  const charges=group('2 · Reason & billing');
  const reasons=['Goodwill','Service recovery','Reduced PAX','Reduced package','Service shortfall','Staffing shortfall','Compensation','Custom'];
  const reason=input(charges,'Reason',{reason:reasons.includes(d.reason)?d.reason:'Custom'},'reason','select',reasons);
  const custom=input(charges,'Custom reason',d,'reason');custom.parentElement.hidden=reason.value!=='Custom';
  reason.onchange=()=>{custom.parentElement.hidden=reason.value!=='Custom';d.reason=custom.value=reason.value==='Custom'?'':reason.value};
  const billing=input(charges,'Billing',d,'billing','select',['Complimentary','Chargeable','Part chargeable']);
  const waiver=input(charges,'Waive £',d,'waiver','money');billing.onchange=draw;
  const menu=add(root,'article',null,'taMenu'),tools=add(menu,'div',null,'taBar');
  add(tools,'h3','3 · Menu items');
  const suggested=add(tools,'span'),filter=add(tools,'select');
  filter.setAttribute('aria-label','Dish source');
  filter.add(new Option('All dishes','all'));filter.add(new Option('Event menu','event'));filter.hidden=true;
  const scroll=add(menu,'div',null,'taScroll'),table=add(scroll,'table'),head=table.createTHead(),rows=table.createTBody();
  const notes=add(menu,'div',null,'taNotes'),zones=add(menu,'div',null,'taGrid'),summary=add(root,'article',null,'taBar'),total=add(summary,'strong');
  const matches=add(dialog,'div',null,'taMatches');matches.hidden=true;matches.role='listbox';
  const byId=new Map(items.map(x=>[x.id,x]));
  let menuIds=new Set(),active=null,loading=false;
  const complimentary=()=>d.billing==='Complimentary';
  function close(){
   if(active){active.input.value=active.line?.name||'';active.input.setAttribute('aria-expanded','false')}
   active=null;matches.hidden=true
  }
  function choose(item,index){
   const duplicate=d.lines.findIndex(x=>x.id===item.id);
   if(duplicate>=0)index=duplicate;
   else d.lines[index]={...item,qty:d.lines[index]?.qty||d.pax||1,cost:0,price:0};
   draw();const n=rows.rows[index].querySelector('input[type=number]');n.focus();n.select()
  }
  function place(){
   if(!active)return;
   const r=active.input.getBoundingClientRect(),below=innerHeight-r.bottom-8,up=below<190&&r.top>below;
   Object.assign(matches.style,{width:Math.max(175,r.width)+'px',left:Math.max(0,Math.min(innerWidth-178,r.left))+'px',maxHeight:Math.max(70,Math.min(245,up?r.top-10:below))+'px'});
   matches.style.top=(up?r.top-matches.offsetHeight-2:r.bottom+2)+'px'
  }
  const listener=new AbortController();
  dialog.cleanup=()=>listener.abort();
  for(const type of ['resize','scroll'])window.addEventListener(type,ev=>{if(ev.target!==matches)place()},{capture:true,signal:listener.signal});
  document.addEventListener('pointerdown',ev=>{if(!matches.contains(ev.target)&&ev.target!==active?.input)close()},{signal:listener.signal});
  function picker(cell,line,index){
   const box=add(cell,'div',null,'taName'),q=add(box,'input');
   q.value=line?.name||'';q.placeholder='＋ Search dish';q.title=q.value||q.placeholder;
   q.autocomplete='off';q.role='combobox';q.setAttribute('aria-label','Dish row '+(index+1));q.setAttribute('aria-expanded','false');
   if(line)button(box,'ⓘ',()=>{notes.textContent=line.name+' · Allergens: '+(line.allergens||'none listed')+' · May contain: '+(line.traces||'none listed')}).setAttribute('aria-label','Allergens for '+line.name);
   let current=-1;
   function show(term=''){
    if(active?.input!==q)close();active={input:q,line};q.setAttribute('aria-expanded','true');
    const v=term.trim().toLowerCase();matches.replaceChildren();current=-1;
    const results=items.filter(x=>(filter.value==='all'||menuIds.has(x.id))&&(x.name+' '+x.id).toLowerCase().includes(v))
     .sort((a,b)=>Number(b.name.toLowerCase().startsWith(v))-Number(a.name.toLowerCase().startsWith(v))||Number(menuIds.has(b.id))-Number(menuIds.has(a.id)));
    for(const x of results.slice(0,60)){
     const at=d.lines.findIndex(y=>y.id===x.id);
     const option=button(matches,x.name,()=>choose(x,index));option.tabIndex=-1;option.role='option';
     add(option,'small',[x.id,x.unit,menuIds.has(x.id)&&'Event menu',at>=0&&'Row '+(at+1)].filter(Boolean).join(' · '));
    }
    if(!results.length)add(matches,'small','No matches');
    if(results.length>60)add(matches,'small','Type more to narrow the results');
    matches.hidden=false;matches.scrollTop=0;place()
   }
   q.onfocus=()=>{show();q.select()};q.onclick=()=>{if(active?.input!==q)show();q.select()};
   q.oninput=()=>show(q.value);
   q.onkeydown=e=>{
    if(['Tab','Escape'].includes(e.key)){close();return}
    if(!['ArrowDown','ArrowUp','Enter'].includes(e.key))return;
    e.preventDefault();if(!active)show();
    const options=[...matches.querySelectorAll('button')];if(!options.length)return;
    if(e.key==='Enter')return options[Math.max(0,current)].click();
    current=(current+(e.key==='ArrowUp'?(current<0?-2:-1):1)+options.length)%options.length;
    options.forEach((n,i)=>n.setAttribute('aria-selected',String(current===i)));options[current].scrollIntoView({block:'nearest'})
   }
  }
  async function selectEvent(fill){
   close();menuIds.clear();filter.value='all';filter.hidden=true;suggested.textContent='';
   const id=d.eventId;loading=!!id;
   if(fill)client.value=d.client=contact.value=d.contact='';
   if(!id)return;
   try{
    const data=await call(path+'?source='+encodeURIComponent(id));if(id!==d.eventId)return;
    if(fill){client.value=d.client=data.client||'';contact.value=d.contact=data.contact||''}
    for(const l of items)if(data.names.includes(l.name.replace(/\s*\([^()]+\)\s*$/,'').trim().toLowerCase()))menuIds.add(l.id);
    suggested.textContent=menuIds.size+' event dishes';filter.hidden=!menuIds.size;
   }finally{if(id===d.eventId)loading=false}
  }
  event.onchange=()=>selectEvent(true).catch(e=>msg.textContent=e.message);
  function totals(){
   const sum=k=>d.lines.reduce((n,l)=>n+l[k]*l.qty,0);
   total.textContent='Internal cost '+money(sum('cost'))+' · Client '+money(complimentary()?0:sum('price')-(d.billing==='Part chargeable'?d.waiver||0:0));
   d.lines.forEach((l,i)=>{const cells=rows.rows[i].cells;cells[4].textContent=money(l.qty*l.cost);if(cells[6]?.className==='taLine')cells[6].textContent=money(l.qty*l.price)})
  }
  button(tools,'Use PAX for all',()=>{if(d.pax>0){for(const l of d.lines)l.qty=d.pax;draw()}});
  button(tools,'＋ Add row',()=>rows.lastElementChild.querySelector('input').focus());
  const expand=button(tools,'All prices',()=>{expand.textContent=menu.classList.toggle('wide')?'Compact':'All prices'});expand.className='taExpand';
  function draw(){
   close();expand.hidden=complimentary();waiver.parentElement.hidden=d.billing!=='Part chargeable';rows.replaceChildren();head.replaceChildren();notes.replaceChildren();zones.replaceChildren();
   const titles=['Item name','Qty','Unit','Cost £','Line cost',...complimentary()?[]:['Price £','Client £'],''];
   const h=head.insertRow();for(const title of titles)add(h,'th',title);
   d.lines.forEach((l,i)=>{
    const tr=rows.insertRow();picker(tr.insertCell(),l,i);
    function field(key,type){
     const cell=tr.insertCell(),n=input(cell,'',l,key,type);n.setAttribute('aria-label',titles[cell.cellIndex]+' for '+l.name);n.required=true;
     if(key==='qty'){n.min=1;n.max=10000}
     if(type==='money')n.value=(l[key]/100).toFixed(2);
     return n
    }
    field('qty','number');field('unit','text').maxLength=24;field('cost','money');tr.insertCell().className='taLine';
    if(!complimentary()){field('price','money');tr.insertCell().className='taLine'}
    button(tr.insertCell(),'×',()=>{d.lines.splice(i,1);draw()}).setAttribute('aria-label','Remove '+l.name);
    if(!byId.has(l.id))add(zones,'span',l.name+' unavailable. Replace this dish.');
    else if(!byId.get(l.id).zone)input(zones,'Kitchen assignment required · '+l.name,l,'zone','select',[['','Choose'],'GREEN','PURPLE']).required=true
   });
   const next=rows.insertRow();picker(next.insertCell(),null,d.lines.length);
   const hint=next.insertCell();hint.colSpan=titles.length-1;hint.textContent='Choose a dish to fill this row';
   totals()
  }
  root.oninput=totals;draw();
  button(summary,'Submit for Director approval',async()=>{
   if(loading)throw Error('Wait for the event menu to load.');
   if(!d.lines.length)throw Error('Choose at least one dish.');
   if(!d.client?.trim()||!d.contact?.trim()||!d.reason?.trim()||!d.due||!d.time)throw Error('Complete the client, collection and reason fields.');
   const invalid=root.querySelector(':invalid');if(invalid){invalid.reportValidity();return}
   await send('submit',d,d)
  });
  await selectEvent(false);

 }
 try{await list()}catch(e){leave();say(e.message)}
}
