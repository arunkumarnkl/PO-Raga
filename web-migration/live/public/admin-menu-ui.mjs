// Unified Menu Studio master editor: same login, database, CSRF and role matrix as PO-Raga.
// No calls to the old Menu Studio Worker; existing data stays untouched until migration.
export function mountMenuMaster({call,allowed,$,openPermissions}){
 const list=$("admin-menu-list"),form=$("admin-menu-form"),status=$("admin-menu-status");
 const settingsSelect=$("admin-menu-settings-key"),settingsJson=$("admin-menu-settings-json"),settingsStatus=$("admin-menu-settings-status");
 let dishes=[],editing=null,revision=0,sections=[],writesEnabled=false;
 const el=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=String(value);return n;};
 const notice=(target,value)=>{target.textContent=String(value||"");};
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
  const table=el("table"),head=el("tr");
  for(const name of ["Dish / allergens","Category","Dietary","Rev","Actions"])head.append(el("th",name));
  const thead=el("thead");thead.append(head);table.append(thead);
  const body=el("tbody");
  for(const d of dishes){
   const row=el("tr"),name=el("td");name.append(el("strong",d.name));
   if(d.allergens?.length){const p=el("small",d.allergens.join(", "));p.style.display="block";name.append(p);}
   row.append(name,el("td",d.category+(d.subcategory?" · "+d.subcategory:"")),el("td",String(d.dietaryType||"not specified").replaceAll("_"," ")),el("td",d.revision));
   const actions=el("td");actions.className="ms-menu-item-actions";
   if(writesEnabled&&permission("menuMaster","edit")){
    const edit=el("button","Edit");edit.type="button";edit.className="secondary";
    edit.addEventListener("click",()=>editDish(d));actions.append(edit);
   }
   if(writesEnabled&&permission("menuMaster","delete")){
    const archive=el("button","Archive");archive.type="button";archive.className="secondary";
    archive.addEventListener("click",async()=>{
     if(!window.confirm("Archive "+d.name+"? Existing event menu copies will remain."))return;
     try{await call("/api/menu/admin/dishes/"+encodeURIComponent(d.id),"DELETE",{expectedRevision:d.revision});notice(status,"Dish archived.");await loadDishes();}
     catch(e){notice(status,e.message);}
    });actions.append(archive);
   }
   row.append(actions);body.append(row);
  }
  table.append(body);list.append(table);
 }
 async function loadDishes(){
  if(!permission("menuMaster")){draw();return;}
  try{const result=await call("/api/menu/admin/dishes?q="+encodeURIComponent($("admin-menu-search").value.trim())+"&limit=100");dishes=result.dishes||[];draw();}
  catch(e){notice(status,"Dish database: "+e.message);}
 }
 function renderSimpleSettings(data,editable){
  const host=$("admin-menu-settings-fields");host.replaceChildren();
  if(!data||typeof data!=="object"||Array.isArray(data)||!Object.keys(data).length){
   const empty=el("p","No imported configuration for this section. Existing Menu Studio settings will remain unchanged.");empty.className="po-hint";host.append(empty);return;
  }
  const fields=Object.entries(data);
  for(const [key,value] of fields){
   const label=el("label"),title=el("span",key.replace(/([A-Z])/g," $1").replace(/[-_]/g," ").replace(/^./,c=>c.toUpperCase()));label.append(title);
   if(value!==null&&["string","number","boolean"].includes(typeof value)||Array.isArray(value)&&value.every(x=>typeof x==="string")){
    const input=el("input");
    input.disabled=!editable;
    if(typeof value==="boolean"){input.type="checkbox";input.checked=value;}
    else {input.type=typeof value==="number"?"number":"text";input.value=Array.isArray(value)?value.join(", "):String(value??"");if(input.type==="number")input.step="any";}
    input.addEventListener("change",()=>{
     let next;try{next=JSON.parse(settingsJson.value);}catch{return;}
     next[key]=Array.isArray(value)?csv(input.value):typeof value==="boolean"?input.checked:typeof value==="number"?Number(input.value):input.value;
     settingsJson.value=JSON.stringify(next,null,2);
    });label.append(input);
   }else{
    const hint=el("small","Nested settings — use Advanced configuration editor below.");
    hint.className="po-hint";label.append(hint);
   }
   host.append(label);
  }
 }
 async function loadSettings(){
  const key=settingsSelect.value,section=sections.find(x=>x.key===key);
  if(!section){settingsJson.value="";return;}
  $("admin-menu-settings-summary").textContent=section.label+(section.canEdit?" · editable":" · view only");
  settingsJson.disabled=!section.canEdit;$("admin-menu-settings-save").disabled=!section.canEdit;
  try{
   const data=await call("/api/menu/admin/settings?key="+encodeURIComponent(key));
   revision=data.revision;settingsJson.value=JSON.stringify(data.value??{},null,2);
   renderSimpleSettings(data.value,section.canEdit);
   notice(settingsStatus,data.value===null?"Not yet imported — no live defaults will be overwritten.":"Loaded revision "+revision);
  }catch(e){notice(settingsStatus,e.message);}
 }
 async function loadSections(){
  try{
   const data=await call("/api/menu/admin/settings");sections=data.sections||[];settingsSelect.replaceChildren();
   for(const s of sections){const o=el("option",s.label);o.value=s.key;settingsSelect.append(o);}
   settingsSelect.disabled=!sections.length;
   $("admin-menu-settings-save").disabled=!sections.length;
   if(sections.length)await loadSettings();
   else notice(settingsStatus,"This account has no Menu Studio settings permission.");
  }catch(e){notice(settingsStatus,e.message);}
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
  const dish={name:value("name"),category:value("category"),subcategory:value("subcategory"),desc:value("desc"),
   dietaryType:value("dietaryType"),allergens:csv(value("allergens")),mayContain:csv(value("mayContain")),
   additionalDietaryLabels:csv(value("additionalDietaryLabels")),otherDietaryDetails:value("otherDietaryDetails")};
  const save=$("admin-menu-save");save.disabled=true;
  try{
   if(editing)await call("/api/menu/admin/dishes/"+encodeURIComponent(editing.id),"PATCH",{expectedRevision:editing.revision,dish});
   else await call("/api/menu/admin/dishes","POST",{dish});
   closeDish();notice(status,"Dish saved to unified master.");await Promise.all([loadDishes(),loadOverview()]);
  }catch(err){notice(status,err.message);}finally{save.disabled=false;}
 });
 settingsSelect.addEventListener("change",loadSettings);
 $("admin-menu-settings-reload").addEventListener("click",loadSettings);
 $("admin-menu-settings-save").addEventListener("click",async()=>{
  const key=settingsSelect.value,section=sections.find(x=>x.key===key);
  if(!section?.canEdit)return;
  let value;try{value=JSON.parse(settingsJson.value);}catch{notice(settingsStatus,"Invalid JSON. Check commas and quotation marks.");return;}
  if(!value||Array.isArray(value)||typeof value!=="object"){notice(settingsStatus,"Configuration must be a JSON object.");return;}
  try{
   await call("/api/menu/admin/settings?key="+encodeURIComponent(key),"PATCH",{value,expectedRevision:revision});
   notice(settingsStatus,"Configuration saved to unified D1.");await Promise.all([loadSettings(),loadOverview()]);
  }catch(err){notice(settingsStatus,err.message);}
 });
 $("admin-menu-role-permissions").addEventListener("click",openPermissions);
 return {async open(){
  $("admin-menu-new").hidden=true;
  form.hidden=true;
  $("admin-menu-dishes-panel").hidden=!permission("menuMaster");
  $("admin-menu-config-panel").hidden=!["menuTemplates","menuClients","menuMaster","menuAdmin"].some(p=>permission(p));
  await Promise.allSettled([loadDishes(),loadSections(),loadOverview()]);
 }};
}
