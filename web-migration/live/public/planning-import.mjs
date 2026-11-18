(function importModule(root) {
"use strict";
function lines(text, sep) {
  const output=[]; let row=[], cell="", quoted=false;
  const finish=()=>{ row.push(cell);output.push(row);row=[];cell=""; };
  for(let i=0;i<text.length;i++){
    const x=text[i];
    if(x==='"'){
      if(quoted&&text[i+1]==='"'){cell+='"';i++;}
      else if(quoted||!cell)quoted=!quoted;
      else cell+=x;
    } else if(!quoted&&x===sep){row.push(cell);cell="";}
    else if(!quoted&&(x==="\r"||x==="\n")){if(x==="\r"&&text[i+1]==="\n")i++;finish();}
    else cell+=x;
  }
  if(quoted)throw Error("The CSV contains an unclosed quoted cell.");
  if(row.length||cell)finish();
  return output;
}
function csv(text){
  text=String(text).replace(/^\uFEFF/,"");let best=[];
  for(const sep of [",","\t",";"]){
    let r;
    try{r=lines(text,sep);}catch{continue;}
    const quality=x=>Math.max(0,...x.slice(0,20).map(row=>row.length));
    if(quality(r)>quality(best))best=r;
  }
  if(!best.length)throw Error("This CSV or TSV could not be read.");
  return best;
}
const dec=new TextDecoder();
const MAX=12*1024*1024;
function zipEntries(buffer){
  const u=new Uint8Array(buffer),dv=new DataView(buffer);
  let end=-1;
  for(let i=u.length-22;i>=Math.max(0,u.length-65557);i--)if(dv.getUint32(i,true)===0x06054b50&&i+22+dv.getUint16(i+20,true)===u.length){end=i;break;}
  if(end<0)throw Error("This file is not a supported Excel .xlsx workbook.");
  const count=dv.getUint16(end+10,true), data=new Map(); let pos=dv.getUint32(end+16,true);
  if(!count||count>3000||dv.getUint16(end+4,true)!==0||dv.getUint16(end+6,true)!==0||pos>=end)throw Error("Unsupported Excel ZIP format.");
  for(let i=0;i<count;i++){
    if(pos+46>end||dv.getUint32(pos,true)!==0x02014b50)throw Error("Excel ZIP directory is invalid.");
    const flags=dv.getUint16(pos+8,true),type=dv.getUint16(pos+10,true),size=dv.getUint32(pos+20,true),len=dv.getUint32(pos+24,true),
      n=dv.getUint16(pos+28,true),extra=dv.getUint16(pos+30,true),comment=dv.getUint16(pos+32,true),loc=dv.getUint32(pos+42,true);
    if(pos+46+n+extra+comment>end)throw Error("Excel ZIP directory could not be read.");
    const name=dec.decode(u.subarray(pos+46,pos+46+n));pos+=46+n+extra+comment;
    data.set(name,{flags,type,size,len,loc});
  }
  return async name=>{
    const x=data.get(name); if(!x)return "";
    if(x.flags&1||x.len>MAX||x.loc+30>u.length||dv.getUint32(x.loc,true)!==0x04034b50)throw Error("An Excel worksheet is locked, damaged, or too large.");
    const from=x.loc+30+dv.getUint16(x.loc+26,true)+dv.getUint16(x.loc+28,true);
    if(from+x.size>u.length)throw Error("An Excel worksheet is incomplete.");
    const content=u.subarray(from,from+x.size);
    if(x.type===0){if(content.length!==x.len)throw Error("An Excel worksheet has an invalid length.");return dec.decode(content);}
    if(x.type!==8||typeof DecompressionStream!=="function")throw Error("This browser cannot unpack .xlsx. Try Edge/Chrome or export the booking sheet as CSV.");
    let ds;
    try{ds=new DecompressionStream("deflate-raw");}catch{throw Error("This browser cannot unpack .xlsx. Try Edge/Chrome or use CSV.");}
    const reader=new Blob([content]).stream().pipeThrough(ds).getReader(),out=new Uint8Array(x.len);let filled=0;
    for(;;){
      const {done,value}=await reader.read();if(done)break;
      if(filled+value.length>out.length){await reader.cancel();throw Error("An Excel worksheet exceeds its stated size.");}
      out.set(value,filled);filled+=value.length;
    }
    if(filled!==out.length)throw Error("An Excel worksheet has an invalid length.");
    return dec.decode(out);
  };
}
const all=(el,tag)=>[...el.getElementsByTagNameNS("*",tag)];
function parse(s) {
  if(/<!DOCTYPE|<!ENTITY/i.test(s))throw Error("Unexpected markup in Excel workbook.");
  const d=new DOMParser().parseFromString(s,"application/xml");
  if(d.getElementsByTagName("parsererror").length)throw Error("A worksheet has invalid XML.");
  return d;
}
const textOf=(el,tag)=>all(el,tag).map(x=>x.textContent).join("");
function relative(target) {
  if(!target||target.includes("\\")||/^[^/]+:/.test(target))return "";
  const output=target.startsWith("/")?[]:["xl"];
  for(const p of target.split("/")){if(p===".."){if(!output.length)return "";output.pop();}else if(p&&p!==".")output.push(p);}
  const s=output.join("/");
  return s.startsWith("xl/worksheets/")?s:"";
}
function rowCells(sheet, strings){
  const data=all(sheet,"sheetData")[0],rows=[];
  if(!data)return rows;
  for(const record of [...data.children].filter(x=>x.localName==="row")){
    if(rows.length>=10000)throw Error("Import at most 10,000 rows at a time.");
    const pos=Number(record.getAttribute("r"));
    while(pos>rows.length+1&&rows.length<10000)rows.push([]);
    const row=[];
    for(const c of [...record.children].filter(x=>x.localName==="c")){
      const r=(c.getAttribute("r")||"").match(/^([A-Z]+)/i);
      const n=r?[...r[1].toUpperCase()].reduce((a,b)=>a*26+b.charCodeAt(0)-64,0)-1:row.length;
      if(n<0||n>=250)continue;
      const t=c.getAttribute("t"),value=textOf(c,"v");
      row[n]=t==="inlineStr"?textOf(c,"t"):t==="s"?strings[Number(value)]??"":value;
    }
    rows.push(Array.from(row,x=>x??""));
  }
  return rows;
}
async function load(file){
  if(file.size>MAX)throw Error("Please use a file smaller than 12 MB.");
  if(/\.(csv|tsv)$/i.test(file.name))return [{name:file.name,rows:csv(await file.text()),date1904:false}];
  if(!/\.xlsx$/i.test(file.name))throw Error("Choose an .xlsx, .csv or .tsv file.");
  const read=zipEntries(await file.arrayBuffer());
  const work=parse(await read("xl/workbook.xml")),rel=parse(await read("xl/_rels/workbook.xml.rels")),raw=await read("xl/sharedStrings.xml");
  const strings=raw?all(parse(raw),"si").map(s=>textOf(s,"t")):[];
  const date1904=/^(1|true)$/i.test(all(work,"workbookPr")[0]?.getAttribute("date1904")??"");
  const refs=new Map(all(rel,"Relationship").filter(x=>x.getAttribute("TargetMode")!=="External").map(x=>[x.getAttribute("Id"),relative(x.getAttribute("Target"))]));
  const result=[];let rowsTotal=0;
  for(const s of all(work,"sheet")){
    const link=s.getAttribute("r:id")||[...s.attributes].find(x=>x.localName==="id")?.value,path=refs.get(link);
    if(!path)continue;
    if(result.length>=20)throw Error("Use a workbook with 20 or fewer worksheets for this demo.");
    const rows=rowCells(parse(await read(path)),strings);rowsTotal+=rows.length;
    if(rowsTotal>20000)throw Error("Use a workbook with 20,000 or fewer rows across worksheets.");
    result.push({name:s.getAttribute("name"),date1904,rows});
  }
  if(!result.length)throw Error("No supported worksheets were found.");
  return result;
}
const api={csv,zipEntries,rowCells,load};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.WeeklyImport=api;
})(globalThis);
