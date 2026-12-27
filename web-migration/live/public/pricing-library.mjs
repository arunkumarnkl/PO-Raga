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
      if(n<0||n>=250)throw Error("Too many columns");if(all(c,"f").length||c.getAttribute("t")==="e")throw Error("Use values only. Check cell "+c.getAttribute("r"));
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
 async function exportAll(){
  const venues=await fetchAll(),read=zipEntries(template().buffer),entries={};
  const tables=[venues.map(v=>[v.venueId,v.venue,v.rev,'Skip',v.code]),[],[]];
  for(const v of venues)tableData(v).forEach((rows,i)=>rows.forEach(row=>tables[i+1].push([v.venueId,v.venue,...row])));
  for(const name of ['[Content_Types].xml','_rels/.rels','xl/styles.xml','xl/theme/theme1.xml','xl/sharedStrings.xml','xl/workbook.xml','xl/_rels/workbook.xml.rels','xl/worksheets/sheet4.xml'])entries[name]=await read(name);
  for(const [i,rows] of tables.entries()){
   check(rows.length<=9993,'Workbook exceeds 9,993 rows on '+tabs[i]);
   const path='xl/worksheets/sheet'+(i+1)+'.xml',doc=parse(await read(path)),body=all(doc,'sheetData')[0],patterns=all(body,'row').filter(row=>Number(row.getAttribute('r'))>=8);
   patterns.forEach(n=>n.remove());
   for(let j=0;j<Math.min(9993,rows.length+8);j++){
    const row=patterns[j%2].cloneNode(true);
    row.setAttribute('r',j+8);
    for(const c of all(row,'c')){
     const col=c.getAttribute('r')[0],val=rows[j]?.[col.charCodeAt(0)-66];
     c.setAttribute('r',col+(j+8));c.removeAttribute('t');c.replaceChildren();
     if(val==null||val==='')continue;
     const el=t=>doc.createElementNS(c.namespaceURI,'x:'+t);
     if(typeof val==='number'){const n=el('v');n.textContent=val;c.append(n)}
     else{c.setAttribute('t','inlineStr');const a=el('is'),t=el('t');t.textContent=val;a.append(t);c.append(a)}
    }
    body.append(row)
   }
   for(const n of all(doc,'dataValidation'))n.setAttribute('sqref',n.getAttribute('sqref').replace(/\d+$/,'10000'));
   const filter=doc.createElementNS(body.namespaceURI,'x:autoFilter');
   filter.setAttribute('ref','B7:'+String.fromCharCode(65+columns[i].length)+Math.max(8,rows.length+7));body.after(filter);
   entries[path]=new XMLSerializer().serializeToString(doc)
  }
  const blob=zipStored(entries),a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download='Ragasaan-All-Venues.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 async function importAll(file){
  check(file.size<=36000000&&/\.xlsx$/i.test(file.name),'Choose an .xlsx workbook up to 36 MB.');
  const read=zipEntries(await file.arrayBuffer()),work=parse(await read('xl/workbook.xml')),rel=parse(await read('xl/_rels/workbook.xml.rels')),raw=await read('xl/sharedStrings.xml');
  const strings=raw?all(parse(raw),'si').map(s=>textOf(s,'t')):[];
  const refs=new Map(all(rel,'Relationship').filter(x=>x.getAttribute('TargetMode')!=='External').map(x=>[x.getAttribute('Id'),relative(x.getAttribute('Target'))]));
  const index=new Map((await fetchAll()).map(v=>[v.venueId,v])),records=new Map();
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
   if(i===3){
    const titles=['Category','Name','Unit','VAT basis','VAT rate','Inclusions'];
    check(titles.every((s,k)=>rows[6]?.[k+1]===s),'Restore the Item settings headers in row 7.');
    for(const row of rows.slice(7)){
     if(!row.some(Boolean))continue;
     const [,group,label,unit,basis,tax,info]=row;
     check(label&&label.trim()&&!settings.has(label)&&!row[0]&&!row.slice(7).some(Boolean),'Check missing or duplicate item names in Item settings.');
     settings.set(label,{group,unit,basis,tax,info})
    }
    check(settings.size>0&&settings.size<=80,'Use 1 to 80 items in Item settings.');
    continue
   }
   if(i===4||i===5){
    const table=i===4?prices:costs,names=rows[6]?.slice(3,3+settings.size)||[];
    check(keys.every((s,k)=>rows[6]?.[k+1]===s)&&names.length===settings.size&&new Set(names).size===settings.size&&names.every(n=>settings.has(n))&&!rows[6].slice(3+names.length).some(Boolean),name+' headers must match Item settings exactly.');
    for(const [j,row] of rows.slice(7).entries()){
     if(!row.some(Boolean))continue;
     const [,id,title]=row;
     check(records.has(id)&&records.get(id).v.venue===title&&!table.has(id)&&!row[0]&&!row.slice(3+names.length).some(Boolean),name+' row '+(8+j)+' · Check venue ID, name, duplicate rows or unexpected prices.');
     table.set(id,new Map(names.map((n,k)=>[n,row[3+k]??''])))
    }
    continue
   }
   check(cols.every((s,k)=>rows[6]?.[k+1]===s),'Restore the original headers in row 7 on '+name);
   for(const [j,row] of rows.slice(7).entries()){
    if(!row.some(s=>s.trim()))continue;
    const [,id,title,rev,flag]=row,v=index.get(id),where=name+' row '+(8+j)+' · ';
    check(!row[0]&&!row.slice(cols.length+1).some(Boolean),where+'unexpected column');
    check(v&&v.venue===title,where+'check the venue ID and name against a fresh export.');
    if(!i){
     check(!records.has(id),where+'duplicate venue ID');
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
       check(!row.slice(8+count,108).some(Boolean),where+'clear prices above capacity.');
       for(let k=0;k<count;k++){
        const price=row[8+k];
        check(Number(price)>0,where+'enter the price in column '+(k+1)*100+'.');
        bands.push([100*k+1,Math.min(cap,100*(k+1)),row[5],price,row[6],row[7]])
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
    for(const [name,{group,unit,basis,tax,info}] of settings){
     const amount=sell.get(name);
     if(amount==='')continue;
     check(cost.get(name)!=='',v.venue+' · Enter a cost for '+name+'.');
     data[1].push([group,name,unit,amount,basis,tax,cost.get(name),info])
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
  note.textContent=(source?'Copy from '+source.venue+' · '+source.venueId+'. The source stays unchanged. ':'')+'Confirming replaces pricing capacity, bands and items for the venues below. Missing items will be removed. Venue profiles stay unchanged.';
  make(main,'h3','Review changes');
  const grid=div(main,'rbGrid');
  for(const [v,next] of changes){
   const d=make(grid,'details');make(d,'summary',v.venue+' · '+v.venueId+'   |   '+summary(v)+' → '+summary(next));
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
  note.textContent='Export all active profiles and private costs. Set Import to Update on the Venues tab for each venue to replace. Leave the others on Skip. On Guest bands, choose Bands only to keep items or Items only to keep saved bands. Review all sample prices before importing.';
  make(main,'h3','Copy pricing');
  const controls=div(main,'rbTools');
  function select(label,list){
   const box=make(controls,'label',label);make(box,'br');const sel=make(box,'select');sel.style.maxWidth='min(320px,70vw)';
   for(const [id,title] of list)sel.add(new Option(title,id));return sel
  }
  const choices=vs=>[['','Choose a venue'],...vs.map(v=>[v.venueId,v.venue+' · '+v.venueId])];
  const from=select('From',choices(venues.filter(v=>v.rev))),to=select('To',choices(venues)),scope=select('Include',[['all','Bands and items'],['bands','Bands only'],['items','Items only']]);
  button(controls,'Preview copy',()=>{
   const a=venues.find(v=>v.venueId===from.value),b=venues.find(v=>v.venueId===to.value);
   check(a&&b&&a!==b,'Choose two different venues.');
   check(scope.value!=='items'||b.rev,'Set destination bands first or copy bands and items.');
   preview([[b,validate([tableData(scope.value==='items'?b:a)[0],tableData(scope.value==='bands'?b:a)[1]],b)]],a)
  },'positive');
  make(main,'h3',venues.length+' venue profiles');
  const table=make(div(main,'rbGrid'),'table'),h=make(table,'tr');
  for(const s of ['Venue ID','Venue profile','Code','Revision','Pricing'])make(h,'th',s);
  for(const v of venues){const tr=make(table,'tr');for(const s of [v.venueId,v.venue,v.code,v.rev,summary(v)])make(tr,'td',s)}
 }
 button(tools,'Export all venues',exportAll,'positive');button(tools,'Import Excel',()=>file.click());
 modal.showModal();await run(home)
}
