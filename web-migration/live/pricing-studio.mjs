// Shared client/server arithmetic. Unit prices, discount amounts and totals are integer pence.
export function priceStudio(q){
 const ok=(x,message='Check pricing values')=>{if(!x)throw Error(message)};
 const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
 ok(int(q.guests,1,10000)&&Array.isArray(q.items)&&q.items.length>0&&q.items.length<=60);
 ok(int(q.discount,0,q.percent?10000:999999999)&&typeof q.percent==='boolean');
 let net=0,taxBase=0;
 const sums=[0,0,0,0],parts=[];
 for(const a of q.items){
  ok(int(a.group,0,3)&&int(a.qty,1,a.unit==='guest'?q.guests:100000)&&int(a.price,0,999999999)&&int(a.tax,0,10000)&&typeof a.inc==='boolean'&&typeof a.included==='boolean');
  ok(typeof a.name==='string'&&a.name.trim()&&a.name.length<=90&&typeof a.unit==='string'&&['guest','fixed','hour','room','item','trip','counter','session'].includes(a.unit)&&typeof a.info==='string'&&a.info.length<=150);
  ok(a.unit!=='fixed'||a.qty===1);
  const raw=a.included?0:a.qty*a.price;
  ok(raw<1e9);
  const n=a.inc?Math.round(raw*10000/(10000+a.tax)):raw;
  const tax=a.inc?raw-n:Math.round(n*a.tax/10000);
  net+=n;taxBase+=tax;sums[a.group]+=n;parts.push(n)
 }
 const off=q.percent?net-Math.round(net*(10000-q.discount)/10000):q.discount;
 ok(off<=net,'Discount exceeds the net amount');
 const vat=q.percent?Math.round((net+taxBase)*(10000-q.discount)/10000)-(net-off):net?Math.round(taxBase*(net-off)/net):0;
 const total=net-off+vat;
 ok(total<1e9);
 return {net,off,vat,total,parts,sums,saving:net+taxBase-total}
}
export function studioLine(q,venue,compute=priceStudio){
 const {total}=compute(q);
 return {category:'Venue',title:'Venue package · '+venue,basis:'Fixed',qty:1,price:total,extra:false,description:q.items.map(a=>a.name+' · '+a.qty+' '+a.unit+(a.included?' · Included':'')+(a.info?' · '+a.info:'')).join('\n')}
}
export function checkStudio(q,d,check){
 let line;
 try{line=studioLine(q,d.venue)}catch(e){check(false,e.message)}
 const matches=d.lines.filter(l=>!l.extra&&l.title===line.title);
 check(q.venueId===String(d.venueId)&&q.guests===Math.max(...d.sessions.map(a=>a.pax)),'Reopen Pricing Studio to match venue and guest count');
 check(matches.length===1&&matches[0].qty===1&&matches[0].price===line.price&&matches[0].category==='Venue'&&matches[0].description===line.description,'Apply the package again in Pricing Studio');
 d.studio={venueId:q.venueId,guests:q.guests,discount:q.discount,percent:q.percent,items:q.items.map(({name,unit,group,info,price,qty,inc,tax,included,linked})=>({name,unit,group,info,price,qty,inc,tax,included,linked:!!linked}))};
 const result=priceStudio(d.studio);
 d.packageSummary={net:result.net-result.off,vat:result.vat,total:line.price,items:d.studio.items.map(a=>({name:a.name,qty:a.qty,unit:a.unit,included:a.included,info:a.info}))}
}
export function validateLibrary(rows,check){
 check(Array.isArray(rows)&&rows.length<=80,'Check the rate library');
 const keys=new Set();
 return rows.map(({name,unit,group,info,price,inc,tax,cost})=>{
  check(Number.isSafeInteger(cost)&&cost>=0&&cost<1e9,'Check internal cost');
  check(typeof name==='string'&&name.trim()&&name.trim().toLowerCase()!=='venue rate','Choose a unique item name other than Venue rate');
  name=name.trim();
  const key=group+'|'+name.toLowerCase();
  check(!keys.has(key),'Duplicate rate in the same category');
  keys.add(key);
  const item={name,unit,group,info,price,inc,tax,cost};
  try{priceStudio({guests:1,discount:0,percent:false,items:[{...item,included:false,qty:1}]})}catch{check(false,'Check the library entry')}
  return item
 })
}
