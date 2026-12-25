import {sendConnectedGmail} from './email-accounts.mjs';
import {validStagingOrigin} from './public/menu-staging-origin.mjs';

export const labels=['Progress','Days to go','Signature','Payments','Food menu','Drinks package','Guest numbers','Documents','Book an appointment','Gallery','Payment schedule','Terms & conditions','Print / save PDF','Your event','Your sales executive','Venue & contact','Event package','Menu & package choices','Sign this proposal','Full name as signature','Email on proposal','Send choices to Sales','Choose','Choose package','Load available choices','Browse the food menu & drinks packages','Compare packages','Confirm guest numbers','Outstanding','Back to proposal'];
const campaigns=['Acceptance','Payment','Overdue','Food menu','Drinks package','Guest numbers'];
export const defaults={
 paymentLink:'',terms:'',payment:'Please pay each instalment by the date shown in your payment schedule. Use the bank details supplied by your sales executive and include your booking reference.',intro:'At Ragasaan, we bring Indian wedding catering, event planning and décor together across London and the UK. From the mandap to the last course, our team works with you to shape the celebration around your guests, traditions and tastes.',booking:'',social:{Instagram:'',Facebook:'',YouTube:'',TikTok:'',LinkedIn:'',Website:''},theme:'Gold outline',
 features:{gallery:true,autoGallery:true,progress:true,countdown:true,comparison:true,appointments:true,documents:true,activity:true,languages:true,social:true},
 translations:[{name:'हिन्दी',code:'hi',words:'प्रगति|शेष दिन|हस्ताक्षर|भुगतान|भोजन मेनू|पेय पैकेज|अतिथियों की संख्या|दस्तावेज़|मुलाकात बुक करें|गैलरी|भुगतान अनुसूची|नियम और शर्तें|प्रिंट करें / PDF सहेजें|आपका कार्यक्रम|आपका बिक्री प्रतिनिधि|स्थान और संपर्क|कार्यक्रम पैकेज|मेनू और पैकेज विकल्प|प्रस्ताव पर हस्ताक्षर करें|पूरा नाम|प्रस्ताव का ईमेल|चयन भेजें|चुनें|पैकेज चुनें|उपलब्ध विकल्प देखें|भोजन और पेय के विकल्प देखें|पैकेज की तुलना करें|अतिथियों की संख्या की पुष्टि करें|बकाया|प्रस्ताव पर वापस जाएँ'.split('|')}],
 plan:[['Booking deposit',25,0],['Second instalment',37.5,90],['Final balance',37.5,14]].map(([name,percent,days],i)=>({name,percent,days,booking:i===0})),
 enabled:false,hour:10,escalate:true,validDays:14,
 rules:campaigns.map((name,i)=>({name,on:true,days:['3,7','7,1,0','3,7','14,7,2','14,7,2','7,2'][i],lead:[0,0,0,28,28,14][i],subject:name+' reminder · {event}',body:'Hello {client},\n\n'+['Please review the proposal shared on {date}.','Your instalment of {amount} is due on {date}.','Your payment of {amount} was due on {date}.','Please choose your food menu by {date}.','Please choose your drinks package by {date}.','Please confirm guest numbers by {date}.'][i]+'\n\n{link}\nUse your separate access code.\n\n{planner} · Ragasaan'}))
};
export const localDay=t=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(t);
export const shift=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10);
const requireValue=(v,msg='Invalid proposal settings')=>{if(!v)throw Object.assign(Error(msg),{status:422})};
const int=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max;
const string=(v,max)=>typeof v==='string'&&v.length<=max;
const link=v=>{if(!v)return v==='';try{const u=new URL(v);return string(v,1000)&&u.protocol==='https:'&&!u.username&&!u.password}catch{return false}};
export function validate(c){
 requireValue(c&&JSON.stringify(c).length<96000&&string(c.terms,18000)&&string(c.payment,5000)&&string(c.intro,3000));
 requireValue(!c.paymentLink||link(c.paymentLink)&&!/(?:^|\.)stripe\.(com|network)$|(?:^|\.)stripe\.link$|(?:^|\.)link\.com$/i.test(new URL(c.paymentLink).hostname.replace(/\.$/,'')),'Use an approved HTTPS payment link. Stripe is disabled.');
 requireValue(link(c.booking)&&Object.keys(defaults.social).every(k=>link(c.social?.[k]))&&Object.keys(c.social).length===6,'Use valid HTTPS links');
 requireValue(['Gold outline','Dark teal','Simple text'].includes(c.theme)&&Object.keys(defaults.features).every(k=>typeof c.features?.[k]==='boolean'));
 requireValue(Array.isArray(c.plan)&&c.plan.length&&c.plan.length<=20&&c.plan.every(v=>string(v.name,100)&&v.name.trim()&&typeof v.booking==='boolean'&&int(v.days,730)&&Number.isFinite(v.percent)&&v.percent>0)&&Math.abs(c.plan.reduce((n,v)=>n+v.percent,0)-100)<0.00001,'Milestones must total 100%');
 requireValue(int(c.hour,23)&&int(c.validDays,365)&&c.validDays>0&&typeof c.enabled==='boolean'&&typeof c.escalate==='boolean');
 requireValue(Array.isArray(c.rules)&&c.rules.length===6&&c.rules.every((r,i)=>r.name===campaigns[i]&&typeof r.on==='boolean'&&int(r.lead,730)&&string(r.days,100)&&/^\d{1,3}( *, *\d{1,3})*$/.test(r.days)&&string(r.subject,180)&&r.subject.trim()&&!/[\r\n]/.test(r.subject)&&string(r.body,4000)&&r.body.trim()),'Check reminder days and templates');
 requireValue(Array.isArray(c.translations)&&c.translations.length<=8&&c.translations.every(t=>string(t.name,60)&&t.name.trim()&&/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(t.code)&&Array.isArray(t.words)&&t.words.length===labels.length&&t.words.every(w=>string(w,160))),'Check languages and translations');
 if(c.layout){
  const v=c.layout;
  requireValue(['Teal','Champagne','Ink'].includes(v.palette)&&string(v.heading,120)&&string(v.inclusions,1600)&&typeof v.printPhotos==='boolean'&&['Venue','Cover photo'].includes(v.cover)&&Array.isArray(v.order)&&v.order.slice().sort().join('|')==='Gallery|Menu|Schedule|Services'&&v.order.length===4,'Check the proposal template');
 }
 return c;
}
export async function settings(db){
 const row=await db.prepare('SELECT version,config FROM sales_settings ORDER BY version DESC LIMIT 1').bind().first();
 return row?{version:row.version,config:JSON.parse(row.config)}:{version:0,config:structuredClone(defaults)};
}
export function clientConfig({layout,features,social,theme,booking,translations}){
 return {...(layout?{layout}:{}),features,social:features.social?social:{},theme,booking:features.appointments?booking:'',translations:features.languages?translations:[]};
}
export function completion(d){
 const picks=(d.requests||[]).flatMap(q=>q.selections||[]);
 return [!!d.signature,false,false,picks.some(v=>!v.items),picks.some(v=>v.items),!!d.guests||!!d.guestCounts?.length];
}
export function dueJobs(row,c,today){
 const d=JSON.parse(row.data),done=completion(d),jobs=[];
 if(!d.inviteToken||!d.sharedDay||d.pause||d.date<today||row.stage==='Releasing')return jobs;
 let balance=row.paid||0;
 const schedule=[...d.schedule,...(d.requests||[]).filter(q=>q.quote?.status==='accepted').map(q=>q.quote)];
 const next=schedule.find(v=>{if(balance<v.amount)return true;balance-=v.amount;return false});
 for(const [i,r] of c.rules.entries()){
  if(!r.on||done[i]||d.muted?.includes(i)||(!i&&row.stage==='Changes requested')||((i===1||i===2)&&(!d.signature||!next)))continue;
  const date=i===0?d.sharedDay:i<3?next.due:d.deadlines?.[i]||shift(d.date,-r.lead);
  const delta=(Date.parse(today)-Date.parse(date))/86400000*(i===0||i===2?1:-1);
  if(r.days.split(',').map(Number).includes(delta))jobs.push({r,date,amount:i===1||i===2?next.amount-balance:0,escalate:c.escalate&&(i===2||delta===Math.max(...r.days.split(',').map(Number))&&i===0||i>=3&&delta===Math.min(...r.days.split(',').map(Number)))});
 }
 return jobs;
}
export function merge(text,values){return text.replace(/\{(client|event|amount|date|planner|link)\}/g,(_,k)=>values[k]||'')}
export async function runSalesReminders(env,when=new Date(),send=sendConnectedGmail){
 const origin=env.MENU_STAGING_ORIGIN;
 if(env.SALES_REMINDERS!=='yes'||!validStagingOrigin(origin)||env.MENU_STAGING_ENABLED!=='yes'||env.MENU_CLIENT_REVIEW_ENABLED!=='yes')return;
 const db=env.DB,{config:c,version}=await settings(db);
 if(!c.enabled||Number(new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Europe/London'}).format(when))<c.hour)return;
 const day=localDay(when),stamp=when.toISOString();
 const sql=(q,...a)=>db.prepare(q).bind(...a);
 const rows=(await sql('SELECT id,rev,data,stage,expires,(SELECT sum(amount) FROM sales_receipts WHERE case_id=sales_cases.id) paid FROM sales_cases WHERE invitation IS NOT NULL AND expires>?',stamp).all()).results;
 for(const row of rows){
  const d=JSON.parse(row.data);
  for(const {r,date,amount,escalate} of dueJobs(row,c,day)){
   const vars={client:d.client,event:d.title,amount:(amount/100).toLocaleString('en-GB',{style:'currency',currency:'GBP'}),date,planner:d.profile.display_name,link:origin+'/proposal#'+row.id+'/'+d.inviteToken};
   async function deliver(kind,to,subject,body){
    const key=[row.id,kind,day];
    const claim=await sql("INSERT OR IGNORE INTO sales_delivery SELECT ?,?,?,?,'Pending' WHERE EXISTS(SELECT 1 FROM sales_cases WHERE id=? AND rev=? AND invitation IS NOT NULL AND expires>? AND coalesce((SELECT sum(amount) FROM sales_receipts WHERE case_id=sales_cases.id),0)=?) AND (SELECT max(version) FROM sales_settings)=?",...key,stamp,row.id,row.rev,stamp,row.paid||0,version).run();
    if(!claim.meta.changes)return;
    let state='Submitted';
    try{
     if(!/^[^\s,;<>@]+@[^\s,;<>@]+\.[^\s,;<>@]+$/.test(to)||/[\r\n]/.test(subject))throw Error();
     await send(env,{to,subject,body,cc:'',replyTo:''});
    }catch{state='Failed'}
    await sql('UPDATE sales_delivery SET state=? WHERE case_id=? AND campaign=? AND day=?',state,...key).run();
    return state;
   }
   const result=await deliver(r.name,d.email,merge(r.subject,vars),merge(r.body,vars));
   if(result&&(escalate||result==='Failed'))await deliver(r.name+' · Sales',d.profile.email,'Proposal follow-up · '+r.name,d.title+' · '+result+' · Review in Sales: '+origin+'/api/sales');
  }
 }
}
