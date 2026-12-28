// Only setup metadata is versioned. The single sealed credential is replaced or removed in the same transaction.
const bytes=new TextEncoder();
const encode=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const decode=s=>Uint8Array.from(atob(s),v=>v.charCodeAt(0));
export const keyReady=key=>typeof key==='string'&&/^[a-f0-9]{64}$/.test(key);
const origins=new Set(['https://ragasaan.com','https://www.ragasaan.com']);
const modes=new Set(['WordPress','Custom']);
async function verify(config,login,secret,check){
 const wp=config.platform==='WordPress';
 const endpoint=wp?'/wp-json/wp/v2/users/me?_fields=id':'/api/raga/connection';
 const auth=wp?'Basic '+encode(bytes.encode(login+':'+secret)):'Bearer '+secret;
 let response,data;
 try{
  response=await fetch(config.url+endpoint,{method:'GET',headers:{Authorization:auth,Accept:'application/json','Cache-Control':'no-store'},redirect:'manual',signal:AbortSignal.timeout(8000),cache:'no-store'});
  if(response.status===200&&/^application\/json\b/i.test(response.headers.get('content-type')||'')){
   data=await response.json()
  }
 }catch{}
 check(response?.status!==401&&response?.status!==403,'Access refused. Check the application password or API token and its permissions.');
 check(!(response?.status>=300&&response.status<400),'The site redirected. Select the final website address and try again.');
 check(response?.status===200&&(wp?Number.isSafeInteger(data?.id)&&data.id>0:data?.authenticated===true),'Could not verify access. Check the platform and website endpoint. No changes saved.')
}
export async function configureWebsite({db,sql,check,x,now,actor,config,setup,key}){
 check(Number.isSafeInteger(x.rev)&&x.rev===(setup?.rev||0),'Settings changed. Refresh before saving.',409);
 const mode=x.mode||'settings',at=now();
 check(['settings','save','activate','disconnect','test'].includes(mode),'Unknown connection action');
 const next={...config};
 let sealed,action='Settings';
 if(mode==='disconnect'){
  Object.assign(next,{saved:false,active:false,verifiedAt:''});
  action='Disconnected · credentials removed';sealed=null
 }else{
  let u;try{u=new URL(x.url)}catch{}
  check(u&&origins.has(u.origin)&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash&&['Unknown','WordPress','Custom','Other'].includes(x.platform),'Use https://ragasaan.com or https://www.ragasaan.com without credentials or paths.');
  check(!config.saved||config.url===u.origin&&x.platform===config.platform,'Disconnect before changing website or platform.');
  Object.assign(next,{url:u.origin,platform:x.platform,prices:x.prices===true});
  if(mode==='settings')check(!x.secret&&!x.login,'Choose Save credentials or Save & activate.');
  else{
   check(modes.has(next.platform),'Select WordPress or Custom API.');
   check(keyReady(key),'Credential storage unavailable. Contact the administrator.',503);
   const cryptoKey=await crypto.subtle.importKey('raw',Uint8Array.from(key.match(/../g),s=>parseInt(s,16)),'AES-GCM',false,['encrypt','decrypt']);
   const params=iv=>({name:'AES-GCM',iv,additionalData:bytes.encode('raga-website-v1|'+next.url+'|'+next.platform)});
   const wp=next.platform==='WordPress';
   let secret=x.secret,login=wp?x.login:'';
   if(!secret&&config.saved){
    check(!login,'Enter both the new username and application password, or leave both blank.');
    try{
     const row=await sql('SELECT iv,value FROM sales_web_credentials WHERE id=1').first();
     const plain=await crypto.subtle.decrypt(params(decode(row.iv)),cryptoKey,decode(row.value));
     ({secret,login}=JSON.parse(new TextDecoder().decode(plain)))
    }catch{check(false,'Saved access is unavailable. Replace the credentials or disconnect.')}
   }
   check(typeof secret==='string'&&secret.length<=2048,'Enter a website credential.');
   if(wp){
    check(typeof login==='string'&&/^[^:\x00-\x1f\x7f]{1,120}$/.test(login)&&login.trim(),'Enter a WordPress username.');
    login=login.trim();secret=secret.replaceAll(' ','');
    check(/^[A-Za-z0-9]{24}$/.test(secret),'Use the 24-character WordPress application password, not your account password.')
   }else check(/^[A-Za-z0-9._~+/=-]{12,2048}$/.test(secret),'Enter a valid website API token.');
   if(mode==='test'||mode==='activate')await verify(next,login,secret,check);
   if(mode==='test')return {ok:true,verified:true};
   const iv=crypto.getRandomValues(new Uint8Array(12));
   sealed={iv:encode(iv),value:encode(await crypto.subtle.encrypt(params(iv),cryptoKey,bytes.encode(JSON.stringify({login,secret}))))};
   Object.assign(next,{saved:true,active:mode==='activate',verifiedAt:mode==='activate'?at:''});
   action=next.active?'Website access verified and activated':'Credentials saved · offline'
  }
 }
 next.activity=action;
 const batch=[sql("INSERT INTO sales_web_versions SELECT 'setup',?,?,?,? WHERE (SELECT coalesce(max(rev),0) FROM sales_web_versions WHERE key='setup')=?",x.rev+1,actor,at,JSON.stringify(next),x.rev),
  sql("SELECT CASE WHEN changes()=1 THEN 1 ELSE json('conflict') END")];
 if(sealed!==undefined){
  await db.prepare('CREATE TABLE IF NOT EXISTS sales_web_credentials(id INTEGER PRIMARY KEY CHECK(id=1),iv TEXT NOT NULL,value TEXT NOT NULL)').run();
  batch.push(sealed?sql('INSERT OR REPLACE INTO sales_web_credentials VALUES(1,?,?)',sealed.iv,sealed.value):sql('DELETE FROM sales_web_credentials WHERE id=1'))
 }
 try{await db.batch(batch)}catch{check(false,'Could not save. Reload settings and try again.',409)}
 return {ok:true,enabled:!!next.active,rev:x.rev+1}
}
