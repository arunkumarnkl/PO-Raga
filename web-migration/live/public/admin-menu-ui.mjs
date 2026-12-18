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
 const gridToolbar=$("admin-menu-grid-toolbar");
 const setRowEditing=active=>{for(const id of ["admin-menu-search","admin-menu-refresh","admin-menu-new"])$(id).disabled=active;};
 function draw(){
  setRowEditing(false);gridToolbar.replaceChildren();list.replaceChildren();
  if(!permission("menuMaster")){list.append(el("p","Access restricted by role permissions."));return;}
  if(!dishes.length){const p=el("p","No imported Menu Studio dishes in this database yet.");p.className="po-hint";p.style.padding="12px";list.append(p);return;}
  list.append(renderDishGrid(dishes,{toolbarHost:gridToolbar,onEditing:setRowEditing,canEdit:writesEnabled&&permission("menuMaster","edit"),canDelete:writesEnabled&&permission("menuMaster","delete"),onSave:async(d,dish)=>{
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
   setRowEditing(false);gridToolbar.replaceChildren();list.textContent="Loading Dish Master…";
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
  let valid=false;try{const value=JSON.parse(settingsJson.value);valid=!!value&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length>0&&validOriginalSettings(loadedKey,value);}catch{}
  $("admin-menu-settings-save").disabled=!settingsReady||settingsBusy||!section?.canEdit||!valid||settingsSelect.value!==loadedKey;
 }
 // Option vocabularies transcribed from Menustudio/security/review-only-security-worker.js.
 const printFormats=["a4","a4-live","half-a4","a8-grid","foldtags-grid","a6-grid","canape-grid"];
 const formatLabels={"a4":"A4 Buffet","a4-live":"Live Station A4","half-a4":"Table Menu Card","a8-grid":"A8 Tags","foldtags-grid":"FoldTags","a6-grid":"A6 Tags","canape-grid":"Canapé Labels"};
 const choiceOptions={serviceModes:["Buffet","Regular Buffet","Thali","Plated Service","Buffet-Selective","Bowl Food","Canapé","Live Station","Other"],mealSessions:["Breakfast","Lunch","Dinner","HI Tea","Late Night Snack"],menuCategories:["Starter","Main Course","Dessert","Canapé","Live Station","Other"],printFormats};
 const mealOptions={breakfast:["Buffet"],lunch:["Buffet","Regular Buffet","Thali","Plated Service"],dinner:["Plated Service","Buffet-Selective","Buffet","Thali","Bowl Food"],"hi-tea":["Buffet"],"late-night":["Other"]};
 const courseOptions={Starter:["Plated Service","Buffet"],"Main Course":["Plated Service","Buffet","Bowl Food"],Dessert:["Plated Service","Buffet"]};
 const categoryOptions={"Canapé":["canape-grid","a8-grid","foldtags-grid"],"Live Station":["a4-live"],Starter:["half-a4","a4","a8-grid","a6-grid","canape-grid","foldtags-grid"],"Main Course":["half-a4","a4","a8-grid","a6-grid","canape-grid","foldtags-grid"],Dessert:["half-a4","a4","a8-grid","a6-grid","canape-grid","foldtags-grid"],Other:["half-a4","a4","a8-grid","a6-grid","canape-grid","foldtags-grid"]};
 const printOptions={dinnerPlated:["half-a4","a4"],dinnerCanape:["canape-grid","a8-grid","a6-grid"],selectivePlated:["half-a4","a4"],selectiveBuffet:["a4","half-a4"],dinnerBuffet:["a4","half-a4"],liveStation:["a4-live","a4"],a4Companions:["a8-grid","canape-grid","foldtags-grid","a6-grid"]};
 const originalSections=[["meal-defaults","Print Rules · Meal defaults"],["a4-text-fit","Print Rules · A4 text fit"],["choices","Print Rules · Shared options"],["printing-rules","Print Rules · Dish routing"],["client-formats","Print Rules · Client formats"],["workspace-mode","Workspace"],["dietary-logo-rules","Dietary Logos"],["branding","Company logo"],["feedback-qr","Guest feedback QR"],["feedback-copy","Guest feedback wording"]];
 const sectionLabels=new Map(originalSections);
 function validOriginalSettings(key,value){
  const enabled=(part,options)=>Array.isArray(part?.enabled)&&part.enabled.length>0&&part.enabled.every(v=>options.includes(v))&&part.enabled.includes(part.default);
  if(key==="choices")return Object.entries(choiceOptions).every(([k,opts])=>enabled(value[k],opts));
  if(key==="meal-defaults")return Object.entries(mealOptions).every(([k,opts])=>{const m=value[k];return !!m&&opts.includes(m.service)&&(!m.enabledServices||Array.isArray(m.enabledServices)&&m.enabledServices.includes(m.service)&&m.enabledServices.every(v=>opts.includes(v)))&&Array.isArray(m.formats)&&m.formats.length>0&&m.formats.every(v=>printFormats.includes(v))&&Object.entries(m.courses||{}).every(([course,part])=>courseOptions[course]&&enabled(part,courseOptions[course]))&&Object.entries(m.categoryFormats||{}).every(([course,formats])=>categoryOptions[course]&&Array.isArray(formats)&&formats.length>0&&formats.every(v=>categoryOptions[course].includes(v)));});
  if(key==="printing-rules")return Object.entries(printOptions).every(([k,opts])=>["dinnerCanape","a4Companions"].includes(k)?Array.isArray(value[k])&&(k!=="dinnerCanape"||value[k].length>0)&&value[k].every(v=>opts.includes(v)):opts.includes(value[k]));
  if(key==="client-formats"&&Array.isArray(value.formats))return value.formats.length>0&&value.formats.every(v=>["a4","a6-grid","a4-live","half-a4"].includes(v));
  if(key==="a4-text-fit")return ["shrink","largest"].includes(value.buffet)&&["shrink","largest"].includes(value.live)&&[110,120,130,140,150].includes(Number(value.cap));
  if(key==="workspace-mode")return ["current","wizard","board"].includes(value.mode);
  if(["branding","feedback-qr"].includes(key))return typeof value.image==="string";
  if(key==="feedback-copy")return typeof value.title==="string"&&!!value.title.trim()&&value.title.length<=120&&typeof value.message==="string"&&!!value.message.trim()&&value.message.length<=700;
  return true;
 }
 function renderOriginalControls(host,data,editable,key){
  const clone=structuredClone(data),label=v=>formatLabels[v]||String(v).replace(/([a-z])([A-Z])/g,"$1 $2").replace(/^./,c=>c.toUpperCase());
  const sync=()=>{settingsJson.value=JSON.stringify(clone,null,2);syncSettingsSave();};
  const group=(parent,title)=>{const f=el("fieldset");f.className="ms-setting-group";f.append(el("legend",title));parent.append(f);return f;};
  const select=(parent,title,options,value,change)=>{const l=el("label",title),s=el("select");for(const v of [...new Set([...options,...(value==null?[]:[value])])])s.append(new Option(label(v),v));s.value=String(value??"");s.disabled=!editable;s.onchange=()=>{change(s.value);sync();};l.append(s);parent.append(l);return s;};
  const checks=(parent,title,options,values,change)=>{const f=group(parent,title),selected=new Set(values||[]);for(const v of [...new Set([...options,...selected])]){const l=el("label"),box=el("input");box.type="checkbox";box.value=v;box.checked=selected.has(v);box.disabled=!editable;box.onchange=()=>{if(box.checked)selected.add(v);else selected.delete(v);change([...selected]);sync();};l.append(box,document.createTextNode(" "+label(v)));f.append(l);}return f;};
  const imageControl=(parent,title,k,max)=>{const g=group(parent,title),preview=el("img");preview.alt=title;preview.style.cssText="max-width:180px;max-height:130px;object-fit:contain";const show=()=>{const v=clone[k];preview.hidden=!(typeof v==="string"&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v));if(!preview.hidden)preview.src=v;else preview.removeAttribute("src");};show();const file=el("input");file.type="file";file.accept="image/png,image/jpeg,image/webp";file.disabled=!editable;file.setAttribute("aria-label",title+" upload");file.onchange=async()=>{const selected=file.files?.[0];if(!selected)return;if(selected.size>max||!["image/png","image/jpeg","image/webp"].includes(selected.type)){notice(settingsStatus,"Choose a PNG, JPEG or WebP below "+Math.floor(max/1000)+" KB.");file.value="";return;}const reader=new FileReader();reader.onload=()=>{if(!host.contains(file)||settingsSelect.value!==key)return;clone[k]=String(reader.result);show();sync();};reader.readAsDataURL(selected);};const reset=el("button","Remove / use default");reset.type="button";reset.disabled=!editable;reset.onclick=()=>{clone[k]="";file.value="";show();sync();};g.append(preview,file,reset);};
  if(key==="branding"||key==="feedback-qr"){imageControl(host,key==="branding"?"Company logo":"Official guest feedback QR","image",150000);return true;}
  if(key==="feedback-copy"){for(const [k,title,max] of [["title","Feedback heading",120],["message","Feedback message",700]]){const l=el("label",title),input=el(k==="message"?"textarea":"input");input.maxLength=max;input.value=clone[k]||"";input.disabled=!editable;input.oninput=()=>{clone[k]=input.value;sync();};l.append(input);host.append(l);}return true;}
  if(key==="choices"){
   for(const [name,options] of Object.entries(choiceOptions)){const part=clone[name];if(!part||!Array.isArray(part.enabled))continue;const f=group(host,label(name));checks(f,"Enabled options",options,part.enabled,v=>{part.enabled=v;});select(f,"Default choice",options,part.default,v=>{part.default=v;});}return true;
  }
  if(key==="meal-defaults"){
   const picker=el("select"),panels=new Map();for(const name of Object.keys(mealOptions))if(clone[name])picker.append(new Option(label(name.replace(/-/g," ")),name));picker.setAttribute("aria-label","Meal session");host.append(picker);
   for(const name of Object.keys(mealOptions)){const m=clone[name];if(!m)continue;const f=group(host,label(name.replace(/-/g," ")));panels.set(name,f);
    checks(f,"Available service styles",mealOptions[name],m.enabledServices||mealOptions[name],v=>{m.enabledServices=v;});
    select(f,"Default service",mealOptions[name],m.service,v=>{m.service=v;m.group=["Plated Service","Buffet-Selective"].includes(v)?"course":"single";});
    checks(f,"Print formats",printFormats,m.formats,v=>{m.formats=v;});
    for(const [course,options] of Object.entries(courseOptions)){const part=m.courses?.[course];if(!part)continue;const g=group(f,course);checks(g,"Allowed service styles",options,part.enabled,v=>{part.enabled=v;});select(g,"Default service",options,part.default,v=>{part.default=v;});}
    const categories=el("details");categories.append(el("summary","Category-wise print defaults"));f.append(categories);for(const [course,options] of Object.entries(categoryOptions)){const g=group(categories,course),toggle=el("input");toggle.type="checkbox";toggle.checked=Array.isArray(m.categoryFormats?.[course]);toggle.disabled=!editable;const l=el("label");l.append(toggle,document.createTextNode(" Override automatic defaults"));g.append(l);const controls=checks(g,"Formats",options,m.categoryFormats?.[course]||[],v=>{m.categoryFormats??={};if(toggle.checked)m.categoryFormats[course]=v;});controls.hidden=!toggle.checked;toggle.onchange=()=>{m.categoryFormats??={};if(toggle.checked)m.categoryFormats[course]=[...controls.querySelectorAll("input")].flatMap(n=>n.checked?[n.value]:[]);else delete m.categoryFormats[course];controls.hidden=!toggle.checked;sync();};}
   }const show=()=>{for(const [name,f] of panels)f.hidden=name!==picker.value;};picker.onchange=show;show();return true;
  }
  if(key==="printing-rules"){
   for(const [name,options] of Object.entries(printOptions)){if(!Object.hasOwn(clone,name))continue;const f=group(host,label(name));if(Array.isArray(clone[name]))checks(f,"Print formats",options,clone[name],v=>{clone[name]=v;});else select(f,"Print format",options,clone[name],v=>{clone[name]=v;});}return true;
  }
  if(key==="a4-text-fit"){for(const name of ["buffet","live"])if(Object.hasOwn(clone,name))select(host,name==="live"?"Live Station A4":"Buffet A4",["shrink","largest"],clone[name],v=>{clone[name]=v;});if(Object.hasOwn(clone,"cap"))select(host,"Maximum enlargement (%)",[110,120,130,140,150],clone.cap,v=>{clone.cap=Number(v);});return true;}
  if(key==="workspace-mode"&&Object.hasOwn(clone,"mode")){select(host,"Staff workspace layout",["current","wizard","board"],clone.mode,v=>{clone.mode=v;});return true;}
  if(key==="client-formats"&&Array.isArray(clone.formats)){checks(host,"Allowed client formats",["a4","a6-grid","a4-live","half-a4"],clone.formats,v=>{clone.formats=v;});return true;}
  if(key==="dietary-logo-rules"){
   if(typeof clone.enabled==="boolean"){const l=el("label"," Print dietary logos"),box=el("input");box.type="checkbox";box.checked=clone.enabled;box.disabled=!editable;box.onchange=()=>{clone.enabled=box.checked;sync();};l.prepend(box);host.append(l);}
   for(const [k,title] of [["regularStyle","Full-size badge style"],["smallStyle","Small-label badge style"]])if(Object.hasOwn(clone,k))select(host,title,["circle","outline"],clone[k],v=>{clone[k]=v;});
   for(const [k,title,lo,hi] of [["regularMm","Full-size badge (mm)",6,10],["smallMm","Small-label badge (mm)",5,8]])if(Object.hasOwn(clone,k))select(host,title,Array.from({length:hi-lo+1},(_,i)=>lo+i),clone[k],v=>{clone[k]=Number(v);});
   for(const [k,title] of [["veganImage","Vegan"],["vegetarianImage","Vegetarian"]])imageControl(host,title+" replacement",k,50000);return true;
  }
  return false;
 }
 function renderSimpleSettings(data,editable){
  const host=$("admin-menu-settings-fields");host.replaceChildren();
  if(!data||typeof data!=="object"||Array.isArray(data)||!Object.keys(data).length){
   const empty=el("p","No stored configuration. Import the verified original section using the advanced editor below. No defaults have been invented or applied.");empty.className="po-hint ms-setting-empty";host.append(empty);return;
  }
  if(renderOriginalControls(host,data,editable,settingsSelect.value)){if(!host.querySelector("input,select"))host.append(el("p","The stored section does not match the original control schema. Review its existing configuration before editing."));return;}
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
   const starting=data.value??(["branding","feedback-qr"].includes(key)?{image:""}:key==="feedback-copy"?{title:"We Value Your Feedback",message:"Thank you for celebrating with us. Please scan the QR code below to share your experience."}:null);
   settingsJson.value=JSON.stringify(starting??{},null,2);renderSimpleSettings(starting,section.canEdit);
   notice(settingsStatus,data.value===null?"Not imported — original configuration required.":"Loaded revision "+revision);
   syncSettingsSave();
  }catch(e){if(ticket===settingsEpoch)errorPopup(e,settingsStatus);}
 }
 async function loadSections(){
  const prior=settingsSelect.value;settingsReady=false;loadedKey="";syncSettingsSave();
  try{
   const data=await call("/api/menu/admin/settings");sections=(data.sections||[]).filter(s=>sectionLabels.has(s.key)).sort((a,b)=>originalSections.findIndex(x=>x[0]===a.key)-originalSections.findIndex(x=>x[0]===b.key)).map(s=>({...s,label:sectionLabels.get(s.key)}));settingsSelect.replaceChildren();
   for(const s of sections){const o=el("option",s.label);o.value=s.key;settingsSelect.append(o);}
   if(sections.some(s=>s.key===prior))settingsSelect.value=prior;
   settingsSelect.disabled=!sections.length;
   if(sections.length)await loadSettings();
   else{paintSectionNav();notice(settingsStatus,"This account has no Menu Studio settings permission.");}
  }catch(e){errorPopup(e,settingsStatus);}
 }
 let startMasterDish=false;
 document.addEventListener("ops:new-master-dish",()=>{startMasterDish=true;});
 async function loadOverview(){
  const root=$("admin-menu-overview");root.replaceChildren();
  if(!permission("menuAdmin")){root.append(el("span","Menu Studio permissions follow the unified role matrix."));return;}
  try{
   const r=await call("/api/menu/admin/overview");
   writesEnabled=r.writesEnabled===true;
   $("admin-menu-new").hidden=!writesEnabled||!permission("menuMaster","add");
   if(startMasterDish){startMasterDish=false;if(!$("admin-menu-new").hidden)$("admin-menu-new").click();}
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
  $("admin-menu-new").hidden=true;form.hidden=true;setRowEditing(false);
  $("admin-menu-dishes-panel").hidden=!permission("menuMaster");
  await Promise.allSettled([loadDishes(),loadOverview()]);
 }};
}
