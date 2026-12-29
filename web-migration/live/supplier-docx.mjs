import {validPOSource,warehouseSource,namedVendorId} from "./warehouse-items.mjs";
// Genuine, supplier-specific Word Purchase Order generated entirely from an authorised
// saved D1 snapshot. A4 portrait, category-grouped, with named location columns for split orders.
// Never recompute quantities at export time: the saved final PO is authoritative.
import {zipStore,xmlEscape} from "./docx-zip.mjs";
import {parseCompanyLogo} from "./company-logo.mjs";
import {allocateFinalHallQuantity,displayCategory,displayCategoryRank} from "./po-engine.mjs";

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
const cell=(value,width,{bold=false,align="left",size=240,keepNext=false,color="1D2838",span=1,itemBorder=false,image=null,centerVertical=false}={})=>
  '<w:tc><w:tcPr><w:tcW w:w="'+twip(width)+'" w:type="dxa"/>'+
  (span>1?'<w:gridSpan w:val="'+span+'"/>':"")+
  (itemBorder?'<w:tcBorders><w:bottom w:val="single" w:sz="4" w:color="B7B2C2"/></w:tcBorders>':"")+
  '<w:tcMar><w:top w:w="35" w:type="dxa"/><w:bottom w:w="35" w:type="dxa"/>'+
  '<w:left w:w="44" w:type="dxa"/><w:right w:w="44" w:type="dxa"/></w:tcMar>'+
  (centerVertical?'<w:vAlign w:val="center"/>':"")+'</w:tcPr>'+
  (image?logoDrawing(image):para(value,{bold,align,size,color,keepNext,spacing:6}))+'</w:tc>';
function logoDrawing(image){
 // Fit within the left header cell without changing the uploaded proportions.
 const scale=Math.min(1554480/image.width,548640/image.height);
 const cx=Math.max(1,Math.round(image.width*scale)),cy=Math.max(1,Math.round(image.height*scale));
 return '<w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">'+
  '<wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="1" name="Company logo" descr="Company logo"/>'+
  '<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>'+
  '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>'+
  '<pic:nvPicPr><pic:cNvPr id="0" name="Company logo"/><pic:cNvPicPr/></pic:nvPicPr>'+
  '<pic:blipFill><a:blip r:embed="rId3"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'+
  '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm>'+
  '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>'+
  '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
}
const tr=(cells,{header=false,keep=false}={})=>
 '<w:tr><w:trPr>'+(header?'<w:tblHeader w:val="true"/>':"")+(keep?'<w:cantSplit/>':"")+'</w:trPr>'+cells.join("")+'</w:tr>';
const borderless='<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>';
const table=(rows,widths=cols)=>
 '<w:tbl><w:tblPr><w:tblW w:w="'+twip(widths.reduce((a,b)=>a+b,0))+'" w:type="dxa"/>'+
 '<w:tblLayout w:type="fixed"/>'+borderless+'</w:tblPr><w:tblGrid>'+
 widths.map(w=>'<w:gridCol w:w="'+twip(w)+'"/>').join("")+'</w:tblGrid>'+rows.join("")+'</w:tbl>';

// A mixed event may legitimately order the same product in a different
// session. Use the saved exclusion list, not every external requirement.
function procurementRows(snapshot){
 const excluded=new Set((snapshot.excludedSupplyProductIds||[]).map(String));
 return snapshot.order.filter(row=>!excluded.has(String(row.id))&&n(row.quantity)>0);
}
export function supplierItems(snapshot,source,ingredientsById={}){
 if(!snapshot||!Array.isArray(snapshot.order))throw Error("INVALID_SAVED_SNAPSHOT");
 if(!validPOSource(source))throw Error("INVALID_SUPPLIER_SOURCE");
 const filtered=procurementRows(snapshot).filter(row=>row.source===source);
 const seen=new Set();
 const rows=filtered.map(row=>{
  const id=String(row.id??""),quantity=n(row.quantity);
  if(!(/^[0-9]+$/.test(id)||/^manual-[a-z0-9-]{1,40}$/.test(id))||!Number.isSafeInteger(quantity)||quantity<1||quantity>10000000||seen.has(id))throw Error("INVALID_SNAPSHOT_ITEM");
  if(typeof row.ingredient!=="string"||!row.ingredient.trim())throw Error("INVALID_SNAPSHOT_ITEM");
  seen.add(id);
  const m=ingredientsById[id]||{};
  const category=id.startsWith("manual-")?(row.category||"Others"):displayCategory(m.category?m:{category:row.category||"Others",Source:row.source},source);
  return {id,category,item:clamp(row.ingredient.trim(),200),quantity,unit:clamp(row.unit||"Unit",25),remarks:clamp(row.remarks,400)};
 });
 rows.sort((a,b)=>displayCategoryRank(a.category)-displayCategoryRank(b.category)||
  a.item.localeCompare(b.item,"en",{sensitivity:"base"})||Number(a.id)-Number(b.id));
 return rows;
}
const locationKey=name=>String(name||"").trim().replace(/\s+/g," ").toLowerCase();
export function supplierExportTable(snapshot,source,masters={},halls=snapshot?.meta?.halls||{},defaultHall=""){
 const items=supplierItems(snapshot,source,masters);
 const labels=new Map();
 const nameFor=hall=>clamp(String(hall||"").trim()||"Main hall",100);
 const remember=hall=>{const name=nameFor(hall),key=locationKey(name);if(!labels.has(key))labels.set(key,name);return key;};
 const namedReceptionOrDinner=halls.Reception||halls.Dinner;
 for(const [session,hall] of Object.entries(halls)){
  if(hall||(namedReceptionOrDinner&&["Reception","Dinner"].includes(session)))remember(hall);
 }
 const savedById=new Map(snapshot.order.filter(row=>String(row.source).trim()===source).map(row=>[String(row.id),row]));
 const breakdown=new Map((snapshot.breakdownRows||[]).map(row=>[String(row.id),row]));
 const assignments=items.map(item=>{
  const saved=savedById.get(item.id);
  let allocations=saved.orderHallQuantities;
  if(!allocations?.length&&saved.hallQuantities?.length)allocations=allocateFinalHallQuantity(saved.hallQuantities,item.quantity);
  if(!allocations?.length){
   // Old snapshots only stored multi-hall assignments. Recover a single hall
   // from the saved session footprint, without consulting current formulas.
   const line=breakdown.get(item.id),possible=new Map();
   for(const [session,qty] of Object.entries(line?.sessionQuantities||{})){
    if(qty>0){const hall=nameFor(halls[session]);possible.set(locationKey(hall),hall);}
   }
   if(line?.manualQuantity>0){const hall=nameFor(defaultHall);possible.set(locationKey(hall),hall);}
   if(possible.size===1)allocations=[{hall:[...possible.values()][0],quantity:item.quantity}];
   else return null;
  }
  const assigned=new Map();
  for(const line of allocations){
   if(!Number.isSafeInteger(line.quantity)||line.quantity<=0)continue;
   const key=remember(line.hall);
   assigned.set(key,(assigned.get(key)||0)+line.quantity);
  }
  if([...assigned.values()].reduce((a,b)=>a+b,0)!==item.quantity)return null;
  return assigned;
 });
 if(labels.size<2)return {items,locations:[]};
 // Keep the configured location names visible, including a location with no
 // demand from this particular supplier. A legacy row without enough saved
 // allocation data keeps its exact total under Unallocated.
 const locations=[...labels.values()];
 const keys=[...labels.keys()];
 const missing=assignments.some(entry=>!entry);
 if(missing)locations.push(labels.has("unallocated")?"Not assigned to a hall":"Unallocated");
 return {locations,items:items.map((item,index)=>{
  const allocation=assignments[index];
  return {...item,locationQuantities:[...keys.map(key=>allocation?.get(key)||0),...(missing?[allocation?0:item.quantity]:[])]};
 })};
}
export function exportSuppliers(snapshot){
 if(!snapshot||!Array.isArray(snapshot.order))throw Error("INVALID_SAVED_SNAPSHOT");
 return [...new Set(procurementRows(snapshot).map(x=>String(x.source)))].filter(validPOSource).sort();
}
export function validExportFields(fields){
 if(!fields||typeof fields!=="object"||Array.isArray(fields))throw Error("INVALID_EXPORT_FIELDS");
 const source=String(fields.source||"").trim(),vendorId=String(fields.vendorId||"").trim();
 if(!validPOSource(source)||(!warehouseSource(source)&&!/^\d{1,24}$/.test(vendorId))||(namedVendorId(source)&&vendorId!==namedVendorId(source)))throw Error("INVALID_SUPPLIER_SELECTION");
 const deliveryDate=String(fields.deliveryDate||"").trim(),deliveryTime=String(fields.deliveryTime||"").trim();
 const deliveryAddress=String(fields.deliveryAddress||"").trim(),deliveryContact=String(fields.deliveryContact||"").trim();
 if(!/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate)||!Number.isFinite(Date.parse(deliveryDate+"T12:00:00")))throw Error("DELIVERY_DATE_REQUIRED");
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(deliveryTime))throw Error("DELIVERY_TIME_REQUIRED");
 if(!warehouseSource(source)&&(deliveryAddress.length<8||deliveryAddress.length>350))throw Error("DELIVERY_ADDRESS_REQUIRED");
 if(!warehouseSource(source)&&(deliveryContact.length<2||deliveryContact.length>130))throw Error("DELIVERY_CONTACT_REQUIRED");
 if(Object.values(fields).some(v=>typeof v==="string"&&/[\u0000-\u0008\u000e-\u001f]/.test(v)))throw Error("INVALID_EXPORT_FIELDS");
 const eventNumber=String(fields.eventNumber??"").trim();
 if(warehouseSource(source)&&(!eventNumber||eventNumber.length>60||/[\u0000-\u001f]/.test(eventNumber)))throw Error("EVENT_NUMBER_REQUIRED");
 return {source,vendorId:warehouseSource(source)?"":vendorId,deliveryDate,deliveryTime,deliveryAddress:warehouseSource(source)?"":deliveryAddress,deliveryContact:warehouseSource(source)?"":deliveryContact,eventNumber};
}
function wordFilename(parts){
 return parts.map(x=>String(x||"").normalize("NFKD").replace(/[^\w -]/g,"").trim().replace(/\s+/g,"-").slice(0,55)).filter(Boolean).join("_").slice(0,190)+".docx";
}
export function supplierDocxFilename({number,source,vendorName,venue}){
 return wordFilename([number,vendorName||source,venue]);
}
export function createSupplierDocx({order,snapshot,source,vendor,delivery,masters={},companyLogo=null,companyProfile=null}){
 if(!order||!snapshot||(!warehouseSource(source)&&!vendor)||!delivery)throw Error("INVALID_EXPORT_CONTEXT");
 const {items,locations}=supplierExportTable(snapshot,source,masters,delivery.halls,delivery.defaultHall);
 if(!items.length)throw Error("SUPPLIER_HAS_NO_ITEMS");
 if(items.length>750)throw Error("DOCUMENT_TOO_LARGE");
 const unit=warehouseSource(source),supplierName=unit?"":String(vendor.vendor_name||"").trim();
 if(!unit&&!supplierName)throw Error("SUPPLIER_MASTER_INCOMPLETE");
 if(unit&&!String(delivery.eventNumber||"").trim())throw Error("EVENT_NUMBER_REQUIRED");
 const eventName=String(order.event_name||""),venue=String(order.venue||""),number=String(order.po_number||"");
 if(!eventName||!venue||!number||!/^RAG-\d{4}-\d{5,}$/.test(number))throw Error("INVALID_PO_METADATA");
 const logo=companyLogo?parseCompanyLogo(companyLogo):null;
 const heading=source==="warehouse-alc"?"WAREHOUSE-ALC PURCHASE ORDER":unit?"WAREHOUSE PURCHASE ORDER":"PURCHASE ORDER";
 const title=logo
  ?table([tr([cell("",3100,{image:logo,centerVertical:true}),cell(heading,7270,{bold:true,size:260,color:"233155",align:"center",centerVertical:true})],{keep:true})],[3100,7270])
  :table([tr([cell(heading,total,{bold:true,size:260,color:"233155",align:"center"})],{keep:true})],[total]);
 const infoRows=unit?[
  ["Event No",delivery.eventNumber,"Venue",venue],
  ["Delivery Date",delivery.deliveryDate,"Delivery Time",delivery.deliveryTime],
  ...(eventName!==venue?[["Event",eventName,"",""]]:[])
 ]:[
  ["PO Number",number,"Supplier",supplierName],
  ...(delivery.eventNumber?[["Event ref",delivery.eventNumber,"",""]]:[]),
  ["Event",eventName,"Venue",venue],
  ["Delivery Address",delivery.deliveryAddress,"Delivery Date",delivery.deliveryDate],
  ["Delivery Contact",delivery.deliveryContact,"Delivery Time",delivery.deliveryTime]
 ];
 const hallText=Object.entries(delivery.halls||{}).filter(([,hall])=>hall).map(([session,hall])=>session+": "+hall).join(" · ");
 if(hallText)infoRows.push(["Session halls",hallText,"",""]);
 const metaWidth=[1800,3450,1600,3520],meta=table(infoRows.map(r=>r[0]==="Session halls"?tr([cell(r[0],metaWidth[0],{bold:true}),cell(r[1],metaWidth.slice(1).reduce((a,b)=>a+b,0),{span:3})],{keep:true}):tr(r.map((text,i)=>
  cell(text,metaWidth[i],{bold:i%2===0,size:240,color:i%2===0?"61596A":"20252F"})),{keep:true})),metaWidth);
 const locationWidths=locations.map((_,i)=>{
  const budget=locations.length<=2?3600:locations.length===3?4300:locations.length===4?5200:6300;
  return Math.floor(budget/locations.length)+(i===locations.length-1?budget%locations.length:0);
 });
 const itemWidths=locations.length?[total-locationWidths.reduce((a,b)=>a+b,0)-(locations.length>3?1680:2400),...locationWidths,locations.length>3?1680:2400]:cols;
 const qtyHead=locations.length?locations:["Qty"];
 const sectionHeader=tr([
  cell("Item Name",itemWidths[0],{bold:true,size:240}),
  ...qtyHead.map((label,i)=>cell(label,itemWidths[i+1],{bold:true,size:locations.length>3?190:220,align:locations.length?"center":"right"})),
  cell("Remarks",itemWidths.at(-1),{bold:true,size:240})
 ],{header:true,keep:true});
 const grid=[sectionHeader];
 let last=null;
 for(const item of items){
  if(item.category!==last){
   // Keep category on the same page as its first ingredient; no coloured shading.
   grid.push(tr([cell(item.category.toUpperCase(),total,{bold:true,size:240,keepNext:true,color:"433275",span:itemWidths.length})],{keep:true}));
   last=item.category;
  }
  const quantities=item.locationQuantities||[item.quantity];
  grid.push(tr([
   cell(item.item,itemWidths[0],{size:240,itemBorder:true}),
   ...quantities.map((qty,i)=>cell(qty?String(qty)+(item.unit?" "+item.unit:""):"",itemWidths[i+1],{size:locations.length>3?200:240,align:"right",bold:true,itemBorder:true})),
   cell("",itemWidths.at(-1),{size:240,itemBorder:true})
  ],{keep:true}));
 }
 // A4 portrait and fixed dimensions; Word paginates lengthy category sections automatically.
 const page='<w:sectPr><w:footerReference w:type="default" r:id="rId2"/>'+
  '<w:pgSz w:w="11906" w:h="16838"/>'+
  '<w:pgMar w:top="700" w:right="765" w:bottom="710" w:left="765" w:header="340" w:footer="340" w:gutter="0"/>'+
  '</w:sectPr>';
 const profile=companyProfile||{};
 const companyLines=[profile.company_name,profile.address, [profile.phone,profile.email,profile.website].filter(Boolean).join(" · "), [profile.vat_number?("VAT: "+profile.vat_number):"",profile.registration_number?("Company No: "+profile.registration_number):""].filter(Boolean).join(" · ")].filter(Boolean);
 const companyHeader=companyLines.map(line=>para(line,{size:190,color:"5E6470",align:"center",spacing:8})).join("");
 const body=title+companyHeader+para(" ",{size:20,spacing:35})+meta+para(" ",{size:20,spacing:35})+
  table(grid,itemWidths)+(locations.length?para("Purchase quantities are shown by delivery location.",{size:240,color:"6E7080",spacing:25}):"")+page;
 const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
  '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>'+body+'</w:body></w:document>';
 const footer='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
  '<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'+
  para([profile.purchasing_contact,profile.po_footer,unit?"Event No: "+delivery.eventNumber:number+"   |   Supplier: "+supplierName].filter(Boolean).join("   |   "),{size:220,color:"7B7689"})+
  '</w:ftr>';
 const rels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
  '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>'+
  (logo?'<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/company-logo.'+logo.extension+'"/>':"")+'</Relationships>';
 const types='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
  '<Default Extension="xml" ContentType="application/xml"/>'+
  (logo?'<Default Extension="'+logo.extension+'" ContentType="'+logo.mime+'"/>':"")+
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'+
  '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>'+
  '</Types>';
 return zipStore({
  "[Content_Types].xml":types,
  "_rels/.rels":'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  "word/_rels/document.xml.rels":rels,
  "word/document.xml":xml,
  "word/footer1.xml":footer,
  ...(logo?{["word/media/company-logo."+logo.extension]:logo.bytes}:{})
 });
}

