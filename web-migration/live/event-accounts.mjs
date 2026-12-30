import {eventCode,proposalCode} from './event-identity.mjs';
import {journal,append,decide,calculate,requireEntry as check,sum,vatLine} from './account-book.mjs';
import {groupedFinanceOrders} from './finance-operational.mjs';
import {financeLabourView} from './review22-finance-labour.mjs';
import {projectExtraDemand} from './finance-extra-operational.mjs';
import {loadLookupMasters} from './po-api.mjs';
import {sha256Hex} from './auth.mjs';
import {localDay} from './sales-studio.mjs';
import {accountPage} from './event-accounts-page.mjs';
const day=()=>localDay(new Date());
const asText=(v,n=180)=>{check(typeof v==='string'&&v.trim()&&v.length<=n,'Enter a value (up to '+n+' characters)');return v.trim()};
const amount=v=>{check(Number.isSafeInteger(v)&&v>0&&v<=1e9,'Enter a positive amount');return v};
const date=v=>{check(/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().startsWith(v),'Check date');return v};
const response=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store, private'}});
const json=v=>JSON.parse(v||'{}');
const by=(rows,k='event_id')=>{const m=new Map();for(const r of rows){if(!m.has(r[k]))m.set(r[k],[]);m.get(r[k]).push(r)}return id=>m.get(id)||[]};
const read=(db,sql,...args)=>db.prepare(sql).bind(...args).all().then(r=>r.results);
const moneyModes=['Bank transfer','Cash','Card recorded offline','Other'];
export async function accounts(db,session,role,selected='',sales=false,summaryOnly=false){
 const finance=['OPM','Finance'].includes(role),director=role==='GM',internal=finance||director;
 const planner=role==='Planner';
 check(internal||sales||planner,'No account access',403);
 const [planning,masters]=await Promise.all([db.prepare('SELECT payload,revision FROM weekly_planning_state WHERE singleton=1').first(),loadLookupMasters(db)]);
 const plan=json(planning?.payload),events=plan.events||[],indexed=new Map(events.map(e=>[e.id,e]));
 const allowed=e=>!!(planner&&e?.plannerId&&e.plannerId===session.planner_contact_id);
 const links=await read(db,"SELECT id,event_id,owner,stage,rev,json_extract(data,'$.planningIds') children FROM sales_cases WHERE stage<>'Deleted'");
 // Leave historical entries untouched. Suppress archived bookings only from the active list.
 const removed=new Set((await read(db,"SELECT DISTINCT a.event_id FROM ops_operations_audit a WHERE a.record_type='event-removal' AND a.action='archived' AND json_extract(a.payload,'$.scope')='event' AND NOT EXISTS(SELECT 1 FROM ops_operations_audit r WHERE r.record_type=a.record_type AND r.record_id=a.record_id AND r.action='restored')")).map(x=>x.event_id));
 for(const c of links){
  const all=c.children?JSON.parse(c.children):[c.event_id].filter(Boolean);
  c.ids=selected?all:all.filter(id=>!removed.has(id));
  c.hidden=all.length>0&&!c.ids.length;
 }
 const linked=new Set(links.flatMap(r=>r.ids));
 const sources=[...links.filter(c=>!c.hidden).map(c=>({key:'s:'+c.id,c,e:indexed.get(c.event_id)})),...events.filter(e=>!linked.has(e.id)).map(e=>({key:'e:'+e.id,e}))];
 const visible=sources.filter(({key,c,e})=>(!selected||selected===key||e&&selected==='e:'+e.id||c?.ids.some(i=>selected==='e:'+i))&&(internal||allowed(e)||c?.ids.some(i=>allowed(indexed.get(i)))||sales&&c?.owner===session.id));
 if(selected)check(visible.length===1,'Account unavailable',404);
 if(!visible.length)return [];
 const ids=JSON.stringify(visible.flatMap(v=>v.c?.ids||[v.e.id])),keys=JSON.stringify(visible.map(v=>v.key));
 const cases=JSON.stringify(visible.map(v=>v.c?.id).filter(Boolean));
 const where=' WHERE event_id IN (SELECT value FROM json_each(?))';
 const query=(s)=>read(db,s+where,ids).then(r=>by(r));
 const [data,entries,receipts,ledger,extras,contracts,refunds,mixerRefunds]=await Promise.all([
 read(db,'SELECT id,data FROM sales_cases WHERE id IN (SELECT value FROM json_each(?))',cases).then(r=>by(r,'id')),
 read(db,'SELECT * FROM event_account_entries WHERE account IN (SELECT value FROM json_each(?)) ORDER BY revision',keys).then(r=>by(r,'account')),
 read(db,'SELECT * FROM sales_receipts WHERE case_id IN (SELECT value FROM json_each(?))',cases).then(r=>by(r,'case_id')),
 query('SELECT * FROM ops_finance_ledger'),query('SELECT * FROM ops_finance_extras'),query('SELECT * FROM ops_finance_contracts'),
 ...['ops_drinks_payment_refund','ops_mixer_refund'].map(t=>query('SELECT l.event_id,r.entry_date,r.reference,r.amount_pence FROM '+t+' r JOIN ops_finance_ledger l ON l.id=r.ledger_id'))]);
 const empty=()=>[];
 let orders=empty,cash=empty,labour=empty,kitchen=empty,food=empty;
 if(internal&&!summaryOnly&&ids!=='[]'){
  const [raw,quotes,offers,refs,books,attendance,chefs,recipes]=await Promise.all([
   read(db,"SELECT l.event_id,p.id,p.po_number,p.revision,p.snapshot_json FROM weekly_planning_po_links l JOIN po_orders p ON p.id=l.order_id WHERE p.status NOT IN ('Deleted','Archived','Cancelled') AND l.event_id IN (SELECT value FROM json_each(?))",ids),
   read(db,'SELECT q.event_id,q.basis,q.payload FROM r22_cclg_cost_quotes q WHERE q.revision=(SELECT MAX(x.revision) FROM r22_cclg_cost_quotes x WHERE x.event_id=q.event_id) AND q.event_id IN (SELECT value FROM json_each(?))',ids),
   read(db,'SELECT supplier_id,offer_id,revision,snapshot FROM r22_supplier_offer_history'),query('SELECT * FROM ops_finance_po_references'),
   query('SELECT event_id,payload FROM ops_finance_event_cashbooks'),query('SELECT event_id,status,payload FROM r22_finance_labour'),
   query("SELECT event_id,status,payload,revision FROM (SELECT * FROM r22_staffing_plans WHERE department='kitchen')"),
   query("SELECT event_id,item_id,name,unit,quantity FROM (SELECT q.event_id,q.item_id,i.item_name name,i.unit,sum(q.quantity) quantity FROM ops_kitchen_session_qty q JOIN ops_kitchen_items i ON i.item_id=q.item_id WHERE q.quantity>0 AND i.zone='GREEN' GROUP BY q.event_id,q.item_id)")]);
  const current=[];
  for(const q of quotes){const e=indexed.get(q.event_id);if(e&&q.basis===await sha256Hex(JSON.stringify([e.id,e.date,e.cclg||null])))current.push({eventId:e.id,...json(q.payload)})}
  orders=by(groupedFinanceOrders({events:JSON.parse(ids).map(i=>indexed.get(i)).filter(Boolean),quotes:current,offerHistory:offers.map(x=>({...x,snapshot:json(x.snapshot)})),drinks:raw.map(p=>({id:p.id,eventId:p.event_id,revision:p.revision,reference:p.po_number,order:json(p.snapshot_json).order||[]}))}).map(p=>({...p,invoice:refs(p.eventId).find(x=>x.report_key===p.key)?.invoice_reference})),'eventId');
  cash=books;labour=attendance;kitchen=chefs;food=recipes;
 }
 const person=id=>masters.contacts.find(x=>String(x.id)===String(id))?.name||'';
 return visible.map(({key,c,e})=>{
  const id=e?.id,d=json(data(c?.id)[0]?.data),b=journal(entries(key)),members=c?.ids||[id],legacy=members.flatMap(contracts)[0],ops=members.flatMap(ledger),ex=members.flatMap(extras);
  const functions=d.functions?.length?[{name:d.firstFunction,date:d.date,venue:d.venue,price:sum(d.lines.filter(l=>!l.extra).map(l=>({value:l.price*l.qty})),'value')},...d.functions].map((f,i)=>({code:proposalCode(d)+'-'+String(i+1).padStart(2,'0'),name:f.name,price:f.price,date:f.date,venue:f.venue,eventId:members[i]})):[];
  const lines=[],issues=[],costs=[],payments=[],pending=[],schedule=[...(d.schedule||[])];
  const line=(key,label,gross)=>lines.push({...vatLine(label,gross,b.rates[key]??null),key});
  if(c){
   (d.lines||[]).forEach((l,i)=>{if(!l.extra)line('base-'+i+'-'+l.qty+'-'+l.price,l.title,l.qty*l.price)});
   for(const [i,f] of (d.functions||[]).entries()){
    if(f.charges?.length)f.charges.forEach((l,j)=>line('function-'+i+'-'+j+'-'+l.qty+'-'+l.price,f.name+' · '+l.title,l.qty*l.price));
    else line('function-'+i+'-'+f.price,f.name,f.price);
   }
   for(const {quote:q} of d.requests||[]){
    if(q?.status==='accepted'){line('quote-'+q.revision,q.description,q.amount);schedule.push({due:q.due,amount:q.amount,name:q.description})}
    if(q?.status==='offered')pending.push({label:q.description,gross:q.amount,status:'Offered'})
   }
   if(legacy)issues.push('Planning contract excluded. Signed proposal takes priority.');
   for(const r of receipts(c.id))payments.push({amount:r.amount,date:r.stamp.slice(0,10),ref:r.reference,method:r.method});
  }else if(legacy)line('contract','Planning contract',legacy.original_sale_pence);
  else if(b.contract){lines.push(b.contract);schedule.push({name:'Contract',due:b.contract.due,amount:b.contract.gross})}
  for(const x of b.extras){
   if(x.status==='Accepted'&&x.kind==='Chargeable'){lines.push(x);schedule.push({name:x.label,due:x.due,amount:x.gross})}
   if(['Proposed','Offered','Exception'].includes(x.status))pending.push(x)
  }
  for(const x of ex){
   const v=vatLine(x.description,x.quantity*x.units*x.unit_sale_pence,x.vat_basis_points/100,'Exclusive');
   if(x.client_status==='Accepted')lines.push({...v,operational:true});
   else if(x.client_status!=='Rejected')pending.push({...v,status:x.client_status})
  }
  lines.push(...b.credits);
  for(const x of ops){
   if(x.entry_type==='Payment')payments.push({operational:true,method:'Operations',ref:x.reference,amount:x.amount_pence,date:x.entry_date});
   if(x.entry_type==='Credit'){line(x.id,'Credit · '+x.reference,-x.amount_pence);lines.at(-1).operational=true}
  }
  for(const x of [...members.flatMap(refunds),...members.flatMap(mixerRefunds)])payments.push({operational:true,method:'Refund',ref:x.reference,amount:-x.amount_pence,date:x.entry_date});
  payments.push(...b.payments);
  const supplierPaid=[...b.supplier],bills=[];
  for(const x of ops)if(x.entry_type.startsWith('Supplier ')){
   const item={label:x.description,amount:x.amount_pence,ref:x.reference,date:x.entry_date};
   if(x.entry_type==='Supplier Bill'){bills.push(item);costs.push({label:'Supplier · '+item.ref,actual:item.amount})}else supplierPaid.push(item)
  }
  if(internal&&!summaryOnly){
   for(const id of members){
   const e=indexed.get(id),start=costs.length;
   for(const f of food(id)){
    const rate=b.food[f.item_id];
    costs.push({source:'recipe-'+f.item_id,item:f.item_id,label:f.name+' × '+f.quantity+' '+f.unit,estimated:rate?rate*f.quantity:null,incomplete:!rate})
   }
   for(const p of orders(id)){
    costs.push({label:p.kind+' · '+p.supplier,ref:p.invoice||p.reference,source:p.key,committed:p.estimatedCostPence??p.knownCostPence,incomplete:!!p.missingPrices})
   }
   for(const r of cash(id))for(const x of json(r.payload).entries||[])if(['direct_expense','advance_expense'].includes(x.kind))costs.push({label:'Petty cash · '+x.description,actual:x.amountPence,ref:x.receiptRef});
   if(e){
    const k=kitchen(id)[0],record=labour(id)[0],saved=json(record?.payload);
    try{
     const planned=financeLabourView(e,k?{...json(k.payload),status:k.status,revision:k.revision}:null,plan.teams||[],plan.staffRecords||[],masters.contacts,projectExtraDemand(extras(id))).labour;
     for(const dept of ['operations','kitchen']){
      const rows=planned.rows.filter(x=>x.department===dept),actual=record?.status==='finalised'?saved.actual?.totals?.[dept]?.actualCostPence:null;
      if(rows.length||actual)costs.push({label:dept==='kitchen'?'Kitchen labour':'Staffing',source:'labour-'+dept,estimated:sum(rows,'totalPence'),actual,incomplete:actual==null&&rows.some(x=>x.totalPence==null)})
     }
    }catch{issues.push('Staffing needs review')}
   }
   if(functions.length)for(const cost of costs.slice(start)){
    const fn=functions.find(f=>f.eventId===id);
    cost.label=fn.name+' · '+cost.label;cost.functionCode=fn.code;
    if(cost.source)cost.source=id+':'+cost.source
   }
   }
   if(legacy?.original_cost_pence&&!costs.length)costs.push({label:'Original cost estimate',estimated:legacy.original_cost_pence,source:'legacy'});
   for(const x of ex)if(x.client_status==='Accepted'&&x.unit_cost_pence&&!x.operational_key)costs.push({label:x.description,estimated:x.quantity*x.units*x.unit_cost_pence,source:'extra-'+x.id});
   for(const x of b.costs){
    const target=x.link&&costs.find(t=>t.source===x.link);
    if(x.link&&!target)issues.push('Cost source changed · '+x.label);
    const row=target||{functionCode:x.functionCode,label:x.label,source:'entry-'+x.id};
    row[x.phase]=x.amount;row.ref=x.ref;if(x.phase==='actual')row.incomplete=false;
    if(!target)costs.push(row);
    if(x.supplier)bills.push(x)
   }
  }
  const sessions=e?.sessions||d.sessions||[],guests=Math.max(0,...sessions.map(m=>m.pax||0));
  const suggestions=(d.sessions||[]).flatMap(m=>{
   const now=sessions.find(s=>s.name===m.name)?.pax||0,reported=d.guestCounts?.find(g=>g.name===m.name)?.pax||0;
   const qty=Math.max(now,reported)-m.pax;
   const matches=d.lines.filter(l=>!l.extra&&l.qty===m.pax&&(!l.basis||l.basis==="Per guest"&&l.meal===m.name));
   return qty>0?[{label:m.name+' · additional guests',qty,rate:matches.length===1?matches[0].price:0}]:[]
  });
  for(const [i,f] of (d.functions||[]).entries()){
   const qty=(indexed.get(members[i+1])?.sessions?.find(m=>m.name===f.meal)?.pax||0)-f.pax;
   if(qty>0)suggestions.push({label:f.name+' · additional guests',qty,rate:0})
  }
  if(functions.length&&members.some(i=>!indexed.has(i)))issues.push('Missing Planning function');
  const totals=calculate({lines,costs,receipts:payments,bills,paidSuppliers:supplierPaid,schedule,today:day(),guests,issues});
  const next=new Date(day());next.setUTCDate(next.getUTCDate()+30);
  const cutoff=next.toISOString().slice(0,10);
  totals.next30=Math.max(0,Math.min(totals.gross,sum(schedule.filter(x=>x.due&&x.due<=cutoff),'amount'))-totals.paid-totals.overdue);
  const item={depositDue:c&&d.signature?Math.max(0,(d.schedule[0]?.amount||0)-totals.paid):0,key,caseId:c?.id,eventId:id,no:e?.no,date:e?.date||d.date||'',title:e?.title||d.title||'Event '+e?.no,client:d.client||'',venue:[...masters.venues,...(plan.temporaryVenues||[])].find(x=>x.id===e?.venueId)?.name||d.venue||'',planner:person(e?.plannerId),sales:d.profile?.display_name||'',stage:b.cancelled||d.lead?.status==='Cancelled'?'Cancelled':c?.stage||'Planning',signed:!!d.signature,rev:b.rev,status:b.status,accountCancelled:!!b.cancelled,lines,schedule,extras:b.extras,pending,suggestions,totals,canRaise:internal||allowed(e)||sales&&c?.owner===session.id};
  if(functions.length&&(internal||sales&&c?.owner===session.id)){
   item.functions=functions;
   if(internal)for(const f of functions)f.actual=sum(costs.filter(x=>x.functionCode===f.code),'actual');
   item.lastDate=functions.at(-1).date;
   item.title=d.title
  }
  if(internal){item.brideName=e?.brideName||d.brideName||'';item.groomName=e?.groomName||d.groomName||''}
  item.bookingCode=c?proposalCode(d):eventCode(e.date,item.venue,b.surname,plan.venueProfiles?.[e.venueId]?.shortCode);
  if(!internal){
   item.totals={gross:totals.gross,paid:totals.paid,balance:totals.balance,overdue:totals.overdue};
   item.extras=item.extras.filter(x=>x.kind!=='Internal cost only');item.pending=pending.filter(x=>x.kind!=='Internal cost only');
   if(!sales||c?.owner!==session.id){item.suggestions=item.suggestions.map(s=>({...s,rate:0}));item.lines=lines.map(x=>({label:x.label}));item.schedule=[];delete item.depositDue;item.totals={paidInFull:totals.balance<=0};item.limited=true}
  }else Object.assign(item,{costs,issues,bills,supplierPaid,payments,invoices:[...b.invoices,...ops.filter(x=>x.entry_type==='Invoice').map(x=>({ref:x.reference,gross:x.amount_pence,date:x.entry_date}))],files:b.files,history:b.history,rates:b.rates,canContract:!c&&!legacy&&!b.contract});
  if(internal)item.lastRelease=b.release?.date;
  if(b.snapshot&&internal)Object.assign(item,b.snapshot);
  if(selected)return {...item,caseRev:c?.rev,planRev:planning?.revision};
  const {lines:ls,extras:xs,pending:ps,suggestions:ss,costs:cs,files:fs,history:hs,bills:bs,supplierPaid:sp,payments:pm,invoices:iv,rates:rt,...summary}=item;
  return {...summary,pendingCount:item.pending.length}
 })
}
export function prepare(a,role,x){
 const finance=['OPM','Finance'].includes(role),director=role==='GM',t=a.totals,action=x.action;
 const label=()=>asText(x.label),ref=()=>asText(x.ref,90);
 if(action==='Reopen'){
  check((director||role==='OPM')&&a.status!=='Open','Reopening requires Director or Operations Manager',403);
  return {reason:asText(x.reason)}
 }
 if(action==='Close'){
  check(director&&a.status==='Reconciled','Director approval required',403);
  return {reason:asText(x.reason)}
 }
 check(a.status==='Open','Account locked. Reopen before editing.',409);
 if(action==='Restore'){check(finance&&a.stage==='Cancelled'&&a.accountCancelled);return {reason:asText(x.reason)}}
 if(action==='Cancel'){check(finance&&a.stage!=='Cancelled');return {reason:asText(x.reason)}}
 if(action==='Extra'){
  check(x.kind!=='Internal cost only'||finance||director,'Finance access required',403);
  check(a.canRaise&&a.stage!=='Cancelled'&&(!a.caseId||a.signed),'Sign the proposal before raising extras');
  check(['Chargeable','Included','Complimentary','Internal cost only'].includes(x.kind));
  const qty=amount(x.qty),rate=x.kind==='Chargeable'?amount(x.rate):0;
  return {...vatLine(label(),qty*rate,x.vat,x.mode),kind:x.kind,qty,rate,due:date(x.due)}
 }
 if(action==='Decision'){
  check(finance||director,'Finance or Director required',403);
  check(a.caseId||x.status!=='Offered','Direct bookings require documented Director approval. Select Exception.');
  const result=decide({extras:a.extras,status:a.status,cancelled:a.stage==='Cancelled'},x,director?'director':'finance');
  return {...result,reason:asText(x.reason)}
 }
 check(finance,'Finance access required',403);
 if(['Payment','Invoice','Credit','Discount'].includes(action))check(!a.caseId||a.signed,'Awaiting signature');
 if(action==='Identity'){
  const surname=asText(x.surname,100);
  check(!a.caseId&&eventCode(a.date,a.venue,surname),'Complete the event date, venue and booking surname');
  return {surname,label:surname}
 }
 if(action==='Contract'){
  check(a.canContract,'Original contract already exists');
  return {...vatLine('Contract',amount(x.amount),x.vat,x.mode),due:date(x.due),ref:ref()}
 }
 if(action==='Release'){
  check(a.caseId&&a.signed,'Signed proposal required');
  const charges=a.lines.filter(l=>l.operational).map(l=>({name:l.gross<0?'Operational credit':l.label,amount:l.gross,due:day()}));
  const receipts=a.payments.filter(p=>p.operational).map(p=>({method:p.method,amount:p.amount,stamp:p.date}));
  return {charges,receipts,date:day(),reason:asText(x.reason)}
 }
 if(action==='Recipe rate'){
  const recipe=a.costs.find(c=>c.item===x.item&&c.item);
  check(recipe&&recipe.actual==null,'Choose an unfinalised recipe');
  return {item:x.item,amount:amount(x.amount),label:recipe.label}
 }
 if(action==='VAT'){
  check(a.lines.some(l=>l.key===x.item)&&[0,5,20].includes(x.rate));
  return {key:x.item,rate:x.rate,label:a.lines.find(l=>l.key===x.item).label}
 }
 if(action==='Reconcile'){
  check(a.eventId&&(a.lastDate||a.date)<=day()&&a.lines.length&&t.complete&&t.balance===0&&t.supplierDue===0&&!a.pending.length,'Check event date, costs, VAT, open extras and outstanding balances');
  const {lines,extras,schedule,totals,costs,bills,payments,supplierPaid,invoices,files}=a;
  return {reason:asText(x.reason),snapshot:{lines,extras,schedule,totals,costs,bills,payments,supplierPaid,invoices,files}}
 }
 const when=date(x.date);
 check(when<=day(),'Future entries are not supported');
 if(action==='Invoice'){
  check(!a.caseId||!a.lines.some(l=>l.operational)||a.lastRelease,'Review and publish operational charges before issuing a portal invoice');
  check(t.gross>0,'No charge to invoice');
  return {date:when,ref:ref(),gross:t.gross}
 }
 const n=amount(x.amount);
 if(action==='Cost'){
  check(['estimated','committed','actual'].includes(x.phase));
  const item=x.link&&a.costs.find(c=>c.source===x.link);
  if(x.link)check(item&&item[x.phase]==null&&item.actual==null,'Cost already recorded or source changed');
  const supplier=x.supplier===true&&x.phase==='actual';
  if(supplier)check(!a.bills.some(v=>v.ref.toLowerCase()===ref().toLowerCase()),'Duplicate supplier bill');
  const functionCode=item?.functionCode||(!item&&x.functionCode)||'';
  check(!functionCode||a.functions?.some(f=>f.code===functionCode),'Check function');
  return {functionCode,phase:x.phase,label:item?.label||label(),ref:ref(),amount:n,link:item?.source||'',supplier,date:when}
 }
 if(action==='Supplier payment'){
  const bill=a.bills.find(v=>v.ref===x.bill);
  check(bill&&n<=bill.amount-sum(a.supplierPaid.filter(v=>v.bill===x.bill),'amount')&&n<=t.supplierDue,'Check bill and unpaid amount');
  return {ref:ref(),bill:x.bill,amount:n,date:when}
 }
 if(action==='Payment'||action==='Refund'){
  const refund=action==='Refund';
  check(moneyModes.includes(x.method)&&n<=(refund?t.paid:t.balance),'Check payment method and remaining balance');
  check(!a.payments.some(r=>r.ref?.replace(/^bank:/,'').toLowerCase()===ref().toLowerCase()),'Reference already recorded');
  return {date:when,amount:refund?-n:n,method:refund?'Refund · '+x.method:x.method,ref:ref(),reason:refund?asText(x.reason):''}
 }
 check(['Credit','Discount'].includes(action)&&n<=t.gross,'Check adjustment and total');
 return {...vatLine(action+' · '+label(),-n,x.vat),ref:ref(),date:when}
}
export async function accountRoute(request,env,session,role,sales){
 try{
  const url=new URL(request.url),db=env.DB;
  const internal=['OPM','GM','Finance'].includes(role);
  check(internal||sales||role==='Planner','Access denied',403);
  if(request.method==='GET'&&!url.searchParams.has('file'))return accountPage();
  const file=url.searchParams.get('file');
  const x=file?Object.fromEntries(url.searchParams):await request.json();
  // Planning uses OPM scope for a General Manager. Finance is view only.
  const readOnly=!!session.generalManager;
  if(readOnly&&!file)check(['list','open'].includes(x.action),'General Manager accounts are view only',403);
  if(x.action==='list'&&!file)return response({rows:await accounts(db,session,role,'',sales),role,readOnly});
  const key=asText(x.key);
  const [a]=await accounts(db,session,role,key,sales);
  if(file){
   check(internal&&request.method==='GET'&&a.files.some(f=>f.object===file),'Private file',403);
   const obj=await env.EVENT_LOGOS.get('event-accounts/'+file);
   check(obj,'Attachment not found',404);
   return new Response(obj.body,{headers:{'Cache-Control':'private,no-store','Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="'+a.files.find(v=>v.object===file).name+'"','X-Content-Type-Options':'nosniff'}})
  }
  check(request.method==='POST','Method not allowed',405);
  if(x.action==='open')return response({account:a,role,readOnly});
  check(x.rev===a.rev&&x.caseRev===a.caseRev&&x.planRev===a.planRev&&x.key===a.key,'Refresh this account before editing',409);
  const save=v=>append(db,a.key,a.rev,session.id,x.action,v,a);
  if(x.action==='Document'){
   check(['Finance','OPM'].includes(role)&&a.status==='Open','Access denied',403);
   check(typeof x.data==='string'&&x.data.length<4000000&&/^[a-z0-9+/]+=*$/i.test(x.data),'Choose a PDF, JPG or PNG under 3 MB');
   const bytes=Uint8Array.from(atob(x.data),c=>c.charCodeAt(0)),object=crypto.randomUUID();
   const type=String.fromCharCode(...bytes.slice(0,5))==='%PDF-'?'pdf':bytes[0]===255&&bytes[1]===216?'jpg':bytes[0]===137&&bytes[1]===80?'png':'';
   check(type,'Unsupported file');
   const label=asText(x.label,100),name=label.replace(/[^a-z0-9_-]/gi,'_')+'.'+type;
   await env.EVENT_LOGOS.put('event-accounts/'+object,bytes);
   try{await save({label,name,object})}catch(e){if(e.status===409)await env.EVENT_LOGOS.delete('event-accounts/'+object);throw e}
  }else await save(prepare(a,role,x));
  return response({ok:true})
 }catch(e){return response({error:e.status?e.message:'Could not load or update the account. Refresh and retry.'},e.status||500)}
}
