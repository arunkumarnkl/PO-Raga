import {bookingReferences,searchDetails} from './event-identity.mjs';
import {loadLookupMasters} from './po-api.mjs';
import {kitchenCatalogue} from './kitchen-catalog.mjs';
import {plannerOwnsEvent} from './weekly-planning.mjs';
import {can} from './public/permissions.mjs';
const norm=s=>String(s||'').replace(/\s*\([^()]+\)\s*$/,'').trim().toLowerCase();
const defaults=new Map();
for(const item of kitchenCatalogue){
 const key=norm(item.name);
 defaults.set(key,defaults.has(key)?null:item);
}
export function takeawayAccess(identity,role){
 const {session,kitchen,operations,director,planner,sales}=identity;
 const permitted=action=>!session.generalManager&&can(session,'takeaway',action);
 const author=!kitchen&&(operations||sales||planner&&can(session,'eventSheets','edit'));
 const accounts=role==='Finance'&&can(session,'financeStaffing','edit');
 const read=!!(permitted('view')&&(author||accounts||director||operations||kitchen));
 return {read,create:!!(author&&permitted('add')),revise:!!(author&&permitted('edit')),
  director:!!(director&&permitted('edit')),finance:accounts&&permitted('edit'),
  allOrders:!!(operations||director||accounts),kitchen,operations};
}
function requireValue(condition,message='Check order details',status=400){
 if(!condition)throw Object.assign(new Error(message),{status});
}
function value(v,max=160){
 requireValue(typeof v==='string'&&v.trim()&&v.length<=max);return v.trim()
}
function number(n,min=0,max=100000000){
 requireValue(Number.isSafeInteger(n)&&n>=min&&n<=max,'Check prices and quantities');return n
}
async function catalogue(db){
 const rows=await db.prepare('SELECT id,name,data_json FROM ms_dishes WHERE archived=0 ORDER BY name').all();
 return rows.results.map(r=>{
  const d=JSON.parse(r.data_json||'{}'),k=defaults.get(norm(r.name));
  return {id:String(r.id),name:r.name,zone:k?.zone||'',unit:k?.unit||'portion',
   allergens:Array.isArray(d.allergens)?d.allergens.join(', '):'Unverified',
   traces:Array.isArray(d.mayContain)?d.mayContain.join(', '):'Unverified'};
 });
}
export function orderData(x,items,event){
 const date=new Date(x.due+'T12:00Z');
 requireValue(Number.isFinite(+date)&&date.toISOString().slice(0,10)===x.due&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x.time),'Check collection date and time');
 requireValue(['Complimentary','Chargeable','Part chargeable'].includes(x.billing));
 requireValue(Array.isArray(x.lines)&&x.lines.length&&x.lines.length<=80,'Select 1 to 80 dishes');
 const lines=x.lines.map(l=>{
  const dish=items.find(v=>v.id===l.id);requireValue(dish&&['GREEN','PURPLE'].includes(l.zone),'Check dish and kitchen zone');
  return {...dish,unit:value(l.unit,24),zone:l.zone,qty:number(l.qty,1,10000),cost:number(l.cost),price:x.billing==='Complimentary'?0:number(l.price)};
 });
 const gross=number(lines.reduce((n,l)=>n+l.qty*l.price,0)),cost=number(lines.reduce((n,l)=>n+l.qty*l.cost,0));
 const waiver=x.billing==='Part chargeable'?number(x.waiver,1,gross-1):0;
 requireValue(x.billing==='Complimentary'||gross>waiver,'Enter a selling price');
 return {...(event?.bookingCode?{bookingCode:event.bookingCode}:{}),eventNo:event?.no||'',client:value(x.client),contact:value(x.contact),reason:value(x.reason,600),pax:number(x.pax,1,10000),time:x.time,lines,cost,billing:x.billing,gross,waiver,total:gross-waiver,paid:0,invoice:'',receipts:[]};
}
export function kitchenView(r,d){
 return {id:r.id,due:r.due,state:r.state,eventNo:d.eventNo,time:d.time,pax:d.pax,lines:d.lines.map(({name,unit,qty,zone,allergens,traces})=>({name,unit,qty,zone,allergens,traces}))};
}
export async function takeaway(request,db,identity,role,{json,body,csrfOkay,fault}){
 const {session}=identity,rights=takeawayAccess(identity,role),uid=session.id;
 const {create,director,finance,operations,kitchen}=rights;
 if(!rights.read)return fault(403,'ROLE_FORBIDDEN');
 const query=new URL(request.url).searchParams,sql=(q,...a)=>db.prepare(q).bind(...a);
 async function sources(search=false){
  const row=await db.prepare('SELECT payload FROM weekly_planning_state WHERE singleton=1').first();
  const state=JSON.parse(row?.payload||'{}');
  const events=(state.events||[]).filter(e=>operations||director||plannerOwnsEvent(session,e)||identity.sales&&e.ownerAccountId===uid);
  if(!events.length)return [];
  const {venues}=await loadLookupMasters(db);
  const allVenues=venues.concat(state.temporaryVenues||[]);
  if(search){
   const details=await searchDetails(db,events,allVenues);
   return events.map(e=>({...e,...details.get(e.id)}));
  }
  const refs=await bookingReferences(db,events,allVenues);
  return events.map(e=>({...e,bookingCode:refs.get(e.id)}));
 }
 try{
  if(request.method==='GET'){
   if(query.has('new')){
    requireValue(create||rights.revise,'ROLE_FORBIDDEN',403);
    const events=(await sources(true)).map(e=>({id:e.id,venue:e.venue,importRef:e.importRef,brideName:e.brideName,groomName:e.groomName,no:[e.bookingCode,e.no].filter(Boolean).join(" · "),date:e.date,title:e.title,client:e.dayName||e.title,contact:e.dayPhone||''}));
    return json({ok:true,events,items:await catalogue(db)});
   }
   if(query.has('source')){
    requireValue(create||rights.revise,'ROLE_FORBIDDEN',403);
    const event=(await sources()).find(e=>e.id===query.get('source'));requireValue(event,'Access denied',403);
    const sheet=await sql('SELECT payload FROM ops_event_sheet WHERE event_id=?',event.id).first();
    const d=JSON.parse(sheet?.payload||'{}'),info=d.eventInfo||{};
    return json({ok:true,client:info.clientContactName||event.dayName||event.title,contact:info.clientContactPhone||event.dayPhone||'',names:(d.menus||[]).flatMap(m=>(m.dishes||[]).map(x=>norm(x.name||x)))});
   }
   const week=query.get('week'),production=kitchen||!!week;
   if(week)requireValue(/^\d{4}-\d{2}-\d{2}$/.test(week),'Invalid week');
   let where=production?"state='Approved'":rights.allOrders?'1':'owner=?',args=where==='owner=?'?[uid]:[];
   if(week&&!kitchen&&!rights.allOrders){where+=' AND owner=?';args.push(uid)}
   if(week){where+=" AND due>=? AND due<date(?,'+7 days')";args.push(week,week)}
   if(query.has('history')&&!production){
    const {results}=await sql('SELECT l.revision,l.state,l.saved,u.username FROM takeaway_log l LEFT JOIN auth_users u ON u.id=l.actor WHERE l.order_id IN (SELECT id FROM takeaway_orders WHERE '+where+' AND id=?) ORDER BY l.revision DESC',...args,query.get('history')).all();
    return json({ok:true,results});
   }
   const rows=await sql('SELECT * FROM takeaway_orders WHERE '+where+' ORDER BY due DESC,id DESC',...args).all();
   return json({ok:true,rights,orders:rows.results.map(r=>{
    const d=JSON.parse(r.payload);
    return production?kitchenView(r,d):{...d,id:r.id,due:r.due,state:r.state,revision:r.revision,eventId:r.event_id,own:r.owner===uid};
   })});
  }
  if(request.method!=='POST'||!csrfOkay(request,session)||session.generalManager)return fault(403,'FORBIDDEN');
  const x=await body(request,100000),r=x.id?await sql('SELECT * FROM takeaway_orders WHERE id=?',number(x.id,1)).first():null;
  requireValue(!x.id||r&&r.revision===x.revision,'Order changed. Reload before continuing.',409);
  let d=r&&JSON.parse(r.payload),state=r?.state,receipt=null;
  if(x.action==='submit'){
   requireValue(r?rights.revise&&r.owner===uid&&state==='Returned':create,'Cannot submit',403);
   const event=x.eventId&&(await sources()).find(e=>e.id===x.eventId);
   requireValue(!x.eventId||event,'Event unavailable',403);
   d=orderData(x,await catalogue(db),event);state='Pending';
  }else if(['approve','return'].includes(x.action)){
   requireValue(director&&state==='Pending'&&r.owner!==uid,'Director review required',403);
   state=x.action==='approve'?'Approved':'Returned';
   if(state==='Returned')d.note=value(x.note,500);
   else if(d.total)d.invoice='Draft';
  }else{
   requireValue(finance&&state==='Approved'&&d.total,'Finance access required',403);
   if(x.action==='issue'&&d.invoice==='Draft')d.invoice='TA-INV-'+r.id;
   else{
    requireValue(x.action==='pay'&&d.invoice==='TA-INV-'+r.id,'Issue the draft first');
    receipt={reference:value(x.reference,100),amount:number(x.amount,1,d.total-d.paid)};
    d.receipts.push(receipt);d.paid+=receipt.amount;
   }
  }
  if(!r){
   const created=await sql('INSERT INTO takeaway_orders(owner,event_id,due,state,revision,payload,actor) VALUES(?,?,?,?,1,?,?)',uid,x.eventId||null,x.due,state,JSON.stringify(d),uid).run();
   return json({ok:true,id:created.meta.last_row_id??created.meta.lastInsertRowid});
  }
  const update=sql('UPDATE takeaway_orders SET state=?,event_id=?,due=?,revision=revision+1,payload=?,actor=? WHERE id=? AND revision=?',state,x.action==='submit'?x.eventId||null:r.event_id,x.action==='submit'?x.due:r.due,JSON.stringify(d),uid,r.id,r.revision);
  const result=receipt?(await db.batch([update,sql('INSERT INTO takeaway_receipts SELECT ?,?,?,?,? WHERE changes()=1',receipt.reference,r.id,receipt.amount,uid,r.revision+1)]))[0]:await update.run();
  requireValue(result.meta.changes,'Revision conflict',409);return json({ok:true,id:r.id});
 }catch(e){if(e.status)return fault(e.status,e.message);if(String(e).includes('UNIQUE constraint failed: takeaway_receipts'))return fault(409,'Payment reference already used');throw e}
}
