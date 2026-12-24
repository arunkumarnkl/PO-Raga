import {mountCatalogueImport} from "./supplier-catalogue-import.mjs";
// Compact inline CCLG offer editor and staged Product Matching. Product and supplier IDs come from masters.
const el=(tag,text="")=>{const n=document.createElement(tag);n.textContent=String(text??"");return n;};
const button=(label,fn)=>{const n=el("button",label);n.type="button";n.onclick=fn;return n;};
const input=(type,value,label)=>{const n=el("input");n.type=type;n.value=String(value??"");n.setAttribute("aria-label",label);return n;};
const select=(options,value,label)=>{const n=el("select");for(const [id,name] of options)n.add(new Option(name,id));n.value=String(value??"");n.setAttribute("aria-label",label);return n;};
const gbp=p=>p==null?"Not set":"£"+(p/100).toFixed(2);
const norm=v=>String(v??"").toLowerCase().trim();
const pence=s=>{if(s==="")return null;if(!/^\d+(?:\.\d{1,2})?$/.test(s))throw Error("Enter a price with up to two decimal places.");return Math.round(Number(s)*100);};
// Product IDs and supplier catalogue SKUs are distinct; both must agree.
export function exactOfferProduct(masters,scope){
 if(!scope?.id||!scope?.sku)return null;
 const matches=masters.filter(p=>String(p.sku)===String(scope.sku));
 return matches.length===1&&String(matches[0].productId)===String(scope.id)?matches[0]:null;
}
export function filterOffers(offers,masters,suppliers,f){
 const products=new Map(masters.map(x=>[x.sku,x])),names=new Map(suppliers.map(x=>[x.id,x.name]));
 return offers.filter(r=>{
  const p=products.get(r.master_sku);
  return (!f.masterSku||r.master_sku===f.masterSku)&&(!f.masterType||(p?.masterType||(!p?"review":"cclg"))===f.masterType)&&(!f.category||p?.category===f.category)&&(!f.supplier||r.supplier_id===f.supplier)&&(!f.variety||norm(r.variety).includes(norm(f.variety)))&&(!f.availability||(f.availability==="yes")===!!r.available)&&(!f.basis||r.price_basis===f.basis)&&(!f.cost||f.cost==="missing"&&r.pack_price_pence==null||f.cost==="priced"&&r.pack_price_pence!=null)&&(!f.query||norm([r.master_sku,p?.name,r.supplier_name,r.supplier_code,r.variety,names.get(r.supplier_id),r.calculation_code].join(" ")).includes(norm(f.query)));
 });
}
export async function mountSupplierCatalogue({host,call,active,canCreateProduct=false,productScope=null,onBack}){
 const path="/api/ops/supplier-catalogue",status=el("p","Loading supplier catalogue…");status.setAttribute("role","status");host.replaceChildren(status);
 let data,editing=null,busy=false,view="list";const filters={};
 try{data=await call(path);}catch(e){if(active())status.textContent=e.message;return;}
 if(!active())return;
 const scoped=productScope?exactOfferProduct(data.masters,productScope):null;
 const back=productScope?button("← Product",()=>{if(!editing&&!busy)onBack?.();}):null;
 if(productScope&&!scoped){
  status.textContent="This product has no unique classified supplier SKU. Review its product record before adding supplier offers.";
  host.replaceChildren(back,status);return;
 }
 if(scoped)filters.masterSku=scoped.sku;
 const toolbar=el("div");toolbar.className="product-editor-strip";
 const controls=el("div");controls.className="product-editor-strip";
 const wrap=el("div");wrap.className="cclg-catalogue-scroll";
 const table=el("table");table.className="cclg-catalogue-table";wrap.append(table);
 const history=el("div");
 const product=sku=>data.masters.find(x=>x.sku===sku),supplier=id=>data.suppliers.find(x=>x.id===id);
 const opt=(options,placeholder)=>[["",placeholder],...options];
 const addFilter=(label,key,node)=>{const field=el("label",label);field.append(node);node.oninput=()=>{filters[key]=node.value;draw();};controls.append(field);};
 addFilter("Product master","masterType",select([["","All masters"],["soft","Soft Beverages"],["alcohol","Alcohol"],["cclg","CCLG"],["review","Unmatched / historical offers"]],"","Product master"));
 addFilter("Search","query",input("search","","Search item or supplier code"));
 addFilter("Category","category",select(opt([...new Set(data.masters.map(p=>p.category))].sort().map(x=>[x,x]),"All categories"),"","Category"));
 addFilter("Supplier","supplier",select(opt(data.suppliers.map(s=>[s.id,s.name]),"All suppliers"),"","Supplier filter"));
 addFilter("Variety","variety",input("search","","Variety / design filter"));
 addFilter("Availability","availability",select([["","All Items"],["yes","Available"],["no","Unavailable"]],"","Availability"));
 addFilter("Basis","basis",select([["","All"],["hire","Hire"],["purchase","Purchase"]],"","Price basis"));
 if(data.mayViewPrices)addFilter("Cost","cost",select([["","All"],["priced","Price entered"],["missing","Price missing"]],"","Cost filter"));
 const add=button("+ Add supplier offer",()=>{if(editing||busy)return;view="list";editing={master_sku:scoped?.sku||"",supplier_id:filters.supplier||"",supplier_name:product(scoped?.sku)?.name||"",supplier_code:"",variety:"",pack_size:product(scoped?.sku)?.packSize||1,minimum_quantity:0,pack_price_pence:null,price_basis:["soft","alcohol"].includes(scoped?.masterType||filters.masterType)?"purchase":filters.basis||"hire",available:1,effective_date:new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/London",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())};draw();});
 add.hidden=!data.editable;
 const refresh=button("Refresh",async()=>{if(busy||editing)return;try{data=await call(path);if(active())draw();}catch(e){if(active())status.textContent=e.message;}});
 const count=el("span");
 const listView=button("Supplier offers",()=>{if(!editing&&!busy){view="list";draw();}});
 const matrixView=button("Unit price matrix",()=>{if(!editing&&!busy){view="matrix";draw();}});
 matrixView.hidden=!data.mayViewPrices;
 if(back)toolbar.append(back);toolbar.append(add,refresh,listView,matrixView,count);
 const display=(tr,value)=>{const td=tr.insertCell();if(value instanceof Node)td.append(value);else td.textContent=String(value??"");return td;};
 function editor(tr,r){
  const fields={};
  const set=(key,node)=>{fields[key]=node;display(tr,node);return node;};
  const master=set("masterSku",select(opt(data.masters.filter(x=>(!scoped||x.sku===scoped.sku)&&(!filters.masterType||x.masterType===filters.masterType||x.sku===r.master_sku)).map(x=>[x.sku,x.name+" · "+[x.size,x.unit,x.packSize+"/pack"].filter(Boolean).join(" ")]),"Select product"),r.master_sku,"Master product"));master.disabled=!!r.offer_id||!!scoped;
  const cat=display(tr,product(r.master_sku)?.category||"—");
  const sup=set("supplierId",select(opt(data.suppliers.map(x=>[x.id,x.name]),"Select supplier"),r.supplier_id,"Supplier"));sup.disabled=!!r.offer_id;
  const name=set("supplierName",input("text",r.supplier_name,"Supplier product name"));
  const scopeSupplier=()=>{const p=product(master.value),prior=sup.value;if(!r.offer_id){sup.replaceChildren(new Option("Select supplier",""));for(const s of data.suppliers.filter(s=>!p||(p.masterType==="cclg"?(!s.masterTypes?.length||s.masterTypes.includes("cclg")):s.masterTypes?.includes(p.masterType))))sup.add(new Option(s.name,s.id));sup.value=prior;if(sup.options.length===1)sup.options[0].textContent="No eligible supplier — check Master Settings";}
   const drinks=p?.masterType==="soft"||p?.masterType==="alcohol";if(drinks){fields.priceBasis.value="purchase";fields.calculationCode.value="";}fields.priceBasis.disabled=!!drinks;fields.calculationCode.disabled=!!drinks;};
  master.onchange=()=>{const p=product(master.value);cat.textContent=p?.category||"—";if(!name.value)name.value=p?.name||"";if(p)fields.packSize.value=p.packSize;scopeSupplier();};
  set("supplierCode",input("text",r.supplier_code,"Supplier code"));set("variety",input("text",r.variety,"Variety / design"));
  const pack=set("packSize",input("number",r.pack_size,"Pack / crate size"));pack.min="1";pack.step="1";
  const min=set("minimumQuantity",input("number",r.minimum_quantity,"Minimum quantity"));min.min="0";min.step="1";
  set("priceBasis",select([["hire","Hire"],["purchase","Purchase"]],r.price_basis,"Hire or purchase"));
  let price;
  if(data.mayViewPrices){
   price=data.mayEditPrices?set("packPricePence",input("number",r.pack_price_pence==null?"":(r.pack_price_pence/100).toFixed(2),"Cost per pack GBP")):null;
   if(price){price.min="0";price.step=".01";}else display(tr,gbp(r.pack_price_pence));
   const perUnit=display(tr,r.pack_price_pence==null?"—":gbp(r.pack_price_pence/r.pack_size));
   const update=()=>{try{const p=price?pence(price.value):r.pack_price_pence;perUnit.textContent=p==null||Number(pack.value)<=0?"—":gbp(p/Number(pack.value));}catch{perUnit.textContent="Review";}};
   pack.oninput=update;if(price)price.oninput=update;
  }
  set("available",select([["1","Available"],["0","Unavailable"]],r.available,"Availability"));
  set("effectiveDate",input("date",r.effective_date,"Effective date"));
  set("calculationCode",select(opt(data.calculationCodes.map(x=>[x.code,x.name]),"Not mapped"),r.calculation_code||"","CCLG calculation item"));
  scopeSupplier();
  const td=tr.insertCell();
  const save=button("Save",async()=>{
   if(busy||!active())return;
   let payload;try{
    const code=fields.calculationCode.value;
    if(code&&code!==(r.calculation_code||"")&&!window.confirm("Confirm this calculation item mapping? Existing CCLG formulas will not change."))return;
    payload={offerId:r.offer_id||undefined,expectedRevision:r.revision||0,masterSku:master.value,supplierId:sup.value,supplierName:name.value,supplierCode:fields.supplierCode.value,variety:fields.variety.value,packSize:Number(pack.value),minimumQuantity:Number(min.value),priceBasis:fields.priceBasis.value,available:fields.available.value==="1",effectiveDate:fields.effectiveDate.value,calculationCode:code||null,confirmCalculationMapping:!!code,...(price?{packPricePence:pence(price.value)}:{})};
   }catch(e){status.textContent=e.message;return;}
   busy=true;save.disabled=true;cancel.disabled=true;status.textContent="Saving offer…";
   try{await call(path,"POST",payload);if(!active())return;editing=null;data=await call(path);if(active()){status.textContent="Supplier offer saved.";draw();}}
   catch(e){if(active())status.textContent=e.message;}
   finally{busy=false;save.disabled=false;cancel.disabled=false;}
  });
  const cancel=button("Cancel",()=>{if(!busy){editing=null;draw();}});td.append(save,cancel);
 }
 function drawMatrix(){
  const offers=filterOffers(data.offers,data.masters,data.suppliers,filters);
  const suppliers=data.suppliers.filter(s=>!filters.supplier||s.id===filters.supplier);
  const byProduct=new Map();
  for(const r of offers){
   if(!byProduct.has(r.master_sku))byProduct.set(r.master_sku,new Map());
   const grouped=byProduct.get(r.master_sku);
   if(!grouped.has(r.supplier_id))grouped.set(r.supplier_id,[]);
   grouped.get(r.supplier_id).push(r);
  }
  table.replaceChildren();
  const head=table.createTHead().insertRow();
  for(const label of ["Product","Category",...suppliers.map(s=>s.name)]){const th=el("th",label);th.scope="col";head.append(th);}
  const body=table.createTBody();
  const rows=[...byProduct.entries()].sort(([a],[b])=>(product(a)?.name||a).localeCompare(product(b)?.name||b));
  for(const [sku,grouped] of rows){
   const tr=body.insertRow(),p=product(sku);
   display(tr,p?.name||sku+" · Master review required");display(tr,p?.category||"—");
   for(const s of suppliers){
    const td=tr.insertCell(),matches=grouped.get(s.id)||[];
    if(!matches.length){td.textContent="—";continue;}
    for(const r of matches){
     const line=el("div");line.style.whiteSpace="normal";
     const validPack=Number.isSafeInteger(Number(r.pack_size))&&Number(r.pack_size)>0;
     const unit=r.pack_price_pence==null||!validPack?"Price not set":gbp(r.pack_price_pence/Number(r.pack_size))+" / item";
     line.append(el("div",[r.variety||r.supplier_name,r.price_basis,r.available?"Available":"Unavailable",r.pack_size+"/pack"].filter(Boolean).join(" · ")));
     if(data.editable&&data.mayEditPrices&&validPack){
      const unitInput=input("number",r.pack_price_pence==null?"":(r.pack_price_pence/Number(r.pack_size)/100).toFixed(2),"Unit price GBP · "+(p?.name||sku)+" · "+s.name+" · "+(r.variety||r.supplier_name));
      unitInput.min="0";unitInput.step=".01";unitInput.disabled=busy;
      const savePrice=button("Save price",async()=>{
       if(busy||!active())return;
       let next;try{const entered=pence(unitInput.value);next=entered==null?null:entered*Number(r.pack_size);if(next!=null&&!Number.isSafeInteger(next))throw Error("Price is too large.");}catch(e){status.textContent=e.message;return;}
       if(next===r.pack_price_pence){status.textContent="Price unchanged.";return;}
       busy=true;savePrice.disabled=true;unitInput.disabled=true;
       try{
        await call(path,"POST",{offerId:r.offer_id,expectedRevision:r.revision,masterSku:r.master_sku,supplierId:r.supplier_id,supplierName:r.supplier_name,supplierCode:r.supplier_code,variety:r.variety,packSize:Number(r.pack_size),minimumQuantity:Number(r.minimum_quantity),priceBasis:r.price_basis,available:!!r.available,effectiveDate:r.effective_date,calculationCode:r.calculation_code||null,confirmCalculationMapping:!!r.calculation_code,packPricePence:next});
        if(!active())return;data=await call(path);if(active())status.textContent="Unit price saved.";
       }catch(e){if(active())status.textContent=e.message;}
       finally{busy=false;if(active())draw();}
      });
      savePrice.disabled=true;
      unitInput.oninput=()=>{savePrice.disabled=busy||unitInput.value===(r.pack_price_pence==null?"":(r.pack_price_pence/Number(r.pack_size)/100).toFixed(2));};
      line.append(unitInput,savePrice);
     }else line.append(el("strong",unit));
     if(data.editable){const edit=button("Edit",()=>{if(!editing&&!busy){editing=r;view="list";draw();}});edit.setAttribute("aria-label","Edit "+(p?.name||sku)+" · "+s.name+" · "+(r.variety||r.supplier_name));line.append(edit);}
     td.append(line);
    }
   }
  }
  if(!rows.length){const td=body.insertRow().insertCell();td.colSpan=2+suppliers.length;td.textContent="No matching supplier offers.";}
  count.textContent=rows.length+" product(s) · "+offers.length+" offer(s)";
 }
 function draw(){
  if(scoped&&!exactOfferProduct(data.masters,productScope)){
   status.textContent="Product identity changed. Return to Products and refresh.";back.disabled=false;
   host.replaceChildren(back,status);return;
  }
  listView.setAttribute("aria-pressed",String(view==="list"));
  matrixView.setAttribute("aria-pressed",String(view==="matrix"));
  listView.disabled=matrixView.disabled=!!editing||busy;if(back)back.disabled=!!editing||busy;
  if(view==="matrix"&&!editing&&data.mayViewPrices){add.disabled=refresh.disabled=busy;for(const n of controls.querySelectorAll("input,select"))n.disabled=false;drawMatrix();return;}
  const headings=["Master product","Category","Supplier","Supplier item","Supplier code","Variety / design","Pack / crate","Min. qty","Basis",...(data.mayViewPrices?["Cost / pack (£)","Cost / item (£)"]:[]),"Availability","Effective date","Calculation item","Actions"];
  table.replaceChildren();const head=table.createTHead().insertRow();for(const x of headings)head.append(el("th",x));const body=table.createTBody();
  const rows=filterOffers(data.offers,data.masters,data.suppliers,filters);
  if(editing&&!editing.offer_id)editor(body.insertRow(),editing);
  if(editing?.offer_id&&!rows.some(r=>r.supplier_id===editing.supplier_id&&r.offer_id===editing.offer_id))rows.unshift(editing);
  for(const r of rows){
   const tr=body.insertRow();if(editing?.offer_id&&editing.offer_id===r.offer_id&&editing.supplier_id===r.supplier_id){editor(tr,editing);continue;}
   const p=product(r.master_sku);
   for(const v of [p?.name||"Master review required",p?.category||"—",supplier(r.supplier_id)?.name||r.supplier_id,r.supplier_name,r.supplier_code,r.variety,r.pack_size,r.minimum_quantity,r.price_basis,...(data.mayViewPrices?[gbp(r.pack_price_pence),r.pack_price_pence==null?"—":gbp(r.pack_price_pence/r.pack_size)]:[]),r.available?"Available":"Unavailable",r.effective_date,(data.calculationCodes.find(x=>x.code===r.calculation_code)?.name||(r.calculation_code?"Review mapping":"—"))])display(tr,v);
   const td=tr.insertCell();
   if(data.editable){const edit=button("Edit",()=>{if(!editing&&!busy){editing=r;draw();}});edit.disabled=!!editing;td.append(edit);}
   if(data.mayViewPrices){td.append(button("History",async()=>{try{const h=await call(path+"?supplier="+encodeURIComponent(r.supplier_id)+"&history="+encodeURIComponent(r.offer_id));if(!active())return;history.replaceChildren(el("h4","Price history · "+r.supplier_name),button("Close",()=>history.replaceChildren()));for(const x of h.history)history.append(el("p","Revision "+x.revision+" · "+x.snapshot.effectiveDate+" · "+gbp(x.snapshot.packPricePence)+" / pack · "+x.snapshot.priceBasis));}catch(e){if(active())status.textContent=e.message;}}));}
  }
  add.disabled=refresh.disabled=!!editing||busy;for(const n of controls.querySelectorAll("input,select"))n.disabled=!!editing;
  count.textContent=rows.length+" offer(s)";
  if(!rows.length&&!editing){const tr=body.insertRow(),td=tr.insertCell();td.colSpan=headings.length;td.textContent="No matching supplier offers. Add a row against an existing product.";}
 }
 status.textContent="Supplier rates are per pack; cost per item is derived. A dash in the matrix means no matching offer, not confirmed unavailability. Existing routing and issued POs are unchanged.";
 if(scoped){
  const heading=el("strong",scoped.name+" · SKU "+scoped.sku);heading.className="product-scope-title";toolbar.prepend(heading);
  // The selected product is locked; unrelated categories and products cannot enter the view.
  for(const label of [...controls.children])if(["Product master","Category"].some(t=>label.firstChild?.textContent===t))label.hidden=true;
 }
 host.replaceChildren(toolbar,controls,wrap,status,history);draw();
 if(!scoped&&data.editable&&data.mayEditPrices)mountCatalogueImport({host,call,active,canCreateProduct,getData:()=>data,canStart:()=>!editing&&!busy,onApplied:async()=>{data=await call(path);if(active())draw();}});
}
