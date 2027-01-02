import {journal,publicBook} from './account-book.mjs';
const clean=(v,n)=>typeof v==='string'&&v.length<=n&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v);
const emailKey=v=>typeof v==='string'?v.trim().toLowerCase():'';
const emailOK=v=>v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const types=['Business','Private','Internal','Unclassified'];
const statuses=['Unknown','Granted','Declined','Withdrawn'];
const parse=(s,fallback=[])=>{try{return JSON.parse(s)||fallback}catch{return fallback}};
const fail=(message,status=422)=>({ok:false,error:message,status});
export async function customerCRM(db,{actor,allAccess=false,action,input={},accountsEnabled=false,payable}){
 const sql=(q,...a)=>db.prepare(q).bind(...a),all=async(q,...a)=>(await sql(q,...a).all()).results||[];
 if(action==='crm-save'){
  const v=input, email=emailKey(v.email),name=typeof v.name==='string'?v.name.trim():'';
  if(!emailOK(email)||!name||!clean(name,150)||!clean(v.phone||'',50)||!types.includes(v.type)||!clean(v.company||'',150)||!clean(v.notes||'',2000)||!clean(v.group||'',100)||!statuses.includes(v.status)||!clean(v.evidence||'',500)||v.status==='Granted'&&!(v.evidence||'').trim())return fail('Check the customer details and consent evidence.');
  const old=await sql("SELECT data,rev,actor FROM studio_records WHERE kind='crm' AND id=?",email).first();
  const salesOwned=allAccess||old?.actor===actor||!!(await sql("SELECT 1 FROM sales_cases WHERE owner=? AND lower(trim(json_extract(data,'$.email')))=? AND stage<>'Deleted' LIMIT 1",actor,email).first());
  if(old&&!salesOwned)return fail('Customer is outside your access.',403);
  if(old&&v.rev!==old.rev||!old&&v.rev)return fail('Customer changed. Refresh and try again.',409);
  const previous=old?parse(old.data,{}):{};
  const consent=await sql("SELECT status FROM studio_consent WHERE lower(contact)=? ORDER BY at DESC,rowid DESC LIMIT 1",email).first();
  if(v.status==='Granted'&&['Declined','Withdrawn'].includes(consent?.status||previous.status)&&v.reconsent!==true)return fail('Confirm fresh consent before changing an opt-out.');
  const data={...previous,name,email,phone:v.phone||'',type:v.type,company:v.company||'',group:v.group||'',notes:v.notes||'',status:v.status,evidence:v.evidence||'',created:old?(previous.created||''):new Date().toISOString()};
  const rev=crypto.randomUUID();
  // Keep the write and consent audit in one transaction and guard against concurrent edits.
  const write=old?sql("UPDATE studio_records SET data=?,rev=?,actor=? WHERE kind='crm' AND id=? AND rev=?",JSON.stringify(data),rev,actor,email,old.rev):
   sql("INSERT OR IGNORE INTO studio_records VALUES('crm',?,?,?,?)",email,JSON.stringify(data),rev,actor);
  const audit=sql("INSERT INTO studio_consent SELECT ?,?,?,unixepoch(),? WHERE EXISTS(SELECT 1 FROM studio_records WHERE kind='crm' AND id=? AND rev=?) AND ?<>?",email,v.status,v.evidence||'',actor,email,rev,v.status,consent?.status||previous.status||'Unknown');
  const out=await db.batch([write,audit]);
  return out[0].meta.changes?{ok:true,rev}:fail('Customer changed. Refresh and try again.',409);
 }
 if(action!=='crm-list')return fail('Unknown action.',400);
 // Sales users see their own bookings and customer records they created or are linked to.
 const cases=await all(`SELECT id,stage,updated,
  json_extract(data,'$.email') email,json_extract(data,'$.client') name,json_extract(data,'$.title') title,json_extract(data,'$.date') eventDate,
  coalesce(nullif(json_extract(data,'$.phone'),''),json_extract(data,'$.lead.mobile')) phone,
  (SELECT min(stamp) FROM sales_records WHERE case_id=s.id AND action='confirm') confirmedAt,json_extract(data,'$.lines') lines,
  json_extract(data,'$.functions') functions,json_extract(data,'$.requests') requests,
  (SELECT coalesce(sum(amount),0) FROM sales_receipts WHERE case_id=s.id) paid
  FROM sales_cases s WHERE stage<>'Deleted' AND (owner=? OR ?=1) ORDER BY updated DESC LIMIT 5001`,actor,Number(allAccess));
 const limited=cases.length>5000;if(limited)cases.pop();
 const accountRows=accountsEnabled&&cases.length?await all("SELECT * FROM event_account_entries WHERE account IN (SELECT 's:'||value FROM json_each(?)) ORDER BY account,revision",JSON.stringify(cases.map(c=>c.id))):[];
 const accountGroups=new Map();
 for(const row of accountRows){const group=accountGroups.get(row.account)||[];group.push(row);accountGroups.set(row.account,group)}
 const byEmail=new Map();
 for(const r of cases){const key=emailKey(r.email);if(!emailOK(key))continue;let c=byEmail.get(key);if(!c){c={name:r.name||key,email:key,phone:r.phone||'',orders:0,spend:0,balance:0,lastOrder:'',bookings:[],status:'Unknown',type:'Unclassified',fromSales:true};byEmail.set(key,c)}
  if(c.bookings.length<20)c.bookings.push({id:r.id,title:r.title||r.name||'Booking',date:r.eventDate||'',stage:r.stage});
  if(r.stage!=='Confirmed')continue;
  const d={lines:parse(r.lines),functions:parse(r.functions),requests:parse(r.requests)};
  let gross=payable(d),paid=r.paid||0;
  const entries=accountGroups.get('s:'+r.id);
  if(entries?.length){const b=publicBook(journal(entries));gross+=b.changes.reduce((n,x)=>n+(x.amount||0),0);paid+=b.receipts.reduce((n,x)=>n+(x.amount||0),0)}
  c.orders++;c.spend+=paid;c.balance+=gross-paid;
  const date=(r.confirmedAt||'').slice(0,10);if(date>c.lastOrder)c.lastOrder=date;
 }
 const exists=await sql("SELECT 1 FROM sqlite_master WHERE type='table' AND name='studio_records'").first();
 const records=exists?await all("SELECT id,data,rev,actor FROM studio_records WHERE kind='crm' ORDER BY rowid DESC LIMIT 20001"):[];
 if(records.length>20000){records.pop();}
 const truncated=limited||records.length===20000;
 const consentExists=exists&&await sql("SELECT 1 FROM sqlite_master WHERE type='table' AND name='studio_consent'").first();
 const consent=consentExists?await all("SELECT contact,status,evidence FROM studio_consent WHERE lower(contact) IN (SELECT lower(id) FROM studio_records WHERE kind='crm') ORDER BY at DESC,rowid DESC"):[];
 const latest=new Map();for(const r of consent){const key=emailKey(r.contact);if(!latest.has(key))latest.set(key,r)}
 for(const r of records){const v=parse(r.data,{}),key=emailKey(v.email||r.id);if(!emailOK(key))continue;
  if(!allAccess&&r.actor!==actor&&!byEmail.has(key))continue;
  const c=byEmail.get(key)||{orders:0,spend:0,balance:0,lastOrder:'',bookings:[]};
  const consent=latest.get(key);
  byEmail.set(key,{...c,...v,email:key,id:key,rev:r.rev,type:types.includes(v.type)?v.type:'Unclassified',
   status:consent?.status||v.status||'Unknown',evidence:consent?.evidence||v.evidence||'',fromSales:false,
   created:v.created||'',group:v.group||''});
 }
 return {ok:true,rows:[...byEmail.values()],truncated};
}
