// Internal only. No outbound transport, public routes or credentials.
const initial={url:'https://ragasaan.com',platform:'Unknown',prices:false};
const platforms=['Unknown','WordPress','Custom','Other'];
export async function website({db,sql,all,check,actor,admin,sales,x,now,str,catalogue,settings}){
 check(sales,'Sales access required',403);
 const action=x.action;
 check(action==='webCards'||admin,'Admin only',403);
 check(!x.enabled&&!x.publish,'Website connection is locked',403);
 await db.prepare("CREATE TABLE IF NOT EXISTS sales_web_versions(key TEXT,rev INTEGER,actor TEXT,stamp TEXT,data TEXT,PRIMARY KEY(key,rev))").run();
 const read=async key=>await sql('SELECT rev,data FROM sales_web_versions WHERE key=? ORDER BY rev DESC LIMIT 1',key).first();
 const setup=await read('setup'),config=setup?JSON.parse(setup.data):initial;
 const save=async(key,data)=>{
  check(Number.isSafeInteger(x.rev)&&x.rev>=0,'Missing revision');
  const r=await sql('INSERT OR IGNORE INTO sales_web_versions SELECT ?,?,?,?,? WHERE (SELECT coalesce(max(rev),0) FROM sales_web_versions WHERE key=?)=?',key,x.rev+1,actor,now(),JSON.stringify(data),key,x.rev).run();
  check(r.meta.changes,'Changed by another editor. Refresh before saving.',409);
  return {ok:true,enabled:false,rev:x.rev+1}
 };
 if(action==='webSettings'){
  const history=await all("SELECT v.stamp,v.rev,coalesce(u.username,'Admin') editor,CASE WHEN v.key='setup' THEN 'Settings' ELSE json_extract(v.data,'$.name') || ' · ' || json_extract(v.data,'$.state') END label FROM sales_web_versions v LEFT JOIN auth_users u ON u.id=v.actor ORDER BY v.rowid DESC LIMIT 30");
  return {ok:true,enabled:false,config,history,rev:setup?.rev||0}
 }
 if(action==='webConfigure'){
  let u;try{u=new URL(str(x.url,250))}catch{}
  check(u?.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname==='/'&&platforms.includes(x.platform),'Use an HTTPS site address without paths or credentials');
  return save('setup',{url:u.origin,platform:x.platform,prices:x.prices===true})
 }
 const rows=await all("SELECT key,rev,data FROM sales_web_versions v WHERE key!='setup' AND rev=(SELECT max(rev) FROM sales_web_versions WHERE key=v.key)");
 const cards=rows.map(r=>({...JSON.parse(r.data),id:r.key,rev:r.rev}));

 const {packages,dishes}=await catalogue(db);
 const bundles=(await settings(db)).config.bundles||[];
 const photos=await all("SELECT g.id,g.description FROM sales_gallery g JOIN proposal_media_info i ON i.id=g.id WHERE i.archived=0 AND i.kind='image' ORDER BY g.rowid DESC");
 function content(c){
  const sections=[];
  if(c.kind==='Drinks'){
   const p=packages.find(p=>p.id===c.source);
   if(!p)return null;
   for(const g of p.groups)sections.push({title:g.name+(g.optional?' · optional':'')+(g.limit&&!g.fixed&&!g.unrestricted?' · choose up to '+g.limit:''),items:g.choices.map(i=>i.label)});
   if(!sections.length)sections.push({title:p.name,items:[]})
  }else{
   const b=bundles.find(b=>b.id===c.source);
   if(c.source&&!b)return null;
   for(const p of b?.menu?.plans||[])for(const t of p.courses)sections.push({title:t.course,limit:t.limit||0,items:[]});
   for(const item of c.food){
    const d=dishes.find(v=>String(v.id)===item.id);
    if(!d)return null;
    let group=sections.find(s=>s.title===item.course);
    if(!group){group={title:item.course,items:[]};sections.push(group)}
    const info=[d.dietary==='vegan'?'VG':d.dietary==='vegetarian'?'V':'',d.declared?.length?'Contains '+d.declared.join(', '):'',d.may?.length?'May contain '+d.may.join(', '):''].filter(Boolean);
    group.items.push([d.name,...info].join(' · '))
   }
  }
  return sections.length&&(!c.photo||photos.some(p=>p.id===c.photo))?sections:null
 }
 if(action==='webCards'){
  const list=[];
  for(const c of cards){
   if(c.state==='Archived'||(!admin&&c.state!=='Approved'))continue;
   const sections=content(c),stale=!sections||JSON.stringify(sections)!==JSON.stringify(c.sections);
   if(stale&&!admin)continue;
   list.push({...c,sections:sections||[],stale,price:admin||config.prices?c.price:null})
  }
  if(x.choices)return {ok:true,choices:list.filter(c=>!c.stale&&c.state==='Approved').map(({id,name,kind})=>({id,name,kind}))};
  return {ok:true,enabled:false,prices:config.prices,cards:list.sort((a,b)=>a.order-b.order||a.name.localeCompare(b.name))}
 }
 const id=str(x.key,40)||crypto.randomUUID(),old=cards.find(c=>c.id===id);
 check(!x.key||old,'Unknown card');
 if(action==='webArchive'){check(old);return save(id,{...old,state:'Archived'})}
 const {kind}=x;
 check(['Food','Drinks'].includes(kind)&&['Draft','Approved'].includes(x.state),'Check type and approval');
 const name=str(x.name,80),source=str(x.source,100),photo=str(x.photo,40);
 check(name&&!cards.some(c=>c.id!==id&&c.kind===kind&&c.state!=='Archived'&&c.name.toLowerCase()===name.toLowerCase()),'Enter a unique card name');
 const number=(n,max)=>{check(Number.isSafeInteger(n)&&n>=0&&n<=max,'Check price, order and guest numbers');return n};
 check(Array.isArray(x.food)&&x.food.length<=100,'Choose up to 100 dishes');
 const food=kind==='Food'?x.food.map(i=>({id:str(i.id,150),course:str(i.course,60)})):[];
 check(food.every(i=>i.course&&i.id)&&new Set(food.map(i=>i.id)).size===food.length,'Check courses and duplicate dishes');
 const card={name,kind,source,photo,food,state:x.state,description:str(x.description,1200),price:x.price==null?null:number(x.price,99999999),minimum:number(x.minimum,100000),order:number(x.order,9999)};
 card.sections=content(card);
 check(card.sections,'Select an available package or dishes and check your image');
 return save(id,card)
}
