// Minimal standards-based uncompressed OPC ZIP writer for *sample-only* Word PO documents.
// No dependency, remote script, production token or real customer information involved.
const te=new TextEncoder();
export const xmlEscape=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
const paragraph=(s,bold=false)=>'<w:p><w:r>'+ (bold?'<w:rPr><w:b/></w:rPr>':"")+'<w:t xml:space="preserve">'+xmlEscape(s)+'</w:t></w:r></w:p>';
const cell=s=>'<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>'+paragraph(s)+'</w:tc>';
const row=cols=>'<w:tr>'+cols.map(cell).join("")+'</w:tr>';
function crc32(data){let crc=0xFFFFFFFF;for(const b of data){crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xEDB88320:0);}return (crc^0xFFFFFFFF)>>>0;}
function u16(arr,n){arr.push(n&255,(n>>>8)&255);}
function u32(arr,n){arr.push(n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255);}
export function zipStore(files){
 // Uncompressed standards-based OPC ZIP. Preallocated typed buffers are essential:
 // spreading a 100+ item Word document into Array.push overflows the JS stack.
 const locals=[],centrals=[];let localSize=0,centralSize=0,count=0;
 for(const [name,text] of Object.entries(files)){
  const nameBytes=te.encode(name),content=typeof text==="string"?te.encode(text):text;
  if(!(content instanceof Uint8Array)||nameBytes.length>65535)throw Error("INVALID_ZIP_ENTRY");
  const crc=crc32(content),local=new Uint8Array(30+nameBytes.length+content.length);
  const lv=new DataView(local.buffer);
  lv.setUint32(0,0x04034b50,true);
  lv.setUint16(4,20,true);lv.setUint16(6,0,true);lv.setUint16(8,0,true);
  lv.setUint32(14,crc,true);lv.setUint32(18,content.length,true);lv.setUint32(22,content.length,true);
  lv.setUint16(26,nameBytes.length,true);lv.setUint16(28,0,true);
  local.set(nameBytes,30);local.set(content,30+nameBytes.length);
  const central=new Uint8Array(46+nameBytes.length),cv=new DataView(central.buffer);
  cv.setUint32(0,0x02014b50,true);
  cv.setUint16(4,20,true);cv.setUint16(6,20,true);
  cv.setUint32(16,crc,true);cv.setUint32(20,content.length,true);cv.setUint32(24,content.length,true);
  cv.setUint16(28,nameBytes.length,true);cv.setUint32(42,localSize,true);
  central.set(nameBytes,46);
  locals.push(local);centrals.push(central);
  localSize+=local.length;centralSize+=central.length;count++;
 }
 if(count>65535||localSize+centralSize+22>0xffffffff)throw Error("ZIP_TOO_LARGE");
 const result=new Uint8Array(localSize+centralSize+22);
 let offset=0;
 for(const chunk of [...locals,...centrals]){result.set(chunk,offset);offset+=chunk.length;}
 const end=new DataView(result.buffer,offset,22);
 end.setUint32(0,0x06054b50,true);
 end.setUint16(8,count,true);end.setUint16(10,count,true);
 end.setUint32(12,centralSize,true);end.setUint32(16,localSize,true);
 return result;
}

export function createSampleDocx(event,rows){
 const group={};for(const r of rows)(group[r.Supplier]??=[]).push(r);
 let body=paragraph("RAGASAAN — SAMPLE PURCHASE ORDER",true)+paragraph("DEMONSTRATION ONLY — NOT VALID FOR PLACING ORDERS",true);
 body+=paragraph("Event: "+(event.eventName||"Demo event"))+paragraph("Date: "+(event.eventDate||"Not set"))+paragraph("Venue: "+(event.venue||"Not set"))+paragraph("Delivery: "+(event.address||"Not supplied"))+paragraph("Time: "+(event.deliveryTime||"Not set"));
 for(const [supplier,lines] of Object.entries(group)){
  body+=paragraph("Supplier: "+supplier,true);
  body+='<w:tbl><w:tblPr><w:tblBorders><w:bottom w:val="single" w:sz="4"/><w:insideH w:val="single" w:sz="4"/></w:tblBorders></w:tblPr>';
  body+=row(["ID","Ingredient","Qty","Unit","Estimated Net"]);
  for(const r of lines)body+=row([r.ingredient_id,r.Ingredient,String(r.Quantity),r.Unit,"£"+Number(r.Net).toFixed(2)]);
  body+='</w:tbl>';
 }
 body+=paragraph("Prototype export. Inventory, supplier contacts and legacy Word layout parity are not yet verified.");
 const document='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr/></w:body></w:document>';
 return zipStore({
  "[Content_Types].xml":'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  "_rels/.rels":'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  "word/document.xml":document
 });
}
