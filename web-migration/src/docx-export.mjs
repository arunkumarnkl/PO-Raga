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
 const bytes=[],central=[];let offset=0;
 for(const [name,text] of Object.entries(files)){
  const path=te.encode(name),content=te.encode(text),crc=crc32(content);
  const local=[];u32(local,0x04034b50);u16(local,20);u16(local,0);u16(local,0);u16(local,0);u16(local,0);
  u32(local,crc);u32(local,content.length);u32(local,content.length);u16(local,path.length);u16(local,0);
  bytes.push(...local,...path,...content);
  const c=[];u32(c,0x02014b50);u16(c,20);u16(c,20);u16(c,0);u16(c,0);u16(c,0);u16(c,0);u32(c,crc);
  u32(c,content.length);u32(c,content.length);u16(c,path.length);u16(c,0);u16(c,0);u16(c,0);u16(c,0);u32(c,0);u32(c,offset);
  central.push(...c,...path);offset+=local.length+path.length+content.length;
 }
 const tail=[];u32(tail,0x06054b50);u16(tail,0);u16(tail,0);u16(tail,Object.keys(files).length);u16(tail,Object.keys(files).length);
 u32(tail,central.length);u32(tail,bytes.length);u16(tail,0);
 return new Uint8Array([...bytes,...central,...tail]);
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
