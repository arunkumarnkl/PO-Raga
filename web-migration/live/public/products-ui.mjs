const element=(tag,value="")=>{const node=document.createElement(tag);node.textContent=String(value??"");return node;};
const action=(label,run)=>{const btn=element("button",label);btn.type="button";btn.className="secondary";btn.addEventListener("click",run);return btn;};
const sku=value=>String(value??"").trim().replace(/\.0+$/,"");
const normal=value=>String(value??"").trim().toLowerCase();
const product=(m,row)=>Object.fromEntries(m.headers.map((key,i)=>[key,row[i]??""]));
const typeLabel=(p)=>[p["Bottle Size"],p.unit].filter(Boolean).join(" ")+" · "+(p["case size"]||1)+"/pack";
const loc=(m,id)=>m.productAvailability?.availability?.[sku(id)]||{selected:[],needsSupplier:false};
const columns=m=>m.productAvailability?.columns||[{key:"warehouse",name:"Warehouse"},{key:"warehouse-alc",name:"Warehouse-ALC"}];
export function productLocationEditor(m,id,isNew,warehouse){
 const fieldset=element("fieldset"),checks=[];
  fieldset.className="product-availability";
 fieldset.append(element("legend","Availability only"));
 const selected=isNew?(warehouse?["warehouse"]:[]):loc(m,id).selected;
 for(const col of columns(m)){
  const label=element("label"),c=element("input"),text=element("span",col.name);
   label.className="product-availability-choice";
  c.type="checkbox";c.value=col.key;c.checked=selected.includes(col.key);label.append(c,text);fieldset.append(label);checks.push(c);
 }
 const serialize=()=>JSON.stringify(checks.filter(c=>c.checked).map(c=>c.value).sort());
 return {fieldset,initial:serialize(),value:serialize};
}
export function renderProductCatalog({m,container,query,toolbar,mayAdd,mayEdit,mayMatch,edit,add,match,batch}){
 container.replaceChildren();
 const search=toolbar(container);
 search.placeholder="Search SKU, product, category or location";
 const tools=search.closest(".admin-edit-toolbar");
 const section=title=>{const group=element("section");group.className="product-editor-strip";group.append(element("h4",title));return group;};
 if(!document.querySelector('link[href="/products.css"]')){
  const css=document.createElement("link");css.rel="stylesheet";css.href="/products.css";document.head.append(css);
 }
 const productTools=section("Product edit"),filters=section("Filters");
 const searchLabel=search.closest("label")||search;
 filters.append(searchLabel);for(const node of [...tools.children])productTools.append(node);tools.remove();
 container.append(productTools,filters);
 const startNew=seed=>{resetInline();productTools.after(panel);add(seed);};
 if(mayAdd)productTools.append(
  action("+ Add warehouse item",()=>startNew({warehouse:true})),
  action("+ Unit equipment",()=>startNew({warehouse:true,equipment:""})),

  action("+ Katori type",()=>startNew({warehouse:true,equipment:"Katori"})),
  action("+ Add glass crate",()=>startNew({glass:true,warehouse:true,equipment:"Glassware"})));
 if(mayAdd){
  const thaliQuick=element("select");
  thaliQuick.setAttribute("aria-label","Add standard Thali variant to Products");
  thaliQuick.append(new Option("+ Add Thali variant…",""),...["Steel","Compartment","EPNS","Copper"].map(type=>new Option(type+" Thali",type)));
  thaliQuick.addEventListener("change",()=>{
   const type=thaliQuick.value;
   if(type)startNew({warehouse:true,equipment:type+" Thali"});
   thaliQuick.value="";
  });
  productTools.append(thaliQuick);
 }
 const filter=element("select"),label=element("label","Availability ");
 filter.append(new Option("All products and references",""),...columns(m).map(c=>new Option(c.name,c.key)),
  new Option("Supplier to assign","needs-supplier"),new Option("Unmatched products","unmatched"));
 label.append(filter);filters.append(label);
 const panel=element("div");panel.className="admin-edit-form";panel.id="admin-current-edit";
 productTools.after(panel);
 const wrap=element("div"),table=element("table"),head=table.createTHead().insertRow(),body=table.createTBody();
 wrap.className="admin-directory";wrap.append(table);container.append(wrap);
 const locationCols=columns(m);
 for(const label of [...(mayEdit?["Select"]:[]),"SKU","Product name","Category","Size / pack","Unit inventory",...locationCols.map(c=>c.name),"Actions"]){
  const th=element("th",label);th.scope="col";head.append(th);
 }
 const footer=element("div"),result=element("span"),page={index:0};
 footer.className="admin-edit-toolbar";footer.append(action("Previous",()=>{page.index--;render();}),result,action("Next",()=>{page.index++;render();}));
 container.append(footer);
 const records=m.rows.map((row,index)=>({p:product(m,row),index})).filter(x=>x.p.id&&x.p.item);
 const pending=m.productAvailability?.unmatched||[];
 const categories=[...new Set(records.map(r=>r.p.category).filter(Boolean))].sort();
 const category=element("select"),categoryLabel=element("label","Category ");
 category.append(new Option("All categories",""),...categories.map(v=>new Option(v,v)));categoryLabel.append(category);filters.append(categoryLabel);
 const chosen=new Set(),count=element("span"),visible=[];
 if(mayEdit){
  const mode=element("select"),location=element("select"),report=element("span");
  mode.setAttribute("aria-label","Location change");location.setAttribute("aria-label","Batch location");
  mode.append(new Option("Add location","add"),new Option("Remove location","remove"),new Option("Set as only location","replace"));
  location.append(new Option("Choose location",""),...locationCols.filter(c=>normal(c.name)!=="supplier").map(c=>new Option(c.name,c.key)));
  const apply=action("Apply locations",async()=>{
   if(!chosen.size||chosen.size>50||!location.value){report.textContent="Select 1–50 products and choose a location.";return;}
   const operations=[];
   for(const index of chosen){
    const prev=loc(m,product(m,m.rows[index]).id).selected;
    const next=new Set(mode.value==="replace"?[]:prev);
    if(mode.value==="remove")next.delete(location.value);else next.add(location.value);
    const value=JSON.stringify([...next].sort());
    if(value!==JSON.stringify([...prev].sort()))operations.push({operation:"patch",index:index+m.rowStart,changes:{available_locations:value}});
   }
   if(!operations.length){report.textContent="Selected products already have this availability.";return;}
   apply.disabled=true;
   try{await batch(operations);}catch(e){report.textContent=e.message;}finally{apply.disabled=false;}
  });
  const group=section("Batch edit");
  const toCategory=element("select"),otherCategory=element("input");
  toCategory.setAttribute("aria-label","Category to assign");toCategory.append(new Option("Choose category",""),...categories.map(c=>new Option(c,c)),new Option("+ New category…","__new__"));
  otherCategory.placeholder="New category name";otherCategory.maxLength=80;otherCategory.hidden=true;
  toCategory.addEventListener("change",()=>{otherCategory.hidden=toCategory.value!=="__new__";otherCategory.required=!otherCategory.hidden;});
  const setCategory=action("Update category",async()=>{
   const name=toCategory.value==="__new__"?otherCategory.value.trim():toCategory.value;
   if(!chosen.size||chosen.size>50||!name||name.length>80){report.textContent="Select 1–50 products and enter a category.";return;}
   const operations=[...chosen].map(index=>({operation:"patch",index:index+m.rowStart,changes:{category:name}}));
   try{await batch(operations);report.textContent="Category updated.";chosen.clear();}catch(e){report.textContent=e.message;}
  });
  group.append(action("Select page",()=>{visible.forEach(i=>chosen.add(i));render();}),action("Clear",()=>{chosen.clear();render();}),count,mode,location,apply,toCategory,otherCategory,setCategory,report);container.insertBefore(group,wrap);

 }
 category.addEventListener("change",()=>{page.index=0;chosen.clear();render();});
 function resetInline(){
  const old=wrap.querySelector("[data-product-editor]");
  if(old){panel.replaceChildren();productTools.after(panel);old.remove();}
 }
 productTools.addEventListener("click",event=>{if(event.target.closest("button"))resetInline();},true);
 function render(){
  resetInline();
  body.replaceChildren();visible.length=0;count.textContent=chosen.size+" selected";
  const q=normal(search.value),f=filter.value;
  const searchMatch=(...values)=>!q||values.some(v=>normal(v).includes(q));
  const rows=records.flatMap(({p,index})=>{
   const info=loc(m,p.id),refs=m.productAvailability?.references?.[sku(p.id)]||[];
   if(f==="unmatched"||f==="needs-supplier"&&!info.needsSupplier||f&&f!=="needs-supplier"&&!info.selected.includes(f))return [];
   if(category.value&&p.category!==category.value||!searchMatch(p.sku,p.id,p.item,p.category,...refs.map(r=>r.item),...locationCols.filter(c=>info.selected.includes(c.key)).map(c=>c.name)))return [];
   return [{p,index,info,refs}];
  });
  if(!f||f==="unmatched")for(const ref of pending)if((!category.value||category.value===ref.category)&&searchMatch(ref.item,ref.category,"warehouse"))rows.push({ref});
  const pageSize=40,last=Math.max(0,Math.ceil(rows.length/pageSize)-1);
  page.index=Math.min(last,Math.max(page.index,0));
  const start=page.index*pageSize;
  for(const {p,index,info,refs,ref} of rows.slice(start,start+pageSize)){
   const tr=body.insertRow();
   if(mayEdit){
    const cell=tr.insertCell();
    if(p){const box=element("input");box.type="checkbox";box.checked=chosen.has(index);box.setAttribute("aria-label","Select "+p.item);visible.push(index);box.onchange=()=>{if(box.checked)chosen.add(index);else chosen.delete(index);count.textContent=chosen.size+" selected";};cell.append(box);}
   }
   const fields=p?[p.sku||sku(p.id),p.item,p.category,typeLabel(p)]:["—",ref.item,ref.category,[ref.size,ref.unit].join(" ")+" · "+ref.pack+"/pack"];
   for(const value of fields)tr.insertCell().textContent=value;
   const inventory=tr.insertCell(),balance=p?m.productAvailability?.unitInventory?.[sku(p.id)]:null;
   inventory.textContent=balance?String(balance.qty):"—";
   inventory.title=balance?"Recorded pieces in Unit warehouse; shortage checks enabled":"No inventory count: no equipment-shortage alerts";
   inventory.className="num";
   for(const c of locationCols){
    const cell=tr.insertCell();
    const there=info?.selected.includes(c.key);
    cell.textContent=there?"✓":"—";
    cell.setAttribute("aria-label",c.name+(there?" available":" not marked"));
   }
   const buttons=tr.insertCell();
   if(ref){
    buttons.setAttribute("aria-label","Unmatched product "+ref.item);
    if(mayMatch)buttons.append(action("Match to existing product",()=>match(ref)));
    if(mayAdd)buttons.append(action("Add as product",()=>add({warehouse:true,ref})));
   }else{
    if(refs.length)buttons.title="Matching warehouse references: "+refs.map(r=>r.item).join(", ");
    if(info.needsSupplier)buttons.append(element("small","Supplier to assign · "));
    if(mayEdit){
     const btn=action("Edit",()=>{
      resetInline();const editor=body.insertRow(tr.sectionRowIndex+1);editor.dataset.productEditor="";
      const cell=editor.insertCell();cell.colSpan=head.cells.length;cell.append(panel);edit(index);
     });btn.setAttribute("aria-label","Edit "+p.item);buttons.append(btn);
    }
    if(mayMatch)for(const r of refs){
     const btn=action("Match",()=>match(r,sku(p.id)));btn.setAttribute("aria-label","Match warehouse reference "+r.item);buttons.append(btn);
    }
   }
  }
  if(!rows.length){const cell=body.insertRow().insertCell();cell.colSpan=locationCols.length+6+(mayEdit?1:0);cell.textContent="No matching products or references.";}
  footer.firstElementChild.disabled=page.index===0;footer.lastElementChild.disabled=page.index===last;
  footer.hidden=rows.length<=pageSize;result.textContent=(start+1)+"–"+Math.min(start+pageSize,rows.length)+" of "+rows.length;
 }
 search.value=query;search.addEventListener("input",()=>{page.index=0;chosen.clear();render();});
 filter.addEventListener("change",()=>{page.index=0;chosen.clear();render();});render();
}
export function showProductMatch(m,ref,existing,save){
 const panel=m.container.querySelector(".admin-edit-form");
 if(!panel)return;
 panel.replaceChildren(element("h4","Match "+ref.item+" to an existing SKU"),
  element("p","Reference pack: "+ref.size+" "+ref.unit+" · "+ref.pack+" per pack. Compare like for like before saving."));
 const search=element("input");search.type="search";search.placeholder="Find a SKU or product";
 const select=element("select"),label=element("label","Matched product");label.append(select);
 const searchLabel=element("label","Find product");searchLabel.append(search);
 const products=m.rows.map(row=>product(m,row)).filter(x=>x.id&&x.item);
 const submit=action("Save warehouse match",async()=>{
  if(!select.value)return;submit.disabled=true;
  try{await save(ref.key,select.value);}finally{submit.disabled=!select.value;}
 });
 const cancel=action("Cancel",()=>panel.replaceChildren()),tools=element("div");tools.className="admin-form-actions";tools.append(submit,cancel);
 const draw=()=>{
  const q=normal(search.value),old=select.value||existing||"";
  const items=(q?products.filter(p=>[p.id,p.item,p.category].some(x=>normal(x).includes(q))):
   products.filter(p=>sku(p.id)===old||normal(p.item).includes(normal(ref.item)))).slice(0,50);
  const current=products.find(p=>sku(p.id)===old);
  if(current&&!items.includes(current))items.unshift(current);
  select.replaceChildren(new Option("Choose the matching SKU",""),...items.map(p=>new Option((p.sku||sku(p.id))+" · "+p.item+" · "+typeLabel(p),sku(p.id))));
  select.value=old;submit.disabled=!select.value;
 };
 search.addEventListener("input",draw);select.addEventListener("change",()=>{submit.disabled=!select.value;});
 panel.append(searchLabel,label,tools);draw();panel.scrollIntoView({block:"nearest"});search.focus();
}

export function productPreset(seed){
  const ref=seed.ref,preset=seed.equipment!==undefined?{
   item:"",category:seed.equipment==="Glassware"?"Glasses":"Unit List",
   "Bottle Size":1,Yield:1,unit:"Each","case size":1,Source:"Unit",
   unit_price:0,price_basis:"Single"
  }:seed.glass?{category:"Glasses","Bottle Size":1,Yield:1,unit:"Crate",price_basis:"Pack"}:ref?{item:ref.item,category:ref.category,"Bottle Size":ref.size,unit:ref.unit,Yield:ref.size,"case size":ref.pack,price_basis:ref.pack>1?"Pack":"Single"}:{};
 return preset;
}

export const crateHint="Enter glasses per crate in Case size. Use a separate product for each supplier or variety with a different crate size.";
