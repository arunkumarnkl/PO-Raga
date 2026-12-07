import {saveNotice,errorPopup} from "./save-notice.mjs";
// Supplier price import. Files are parsed in the browser; only confirmed rows are sent.
export const PRICE_FIELDS={
 id:["Ingredient ID","ingredient id","item id","product id","ragasaan id","id"],
 name:["Item Name","item name","product name","description","item","product","ingredient","ingredient name"],
 price:["Net Price (£)","net price","net price gbp","price","unit price","pack price","case price","cost","net cost","price excluding vat","price ex vat","price excl vat"],
 source:["Source","source","supplier group","supplier","vendor"],
 basis:["Price Basis","price basis","price is per","per","pack unit","pricing unit","basis","unit"]
};
export const PRICE_IMPORT_LIMIT=200;
const MAX_FILE=8*1024*1024,MAX_XML=10*1024*1024,MAX_ROWS=3500,MAX_COLS=120;
const utf8=new TextDecoder();
const norm=value=>String(value??"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const text=value=>String(value??"").trim();
const xml=contents=>{
 const doc=new DOMParser().parseFromString(contents,"application/xml");
 if(doc.querySelector("parsererror")||/<!DOCTYPE/i.test(contents))throw Error("The Excel workbook contains unreadable XML.");
 return doc;
};
const nodes=(node,name)=>[...node.getElementsByTagNameNS("*",name)];
function zipEntries(buffer){
 const dv=new DataView(buffer),bytes=new Uint8Array(buffer);
 let footer=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)
  if(dv.getUint32(i,true)===0x06054b50&&i+22+dv.getUint16(i+20,true)===bytes.length){footer=i;break;}
 if(footer<0||dv.getUint32(footer+4,true)!==0)throw Error("This isn’t a readable .xlsx workbook.");
 const total=dv.getUint16(footer+10,true),end=dv.getUint32(footer+12,true)+dv.getUint32(footer+16,true),entries=new Map();
 let cursor=dv.getUint32(footer+16,true);
 if(total>1500||end>footer)throw Error("This workbook is too large or uses an unsupported Excel format.");
 for(let i=0;i<total;i++){
  if(cursor+46>end||dv.getUint32(cursor,true)!==0x02014b50)throw Error("This Excel workbook could not be opened.");
  const flags=dv.getUint16(cursor+8,true),method=dv.getUint16(cursor+10,true),compressed=dv.getUint32(cursor+20,true),expanded=dv.getUint32(cursor+24,true);
  const nameLength=dv.getUint16(cursor+28,true),extra=dv.getUint16(cursor+30,true),comment=dv.getUint16(cursor+32,true),offset=dv.getUint32(cursor+42,true);
  const next=cursor+46+nameLength+extra+comment;
  if(next>end)throw Error("This Excel workbook could not be opened.");
  const name=utf8.decode(bytes.subarray(cursor+46,cursor+46+nameLength));
  entries.set(name,{flags,method,compressed,expanded,offset});cursor=next;
 }
 return async name=>{
  const f=entries.get(name);if(!f)return "";
  const {flags,method,compressed,expanded,offset}=f;
  if(flags&1||expanded>MAX_XML||offset+30>footer||dv.getUint32(offset,true)!==0x04034b50||![0,8].includes(method))throw Error("A worksheet is protected, too large, or unreadable.");
  const start=offset+30+dv.getUint16(offset+26,true)+dv.getUint16(offset+28,true);
  if(start+compressed>footer)throw Error("This Excel workbook could not be opened.");
  const packed=bytes.subarray(start,start+compressed);
  if(method===0){if(packed.length!==expanded)throw Error("A worksheet has the wrong size.");return utf8.decode(packed);}
  const reader=new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const decoder=new TextDecoder();let out="",actual=0;
  while(true){
   const {value,done}=await reader.read();if(done)break;
   actual+=value.length;
   if(actual>expanded||actual>MAX_XML){await reader.cancel();throw Error("A worksheet exceeds the import size limit.");}
   out+=decoder.decode(value,{stream:true});
  }
  if(actual!==expanded)throw Error("A worksheet has the wrong size.");
  return out+decoder.decode();
 };
}
function csvRecords(data){
 const rows=[];let row=[],field="",quoted=false;
 for(let i=0;i<data.length;i++){
  const c=data[i];
  if(c==='"'){if(quoted&&data[i+1]==='"'){field+='"';i++;}else if(quoted||!field)quoted=!quoted;else field+=c;continue;}
  if(!quoted&&(c===","||c==="\r"||c==="\n")){
   row.push(field);field="";
   if(c!==","){if(c==="\r"&&data[i+1]==="\n")i++;rows.push(row);row=[];}
   if(row.length>MAX_COLS||rows.length>MAX_ROWS)throw Error("Use at most 3,500 rows and 120 columns per worksheet.");
  }else field+=c;
 }
 if(quoted)throw Error("The CSV has an unfinished quoted field.");
 if(field||row.length)rows.push([...row,field]);return rows;
}
const spreadsheetColumn=ref=>{
 const letters=/^[A-Z]+/i.exec(ref||"")?.[0]?.toUpperCase();
 return letters?[...letters].reduce((i,c)=>i*26+c.charCodeAt(0)-64,0)-1:-1;
};
const stringValue=container=>nodes(container,"t").map(t=>t.textContent).join("");
export async function openPriceWorkbook(file){
 if(!file||file.size<1||file.size>MAX_FILE)throw Error("Choose an .xlsx or CSV file up to 8 MB.");
 if(/\.csv$/i.test(file.name)){
  const rows=csvRecords((await file.text()).replace(/^\uFEFF/,""));
  return {names:["CSV"],read:async()=>rows};
 }
 if(!/\.xlsx$/i.test(file.name))throw Error("Open the file in Excel and save it as .xlsx or CSV first.");
 const archive=zipEntries(await file.arrayBuffer());
 const workbook=xml(await archive("xl/workbook.xml")),rels=xml(await archive("xl/_rels/workbook.xml.rels"));
 const paths=new Map(nodes(rels,"Relationship").filter(n=>n.getAttribute("TargetMode")!=="External")
  .map(n=>[n.getAttribute("Id"),n.getAttribute("Target")]));
 const sheets=nodes(workbook,"sheet").map(n=>{
  const key=n.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id")||
   [...n.attributes].find(a=>a.localName==="id")?.value;
  const target=paths.get(key);
  return {name:n.getAttribute("name"),path:target&&new URL(target,"https://workbook.invalid/xl/").pathname.slice(1)};
 }).filter(s=>s.name&&/^xl\/worksheets\/[^/]+\.xml$/i.test(s.path||""));
 if(!sheets.length)throw Error("No usable worksheets found in this workbook.");
 const shared=await archive("xl/sharedStrings.xml"),strings=shared?nodes(xml(shared),"si").map(stringValue):[];
 return {names:sheets.map(s=>s.name),async read(index){
  const doc=xml(await archive(sheets[index].path)),output=[];
  for(const [i,entry] of nodes(doc,"row").entries()){
   const sheetRow=Number(entry.getAttribute("r")||i+1);
   if(!Number.isInteger(sheetRow)||sheetRow<1||sheetRow>MAX_ROWS)throw Error("Use at most 3,500 rows per worksheet.");
   const row=[];
   for(const [j,cell] of nodes(entry,"c").entries()){
    const col=cell.hasAttribute("r")?spreadsheetColumn(cell.getAttribute("r")):j;
    if(col<0||col>=MAX_COLS)continue;
    const type=cell.getAttribute("t"),value=nodes(cell,"v")[0]?.textContent??"";
    row[col]=type==="s"?strings[Number(value)]??"":type==="inlineStr"?stringValue(cell):type==="e"?"":value;
   }
   output[sheetRow-1]=row;
  }
  return output;
 }};
}

export function matchPriceColumns(row){
 const cells=(row||[]).map(norm);
 return Object.fromEntries(Object.entries(PRICE_FIELDS).map(([k,[, ...aliases]])=>{
  const matches=cells.flatMap((label,i)=>aliases.includes(label)?[i]:[]);
  return [k,matches.length===1?matches[0]:-1];
 }));
}
export function guessPriceHeader(rows){
 let best=-1,index=0;
 for(let i=0;i<Math.min(rows.length,40);i++){
  const map=matchPriceColumns(rows[i]),score=Object.values(map).filter(x=>x>=0).length+(map.price>=0&&(map.id>=0||map.name>=0)?10:0);
  if(score>best){best=score;index=i;}
 }
 return index;
}
const lookup=(record,key)=>Object.hasOwn(record,key)?record[key]:undefined;
const sourceValue=(s,suppliers)=>{if(Array.isArray(suppliers)){const direct=suppliers.find(o=>o.value===s);if(direct)return direct.value;const matches=suppliers.filter(o=>[o.label,...(o.aliases||[])].some(a=>norm(a)===norm(s)));return matches.length===1?matches[0].value:undefined;}return lookup({champers:"Champers",supplier:"Supplier",suppliers:"Supplier",majestic:"Majestics",majestics:"Majestics",unit:"Unit",warehouse:"Unit",internal:"Unit"},norm(s));};
const basisValue=s=>lookup({"pack":"Pack","case":"Pack","pack case":"Pack","per pack":"Pack","per case":"Pack","box":"Pack","single":"Single","unit":"Single","bottle":"Single","each":"Single","item":"Single","per bottle":"Single","per unit":"Single","per item":"Single","piece":"Single"},norm(s));
function netPrice(value){
 let s=text(value).replace(/^(?:£|GBP)\s*/i,"").replace(/\s*(?:GBP)$/i,"").replace(/\s/g,"");
 if(/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(s))s=s.replace(/,/g,"");
 else if(/^\d+,\d{1,2}$/.test(s))s=s.replace(",",".");
 if(!/^\d+(?:\.\d+)?$/.test(s))return null;
 const n=Number(s);return n<=1000000?Math.round((n+Number.EPSILON)*100)/100:null;
}
export function planPriceImport(rows,header,map,defaults,ingredients,approved=new Map(),skus={}){
 const catalog=new Map(Object.entries(ingredients).map(([id,name])=>[String(Number(id)),name]));
 const names=new Map();
 for(const [id,name] of catalog){const key=norm(name),previous=names.get(key);names.set(key,previous===undefined?id:null);}
 const seen=new Set(),duplicates=new Set(),result=[];
 for(let index=header+1;index<rows.length;index++){
  const row=rows[index];if(!row?.some(cell=>text(cell)))continue;
  const cell=key=>text(row[map[key]]);
  const rawId=cell("id"),name=cell("name"),price=netPrice(cell("price"));
  const byName=names.get(norm(name)),id=approved.get(index+1)||(rawId?(/^\d{1,8}(?:\.0+)?$/.test(rawId)?(lookup(skus,String(Number(rawId)))||String(Number(rawId))):null):byName);
  const source=sourceValue(cell("source")||defaults.source,defaults.suppliers),basis=basisValue(cell("basis")||defaults.basis);
  let issue="";
  if(!id||!catalog.has(id))issue=name&&byName===null?"Item name is ambiguous. Use the Ragasaan ingredient ID.":"Ingredient not matched. Map a Ragasaan ID or exact item name.";
  else if(rawId&&byName&&id!==byName)issue="Ingredient ID and item name refer to different items.";
  else if(price===null)issue="Enter a net GBP amount from £0 to £1,000,000 (rounded to two decimal places).";
  else if(!source)issue="Choose an active Drinks supplier from the supplier master or Warehouse.";
  else if(!basis)issue="Choose or map Pack/Case or Single/Each.";
  const key=source+"|"+id;
  if(!issue){if(seen.has(key))duplicates.add(key);seen.add(key);}
  result.push({inputName:name,line:index+1,name:catalog.get(id)||name||rawId||"—",id,source,basis,price,key,issue});
 }
 for(const row of result)if(!row.issue&&duplicates.has(row.key))row.issue="Duplicate ingredient and source in this file.";
 return result;
}

export function mountPriceImport({call,$,allowed,onSaved}){
 const section=$("admin-price-import"),file=$("admin-price-file"),sheet=$("admin-price-sheet"),header=$("admin-price-header"),
  mapping=$("admin-price-mapping"),review=$("admin-price-review"),status=$("admin-price-import-status"),
  preview=$("admin-price-preview"),apply=$("admin-price-save"),source=$("admin-price-default-source"),basis=$("admin-price-default-basis");
 const node=(tag,value="")=>{const n=document.createElement(tag);n.textContent=value;return n;};
 let workbook=null,rows=[],master=null,version=0,working=false,checkedRows=[],previewRevision=null;
 const approvedMatches=new Map();
 const setStatus=value=>{status.textContent=value;};
 function invalidate(){
  preview.replaceChildren();apply.hidden=true;checkedRows=[];previewRevision=null;
 }
 function clear(){
  version++;file.value="";sheet.replaceChildren();sheet.disabled=header.disabled=review.disabled=true;
  header.value="1";source.value=basis.value="";workbook=master=null;rows=[];mapping.replaceChildren();
  invalidate();section.open=false;setStatus("");
 }
 function readMapping(){
  return Object.fromEntries(Object.keys(PRICE_FIELDS).map(k=>[k,Number($("admin-price-map-"+k)?.value??-1)]));
 }
 function renderMapping(){
  approvedMatches.clear();mapping.replaceChildren();invalidate();
  const row=rows[Number(header.value)-1];
  review.disabled=!row;
  if(!row)return;
  const found=matchPriceColumns(row);
  for(const [key,[label]] of Object.entries(PRICE_FIELDS)){
   const field=node("label",label+" column"),select=node("select");select.id="admin-price-map-"+key;
   select.setAttribute("aria-label",label+" column");
   select.append(new Option("Not mapped","-1"));
   for(const [i,value] of row.entries())if(text(value))select.append(new Option(String(value).slice(0,120),String(i)));
   select.value=String(found[key]);select.addEventListener("change",()=>{approvedMatches.clear();invalidate();});field.append(select);mapping.append(field);
  }
 }
 async function readSheet(){
  const request=++version;
  rows=[];review.disabled=header.disabled=true;mapping.replaceChildren();invalidate();
  try{
   const imported=await workbook.read(Number(sheet.value));
   if(request!==version)return;
   rows=imported;header.value=String(guessPriceHeader(rows)+1);
   header.disabled=false;renderMapping();setStatus("Check the detected header row and column matches.");
  }catch(e){if(request===version)errorPopup(e,status);}
 }
 file.addEventListener("change",async()=>{
  const request=++version;
  workbook=null;rows=[];sheet.replaceChildren();sheet.disabled=header.disabled=review.disabled=true;mapping.replaceChildren();invalidate();
  if(!file.files[0]){setStatus("");return;}
  setStatus("Reading prices locally…");
  try{
   const loaded=await openPriceWorkbook(file.files[0]);
   if(request!==version)return;
   workbook=loaded;workbook.names.forEach((name,i)=>sheet.append(new Option(name,String(i))));
   sheet.disabled=workbook.names.length===1;await readSheet();
  }catch(e){if(request===version)errorPopup(e,status);}
 });
 sheet.addEventListener("change",readSheet);
 header.addEventListener("change",renderMapping);
 source.addEventListener("change",invalidate);basis.addEventListener("change",invalidate);
 function renderReview(){
  if(!master||working)return;
  invalidate();
  const map=readMapping(),mapped=Object.values(map).filter(i=>i>=0),headerIndex=Number(header.value)-1;
  if(map.price<0||map.id<0&&map.name<0)return setStatus("Map Net Price and either Ingredient ID or Item Name.");
  if(new Set(mapped).size!==mapped.length)return setStatus("Choose a different Excel column for each mapped field.");
  const result=planPriceImport(rows,headerIndex,map,{source:source.value,basis:basis.value,suppliers:master.priceSuppliers||[]},master.ingredientNames||{},approvedMatches,master.ingredientSKUs||{});
  for(const record of result)if(record.source==="Supplier"){record.source="Champers";record.key="Champers|"+record.id;}
  if(!result.length)return setStatus("No records were found below this header row.");
  const columns=master.headers,indices=["Source","ingredient_id","net_price","price_basis"].map(k=>columns.indexOf(k));
  const current=new Map(),duplicates=new Set();
  for(const row of master.rows){
   const [group,ingredient,price,priceBasis]=indices.map(i=>row[i]);
   const key=group+"|"+Number(ingredient);
   if(current.has(key))duplicates.add(key);
   current.set(key,{price,priceBasis});
  }
  const table=node("table"),thead=node("thead"),head=node("tr"),tbody=node("tbody");
  for(const label of ["Apply","Excel row","Matched item","Source","Old net £","New net £","Price basis","Result"]){
   const col=node("th",label);col.scope="col";head.append(col);
  }
  thead.append(head);table.append(thead,tbody);
  const prices=new Intl.NumberFormat("en-GB",{minimumFractionDigits:2,maximumFractionDigits:2});
  let eligible=0,unchanged=0,skipped=0;
  for(const record of result){
   const row=node("tr"),old=current.get(record.key),before=old?.price;
   let description=record.issue,eligibleRow=false;
   if(!description){
    if(duplicates.has(record.key))description="Duplicate existing prices. Resolve the duplicates first.";
    else if(old&&before!==""&&Number(before)===record.price&&old.priceBasis===record.basis){description="No change";unchanged++;}
    else if(!allowed(old?"edit":"add"))description=old?"No permission to edit this price.":"No permission to add this price.";
    else{description=old?"Update existing":"Add price";eligibleRow=true;}
   }
   const choice=node("td");
   if(eligibleRow){
    const ck=node("input");ck.type="checkbox";
    ck.setAttribute("aria-label","Apply price from Excel row "+record.line);
    ck.checked=eligible<PRICE_IMPORT_LIMIT;eligible++;
    checkedRows.push({checkbox:ck,data:{ingredientId:record.id,source:record.source,basis:record.basis,price:record.price}});
    ck.addEventListener("change",()=>syncCount(eligible,unchanged,skipped));choice.append(ck);
   }else if(description!=="No change")skipped++;
   row.append(choice,...[
    String(record.line),record.name,master.priceSuppliers?.find(o=>o.value===record.source)?.label||record.source||"—",
    before===undefined||before===""?"—":prices.format(Number(before))+(old.priceBasis?" / "+old.priceBasis:""),
    record.price===null?"—":prices.format(record.price),record.basis||"—",description
   ].map(value=>node("td",value)));
   if(record.inputName&&(/not matched|ambiguous/i.test(record.issue)||approvedMatches.has(record.line))){
    const name=norm(record.inputName),tokens=new Set(name.split(" ")),matches=Object.entries(master.ingredientNames||{}).map(([id,label])=>{
     const key=norm(label),parts=key.split(" "),hits=parts.filter(t=>tokens.has(t)).length;
     const pairs=v=>new Set(Array.from({length:Math.max(0,v.length-1)},(_,i)=>v.slice(i,i+2)));
     const a=pairs(key),b=pairs(name),overlap=[...a].filter(x=>b.has(x)).length;
     return {id,label,score:Math.max(2*hits/(tokens.size+parts.length),2*overlap/(a.size+b.size||1))};
    }).filter(x=>x.score>=0.35).sort((a,b)=>b.score-a.score).slice(0,5);
    if(matches.length){
     const picker=node("select");picker.setAttribute("aria-label","Match "+record.inputName);
     picker.append(new Option("Choose matching product",""));
     for(const match of matches)picker.append(new Option(match.label,match.id));
     picker.value=approvedMatches.get(record.line)||"";
     picker.onchange=()=>{if(picker.value)approvedMatches.set(record.line,picker.value);else approvedMatches.delete(record.line);renderReview();};
     row.cells[2].replaceChildren(node("span",record.inputName+" "),picker);
    }
   }
   tbody.append(row);
  }
  previewRevision=master.revision;preview.append(table);syncCount(eligible,unchanged,skipped);
 }
 function syncCount(eligible,unchanged,skipped){
  const count=checkedRows.filter(row=>row.checkbox.checked).length;
  apply.hidden=!eligible;apply.disabled=!count||count>PRICE_IMPORT_LIMIT;
  apply.textContent="Apply "+count+" selected price"+(count===1?"":"s");
  setStatus(count+" selected · "+eligible+" eligible · "+unchanged+" unchanged · "+skipped+" skipped."+
   (eligible>PRICE_IMPORT_LIMIT?" Apply up to 200 at a time, then review again for the rest.":""));
 }
 review.addEventListener("click",renderReview);
 apply.addEventListener("click",async()=>{
  const chosen=checkedRows.filter(row=>row.checkbox.checked).map(row=>row.data);
  if(working||!chosen.length||chosen.length>PRICE_IMPORT_LIMIT||previewRevision===null)return;
  working=true;apply.disabled=review.disabled=true;
  try{
   const out=await call("/api/admin/studio/master/po_supplier_prices","POST",{operation:"price-import",rows:chosen,expectedRevision:previewRevision});
   await onSaved();invalidate();
   saveNotice(status);
  }catch(error){
   invalidate();await onSaved();
   setStatus(error.message+" Review the workbook again before retrying.");
  }
  finally{working=false;review.disabled=!rows[Number(header.value)-1];}
 });
 $("admin-price-template").addEventListener("click",()=>{
  const data=new Blob(["Ingredient ID,Item Name,Net Price (GBP),Source,Price Basis\r\n"],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(data),a=node("a");a.href=url;a.download="Ragasaan-Supplier-Prices-Template.csv";
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 return {clear,setMaster(value){master=value;const prior=source.value;source.replaceChildren(new Option("Use source column",""),...(master.priceSuppliers||[]).map(o=>new Option(o.label,o.value)));if([...source.options].some(o=>o.value===prior))source.value=prior;invalidate();}};
}

