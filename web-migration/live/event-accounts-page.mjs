import {installTableLayouts} from "./public/table-layouts.mjs";
import {installViewDensity} from "./public/view-density.mjs";
import {compactFields} from "./compact-fields.mjs";
export function accountPage(){
 const nonce=crypto.randomUUID();
 return new Response(`<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Event Accounts · Ragasaan</title><style nonce="${nonce}">
 *{box-sizing:border-box}body{margin:0;color:#212e30;background:#f7f6f1;font:14px/1.5 system-ui;font-variant-numeric:tabular-nums}
 header{background:#143e43;color:#fff;padding:12px 4vw;display:flex;align-items:center;justify-content:space-between}header b{font:26px Georgia;color:#f5dca4}header a{color:white}
 main,#alert{margin:auto;width:min(1180px,94%)}main{padding:20px 0 60px}h1{font:clamp(24px,4vw,36px) Georgia;color:#113e42;margin:0 0 6px;overflow-wrap:anywhere}h2{font-size:17px;margin:15px 0 7px}
 small,summary{color:#705522}summary{cursor:pointer;font-weight:600}p{margin:5px 0 12px}
 .bar,form,nav{display:flex;flex-wrap:wrap;align-items:end;gap:8px;margin:12px 0}
 a{color:#164e50}input,select,button,.link{padding:8px 11px;border:1px solid #c1a45e;border-radius:6px;font:inherit;max-width:100%;color:#153d40;background:white}
 button,.link{cursor:pointer;text-decoration:none}button:hover,.link:hover{background:#fff2ca}.active,button.primary{background:#164b4e;color:white;border-color:#164b4e}
 button:disabled{opacity:.7;cursor:default}label{min-width:0;flex:1 1 134px;font-size:12px}input,select{display:block;width:100%;font-size:14px;margin-top:3px}form{background:white;padding:14px;border-radius:8px}
 .metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,164px),1fr));gap:9px;margin:16px 0}
 .card,details,.scroll{border:1px solid #dfce9e;background:white;border-radius:9px;padding:13px;min-width:0}
 .card strong{display:block;font:600 clamp(18px,2vw,24px) system-ui;overflow-wrap:anywhere}.card small{font-size:13px}.ok{color:#116445}.warn,#alert{color:#983b17}
 details{margin:9px 0}.scroll{overflow:auto;padding:0}table{width:100%;border-collapse:collapse;text-align:left}td,th{padding:9px 12px;border-bottom:1px solid #ebe6da;vertical-align:middle;max-width:320px;overflow-wrap:anywhere}th{white-space:nowrap;background:#faf4e3;color:#6d5320;font-size:12px}td.num{text-align:right;white-space:nowrap}tr:last-child td{border:0}td button{padding:4px 9px}
 #alert:not(:empty){background:#fff1cf;padding:11px;position:sticky;top:0;z-index:2}nav{border-bottom:1px solid #c7a95d;padding-bottom:10px}
 @media(max-width:600px){.metrics{grid-template-columns:1fr 1fr}nav{gap:5px}button,.link{padding:8px}td{min-width:90px}td:first-child{min-width:130px}input,select{font-size:16px}}
 @media print{body{background:white}header,button,.link,form,nav,#alert,.bar{display:none}main{width:100%;padding:0}.scroll{overflow:visible}table{font-size:10px}td,th{padding:4px;white-space:normal!important}tr{break-inside:avoid}@page{size:A4 landscape;margin:10mm}}
 ${compactFields}</style><header><b>ragasaan</b><a href="/">Dashboard</a></header><div id="alert" role="status"></div><main>Loading event accounts…</main><script nonce="${nonce}">function __name(fn){return fn};(${installViewDensity.toString()})(document.querySelector('header'));(${installTableLayouts.toString()})();${code}</script></html>`,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store, private','Content-Security-Policy':"default-src 'none'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; style-src 'nonce-"+nonce+"'; script-src 'nonce-"+nonce+"'"}})
}
const code=String.raw`
const main=document.querySelector('main'),alertBox=document.querySelector('#alert'),url=location.pathname;
const requestedSection=new URLSearchParams(location.search).get('section');
let csrf,role,readOnly=false,a,rows,tab=requestedSection==='payments'?'Payments':requestedSection==='invoices'?'Documents':'Overview',busy=false;
const el=(root,tag,value,cls)=>{const e=document.createElement(tag);if(value!=null)e.textContent=value;if(cls)e.className=cls;root.append(e);return e};
const money=n=>n==null?'—':(n/100).toLocaleString('en-GB',{style:'currency',currency:'GBP'});
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London'}).format(new Date());
const sum=(arr,key)=>arr.reduce((n,x)=>n+(x[key]||0),0);
const info=(s,c)=>el(main,'p',s,c),head=s=>el(main,'h2',s),bar=()=>el(main,'div',null,'bar');
const fail=e=>alertBox.textContent=e.message;
function button(root,label,fn,cls=''){
 const b=el(root,'button',label,cls);b.type='button';b.onclick=async()=>{if(busy)return;b.disabled=true;alertBox.textContent='';try{await fn()}catch(e){fail(e)}finally{b.disabled=false}};return b
}
function link(root,label,href){const l=el(root,'a',label,'link');l.href=href;return l}
function cards(root,items){
 const row=el(root,'div',null,'metrics');
 for(const [k,v,c] of items){const box=el(row,'div',null,'card');el(box,'small',k);el(box,'strong',v,c)}
}
function table(root,headers,values){
 if(!values.length){el(root,'p','No entries yet.');return}
 const t=el(el(root,'div',null,'scroll'),'table'),h=el(el(t,'thead'),'tr');
 for(const k of headers)el(h,'th',k);
 const body=el(t,'tbody');
 for(const r of values){const tr=el(body,'tr');for(const x of r){
 const td=el(tr,'td');if(typeof x==='function')x(td);else{td.textContent=x??'—';if(String(x).includes('£'))td.className='num'}
 }}
}
function control(root,title,kind='text',value=''){
 const l=el(root,'label',title),select=Array.isArray(kind),n=el(l,select?'select':'input');
 if(select)for(const v of kind)n.add(Array.isArray(v)?new Option(v[1],v[0]):new Option(v,v));
 else{n.type=kind==='money'?'number':kind;if(kind==='money'||kind==='number'){n.min=kind==='money'?'.01':'1';n.step=kind==='money'?'.01':'1'}}
 if(value!==''||!select)n.value=value;return n
}
function fold(title){const box=el(main,'details');el(box,'summary',title);if(title==='Add payment'&&requestedSection==='payments'||title==='Add invoice'&&requestedSection==='invoices')box.open=true;return box}
async function api(action,v={}){
 const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify({action,...v})});
 const d=await r.json();if(!r.ok)throw Error(d.error||'Request failed');return d
}
async function load(key){
 busy=true;try{
 const r=await api(key?'open':'list',key?{key}:{});role=r.role;readOnly=r.readOnly===true;a=r.account;rows=r.rows;
 history.replaceState(null,'',url+(a?'?key='+encodeURIComponent(a.key):''));draw()
 }finally{busy=false}
}
async function save(action,data){
 if(busy)return;
 if(!confirm(action+' · '+a.title+'? This will be recorded in account history.'))return;
 busy=true;try{
 await api(action,{key:a.key,rev:a.rev,caseRev:a.caseRev,planRev:a.planRev,...data});
 await load(a.key);alertBox.textContent=action+' saved.'
 }finally{busy=false}
}
const vat=['0','5','20'],mode=['Inclusive','Exclusive'];
function form(root,action,fields,extra={},caption=action){
 const f=el(root,'form'),items=[];
 for(const [k,title,kind='text',value=''] of fields){
  const n=control(f,title,kind,value);n.required=!['link','supplier'].includes(k);
  if(kind==='file')n.accept='.jpg,.jpeg,.png,.pdf';items.push([k,kind,n])
 }
 const submit=el(f,'button',caption,'primary');submit.type='submit';
 f.onsubmit=async e=>{
 e.preventDefault();if(busy)return;submit.disabled=true;alertBox.textContent='';
 try{
 const data={...extra};
 for(const [k,kind,n] of items){
  if(kind==='file'){const file=n.files[0];if(!file||file.size>=2999900)throw Error('Choose a file below 3 MB');data[k]=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=reject;r.readAsDataURL(file)})}
  else data[k]=kind==='money'?Math.round(Number(n.value)*100):kind==='number'||k==='vat'||action==='VAT'&&k==='rate'?Number(n.value):k==='supplier'?n.value==='Yes':n.value.trim()
 }
 await save(action,data)
 }catch(err){fail(err)}finally{submit.disabled=false}
 }
 return f
}
function download(headers,data){
 const cell=x=>'"'+String(x??'').replace(/^[\s]*[=+@-]/,s=>"'"+s).replaceAll('"','""')+'"';
 const blob=new Blob(['\ufeff'+[headers,...data].map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Event-accounts.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
const internal=()=>['OPM','Finance','GM'].includes(role);
const finance=()=>!readOnly&&['OPM','Finance'].includes(role);
const showDate=v=>v?new Date(v+'T12:00Z').toLocaleDateString('en-GB',{dateStyle:'medium'}):'Date TBC';
function dashboard(){
 el(main,'h1','Event Accounts');
 const nav=bar();if(finance())link(nav,'Finance tools','/?workspace=finance');if(internal())link(nav,'Proposals','/api/sales');if(internal()&&!readOnly)link(nav,'Takeaway orders','/?workspace=takeaway');
 button(nav,'Refresh',()=>load());button(nav,'Print / PDF',()=>print());
 const filters=bar(),q=control(filters,'Ref, venue, date, bride, groom, client, planner or sales','search'),
 years=[...new Set(rows.map(r=>r.date.slice(0,4)).filter(Boolean))].sort(),
 year=control(filters,'Year',[['','All years'],...years]),month=control(filters,'Month',[['','All months'],...Array.from({length:12},(_,i)=>[String(i+1).padStart(2,'0'),new Date(2026,i,1).toLocaleString('en-GB',{month:'short'})])]),
 state=control(filters,'Status',['Active','All','Drafts','Overdue','Deposit due','Outstanding','Paid','Low margin','Cancelled','Closed','Test records']);
 const result=el(main,'div');
 const test=r=>/^QA TEST\b/i.test(r.title),draft=r=>r.caseId&&!r.signed;
 function render(){
  result.replaceChildren();
  const list=rows.filter(r=>{
   if(year.value&&!r.date.startsWith(year.value)||month.value&&r.date.slice(5,7)!==month.value)return false;
   if(![r.bookingCode,r.date,r.date.split("-").reverse().join("/"),r.brideName,r.groomName,...(r.functions||[]).flatMap(f=>[f.name,f.code,f.venue]),r.title,r.client,r.no,r.venue,r.planner,r.sales].join(' ').toLowerCase().includes(q.value.toLowerCase()))return false;
   if(state.value==='All')return true;
   if(state.value==='Test records')return test(r);
   if(test(r))return false;
   if(state.value==='Cancelled')return r.stage==='Cancelled';
   if(r.stage==='Cancelled')return false;
   const t=r.totals;
   return {'Active':r.status!=='Closed','Closed':r.status==='Closed','Drafts':draft(r),'Overdue':t.overdue>0,'Deposit due':r.depositDue>0,'Outstanding':t.balance>0,'Paid':t.balance===0&&t.gross>0,'Low margin':t.margin!=null&&t.margin<20}[state.value]
  }).sort((a,b)=>a.date.localeCompare(b.date));
  const live=list.filter(r=>!draft(r)&&!test(r)&&r.stage!=='Cancelled').map(r=>r.totals);
  if(internal()){
   const final=live.filter(v=>v.profit!=null);
   cards(result,[['Revenue incl. VAT',money(sum(live,'gross'))],['Received',money(sum(live,'paid')),'ok'],['To collect',money(live.reduce((s,t)=>s+Math.max(0,t.balance),0))],['Overdue',money(sum(live,'overdue')),'warn'],['Actual costs',money(sum(live,'actual'))],['Profit · '+final.length+' costed',final.length?money(sum(final,'profit')):'—']]);
   el(result,'p','Totals exclude drafts, cancellations and QA tests. Profit uses net revenue and completed costs. Select Test records to find QA events.');
   const summary=el(result,'details');el(summary,'summary','Cash flow & supplier balances');
   cards(summary,[['Supplier balance',money(sum(live,'supplierDue'))],['Deposits outstanding',money(sum(list.filter(r=>r.signed&&!test(r)&&r.stage!=='Cancelled'),'depositDue'))],['Next 30 days',money(sum(live,'next30'))],['Draft pipeline',money(sum(list.filter(r=>draft(r)&&!test(r)&&r.stage!=='Cancelled').map(r=>r.totals),'gross'))]]);
  }
  const headers=['Event','Date','Venue','Status','Revenue','Received','Balance',...(internal()?['Actual cost','Profit','Margin']:[])];
  const data=list.map(r=>{const t=r.totals;return [[(r.bookingCode||r.no)&&'Event ref '+(r.bookingCode||r.no),r.title].filter(Boolean).join(' · '),showDate(r.date),r.venue,r.status==='Open'?r.stage:r.status,money(t.gross),money(t.paid),money(t.balance),...(internal()?[money(t.actual),money(t.profit),t.margin==null?'—':t.margin.toFixed(1)+'%']:[])]});
  const tools=el(result,'div',null,'bar');el(tools,'strong',list.length+' accounts');button(tools,'Excel CSV',()=>download(headers,data));
  table(result,headers,data.map((r,i)=>[td=>button(td,r[0],()=>{tab='Overview';return load(list[i].key)}),...r.slice(1)]))
 }
 filters.oninput=render;render()
}
function draw(){
 main.replaceChildren();alertBox.textContent='';window.scrollTo(0,0);
 if(!a){dashboard();return}
 const t=a.totals,open=a.status==='Open',edit=open&&finance(),nav=bar();
 if(readOnly)el(nav,'strong','View only');button(nav,'← Accounts',()=>load());button(nav,'Refresh',()=>load(a.key));button(nav,'Print / PDF',()=>print());
 if(a.caseId&&!a.limited&&(role!=='GM'||a.stage==='Signed'))link(nav,'Proposal','/api/sales?case='+encodeURIComponent(a.caseId));
 if(a.eventId&&finance())link(nav,'Finance tools','/?workspace=finance&planningEvent='+encodeURIComponent(a.eventId));
 el(main,'small',[(a.bookingCode||a.no)&&'Event ref '+(a.bookingCode||a.no),a.bookingCode&&a.no&&'No. '+a.no,a.stage,a.status,showDate(a.date)].filter(Boolean).join('   /   '));
 el(main,'h1',a.title);info([a.client,a.venue,a.planner&&'Planner · '+a.planner,a.sales&&'Sales · '+a.sales].filter(Boolean).join('   ·   '));
 for(const f of a.functions||[])info([f.code,f.name,showDate(f.date),f.venue,money(f.price),internal()?'Actual costs '+money(f.actual):''].filter(Boolean).join(' · '));
 if(a.bookingCode)document.title=a.bookingCode+' · Event Accounts';
 if(!a.limited)cards(main,[['Revenue incl. VAT',money(t.gross)],['Received',money(t.paid),'ok'],[t.balance<0?'Credit':'Balance',money(Math.abs(t.balance)),t.overdue?'warn':''],...(internal()?[['Actual costs',money(t.actual)],['Profit',money(t.profit)],['Margin',t.margin==null?'—':t.margin.toFixed(1)+'%']]:[])]);
 else info(t.paidInFull?'No balance due':'Payment outstanding');
 const tabs=el(main,'nav');
 const names=['Overview','Extras',...(!a.limited?['Payments']:[]),...(internal()?['Costs','Suppliers','Documents','History']:[])];
 if(!names.includes(tab))tab='Overview';
 names.forEach(k=>button(tabs,k+(k==='Extras'&&a.pending.length?' · '+a.pending.length:''),()=>{tab=k;draw()},tab===k?'active':''));
 if(tab==='Overview'){
  if(internal()){
   if(t.profit==null)info('Profit pending · '+[t.unknown?'confirm VAT':'',!t.complete?'check cost coverage':'',...a.issues].filter(Boolean).join(' · '),'warn');
   cards(main,[['Net sales',money(t.net)],['VAT',money(t.tax)],['Projected costs',money(t.projected)],['Forecast profit',money(t.forecast)],['Revenue / guest',t.guests?money(t.gross/t.guests):'—'],['Cost / guest',t.guests?money(t.actual/t.guests):'—']]);
   if(t.margin!=null&&t.margin<20)info('Margin below 20%','warn')
  }
  head('Contract & adjustments');
  table(main,a.limited?['Description']:['Description','Net','VAT','Gross'],a.lines.map(x=>a.limited?[x.label]:[x.label,money(x.vat==null?null:x.net),x.vat==null?'Review':money(x.tax),money(x.gross)]));
  if(edit&&!a.caseId)form(fold(a.bookingCode?'Correct booking surname':'Create Event ID'),'Identity',[['surname','Booking client last name']],{},'Save Event ID');
  if(edit&&a.canContract)form(fold('Edit contract'),'Contract',[['ref','Contract reference'],['amount','Amount £','money'],['vat','VAT %',vat],['mode','VAT basis',mode],['due','Due','date']]);
  if(edit&&a.lines.some(l=>l.key))form(fold('Set VAT on existing items · gross unchanged'),'VAT',[['item','Item',a.lines.filter(l=>l.key).map(l=>[l.key,l.label])],['rate','VAT %',vat]],{},'Set VAT');
  if(internal()&&!readOnly){
   const actions=fold('Reconciliation & closure');
   if(edit)form(actions,'Reconcile',[['reason','Finance reconciliation notes']],{},'Submit for Director approval');
   if(role==='GM'&&a.status==='Reconciled')form(actions,'Close',[['reason','Approval reason']],{},'Approve closure');
   if(!readOnly&&!open&&['OPM','GM'].includes(role))form(actions,'Reopen',[['reason','Reason to reopen']]);
   if(edit)form(actions,a.accountCancelled?'Restore':'Cancel',[['reason','Account status reason']],{},a.accountCancelled?'Restore account':'Cancel account only')
  }
 }
 if(tab==='Payments'){
  head('Payment schedule');table(main,['Instalment','Due','Amount'],a.schedule.map(x=>[x.name,showDate(x.due),money(x.amount)]));
  if(internal()){
   head('Receipts & refunds');
   table(main,['Date','Method','Reference','Amount'],a.payments.map(x=>[x.date,x.method,x.ref,money(x.amount)]));
   if(t.overdue)info('Overdue · '+money(t.overdue),'warn');
   if(edit&&a.signed&&(a.lastRelease||a.lines.some(l=>l.operational)||a.payments.some(p=>p.operational))){
    const box=fold('Review operations for the client portal');
    el(box,'p','This publishes the accepted operational descriptions and amounts, plus payment dates and totals, to the signed proposal only. Review descriptions first. References, costs and notes remain private.');
    table(box,['Charge','Amount'],a.lines.filter(l=>l.operational).map(l=>[l.gross<0?'Operational credit':l.label,money(l.gross)]));
    table(box,['Payment date','Amount'],a.payments.filter(p=>p.operational).map(p=>[p.date,money(p.amount)]));
    if(a.lastRelease)el(box,'small','Last release · '+showDate(a.lastRelease));
    form(box,'Release',[['reason','Review note']],{},'Publish reviewed totals')
   }
   if(edit){
    const f=[['date','Date','date',today()],['ref','Reference'],['amount','Amount £','money']];
    const method=['method','Method',['Bank transfer','Cash','Card recorded offline','Other']];
    form(fold('Add payment'),'Payment',[...f,method],{},'Record verified payment');
    form(fold('Record a refund'),'Refund',[...f,method,['reason','Reason']]);
    for(const k of ['Credit','Discount'])form(fold(k),k,[...f,['label','Description'],['vat','VAT %',vat]]);
   }
  }
 }
 if(tab==='Extras'){
  if(!readOnly&&open&&a.canRaise){
   const create=(root,s={})=>form(root,'Extra',[['label','Description','text',s.label||''],['kind','Treatment',['Chargeable','Included','Complimentary',...(internal()?['Internal cost only']:[])]],['qty','Quantity','number',s.qty||1],['rate','Unit £','money',s.rate?s.rate/100:''],['vat','VAT %',vat],['mode','Basis',mode],['due','Due','date',today()]],{},'Raise extra');
   for(const s of a.suggestions)create(fold('Suggested · '+s.label+' × '+s.qty),s);
   const f=create(main);const [kind]=f.querySelectorAll('select'),rate=f.querySelectorAll('input')[2];kind.onchange=()=>{rate.disabled=kind.value!=='Chargeable';rate.required=!rate.disabled};
  }
  table(main,['Extra','Treatment','Status','Amount'],a.extras.map(x=>[x.label,x.kind,x.status,money(x.gross)]));
  for(const v of a.pending.filter(x=>!x.id))info(v.label+' · '+v.status+' · '+money(v.gross)+' · Review in the source quote or Finance tools.');
  if(open)for(const x of a.extras){
   const options=finance()&&x.status==='Proposed'?[(x.kind==='Chargeable'?'Offered':'Accepted'),'Exception','Rejected']:role==='GM'&&x.status==='Exception'?['Accepted','Rejected']:[];
   if(!options.length)continue;
   head(x.label);form(main,'Decision',[['status','Decision',options],['reason','Review notes']],{id:x.id},'Save review')
  }
  info('Offered extras await approval in the private proposal. Exceptions require Director review. Internal costs are entered under Costs.')
 }
 if(tab==='Costs'){
  cards(main,[['Estimated',money(t.estimated)],['Committed',money(t.committed)],['Actual',money(t.actual)],['Projected',money(t.projected)]]);
  info('Projected costs use the latest stage of each item. Link actuals to existing estimates or orders to avoid counting both. Enter amounts net of recoverable VAT.');
  table(main,['Cost','Reference','Estimated','Committed','Actual'],a.costs.map(x=>[x.label+(x.incomplete?' · check pricing':''),x.ref,money(x.estimated),money(x.committed),money(x.actual)]));
  const recipes=a.costs.filter(c=>c.item&&c.actual==null);
  if(edit&&recipes.length)form(main,'Recipe rate',[['item','Kitchen recipe',recipes.map(c=>[c.item,c.label])],['amount','Net rate per unit £','money']],{},'Apply recipe rate');
  if(edit)form(main,'Cost',[...(a.functions?[['functionCode','Function',[['','Shared'],...a.functions.map(f=>[f.code,f.name+' · '+showDate(f.date)])]]]:[]),['link','Match existing cost',[['','New item'],...a.costs.filter(x=>x.source&&x.actual==null).map(x=>[x.source,x.label+' '+(x.ref||'')])]],['label','Cost / supplier'],['phase','Stage',['estimated','committed','actual']],['amount','Net £','money'],['ref','Invoice or source'],['supplier','Unpaid supplier bill?',['No','Yes']],['date','Date','date',today()]],{},'Record cost');
  info('Kitchen quantities use the event’s recipe rates. Add unlinked food, transport, décor and venue hire as separate items.')
 }
 if(tab==='Suppliers'){
  head('Supplier balance · '+money(t.supplierDue));
  table(main,['Bill','Reference','Date','Amount'],a.bills.map(x=>[x.label,x.ref,x.date,money(x.amount)]));
  table(main,['Payment','Bill','Date','Paid'],a.supplierPaid.map(x=>[x.ref,x.bill,x.date,money(x.amount)]));
  if(edit&&t.supplierDue>0)form(main,'Supplier payment',[['bill','Bill reference',a.bills.map(v=>v.ref)],['amount','Paid £','money'],['ref','Payment reference'],['date','Date','date',today()]],{},'Record payment')
 }
 if(tab==='Documents'){
  head('Invoices');table(main,['Reference','Date','Amount'],a.invoices.map(x=>[x.ref,x.date,money(x.gross)]));
  if(edit)form(fold('Add invoice'),'Invoice',[['ref','Invoice reference'],['date','Date','date',today()]],{},'Record invoice summary');
  head('Private attachments');for(const file of a.files)link(bar(),file.label,url+'?'+new URLSearchParams({file:file.object,key:a.key}));
  if(edit)form(main,'Document',[['label','Proof / document title'],['data','PDF, PNG or JPG under 3 MB','file']],{},'Attach privately');
  info('Attachments stay internal. Clients can print invoices and receipts from My Account.')
 }
 if(tab==='History')table(main,['Revision','Date · UK','Action','Actor','Notes'],a.history.slice().reverse().map(x=>[x.id,new Date(x.at).toLocaleString('en-GB',{timeZone:'Europe/London'}),x.action,x.actor,x.reason]))
}
async function start(){const me=await (await fetch('/api/auth/me')).json();csrf=me.csrf;await load(new URLSearchParams(location.search).get('key'))}
start().catch(fail)
`;
