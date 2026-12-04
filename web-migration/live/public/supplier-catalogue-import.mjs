import {openPriceWorkbook} from "./price-import.mjs";
export const HEADERS=["Master SKU","Supplier ID","Offer ID","Supplier item","Supplier code","Variant","Pack size","Minimum quantity","Basis","Cost per pack GBP","Available","Effective date","Calculation code"];
const clean=v=>String(v??"").trim(),norm=v=>clean(v).toLowerCase();
const key=r=>JSON.stringify([r.supplierId,r.masterSku,norm(r.supplierCode||r.supplierName),norm(r.variety),r.priceBasis]);
export const exactMatchSuggestions=(name,masters)=>{const n=norm(name).replace(/\s+/g," ");return n?masters.filter(p=>norm(p.name).replace(/\s+/g," ")===n).map(p=>p.sku):[];};
const fromOffer=r=>({supplierId:r.supplier_id,masterSku:r.master_sku,supplierName:r.supplier_name,supplierCode:r.supplier_code,variety:r.variety,priceBasis:r.price_basis});
export function planCatalogueImport(matrix,data){
 const header=(matrix[0]||[]).map(norm),indices=HEADERS.map(h=>header.indexOf(norm(h)));
 if(indices.some(i=>i<0)||new Set(indices).size!==indices.length||HEADERS.some(h=>header.filter(x=>x===norm(h)).length!==1))throw Error("Use the catalogue template headers, including optional columns.");
 const entries=[],counts=new Map();
 for(let i=1;i<matrix.length;i++){
  const row=matrix[i];if(!row?.some(v=>clean(v)))continue;
  const [masterSku,supplierId,offerId,supplierName,supplierCode,variety,pack,min,basis,price,available,effectiveDate,calculationCode]=indices.map(j=>clean(row[j]));
  const old=offerId?data.offers.find(r=>r.offer_id===offerId&&r.supplier_id===supplierId):null;
  const priceBasis=norm(basis),packSize=Number(pack),minimumQuantity=min===""?0:Number(min),packPricePence=price===""?null:/^\d+(?:\.\d{1,2})?$/.test(price)?Math.round(Number(price)*100):NaN;
  const payload={masterSku,supplierId,offerId:offerId||undefined,expectedRevision:old?.revision||0,supplierName,supplierCode,variety,packSize,minimumQuantity,priceBasis,packPricePence,available:norm(available)==="yes",effectiveDate,calculationCode:calculationCode||null,confirmCalculationMapping:!!calculationCode,importReviewed:true};
  const k=key(payload);let issue="";
  if(!data.masters.some(p=>p.sku===masterSku))issue="Master SKU not matched";
  else if(!data.suppliers.some(s=>s.id===supplierId))issue="Supplier ID not matched";
  else if(["soft","alcohol"].includes(data.masters.find(p=>p.sku===masterSku)?.masterType)&&!data.suppliers.find(s=>s.id===supplierId)?.masterTypes?.includes(data.masters.find(p=>p.sku===masterSku).masterType))issue="Supplier routing does not match product master";
  else if(data.masters.find(p=>p.sku===masterSku)?.masterType==="cclg"&&data.suppliers.find(s=>s.id===supplierId)?.masterTypes?.length&&!data.suppliers.find(s=>s.id===supplierId).masterTypes.includes("cclg"))issue="Supplier routing does not match product master";
  else if(["soft","alcohol"].includes(data.masters.find(p=>p.sku===masterSku)?.masterType)&&(priceBasis!=="purchase"||calculationCode))issue="Drinks require purchase basis and no CCLG calculation code";
  else if(offerId&&(!old||old.master_sku!==masterSku))issue="Offer ID / supplier / SKU mismatch";
  else if(!supplierName)issue="Supplier item required";
  else if(!pack||!Number.isSafeInteger(packSize)||packSize<1||packSize>100000||!Number.isSafeInteger(minimumQuantity)||minimumQuantity<0||minimumQuantity>1000000)issue="Invalid pack or minimum quantity";
  else if(!["hire","purchase"].includes(priceBasis)||!["yes","no"].includes(norm(available)))issue="Use hire/purchase and yes/no";
  else if(packPricePence!==null&&(!Number.isSafeInteger(packPricePence)||packPricePence<0||packPricePence>1000000000))issue="Invalid GBP pack price";
  else if(!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)||!Number.isFinite(Date.parse(effectiveDate+"T00:00:00Z"))||new Date(effectiveDate+"T00:00:00Z").toISOString().slice(0,10)!==effectiveDate)issue="Effective date must be YYYY-MM-DD text";
  else if(old&&effectiveDate<old.effective_date)issue="Effective date predates current offer";
  else if(calculationCode&&!data.calculationCodes.some(c=>c.code===calculationCode))issue="Unknown exact calculation code";
  else if(data.offers.some(r=>key(fromOffer(r))===k&&r.offer_id!==offerId))issue="Existing matching offer — use its Offer ID";
  const idKey=offerId?JSON.stringify([supplierId,offerId]):null;
  if(!issue){counts.set(k,(counts.get(k)||0)+1);if(idKey)counts.set(idKey,(counts.get(idKey)||0)+1);}
  entries.push({line:i+1,payload,key:k,idKey,issue,oldPrice:old?.pack_price_pence??null});
 }
 for(const e of entries)if(!e.issue&&(counts.get(e.key)>1||e.idKey&&counts.get(e.idKey)>1))e.issue="Duplicate offer in workbook";
 return entries;
}
const el=(tag,text="")=>{const n=document.createElement(tag);n.textContent=String(text??"");return n;};
const button=(label,fn)=>{const n=el("button",label);n.type="button";n.onclick=fn;return n;};
const csv=v=>{let s=String(v??"");if(/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
function download(rows,name){
 const url=URL.createObjectURL(new Blob(["\uFEFF"+rows.map(r=>r.map(csv).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
 const a=el("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function mountCatalogueImport({host,call,active,getData,onApplied,canStart,canCreateProduct=false}){
 const section=el("details"),file=el("input"),sheet=el("select"),status=el("p"),preview=el("div");file.type="file";file.accept=".xlsx,.csv";status.setAttribute("role","status");sheet.setAttribute("aria-label","Catalogue worksheet");
 let version=0,workbook=null,busy=false,draftRows=null,draftRevision=0,draftReady=false;
 const template=button("Download CSV template",()=>download([HEADERS],"CCLG-Catalogue-Template.csv"));
 const exportBtn=button("Export current offers",()=>{
  const d=getData();download([HEADERS,...d.offers.map(r=>[r.master_sku,r.supplier_id,r.offer_id,r.supplier_name,r.supplier_code,r.variety,r.pack_size,r.minimum_quantity,r.price_basis,r.pack_price_pence==null?"":(r.pack_price_pence/100).toFixed(2),r.available?"Yes":"No",r.effective_date,r.calculation_code||""])],"CCLG-Current-Offers.csv");
 });
 const ids=button("Export SKU and supplier references",()=>{const d=getData();download([["Master SKU","Common item","Category","Supplier ID","Supplier"],...d.masters.map(p=>[p.sku,p.name,p.category,"",""]),...d.suppliers.map(s=>["","","",s.id,s.name])],"CCLG-Reference-IDs.csv");});
 const draftPath="/api/ops/supplier-catalogue-draft";
 const saveDraft=button("Save matching draft",async()=>{if(busy||!active()||!draftRows||!draftReady)return;busy=true;try{const saved=await call(draftPath,"POST",{expectedRevision:draftRevision,rows:draftRows});draftRevision=saved.revision;status.textContent="Matching draft saved · revision "+draftRevision+". No supplier offers changed.";}catch(e){status.textContent=e.message;}finally{busy=false;}});
 const resume=button("Resume saved draft",async()=>{if(busy||!active())return;if(draftRows&&!window.confirm("Replace current unsaved matching work with saved draft?"))return;try{const d=await call(draftPath);if(!active())return;draftRevision=d.revision;draftReady=true;draftRows=d.rows.length?d.rows:null;if(!draftRows){status.textContent="No saved matching draft.";return;}await render(draftRows);}catch(e){status.textContent=e.message;}});
 function createProductEditor(target,row,indexes,fresh,kind){
  if(busy||!active()||!canStart())return;
  preview.querySelector("[data-matching-create]")?.remove();
  const panel=el("section");panel.dataset.matchingCreate="";panel.className="product-editor-strip";
  const fields={};const field=(key,label,node)=>{fields[key]=node;const l=el("label",label);l.append(node);panel.append(l);return node;};
  const select=(pairs,value)=>{const n=el("select");for(const [id,name] of pairs)n.add(new Option(name,id));n.value=value;return n;};
  const input=(value,type="text")=>{const n=el("input");n.type=type;n.value=String(value??"");if(type==="number"){n.min="0.000001";n.step="any";}return n;};
  panel.append(el("h4",kind==="variant"?"New variant · create distinct product":"New product · create master record"));
  const masterType=field("masterType","Master",select([["","Choose master"],["soft","Soft Beverages"],["alcohol","Alcohol"],["cclg","CCLG"]],""));
  const parent=kind==="variant"?field("parentSku","Parent product",select([["","Choose existing product"],...fresh.masters.map(m=>[m.sku,m.name+" · "+m.category+" · "+[m.size,m.unit,m.packSize+" / pack"].filter(Boolean).join(" ")])],row.payload.masterSku)) : null;
  const name=field("item","Master product name",input(row.payload.supplierName)),category=field("category","Category",input(""));
  const unit=field("unit","Unit",input("")),size=field("size","Size / volume",input("","number")),pack=field("pack","Master pack",input(Number.isSafeInteger(row.payload.packSize)?row.payload.packSize:"","number")),yieldQty=field("yield","Yield",input("","number"));
  pack.min="1";pack.step="1";
  const categories=el("datalist");categories.id="matching-create-categories";for(const c of [...new Set(fresh.masters.map(m=>m.category))]){const o=el("option");o.value=c;categories.append(o);}category.setAttribute("list",categories.id);panel.append(categories);
  if(parent){const useParent=()=>{const p=fresh.masters.find(m=>m.sku===parent.value);if(!p)return;name.value=p.name;category.value=p.category;masterType.value=p.masterType;unit.value=p.unit||"";size.value=p.size||"";};parent.onchange=useParent;useParent();}
  panel.append(el("p","Create only the master record. The imported offer and its price remain staged until Save selected rows. Enter actual product measures; do not copy a supplier pack quantity if the master pack differs."));
  const save=button("Create & match product",async()=>{
   if(busy||!active()||!canStart())return;
   const values={kind,masterType:masterType.value,parentSku:parent?.value||"",item:name.value.trim(),category:category.value.trim(),unit:unit.value.trim(),size:Number(size.value),pack:Number(pack.value),yield:Number(yieldQty.value)};
   if(!values.masterType||!values.item||!values.category||!values.unit||!values.size||!values.pack||!values.yield||kind==="variant"&&!values.parentSku){status.textContent="Complete the master, category and actual product measures.";return;}
   if(!window.confirm( "Create a new master record for "+values.item+"? No supplier offer or imported price will be saved yet."))return;
   busy=true;save.disabled=true;
   try{
    const path="/api/admin/studio/master/ingredients",master=await call(path);
    if(!active())return;
    const result=await call(path,"POST",{operation:"add",expectedRevision:master.revision,matchingCreate:values});
    const sku=result.createdProduct?.sku;
    if(!sku)throw Error("Master saved, but its SKU could not be confirmed. Reload the catalogue before retrying.");
    if(!active())return;
    draftRows[row.line-1][indexes["Master SKU"]]=String(sku);
    await onApplied();await render(draftRows);
    status.textContent="Product created and matched to the draft row. Supplier offer not saved.";
   }catch(e){if(active())status.textContent=e.message;}finally{busy=false;save.disabled=false;}
  });
  panel.append(save,button("Cancel",()=>{if(!busy)panel.remove();}));target.append(panel);panel.scrollIntoView({block:"nearest"});
 }
 const render=async(matrix)=>{
  const epoch=++version;preview.replaceChildren();status.textContent="Checking workbook…";
  try{
   const rows=matrix||await workbook.read(Number(sheet.value));if(!active()||epoch!==version)return;
   draftRows=rows.map(r=>[...r]);
   const fresh=await call("/api/ops/supplier-catalogue");if(!active()||epoch!==version)return;
   const planned=planCatalogueImport(draftRows,fresh);
   const indexes=Object.fromEntries(HEADERS.map(h=>[h,draftRows[0].map(norm).indexOf(norm(h))]));
   if(!planned.length){status.textContent="No offer rows found.";return;}
   const wrap=el("div");wrap.className="cclg-catalogue-scroll";const t=el("table");t.className="cclg-catalogue-table";wrap.append(t);
   const head=t.createTHead().insertRow();for(const h of ["Select","Row","Product match","Supplier","Item","Variant","Pack","Old £/pack","New £/pack","Result / action"])head.append(el("th",h));
   const body=t.createTBody(),selected=[];
   for(const r of planned){
    const tr=body.insertRow(),choice=tr.insertCell(),v=r.payload;
    if(!r.issue){const ck=el("input");ck.type="checkbox";ck.setAttribute("aria-label","Import workbook row "+r.line);choice.append(ck);selected.push({ck,r});}
    const cell=(value)=>{const td=tr.insertCell();td.textContent=String(value??"");return td;};
    const setValue=(header,value)=>{if(busy)return;draftRows[r.line-1][indexes[header]]=String(value);void render(draftRows);};
    cell(r.line);
    const skuCell=tr.insertCell(),skuInput=el("select");skuInput.add(new Option("Select product",""));for(const m of fresh.masters)skuInput.add(new Option(m.name+" · "+m.category+" · "+[m.size,m.unit,m.packSize+" / pack"].filter(Boolean).join(" "),m.sku));skuInput.value=v.masterSku;skuInput.setAttribute("aria-label","Match product for row "+r.line);skuInput.onchange=()=>setValue("Master SKU",skuInput.value);skuCell.append(skuInput);
    const suggested=exactMatchSuggestions(v.supplierName,fresh.masters);
    if(!v.masterSku&&suggested.length===1)skuCell.append(button("Use "+(fresh.masters.find(m=>m.sku===suggested[0])?.name||"matched product"),()=>setValue("Master SKU",suggested[0])));
    const supplierCell=tr.insertCell(),supplierSelect=el("select");supplierSelect.add(new Option("Select supplier",""));for(const s of fresh.suppliers)supplierSelect.add(new Option(s.name,s.id));supplierSelect.value=v.supplierId;supplierSelect.onchange=()=>setValue("Supplier ID",supplierSelect.value);supplierCell.append(supplierSelect);
    const editCell=(header,value,type="text")=>{const td=tr.insertCell(),n=el("input");n.type=type;n.value=String(value??"");n.setAttribute("aria-label",header+" row "+r.line);n.onchange=()=>setValue(header,n.value);td.append(n);};
    editCell("Supplier item",v.supplierName);editCell("Variant",v.variety);editCell("Pack size",draftRows[r.line-1][indexes["Pack size"]],"number");
    cell(r.oldPrice==null?"—":(r.oldPrice/100).toFixed(2));editCell("Cost per pack GBP",draftRows[r.line-1][indexes["Cost per pack GBP"]],"number");
    const result=cell(r.issue||(v.offerId?"Update existing":"Add offer"));
    const existing=fresh.offers.filter(o=>key(fromOffer(o))===r.key);
    if(!v.offerId&&existing.length===1)result.append(button("Match existing offer",()=>setValue("Offer ID",existing[0].offer_id)));
    if(canCreateProduct&&!v.offerId){result.append(button("New product",()=>createProductEditor(preview,r,indexes,fresh,"product")),button("New variant",()=>createProductEditor(preview,r,indexes,fresh,"variant")));}
    result.append(button("Ignore row",()=>{if(!busy&&window.confirm("Remove this row from the matching draft?")){draftRows.splice(r.line-1,1);void render(draftRows);}}));
   }
   const all=button("Select all valid",()=>{if(!busy)selected.slice(0,100).forEach(x=>x.ck.checked=true);});
   const apply=button("Save selected rows",async()=>{
    if(busy||!active()||!canStart())return;
    const chosen=selected.filter(x=>x.ck.checked).map(x=>x.r);
    if(!chosen.length||chosen.length>100){status.textContent="Select 1–100 valid rows.";return;}
    if(!window.confirm("Save "+chosen.length+" reviewed offers? Each row is saved individually. If a row fails, remaining rows are not submitted. Confirm any listed calculation mappings."))return;
    busy=true;apply.disabled=file.disabled=sheet.disabled=true;selected.forEach(x=>x.ck.disabled=true);
    let saved=0,failure="";const savedLines=[];
    try{for(const r of chosen){if(!active()){failure="Import stopped because catalogue was closed.";break;}try{await call("/api/ops/supplier-catalogue","POST",r.payload);saved++;savedLines.push(r.line);}catch(e){failure="Row "+r.line+": "+e.message;break;}}}
    finally{busy=false;if(active()){const done=new Set(savedLines);draftRows=draftRows.filter((_,i)=>!done.has(i+1));await onApplied();await render(draftRows);status.textContent=saved+" of "+chosen.length+" rows saved."+(failure?" "+failure:"")+" Save matching draft to retain remaining work.";file.disabled=sheet.disabled=false;}}
   });
   preview.append(wrap,all,apply);status.textContent=planned.length+" rows · "+selected.length+" ready. Select rows explicitly before saving.";
  }catch(e){if(active()&&epoch===version)status.textContent=e.message;}
 };
 file.onchange=async()=>{if(busy)return;const epoch=++version;preview.replaceChildren();sheet.replaceChildren();if(!file.files[0])return;try{workbook=await openPriceWorkbook(file.files[0]);if(!active()||epoch!==version)return;workbook.names.forEach((s,i)=>sheet.add(new Option(s,String(i))));await render();}catch(e){if(active()&&epoch===version)status.textContent=e.message;}};
 sheet.onchange=()=>{if(workbook&&!busy)void render();};
 section.append(el("summary","Product Matching · Excel / CSV"),el("p","Use template headers and existing IDs. Export current offers to update them. Blank price means not set. Effective dates must be YYYY-MM-DD text."),template,exportBtn,ids,resume,saveDraft,file,sheet,status,preview);host.append(section);
 void call(draftPath).then(d=>{if(active()&&!draftReady){draftRevision=d.revision;draftReady=true;if(d.rows.length)status.textContent="Saved matching draft available. Select Resume saved draft.";}}).catch(e=>{if(active())status.textContent="Draft storage unavailable: "+e.message;});
}
