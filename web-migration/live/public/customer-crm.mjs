// Shared customer list for the Sales workspace.
export function mountCustomerCRM(host,request,{back=()=>{},openBooking=()=>{}}={}){
 const doc=host.ownerDocument,el=(tag,t,cls)=>{const n=doc.createElement(tag);if(t!=null)n.textContent=t;if(cls)n.className=cls;return n};
 const button=(t,f)=>{const b=el('button',t);b.type='button';b.onclick=f;return b};
 const root=el('section',null,'customer-crm');host.replaceChildren(root);
 const head=el('header'),title=el('div');title.append(el('small','CUSTOMERS'),el('h1','Customer directory'));head.append(title,button('Back to enquiries',back));
 const status=el('p');status.setAttribute('role','status');
 const body=el('div',null,'crm-body'),side=el('aside'),content=el('section');body.append(side,content);root.append(head,status,body);
 const money=n=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n/100);
 const date=s=>s?new Date(s.slice(0,10)+'T12:00:00Z').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}):'—';
 const search=el('input');search.type='search';search.placeholder='Search name, contact, email or phone';search.setAttribute('aria-label','Search customers');
 const select=(label,values)=>{const n=el('select');n.setAttribute('aria-label',label);for(const v of values){const o=el('option',v);o.value=v;n.append(o)}return n};
 const type=select('Customer type',['All','Business','Private','Internal','Unclassified']),consent=select('Marketing consent',['Any consent','Unknown','Granted','Declined','Withdrawn']);
 const group=select('Customer group',['All groups']),toolbar=el('div',null,'crm-tools');
 toolbar.append(search,type,consent,group,button('+ New customer',()=>edit()));
 const summary=el('p'),tableWrap=el('div',null,'crm-table-wrap'),table=el('table'),foot=el('div',null,'crm-tools');
 tableWrap.append(table);content.append(toolbar,summary,el('small','Spend shows recorded payments. Balance shows confirmed charges less recorded payments. Dates and consent may be unknown for older records.'),tableWrap,foot);
 let rows=[],segment='All customers',page=0,sort='Customer',asc=true,selected=new Set(),loading=false;
 const today=()=>new Date().toISOString().slice(0,10),days=s=>s?(Date.parse(today())-Date.parse(s.slice(0,10)))/86400000:Infinity;
 const segments=['All customers','New (30 days)','Balance due','Ordered in 12 months','Lapsed (12+ months)','Never ordered'];
 function inSegment(r,s){switch(s){case 'New (30 days)':return days(r.created)<=30;case 'Balance due':return r.balance>0;case 'Ordered in 12 months':return r.orders>0&&days(r.lastOrder)<365;case 'Lapsed (12+ months)':return r.orders>0&&days(r.lastOrder)>=365&&!!r.lastOrder;case 'Never ordered':return !r.orders;default:return s==='All customers'||r.group===s}}
 function drawSide(){
  side.replaceChildren(el('small','CUSTOMERS'));
  for(const s of segments){const b=button(s+' · '+rows.filter(r=>inSegment(r,s)).length,()=>{segment=s;page=0;selected.clear();draw()});b.setAttribute('aria-pressed',String(segment===s));side.append(b)}
  side.append(el('small','GROUPS'));
  for(const s of [...new Set(rows.map(r=>r.group).filter(Boolean))].sort()){const b=button(s,()=>{segment=s;page=0;selected.clear();draw()});b.setAttribute('aria-pressed',String(segment===s));side.append(b)}
 }
 function draw(){
  drawSide();let list=rows.filter(r=>inSegment(r,segment)&&(type.value==='All'||r.type===type.value)&&(consent.value==='Any consent'||r.status===consent.value)&&(group.value==='All groups'||r.group===group.value)&&[r.name,r.company,r.email,r.phone].join(' ').toLowerCase().includes(search.value.trim().toLowerCase()));
  const key=({'Customer':'name','Orders':'orders','Total spend':'spend','Average':'avg','Balance':'balance','Last order':'lastOrder','Created':'created'})[sort];
  const val=r=>key==='avg'?(r.orders?r.spend/r.orders:0):r[key]??'';
  list.sort((a,b)=>{const x=val(a),y=val(b);return (typeof x==='number'?x-y:String(x).localeCompare(String(y),'en-GB'))*(asc?1:-1)});
  const pages=Math.max(1,Math.ceil(list.length/50));page=Math.min(page,pages-1);
  summary.textContent=list.length+' customers · '+selected.size+' selected';
  table.replaceChildren();const tr=el('tr'),thead=el('thead'),tbody=el('tbody');thead.append(tr);table.append(thead,tbody);
  const selectAll=el('input');selectAll.type='checkbox';selectAll.setAttribute('aria-label','Select visible customers');const cell=el('th');cell.append(selectAll);tr.append(cell);
  const visible=list.slice(page*50,page*50+50);selectAll.checked=!!visible.length&&visible.every(r=>selected.has(r.email));
  selectAll.onchange=()=>{for(const r of visible)selectAll.checked?selected.add(r.email):selected.delete(r.email);draw()};
  for(const h of ['Customer','Contact','Orders','Total spend','Average','Balance','Last order','Created']){const th=el('th');if(h==='Contact')th.textContent=h;else th.append(button(h+(sort===h?(asc?' ↑':' ↓'):''),()=>{asc=sort===h?!asc:true;sort=h;draw()}));tr.append(th)}
  for(const r of visible){
   const row=el('tr'),check=el('input');check.type='checkbox';check.checked=selected.has(r.email);check.setAttribute('aria-label','Select '+r.name);check.onchange=()=>{check.checked?selected.add(r.email):selected.delete(r.email);draw()};
   const c=el('td');c.append(check);row.append(c);
   const name=el('td'),open=button(r.name||r.email,()=>details(r));name.append(open,el('small',r.type+(r.company?' · '+r.company:'')));row.append(name);
   const contact=el('td');contact.append(el('span',r.email),el('small',r.phone||''));row.append(contact);
   for(const v of [r.orders,r.orders?money(r.spend):'—',r.orders?money(r.spend/r.orders):'—',r.orders?money(r.balance):'—',date(r.lastOrder),date(r.created)])row.append(el('td',v));
   tbody.append(row);
  }
  foot.replaceChildren();const prev=button('Previous',()=>{page--;draw()}),next=button('Next',()=>{page++;draw()});prev.disabled=page===0;next.disabled=page>=pages-1;foot.append(prev,el('span',(page+1)+' / '+pages),next);
  if(selected.size)foot.append(button('Assign group',async()=>{const g=prompt('Group name for selected customers');if(!g?.trim())return;
   try{for(const r of rows.filter(x=>selected.has(x.email))){await request('crm-save',{...r,group:g.trim()})}selected.clear();await load()}catch(e){status.textContent=e.message+' Refresh to review changes.';}}));
 }
 async function load(){
  if(loading)return;loading=true;status.textContent='Loading customers…';
  try{const result=await request('crm-list');rows=result.rows||[];const old=group.value;group.replaceChildren();
   for(const g of ['All groups',...new Set(rows.map(r=>r.group).filter(Boolean))].sort((a,b)=>a==='All groups'?-1:b==='All groups'?1:a.localeCompare(b))){const o=el('option',g);o.value=g;group.append(o)}if([...group.options].some(o=>o.value===old))group.value=old;
   status.textContent=result.truncated?'Showing a limited set of recent bookings and customer records.':'';draw();
  }catch(e){status.textContent=e.message||'Could not load customers.'}finally{loading=false}
 }
 function details(r){
  const dialog=el('dialog',null,'crm-dialog'),panel=el('div');dialog.append(panel);root.append(dialog);
  const close=()=>{dialog.close();dialog.remove()};dialog.onclose=()=>dialog.remove();
  panel.append(el('h2',r.name),el('p',[r.type,r.company,r.email,r.phone].filter(Boolean).join(' · ')),
   el('p','Confirmed bookings · '+r.orders+' | Payments · '+money(r.spend)+' | Balance · '+money(r.balance)),
   el('p','Marketing consent · '+r.status));
  const actions=el('div',null,'crm-tools');actions.append(button('Edit customer',()=>{close();edit(r)}),button('Close',close));panel.append(actions,el('h3','Recent enquiries and bookings'));
  if(!r.bookings?.length)panel.append(el('p','No linked bookings.'));
  for(const b of r.bookings||[]){const line=el('p');line.append(button((b.title||'Booking')+' · '+date(b.date)+' · '+b.stage,()=>{close();openBooking(b.id)}));panel.append(line)}
  dialog.showModal();
 }
 function edit(r={}){
  const dialog=el('dialog',null,'crm-dialog'),form=el('form');dialog.append(form);root.append(dialog);
  form.append(el('h2',r.email?'Customer details':'New customer'));
  const fields={};
  const input=(k,label,kind='text',opts=[])=>{const w=el('label',label),n=kind==='select'?select(label,opts):el(kind==='textarea'?'textarea':'input');if(kind!=='select'&&kind!=='textarea')n.type=kind;n.value=r[k]??(opts[0]||'');w.append(n);form.append(w);fields[k]=n;return n};
  input('name','Customer name').required=true;input('email','Email','email').required=true;if(r.email)fields.email.readOnly=true;
  input('type','Customer type','select',['Business','Private','Internal','Unclassified']);input('company','Company');input('phone','Phone','tel');input('group','Group');
  input('status','Marketing consent','select',['Unknown','Granted','Declined','Withdrawn']);input('evidence','Consent evidence (source and date)','textarea');input('notes','Notes','textarea');
  const label=el('label'),re=el('input');re.type='checkbox';label.append(re,doc.createTextNode(' Fresh consent obtained after an earlier opt-out'));form.append(label);
  const msg=el('p');msg.setAttribute('role','status');const actions=el('div',null,'crm-tools'),save=el('button','Save customer');save.type='submit';
  const close=()=>{dialog.close();dialog.remove()};actions.append(save,button('Cancel',close));form.append(msg,actions);dialog.onclose=()=>dialog.remove();
  form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{const data=Object.fromEntries(Object.entries(fields).map(([k,n])=>[k,n.value]));await request('crm-save',{...data,rev:r.rev,reconsent:re.checked});close();await load()}catch(err){msg.textContent=err.message}finally{save.disabled=false}};
  dialog.showModal();
 }
 for(const n of [search,type,consent,group])n.addEventListener(n===search?'input':'change',()=>{page=0;selected.clear();draw()});
 void load();return ()=>root.remove();
}
export const customerCRMStyle=`
.customer-crm{color:#183c34;background:#faf9f5;padding:12px;border-radius:10px}.customer-crm header,.crm-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.customer-crm header{justify-content:space-between}.customer-crm h1{margin:3px 0 12px}.customer-crm small{display:block;color:#52655d;font-size:12px}.crm-body{display:grid;grid-template-columns:190px minmax(0,1fr);gap:14px}.crm-body aside{display:flex;flex-direction:column;gap:4px}.crm-body aside small{margin:12px 4px 3px}.customer-crm button,.customer-crm input,.customer-crm select,.customer-crm textarea{font:inherit;color:#173e34;background:#fff;border:1px solid #b8c6bd;border-radius:6px;padding:6px 9px;min-width:0}.customer-crm button{cursor:pointer}.customer-crm button[aria-pressed=true],.customer-crm button[type=submit]{background:#075344;color:white}.crm-tools input[type=search]{flex:1;min-width:150px}.crm-table-wrap{overflow:auto;border:1px solid #ced8d1;border-radius:8px}.customer-crm table{border-collapse:collapse;width:100%;font-size:13px;white-space:nowrap}.customer-crm th,.customer-crm td{padding:7px;text-align:left;border-bottom:1px solid #dbe2dc}.customer-crm th{background:#e6eee9}.customer-crm td button,.customer-crm th button{border:0;background:transparent;padding:0;text-align:left}.customer-crm td button{text-decoration:underline}.crm-dialog{color:#183c34;background:#faf9f5;border:1px solid #b8c6bd;border-radius:10px;max-width:min(95vw,500px);width:100%;max-height:90dvh;overflow:auto}.crm-dialog form,.crm-dialog label{display:grid;gap:5px}.crm-dialog form{gap:9px}.crm-dialog input[type=checkbox]{justify-self:start}@media(max-width:760px){.crm-body{grid-template-columns:1fr}.crm-body aside{flex-direction:row;flex-wrap:wrap}.crm-body aside small{width:100%}}
`;
