import {importIssue,isOptOut} from './public/crm-import.mjs';
import {promotions} from './promotions.mjs';
import {seed} from './food-seed.mjs';
import {getMailTemplates} from './mail-templates.mjs';
import {welcomeDefaults} from './coordinator-welcome.mjs';
export async function studioLibrary(req,env,session,{json,body,fault,csrfOkay}){
 const db=env.DB,u=new URL(req.url),admin=session?.role==='Admin'&&!session.must_reset,post=req.method==='POST';
 const key=id=>'studio-library/v1/'+id+'.jpg';
 const sql=(q,...a)=>db.prepare(q).bind(...a);
 const all=async(q,...a)=>(await sql(q,...a).all()).results;
 if(u.pathname==='/api/studio-library/photos'&&!post&&req.method==='GET'){
  const privateView=admin&&!u.searchParams.has('published');
  const photos=Object.create(null),ai=[];
  try{
   const id=u.searchParams.get('id');
   if(id){
    const row=await sql("SELECT picture FROM studio_images WHERE id=? AND category='Dish' AND published=1",id).first();
    if(!row)return fault(404,'NOT_FOUND');
    const file=await env.EVENT_LOGOS.get(row.picture);
    if(!file)return fault(404,'NOT_FOUND');
    return new Response(file.body,{headers:{'Content-Type':'image/jpeg','X-Content-Type-Options':'nosniff','Cache-Control':'private,no-store'}});
   }
   for(const r of await all("SELECT id,ref,ai FROM studio_images WHERE category='Dish' AND published=1")){
    photos[r.ref]='/api/studio-library/photos?id='+encodeURIComponent(r.id);if(r.ai)ai.push(r.ref)
   }
  }catch(e){if(!/no such table/.test(e.message))throw e}
  if(privateView)for(const [name,data] of Object.entries(seed))photos['name:'+name]='data:image/jpeg;base64,'+data;
  return json({photos,ai})
 }
 if(!admin)return fault(403,'ADMIN_REQUIRED');
 if(post&&!csrfOkay(req,session))return fault(403,'CSRF_CHECK_FAILED');
 if(!post&&req.method!=='GET')return fault(405,'METHOD_NOT_ALLOWED');
 const who=session.id,x=post?await body(req,600000):{},op=x.op||u.searchParams.get('op');
 for(const q of [
 'CREATE TABLE IF NOT EXISTS studio_images(id TEXT PRIMARY KEY,category TEXT,ref TEXT,name TEXT,picture TEXT,ai INTEGER,published INTEGER,actor TEXT)',
 'CREATE TABLE IF NOT EXISTS studio_records(kind TEXT,id TEXT,data TEXT,rev TEXT,actor TEXT,PRIMARY KEY(kind,id))',
 'CREATE TABLE IF NOT EXISTS studio_consent(contact TEXT,status TEXT,evidence TEXT,at INTEGER,actor TEXT)'
 ])await db.prepare(q).run();
 if(!post){
  if(op==='crmHistory'){
   const history=await all(`SELECT json_extract(r.data,'$.file') file,coalesce(u.username,r.actor) actor,max(json_extract(r.data,'$.at')) at,
    count(*) parts,max(json_extract(r.data,'$.parts')) expected,sum(json_extract(r.data,'$.added')) added,sum(json_extract(r.data,'$.suppressed')) suppressed,
    CASE WHEN count(*)=max(json_extract(r.data,'$.parts')) THEN max(json_extract(r.data,'$.total')) ELSE sum(json_extract(r.data,'$.attempted')) END -sum(json_extract(r.data,'$.added'))-sum(json_extract(r.data,'$.suppressed')) skipped
    FROM studio_records r LEFT JOIN auth_users u ON u.id=r.actor WHERE r.kind='crm-import' GROUP BY r.actor,json_extract(r.data,'$.job') ORDER BY at DESC LIMIT 100`);
   return json({history})
  }
  if(op==='picture'){
   const r=await sql('SELECT picture FROM studio_images WHERE id=?',u.searchParams.get('id')).first();
   const file=r&&await env.EVENT_LOGOS.get(r.picture);if(!file)return fault(404,'NOT_FOUND');
   const bytes=new Uint8Array(await file.arrayBuffer());let raw='';
   for(let i=0;i<bytes.length;i+=4096)raw+=String.fromCharCode(...bytes.subarray(i,i+4096));
   return json({picture:btoa(raw)})
  }
  if(op==='media')return json({seed,dishes:await all('SELECT id,name FROM ms_dishes WHERE archived=0 ORDER BY name'),images:await all('SELECT id,category,ref,name,ai,published FROM studio_images ORDER BY rowid DESC')});
  if(!['crm','templates'].includes(op))return fault(400,'INVALID_SECTION');
  const rows=(await all('SELECT id,data,rev FROM studio_records WHERE kind=? ORDER BY rowid DESC',op)).map(r=>({...JSON.parse(r.data),id:r.id,rev:r.rev}));
  if(op==='crm'&&await sql("SELECT 1 FROM sqlite_master WHERE name='sales_cases'").first()){
   const known=new Set(rows.map(r=>r.email.toLowerCase()));
   const leads=await all("SELECT json_extract(data,'$.email') email,json_extract(data,'$.client') name,coalesce(nullif(json_extract(data,'$.phone'),''),json_extract(data,'$.lead.mobile')) phone FROM sales_cases WHERE stage<>'Deleted' ORDER BY updated DESC");
   for(const r of leads){
    const key=r.email?.trim().toLowerCase();
    if(!key||known.has(key))continue;
    known.add(key);rows.push({name:r.name,email:key,phone:r.phone||'',notes:'',status:'Unknown',evidence:'',fromSales:true})
   }
  }
  if(op==='templates'){
   const t=await getMailTemplates(env),cfg=await sql("SELECT json_extract(templates,'$.welcome') config FROM po_email_templates WHERE singleton=1").first();
   for(const k of ['po','staffing','welcome'])if(!rows.some(r=>r.id===k)){
    const v=k==='welcome'?JSON.parse(cfg?.config||'null')||welcomeDefaults:{subject:t[k+'Subject'],body:t[k+'Body']};
    rows.push({id:k,name:k,subject:v.subject,body:v.body})
   }
  }
  return json({rows})
 }
 if(['promoConfig','promoStatus','promoSend'].includes(op))return promotions({env,who,x,json,fault,url:u});
 const invalid=()=>fault(422,'INVALID_LIBRARY_ENTRY');
 const text=(v,n)=>typeof v==='string'&&v.length<=n&&!/[\x00-\x08]/.test(v);
 if(op==='generate'||op==='upload'){
  const {category,ref,name,picture}=x;
  if(!['Dish','Cuisine','Venue','Buffet','Ceremony','Table setup','Counters','Bar setup','Waiter service','Staff'].includes(category)||!text(ref,180)||!ref.trim()||!text(name,200)||!name.trim())return invalid();
  if(category==='Dish'){
   const dish=await sql('SELECT name FROM ms_dishes WHERE id=? AND archived=0',ref).first();
   if(dish?.name!==name)return invalid();
   if(op==='generate'){
    const img=await env.MENU_DESIGN_AI.run('@cf/black-forest-labs/flux-1-schnell',{prompt:'Professional catering menu food photography, single dish of '+dish.name+', authentic ingredients, overhead view, white plate centered, soft natural light, no text, no people',steps:4});
    return img.image?json({image:img.image}):fault(503,'IMAGE_UNAVAILABLE')
   }
  }else if(op==='generate')return invalid();
  if(!text(picture,170000)||!picture.startsWith('/9j/')||!/^[a-zA-Z0-9+/]+=*$/.test(picture))return invalid();
  const id=crypto.randomUUID();
  await env.EVENT_LOGOS.put(key(id),Uint8Array.from(atob(picture),c=>c.charCodeAt(0)),{httpMetadata:{contentType:'image/jpeg'}});
  await sql('INSERT INTO studio_images VALUES(?,?,?,?,?,?,0,?)',id,category,ref,name,key(id),Number(x.ai===true),who).run();
  return json({ok:true})
 }
 if(op==='publish'){
  const r=await sql("SELECT ref FROM studio_images WHERE id=? AND category='Dish'",x.id).first();if(!r)return invalid();
  await sql("UPDATE studio_images SET published=CASE WHEN id=? THEN ? ELSE 0 END,actor=? WHERE category='Dish' AND ref=?",x.id,Number(x.publish===true),who,r.ref).run();
  return json({ok:true})
 }
 if(op==='deleteImage'){const result=await sql('DELETE FROM studio_images WHERE id=? AND published=0',x.id).run();if(result.meta.changes)await env.EVENT_LOGOS.delete(key(x.id));return json({ok:true})}
 if(op==='templates'){
  const {name,subject,body:message}=x;
  if(!text(name,100)||!text(subject,180)||!text(message,5000)||!subject.trim()||!name.trim()||!message.trim()||/[\r\n]/.test(subject)||/[{}]/.test((subject+message).replace(/\{\{(recipient|client|date|venue|coordinator|email|manager|event|details|type|reference)\}\}/g,'')))return invalid();
  if(x.promotion&&/[{}]/.test((subject+message).replace(/{{(client|recipient)}}/g,'')))return invalid();
  const id=x.id||crypto.randomUUID();
  if(['welcome','staffing','po'].includes(id))return invalid();
  const out=await sql("INSERT INTO studio_records VALUES('templates',?,?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=json_patch(studio_records.data,excluded.data),rev=excluded.rev,actor=excluded.actor WHERE rev=?",id,JSON.stringify({name,subject,body:message,...(x.promotion===true?{promotion:true}:{})}),crypto.randomUUID(),who,x.rev||'').run();
  return out.meta.changes?json({ok:true}):fault(409,'REVISION_CONFLICT')
 }
 if(op==='crmImport'){
  const {job,file,part,parts,total,rows}=x;
  if(!text(job,36)||!/^([a-f0-9-]{36})$/.test(job)||!text(file,160)||!file||![part,parts,total].every(Number.isInteger)||part<0||part>=parts||total>20000||total<1||parts>Math.ceil(total/40)||!Array.isArray(rows)||!rows.length||rows.length>40||part*40+rows.length>total)return invalid();
  const batch=[],seen=new Set(),inserts=[],updates=[];
  for(const r of rows){
   if(importIssue(r)||r.status==='Granted'&&x.verified!==true)return invalid();
   const {name,email,phone,status,evidence,notes}=r,id=email.toLowerCase(),rev=crypto.randomUUID();
   if(seen.has(id))return invalid();seen.add(id);
   if(r.rev){
    if(!isOptOut(status)||!text(r.rev,80))return invalid();
    batch.push(sql("UPDATE studio_records SET data=json_set(data,'$.status',?,'$.evidence',?),actor=?,rev=? WHERE kind='crm' AND id=? AND rev=? AND json_extract(data,'$.status') NOT IN ('Declined','Withdrawn')",status,evidence,who,rev,id,r.rev));
    updates.push(rev)
   }else{
    batch.push(sql("INSERT OR IGNORE INTO studio_records SELECT 'crm',?,?,?,? WHERE ?!='Granted' OR NOT EXISTS(SELECT 1 FROM studio_consent WHERE contact=? AND status IN ('Declined','Withdrawn'))",id,JSON.stringify({name,email,phone,status,evidence,notes}),rev,who,status,id));
    inserts.push(rev)
   }
   batch.push(sql("INSERT INTO studio_consent SELECT ?,?,?,unixepoch(),? WHERE changes()=1",id,status,evidence,who))
  }
  const key=job+':'+part;
  batch.push(sql(`INSERT INTO studio_records SELECT 'crm-import',?,json_object('job',?,'file',?,'part',?,'parts',?,'total',?,'at',unixepoch(),'attempted',?,
    'added',(SELECT count(*) FROM studio_records WHERE kind='crm' AND rev IN (SELECT value FROM json_each(?))),
    'suppressed',(SELECT count(*) FROM studio_records WHERE kind='crm' AND rev IN (SELECT value FROM json_each(?)))),?,?`,key,job,file,part,parts,total,rows.length,JSON.stringify(inserts),JSON.stringify(updates),crypto.randomUUID(),who));
  await db.batch(batch);
  const counts=await sql("SELECT data FROM studio_records WHERE kind='crm-import' AND id=?",key).first();
  return json(JSON.parse(counts.data))
 }
 if(op==='crm'){
  if(!Array.isArray(x.rows)||!x.rows.length||x.rows.length>40)return invalid();
  const batch=[];
  for(const r of x.rows){
   const {name,email,phone='',status='Unknown',evidence='',notes=''}=r;
   if(!text(name,150)||!name.trim()||!text(email,254)||!/^\S+@\S+\.\S+$/.test(email)||!text(phone,50)||!text(notes,2000)||!text(evidence,500)||!['Unknown','Granted','Declined','Withdrawn'].includes(status)||status==='Granted'&&!evidence.trim())return invalid();
   const id=email.toLowerCase(),rev=crypto.randomUUID();
   batch.push(sql("INSERT INTO studio_records VALUES('crm',?,?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=json_patch(studio_records.data,excluded.data),rev=excluded.rev,actor=excluded.actor WHERE rev=?",id,JSON.stringify({name,email,phone,status,evidence,notes}),rev,who,r.rev||''));
   batch.push(sql("INSERT INTO studio_consent SELECT ?,?,?,unixepoch(),? WHERE changes()=1",id,status,evidence,who))
  }
  const out=await db.batch(batch);return json({saved:out.filter((r,i)=>i%2===0&&r.meta.changes).length})
 }
 return invalid()
}
