import {alcoholChargeNotes} from "./alcohol-staff-logistics.mjs";
import {mountAlcoholLogisticsSettings,mountAlcoholLogisticsControls} from "./alcohol-logistics-ui.mjs";
import {mountEventSelector} from './event-search.mjs';
export function packageTerms(p){
 const notes=p.notes||"";
 if(!p.groups.some(g=>g.serviceMinutes))return notes;
 return notes.replace("Cocktails/mocktails 3 hours.",()=>p.groups.filter(timedDrinks).filter(g=>!g.serviceMinutes).map(g=>g.name+" 3 hours.").join(" "));
}
function notifyPackageApproval(){if(typeof BroadcastChannel==="function"){const channel=new BroadcastChannel("ragasaan-workspace-updates");channel.postMessage("planning-updated");channel.close();}}
import {mountEventBeverages,mountAlcoholServiceEditor} from "./event-beverages.mjs";
import {legacySoftPackage,timedDrinks,serviceLabel,beverageGroups,catalogueKey,catalogueMatches,selectCatalogueChoice,createCatalogueProduct,packageVariantReview,houseWineTiers,applyGoldHouseWines,normalizeMixerUpgrades,effectivePackageGroup,packageTableDrinkRows,SOFT_DRINK_FORMATS,packageDisplayName,choiceDefaultForSession,proposeProcurementChoices} from "./drinks-package-master.mjs";
import {errorPopup,correctionError,focusCorrectionField} from "./save-notice.mjs";
import {packageRecipeOptions} from "./calculation-guide.mjs";
function appendChargeNotes(doc,parent,p){
 const notes=alcoholChargeNotes(p);if(!notes.length)return;
 const section=doc.createElement("section");section.className="raga-menu-category raga-charge-notes";
 const heading=doc.createElement("h4");heading.textContent="Additional applicable charges";section.append(heading);
 for(const text of notes){const line=doc.createElement("p");line.textContent=text;section.append(line);}
 parent.append(section);
}
// Compact package picker shared by staff and client pages. All text is rendered as text nodes.
export function drinksCard(doc,p,selected,session="",mixers=true){
 const card=doc.createElement("article");card.className="raga-guest-card";
 const add=(parent,tag,text)=>{const el=doc.createElement(tag);el.textContent=text;parent.append(el);return el;};
 add(card,"small","RAGASAAN   ·   DRINKS");
 add(card,"h3",p.name);
 add(card,"small",[session,p.duration?p.duration/60+" hours":""].filter(Boolean).join(" · "));
 const sprite=selected["fizzy-extra"]?.includes("Sprite");
 let count=0;
 for(const g of p.groups){
  if(!mixers&&(g.mixerGroup??g.id==="mixers"))continue;
  const labels=(selected[g.id]??(g.fixed?g.choices.map(c=>c.label):[])).filter(s=>!(sprite&&s==="Lemonade"));
  if(!labels.length)continue;
  count++;
  const row=add(card,"section","");
  add(row,"h4",g.name);
  if(serviceLabel(g))add(row,"small",serviceLabel(g));
  add(row,"p",labels.map(name=>{
   const item=g.choices.find(c=>c.label===name);
   return name+(item?.servicePeriod?" ("+serviceLabel(item)+")":"");
  }).join(" · "));
 }

 if(!count)add(card,"p",p.id==="no-drinks"?"No drinks selected":"Your drinks will appear here as you choose them.");
 if(p.chargeNotes?.length){
  const section=add(card,"section","");section.className="raga-charge-notes";
  add(section,"h4","Additional applicable charges");
  for(const line of p.chargeNotes)add(section,"p",line);
 }
 const print=add(card,"button","Print / Save PDF");
 print.type="button";print.dataset.menuViewOnly="yes";
 print.onclick=()=>{
  const copy=card.cloneNode(true);copy.classList.add("raga-card-print");
  copy.querySelector("button").remove();doc.body.append(copy);
  try{doc.defaultView.print();}finally{copy.remove();}
 };
 return card;
}

export const drinksCardStyle=`.raga-guest-card,.raga-package-menu-layout .raga-package-menu-main{box-sizing:border-box;min-width:0;overflow-wrap:anywhere;text-align:center;padding:26px 19px!important;background:#fffaf0!important;color:#30291f!important;border-radius:13px;outline:1px solid #c4a265;outline-offset:-8px;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.raga-guest-card small,.raga-package-menu-main .raga-package-menu-brand{display:block;color:#79541c!important;letter-spacing:.045em;font:12px/1.5 Arial,sans-serif}
.raga-guest-card small:first-child{letter-spacing:3px;font-size:10px}
.raga-guest-card h3,.raga-package-menu-layout .raga-package-menu-main h3{font:normal 29px/1.2 Georgia,serif!important;color:#533914!important;margin:8px 0!important}
.raga-guest-card section,.raga-package-menu-main .raga-menu-category{background:transparent!important;border:0!important;margin:12px 0 0;padding:0;break-inside:avoid}
.raga-guest-card section:first-of-type:before{content:"──── ✧ ────";color:#977338}
.raga-guest-card h4,.raga-package-menu-main .raga-menu-category h4{font:italic 19px/1.2 Georgia,serif!important;color:#724c13!important;margin:9px 0 3px!important;text-align:center}
.raga-guest-card p,.raga-package-menu-main p,.raga-package-menu-main section strong{font:16px/1.42 Georgia,serif!important;color:#30291f!important;margin:4px 0!important}
.drinks-picker .dp-premium-layout,.raga-sales-drinks{container-type:inline-size;background:#f8f5ee;border:1px solid #e4dac3;border-radius:12px;padding:10px;gap:12px;min-width:0}
.drinks-picker .dp-premium-layout .dp-premium-main,.drinks-picker .dp-premium-layout .dp-premium-side{min-width:0;background:#fffefa;border:1px solid #e4dac3;border-radius:10px;padding:10px}
.drinks-picker .dp-premium-main .dp-menu-brand,.raga-sales-drinks>h3{display:block;text-align:center;color:#ffdea0!important;background:linear-gradient(110deg,#07392f,#20594c);padding:16px;border-radius:8px;letter-spacing:.15em;font:16px Georgia,serif;margin:0 0 10px}
.drinks-picker .dp-premium-layout .dp-tier,.raga-sales-drinks details.screen>summary,.drinks-picker .dp-category-nav button{background:#fffdf8!important;border:1px solid #d9c9a8!important;color:#16453c!important;border-radius:8px;padding:10px;cursor:pointer;white-space:normal;overflow-wrap:anywhere}
.drinks-picker .dp-tier strong{font:20px Georgia,serif}
.drinks-picker .dp-tier-grid .dp-tier[aria-pressed=true],.drinks-picker .dp-category-nav button[aria-pressed=true],.raga-sales-drinks details.screen[open]>summary{color:#fff9e8!important;background:#10483e!important;border-color:#b69250!important}
.drinks-picker .dp-tier[aria-pressed=true] *{color:inherit!important}
.drinks-picker .dp-choice-grid,.raga-sales-options{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,165px),1fr));gap:6px}
.drinks-picker .dp-choice-grid label:not([hidden]),.raga-sales-options label{box-sizing:border-box;display:flex;gap:8px;align-items:center;margin:0;padding:10px;border:1px solid #ddd3bf;border-radius:8px;background:#fff;color:#173e36;cursor:pointer;overflow-wrap:anywhere}
.drinks-picker .dp-choice-grid label:has(:checked),.raga-sales-options label:has(:checked){background:#e7f2ea;border-color:#176052}
.drinks-picker input[type=checkbox],.raga-sales-options input{accent-color:#105245;flex:none;width:17px;height:17px}
.drinks-picker .dp-category-nav{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px}
.drinks-picker .dp-category-nav button{padding:7px;font-size:12px}
.raga-sales-grid{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(0,1fr);gap:14px;align-items:start;margin:10px 0}
.raga-sales-grid>div{min-width:0}
.drinks-picker .dp-guest-wrap{margin-top:10px}
.drinks-picker .dp-guest-wrap>summary{cursor:pointer;padding:10px;background:#10483e;color:#ffedbf;border-radius:7px;text-align:center}
.drinks-picker [hidden]{display:none!important}
@container(max-width:700px){.raga-sales-grid{grid-template-columns:1fr}.drinks-picker .dp-premium-layout .dp-category-layout{display:block!important}.drinks-picker .dp-premium-layout .dp-category-nav{display:flex!important;flex-direction:row!important;flex-wrap:wrap!important}.drinks-picker .dp-premium-layout .dp-category-nav button{width:auto!important}}
@media(max-width:740px){.raga-sales-grid{grid-template-columns:1fr}.drinks-picker .dp-premium-layout{grid-template-columns:1fr!important;padding:4px}.drinks-picker .dp-premium-side{grid-row:1}}
.drinks-picker.dp-client-cards>h3{color:#fff5d9!important;background:radial-gradient(ellipse at 85% 0%,#22584d,#073d34);padding:22px 16px!important;border-radius:12px;text-align:center;font:normal 32px/1.2 Georgia,serif!important;margin:0 0 12px}
.dp-client-cards>h3:before{content:"R A G A S A A N   ✧   D R I N K S";display:block;color:#ecc985;font:11px Arial;letter-spacing:2px;margin-bottom:8px}
.drinks-picker.dp-client-cards .dp-tier-grid{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr))!important;gap:8px}
.drinks-picker.dp-client-cards .dp-tier-grid .dp-tier{border:1px solid #d9c9a8;border-radius:9px;background:#fffdf7;color:#16453c;text-align:left;padding:12px}
.drinks-picker.dp-client-cards .dp-tier-grid .dp-tier[aria-pressed=true]{background:#10483e;color:white}
.drinks-picker.dp-client-cards .dp-premium-layout{grid-template-columns:minmax(0,1.55fr) minmax(250px,1fr)}
.drinks-picker.dp-client-cards .dp-premium-main .dp-menu-brand{display:none}
.drinks-picker.dp-client-cards .dp-guest-wrap[open]>summary{margin-bottom:6px}
.drinks-picker .dp-next{background:#10483e!important;color:#fff8df!important;padding:10px 16px;border-radius:7px;margin:10px 0}
@media(max-width:740px){.drinks-picker.dp-client-cards .dp-tier-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}.drinks-picker.dp-client-cards .dp-tier-grid .dp-tier strong{font-size:16px}.drinks-picker.dp-client-cards .dp-tier-grid .dp-tier small{display:none}.drinks-picker.dp-client-cards .dp-choice-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}

.raga-guest-card>button{background:transparent!important;color:#533914!important;border:1px solid #cfac67!important;padding:8px 16px;border-radius:8px;margin-top:14px;cursor:pointer}
.raga-card-print{display:none!important}
@media print{body:has(>.raga-card-print)>:not(.raga-card-print){display:none!important}body>.raga-card-print{display:block!important;width:100%;max-width:155mm;margin:auto}body:has(>.raga-card-print){overflow:visible!important;height:auto!important}}
.dp-client-cards>h3{position:relative}.dp-emblem{position:absolute;right:3%;top:50%;transform:translateY(-50%);line-height:0}
@media(max-width:730px){.dp-emblem{display:none}.drinks-picker.dp-client-cards>h3{font-size:25px!important;padding:14px!important}}
`;
const PREMIUM_PACKAGE_CSS="\n.drinks-picker .dp-dropdown-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,135px),1fr));gap:4px;padding:3px 0}.drinks-picker .dp-dropdown-grid select{width:100%;min-width:0;max-width:100%;margin:0!important;font-size:12px;min-height:26px}\n.drinks-picker .dp-dropdown-grid .dp-choice-slot{display:flex;align-items:center;gap:3px;min-width:0}.drinks-picker .dp-choice-slot select{flex:1 1 0;min-width:0!important}.drinks-picker .dp-choice-slot button.dp-choice-remove{display:inline-flex!important;align-items:center;justify-content:center;flex:0 0 26px;width:26px!important;min-width:26px!important;max-width:26px!important;height:26px!important;min-height:26px!important;padding:0!important;margin:0!important;border:1px solid #b64b4b!important;border-radius:4px!important;background:#fff!important;color:#9c2727!important;font-size:19px!important;line-height:1!important;box-shadow:none!important}.drinks-picker .dp-choice-slot button.dp-choice-remove[hidden]{display:none!important}\n\n.dp-premium-layout,.raga-package-menu-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(190px,26%);gap:12px;align-items:start;container-type:inline-size}\n.dp-premium-main,.raga-package-menu-main{min-width:0;background:#fff;color:#222;border:1px solid #e7dece;border-radius:8px;padding:clamp(10px,2vw,25px)}\n.dp-premium-side,.raga-package-menu-list{min-width:0;display:grid;gap:8px;align-content:start;background:#faf7f1;color:#222;border:1px solid #e7dece;border-radius:8px;padding:10px}\n.dp-premium-side .dp-tier-grid{grid-template-columns:1fr!important}\n.dp-premium-side .dp-meal-row{grid-template-columns:1fr!important}\n.dp-premium-side .dp-section{margin:0;background:#fff}\n.dp-premium-main .dp-section,.dp-premium-main .dp-meal-details{border:0;padding:4px;margin:0}\n.dp-premium-main [data-menu-focused=\"no\"]{display:none!important}\n.dp-premium-main .dp-group{border:0;border-bottom:1px solid #e7dece;padding:10px 0}\n.dp-premium-main .dp-group summary{font-size:15px;color:#72562e}\n.dp-premium-main .dp-choice-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:6px 10px}\n.dp-premium-main .dp-choice-grid label{font-size:14px!important}\n.dp-premium-main h4,.raga-package-menu-main h3{font-family:Georgia,serif;color:#72562e!important;font-size:clamp(18px,2.2vw,26px)!important;text-align:center}\n.dp-menu-brand,.raga-package-menu-brand{display:block;text-align:center;color:#92733d;letter-spacing:.22em;font-weight:600;margin:8px 0}\n.dp-premium-main .dp-meal-details>summary{font-size:14px;text-align:center;color:#72562e}\n.raga-package-menu-list button{display:block;width:100%;text-align:left;padding:10px!important;white-space:normal}\n.raga-package-menu-list button[aria-pressed=true]{outline:2px solid #92733d;outline-offset:-2px}\n.raga-package-menu-main .raga-menu-category{text-align:center;padding:10px 0;border-bottom:1px solid #e7dece}\n.raga-package-menu-main .raga-menu-category h4{font:600 17px Georgia,serif;color:#72562e!important;margin:0 0 6px}\n.raga-package-menu-main .raga-menu-category p{margin:0;line-height:1.65;color:#222!important}\n@media(max-width:740px){.dp-premium-layout,.raga-package-menu-layout{grid-template-columns:minmax(0,1fr)}.dp-premium-side,.raga-package-menu-list{grid-row:1}.dp-premium-side .dp-tier-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,115px),1fr))!important}}\n";
export const DRINKS_PICKER_CSS="\n.drinks-picker{color:#111;background:#fff;font:13px/1.4 Arial,sans-serif}\n.drinks-picker h3{font-size:15px;margin:8px 0}.drinks-picker h4{font-size:13px;margin:5px 0}\n.drinks-picker p{margin:5px 0}.drinks-picker small{font-size:11px}\n.drinks-picker .dp-tier-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr));gap:6px;margin:5px 0}\n.drinks-picker button.dp-tier{background:#fff!important;color:#111!important;border:1px solid #b9ab95!important;border-radius:4px!important;padding:8px!important;margin:0!important;min-width:0;display:flex;flex-direction:column;gap:3px;align-items:center;text-align:center;font-size:12px;box-shadow:none!important}\n.drinks-picker button.dp-tier[aria-pressed=true]{border:2px solid #88672f!important;padding:7px!important;font-weight:700}\n.drinks-picker .dp-tier strong{font-family:Georgia,serif;font-size:15px}.drinks-picker .dp-tier-status{font-size:10px;color:#555}\n.drinks-picker .dp-section{border:1px solid #d1c9bc;border-radius:4px;padding:7px;margin:7px 0}\n.drinks-picker .dp-meal-row{display:grid;grid-template-columns:minmax(90px,1fr) minmax(120px,1fr) minmax(110px,2fr);align-items:center;gap:6px;border-bottom:1px solid #ddd;padding:4px 0}\n.drinks-picker .dp-meal-row label{margin:0!important;display:block}.drinks-picker .dp-meal-row select{max-width:100%!important;margin:0!important;width:100%;min-width:0!important}\n.drinks-picker .dp-meal-details{grid-column:1/-1}.drinks-picker .dp-meal-details[hidden]{display:none!important}\n.drinks-picker .dp-group{border:0;border-bottom:1px solid #ddd;padding:5px 0;margin:0}\n.drinks-picker .dp-group summary,.drinks-picker .dp-meal-details summary{cursor:pointer;font-size:12px;font-weight:600;display:flex;gap:6px;justify-content:space-between;align-items:center;padding:4px 2px}\n.drinks-picker .dp-group summary::before,.drinks-picker .dp-meal-details summary::before{content:'+';font-weight:bold}\n.drinks-picker .dp-group[open]>summary::before,.drinks-picker .dp-meal-details[open]>summary::before{content:'−'}\n.drinks-picker .dp-group-name{flex:1}.drinks-picker .dp-count{font-size:11px;font-weight:400;color:#555}.drinks-picker .dp-count[data-complete=yes]{color:#176438}\n.drinks-picker .dp-choice-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:2px 8px;padding:3px 5px}\n.drinks-picker .dp-choice-grid label,.drinks-picker .dp-table-wine{display:flex!important;align-items:center;gap:5px;margin:2px 0!important;font-size:12px;overflow-wrap:anywhere}\n.drinks-picker .dp-choice-grid input{flex:none}.drinks-picker .dp-coverage{font-size:11px;color:#555}\n.drinks-picker .dp-progress{font-size:11px;color:#333;border-bottom:1px solid #ddd;padding:3px 0}\n.drinks-picker .dp-fixed{font-size:12px;margin:3px 0 5px!important}.drinks-picker .dp-request-list{display:grid;gap:4px}\n.drinks-picker .drinks-package-request{display:flex;flex-wrap:wrap;gap:5px;align-items:end;border-bottom:1px solid #ddd;padding:4px 0}\n.drinks-picker .drinks-package-request label{font-size:11px;margin:0!important;flex:1 1 120px}\n.drinks-picker .drinks-package-request :is(select,input){width:100%;max-width:100%!important;min-width:0!important;margin:0!important}\n.drinks-picker :is(select,input:not([type=checkbox]),button:not(.dp-tier)){background:#fff!important;color:#111!important;border:1px solid #c6c6c6!important;border-radius:3px!important;min-height:25px;padding:3px 5px;font-size:12px;box-sizing:border-box}\n.drinks-picker :is(button,select,input,summary):focus-visible{outline:2px solid #805b2a;outline-offset:2px}\n.drinks-picker [hidden]{display:none!important}\n@media(max-width:550px){.drinks-picker .dp-meal-row{grid-template-columns:1fr 1fr}.drinks-picker .dp-coverage{grid-column:1/-1}.drinks-picker .dp-tier-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}\n"+PREMIUM_PACKAGE_CSS+"\n.drinks-picker.dp-event-compact-picker .dp-premium-main{padding:4px;border:0}\n.drinks-picker.dp-event-compact-picker .dp-premium-main h4{font:600 14px/1.4 Arial,sans-serif!important;text-align:left}\n.drinks-picker .dp-compact-category-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:6px;align-items:start}\n.drinks-picker .dp-compact-category-grid .dp-group{border:1px solid #d4c3a3;border-radius:5px;padding:0 5px 5px;margin:0;min-width:0}\n.drinks-picker .dp-compact-category-grid .dp-group>summary{background:#faf7f1;color:#72562e;padding:4px;font-size:12px}\n.drinks-picker .dp-compact-category-grid .dp-choice-grid{grid-template-columns:minmax(0,1fr);padding:2px;gap:1px}\n.drinks-picker .dp-compact-category-grid .dp-choice-grid label{font-size:12px!important}\n.drinks-picker .dp-compact-category-grid .dp-checklist>input{width:100%;min-width:0;box-sizing:border-box}\n";
function beverageSummary(choice,catalogue){
 return Object.entries(choice?.beverages||{}).map(([name,rows])=>({name,value:rows.map(r=>catalogue?.products.find(p=>p.ref===r.ref)?.label||r.ref).join(", ")||"None"}));
}
export function softCardSections(pkg,options){
 if(pkg.type!=="soft"||!["standard-soft","table-only","standard-soft-mixers","soft-drinks-mixers"].includes(pkg.id))return [];
 const source=options?.softPackageInclusions?.[pkg.id],groups=new Map();
 for(const meal of ["Breakfast","Lunch","Dinner"]){
  const items=source?.[meal]?.[String(pkg.mixersDefault===true)]||[];
  const key=JSON.stringify(items);
  if(!groups.has(key))groups.set(key,{meals:[],items});
  groups.get(key).meals.push(meal);
 }
 return [...groups.values()];
}
export function renderPackagePicker(root,model,initial={}){
 // This function is also embedded in the client portal as a standalone script.
 function appendChargeNotes(doc,parent,p){
  if(!p.chargeNotes?.length)return;
  const section=doc.createElement("section");section.className="raga-menu-category raga-charge-notes";
  const heading=doc.createElement("h4");heading.textContent="Additional applicable charges";section.append(heading);
  for(const text of p.chargeNotes){const line=doc.createElement("p");line.textContent=text;section.append(line);}
  parent.append(section);
 }
 const doc=root.ownerDocument,make=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const option=(s,value,label)=>{const n=make("option",label);n.value=value;s.append(n);};
 const field=(parent,label,control)=>{const l=make("label",label+" ");l.append(control);parent.append(l);return control;};
 const select=(parent,label,items,value)=>{const s=make("select");for(const [v,t] of items)option(s,v,t);s.value=value||"";field(parent,label,s);return s;};
 const packages=model.packages||[],sessions=model.sessions||[],requests=model.requests||[];
 const picks=[],special=[];let focused=null;
 const requestKey=(id,group,meal)=>JSON.stringify([id,group,meal]);
 const slotsByCategory=new Map();
 const displaced=make("div");
 displaced.className="dp-request-list";
 function placeRequests(){
  for(const item of special){
   const slot=slotsByCategory.get(requestKey(item.packageId,item.groupId,item.meal));
   const parent=slot?.host||displaced;
   if(item.row.parentElement!==parent)parent.append(item.row);
  }
  displaced.hidden=!displaced.children.length;
 }
 root.replaceChildren();root.classList.add("drinks-picker");root.append(make("h3","Select drinks packages"));
 const note=make("p","Choose one alcohol package per event and soft-drinks packages by meal. Reception and Dinner are covered by a selected alcohol package under the current approval rules.");root.append(note);
 const available=type=>packages.filter(p=>p.type===type&&p.enabled!==false&&(!p.legacyOnly||initial.soft?.some(x=>x.packageId===p.id)));
 const layout=make("div"),main=make("section"),sidebar=make("aside"),brand=make("small","RAGASAAN · DRINKS MENU");layout.className="dp-premium-layout";main.className="dp-premium-main";sidebar.className="dp-premium-side";brand.className="dp-menu-brand";main.append(brand);layout.append(main,sidebar);root.append(layout);
 const menuWrap=make("details"),menuBody=make("div");
 menuWrap.className="dp-guest-wrap";menuWrap.append(make("summary","View guest menu"),menuBody);
 menuWrap.open=!!model.clientCards&&!!doc.defaultView?.matchMedia?.("(min-width: 850px)").matches;
 function previewMenu(){
  const entry=focused;
  const pkg=entry&&available(entry.type).find(x=>x.id===entry.select.value);
  menuWrap.hidden=true;
  if(!pkg){menuBody.replaceChildren();return;}
  const selected=Object.fromEntries(entry.groups.filter(g=>!g.enabled||g.enabled()).map(g=>[g.id,g.selected()]));
  const card=drinksCard(doc,pkg,selected,entry.session,entry.mixersRequired);
  for(const read of entry.beverageValues||[]){
   const pair=read();if(!pair)continue;
   const [name,rows]=pair,items=rows.map(row=>model.beverages?.products?.find(c=>c.ref===row.ref)?.label).filter(Boolean);
   if(items.length){const print=card.lastElementChild;card.append(make("h4",name),make("p",items.join(" · ")));if(print)card.append(print);}
  }
  menuBody.replaceChildren(card);
 }
 const alcoholArea=make("section");alcoholArea.className="dp-section";alcoholArea.append(make("h4","Alcohol package · event-wide"));
 const tierGrid=make("div");tierGrid.className="dp-tier-grid";tierGrid.setAttribute("role","group");tierGrid.setAttribute("aria-label","Alcohol package tier");alcoholArea.append(tierGrid);sidebar.append(alcoholArea);
 const mealArea=make("section");mealArea.className="dp-section";mealArea.append(make("h4","Soft drinks · session-wise"));sidebar.append(mealArea);(model.compactAlcohol?main:sidebar).append(menuWrap);
 if(model.clientCards){
  root.classList.add("dp-client-cards");
  const title=root.querySelector("h3");
  title.textContent="The drinks collection";
  const emblem=make("span");emblem.className="dp-emblem";emblem.innerHTML='<svg viewBox="0 0 300 190" aria-hidden="true" width="106" height="68" fill="none" stroke="#dfbc78" stroke-width="1.2">\n<g opacity=".35"><circle cx="160" cy="95" r="88"/><circle cx="160" cy="95" r="83"/><path d="M0 95H75M245 95H300"/></g>\n<g transform="translate(198 54)"><circle r="31" fill="#9f5c26"/><circle r="27"/><path transform="rotate(0)" d="M0 0V26"/><path transform="rotate(36)" d="M0 0V26"/><path transform="rotate(72)" d="M0 0V26"/><path transform="rotate(108)" d="M0 0V26"/><path transform="rotate(144)" d="M0 0V26"/><path transform="rotate(180)" d="M0 0V26"/><path transform="rotate(216)" d="M0 0V26"/><path transform="rotate(252)" d="M0 0V26"/><path transform="rotate(288)" d="M0 0V26"/><path transform="rotate(324)" d="M0 0V26"/></g>\n<path d="M79 62 Q150 52 221 62 Q211 101 158 110 Q151 111 152 126 L153 151 Q155 158 180 160 Q151 167 120 160 Q145 158 147 151 L148 126 Q149 111 142 110 Q89 101 79 62Z" fill="#093a32"/>\n<path d="M85 72 Q151 80 215 72 Q201 102 150 105 Q98 100 85 72" fill="#bb7545"/><ellipse cx="150" cy="62" rx="71" ry="6"/><path d="M105 73L87 22M93 38Q65 34 69 15Q87 20 93 38M96 46Q92 25 109 18Q110 36 96 46M101 58Q77 59 70 41Q91 41 101 58M113 84Q128 96 147 97" />\n<g fill="#f3d690"><path d="M53 66l3 10 8 3-8 2-3 11-3-11-8-2 8-3zM243 100l2 8 7 2-7 2-2 8-2-8-7-2 7-2z"/><circle cx="175" cy="84" r="2"/><circle cx="169" cy="92" r="1"/><circle cx="165" cy="80" r="1"/></g></svg>';title.append(emblem);
  root.insertBefore(alcoholArea,layout);if(model.studio)sidebar.prepend(menuWrap);
  const meals=make("details");meals.className="dp-guest-wrap";
  meals.open=menuWrap.open||!initial.alcohol?.packageId;
  meals.append(make("summary","Soft drinks by meal"),mealArea);sidebar.append(meals);
  note.textContent="Choose one alcohol package for reception and dinner. Select soft drinks by meal.";
 }
 const alcoholChoices=make("section");alcoholChoices.className="dp-section";main.append(alcoholChoices);
 const customFallback=make("div");customFallback.className="dp-custom-fallback";
 const fallbackSlots={};
 for(const kind of Object.keys(model.customHosts||{})){const d=make("details");d.className="dp-group";d.open=true;d.append(make("summary",kind+"s"));const slot=make("div");d.append(slot);fallbackSlots[kind]=slot;customFallback.append(d);}
 if(model.customHosts)main.append(customFallback);
 function placeCustom(entry){
  if(!model.customHosts)return;
  for(const [kind,node] of Object.entries(model.customHosts)){
   const service=model.serviceEditor,serviceActive=service?.enabled()===true;
   const allowed=serviceActive?service.canShowCustom(kind):!!entry?.customSlots?.[kind];
   const slot=(serviceActive&&allowed?service.customSlots[kind]:entry?.customSlots?.[kind])||fallbackSlots[kind];
   if(node.parentElement!==slot)slot.append(node);
   node.hidden=!allowed;
   fallbackSlots[kind].parentElement.hidden=!allowed||slot!==fallbackSlots[kind];
  }
  customFallback.hidden=Object.values(fallbackSlots).every(x=>x.parentElement.hidden);
 }
 root.refreshCustomPlacement=()=>placeCustom(focused);
 function entryValue(entry){
  const beverages=entry.beverageValues?.length?Object.fromEntries(entry.beverageValues.map(get=>get()).filter(Boolean)):entry.priorBeverages;
  return {...(beverages&&Object.keys(beverages).length?{beverages}:{}),packageId:entry.select.value,selected:Object.fromEntries(entry.groups.filter(g=>!g.enabled||g.enabled()).map(g=>[g.id,g.selected()])),mixersRequired:entry.mixersRequired===true,...(entry.type==="alcohol"?{tableWine:entry.tableWine?.checked===true,...(model.eventBarMode&&model.barCocktailMode?{recipeService:model.barCocktailMode==="reception"?"reception":model.barCocktailMode==="dinner"?"whole-day":entry.recipeService?.value||"whole-day"}:entry.recipeService?.value?{recipeService:entry.recipeService.value}:{})}:{})};
 }
 function render(entry,old={}){
  for(const [key,slot] of slotsByCategory)if(slot.entry===entry)slotsByCategory.delete(key);
  placeRequests();
  const {content,type}=entry;content.replaceChildren();entry.groups=[];entry.beverageValues=[];entry.priorBeverages=old.beverages;entry.customSlots={};entry.tableWine=null;entry.mixersRequired=false;
  const p=available(type).find(x=>x.id===entry.select.value);if(!p){content.hidden=true;return;}content.hidden=false;
  content.append(make("h4",packageDisplayName(p)+" · category selections"));
  const terms=[...(p.duration?[p.duration/60+" hours"]:[]),...(p.minGuests?["Minimum "+p.minGuests+" guests"]:[])];
  if(typeof p.mealAddOn==="number"&&p.mealAddOn)terms.push("Breakfast/lunch add-on £"+p.mealAddOn.toFixed(2)+" + VAT");
  content.append(make("small",terms.join(" · ")));if(p.notes)content.append(make("p",packageTerms(p)));appendChargeNotes(doc,content,p);
  const progress=make("p");progress.className="dp-progress";progress.setAttribute("aria-live","polite");content.append(progress);
  const updates=[],mixerBoxes=[],categoryRows=[];let refreshCategories=()=>{};
  entry.recipeService=old.recipeService?{value:old.recipeService}:null;
  if(type==="alcohol"&&model.beverages&&!model.eventBarMode){
   entry.recipeService=select(content,"Cocktails & mocktails · print service",[["","Choose service…"],["whole-day","Dinner service · A4 + two fold labels each"],["reception","Reception only · dedicated A4 + two fold labels each"]],old.recipeService||"");
   entry.recipeService.disabled=!!model.readOnly;
  }
  const customSoft=type==="soft"&&p.id.startsWith("event-soft-");
  const supportsMixers=!["no-drinks","table-only"].includes(p.id);
  const automaticMixers=customSoft&&p.mixersDefault===true||p.id==="standard-soft-mixers"||(type==="alcohol"||p.id==="soft-drinks-mixers")&&!model.readOnly;
  entry.mixersRequired=customSoft?p.mixersDefault===true:automaticMixers||supportsMixers&&(old.mixersRequired??p.mixersDefault??(type==="alcohol"))===true;
  if(type!=="alcohol"&&!customSoft&&p.id!=="soft-drinks-mixers"&&p.id!=="standard-soft-mixers"){
   const mixerToggle=select(content,"Mixers required",[["yes","Yes"],["no","No"]],entry.mixersRequired?"yes":"no");mixerToggle.parentElement.hidden=!supportsMixers;
   mixerToggle.onchange=()=>{entry.mixersRequired=mixerToggle.value==="yes";for(const box of mixerBoxes)box.hidden=!entry.mixersRequired;updateProgress();};
  }
  let fixedFizz;
  const updateProgress=()=>{
   if(fixedFizz){
    const sprite=entry.groups.some(g=>g.id==="fizzy-extra"&&g.selected().includes("Sprite"));
    fixedFizz.node.textContent=fixedFizz.labels.filter(label=>!sprite||label!=="Lemonade").join(", ");
   }
   const required=updates.filter(x=>x.limit!==null&&!x.optional&&(!x.enabled||x.enabled()));const done=required.filter(x=>x.count()===x.limit).length;progress.textContent=required.length?done+" / "+required.length+" required choice categories complete":entry.beverageValues.length?"Add or remove drinks for this session.":"No fixed selection limits stated";refreshCategories();if(focused===entry)previewMenu();};
  for(const group of model.beverages?beverageGroups(p.id,entry.session,model.beverages):[]){
   const {name,products,guides,defaults,mixer}=group;
   const enabled=()=>!mixer||entry.mixersRequired;
   const box=make("details"),summary=make("summary"),counter=make("span"),list=make("div");
   box.className="dp-group";counter.className="dp-count";summary.append(make("span",name),counter);box.append(summary,list);content.append(box);
   categoryRows.push({name,box,counter,enabled});
   if(mixer){mixerBoxes.push(box);box.hidden=!enabled();}
   let rows=structuredClone(old.beverages?.[name]??defaults),edited=Object.hasOwn(old.beverages||{},name);
   entry.beverageValues.push(()=>enabled()&&edited?[name,structuredClone(rows)]:null);
   function redraw(){
    list.replaceChildren();counter.textContent=rows.length+" selected";
    if(name==="Juices")list.append(make("small","Select one juice for the table."));
    if(name==="Bar Juices")list.append(make("small","Optional additional juice served from the bar on request."));
    if(entry.session==="Reception")list.append(make("small","Uses Reception attendance."));
    const changeRows=()=>{edited=true;redraw();refreshCategories();root.dispatchEvent?.(new Event("change",{bubbles:true}));};
    for(const row of rows){
     const line=make("div"),label=products.find(x=>x.ref===row.ref)?.label||"Missing product · replace";
     if(line.style)line.style.cssText="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:5px 0";
     line.append(make("strong",label));
     if(!guides.some(g=>g.ref===row.ref)&&guides.length>1){
      const formula=select(line,"Use formula from",guides.map(g=>[g.key,g.label]),row.guide);
      formula.disabled=!!model.readOnly;formula.onchange=()=>{row.guide=formula.value;changeRows();};
     }
     const remove=make("button","Remove");remove.type="button";remove.disabled=!!model.readOnly;
     remove.setAttribute("aria-label","Remove "+label+" from "+entry.session+" "+name);
     remove.onclick=()=>{rows=rows.filter(x=>x!==row);changeRows();};line.append(remove);list.append(line);
    }
    const available=products.filter(x=>!rows.some(r=>r.ref===x.ref));
    const add=select(list,"Add "+name,[["","Choose product…"],...available.map(x=>[x.ref,x.label])],"");
    add.disabled=!!model.readOnly||!available.length||(["Juices","Bar Juices"].includes(name)&&rows.length>=1);
    add.onchange=()=>{if(!add.value)return;const guide=guides.find(g=>g.ref===add.value)||guides[0];rows.push({ref:add.value,guide:guide.key});changeRows();};
    const reset=make("button","Restore defaults");reset.type="button";reset.disabled=!!model.readOnly||!edited;
    reset.onclick=()=>{rows=structuredClone(defaults);edited=false;redraw();refreshCategories();root.dispatchEvent?.(new Event("change",{bubbles:true}));};
    list.append(reset);
   }
   redraw();
  }
  for(const rawGroup of p.groups){
   const g=effectivePackageGroup(rawGroup);
   const mixer=(g.mixerGroup??g.id==="mixers")&&g.kind==="product";
   const box=make("details");box.className="dp-group";if(mixer){mixerBoxes.push(box);box.hidden=!entry.mixersRequired;}
   const summary=make("summary"),name=make("span",[g.name,serviceLabel(g)].filter(Boolean).join(" · "));name.className="dp-group-name";const counter=make("span");counter.className="dp-count";summary.append(name,counter);box.append(summary);content.append(box);
   categoryRows.push({name:g.name,box,counter,enabled:()=>!mixer||entry.mixersRequired});
   if(!model.readOnly){
    const host=make("div"),add=make("button","+ Non Menu Item Request"),feedback=make("small");
    add.type="button";add.setAttribute("aria-label","Non Menu Item Request · "+g.name);
    const meal=entry.session||"";
    slotsByCategory.set(requestKey(p.id,g.id,meal),{entry,host});
    add.onclick=()=>{
     if(special.length>=30){feedback.textContent="Maximum 30 requests per event.";return;}
     const session=meal||sessions.find(x=>["Reception","Dinner"].includes(x))||sessions[0];
     const item=addRequest({kind:"custom",session,packageId:p.id,groupId:g.id,meal,category:g.name});
     placeRequests();item.custom.focus();
     if(typeof root.dispatchEvent==="function")root.dispatchEvent(new Event("change",{bubbles:true}));
    };
    box.append(add,feedback,host);placeRequests();
   }
   const customKind=g.kind==="recipe"&&(/mocktail/i.test(g.id+" "+g.name)?"Mocktail":/cocktail/i.test(g.id+" "+g.name)?"Cocktail":null);
   const customSlot=customKind&&g.limit!==0&&model.customHosts?make("div"):null;
   if(customSlot){customSlot.className="dp-custom-slot";entry.customSlots[customKind]=customSlot;}
   if(mixer&&automaticMixers){const labels=g.choices.map(c=>c.label);counter.textContent="Regular · included";counter.dataset.complete="yes";const list=make("p",labels.join(", ")||"Regular mixer products need Admin configuration.");list.className="dp-fixed";box.append(list);entry.groups.push({id:g.id,selected:()=>labels,enabled:()=>true});continue;}
   if(g.fixed&&!mixer){counter.textContent="Included";counter.dataset.complete="yes";const included=make("p",g.choices.map(c=>c.label).join(", ")||"Included — confirm details with Co-Ordinator");included.className="dp-fixed";if(g.id==="fizzy")fixedFizz={node:included,labels:g.choices.map(c=>c.label)};box.append(included);if(customSlot)box.append(customSlot);continue;}
   const choices=make("div");choices.className="dp-dropdown-grid";box.append(choices);if(customSlot)box.append(customSlot);
   const labels=[...new Set(g.choices.map(x=>x.label))],previous=labels.filter(label=>Object.hasOwn(old.selected||{},g.id)?old.selected[g.id].includes(label):mixer&&g.fixed?true:old.selected!==undefined?false:g.choices.some(x=>x.label===label&&choiceDefaultForSession(x,entry.session)));
   const limit=g.fixed&&mixer||g.limit===null?labels.length:Math.min(g.limit,labels.length),slots=[];
   if(g.formula?.method==="existing-po"&&g.id==="juice")box.append(make("small","Extra juice · one case per 200 guests per session, shared across flavours. Table juice is separate."));
   if(g.formula?.method==="existing-po"&&g.id==="cocktails")box.append(make("small","One cocktail per guest per selected session, shared across cocktail recipes. Client-supplied alcohol stays off the PO."));
   if(g.formula?.method==="existing-po"&&g.id==="mocktails")box.append(make("small","One mocktail per guest per selected session, shared across recipes."));
   const fizz=g.id==="fizzy"||g.id==="fizzy-extra";
   if(fizz&&labels.includes("Sprite")){
    box.append(make("small","Sprite replaces Lemonade in this package. Fanta uses one bottle per 40 guests per session."));
    if(previous.includes("Sprite")&&previous.includes("Lemonade"))previous.splice(previous.indexOf("Lemonade"),1);
   }
   if(previous.length>limit)box.append(make("p","Previous selection exceeds the current limit. Review the choices before saving; the approved record is unchanged."));
   if(model.categoryNavigation){
    choices.className="dp-checklist";const chosen=new Set(previous.slice(0,limit)),search=make("input"),list=make("div");search.type="search";search.placeholder="Search "+g.name.toLowerCase();search.setAttribute("aria-label","Search "+g.name);list.className="dp-choice-grid";choices.append(search,list);
    const controls=labels.map(label=>{const line=make("label"),input=make("input");input.type="checkbox";input.checked=chosen.has(label);line.append(input,doc.createTextNode(label));const period=g.choices.find(c=>c.label===label)?.servicePeriod;if(period)line.append(make("small",serviceLabel({servicePeriod:period})));list.append(line);return {label,line,input};});
    const enabled=()=>!mixer||entry.mixersRequired,count=()=>chosen.size,selected=()=>labels.filter(label=>chosen.has(label));
    const redraw=()=>{counter.textContent=g.limit===null?count()+" selected":count()+" / "+g.limit+" selected"+(g.optional?" (optional)":"");counter.dataset.complete=g.optional||g.limit!==null&&count()===g.limit?"yes":"no";for(const c of controls){c.input.checked=chosen.has(c.label);c.input.disabled=model.readOnly===true||!c.input.checked&&(chosen.size>=limit&&!(fizz&&c.label==="Sprite"&&chosen.has("Lemonade"))||fizz&&c.label==="Lemonade"&&chosen.has("Sprite"));c.line.hidden=!c.label.toLowerCase().includes(search.value.trim().toLowerCase());}updateProgress();};
    search.oninput=redraw;for(const c of controls)c.input.onchange=()=>{if(fizz&&c.input.checked&&c.label==="Sprite")chosen.delete("Lemonade");if(c.input.checked&&chosen.size<limit)chosen.add(c.label);else if(!c.input.checked)chosen.delete(c.label);redraw();};
    if(!labels.length)list.append(make("p","No approved options configured; ask your Co-Ordinator."));
    updates.push({limit:g.fixed&&mixer?null:g.limit,optional:g.optional,count,enabled});entry.groups.push({id:g.id,selected,enabled});redraw();continue;
   }
   const selected=()=>slots.map(x=>x.value).filter(Boolean);
   const count=()=>selected().length;
   const update=()=>{const n=count();counter.textContent=g.limit===null?n+" selected":n+" / "+g.limit+" selected"+(g.optional?" (optional)":"");counter.dataset.complete=g.optional||g.limit!==null&&n===g.limit?"yes":"no";for(const s of slots){const used=new Set(slots.filter(x=>x!==s).map(x=>x.value).filter(Boolean));for(const o of s.children)o.disabled=!!o.value&&(used.has(o.value)||fizz&&o.value==="Lemonade"&&used.has("Sprite"));}updateProgress();};
   // Each selected item has a visible removal control. Unlimited groups keep
   // exactly one empty add slot (when options remain); limited groups retain
   // their required slots so approval can enforce the existing choice count.
   const slotRows=new Map();
   function reconcileSlots(){
    if(g.limit===null||g.fixed&&mixer){
     const blanks=slots.filter(s=>!s.value);
     for(const s of blanks.slice(0,-1)){slotRows.get(s).row.remove();slotRows.delete(s);slots.splice(slots.indexOf(s),1);}
     if(!slots.some(s=>!s.value)&&slots.length<limit)addSlot();
     const blank=slots.find(s=>!s.value);
     if(blank){slots.splice(slots.indexOf(blank),1);slots.push(blank);choices.append(slotRows.get(blank).row);}
    }
    for(const [i,s] of slots.entries()){
     const {remove}=slotRows.get(s);
     s.setAttribute("aria-label",g.name+" choice "+(i+1));
     remove.hidden=!s.value;
     remove.setAttribute("aria-label","Remove "+s.value+" from "+g.name);
     remove.title="Remove "+s.value;
    }
    update();
   }
   function addSlot(value=""){
    if(slots.length>=limit)return;
    const s=make("select"),row=make("div"),remove=make("button","×");
    row.className="dp-choice-slot";remove.type="button";remove.className="dp-choice-remove";
    option(s,"","Choose "+g.name.toLowerCase());for(const label of labels)option(s,label,label);s.value=value;
    s.onchange=()=>{
     if(fizz&&s.value==="Sprite")for(const other of slots)if(other.value==="Lemonade")other.value="";
     reconcileSlots();
    };
    remove.onclick=()=>{s.value="";reconcileSlots();const next=slots.includes(s)?s:slots.find(x=>!x.value)||slots[0];next?.focus();};
    slots.push(s);slotRows.set(s,{row,remove});row.append(s,remove);choices.append(row);
   }
   const enabled=()=>!mixer||entry.mixersRequired;
   updates.push({limit:g.fixed&&mixer?null:g.limit,optional:g.optional,count,enabled});
   if(!labels.length)choices.append(make("p","No approved options configured; ask your Co-Ordinator."));
   else for(let i=0;i<(g.limit===null||g.fixed&&mixer?Math.min(limit,previous.length+1):limit);i++)addSlot(previous[i]||"");
   box.open=!g.optional&&g.limit!==null&&count()<g.limit&&updates.length===1;
   entry.groups.push({id:g.id,selected,enabled});reconcileSlots();
  }
  if(model.compactCategories&&categoryRows.length){
   const body=make("div");body.className="dp-compact-category-grid";content.append(body);
   refreshCategories=()=>{for(const r of categoryRows){r.box.open=true;r.box.hidden=!r.enabled();if(r.box.parentElement!==body)body.append(r.box);}};
   refreshCategories();
  }else if(model.categoryNavigation&&categoryRows.length){
   const shell=make("div"),nav=make("nav"),body=make("div");shell.className="dp-category-layout";nav.className="dp-category-nav";nav.setAttribute("aria-label","Drink item categories");body.className="dp-category-body";shell.append(nav,body);content.append(shell);
   let activeGroup=categoryRows.find(r=>r.enabled()&&r.counter.dataset.complete!=="yes")||categoryRows.find(r=>r.enabled());
   for(const r of categoryRows){r.button=make("button");r.button.type="button";r.button.dataset.menuViewOnly="yes";r.button.onclick=()=>{activeGroup=r;refreshCategories();};nav.append(r.button);body.append(r.box);}
   refreshCategories=()=>{if(!activeGroup?.enabled())activeGroup=categoryRows.find(r=>r.enabled());for(const r of categoryRows){r.button.hidden=!r.enabled();r.button.textContent=r.name+" · "+r.counter.textContent;r.button.setAttribute("aria-pressed",String(r===activeGroup));r.box.open=true;r.box.hidden=!r.enabled()||r!==activeGroup;}};
   const next=make("button","Next category →");next.className="dp-next";next.type="button";next.dataset.menuViewOnly="yes";
   next.onclick=()=>{
    const visible=categoryRows.filter(r=>r.enabled()),i=visible.indexOf(activeGroup);
    const other=[...visible.slice(i+1),...visible.slice(0,i)];
    const dest=other.find(r=>r.counter.dataset.complete!=="yes")||visible[i+1];
    if(dest){dest.button.click();dest.button.focus();dest.button.scrollIntoView({block:"nearest"});}
    else{next.textContent="Choices complete";}
   };
   content.append(next);
   refreshCategories();
  }
  updateProgress();
  if(type==="alcohol"){const cb=make("input");cb.type="checkbox";cb.checked=old.tableWine===true;const label=make("label");label.className="dp-table-wine";label.append(cb,doc.createTextNode("Wine served on tables"+(typeof p.tableWineAddOn==="number"?" · £"+p.tableWineAddOn.toFixed(2)+" + VAT / guest":"")));content.append(label);entry.tableWine=cb;}
  if(p.included?.length){const included=make("details");included.className="dp-group";included.append(make("summary","Included extras"),make("p",p.included.join(", ")));content.append(included);}
 }
 // Remember unsaved choices per tier for this view only. Changing cards never
 // writes to the server, and restoring a tier restores the user's local choices.
 function focusEntry(entry){focused=entry;for(const p of picks){const panel=p.type==="alcohol"?p.content:p.detail;if(panel)panel.dataset.menuFocused=p===entry?"yes":"no";}if(entry?.detail)entry.detail.open=true;placeCustom(entry);previewMenu();}
 function change(entry,value){
  if(entry.select.value===value){focusEntry(entry);return;}
  if(typeof root.dispatchEvent==="function")root.dispatchEvent(new Event("change",{bubbles:true}));
  if(entry.select.value)entry.cache.set(entry.select.value,entryValue(entry));
  entry.select.value=value;render(entry,entry.cache.get(value)||{});focusEntry(entry);refreshCoverage();
 }
 const initialAlcohol=available("alcohol").some(p=>p.id===initial.alcohol?.packageId)?initial.alcohol:null;
 const alcohol={type:"alcohol",session:"",select:{value:initialAlcohol?.packageId||""},groups:[],tableWine:null,content:alcoholChoices,cache:new Map()};picks.push(alcohol);
 const tierButtons=[];
 const tierOptions=[{id:"",name:"No alcohol package"},...available("alcohol")];
 const alcoholDropdowns=[];
 if(model.compactAlcohol){alcoholArea.hidden=true;mealArea.querySelector("h4").textContent="Meal / Session packages";sidebar.classList.add("dp-inline-meal-packages");}
 for(const p of tierOptions){
  const b=make("button");b.type="button";b.className="dp-tier";b.append(make("strong",p.name));
  if(p.id){const highlights=p.groups.filter(g=>!g.fixed&&g.limit!==null).slice(0,4).map(g=>g.limit+" "+g.name).join(" · ");if(highlights)b.append(make("small",highlights));}
  const selected=make("span");selected.className="dp-tier-status";b.append(selected);tierGrid.append(b);tierButtons.push({id:p.id,b,selected});
  b.onclick=()=>{change(alcohol,p.id);
   if(model.clientCards&&doc.defaultView.matchMedia("(max-width:740px)").matches){
    sidebar.lastElementChild.open=!alcohol.select.value;
    menuWrap.open=false;
    (alcohol.select.value?main:sidebar).scrollIntoView({block:"nearest"});
   }
  };
 }
 for(const session of sessions){
  const prior=(initial.soft||[]).find(x=>x.session===session);
  const row=make("div");row.className="dp-meal-row";row.append(make("strong",session));
  const s=select(row,session+" soft package",[["","Not selected"],...available("soft").map(p=>[p.id,packageDisplayName(p)])],prior?.packageId);
  if(!available("soft").some(p=>p.id===s.value))s.value="";
  if(model.compactAlcohol){if(["Reception","Dinner"].includes(session)){const a=select(row,session+" alcohol package",tierOptions.map(p=>[p.id,p.name]),alcohol.select.value);alcoholDropdowns.push(a);a.onchange=()=>change(alcohol,a.value);}else row.append(make("small","Alcohol: not applicable"));}
  const coverage=make("span");coverage.className="dp-coverage";row.append(coverage);
  const detail=make("details");detail.className="dp-meal-details";const summary=make("summary","Choose drinks for "+session),content=make("div");detail.append(summary,content);main.append(detail);mealArea.append(row);
  const entry={type:"soft",session,select:s,groups:[],tableWine:null,content,cache:new Map(),coverage,detail,lastValue:s.value};picks.push(entry);const view=make("button","View menu");view.type="button";view.dataset.menuViewOnly="yes";view.onclick=()=>{if(isCovered(entry))focusEntry(alcohol);else if(entry.select.value||model.customHosts)focusEntry(entry);if(model.clientCards&&!menuWrap.hidden){menuWrap.open=true;menuWrap.scrollIntoView({block:"nearest"});}};row.append(view);entry.view=view;
  s.onchange=()=>{const value=s.value;s.value=entry.lastValue;change(entry,value);entry.lastValue=s.value;detail.open=!!s.value&&!isCovered(entry);};render(entry,prior);
 }
 function isCovered(entry){return !!alcohol.select.value&&["Reception","Dinner"].includes(entry.session);}
 function refreshCoverage(){
  for(const a of alcoholDropdowns)a.value=alcohol.select.value;
  for(const {id,b,selected} of tierButtons){const on=id===alcohol.select.value;b.setAttribute("aria-pressed",String(on));selected.textContent=on?"Selected":"Select";}
  for(const entry of picks.filter(x=>x.type==="soft")){
   const covered=isCovered(entry);entry.coverage.textContent=covered?"Included in alcohol package at approval"+(entry.select.value?" · soft draft retained":""):entry.select.value?"Separate soft package":"No soft package selected";
   entry.detail.hidden=!entry.select.value||covered;entry.view.disabled=!entry.select.value&&!covered&&!model.customHosts;
  }
  if(!focused||!focused.select.value||focused.type==="soft"&&isCovered(focused))focusEntry(picks.find(x=>x.select.value&&(x.type==="alcohol"||!isCovered(x)))||alcohol);
 }
 render(alcohol,initialAlcohol||{});refreshCoverage();
 if(alcohol.select.value&&!sessions.some(s=>["Reception","Dinner"].includes(s)))root.append(make("p","Alcohol package requires a Reception or Dinner session for approval."));
 const requestsHost=make("section");requestsHost.className="dp-section";root.append(requestsHost);
 requestsHost.append(make("small","Non Menu Item Requests need Co-Ordinator review and do not add PO quantities."),displaced);
 const addRequest=(prior={})=>{
  const row=make("div");row.className="drinks-package-request";displaced.append(row);
  const {packageId,groupId,meal,category}=prior;
  row.append(make("strong",category||"Non Menu Item Request"));
  const session=select(row,"Session",sessions.map(s=>[s,s]),prior.session||sessions[0]);
  session.disabled=!!meal;
  const kind=select(row,"Request type",[["catalogue","Existing product / recipe"],["custom","Custom item"]],prior.kind||"catalogue");
  const list=select(row,"Item",[["","Choose item"],...requests.map(x=>[x.id,x.label+(x.category?" · "+x.category:"")])],prior.itemId);
  const custom=make("input");custom.maxLength=120;custom.value=prior.kind==="custom"?prior.label||"":"";field(row,"Custom item",custom);
  const note=make("input");note.maxLength=400;note.value=prior.note||"";field(row,"Notes",note);
  const item={row,session,kind,list,custom,note,packageId,groupId,meal,category};special.push(item);
  const toggle=()=>{list.parentElement.hidden=kind.value!=="catalogue";custom.parentElement.hidden=kind.value!=="custom";};kind.onchange=toggle;toggle();
  const remove=make("button","Remove");remove.type="button";
  remove.onclick=()=>{
   special.splice(special.indexOf(item),1);row.remove();placeRequests();
   if(typeof root.dispatchEvent==="function")root.dispatchEvent(new Event("change",{bubbles:true}));
  };row.append(remove);return item;
 };
 previewMenu();
 for(const x of initial.special||[])addRequest(x);
 placeRequests();
 return (onlySession,{choicesOnly=false}={})=>{const result={alcohol:null,soft:[],special:[]};
  for(const p of picks){if(onlySession!==undefined&&(p.type!=="soft"||p.session!==onlySession))continue;if(!p.select.value)continue;const value=entryValue(p);if(p.type==="alcohol")result.alcohol={...value,tableWine:p.tableWine?.checked===true};else result.soft.push({session:p.session,...value});}
  if(choicesOnly)return result;
  for(const s of special){if(onlySession!==undefined&&s.session.value!==onlySession)continue;if(s.kind.value==="catalogue"&&!s.list.value||s.kind.value==="custom"&&!s.custom.value.trim())throw Error("Complete or remove each special request.");result.special.push({session:s.session.value,kind:s.kind.value,...(s.groupId?{packageId:s.packageId,groupId:s.groupId,meal:s.meal,category:s.category}:{}),...(s.kind.value==="catalogue"?{itemId:s.list.value}:{label:s.custom.value.trim()}),note:s.note.value.trim()});}
  return result;
 };
}

 // Pricing is deliberately outside the client picker and never creates a Finance extra.
export function mountPlannerPackagePrices({host,packages,initial=[]}){
 const doc=host.ownerDocument,make=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const box=make("details");box.className="dp-section dp-price-overrides";box.append(make("summary","Optional agreed price overrides · Co-Ordinator only"),make("p","Keep the catalogue rate unless a different selling price was agreed. Enter the event-specific price per guest excluding VAT, and the reason. It applies to all selected sessions using that package."));
 const list=make("div");box.append(list);host.append(box);
 const rows=[];
 function add(prior={}){
  const row=make("div");row.className="drinks-package-request dp-price-override-row";list.append(row);
  const field=(label,input)=>{const l=make("label",label);l.append(input);row.append(l);return input;};
  const select=make("select");for(const p of [{id:"",name:"Select package"},...packages.filter(p=>p.enabled!==false)]){const o=make("option",packageDisplayName(p));o.value=p.id;select.append(o);}
  select.value=prior.packageId||"";field("Package / catalogue rate",select);
  const price=make("input");price.type="number";price.min="0";price.max="10000";price.step="0.01";price.value=prior.price??"";price.placeholder="0.00";price.setAttribute("aria-label","Agreed price per guest excluding VAT");field("Agreed £ / guest (excl. VAT)",price);
  const reason=make("input");reason.maxLength=250;reason.value=prior.reason||"";reason.placeholder="Why this rate was agreed";field("Reason for override",reason);
  const entry={select,price,reason,row};rows.push(entry);
  const remove=make("button","Remove override");remove.type="button";remove.onclick=()=>{rows.splice(rows.indexOf(entry),1);row.remove();box.dispatchEvent(new Event("change",{bubbles:true}));};row.append(remove);
 }
 for(const p of initial)add(p);
 if(initial.length)box.open=true;
 const button=make("button","+ Add agreed price override");button.type="button";button.onclick=()=>{if(rows.length<30){add();box.dispatchEvent(new Event("change",{bubbles:true}));rows.at(-1).select.focus();}};box.append(button);
 return selection=>{
  const ids=new Set([selection.alcohol?.packageId,...selection.soft.map(s=>s.packageId)].filter(Boolean));
  const result=rows.map(r=>{
   const packageId=r.select.value,price=Number(r.price.value),reason=r.reason.value.trim();
   if(!packageId||!ids.has(packageId))throw correctionError("Choose a package selected for this event, or remove this override.",r.select);
   if(r.price.value===""||!Number.isFinite(price)||price<0||price>10000)throw correctionError("Enter the agreed selling price per guest excluding VAT.",r.price);
   if(!reason)throw correctionError("Enter the reason the selling price was agreed, or remove this override.",r.reason);
   return {packageId,price,reason};
  });
  const seen=new Set();for(const r of rows){if(seen.has(r.select.value))throw correctionError("Only one agreed price is allowed for each package. Remove the duplicate.",r.select);seen.add(r.select.value);}
  return result;
 };
}


 // Optional commercial link: the approved Finance record is the sole sale.
 function mountDrinksExtraLink({host,event,packages}){
  const sales=event.eligibleSales||[],doc=host.ownerDocument,make=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  if(!sales.length)return ()=>null;
  const box=make("details"),summary=make("summary","Link accepted post-contract drinks sale");box.className="dp-section";box.append(summary);host.append(box);
  const select=(label,items)=>{const l=make("label",label+" "),s=make("select");for(const [id,text] of items){const o=make("option",text);o.value=id;s.append(o);}l.append(s);box.append(l);return s;};
  const sale=select("Accepted extra",[["","No linked sale"],...sales.map(x=>[x.id,x.description+" · £"+(x.quantity*x.units*x.unit_sale_pence/100).toFixed(2)+" ex VAT"])]);
  const pkg=select("Package",[["","Select package"],...packages.filter(p=>p.enabled!==false).map(p=>[p.id,p.name])]);
  const meals=make("div");box.append(meals);
  function draw(){meals.replaceChildren();const p=packages.find(p=>p.id===pkg.value);if(!p)return;
   for(const name of event.event.sessions){if(p.type==="alcohol"&&!["Reception","Dinner"].includes(name))continue;const label=make("label"),check=make("input");check.type="checkbox";check.value=name;check.checked=p.type==="alcohol";check.disabled=p.type==="alcohol";label.append(check,doc.createTextNode(" "+name));meals.append(label);}
  }pkg.onchange=draw;
  box.append(make("small","Use the accepted manually agreed extra amount. No new Finance charge is created."));
  return ()=>{if(!sale.value)return null;const extra=sales.find(x=>x.id===sale.value),sessions=[...meals.querySelectorAll("input:checked")].map(x=>x.value);if(!pkg.value||!sessions.length)throw Error("Select the sold package and applicable meal sessions.");return {extraId:extra.id,extraRevision:extra.revision,packageId:pkg.value,sessions};};
 }

export function mountDrinksPackages({call,$,getProfile,say}){
 const host=$("drinks-package-panel"),doc=host.ownerDocument;
 const make=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const button=(parent,label,fn)=>{const b=make("button",label);b.type="button";b.onclick=fn;parent.append(b);return b;};
 const field=(parent,label,control)=>{const l=make("label",label+" ");l.append(control);parent.append(l);return control;};
 const input=(parent,label,value,change,type="text")=>{const n=make("input");n.type=type;if(type==="checkbox")n.checked=!!value;else n.value=value??"";n.onchange=()=>change(type==="checkbox"?n.checked:type==="number"?Number(n.value):n.value);field(parent,label,n);return n;};
 const select=(parent,label,items,value,change)=>{const n=make("select");for(const [v,t] of items){const o=make("option",t);o.value=v;n.append(o);}n.value=value??"";n.onchange=()=>change(n.value);field(parent,label,n);return n;};
 let serial=0;
 async function open(requestedEventId="",receiptId="",browseType=""){
  const token=++serial,profile=getProfile();host.hidden=false;host.replaceChildren(make("p","Loading drinks packages…"));
  try{
   const data=await call("/api/drinks-packages");if(token!==serial||profile!==getProfile()||host.hidden)return;
   host.replaceChildren();
   const actions=make("div"),body=make("div");host.append(actions,body);actions.classList.add("package-nav");
   let requestedCustomType="",planButton=null;
   function browse(){
    body.replaceChildren();const layout=make("div"),main=make("article"),list=make("aside");layout.className="raga-package-menu-layout";main.className="raga-package-menu-main";list.className="raga-package-menu-list";layout.append(list,main);body.append(layout);
    const available=data.packages.filter(p=>!legacySoftPackage(p.id)&&p.enabled!==false&&(!browseType||p.type===browseType)),buttons=[];
    function show(p){
     main.replaceChildren();for(const x of buttons)x.button.setAttribute("aria-pressed",String(x.id===p.id));
     const brand=make("small","RAGASAAN");brand.className="raga-package-menu-brand";main.append(brand,make("h3",p.name));
     const terms=[typeof p.price==="number"?"£"+p.price.toFixed(2)+" + VAT / guest":"",p.duration?p.duration/60+" hours":"",p.minGuests?"Minimum "+p.minGuests+" guests":""].filter(Boolean);
     if(terms.length){const line=make("p",terms.join(" · "));line.style.textAlign="center";main.append(line);}
     for(const {meals,items} of softCardSections(p,data.options)){
      const section=make("section");section.className="raga-menu-category";
      section.append(make("h4",meals.join(" · ")));
      for(const item of items){
       const line=make("p");line.append(make("strong",item.name+" · "),make("span",item.value));section.append(line);
      }
      if(!items.length)section.append(make("p","No items listed. Confirm package details with the Co-Ordinator."));
      main.append(section);
     }
     for(const g of p.groups){
      const section=make("section");section.className="raga-menu-category";
      section.append(make("h4",g.name+(g.fixed?" · Included":g.limit===null?"":g.optional?" · Choose up to "+g.limit+" (optional)":" · Choose "+g.limit)));
      if(serviceLabel(g))section.append(make("strong",serviceLabel(g)));
      const recipe=/cocktail|mocktail/i.test(g.name);
      const labels=g.choices.filter(c=>!recipe||c.servicePeriod).map(c=>c.label+(c.servicePeriod?" ("+serviceLabel(c)+")":""));
      if(labels.length||!recipe)section.append(make("p",labels.join(" · ")||"Recipe Book selection"));
      main.append(section);
     }
     if(p.included?.length){const section=make("section");section.className="raga-menu-category";section.append(make("h4","Included extras"),make("p",p.included.join(" · ")));main.append(section);}
     if(p.notes){const note=make("p",packageTerms(p));note.style.textAlign="center";main.append(note);}appendChargeNotes(doc,main,p);
     button(main,"Print / Save PDF",()=>{const popup=window.open("","_blank");if(!popup){say("Allow pop-ups to print the package.");return;}popup.opener=null;const d=popup.document;d.open();d.write('<!doctype html><html><head><meta charset="utf-8"><title>Drinks package</title><style>@page{size:A4;margin:15mm}body{font:12pt Arial;color:#222}h3,small{display:block;text-align:center}section{break-inside:avoid}h4{margin-bottom:4px}article{padding:12mm;background:#fffaf0;color:#30291f;text-align:center;border:4px double #cca760;print-color-adjust:exact;-webkit-print-color-adjust:exact}h3{font:28pt Georgia}h4{font:italic 16pt Georgia;color:#724c13}@media print{button{display:none}}</style></head><body></body></html>');d.close();const copy=d.importNode(main,true);copy.querySelectorAll("button").forEach(n=>n.remove());d.body.append(copy);const print=d.createElement("button");print.textContent="Print / Save PDF";print.onclick=()=>popup.print();d.body.append(print);});
    }
    for(const type of ["alcohol","soft"]){
     if(browseType&&browseType!==type)continue;
     const group=available.filter(p=>p.type===type);
     list.append(make("h4",type==="alcohol"?"Alcohol packages":"Soft drinks packages"));
     for(const p of group){const b=button(list,p.name,()=>{requestedCustomType="";show(p);});buttons.push({id:p.id,button:b});}
     const name=type==="alcohol"?"Custom Alcohol":"Custom Soft Drinks",key="custom-template-"+type;
     const b=button(list,name,()=>{
      requestedCustomType=type;main.replaceChildren(make("h3",name),make("p","Configured for each event: permitted drink choices, selection limits, mapped mixers, cost and selling price. Final selection and price require the Co-Ordinator's review and client acceptance."));
      for(const x of buttons)x.button.setAttribute("aria-pressed",String(x.id===key));
      if(data.canSelect&&planButton)button(main,"Configure for an event",()=>planButton.click());
     });buttons.push({id:key,button:b});
    }
    if(available.length)show(available[0]);else main.append(make("p","No enabled packages."));
   }
   if(requestedEventId)button(actions,"Package list",browse);
   else if(data.canEdit&&browseType){
    actions.classList.add("ops-work-actions");
    const active=()=>token===serial&&profile===getProfile()&&!host.hidden;
    const openMaster=async(review=false)=>{
     if(!active())return;
     actions.hidden=true;
     await mountPackageMaster({host:body,call,active,type:browseType,review,back:()=>open("","",browseType)});
    };
    button(actions,"Manage packages",()=>openMaster());
    button(actions,"Review single variants",()=>openMaster(true));
   }else actions.hidden=true;
   if(data.canSelect&&(requestedEventId||data.customAlcoholBases?.length||data.customSoftBases?.length)){actions.hidden=false;planButton=button(actions,"Plan event packages",async()=>{
    body.replaceChildren(make("p","Loading assigned events…"));try{
     const x=await call("/api/ops/events");if(token!==serial||profile!==getProfile()||host.hidden)return;body.replaceChildren();
     const eventControl=select(body,"Event",[["","Select event"],...(x.events||[]).map(e=>[e.id,[e.no,e.date,e.venue,e.title].filter(Boolean).join(" · ")])],requestedEventId,loadEvent);
     eventControl.parentElement.classList.add("package-event");
     mountEventSelector(eventControl,x.events||[]);
     const fullName=make("small"),area=make("div");
     fullName.className="package-reference";fullName.setAttribute("aria-live","polite");
     body.append(fullName,area);let generation=0,observer,fitTitle=()=>{};
     async function loadEvent(id){
      const title=id?eventControl.selectedOptions[0]?.textContent||"":"";
      eventControl.title=title;fullName.textContent=title;fullName.hidden=!title;
      if(title){const measure=make("span",title);measure.style.cssText="position:absolute;visibility:hidden;white-space:nowrap";measure.style.font=getComputedStyle(eventControl).font;body.append(measure);const width=measure.offsetWidth+44;measure.remove();const fit=()=>{fullName.hidden=eventControl.clientWidth>=width};fit();if(!observer)observer=new ResizeObserver(()=>fitTitle());fitTitle=fit;observer.observe(eventControl)}else fitTitle=()=>{};
      const turn=++generation;area.replaceChildren();if(!id)return;try{
      const event=await call("/api/drinks-packages/event/"+encodeURIComponent(id));if(turn!==generation||token!==serial||profile!==getProfile()||host.hidden)return;
      const saved=event.draft||{};
      if(saved.eventCustomAlcohol||saved.eventCustomSoft||event.canConfigureCustomAlcohol){
       const active=()=>turn===generation&&token===serial&&profile===getProfile()&&!host.hidden&&area.isConnected;
       await mountEventPackagePicker({host:area,eventId:id,call,active,receiptId:id===requestedEventId?receiptId:"",requestedCustomType,say});return;
      }
      const controls=make("div"),picker=make("div");area.append(controls,picker);controls.className="package-sharing";
      let share=saved.shareWithClient===true,prices=saved.showPrices===true;
      input(controls,"Enable client package selection",share,v=>share=v,"checkbox");input(controls,"Show client prices",prices,v=>prices=v,"checkbox");
      const collect=renderPackagePicker(picker,{beverages:data.options?.beverages,packages:data.packages,sessions:event.event.sessions,requests:data.requests},saved.selection||event.approved?.selection||event.legacySelection||{});
      const collectPrices=mountPlannerPackagePrices({host:area,packages:data.packages,initial:saved.priceOverrides||event.approved?.priceOverrides||[]});
      const collectExtraLink=mountDrinksExtraLink({host:area,event,packages:data.packages});
      if(event.packageRows?.some(x=>!x.approved&&x.label.includes("Alcohol tier review required")))controls.append(make("p","Existing alcohol booking has no verified tier. Select its actual booked tier or explicitly confirm no alcohol before approval."));
      const status=make("p",event.approved?.draftRevision===event.revision?"Approved":saved.classificationPending?"Private draft · open Event Sheet → Drinks to classify pricing and approve.":saved.status||"Not saved");area.append(status);
      if(receiptId&&id===requestedEventId)button(area,"Load client request into Co-Ordinator draft",async()=>{if(!window.confirm("Replace the current unapproved package draft with the client request?"))return;try{await call("/api/drinks-packages/event/"+encodeURIComponent(id),"POST",{receiptId,expectedRevision:event.revision,masterRevision:data.revision,shareWithClient:share,showPrices:prices});await loadEvent(id);}catch(e){errorPopup(e,status);}});
      const sessionBar=make("div");sessionBar.className="ops-work-actions";area.append(sessionBar);
      let pending=false,edited=false;
      const changed=()=>{edited=true;status.textContent="Unsaved package changes";};
      area.addEventListener("input",changed);area.addEventListener("change",changed);
      button(sessionBar,"Save draft",async()=>{
       if(pending)return;
       try{
        const selection=collect(),priceOverrides=collectPrices(selection);
        pending=true;area.inert=true;
        const r=await call("/api/drinks-packages/event/"+encodeURIComponent(id),"POST",{selection,priceOverrides,expectedRevision:event.revision,masterRevision:data.revision,shareWithClient:share,showPrices:prices});
        event.revision=r.revision;edited=false;status.textContent="All sessions saved · awaiting approval";
       }catch(e){if(!focusCorrectionField(e.correctionField,e.message,status))errorPopup(e,status);}
       finally{pending=false;area.inert=false;}
      });
      button(sessionBar,"Approved List",async()=>{
       if(pending)return;
       if(edited||!event.revision){status.textContent="Save the draft before approving the list.";return;}
       if(!window.confirm("Approve the saved package selections for Event Sheet and PO review? Save any changes first. Non Menu Item Requests must be reviewed separately; they do not automatically create extra quantities."))return;let confirmNoAlcohol=false;if(!event.approved&&event.packageRows?.some(x=>x.label.includes("Alcohol tier review required"))){confirmNoAlcohol=window.confirm("If the saved draft has no alcohol tier, confirm that the existing alcohol booking should be removed. Cancel preserves it unless a named tier was saved.");}pending=true;area.inert=true;try{const r=await call("/api/drinks-packages/event/"+encodeURIComponent(id),"POST",{action:"approve",expectedRevision:event.revision,masterRevision:data.revision,reviewedSpecial:true,confirmNoAlcohol,extraLink:collectExtraLink()});notifyPackageApproval();status.textContent="Approved. Linked PO requires review. "+(r.warnings||[]).join(" ");}catch(e){status.textContent=e.message+" — check saved selection limits and Admin product/recipe mappings.";if(e.details?.length){const list=make("ul");for(const detail of e.details)list.append(make("li",detail));status.append(list);}}finally{pending=false;area.inert=false;}});

     }catch(e){if(turn===generation)area.replaceChildren(make("p",e.message));}}
     if(eventControl.value)await loadEvent(eventControl.value);
    }catch(e){body.replaceChildren(make("p",e.message));}
   });}
   // Package master settings are accessed from central Admin only.
   browse();if(requestedEventId&&data.canSelect)planButton?.click();
  }catch(e){if(token===serial&&profile===getProfile())host.replaceChildren(make("p",e.message));}
 }
 return {open,close(){serial++;host.hidden=true;host.replaceChildren();}};
}


// The Event Sheet uses the same authoritative event package draft and
// approval endpoints as the dedicated package planner, not legacy meal modes.
export async function mountEventPackagePicker({host,eventId,call,active,locked=false,onApproved=async()=>{},say=()=>{},procurementReview=null,receiptId="",requestedCustomType="",requestedCustomSession=""}){
 const doc=host.ownerDocument,make=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const endpoint="/api/drinks-packages/event/"+encodeURIComponent(eventId);
 host.replaceChildren(make("p","Loading event drinks packages…"));
 try{
  const master=await call("/api/drinks-packages");if(!active())return;
  if(!master.canSelect){host.replaceChildren(make("p","Package selection is available to authorised Co-Ordinators."));return;}
  const event=await call(endpoint);if(!active())return;
  const draft=event.draft||{},offer=draft.eventCustomAlcohol,softOffer=draft.eventCustomSoft;
  const globalPackages=master.packages.slice();
  master.packages=[...globalPackages,...[offer,softOffer].filter(x=>x?.definition).map(x=>x.definition)];
  let baseInitial=draft.selection||event.approved?.selection||event.legacySelection||{};
  if(receiptId&&(offer||softOffer)){
   if(locked)throw Error("Reopen the Event Sheet before reviewing client choices.");
   const receipt=await call(endpoint,"POST",{action:"preview-custom-receipt",receiptId,expectedRevision:event.revision,masterRevision:master.revision});
   if(!active())return;baseInitial=receipt.selection;
  }
  const proposal=procurementReview&&!event.approved&&!locked?proposeProcurementChoices(baseInitial,master.packages,event.event.sessions,procurementReview):null,initial=proposal?.selection||baseInitial;
  const picker=make("div"),actions=make("div"),status=make("p");actions.className="ops-work-actions dp-event-package-actions";status.setAttribute("role","status");
  host.replaceChildren(picker,actions,status);
  if(procurementReview){const review=make("details");review.open=true;review.className="dp-group";review.append(make("summary","PO selection review"),make("p",event.approved?"Approved package is unchanged. Review these service differences in an amendment.":"Review suggested draft choices before saving. No commercial or approved values have changed."));
   for(const l of procurementReview.lines||[])review.append(make("p",l));
   for(const l of proposal?.added||[])review.append(make("p","Suggested: "+l));
   for(const l of proposal?.unresolved||[])review.append(make("p","Manual review: "+l));
   host.prepend(review);
  }
  if(event.approved&&event.canConfigureAlcoholService){
   const amendment=make("details"),submit=make("button","Record amendment request"),kind=make("select"),change=make("input"),reason=make("input"),history=make("div");
   amendment.append(make("summary","Approved service amendment requests"));
   for(const label of ["Service","Mixer format","Cancellation","Rebooking"])kind.append(make("option",label));
   kind.setAttribute("aria-label","Amendment type");change.placeholder="Requested change";change.maxLength=2000;reason.placeholder="Reason for change";reason.maxLength=500;submit.type="button";if(procurementReview?.lines?.length&&!locked){amendment.open=true;kind.value="Service";change.value=procurementReview.lines.join("; ").slice(0,2000);}
   const renderRequests=rows=>{history.replaceChildren();for(const r of rows||[]){
    const line=make("div");line.append(make("p",r.kind+" · "+r.requestedChange+" · "+r.status+" · linked POs: "+r.linkedOrders.map(o=>o.reference+" rev "+o.revision).join(", ")));history.append(line);

    const update=async(input,control)=>{if(!active())return;control.disabled=true;try{await call(endpoint,"POST",{...input,requestId:r.id,confirm:true,expectedRevision:event.revision,masterRevision:master.revision});if(input.action==="service-apply"&&input.moveDate){notifyPackageApproval();if(active())await onApproved();if(active())status.textContent="Rebooking date updated. Finance and Planning tasks created.";return;}if(["amendment-mixer-release","amendment-mixer-po-release"].includes(input.action)){notifyPackageApproval();if(active())await onApproved();if(active())status.textContent=input.action==="amendment-mixer-po-release"?"Mixer amendment and linked PO revised. Supplier reissue review required.":"Premium mixer amendment released. Reopen the editor to refresh approved service.";return;}const refreshed=await call(endpoint);if(active())renderRequests(refreshed.amendmentRequests);}catch(e){if(active())status.textContent=e.message;}finally{control.disabled=false;}};
    if(r.kind!=="Mixer format"){
     const field=(label,type="text")=>{const node=make("input");node.type=type;node.placeholder=label;node.setAttribute("aria-label",label);line.append(node);return node;};
     const action=(label,fn)=>{const button=make("button",label);button.type="button";button.disabled=locked;button.onclick=()=>{if(active()&&!locked)fn(button);};line.append(button);};
     const cash=n=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(n/100);
     line.append(make("p","Reason · "+r.reason),make("small","Figures cover additional drinks charges including VAT, before credits or payments. The contract price is excluded."));
     if(!r.serviceProposal){
      const terms=field("Proposed terms and service details");terms.maxLength=1500;
      const date=r.kind==="Rebooking"?field("New event date","date"):null;
      const amount=field(r.kind==="Cancellation"?"Total cancellation charge (£)":"Revised additional drinks total (£)");
      amount.inputMode="decimal";
      const scope=r.kind==="Rebooking"?null:make("input");
      if(scope){scope.type="checkbox";const label=make("label");label.append(scope,make("span",r.kind==="Cancellation"?"Cancel the entire drinks package at no charge after Finance approval":"Price reduction only. Keep service and quantities unchanged."));line.append(label);}
      action("Save proposed terms",button=>{
       const value=amount.value.trim();
       if(!terms.value.trim()||!/^\d{1,8}(?:\.\d{1,2})?$/.test(value)||date&&!date.value){status.textContent="Enter terms, a valid amount in pounds and any required date.";return;}
       const proposedPence=Math.round(Number(value)*100);
       if(window.confirm("Save the proposed total of "+cash(proposedPence)+" for client review? Existing charges and orders will stay unchanged."))update({action:"service-proposal",...(scope?.checked?{settlementScope:r.kind==="Cancellation"?"cancel-all":"discount-only"}:{}),terms:terms.value,proposedDate:date?.value||null,proposedPence},button);
      });
     }else{
      const p=JSON.parse(r.serviceProposal);
      line.append(make("p",p.terms),make("p","Additional charges · "+cash(p.originalPence)+" → "+cash(p.proposedPence)+" · Difference "+cash(p.deltaPence)));
      if(p.settlementScope)line.append(make("strong",p.settlementScope==="cancel-all"?"Full drinks cancellation · no fee":"Price reduction only · same service"));
      if(p.proposedDate)line.append(make("p","Event date · "+(p.date||"Unscheduled")+" → "+p.proposedDate));
      if(!r.serviceDecision){
       const evidence=field("Client decision evidence reference");evidence.maxLength=500;
       for(const decision of ["Accepted","Declined"])action("Record client decision · "+decision,button=>{
        if(!evidence.value.trim()){status.textContent="Enter the client decision evidence reference.";return;}
        if(window.confirm("Record the client's decision as "+decision+" for these exact terms? This cannot be edited."))update({action:"service-response",decision,proposal:r.serviceProposal,evidence:evidence.value},button);
       });
      }
      if(r.serviceDecision==="Accepted"&&!r.applied){
       line.append(make("p","Review tasks include the agreed amounts and order references. No payments, credits or supplier messages are issued."));
       const apply=moveDate=>button=>{
        const prompt=moveDate?"Move the event and any eligible draft drinks PO to "+p.proposedDate+" and create both review tasks? Confirm the date is the only operational change and no supplier has received the order.":"Create Finance and Planning tasks for this accepted change? Dates, charges and purchase orders stay unchanged.";
        if(window.confirm(prompt))update({action:"service-apply",proposal:r.serviceProposal,moveDate},button);
       };
       if(p.kind==="Rebooking"&&p.deltaPence===0&&(!r.linkedOrders.length||event.canSyncAmendmentOrder&&r.linkedOrders.length===1&&r.linkedOrders[0].status==="Draft"))action("Update date & create review tasks",apply(true));
       action(p.settlementScope?"Send to Finance for approval":"Create review tasks only",apply(false));
      }
     }
     continue;
    }
    if(r.quotePayload){const q=JSON.parse(r.quotePayload),money=n=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(n/100);line.append(make("p",q.previous.format+" "+money(q.previous.grossPence)+" → "+q.next.format+" "+money(q.next.grossPence)+" · Difference "+money(q.delta.grossPence)),make("small",q.notice));
     if(r.linkedOrders.length&&q.next.approvalRequired&&!r.status.startsWith("Released")){const preview=make("button","Preview linked PO changes"),impact=make("div");preview.type="button";line.append(preview,impact);preview.onclick=async()=>{if(!active())return;preview.disabled=true;impact.textContent="Calculating revised procurement…";try{const {preview:p}=await call(endpoint,"POST",{action:"amendment-mixer-po-preview",requestId:r.id,quotePayload:r.quotePayload,confirm:true,expectedRevision:event.revision,masterRevision:master.revision});if(!active())return;impact.replaceChildren(make("p",p.reference+" · rev "+p.revision),make("p","PO total including VAT · "+[p.originalTotal,p.proposedTotal].map(v=>Number.isFinite(v)?money(Math.round(v*100)):"Unavailable").join(" → ")),make("small",p.notice));for(const x of p.changes)impact.append(make("p",x.name+" · "+x.source+" · "+x.previous+" → "+x.proposed+" "+x.unit));if(!p.changes.length)impact.append(make("p","No quantity or route changes detected."));if(r.status==="Client agreement recorded · not released"&&!r.poReviewDigest){if(!locked&&event.canSyncAmendmentOrder&&r.linkedOrders.length===1){
 const syncOrder=make("button","Approve amendment & update saved PO");syncOrder.type="button";impact.append(syncOrder);
 syncOrder.onclick=()=>{if(active()&&window.confirm("Approve the accepted mixer change and update "+p.reference+" from revision "+p.revision+" to "+(p.revision+1)+"? Finance will update at the same time. Supplier reissue stays on hold."))update({action:"amendment-mixer-po-release",quotePayload:r.quotePayload,reviewDigest:p.reviewDigest,syncReviewedOrder:true},syncOrder);};
}
const save=make("button","Save reviewed PO proposal");save.type="button";impact.append(save);save.onclick=async()=>{if(!active()||!window.confirm("Save this exact recalculation for amendment release review? No existing PO or Finance charge will change."))return;save.disabled=true;try{const result=await call(endpoint,"POST",{action:"amendment-mixer-po-save",requestId:r.id,quotePayload:r.quotePayload,reviewDigest:p.reviewDigest,confirm:true,expectedRevision:event.revision,masterRevision:master.revision});if(active()){status.textContent=result.preview.notice;const refreshed=await call(endpoint);if(active())renderRequests(refreshed.amendmentRequests);}}catch(e){if(active())impact.append(make("p",e.message));save.disabled=false;}};}}catch(e){if(active())impact.textContent=e.message;}finally{preview.disabled=false;}};}
     if(r.status==="Client agreement recorded · not released"&&r.linkedOrders.length===1&&r.poReviewDigest&&q.next.approvalRequired&&!locked){const release=make("button","Release mixer & linked PO amendment");release.type="button";line.append(release);release.onclick=()=>{if(window.confirm("Release the exact reviewed mixer and PO proposal together? The revised Finance charge and PO will become active. Supplier reissue will remain on hold."))update({action:"amendment-mixer-po-release",quotePayload:r.quotePayload,reviewDigest:r.poReviewDigest},release);};}
     if(r.status==="Client agreement recorded · not released"&&q.next.approvalRequired&&!r.linkedOrders.length&&!locked){const release=make("button","Approve premium mixer amendment");release.type="button";line.append(release);release.onclick=()=>{if(window.confirm("Release the agreed premium mixer format and Finance charge? Existing invoiced, paid, credited or linked-order commitments require separate review."))update({action:"amendment-mixer-release",quotePayload:r.quotePayload},release);};}
     if(r.status==="Quoted · not released"){const evidence=make("input"),accept=make("button","Record revised client agreement");evidence.placeholder="Client agreement reference";evidence.maxLength=500;accept.type="button";line.append(evidence,accept);accept.onclick=()=>{if(evidence.value.trim()&&window.confirm("Confirm the client agreed to the exact revised mixer quote? This does not release the amendment."))update({action:"amendment-mixer-accept",quotePayload:r.quotePayload,evidence:evidence.value},accept);};}
    }else{const format=make("select"),quote=make("button","Save revised quote"),vat=make("select"),rate=make("select");for(const v of ["Regular","Canned","Glass Btl"])format.append(make("option",v));for(const v of ["inclusive","exclusive"])vat.append(make("option",v));for(const v of [0,500,2000]){const o=make("option",v/100+"% VAT");o.value=String(v);rate.append(o);}const prior=event.approved.mixerActivation?.quote;vat.value=prior?.vatBasis||"exclusive";rate.value=String(prior?.vatBasisPoints??2000);quote.type="button";line.append(format,vat,rate,quote);quote.onclick=()=>{if(window.confirm("Save the server-calculated revised mixer quotation? No existing orders or charges will change."))update({action:"amendment-mixer-quote",format:format.value,vatBasis:vat.value,vatBasisPoints:Number(rate.value)},quote);};}
   }};
   renderRequests(event.amendmentRequests);
   amendment.append(make("small","Records the request and current approved basis only. No service, Finance or supplier order changes."),kind,change,reason,submit,history);host.append(amendment);
   submit.onclick=async()=>{if(!active()||!change.value.trim()||!reason.value.trim())return;if(!window.confirm("Record this amendment request without changing the approved service or supplier POs?"))return;submit.disabled=true;try{await call(endpoint,"POST",{action:"amendment-request",kind:kind.value,requestedChange:change.value,reason:reason.value,confirm:true,expectedRevision:event.revision,masterRevision:master.revision});if(active()){change.value=reason.value="";status.textContent="Amendment requested · approved service unchanged.";const refreshed=await call(endpoint);if(active())renderRequests(refreshed.amendmentRequests);}}catch(e){if(active())status.textContent=e.message;}finally{submit.disabled=false;}};
  }
  const approved=event.approved&&event.approved.draftRevision===event.revision;
  status.textContent=approved?"Approved package selection":draft.classificationPending?"Private selection saved · pricing review required":event.draft?"Draft saved · not approved":"No saved package draft";
  const customHosts=Object.fromEntries(["Cocktail","Mocktail"].map(kind=>{const node=make("div");node.className="ops-event-beverages dp-custom-recipes";return [kind,node];}));
  const pickerModel={beverages:master.options?.beverages,packages:master.packages,sessions:event.event.sessions,requests:master.requests,compactAlcohol:true,categoryNavigation:true,readOnly:locked,customHosts,eventBarMode:!event.approved&&!draft.commercialWrite?.rows?.some(r=>r.payload?.terms?.services&&r.slot!=="bar-logistics")||!!draft.commercialWrite?.rows?.some(r=>r.slot==="bar-logistics"),barCocktailMode:draft.commercialWrite?.rows?.find(r=>r.slot==="bar-logistics")?.payload?.terms?.services?.cocktailMode||""};
  const collect=renderPackagePicker(picker,pickerModel,initial);
  const collectCustom=mountEventBeverages({host:picker,typeHosts:customHosts,products:master.options?.recipeProducts||[],masterRecipes:master.options?.recipes||[],initial:draft.customRecipes||event.approved?.customRecipes||[],editable:!locked,onChange:()=>markPending()});
  // One picker/collector is moved within the Bar table; no duplicate editors.
  const barTable=host.closest("[data-bar-service-table]"),editorRow=host.closest("[data-bar-editor-row]");
  let dirty=false,approvedSelection=event.approved?.selection||null,savedSelection=event.draft?.selection||null;
  let refreshService=()=>{};
  const inlineControls=[];
  let refreshDisclosure=()=>{},drinksActions=null,cleanupPackageMount=()=>{};
  // Keep the meal table package-only. The editor, commercial controls and
  // package save/approval actions belong to the visible Drinks section.
  const drinks=host.closest('[data-doc-section="drinks"]');
  if(drinks){drinksActions=make("div");drinksActions.className="dp-drinks-actions";drinks.append(drinksActions);drinksActions.append(status);}
  // The picker emits [] for untouched groups that can be absent from a stored draft.
  // Keep the approved comparison exact and ignore only empty groups for draft display.
  const normalPick=(choice,draftOnly=false)=>choice?JSON.stringify([choice.packageId,choice.tableWine===true,choice.mixersRequired??null,choice.recipeService,choice.beverages,Object.entries(choice.selected||{}).filter(([,values])=>!draftOnly||values.length>0).sort(([a],[b])=>a.localeCompare(b)).map(([key,values])=>[key,[...values].sort()])]):"";
  const scope=(selection,name)=>selection?.alcohol&&["Reception","Dinner"].includes(name)?selection.alcohol:selection?.soft?.find(x=>x.session===name);
  const tableScope=(p,choice,name)=>({tableWine:choice?.tableWine===true,sessions:p?.type==="alcohol"?event.event.sessions.filter(n=>["Reception","Dinner"].includes(n)):[name]});
  const groupChoices=(g,choice)=>(g.fixed&&!(g.mixerGroup??g.id==="mixers")?g.choices.map(v=>v.label):choice?.selected?.[g.id]||[]).filter(label=>!(g.id==="fizzy"&&label==="Lemonade"&&choice?.selected?.["fizzy-extra"]?.includes("Sprite")));
  const tableRows=(choice,name)=>{
   const p=master.packages.find(p=>p.id===choice?.packageId);if(!p)return [];
   return packageTableDrinkRows(tableScope(p,choice,name),p.groups.flatMap(g=>groupChoices(g,choice).map(label=>({groupId:g.id,label})))).filter(r=>r.session===name);
  };
  function packageDetails(choice,name){
    const p=master.packages.find(p=>p.id===choice?.packageId),labels=[];
    for(const g of p?.groups||[]){if((g.mixerGroup??g.id==="mixers")&&choice.mixersRequired!==true)continue;const selected=groupChoices(g,choice);if(packageTableDrinkRows(tableScope(p,choice,name),selected.map(label=>({groupId:g.id,label}))).length)continue;if(selected.length)labels.push({name:g.name,value:selected.join(", ")});}
    if(choice?.recipeService)labels.push({name:"Cocktails & mocktails",value:choice.recipeService==="whole-day"?"Dinner service":"Reception only"});
    if(p?.included?.length)labels.push({name:"Included extras",value:p.included.join(", ")});
    if(p&&choice){const formula=master.options?.softPackageInclusions?.[p.id]?.[name]?.[String(choice.mixersRequired===true)]||[];const edits=beverageSummary(choice,master.options?.beverages);
     labels.push(...formula.filter(f=>!edits.some(e=>e.name===f.name)),...edits);}
    return {p,labels};
  }
  let previewRows=null;
  host.readPackagePreview=()=>previewRows;
  host.hasPackageEdits=()=>dirty;
  const sync=()=>{
   let current;try{current=collect(undefined,{choicesOnly:true});}catch{current=null;}
   previewRows=current?[]:null;
   if(current&&host.id==="po-linked-picker"){
    const sharedMeals=event.event.sessions.filter(name=>current.alcohol&&["Reception","Dinner"].includes(name));
    for(const name of event.event.sessions){
     const choice=scope(current,name),{p,labels}=packageDetails(choice,name);
     const approved=scope(approvedSelection,name),saved=scope(savedSelection,name);
     const state=choice&&approved&&normalPick(choice)===normalPick(approved)?"Approved":
      !choice&&!approved&&!saved?"Not selected":normalPick(choice,true)===normalPick(saved,true)?"Draft · approval pending":"Preview · not approved";
     previewRows.push({session:name,name:p?.name||(!choice?"Not selected":"Review package"),status:state,
      shared:sharedMeals.includes(name)&&sharedMeals.length>1?sharedMeals:[],labels,tableItems:tableRows(choice,name)});
    }
   }
   const shared=inlineControls.filter(x=>x.alcohol&&x.alcohol.value);
   const primary=shared.find(x=>x.name==="Reception")||shared[0];
   for(const x of inlineControls){
    const {row,control,soft,alcohol,view,stamp,linked,name}=x,covered=!!alcohol?.value,secondary=covered&&x!==primary;
    control.value=covered?"alcohol:"+alcohol.value:soft.value?"soft:"+soft.value:"";
    control.hidden=true;linked.hidden=!secondary;linked.textContent=secondary?"Shared drinks with "+primary.name:"";
    const choice=scope(current,name),saved=scope(savedSelection,name),ap=scope(approvedSelection,name);
    const bar=row.querySelector("[data-schedule-bar-required]");
    if(bar&&!locked){const next=choice&& !["no-drinks","table-only"].includes(choice.packageId)?"yes":"no";if(bar.value!==next){bar.value=next;bar.dispatchEvent(new Event("change",{bubbles:true}));}}
    const same=normalPick(choice)===normalPick(ap),isSaved=normalPick(choice,true)===normalPick(saved,true);
    const state=!choice?(ap?"Changes — approval required":"Not selected"):ap&&same?"Approved":isSaved?"Draft — not approved":ap?"Changes — approval required":"Unsaved draft";
    stamp.textContent=state;stamp.dataset.packageState=state==="Approved"?"approved":state==="Not selected"?"none":"review";
    view.hidden=secondary;view.disabled=false;row.querySelector("[data-approved-drinks-session]")?.setAttribute("hidden","");
    if(x.detailControl){x.detailControl.value=control.value;x.detailControl.disabled=locked||x.detailName.value!==x.name||secondary;x.detailControl.title=secondary?"Shared with "+primary.name+" · "+state:state;}
    const {p,labels}=packageDetails(choice,name);
    x.drinkSummary.replaceChildren();delete x.drinkSummary.dataset.longList;
    if(secondary||!labels.length)x.drinkSummary.textContent=secondary?"See shared drinks above.":control.value?"Select / review drinks":"No drinks selected";
    else{if(labels.length>6)x.drinkSummary.dataset.longList="yes";for(const item of labels){const line=make("div");line.className="dp-summary-line";line.append(make("strong",item.name+": "),doc.createTextNode(item.value));x.drinkSummary.append(line);}}
    const tableItems=tableRows(current?choice:ap,name),previousTableItems=tableRows(ap,name);
    if(previewRows&&(!x.detailName||x.detailName.value===name))previewRows.push({session:name,name:p?.name||(!choice?"No Drinks":"Package — review selection"),status:state,shared:covered&&shared.length>1?shared.map(y=>y.name):[],labels:secondary?[{name:"Shared drinks",value:"See "+primary.name}]:labels,tableItems});
    const populateTableDrinks=(target)=>{
     target.replaceChildren();
     if(!tableItems.length&&!previousTableItems.length)return;
     const box=make("div");box.className="ops-table-drinks";box.append(make("strong","Table drinks"+(current&&!same?" · proposed / approval pending":"")));
     const groups=new Map();for(const item of tableItems){if(!groups.has(item.kind))groups.set(item.kind,[]);groups.get(item.kind).push(item.label);}
     if(!groups.size)box.append(make("div","No table drinks selected"));
     else for(const [kind,labels] of groups)box.append(make("div",kind+": "+labels.join(", ")));
     target.append(box);
    };
    if(tableItems.length||previousTableItems.length){const display=make("div");populateTableDrinks(display);x.drinkSummary.append(display);}
    for(const target of host.closest("form")?.querySelectorAll("[data-table-drinks-session]")||[])if(target.dataset.tableDrinksSession===name)populateTableDrinks(target);

   }
   const section=host.closest('[data-doc-section="drinks"]'),nav=host.closest('#ops-event-workspace')?.querySelector('[data-ops-pro-tab="drinks"]');
   const hasDraft=inlineControls.some(x=>x.stamp.dataset.packageState==="review");
   for(const target of [section?.querySelector('[data-section-actions="drinks"]'),nav]){
    if(!target)continue;
    target.querySelector('[data-local-drinks-draft]')?.remove();
    const prior=target.querySelector('[data-completion],[data-document-progress]');
    if(prior?.dataset.drinksDraftHidden==="yes"){prior.hidden=false;delete prior.dataset.drinksDraftHidden;}
    if(hasDraft){if(prior&&/not applicable|^N\/A$/i.test(prior.textContent.trim())){prior.hidden=true;prior.dataset.drinksDraftHidden="yes";}
     const tag=make('small','Draft · approval required');tag.dataset.localDrinksDraft='';target.append(tag);}
   }
   refreshDisclosure();
   host.dispatchEvent(new Event("event-package-preview",{bubbles:true}));
  };
  host.refreshPackageIndicators=sync;
  if(barTable&&editorRow){
   const dialog=make("dialog"),dialogHeader=make("header"),dialogTitle=make("strong","Bev Select"),done=make("button","×");dialog.className="dp-event-dialog";dialog.setAttribute("aria-label","Beverage selection");done.type="button";done.setAttribute("aria-label","Close beverage selection");dialogHeader.append(dialogTitle,done);dialog.append(dialogHeader,picker);host.closest("#ops-event-workspace").append(dialog);editorRow.hidden=true;picker.classList.add("dp-event-inline-picker");picker.querySelector(":scope > h3")?.replaceChildren(doc.createTextNode("Selected drinks / item choices"));picker.querySelector(":scope > p")?.setAttribute("hidden","");
   const requests=picker.querySelector(".dp-request-list")?.closest("section");if(requests)requests.className="dp-inline-requests";
   let opened=null;
   const close=()=>{opened=null;if(dialog.open)dialog.close();refreshDisclosure();};
   done.onclick=close;dialog.addEventListener("close",()=>{opened=null;refreshDisclosure();});
   const sidebar=picker.querySelector(".dp-premium-side"),layout=picker.querySelector(".dp-premium-layout");if(sidebar)sidebar.hidden=true;if(layout)layout.style.gridTemplateColumns="minmax(0,1fr)";
   const sources=[...picker.querySelectorAll(".dp-meal-row")],rows=[...barTable.querySelectorAll("[data-bar-package-session]")];
   const findSource=name=>sources.find(row=>row.querySelector("strong")?.textContent.trim()===name);
   refreshDisclosure=()=>{for(const x of inlineControls){const expanded=opened===x&&dialog.open;x.view.textContent="✎";x.view.title="Edit drinks";x.view.setAttribute("aria-expanded",String(expanded));} };
   const open=(x,force=false)=>{
    if(!x)return;const primary=x.alcohol?.value?inlineControls.find(y=>y.name==="Reception"&&y.alcohol?.value)||x:x;
    if(!force&&opened===primary&&dialog.open){close();return;}
    opened=primary;dialogTitle.textContent="Bev Select · "+(primary.alcohol?.value&&inlineControls.some(y=>y!==primary&&y.alcohol?.value)?"Reception / Dinner":primary.name);primary.source.querySelector('button[data-menu-view-only]')?.click();if(!dialog.open)dialog.showModal();refreshDisclosure();
   };
   for(const row of rows){
    const name=row.dataset.barPackageSession,source=findSource(name),wrap=row.querySelector("[data-bar-package-control]"),[soft,alcohol]=source?[...source.querySelectorAll("select")]:[];
    if(!wrap||!soft){if(wrap)wrap.append(make("small","Save session first"));continue;}
    const control=make("select"),view=make("button","Edit drinks"),stamp=make("small"),linked=make("strong");
    control.setAttribute("aria-label",name+" drinks package");control.disabled=locked;view.type="button";view.dataset.menuViewOnly="yes";view.setAttribute("aria-label","Choose drinks for "+name);stamp.className="dp-package-status";linked.hidden=true;wrap.className="dp-combined-package";
    const add=(v,t)=>{const o=make("option",t);o.value=v;control.append(o);};
    add("","No drinks package");for(const o of soft.options)if(o.value)add("soft:"+o.value,o.textContent);if(alcohol)for(const o of alcohol.options)if(o.value)add("alcohol:"+o.value,o.textContent+" · incl. soft drinks");
    const drinkSummary=make("div");drinkSummary.className="dp-selected-drinks";
   const x={row,name,source,control,soft,alcohol,view,stamp,linked,drinkSummary};inlineControls.push(x);wrap.append(control,linked,drinkSummary,view,stamp);control.hidden=true;
    const change=(input,value)=>{input.value=value;input.dispatchEvent(new Event("change",{bubbles:true}));};
    control.onchange=()=>{
     const selected=control.value,prior=alcohol?.value?"alcohol:"+alcohol.value:soft.value?"soft:"+soft.value:"";
     if(selected.startsWith("alcohol:")&&alcohol)change(alcohol,selected.slice(8));
     else{
      if(alcohol?.value&&!doc.defaultView.confirm("Remove the shared alcohol package from Reception and Dinner?")){control.value=prior;return;}
      if(alcohol?.value)change(alcohol,"");
      change(soft,selected.startsWith("soft:")?selected.slice(5):"");
     }
     markPending();sync();close();
    };
    view.onclick=()=>open(x);
   }
   for(const row of host.closest("form")?.querySelectorAll("[data-event-session-row]")||[]){
    const name=row.querySelector('[name="eventSessionName"]'),legacy=row.querySelector('[name="eventSessionPack"]');
    if(!legacy||!inlineControls.some(x=>x.name===name?.value))continue;
    const x=inlineControls.find(x=>x.name===name.value);
    const detailControl=x.control.cloneNode(true);
    // The Bar-side source is deliberately hidden. A DOM clone inherits that
    // attribute, so explicitly expose the real selector in Event Details.
    detailControl.hidden=false;
    detailControl.removeAttribute("name");detailControl.dataset.eventPackageMirror="";detailControl.setAttribute("aria-label",x.name+" package in Event Details");
    legacy.after(detailControl);legacy.hidden=true;
    x.detailControl=detailControl;x.detailName=name;
    detailControl.onchange=()=>{if(detailControl.disabled)return;x.control.value=detailControl.value;x.control.dispatchEvent(new Event("change",{bubbles:true}));sync();};
    x.sessionNameListener=()=>{x.control.disabled=locked||name.value!==x.name;x.view.disabled=name.value!==x.name;sync();};name.addEventListener("input",x.sessionNameListener);
   }
   cleanupPackageMount=()=>{
    for(const x of inlineControls){x.detailName?.removeEventListener("input",x.sessionNameListener);for(const node of [x.control,x.linked,x.drinkSummary,x.view,x.stamp,x.detailControl])node?.remove();}
    if(dialog.open)dialog.close();dialog.remove();
   };
   const note=make("small","New or renamed sessions must be saved first. Reception and Dinner share one alcohol package.");
   (drinksActions||host).prepend(note);
  }
  host.dataset.packagePending=event.draft&&!approved?"yes":"no";
  function markPending(){dirty=true;host.dataset.packagePending="yes";status.textContent="Package changes not approved";sync();refreshService();}
  picker.addEventListener("change",markPending);
  picker.addEventListener("click",e=>{const b=e.target.closest("button");if(b&&!b.hasAttribute("data-menu-view-only"))markPending();});
  sync();
  if(drinksActions)drinksActions.append(actions);
  if(event.canConfigureCustomAlcohol&&!locked&&!draft.commercialWrite&&!draft.shareWithClient&&!draft.alcoholService){
   for(const type of ["alcohol","soft"]){
   const isSoft=type==="soft",currentOffer=isSoft?softOffer:offer,bases=isSoft?master.customSoftBases:master.customAlcoholBases;
   if(!bases?.length||!isSoft&&!event.event.sessions.some(s=>["Reception","Dinner"].includes(s)))continue;
   const cfg=make("details"),heading=make("summary",currentOffer?(isSoft?"Edit event Custom Soft Drinks package":"Edit event custom alcohol package"):(isSoft?"Configure Custom Soft Drinks package":"Configure one-off custom alcohol package"));
   cfg.className="dp-workflow-card";cfg.open=requestedCustomType===type||requestedCustomType==="both";cfg.append(heading);const content=make("div");content.className="dp-private-config";cfg.append(content);
   (drinksActions||host).prepend(cfg);
   const basis=make("select"),name=make("input"),price=make("input"),cost=make("input"),session=make("select"),mixerFormat=make("select"),mixerChoices=make("div"),groups=make("div"),result=make("p"),saveOffer=make("button","Save private custom package");
   const fields=make("div");fields.className="dp-private-fields";content.append(fields);
   const field=(label,control,parent=fields)=>{const l=make("label",label);l.append(control);parent.append(l);return control;};
   for(const p of bases){const o=make("option",p.name);o.value=p.id;basis.append(o);}
   basis.value=currentOffer?.basis||basis.options[0]?.value||"";name.value=currentOffer?.definition.name||(isSoft?"Custom Soft Drinks":"Custom Alcohol");name.maxLength=65;
   for(const n of [price,cost]){n.type="number";n.min="0";n.max="10000";n.step="0.01";n.required=true;
    // Private quotes save independently. Exclude their prices from the enclosing Event Sheet form.
    n.setAttribute("form","dp-private-quote-"+type);
   }
   price.value=currentOffer?.definition.price??"";cost.value=currentOffer?.definition.manualCost??"";
   field("Base catalogue tier",basis);field("Event package name",name);field("Selling price per guest ex VAT (£)",price);field("Estimated cost per guest (£)",cost);
   if(isSoft){
    for(const n of event.event.sessions.filter(n=>!draft.selection?.alcohol||!["Reception","Dinner"].includes(n))){const o=make("option",n);o.value=n;session.append(o);}
    const prior=draft.selection?.soft?.find(s=>s.packageId===currentOffer?.definition.id);if(prior)session.value=prior.session;else if(requestedCustomSession&&[...session.options].some(o=>o.value===requestedCustomSession))session.value=requestedCustomSession;
    field("Apply first to meal",session);field("Mixer format",mixerFormat);content.append(mixerChoices);
   }
   const intro=make("p",isSoft?"Select mapped items, limits and the mixer format. The saved package can be selected in other eligible meals of this event.":"Set the number of cocktails and mocktails to choose later. Select mapped products for other categories. Regular mixers remain included.");
   const categoryNav=make("nav");categoryNav.className="dp-private-nav";categoryNav.setAttribute("aria-label","Custom package categories");
   groups.className="dp-private-groups";content.append(intro,categoryNav,groups,saveOffer,result);
   result.setAttribute("role","status");saveOffer.type="button";let readers=[];
   function drawGroups(){
    groups.replaceChildren();categoryNav.replaceChildren();readers=[];
    for(const g of bases.find(p=>p.id===basis.value)?.groups||[]){
     const section=make("fieldset"),limit=make("input"),optional=make("input"),choices=make("div"),count=make("small");
     const preset=currentOffer?.basis===basis.value?currentOffer.definition.groups.find(x=>x.id===g.id):null;
     const mixer=(g.mixerGroup??g.id==="mixers")&&g.kind==="product";
     section.className="dp-private-group";section.tabIndex=-1;
     const jump=make("button",g.name);jump.type="button";jump.onclick=()=>{section.scrollIntoView({block:"start",behavior:"auto"});section.focus({preventScroll:true});};categoryNav.append(jump);
     section.append(make("legend",g.name));limit.type="number";limit.min="0";limit.max="100";limit.step="1";limit.value=preset?.limit??0;optional.type="checkbox";optional.checked=preset?.optional===true;
     field("Allowed selection count (0 = exclude)",limit,section);if(!mixer)field("Maximum (rather than exact count)",optional,section);
     groups.append(section);
     if(g.kind==="recipe"){
      const mapped=g.choices.filter(c=>c.mapped===true);
      count.textContent=mapped.length+" mapped recipes available for later selection";
      section.append(count);limit.max=String(Math.min(100,mapped.length));
      if(mapped.length>1000){count.textContent="Recipe catalogue exceeds the 1,000 option limit. Review the catalogue before saving.";limit.disabled=true;limit.value=0;continue;}
      if(Number(limit.value)>Number(limit.max))limit.value=limit.max;
      readers.push(()=>Number(limit.value)>0?{id:g.id,limit:Number(limit.value),optional:optional.checked,labels:mapped.map(c=>c.label)}:null);
      continue;
     }
     const find=make("input");find.type="search";find.placeholder="Search "+g.name;find.setAttribute("aria-label",find.placeholder);
     find.oninput=()=>{for(const label of choices.children)label.hidden=!label.textContent.toLowerCase().includes(find.value.trim().toLowerCase());};
     section.append(count,find,choices);choices.className="dp-choice-grid";
     const checks=[];
     for(const c of g.choices){
      const check=make("input");check.type="checkbox";check.checked=!!preset?.choices.some(x=>x.label===c.label);check.disabled=c.mapped!==true;
      const l=make("label");l.append(check,doc.createTextNode(c.label+(check.disabled?" · mapping required":"")));choices.append(l);checks.push([c.label,check]);
     }
     const update=()=>{const n=checks.filter(([,c])=>c.checked).length;count.textContent=n+" eligible choices";if(mixer)limit.value=n;};
     for(const [,c] of checks)c.onchange=update;update();if(mixer)limit.disabled=true;
     readers.push(()=>Number(limit.value)>0?{id:g.id,limit:Number(limit.value),optional:optional.checked,labels:checks.filter(([,c])=>c.checked&&!c.disabled).map(([label])=>label)}:null);
    }
   }
   let mixerChecks=[];
   function drawMixerChoices(){
    mixerChoices.replaceChildren();mixerChecks=[];
    const f=bases.find(p=>p.id===basis.value)?.mixerFormats?.find(x=>x.format===mixerFormat.value);
    for(const c of f?.choices||[]){const n=make("input");n.type="checkbox";n.disabled=c.mapped!==true;n.checked=currentOffer?.mixerFormat===f.format&&!!currentOffer.definition.groups.find(g=>g.id==="mixers")?.choices.some(x=>x.label===c.label);const l=make("label");l.append(n,doc.createTextNode(c.label));mixerChoices.append(l);mixerChecks.push([c.label,n]);}
   }
   function drawFormats(){
    if(!isSoft)return;mixerFormat.replaceChildren();for(const f of ["None",...(bases.find(p=>p.id===basis.value)?.mixerFormats||[]).map(f=>f.format)]){const o=make("option",f);o.value=f;mixerFormat.append(o);}
    mixerFormat.value=currentOffer?.mixerFormat||"None";if(!mixerFormat.value)mixerFormat.value="None";drawMixerChoices();
   }
   mixerFormat.onchange=drawMixerChoices;basis.onchange=()=>{drawGroups();drawFormats();};drawGroups();drawFormats();
   saveOffer.onclick=async()=>{
    if(!active()||saveOffer.disabled)return;
    if(price.value===""||cost.value===""){result.textContent="Enter the selling price and estimated cost.";return;}
    if(!price.reportValidity()||!cost.reportValidity())return;
    if(!doc.defaultView.confirm("Save this private event package? Any unsaved package selections will be discarded; no Finance or PO approval is made."))return;
    saveOffer.disabled=true;
    try{
     await call(endpoint,"POST",{action:isSoft?"configure-custom-soft":"configure-custom-alcohol",...(isSoft?{session:session.value}:{}),expectedRevision:event.revision,masterRevision:master.revision,offer:{name:name.value,basis:basis.value,price:Number(price.value),cost:Number(cost.value),groups:readers.map(fn=>fn()).filter(Boolean),...(isSoft?{mixerFormat:mixerFormat.value,mixerLabels:mixerChecks.filter(([,n])=>n.checked&&!n.disabled).map(([label])=>label)}:{})}});
     if(active()){cleanupPackageMount();drinksActions?.remove();await mountEventPackagePicker({host,eventId,call,active,locked,onApproved,say,procurementReview});}
    }catch(e){
     if(active()&&e.message==="DRINKS_MASTER_CHANGED"){
      result.replaceChildren(make("span","The saved draft uses an older drinks catalogue. "));
      const refresh=make("button","Refresh private draft for review");refresh.type="button";result.append(refresh);
      refresh.onclick=async()=>{
       if(!active()||!doc.defaultView.confirm("Refresh this unshared private draft against the current catalogue? The form will reload. Review selections and prices before saving again."))return;
       refresh.disabled=true;
       try{
        await call(endpoint,"POST",{action:"refresh-private-master",confirm:true,expectedRevision:event.revision,masterRevision:master.revision});
        if(active()){cleanupPackageMount();drinksActions?.remove();await mountEventPackagePicker({host,eventId,call,active,locked,onApproved,say,procurementReview,requestedCustomType:type});}
       }catch(error){if(active())result.append(make("span"," "+(error.message==="DRINKS_PRIVATE_REFRESH_REVIEW_REQUIRED"?"This draft has protected changes. Review it through the amendment workflow.":error.message)));refresh.disabled=false;}
      };
     }else if(active())result.textContent=({CUSTOM_ALCOHOL_PRODUCT_REQUIRED:"Select at least one mapped alcohol product. Ask Admin to map the required item if unavailable.",CUSTOM_ALCOHOL_MIXERS_REQUIRED:"Include regular mixers. Ask Admin to map them if unavailable."})[e.message]||e.message;
    }finally{saveOffer.disabled=false;}
   };
  }
   }
  if(receiptId&&(offer||softOffer)&&!locked){markPending();status.textContent="Client choices loaded for review. Review and confirm pricing, save the quotation, then obtain client acceptance before release.";}
  if(locked){for(const control of picker.querySelectorAll("button,input,select,textarea"))if(!control.hasAttribute("data-menu-view-only")&&control.type!=="search")control.disabled=true;status.textContent="Event Sheet approval locks package editing. Reopen the Event Sheet before making changes.";return;}
  const settings=make("details"),settingsTitle=make("summary","Pricing, client sharing & approval");settings.className="dp-event-package-settings";settings.open=!!(draft.classificationPending||draft.commercialWrite||draft.priceOverrides?.length);settings.append(settingsTitle);(drinksActions||host).insertBefore(settings,actions);
  const sharing=make("section"),sharingControls=make("div");sharing.className="dp-workflow-card dp-client-sharing";sharingControls.className="ops-work-actions";sharing.append(make("h4","Client sharing"),make("p","Private selections are not shared. Enable sharing only when saving a reviewed quotation for the client."),sharingControls);
  const checkbox=(label,value)=>{const l=make("label"),input=make("input");input.type="checkbox";input.checked=value===true;l.append(input,doc.createTextNode(label));sharingControls.append(l);return input;};
  const share=checkbox("Share reviewed quotation with client",draft.shareWithClient),prices=checkbox("Show client prices",false);prices.disabled=true;prices.closest("label").hidden=true;
  const priceHost=make("section");priceHost.className="dp-workflow-card";priceHost.append(make("h4","Selling price"));settings.append(priceHost);
  const collectPrices=mountPlannerPackagePrices({host:priceHost,packages:master.packages,initial:draft.priceOverrides||event.approved?.priceOverrides||[]});
  if(event.eligibleSales?.length)priceHost.append(make("p","Existing manual drinks charges require Finance review before managed add-ons."));
  sharing.addEventListener("change",markPending);priceHost.addEventListener("change",markPending);priceHost.addEventListener("input",markPending);
  const button=(label)=>{const b=make("button",label);b.type="button";actions.append(b);return b;};
  const quoteCard=make("section"),quoteHost=make("div"),pricingStatus=make("p"),reviewPricingLink=make("button","Open classification");reviewPricingLink.type="button";quoteCard.className="dp-workflow-card";quoteHost.setAttribute("data-dp-commercial-fields","");pricingStatus.className="dp-pricing-status";pricingStatus.setAttribute("role","status");
  quoteCard.append(make("h4","Commercial classification & quotation"),make("p","Contract = included in the existing agreement. New add-on = an additional client charge. Complimentary = no extra charge. Review all selected packages and wine service before saving the quotation."),pricingStatus,reviewPricingLink,quoteHost);
  settings.append(quoteCard,sharing);
  const quoteButton=button("Review & classify pricing");quoteButton.setAttribute("data-dp-review-pricing","");quoteButton.classList.add("dp-pricing-review-button");reviewPricingLink.onclick=()=>quoteButton.click();
  const quoteRequest=extra=>call(endpoint,"POST",{action:"commercial-preview",selection:collect(),priceOverrides:collectPrices(collect()),customRecipes:collectCustom(),alcoholService:service.collect(),expectedRevision:event.revision,masterRevision:master.revision,...extra});
  const cash=p=>p==null?"Not set":new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP"}).format(p/100);
  const optionalServices=make("details");optionalServices.className="dp-workflow-card";optionalServices.append(make("summary","Optional alcohol service & premium mixer formats"));optionalServices.open=!!(draft.alcoholService||event.mixerUpgrade);settings.append(optionalServices);
  const mixerPanel=make("fieldset"),mixerFields=make("div"),mixerResult=make("div");
  mixerPanel.append(make("legend","Mixer format upgrade"),mixerFields,mixerResult);
  mixerFields.className="ops-work-fields";
  mixerResult.setAttribute("role","status");
  optionalServices.append(mixerPanel);
  const mixerSelect=(label,items)=>{const l=make("label",label),el=make("select");el.setAttribute("aria-label",label);for(const [v,t] of items){const o=make("option",t);o.value=v;el.append(o);}l.append(el);mixerFields.append(l);return el;};
  const mixerFormat=mixerSelect("Mixer format",[["Regular","Regular · included"]]);
  const mixerVAT=mixerSelect("VAT basis",[["exclusive","Excluding VAT"],["inclusive","Including VAT"]]);
  const mixerTax=mixerSelect("VAT rate",[["2000","20%"],["500","5%"],["0","0%"]]);
  const mixerPreview=make("button","Preview additional charge");mixerPreview.type="button";mixerFields.append(mixerPreview);
  let mixerSerial=0,mixerPackage="",savedMixer=event.mixerUpgrade||null,mixerBusy=false;
  const mixerSaved=make("div");mixerSaved.className="ops-work-fields";mixerPanel.append(mixerSaved);
  const mixerAction=async(action,extra,serial)=>{
   if(mixerBusy)return;
   mixerBusy=true;
   try{
    const data=await call(endpoint,"POST",{action,expectedRevision:event.revision,masterRevision:master.revision,mixerRevision:savedMixer?.revision||0,...extra});
    if(!active())return;
    savedMixer=data.mixerUpgrade;
    renderSavedMixer();
    if(serial===mixerSerial)resetMixerQuote();
   }catch(e){if(active())mixerSaved.append(make("p",e.message));}
   finally{mixerBusy=false;}
  };
  function renderSavedMixer(){
   mixerSaved.replaceChildren();
   if(!savedMixer)return;
   const q=savedMixer.quote;
   const stale=savedMixer.draftRevision!==event.revision||savedMixer.masterRevision!==master.revision;
   mixerSaved.append(make("strong",q.format+" · "+cash(q.grossPence)+" · "+savedMixer.status+" · rev "+savedMixer.revision),make("small",event.approved?.mixerActivation?"Finance charge confirmed. New POs use the approved format.":stale?"Package changed. Requote before accepting.":"Separate provisional, non-payable charge. Regular mixers remain in the PO."));
   if(event.approved?.mixerActivation){mixerSaved.append(make("p","Premium format activated · further changes require an amendment."));return;}
   if(savedMixer.status==="Cancelled")return;
   const evidence=make("input");evidence.placeholder="Client acceptance / cancellation reference";evidence.maxLength=450;mixerSaved.append(evidence);
   if(savedMixer.status==="Draft"&&!stale){
    const accept=make("button","Record client acceptance");accept.type="button";accept.onclick=()=>{if(!evidence.value.trim()||dirty||!window.confirm("Record verified client agreement for this quote? It will remain non-payable until final upgrade activation."))return;mixerAction("mixer-upgrade-accept",{evidence:evidence.value.trim(),confirm:true},mixerSerial);};mixerSaved.append(accept);
   }
   const cancel=make("button","Cancel upgrade");cancel.type="button";cancel.onclick=()=>{if(!evidence.value.trim()||!window.confirm("Cancel this provisional upgrade?"))return;mixerAction("mixer-upgrade-cancel",{evidence:evidence.value.trim()},mixerSerial);};mixerSaved.append(cancel);
  }
  const resetMixerQuote=()=>{
   mixerSerial++;mixerResult.replaceChildren(make("p",mixerFormat.value==="Regular"?"Regular mixers included in the alcohol package.":"Additional charge applies · client approval required. Preview only; no order or Finance charge is created."));
   mixerPreview.disabled=mixerFormat.value==="Regular"||!!event.approved?.mixerActivation;mixerVAT.disabled=mixerTax.disabled=mixerFormat.value==="Regular"||!!event.approved?.mixerActivation;
  };
  const refreshMixerFormats=()=>{
   let selected;try{selected=collect().alcohol;}catch{selected=null;}
   const p=master.packages.find(x=>x.id===selected?.packageId&&x.type==="alcohol");
   mixerPanel.hidden=pickerModel.serviceEditor?.enabled()===true||(!p&&!savedMixer);
   const old=mixerPackage===p?.id?mixerFormat.value:"Regular";mixerPackage=p?.id||"";
   const formats=["Regular",...new Set(p?.mixerFormats||p?.mixerUpgrades?.map(x=>x.format)||[])].filter(x=>SOFT_DRINK_FORMATS.includes(x));
   mixerFormat.replaceChildren();
   for(const f of formats){const o=make("option",f==="Regular"?"Regular · included":f+" · additional charge");o.value=f;mixerFormat.append(o);}
   mixerFormat.value=formats.includes(old)?old:"Regular";resetMixerQuote();
  };
  mixerFormat.onchange=mixerVAT.onchange=mixerTax.onchange=resetMixerQuote;
  picker.addEventListener("change",refreshMixerFormats);
  picker.addEventListener("click",e=>{if(e.target.closest("button")&&!e.target.closest("[data-menu-view-only]"))refreshMixerFormats();});
  for(const x of inlineControls)x.control.addEventListener("change",refreshMixerFormats);
  mixerPreview.onclick=async()=>{
   const serial=++mixerSerial;mixerPreview.disabled=true;
   mixerResult.textContent="Calculating additional charge…";
   try{
    const data=await call(endpoint,"POST",{action:"mixer-upgrade-preview",selection:collect(),format:mixerFormat.value,vatBasis:mixerVAT.value,vatBasisPoints:Number(mixerTax.value),expectedRevision:event.revision,masterRevision:master.revision});
    if(!active()||serial!==mixerSerial)return;
    const q=data.quote;
    mixerResult.replaceChildren(make("strong",q.format+" · Additional charge "+cash(q.grossPence)+" including VAT"),make("p",q.pax+" guests · "+(q.priceBasis==="fixed"?"Fixed event charge":cash(q.incrementPence)+" per guest")+" · VAT "+cash(q.vatPence)),make("p","Client approval required. Regular mixers remain in the approved package and PO."));
    const list=make("ul");for(const item of q.replacements)list.append(make("li",item.regularName+" → "+item.premiumName));mixerResult.append(list);
    const saveMixer=make("button","Save provisional mixer quote");saveMixer.type="button";saveMixer.disabled=dirty;
    if(dirty)mixerResult.append(make("small","Save package draft first, then preview the upgrade again."));
    saveMixer.onclick=()=>{if(serial!==mixerSerial||dirty)return;mixerAction("mixer-upgrade-save",{quote:q,planningRevision:data.planningRevision,format:q.format,vatBasis:q.vatBasis,vatBasisPoints:q.vatBasisPoints},serial);};
    mixerResult.append(saveMixer);
   }catch(e){if(active()&&serial===mixerSerial)mixerResult.textContent=e.message;}
   finally{if(active()&&serial===mixerSerial)mixerPreview.disabled=mixerFormat.value==="Regular";}
  };
  refreshMixerFormats();renderSavedMixer();
  let quoteSerial=0,collectCommercial=null,refreshQuoteControls=()=>{};
  const invalidateQuote=()=>{quoteSerial++;collectCommercial=null;quoteHost.replaceChildren();refreshQuoteControls();};
  picker.addEventListener("change",invalidateQuote);priceHost.addEventListener("change",invalidateQuote);
  picker.addEventListener("click",e=>{if(e.target.closest("button")&&!e.target.closest("[data-menu-view-only]"))invalidateQuote();});
  priceHost.addEventListener("input",invalidateQuote);
  quoteButton.onclick=async()=>{
   const serial=++quoteSerial;quoteButton.disabled=true;settings.open=true;
   try{
    const data=await quoteRequest({});if(!active()||serial!==quoteSerial)return;
    quoteHost.replaceChildren(make("p","Review each classification, chargeable guest count, VAT and discounts. Saving a quotation posts provisional charges to Finance."));
    const table=make("table"),tableWrap=make("div"),labels=["Package / session","Classification","Chargeable guests","Rate / guest","Wine service","Discounts","VAT","Gross"];table.className="ops-work-table dp-commercial-table";tableWrap.className="dp-commercial-table-wrap";tableWrap.append(table);table.style.borderCollapse="collapse";
    const cell=(row,tag,value)=>{const td=make(tag);if(tag==="td")td.dataset.label=labels[row.children.length];td.style.border="1px solid #b38b25";td.style.padding="4px";if(typeof value==="string")td.textContent=value;else td.append(value);row.append(td);return td;};
    const header=make("tr");for(const label of labels)cell(header,"th",label);table.append(header);
    const controls=[];
    const select=(items,current)=>{const el=make("select");for(const [v,l] of items){const opt=make("option",l);opt.value=v;el.append(opt);}el.value=current||"";return el;};
    const types=[["","Choose classification"],["contract","Contract · included"],["add-on","New add-on · charged"],["complimentary","Complimentary · no charge"]];
    const discountControl=(label,saved)=>{
     const box=make("label"),kind=select([["none","None"],["percent","%"],["fixed","£"]],saved?.kind||"none"),amount=make("input");
     box.style.display="grid";box.style.gap="3px";kind.setAttribute("aria-label",label+" discount type");amount.setAttribute("aria-label",label+" discount amount");
     amount.type="number";amount.min="0";amount.step="0.01";amount.value=saved?String(saved.value/100):"";amount.placeholder="Amount";
     const toggle=()=>{amount.hidden=kind.value==="none";amount.max=kind.value==="percent"?"100":"1000000";};kind.addEventListener("change",toggle);toggle();
     box.append(make("small",label),kind,amount);
     return {box,read:()=>{if(kind.value==="none")return null;const raw=amount.value.trim();if(!/^\\d+(?:\\.\\d{1,2})?$/.test(raw))throw correctionError("Enter a valid discount amount (up to two decimals).",amount);const value=Math.round(Number(raw)*100);if(!Number.isSafeInteger(value)||value<=0||kind.value==="percent"&&value>10000)throw correctionError("Invalid discount amount.",amount);return {kind:kind.value,value};}};
    };
    const logisticsFields=make("div");
    for(const item of data.rows){
     const tr=make("tr"),classification=select(types,item.classification),wine=item.wineRatePence==null?null:select(types,item.wineClassification),vat=select([["exclusive","Excl."],["inclusive","Incl."]],item.savedTerms?.vatBasis||"exclusive"),rate=select([["2000","20%"],["500","5%"],["0","0%"]],String(item.savedTerms?.vatBasisPoints??2000));
     const name=item.name+" · "+item.sessions.map(s=>s.name).join(" / ");classification.setAttribute("aria-label","Classification for "+name);if(wine)wine.setAttribute("aria-label","Wine classification for "+name);
     cell(tr,"td",name+(item.upgradeReview?" · upgrade review required":""));
     cell(tr,"td",classification);
     const pax=make("input");pax.type="number";pax.min="0";pax.max="100000";pax.value=String(item.savedPaxOverride??item.pax);pax.style.width="5em";pax.setAttribute("aria-label","Chargeable PAX for "+name);
     const reason=make("input");reason.placeholder="Override / discount / amendment reason";reason.value=item.savedReason||"";reason.hidden=false;reason.setAttribute("aria-label","PAX override or amendment reason");
     pax.oninput=()=>{reason.hidden=false;};
     const paxCell=cell(tr,"td",pax);paxCell.append(reason);if(item.paxReview)paxCell.append(make("small"," Different session PAX"));
     cell(tr,"td",cash(item.ratePence));
     const wineCell=cell(tr,"td",wine||"—");if(wine)wineCell.append(make("small",cash(item.wineRatePence)+"/PAX · "+item.winePax+" guests"));
     const packageDiscount=discountControl("Package",item.savedTerms?.discount),wineDiscount=wine?discountControl("Wine",item.savedTerms?.wine?.discount):null;
     const discountCell=cell(tr,"td",packageDiscount.box);if(wineDiscount)discountCell.append(wineDiscount.box);
     const vatCell=cell(tr,"td",vat);vatCell.append(rate);
     const logistics=item.eventBar||item.type==="alcohol"&&!item.separateBarLogistics?mountAlcoholLogisticsControls(logisticsFields,item,0,mode=>{if(item.eventBar)pickerModel.barCocktailMode=mode;}):null;
     if(item.eventBar){classification.value="add-on";classification.disabled=true;vat.value="inclusive";vat.disabled=true;rate.value="2000";rate.disabled=true;pax.disabled=true;packageDiscount.box.hidden=true;}
     const gross=cell(tr,"td","—");table.append(tr);controls.push({item,classification,wine,pax,reason,vat,rate,gross,packageDiscount,wineDiscount,logistics});
    }
    quoteHost.append(tableWrap,logisticsFields);const total=make("p"),calculate=make("button","Calculate quotation preview");calculate.type="button";total.setAttribute("role","status");quoteHost.append(calculate,total);
    table.addEventListener("input",()=>{markPending();for(const x of controls)x.gross.textContent="—";total.textContent="Recalculate after changes.";});
    table.addEventListener("change",markPending);
    const logisticsChanged=()=>{markPending();for(const x of controls)x.gross.textContent="—";total.textContent="Recalculate after changes.";};
    logisticsFields.addEventListener("input",logisticsChanged);logisticsFields.addEventListener("change",logisticsChanged);
    collectCommercial=()=>controls.map(x=>{if(!x.classification.value)throw correctionError("Choose the commercial classification for "+x.item.name+".",x.classification);if(x.wine&&!x.wine.value)throw correctionError("Choose how wine service is charged for "+x.item.name+".",x.wine);if(x.pax.value.trim()===""||!x.pax.checkValidity())throw correctionError("Enter a valid chargeable guest count.",x.pax);return {type:x.item.type,slot:x.item.slot,expectedCommercialRevision:x.item.revision,classification:x.classification.value,wineClassification:x.wine?.value,vatBasis:x.vat.value,vatBasisPoints:Number(x.rate.value),overrideReason:x.reason.value,discount:x.packageDiscount.read(),...(x.logistics?{services:x.logistics.read()}:{}),...(x.wineDiscount?{wineDiscount:x.wineDiscount.read()}:{}),...(Number(x.pax.value)!==x.item.pax?{paxOverride:Number(x.pax.value)}:{})};});
    updateServiceControls();
    quoteCard.scrollIntoView({block:"start",behavior:"auto"});
    const incomplete=controls.find(x=>!x.classification.value||x.wine&&!x.wine.value);
    if(incomplete)focusCorrectionField(!incomplete.classification.value?incomplete.classification:incomplete.wine,"Choose the commercial classification for "+incomplete.item.name+".",pricingStatus);
    calculate.onclick=async()=>{calculate.disabled=true;try{
     const commercial=collectCommercial();
     const result=await quoteRequest({commercial});if(!active()||serial!==quoteSerial)return;
     let sum=0,review=false;for(const x of controls){const q=result.rows.find(r=>r.type===x.item.type&&r.slot===x.item.slot)?.quote;x.gross.textContent=q?cash(q.grossPence):"Review required";if(q)sum+=q.grossPence;else review=true;}
     total.textContent=review?"Some charges require review; calculated subtotal "+cash(sum):"Total additional charge incl. VAT: "+cash(sum);
    }catch(e){if(active()&&serial===quoteSerial){if(!focusCorrectionField(e.correctionField,e.message,total))total.textContent=e.message;}}finally{calculate.disabled=false;}};
   }catch(e){if(active()&&serial===quoteSerial){if(!focusCorrectionField(e.correctionField,e.message,pricingStatus))quoteHost.replaceChildren(make("p",e.message));}}finally{quoteButton.disabled=false;}
  };
  const save=button("Save draft"),approve=button("Approve accepted quote"),review=button("Review changes");
  approve.dataset.dpApprove="";
  const serviceHost=make("div");optionalServices.insertBefore(serviceHost,mixerPanel);
  let serviceCommercialSaved=!!draft.commercialWrite,commercialReviewRequired=!!(draft.commercialWrite||event.approved||savedMixer&&savedMixer.status!=="Cancelled");
  let serviceEditable=event.canConfigureAlcoholService===true&&(!draft.commercialWrite||!!draft.alcoholService)&&!event.approved&&(!event.mixerUpgrade||event.mixerUpgrade.status==="Cancelled");
  const service=mountAlcoholServiceEditor({host:serviceHost,sessions:event.event.sessions,products:master.options?.recipeProducts||[],recipes:master.options?.recipes||[],initial:draft.alcoholService||event.approved?.alcoholService||null,collectCustom,editable:serviceEditable,onChange:()=>{invalidateQuote();markPending();updateServiceControls();}});
  if(!serviceEditable)serviceHost.append(make("small","Service configuration changes are restricted while existing commercial, mixer or approved records require reconciliation."));
  pickerModel.serviceEditor=service;refreshService=service.refresh;
  function updateServiceControls(){const on=service.enabled();picker.refreshCustomPlacement?.();service.refresh();save.textContent=on?(collectCommercial?"Save service quotation & sync Finance":"Save private service draft"):(collectCommercial?"Save quote & sync Finance":commercialReviewRequired?"Review pricing to save changes":"Save draft");pricingStatus.textContent=collectCommercial?"Classification open · calculate and save the reviewed quotation.":commercialReviewRequired?(event.commercialQuote?"Saved quotation · review pricing for any changes.":"Existing commercial records · review pricing before saving."):"Save private selections first, or review pricing to prepare a quotation. No Finance posting until the quotation is saved.";quoteButton.disabled=on&&!serviceEditable;reviewPricingLink.disabled=quoteButton.disabled;share.disabled=on&&!serviceEditable;let currentSelection;try{currentSelection=collect();}catch{}mixerPanel.hidden=on||(!currentSelection?.alcohol&&!savedMixer);approve.disabled=!canApprove||dirty||!!event.approved?.mixerActivation||!!event.approved?.alcoholService;if(event.approved?.mixerActivation||event.approved?.alcoholService){save.disabled=true;quoteButton.disabled=true;reviewPricingLink.disabled=true;}}
  let approvedCustom=structuredClone(event.approved?.customRecipes||[]);
  review.dataset.menuViewOnly="yes";
  review.onclick=()=>{
   const dialog=make("dialog"),heading=make("h3","Review drinks package changes"),body=make("div"),close=make("button","Close"),accept=make("button","Approve reviewed changes");
   dialog.className="dp-event-dialog";dialog.setAttribute("aria-label","Review drinks package changes");close.type=accept.type="button";
   const current=collect();
   const describe=choice=>{if(!choice)return "Not selected";const p=master.packages.find(p=>p.id===choice.packageId);return [p?.name||choice.packageId,...beverageSummary(choice,master.options?.beverages).map(x=>x.name+": "+x.value),...Object.entries(choice.selected||{}).map(([k,v])=>(p?.groups.find(g=>g.id===k)?.name||k)+": "+v.join(", ")),...(choice.recipeService?[choice.recipeService==="reception"?"Reception only":"Dinner service"]:[]),...(choice.tableWine?["Wine on tables"]:[]),...(choice.mixersRequired?["Mixers included"]:[])].join("\n");};
   const compare=(name,before,after)=>{if(before===after)return;const section=make("section"),grid=make("div");grid.style.display="grid";grid.style.gridTemplateColumns="repeat(2,minmax(0,1fr))";grid.style.gap="6px";for(const [label,value] of [["Previously approved",before],["Proposed",after]]){const cell=make("div"),p=make("p",value||"None");p.style.whiteSpace="pre-wrap";cell.append(make("strong",label),p);grid.append(cell);}section.append(make("h4",name),grid);body.append(section);};
   for(const name of event.event.sessions)compare(name,describe(scope(approvedSelection,name)),describe(scope(current,name)));
   const describeRecipes=rows=>rows.map(r=>r.name+" · "+r.type+"\n"+[...r.ingredients,...r.garnish,...r.glassware].map(c=>(master.options?.recipeProducts?.find(p=>String(p.id)===String(c.id))?.label||c.id)+" "+c.qty+" "+c.unit).join(", ")+"\n"+(r.notes||"")).join("\n\n");
   compare("Event-specific recipes",describeRecipes(approvedCustom),describeRecipes(collectCustom()));
   compare("Non Menu Item Requests",JSON.stringify(approvedSelection?.special||[]),JSON.stringify(current.special||[]));
   if(!body.children.length)body.append(make("p","No package selection or recipe differences detected. Other settings may still require review."));
   body.append(make("p","Approval updates the event package and flags linked POs for review. OPS must confirm recipe servings."));
   close.onclick=()=>dialog.close();accept.onclick=()=>{dialog.close();approve.click();};dialog.append(heading,body,close,accept);(host.closest("#ops-event-workspace")||host).append(dialog);dialog.addEventListener("close",()=>dialog.remove(),{once:true});dialog.showModal();
  };
  const acceptanceCard=make("section"),offline=make("div");acceptanceCard.className="dp-workflow-card";offline.className="ops-work-actions dp-acceptance-actions";acceptanceCard.append(make("h4","Client acceptance & Co-Ordinator approval"),make("p","Record verified agreement for the exact saved quote before approving. Approval releases the accepted package for PO review."),offline);settings.append(acceptanceCard);
  const evidence=make("input");evidence.placeholder="Client agreement reference (email / signed document)";evidence.maxLength=450;evidence.setAttribute("aria-label","Offline client acceptance evidence");
  const recordAcceptance=make("button","Record offline acceptance");recordAcceptance.type="button";
  const showOffline=()=>{
   offline.replaceChildren();
   if(event.commercialQuote){
    offline.append(make("small","Saved quote: "+cash(event.commercialQuote.grossPence)));
    if(service.enabled()){
     if(!event.approved?.alcoholService){
      evidence.maxLength=400;offline.append(make("small","Verify the saved service configuration, selections and quoted charges with the client before recording acceptance."),evidence,recordAcceptance);
      if(event.commercialQuote.rows.length&&event.commercialQuote.rows.every(r=>r.status==="Provisional")){
       const cancel=make("button","Cancel entire provisional service");cancel.type="button";
       cancel.onclick=async()=>{
        if(pending||!active()||dirty)return;
        const reason=window.prompt("Reason for cancelling the complete unapproved alcohol service quotation.");
        if(!reason?.trim()||!window.confirm("Cancel every scope of this provisional service and reverse its unbilled Finance charges? Independent meal packages and existing orders require review."))return;
        pending=true;cancel.disabled=save.disabled=approve.disabled=true;
        try{
         await call(endpoint,"POST",{action:"service-cancel-provisional",expectedRevision:event.revision,masterRevision:master.revision,rows:event.commercialQuote.rows.map(r=>({id:r.id,revision:r.revision})),reason,confirm:true});
         notifyPackageApproval();if(active()){await onApproved();if(active()){status.textContent="Service cancelled. Reopen the editor to refresh the saved configuration.";save.disabled=approve.disabled=true;host.savePackageDraftIfDirty=()=>Promise.reject(Error("Reopen the package editor after cancellation."));}}
        }catch(e){if(active()){status.textContent=e.message;save.disabled=false;updateServiceControls();}}
        finally{pending=false;if(active())cancel.disabled=false;}
       };offline.append(cancel);
      }
     }else offline.append(make("small","Service approved · further changes require an amendment."));
     return;
    }
    offline.append(evidence,recordAcceptance);
    for(const row of event.commercialQuote.rows.filter(r=>r.status==="Provisional")){
     if(row.eventBar)continue;
     const cancel=make("button","Cancel provisional · "+row.package.label);cancel.type="button";
     cancel.onclick=async()=>{
      if(pending||!active())return;
      const reason=window.prompt("Reason for cancelling this unapproved package. Unsaved package edits will be discarded.");
      if(!reason?.trim()||!window.confirm("Cancel this saved provisional package and its unbilled Finance charge?"))return;
      pending=true;cancel.disabled=save.disabled=approve.disabled=true;
      try{
       await call(endpoint,"POST",{action:"commercial-cancel-provisional",expectedRevision:event.revision,masterRevision:master.revision,commercialId:row.id,expectedCommercialRevision:row.revision,reason,confirm:true});
       notifyPackageApproval();if(active()){await onApproved();if(active())status.textContent="Cancelled. Reopen the package editor to refresh the selection.";save.disabled=approve.disabled=true;host.savePackageDraftIfDirty=()=>Promise.reject(Error("Reopen the package editor after cancellation."));}
      }catch(e){if(active())status.textContent=e.message;}
      finally{pending=false;if(active()){cancel.disabled=false;}}
     };
     offline.append(cancel);
    }
   }else offline.append(make("p",event.commercialQuoteError?"Saved quote needs review: "+event.commercialQuoteError:"Save classified pricing before recording client acceptance."));
  };
  showOffline();
  let pending=false,canApprove=!!draft.commercialWrite&&!approved;
  recordAcceptance.onclick=async()=>{
   if(pending||!active())return;
   if(dirty){focusCorrectionField(save,"Save the current quotation before recording acceptance.",status);return;}
   if(!event.commercialQuote){focusCorrectionField(quoteButton,"Save reviewed pricing before recording acceptance.",status);return;}
   if(!evidence.value.trim()){focusCorrectionField(evidence,"Enter the email or signed agreement reference for this exact quoted revision.",status);return;}
   if(!window.confirm(service.enabled()?"Confirm the client accepted this exact saved service configuration, selections, guest counts and quote, and the evidence reference is correct?":"Confirm the client accepted this exact saved quote and the reference is correct?"))return;
   pending=true;recordAcceptance.disabled=true;save.disabled=approve.disabled=true;
   try{const result=await call(endpoint,"POST",{action:"commercial-offline-accept",expectedRevision:event.revision,masterRevision:master.revision,evidence:evidence.value,confirm:true,...(service.enabled()?{confirmService:true}:{}),rows:event.commercialQuote.rows.map(r=>({id:r.id,revision:r.revision}))});if(active())status.textContent=result.status;}
   catch(e){if(active())status.textContent=e.message;}
   finally{pending=false;if(active()){recordAcceptance.disabled=false;save.disabled=false;updateServiceControls();}}
  };
  const run=async(release,propagate=false)=>{
   if(pending||!active()){if(propagate)throw Error("Package editor is busy or unavailable");return false;}
   try{
    const selection=collect();
    if(selection.alcohol&&!selection.alcohol.recipeService&&!release&&!pickerModel.eventBarMode)throw Error("Open Bev Select and choose Dinner service or Reception only for cocktail and mocktail printing.");
    if(service.enabled()&&!release){
     if(!serviceEditable)throw Error("Approved alcohol service changes require an amendment.");
     if(serviceCommercialSaved&&!collectCommercial)throw correctionError("Review commercial pricing before changing a saved service quotation.",quoteButton);
     const serviceTerms=collectCommercial?collectCommercial():undefined;
     pending=true;save.disabled=approve.disabled=true;
     const saved=await call(endpoint,"POST",{selection,customRecipes:collectCustom(),priceOverrides:collectPrices(selection),alcoholService:service.collect(),expectedRevision:event.revision,masterRevision:master.revision,shareWithClient:serviceTerms!==undefined&&share.checked,showPrices:false,...(serviceTerms!==undefined?{commercial:serviceTerms}:{})});
     if(!active())return false;
     event.revision=saved.revision;service.lockEnabled();savedSelection=structuredClone(selection);dirty=false;canApprove=!!saved.commercialSaved;serviceCommercialSaved=!!saved.commercialSaved;host.dataset.packagePending="yes";
     status.textContent=serviceCommercialSaved?"Alcohol service quotation saved · awaiting verified client acceptance and Co-Ordinator approval":"Alcohol service draft saved · no Finance posting or PO release";sync();invalidateQuote();
     const updated=await call(endpoint);if(!active())return false;event.commercialQuote=updated.commercialQuote;event.commercialQuoteError=updated.commercialQuoteError;showOffline();return true;
    }
    const confirmNoAlcohol=!!(!event.approved&&event.packageRows?.some(x=>x.label.includes("Alcohol tier review required"))&&!selection.alcohol);
    if(release){
     if(dirty||!canApprove)throw correctionError("Save classified commercial details first, then obtain client acceptance of the saved quote.",dirty?save:quoteButton);
     const activateMixer=!!savedMixer&&savedMixer.status!=="Cancelled";
     if(activateMixer&&savedMixer.status!=="Client accepted")throw Error("Record client acceptance or cancel the premium mixer quotation before approval.");
     if(!window.confirm(service.enabled()?"Approve the accepted alcohol-service configuration and confirm its Finance charges? Existing linked POs require an amendment first.":activateMixer?"Approve the accepted package and premium mixer quotation? The additional Finance charge will be confirmed. Existing linked POs require an amendment first.":confirmNoAlcohol?"Confirm removal of existing unverified alcohol booking?":"Approve saved packages after client acceptance? Linked POs require review."))return false;
     pending=true;save.disabled=approve.disabled=true;
     const customAlcohol=offer&&selection.alcohol?.packageId===offer.definition.id;
     const customSoft=softOffer&&selection.soft.some(s=>s.packageId===softOffer.definition.id&&(!selection.alcohol||!["Reception","Dinner"].includes(s.session)));
     const customSelected=customAlcohol||customSoft;
     if(customSelected){
      const applicable=[...(customAlcohol?[offer]:[]),...(customSoft?[softOffer]:[])],rates=[];
      for(const config of applicable){const reviewed=event.commercialQuote?.rows.filter(r=>r.package?.label===config.definition.name)||[];
       if(!reviewed.length||reviewed.some(r=>!Number.isFinite(r.package.ratePence)))throw Error("Refresh the reviewed custom quotation before confirming the final price.");
       rates.push(config.definition.name+": "+reviewed.map(r=>"£"+(r.package.ratePence/100).toFixed(2)+" / guest").join(" · "));}
      if(!window.confirm("Confirm the final selected items and reviewed prices? "+rates.join("; ")+". VAT and discounts as shown in the quotation."))return false;
     }
     const result=await call(endpoint,"POST",{action:"approve",expectedRevision:event.revision,masterRevision:master.revision,reviewedSpecial:true,confirmNoAlcohol,...(customSelected?{confirmCustomPrice:true}:{}),...(activateMixer?{activateMixer:true}:{}),...(service.enabled()?{approveService:true}:{})});
     notifyPackageApproval();if(!active())return false;
     canApprove=false;approvedSelection=structuredClone(selection);approvedCustom=collectCustom();host.dataset.packagePending="no";status.textContent=(result.alcoholServiceApproved?"Alcohol service approved. Finance confirmed. OPS must review recipe servings and PO quantities. ":result.mixerActivated?"Packages and premium mixer format approved. Finance confirmed. ":"Packages approved. Finance confirmed. Linked PO requires review. ")+(result.warnings||[]).join(" ");sync();
     await onApproved();if(active())say("Drinks packages approved.",true);return true;
    }
    if(!collectCommercial||propagate&&!commercialReviewRequired){
     if(commercialReviewRequired){
      settings.open=true;quoteButton.scrollIntoView({block:"center"});quoteButton.focus();
      throw correctionError("Existing commercial records need review. Choose Review & classify pricing, then save the quote.",quoteButton);
     }
     pending=true;save.disabled=approve.disabled=true;
     const saved=await call(endpoint,"POST",{action:"save-selection-draft",selection,customRecipes:collectCustom(),priceOverrides:collectPrices(selection),expectedRevision:event.revision,masterRevision:master.revision,shareWithClient:false,showPrices:false});
     if(!active())return false;event.revision=saved.revision;
     savedSelection=structuredClone(selection);dirty=false;canApprove=false;share.checked=false;host.dataset.packagePending="yes";
     status.textContent="Selection saved privately. Review & classify pricing before sharing, acceptance or approval.";sync();invalidateQuote();return true;
    }
    pending=true;save.disabled=approve.disabled=true;
    const saved=await call(endpoint,"POST",{selection,customRecipes:collectCustom(),priceOverrides:collectPrices(selection),commercial:collectCommercial(),expectedRevision:event.revision,masterRevision:master.revision,shareWithClient:share.checked,showPrices:prices.checked});
    if(!active())return false;event.revision=saved.revision;
    savedSelection=structuredClone(selection);dirty=false;host.dataset.packagePending="yes";status.textContent="Package and Finance draft saved · awaiting acceptance";sync();
    invalidateQuote();canApprove=!!saved.commercialSaved;if(saved.commercialSaved){commercialReviewRequired=true;serviceEditable=false;service.lockEnabled();}
    const updated=await call(endpoint);if(!active())return false;event.commercialQuote=updated.commercialQuote;event.commercialQuoteError=updated.commercialQuoteError;savedMixer=updated.mixerUpgrade||null;refreshMixerFormats();renderSavedMixer();showOffline();return true;
   }catch(e){if(active()){const field=e.correctionField||(/DRINKS_CLIENT_ACCEPTANCE_REQUIRED|DRINKS_ACCEPTANCE_REQUIRED|ALCOHOL_SERVICE_ACCEPTANCE_REQUIRED/.test(e.message)?evidence:null);if(!focusCorrectionField(field,e.message,status))errorPopup([e.message,...(e.details||[])].join("\n"),status);}if(propagate)throw e;return false;}
   finally{pending=false;if(active()){save.disabled=false;updateServiceControls();}}
  };
  refreshQuoteControls=updateServiceControls;updateServiceControls();
  actions.append(save,quoteButton,review,approve);save.onclick=()=>run(false);approve.onclick=()=>run(true);
  host.savePackageDraftIfDirty=()=>dirty?run(false,true):Promise.resolve(true);
  if(proposal?.added.length&&!locked)markPending();
 }catch(e){if(active())host.replaceChildren(make("p","Package selection unavailable: "+e.message));}
}


 // Admin-only master editor uses the existing revision-checked API.
export async function mountPackageMaster({host,call,active=()=>true,type="",back,review=false}){
 const doc=host.ownerDocument;
 const make=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const btn=(parent,label,fn)=>{const n=make("button",label);n.type="button";n.onclick=fn;parent.append(n);return n;};
 const field=(parent,label,control)=>{const l=make("label",label);l.append(control);parent.append(l);return control;};
 const input=(parent,label,value,change,type="text",nullable=false)=>{
  const n=make("input");n.type=type;if(type==="checkbox")n.checked=!!value;else n.value=value??"";
  if(type==="number"){n.min="0";n.step="any";}
  n.oninput=()=>change(type==="checkbox"?n.checked:type==="number"?(nullable&&n.value===""?null:Number(n.value)):n.value);
  return field(parent,label,n);
 };
 const select=(parent,label,items,value,change)=>{const n=make("select");for(const [v,t] of items){const o=make("option",t);o.value=v;n.append(o);}n.value=value??"";n.onchange=()=>change(n.value);return field(parent,label,n);};
 host.replaceChildren(make("p","Loading package master…"));
 let data;try{data=await call("/api/drinks-packages");}catch(e){if(active())host.replaceChildren(make("p",e.message));return;}
 if(!active())return;if(!data.canEdit){host.replaceChildren(make("p","Administrator access required."));return;}
 let draft=structuredClone(data.packages),selected=review?"@variants":"",busy=false,dirty=false;
 host.canLeavePackage=()=>!busy&&(!dirty||doc.defaultView.confirm("Discard unsaved package changes?"));
 const changed=()=>{dirty=true;};
 const newId=prefix=>prefix+"-"+crypto.randomUUID().slice(0,12);
 const serviceIds=new Set(["no-drinks","table-only","standard-soft","standard-soft-mixers","soft-drinks-mixers"]);
 const title=make("h2",type==="soft"?"Soft drink packages":"Alcohol packages"),tools=make("div"),cards=make("div"),editor=make("section"),status=make("p");
 tools.className="ops-work-actions";cards.className="drinks-package-gallery";editor.className="raga-package-master-editor";status.setAttribute("role","status");
 host.replaceChildren(title,tools,cards,editor,status);
 if(back)btn(tools,"Back to package preview",()=>{
  if(active()&&!busy&&(!dirty||doc.defaultView.confirm("Discard unsaved package changes?")))back();
 });
 const alcoholMode=type==="alcohol";
 const bases=draft.filter(p=>p.type===(alcoholMode?"alcohol":"soft")&&!serviceIds.has(p.id));
 const template=select(tools,"Start from",[...(!alcoholMode?[["","Blank soft package"]]:[]),...bases.map(p=>[p.id,packageDisplayName(p)])],alcoholMode?"gold":"",()=>{});
 const add=btn(tools,alcoholMode?"+ Create alcohol package":"+ Create soft package",()=>{
  if(busy)return;
  if(draft.length>=30){status.textContent="Maximum 30 package definitions.";return;}
  const source=draft.find(x=>x.id===template.value);
  if(alcoholMode&&!source){status.textContent="Choose an alcohol package to copy.";return;}
  const p=source?structuredClone(source):{type:"soft",price:0,duration:0,minGuests:0,groups:[],included:[],notes:"",mealAddOn:0,tableWineAddOn:0};
  p.id=newId(p.type);p.name=source?source.name.slice(0,66)+" copy":"New soft package";p.enabled=false;
  draft.push(p);selected=p.id;changed();draw();
  status.textContent="New package is disabled until you enable and save it. Review the name, price, choices and serving rates.";
  editor.querySelector("input")?.focus();
 });
 const variants=btn(tools,"Review single variants",()=>{if(!busy){selected="@variants";draw();}});
 const barSettings=btn(tools,"Bar staffing & logistics settings",()=>{if(!busy){selected="@bar-logistics";draw();}});
 const house=type!=="soft"&&draft.some(p=>p.id==="gold"&&p.type==="alcohol")?btn(tools,"House wine settings",()=>{if(!busy){selected="@house";draw();}}):null;
 const save=btn(tools,"Save package master",async()=>{
  if(busy||!active())return;busy=true;save.disabled=add.disabled=true;editor.inert=true;
  try{
   for(const p of draft){
    for(const g of p.groups)if(g.ownChoices){
     if(g.limit!==null&&(!Number.isInteger(g.limit)||g.limit<0||g.limit>g.choices.length))throw Error(p.name+" · "+g.name+" · Check selection limit against available varieties.");
     if(g.formula.method.endsWith("per-guest")&&!(g.formula.servingsPerGuest>0&&g.formula.servingsPerGuest<=20))throw Error(p.name+" · "+g.name+" · Enter a serving rate above 0 and up to 20.");
    }
    if(!p.mixerUpgrades?.length)continue;
    for(const u of p.mixerUpgrades){
     const issue=message=>{throw Error(p.name+" · "+u.format+" · "+message);};
     if(!(u.incrementPence>0))issue("Enter an additional charge of at least £0.01 or disable this format.");
     const seen=new Set();
     for(const row of u.mappings){
      if(!row.ref)issue("Choose a replacement for "+row.label+".");
      if(seen.has(row.ref))issue("Choose a different replacement for "+row.label+". Each mixer needs a unique product.");
      seen.add(row.ref);
     }
    }
    try{normalizeMixerUpgrades(p.mixerUpgrades,p.groups);}
    catch{throw Error(p.name+" · Refresh product mappings and check every regular mixer has a distinct replacement.");}
   }
   const result=await call("/api/drinks-packages","POST",{expectedRevision:data.revision,packages:draft});
   if(!active())return;data.revision=result.revision;dirty=false;status.textContent="Saved. Existing approved package snapshots and issued POs are unchanged.";
   draw();
  }catch(e){if(active())status.textContent=e.message+" — changes have not been saved.";}
  finally{busy=false;save.disabled=add.disabled=false;editor.inert=false;}
 });
 function draw(){
  cards.replaceChildren();editor.replaceChildren();
  for(const p of draft){
   if(legacySoftPackage(p.id)||type&&p.type!==type)continue;
   const card=make("button");card.type="button";card.className="drinks-package-card raga-master-card";card.setAttribute("aria-pressed",String(p.id===selected));card.append(make("strong",packageDisplayName(p)),make("small",(p.type==="alcohol"?"Alcohol":"Soft drinks")+" · "+(p.enabled?"Enabled":"Archived")));card.onclick=()=>{if(!busy){selected=p.id;draw();}};cards.append(card);
  }
  variants.setAttribute("aria-pressed",String(selected==="@variants"));
  barSettings.setAttribute("aria-pressed",String(selected==="@bar-logistics"));
  if(selected==="@bar-logistics"){
   const standard=draft.find(p=>p.id==="silver-soft")||draft.find(p=>p.id==="standard-soft");
   editor.append(make("h3","Event-wide Bar staffing & logistics"),make("p","Applies to client-supplied or Ragasaan packages, including soft drinks except Breakfast. Reception and Dinner share one bar team."));
   if(standard)mountAlcoholLogisticsSettings(editor,standard,changed,"barLogisticsSettings");
   return;
  }
  if(selected==="@variants"){
   const rows=packageVariantReview(draft,data.options.products,type);
   const ready=rows.filter(r=>r.option);
   editor.append(make("h3","Single-variant review"),make("p",ready.length+" matches · "+(rows.length-ready.length)+" need review. Existing mappings stay unchanged. Save package master after applying."));
   const apply=btn(editor,"Apply matches to draft",()=>{
    if(busy||!active())return;
    for(const r of ready)r.choice.ref=r.option.id;
    changed();draw();status.textContent=ready.length+" mappings added to the draft. Save package master to confirm.";
   });
   apply.disabled=!ready.length;
   const grid=make("div"),table=make("table"),header=make("tr");
   grid.className="ops-work-grid";
   for(const title of ["Package","Group","Drink","Product or reason"])header.append(make("th",title));
   table.append(header);
   for(const r of rows){
    const tr=make("tr");
    for(const value of [r.tier,r.group,r.choice.label,r.option?.label||r.reason])tr.append(make("td",value));
    table.append(tr);
   }
   grid.append(table);editor.append(grid);return;
  }
  if(house){
   house.setAttribute("aria-pressed",String(selected==="@house"));
   if(selected==="@house"){
    editor.append(make("h3","House wine settings"),make("p","Choose Gold first, then copy to all tiers or set each separately. Only matching labels are copied. Champagne stays separate from Prosecco. Save package master to apply."));
    const tiers=()=>houseWineTiers(draft,data.options.products);
    btn(editor,"Copy Gold wines to all tiers",()=>{
     try{applyGoldHouseWines(tiers());changed();draw();status.textContent="Copied matching wines to all tiers. Review before saving.";}
     catch(e){status.textContent=e.message;}
    });
    for(const tier of tiers()){
     const fields=make("div");fields.className="dp-dropdown-grid";
     editor.append(make("h4",tier.name),fields);
     for(const row of tier.rows){
      if(!row.choice){fields.append(make("p",row.label+" — review the group in "+tier.name));continue;}
      const control=select(fields,tier.name+" · "+row.label,[["","Unmapped — review required"],...row.options],row.choice.ref,v=>{row.set(v);changed();if(row.choice.label!==row.label)draw();});
      control.style.maxWidth="100%";
     }
    }
    return;
   }
  }
  const p=draft.find(x=>x.id===selected);if(!p)return;
  editor.append(make("h3",packageDisplayName(p)));
  const base=make("div");base.className="ops-work-fields";editor.append(base);
  const update=(o,k)=>v=>{o[k]=v;changed();};
  const name=input(base,"Package name",p.name,update(p,"name"));name.disabled=["no-drinks","table-only","silver-soft","gold-soft"].includes(p.id)||p.type==="alcohol"&&["gold","diamond","platinum"].includes(p.id);
  input(base,"Enabled",p.enabled,update(p,"enabled"),"checkbox");
  if(p.type==="soft"&&!serviceIds.has(p.id))select(base,"Soft drink format",[["","Not specified"],...SOFT_DRINK_FORMATS.map(v=>[v,v])],p.format,v=>{if(v)p.format=v;else delete p.format;changed();});
  if(p.type==="alcohol")base.append(make("p","Regular mixers are automatically included. Choose them from Products in the mixer category."));
  else if(p.id!=="standard-soft-mixers")input(base,"Mixers required by default",p.mixersDefault??false,update(p,"mixersDefault"),"checkbox");
  input(base,"Price per guest ex VAT",p.price,update(p,"price"),"number",serviceIds.has(p.id));
  const duration=input(base,"Duration (minutes)",p.duration,update(p,"duration"),"number");duration.step="1";
  const min=input(base,"Minimum guests",p.minGuests,update(p,"minGuests"),"number");min.step="1";
  input(base,"Breakfast / lunch add-on",p.mealAddOn,update(p,"mealAddOn"),"number");
  input(base,"Table wine add-on",p.tableWineAddOn,update(p,"tableWineAddOn"),"number");
  if(p.type==="alcohol")base.append(make("p","New quotes use the event-wide Bar staffing & logistics settings. Historic package rates are retained."));
  select(base,"Costing method",[["mapped","Mapped products / recipes"],["manual","Manual estimate per guest"]],p.costMethod||"mapped",update(p,"costMethod"));
  input(base,"Manual estimated cost per guest (optional)",p.manualCost,update(p,"manualCost"),"number",true);
  input(base,"Terms / notes",p.notes,update(p,"notes"));
  input(base,"Included extras (semicolon separated)",(p.included||[]).join("; "),v=>{p.included=v.split(";").map(s=>s.trim()).filter(Boolean);changed();});
  if(p.type==="soft"&&!serviceIds.has(p.id))btn(editor,"Duplicate soft package",()=>{
   if(draft.length>=30){status.textContent="Maximum 30 package definitions.";return;}
   const copy=structuredClone(p);copy.id=newId("soft");copy.name=(p.name.slice(0,73)+" copy");copy.enabled=false;draft.push(copy);selected=copy.id;changed();draw();
  });
  if(serviceIds.has(p.id)){editor.append(make("p","Existing service calculation mode is retained."));return;}
  editor.append(make("p","Choose products or recipes directly. Guest wording can be edited without changing the selected item. Session defaults override the general default."));
  const quick=make("div"),groups=make("div");quick.className="ops-work-actions";editor.append(quick,groups);
  const expanded=new Set();
  for(const [id,label] of [["cocktails","Cocktails"],["mocktails","Mocktails"]]){
   if(p.groups.some(g=>g.id===id))continue;
   const create=btn(quick,"+ "+label,()=>{
    const g={id,name:label,kind:"recipe",ownChoices:true,fixed:false,limit:1,choices:[],formula:{method:"shared-per-guest",servingsPerGuest:1}};
    g.choices=packageRecipeOptions(g,data.options.recipes).map(x=>({label:x.label,ref:x.id}));
    p.groups.push(g);expanded.add(id);create.hidden=true;changed();drawGroups();
   });
  }
  editor.append(make("small","Choice count controls the number of varieties. Shared servings per guest are divided across the selected recipes."));

  function drawGroups(){
   groups.replaceChildren();
   for(const g of p.groups){
    const section=make("fieldset"),detail=make("details"),summary=make("summary");
    section.style.cssText="border:1px solid #bc9c56;border-radius:8px;padding:8px;margin:6px 0;min-width:0";
    section.append(make("legend",g.name));groups.append(section);
    const settings=make("div"),extra=make("div");settings.className=extra.className="ops-work-fields";
    section.append(settings,detail);detail.append(summary,extra);detail.open=expanded.has(g.id);
    detail.ontoggle=()=>{if(detail.open)expanded.add(g.id);else expanded.delete(g.id);};
    const own=()=>{g.ownChoices=true;changed();};
    function period(parent,row,individual=false){
     select(parent,individual?"Item service":"Service period",[["",individual?"Use category":"Not specified"],["day","Whole day"],["reception","Reception only"]],row.servicePeriod,v=>{
      if(v)row.servicePeriod=v;else delete row.servicePeriod;
      changed();
     });
    }
    if(p.type==="alcohol"){
     period(settings,g);
     if(timedDrinks(g)){
      const mins=input(settings,"Serving time (minutes)",g.serviceMinutes,v=>{
       if(v===null)delete g.serviceMinutes;else g.serviceMinutes=v;
       changed();
      },"number",true);
      mins.min="1";mins.max="1440";mins.step="1";
      if(p.notes?.includes("Cocktails/mocktails 3 hours."))mins.placeholder="180 (brochure)";
     }
    }
    input(extra,"Category name",g.name,v=>{g.name=v;own();});
    input(extra,"Mixer category",g.mixerGroup??g.id==="mixers",update(g,"mixerGroup"),"checkbox");
    const kind=select(extra,"Item source",[["product","Product Master"],["recipe","Recipe Book"]],g.kind,v=>{g.kind=v;g.choices=[];g.formula={method:"existing-po",servingsPerGuest:null};own();drawGroups();});kind.disabled=g.choices.length>0;
    const effective=effectivePackageGroup(g);
    const mode=g.fixed?"fixed":effective.limit===null?"unlimited":effective.optional?"maximum":"exact";
    const automaticMixer=p.type==="alcohol"&&(g.mixerGroup??g.id==="mixers");
    select(settings,"Choice rule",[["fixed","Include all"],["unlimited","Unlimited"],["maximum","Maximum"],["exact","Exact selection"]],mode,v=>{
     g.fixed=v==="fixed";g.optional=v==="maximum";g.unrestricted=v==="unlimited";
     g.limit=g.fixed||g.unrestricted?null:effective.limit??Math.min(1,g.choices.length);
     own();drawGroups();
    }).disabled=automaticMixer;
    const lim=input(settings,"Selection limit",effective.limit,v=>{g.limit=v;own();},"number",true);
    lim.step="1";lim.max="100";lim.disabled=g.fixed||mode==="unlimited"||automaticMixer;
    const mix=g.kind==="recipe"&&["cocktails","mocktails"].includes(g.id);
    select(settings,"Calculation method",[["existing-po",mix?"Default · 1 per guest":"Existing PO rules"],...(mix?[["shared-per-guest","Shared across recipes"]]:[]),...(g.kind==="recipe"?[["servings-per-guest","Per recipe"]]:[]),["manual-review","Manual review"]],g.formula.method,v=>{
     g.formula.method=v;
     g.formula.servingsPerGuest=v.endsWith("per-guest")?g.formula.servingsPerGuest||1:null;
     own();drawGroups();
    });
    if(g.kind==="recipe"){
     const rate=input(settings,"Servings per guest",g.formula.servingsPerGuest??(mix&&g.formula.method==="existing-po"?1:null),v=>{g.formula.servingsPerGuest=v;own();},"number",true);
     rate.disabled=!g.formula.method.endsWith("per-guest");rate.max="20";
    }
    const options=g.kind==="recipe"?packageRecipeOptions(g,data.options.recipes):data.options.products;
    const list=make("div");list.className="ops-work-grid";detail.append(list);
    const source=g.kind==="recipe"?"Recipe Book":"Products";
    const describe=x=>[x.label,x.category,x.size&&!catalogueKey(x.label).replace(/ /g,"").includes(catalogueKey(x.size).replace(/ /g,""))?x.size:"",g.kind==="product"?"ID "+x.id.slice(8):""].filter(Boolean).join(" · ");
    function choose(current=null){
     if(busy||!active())return;
     const box=make("dialog"),bar=make("div"),results=make("div"),notice=make("p");
     box.setAttribute("aria-label","Choose from "+source);
     box.style.cssText="width:min(620px,94vw);max-height:86vh;overflow:auto;padding:16px;border:1px solid #a88739;border-radius:12px;color:#302911;background:#fffdf7";
     doc.body.append(box);
     box.onclose=()=>box.remove();
     box.oncancel=e=>{if(busy)e.preventDefault();};
     const close=btn(box,"Close",()=>box.close());close.style.float="right";
     box.append(make("h3",g.name+" · "+source),bar);
     bar.className="ops-work-fields";
     const search=input(bar,"Search "+source,"",()=>render(),"search");
     search.placeholder="Name, category or ID";
     const filter=select(bar,"Category",[["","All categories"],...sourceCategories.map(x=>[x,x])],"",()=>render());
     const alias=input(bar,"Guest wording (optional)","",()=>{});
     alias.maxLength=120;alias.placeholder="Use catalogue name";
     notice.setAttribute("role","status");box.append(notice,results);
     results.style.cssText="display:grid;gap:4px;max-height:36vh;overflow:auto";
     function assign(x){
      if(!active()||!section.isConnected)return box.close();
      try{
       selectCatalogueChoice(g,x,current,alias.value);
       own();kind.disabled=true;drawChoices();box.close();
       status.textContent=x.label+" selected. Save package master to confirm.";
      }catch(e){notice.textContent=e.message;}
     }
     function render(){
      const rows=catalogueMatches(options,search.value,filter.value);
      results.replaceChildren();notice.textContent=rows.length>60?"Showing 60 of "+rows.length+". Refine the search.":rows.length+" results";
      for(const x of rows.slice(0,60)){
       const used=g.choices.some(c=>c!==current&&c.ref===x.id);
       const action=btn(results,describe(x)+(used?" · Already added":""),()=>assign(x));
       action.disabled=used;action.style.cssText="text-align:left;padding:8px;white-space:normal;height:auto";
      }
     }
     if(g.kind==="product"){
      const create=make("details"),fields=make("div");fields.className="ops-work-fields";
      create.append(make("summary","+ Create new product"),fields);box.append(create);
      const name=input(fields,"Product name","",()=>{});name.maxLength=120;
      const cat=select(fields,"Product category",[["","Choose category"],...sourceCategories.map(x=>[x,x])],"",()=>{});
      const size=input(fields,"Size per item","",()=>{},"number");
      const unit=select(fields,"Unit",["ml","g","Each"].map(x=>[x,x]),"ml",()=>{});
      const pack=input(fields,"Items per pack",1,()=>{},"number");
      create.ontoggle=()=>{if(create.open){if(!name.value)name.value=search.value.trim();if(!cat.value)cat.value=filter.value;}};
      create.append(make("p","Saves to Products immediately. Price and availability are unconfirmed. Save the package separately."));
      const feedback=make("p");feedback.setAttribute("role","status");
      btn(create,"Create product and select",async()=>{
       if(busy||!active())return;
       busy=true;box.inert=true;
       try{
        const values={name:name.value,category:cat.value,size:Number(size.value),unit:unit.value,pack:Number(pack.value)};
        const trial={...g,choices:g.choices.map(x=>({...x}))};
        selectCatalogueChoice(trial,{id:"product:new",label:values.name},current?trial.choices[g.choices.indexOf(current)]:null,alias.value);
        const x=await createCatalogueProduct(call,values,active);
        if(!active())return box.close();
        options.push(x);render();assign(x);
       }catch(e){feedback.textContent=e.message;}
       finally{busy=false;box.inert=false;}
      });create.append(feedback);
     }
     render();box.showModal();search.focus();
    }
    function drawChoices(){
     summary.textContent="Choose varieties · "+g.choices.length+" available"+(g.ownChoices?" · Custom":"");
     kind.disabled=g.choices.length>0;
     list.replaceChildren();
     const table=make("table"),thead=make("thead"),header=make("tr"),tbody=make("tbody");for(const label of ["Guest wording",source,"Default",...(p.type==="soft"?["Default sessions"]:[]),""]){header.append(make("th",label));}thead.append(header);table.append(thead,tbody);list.append(table);
     for(const c of g.choices){
      const tr=make("tr"),a=make("td"),b=make("td"),d=make("td"),e=make("td");tr.append(a,b,d,e);tbody.append(tr);
      const wording=input(a,"Item",c.label,update(c,"label"));wording.setAttribute("aria-label","Guest wording");
      wording.maxLength=120;
      if(p.type==="alcohol")period(a,c,true);
      const linked=options.find(x=>x.id===c.ref);
      if(linked)b.append(make("span",describe(linked)));
      else b.append(make("small",c.ref?"⚠ Review category":"⚠ Choose an item"));
      btn(b,linked?"Change":"Choose",()=>choose(c)).setAttribute("aria-label",(linked?"Change ":"Choose ")+(c.label||g.name));
      const def=input(d,"Default",c.defaultSelected,update(c,"defaultSelected"),"checkbox");def.disabled=g.fixed;
      if(p.type==="soft"){
       const sessionCell=make("td");tr.insertBefore(sessionCell,e);
       const override=input(sessionCell,"Use session defaults",Array.isArray(c.defaultSessions),v=>{if(v)c.defaultSessions=[];else delete c.defaultSessions;changed();drawChoices();},"checkbox");override.disabled=g.fixed;
       if(Array.isArray(c.defaultSessions)){const sessionInput=input(sessionCell,"Sessions (separate with ;)",c.defaultSessions.join("; "),v=>{c.defaultSessions=[...new Set(v.split(";").map(x=>x.trim()).filter(Boolean))];changed();});sessionInput.disabled=g.fixed;def.disabled=true;}
      }
      btn(e,"Remove",()=>{g.choices.splice(g.choices.indexOf(c),1);own();drawChoices();});
     }
    }
    const sourceCategories=[...new Set(options.map(x=>x.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
    if(mix){
     const types=make("div"),selectedTypes=new Set(),partial=new Set();
     types.className="ops-work-fields";
     detail.insertBefore(types,list);
     for(const category of sourceCategories){
      const matches=options.filter(x=>x.category===category);
      const count=matches.filter(x=>g.choices.some(c=>c.ref===x.id)).length;
      if(count===matches.length)selectedTypes.add(category);
      const toggle=input(types,category+" ("+matches.length+")",count===matches.length,v=>{partial.delete(category);if(v)selectedTypes.add(category);else selectedTypes.delete(category);},"checkbox");
      toggle.indeterminate=count>0&&count<matches.length;if(toggle.indeterminate)partial.add(category);
     }
     const feedback=make("small");
     btn(types,"Use selected recipe categories",()=>{
      const prior=new Map(g.choices.map(c=>[c.ref,c]));
      const choices=options.filter(x=>selectedTypes.has(x.category)||partial.has(x.category)&&prior.has(x.id)).map(x=>prior.get(x.id)||{label:x.label,ref:x.id});
      if(!choices.length||choices.length<(g.limit||0)){feedback.textContent="Choose enough recipes for the selection limit.";return;}
      g.choices=choices;expanded.add(g.id);own();drawGroups();
     });
     types.append(feedback);
    }
    const sourceCategory=select(detail,"Import from catalogue category",[["","Select category"],...sourceCategories.map(x=>[x,x])],"",()=>{});
    btn(detail,"+ Add category items",()=>{if(!sourceCategory.value)return;const existing=new Set(g.choices.map(c=>c.ref));const labels=new Set(g.choices.map(c=>c.label.trim().toLowerCase()));for(const item of options.filter(x=>x.category===sourceCategory.value)){if(existing.has(item.id)||labels.has(item.label.trim().toLowerCase())||g.choices.length>=150)continue;g.choices.push({label:item.label,ref:item.id});existing.add(item.id);labels.add(item.label.trim().toLowerCase());}own();drawChoices();});
    btn(detail,"+ Add from "+source,()=>choose());drawChoices();
    btn(detail,"Remove category",()=>{if(confirm("Remove this category from the next master version? Approved event snapshots are retained.")){p.groups.splice(p.groups.indexOf(g),1);changed();drawGroups();}});
   }
  }
  btn(editor,"+ Add category",()=>{const id=newId("group");expanded.add(id);p.groups.push({id,name:"New category",limit:null,unrestricted:true,fixed:false,kind:"product",choices:[],formula:{method:"existing-po",servingsPerGuest:null}});changed();drawGroups();});
  drawGroups();
  if(p.type==="alcohol"){
   const panel=make("fieldset");panel.append(make("legend","Premium mixer format mapping"),make("p","Regular mixers are included. Configure the replacement products and incremental selling charge for each premium format. Event selection and Finance approval integration are not enabled yet."));
   editor.append(panel);
   const body=make("div");panel.append(body);
   const drawPremium=()=>{
    body.replaceChildren();
    const regular=p.groups.filter(g=>(g.mixerGroup??g.id==="mixers")&&g.kind==="product").flatMap(g=>g.choices.filter(c=>c.label.trim()).map(c=>({groupId:g.id,label:c.label,ref:c.ref})));
    const options=data.options.products.filter(x=>/mixer/i.test(x.category)&&!/juice|soft/i.test(x.category)&&!regular.some(c=>c.ref===x.id));
    for(const format of SOFT_DRINK_FORMATS.filter(x=>x!=="Regular")){
     const section=make("fieldset");section.append(make("legend",format));body.append(section);
     const config=p.mixerUpgrades?.find(u=>u.format===format);
     const enabled=input(section,"Configure format",!!config,v=>{
      p.mixerUpgrades=(p.mixerUpgrades||[]).filter(u=>u.format!==format);
      if(v)p.mixerUpgrades.push({format,priceBasis:"per-guest",incrementPence:0,mappings:regular.map(c=>({groupId:c.groupId,label:c.label,ref:""}))});
      changed();drawPremium();
     },"checkbox");
     enabled.disabled=!regular.length&&!config;
     if(!config)continue;
     const fields=make("div");fields.className="ops-work-fields";section.append(fields);
     select(fields,"Additional charge basis",[["per-guest","Per guest"],["fixed","Fixed event charge"]],config.priceBasis,v=>{config.priceBasis=v;changed();});
     input(fields,"Additional selling charge (£)",config.incrementPence/100,v=>{config.incrementPence=Math.round(v*100);changed();},"number");
     const table=make("table"),head=make("tr"),thead=make("thead"),tbody=make("tbody");
     for(const name of ["Included regular mixer","Premium replacement product"])head.append(make("th",name));
     thead.append(head);table.append(thead,tbody);section.append(table);
     const current=(c)=>config.mappings.find(m=>m.groupId===c.groupId&&m.label.trim()===c.label.trim());
     const valid=config.mappings.length===regular.length&&regular.every(c=>current(c));
     if(!valid)section.append(make("p","Regular mixer choices changed. Rebuild the format mappings and review before saving."));
     btn(section,"Refresh product mappings",()=>{
      config.mappings=regular.map(c=>({groupId:c.groupId,label:c.label,ref:current(c)?.ref||""}));changed();drawPremium();
     });
     for(const c of regular){
      const tr=make("tr"),name=make("td",c.label),cell=make("td");tr.append(name,cell);tbody.append(tr);
      const existing=current(c);
      const choices=[["","Choose replacement"],...options.filter(x=>x.id!==c.ref).map(x=>[x.id,x.label])];
      if(existing?.ref&&!choices.some(x=>x[0]===existing.ref))choices.push([existing.ref,"Existing mapping — review required"]);
      select(cell,"Replacement",choices,existing?.ref,v=>{
       config.mappings=regular.map(r=>({groupId:r.groupId,label:r.label.trim(),ref:r===c?v:current(r)?.ref||""}));
       changed();
      });
     }
    }
   };
   btn(panel,"Refresh included mixer list",drawPremium);drawPremium();
  }
 }
 draw();
}
