// One immutable journal per proposal (including before Planning) or independent event.
// All amounts are integer pence. Never bill an invoice again as revenue.
export const sum=(rows,key)=>rows.reduce((a,x)=>a+(x[key]??0),0);
export function requireEntry(ok,message='Check the entry',status=422){
 if(!ok)throw Object.assign(new Error(message),{status})
}
export function vatLine(label,amount,vat,mode='Inclusive'){
 requireEntry(Number.isSafeInteger(amount)&&Math.abs(amount)<=1e11&&[0,5,20,null].includes(vat)&&['Inclusive','Exclusive'].includes(mode));
 const net=mode==='Exclusive'?amount:Math.round(amount*100/(100+(vat||0)));
 const gross=mode==='Exclusive'?amount+Math.round(amount*(vat||0)/100):amount;
 return {label,gross,net,tax:gross-net,vat}
}
export function journal(rows){
 const book={rev:0,extras:[],costs:[],payments:[],credits:[],supplier:[],files:[],status:'Open',rates:{},food:{},history:[],invoices:[]};
 for(const row of rows){
  const x=JSON.parse(row.detail),id=row.revision;
  book.rev=id;book.history.push({id,at:row.stamp,actor:row.actor,action:row.action,reason:x.reason||x.label||x.ref||''});
  switch(row.action){
   case 'Identity':book.surname=x.surname;break;
   case 'Contract':book.contract=x;break;
   case 'VAT': book.rates[x.key]=x.rate;break;
   case 'Extra':book.extras.push({...x,id,status:'Proposed'});break;
   case 'Decision':Object.assign(book.extras.find(v=>v.id===x.id),{status:x.status,by:x.by,decided:row.stamp});break;
   case 'Recipe rate':book.food[x.item]=x.amount;break;
   case 'Cost':book.costs.push({...x,id});break;
   case 'Supplier payment':book.supplier.push({...x,id});break;
   case 'Payment':case 'Refund':book.payments.push({...x,id,stamp:row.stamp});break;
   case 'Credit':case 'Discount':book.credits.push({...x,id});break;
   case 'Document':book.files.push({...x,id});break;
   case 'Release':book.release=x;break;
   case 'Invoice':book.invoices.push({...x,id});break;
   case 'Reconcile':book.status='Reconciled';book.snapshot=x.snapshot;break;
   case 'Close':book.status='Closed';break;
   case 'Reopen':book.status='Open';delete book.snapshot;break;
   case 'Cancel':book.cancelled=true;break;
   case 'Restore':book.cancelled=false;break;
  }
 }
 return book
}
export const readBook=async(db,key)=>journal((await db.prepare('SELECT * FROM event_account_entries WHERE account=? ORDER BY revision').bind(key).all()).results);
export async function append(db,key,rev,actor,action,x,source={}){
 const reference=['Payment','Refund','Supplier payment','Invoice','Credit'].includes(action)?x.ref:null;
 const r=await db.prepare(`INSERT OR IGNORE INTO event_account_entries
 SELECT ?,?,?,?,?,?,? WHERE (SELECT coalesce(max(revision),0) FROM event_account_entries WHERE account=?)=?
 AND (? IS NULL OR EXISTS(SELECT 1 FROM sales_cases WHERE id=? AND rev=?))
 AND (? IS NULL OR EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?))
 AND (? IS NULL OR (NOT EXISTS(SELECT 1 FROM sales_receipts WHERE lower(reference)=lower('bank:'||?))
 AND NOT EXISTS(SELECT 1 FROM ops_finance_ledger WHERE lower(reference)=lower(?))))`)
 .bind(key,rev+1,actor,new Date().toISOString(),action,reference,JSON.stringify(x),key,rev,
 source.caseId??null,source.caseId??null,source.caseRev??null,source.planRev??null,source.planRev??null,reference,reference,reference).run();
 requireEntry(r.meta.changes,'This reference is in use or the event changed. Refresh the account.',409)
}
export function publicBook(b){
 const extras=b.extras.filter(e=>e.kind==='Chargeable'&&['Offered','Accepted','Declined'].includes(e.status))
 .map(({id,label,gross,due,status,qty,rate,vat,net,tax})=>({id,label,gross,due,status,qty,rate,vat,net,tax}));
 return {rev:b.rev,status:b.status,cancelled:!!b.cancelled,extras,
 credits:b.credits.map(({label,gross,date,ref})=>({label,gross,date,ref})),
 invoices:b.invoices.map(({date,ref,gross})=>({date,ref,gross})),
 receipts:[...b.payments.map(({amount,method,date})=>({amount,method,stamp:date})),...(b.release?.receipts||[])],
 changes:[...(b.release?.charges||[]),...extras.filter(e=>e.status==='Accepted').map(e=>({name:e.label,due:e.due,amount:e.gross})),
 ...b.credits.map(e=>({name:e.label,due:e.date,amount:e.gross}))]}
}
export function decide(b,v,role){
 const item=b.extras.find(e=>e.id===v.id);
 requireEntry(item&&b.status==='Open'&&!b.cancelled,'Extra unavailable');
 const allowed=role==='client'?item.status==='Offered'&&['Accepted','Declined'].includes(v.status):
 role==='director'?item.status==='Exception'&&['Accepted','Rejected'].includes(v.status):
 role==='finance'&&item.status==='Proposed'&&[item.kind==='Chargeable'?'Offered':'Accepted','Rejected','Exception'].includes(v.status);
 requireEntry(allowed,'Approval not permitted',403);
 return {id:v.id,status:v.status}
}
export function calculate({lines,costs,receipts,bills=[],paidSuppliers=[],schedule=[],today,guests,issues=[]}){
 const gross=sum(lines,'gross'),net=sum(lines,'net'),paid=sum(receipts,'amount'),balance=gross-paid;
 const unknown=lines.some(x=>x.gross&&x.vat==null);
 const actual=sum(costs,'actual'),estimated=sum(costs,'estimated'),committed=sum(costs,'committed');
 const projected=costs.reduce((s,c)=>s+(c.actual??c.committed??c.estimated??0),0);
 const complete=costs.length>0&&!costs.some(c=>c.actual==null||c.incomplete)&&!unknown&&!issues.length;
 const profit=complete?net-actual:null;
 const due=Math.min(gross,sum(schedule.filter(x=>x.due&&x.due<today),'amount'));
 return {gross,net:unknown?null:net,tax:unknown?null:gross-net,paid,balance,actual,estimated,committed,projected,profit,
 forecast:!unknown&&costs.length&&!issues.length&&!costs.some(c=>c.incomplete)?net-projected:null,
 margin:profit!=null&&net>0?100*profit/net:null,overdue:Math.max(0,due-paid),
 supplierDue:sum(bills,'amount')-sum(paidSuppliers,'amount'),guests,unknown,complete}
}
