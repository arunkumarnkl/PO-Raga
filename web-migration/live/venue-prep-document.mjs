import {zipStore,xmlEscape as X} from "./docx-zip.mjs";
const text=(s,max)=>{if(typeof s!=="string"||s.length>max||/[\x00-\x1f]/.test(s))throw Error("INVALID_VENUE_PREP");return s.trim();};
const quantity=n=>{if(!Number.isSafeInteger(n)||n<0||n>1000000)throw Error("INVALID_VENUE_PREP");return n;};
export function cleanVenuePrepLines(lines){
 if(!Array.isArray(lines)||lines.length>600)throw Error("INVALID_VENUE_PREP");
 return lines.map(r=>{
  const item=text(r.item,180);if(!item)throw Error("INVALID_VENUE_PREP");
  const meals=Object.entries(r.meals||{});if(meals.length>20)throw Error("INVALID_VENUE_PREP");
  return {item,itemId:text(r.itemId||"",64),category:text(r.category||"",100),variant:text(r.variant||"",100),hall:text(r.hall||"",100),quantity:quantity(r.quantity),note:text(r.note||"",500),meals:Object.fromEntries(meals.map(([k,n])=>[text(k,48),quantity(n)]))};
 });
}
export function venuePrepDocx(event,revision,lines,{issued=false}={}){
 const p=(v,b=false)=>'<w:p><w:r>'+(b?'<w:rPr><w:b/></w:rPr>':'')+'<w:t xml:space="preserve">'+X(v)+'</w:t></w:r></w:p>';
 const row=(values,header=false)=>'<w:tr>'+(header?'<w:trPr><w:tblHeader/></w:trPr>':'')+values.map(v=>'<w:tc>'+p(v,header)+'</w:tc>').join("")+'</w:tr>';
 const content=p("RAGASAAN · Venue Mis-en-place",true)+p((issued?"APPROVED VENUE PREPARATION":"DRAFT – NOT ISSUED")+" · Revision "+revision,true)+p([event.title,event.date,event.venue].filter(Boolean).join(" · "))+'<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/></w:tblPr><w:tblGrid>'+[2900,2400,1500,800,2400].map(w=>'<w:gridCol w:w="'+w+'"/>').join("")+'</w:tblGrid>'+row(["Equipment","Meal breakdown","Hall","Qty","Instructions"],true)+lines.map(r=>row([r.item,Object.entries(r.meals||{}).map(([k,n])=>k+": "+n).join(" · "),r.hall,r.quantity,r.note])).join("")+'</w:tbl><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="680" w:right="680" w:bottom="680" w:left="680"/></w:sectPr>';
 return zipStore({"[Content_Types].xml":'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',"_rels/.rels":'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',"word/document.xml":'<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+content+'</w:body></w:document>'});
}
