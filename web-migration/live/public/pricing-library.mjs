// This function is also embedded in the nonce-protected staff proposal editor.
export function priceBook(r,venueId,api,after){
 if(!r.edit)throw Error('Director or General Manager required');
 const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
 const template=()=>Uint8Array.from(atob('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'),b=>b.charCodeAt(0));
 const encode=s=>new TextEncoder().encode(s);
const crc32=bytes=>{let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
function zipStored(entries){
 const parts=[],central=[];let offset=0,centralSize=0;
 for(const [name,raw] of Object.entries(entries)){
  const n=encode(name),data=typeof raw==='string'?encode(raw):raw,crc=crc32(data);
  const h=new Uint8Array(30+n.length),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,n.length,true);h.set(n,30);
  const c=new Uint8Array(46+n.length),cv=new DataView(c.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint32(16,crc,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);c.set(n,46);
  parts.push(h,data);central.push(c);offset+=h.length+data.length;centralSize+=c.length;
 }
 const tail=new Uint8Array(22),v=new DataView(tail.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);
 return new Blob([...parts,...central,tail],{type:mime});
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
      if(n<0||n>=16384)throw Error("Too many columns");if(all(c,"f").length||c.getAttribute("t")==="e")throw Error("Use values only. Check cell "+c.getAttribute("r"));
      const t=c.getAttribute("t"),value=textOf(c,"v");
      row[n]=t==="inlineStr"?textOf(c,"t"):t==="s"?strings[Number(value)]??"":value;
    }
    rows.push(Array.from(row,x=>x??""));
  }
  return rows;
}
 const groups=['Packages','Meals','Rooms','Add-ons'],units=['guest','fixed','room','item','hour','counter','trip','session'],methods=['Per guest','Fixed'],bases=['Inclusive','Exclusive'];
 const headers=[['From guest','To guest','Method','Selling price','VAT basis','VAT rate'],['Category','Name','Unit','Selling price','VAT basis','VAT rate','Cost excl. VAT','Inclusions']];
 const pounds=n=>(n/100).toFixed(2),check=(b,m)=>{if(!b)throw Error(m)};
 function tableData(v){
  return [(v.bands||[]).map((p,i)=>{
   const a=v.bandInputs?.[i]||{inc:true,price:p,tax:2000};
   return [i*100+1,Math.min(v.capacity,(i+1)*100),methods[+(v.mode==='fixed')],a.price/100,bases[+!a.inc],a.tax/10000]
  }),(v.library||[]).map(a=>[groups[a.group],a.name,a.unit,a.price/100,bases[+!a.inc],a.tax/10000,a.cost/100,a.info])];
 }
 function validate(data,profile=r){
  const [bands,items]=data,keys=new Set();
  check(bands.length&&bands.length<=100,'Enter 1 to 100 bands. The last guest number sets capacity.');
  check(items.length<=80,'Use up to 80 items per venue.');
  const amount=(val,label,factor=100)=>{
   const n=Number(val),p=Math.round(n*factor);
   check(/^\d+(\.\d+)?$/.test(String(val).trim())&&Number.isSafeInteger(p)&&p<1e9&&Math.abs(n*factor-p)<0.000001,'Check '+label+'. Use a non-negative number with the correct precision.');
   return p
  };
  const values=(row,key)=>{
   const price=amount(row[3],key+' selling price'),tax=amount(row[5],key+' VAT',10000);
   check(tax<=10000&&bases.includes(row[4]),key+' needs a valid VAT basis and VAT percentage.');
   return {price,tax,inc:row[4]===bases[0]}
  };
  const mode=bands[0][2],capacity=Number(bands.at(-1)[1]);
  const bandInputs=bands.map((row,i)=>{
   const key='Band '+(i+1);
   check(methods.includes(mode)&&row[2]===mode,'Choose the same method for every band.');
   check(+row[0]===100*i+1&&Number.isInteger(+row[1])&&+row[1]>=+row[0]&&+row[1]<=100*(i+1)&&(i===bands.length-1||+row[1]===100*(i+1)),key+' must cover '+(100*i+1)+' to '+(100*i+100)+' guests. Only the last band can be shorter.');
   const a=values(row,key);check(a.price>0,key+' needs a positive price.');return a
  });
  const library=items.map((row,i)=>{
   const key='Item '+(i+1),group=groups.indexOf(row[0]),unit=row[2],name=String(row[1]??'').trim(),info=String(row[7]??'').trim(),id=group+'|'+name.toLowerCase();
   check(group>=0&&units.includes(unit),key+' needs a valid category and unit.');
   check(name&&name.length<=90&&name.toLowerCase()!=='venue rate'&&info.length<=150,key+' needs a name up to 90 characters and inclusions up to 150 characters. Venue rate is reserved.');
   check(!keys.has(id),'Duplicate item in '+row[0]+' — '+name);keys.add(id);
   return {group,unit,name,info,...values(row,key),cost:amount(row[6],key+' cost')}
  });
  return {venue:profile.venue,status:'Ready',venueId:String(profile.venueId??venueId),rev:profile.rev,mode:mode===methods[0]?'guest':'fixed',capacity,bandInputs,bands:bandInputs.map(a=>a.inc?a.price:a.price+Math.round(a.price*a.tax/10000)),library}
 }
 async function readBook(file){
  check(file.size<=3000000&&/\.xlsx$/i.test(file.name),'Select an Excel .xlsx file up to 3 MB.');
  const read=zipEntries(await file.arrayBuffer()),work=parse(await read('xl/workbook.xml')),rel=parse(await read('xl/_rels/workbook.xml.rels')),raw=await read('xl/sharedStrings.xml');
  const strings=raw?all(parse(raw),'si').map(s=>textOf(s,'t')):[];
  const refs=new Map(all(rel,'Relationship').filter(x=>x.getAttribute('TargetMode')!=='External').map(x=>[x.getAttribute('Id'),relative(x.getAttribute('Target'))]));
  const tables=[];
  for(const [i,name] of ['Venue bands','Items'].entries()){
   const sheet=all(work,'sheet').find(x=>x.getAttribute('name')===name);
   check(sheet,'Missing worksheet '+name);
   const path=refs.get([...sheet.attributes].find(x=>x.localName==='id')?.value);
   check(path,'Cannot read '+name);
   const rows=rowCells(parse(await read(path)),strings);
   check(headers[i].every((s,k)=>rows[6]?.[k+1]===s),'Restore the original headers in row 7 on '+name);
   if(!i){
    check(rows[4]?.[4]==='Ready','Replace all sample data and change Venue bands E5 to Ready.');
    check(rows[4]?.[2]?.trim()===r.venue,'Venue bands C5 must match '+r.venue+'.');
    const rev=rows[4]?.[6];check(!rev||String(r.rev)===rev,'This export is out of date. Export the latest revision first.');
   }
   tables.push(rows.slice(7).filter(row=>row.some(x=>String(x).trim())).map((row,j)=>{
    check(!row[0]&&!row.slice(headers[i].length+1).some(Boolean),'Unexpected column in '+name+' near row '+(j+8));
    return headers[i].map((_,k)=>row[k+1]??'')
   }))
  }
  validate(tables);return tables.map((rows,i)=>rows.map(row=>row.map((x,k)=>k===3||k===5||(!i&&k<2)||(i&&k===6)?Number(x):x)))
 }
 async function exportBook(v){
  const read=zipEntries(template().buffer),entries={};
  for(const name of ['[Content_Types].xml','_rels/.rels','xl/styles.xml','xl/theme/theme1.xml','xl/sharedStrings.xml','xl/workbook.xml','xl/_rels/workbook.xml.rels','xl/worksheets/sheet1.xml','xl/worksheets/sheet2.xml','xl/worksheets/sheet3.xml'])entries[name]=await read(name);
  const guide='xl/worksheets/sheet3.xml';
  entries[guide]=entries[guide].replace('All prices, costs, capacities and VAT rates are examples. Replace them or clear the unused rows.','This export includes saved prices and private costs. Review edits before importing the file.');
  for(const [i,table] of tableData(v).entries()){
   const path='xl/worksheets/sheet'+(i+1)+'.xml',xml=parse(entries[path]);
   for(const c of all(xml,'c')){
    const ref=c.getAttribute('r'),col=ref.charCodeAt(0)-66,row=+ref.slice(1);
    if(col<0||row<8&&(i||!['C5','E5','G5'].includes(ref)))continue;
    const value=row===5?({C5:v.venue,E5:'Ready',G5:v.rev})[ref]:table[row-8]?.[col];
    c.replaceChildren();c.removeAttribute('t');
    if(value==null||value==='')continue;
    const child=tag=>xml.createElementNS(c.namespaceURI,'x:'+tag);
    if(typeof value==='number'){const cell=child('v');cell.textContent=String(value);c.append(cell)}
    else{c.setAttribute('t','inlineStr');const inline=child('is'),t=child('t');t.textContent=value;inline.append(t);c.append(inline)}
   }
   entries[path]=new XMLSerializer().serializeToString(xml)
  }
  return zipStored(entries)
 }
 if(r.bulk)return r.bulk({api,after,zipStored,zipEntries,parse,all,textOf,relative,rowCells,headers,tableData,validate,check});
 const modal=document.createElement('dialog');modal.className='rateBook';document.body.append(modal);
 const make=(par,tag,label='',cls='')=>{const n=document.createElement(tag);n.textContent=label;n.className=cls;par.append(n);return n};
 const div=(par,cls)=>make(par,'div','',cls);
 const head=div(modal,'rbHead');make(head,'strong','Pricing Library  /  '+r.venue);
 const tools=div(modal,'rbTools'),notice=div(modal,'rbNote'),main=div(modal,'rbMain'),error=div(modal,'rbError'),foot=div(modal,'rbFoot'),status=make(foot,'span');
 const original=tableData(r);let data=structuredClone(original),busy=false;
 const changed=()=>JSON.stringify(original)!==JSON.stringify(data);
 const button=(par,title,fn,cls='')=>{
  const n=make(par,'button',title,cls);n.type='button';n.onclick=async()=>{
   if(busy)return;
   error.textContent='';n.disabled=true;
   try{await fn()}catch(e){error.textContent=e.message;error.scrollIntoView({block:'center'})}finally{n.disabled=false}
  };return n
 };
 modal.onclose=()=>modal.remove();
 const close=()=>{if(!busy&&(!changed()||confirm('Discard the unsaved rates?')))modal.close()};
 modal.oncancel=e=>{e.preventDefault();close()};
 button(head,'Close ×',close);
 const download=(blob,name)=>{const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)};
 button(tools,'Sample template',()=>download(new Blob([template()],{type:mime}),'Ragasaan-Pricing-Library.xlsx'));
 button(tools,'Export Excel',async()=>{
  const current=await api('exportPriceBook',{venueId:String(venueId)});
  check(current.rev,'Save the venue rates before exporting.');
  download(await exportBook(current),'Pricing-'+current.venue.replace(/[^a-z0-9 -]/gi,'')+'-R'+current.rev+'.xlsx')
 });
 const file=make(tools,'input');file.type='file';file.accept='.xlsx';file.hidden=true;
 button(tools,'Import Excel',()=>{file.value='';file.click()},'positive');
 file.onchange=async()=>{
  if(!file.files[0])return;
  error.textContent='';
  try{
   busy=true;const next=await readBook(file.files[0]);
   if(changed()&&!confirm('Replace the unsaved edits with the file preview?'))return;
   data=next;render();notice.textContent='Import preview for '+r.venue+'. Review the complete replacement below. No rates have been saved.'
  }catch(e){error.textContent=e.message;error.scrollIntoView({block:'center'})}finally{busy=false}
 };
 button(tools,'Reset edits',()=>{if(!changed()||confirm('Discard edits?')){data=structuredClone(original);render()}});
 make(tools,'small','Export includes saved prices and confidential costs.');
 const groupsOfOptions=[[null,null,methods,null,bases,null],[groups,null,units,null,bases,null,null,null]];
 const describe=()=>{status.textContent='Revision '+r.rev+'   /   '+data[0].length+' bands   /   '+data[1].length+' items'+(changed()?'   /   Unsaved changes':'')};
 function render(){
  main.replaceChildren();
  notice.textContent='Enter prices in pounds and VAT as a percentage. The final band sets capacity. To include a service at no extra charge, mark it included in the proposal.';
  data.forEach((rows,i)=>{
   make(main,'h3',i?'Packages, meals, rooms and add-ons':'Venue guest bands');
   const grid=div(main,'rbGrid'),table=make(grid,'table'),titles=make(make(table,'thead'),'tr'),body=make(table,'tbody');
   for(const h of [...headers[i],''])make(titles,'th',h);
   rows.forEach((row,j)=>{
    const tr=make(body,'tr');
    const highlight=()=>{tr.classList.toggle('rbDirty',JSON.stringify(row)!==JSON.stringify(original[i][j]));describe()};
    row.forEach((value,k)=>{
     const td=make(tr,'td'),opts=groupsOfOptions[i][k],numeric=k===3||k===5||(!i&&k<2)||(i&&k===6);
     const input=make(td,opts?'select':'input');
     if(opts)for(const o of opts)input.add(new Option(o,o));
     else{input.type=numeric?'number':'text';if(numeric){input.min=0;input.step=!i&&k<2?'1':'0.01'}}
     input.value=k===5&&value!==''?Number((value*100).toFixed(2)):value;
     input.setAttribute('aria-label',headers[i][k]+' '+(i?'item ':'band ')+(j+1));
     input.oninput=()=>{row[k]=numeric&&input.value!==''?Number(input.value)/(k===5?100:1):input.value;highlight()};
    });
    button(make(tr,'td'),'Remove',()=>{rows.splice(j,1);render()});highlight()
   });
   button(main,i?'+ Add item':'+ Add band',()=>{
    check(rows.length<(i?80:100),'Maximum number of rows reached.');
    rows.push(i?['Packages','','guest','','Inclusive',.2,'','']:[rows.length*100+1,(rows.length+1)*100,rows[0]?.[2]||'Per guest','','Inclusive',.2]);
    render();const list=main.querySelectorAll('tbody')[i];list.lastChild.querySelector('input').focus()
   })
  });describe()
 }
 button(foot,'Review & save',async()=>{
  const input=validate(data);
  const describeRow=row=>row.map((v,k)=>k===5?Number((v*100).toFixed(2))+'%':v).join(' / ');
  const preview=make(document.body,'dialog','','rateBook'),title=div(preview,'rbHead');
  preview.onclose=()=>preview.remove();
  make(title,'strong','Review changes  /  '+r.venue);
  make(preview,'p','Saving replaces the full venue library, including any removed rows. Existing proposals retain their saved amounts.','rbNote');
  const grid=div(preview,'rbGrid'),table=make(grid,'table'),head=make(make(table,'thead'),'tr');
  for(const label of ['Entry','Current','Proposed'])make(head,'th',label);
  const body=make(table,'tbody');
  data.forEach((rows,i)=>{
   for(let j=0;j<Math.max(rows.length,original[i].length);j++){
    const before=original[i][j],next=rows[j];
    if(before&&next&&before.every((v,k)=>String(v)===String(next[k])))continue;
    const tr=make(body,'tr');make(tr,'td',(i?'Item ':'Band ')+(j+1));make(tr,'td',before?describeRow(before):'New');make(tr,'td',next?describeRow(next):'Remove')
   }
  });
  if(!body.children.length){preview.remove();throw Error('No rate changes to save.')}
  const actions=div(preview,'rbFoot');button(actions,'Back to editing',()=>preview.close());
  button(actions,'Confirm & save rates',async()=>{
   busy=true;
   try{await api('savePriceBook',input);preview.close();modal.close();await after()}catch(e){preview.close();throw e}finally{busy=false}
  },'positive');
  preview.showModal()
 },'positive');
 render();modal.showModal()
}

export async function allVenues({api,after,zipStored,zipEntries,parse,all,textOf,relative,rowCells,headers,tableData,validate,check}){
 const template=()=>Uint8Array.from(atob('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'),c=>c.charCodeAt(0));
 const tabs=['Venues','Venue bands','Items'],keys=['Venue ID','Venue name'],columns=[[...keys,'Revision','Import','Profile code'],...headers.map(h=>[...keys,...h])];
 const fetchAll=async()=> (await api('allVenueRates',{})).venues;
 const col=n=>n>26?col(Math.floor((n-1)/26))+String.fromCharCode(65+(n-1)%26):String.fromCharCode(64+n);
 const asXML=doc=>new XMLSerializer().serializeToString(doc);
 const node=(doc,tag)=>doc.createElementNS(doc.documentElement.namespaceURI,'x:'+tag);
 function cellValue(c,value){
  const doc=c.ownerDocument;
  c.replaceChildren();c.removeAttribute('t');
  if(value==null||value==='')return;
  if(typeof value==='number'){
   check(Number.isFinite(value),'Check the stored price.');
   const v=node(doc,'v');v.textContent=String(value);c.append(v)
  }else{
   c.setAttribute('t','inlineStr');const inline=node(doc,'is'),t=node(doc,'t');t.textContent=String(value);inline.append(t);c.append(inline)
  }
 }
 function writeData(doc,first,lines,style){
  const body=all(doc,'sheetData')[0];
  for(const row of all(body,'row'))if(+row.getAttribute('r')>=first)row.remove();
  lines.forEach((line,j)=>{
   const row=node(doc,'row'),pos=first+j;
   row.setAttribute('r',pos);row.setAttribute('ht','14');row.setAttribute('customHeight','1');
   line.forEach((value,k)=>{
    const c=node(doc,'c');c.setAttribute('r',col(k+2)+pos);c.setAttribute('s',style(k,j));cellValue(c,value);row.append(c)
   });
   body.append(row)
  })
 }
 function setText(doc,ref,value){
  const c=all(doc,'c').find(c=>c.getAttribute('r')===ref);
  check(c,'Missing layout cell '+ref);cellValue(c,value)
 }
 function tableRange(entries,i,names,end){
  const path='xl/tables/table'+i+'.xml',doc=parse(entries[path]),ref='B7:'+col(names.length+1)+end;
  doc.documentElement.setAttribute('ref',ref);all(doc,'autoFilter')[0].setAttribute('ref',ref);
  const cols=all(doc,'tableColumns')[0];cols.replaceChildren();cols.setAttribute('count',names.length);
  names.forEach((name,k)=>{const n=node(doc,'tableColumn');n.setAttribute('id',k+1);n.setAttribute('name',name);cols.append(n)});
  entries[path]=asXML(doc)
 }
 async function exportAll(){
  const venues=await fetchAll(),read=zipEntries(template().buffer),entries={};
  check(venues.length&&venues.length<=9993,'Check the active venue count.');
  check(venues.every(v=>/^[A-Z]{4}$/.test(v.code))&&new Set(venues.map(v=>v.code)).size===venues.length,'Resolve missing or duplicate four-letter codes in Venue profiles first.');
  for(const file of ['[Content_Types].xml','_rels/.rels','xl/styles.xml','xl/theme/theme1.xml','xl/sharedStrings.xml','xl/workbook.xml','xl/_rels/workbook.xml.rels'])entries[file]=await read(file);
  const path=i=>'xl/worksheets/sheet'+i+'.xml';
  const docs=[null];
  for(let i=1;i<=5;i++){
   docs.push(parse(await read(path(i))));
   if(i<=4)for(const f of ['xl/tables/table'+i+'.xml','xl/worksheets/_rels/sheet'+i+'.xml.rels'])entries[f]=await read(f)
  }
  const [,bands,items,costs,settings,guide]=docs,end=7+venues.length;
  const category=['Packages','Meals','Rooms','Add-ons'],catalog=[],used=new Set(['venue id','venue name']),mixed=new Set();
  const data=venues.map(v=>{
   const [rates,lines]=tableData(v),mapping=new Map();
   rates.forEach((r,i)=>{if(r[4]!==rates[0][4]||r[5]!==rates[0][5])mixed.add(i)});
   for(const [group,name,unit,price,basis,tax,cost,info] of lines){
    const key=JSON.stringify([group,name,unit,basis,tax,info||'']);
    if(!catalog.some(x=>x.key===key))catalog.push({key,group,name,unit,basis,tax,info});
    mapping.set(key,[price,cost])
   }
   return {v,rates,mapping}
  });
  for(const row of rowCells(settings,[]).slice(7)){
   const [,group,name,unit,basis,tax,info]=row;
   if(name&&!catalog.some(c=>c.group===group&&c.name.toLowerCase()===name.toLowerCase()))catalog.push({group,name,unit,basis,tax:Number(tax),info})
  }
  catalog.sort((a,b)=>category.indexOf(a.group)-category.indexOf(b.group));
  for(const c of catalog){
   let label=c.name,n=1;
   while(used.has(label.toLowerCase()))label=c.name+' ['+(++n)+']';
   used.add(label.toLowerCase());c.label=label
  }
  check(catalog.length<=9993,'Too many distinct item settings to export.');
  const variant=catalog.some(c=>c.label!==c.name);
  const extras=[...mixed].sort((a,b)=>a-b);
  const bandHeaders=rowCells(bands,[])[6].slice(1,110);
  bandHeaders[108]='Record key';
  for(const k of extras)bandHeaders.push('VAT basis '+(k+1)*100,'VAT rate '+(k+1)*100);
  const bandRows=data.map(({v,rates})=>[v.code,v.venue,v.capacity,v.archived?'Archived':'Skip',rates[0]?.[2]||'Per guest',rates[0]?.[4]||'Inclusive',rates[0]?.[5]??0.2,...Array.from({length:100},(_,k)=>rates[k]?.[3]),v.rev,v.venueId,...extras.flatMap(k=>rates[k]&&(rates[k][4]!==rates[0][4]||rates[k][5]!==rates[0][5])?rates[k].slice(4,6):['',''])]);
  setText(bands,'B3',venues.length+' venues including '+venues.filter(v=>v.archived).length+' archived  /  GBP  /  '+new Date().toISOString().slice(0,10)+(extras.length?'  /  Different band VAT settings appear after Revision.':''));
  setText(bands,'B5','Enter capacity. For 250 guests, use 100, 200 and 300. Import ignores higher bands automatically.');
  setText(guide,'C8','For 250 guests, 300 covers 201–250. Import ignores higher bands automatically. Leave their prices in place.');
  setText(guide,'C7','Grey bands are ignored. Yellow needs a price. Green means a price is entered. Check red prices.');
  for(const rule of all(bands,'formula')){
   if(rule.textContent.startsWith('AND(I8<'))rule.textContent='AND($D8<>"",$D8>(COLUMN()-9)*100,'+rule.textContent.slice(4)
  }
  for(const rule of all(bands,'formula1')){
   if(rule.textContent.includes('COLUMN()'))rule.textContent='OR($D8="",$D8<=(COLUMN()-9)*100,'+rule.textContent+')'
  }
  const flags=all(bands,'dataValidation').find(n=>n.getAttribute('sqref').startsWith('E8:'));
  if(flags)all(flags,'formula1')[0].textContent='"Skip,Bands only,Items only,Update all,Archived"';
  writeData(bands,7,[bandHeaders,...bandRows],(k,j)=>!j?10:k===0?13:k===1?14:k===6||k>=110&&k%2===0?17:k>=7&&k<107?19:16);
  tableRange(entries,1,bandHeaders,end);
  function width(doc,from,to,w,hidden=false){
   const n=node(doc,'col');for(const [key,value] of Object.entries({min:from,max:to,width:w,customWidth:1,...hidden?{hidden:1}:{}}))n.setAttribute(key,value);
   all(doc,'cols')[0].append(n)
  }
  for(const c of all(bands,'col'))if(+c.getAttribute('max')>=110){
   if(+c.getAttribute('min')>=110)c.remove();else c.setAttribute('max',109)
  }
  width(bands,110,110,16,true);if(extras.length)width(bands,111,110+extras.length*2,23);
  for(const n of [...all(bands,'dataValidation'),...all(bands,'conditionalFormatting')])n.setAttribute('sqref',n.getAttribute('sqref').replace(/77$/,String(end)));
  const names=[...keys,...catalog.map(c=>c.label)],colors=[35,40,43,46];
  for(const [idx,doc] of [[2,items],[3,costs]]){
   setText(doc,'B3',idx===2?'Saved selling prices in GBP. A blank price omits that item when replacing the item list.':'Confidential unit costs excluding VAT. Use zero only for known zero costs.');
   all(doc,'cols')[0].replaceChildren();width(doc,1,1,2.83203125);width(doc,2,2,15);width(doc,3,3,46);
   const merges=all(doc,'mergeCells')[0];merges.replaceChildren();
   const headings=['',''],units=['Venue',idx===2?'Selling price basis':'Cost basis'];
   catalog.forEach((c,k)=>{
    width(doc,k+4,k+4,Math.min(60,Math.max(19,c.label.length+6)));
    const start=catalog[k-1]?.group!==c.group;
    headings.push(start?(c.group==='Meals'?'MEAL SESSIONS':c.group.toUpperCase()):'');
    units.push((c.unit==='fixed'?'Fixed':'Per '+c.unit)+(idx===2?(c.basis==='Inclusive'?' · incl.':' · excl.'):''));
    if(start){
     const last=catalog.findLastIndex(x=>x.group===c.group);
     if(last>k){const m=node(doc,'mergeCell');m.setAttribute('ref',col(k+4)+'5:'+col(last+4)+'5');merges.append(m)}
    }
   });
   merges.setAttribute('count',merges.children.length);
   const lines=data.map(({v,mapping})=>[v.code,v.venue,...catalog.map(c=>mapping.get(c.key)?.[idx-2])]);
   writeData(doc,5,[headings,units,names,...lines],(k,j)=>j===1?32:j<3?k<2?10:colors[category.indexOf(catalog[k-2].group)]:k<2?13:headings[k]?36:29);
   all(doc,'dataValidation')[0].setAttribute('sqref','D8:'+col(names.length+1)+end);
   tableRange(entries,idx,names,end)
  }
  const labels=['Category','Name','Unit','VAT basis','VAT rate','Inclusions',...variant?['Saved name']:[]];
  setText(settings,'B3','Check units, VAT and inclusions before importing. Unpriced items have example settings only.');
  if(variant){width(settings,8,8,36);setText(settings,'B5','Names with bracketed numbers distinguish different settings. Saved name is used when importing.')}
  writeData(settings,7,[labels,...catalog.map(c=>[c.group,c.label,c.unit,c.basis,c.tax,c.info,...variant?[c.label===c.name?'':c.name]:[]])],(k,j)=>!j?10:k===4?17:k<2?14:26);
  for(const n of all(settings,'dataValidation'))n.setAttribute('sqref',n.getAttribute('sqref').replace(/27$/,String(catalog.length+7)));
  tableRange(entries,4,labels,catalog.length+7);
  for(const [ref,value] of Object.entries({B3:'Director and General Manager  /  Private pricing export',C5:'Keep venue IDs and revisions unchanged. Archived rows are for reference only and cannot change prices.',B9:'4. Guest prices',C9:'Enter selling prices in pounds. Preserve any VAT exceptions after Revision unless the rate has changed.',C12:'Update all replaces bands and items. Check all prices before confirming. Skip leaves the venue untouched.',C16:'Check selling prices. Blank cells remove items when replacing a list. Zero is a price.',B20:'Before saving',C20:'Check the changes in the preview. Do not share internal costs with clients.'}))setText(guide,ref,value);
  for(let i=1;i<=5;i++)entries[path(i)]=asXML(docs[i]);
  const blob=zipStored(entries),a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download='Ragasaan-Venue-Pricing-Matrix.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 async function importAll(file){
  check(file.size<=36000000&&/\.xlsx$/i.test(file.name),'Choose an .xlsx workbook up to 36 MB.');
  const read=zipEntries(await file.arrayBuffer()),work=parse(await read('xl/workbook.xml')),rel=parse(await read('xl/_rels/workbook.xml.rels')),raw=await read('xl/sharedStrings.xml');
  const strings=raw?all(parse(raw),'si').map(s=>textOf(s,'t')):[];
  const refs=new Map(all(rel,'Relationship').filter(x=>x.getAttribute('TargetMode')!=='External').map(x=>[x.getAttribute('Id'),relative(x.getAttribute('Target'))]));
  const index=new Map((await fetchAll()).map(v=>[v.venueId,v])),records=new Map();
  const byCode=new Map([...index.values()].map(v=>[v.code,v]));
  let coded=false;
  const vatColumns=new Map();
  const wide=all(work,'sheet').some(x=>x.getAttribute('name')==='Guest bands');
  const fields=[...keys,'Capacity','Import','Method','VAT basis','VAT rate',...Array.from({length:100},(_,i)=>String((i+1)*100)),'Revision','Profile code'];
  const matrix=wide&&all(work,'sheet').some(x=>x.getAttribute('name')==='Item settings');
  const settings=new Map(),prices=new Map(),costs=new Map();
  const layouts=matrix?[[0,'Guest bands'],[3,'Item settings'],[4,'Items'],[5,'Item costs']]:wide?[[0,'Guest bands'],[2,'Items']]:tabs.entries();
  for(const [i,name] of layouts){
   const sheet=all(work,'sheet').find(x=>x.getAttribute('name')===name);
   check(sheet,'Missing worksheet '+name+'. Use Export all venues.');
   const path=refs.get([...sheet.attributes].find(x=>x.localName==='id')?.value);
   check(path,'Cannot read '+name);
   const rows=rowCells(parse(await read(path)),strings),cols=wide&&!i?fields:columns[i];
   if(!i&&matrix&&rows[6]?.[109]==='Record key'){
    coded=true;fields[108]='Record key';
    for(let z=110;z<rows[6].length&&rows[6][z];z+=2){
     const k=Number(rows[6][z].replace('VAT basis ',''))/100-1;
     check(Number.isInteger(k)&&k>=1&&k<100&&!vatColumns.has(k),'Check VAT exception columns.');
     vatColumns.set(k,z);fields.push('VAT basis '+(k+1)*100,'VAT rate '+(k+1)*100)
    }
   }
   if(i===3){
    const titles=['Category','Name','Unit','VAT basis','VAT rate','Inclusions'];
    check(titles.every((s,k)=>rows[6]?.[k+1]===s),'Restore the Item settings headers in row 7.');
    for(const row of rows.slice(7)){
     if(!row.some(Boolean))continue;
     const [,group,label,unit,basis,tax,info,savedName]=row;
     check(label&&label.trim()&&!settings.has(label)&&!row[0]&&!row.slice(rows[6][7]==='Saved name'?8:7).some(Boolean),'Check missing or duplicate item names in Item settings.');
     settings.set(label,{group,unit,basis,tax,info,savedName})
    }
    check(settings.size>0&&settings.size<=9993,'Check Item settings.');
    continue
   }
   if(i===4||i===5){
    const table=i===4?prices:costs,names=rows[6]?.slice(3,3+settings.size)||[];
    check(keys.every((s,k)=>rows[6]?.[k+1]===s)&&names.length===settings.size&&new Set(names).size===settings.size&&names.every(n=>settings.has(n))&&!rows[6].slice(3+names.length).some(Boolean),name+' headers must match Item settings exactly.');
    for(const [j,row] of rows.slice(7).entries()){
     if(!row.some(Boolean))continue;
     const [,ref,title]=row,id=coded?byCode.get(ref)?.venueId:ref;
     check(records.has(id)&&records.get(id).v.venue===title&&!table.has(id)&&!row[0]&&!row.slice(3+names.length).some(Boolean),name+' row '+(8+j)+' · Check venue ID, name, duplicate rows or unexpected prices.');
     table.set(id,new Map(names.map((n,k)=>[n,row[3+k]??''])))
    }
    continue
   }
   check(cols.every((s,k)=>rows[6]?.[k+1]===s),'Restore the original headers in row 7 on '+name);
   for(const [j,row] of rows.slice(7).entries()){
    if(!row.some(s=>s.trim()))continue;
    const [,ref,title,rev,flag]=row,v=(coded?byCode:index).get(ref),id=v?.venueId,where=name+' row '+(8+j)+' · ';
    check(!row[0]&&!row.slice(cols.length+1).some(Boolean),where+'unexpected column');
    check(v&&v.venue===title&&(!coded||row[109]===id),where+'check the venue ID and name against a fresh export.');
    if(!i){
     check(!records.has(id),where+'duplicate venue ID');
     if(v.archived||flag==='Archived'){
      check(flag==='Skip'||flag==='Archived',where+'archived venues cannot be updated.');
      records.set(id,{v,flag:'Skip',data:[[],[]]});continue
     }
     if(wide){
      check(['Skip','Bands only','Update all','Items only'].includes(flag),where+'check the import selection.');
      const bands=[];
      if(flag!=='Skip'){
       check(row[108]===String(v.rev),where+title+' has changed. Export again.');
       if(flag==='Items only'){
        check(v.rev&&v.bands?.length,where+'no saved bands. Enter capacity and rates, then choose Update all.');
        records.set(id,{v,flag,data:[tableData(v)[0],[]]});continue
       }
       const cap=Number(row[3]),count=Math.ceil(cap/100);
       check(Number.isInteger(cap)&&cap>0&&cap<=10000,where+'enter a capacity between 1 and 10,000.');
       // Read only bands that intersect this venue's capacity, including its partial final band.
       for(let k=0;k<count;k++){
        const price=row[8+k];
        check(Number(price)>0,where+'enter the price in column '+(k+1)*100+'.');
        const x=vatColumns.get(k),special=x&&(row[x]||row[x+1]);
        bands.push([100*k+1,Math.min(cap,100*(k+1)),row[5],price,special?row[x]:row[6],special?row[x+1]:row[7]])
       }
      }
      records.set(id,{v,flag,data:[bands,[]]});continue
     }
     check(['Skip','Update'].includes(flag),where+'select Update or Skip.');
     if(flag==='Update')check(rev===String(v.rev),where+title+' has changed. Export again.');
     records.set(id,{v,flag,data:[[],[]]})
    }else{
     check(records.has(id),where+'missing profile on Venues');
     records.get(id).data[i-1].push(row.slice(3))
    }
   }
  }
  const changes=[];
  for(const {v,flag,data} of records.values())if(flag!=='Skip'){
   if(flag==='Bands only')data[1]=tableData(v)[1];
   else if(matrix){
    const sell=prices.get(v.venueId),cost=costs.get(v.venueId);
    check(sell&&cost,v.venue+' needs a row in Items and Item costs.');
    for(const [name,{group,unit,basis,tax,info,savedName}] of settings){
     const amount=sell.get(name);
     if(amount==='')continue;
     check(cost.get(name)!=='',v.venue+' · Enter a cost for '+name+'.');
     data[1].push([group,savedName||name,unit,amount,basis,tax,cost.get(name),info])
    }
    check(data[1].length,v.venue+' has no item prices. Use Bands only to keep saved items.');
   }
   data[0].sort((a,b)=>Number(a[0])-Number(b[0]));
   try{changes.push([v,validate(data,v)])}catch(e){throw Error(v.venue+' · '+e.message)}
  }
  check(changes.length,wide?'Choose Bands only, Items only or Update all for at least one venue on Guest bands.':'Choose Update on the Venues tab for at least one venue.');
  preview(changes)
 }
 const modal=document.createElement('dialog');modal.className='rateBook';document.body.append(modal);modal.onclose=()=>modal.remove();
 const make=(parent,tag,label='',cls='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=label;parent.append(n);return n};
 const div=(p,c)=>make(p,'div','',c),head=div(modal,'rbHead'),tools=div(modal,'rbTools'),note=div(modal,'rbNote'),main=div(modal,'rbMain'),error=div(modal,'rbError'),foot=div(modal,'rbFoot');
 let busy=false;
 const run=async fn=>{
  if(busy)return;busy=true;error.textContent='';
  try{await fn()}catch(e){error.textContent=e.message;error.scrollIntoView({block:'center'})}finally{busy=false}
 };
 const button=(p,s,fn,cls)=>{const b=make(p,'button',s,cls);b.type='button';b.onclick=()=>run(fn);return b};
 make(head,'strong','Pricing Library  /  All venues');button(head,'Close',()=>modal.close());
 modal.oncancel=e=>{if(busy)e.preventDefault()};
 const file=make(tools,'input');file.type='file';file.accept='.xlsx';file.hidden=true;
 file.onchange=()=>{const f=file.files[0];file.value='';if(f)run(()=>importAll(f))};
 const summary=v=>v.rev||v.status?[v.capacity+' guests',v.mode==='fixed'?'Fixed':'Per guest',v.bands.length+' bands',(v.library||[]).length+' items'].join(' · '):'No prices';
 function preview(changes,source){
  tools.hidden=true;tools.style.display='none';main.replaceChildren();foot.replaceChildren();
  note.textContent=(source?'Copy from '+source.venue+' · '+(source.code||source.venueId)+'. The source stays unchanged. ':'')+'Confirming replaces pricing capacity, bands and items for the venues below. Missing items will be removed. Venue profiles stay unchanged.';
  make(main,'h3','Review changes');
  const grid=div(main,'rbGrid');
  for(const [v,next] of changes){
   const d=make(grid,'details');make(d,'summary',v.venue+' · '+(v.code||v.venueId)+'   |   '+summary(v)+' → '+summary(next));
   const table=make(d,'table'),row=(a,tag='td')=>{const tr=make(table,'tr');a.forEach(x=>make(tr,tag,x))};
   row(['Rate','Current','Proposed'],'th');
   const lines=x=>new Map(tableData(x).flatMap((rows,i)=>rows.map(t=>[i?t[0]+' · '+t[1]:t[0]+'–'+t[1]+' guests','£'+t[3].toFixed(2)+' / '+t[2]+' · '+t[4]+' '+Number((100*t[5]).toFixed(2))+'%'+(i?' · Cost £'+t[6].toFixed(2)+' · '+t[7]:'')])));
   const a=lines(v),b=lines(next);
   for(const key of new Set([...a.keys(),...b.keys()]))if(a.get(key)!==b.get(key))row([key,a.get(key)||'New',b.get(key)||'Remove']);
   if(table.rows.length===1)row(['No price changes','—','—']);
   d.open=changes.length===1||[...a.keys()].some(k=>!b.has(k))
  }
  button(foot,'Cancel',home);
  button(foot,'Confirm & save '+changes.length+(changes.length===1?' venue':' venues'),async()=>{
   await api('saveVenueRates',{changes:changes.map(pair=>pair[1]),source:source&&{venueId:source.venueId,venue:source.venue,rev:source.rev}});
   main.replaceChildren();foot.replaceChildren();note.textContent='Saved pricing for '+changes.length+(changes.length===1?' venue.':' venues.');
   button(foot,'Back to all venues',home);await after()
  },'positive')
 }
 async function home(){
  const venues=await fetchAll();main.replaceChildren();foot.replaceChildren();tools.hidden=false;tools.style.display='';
  note.textContent='Export all active profiles and private costs. Set Import on Guest bands for the venues to update. Leave the others on Skip. On Guest bands, choose Bands only to keep items or Items only to keep saved bands. Review all sample prices before importing.';
  make(main,'h3','Copy pricing');
  const controls=div(main,'rbTools');
  function select(label,list){
   const box=make(controls,'label',label);make(box,'br');const sel=make(box,'select');sel.style.maxWidth='min(320px,70vw)';
   for(const [id,title] of list)sel.add(new Option(title,id));return sel
  }
  const choices=vs=>[['','Choose a venue'],...vs.map(v=>[v.venueId,v.venue+' · '+(v.code||v.venueId)])];
  const from=select('From',choices(venues.filter(v=>!v.archived&&v.rev))),to=select('To',choices(venues.filter(v=>!v.archived))),scope=select('Include',[['all','Bands and items'],['bands','Bands only'],['items','Items only']]);
  button(controls,'Preview copy',()=>{
   const a=venues.find(v=>v.venueId===from.value),b=venues.find(v=>v.venueId===to.value);
   check(a&&b&&a!==b,'Choose two different venues.');
   check(scope.value!=='items'||b.rev,'Set destination bands first or copy bands and items.');
   preview([[b,validate([tableData(scope.value==='items'?b:a)[0],tableData(scope.value==='bands'?b:a)[1]],b)]],a)
  },'positive');
  make(main,'h3',venues.length+' venue profiles');
  const table=make(div(main,'rbGrid'),'table'),h=make(table,'tr');
  for(const s of ['Venue ID','Venue profile','Revision','Pricing'])make(h,'th',s);
  for(const v of venues){const tr=make(table,'tr');for(const s of [v.code||v.venueId,v.venue,v.rev,v.archived?'Archived · read only':summary(v)])make(tr,'td',s)}
 }
 button(tools,'Export all venues',exportAll,'positive');button(tools,'Import Excel',()=>file.click());
 modal.showModal();await run(home)
}
