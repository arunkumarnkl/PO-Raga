const element=(tag,value="")=>{const node=document.createElement(tag);node.textContent=String(value??"");return node;};
const action=(label,run)=>{const btn=element("button",label);btn.type="button";btn.className="secondary";btn.addEventListener("click",run);return btn;};
const sku=value=>String(value??"").trim().replace(/\.0+$/,"");
const normal=value=>String(value??"").trim().toLowerCase();
export function isCCLGProduct(p){
 const c=String(p.category||"").toLowerCase().replace(/[^a-z]/g,"");
 return ["crockery","cutlery","glasses","glassware",
 "servicegears","serviceequipment","coffeetea",
 "teacoffeeequipment","linen","furniture","ice",
 "unitlist","warehouse","equipment","kitchenequipment",
 "disposables","serviceaccessories","servingware","tableware","accessories","warehouseitems"].includes(c);
}
// Unknown classifications stay in review; never change existing SKU identities.
export function productMasterType(p){
 if(isCCLGProduct(p))return "cclg";
 const c=normal(p.category).replace(/[^a-z0-9]/g,""),name=normal(p.item);
 if(/alcoholfree|nonalcoholic|zeroalcohol/.test(c)||/alcohol[- ]?free|non[- ]?alcoholic|0\.0\s*%/.test(name))return "review";
 if(/^(?:alcohol|spirits?|beers?|lagers?|ciders?|wines?|redwines?|whitewines?|rosewines?|sparklingwines?|sparkling|champagnes?|prosecco|vodka|gin|rum|whisky|whiskey|whiskies|tequila|brandy|cognac|liqueurs?|bourbon|sambuca|pimms|port|sherry)$/.test(c))return "alcohol";
 if(/^(?:water|juices?|softdrinks.*|mixers.*|syrups?|purees?|garnish|garnishes|coffee|tea|cordials?|tonic|energydrinks|drinks)$/.test(c))return "soft";
 return "review";
}
// UI subdivisions only; keep the existing three authoritative master types.
export function productViewMatches(p,view){
 const type=productMasterType(p),cat=normal(p.category).replace(/[^a-z0-9]/g,"");
 if(view==="all")return true;
 if(view==="linen"||view==="furniture")return type==="cclg"&&cat===view;
 return type===view&&(view!=="cclg"||!["linen","furniture"].includes(cat));
}
export function productInlineChanges(p,values){
 const changes={};
 for(const key of ["item","category","unit","case size"]){
  const v=String(values[key]??"").trim();
  if(key==="case size"){
   const n=Number(v);
   if(!v||!Number.isFinite(n)||n<=0||n>100000)throw Error("Case / crate size must be greater than zero and at most 100000.");
   if(/glasses|glassware/i.test(values.category)&&!Number.isInteger(n))throw Error("Glassware crate size must be a whole number.");
   if(n!==Number(p[key]))changes[key]=n;
  }else{
   if(!v||v.length>({item:180,category:80,unit:45}[key]))throw Error("Enter a valid "+key+".");
   if(v!==String(p[key]??"").trim())changes[key]=v;
  }
 }
 return changes;
}
export function supplierMasterTypes(col){
 if(col.key==="warehouse")return ["soft","alcohol","cclg"];
 if(col.key==="warehouse-alc")return ["alcohol"];
 const types=col.planningTypes||[];
 if(types.length)return [...(types.includes("DRINKS")?["soft","alcohol"]:[]),...(types.some(t=>["CCLG","LINEN","FURNITURE","ICE"].includes(t))?["cclg"]:[])];
 return [];
}
export function masterLocationColumns(cols,type){
 return cols.filter(c=>c.active!==false&&(type==="all"||type==="review"||(c.key==="warehouse"||c.key==="warehouse-alc"?supplierMasterTypes(c).includes(type):!c.planningTypes?.length||supplierMasterTypes(c).includes(type))));
}
// Category-specific columns are derived from the stored supplier planning types.
// Unknown classifications remain visible for review rather than guessed by supplier name.
export function categoryLocationColumns(cols,category,products=[]){
 if(!category)return cols;
 const cat=normal(category).replace(/[^a-z0-9]/g,"");
 const type=cat==="linen"?"LINEN":cat==="furniture"?"FURNITURE":cat==="ice"?"ICE":null;
 const groups=new Set(products.filter(p=>p.category===category).map(productMasterType));
 const required=type?[type]:[...(groups.has("cclg")?["CCLG"]:[]),...(groups.has("soft")||groups.has("alcohol")?["DRINKS"]:[])];
 return cols.filter(c=>c.active!==false&&(!required.length||groups.has("review")||c.key==="warehouse"||c.key==="warehouse-alc"&&groups.has("alcohol")||!isUnitKey(c.key)&&(!c.planningTypes?.length||c.planningTypes.some(t=>required.includes(t)))));
}
// Visual grouping only; no fuzzy merges, SKU changes or inferred equivalence.
export function productVariantGroup(p){
 return JSON.stringify([productMasterType(p),normal(p.category),normal(p.item).replace(/\s+/g," ")]);
}
export function groupProductVariants(rows){
 return [...rows].sort((a,b)=>{
  if(!a.p||!b.p)return Number(!a.p)-Number(!b.p);
  return productMasterType(a.p).localeCompare(productMasterType(b.p))||
   normal(a.p.category).localeCompare(normal(b.p.category))||
   normal(a.p.item).replace(/\s+/g," ").localeCompare(normal(b.p.item).replace(/\s+/g," "))||
   Number(a.p["Bottle Size"]||0)-Number(b.p["Bottle Size"]||0)||
   String(a.p.unit||"").localeCompare(String(b.p.unit||""))||
   Number(a.p["case size"]||0)-Number(b.p["case size"]||0)||
   String(a.p.id).localeCompare(String(b.p.id),undefined,{numeric:true});
 });
}
const product=(m,row)=>Object.fromEntries(m.headers.map((key,i)=>[key,row[i]??""]));
export const productSizeLabel=p=>{
 const pack=Number(p["case size"])||1,unit=String(p.unit||"").trim();
 // Pack/crate quantity comes from the master, never a product name or a separate setting.
 if(/glass(?:ware|es)?/i.test(p.category||"")&&/^(rack|crate)s?$/i.test(unit))
  return pack+" / "+(/rack/i.test(unit)?"rack":"crate");
 return [p["Bottle Size"],unit].filter(x=>x!==""&&x!=null).join(" ")+" · "+pack+"/pack";
};
const typeLabel=productSizeLabel;
const loc=(m,id)=>m.productAvailability?.availability?.[sku(id)]||{selected:[],needsSupplier:false};
const unitKeys=["warehouse","warehouse-alc"];
const isUnitKey=k=>unitKeys.includes(k);
const locationSelected=(keys,key)=>key==="warehouse"?keys.some(isUnitKey):keys.includes(key);
const columns=m=>[{key:"warehouse",name:"Raga-Unit"},...(m.productAvailability?.columns||[]).filter(c=>!isUnitKey(c.key))];
const locationKeys=(key,previous)=>key==="warehouse"?(previous.filter(isUnitKey).length?previous.filter(isUnitKey):["warehouse"]):[key];
export function productLocationEditor(m,id,isNew,warehouse){
 const fieldset=element("fieldset"),checks=[];
  fieldset.className="product-availability";
 fieldset.append(element("legend","Availability only"));
 const selected=isNew?(warehouse?["warehouse"]:[]):loc(m,id).selected;
 const known=columns(m),row=m.rows.find(r=>sku(product(m,r).id)===sku(id));
 const p=row?product(m,row):null;
 const applicable=p?categoryLocationColumns(known,p.category,[p]):known;
 const hidden=selected.filter(k=>!applicable.some(c=>c.key===k||c.key==="warehouse"&&isUnitKey(k)));
 for(const col of applicable){
  const label=element("label"),c=element("input"),text=element("span",col.name);
   label.className="product-availability-choice";
  c.type="checkbox";c.value=col.key;c.checked=locationSelected(selected,col.key);label.append(c,text);fieldset.append(label);checks.push(c);
 }
 const serialize=()=>JSON.stringify([...new Set([...hidden,...checks.filter(c=>c.checked).flatMap(c=>locationKeys(c.value,selected))])].sort());
 if(hidden.length)fieldset.append(element("small","Other existing locations retained for review: "+hidden.map(k=>known.find(c=>c.key===k)?.name||k).join(", ")));
 return {fieldset,initial:serialize(),value:serialize};
}
export function renderProductCatalog({m,container,query,toolbar,mayAdd,mayEdit,mayMatch,edit,add,match,batch,openOffers,reviewIds=[]}){
 container.replaceChildren();
 const search=toolbar(container);
 search.placeholder="Search product, category or location";
 const tools=search.closest(".admin-edit-toolbar");
 const section=title=>{const group=element("section");group.className="product-editor-strip";if(title)group.append(element("h4",title));return group;};
 if(!document.querySelector('link[href="/products.css"]')){
  const css=document.createElement("link");css.rel="stylesheet";css.href="/products.css";document.head.append(css);
 }
 const productTools=section(),filters=section();
 const searchLabel=search.closest("label")||search;
 filters.append(searchLabel);for(const node of [...tools.children])productTools.append(node);tools.remove();
 container.append(productTools,filters);
 let catalogueView=reviewIds.length?"all":"soft";
 const catalogueTabs=element("div");
 catalogueTabs.className="admin-form-actions";
 const tabs=new Map();
 for(const [key,title] of [["soft","Soft Beverages"],["alcohol","Alcohol"],["cclg","CCLG"],["linen","Linen"],["furniture","Furniture"],["review","Classification review"],["all","All Items"],["matching","Product Matching"]]){
  const tab=action(title,()=>changeView(key));tabs.set(key,tab);catalogueTabs.append(tab);
 }
 function changeView(view){
  catalogueView=view;
  const scope=view==="matching"?pending:records.map(r=>r.p).filter(p=>productViewMatches(p,view));
  category.replaceChildren(new Option("All categories",""),...[...new Set(scope.map(p=>p.category).filter(Boolean))].sort().map(v=>new Option(v,v)));
  reviewOnly=false;reviewBar.hidden=true;
  category.value="";filter.value="";page.index=0;chosen.clear();render();
 }
 container.insertBefore(catalogueTabs,productTools);
 if(m.beerKegs){
  const menu=element("details");menu.className="product-editor-strip";
  menu.append(element("summary","Draught beer kegs · product setup"),
   element("p","Selling prices exclude VAT. Enter the actual cost and keg size in Products. Existing matches retain their SKU."));
  for(const keg of m.beerKegs){
   const row=element("div"),label=element("span",keg.name+" · £"+(keg.salePence/100).toFixed(2)+" sale · "+keg.status+(keg.sku?" · SKU "+keg.sku:""));
   row.append(label);
   if(keg.id&&mayEdit){const index=m.rows.findIndex(r=>sku(product(m,r).id)===keg.id);if(index>=0)row.append(action("Review product",()=>edit(index)));}
   else if(keg.status==="Unlinked"&&mayAdd)row.append(action("Add product",()=>add({beerKeg:keg.name})));
   menu.append(row);
  }
  container.insertBefore(menu,productTools);
 }

 // All physical products use the single "+ Add product" action from the master toolbar.
 // Category, variety, supplier/warehouse availability and pack size are data fields.
 
 const filter=element("select"),label=element("label","Availability ");
 filter.append(new Option("All products",""),...columns(m).map(c=>new Option(c.name,c.key)),
  new Option("Supplier to assign","needs-supplier"),new Option("Legacy unmatched references · review only","unmatched"));
 label.append(filter);filters.append(label);
 const datalist=element("datalist");datalist.id="product-category-list";datalist.append(...[...new Set(m.rows.map(row=>product(m,row).category).filter(Boolean))].sort().map(v=>new Option(v,v)));container.append(datalist);
 const panel=element("div");panel.className="admin-edit-form";panel.id="admin-current-edit";
 productTools.after(panel);
 const wrap=element("div"),table=element("table"),head=table.createTHead().insertRow(),body=table.createTBody();
 wrap.className="admin-directory";wrap.append(table);container.append(wrap);
 let locationCols=columns(m),batchLocation=null;
 function refreshColumns(){
  const typeCategory=catalogueView==="linen"||catalogueView==="furniture"?records.find(r=>productViewMatches(r.p,catalogueView))?.p.category|| (catalogueView==="linen"?"Linen":"Furniture"):"";
  locationCols=category.value||typeCategory?categoryLocationColumns(columns(m),category.value||typeCategory,records.map(r=>r.p)):masterLocationColumns(columns(m),catalogueView==="matching"?"review":catalogueView);
  head.replaceChildren();for(const label of [...(mayEdit?["Select"]:[]),"Product name","Category","Variant / pack",...locationCols.map(c=>c.name),"Actions"]){const th=element("th",label);th.scope="col";if(label==="Product name")th.classList.add("product-name-cell");if(label==="Select")th.classList.add("product-select-cell");head.append(th);}
  const old=filter.value;filter.replaceChildren(new Option("All products",""),...locationCols.map(c=>new Option(c.name,c.key)),new Option("Supplier to assign","needs-supplier"));filter.value=[...filter.options].some(x=>x.value===old)?old:"";
  if(batchLocation){const old=batchLocation.value;batchLocation.replaceChildren(new Option("Choose location",""),...locationCols.map(c=>new Option(c.name,c.key)));batchLocation.value=[...batchLocation.options].some(x=>x.value===old)?old:"";}
  for(const [key,tab] of tabs)tab.setAttribute("aria-pressed",String(catalogueView===key));
 }
 const footer=element("div"),result=element("span"),page={index:0};
 footer.className="admin-edit-toolbar";footer.append(action("Previous",()=>{page.index--;render();}),result,action("Next",()=>{page.index++;render();}));
 container.append(footer);
 const savedIds=new Set(reviewIds.map(sku).filter(Boolean));
 let reviewOnly=savedIds.size>0;
 const reviewBar=element("section");
 reviewBar.className="product-saved-review";
 if(reviewOnly){
  const label=element("strong","Selected products · current D1 records");
  const details=element("span",savedIds.size+" product"+(savedIds.size===1?"":"s")+" shown below.");
  const showAll=action("Show all products",()=>{
   reviewOnly=false;reviewBar.hidden=true;catalogueView="all";
   search.value="";filter.value="";category.value="";chosen.clear();page.index=0;render();
  });
  reviewBar.append(label,details,showAll);
  container.insertBefore(reviewBar,filters);
 }else reviewBar.hidden=true;
 const records=m.rows.map((row,index)=>({p:product(m,row),index})).filter(x=>x.p.id&&x.p.item);
 const pending=m.productAvailability?.unmatched||[];
 const categories=[...new Set(records.filter(r=>productViewMatches(r.p,catalogueView)).map(r=>r.p.category).filter(Boolean))].sort();
 const category=element("select"),categoryLabel=element("label","Category ");
 category.append(new Option("All categories",""),...categories.map(v=>new Option(v,v)));categoryLabel.append(category);filters.append(categoryLabel);
 const chosen=new Set(),count=element("span"),visible=[];
 let inlineIndex=null;
 let inlineBusy=false;
 if(mayEdit){
  const mode=element("select"),location=element("select"),report=element("span");
  mode.setAttribute("aria-label","Location change");location.setAttribute("aria-label","Batch location");batchLocation=location;
  mode.append(new Option("Add location","add"),new Option("Remove location","remove"),new Option("Set as only location","replace"));
  location.append(new Option("Choose location",""),...locationCols.filter(c=>normal(c.name)!=="supplier").map(c=>new Option(c.name,c.key)));
  const apply=action("Apply locations",async()=>{
   if(!chosen.size||chosen.size>50||!location.value){report.textContent="Select 1–50 products and choose a location.";return;}
   const operations=[];
   for(const index of chosen){
    const prev=loc(m,product(m,m.rows[index]).id).selected;
    const next=new Set(mode.value==="replace"?prev.filter(k=>!locationCols.some(c=>c.key===k||c.key==="warehouse"&&isUnitKey(k))):prev);
    if(mode.value==="remove"){for(const k of location.value==="warehouse"?unitKeys:[location.value])next.delete(k);}else for(const k of locationKeys(location.value,prev))next.add(k);
    const value=JSON.stringify([...next].sort());
    if(value!==JSON.stringify([...prev].sort()))operations.push({operation:"patch",index:index+m.rowStart,changes:{available_locations:value}});
   }
   if(!operations.length){report.textContent="Selected products already have this availability.";return;}
   apply.disabled=true;
   try{await batch(operations);}catch(e){report.textContent=e.message;}finally{apply.disabled=false;}
  });
  const group=section("Batch edit");
  const bulkPanel=element("section");bulkPanel.className="product-batch-editor";bulkPanel.hidden=true;
  const openBulk=action("Edit selected",()=>{
   if(!chosen.size||chosen.size>50){report.textContent="Select 1–50 products to edit.";return;}
   const picked=[...chosen].sort((a,b)=>a-b).map(index=>({index,p:product(m,m.rows[index])}));
   const table=element("table"),head=table.createTHead().insertRow(),tbody=table.createTBody();
   for(const h of ["Product name","Category","Unit","Case / crate size"])
    head.append(element("th",h));
   const edited=[];
   for(const {index,p} of picked){
    const tr=tbody.insertRow();
    const fields={};
    for(const [key,max] of [["item",180],["category",80],["unit",45],["case size",12]]){
     const td=tr.insertCell(),input=element("input");
     input.setAttribute("aria-label",key+" for "+(p.item||p.id));
     input.value=String(p[key]??"");
     input.type=key==="case size"?"number":"text";
     if(key==="case size"){input.min="0.0001";input.max="100000";input.step="any";}
     else input.maxLength=max;
     input.addEventListener("input",()=>{save.disabled=true;preview.textContent="Changes made. Preview again before saving.";});
     td.append(input);fields[key]=input;
    }
    edited.push({index,p,fields});
   }
   const calculate=()=>{
    const operations=[];
    for(const {index,p,fields} of edited){
     const changes={};
     for(const key of ["item","category","unit","case size"]){
      const value=fields[key].value.trim();
      if(key==="item"&&!value)throw Error("Product name cannot be blank.");
      if(key==="category"&&!value)throw Error("Category cannot be blank.");
      if(key==="unit"&&!value)throw Error("Unit cannot be blank.");
      if(key==="case size"&&(!Number.isFinite(Number(value))||Number(value)<=0||Number(value)>100000))
       throw Error("Case / crate size must be greater than zero and at most 100000.");
      if(key==="case size"&&/glasses|glassware/i.test(fields.category.value)&&!Number.isInteger(Number(value)))
       throw Error("Glassware crate size must be a whole number.");
      if(key==="case size"?Number(value)!==Number(p[key]):value!==String(p[key]??"").trim())
       changes[key]=key==="case size"?Number(value):value;
     }
     if(Object.keys(changes).length)operations.push({operation:"patch",index:index+m.rowStart,changes});
    }
    return operations;
   };
   const preview=element("div");preview.className="product-batch-preview";
   preview.textContent="Edit the selected products, then preview changes.";
   const save=action("Save selected changes",async()=>{
    let operations;
    try{operations=calculate();}catch(e){preview.textContent=e.message;save.disabled=true;return;}
    if(!operations.length){preview.textContent="No changes to save.";save.disabled=true;return;}
    if(operations.length!==approvedCount){preview.textContent="Selection changed. Preview again before saving.";save.disabled=true;return;}
    if(!window.confirm("Save "+operations.length+" selected product changes to D1? Product identities remain unchanged. Changes to units and case sizes can affect PO calculations."))return;
    save.disabled=true;
    try{await batch(operations);}catch(e){preview.textContent=e.message;save.disabled=false;}
   });save.disabled=true;
   let approvedCount=0;
   const review=action("Preview changes",()=>{
    try{
     const operations=calculate();approvedCount=operations.length;
     preview.replaceChildren();
     if(!operations.length){preview.textContent="No changes to save.";save.disabled=true;return;}
     const summary=element("strong",operations.length+" product"+(operations.length===1?"":"s")+" will change");
     const list=element("ul");
     for(const op of operations.slice(0,12)){
      const p=product(m,m.rows[op.index-m.rowStart]);
      list.append(element("li",p.item+" — "+Object.entries(op.changes).map(([k,v])=>k+": "+v).join(", ")));
     }
     if(operations.length>12)list.append(element("li","…and "+(operations.length-12)+" more"));
     preview.append(summary,list,element("p","Product identities stay fixed. Unit and crate changes may require PO review."));
     save.disabled=false;
    }catch(e){preview.textContent=e.message;save.disabled=true;}
   });
   const cancel=action("Cancel",()=>{bulkPanel.hidden=true;bulkPanel.replaceChildren();});
   const tools=element("div");tools.className="product-batch-actions";tools.append(review,save,cancel);
   bulkPanel.replaceChildren(element("h4","Edit selected products · "+picked.length+" records"),
    element("p","Change product names, categories, units or crate / case sizes. Untouched fields stay unchanged."),
    table,preview,tools);
   bulkPanel.hidden=false;
   bulkPanel.scrollIntoView({block:"nearest"});
  });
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
  group.append(action("Select page",()=>{
   for(const i of visible){if(chosen.size>=50)break;chosen.add(i);}
   if(chosen.size===50)report.textContent="Maximum 50 products selected. Clear or save before selecting more.";
   render();
  }),action("Clear",()=>{chosen.clear();render();}),count,openBulk,mode,location,apply,toCategory,otherCategory,setCategory,report);
  container.insertBefore(group,wrap);container.insertBefore(bulkPanel,wrap);

 }
 category.addEventListener("change",()=>{page.index=0;chosen.clear();filter.value="";render();});
 function resetInline(){
  inlineIndex=null;
  const old=wrap.querySelector("[data-product-editor]");
  if(old){panel.replaceChildren();productTools.after(panel);old.remove();}
 }
 productTools.addEventListener("click",event=>{if(event.target.closest("button"))resetInline();},true);
 function render(keepInline=false){
  const editingIndex=keepInline===true?inlineIndex:null;
  if(inlineBusy)return;
  for(const n of container.querySelectorAll("[data-product-inline-lock]")){n.disabled=false;delete n.dataset.productInlineLock;}
  const batchEditor=container.querySelector(".product-batch-editor");
  if(batchEditor){batchEditor.hidden=true;batchEditor.replaceChildren();}
  resetInline();inlineIndex=editingIndex;
  refreshColumns();
  body.replaceChildren();visible.length=0;count.textContent=chosen.size+" selected";
  const q=normal(search.value),f=filter.value;
  const searchMatch=(...values)=>!q||values.some(v=>normal(v).includes(q));
  const rows=records.flatMap(({p,index})=>{
   if(catalogueView==="matching"||!productViewMatches(p,catalogueView))return [];
   const info=loc(m,p.id),refs=m.productAvailability?.references?.[sku(p.id)]||[];
   if(f==="unmatched"||f==="needs-supplier"&&!info.needsSupplier||f&&f!=="needs-supplier"&&!locationSelected(info.selected,f))return [];
   if(reviewOnly&&!savedIds.has(sku(p.id)))return [];
   if(category.value&&p.category!==category.value||!searchMatch(p.sku,p.id,p.item,p.category,...refs.map(r=>r.item),...locationCols.filter(c=>locationSelected(info.selected,c.key)).map(c=>c.name)))return [];
   return [{p,index,info,refs}];
  });
  if(catalogueView==="matching")for(const ref of pending)if((!category.value||category.value===ref.category)&&searchMatch(ref.item,ref.category,"warehouse"))rows.push({ref});
  const groupedRows=groupProductVariants(rows);
  const pageSize=40,last=Math.max(0,Math.ceil(rows.length/pageSize)-1);
  page.index=Math.min(last,Math.max(page.index,0));
  const start=page.index*pageSize;
  let priorGroup=null;
  for(const {p,index,info,refs,ref} of groupedRows.slice(start,start+pageSize)){
   const tr=body.insertRow();
   if(reviewOnly&&p&&savedIds.has(sku(p.id)))tr.classList.add("product-just-saved");
   if(mayEdit){
    const cell=tr.insertCell();cell.classList.add("product-select-cell");
    if(p){const box=element("input");box.type="checkbox";box.checked=chosen.has(index);box.setAttribute("aria-label","Select "+p.item);visible.push(index);box.onchange=()=>{if(box.checked){if(chosen.size>=50){box.checked=false;return;}chosen.add(index);}else chosen.delete(index);count.textContent=chosen.size+" selected";const editor=container.querySelector(".product-batch-editor");if(editor){editor.hidden=true;editor.replaceChildren();}};cell.append(box);}
   }
   const fields=p?[p.item,p.category,typeLabel(p)]:[ref.item,ref.category,[ref.size,ref.unit].join(" ")+" · "+ref.pack+"/pack"];
   const group=p?productVariantGroup(p):null,editing=mayEdit&&p&&inlineIndex===index,inputs={};
   if(editing)tr.dataset.productInline="";
   const inlineField=(key,type="text")=>{
    const field=element("input");field.type=type;field.value=String(p[key]??"");field.setAttribute("aria-label",key+" · "+p.item);
    if(type==="number"){field.min="0.0001";field.max="100000";field.step="any";}
    else field.maxLength=({item:180,category:80,unit:45}[key]||180);
    if(key==="category")field.setAttribute("list","product-category-list");
    inputs[key]=field;return field;
   };
   for(const [i,value] of fields.entries()){
    const cell=tr.insertCell();cell.textContent=value;
    if(p&&i===0){const identity=element("small","ID "+p.id+(p.sku?" · SKU "+p.sku:""));identity.className="product-id";cell.append(identity);}
    if(editing){
     cell.replaceChildren();
     if(i===0)cell.append(inlineField("item"),element("small","ID "+p.id+(p.sku?" · SKU "+p.sku:"")));
     if(i===1)cell.append(inlineField("category"));
     if(i===2){const unit=inlineField("unit"),pack=inlineField("case size","number");cell.append(element("small",String(p["Bottle Size"]??"")+" · unit / pack"),unit,pack);}
    }
    if(i===0)cell.classList.add("product-name-cell");
    if(i===0&&p&&group===priorGroup){cell.classList.add("product-variant-name");}
   }
   if(p){tr.classList.add(group===priorGroup?"product-variant-row":"product-group-start");priorGroup=group;}else priorGroup=null;
   const balance=p?m.productAvailability?.unitInventory?.[sku(p.id)]:null;
   for(const c of locationCols){
    const cell=tr.insertCell();
    const there=info?locationSelected(info.selected,c.key):false;
    cell.textContent=p?(there?"Y":"N")+(c.key==="warehouse"&&balance?" · "+balance.qty+" pcs":""):"—";
    if(c.key==="warehouse")cell.title=balance?"Recorded stock quantity; shortage checks enabled":"No inventory count: no equipment-shortage alerts";
    cell.setAttribute("aria-label",c.name+(there?" available":" not marked"));
    if(p&&mayEdit&&!editing){const toggle=action(there?"Y":"N",async()=>{toggle.disabled=true;const keys=new Set(info.selected);for(const k of there?(c.key==="warehouse"?unitKeys:[c.key]):locationKeys(c.key,info.selected))there?keys.delete(k):keys.add(k);try{await batch([{operation:"patch",index:index+m.rowStart,changes:{available_locations:JSON.stringify([...keys].sort())}}]);}catch(e){toggle.title=e.message;window.alert(e.message);toggle.disabled=false;}});toggle.setAttribute("aria-label",p.item+" · "+c.name+" · "+(there?"remove availability":"mark available"));toggle.setAttribute("aria-pressed",String(there));cell.replaceChildren(toggle);if(c.key==="warehouse"&&balance)cell.append(document.createTextNode(" · "+balance.qty+" pcs"));}
   }
   const buttons=tr.insertCell();
   if(ref){
    buttons.setAttribute("aria-label","Legacy reference "+ref.item);
    const inline=run=>{resetInline();const row=body.insertRow(tr.sectionRowIndex+1);row.dataset.productEditor="";
     const cell=row.insertCell();cell.colSpan=head.cells.length;cell.append(panel);run();};
    if(mayMatch)buttons.append(action("Match to existing product",()=>inline(()=>match(ref))));
    if(mayAdd)buttons.append(action("+ Add new record",()=>inline(()=>add({ref}))));
   }else{
    if(refs.length)buttons.title="Matching warehouse references: "+refs.map(r=>r.item).join(", ");
    if(info.needsSupplier)buttons.append(element("small","Supplier to assign · "));
    if(info.selected.some(k=>!locationCols.some(c=>c.key===k||c.key==="warehouse"&&isUnitKey(k))))buttons.append(element("small","Other mapped locations retained · review"));
    if(openOffers&&!editing){const offer=action("Suppliers",()=>openOffers({id:String(p.id),sku:String(p.sku||""),name:p.item}));offer.title="Supplier offers for this exact product";offer.setAttribute("aria-label","Supplier offers for "+p.item+" · ID "+p.id);buttons.append(offer);}
    if(editing){
     const save=action("Save",async()=>{
      if(inlineBusy)return;
      try{
       const changes=productInlineChanges(p,Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value])));
       if(!Object.keys(changes).length){inlineIndex=null;render();return;}
       if(("unit" in changes||"case size" in changes)&&!window.confirm("Unit or pack changes affect PO calculations. Save this product?"))return;
       inlineBusy=true;save.disabled=true;cancel.disabled=true;
       await batch([{operation:"patch",index:index+m.rowStart,changes}]);
      }catch(e){window.alert(e.message);}
      finally{inlineBusy=false;save.disabled=false;cancel.disabled=false;}
     });
     const cancel=action("Cancel",()=>{inlineIndex=null;render();});buttons.append(save,cancel);
    }else if(mayEdit){
     const quick=action("Edit",()=>{resetInline();inlineIndex=index;render(true);});quick.setAttribute("aria-label","Edit cells for "+p.item);buttons.append(quick);
     const btn=action("Details",()=>{
      resetInline();const editor=body.insertRow(tr.sectionRowIndex+1);editor.dataset.productEditor="";
      const cell=editor.insertCell();cell.colSpan=head.cells.length;cell.append(panel);edit(index);
     });btn.setAttribute("aria-label","Edit "+p.item);buttons.append(btn);
    }
    if(mayMatch&&!editing)for(const r of refs){
     const btn=action("Match",()=>match(r,sku(p.id)));btn.setAttribute("aria-label","Match warehouse reference "+r.item);buttons.append(btn);
    }
   }
  }
  if(!rows.length){const cell=body.insertRow().insertCell();cell.colSpan=head.cells.length;cell.textContent="No matching products or references.";}
  footer.firstElementChild.disabled=page.index===0;footer.lastElementChild.disabled=page.index===last;
  footer.hidden=rows.length<=pageSize;result.textContent=(start+1)+"–"+Math.min(start+pageSize,rows.length)+" of "+rows.length;
  if(inlineIndex!==null)for(const n of container.querySelectorAll("button,input,select"))if(!n.closest("[data-product-inline]")&&!n.disabled){n.disabled=true;n.dataset.productInlineLock="";}

 }
 search.value=query;search.addEventListener("input",()=>{page.index=0;chosen.clear();render();});
 filter.addEventListener("change",()=>{page.index=0;chosen.clear();render();});render();
}
export function showProductMatch(m,ref,existing,save){
 const panel=m.container.querySelector(".admin-edit-form");
 if(!panel)return;
 panel.replaceChildren(element("h4","Match "+ref.item+" to an existing product"),
  element("p","Reference pack: "+ref.size+" "+ref.unit+" · "+ref.pack+" per pack. Compare like for like before saving."));
 const search=element("input");search.type="search";search.placeholder="Find a product";
 const select=element("select"),label=element("label","Matched product");label.append(select);
 const searchLabel=element("label","Find product");searchLabel.append(search);
 const products=m.rows.map(row=>product(m,row)).filter(x=>x.id&&x.item&&(productMasterType(ref)==="review"||productMasterType(x)===productMasterType(ref)));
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
  select.replaceChildren(new Option("Choose the matching product",""),...items.map(p=>new Option(p.item+" · "+typeLabel(p),sku(p.id))));
  select.value=old;submit.disabled=!select.value;
 };
 search.addEventListener("input",draw);select.addEventListener("change",()=>{submit.disabled=!select.value;});
 panel.append(searchLabel,label,tools);draw();panel.scrollIntoView({block:"nearest"});search.focus();
}

export function productPreset(seed={}){
 // A neutral form for every product; never infer a category or product variant from a shortcut.
 const base={"Bottle Size":1,Yield:1,unit:"Each","case size":1,unit_price:0,price_basis:"Single"};
 const ref=seed.ref;
 if(seed.beerKeg)return {...base,item:seed.beerKeg,category:"Beer Keg",unit:"Keg","Bottle Size":"",unit_price:"",price_basis:"Single"};
 return ref?{...base,item:ref.item,category:ref.category,"Bottle Size":ref.size,unit:ref.unit,
  Yield:ref.size,"case size":ref.pack,price_basis:ref.pack>1?"Pack":"Single"}:base;
}

