import {mountEventSelector} from './event-search.mjs';
export function openLibrary(call,drinks=false,tab="media"){
 const api='/api/studio-library',read=op=>call(api+'?op='+op),post=data=>call(api,'POST',data);
 function add(p,t,s='',cl=''){const n=document.createElement(t);n.textContent=s;n.className=cl;p.append(n);return n}
 const d=add(document.body,'dialog','','luxMenu stLib'),head=add(d,'header'),note=add(d,'div','','stNotice'),page=add(d,'div','','stPage');
 d.onclose=()=>d.remove();note.setAttribute('role','status');
 function btn(p,s,f,cl=''){const n=add(p,'button',s,cl);n.type='button';n.onclick=async()=>{n.disabled=true;note.textContent='';try{await f()}catch(e){note.textContent=e.message}finally{n.disabled=false}};return n}
 function field(p,s,v='',type='text'){
  const l=add(p,'label',s),n=add(l,Array.isArray(type)?'select':type==='area'?'textarea':'input');
  if(Array.isArray(type))for(const x of type)n.add(new Option(x,x));
  else if(type==='area')n.rows=6;else n.type=type;
  n.value=v;return n
 }
 const box=p=>add(p,'div','','stBox'),grid=p=>add(p,'div','','stGrid');
 const start=title=>{page.replaceChildren();add(page,'h2',title);return add(page,'div')};
 add(head,'strong','R A G A S A A N');
 if(!drinks){btn(head,'CRM',crm);btn(head,'Email templates',mail);btn(head,'Promotions',marketing)}
 const initial=btn(head,drinks?'Drinks menu cards':'Image Library',drinks?cards:media);
 btn(head,'Close ×',()=>d.close());d.showModal();if(!drinks&&tab!=='media')head.querySelectorAll('button')[tab==='crm'?0:1].click();else initial.click();
 async function cards(){
  const p=start('Drinks menu cards'),[{events},{packages},{drinksCard}]=await Promise.all([call('/api/ops/events'),call('/api/drinks-packages'),import('./drinks-package-ui.mjs')]);
  const pick=field(p,'Event','',['']);for(const e of events)pick.add(new Option([e.no,e.date,e.venue,e.title].filter(Boolean).join(' · '),e.id));
  mountEventSelector(pick,events);
  const out=add(p,'div');
  pick.onchange=async()=>{out.replaceChildren();const id=pick.value;if(!id)return;
   try{const event=await call('/api/drinks-packages/event/'+encodeURIComponent(id));if(id!==pick.value)return;
    const s=event.approved?.selection||event.draft?.selection;
    for(const row of [s?.alcohol,...s?.soft||[]].filter(Boolean)){
     const pkg=packages.find(a=>a.id===row.packageId);if(pkg)out.append(drinksCard(document,pkg,row.selected||{},row.session,row.mixersRequired))
    }
    if(!out.children.length)add(out,'p','No matching package saved for this event.');
    else out.prepend(document.createTextNode(event.approved?.selection?'Approved':'Draft'))
   }catch(e){note.textContent=e.message}
  }
 }
 async function media(){
  const p=start('Image Library'),{seed,dishes,images}=await read('media'),g=grid(p),a=box(g),b=box(g);
  const category=field(a,'Collection','Dish',['Dish','Cuisine','Venue','Buffet','Ceremony','Table setup','Counters','Bar setup','Waiter service','Staff']);
  const search=field(a,'Find a recipe','','search'),pick=field(a,'Recipe','',[]),ref=field(a,'Venue, cuisine or staff reference'),title=field(a,'Photo name');
  const file=field(a,'Upload a photo','','file');file.accept='image/jpeg,image/png,image/webp';
  const canvas=add(a,'canvas');canvas.width=640;canvas.height=480;canvas.hidden=true;
  const sliders=['Zoom','Horizontal position','Vertical position'].map((x,i)=>{const n=field(a,x,'','range');n.min=i?0:100;n.max=i?100:300;n.value=i?50:100;n.oninput=paint;return n});
  let img,ai=false,stop=false;
  function paint(){
   if(!img)return;canvas.hidden=false;
   const scale=Math.max(640/img.width,480/img.height)*sliders[0].value/100,w=img.width*scale,h=img.height*scale;
   const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,640,480);ctx.drawImage(img,(640-w)*sliders[1].value/100,(480-h)*sliders[2].value/100,w,h)
  }
  function reset(){sliders.forEach((n,i)=>n.value=i?50:100);paint()}
  async function load(src,isAI){
   const n=new Image();n.src=src;await n.decode();img=n;ai=isAI;reset()
  }
  file.onchange=async()=>{if(!file.files.length)return;const f=file.files[0];img=null;canvas.hidden=true;
   try{if(!['image/jpeg','image/png','image/webp'].includes(f.type))throw Error();
    const reader=new FileReader(),src=await new Promise((resolve,reject)=>{reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(f)});
    if(file.files[0]===f)await load(src,false)
   }catch{note.textContent='Choose a valid JPEG, PNG or WebP photo.'}};
  btn(a,'Auto-fit',reset);
  const info=()=>({category:category.value,ref:category.value==='Dish'?pick.value:ref.value.trim(),name:category.value==='Dish'?pick.selectedOptions[0]?.text:title.value.trim()});
  async function generate(item){
   if(!item.ref)throw Error('Select a recipe first.');
   const s=seed[item.name.toLowerCase()]||(await post({...item,op:'generate'})).image;
   await load('data:image/jpeg;base64,'+s,true)
  }
  function save(item){
   if(!img)throw Error('Choose an image first.');
   let picture;for(const quality of [.85,.72,.55,.4]){picture=canvas.toDataURL('image/jpeg',quality).split(',')[1];if(picture.length<=170000)break}
   return post({...item,op:'upload',ai,picture})
  }
  const gen=btn(a,'Generate AI preview',()=>{if(confirm('Create a private preview? Generation may use paid Workers AI capacity.'))return generate(info())});
  btn(a,'Save to library',async()=>{await save(info());await media();note.textContent='Saved privately. Review dish photos before publication.'},'lmActive');
  const bulk=btn(a,'Generate missing dish photos',async()=>{
   const missing=dishes.filter(x=>!images.some(i=>i.category==='Dish'&&i.ref===String(x.id)));
   if(!missing.length||!confirm('Create '+missing.length+' private previews? This uses the Workers AI allowance and may incur charges. Keep this window open.'))return;
   stop=false;const controls=[...a.querySelectorAll('input,select,button'),...head.querySelectorAll('button')].filter(n=>n!==cancel&&n!==bulk);
   controls.forEach(n=>n.disabled=true);let i=0;
   try{for(const dish of missing){if(stop||!p.isConnected)break;
    const item={category:'Dish',ref:String(dish.id),name:dish.name};note.textContent=i+' / '+missing.length+' saved · '+dish.name;await generate(item);if(stop||!p.isConnected)break;await save(item);i++
   }note.textContent=i+' previews saved.'}finally{controls.forEach(n=>n.disabled=false);if(p.isConnected)await media()}
  });
  const cancel=btn(a,'Stop batch',()=>{stop=true});
  const filter=field(b,'Search library','','search'),list=add(b,'div','','stScroll');
  function render(){
   list.replaceChildren();
   const items=images.filter(i=>i.category===category.value&&(i.name+' '+i.ref).toLowerCase().includes(filter.value.toLowerCase()));
   add(list,'p',items.length+' images');
   for(const x of items){
    const card=box(list);add(card,'b',x.name);add(card,'p',x.ref+' · '+(x.ai?'Illustrative image':'Photo')+' · '+(x.published?'Published':'Private'));
    btn(card,'Review',async()=>{
     const {picture}=await read('picture&id='+encodeURIComponent(x.id));
     if(!picture)throw Error('Image unavailable');card.replaceChildren();add(card,'strong',x.name+(x.ai?' · Illustrative image':''));add(card,'img').src='data:image/jpeg;base64,'+picture;
     if(x.category==='Dish')btn(card,x.published?'Unpublish':'Approve & publish',async()=>{await post({op:'publish',id:x.id,publish:!x.published});await media()});
     if(!x.published)btn(card,'Remove',async()=>{if(confirm('Delete this private image?')){await post({op:'deleteImage',id:x.id});await media()}})
    })
   }
  }
  function choose(){pick.replaceChildren();for(const x of dishes)if(x.name.toLowerCase().includes(search.value.toLowerCase()))pick.add(new Option(x.name,x.id));img=null;canvas.hidden=true;file.value=''}
  category.onchange=()=>{const dish=category.value==='Dish';for(const n of [gen,bulk,cancel,search.parentNode,pick.parentNode])n.hidden=!dish;ref.parentNode.hidden=title.parentNode.hidden=dish;choose();render()};
  pick.onchange=()=>{img=null;canvas.hidden=true;file.value=''};filter.oninput=render;search.oninput=choose;category.onchange()
 }
 async function crm(){
  const p=start('Client profiles'),{rows}=await read('crm'),keys=['name','email','phone','status','evidence','notes'],statuses=['Unknown','Granted','Declined','Withdrawn'];
  const actions=add(p,'div'),g=grid(p),a=box(g),b=box(g),search=field(a,'Find a client','','search'),status=field(a,'GDPR · email marketing','All statuses',['All statuses',...statuses]),list=add(a,'div','','stScroll');
  status.setAttribute('aria-label','GDPR · email marketing');status.onchange=show;
  function show(){list.replaceChildren();for(const r of rows)if((status.value==='All statuses'||status.value===r.status)&&[r.name,r.email,r.phone].join(' ').toLowerCase().includes(search.value.toLowerCase()))btn(list,r.name+' · '+r.status+' — '+r.email,()=>edit(r))}
  function edit(r={}){
   b.replaceChildren();add(b,'h3',r.name||'New contact');
   const fields=keys.map((k,i)=>field(b,['Full name','Email','Phone','GDPR · email marketing consent','Evidence · date, source and wording','Notes'][i],r[k]||(k==='status'?'Unknown':''),k==='status'?statuses:k==='notes'?'area':'text'));
   fields[1].readOnly=!!r.rev||!!r.fromSales;if(r.fromSales)add(b,'p','Linked from Sales · confirm details before saving consent.');
   btn(b,'Save contact',async()=>{
    const row=Object.fromEntries(keys.map((k,i)=>[k,fields[i].value.trim()]));row.rev=r.rev;
    const {saved}=await post({op:'crm',rows:[row]});if(!saved)throw Error('Email already exists or record changed. Reopen the contact.');
    await crm();note.textContent='Contact saved.'
   },'lmActive')
  }
  search.oninput=show;show();edit();btn(actions,'New contact',()=>edit());
  const values=[keys,...rows.map(r=>keys.map(k=>r[k]||''))];
  function download(blob,ext){const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='Ragasaan-contacts.'+ext;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)}
  btn(actions,'Export CSV',()=>download(new Blob(['\uFEFF',values.map(row=>row.map(v=>'"'+(/^\s*[=@+\-]/.test(v)?"'":'')+v.replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv'}),'csv'));
  btn(actions,'Export Excel',()=>download(workbook(values),'xlsx'));
  const file=field(actions,'Import Excel or CSV · first sheet · '+keys.join(', '),'','file');file.accept='.csv,.xlsx';
  btn(actions,'Preview import',async()=>{
   if(!file.files.length)throw Error('Choose a file first.');
   await import('./planning-import.mjs');
   const [head,...data]=(await globalThis.WeeklyImport.load(file.files[0]))[0].rows;
   const cols=head.map(k=>String(k).trim().toLowerCase());
   if(!cols.includes('name')||!cols.includes('email'))throw Error('Include name and email column headings.');
   const seen=new Set(rows.map(x=>x.email.toLowerCase())),pending=[];
   for(const record of data){
    const r=Object.fromEntries(keys.map(k=>[k,String(record[cols.indexOf(k)]??'').trim()]));
    r.status=statuses.find(s=>s.toLowerCase()===r.status.toLowerCase())||'Unknown';
    const id=r.email.toLowerCase();
    if(!r.name||!/^\S+@\S+\.\S+$/.test(id)||seen.has(id)||r.status==='Granted'&&!r.evidence||keys.some((k,i)=>r[k].length>[150,254,50,12,500,2000][i]))continue;
    seen.add(id);pending.push(r)
   }
   b.replaceChildren();add(b,'p',pending.length+' new · '+(data.length-pending.length)+' skipped (duplicates, invalid rows or missing evidence). Existing records are unchanged.');
   if(!pending.length)return;
   btn(b,'Confirm import',async()=>{
    let n=0;
    for(let i=0;i<pending.length;i+=40){if(!p.isConnected)return;n+=(await post({op:'crm',rows:pending.slice(i,i+40)})).saved;note.textContent=n+' added'}
    await crm();note.textContent=n+' contacts imported.'
   },'lmActive');
   const preview=add(b,'div','','stScroll');for(const r of pending)add(preview,'p',[r.name,r.email,r.status,r.evidence].join(' · '))
  })
 }
 async function marketing(){
  const p=start('Promotional email'),[cfg,templates,crm]=await Promise.all([post({op:'promoStatus'}),read('templates'),read('crm')]);
  const g=grid(p),a=box(g),b=box(g);
  add(a,'h3','Dedicated sender · Resend');
  add(a,'p',cfg.ready?'Provider key configured. Verify your domain before enabling.':'Offline · verify a sending domain, then configure the MARKETING_RESEND_KEY Worker secret. Do not enter secrets here.');
  const sender=field(a,'Verified sender at ragasaan.com',cfg.sender,'email'),limit=field(a,'Daily maximum · 0 pauses sending',cfg.limit,'number');
  limit.min=0;limit.max=500;
  const mode=field(a,'Promotional sending',cfg.enabled?'Enabled':'Disabled',['Disabled','Enabled']);mode.disabled=!cfg.ready;
  add(a,'p',cfg.used+' of '+cfg.limit+' attempts today · resets at London midnight. One per contact per day.');
  add(a,'p','Verify SPF, DKIM and DMARC. Review bounces and complaints before each send.');
  btn(a,'Save sender settings',async()=>{await post({op:'promoConfig',sender:sender.value.trim(),limit:Number(limit.value),enabled:mode.value==='Enabled',rev:cfg.rev});await marketing();note.textContent='Settings saved. No email sent.'});
  add(b,'h3','Prepare a promotion');
  const eligible=crm.rows.filter(c=>c.status==='Granted'&&c.evidence?.trim()),promos=templates.rows.filter(t=>t.promotion);
  add(b,'p',eligible.length+' contacts with documented permission. Withdrawn, declined and unknown contacts are excluded.');
  btn(b,'Create or edit promotion',mail);
  const template=field(b,'Promotion','',['']),to=field(b,'Recipient','',['']),preview=add(b,'pre');
  for(const t of promos)template.add(new Option(t.name,t.id));
  for(const c of eligible)to.add(new Option(c.name+' · '+c.email,c.email));
  const send=btn(b,'Review and send to one recipient',async()=>{
   const c=eligible.find(v=>v.email===to.value),t=promos.find(v=>v.id===template.value);
   if(!c||!t||!confirm('Send this promotion from '+cfg.sender+' to '+c.email+' now?'))return;
   await post({op:'promoSend',email:c.email,template:t.id,contactRev:c.rev,templateRev:t.rev,configRev:cfg.rev,confirm:true});
   await marketing();note.textContent='Submitted to the email provider.'
  },'lmActive');
  function draw(){
   const c=eligible.find(v=>v.email===to.value),t=promos.find(v=>v.id===template.value);
   preview.textContent=t&&c?(t.subject+'\n\n'+t.body).replace(/{{(recipient|client)}}/g,()=>c.name)+'\n\nRagasaan Ltd · Promotional email\nUnsubscribe · individual link added automatically':'Choose a template and recipient to preview.';
   send.disabled=!(c&&t&&cfg.enabled&&cfg.ready&&cfg.limit>cfg.used&&sender.value===cfg.sender&&Number(limit.value)===cfg.limit&&mode.value==='Enabled')
  }
  to.onchange=template.onchange=sender.oninput=limit.oninput=mode.onchange=draw;draw()
 }
 async function mail(){
  const p=start('Email templates'),[{rows},contacts]=await Promise.all([read('templates'),read('crm')]),g=grid(p),a=box(g),b=box(g);
  const all='recipient client date venue coordinator email manager event details type reference',allowed={po:'type reference venue date recipient details',staffing:'recipient date details',welcome:'client coordinator email manager event date'};
  btn(a,'+ New template',()=>edit());btn(a,'+ New promotion',()=>edit({promotion:true}));for(const x of rows)btn(a,({po:'Purchase order',staffing:'Staffing plan',welcome:'Co-Ordinator introduction'})[x.id]||(x.promotion?'Promotion · ':'')+x.name,()=>edit(x));
  function edit(r={}){
   b.replaceChildren();const type=r.id,system=Object.hasOwn(allowed,type);
   const name=field(b,'Template name',r.name),subject=field(b,'Subject',r.subject),body=field(b,'Message',r.body,'area');
   name.readOnly=system;let active=body;for(const el of [subject,body])el.onfocus=()=>active=el;
   add(b,'p',system?(type==='welcome'?'Keep Co-Ordinator and manager in the message. Director approval and manual send still apply.':'Include details once in the message.'):r.promotion?'Marketing only · unsubscribe link included automatically.':'Custom template · merge and copy for manual use.');
   for(const key of (system?allowed[type]:r.promotion?'client recipient':all).split(' '))btn(b,key,()=>{active.setRangeText('{{'+key+'}}',active.selectionStart,active.selectionEnd,'end');active.focus();preview()});
   const client=field(b,'Preview with client','',['']);contacts.rows.forEach((x,i)=>client.add(new Option(x.name+' · '+x.email,i)));
   const out=add(b,'pre');
   function preview(){
    const contact=contacts.rows[client.value],values={client:contact?.name||'Sam',recipient:contact?.name||'Sam',coordinator:'Amal',manager:'Alex',email:'amal@example.com',venue:'Addington Palace',date:'20 June 2027',type:'Drinks',details:'Example order lines',reference:'PO-001',event:'Wedding reception'};
    out.textContent=(subject.value+'\n\n'+body.value).replace(/\{\{(\w+)\}\}/g,(s,k)=>Object.hasOwn(values,k)?values[k]:s)+(r.promotion?'\n\nRagasaan Ltd · Unsubscribe [individual link]':'')
   }
   client.onchange=body.oninput=subject.oninput=preview;preview();
   btn(b,'Save template',async()=>{
    const value={subject:subject.value,body:body.value};
    if(system){
     const welcome=type==='welcome',url=welcome?'/api/admin/email-config/welcome':'/api/po/email-templates',current=await call(url);
     const base=welcome?current.welcome:current.templates,s=welcome?'subject':type+'Subject',m=welcome?'body':type+'Body';
     if(base[s]!==r.subject||base[m]!==r.body)throw Error('Template changed. Reload before editing.');
     await call(url,'POST',{...base,[s]:value.subject,[m]:value.body})
    }else await post({op:'templates',id:type,promotion:!!r.promotion,rev:r.rev,name:name.value,...value});
    await mail();note.textContent='Template saved. No email sent.'
   },'lmActive');
   btn(b,'Duplicate',()=>edit({promotion:!!r.promotion,name:name.value+' copy',subject:subject.value,body:body.value}));
   if(!r.promotion)btn(b,'Copy preview',()=>navigator.clipboard.writeText(out.textContent))
  }
  edit(rows[0])
 }
}
export function workbook(rows){
 const ns='http://schemas.openxmlformats.org/',rel=ns+'officeDocument/2006/relationships',sheet=ns+'spreadsheetml/2006/main',mime='application/vnd.openxmlformats-officedocument.spreadsheetml.';
 const links=(t,v)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+t+'" Target="'+v+'"/></Relationships>';
 const escape=v=>v.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const files={'[Content_Types].xml':'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="'+mime+'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="'+mime+'worksheet+xml"/></Types>',
 '_rels/.rels':links('officeDocument','xl/workbook.xml'),'xl/_rels/workbook.xml.rels':links('worksheet','worksheets/sheet1.xml'),
 'xl/workbook.xml':'<workbook xmlns="'+sheet+'" xmlns:r="'+rel+'"><sheets><sheet name="Contacts" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+sheet+'"><sheetData>'+rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>'<c r="'+String.fromCharCode(65+j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+escape(v)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData></worksheet>'};
 const enc=new TextEncoder(),parts=[],dir=[],u=n=>[n&255,n>>>8&255],w=n=>[...u(n),...u(n>>>16)];let offset=0;
 for(const [name,source] of Object.entries(files)){
  const body=enc.encode(source),file=enc.encode(name);let crc=-1;
  for(const v of body){crc^=v;for(let i=0;i<8;i++)crc=crc>>>1^((crc&1)?0xedb88320:0)}
  const meta=[...u(20),...u(0),...u(0),...u(0),...u(33),...w(~crc),...w(body.length),...w(body.length),...u(file.length),...u(0)];
  const h=new Uint8Array([80,75,3,4,...meta,...file]);parts.push(h,body);
  dir.push(new Uint8Array([80,75,1,2,...u(20),...meta,...u(0),...u(0),...u(0),...w(0),...w(offset),...file]));offset+=h.length+body.length
 }
 return new Blob([...parts,...dir,new Uint8Array([80,75,5,6,...w(0),...u(dir.length),...u(dir.length),...w(dir.reduce((n,x)=>n+x.length,0)),...w(offset),...u(0)])],{type:mime+'sheet'})
}
