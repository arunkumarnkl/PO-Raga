import {salesFollowupReminders} from './followup-calendar.mjs';
import {customerCRM} from './customer-crm.mjs';
import {followupKeys,readFollowups,writeFollowup} from "./followup-calendar.mjs";
import {BAR_SERVICE_MODES} from "./public/alcohol-staff-logistics.mjs";
import {policyList,validatePolicies,POLICY_SECTIONS} from "./policy-library.mjs";
import {readBeerKegs,publicBeerKegs,validateBeerOrder,beerMenuProjection,validateBeerRequests} from "./beer-keg-catalog.mjs";
import {wineState,wineCard,releasedWines,validateWineSelection} from "./wine-list.mjs";
import {allowPortal,newPortalPin,portalProof,portalInstructions} from './portal-access.mjs';
import {website} from './website-cards.mjs';
import {checkStudio,validateLibrary} from './pricing-studio.mjs';
import {pipelineTools} from './sales-pipeline.mjs';
import {mapOffers,prepareSetups,pendingNotes,planningSessions} from './sales-menu-extras.mjs';
import {planningMeals} from './planning-meals.mjs';
import {tastings} from './tastings.mjs';
import {notifyRelease} from './sales-release-mail.mjs';
import {applyUpdate,mealRows,planWrites} from './sales-updates.mjs';
import {staffCharge,roles,snapshotHospitality,operationalNotes} from './sales-hospitality.mjs';
import {proposalReview,clientReviewPage} from './menu-client-review.mjs';
import {clientCollaborationEnabled,eventArtworkStorageEnabled} from './public/menu-staging-origin.mjs';
import {charges,bases,quantityFor} from './sales-costs.mjs';
import {validServiceCatalogue,normalizeSessionService,requiresCourseSelection,courseNames} from './public/session-service.mjs';
async function proposalServices(db){
 const row=await db.prepare('SELECT options FROM ops_session_service_catalogue WHERE singleton=1').first();
 const services=JSON.parse(row.options);
 check(validServiceCatalogue(services),'Check Event Sheet services');
 return services;
}
import {manageVideo} from './proposal-video.mjs';
import {knownEventType} from './public/event-sheet-templates.mjs';
import {PRODUCTION_ORIGIN} from './public/menu-staging-origin.mjs';
import {settings,validate,clientConfig,localDay,completion} from './sales-studio.mjs';
function reminders(x,d){
 d.pause=x.pause===true;
 d.muted=list(x.muted||[],6).filter(i=>Number.isInteger(i)&&i>=0&&i<6);
 d.deadlines={};
 for(const i of [3,4,5])if(x.deadlines?.[i]){
  check(date(x.deadlines[i])<=d.date,'Selection deadlines must be on or before the event');d.deadlines[i]=x.deadlines[i];
 }
}
import {clientCatalogue} from "./menu-client-selection.mjs";
import {packageMaster,packageOptions,addRecipeChoices} from "./drinks-package-api.mjs";
import {packageProjection} from "./public/drinks-package-master.mjs";
export async function catalogue(db,showRates=false){
 const [dishes,master,opts]=await Promise.all([clientCatalogue(db,true),packageMaster(db),packageOptions(db)]);
 return {services:await proposalServices(db),dishes:dishes.filter(d=>!d.pending),packages:packageProjection(addRecipeChoices(structuredClone(master.packages),opts),showRates),revision:master.revision};
}
import {proposalCode} from './event-identity.mjs';
import {readBook,publicBook,decide,append} from './account-book.mjs';
import {salesPage} from './sales-page.mjs';
// Read only approved, separately quoted drinks charges for this linked proposal.
async function linkedDrinksLogistics(db,eventId,planningIds){
 const ids=[...new Set([eventId,...(Array.isArray(planningIds)?planningIds:[])].filter(x=>typeof x==="string"&&/^[a-z0-9][a-z0-9-]{0,63}$/i.test(x)))];
 if(!ids.length)return [];
 const row=await db.prepare("SELECT payload FROM weekly_planning_state WHERE singleton=1").bind().first();
 const events=JSON.parse(row?.payload||"{}").events||[];
 return events.filter(e=>ids.includes(e.id)&&e.approvedDrinksPackages?.staffLogistics).map(e=>{
  const q=e.approvedDrinksPackages.staffLogistics;
  return {eventNo:e.no||e.id,lines:q.lines.map(({label,scope,quantity,ratePence,netPence,vatPence,grossPence})=>({label,scope,quantity,ratePence,netPence,vatPence,grossPence})),note:q.settings.sessionNote,netPence:q.netPence,vatPence:q.vatPence,grossPence:q.grossPence};
 });
}
async function linkedBarService(db,row,document){
 const ids=[...new Set([row.event_id,...(Array.isArray(document.planningIds)?document.planningIds:[])].filter(Boolean))];
 if(!ids.length)return [];
 const plan=await db.prepare("SELECT payload,revision FROM weekly_planning_state WHERE singleton=1").bind().first();
 const events=JSON.parse(plan?.payload||"{}").events||[];
 const rows=await db.prepare("SELECT event_id FROM ops_drinks_commercial WHERE status<>'Cancelled' AND event_id IN (SELECT value FROM json_each(?)) UNION SELECT event_id FROM ops_event_sheet WHERE (status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL) AND event_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids),JSON.stringify(ids)).all();
 const locked=new Set((rows.results||[]).map(r=>r.event_id));
 return events.filter(e=>ids.includes(e.id)).map(e=>({eventId:e.id,eventNo:e.no||e.id,revision:plan.revision,mode:e.barCocktailMode||e.approvedDrinksPackages?.staffLogistics?.cocktailMode||"",locked:locked.has(e.id)||!!e.approvedDrinksPackages,hasReception:(e.sessions||[]).some(s=>s.name==="Reception"),hasDinner:(e.sessions||[]).some(s=>s.name==="Dinner")}));
}
const now=()=>new Date().toISOString(),uuid=()=>crypto.randomUUID();
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v))),n=>n.toString(16).padStart(2,'0')).join('');
const res=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store, private'}});
function check(ok,msg='Check the details',status=422){if(!ok)throw Object.assign(Error(msg),{status})}
const str=(v,n=160)=>{check(!v||typeof v==='string'&&v.length<=n,'Check field length');return (v||'').trim()};
const date=v=>{check(/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().startsWith(v),'Check dates');return v};
const money=v=>{check(Number.isSafeInteger(v)&&v>=0&&v<1e9,'Check amount');return v};
const list=(v,n=80)=>{check(Array.isArray(v)&&v.length<=n);return v};
export const total=d=>(d.functions||[]).reduce((n,f)=>n+f.price,0)+d.lines.reduce((n,l)=>n+(l.extra?0:l.price*l.qty),0);
export function clean(x,opts,profile){
 const venue=opts.venues.find(v=>v.id===x.venueId);
 const d={title:str(x.title,100),client:str(x.client),email:str(x.email),phone:str(x.phone),date:x.date?date(x.date):'',type:opts.eventTypes.includes(x.type)?x.type:'Other',venueId:venue?.id||'',venue:venue?.name||'',hall:str(x.hall,65),venueContact:str(x.venueContact,500),address:str(x.address,500),intro:str(x.intro,3000),terms:str(x.terms,18000),follow:str(x.follow,10),notes:str(x.notes,3000),profile,media:list(x.media,12).map(i=>str(i,40))};
 if(['Royal Ballroom','Mayfair','Garden Terrace','Chef’s Table'].includes(x.theme))d.theme=x.theme;
 if(['Minimal','Detailed','All inclusive'].includes(x.breakdown))d.breakdown=x.breakdown;
 for(const k of ['brideName','groomName'])if(x[k])d[k]=str(x[k],90);
 if(x.hiddenMedia?.length)d.hiddenMedia=[...new Set(list(x.hiddenMedia,250).map(i=>str(i,40)))];
 if(x.draftOnly)check(!x.signature,'Draft cannot be signed');
 if(venue?.shortCode)d.shortCode=venue.shortCode;
 if(x.discountReason)d.discountReason=str(x.discountReason,400);
 if(x.lead){
  const l=x.lead;
  d.lead={};
  for(const key of ['status','source','referral','first','last','mobile','company','line1','line2','town','county','postcode','preference','venue1','venue2','venueTown','venueCounty','venuePostcode','secondFirst','secondLast','secondPhone','secondMobile','secondEmail','manager','caterer','typeId','originalStatus'])
   d.lead[key]=str(l[key],240);
  for(const key of ['brief','guestNotes','chef','allergens'])d.lead[key]=str(l[key],3000);
  for(const key of ['approx','dayAdults','dayChildren','eveningAdults','eveningChildren','budget'])
   if(l[key]!==undefined&&l[key]!=='')d.lead[key]=money(l[key]);
  d.lead.received=l.received?date(l.received):'';
  check(['','Enquiry','Provisional','Cancelled'].includes(d.lead.status),'Confirmation requires approval');
  check(!l.start||/^([01]\d|2[0-3]):[0-5]\d$/.test(l.start),'Check start time');
  d.lead.start=l.start||'';
 }
 if(!x.draftOnly)check(d.title&&d.client,'Enter event title and client');
 d.sessions=list(x.sessions,20).map(m=>({name:str(m.name,48),pax:money(m.pax),...(m.children!==undefined?{children:Math.min(money(m.children),money(m.pax))}:{}),...(m.drinksPax!=null?{drinksPax:money(m.drinksPax)}:{}),hall:str(m.hall,65),time:str(m.time,5)}));
 function charge(l,sessions){
  const basis=str(l.basis,40),kind=str(l.charge,60);
  check(!basis||bases.includes(basis),'Select a valid calculation basis');
  check(!kind||charges.some(c=>c[0]===kind),'Select a valid charge');
  const meal=basis==='Per guest'?str(l.meal,48):'';
  const qty=money(quantityFor({...l,meal},sessions)),price=money(l.price);
  check(x.draftOnly||basis!=='Per guest'||meal&&qty,'Select a meal with guests for per-guest pricing');
  money(qty*price);
  return {title:str(l.title),category:str(l.category),description:str(l.description,4000),qty,price,...(basis?{basis}:{}),...(kind?{charge:kind}:{}),...(meal?{meal}:{})};
 }
 d.lines=list(x.lines).map(l=>{
  const line={...charge(l,d.sessions),style:str(l.style),cuisine:str(l.cuisine),media:str(l.media,40),extra:l.extra===true};
  if(l.beerKegSku!==undefined){
   check(line.extra&&/^\d+$/.test(String(l.beerKegSku))&&[0,500,2000].includes(l.beerKegVat)&&line.qty>0&&line.qty<=10000,'Check the beer keg add-on');
   line.beerKegSku=String(l.beerKegSku);line.beerKegVat=l.beerKegVat;
  }
  return line
 });
 if(x.functions?.length){
  d.firstFunction=str(x.firstFunction,48);
  d.functions=list(x.functions,19).map(f=>{
   const v=opts.venues.find(v=>v.id===f.venueId);
   check(!f.time||/^([01]\d|2[0-3]):[0-5]\d$/.test(f.time),'Check function time');
   const items=list(f.charges??[],80).map(l=>charge(l,[{name:str(f.meal,48),pax:money(f.pax)}]));
   const price=money(items.length?items.reduce((sum,l)=>sum+l.qty*l.price,0):f.price);
   return {name:str(f.name,48),date:f.date?date(f.date):'',venueId:v?.id||'',venue:v?.name||'',address:v?.address||'',venueContact:v?.contact||'',hall:str(f.hall,65),time:f.time||'',meal:str(f.meal,48),pax:money(f.pax),description:str(f.description,4000),price,...(items.length?{charges:items}:{})}
  });
 }
 mapOffers(d,x.lines);
 d.schedule=list(x.schedule,20).map(r=>({name:str(r.name),due:x.draftOnly&&!r.due?'':date(r.due),amount:money(r.amount)}));
 money(total(d));reminders(x,d);
 snapshotHospitality(d,x,opts,check,str);
 d.payment=str(x.payment,5000);d.welcome=str(x.welcome,40);
 if(x.studio)checkStudio(x.studio,d,check);
 d.version=Number.isSafeInteger(x.version)?x.version:0;
 return d;
}
async function checkBeerKegLines(db,lines){
 if(!lines.some(l=>l.beerKegSku))return;
 const products=await readBeerKegs(db);
 for(const line of lines.filter(l=>l.beerKegSku)){
  const keg=products.find(k=>k.sku===line.beerKegSku&&k.status==='Ready');
  check(keg&&line.title==='Draught beer · '+keg.name&&line.price===Math.round(keg.salePence*(10000+line.beerKegVat)/10000),'Beer keg product or price changed. Review the add-on.',409);
 }
}
export function ready(d){
 try{validateBeerOrder(d.lines)}catch(e){check(false,e.message)}
 if(!d.signature)check(d.title&&d.client,'Enter event title and client');
 if(!d.signature)check(!d.lines.some(l=>l.charge==='Waste management'&&!l.price),'Set the waste management price before sharing');
 if(!d.signature)check(d.sessions.every(m=>planningMeals.includes(m.name))&&(d.functions||[]).every(f=>planningMeals.includes(f.meal)),'Choose a Planning meal session from the list for every function before sharing');
 check(d.date&&d.lead?.status!=='Cancelled','Set the event date and reopen cancelled enquiries before sharing');
 check(d.venue&&d.terms&&d.profile?.display_name&&d.email&&d.sessions.length&&d.sessions.every(m=>m.name&&m.pax&&m.pax<=100000)&&new Set(d.sessions.map(m=>m.name.toLowerCase())).size===d.sessions.length,'Complete the venue, terms, email, Sales profile and sessions');
 check(total(d)>0&&d.lines.every(l=>l.title&&l.qty&&(l.basis!=='Per guest'||l.meal)),'Complete package and quantities');
 if(d.functions?.length){
  check(d.firstFunction&&d.lines.some(l=>!l.extra&&l.price)&&d.functions.every((f,i)=>f.name&&f.date>(i?d.functions[i-1].date:d.date)&&f.venue&&f.meal&&f.pax&&f.pax<=100000&&f.price&&(!f.charges||f.charges.every(l=>l.title&&l.qty))),'Name the first function and enter a price, venue, meal and guests for each function in ascending date order');
 }
 check(d.schedule.every((r,i)=>r.name&&r.amount&&r.due&&(!i||r.due>=d.schedule[i-1].due))&&d.schedule.reduce((n,r)=>n+r.amount,0)===total(d),'Payment schedule must match the package total');
}
export function visible({wineRelease,wineSelection,wineRequested,hiddenMedia,studio,discountReason,staffBudget,planningIds,lead,approval,notes,follow,inviteToken,sharedDay,pause,muted,...d}){return d}
// Keep the original signed document immutable. Only project after signature verification.
export function clientCosts(data){
 const d=visible(data);
 if(!['Minimal','All inclusive'].includes(d.breakdown))return d;
 const minimal=d.breakdown==='Minimal';
 d.packageTotal=total(d);
 const groups=new Map();
 d.lines=d.lines.map(l=>{
  if(l.extra)return l;
  const {price,qty,basis,meal,...item}=l;
  const key=l.category||'Other';
  if(minimal)groups.set(key,(groups.get(key)||0)+price*qty);
  return item;
 });
 if(minimal)d.categoryTotals=[...groups];
 if(d.functions)d.functions=d.functions.map(({charges,price,...f})=>minimal?{...f,price}:f);
 return d;
}
function cleanDates(v,end){
 const out={};
 for(const key of ['tasting','menu','final']){
  if(!v?.[key])continue;
  out[key]=date(v[key]);check(!end||out[key]<=end,'Set milestones on or before the event');
 }
 check(!out.tasting||!out.menu||out.tasting<=out.menu,'Tasting should precede menu sign-off');
 check(!out.final||[out.tasting,out.menu].every(t=>!t||t<=out.final),'Check final confirmation date');
 return out;
}
function budget(v){
 const out={};
 for(const k of ['variable','fixed','vat']){
  if(v[k]===undefined||v[k]===null)continue;
  out[k]=money(v[k])
 }
 check((out.vat||0)<=10000,'Check VAT percentage');
 return out
}
async function tasting(db,d,input){
 if(!input?.length)return [];
 const seen=new Set(),menu=await catalogue(db);
 return list(input,40).map(v=>{
  const dish=menu.dishes.find(m=>m.id===v.id&&m.revision===v.revision&&m.recipeRevision===v.recipeRevision);
  check(dish&&!seen.has(v.id),'Refresh tasting choices');
  seen.add(v.id);
  check(Number.isInteger(v.score)&&v.score>=0&&v.score<=5&&typeof v.favourite==='boolean'&&(v.favourite||v.score),'Check tasting rating');
  return {id:dish.id,name:dish.name,score:v.score,favourite:v.favourite,revision:dish.revision,recipeRevision:dish.recipeRevision}
 })
}
export function supplements(d){
 return (d.requests||[]).flatMap(({quote:q})=>q?.status==='accepted'?[{name:q.description,due:q.due,amount:q.amount}]:[]);
}
export const payable=d=>total(d)+supplements(d).reduce((sum,r)=>sum+r.amount,0);
const mediaIds=d=>[d.welcome,...(d.media||[]),...(d.lines||[]).map(l=>l.media)].filter(Boolean);
const testKey=env=>/^(?:sk|rk|rkcs)_test_[a-zA-Z0-9]+$/.test(env.STRIPE_TEST_SECRET||'');
function verifyCheckout(c,id,amount){
 check(typeof c.id==='string'&&c.id.startsWith('cs_test_')&&c.currency==='gbp'&&c.client_reference_id===id&&c.amount_total===amount,'Payment does not match');
}
const hosted=c=>typeof c.url==='string'&&c.url.startsWith('https://checkout.stripe.com/');
export async function stripe(env,path,body,key){
 check(testKey(env),'Stripe test account not connected');
 const headers={Authorization:'Bearer '+env.STRIPE_TEST_SECRET};
 if(key)headers['Idempotency-Key']=key;
 const r=await fetch('https://api.stripe.com/v1/checkout/sessions'+path,{headers,method:body?'POST':'GET',body:body?new URLSearchParams(body):undefined});
 check(r.ok,'Stripe test session unavailable');const c=await r.json();check(c.livemode===false);return c;
}
export async function salesRoute(request,env,{session,options,create,profileFor,pipeline=false,accountsEnabled=false,brand=async()=>({})}={}){
 const {DB:db,EVENT_LOGOS:bucket}=env,url=new URL(request.url),client=!session,actor=client?'Client':session.id;
 const live=url.origin===PRODUCTION_ORIGIN;
 const mediaPrefix=live?'sales/production/':'sales/staging/';
 const sql=(q,...args)=>db.prepare(q).bind(...args),all=async(q,...args)=>(await sql(q,...args).all()).results;
 try{
  const linkedPortal=client&&clientCollaborationEnabled(url.origin,env);
  if(client&&request.method==='GET'&&url.searchParams.has('eventSheet')){
   check(linkedPortal,'Event portal unavailable',404);
   return clientReviewPage(request,true);
  }
  if(client&&request.method==='GET')return salesPage(true,live);
  const admin=session?.role==='Admin',finance=admin||!!session?.finance||session?.planningRole==='Finance';
  const profile=client?null:profileFor?await profileFor(db,actor):await sql('SELECT display_name,email,phone FROM sales_profiles WHERE account=? AND active=1',actor).first();
  const director=session?.planningRole==='GM',supervisor=pipeline&&(director||!!session?.generalManager),sales=admin||!!session?.generalManager||!!profile||supervisor;
  const manager=session?.planningRole==='OPM',planner=session?.planningRole==='Planner'&&!!session.planner_contact_id;
  const reviewer=manager||planner||admin;
  const costing=!client&&(finance||director);
  check(client||sales||finance||director||reviewer,'Sales access required',403);
  if(request.method==='GET'&&url.searchParams.has('draftPreview')){
   check(sales,'Sales access required',403);return salesPage(true,live,true)
  }
  if(request.method==='GET')return salesPage(false,live,false,pipeline&&url.searchParams.has('workspace'));
  check(request.method==='POST'&&request.headers.get('Origin')===url.origin,'Invalid origin',403);
  if(!client&&url.searchParams.has('upload')){
   check(sales&&bucket,'Gallery unavailable',403);
   const kind=request.headers.get('Content-Type'),id=uuid(),tag=k=>str(url.searchParams.get(k)),name=tag('description');
   check(name&&Number(request.headers.get('Content-Length'))>0&&Number(request.headers.get('Content-Length'))<=40000000,'Use a labelled file up to 40 MB');
   const bytes=await request.arrayBuffer(),a=new Uint8Array(bytes),prefix=(...seq)=>seq.every((n,i)=>a[i]===n);
   check(bytes.byteLength<=40000000&&({'image/jpeg':prefix(255,216,255),'image/png':prefix(137,80,78,71),'image/webp':String.fromCharCode(...a.slice(8,12))==='WEBP','video/mp4':String.fromCharCode(...a.slice(4,8))==='ftyp','video/webm':prefix(26,69,223,163)})[kind],'File format mismatch');
   const tags=['venue','cuisine','style','course'].map(tag);
   await bucket.put(mediaPrefix+id,bytes,{httpMetadata:{contentType:kind}});
   try{
    const insert=sql('INSERT INTO sales_gallery VALUES(?,?,?,?,?,?,?)',id,name,...tags,actor);
    if(accountsEnabled){
     const focus=tag('focus')||'Centre',replace=tag('replace');
     check(['Top','Centre','Bottom','Left','Right'].includes(focus));
     check(!replace||admin,'Admin only',403);
     const writes=[insert,sql('INSERT INTO proposal_media_info(id,occasion,venue_id,focus,kind) VALUES(?,?,?,?,?)',id,tag('occasion'),tag('venueId'),focus,kind.startsWith('video/')?'video':'image')];
     if(replace)writes.push(sql('INSERT INTO proposal_media_info(id,archived) VALUES(?,1) ON CONFLICT(id) DO UPDATE SET archived=1',replace));
     await db.batch(writes)
    }else await insert.run()
   }
   catch(err){await bucket.delete(mediaPrefix+id);throw err}
   return res({ok:true,id});
  }
  check(request.headers.get('Content-Type')?.startsWith('application/json')&&Number(request.headers.get('Content-Length'))<(supervisor&&!client?8000000:500000));
  const x=await request.json(),action=x.action;
  check(action==='saveVenueRates'||Number(request.headers.get('Content-Length'))<500000);
  if(live&&(action==='pay'||action==='check'))return res({error:'Card payments are unavailable'},403);
  const web=input=>website({db,sql,all,check,actor,admin,sales,x:input,now,str,catalogue,settings,key:live?env.WEBSITE_VAULT_KEY:null});
  if(['webCards','webSettings','webConfigure','webSave','webArchive'].includes(action)){
   check(!client&&pipeline&&sales,'Sales access required',403);
   return res({...await web(x),...(action==='webCards'&&!x.choices?{beerKegs:publicBeerKegs(await readBeerKegs(db)),beerPolicies:policyList((await settings(db)).config).filter(p=>p.enabled&&p.module==='Package cards'&&p.section==='Draught beer menu')}:{})})
  }
  if(action==='venuePhotos'){
   check(!client&&sales&&accountsEnabled,'Sales access required',403);
   return res({ok:true,photos:await all("SELECT g.id,g.venue,i.venue_id FROM sales_gallery g JOIN proposal_media_info i ON i.id=g.id WHERE i.archived=0 AND i.kind='image' AND g.course='Venue' ORDER BY g.id")});
  }
  if(action==='policySettings'||action==='savePolicies'){
   check(admin&&!client,'Admin only',403);
   const {version,config}=await settings(db);
   if(action==='policySettings')return res({ok:true,version,policies:policyList(config),sections:POLICY_SECTIONS});
   check(x.version===version,'Settings changed. Reload before saving.',409);
   let policies;try{policies=validatePolicies(x.policies)}catch(e){check(false,e.message)}
   config.policyLibrary=policies;
   config.terms=policies.find(p=>p.id==='proposal-contract').text;
   config.payment=policies.find(p=>p.id==='proposal-payment').text;
   validate(config);
   const result=await sql('INSERT OR IGNORE INTO sales_settings SELECT ?,?,?,? WHERE (SELECT coalesce(max(version),0) FROM sales_settings)=?',version+1,actor,now(),JSON.stringify(config),version).run();
   check(result.meta.changes,'Settings changed. Reload before saving.',409);
   return res({ok:true,version:version+1});
  }
  if(action==='settings'){
   check(admin,'Admin only',403);
   check(Number.isSafeInteger(x.version)&&x.version>=0);
   const config=validate(x.config);
   delete config.bundles;
   const old=(await settings(db)).config;
   if(old.bundles)config.bundles=old.bundles;
   if(old.policyLibrary)config.policyLibrary=old.policyLibrary;
   const result=await sql('INSERT OR IGNORE INTO sales_settings SELECT ?,?,?,? WHERE (SELECT coalesce(max(version),0) FROM sales_settings)=?',x.version+1,actor,now(),JSON.stringify(config),x.version).run();
   check(result.meta.changes,'Settings changed. Reload before saving.',409);
   return res({ok:true});
  }
  if(action==='youtube'&&accountsEnabled){
   check(sales,'Sales access required',403);
   return res(await manageVideo({x,sql,db,actor,admin,options,check,str}))
  }
  if(action==='defaultFilm'&&accountsEnabled){
   check(admin,'Admin only',403);
   const m=await sql("SELECT g.course FROM sales_gallery g JOIN proposal_media_info i ON i.id=g.id WHERE g.id=? AND i.archived=0 AND i.kind IN ('youtube','video')",str(x.media,40)).first();
   check(['Company intro','Wedding film'].includes(m?.course),'Choose an active intro or wedding film');
   await sql('INSERT INTO proposal_video_defaults VALUES(?,?) ON CONFLICT(course) DO UPDATE SET media=excluded.media',m.course,x.media).run();
   return res({ok:true})
  }
  if(action==='galleryStatus'&&accountsEnabled){
   check(admin&&typeof x.archived==='boolean','Admin only',403);
   const key=str(x.media,40);
   check(await sql('SELECT id FROM sales_gallery WHERE id=?',key).first());
   await sql('INSERT INTO proposal_media_info(id,archived) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET archived=excluded.archived',key,+x.archived).run();
   return res({ok:true})
  }
  if(action==='caption'){
   check(admin,'Admin only',403);
   const name=str(x.description);check(name);
   check((await sql('UPDATE sales_gallery SET description=? WHERE id=? AND description=?',name,str(x.media,40),str(x.previous)).run()).meta.changes,'Caption changed. Reload.',409);
   return res({ok:true});
  }
  if(!client&&action==='bundle'){
   check(admin,'Only Admin can create reusable packages',403);
   const {config,version}=await settings(db);
   const bundles=config.bundles??=[];
   if(x.publish){
    check(admin,'Admin only',403);
    const item=bundles.find(v=>v.id===x.publish);
    check(item&&!item.published,'Refresh the package library');
    item.published=true;
   }else{
    const name=str(x.name,80),price=money(x.price),sample={sessions:[{name:'Meal'}]};
    await includeMenu(db,sample,x.menu);
    check(name&&sample.menu?.plans?.length===1,'Choose a service style, courses and package name');
    check(bundles.length<60&&!bundles.some(v=>v.name.toLowerCase()===name.toLowerCase()),'Choose a unique package name (up to 60 packages)');
    bundles.push({name,price,menu:sample.menu,id:uuid(),published:false});
   }
   check(JSON.stringify(config).length<96000,'Package library is full');
   const result=await sql('INSERT OR IGNORE INTO sales_settings SELECT ?,?,?,? WHERE (SELECT coalesce(max(version),0) FROM sales_settings)=?',version+1,actor,now(),JSON.stringify(config),version).run();
   check(result.meta.changes,'Refresh the package library',409);
   return res({ok:true,bundles,version:version+1})
  }
  const assigned=planner?new Set((await all("SELECT json_extract(j.value,'$.id') id FROM weekly_planning_state w,json_each(w.payload,'$.events') j WHERE json_extract(j.value,'$.plannerId')=?",session.planner_contact_id)).map(v=>v.id)):new Set();
  if(pipeline&&!client&&['reviewPolicy','saveReviewPolicy'].includes(action)){
   check(supervisor,'Only Directors and General Managers can manage review settings',403);
   const booking=!!x.booking,ref=str(x.booking||x.venueId,100);
   check(ref&&(booking?await sql("SELECT id FROM sales_cases WHERE id=?",ref).first():(await options(true)).venues.some(v=>String(v.id)===ref&&!v.archived)),'Select a booking or active venue');
   const key=(booking?'booking:':'venue:')+ref;
   await db.prepare("CREATE TABLE IF NOT EXISTS sales_review_rules(target TEXT PRIMARY KEY,rev INTEGER,data TEXT,actor TEXT,stamp TEXT)").run();
   const old=await sql("SELECT rev,data FROM sales_review_rules WHERE target=?",key).first();
   if(action==='reviewPolicy')return res({ok:true,rev:old?.rev||0,...(old?JSON.parse(old.data):{})});
   const {mode,low,high}=x;
   check(['direct','staged',...(booking?['inherit']:[])].includes(mode)&&Number.isInteger(low)&&Number.isInteger(high)&&low>=0&&low<=high&&high<=10000,'Check the Sales and GM thresholds');
   check(x.rev===(old?.rev||0),'Review settings changed. Reopen the profile.',409);
   const data=JSON.stringify({mode,low,high});
   const result=await (old?sql("UPDATE sales_review_rules SET rev=rev+1,data=?,actor=?,stamp=? WHERE target=? AND rev=?",data,actor,now(),key,x.rev):sql("INSERT OR IGNORE INTO sales_review_rules VALUES(?,1,?,?,?)",key,data,actor,now())).run();
   check(result.meta.changes,'Review settings changed. Reopen the profile.',409);
   return res({ok:true,rev:x.rev+1});
  }
  if(pipeline&&!client&&['rates','saveRates','saveStudioLibrary','savePriceBook','exportPriceBook','allVenueRates','saveVenueRates'].includes(action)){
   check(sales,'Sales access required',403);
   const profiles=(await options((action==='allVenueRates'||action==='saveVenueRates')&&!!supervisor)).venues;
   await db.prepare('CREATE TABLE IF NOT EXISTS sales_venue_rates(venue TEXT,rev INTEGER,actor TEXT,at TEXT,data TEXT,PRIMARY KEY(venue,rev))').run();
   function validatedRate(x,saved,action,name){
   const {capacity,mode,bands}=action==='saveStudioLibrary'?saved:x;
   const full=action==='savePriceBook';
   const library=full||action==='saveStudioLibrary'?validateLibrary(x.library,check):saved.library;
   let bandInputs=action==='saveStudioLibrary'?saved.bandInputs:undefined;
   if(full){
    check(x.venue===name&&x.status==='Ready','Verify the venue and mark the workbook Ready');
    check(Array.isArray(x.bandInputs)&&x.bandInputs.length<=100&&Array.isArray(bands)&&x.bandInputs.length===bands.length,'Check the band details');
    bandInputs=x.bandInputs.map(({price,inc,tax},i)=>{
     check(Number.isSafeInteger(price)&&price>0&&price<1e9&&typeof inc==='boolean'&&Number.isInteger(tax)&&tax>=0&&tax<=10000,'Check the venue price and VAT');
     check(bands[i]===(inc?price:price+Math.round(price*tax/10000)),'Check the VAT-inclusive rate');
     return {price,inc,tax}
    })
   }
   check(Number.isInteger(capacity)&&capacity>0&&capacity<=10000&&['guest','fixed'].includes(mode)&&Array.isArray(bands)&&bands.length===Math.ceil(capacity/100),'Check venue capacity and pricing method');
   check(bands.every(v=>Number.isSafeInteger(v)&&v>0&&v*(mode==='guest'?capacity:1)<1e9),'Enter a positive price for every band');
   if(action==='saveRates'&&saved.bandInputs)bandInputs=bands.map((price,i)=>saved.bands[i]===price?saved.bandInputs[i]:{price,inc:true,tax:saved.bandInputs[i]?.tax??2000});
    const reserve={...(saved.reserve||{})};
    for(let i=bands.length;i<(saved.bands||[]).length;i++)reserve[i]=saved.bandInputs?.[i]||{price:saved.bands[i],inc:true,tax:2000};
    for(let i=0;i<bands.length;i++)delete reserve[i];
    return JSON.stringify({capacity,mode,bands,library,bandInputs,...(Object.keys(reserve).length?{reserve}:{})})
   }
   if(action==='allVenueRates'||action==='saveVenueRates'){
    check(supervisor,'Director or General Manager required',403);
    const latest=await all('SELECT venue,rev,data FROM sales_venue_rates AS s WHERE rev=(SELECT MAX(t.rev) FROM sales_venue_rates AS t WHERE t.venue=s.venue)');
    const rates=new Map(latest.map(row=>[row.venue,row])),index=new Map();
    for(const v of profiles){
     const id=String(v.id),row=rates.get(id);
     check(id&&v.name&&!index.has(id),'Check duplicate or incomplete venue profiles');
     index.set(id,{...(row?JSON.parse(row.data):{}),venueId:id,standingCapacity:v.standingCapacity,sittingCapacity:v.sittingCapacity,archived:!!v.archived,venue:v.name,code:v.shortCode||'',rev:row?.rev||0})
    }
    if(action==='allVenueRates')return res({ok:true,venues:[...index.values()]});
    check(Array.isArray(x.changes)&&x.changes.length&&x.changes.length<=index.size,'Select venues to update');
    const seen=new Set(),at=now(),writes=[];
    if(x.source){
     const src=index.get(x.source.venueId);
     check(src?.rev&&src.rev===x.source.rev&&src.venue===x.source.venue&&x.changes.length===1,'Source changed. Review the copy again.',409);
     seen.add(src.venueId);
     writes.push(sql("SELECT CASE WHEN MAX(rev)=? THEN 1 ELSE json('stale') END FROM sales_venue_rates WHERE venue=?",src.rev,src.venueId))
    }
    for(const change of x.changes){
     const id=change.venueId,v=index.get(id);
     check(v&&!v.archived&&!seen.has(id)&&v.venue===change.venue,'Check venue IDs, names and duplicate destinations');
     seen.add(id);
     check(change.rev===v.rev,v.venue+' rates changed. Export again.',409);
     if(change.capacities){
      const {standingCapacity,sittingCapacity}=change.capacities;
      for(const value of [standingCapacity,sittingCapacity])check(value===null||Number.isSafeInteger(value)&&value>0&&value<=10000,"Check venue capacity");
      check(change.wasStanding===(v.standingCapacity??null)&&change.wasSitting===(v.sittingCapacity??null),'Venue capacity changed. Refresh first.',409);
      check(/^[a-z0-9_-]+$/i.test(id),'Check venue reference');
      const path='$.venueProfiles."'+id+'"';
      writes.push(sql("UPDATE weekly_planning_state SET payload=json_set(payload,?,json_patch(COALESCE(json_extract(payload,?),'{}'),json(?))),revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE singleton=1 AND json_extract(payload,?) IS ? AND json_extract(payload,?) IS ?",path,path,JSON.stringify({standingCapacity,sittingCapacity}),actor,path+'.standingCapacity',change.wasStanding,path+'.sittingCapacity',change.wasSitting));
      writes.push(sql("SELECT CASE WHEN changes()=1 THEN 1 ELSE json('stale') END"));
      if(change.capacityOnly)continue;
     }
     const data=validatedRate(change,v,'savePriceBook',v.venue);
     writes.push(sql('INSERT INTO sales_venue_rates VALUES(?,?,?,?,?)',id,v.rev+1,actor,at,data))
    }
    try{await db.batch(writes)}catch(e){
     if(/unique constraint|malformed json/i.test(e.message))check(false,'Rates changed. Refresh and review again.',409);
     throw e
    }
    return res({ok:true,count:x.changes.length})
   }
   const venueId=str(x.venueId,100);
   const match=profiles.filter(v=>String(v.id)===venueId);
   check(venueId&&match.length===1,'Select one active venue');
   const row=await sql('SELECT rev,data FROM sales_venue_rates WHERE venue=? ORDER BY rev DESC LIMIT 1',venueId).first();
   const saved=row?JSON.parse(row.data):{};
   if(action==='exportPriceBook')check(supervisor,'Director or General Manager required',403);
   if(action==='rates'||action==='exportPriceBook')return res({ok:true,venue:match[0].name,edit:supervisor,rev:row?.rev||0,...saved,...(saved.library&&!supervisor?{library:saved.library.map(({cost,...item})=>item)}:{})});
   check(supervisor,'Director or General Manager required',403);
   const data=validatedRate(x,saved,action,match[0].name);
   check(x.rev===(row?.rev||0),'Rates changed. Refresh first.',409);
   const result=await sql('INSERT OR IGNORE INTO sales_venue_rates VALUES(?,?,?,?,?)',venueId,x.rev+1,actor,now(),data).run();
   check(result.meta.changes,'Rates changed. Refresh first.',409);return res({ok:true})
  }
  const flow=pipeline&&!client&&['pipeline','deletedSales','deleteSale','restoreSale','allocate','timeline','journal','share','save','open'].includes(action)?await pipelineTools({db,sql,all,check,actor,session,profileFor,assigned,manager,planner,finance,director,admin,sales,res,now,ready}):null;
  if(flow&&['pipeline','deletedSales','deleteSale','restoreSale','allocate','timeline','journal'].includes(action))return await flow.run(x);
  if(!client&&action==='linkedBooking'&&(reviewer||sales)){
   const event=str(x.eventId,64);
   const found=await all("SELECT id,owner,event_id FROM sales_cases WHERE stage='Confirmed' AND (event_id=? OR EXISTS(SELECT 1 FROM json_each(data,'$.planningIds') WHERE value=?)) LIMIT 2",event,event);
   const hit=found[0];
   check(found.length===1&&(admin||supervisor||manager||assigned.has(hit.event_id)||sales&&hit.owner===actor),'Assigned proposal unavailable',403);
   return res({ok:true,id:hit.id})
  }
  if(!client&&action==='list'){
   const inbox=director?await all(`SELECT s.id,s.rev,s.updated,json_extract(s.data,'$.title') title,json_extract(s.data,'$.date') date,
    json_extract(q.value,'$.quote.revision') proposalRev,json_extract(q.value,'$.quote.description') description,
    json_extract(q.value,'$.quote.amount') amount,json_extract(q.value,'$.quote.due') due,json_extract(q.value,'$.quote.at') submitted,
    coalesce((SELECT sum(json_extract(l.value,'$.qty')*json_extract(l.value,'$.price')) FROM json_each(s.data,'$.lines') l WHERE NOT coalesce(json_extract(l.value,'$.extra'),0)),0)
    +coalesce((SELECT sum(json_extract(f.value,'$.price')) FROM json_each(s.data,'$.functions') f),0)
    +coalesce((SELECT sum(json_extract(a.value,'$.quote.amount')) FROM json_each(s.data,'$.requests') a WHERE json_extract(a.value,'$.quote.status')='accepted'),0) agreed
    FROM sales_cases s,json_each(s.data,'$.requests') q WHERE s.stage IN ('Confirmed','Signed') AND json_type(q.value,'$.change')='object' AND json_extract(q.value,'$.quote.status')='reviewed'
    ORDER BY date,submitted`):[];
   const rows=await all("SELECT id,stage,rev,updated,json_extract(data,'$.lead.last') last,json_extract(data,'$.shortCode') shortCode,json_extract(data,'$.venue') venue,json_extract(data,'$.lead.status') booking,json_extract(data,'$.lead.source') source,json_extract(data,'$.schedule[0].amount') deposit,json_extract(data,'$.approval.at') approvedAt,(SELECT coalesce(sum(amount),0) FROM sales_receipts WHERE case_id=sales_cases.id) paid,(SELECT count(*) FROM json_each(sales_cases.data,'$.requests') AS req WHERE json_extract(req.value,'$.reply') IS NULL) AS unanswered,json_extract(data,'$.title') title,json_extract(data,'$.client') client,json_extract(data,'$.date') date,json_extract(data,'$.follow') follow,json_extract(data,'$.profile.display_name') rep FROM sales_cases WHERE stage<>'Deleted' AND (owner=? OR ?=1 OR (?=1 AND stage IN ('Signed','Confirmed')) OR (stage='Confirmed' AND (event_id IN (SELECT value FROM json_each(?)) OR ?=1))) ORDER BY updated DESC LIMIT 500",actor,admin||finance||supervisor?1:0,director?1:0,JSON.stringify([...assigned]),manager?1:0);
   for(const row of rows){row.bookingCode=proposalCode({...row,lead:{last:row.last}});delete row.last}
   if(accountsEnabled&&rows.length){
    const adjustments=await all("SELECT substr(account,3) id,sum(json_extract(detail,'$.amount')) amount FROM event_account_entries WHERE action IN ('Payment','Refund') AND account IN (SELECT 's:'||value FROM json_each(?)) GROUP BY account",JSON.stringify(rows.map(r=>r.id)));
    for(const row of rows)row.paid+=adjustments.find(r=>r.id===row.id)?.amount||0;
   }
   const opts=sales?await options():{};
   const studio=sales?await settings(db):null;
   if(studio){studio.config.policyLibrary=policyList(studio.config);if(!admin)delete studio.config.bundles;}
   const gallery=!sales?[]:accountsEnabled?await all("SELECT g.*,i.occasion,i.source,(SELECT count(*) FROM sales_activity WHERE kind='Film:'||g.id) AS opens,EXISTS(SELECT 1 FROM proposal_video_defaults WHERE media=g.id) AS preferred,i.venue_id,i.archived,i.focus,i.kind FROM sales_gallery g LEFT JOIN proposal_media_info i ON i.id=g.id ORDER BY g.rowid DESC"):await all('SELECT * FROM sales_gallery ORDER BY rowid DESC LIMIT 500');
   for(const m of gallery)if(m.venue_id)m.venue=opts.venues.find(v=>v.id===m.venue_id)?.name||m.venue;
   return res({ok:true,rows,inbox,pipeline,costing,canManageRates:!!supervisor,reviewer:!!reviewer,brand:sales?await brand():{},profile,admin,finance,director,sales,studio,mailReady:!live&&admin&&env.SALES_REMINDERS==="yes",username:session.username,canCreate:opts.canCreate!==false,venues:opts.venues||[],types:opts.eventTypes||[],planningMeals,gallery});
  }
  if(action==='followup-reminders'){
   check(!client&&sales,'Sales access required',403);
   return res({ok:true,rows:await salesFollowupReminders(db,{actor,allAccess:!!(admin||supervisor)})});
  }
  if(action==='crm-list'||action==='crm-save'){
   check(!client&&sales,'Sales access required',403);
   const result=await customerCRM(db,{actor,allAccess:!!(admin||supervisor),action,input:x.input||{},accountsEnabled,payable});
   return res(result,result.ok?200:result.status||422);
  }
  const id=str(x.id,40)||uuid(),row=await sql('SELECT * FROM sales_cases WHERE id=?',id).first();
  check(row?.stage!=='Deleted','Record unavailable',404);
  if(client){
   const token=str(x.token,70),code=str(x.code,50);
   const ok=row?.invitation&&row.expires>now()&&(row.invitation.startsWith('p5.')?
    await allowPortal(sql,row,env.AUTH_RATE_SECRET,token,code):row.invitation===await hash(id+':'+token+':'+code));
   check(ok,'Invitation unavailable. Check the full link and separate code. After five incorrect PINs, wait 15 minutes.',403);
  }else check(!row||admin||supervisor||row.owner===actor||finance||(director&&['Signed','Confirmed'].includes(row.stage))||(row.stage==='Confirmed'&&(manager||assigned.has(row.event_id))),'Not assigned',403);
  if(client&&row.stage==='Draft'){
   check(['open','activity','updates','media'].includes(action),'Sales is revising this proposal. The previous version is read-only.',409);
   const issued=await sql("SELECT document,rev FROM sales_records WHERE case_id=? AND action='share' ORDER BY rev DESC LIMIT 1",id).first();
   check(issued,'Proposal unavailable',403);
   const previous=JSON.parse(issued.document);
   previous.requests=JSON.parse(row.data).requests||[];
   row.data=JSON.stringify(previous);row.rev=issued.rev;row.stage='Revision in progress'
  }
  if(client&&action==='tasting'&&row)return tastings(env,{client:'s:'+row.id},x.input,url.origin);
  const write=sales&&(!row||admin||supervisor||row.owner===actor),d=row?JSON.parse(row.data):null;
  const canReview=!!(row&&reviewer&&(admin||manager||assigned.has(row.event_id)&&(!d.planningIds||d.planningIds.every(id=>assigned.has(id)))));
  if(action==="followup-tasks"){
   check(!client&&row&&(write||row.stage==="Confirmed"&&(manager||assigned.has(row.event_id))),"Assigned Sales or Planning access required",403);
   const links=[...new Set([row.event_id,...(Array.isArray(d.planningIds)?d.planningIds:[])].filter(Boolean))];
   const eventId=x.eventId||row.event_id||null;
   check(!eventId||links.includes(eventId),"Event is not linked to this booking",403);
   const keys=followupKeys(eventId,!eventId||eventId===row.event_id?row.id:null);
   if(x.input){
    check(write,"Sales edit access required",403);
    const result=await writeFollowup(db,{keys,actor,input:x.input});
    return res(result,result.ok?200:result.status||422);
   }
   return res({ok:true,canEdit:!!write,tasks:await readFollowups(db,keys),events:links});
  }
  const limited=!client&&!sales&&!finance&&!director;
  if(action==="barServiceMode"){
   check(!client&&row?.stage==="Confirmed"&&write&&BAR_SERVICE_MODES.includes(x.mode),"Assigned Sales access required",403);
   const link=(await linkedBarService(db,row,d)).find(v=>v.eventId===x.eventId);
   check(link&&!link.locked&&link.revision===x.planningRevision,"Bar service needs Co-Ordinator review; reopen the event.",409);
   check(x.mode!=="dinner"||link.hasDinner,"Dinner is not present");
   check(x.mode!=="reception"||link.hasReception,"Reception is not present");
   const plan=await sql("SELECT payload,revision FROM weekly_planning_state WHERE singleton=1").first();
   check(plan?.revision===link.revision,"Event changed; reopen.");
   const state=JSON.parse(plan.payload),event=state.events.find(e=>e.id===link.eventId);
   check(event&&!event.approvedDrinksPackages,"Approved service requires amendment",409);
   const before=event.barCocktailMode||"";event.barCocktailMode=x.mode;
   const change=sql("UPDATE weekly_planning_state SET payload=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE singleton=1 AND revision=? AND NOT EXISTS(SELECT 1 FROM ops_drinks_commercial WHERE event_id=? AND status<>'Cancelled') AND NOT EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND (status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL)) AND EXISTS(SELECT 1 FROM sales_cases WHERE id=? AND rev=? AND owner=? AND stage='Confirmed')",JSON.stringify(state),actor,plan.revision,event.id,event.id,row.id,row.rev,row.owner);
   const audit=sql("INSERT INTO ops_operations_audit(id,event_id,record_type,record_id,action,payload,actor_id) SELECT ?,?,'bar-service',?,'sales-service-mode',?,? WHERE changes()=1",uuid(),event.id,event.id,JSON.stringify({before,mode:x.mode}),actor);
   const results=await db.batch([change,audit]);check(results[0]?.meta?.changes,"Event changed; reopen.",409);
   return res({ok:true,mode:x.mode});
  }
  if(action==='catalogue'&&(sales||client||reviewer)){
   const bundles=(await settings(db)).config.bundles||[];
   return res({ok:true,...await catalogue(db,!client&&sales),beerMenu:beerMenuProjection(policyList((await settings(db)).config)),...(!client&&sales?{beerKegs:publicBeerKegs(await readBeerKegs(db))}:{}),bundles:client?bundles.filter(v=>v.published).map(({id,name,price})=>({id,name,price})):admin?bundles:bundles.filter(v=>v.published)});
  }
  if(limited)check(['milestones','open','reviewChange','catalogue','media'].includes(action)&&canReview,'Review access only',403);
  if(action==='media'){
   check((client?mediaIds(d).includes(x.media):sales||((director||finance||canReview)&&row&&mediaIds(d).includes(x.media)))&&/^[a-f0-9-]{36}$/.test(x.media),'Unavailable',403);
   if(accountsEnabled&&x.media.startsWith('ba6aa000-0000-4000-8000-')){
    const info=await sql('SELECT asset FROM proposal_media_info WHERE id=?',x.media).first();
    if(info?.asset==='ragasaan-intro.mp4'){
     const clip=await env.ASSETS.fetch(new Request(new URL('/proposal-library/ragasaan-intro.mp4',url)));
     check(clip.ok&&clip.headers.get('Content-Type')?.startsWith('video/mp4'),'Clip unavailable',404);
     return new Response(clip.body,{headers:{'Content-Type':'video/mp4','Cache-Control':'private,no-store'}})
    }
    check(info&&/^asset-\d+\.(jpg|webp|png)$/.test(info.asset),'Unavailable',404);
    const file=await env.ASSETS.fetch(new Request(new URL('/proposal-library/'+info.asset,url)));
    check(file.ok&&file.headers.get('Content-Type')?.startsWith('image/'),'Image unavailable',404);
    return new Response(file.body,{headers:{'Content-Type':file.headers.get('Content-Type'),'Cache-Control':'private,no-store','X-Content-Type-Options':'nosniff'}})
   }
   const obj=await bucket.get(mediaPrefix+x.media);check(obj,'Unavailable',404);
   return new Response(obj.body,{headers:{'Content-Type':obj.httpMetadata.contentType,'Cache-Control':'private,no-store','X-Content-Type-Options':'nosniff'}});
  }
  if(!row){
   check(write&&action==='save'&&!x.id,'Not found',404);
   const data=clean(x.data,await options(),profile);
   await checkBeerKegLines(db,data.lines);
   if(costing&&x.budget)data.staffBudget=budget(x.budget);
   if(x.data.milestones)data.milestones=cleanDates(x.data.milestones,data.date);
   const {paymentLink:link,layout,intro}=(await settings(db)).config;
   data.intro=intro;
   if(layout)data.layout=layout;
   if(live&&data.sessions.length)data.catering=true;
   if(link)data.paymentLink=link;
   await includeMenu(db,data,x.data.menu);
   if(flow){
    check((data.email||data.phone||data.lead?.mobile)&&data.lead?.source,'Enter a contact method and enquiry source');
    data.profile=null;if(data.lead)data.lead.manager='';
    const extra=[];
    if(x.interest?.length){
     const {choices}=await web({action:'webCards',choices:true});
     const picks=list(x.interest,2).map(key=>choices.find(c=>c.id===key));
     check(picks.every(Boolean)&&new Set(picks.map(c=>c.kind)).size===picks.length,'Check selected packages');
     extra.push(flow.record(id,1,'Package interest',picks.map(c=>c.kind+' · '+c.name).join(' / ')))
    }
    if(x.optIn===true){
     check(data.email&&str(x.evidence,300),'Record email, date, source and wording for consent');
     extra.push(flow.record(id,1,'Email opt-in reported',str(x.evidence,300)+' · Verify in CRM before marketing'))
    }
    const at=now(),doc=JSON.stringify(data);
    await db.batch([sql("INSERT INTO sales_cases(id,owner,rev,stage,data,updated) VALUES(?,'',1,'Enquiry',?,?)",id,doc,at),sql("INSERT INTO sales_records VALUES(?,1,?,'create',?,?)",id,actor,at,doc),flow.record(id,1,'Created'),...extra]);
    return res({ok:true,id,unassigned:true})
   }
   await sql('INSERT INTO sales_cases(id,owner,rev,stage,data,updated) VALUES(?,?,1,?,?,?)',id,actor,'Enquiry',JSON.stringify(data),now()).run();
   return res({ok:true,id});
  }
  const accountKey='s:'+id;
  const book=accountsEnabled&&['milestones','reviewChange','approveChange','extendPortal','eventReview','open','confirm','accountDecision','bank','decide','quote','sign','save','share','request','guests','wineAccess','wineSelect','wineApprove','wineRelease','wineWithdraw'].includes(action)?await readBook(db,accountKey):null;
  const account=book?publicBook(book):null;
  if(book&&action!=='open'){
   check(book.status==='Open'&&!book.cancelled,'Event Account locked or cancelled',409);
   check(!['bank','quote'].includes(action),'Record payments and propose extras in Event Accounts',409);
  }
  if(action==='eventReview'){
   check(linkedPortal,'Event portal unavailable',404);
   return await proposalReview(db,row,x.index,x.review,eventArtworkStorageEnabled(url.origin,env)?bucket:null);
  }
  const receipts=await all('SELECT amount,method,stamp,reference FROM sales_receipts WHERE case_id=? ORDER BY stamp',id);
  if(account)receipts.push(...account.receipts);
  const paid=receipts.reduce((a,r)=>a+r.amount,0);
  if(action==='contract'){
   check(d.signature,'No signed proposal',404);
   const record=await sql("SELECT document FROM sales_records WHERE case_id=? AND action='sign' AND rev=?",id,d.signature.revision+1).first();
   check(record,'Signed copy unavailable',404);
   const snapshot=visible(JSON.parse(record.document));
   const {signature,...unsigned}=snapshot;
   check(signature&&JSON.stringify(signature)===JSON.stringify(d.signature)&&
    await hash(JSON.stringify(unsigned))===signature.documentHash,'Signed copy mismatch',409);
   return res({ok:true,snapshot:client?clientCosts(snapshot):snapshot,bookingCode:proposalCode(d)});
  }
  if(action==='open'||action==='activity'||client&&action==='updates'){
   const {config}=await settings(db);
   if(client&&action!=='updates'&&config.features.activity){
    const kind=action==='open'?'Opened':str(x.kind,50);
    if(kind.startsWith('Film:')&&accountsEnabled){
     check(mediaIds(d).includes(kind.slice(5))&&await sql("SELECT id FROM proposal_media_info WHERE id=? AND kind IN ('video','youtube')",kind.slice(5)).first(),'Unavailable',403);
    }else
    check(['Opened','Terms','Comparison','Appointment','Documents','Gallery','Catalogue'].includes(kind));
    await sql('INSERT OR IGNORE INTO sales_activity VALUES(?,?,?,?)',id,kind,localDay(new Date()),now()).run();
   }
   if(action==='activity')return res({ok:true});

   if(client&&action==='open'&&row.stage==='Shared'){await sql("UPDATE sales_cases SET stage='Viewed' WHERE id=? AND stage='Shared' AND rev=?",id,row.rev).run();row.stage='Viewed'}
   const gallery=action!=='updates'&&mediaIds(d).length?await all(accountsEnabled?"SELECT g.id,g.description,g.course,g.venue,i.focus,i.kind,CASE WHEN i.kind='youtube' THEN i.source END source,CASE WHEN i.source='AI' THEN 1 ELSE 0 END ai FROM sales_gallery g LEFT JOIN proposal_media_info i ON i.id=g.id WHERE g.id IN (SELECT value FROM json_each(?))":"SELECT id,description,course,venue FROM sales_gallery WHERE id IN (SELECT value FROM json_each(?))",JSON.stringify(mediaIds(d))):[];
   const released=[],bulletins=[...d.alerts||[]];
   if((linkedPortal||write&&clientCollaborationEnabled(url.origin,env))&&row.stage==='Confirmed'&&d.signature&&row.invitation){
    const ids=d.planningIds?.length?d.planningIds:[row.event_id];
    const targets=await Promise.all(ids.map(async(eventId,i)=>({menu:'unified-draft:'+eventId,binding:await hash(JSON.stringify([id,eventId,row.invitation])),i})));
    const available=await all(`SELECT DISTINCT json_extract(t.value,'$.i') AS idx,l.id releaseKey FROM json_each(?) t JOIN ms_client_links l ON l.menu_event_id=json_extract(t.value,'$.menu')
     WHERE l.revoked_at IS NULL AND julianday(l.expires_at)>julianday('now') AND json_extract(l.label,'$.proposalBinding')=json_extract(t.value,'$.binding') ORDER BY idx`,JSON.stringify(targets));
    for(const v of available){
     if(!released.includes(v.idx))released.push(v.idx);
     const name=v.idx?d.functions?.[v.idx-1]?.name:d.firstFunction||d.title;
     bulletins.push({key:await hash('release:'+v.releaseKey),text:'Event Sheet and menu update available · '+(name||'Event'),target:'planning'});
    }
   }
   if(action==='updates')return res({ok:true,bulletins});
   const staffBudget=costing?d.staffBudget:undefined;
   delete d.staffBudget;
   if(client)for(const item of d.requests||[])if(item.change&&['reviewed','returned'].includes(item.quote.status)){
    item.text='Booking update under internal review';delete item.change;delete item.quote;delete item.reply;
   }
   return res({ok:true,id,bulletins,...(!client&&write&&row.stage==="Confirmed"?{barService:await linkedBarService(db,row,d)}:{}),drinksLogistics:await linkedDrinksLogistics(db,row.event_id,d.planningIds),proposalReviewState:flow?await flow.status(id,row.rev):undefined,canDeleteConfirmed:!client&&!!flow?.canDeleteConfirmed,staffBudget,canReview:!client&&canReview,gallery,released,linkedPortal:linkedPortal&&row.stage==='Confirmed'&&!!d.signature,bookingCode:proposalCode(d),brand:await brand(),design:clientConfig(config),done:completion(d),expires:row.expires,
    activity:client||limited?[]:await all("SELECT CASE WHEN kind LIKE 'Film:%' THEN 'Film opened · '||coalesce((SELECT description FROM sales_gallery WHERE id=substr(kind,6)),'Video') ELSE kind END kind,stamp FROM sales_activity WHERE case_id=? ORDER BY stamp DESC LIMIT 60",id),
    delivery:client||limited?[]:await all('SELECT campaign,stamp,state FROM sales_delivery WHERE case_id=? ORDER BY stamp DESC LIMIT 100',id),
    wine:{requested:!!d.wineRequested,released:!!d.wineRelease,items:client?releasedWines(d.wineRelease):[],selection:d.wineSelection||[],canSend:!client&&(write||canReview)},
    account,supplements:[...supplements(d),...(account?.changes||[])],stage:row.stage,rev:row.rev,event:row.event_id,write,paid,receipts:client||limited?receipts.map(({amount,method,stamp})=>({amount,method,stamp})):receipts,data:client?clientCosts(d):!sales&&!director&&!finance?{...visible(d),planningIds:d.planningIds}:{...d,inviteToken:undefined},stripe:!live&&testKey(env),history:client?[]:await all('SELECT rev,stamp,action FROM sales_records WHERE case_id=? ORDER BY rev DESC',id)});
  }
  check(row.rev===x.rev&&row.stage!=='Releasing','Proposal changed. Please reopen.',409);
  let writes=[];
  const persist=async(stage,data,invite=row.invitation,expires=row.expires)=>{
   const rev=row.rev+1,at=now();
   const message=action==='share'?(data.signature?'Your booking portal has been reissued':'Proposal ready for review'):
    action==='approveChange'&&x.accept?'Revised booking ready for your decision':
    action==='wineRelease'?'Your wine menu is available':
    action==='reply'?'Your event team has replied':action==='milestones'?'Your event timeline has changed':'';
   if(message)data.alerts=[...(data.alerts||[]).slice(-14),{key:'r'+rev,text:message,at,target:action}];
   const json=JSON.stringify(data);check(json.length<450000,'Proposal too large');
   if(action==='decide'&&x.accept&&book&&d.requests?.[x.index]?.change)writes.unshift(sql("UPDATE sales_cases SET updated=updated WHERE id=? AND (SELECT coalesce(max(revision),0) FROM event_account_entries WHERE account=?)=?",id,accountKey,book.rev));
   const changes=await Promise.resolve(db.batch([
    sql('UPDATE sales_cases SET stage=?,rev=?,data=?,updated=?,invitation=?,expires=? WHERE id=? AND rev=? AND stage=?',stage,rev,json,at,invite,expires,id,row.rev,row.stage),
    sql('INSERT INTO sales_records SELECT ?,?,?,?,?,? WHERE changes()=1',id,rev,actor,action,at,json),
    ...writes.flatMap(q=>[sql("SELECT CASE WHEN changes()<>1 THEN json('conflict') ELSE 1 END"),q]),
    ...(writes.length?[sql("SELECT CASE WHEN changes()<>1 THEN json('conflict') ELSE 1 END")]:[])
   ])).catch(err=>{if(writes.length)check(false,'Planning is locked, published or has newer edits. Reconcile with Operations and retry.',409);throw err});
   check(changes[0].meta.changes,'Proposal changed. Please reopen.',409);
  };
  if(action==='wineAccess'&&client){
   check(!d.wineRelease,'Wine menu already available',409);
   if(d.wineRequested)return res({ok:true,id,message:'Your wine menu request has already been sent.'});
   d.wineRequested=now();await persist(row.stage,d);return res({ok:true,id,message:'Wine menu requested from your event team.'});
  }
  if((action==='wineRelease'||action==='wineWithdraw')&&(write||canReview)){
   if(action==='wineWithdraw'){
    delete d.wineRelease;delete d.wineSelection;await persist(row.stage,d);return res({ok:true,id});
   }
   check(row.invitation&&row.expires>now(),'Share an active client portal first.',409);
   check(d.wineRequested||x.confirmRequest===true,'Confirm the client requested the wine list.');
   const {state,products}=await wineState(db);
   const items=wineCard(state,products,{images:false});
   d.wineRelease={at:now(),items};delete d.wineSelection;
   await persist(row.stage,d);
   const delivery=await notifyRelease(env,url.origin,{kind:'wineRelease',id,rev:row.rev+1});
   return res({ok:true,id,delivery,message:'Wine menu released to the client portal.'});
  }
  if(action==='wineApprove'&&(write||canReview)){
   check(d.wineRelease&&Array.isArray(d.wineSelection),'No client wine choices to approve.');
   const selection=validateWineSelection(d.wineRelease,d.wineSelection.map(w=>w.id));
   const menu={...(d.menu||{food:[],drinks:[]}),wines:selection};
   writes=await planWrites({sql,row,d,actor,change:{rows:mealRows(d),menu},eventMenu,mealService});
   d.menu=menu;await persist(row.stage,d);
   return res({ok:true,id,message:'Wine choices approved and passed to the draft event sheet where available.'});
  }
  if(action==='wineSelect'&&client){
   let selection;try{selection=validateWineSelection(d.wineRelease,x.items);}catch(e){check(false,e.message);}
   d.wineSelection=selection;await persist(d.signature?row.stage:'Changes requested',d);
   return res({ok:true,id,message:'Wine choices sent to your event team for review.'});
  }
  if(action==='milestones'&&(write||canReview)){
   d.milestones=cleanDates(x.milestones,d.date);
   await persist(row.stage,d);return res({ok:true,id})
  }
  if(write&&action==='extendPortal'){
   const end=(d.functions?.at(-1)?.date||d.date)+'T23:59:59.999Z';
   check(row.stage==='Confirmed'&&d.signature&&row.invitation&&row.expires>now()&&end>row.expires,'Only an active confirmed portal can be extended');
   await persist(row.stage,d,row.invitation,end);
   return res({ok:true,id,message:'The current portal invitation is valid through the last function. Event Sheet release deadlines are unchanged.'});
  }
  if(write&&action==='reminders'){
   reminders(x,d);await persist(row.stage,d);return res({ok:true,id});
  }
  if(client&&(action==='guests'||(action==='request'&&x.guestCounts!==undefined))){
   const counts=x.guestCounts??(d.sessions.length===1?[{name:d.sessions[0].name,pax:x.guests}]:[]);
   const attendance=d.additional?.length||d.functions?.length&&counts?.length===mealRows(d).length?mealRows(d):d.sessions;
   check(Array.isArray(counts)&&counts.length===attendance.length&&counts.length,'Enter a guest count for every meal');
   const summary=attendance.map((m,i)=>{
    const v=counts[i];
    check(v?.name===m.name&&Number.isInteger(v.pax)&&v.pax>0&&v.pax<=100000,'Check guest count for '+m.name);
    const delta=v.pax-m.pax;
    return m.name+' · '+v.pax+' guests ('+(delta>0?'+':'')+delta+' vs '+m.pax+')';
   });
   const next=counts.map(({name,pax})=>({name,pax}));
   check(JSON.stringify(next)!==JSON.stringify(d.guestCounts),'These guest numbers have already been submitted');
   check((d.requests||[]).length<50,'Please contact Sales for further changes');
   delete d.guests;
   d.guestCounts=next;
   d.requests=[...(d.requests||[]),{kind:'guests',text:summary.join('\n'),choices:[],selections:[],at:now(),afterSignature:!!d.signature}];
   if(action==='guests'){
    await persist(row.stage,d);return res({ok:true,id,message:'Guest numbers sent to Sales. Agreed quantities and prices are unchanged.'});
   }
  }
  if(client&&action==='sign'){
   check(['Shared','Viewed'].includes(row.stage)&&!d.signature&&x.accept===true&&str(x.name).length>=2&&x.email?.trim().toLowerCase()===d.email.toLowerCase(),'Check the signer, email and acceptance');
   if(x.later){
    const later=list(x.later,60);
    for(const name of later){
     const plan=d.menu?.plans?.find(p=>p.session===name);
     check(plan&&!d.menu.food.some(v=>v.session===name)&&!d.menu.drinks.some(v=>v.session===name&&v.items.length),'Send proposed menu changes for review first');
     plan.itemsLater=true
    }
   }
   const signature={name:str(x.name),email:d.email,at:now(),revision:row.rev,agreement:'I accept this proposal, payment schedule and terms.',documentHash:await hash(JSON.stringify(visible(d)))};
   await persist('Signed',{...d,signature});return res({ok:true,id});
  }
  if(client&&action==='request'){
   check((d.requests||[]).length<50,'Please contact Sales for further changes');
   let beerRequests;
   try{beerRequests=validateBeerRequests(x.beerKegs,beerMenuProjection(policyList((await settings(db)).config)));}
   catch(e){check(false,e.message);}
   const choices=list(x.choices).map(i=>{check(Number.isInteger(i)&&d.lines[i]?.extra&&!d.lines[i]?.menuSetup?.confirmed);return i});
   check(new Set(choices).size===choices.length,'Remove repeated extras');
   const selections=await validatePicks(db,d,x);
   const details=[],seen=new Set(),packageChoices=[];
   for(const v of list(x.packageChoices||[],39)){
    const session=str(v.session,180),key='package:'+session;
    check(mealRows(d).some(m=>m.name===session)&&!seen.has(key)&&!selections.some(q=>q.session===session&&(!q.items||q.items.length)),'Choose a package or individual items for this meal');
    seen.add(key);
    const b=v.bundleId?(await settings(db)).config.bundles?.find(p=>p.published&&p.id===v.bundleId):null;
    check(b||(!v.bundleId&&d.menu?.plans?.some(p=>p.session===session)),'Check the selected package');
    const choice={session};
    if(b){
     choice.plan={...b.menu.plans[0],session,packageName:b.name,itemsLater:true};
     choice.drinks=b.menu.drinks.map(m=>({...m,session,groups:[],items:[]}));
     check(!selections.some(q=>q.session===session),'Select drinks separately after the package is agreed');
    }
    packageChoices.push(choice);
    details.push(session+' · '+(b?b.name+' · £'+(b.price/100).toFixed(2)+' per guest':'Current package')+' · Choose items later in Planning')
   }
   for(const item of list(x.staff||[],100)){
    const f=[d,...d.functions||[]][item.index],k=item.index+'-'+item.role;
    check(Number.isInteger(item.index)&&f&&roles.some(([name])=>name===item.role)&&!seen.has(k)&&Number.isInteger(item.qty)&&item.qty>=1&&item.qty<=100,'Check additional staff quantities');
    const amount=staffCharge(f,item.role,item.qty);
    seen.add(k);details.push((item.index?f.name:d.firstFunction||d.title)+' · '+item.qty+' × '+item.role+' · chargeable · '+(amount?'estimated £'+(amount/100).toFixed(2)+' incl. VAT':'quote required'));
   }
   for(const item of list(x.arrangements||[],60)){
    const f=[d,...d.functions||[]][item.index],k=item.index+'-'+item.part;
    check(Number.isInteger(item.index)&&f&&!seen.has(k)&&['Transportation','Waste management','CCLG'].includes(item.part)&&['Please arrange and quote','Client to arrange','Please check with venue'].includes(item.value),'Check arrangement requests');
    seen.add(k);details.push((item.index?f.name:d.firstFunction||d.title)+' · '+item.part+' · '+item.value);
   }
   if(x.services?.length){
    const options=await proposalServices(db);
    for(const m of list(x.services,39)){
     check(!seen.has(m.session)&&options.some(v=>v.id===m.style)&&mealRows(d).some(v=>v.name===m.session),'Check meal service');
     seen.add(m.session);details.push(m.session+' · Requested service · '+m.style);
    }
   }
   const ratings=await tasting(db,d,x.ratings);
   for(const v of ratings)details.push('Tasting · '+v.name+(v.score?' · '+v.score+'/5':'')+(v.favourite?' · Favourite':''));
   if(x.negotiation){
    check(!d.signature&&['Shared','Viewed','Changes requested'].includes(row.stage),'Price discussion is available on an issued unsigned proposal');
    const {kind,item,offer}=x.negotiation;
    check(['Negotiate price','Question','Change inclusions','Request upgrade'].includes(kind),'Check request type');
    check(!item||[...d.lines,...(d.packageSummary?.items||[])].some(a=>(a.name||a.title)===item),'Check the selected item');
    check(offer||str(x.text,3000),'Enter a comment or suggested total');
    details.push(kind+' · '+(item||'Whole proposal')+(offer?' · Suggested total incl. VAT £'+(money(offer)/100).toFixed(2):''));
   }
   for(const b of beerRequests)details.push('Draught beer · '+b.name+' × '+b.qty+' · £'+(b.salePence/100).toFixed(2)+' per keg ex VAT · Sales to confirm');
   const text=[...details,x.section&&x.section!=='General'?'Regarding '+str(x.section,40):'',str(x.text,3000)].filter(Boolean).join('\n');
   check(text||selections.length||choices.length,'Select an option or enter a change');
   await persist(d.signature?row.stage:'Changes requested',{...d,requests:[...(d.requests||[]),{text,selections,...(beerRequests.length?{beerKegs:beerRequests}:{}),...(x.negotiation?.offer?{offer:x.negotiation.offer}:{}),...(packageChoices.length?{packageChoices}:{}),...(ratings.length?{ratings}:{}),...(x.services?.length?{services:x.services.map(({session,style})=>({session,style}))}:{}),choices:choices.map(i=>d.lines[i].title),at:now(),afterSignature:!!d.signature}]});
   return res({ok:true,id});
  }
  if(action==='reply'&&write){
   const request=Number.isInteger(x.index)&&d.requests?.[x.index];
   check(request&&!request.reply,'Request unavailable or already answered',409);
   const message=str(x.message,2000);
   check(message,'Enter a reply for the client');
   request.reply={message,at:now()};
   await persist(row.stage,d);
   return res({ok:true,id});
  }
  if(action==='save'&&write){
   check(!d.signature,'Signed proposals are locked');
   const data=clean(x.data,await options(),row.owner===actor?profile:d.profile);
   await checkBeerKegLines(db,data.lines);
   if(flow&&data.lead)data.lead.manager=data.profile?.display_name||'';
   const {paymentLink:link,layout,intro}=(await settings(db)).config;
   data.intro=d.intro??intro;
   if(layout)data.layout=layout;
   if(live&&data.sessions.length)data.catering=true;
   if(link)data.paymentLink=link;
   await includeMenu(db,data,x.data.menu);
   data.requests=d.requests||[];
   if(data.email===d.email&&data.client===d.client){
    if(d.wineRelease)data.wineRelease=d.wineRelease;
    if(d.wineSelection)data.wineSelection=d.wineSelection;
    if(d.wineRequested)data.wineRequested=d.wineRequested;
    if(d.menu?.wines){data.menu??={food:[],drinks:[]};data.menu.wines=d.menu.wines;}
   }
   if(costing&&x.budget)data.staffBudget=budget(x.budget);else if(d.staffBudget)data.staffBudget=d.staffBudget;
   if(x.data.milestones||d.milestones)data.milestones=cleanDates(x.data.milestones||d.milestones,data.date);
   if(d.alerts)data.alerts=d.alerts;
   const sameMeals=data.date===d.date&&data.venueId===d.venueId&&data.sessions.length===d.sessions.length&&
    data.sessions.every((m,i)=>m.name===d.sessions[i].name&&m.hall===d.sessions[i].hall&&m.pax===d.sessions[i].pax);
   if(sameMeals&&d.guests)data.guests=d.guests;
   if(sameMeals&&d.guestCounts)data.guestCounts=d.guestCounts;
   if(data.studio&&row.invitation&&data.email===d.email&&data.client===d.client&&data.venueId===d.venueId&&!data.signature&&data.lead?.status!=='Cancelled'){if(d.inviteToken)data.inviteToken=d.inviteToken;await persist('Draft',data);}
   else await persist('Draft',data,null,null);return res({ok:true,id});
  }
  if(action==='share'&&write){
   if(flow&&!d.signature){
    check(row.owner,'Assign a sales executive first',409);
    const savings=await flow.authorizeIssue(id,row.rev,d);
    if(savings)d.approvedSavings=savings;else delete d.approvedSavings
   }
   check(row.stage!=='Changes requested','Review and save the requested changes first');
   ready(d);
   if(!d.signature&&live&&d.catering)for(const m of mealRows(d))check(d.menu?.plans?.find(p=>p.session===m.name)?.courses.every(c=>c.limit>0),'Set service, courses and dish allowances for '+m.name);
   if(!d.signature&&d.menu){
    await validatePicks(db,d,d.menu)
   }
   for(const media of mediaIds(d))check(await sql('SELECT id FROM sales_gallery WHERE id=?',media).first(),'Choose a saved gallery item');
   const {config}=await settings(db);
   const short=!!env.AUTH_RATE_SECRET&&env.AUTH_RATE_SECRET.length>=32;
   check(!live||short,'Portal access is not configured',503);
   const token=(short?'p5-':'')+uuid(),code=short?await newPortalPin(env.AUTH_RATE_SECRET,id,token):uuid().replaceAll('-',''),expires=new Date(Date.now()+config.validDays*86400000).toISOString();
   d.inviteToken=token;d.sharedDay=localDay(new Date());
   await persist(d.signature?row.stage:'Shared',d,short?await portalProof(env.AUTH_RATE_SECRET,id,token,code):await hash(id+':'+token+':'+code),expires);
   const delivery=await notifyRelease(env,url.origin,{kind:action,id,rev:row.rev+1});
   const link=url.origin+'/proposal#'+id+'/'+token;
   const message=short?'Hello '+d.client+',\n\nYour proposal is ready.\n\n'+portalInstructions(link,code)+'\n\nRagasaan':'';
   return res({ok:true,id,delivery,link,code,expires,...(short?{message}:{})});
  }
  if(action==='revoke'&&write){delete d.inviteToken;await persist(d.signature?row.stage:'Draft',d,null,null);return res({ok:true,id})}
  check(d.signature,'A signed contract is required');
  if(client&&action==='accountDecision'&&book){
   check(x.accountRev===book.rev,'Refresh the account first',409);
   const by=str(x.name);check(by.length>=2&&str(x.email).toLowerCase()===d.email.toLowerCase(),'Enter the signer and proposal email');
   const choice=decide(book,{id:x.extra,status:x.status},'client');
   await append(db,accountKey,book.rev,'Client','Decision',{...choice,by},{caseId:id,caseRev:row.rev});
   return res({ok:true,id})
  }
  if((write&&action==='quote')||(client&&action==='decide')){
   const item=Number.isInteger(x.index)&&d.requests?.[x.index];
   check(item?.afterSignature,'Select a post-contract request');
   if(action==='quote'){
    check(!item.quote,'Already quoted',409);
    const description=str(x.description,1000),amount=money(x.amount),due=date(x.due);
    check(description&&amount>0,'Enter the scope and price including VAT');
    money(payable(d)+amount);
    item.quote={description,amount,due,status:'offered',at:now(),revision:row.rev+1};
    item.reply??={message:'Please review the add-on quote below.',at:now()};
   }else{
    const q=item.quote;
    check(q?.status==='offered'&&q.revision===x.quoteRevision,'Reopen the latest quote',409);
    check(typeof x.accept==='boolean','Choose accept or decline');
    const name=str(x.name);
    check(name.length>=2&&str(x.email).toLowerCase()===d.email.toLowerCase(),'Enter your full name and proposal email');
    if(x.accept)money(payable(d)+q.amount);
    if(item.change&&x.accept){
     check(q.directorAt,'Awaiting Director approval',409);
     const scope={sessions:d.sessions,functions:d.functions,additional:[...d.additional||[],...item.change.additional||[]]};
     await includeMenu(db,scope,item.change.menu);
     check(JSON.stringify(scope.menu||{plans:[],food:[],drinks:[]})===JSON.stringify(item.change.menu),'Menu changed. Contact your planner.',409);
     writes=await planWrites({sql,row,d,actor:'Client',change:item.change,eventMenu,mealService});
     applyUpdate(d,item.change);
    }
    Object.assign(q,{status:x.accept?'accepted':'declined',by:name,decidedAt:now()});
   }
   await persist(row.stage,d);
   return res({ok:true,id});
  }
  if(action==='reviewChange'&&canReview){
   check(d.signature&&['Signed','Confirmed'].includes(row.stage),'A signed booking is required');
   check(!(d.requests||[]).some(v=>v.change&&['reviewed','offered'].includes(v.quote.status)),'Finish the current amendment first',409);
   const prior=mealRows(d);
   check(x.rows?.length===prior.length,'Review all meals');
   const rows=prior.map((m,i)=>{
    const v=x.rows[i];check(m.name===v?.name&&Number.isInteger(v.pax)&&v.pax>0&&v.pax<=100000,'Check guests for '+m.name);
    return {name:m.name,pax:v.pax}
   });
   const menu=x.menu||{plans:[],food:[],drinks:[]};
   const {setups,additional}=prepareSetups(d,x.setups||[],menu);
   const scope={sessions:d.sessions,functions:d.functions,additional:[...d.additional||[],...additional]};
   await includeMenu(db,scope,menu);
   const amount=money(x.amount),due=date(x.due),description=str(x.description,1000);
   check(description&&amount>=0,'Describe the changes and confirm any additional cost');
   money(payable(d)+amount);
   if(d.catering)for(const m of rows)check(scope.menu?.plans?.find(p=>p.session===m.name)?.courses.every(c=>c.limit>0),'Check service, courses and dish allowances for '+m.name);
   const change={rows,...(setups.length?{setups,additional}:{}),menu:scope.menu||{plans:[],food:[],drinks:[]}};
   const q={description,amount,due,status:'reviewed',at:now(),revision:row.rev+1};
   d.requests??=[];
   check(d.requests.length<50,'Contact Operations');
   d.requests.push({text:'Booking amendment',choices:[],at:now(),afterSignature:true,change,quote:q,reply:{message:'Reviewed by Planning',at:now()}});
   await persist(row.stage,d);return res({ok:true,id})
  }
  if(action==='approveChange'&&director){
   const item=Number.isInteger(x.index)&&d.requests?.[x.index];check(item?.change&&item.quote.status==='reviewed'&&typeof x.accept==='boolean','Review the current amendment',409);
   item.quote.status=x.accept?'offered':'returned';item.quote.directorAt=now();
   check(!x.accept||row.invitation&&row.expires>now(),'Renew the client invitation before release',409);
   await persist(row.stage,d);
   const delivery=x.accept?await notifyRelease(env,url.origin,{kind:action,id,rev:row.rev+1}):undefined;
   return res({ok:true,id,delivery})
  }
  if(action==='approve'&&director){
   check(row.stage==='Signed'&&!d.approval&&!row.event_id,'Approval unavailable',409);
   const reason=str(x.reason,500);check(reason,'Enter the Director approval reason');
   await persist('Signed',{...d,approval:{actor,reason,at:now()}});
   return res({ok:true,id});
  }
  if(action==='confirm'&&write){
   check(row.stage==='Signed'&&!row.event_id,'Already released',409);
   check(d.approval?.actor||(d.schedule[0]?.amount>0&&paid>=d.schedule[0].amount),'Record the full deposit or obtain Director approval before confirmation');
   await persist('Releasing',d);
   const transferNotes=f=>[operationalNotes(f),...(f.packageSummary?.items||[]).map(a=>'Proposal · '+a.name+' · '+a.qty+' '+a.unit+(a.info?' · '+a.info:''))].filter(Boolean).join('\n');
   const contacts={clientContactEmail:d.email||'',clientContactName:d.client.slice(0,80),clientContactPhone:(d.phone||d.lead?.mobile||'').slice(0,35),...(d.brideName?{brideName:d.brideName}:{}),...(d.groomName?{groomName:d.groomName}:{})};
   const first={...contacts,...eventMenu(d,0),arrangementNotes:transferNotes(d),title:d.title,date:d.date,eventType:d.type,venueId:d.venueId,hall:d.hall,sessions:planningSessions(d,0).map(m=>({name:m.name,pax:m.pax,hall:m.hall||d.hall,...(m.children!=null?{children:m.children}:{}),...(m.drinksPax!=null?{drinksPax:m.drinksPax}:{}),...(m.time?{sessionTime:m.time}:{}),...mealService(d,m.name)}))};
   const group=d.functions?.length?[{...first,name:d.firstFunction},...d.functions.map((f,i)=>({...f,eventType:knownEventType(f.name),sessions:planningSessions(d,i+1).map(m=>({...m,...mealService(d,functionMeal({...f,meal:m.name},i))}))}))]:null;
   const result=await create(group?group.map((f,i)=>({...contacts,...f,...eventMenu(d,i),arrangementNotes:transferNotes(i?d.functions[i-1]:d),title:(proposalCode(d)+'-'+String(i+1).padStart(2,'0')+' · '+f.name+' · '+d.title).slice(0,100)})):first);
   if(!result.ok){
    await sql("UPDATE sales_cases SET stage='Signed' WHERE id=? AND stage='Releasing' AND rev=?",id,row.rev+1).run();
    return res({error:result.message||result.error},result.status||409);
   }
   await sql("UPDATE sales_cases SET stage='Confirmed',event_id=?,updated=?,data=? WHERE id=? AND stage='Releasing'",result.id,now(),JSON.stringify(group?{...d,planningIds:result.ids}:d),id).run();
   return res({ok:true,id,event:result.id});
  }
  const pending=await sql('SELECT * FROM sales_checkout WHERE case_id=?',id).first();
  if(action==='bank'&&finance){
   check(!pending,'Reconcile the outstanding Stripe checkout first');
   const ref=str(x.reference),n=money(x.amount);
   check(ref&&n>0&&n<=payable(d)-paid,'Check reference and balance');
   const result=await sql('INSERT OR IGNORE INTO sales_receipts SELECT ?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM sales_checkout WHERE case_id=?) AND (SELECT COALESCE(SUM(amount),0) FROM sales_receipts WHERE case_id=?)=?','bank:'+ref,id,n,'Bank transfer',actor,now(),id,id,paid).run();
   check(result.meta.changes,'Duplicate reference or balance changed');return res({ok:true,id});
  }
  if(client&&action==='pay'&&!pending){
   let due=0;for(const r of [...d.schedule,...supplements(d)]){due+=r.amount;if(due>paid)break}
   const n=due-paid;check(n>0,'No balance due');
   const c=await stripe(env,'',{mode:'payment',client_reference_id:id,'line_items[0][quantity]':'1','line_items[0][price_data][currency]':'gbp','line_items[0][price_data][unit_amount]':String(n),'line_items[0][price_data][product_data][name]':'Event instalment '+id.slice(0,8),success_url:url.origin+'/proposal?return=success',cancel_url:url.origin+'/proposal?return=cancel'},'sale-'+id+'-'+row.rev+'-'+paid+'-'+Math.floor(Date.now()/3600000));
   verifyCheckout(c,id,n);check(c.status==='open'&&c.payment_status==='unpaid'&&hosted(c),'Stripe test checkout unavailable');
   const r=await sql('INSERT OR IGNORE INTO sales_checkout SELECT ?,?,? WHERE (SELECT COALESCE(SUM(amount),0) FROM sales_receipts WHERE case_id=?)=?',id,c.id,n,id,paid).run();
   check(r.meta.changes,'Reopen to review Stripe status');
   return res({ok:true,url:c.url});
  }
  if(action==='check'&&!pending)return res({error:'No pending checkout. Review your receipts and balance.'},409);
  if((action==='check'||client&&action==='pay')&&pending){
   const c=await stripe(env,'/'+encodeURIComponent(pending.reference));
   verifyCheckout(c,id,pending.amount);check(c.id===pending.reference,'Payment does not match');
   if(c.payment_status==='paid'){
    check(c.status==='complete','Checkout is not complete');
    await db.batch([sql('INSERT OR IGNORE INTO sales_receipts VALUES(?,?,?,?,?,?)',c.id,id,pending.amount,'Stripe test',actor,now()),sql('DELETE FROM sales_checkout WHERE reference=?',c.id)]);
    return res({ok:true,id,message:'Stripe verified payment. Your balance has been updated.'});
   }else if(c.status==='expired'){
    await sql('DELETE FROM sales_checkout WHERE reference=?',c.id).run();
    return res({ok:true,id,message:'Checkout expired. Start a new checkout to pay.'});
   }
   else if(action==='pay'&&c.status==='open'&&hosted(c))return res({ok:true,url:c.url});
   else return res({ok:true,message:'Payment not yet received.'});
  }
  return res({error:'No available action or pending checkout'},409);
 }catch(err){return res({error:err.status?err.message:'Unable to complete this request. Check the current revision.'},err.status||500)}
}

export function packageItems(pkg,groups){
 const result=[],seen=new Set();
 for(const entry of list(groups,100)){
  const group=pkg.groups.find(g=>g.id===entry.id);
  check(group&&!group.fixed&&!seen.has(group.id),'Reload drinks options');
  seen.add(group.id);
  const labels=list(entry.labels,100);
  check(new Set(labels).size===labels.length&&(!group.limit||labels.length<=group.limit),'Review '+group.name);
  for(const label of labels){
   check(group.choices.some(c=>c.label===label),'Invalid drinks choice');
   result.push(group.name+' · '+str(label,220));
  }
 }
 return list(result,100);
}

const functionMeal=(f,i)=>String(i+2).padStart(2,'0')+' · '+f.name+' · '+f.meal;
function mealService(d,session){
 const plan=d.menu?.plans?.find(p=>p.session===session);
 if(!plan)return {};
 return {style:plan.style,courseSelection:requiresCourseSelection(plan.style)?plan.courses.map(({course,style})=>({course,style})):[]};
}
async function readPlans(db,d,plans){
 if(!plans?.length)return [];
 const options=await proposalServices(db),seen=new Set();
 return list(plans,60).map(p=>{
  const session=p.session,style=p.style;
  check(!seen.has(session)&&session&&mealRows(d).some(m=>m.name===session),'Check menu meal names');
  seen.add(session);
  check(options.some(o=>o.id===style),'Select a meal service');
  const courses=list(p.courses,courseNames.length).map(c=>{
   const limit=c.limit;
   check(limit==null||Number.isSafeInteger(limit)&&limit>=1&&limit<=100,'Allow 1–100 dishes or leave the limit blank');
   return {course:c.course,style:c.style,...(limit!=null?{limit}:{})};
  });
  check(courses.length&&normalizeSessionService({style,courseSelection:courses.map(({course,style})=>({course,style}))}),'Select valid courses and service types');
  if(!requiresCourseSelection(style))check(courses.length===1&&courses[0].style===style&&courses[0].course===(['Canapé','Live Station'].includes(style)?style:'Single Menu'),'Check single service');
  const packageName=str(p.packageName,80);
  return {session,style,courses,...(p.itemsLater===true?{itemsLater:true}:{}),...(packageName?{packageName}:{})};
 });
}
async function validatePicks(db,d,x){
   const selections=[];
   const sessionFor=pick=>{
    check(mealRows(d).some(m=>m.name===pick.session),'Select an event meal');
    return pick.session;
   };
   if(x.food?.length||x.drinks?.length){
    const menu=await catalogue(db);
    const recipes=x.food?.length?new Map((await db.prepare("SELECT id,name FROM ms_dishes WHERE archived=0").all()).results.map(r=>[r.id,r.name])):new Map();
    for(const pick of list(x.food,100)){
     const dish=menu.dishes.find(m=>m.id===pick.id&&m.revision===pick.revision&&m.recipeRevision===pick.recipeRevision);
     check(dish,'Dish changed. Reload the menu.');
     const plan=d.menu?.plans?.find(p=>p.session===pick.session);
     const rule=plan?.courses.find(c=>c.course===pick.course);
     check(plan?rule:[...courseNames,'Canapés','Other'].includes(pick.course),'Select an included course');
     if(rule?.limit)check(selections.filter(s=>s.session===pick.session&&s.course===pick.course).length<rule.limit,pick.session+' · '+rule.course+' allows up to '+rule.limit+' dishes');
     check(!selections.some(s=>s.id===dish.id&&s.session===pick.session&&s.course===pick.course),'Dish already selected');
     const recipe=recipes.get(dish.recipeId||dish.id);
     check(recipe,'Dish changed. Reload the menu.');
     check(!selections.some(s=>s.session===pick.session&&s.course===pick.course&&(s.recipe||s.name)===recipe),'Recipe already selected');
     selections.push({id:dish.id,name:dish.name,...(recipe!==dish.name?{recipe}:{}),cuisine:dish.cuisine,declared:dish.declared,may:dish.may,dietary:dish.dietary,revision:dish.revision,recipeRevision:dish.recipeRevision,session:sessionFor(pick),course:str(pick.course,60)});
    }
    for(const pick of list(x.drinks,20)){
     const pkg=menu.packages.find(m=>m.id===pick.id);
     check(pkg&&pick.revision===menu.revision,'Package changed. Reload the menu.');
     check(!selections.some(s=>s.items&&s.id===pkg.id&&s.session===pick.session),'Package already selected');
     const items=packageItems(pkg,pick.groups);
     selections.push({id:pkg.id,name:pkg.name,revision:menu.revision,session:sessionFor(pick),items,type:pkg.type,groups:pick.groups.map(g=>({id:g.id,labels:g.labels}))});
    }
   }

 return selections
}
async function includeMenu(db,d,picks){
 if(!picks)return;
 const plans=await readPlans(db,d,picks.plans);
 if(plans.length)d.menu={plans};
 const selected=await validatePicks(db,d,picks);
 if(!selected.length&&!plans.length)return;
 d.menu={...(plans.length?{plans}:{}),food:selected.filter(x=>!x.items),drinks:selected.filter(x=>x.items)};
 for(const plan of plans)if(plan.itemsLater)check(!d.menu.food.some(v=>v.session===plan.session)&&!d.menu.drinks.some(v=>v.session===plan.session&&v.items.length),'Untick package only before adding items');
 for(const p of d.menu.drinks){
  const same=d.menu.drinks.filter(x=>x.type===p.type&&(x.session===p.session||p.type==='alcohol'&&d.sessions.some(m=>m.name===x.session)&&d.sessions.some(m=>m.name===p.session)));
  check(same.length===1,'Choose one soft package per meal and one alcohol package per function.')
 }
}
export function eventMenu(d,i){
 if(!d.menu&&!d.lines?.some(l=>l.menuSetup))return {};
 const menu=d.menu||{food:[],drinks:[]};
 const f=i?d.functions[i-1]:null;
 const meal=x=>planningSessions(d,i).find(m=>(f?functionMeal({...f,meal:m.name},i-1):m.name)===x.session)?.name;
 const menus=[],drinks=[],mealInstructions=[];
 for(const plan of menu.plans||[]){
  const session=meal(plan);if(!session)continue;
  const limits=plan.courses.filter(c=>c.limit).map(c=>c.course+' up to '+c.limit);
  const note=[plan.packageName&&'Package · '+plan.packageName,limits.length&&'Proposal dish limits · '+limits.join(' · '),plan.itemsLater&&'Package only · select items in Planning'].filter(Boolean).join(' · ');
  if(note)mealInstructions.push({session,note});
 }
 for(const x of menu.food){
  const session=meal(x);if(!session)continue;
  let row=menus.find(m=>m.session===session&&m.course===x.course);
  if(!row){row={session,course:x.course,time:f?.time||d.sessions.find(m=>m.name===session)?.time||'',servingType:menu.plans?.find(p=>p.session===x.session)?.courses.find(c=>c.course===x.course)?.style||'',dishes:[]};menus.push(row)}
  row.dishes.push(x.recipe||x.name)
 }
 for(const x of menu.drinks)if(meal(x))drinks.push({...x,session:meal(x)});
 if(i===0&&menu.wines?.length&&d.sessions[0]){
  const session=d.sessions[0].name,note='Wine list · '+menu.wines.map(w=>w.name+' ('+w.sku+')').join(' · ');
  const existing=mealInstructions.find(v=>v.session===session);
  if(existing)existing.note=(existing.note+' · '+note).slice(0,1800);
  else mealInstructions.push({session,note:note.slice(0,1800)});
 }
 pendingNotes(d,i,mealInstructions);
 return {menus,drinks,...(mealInstructions.length?{mealInstructions}:{})}
}

