// Guided Option C editor. Converts simple business inputs to explicit individual-unit
// rules; the server validates and applies these without changing legacy rules.
function mountHybridDesigner({call,$,status,refreshGrid}){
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
  $("admin-hybrid-meta").textContent="ID "+row.id+" · Supplier "+row.source+" · Case size "+row.caseSize+" · Unit "+row.unit+" · Yield "+row.yield;
  $("admin-hybrid-method").value=original?.method||"per_guest";
  $("admin-hybrid-rate").value=String(original?.rate||0);
  $("admin-hybrid-fixed").value=String(original?.fixed_units||0);
  for(const input of document.querySelectorAll("[data-hybrid-band]")){
   const previous=original?.bands?.[input.dataset.hybridBand];
   input.value=previous===undefined?"":String(previous);
  }
  $("admin-hybrid-disable").hidden=!original||![true,1,"1"].includes(original.active);
  $("admin-hybrid-designer").hidden=false;
  syncForm();
  $("admin-hybrid-designer").scrollIntoView({behavior:"smooth",block:"start"});
 }
 async function save(disable=false){
  if(!row)return;
  const obj=formValue();
  if(disable&&original){obj.method=original.method;obj.rate=Number(original.rate)||0;obj.fixed_units=Number(original.fixed_units)||0;obj.bands=original.bands||{};obj.active=false;}
  if(!disable&&!eligible(obj)){status("Please complete the required quantity fields.",true);return;}
  if(!window.confirm(disable?"Return to the original formula for this ingredient and session?":"Apply this hybrid rule to future calculations? Saved PO snapshots are unchanged."))return;
  const button=disable?$("admin-hybrid-disable"):$("admin-hybrid-save");button.disabled=true;
  try{
   const result=await call("/api/admin/studio/hybrid","POST",obj);
   revision=result.revision;status(disable?"Original formula restored.":"Hybrid calculation rule saved.",false);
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
export function mountAdminUI({call,say,$,getProfile,showTool}){
 const EDITABLE={
  ingredients:["item","category","Bottle Size","unit","Source","Yield","case size","unit_price","price_basis"],
  po_rules:["meal","group","package","ingredient_id","formula","enabled","quantity_basis"],
  po_settings:["Value"],
  po_alcohol_matrix:["category","service","bottles_per_guide_unit","guide_unit","100","200","300","400","500","600","700"],
  po_supplier_prices:["Source","ingredient_id","net_price","price_basis","updated_at"]
 };
 const ALLOW_ADD=new Set(["vendor_data","venue","contacts","ingredients","recipe","po_rules","po_supplier_prices"]);
 const ALLOW_DELETE=new Set(["vendor_data","venue","contacts","recipe"]);
 const el=(tag,text="")=>{const item=document.createElement(tag);item.textContent=String(text??"");return item;};
 const panes=["vendors","ingredients","recipes","formulas","users"];
 const codeLabel={vendor_data:"Vendor",venue:"Venue",contacts:"Contact",ingredients:"Ingredient",recipe:"Recipe",po_rules:"Formula",po_alcohol_matrix:"Alcohol guide",po_supplier_prices:"Supplier price",po_settings:"Setting"};
 let activeTab="vendors",activeFormulaDataset="po_rules",activeMasterDataset=null,currentEditor=null,latestGuide=null;
 const hybridDesigner=mountHybridDesigner({call,$,status:(text,error=false)=>status(text,error),refreshGrid:()=>refreshGrid()});
 const masterPath=name=>"/api/admin/studio/master/"+encodeURIComponent(name);
 const fieldType=name=>["Bottle Size","Yield","case size","unit_price","bottles_per_guide_unit","net_price","100","200","300","400","500","600","700"].includes(name)?"number":"text";
 const shortText=(x,limit=60)=>{const s=String(x??"");return s.length>limit?s.slice(0,limit-1)+"…":s;};
 function status(message,isError=false){const n=$("admin-status");n.textContent=message;n.classList.toggle("error",isError);}
 function parentFor(tab){return {vendors:$("admin-vendor-editor"),ingredients:$("admin-ingredient-editor"),recipes:$("admin-recipe-editor"),formulas:$("admin-formula-editor")}[tab];}
 function previewCell(row){return row[1]||row[0]||"";}
 function editableFields(dataset,header){
  if(dataset==="recipe")return [];
  const predefined=EDITABLE[dataset];if(predefined)return predefined;
  return header.filter(h=>h&&h!=="id"&&h!=="rule_id"&&h!=="code"&&h!=="Setting");
 }
 function displayRow(dataset,record,index){
  if(dataset==="recipe")return {key:index,description:String(record[0])+" · "+record[1],detail:record.filter((v,i)=>i>1&&Number(v)>0).length+" ingredients"};
  const header=currentEditor.headers,lookup=Object.fromEntries(header.map((name,i)=>[name,record[i]??""]));
  const key=lookup.id??lookup.rule_id??lookup.code??lookup.Setting??(index+1);
  const name=lookup.item??lookup.name??lookup.vendor_name??lookup.category??lookup.Source??lookup.recipe_name??lookup.Setting??"Item";
  return {key,description:String(name),detail:shortText(lookup.formula??lookup.service??lookup.address??lookup.category??lookup.Source??"",75)};
 }
 async function fetchMaster(dataset){return call(masterPath(dataset));}
 function makeInput(name,value,opts={}){
  const label=el("label",name),input=document.createElement("input");
  input.type=opts.type||fieldType(name);input.value=String(value??"");input.name=name;input.autocomplete="off";
  input.maxLength=opts.maxLength||2000;
  if(input.type==="number"){input.step="any";input.min="0";}
  label.append(input);return {label,input};
 }
 async function showDataset(dataset,container){
  if(!container)return;
  status("Reading protected "+(codeLabel[dataset]||dataset)+" records...");
  try{
   const doc=await fetchMaster(dataset);currentEditor={...doc,dataset,container};
   renderMaster(container);status("Loaded "+doc.rows.length+" records. D1 master revision "+doc.revision+".");
  }catch(e){status("Could not load "+dataset+": "+e.message,true);}
 }
 function makeToolbar(container){
  const toolbar=el("div");toolbar.className="admin-edit-toolbar";
  const search=makeInput("Find item","","search");search.label.className="admin-find";
  search.input.type="search";search.input.placeholder="Search by ID or name";
  const backup=el("button","Download JSON backup");backup.type="button";backup.className="secondary";
  backup.addEventListener("click",()=>{
   const m=currentEditor;if(!m)return;
   const payload=JSON.stringify({dataset:m.dataset,revision:m.revision,headers:m.headers,rows:m.rows,downloadedAt:new Date().toISOString()},null,2);
   const blob=new Blob([payload],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");
   a.href=url;a.download="Ragasaan-"+m.dataset+"-staging-backup.json";document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);
  });
  const add=el("button","+ New item");add.type="button";add.className="secondary";add.hidden=!ALLOW_ADD.has(currentEditor.dataset);
  add.addEventListener("click",()=>showEditForm(-1,true));
  const info=el("span",currentEditor.rows.length+" records · Revision "+currentEditor.revision);info.className="po-hint";
  toolbar.append(search.label,backup,add,info);
  container.append(toolbar);
  return search.input;
 }
 function renderMaster(container,searchText=""){
  if(!currentEditor||currentEditor.container!==container)return;
  container.replaceChildren();
  const search=makeToolbar(container),results=el("div");results.className="admin-list";
  const editPanel=el("div");editPanel.className="admin-edit-form";editPanel.id="admin-current-edit";
  container.append(results,editPanel);
  const rows=currentEditor.rows,header=currentEditor.headers;
  const renderList=query=>{
   results.replaceChildren();let displayed=0,total=0;
   for(let i=0;i<rows.length;i++){
    const rec=rows[i];if(!Array.isArray(rec)||(currentEditor.dataset==="po_settings"&&rec[0]==="Tables_Per_Guests"))continue;
    const description=currentEditor.dataset==="recipe"?String(rec[0])+" "+String(rec[1]):String(rec.join(" "));
    if(!description.toLowerCase().includes(query.toLowerCase()))continue;
    total++;if(displayed++>=160)continue;
    const meta=displayRow(currentEditor.dataset,rec,i),line=el("div");line.className="admin-item-line";
    line.append(el("span",shortText(meta.key,18)),el("strong",shortText(meta.description,65)),el("small",shortText(meta.detail,75)));
    const edit=el("button","Edit");edit.className="secondary";edit.type="button";edit.addEventListener("click",()=>showEditForm(i,false));
    line.append(edit);results.append(line);
   }
   if(!total)results.append(el("p","No matching rows."));
   if(total>160)results.append(el("p","Showing 160 of "+total+" items. Narrow the search to edit others."));
  };
  search.value=searchText;search.addEventListener("input",()=>renderList(search.value));
  renderList(searchText);
 }
 function showEditForm(index,isNew){
  const m=currentEditor;if(!m)return;
  const p=m.container.querySelector(".admin-edit-form");p.replaceChildren();
  const row=isNew?m.headers.map(()=>""):[...m.rows[index]];
  const absoluteIndex=index+m.rowStart;
  const heading=el("h4",(isNew?"Add":"Edit")+" "+(codeLabel[m.dataset]||m.dataset)+" · "+(isNew?"new":displayRow(m.dataset,row,index).description));
  const fields=el("div");fields.className="admin-fields";
  const inputs=new Map();
  let recipeAdded=null;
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
   listLabel.append(sel);fields.append(listLabel);
   const q=makeInput("New ingredient quantity","",{type:"number"});q.input.id="admin-new-recipe-qty";fields.append(q.label);
   recipeAdded={sel,qty:q.input};
  }else if(m.dataset==="recipe"&&isNew){
   for(const name of ["category","name"]){const f=makeInput(name,"");inputs.set(name,f.input);fields.append(f.label);}
  }else{
   const editable=isNew?m.headers:editableFields(m.dataset,m.headers);
   for(const name of editable){
    const raw=isNew?"":row[m.headers.indexOf(name)]??"";
    const value=m.dataset==="contacts"&&name==="phone"?String(raw).replace(/^(7[0-9]{9})(?:\.0+)?$/,"0$1"):raw;
    if(name==="700"&&m.headers.indexOf(name)<0){
     // Show extrapolation as an editable proposed anchor, but do not save unless changed.
     const p600=Number(row[m.headers.indexOf("600")]||0);const preview=(p600*700/600).toFixed(3);
     const f=makeInput("700 (projected)",preview,{type:"number"});f.input.dataset.column="700";f.input.dataset.auto700=preview;inputs.set(name,f.input);fields.append(f.label);
    }else{
     const f=makeInput(name,value);inputs.set(name,f.input);fields.append(f.label);
    }
   }
  }
  const buttons=el("div");buttons.className="admin-form-actions";
  const save=el("button","Save changes to staging");save.type="button";
  save.addEventListener("click",async()=>{
   const changes={};
   for(const [name,input] of inputs){
    const original=!isNew&&m.dataset==="recipe"?row[Number(name)]:
      !isNew?row[m.headers.indexOf(name)]:undefined;
    if(!isNew&&name==="700"&&input.dataset.auto700===input.value)continue;
    if(isNew||String(original??"")!==input.value)changes[name]=input.value;
   }
   if(recipeAdded?.sel.value&&recipeAdded.qty.value!=="")changes[recipeAdded.sel.value]=recipeAdded.qty.value;
   if(!isNew&&!Object.keys(changes).length)return status("No unsaved changes.");
   if(!window.confirm("Save this change to staging D1? It will affect NEW calculation requests. The original GitHub masters are unchanged."))return;
   save.disabled=true;
   try{
    let body;
    if(isNew&&m.dataset==="recipe")body={operation:"add",expectedRevision:m.revision,category:changes.category,name:changes.name};
    else if(isNew)body={operation:"add",expectedRevision:m.revision,values:changes};
    else body={index:absoluteIndex,changes,expectedRevision:m.revision};
    const method=isNew?"POST":"PATCH";
    await call(masterPath(m.dataset),method,body);
    status("Saved. The new revision is recorded in the Admin audit log.");
    const find=container.querySelector(".admin-find input")?.value||"";
    await showDataset(m.dataset,m.container);
    if(find&&m.container.querySelector(".admin-find input")){m.container.querySelector(".admin-find input").value=find;m.container.querySelector(".admin-find input").dispatchEvent(new Event("input"));}
    if(activeTab==="formulas")await refreshGrid();
   }catch(e){status("Save failed: "+e.message,true);}finally{save.disabled=false;}
  });
  const cancel=el("button","Cancel");cancel.type="button";cancel.className="secondary";cancel.addEventListener("click",()=>p.replaceChildren());
  buttons.append(save,cancel);
  if(!isNew&&ALLOW_DELETE.has(m.dataset)){
   const del=el("button","Delete item");del.type="button";del.className="secondary";
   del.addEventListener("click",async()=>{
    if(!window.confirm("Delete this row from staging? This cannot be undone except from a backup."))return;
    try{await call(masterPath(m.dataset),"POST",{operation:"delete",index:absoluteIndex,expectedRevision:m.revision});await showDataset(m.dataset,m.container);status("Staging row deleted; audit logged.");}
    catch(e){status("Delete failed: "+e.message,true);}
   });buttons.append(del);
  }
  p.append(heading,fields,buttons);p.scrollIntoView({behavior:"smooth",block:"nearest"});
 }
 async function refreshGrid(){
  const params=new URLSearchParams({meal:$("admin-formula-meal").value,soft:$("admin-formula-soft").value,mixer:$("admin-formula-mixer").value,service:$("admin-formula-service").value});
  try{
   const doc=await call("/api/admin/studio/grid?"+params.toString());
   latestGuide=doc;
   const dropdown=$("admin-formula-category"),selected=dropdown.value;
   const categories=[...new Set(doc.rows.map(r=>r.category))];
   dropdown.replaceChildren();
   const all=el("option","All categories");all.value="";dropdown.append(all);
   for(const category of categories){const opt=el("option",category);opt.value=category;dropdown.append(opt);}
   dropdown.value=categories.includes(selected)?selected:"";
   renderGuide();
   $("admin-formula-note").textContent=doc.notes;
   if(doc.issues.length)status("Projection warnings: "+doc.issues.slice(0,4).join("; "),true);
  }catch(e){status("Could not calculate 100–700 guide: "+e.message,true);}
 }
 function renderGuide(){
  const target=$("admin-formula-grid-body");target.replaceChildren();
  if(!latestGuide)return;
  const search=$("admin-formula-search").value.trim().toLowerCase(),category=$("admin-formula-category").value,type=$("admin-formula-type").value;
  let displayed=0;
  for(const row of latestGuide.rows){
   if(category&&row.category!==category)continue;
   if(type&&row.mode!==type)continue;
   if(![row.id,row.name,row.category,row.mode,row.formula].join(" ").toLowerCase().includes(search))continue;
   displayed++;
   const tr=el("tr");tr.append(el("td",row.id),el("td",row.category),el("td",row.name),el("td",row.mode));
   for(const g of latestGuide.guestBands){
    const v=row.quantity[g],cell=el("td",v===null?"—":Math.round(v).toLocaleString("en-GB"));
    cell.title=v===null?"No standalone guest quantity":"Estimated "+row.unit+" for "+g+" guests";tr.append(cell);
   }
   tr.append(el("td",row.unit),el("td",row.caseSize),el("td",row.bottleSize),el("td",row.yield),el("td",row.source));
   const cell=el("td"),button=el("button","Edit");
   button.type="button";button.className="secondary";
   button.addEventListener("click",async()=>{try{await hybridDesigner.open(row,$("admin-formula-meal").value,latestGuide.tableRatio);}catch(e){status("Cannot open formula editor: "+e.message,true);}});
   cell.append(button);tr.append(cell);target.append(tr);
  }
  $("admin-formula-count").textContent=displayed+" defined formula item"+(displayed===1?"":"s")+" in this view. Recipe-only/unconfigured items are hidden.";
  if(!displayed){const tr=el("tr"),td=el("td","No active formula items match these filters.");td.colSpan=17;tr.append(td);target.append(tr);}
 }
 async function loadOverview(){
  try{
   const [counts,audit]=await Promise.all([call("/api/admin/studio/overview"),call("/api/admin/studio/audit")]);
   const div=$("admin-overview");div.replaceChildren();
   for(const item of counts.masters){const span=el("span",item.dataset+": "+item.row_count+" rows (rev "+(item.revision||0)+")");span.className="admin-master-pill";div.append(span);}
   const out=$("admin-audit");out.replaceChildren();
   if(!audit.events.length)out.append(el("p","No Admin master edits in staging yet."));
   for(const entry of audit.events.slice(0,25)){out.append(el("div",new Date(entry.changed_at*1000).toLocaleString()+" · "+entry.dataset+" · "+entry.operation+" · "+entry.record_key+" · rev "+entry.revision));}
  }catch(e){status("Could not load diagnostics: "+e.message,true);}
 }
 async function showTab(tab){
  if(!panes.includes(tab)||getProfile()?.role!=="Admin")return;
  activeTab=tab;
  for(const pane of document.querySelectorAll("[data-admin-pane]"))pane.hidden=pane.dataset.adminPane!==tab;
  $("admin").hidden=tab!=="users";
  for(const button of document.querySelectorAll("[data-admin-tab]"))button.classList.toggle("active",button.dataset.adminTab===tab);
  try{
   if(tab==="vendors")await showDataset($("admin-vendor-dataset").value,parentFor(tab));
   else if(tab==="ingredients")await showDataset("ingredients",parentFor(tab));
   else if(tab==="recipes"){await showDataset("recipe",parentFor(tab));}
   else if(tab==="formulas"){await refreshGrid();hybridDesigner.close();}
   else if(tab==="users")await loadOverview();
  }catch(e){status(e.message,true);}
 }
 $("open-admin-studio").addEventListener("click",async()=>{
  if(getProfile()?.role!=="Admin")return say("Admin access required.");
  showTool("admin-studio");$("admin").hidden=true;
  await showTab(activeTab);
  if(!$("admin-studio").hidden)$("admin-studio").scrollIntoView({behavior:"smooth",block:"start"});
 });
 $("close-admin-studio").addEventListener("click",()=>{showTool(null);$("open-admin-studio").focus();});
 for(const button of document.querySelectorAll("[data-admin-tab]"))button.addEventListener("click",()=>showTab(button.dataset.adminTab));
 $("admin-vendor-dataset").addEventListener("change",e=>showDataset(e.target.value,$("admin-vendor-editor")));
 for(const select of ["admin-formula-meal","admin-formula-soft","admin-formula-mixer","admin-formula-service"])$(select).addEventListener("change",refreshGrid);
 $("admin-formula-search").addEventListener("input",renderGuide);
 $("admin-formula-category").addEventListener("change",renderGuide);
 $("admin-formula-type").addEventListener("change",renderGuide);
 $("admin-refresh-guide").addEventListener("click",refreshGrid);
 for(const button of document.querySelectorAll("[data-admin-formula-edit]"))button.addEventListener("click",async()=>{activeFormulaDataset=button.dataset.adminFormulaEdit;await showDataset(activeFormulaDataset,$("admin-formula-editor"));});
}
