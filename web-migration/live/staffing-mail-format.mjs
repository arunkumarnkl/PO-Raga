// Shared, deterministic agency-specific staffing document and HTML email.
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const breaks=v=>esc(v).replace(/\r?\n/g,"<br>");
const headers=["Role / allocation","Staff","Start","Finish","Break (min)","Staff hours"];
const rowValues=r=>[r.role,r.count??"—",r.start||"—",r.end||"—",r.breakMinutes??"—",r.hours??"—"];
export function staffingEmailHTML(template,sections){
 const marker="{{details}}";
 if(typeof template!=="string"||template.split(marker).length!==2)throw Error("INVALID_MAIL_TEMPLATE");
 const [before,after]=template.split(marker);
 const cell='border:1px solid #b8b8b8;padding:4px 6px;font-family:Arial,sans-serif;font-size:12px;vertical-align:top;';
 const table=sections.map(section=>'<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;margin:10px 0 14px;color:#111">'+
  '<thead><tr><th colspan="6" style="'+cell+'text-align:left;font-size:13px;">'+esc(section.title)+'</th></tr>'+
  section.details.map(line=>'<tr><td colspan="6" style="'+cell+'">'+esc(line)+'</td></tr>').join("")+
  '<tr>'+headers.map(h=>'<th scope="col" style="'+cell+'text-align:left;">'+esc(h)+'</th>').join("")+'</tr></thead>'+
  '<tbody>'+section.rows.map(r=>'<tr>'+rowValues(r).map(v=>'<td style="'+cell+'">'+esc(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table>').join("");
 return '<div style="font:13px Arial,sans-serif;color:#111;">'+breaks(before)+table+breaks(after)+'</div>';
}
// Standard PDF fonts with WinAnsi support. Every command is ASCII, so byte
// offsets are deterministic. HTML retains full Unicode; uncommon glyphs in
// the PDF are visibly marked with a replacement question mark.
const cp1252=new Map([...("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ")].map((ch,i)=>[ch,[128,130,131,132,133,134,135,136,137,138,139,140,142,145,146,147,148,149,150,151,152,153,154,155,156,158,159][i]]));
const pdfHex=v=>Array.from(String(v??"")).map(ch=>{
 const n=ch.codePointAt(0);
 return (n>=32&&n<=126||n>=160&&n<=255?n:cp1252.get(ch)??63).toString(16).padStart(2,"0");
}).join("");
function wrap(value,width){
 const limit=Math.max(1,Math.floor(width/5.4)),out=[];
 let line="";
 for(const word of String(value??"").replace(/[\r\n\t]+/g," ").split(/\s+/).filter(Boolean)){
  if(line&&line.length+word.length+1>limit){out.push(line);line="";}
  let remaining=word;
  while(remaining.length>limit){out.push(remaining.slice(0,limit));remaining=remaining.slice(limit);}
  line+=(line?" ":"")+remaining;
 }
 if(line||!out.length)out.push(line);
 return out;
}
export function staffingPdf(agency,sections){
 if(!Array.isArray(sections)||!sections.length||sections.length>100)throw Error("INVALID_STAFFING_DOCUMENT");
 const pages=[],left=36,right=559,bottom=46,width=523;
 const col=[168,40,64,64,84,103];
 let ops=[],y=790;
 const text=(value,x,top,size=9,bold=false)=>ops.push("BT /"+(bold?"F2":"F1")+" "+size+" Tf 1 0 0 1 "+x+" "+top+" Tm <"+pdfHex(value)+"> Tj ET");
 const line=(x1,y1,x2,y2)=>ops.push("0.7 G 0.45 w "+x1+" "+y1+" m "+x2+" "+y2+" l S 0 G");
 function pageStart(){
  ops=[];y=802;
  text("RAGASAAN | STAFFING EVENT SHEET",left,y,14,true);y-=18;
  for(const s of wrap("Agency: "+agency,width)){text(s,left,y);y-=12;}
  line(left,y,right,y);y-=17;
 }
 function pageEnd(){
  line(left,39,right,39);text("Staffing only | Agency-specific allocation",left,25,9);
  text("Page "+(pages.length+1),505,25,9);pages.push(ops.join("\n"));
 }
 function heading(section,continued=false){
  for(const s of wrap(section.title+(continued?" (continued)":""),width)){text(s,left,y,10,true);y-=13;}
  for(const value of section.details)for(const s of wrap(value,width)){text(s,left,y);y-=12;}
  y-=6;
 }
 function row(values,bold=false){
  const wrapped=values.map((v,i)=>wrap(v,col[i]-10));
  const h=Math.max(...wrapped.map(x=>x.length))*12+8;
  let x=left;line(left,y,right,y);
  for(let i=0;i<col.length;i++){
   line(x,y,x,y-h);
   wrapped[i].forEach((v,j)=>text(v,x+5,y-13-j*12,9,bold));x+=col[i];
  }
  line(right,y,right,y-h);y-=h;line(left,y,right,y);
 }
 for(const section of sections){
  pageStart();heading(section);row(headers,true);
  for(const r of section.rows){
   const values=rowValues(r),h=Math.max(...values.map((v,i)=>wrap(v,col[i]-10).length))*12+8;
   if(y-h<bottom){pageEnd();pageStart();heading(section,true);row(headers,true);}
   row(values);
  }
  pageEnd();
 }
 const objects=["<< /Type /Catalog /Pages 2 0 R >>","","<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>","<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>"];
 const kids=[];
 for(const content of pages){
  const page=objects.length+1,stream=page+1;kids.push(page+" 0 R");
  objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents "+stream+" 0 R >>");
  objects.push("<< /Length "+content.length+" >>\nstream\n"+content+"\nendstream");
 }
 objects[1]="<< /Type /Pages /Count "+kids.length+" /Kids ["+kids.join(" ")+"] >>";
 let pdf="%PDF-1.4\n",offsets=[0];
 for(let i=0;i<objects.length;i++){offsets.push(pdf.length);pdf+=(i+1)+" 0 obj\n"+objects[i]+"\nendobj\n";}
 const xref=pdf.length;
 pdf+="xref\n0 "+offsets.length+"\n0000000000 65535 f \n"+offsets.slice(1).map(x=>String(x).padStart(10,"0")+" 00000 n \n").join("")+
  "trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";
 if(pdf.length>1500000)throw Error("STAFFING_PDF_TOO_LARGE");
 return pdf;
}
export function staffingAttachment(agency,sections){
 const safeName=String(agency).replace(/[^a-zA-Z0-9_-]+/g,"-").replace(/^-|-$/g,"").slice(0,70)||"agency";
 return {name:"Ragasaan-Staffing-"+safeName+".pdf",contentType:"application/pdf",contentBytes:btoa(staffingPdf(agency,sections))};
}
