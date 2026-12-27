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
 function validate(data){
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
  return {venue:r.venue,status:'Ready',venueId:String(venueId),rev:r.rev,mode:mode===methods[0]?'guest':'fixed',capacity,bandInputs,bands:bandInputs.map(a=>a.inc?a.price:a.price+Math.round(a.price*a.tax/10000)),library}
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
