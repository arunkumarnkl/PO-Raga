import {routineSaveMessage,saveNotice,errorPopup} from "./save-notice.mjs";
import {renderDishGrid} from "./food-recipe-ui.mjs";
// Unified Menu Studio master editor: same login, database, CSRF and role matrix as PO-Raga.
// No calls to the old Menu Studio Worker; existing data stays untouched until migration.
export function mountMenuMaster({call,allowed,$,openPermissions}){
 const list=$("admin-menu-list"),form=$("admin-menu-form"),status=$("admin-menu-status");
 const settingsSelect=$("admin-menu-settings-key"),settingsJson=$("admin-menu-settings-json"),settingsStatus=$("admin-menu-settings-status");
 let dishes=[],editing=null,revision=0,sections=[],writesEnabled=false,settingsEpoch=0,loadedKey="",settingsReady=false,settingsBusy=false;
 const el=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=String(value);return n;};
 const notice=(target,value)=>{if(routineSaveMessage(value)){saveNotice(target);return;}target.textContent=String(value||"");};
 const csv=value=>String(value||"").split(/[,;\n]/).map(x=>x.trim()).filter(Boolean);
 const permission=(feature,action="view")=>!!allowed(feature,action);
 const closeDish=()=>{editing=null;form.reset();form.hidden=true;};
 function editDish(dish=null){
  editing=dish;form.reset();form.hidden=false;
  $("admin-menu-form-title").textContent=dish?"Edit · "+dish.name:"Add menu dish";
  for(const name of ["name","category","subcategory","desc","dietaryType","otherDietaryDetails"])
   form.elements.namedItem(name).value=dish?.[name]??(name==="dietaryType"?"not_specified":"");
  for(const name of ["allergens","mayContain","additionalDietaryLabels"])
   form.elements.namedItem(name).value=(dish?.[name]||[]).join(", ");
  form.scrollIntoView({behavior:"smooth",block:"nearest"});
 }
 function draw(){
  list.replaceChildren();
  if(!permission("menuMaster")){list.append(el("p","Access restricted by role permissions."));return;}
  if(!dishes.length){const p=el("p","No imported Menu Studio dishes in this database yet.");p.className="po-hint";p.style.padding="12px";list.append(p);return;}
  list.append(renderDishGrid(dishes,{canEdit:writesEnabled&&permission("menuMaster","edit"),canDelete:writesEnabled&&permission("menuMaster","delete"),onSave:async(d,dish)=>{
   await call("/api/menu/admin/dishes/"+encodeURIComponent(d.id),"PATCH",{expectedRevision:d.revision,dish});notice(status,"Dish saved.");await loadDishes();
  },onDelete:async d=>{
   await call("/api/menu/admin/dishes/"+encodeURIComponent(d.id),"DELETE",{expectedRevision:d.revision});notice(status,"Dish archived.");await loadDishes();
  }}));
 }
 let dishLoadEpoch=0;
 async function loadDishes(){
  const ticket=++dishLoadEpoch;dishes=[];
  if(!permission("menuMaster")){draw();return;}
  const q=encodeURIComponent($("admin-menu-search").value.trim()),fresh=[];
  try{
   list.textContent="Loading Dish Master…";
   for(let offset=0;offset<=10000;offset+=100){
    const result=await call("/api/menu/admin/dishes?q="+q+"&limit=100&offset="+offset);
    if(ticket!==dishLoadEpoch||!permission("menuMaster"))return;
    const part=result.dishes||[];fresh.push(...part);
    if(part.length<100){dishes=fresh;draw();return;}
   }
   throw Error("Dish result exceeds supported limit; narrow search before editing.");
  }catch(e){if(ticket===dishLoadEpoch){dishes=[];list.textContent="Dish Master unavailable — refresh or narrow the search.";errorPopup("Dish database: "+e.message,status);}}
 }
 function syncSettingsSave(){
  const section=sections.find(x=>x.key===loadedKey);
  let valid=false;try{const value=JSON.parse(settingsJson.value);valid=!!value&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length>0;}catch{}
  $("admin-menu-settings-save").disabled=!settingsReady||settingsBusy||!section?.canEdit||!valid||settingsSelect.value!==loadedKey;
 }
 function renderSimpleSettings(data,editable){
  const host=$("admin-menu-settings-fields");host.replaceChildren();
  if(!data||typeof data!=="object"||Array.isArray(data)||!Object.keys(data).length){
   const empty=el("p","No stored configuration. Import the verified original section using the advanced editor below. No defaults have been invented or applied.");empty.className="po-hint ms-setting-empty";host.append(empty);return;
  }
  const format=key=>String(key).replace(/([A-Z])/g," $1").replace(/[-_]/g," ").replace(/^./,c=>c.toUpperCase());
  function draw(parent,obj,path=[]){
   for(const [key,value] of Object.entries(obj)){
    const keys=[...path,key];
    if(value&&typeof value==="object"&&!Array.isArray(value)){
     const group=el("fieldset");group.className="ms-setting-group";group.append(el("legend",format(key)));draw(group,value,keys);parent.append(group);continue;
    }
    const label=el("label");label.append(el("span",format(key)));
    const structured=Array.isArray(value)||value===null;
    const input=el(structured?"textarea":"input");input.disabled=!editable;
    if(structured){input.rows=Array.isArray(value)&&value.length>4?5:2;input.value=JSON.stringify(value,null,2);}
    else if(typeof value==="boolean"){input.type="checkbox";input.checked=value;}
    else{input.type=typeof value==="number"?"number":"text";input.value=String(value);if(input.type==="number")input.step="any";}
    input.addEventListener("change",()=>{
     try{
      const next=JSON.parse(settingsJson.value);let target=next;for(const part of keys.slice(0,-1)){if(!Object.hasOwn(target,part))throw Error("Field no longer exists; reload configuration.");target=target[part];}
      const last=keys.at(-1);if(!Object.hasOwn(target,last))throw Error("Field no longer exists; reload configuration.");
      const val=structured?JSON.parse(input.value):typeof value==="boolean"?input.checked:typeof value==="number"?Number(input.value):input.value;
      if(Array.isArray(value)&&!Array.isArray(val))throw Error("Expected an array.");
      if(typeof value==="number"&&(input.value.trim()===""||!Number.isFinite(val)))throw Error("Enter a valid number.");
      Object.defineProperty(target,last,{value:val,enumerable:true,writable:true,configurable:true});settingsJson.value=JSON.stringify(next,null,2);input.setCustomValidity("");syncSettingsSave();
     }catch(e){input.setCustomValidity(e.message);input.reportValidity();$("admin-menu-settings-save").disabled=true;}
    });label.append(input);parent.append(label);
   }
  }
  draw(host,data);
 }
 function paintSectionNav(){
  const nav=$("admin-menu-settings-nav");nav.replaceChildren();
  for(const section of sections){const b=el("button",section.label);b.type="button";b.className="secondary";b.setAttribute("aria-pressed",String(section.key===settingsSelect.value));b.onclick=()=>{if(settingsBusy)return;settingsSelect.value=section.key;void loadSettings();};nav.append(b);}
 }
 async function loadSettings(){
  const ticket=++settingsEpoch,key=settingsSelect.value,section=sections.find(x=>x.key===key);
  settingsReady=false;loadedKey="";settingsJson.value="";settingsJson.disabled=true;revision=0;syncSettingsSave();paintSectionNav();
  $("admin-menu-settings-fields").replaceChildren();notice(settingsStatus,"Loading configuration…");
  if(!section){notice(settingsStatus,"No accessible configuration section.");return;}
  $("admin-menu-settings-summary").textContent=section.label+(section.canEdit?" · editable":" · view only");
  try{
   const data=await call("/api/menu/admin/settings?key="+encodeURIComponent(key));
   if(ticket!==settingsEpoch||settingsSelect.value!==key)return;
   revision=data.revision;loadedKey=key;settingsReady=true;settingsJson.disabled=!section.canEdit;
   settingsJson.value=JSON.stringify(data.value??{},null,2);renderSimpleSettings(data.value,section.canEdit);
   notice(settingsStatus,data.value===null?"Not imported — original configuration required.":"Loaded revision "+revision);
   syncSettingsSave();
  }catch(e){if(ticket===settingsEpoch)errorPopup(e,settingsStatus);}
 }
 async function loadSections(){
  const prior=settingsSelect.value;settingsReady=false;loadedKey="";syncSettingsSave();
  try{
   const data=await call("/api/menu/admin/settings");sections=data.sections||[];settingsSelect.replaceChildren();
   for(const s of sections){const o=el("option",s.label);o.value=s.key;settingsSelect.append(o);}
   if(sections.some(s=>s.key===prior))settingsSelect.value=prior;
   settingsSelect.disabled=!sections.length;
   if(sections.length)await loadSettings();
   else{paintSectionNav();notice(settingsStatus,"This account has no Menu Studio settings permission.");}
  }catch(e){errorPopup(e,settingsStatus);}
 }
 async function loadOverview(){
  const root=$("admin-menu-overview");root.replaceChildren();
  if(!permission("menuAdmin")){root.append(el("span","Menu Studio permissions follow the unified role matrix."));return;}
  try{
   const r=await call("/api/menu/admin/overview");
   writesEnabled=r.writesEnabled===true;
   $("admin-menu-new").hidden=!writesEnabled||!permission("menuMaster","add");
   draw();
   if(!writesEnabled)root.append(el("span","Master editing disabled until integrated menu workflow is verified"));
   for(const [label,n] of [["Dishes",r.counts?.dishes||0],["Settings",r.counts?.settings||0],["Events",r.counts?.events||0]])root.append(el("span",label+": "+n));
   if(r.migrated===false)root.append(el("span","Historical Menu Studio migration pending"));
  }catch(e){root.append(el("span","Menu D1 not ready: "+e.message));}
 }
 $("admin-menu-refresh").addEventListener("click",loadDishes);
 $("admin-menu-search").addEventListener("change",loadDishes);
 $("admin-menu-new").addEventListener("click",()=>{if(writesEnabled&&permission("menuMaster","add"))editDish();});
 $("admin-menu-cancel").addEventListener("click",closeDish);
 form.addEventListener("submit",async e=>{
  e.preventDefault();if(!writesEnabled||!permission("menuMaster",editing?"edit":"add"))return;
  const value=name=>form.elements.namedItem(name).value;
  const dish={...(editing||{}),name:value("name"),category:value("category"),subcategory:value("subcategory"),desc:value("desc"),
   dietaryType:value("dietaryType"),allergens:csv(value("allergens")),mayContain:csv(value("mayContain")),
   additionalDietaryLabels:csv(value("additionalDietaryLabels")),otherDietaryDetails:value("otherDietaryDetails")};
  const save=$("admin-menu-save");save.disabled=true;
  try{
   if(editing)await call("/api/menu/admin/dishes/"+encodeURIComponent(editing.id),"PATCH",{expectedRevision:editing.revision,dish});
   else await call("/api/menu/admin/dishes","POST",{dish});
   closeDish();notice(status,"Dish saved to unified master.");await Promise.all([loadDishes(),loadOverview()]);
  }catch(err){errorPopup(err,status);}finally{save.disabled=false;}
 });
 settingsSelect.addEventListener("change",()=>{if(!settingsBusy)void loadSettings();});
 settingsJson.addEventListener("input",syncSettingsSave);
 settingsJson.addEventListener("change",()=>{try{renderSimpleSettings(JSON.parse(settingsJson.value),!settingsJson.disabled);}catch{}syncSettingsSave();});
 $("admin-menu-settings-reload").addEventListener("click",()=>{if(!settingsBusy)void loadSettings();});
 $("admin-menu-settings-save").addEventListener("click",async()=>{
  const key=settingsSelect.value,section=sections.find(x=>x.key===key);
  if(!section?.canEdit||!settingsReady||settingsBusy||loadedKey!==key||$("admin-menu-settings-fields").querySelector(":invalid"))return;
  let value;try{value=JSON.parse(settingsJson.value);}catch{notice(settingsStatus,"Invalid JSON. Check commas and quotation marks.");return;}
  if(!value||Array.isArray(value)||typeof value!=="object"||!Object.keys(value).length){notice(settingsStatus,"Configuration must be a non-empty JSON object.");return;}
  if(revision===0&&!window.confirm("Import this verified configuration into the unified database?"))return;
  settingsBusy=true;settingsSelect.disabled=true;$("admin-menu-settings-reload").disabled=true;settingsJson.disabled=true;syncSettingsSave();
  try{
   await call("/api/menu/admin/settings?key="+encodeURIComponent(key),"PATCH",{value,expectedRevision:revision});
   notice(settingsStatus,"Configuration saved to unified D1.");await Promise.all([loadSettings(),loadOverview()]);
  }catch(err){errorPopup(err,settingsStatus);}finally{settingsBusy=false;settingsSelect.disabled=!sections.length;$("admin-menu-settings-reload").disabled=false;settingsJson.disabled=!settingsReady||!sections.find(x=>x.key===loadedKey)?.canEdit;syncSettingsSave();}
 });
 $("admin-menu-role-permissions").addEventListener("click",openPermissions);
 $("admin-food-card-open").addEventListener("click",()=>{$("open-food-recipes")?.click();});
 async function loadFoodCards(){
  const host=$("admin-food-card-list");host.textContent="Loading menu cards…";$("admin-food-card-open").hidden=!permission("recipeBook");
  try{const r=await call("/api/menu/food-collections"),table=el("table"),head=el("thead"),hr=el("tr"),body=el("tbody");
   for(const title of ["Menu","Type","Dishes","Requires review"]){const th=el("th",title);th.scope="col";hr.append(th);}head.append(hr);table.append(head,body);
   for(const menu of r.menus||[]){const tr=el("tr");for(const value of [menu.title,menu.menuType||"",menu.dishes?.length||0,menu.code?(menu.dishes||[]).filter(d=>!d.dishId||!["Exact Match","Admin confirmed"].includes(d.matchStatus)).length:"—"])tr.append(el("td",value));body.append(tr);}
   host.replaceChildren(el("p",(r.menus||[]).length+" menu cards linked to the central dish master."),table);
  }catch(e){host.textContent="Unable to load menu cards: "+e.message;}
 }
 return {async open(tab="menustudio"){
  if(tab==="foodmenus"){await loadFoodCards();return;}
  if(tab==="menuconfig"){await loadSections();return;}
  $("admin-menu-new").hidden=true;form.hidden=true;
  $("admin-menu-dishes-panel").hidden=!permission("menuMaster");
  await Promise.allSettled([loadDishes(),loadOverview()]);
 }};
}
