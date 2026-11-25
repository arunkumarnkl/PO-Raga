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
function zipEntries(buffer,word=false){
  const kind=word?"Word event sheet":"Excel workbook", part=word?"Word event sheet":"Excel worksheet";
  const u=new Uint8Array(buffer),dv=new DataView(buffer);
  let end=-1;
  for(let i=u.length-22;i>=Math.max(0,u.length-65557);i--)if(dv.getUint32(i,true)===0x06054b50&&i+22+dv.getUint16(i+20,true)===u.length){end=i;break;}
  if(end<0)throw Error("This file is not a supported "+(word?".docx event sheet.":"Excel .xlsx workbook."));
  const count=dv.getUint16(end+10,true), data=new Map(); let pos=dv.getUint32(end+16,true);
  if(!count||count>3000||dv.getUint16(end+4,true)!==0||dv.getUint16(end+6,true)!==0||pos>=end)throw Error("Unsupported ZIP format in the "+kind+".");
  for(let i=0;i<count;i++){
    if(pos+46>end||dv.getUint32(pos,true)!==0x02014b50)throw Error("The ZIP directory in the "+kind+" is invalid.");
    const flags=dv.getUint16(pos+8,true),type=dv.getUint16(pos+10,true),size=dv.getUint32(pos+20,true),len=dv.getUint32(pos+24,true),
      n=dv.getUint16(pos+28,true),extra=dv.getUint16(pos+30,true),comment=dv.getUint16(pos+32,true),loc=dv.getUint32(pos+42,true);
    if(pos+46+n+extra+comment>end)throw Error("The ZIP directory in the "+kind+" could not be read.");
    const name=dec.decode(u.subarray(pos+46,pos+46+n));pos+=46+n+extra+comment;
    data.set(name,{flags,type,size,len,loc});
  }
  return async name=>{
    const x=data.get(name); if(!x)return "";
    if(x.flags&1||x.len>MAX||x.loc+30>u.length||dv.getUint32(x.loc,true)!==0x04034b50)throw Error("The "+part+" is locked, damaged, or too large.");
    const from=x.loc+30+dv.getUint16(x.loc+26,true)+dv.getUint16(x.loc+28,true);
    if(from+x.size>u.length)throw Error("The "+part+" is incomplete.");
    const content=u.subarray(from,from+x.size);
    if(x.type===0){if(content.length!==x.len)throw Error("The "+part+" has an invalid length.");return dec.decode(content);}
    if(x.type!==8||typeof DecompressionStream!=="function")throw Error(word?"This browser cannot unpack Word files. Try Edge or Chrome.":"This browser cannot unpack .xlsx. Try Edge/Chrome or export the booking sheet as CSV.");
    let ds;
    try{ds=new DecompressionStream("deflate-raw");}catch{throw Error(word?"This browser cannot unpack Word files. Try Edge or Chrome.":"This browser cannot unpack .xlsx. Try Edge/Chrome or use CSV.");}
    const reader=new Blob([content]).stream().pipeThrough(ds).getReader(),out=new Uint8Array(x.len);let filled=0;
    for(;;){
      const {done,value}=await reader.read();if(done)break;
      if(filled+value.length>out.length){await reader.cancel();throw Error("The "+part+" exceeds its stated size.");}
      out.set(value,filled);filled+=value.length;
    }
    if(filled!==out.length)throw Error("The "+part+" has an invalid length.");
    return dec.decode(out);
  };
}
const all=(el,tag)=>[...el.getElementsByTagNameNS("*",tag)];
function parse(s,kind="Excel workbook") {
  if(/<!DOCTYPE|<!ENTITY/i.test(s))throw Error("Unexpected markup in the "+kind+".");
  const d=new DOMParser().parseFromString(s,"application/xml");
  if(d.getElementsByTagName("parsererror").length)throw Error("Invalid XML in the "+kind+".");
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
const eventTimes={arrivalTime:"Guest arrival",breakfastStart:"Breakfast starts",breakfastEnd:"Breakfast finishes",lunchStart:"Lunch starts",lunchEnd:"Lunch finishes",
  receptionStart:"Reception starts",canapeStart:"Canapé service starts",dinnerStart:"Dinner main course starts",dessertEnd:"Dessert finishes",dinnerFinish:"Dinner finishes",
  barLastOrders:"Bar last orders",barClose:"Bar service finishes",eventFinish:"Final carriages"};
const tidy=value=>String(value??"").replace(/\s+/g," ").trim();
const clock=value=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
function wordTimes(text){
  return [...String(text).matchAll(/\b(\d{1,2})[:.](\d{2})\s*([ap]\.?m\.?)?\b/gi)].flatMap(([,h,m,period])=>{
    let hours=Number(h);
    if(Number(m)>59||hours>23||period&&hours>12)return [];
    if(period)hours=hours%12+(period.toLowerCase().startsWith("p")?12:0);
    return [String(hours).padStart(2,"0")+":"+m];
  });
}
function guestCount(value,requireUnit=false){
  const count=tidy(value);
  const match=requireUnit
    ?count.match(/\b(\d[\d,]*)(?:\s*(?:[-–—]|to)\s*(\d[\d,]*))?\s*(?:heads?|pax|guests?)\b/i)
    :count.match(/^(\d[\d,]*)(?:\s*(?:[-–—]|to)\s*(\d[\d,]*))?\s*(?:heads?|pax|guests?)?$/i);
  if(!match)return {};
  const min=root.WeeklyMethod.pax(match[1]),max=root.WeeklyMethod.pax(match[2]);
  if(!Number.isInteger(min))return {};
  if(!match[2]||max===min)return {pax:min};
  return Number.isInteger(max)&&max>min?{range:[min,max]}:{};
}
function extractEventSheet(tables){
  const M=root.WeeklyMethod;
  const sheet={date:"",venue:"",reference:"",eventName:"",brideName:"",groomName:"",sessions:{},times:{},service:{},barCount:null,shifts:[]};
  const schedule=[];
  const take=(key,value)=>{if(value&&!sheet[key])sheet[key]=value;};
  const session=(name,count,hall="")=>{
    const current=sheet.sessions[name]??{};
    if(count.range||count.pax!==undefined||hall)
      sheet.sessions[name]={...(count.range||!current.range&&count.pax!==undefined?count:current),hall:hall||current.hall||""};
  };
  const set=(key,value)=>{if(value&&(!sheet.times[key]||key==="eventFinish"))sheet.times[key]=value;};
  for(const rows of tables){
    let scheduleTable=false,locationColumn=-1;
    for(const row of rows){
      const [first="",activity="",location=""]=row;
      const label=tidy(first);
      if(/^time$/i.test(label)&&/^activity$/i.test(tidy(activity))){
        scheduleTable=true;
        locationColumn=row.findIndex(value=>/^(?:location|venue|hall|room)$/i.test(tidy(value)));
      }
      for(let i=0;i<row.length;i++){
        const cell=row[i];
        const person=cell.match(/^\s*(bride|groom)(?:['’]s)?(?: full)?(?: name)?[ \t]*(?:[:\n]\s*([^\n]*)|$)/i);
        if(person){const name=tidy(person[2]||row[i+1]);if(name&&!/\d|@/.test(name))take(person[1].toLowerCase()+"Name",name.slice(0,90));}
        const tagged=cell.match(/^\s*(date of event|event date|venue(?: name| details)?|event (?:name|title|number|no\.?|ref(?:erence)?)|function name|booking (?:ref(?:erence)?|number))[ \t]*(?:[:\n]\s*([^\n]*)|$)/i);
        if(!tagged)continue;
        const field=tagged[1].toLowerCase(),value=tidy(tagged[2]||row[i+1]);
        if(field.includes("date"))take("date",M.importDate(value.replace(/^[a-z]+,?\s+(?=\d)/i,"").replace(/(\d)(st|nd|rd|th)\b/gi,"$1")));
        else if(field.startsWith("venue"))take("venue",value.split(/\s+address\s*:/i)[0].slice(0,150));
        else if(field==="event name"||field==="event title"||field==="function name")take("eventName",value.slice(0,100));
        else take("reference",value.slice(0,90));
      }
      const time=wordTimes(first);
      if(scheduleTable&&time.length&&activity)schedule.push({time,activity,location:row[locationColumn]||""});
      const heads=first.match(/^\s*(?:heads|pax|guests)\s*[:\n]\s*([\s\S]*)$/i);
      if(heads)for(const line of heads[1].split("\n")){
        const meal=line.match(/^\s*(Breakfast|Lunch|Reception|Dinner)\s*:\s*(.*)$/i);
        if(meal)session(meal[1][0].toUpperCase()+meal[1].slice(1).toLowerCase(),guestCount(meal[2]));
      }
      if(/^bar(?: setup| set-up)?$/i.test(label)){
        const reception=row.join("\n").match(/(?:^|\n)[ \t]*drinks reception time[ \t]*:?[ \t]*(\d{1,2}[:.]\d{2}(?:[ \t]*[ap]\.?m\.?)?)[ \t]*(?:\n[ \t]*)?(\d[\d,]*(?:[ \t]*(?:[-–—]|to)[ \t]*\d[\d,]*)?)[ \t]+(?:number of heads|heads?|pax|guests?)\b/i);
        if(reception){
          set("receptionStart",wordTimes(reception[1])[0]);
          session("Reception",guestCount(reception[2]));
        }
      }
      const bar=row.join("\n").match(/\bbar staff\s*(?:by\s*)?(?:[:=]\s*|x\s+|\(\s*)(\d{1,3})\b/i);
      if(bar&&sheet.barCount===null)sheet.barCount=Number(bar[1]);
      const team=label.match(/^(?:team\s+[a-z0-9]+|floor staff|floor waiters?)(?:\s*\(number of staff\))?\s*[:=x]?\s*(\d{1,3})$/i);
      const start=wordTimes(activity)[0],end=wordTimes(location)[0],pause=tidy(row[3]);
      if(team&&start&&end&&start!==end&&/^\d+\s*(?:min(?:ute)?s?)?$/i.test(pause)){
        const shift={label:"Floor Staff",count:Number(team[1]),start,end,breakMinutes:parseInt(pause,10)};
        try{M.actualShift(shift);sheet.shifts.push(shift);}catch{/* Review incomplete or inconsistent shifts in the event. */}
      }
    }
  }
  for(const {time,activity,location} of schedule){
    const [start,end]=time, lines=activity.split("\n").map(tidy).filter(Boolean),name=lines[0]||"";
    const hall=tidy(location.split("\n")[0]).slice(0,65);
    if(/\bguest arrival\b/i.test(name))set("arrivalTime",start);
    if(/^breakfast\s+(?:buffet|service)\b/i.test(name)){
      session("Breakfast",guestCount(name,true),hall);
      set("breakfastStart",start);set("breakfastEnd",end);
    }
    if(/^lunch\s+(?:buffet|service)\b/i.test(name)){
      session("Lunch",guestCount(name,true),hall);
      set("lunchStart",start);set("lunchEnd",end);
      if(/^lunch buffet\b/i.test(name))sheet.service.lunchBuffet=true;
    }
    if(/^(?:(?:evening|drinks)\s+)?reception\b/i.test(name)){
      session("Reception",guestCount(name,true),hall);
      set("receptionStart",start);
    }
    if(/^dinner\b/i.test(name)){
      session("Dinner",guestCount(name,true),hall);
    }
    if(/^(?:main course\s+(?:served|followed by dessert)|dinner (?:service|starts?))\b/i.test(name))set("dinnerStart",start);
    if(/^main course served to tables?\b/i.test(name))sheet.service.tableService=true;
    if(/^(?:dinner (?:finish(?:es)?|ends?)|end of dinner)\b/i.test(name))set("dinnerFinish",start);
    if(/^last (?:orders|call)\b.*\bbar\b/i.test(name))set("barLastOrders",start);
    if(/^bar (?:closed|closes|closing|finish(?:es)?)\b/i.test(name))set("barClose",start);
    if(/^carriages\b/i.test(name))set("eventFinish",start);
  }
  if(!sheet.date||!sheet.venue)throw Error("The Word sheet needs "+(!sheet.date&&!sheet.venue?"an event date and venue":!sheet.date?"an event date":"a venue name")+". Use “Event Date: DD/MM/YYYY” and “Venue: [name from Weekly Planning]”.");
  return sheet;
}
async function loadEventSheet(file){
  if(!/\.docx$/i.test(file.name))throw Error("Choose the planner’s Word .docx event sheet.");
  if(file.size>MAX)throw Error("Please use a Word file smaller than 12 MB.");
  const read=zipEntries(await file.arrayBuffer(),true),xml=await read("word/document.xml");
  if(!xml)throw Error("The selected file has no Word document body.");
  const document=parse(xml,"Word event sheet");
  const ns=document.documentElement.namespaceURI;
  if(!["http://schemas.openxmlformats.org/wordprocessingml/2006/main","http://purl.oclc.org/ooxml/wordprocessingml/main"].includes(ns))
    throw Error("This file has no supported Word document body.");
  const children=(el,name)=>[...el.children].filter(n=>n.localName===name&&n.namespaceURI===ns);
  const tables=all(document,"tbl").filter(node=>node.namespaceURI===ns);
  const paragraphs=all(document,"body").flatMap(body=>children(body,"p"));
  const paragraphText=p=>[...p.getElementsByTagNameNS(ns,"*")]
    .filter(n=>["t","br","tab"].includes(n.localName)).map(n=>n.localName==="t"?n.textContent:n.localName==="br"?"\n":" ").join("");
  const cellText=cell=>children(cell,"p").map(paragraphText)
    .filter(x=>x.trim()).join("\n");
  const data=tables.map(table=>children(table,"tr").map(row=>children(row,"tc").map(cellText)));
  if(paragraphs.length)data.unshift(paragraphs.map(p=>[paragraphText(p)]));
  return extractEventSheet(data);
}
function eventSheetMatches(state,sheet){
  const M=root.WeeklyMethod,E=root.WeeklyPlanning,venue=M.norm(sheet.venue),ref=M.norm(sheet.reference);
  const sameDate=state.events.filter(e=>e.date===sheet.date);
  const named=sameDate.filter(e=>M.norm(E.venueFor(state,e)?.name)===venue);
  // Explicit alternate names are an exact match, never a nearby-venue or date guess.
  const sofitel=new Set(["sofitel london heathrow","sofitel terminal 5"]);
  const alternate=sofitel.has(venue)?sameDate.filter(e=>sofitel.has(M.norm(E.venueFor(state,e)?.name))):[];
  const venueMatches=alternate.length?alternate:named.length?named:sameDate.filter(e=>{
    const name=M.norm(E.venueFor(state,e)?.name);
    return venue.split(" ").length>=2&&(name.startsWith(venue+" ")||venue.startsWith(name+" ")&&name.split(" ").length>=2);
  });
  if(!ref)return venueMatches;
  return venueMatches.filter(e=>[e.no,e.importRef].some(value=>M.norm(value)===ref));
}
function eventSheetFields(event,sheet){
  const M=root.WeeklyMethod,E=root.WeeklyPlanning,fields=[];
  const add=(id,label,kind,current,value)=>{
    if(value!==undefined&&value!==null&&value!=="")fields.push({id,label,kind,current:current??"",value});
  };
  add("title","Event name","text",event.title,sheet.eventName);
  for(const [key,label] of [["brideName","Bride name"],["groomName","Groom name"]])add(key,label,"text",event[key],sheet[key]);
  for(const [key,label] of Object.entries(eventTimes)){
    const current=key==="arrivalTime"?event.arrivalTime:event.calc?.[key];
    if(key==="dinnerFinish"&&!sheet.times[key]&&sheet.times.dinnerStart)
      fields.push({id:key,label,kind:"time",current:current??"",value:""});
    else add(key,label,"time",current,sheet.times[key]);
  }
  for(const [name,session] of Object.entries(sheet.sessions)){
    const current=event.sessions.find(s=>M.norm(s.name)===M.norm(name));
    if(session.range)fields.push({id:name+"Pax",label:name+" guests (confirm exact count from "+session.range.join("–")+")",
      kind:"number",current:current?.pax||"",value:"",review:true});
    else add(name+"Pax",name+" guests","number",current?.pax||"",session.pax);
    add(name+"Hall",name+" hall","text",current?.hall,session.hall);
  }
  if(sheet.times.dinnerStart&&!sheet.sessions.Dinner&&Number.isInteger(sheet.sessions.Reception?.pax)&&!event.sessions.some(s=>M.norm(s.name)==="dinner"&&s.pax)){
    fields.push({id:"DinnerPax",label:"Dinner guests (check reception count)",kind:"number",current:"",value:sheet.sessions.Reception.pax,review:true});
  }
  for(const [key,label] of [["tableService","Dinner table service"],["lunchBuffet","Lunch buffet"]])
    if(sheet.service?.[key])add(key,label,"choice",event.calc?.[key]===undefined?"":event.calc[key]?"Yes":"No","Yes");
  add("barCount","Bar staff required","number",E.staffCount(event.staffing,"Bar staff")||"",sheet.barCount);
  if(sheet.shifts.length){
    const existing=event.waiterShifts||[];
    const signature=s=>JSON.stringify([s.count,s.start,s.end,M.actualShift(s).breakMinutes]);
    const known=new Set(existing.map(signature)),unique=new Map(sheet.shifts.map(s=>[signature(s),s]));
    const added=[...unique].filter(([key])=>!known.has(key)).map(([,s])=>s);
    if(added.length)fields.push({id:"floorShifts",label:"Floor Staff shifts to add",kind:"shifts",current:existing.length||"",value:added,review:existing.length>0});
  }
  return fields;
}
function mergeEventSheet(event,sheet,approved){
  const M=root.WeeklyMethod,E=root.WeeklyPlanning;
  const updated=E.clone(event);
  let affectsPO=false,changed=false;
  for(const field of eventSheetFields(event,sheet)){
    if(!Object.hasOwn(approved,field.id))continue;
    const value=approved[field.id];
    if(field.id==="floorShifts"){
      const shifts=[...(event.waiterShifts||[]),...field.value];
      if(shifts.length>50)throw Error("The event can hold up to 50 Floor Staff shifts.");
      updated.waiterShifts=shifts;changed=true;continue;
    }
    if(value==="")throw Error("Enter "+field.label.toLowerCase()+" or clear its selection.");
    if(String(value)===String(field.current)&&!(field.id==="barCount"&&updated.staffing.countReview?.bar?.source==="formula"))continue;
    if(["brideName","groomName","title"].includes(field.id)){updated[field.id]=tidy(value).slice(0,field.id==="title"?100:90);}
    else if(field.kind==="time"){
      if(!clock(value))throw Error("Check "+field.label.toLowerCase()+".");
      if(field.id==="arrivalTime"){updated.arrivalTime=value;affectsPO=true;}
      else updated.calc={...updated.calc,[field.id]:value};
    }else if(field.kind==="choice"){
      if(value!=="Yes"&&value!=="No")throw Error("Choose Yes or No for "+field.label.toLowerCase()+".");
      updated.calc={...updated.calc,[field.id]:value==="Yes"};
    }else if(field.id==="barCount"){
      if(!/^\d+$/.test(value)||Number(value)>1000)throw Error("Enter a bar staff count from 0 to 1,000.");
      updated.staffing.counts={...updated.staffing.counts,"Bar staff":Number(value)};
      updated.staffing.countReview={...updated.staffing.countReview,bar:{source:"sheet"}};
    }else{
      const [,name,part]=field.id.match(/^(Breakfast|Lunch|Reception|Dinner)(Pax|Hall)$/);
      let session=updated.sessions.find(s=>M.norm(s.name)===M.norm(name));
      if(!session){session={name,pax:0,hall:"",pack:"No drinks"};updated.sessions.push(session);}
      if(part==="Pax"){
        if(!/^\d+$/.test(value)||Number(value)>100000)throw Error("Check the guest count for "+name+".");
        session.pax=Number(value);
      }else session.hall=tidy(value).slice(0,65);
      affectsPO=true;
    }
    changed=true;
  }
  if(affectsPO)E.markChange(updated,true);
  return {event:updated,changed};
}
const api={csv,zipEntries,rowCells,load,loadEventSheet,extractEventSheet,eventSheetMatches,eventSheetFields,mergeEventSheet,eventTimes};
root.WeeklyImport=api;
})(globalThis);
