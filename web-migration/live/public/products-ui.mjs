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
 fieldset.append(element("legend","Availability only"));
 const selected=isNew?(warehouse?["warehouse"]:[]):loc(m,id).selected;
 for(const col of columns(m)){
  const label=element("label",col.name),c=element("input");
  c.type="checkbox";c.value=col.key;c.checked=selected.includes(col.key);label.prepend(c);fieldset.append(label);checks.push(c);
 }
 const serialize=()=>JSON.stringify(checks.filter(c=>c.checked).map(c=>c.value).sort());
 return {fieldset,initial:serialize(),value:serialize};
}
export function renderProductCatalog({m,container,query,toolbar,mayAdd,mayEdit,mayMatch,edit,add,match,batch}){
 container.replaceChildren();
 const search=toolbar(container);
 search.placeholder="Search SKU, product, category or location";
 const tools=search.closest(".admin-edit-toolbar");
 if(mayAdd)tools.append(action("+ Add warehouse item",()=>add({warehouse:true})),action("+ Add glass crate",()=>add({glass:true})));
 const filter=element("select"),label=element("label","Availability ");
 filter.append(new Option("All products and references",""),...columns(m).map(c=>new Option(c.name,c.key)),
  new Option("Supplier to assign","needs-supplier"),new Option("Unmatched warehouse references","unmatched"));
 label.append(filter);tools.append(label);
 const panel=element("div");panel.className="admin-edit-form";panel.id="admin-current-edit";
 container.append(panel);
 const wrap=element("div"),table=element("table"),head=table.createTHead().insertRow(),body=table.createTBody();
 wrap.className="admin-directory";wrap.append(table);container.append(wrap);
 const locationCols=columns(m);
 for(const label of [...(mayEdit?["Select"]:[]),"SKU","Product name","Category","Size / pack",...locationCols.map(c=>c.name),"Warehouse reference","Actions"]){
  const th=element("th",label);th.scope="col";head.append(th);
 }
 const footer=element("div"),result=element("span"),page={index:0};
 footer.className="admin-edit-toolbar";footer.append(action("Previous",()=>{page.index--;render();}),result,action("Next",()=>{page.index++;render();}));
 container.append(footer);
 const records=m.rows.map((row,index)=>({p:product(m,row),index})).filter(x=>x.p.id&&x.p.item);
 const pending=m.productAvailability?.unmatched||[];
 const categories=[...new Set(records.map(r=>r.p.category).filter(Boolean))].sort();
 const category=element("select"),categoryLabel=element("label","Category ");
 category.append(new Option("All categories",""),...categories.map(v=>new Option(v,v)));categoryLabel.append(category);tools.append(categoryLabel);
 const chosen=new Set(),count=element("span"),visible=[];
 if(mayEdit){
  const field=element("select"),value=element("input"),report=element("span");
  for(const [key,title] of [["category","Category"],["case size","Units per pack / glasses per crate"],["unit","Unit"],["Source","PO source"]])field.append(new Option(title,key));
  field.setAttribute("aria-label","Batch field");value.placeholder="New value";value.setAttribute("aria-label","Batch value");
  const apply=action("Apply to selected",async()=>{
   if(!chosen.size||chosen.size>50){report.textContent="Select 1–50 products.";return;}
   const v=value.value.trim();
   if(!v||field.value==="case size"&&(!Number.isSafeInteger(Number(v))||Number(v)<1)||field.value==="category"&&!categories.includes(v)||field.value==="Source"&&!["Supplier","Majestics","Unit"].includes(v)){report.textContent="Enter a valid value for the selected field.";return;}
   apply.disabled=true;
   try{await batch([...chosen].map(index=>({operation:"patch",index:index+m.rowStart,changes:{[field.value]:v}})));}catch(e){report.textContent=e.message;}finally{apply.disabled=false;}
  });
  const group=element("fieldset");group.append(element("legend","Batch edit products"),action("Select page",()=>{visible.forEach(i=>chosen.add(i));render();}),action("Clear selection",()=>{chosen.clear();render();}),count,field,value,apply,report);container.insertBefore(group,wrap);
 }
 category.addEventListener("change",()=>{page.index=0;chosen.clear();render();});
 function render(){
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
   for(const c of locationCols){
    const cell=tr.insertCell();
    const there=info?.selected.includes(c.key);
    cell.textContent=there?"✓":"—";
    cell.setAttribute("aria-label",c.name+(there?" available":" not marked"));
   }
   const refCell=tr.insertCell(),buttons=tr.insertCell();
   if(ref){
    refCell.textContent="Needs match";
    if(mayMatch)buttons.append(action("Match to existing product",()=>match(ref)));
    if(mayAdd)buttons.append(action("Add as product",()=>add({warehouse:true,ref})));
   }else{
    refCell.textContent=refs.map(r=>r.item).join(", ")||"—";
    if(info.needsSupplier)refCell.append(element("small"," · Supplier to assign"));
    if(mayEdit){
     const btn=action("Edit",()=>edit(index));btn.setAttribute("aria-label","Edit "+p.item);buttons.append(btn);
    }
    if(mayMatch)for(const r of refs){
     const btn=action("Match",()=>match(r,sku(p.id)));btn.setAttribute("aria-label","Match warehouse reference "+r.item);buttons.append(btn);
    }
   }
  }
  if(!rows.length){const cell=body.insertRow().insertCell();cell.colSpan=locationCols.length+6;cell.textContent="No matching products or references.";}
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
  select.replaceChildren(new Option("Choose the matching SKU",""),...items.map(p=>new Option(sku(p.id)+" · "+p.item+" · "+typeLabel(p),sku(p.id))));
  select.value=old;submit.disabled=!select.value;
 };
 search.addEventListener("input",draw);select.addEventListener("change",()=>{submit.disabled=!select.value;});
 panel.append(searchLabel,label,tools);draw();panel.scrollIntoView({block:"nearest"});search.focus();
}

export function productPreset(seed){
  const ref=seed.ref,preset=seed.glass?{category:"Glasses","Bottle Size":1,Yield:1,unit:"Crate",price_basis:"Pack"}:ref?{item:ref.item,category:ref.category,"Bottle Size":ref.size,unit:ref.unit,Yield:ref.size,"case size":ref.pack,price_basis:ref.pack>1?"Pack":"Single"}:{};
 return preset;
}

export const crateHint="Enter glasses per crate in Case size. Use a separate product for each supplier or variety with a different crate size.";
