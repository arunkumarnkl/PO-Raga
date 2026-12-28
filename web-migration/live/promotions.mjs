// Promotional email is isolated from operational mail and requires explicit setup.
const address=/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;
const origin='https://ragasaan-po-live.arunkumarnkl.workers.dev';
const sql=(db,q,...args)=>db.prepare(q).bind(...args);
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London'}).format(new Date());
const table="CREATE TABLE IF NOT EXISTS studio_promotions(token TEXT PRIMARY KEY,contact TEXT,day TEXT,template TEXT,actor TEXT,result TEXT,UNIQUE(contact,day))";
export async function promotions({env,who,x,json,fault,url}){
 const db=env.DB,q=(s,...a)=>sql(db,s,...a);
 await db.prepare(table).run();
 const current=await q("SELECT data,rev FROM studio_records WHERE kind='marketing' AND id='setup'").first();
 const cfg=current?JSON.parse(current.data):{sender:'',limit:0,enabled:false};
 const ready=!!env.MARKETING_RESEND_KEY&&url.origin===origin;
 const today=day();
 if(x.op==='promoStatus'){
  const {used}=await q('SELECT count(*) used FROM studio_promotions WHERE day=?',today).first();
  return json({ok:true,...cfg,ready,used,rev:current?.rev||''})
 }
 if(x.op==='promoConfig'){
  if(!Number.isInteger(x.limit)||x.limit<0||x.limit>500||typeof x.sender!=='string'||(x.sender&&(!address.test(x.sender)||!/@([a-z0-9-]+\.)*ragasaan\.com$/i.test(x.sender)))||x.enabled&&(!ready||!x.sender||!x.limit))return fault(422,'CHECK_SENDER_AND_LIMIT');
  const data=JSON.stringify({sender:x.sender,limit:x.limit,enabled:x.enabled===true});
  const r=await q("INSERT INTO studio_records VALUES('marketing','setup',?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data,rev=excluded.rev,actor=excluded.actor WHERE rev=?",data,crypto.randomUUID(),who,x.rev||'').run();
  return r.meta.changes?json({ok:true}):fault(409,'REFRESH_SETTINGS')
 }
 if(!ready||!cfg.enabled||!cfg.limit||x.configRev!==current.rev||x.confirm!==true)return fault(403,'MARKETING_DISABLED_OR_CHANGED');
 const to=String(x.email||'').toLowerCase();
 if(!address.test(to)||to.length>254)return fault(422,'INVALID_ADDRESS');
 const get=(kind,id)=>q('SELECT data,rev FROM studio_records WHERE kind=? AND id=?',kind,id).first();
 const contact=await get('crm',to),template=await get('templates',x.template);
 const person=JSON.parse(contact?.data||'{}'),t=JSON.parse(template?.data||'{}');
 if(person.status!=='Granted'||!person.evidence?.trim()||person.email.toLowerCase()!==to||contact.rev!==x.contactRev)return fault(403,'NO_CURRENT_CONSENT');
 if(!t.promotion||template.rev!==x.templateRev)return fault(409,'REFRESH_PROMOTION');
 const token=crypto.randomUUID(),link=origin+'/unsubscribe/'+token;
 const merge=s=>s.replace(/{{(client|recipient)}}/g,()=>person.name.replace(/[\r\n]/g,' '));
 const message={from:'Ragasaan Ltd <'+cfg.sender+'>',to:[to],subject:merge(t.subject),text:merge(t.body)+'\n\nRagasaan Ltd · Promotional email\nUnsubscribe from marketing emails: '+link,headers:{'List-Unsubscribe':'<'+link+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}};
 // Reserve atomically. Uncertain provider outcomes consume the allowance too.
 const held=await q(`INSERT OR IGNORE INTO studio_promotions SELECT ?,?,?,?,?,'Reserved'
 WHERE (SELECT count(*) FROM studio_promotions WHERE day=?)<?
 AND EXISTS(SELECT 1 FROM studio_records WHERE kind='crm' AND id=? AND rev=? AND json_extract(data,'$.status')='Granted')
 AND EXISTS(SELECT 1 FROM studio_records WHERE kind='marketing' AND id='setup' AND rev=?)
 AND EXISTS(SELECT 1 FROM studio_records WHERE kind='templates' AND id=? AND rev=?)`,token,to,today,x.template,who,today,cfg.limit,to,contact.rev,current.rev,x.template,template.rev).run();
 if(!held.meta.changes)return fault(409,'LIMIT_DUPLICATE_OR_RECORD_CHANGED');
 let ok=false;
 try{
  const response=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+env.MARKETING_RESEND_KEY,'Content-Type':'application/json','Idempotency-Key':token},body:JSON.stringify(message)});
  ok=response.ok&&!!(await response.json()).id
 }catch{}
 await q('UPDATE studio_promotions SET result=? WHERE token=?',ok?'Submitted':'Unconfirmed',token).run();
 return ok?json({ok:true}):fault(409,'SUBMISSION_UNCONFIRMED_CHECK_PROVIDER')
}
export async function unsubscribe(req,env,token){
 const reply=(msg,status=200)=>new Response('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>Ragasaan email preferences</title><main><h1>Ragasaan Ltd</h1>'+msg+'</main>',{status,headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"}});
 if(!/^[a-f0-9-]{36}$/.test(token))return reply('Invalid link',404);
 if(req.method==='GET')return reply('<p>Stop marketing emails. Event correspondence will continue.</p><form method="post"><button name="List-Unsubscribe" value="One-Click">Unsubscribe</button></form>');
 if(req.method!=='POST'||Number(req.headers.get('content-length'))>4096)return reply('Invalid request',400);
 const data=await req.formData().catch(()=>null);
 if(data?.get('List-Unsubscribe')!=='One-Click')return reply('Invalid request',400);
 try{
  const db=env.DB;
  const r=await sql(db,'SELECT contact FROM studio_promotions WHERE token=?',token).first();
  if(!r)return reply('Invalid link',404);
  await db.batch([sql(db,`UPDATE studio_records SET data=json_set(data,'$.status','Withdrawn','$.evidence','Marketing unsubscribe link'),rev=?,actor='unsubscribe' WHERE kind='crm' AND id=? AND json_extract(data,'$.status')!='Withdrawn'`,crypto.randomUUID(),r.contact),
   sql(db,"INSERT INTO studio_consent SELECT ?,'Withdrawn','Marketing unsubscribe link',unixepoch(),'unsubscribe' WHERE changes()=1",r.contact)]);
  return reply('You have unsubscribed from Ragasaan marketing emails.')
 }catch{return reply('Unable to update. Please try again.',503)}
}
