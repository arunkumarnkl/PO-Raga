// Genuine, supplier-specific Word Purchase Order generated entirely from an authorised
// saved D1 snapshot. A4 portrait, borderless, category-grouped, only THREE item columns.
// Never recompute quantities at export time: the saved final PO is authoritative.
import {zipStore,xmlEscape} from "./docx-zip.mjs";
import {displayCategory,displayCategoryRank} from "./po-engine.mjs";

const X=xmlEscape;
const twip=(n)=>String(Math.round(n));
const clamp=(value,max)=>String(value??"").replace(/[\u0000-\u001f]/g," ").slice(0,max);
const n=(value)=>Number.isFinite(Number(value))?Number(value):0;
const para=(value,{bold=false,size=240,color="1D2838",align="left",keepNext=false,spacing=12}={})=>
  '<w:p><w:pPr><w:spacing w:before="0" w:after="'+twip(spacing)+'" w:line="215" w:lineRule="auto"/>'+
  (keepNext?'<w:keepNext/>':"")+
  (align==="center"?'<w:jc w:val="center"/>':align==="right"?'<w:jc w:val="right"/>':"")+
  '</w:pPr><w:r><w:rPr>'+ (bold?'<w:b/>':"")+
  '<w:sz w:val="'+twip(size/10)+'"/><w:color w:val="'+color+'"/>'+
  '<w:rFonts w:ascii="Aptos" w:hAnsi="Aptos"/></w:rPr>'+
  '<w:t xml:space="preserve">'+X(clamp(value,700))+'</w:t></w:r></w:p>';
const cols=[5200,1620,3550],total=cols.reduce((a,b)=>a+b,0);
const cell=(value,width,{bold=false,align="left",size=240,keepNext=false,color="1D2838",span=1,itemBorder=false}={})=>
  '<w:tc><w:tcPr><w:tcW w:w="'+twip(width)+'" w:type="dxa"/>'+
  (span>1?'<w:gridSpan w:val="'+span+'"/>':"")+
  (itemBorder?'<w:tcBorders><w:bottom w:val="single" w:sz="4" w:color="B7B2C2"/></w:tcBorders>':"")+
  '<w:tcMar><w:top w:w="35" w:type="dxa"/><w:bottom w:w="35" w:type="dxa"/>'+
  '<w:left w:w="44" w:type="dxa"/><w:right w:w="44" w:type="dxa"/></w:tcMar></w:tcPr>'+
  para(value,{bold,align,size,color,keepNext,spacing:6})+'</w:tc>';
const tr=(cells,{header=false,keep=false}={})=>
 '<w:tr><w:trPr>'+(header?'<w:tblHeader w:val="true"/>':"")+(keep?'<w:cantSplit/>':"")+'</w:trPr>'+cells.join("")+'</w:tr>';
const borderless='<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>';
const table=(rows,widths=cols)=>
 '<w:tbl><w:tblPr><w:tblW w:w="'+twip(widths.reduce((a,b)=>a+b,0))+'" w:type="dxa"/>'+
 '<w:tblLayout w:type="fixed"/>'+borderless+'</w:tblPr><w:tblGrid>'+
 widths.map(w=>'<w:gridCol w:w="'+twip(w)+'"/>').join("")+'</w:tblGrid>'+rows.join("")+'</w:tbl>';

export function supplierItems(snapshot,source,ingredientsById={}){
 if(!snapshot||!Array.isArray(snapshot.order))throw Error("INVALID_SAVED_SNAPSHOT");
 if(typeof source!=="string"||!["Supplier","Majestics","Unit"].includes(source))throw Error("INVALID_SUPPLIER_SOURCE");
 const filtered=snapshot.order.filter(row=>row.source===source&&n(row.quantity)>0);
 const seen=new Set();
 const rows=filtered.map(row=>{
  const id=String(row.id??""),quantity=n(row.quantity);
  if(!(/^[0-9]+$/.test(id)||/^manual-[a-z0-9-]{1,40}$/.test(id))||!Number.isSafeInteger(quantity)||quantity<1||quantity>10000000||seen.has(id))throw Error("INVALID_SNAPSHOT_ITEM");
  if(typeof row.ingredient!=="string"||!row.ingredient.trim())throw Error("INVALID_SNAPSHOT_ITEM");
  seen.add(id);
  const m=ingredientsById[id]||{};
  const category=id.startsWith("manual-")?(row.category||"Others"):displayCategory(m.category?m:{category:row.category||"Others",Source:row.source},source);
  const rounding=row.hallRounding;
  const hallNote=Array.isArray(row.hallQuantities)?
   "Suggested by hall: "+row.hallQuantities.map(x=>x.hall+": "+x.quantity).join(" · ")+
   (rounding?.difference>0?" · "+rounding.total+" by hall vs "+rounding.pooled+" pooled (+"+rounding.difference+")":"")+
   (quantity!==row.computed?" · Order qty manually set to "+quantity:""):"";
  return {id,category,item:clamp(row.ingredient.trim(),200),quantity,unit:clamp(row.unit||"Unit",25),remarks:clamp([hallNote,row.remarks].filter(Boolean).join(" · "),400)};
 });
 rows.sort((a,b)=>displayCategoryRank(a.category)-displayCategoryRank(b.category)||
  a.item.localeCompare(b.item,"en",{sensitivity:"base"})||Number(a.id)-Number(b.id));
 return rows;
}
export function exportSuppliers(snapshot){
 if(!snapshot||!Array.isArray(snapshot.order))throw Error("INVALID_SAVED_SNAPSHOT");
 return [...new Set(snapshot.order.filter(x=>n(x.quantity)>0).map(x=>String(x.source)))].filter(x=>["Supplier","Majestics","Unit"].includes(x)).sort();
}
export function validExportFields(fields){
 if(!fields||typeof fields!=="object"||Array.isArray(fields))throw Error("INVALID_EXPORT_FIELDS");
 const source=String(fields.source||"").trim(),vendorId=String(fields.vendorId||"").trim();
 if(!["Supplier","Majestics","Unit"].includes(source)||(source!=="Unit"&&!/^\d{1,6}$/.test(vendorId)))throw Error("INVALID_SUPPLIER_SELECTION");
 const deliveryDate=String(fields.deliveryDate||"").trim(),deliveryTime=String(fields.deliveryTime||"").trim();
 const deliveryAddress=String(fields.deliveryAddress||"").trim(),deliveryContact=String(fields.deliveryContact||"").trim();
 if(!/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate)||!Number.isFinite(Date.parse(deliveryDate+"T12:00:00")))throw Error("DELIVERY_DATE_REQUIRED");
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(deliveryTime))throw Error("DELIVERY_TIME_REQUIRED");
 if(deliveryAddress.length<8||deliveryAddress.length>350)throw Error("DELIVERY_ADDRESS_REQUIRED");
 if(deliveryContact.length<2||deliveryContact.length>130)throw Error("DELIVERY_CONTACT_REQUIRED");
 if(Object.values(fields).some(v=>typeof v==="string"&&/[\u0000-\u0008\u000e-\u001f]/.test(v)))throw Error("INVALID_EXPORT_FIELDS");
 const eventNumber=String(fields.eventNumber??"").trim();
 if(source==="Unit"&&(!eventNumber||eventNumber.length>60||/[\u0000-\u001f]/.test(eventNumber)))throw Error("EVENT_NUMBER_REQUIRED");
 return {source,vendorId:source==="Unit"?"":vendorId,deliveryDate,deliveryTime,deliveryAddress,deliveryContact,eventNumber};
}
function wordFilename(parts){
 return parts.map(x=>String(x||"").normalize("NFKD").replace(/[^\w -]/g,"").trim().replace(/\s+/g,"-").slice(0,55)).filter(Boolean).join("_").slice(0,190)+".docx";
}
export function supplierDocxFilename({number,source,vendorName,venue}){
 return wordFilename([number,vendorName||source,venue]);
}
export function createSupplierDocx({order,snapshot,source,vendor,delivery,masters={}}){
 if(!order||!snapshot||(source!=="Unit"&&!vendor)||!delivery)throw Error("INVALID_EXPORT_CONTEXT");
 const items=supplierItems(snapshot,source,masters);
 if(!items.length)throw Error("SUPPLIER_HAS_NO_ITEMS");
 if(items.length>750)throw Error("DOCUMENT_TOO_LARGE");
 const unit=source==="Unit",supplierName=unit?"":String(vendor.vendor_name||"").trim();
 if(!unit&&!supplierName)throw Error("SUPPLIER_MASTER_INCOMPLETE");
 if(unit&&!String(delivery.eventNumber||"").trim())throw Error("EVENT_NUMBER_REQUIRED");
 const eventName=String(order.event_name||""),venue=String(order.venue||""),number=String(order.po_number||"");
 if(!eventName||!venue||!number||!/^RAG-\d{4}-\d{5,}$/.test(number))throw Error("INVALID_PO_METADATA");
 // Inlined text wordmark is used until an approved private logo asset is linked.
 // The wordmark and title deliberately share one fixed row, as in the original Streamlit PO.
 const title=table([tr([
  cell("RAGASAAN",3100,{bold:true,size:230,color:"53338C"}),
  cell(unit?"WAREHOUSE PURCHASE ORDER":"PURCHASE ORDER",7270,{bold:true,size:260,color:"233155",align:"center"})
 ],{keep:true})],[3100,7270]);
 const infoRows=[
  ["PO Number",number,unit?"Event No":"Supplier",unit?delivery.eventNumber:supplierName],
  ["Event",eventName,"Venue",venue],
  ["Delivery Address",delivery.deliveryAddress,"Delivery Date",delivery.deliveryDate],
  ["Delivery Contact",delivery.deliveryContact,"Delivery Time",delivery.deliveryTime]
 ];
 const hallText=Object.entries(delivery.halls||{}).filter(([,hall])=>hall).map(([session,hall])=>session+": "+hall).join(" · ");
 if(hallText)infoRows.push(["Session halls",hallText,"",""]);
 const metaWidth=[1800,3450,1600,3520],meta=table(infoRows.map(r=>r[0]==="Session halls"?tr([cell(r[0],metaWidth[0],{bold:true}),cell(r[1],metaWidth.slice(1).reduce((a,b)=>a+b,0),{span:3})],{keep:true}):tr(r.map((text,i)=>
  cell(text,metaWidth[i],{bold:i%2===0,size:240,color:i%2===0?"61596A":"20252F"})),{keep:true})),metaWidth);
 const sectionHeader=tr([
  cell("Item Name",cols[0],{bold:true,size:240}),
  cell("Qty",cols[1],{bold:true,size:240,align:"right"}),
  cell("Remarks",cols[2],{bold:true,size:240})
 ],{header:true,keep:true});
 const grid=[sectionHeader];
 let last=null;
 for(const item of items){
  if(item.category!==last){
   // Keep category on the same page as its first ingredient; no coloured shading.
   grid.push(tr([cell(item.category.toUpperCase(),total,{bold:true,size:240,keepNext:true,color:"433275",span:3})],{keep:true}));
   last=item.category;
  }
  const qty=String(item.quantity)+(item.unit?" "+item.unit:"");
  grid.push(tr([
   cell(item.item,cols[0],{size:240,itemBorder:true}),
   cell(qty,cols[1],{size:240,align:"right",bold:true,itemBorder:true}),
   cell(item.remarks,cols[2],{size:240,itemBorder:true})
  ],{keep:true}));
 }
 // A4 portrait and fixed dimensions; Word paginates lengthy category sections automatically.
 const page='<w:sectPr><w:footerReference w:type="default" r:id="rId2"/>'+
  '<w:pgSz w:w="11906" w:h="16838"/>'+
  '<w:pgMar w:top="700" w:right="765" w:bottom="710" w:left="765" w:header="340" w:footer="340" w:gutter="0"/>'+
  '</w:sectPr>';
 const body=title+para(" ",{size:20,spacing:35})+meta+para(" ",{size:20,spacing:35})+
  table(grid)+para("Purchase quantities are consolidated by ingredient. No meal-by-meal breakdown is included.",{size:240,color:"6E7080",spacing:25})+page;
 const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
  '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>'+body+'</w:body></w:document>';
 const footer='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
  '<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'+
  para("RAGASAAN   |   "+number+(unit?"   |   Event No: "+delivery.eventNumber:"   |   Supplier: "+supplierName),{size:240,color:"7B7689"})+
  '</w:ftr>';
 const rels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
  '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>';
 const types='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
  '<Default Extension="xml" ContentType="application/xml"/>'+
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'+
  '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>'+
  '</Types>';
 return zipStore({
  "[Content_Types].xml":types,
  "_rels/.rels":'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  "word/_rels/document.xml.rels":rels,
  "word/document.xml":xml,
  "word/footer1.xml":footer
 });
}
