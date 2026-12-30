import {tastingCards,eligibleTastingCard,tastingCardText} from './tasting-cards.mjs';
import {tastingLimits,tastingRights,validTastingPolicy,storedTastingPolicy} from './tasting-access.mjs';
import {tastingStatus} from './tasting-status.mjs';
import {dayCuisine,defaults,london,schedule,validDate} from './tasting-rules.mjs';
import {tastingEvents} from './tasting-events.mjs';
import {sendConnectedGmail} from './email-accounts.mjs';
import {checkout,paymentMode} from './tasting-payments.mjs';
import {word} from './tasting-word.mjs';
import {PRODUCTION_ORIGIN} from './public/menu-staging-origin.mjs';

function requireThat(ok,message='Access denied'){
 if(!ok)throw Object.assign(Error(message),{expected:true});
}
function clean(s,n=120){
 requireThat(typeof s==='string'&&s.length<=n&&!/[\x00-\x08\x0b-\x1f]/.test(s),'Check field length or characters');
 return s.trim();
}
const version='SELECT coalesce(max(revision),0) FROM tasting_history';
export async function tastings(env,access,x,origin,load=tastingEvents){
 const {client,session,kitchen}=access;
 const db=env.DB,actor=client?'client:'+client:session?.id,now=london();
 const result=(r,status=200)=>Response.json(r,{status,headers:{'Cache-Control':'no-store'}});
 try{
  requireThat(client||access.manager||access.planner||access.sales);
  let rev=Object.values(await db.prepare(version).first())[0];
  const state=new Map((await db.prepare('SELECT id,value FROM tasting_state').all()).results.map(r=>[r.id,JSON.parse(r.value)]));
  if((kitchen||access.kitchenTab)&&x.op!=='read')return result({error:'Kitchen tasting access is read-only.'},403);
  const policy=storedTastingPolicy(state.get('access'));
  requireThat(validTastingPolicy(policy),'Invalid tasting access settings.');
  const {rights,enabled,manage}=tastingRights(access,policy);
  if(!rights.view)return result({error:'Food tasting access is disabled for this role.',denied:true},403);
  const manager=enabled('Director')||enabled('Operations')||enabled('Admin')||enabled('Kitchen');
  const planner=enabled('Planner'),sales=enabled('Sales'),staff=!!(session?.id&&(planner||sales));
  const director=enabled('Director')&&!!rights.decideException;
  const operations=!!(access.operations&&manager&&rights.approve);
  const requirePermission=permission=>requireThat(rights[permission],'Your tasting access does not allow this action.');
  const savedConfig=state.get('settings')||defaults;
  const config={...savedConfig,tags:[...new Set([...savedConfig.tags,'Multicuisine','SPL Tastings','Express Tasting'])]};
  const days=[],bookings=[];
  for(const [key,v] of state){
   if(key.startsWith('day:'))days.push(v);
   if(key.startsWith('book:')&&!v.cancelled&&v.slot)bookings.push(v);
  }
  const slots=schedule(days,config,bookings,now);
  // Capacity for one staff request only. Never publish a day or change its modes.
  function privateSession(slot,exclude){
   if(typeof slot!=='string'||!validDate(slot.slice(0,10)))return;
   const day={date:slot.slice(0,10),cuisine:'Private',enabled:true,slots:Array.from({length:4},()=>({mode:'Open'}))};
   return schedule([day],config,bookings.filter(b=>b.id!==exclude),now).find(v=>v.slot===slot);
  }
  // Keep one source of truth for moves, day changes, print and Word.
  const byDay=new Map(days.map(day=>[day.date,dayCuisine(day)]));
  for(const booking of bookings){
   delete booking.tag;
   booking.cuisine=booking.approvedCuisine||byDay.get(booking.slot.slice(0,10))||'Cuisine pending';
  }
  const {sources,target,busy}=await load(db,{...access,manager,planner,sales},x.key);
  let t=target;
  // On dual-role accounts, scope booking actions to the role for this event.
  function rightsFor(source){
   const role=client?'Client':source?.charge&&sales?'Sales':planner?'Planner':'Sales';
   return enabled(role)?Object.fromEntries(policy[role].map(k=>[k,true])):{};
  }
  const requests=[];
  if(!client&&(director||staff)){
   for(const [key,r] of state){
    if(!key.startsWith('exception:')||(!director&&r.owner!==actor))continue;
    const used=bookings.some(b=>b.key===key);
    const spent=!used&&Array.from(state.entries()).some(([k,b])=>k.startsWith('book:')&&b.key===key&&b.cancelled);
    requests.push({key,...r,canDecide:!!director&&r.owner!==actor&&r.status==='Pending',status:spent?'Used':used?'Booked':r.status});
    if(!staff||r.owner!==actor||r.status!=='Approved'||spent)continue;
    const item={key,alias:key,title:r.title,venue:r.venue,date:r.date,team:r.requester,confirmed:false,exception:true,charge:!!sales,menu:''};
    sources.push(item);
    if(x.key===key)t=item;
   }
  }
  if(!client&&!staff){sources.length=0;t=null;}
  for(const source of sources){
   source.rights=rightsFor(source);
   source.bookingEnabled=(state.get('invite:'+source.key)||state.get('invite:'+source.alias))?.enabled===true;
   if(!source.rights.deposit)source.charge=false;
   if(!source.rights.remind)source.email='';
  }
  const allowed=new Map(sources.flatMap(r=>[[r.key,r],[r.alias,r]]));
  const visible=bookings.filter(b=>manager&&!client||allowed.has(b.key));
  const b=t&&visible.find(v=>allowed.get(v.key)===t);
  // A proposed change stays separate from an accepted booking. No payment
  // or allocation is made until Operations checks the current availability.
  const reviews=[];
  let mine;
  for(const [recordId,record] of state){
   if(!recordId.startsWith('book:')||!record.review||record.cancelled)continue;
   const r=record.review,source=allowed.get(record.key);
   if(t&&source===t)mine=record;
   if(!operations&&!source)continue;
   const {title,slot,guests,requestedCuisine,notes,status,reason}=r;
   reviews.push({id:record.id,key:source?.key||record.key,title,slot,guests,requestedCuisine:requestedCuisine||byDay.get(slot.slice(0,10))||"To confirm",notes,status,reason,imported:!!r.imported,manualTime:r.manualTime,
    withdraw:!!(record.slot?source?.rights.change:source?.rights.request),daily:byDay.get(slot.slice(0,10)),change:!!record.slot,editable:!!source,
    ...(operations?{legacyNotes:r.legacyNotes,menu:r.menu,team:r.team,venue:r.venue,requestedAt:r.requestedAt}:{})});
  }
  const fee=t&&(b?.fee??mine?.review?.fee??state.get('fee:'+t.key)?.amount??0);
  const id='book:'+(b?.id||mine?.id||crypto.randomUUID());
  const save=async(key,value)=>{
   requireThat(rev===x.rev,'Calendar changed. Refresh before saving.');
   const change=await db.prepare('INSERT INTO tasting_state(id,value,actor) SELECT ?,?,? WHERE ('+version+')=? ON CONFLICT(id) DO UPDATE SET value=excluded.value,actor=excluded.actor,stamp=CURRENT_TIMESTAMP').bind(key,JSON.stringify(value),actor,rev).run();
   requireThat(change.meta.changes===1,'Calendar changed. Refresh before saving.');
   return result({ok:true});
  };
  if(x.op==='invite'){
   requireThat(!client&&staff&&t&&t.rights.request,'Only the responsible coordinator or sales team can enable booking.');
   requireThat(typeof x.enabled==='boolean');
   return await save('invite:'+t.key,{enabled:x.enabled});
  }
  if(x.op==='access'){
   requireThat(manage,'Only a Director or Admin can manage tasting access.');
   requireThat(validTastingPolicy(x.policy),'Invalid permissions for this role.');
   return await save('access',x.policy);
  }
  const globalActions={settings:'settings',day:'days',openDays:'days',word:'export',outcome:'outcome',requestException:'exception'};
  if(Object.hasOwn(globalActions,x.op))requirePermission(globalActions[x.op]);
  if(x.op==='eventSummary'){
   requireThat(!client&&!kitchen&&typeof x.key==='string'&&x.key.startsWith('e:'));
   const event=t||(manager&&(await load(db,{client:x.key},x.key)).target);
   requireThat(event&&event.alias===x.key,'Tasting information unavailable for this event.');
   const linked=[...state].filter(([k,b])=>k.startsWith('book:')&&[event.key,event.alias].includes(b.key)).map(([,b])=>b);
   const summary=tastingStatus(linked,now);
   return result({ok:true,rev,...summary,canUpdate:!!(rights.outcome&&t?.assigned&&planner&&summary.id&&(summary.doneAt||summary.canComplete))});
  }
  if(x.op==='outcome'){
   requireThat(!client&&!kitchen&&planner&&t?.assigned&&b&&b.id===x.id,'Only the assigned planner can record the outcome.');
   requireThat(b.slot<=now&&b.review?.status!=='Pending','The session has not started or a change is pending.');
   requireThat(typeof x.done==='boolean','Select an outcome.');
   return await save(id,{...b,decisions:{selected:clean(x.selected||'',2000),changes:clean(x.changes||'',1500),pending:clean(x.pending||'',1500)},doneAt:b.doneAt||(x.done?now:null),updatedBy:actor});
  }
  if(x.op==='read'){
   if(kitchen)sources.splice(0,sources.length);
   if(client)requireThat(t);
   for(const r of sources){
    delete r.staffMenu;
    if(client){delete r.team;delete r.eventId;delete r.alias}
   }
   const rows=visible.map(({receipt,reimbursement,checkout,review,opsApprovedBy,updatedBy,decisions,...v})=>({...v,...(!allowed.get(v.key)?.rights.online?{url:''}:{}),...(!client&&!kitchen?{decisions,canUpdate:!!(rights.outcome&&planner&&allowed.get(v.key)?.assigned&&v.slot<=now&&review?.status!=='Pending')}:{ }),key:allowed.get(v.key)?.key||v.key,editable:allowed.has(v.key),paid:!!receipt,refunded:!!reimbursement,online:!!checkout,...(client?{team:'',menu:v.menu||t.menu}:{}),...(kitchen?{fee:0,url:'',pending:false,paid:false,refunded:false,online:false}:!allowed.has(v.key)?{fee:0,url:'',pending:!!v.fee&&!receipt}:{})}));
   return result({ok:true,rev,now,config,kitchenView:!!kitchen,rights,...(manage?{accessPolicy:policy,limits:tastingLimits}:{}),manager:!!manager,canBook:!!(client||staff&&sources.length),staff,operations,reviews,director:!!director,requests,sources,selected:t?.key,busy,fee:kitchen?0:fee,
    tastingCards:await tastingCards(db),slots:client&&!t?.bookingEnabled?[]:client?slots.filter(s=>s.state==='Open'&&(!t.date||s.slot.slice(0,10)<=t.date)||s.slot===b?.slot):slots,rows,payments:paymentMode(env,origin),mail:origin===PRODUCTION_ORIGIN&&env.TASTING_REMINDERS==='yes'});
  }
  requireThat(x.rev===rev,'Calendar changed. Refresh before saving.');
  if(x.op==='decideTasting'){
   const old=state.get('book:'+x.id),r=old?.review;
   requireThat(operations&&old&&!old.cancelled&&r?.status==='Pending'&&['Approved','Declined'].includes(x.decision),'Operations approval required or request already resolved.');
   if(x.decision==='Declined'){
    return await save('book:'+x.id,{...old,review:{...r,status:'Declined',reason:clean(x.reason||'',300),decided:now}});
   }
   if(r.imported){
    requireThat(typeof x.slot==='string'&&x.slot.slice(0,10)===r.slot.slice(0,10)&&Number.isInteger(x.guests)&&x.guests>0,'Confirm a session on the requested date and enter the guest count.');
    r.slot=x.slot;r.guests=x.guests;
    r.fee=state.get('fee:'+old.key)?.amount??0;
    r.requestedCuisine=clean(x.requestedCuisine||'',100)||byDay.get(x.slot.slice(0,10));
   }
   const slot=slots.find(v=>v.slot===r.slot);
   // Exclude only this booking when rechecking the table it already holds.
   const available=r.privateRequest?privateSession(r.slot,old.id):old.slot===r.slot?schedule(days,config,bookings.filter(v=>v.id!==old.id),now).find(v=>v.slot===r.slot):slot;
   requireThat(available?.state==='Open'&&available.enabled,'Session closed, full or past cutoff. Decline and request another time.');
   const table=available.free.find(v=>v.size>=r.guests)?.table;
   requireThat(table,'No suitable free table. Request another time.');
   let type=r.type;
   if(old.key.startsWith('exception:')){
    requireThat(state.get(old.key)?.status==='Approved','Director approval needed.');
   }else{
    const {target:linked}=await load(db,{client:old.key},old.key);
    requireThat(linked&&(!linked.date||r.slot.slice(0,10)<=linked.date),'Event no longer eligible for this date.');
    if(r.imported)Object.assign(r,{title:linked.title,date:linked.date,venue:linked.venue,team:linked.team,menu:linked.staffMenu||linked.menu||r.menu});
    type=linked.confirmed?'Full':'Express';
   }
   const {review,...base}=old;
   return await save('book:'+x.id,{...base,slot:r.slot,table,guests:r.guests,fee:r.fee,title:r.title,date:r.date,venue:r.venue,team:r.team,
    type,cardId:r.cardId||'',tastingMenu:r.tastingMenu||'',menu:r.menu,notes:r.notes,approvedCuisine:r.requestedCuisine,opsApprovedAt:now,opsApprovedBy:actor});
  }
  if(x.op==='requestException'){
   requireThat(staff);
   const title=clean(x.title),venue=clean(x.venue||''),reason=clean(x.reason,500),date=x.date||'';
   requireThat(title&&reason&&(!date||validDate(date)&&date>=now.slice(0,10)),'Enter the client or event, reason and a valid event date if known.');
   requireThat(!requests.some(v=>v.owner===actor&&v.title.toLowerCase()===title.toLowerCase()&&v.date===date&&['Pending','Approved','Booked'].includes(v.status)),'A request already exists for this client.');
   return await save('exception:'+crypto.randomUUID(),{owner:actor,requester:session.username||actor,title,date,venue,reason,status:'Pending',requested:now});
  }
  if(x.op==='decideException'){
   const request=state.get(x.request);
   requireThat(director&&!client&&x.request?.startsWith('exception:')&&request?.status==='Pending'&&request.owner!==actor,'Only another Director can decide an outstanding request.');
   requireThat(['Approved','Declined'].includes(x.decision));
   return await save(x.request,{...request,status:x.decision,decided:now,decidedBy:actor});
  }
  if(x.op==='word'){
   requireThat(!client&&validDate(x.from));
   const to=x.to??new Date(Date.parse(x.from)+6*86400000).toISOString().slice(0,10);
   requireThat(validDate(to)&&to>=x.from,'Check the tasting date range.');
   const person=clean(x.person||'',300);
   const list=visible.filter(b=>b.slot>=x.from&&b.slot.slice(0,10)<=to&&
    (!person||(b.team||'Unassigned').split(' · ').some(name=>name.trim()===person)))
    .sort((a,b)=>a.slot.localeCompare(b.slot)||a.table-b.table);
   requireThat(list.length,'No matching bookings for these dates');
   return new Response(word(list),{headers:{'Cache-Control':'no-store','Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','Content-Disposition':'attachment; filename="Tastings-'+x.from+'.docx"'}});
  }
  if(x.op==='settings'){
   const {tables,weekday,time,tags}=x;
   requireThat(manager&&Array.isArray(tables)&&tables.length&&tables.length<=40&&tables.every(n=>Number.isInteger(n)&&n>0&&n<=50)&&Number.isInteger(weekday)&&weekday>=1&&weekday<=5&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time)&&Array.isArray(tags)&&tags.length&&tags.length<=40&&tags.every(v=>clean(v,40)),'Check capacity, tags and cutoff');
   requireThat(bookings.every(v=>v.slot<now||tables[v.table-1]>=v.guests),'Move affected bookings before reducing capacity');
   return await save('settings',{tables,weekday,time,tags});
  }
  if(x.op==='openDays'){
   requireThat(manager&&!client&&Array.isArray(x.dates)&&x.dates.length&&x.dates.length<=366,'Select between 1 and 366 tasting dates.');
   const dates=[...new Set(x.dates)].sort();
   requireThat(dates.every(d=>validDate(d)&&d>=now.slice(0,10)),'Choose current or future dates.');
   requireThat(config.tags.includes(x.cuisine)&&Array.isArray(x.modes)&&x.modes.length===4&&x.modes.every(m=>['Auto','Open','Closed'].includes(m)),'Choose a cuisine and four session settings.');
   const batch=dates.map(date=>{
    const old=state.get('day:'+date);
    requireThat((!old||old.enabled===false||old.slots.every(s=>s.mode==='Closed'))&&!bookings.some(b=>b.slot.startsWith(date)),date+' already has sessions or bookings. Edit that day separately.');
    const value={date,cuisine:x.cuisine,enabled:true,slots:x.modes.map(mode=>({mode}))};
    requireThat(schedule([value],config,[],now).some(s=>s.state==='Open'),date+' has no available session. Check the cutoff and times.');
    return value;
   });
   // One guarded statement. SQLite evaluates the source before firing row triggers.
   const change=await db.prepare(`INSERT INTO tasting_state(id,value,actor)
     SELECT 'day:'||json_extract(value,'$.date'),value,? FROM json_each(?)
     WHERE (`+version+`)=?
     ON CONFLICT(id) DO UPDATE SET value=excluded.value,actor=excluded.actor,stamp=CURRENT_TIMESTAMP`).bind(actor,JSON.stringify(batch),rev).run();
   requireThat(change.meta.changes===batch.length,'Calendar changed. Refresh before saving.');
   return result({ok:true,count:batch.length});
  }
  if(x.op==='day'){
   requireThat(manager&&validDate(x.date)&&x.date>=now.slice(0,10)&&Array.isArray(x.slots)&&x.slots.length===4,'Choose a current or future date');
   requireThat(typeof x.enabled==='boolean','Choose whether to open this date for tasting.');
   const cuisine=clean(x.cuisine||'',40),previous=byDay.get(x.date);
   requireThat(cuisine&&(config.tags.includes(cuisine)||previous===cuisine),'Choose a cuisine for the whole day.');
   requireThat(!x.slots.some(s=>s.tag||s.cuisine),'Cuisine belongs to the date only.');
   if(previous!==cuisine&&bookings.some(b=>b.slot.startsWith(x.date)))
    requireThat(x.applyToBookings===true,'Confirm the change to the advertised cuisine.');
   const list=x.slots.map(({mode})=>{
    requireThat(['Closed','Auto','Open'].includes(mode),'Check slot settings');
    return {mode};
   });
   return await save('day:'+x.date,{date:x.date,cuisine,enabled:x.enabled,slots:list});
  }
  requireThat(t&&!kitchen&&(client||staff),'Choose your own active enquiry, assigned booking or Director-approved exception.');
  const scopedAction={book:b?'change':'request',withdrawTasting:b?'change':'request',cancel:'cancel',remind:'remind',fee:'deposit',receipt:'deposit',refund:'deposit',checkout:'online',verify:'online'};
  requireThat(Object.hasOwn(scopedAction,x.op)&&t.rights[scopedAction[x.op]],'Your tasting access does not allow this action.');
  if(x.op==='withdrawTasting'){
   requireThat(mine?.review,'Request unavailable.');
   const {review,...base}=mine;
   return await save(id,base);
  }
  if(mine?.review?.status==='Pending'&&['book','fee','cancel','remind'].includes(x.op))requireThat(false,'Withdraw the pending request before changing it.');
  if(x.op==='remind'){
   requireThat(!client&&!t.exception&&!b&&env.TASTING_REMINDERS==='yes'&&origin===PRODUCTION_ORIGIN);
   const to=clean(t.email||x.email,200);
   requireThat(/^[^\s,;<>@]+@[^\s,;<>@]+\.[^\s,;<>@]+$/.test(to),'Check client email');
   const key='reminder:'+t.key;
   requireThat(state.get(key)?.day!==now.slice(0,10),'Reminder already requested today');
   await save(key,{day:now.slice(0,10)});
   try{await sendConnectedGmail(env,{to,cc:'',replyTo:'',subject:'Book your Ragasaan food tasting',body:'Please open your latest Ragasaan proposal or client portal invitation and choose Food tasting to request a table for '+t.title+'. If you need a new invitation, please reply to your planner.'});}
   catch{return result({error:'Delivery unconfirmed. Check the connected mailbox before retrying.'},409)}
   return result({ok:true});
  }
  if(x.op==='fee'){
   requireThat(t.charge&&!b&&Number.isInteger(x.amount)&&x.amount>=0&&x.amount<=1000000,'Sales must set a valid deposit before reservation');
   return await save('fee:'+t.key,{amount:x.amount});
  }
  if(b?.doneAt&&['book','cancel'].includes(x.op))requireThat(false,'This tasting is already complete.');
  if(x.op==='book'){
   requireThat(!client||t.bookingEnabled,'Your coordinator or sales team must enable tasting booking first.');
   requireThat(!b?.locking,'Payment in progress. Retry payment setup before editing.');
   const privateRequest=x.privateRequest===true;
   if(privateRequest){
    requireThat(!client&&staff&&!t.exception&&(t.eventId||sales&&t.key.startsWith('s:'))&&!b,'Choose an existing event without a tasting.');
    requireThat(clean(x.requestedCuisine||'',100),'Enter the preferred cuisine.');
    requireThat(t.staffMenu?.trim()||t.menu?.trim()||clean(x.notes||'',3000),'Add the dishes requested by the client.');
   }
   const s=privateRequest?privateSession(x.slot):slots.find(v=>v.slot===x.slot),same=b&&b.slot===x.slot;
   requireThat(s&&(same||s.enabled&&s.state==='Open'&&s.free.length),'Select an open tasting date and session.');
   const requestedCuisine=clean(x.requestedCuisine||x.cuisine||s.cuisine,100)||s.cuisine;
   requireThat(!x.tag,'Use the cuisine request field.');
   requireThat((s.state==='Open'||same&&s.slot>now&&(!client||s.state==='Full'))&&(!client||!b||slots.find(v=>v.slot===b.slot)?.state!=='Cutoff'&&b.slot>now),'Booking closed or unavailable');
   requireThat(!t.date||s.slot.slice(0,10)<=t.date,'Choose a tasting before the event');
   const table=same&&config.tables[b.table-1]>=x.guests?b.table:s.free.find(v=>v.size>=x.guests)?.table;
   requireThat(table&&Number.isInteger(x.guests)&&x.guests>0,'No suitable table available');
   let selectedCard=null;
   if(client&&x.cardId)requireThat(false,'Tasting menus are for reference only.');
   if(!client&&x.cardId){
    selectedCard=(await tastingCards(db)).find(c=>c.id===x.cardId);
    requireThat(selectedCard&&eligibleTastingCard(selectedCard,s.cuisine),'Choose a menu available for this session.');
   }
   if(!selectedCard){
    const cards=await tastingCards(db);
    selectedCard=cards.find(c=>eligibleTastingCard(c,s.cuisine)&&!['Multicuisine','Multi cuisine','SPL Tastings','Special Tasting'].includes(s.cuisine))||null;
   }
   const deposit=t.charge&&!b&&x.amount!=null?x.amount:fee;
   requireThat(Number.isInteger(deposit)&&deposit>=0&&deposit<=1000000,'Check deposit');
   const details={key:t.key,slot:s.slot,guests:x.guests,fee:deposit,title:t.title,date:t.date,venue:t.venue,team:t.team,
    type:t.confirmed?'Full':'Express',cardId:selectedCard?.id||'',tastingMenu:selectedCard?tastingCardText(selectedCard):'',menu:t.staffMenu||t.menu,notes:clean(x.notes,3000)};
   return await save(id,{...b,id:id.slice(5),key:t.key,review:{...details,...(privateRequest?{privateRequest:true}:{}),requestedCuisine,status:'Pending',requestedAt:now}});
  }
  requireThat(b);
  if(x.op==='cancel'){
   requireThat((!client||b.slot>now&&slots.find(s=>s.slot===b.slot)?.state!=='Cutoff')&&(!b.checkout||b.receipt)&&!b.locking&&(!b.receipt||b.reimbursement),'Resolve payment or refund with Sales before cancelling');
   return await save(id,{...b,cancelled:true});
  }
  if(x.op==='checkout'||x.op==='verify'){
   requireThat(paymentMode(env,origin)&&b.fee&&!b.receipt&&(x.op==='verify'?b.checkout:!b.checkout&&b.slot>now));
   // Reserve the payment attempt before calling Stripe. Retry with the
   // same idempotency key if the external response or local write is lost.
   if(!b.checkout&&!b.locking){
    await save(id,{...b,locking:true});
    x.rev=++rev;
   }
   let next;
   try{next=await checkout(env,origin,b,x.op==='verify')}catch{return result({error:'Unable to verify checkout. Contact Sales.'},409)}
   return await save(id,{...next,locking:false});
  }
  requireThat(t.charge&&fee);
  const ref=clean(x.ref);
  requireThat(ref.length>=3,'Enter the verified transaction reference');
  const field=x.op==='receipt'?'receipt':'reimbursement';
  requireThat(!Array.from(state.values()).some(v=>v[field]===ref),'Reference already recorded');
  if(x.op==='receipt'&&!b.receipt&&!b.checkout&&!b.locking)return await save(id,{...b,receipt:ref});
  if(x.op==='refund'&&b.receipt&&!b.reimbursement&&(t.confirmed||x.cancelRefund===true))return await save(id,{...b,reimbursement:ref});
  return result({error:'Payment status changed'},409);
 }catch(e){return result({error:e.expected?e.message:'Calendar unavailable. Check the tasting migration and connections.'},e.expected?409:503)}
}
