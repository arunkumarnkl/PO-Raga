import {openPriceWorkbook} from "./price-import.mjs";
export const HEADERS=["Master SKU","Supplier ID","Offer ID","Supplier item","Supplier code","Variant","Pack size","Minimum quantity","Basis","Cost per pack GBP","Available","Effective date","Calculation code"];
const clean=v=>String(v??"").trim(),norm=v=>clean(v).toLowerCase();
const key=r=>JSON.stringify([r.supplierId,r.masterSku,norm(r.supplierCode||r.supplierName),norm(r.variety),r.priceBasis]);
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
export function mountCatalogueImport({host,call,active,getData,onApplied,canStart}){
 const section=el("details"),file=el("input"),sheet=el("select"),status=el("p"),preview=el("div");file.type="file";file.accept=".xlsx,.csv";status.setAttribute("role","status");sheet.setAttribute("aria-label","Catalogue worksheet");
 let version=0,workbook=null,busy=false;
 const template=button("Download CSV template",()=>download([HEADERS],"CCLG-Catalogue-Template.csv"));
 const exportBtn=button("Export current offers",()=>{
  const d=getData();download([HEADERS,...d.offers.map(r=>[r.master_sku,r.supplier_id,r.offer_id,r.supplier_name,r.supplier_code,r.variety,r.pack_size,r.minimum_quantity,r.price_basis,r.pack_price_pence==null?"":(r.pack_price_pence/100).toFixed(2),r.available?"Yes":"No",r.effective_date,r.calculation_code||""])],"CCLG-Current-Offers.csv");
 });
 const ids=button("Export SKU and supplier references",()=>{const d=getData();download([["Master SKU","Common item","Category","Supplier ID","Supplier"],...d.masters.map(p=>[p.sku,p.name,p.category,"",""]),...d.suppliers.map(s=>["","","",s.id,s.name])],"CCLG-Reference-IDs.csv");});
 const render=async()=>{
  const epoch=++version;preview.replaceChildren();status.textContent="Checking workbook…";
  try{
   const rows=await workbook.read(Number(sheet.value));if(!active()||epoch!==version)return;
   const fresh=await call("/api/ops/supplier-catalogue");if(!active()||epoch!==version)return;
   const planned=planCatalogueImport(rows,fresh);
   if(!planned.length){status.textContent="No offer rows found.";return;}
   const wrap=el("div");wrap.className="cclg-catalogue-scroll";const t=el("table");t.className="cclg-catalogue-table";wrap.append(t);
   const head=t.createTHead().insertRow();for(const h of ["Select","Row","SKU","Supplier","Item","Variant","Pack","Old £/pack","New £/pack","Result"])head.append(el("th",h));
   const body=t.createTBody(),selected=[];
   for(const r of planned){
    const tr=body.insertRow(),choice=tr.insertCell(),v=r.payload;
    if(!r.issue){const ck=el("input");ck.type="checkbox";ck.setAttribute("aria-label","Import workbook row "+r.line);choice.append(ck);selected.push({ck,r});}
    for(const value of [r.line,v.masterSku,fresh.suppliers.find(s=>s.id===v.supplierId)?.name||v.supplierId,v.supplierName,v.variety,v.packSize,r.oldPrice==null?"—":(r.oldPrice/100).toFixed(2),v.packPricePence==null?"—":(v.packPricePence/100).toFixed(2),r.issue||(v.offerId?"Update existing":"Add offer")])tr.insertCell().textContent=String(value);
   }
   const apply=button("Save selected rows",async()=>{
    if(busy||!active()||!canStart())return;
    const chosen=selected.filter(x=>x.ck.checked).map(x=>x.r);
    if(!chosen.length||chosen.length>100){status.textContent="Select 1–100 valid rows.";return;}
    if(!window.confirm("Save "+chosen.length+" reviewed offers? Each row is saved individually. If a row fails, remaining rows are not submitted. Confirm any listed calculation mappings."))return;
    busy=true;apply.disabled=file.disabled=sheet.disabled=true;selected.forEach(x=>x.ck.disabled=true);
    let saved=0,failure="";
    try{for(const r of chosen){if(!active()){failure="Import stopped because catalogue was closed.";break;}try{await call("/api/ops/supplier-catalogue","POST",r.payload);saved++;}catch(e){failure="Row "+r.line+": "+e.message;break;}}}
    finally{busy=false;if(active()){await onApplied();preview.replaceChildren();status.textContent=saved+" of "+chosen.length+" rows saved."+(failure?" "+failure+" Reload workbook to review remaining rows.":"");file.disabled=sheet.disabled=false;}}
   });
   preview.append(wrap,apply);status.textContent=planned.length+" rows · "+selected.length+" ready. Select rows explicitly before saving.";
  }catch(e){if(active()&&epoch===version)status.textContent=e.message;}
 };
 file.onchange=async()=>{if(busy)return;const epoch=++version;preview.replaceChildren();sheet.replaceChildren();if(!file.files[0])return;try{workbook=await openPriceWorkbook(file.files[0]);if(!active()||epoch!==version)return;workbook.names.forEach((s,i)=>sheet.add(new Option(s,String(i))));await render();}catch(e){if(active()&&epoch===version)status.textContent=e.message;}};
 sheet.onchange=()=>{if(workbook&&!busy)void render();};
 section.append(el("summary","Excel / CSV catalogue import"),el("p","Use template headers and existing IDs. Export current offers to update them. Blank price means not set. Effective dates must be YYYY-MM-DD text."),template,exportBtn,ids,file,sheet,status,preview);host.append(section);
}
