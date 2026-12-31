import {canRemoveConfirmed,changeConfirmedSale,confirmedSaleUpdate} from "./sales-confirmed-removal.mjs";
import {priceStudio} from './pricing-studio.mjs';
// Internal sales workflow. No management fields are included in the signed client document.
export async function pipelineTools({db,sql,all,check,actor,session,profileFor,assigned,manager,planner,finance,director,admin,sales,res,now,ready}){
 const assign=director||!!session.generalManager,manage=admin||assign;
 const team=async()=>{
  const list=await all("SELECT account FROM team_login_links WHERE sales=1 UNION SELECT account FROM sales_profiles WHERE active=1");
  const users=await all('SELECT id FROM auth_users WHERE NOT EXISTS(SELECT 1 FROM auth_user_deletions WHERE user_id=auth_users.id)');
  const result=[];
  for(const {account} of list)if(users.some(u=>u.id===account)){
   const person=await profileFor(db,account);
   if(person?.display_name&&person.email)result.push({id:account,name:person.display_name,person})
  }
  return result
 };
 await db.prepare("CREATE TABLE IF NOT EXISTS sales_journal(seq INTEGER PRIMARY KEY AUTOINCREMENT,lead TEXT,rev INTEGER,actor TEXT,kind TEXT,detail TEXT,stamp TEXT,due TEXT)").run();
 await db.prepare("CREATE INDEX IF NOT EXISTS sales_journal_lead ON sales_journal(lead,seq)").run();
 const canRead=r=>manage||sales&&r.owner===actor||r.stage==='Confirmed'&&(manager||planner&&assigned.has(r.event_id));
 const status=async(id,rev)=>(await sql("SELECT kind FROM sales_journal WHERE lead=? AND rev=? AND kind IN ('Requested','Approved','Returned') ORDER BY seq DESC LIMIT 1",id,rev).first())?.kind||'Draft';
 const record=(id,rev,kind,detail='',due='',stamp=now())=>sql("INSERT INTO sales_journal(lead,rev,actor,kind,detail,stamp,due) VALUES(?,?,?,?,?,?,?)",id,rev,actor,kind,detail,stamp,due);
 const guard=()=>sql("SELECT CASE WHEN changes()=1 THEN 1 ELSE json('conflict') END");
 async function batch(q){try{await db.batch(q)}catch{check(false,'Record changed. Refresh and try again.',409)}}
 const priceReview=async(id,d)=>{
  const last=await sql("SELECT document FROM sales_records WHERE case_id=? AND action='share' ORDER BY rev DESC LIMIT 1",id).first();
  const old=last?JSON.parse(last.document):null;
  const lines=x=>(x.lines||[]).filter(l=>!l.extra),value=x=>lines(x).reduce((n,l)=>n+l.price*l.qty,0)+(x.functions||[]).reduce((n,f)=>n+f.price,0);
  const reasons=[],total=value(d),previous=old?value(old):null;
  const hasRates=await sql("SELECT 1 FROM sqlite_master WHERE name='sales_venue_rates'").first();
  const versions=[];let savings=0,standardStudio=false;
  for(const [index,f] of [d,...d.functions||[]].entries()){
   const count=index?f.pax:Math.max(0,...d.sessions.map(s=>s.pax));
   const item=hasRates&&f.venueId?await sql('SELECT rev,data FROM sales_venue_rates WHERE venue=? ORDER BY rev DESC LIMIT 1',String(f.venueId)).first():null;
   versions.push([f.venueId||'',item?.rev||0]);
   if(!item||!count)continue;
   const r=JSON.parse(item.data);
   check(count<=r.capacity,'Guest count exceeds venue capacity. Review '+f.venue);
   const standard=r.bands[Math.ceil(count/100)-1]*(r.mode==='guest'?count:1);
   if(!index&&d.studio?.items.length===1){const a=d.studio.items[0];standardStudio=a.name==='Venue rate'&&a.group===0&&!a.included&&a.inc&&a.tax===(r.bandInputs?.[Math.ceil(count/100)-1]?.tax??2000)&&a.unit===r.mode&&a.qty*a.price===standard&&!a.info}
   const charges=index?f.charges||[]:lines(d);
   const match=charges.find(l=>l.category==='Venue'&&l.title?.startsWith('Venue package · '));
   const amount=match?match.price*match.qty:index?f.price:charges.reduce((sum,l)=>sum+l.qty*l.price,0);
   if(amount<standard){
    reasons.push('Below venue rate · '+f.venue+' (£'+(standard/100).toFixed(2)+')');
    if(match&&match.title==='Venue package · '+f.venue&&match.qty===1)savings+=standard-amount
   }
   if(!match)reasons.push('Custom package at a venue with published rates')
  }
  if(d.studio){
   const result=priceStudio(d.studio);
   if(result.saving){reasons.push('Studio discount');savings=result.saving}
   if(!standardStudio)reasons.push('Review bespoke package, inclusions and VAT')
  }
  if(old){
   if(total<previous)reasons.push('Total reduced since last issue');
   const remaining=[...lines(d)];
   for(const line of lines(old)){
    const i=remaining.findIndex(l=>l.title===line.title&&l.price>=line.price&&l.qty>=line.qty&&l.description===line.description);
    if(i<0){reasons.push('Charge reduced, changed or removed · '+line.title);break}
    remaining.splice(i,1)
   }
   if(JSON.stringify(old.menu)!==JSON.stringify(d.menu)||JSON.stringify(old.functions)!==JSON.stringify(d.functions)||old.venueId!==d.venueId||JSON.stringify(old.sessions)!==JSON.stringify(d.sessions))reasons.push('Package or service change · check for downgrade')
  }
  if(d.discountReason||lines(d).some(l=>/discount|reduction|downgrade|rebate/i.test(l.title)))reasons.push('Discount or downgrade requested');
  let route;
  if(reasons.length&&await sql("SELECT 1 FROM sqlite_master WHERE name='sales_review_rules'").first()){
   const policy=await sql("SELECT target,rev,data FROM sales_review_rules WHERE target IN (?,?) AND json_extract(data,'$.mode')!='inherit' ORDER BY target LIMIT 1",'booking:'+id,'venue:'+d.venueId).first();
   if(policy){
    const {mode,low,high}=JSON.parse(policy.data);
    const base=Math.max(total+savings,previous||0),bps=base?Math.ceil((base-total)*10000/base):0;
    const direct=mode!=='staged'||!bps||reasons.some(r=>/downgrade/i.test(r));
    route={step:direct||bps>high?'Director':bps<=low?'Sales':'General Manager',bps,rev:policy.rev,scope:policy.target};
   }
  }
  return {reasons,total,previous,savings,versions,reason:d.discountReason||'',...(route?{route}:{})}
 };
 const authorizeIssue=async(id,rev,d)=>{
  const approval=await sql("SELECT detail FROM sales_journal WHERE lead=? AND rev=? AND kind='Approved' ORDER BY seq DESC LIMIT 1",id,rev).first();
  check(approval&&await status(id,rev)==='Approved','Request approval for this revision in Sales & CRM before issuing a private link.',409);
  const decision=JSON.parse(approval.detail),review=await priceReview(id,d);
  check(JSON.stringify(decision.review)===JSON.stringify(review)&&(!review.reasons.length||decision.director),'Venue pricing changed. Save and submit a new revision for approval.',409);
  return review.savings
 };
 async function run(x){
  if(x.action==='deletedSales'){
   check(manage||sales,'Sales access required',403);
   const rows=await all(`SELECT id,rowid number,rev,updated,event_id,json_extract(data,'$.client') client,json_extract(data,'$.title') title
    FROM sales_cases WHERE stage='Deleted' AND (?=1 OR owner=?) ORDER BY updated DESC`,+manage,actor);
   return res({rows})
  }
  if(x.action==='deleteSale'||x.action==='restoreSale'){
   const row=await sql('SELECT * FROM sales_cases WHERE id=?',x.id||'').first(),restore=x.action==='restoreSale';
   check(row&&(manage||sales&&row.owner===actor),'Not assigned',403);
   check(row.rev===x.rev&&x.confirm===true,'Refresh and confirm the current record.',409);
   const d=JSON.parse(row.data);
   if(row.event_id&&(restore&&row.stage==='Deleted'||!restore&&row.stage==='Confirmed')){
    check(manage&&canRemoveConfirmed(session),'Confirmed booking removal requires Planning deletion and Event Sheet permissions.',403);
    if(restore){
     const prior=await sql("SELECT detail FROM sales_journal WHERE lead=? AND rev=? AND kind='Deleted'",row.id,row.rev).first();
     check(prior?.detail==='Confirmed','Confirmed booking deletion history not found.',409);
    }
    let statements;
    try{statements=await changeConfirmedSale(db,row,actor,session,{restore})}
    catch(e){check(false,e.message?.startsWith('EVENT_')?'Linked event recovery needs review in Planning.':e.message||'Review linked events.',409)}
    const at=now();
    try{await db.batch([...statements,...confirmedSaleUpdate(db,row,restore,at),record(row.id,row.rev+1,restore?'Restored':'Deleted','Confirmed','',at)])}
    catch{check(false,'Booking or linked events changed. Refresh and try again.',409)}
    return res({ok:true})
   }
   check(!row.event_id&&!d.signature&&!d.planningIds?.length,'Linked or signed bookings must be retained.',409);
   const at=now();
   if(restore){
    check(row.stage==='Deleted','Record is no longer in the bin.',409);
    const prior=await sql("SELECT detail FROM sales_journal WHERE lead=? AND rev=? AND kind='Deleted'",row.id,row.rev).first();
    check(prior,'Deletion history not found.',409);
    const stage=prior.detail==='Enquiry'?'Enquiry':'Draft';
    await batch([sql("UPDATE sales_cases SET stage=?,updated=?,rev=rev+1 WHERE id=? AND rev=? AND stage='Deleted'",stage,at,row.id,row.rev),guard(),record(row.id,row.rev+1,'Restored',stage,'',at)])
   }else{
    check(['Enquiry','Draft','Shared','Viewed','Changes requested'].includes(row.stage),'Only enquiries and unsigned proposals can be moved to the bin.',409);
    check(manage||!row.invitation&&['Enquiry','Draft'].includes(row.stage),'Ask a manager to remove a shared proposal.',403);
    const tables=new Set((await all("SELECT name FROM sqlite_master WHERE type='table'")).map(r=>r.name));
    const guards=["NOT EXISTS(SELECT 1 FROM sales_receipts WHERE case_id=sales_cases.id)","NOT EXISTS(SELECT 1 FROM sales_checkout WHERE case_id=sales_cases.id)"];
    if(tables.has('event_account_entries'))guards.push("NOT EXISTS(SELECT 1 FROM event_account_entries WHERE account='s:'||sales_cases.id)");
    if(tables.has('tasting_state'))guards.push("NOT EXISTS(SELECT 1 FROM tasting_state WHERE json_extract(value,'$.key')='s:'||sales_cases.id)");
    const safe=guards.join(' AND ');
    check(await sql('SELECT 1 FROM sales_cases WHERE id=? AND '+safe,row.id).first(),'This record has finance or tasting history and cannot be deleted.',409);
    await batch([sql("UPDATE sales_cases SET stage='Deleted',rev=rev+1,updated=?,invitation=NULL,expires=NULL,data=json_remove(data,'$.inviteToken') WHERE id=? AND rev=? AND event_id IS NULL AND "+safe,at,row.id,row.rev),guard(),record(row.id,row.rev+1,'Deleted',row.stage,'',at)])
   }
   return res({ok:true})
  }
  if(x.action==='pipeline'){
   if(!manage&&!sales&&!planner&&!manager&&!finance)return res({legacy:true});
   const rows=await all(`SELECT s.id,s.rowid number,s.rev,s.stage,s.updated,s.owner,s.event_id,
    json_extract(data,'$.client') client,json_extract(data,'$.email') email,coalesce(nullif(json_extract(data,'$.phone'),''),json_extract(data,'$.lead.mobile')) phone,
    json_extract(data,'$.title') title,json_extract(data,'$.date') date,coalesce(nullif(json_extract(data,'$.venue'),''),json_extract(data,'$.lead.venue1')) venue,
    (SELECT detail FROM sales_journal WHERE lead=s.id AND kind='Package interest' ORDER BY seq DESC LIMIT 1) interest,
    json_extract(data,'$.lead.received') received,json_extract(data,'$.lead.approx') approx,json_extract(data,'$.lead.source') source,
    json_extract(data,'$.lead.status') booking,json_extract(data,'$.profile.display_name') rep,json_extract(data,'$.follow') follow,
    (SELECT max(json_extract(value,'$.pax')) FROM json_each(s.data,'$.sessions')) pax,
    (SELECT coalesce(sum(json_extract(value,'$.price')*json_extract(value,'$.qty')),0) FROM json_each(s.data,'$.lines') WHERE NOT coalesce(json_extract(value,'$.extra'),0))
     +(SELECT coalesce(sum(json_extract(value,'$.price')),0) FROM json_each(s.data,'$.functions')) amount,
    (SELECT count(*) FROM sales_activity WHERE case_id=s.id AND kind='Opened') views,
    (SELECT kind FROM sales_journal WHERE lead=s.id AND rev=s.rev AND kind IN ('Requested','Approved','Returned') ORDER BY seq DESC LIMIT 1) approval,
    (SELECT stamp FROM sales_journal WHERE lead=s.id AND kind='Assigned' ORDER BY seq DESC LIMIT 1) allocated,
    (SELECT min(stamp) FROM sales_journal WHERE lead=s.id AND kind IN ('Call','Email','Appointment')) contacted,
    (SELECT detail FROM sales_journal WHERE lead=s.id AND kind IN ('Lost','Reopened') ORDER BY seq DESC LIMIT 1) loss,
    (SELECT detail FROM sales_journal WHERE lead=s.id AND kind='Checklist' ORDER BY seq DESC LIMIT 1) checklist,
    (SELECT due FROM sales_journal WHERE lead=s.id AND kind IN ('Assigned','Call','Email','Appointment','Follow-up') ORDER BY seq DESC LIMIT 1) due
    FROM sales_cases s WHERE stage<>'Deleted' AND (?=1 OR owner=? OR (stage='Confirmed' AND (?=1 OR event_id IN(SELECT value FROM json_each(?))))) ORDER BY updated DESC`,+(manage||finance&&!sales&&!manager&&!planner),sales?actor:'~none',+!!manager,JSON.stringify([...assigned]));
   if((sales||finance||director)&&rows.length&&await sql("SELECT 1 FROM sqlite_master WHERE name='sales_receipts'").first()){
    const payments=new Map((await all("SELECT case_id,sum(amount) paid FROM sales_receipts GROUP BY case_id")).map(r=>[r.case_id,r.paid]));
    for(const r of rows)r.payment=r.amount>0?(payments.get(r.id)||0)>=r.amount?'Paid':payments.get(r.id)>0?'Part paid':'Unpaid':'';
   }
   if(finance&&!sales&&!manage&&!manager&&!planner)return res({legacy:true,calendar:rows.map(({client,stage,booking,date,owner,due,follow,payment})=>({client,stage,booking,date,owner:!!owner,due,follow,payment}))});
   const staff=assign?(await team()).map(({id,name,person})=>({id,name,email:person.email})):[];
   if(admin&&await sql("SELECT 1 FROM sqlite_master WHERE name='studio_records'").first()){
    const statuses=new Map((await all("SELECT id,json_extract(data,'$.status') status FROM studio_records WHERE kind='crm'")).map(r=>[r.id,r.status]));
    for(const r of rows)r.gdpr=statuses.get(r.email?.trim().toLowerCase())||'Unknown'
   }
   return res({rows,staff,actor,assign,manage,admin,sales,canDeleteConfirmed:manage&&canRemoveConfirmed(session),finance:!!finance})
  }
  if(x.action==='allocate'){
   check(assign,'Only Directors and General Managers can assign leads',403);
   const target=(await team()).find(m=>m.id===x.owner);
   check(target&&Array.isArray(x.rows)&&x.rows.length>0&&x.rows.length<=20,'Select an active executive and up to 20 enquiries');
   const ops=[],at=now(),due=new Date(Date.parse(at)+86400000).toISOString();
   for(const r of x.rows){
    check(typeof r.id==='string'&&Number.isInteger(r.rev),'Check the selected enquiries');
    ops.push(sql(`UPDATE sales_cases SET owner=?,rev=rev+1,updated=?,data=json_set(data,'$.profile',json(?),'$.lead.manager',?),stage='Enquiry',invitation=NULL,expires=NULL WHERE id=? AND rev=? AND owner<>? AND stage IN ('Enquiry','Draft','Shared','Viewed','Changes requested') AND json_extract(data,'$.signature') IS NULL AND coalesce(json_extract(data,'$.lead.status'),'')<>'Cancelled'`,target.id,at,JSON.stringify(target.person),target.name,r.id,r.rev,target.id),guard(),record(r.id,r.rev+1,'Assigned',target.name,due,at))
   }
   await batch(ops);return res({ok:true})
  }
  const row=await sql('SELECT * FROM sales_cases WHERE id=?',x.id||'').first();
  check(row&&row.stage!=='Deleted'&&canRead(row),'Access denied',403);
  const d=JSON.parse(row.data);
  if(x.action==='timeline'){
   const entries=await all('SELECT j.kind,j.detail,j.stamp,j.due,j.rev,u.username FROM sales_journal j LEFT JOIN auth_users u ON u.id=j.actor WHERE lead=? ORDER BY seq DESC LIMIT 150',row.id);
   const versions=await all(`SELECT rev,stamp,action,json_extract(document,'$.title') title,json_extract(document,'$.venue') venue,json_extract(document,'$.date') date,
    (SELECT coalesce(sum(json_extract(value,'$.price')*json_extract(value,'$.qty')),0) FROM json_each(document,'$.lines') WHERE NOT coalesce(json_extract(value,'$.extra'),0))+(SELECT coalesce(sum(json_extract(value,'$.price')),0) FROM json_each(document,'$.functions')) amount,
    (SELECT group_concat(json_extract(value,'$.name'),', ') FROM json_each(document,'$.menu.food')) menu FROM sales_records WHERE case_id=? AND action IN ('create','save','share','sign') ORDER BY rev DESC LIMIT 50`,row.id);
   let consent='Unknown';
   if(d.email&&await sql("SELECT 1 FROM sqlite_master WHERE name='studio_records'").first())consent=(await sql("SELECT json_extract(data,'$.status') status FROM studio_records WHERE kind='crm' AND id=?",d.email.toLowerCase()).first())?.status||consent;
   for(const e of entries)if(e.kind==='Approved')e.detail='Proposal approved';
   const pricing=manage||sales?await priceReview(row.id,d).catch(e=>({reasons:[e.message],blocked:true})):null;
   return res({pricing,director,entries,versions,consent,preferences:d.lead?.preference||'',brief:d.lead?.brief||'',tasting:d.milestones?.tasting||'',signed:!!d.signature})
  }
  check(row.rev===x.rev,'Refresh the record before making changes',409);
  check(manage||sales&&row.owner===actor,'Sales access required',403);
  const detail=String(x.detail||'').trim(),kind=x.kind,due=x.due||'';
  check(detail.length<=1600&&(!due||typeof due==='string'&&/^\d{4}-\d\d-\d\d$/.test(due)&&Number.isFinite(Date.parse(due))),'Check note and follow-up date');
  const same=sql('UPDATE sales_cases SET updated=updated WHERE id=? AND rev=?',row.id,row.rev);
  if(['Requested','Approved','Returned'].includes(kind)){
   check(row.owner&&['Draft','Enquiry'].includes(row.stage),'Assign the enquiry and save a draft first');
   const state=await status(row.id,row.rev);
   const review=kind==='Returned'?null:await priceReview(row.id,d);
   if(kind==='Approved'&&review.reasons.length)check(director,'Director approval required for reductions and package changes',403);
   if(kind==='Requested'){check(['Draft','Returned'].includes(state),'Already submitted');ready(d)}
   else check(manage&&state==='Requested'&&(kind!=='Returned'||detail),'Manager review and a reason for a return are required',403);
   await batch([same,guard(),sql("INSERT INTO sales_journal(lead,rev,actor,kind,detail,stamp,due) SELECT ?,?,?,?,?,?,'' WHERE coalesce((SELECT kind FROM sales_journal WHERE lead=? AND rev=? AND kind IN ('Requested','Approved','Returned') ORDER BY seq DESC LIMIT 1),'Draft')=?",row.id,row.rev,actor,kind,kind==="Approved"?JSON.stringify({director,review}):detail,now(),row.id,row.rev,state),guard()])
  }else if(kind==='Lost'||kind==='Reopened'){
   check(!d.signature&&row.stage!=='Confirmed'&&(kind!=='Lost'||detail),'Enter a reason for the lost enquiry');
   await batch([sql("UPDATE sales_cases SET data=json_set(data,'$.lead.status',?),stage='Enquiry',updated=?,rev=rev+1,invitation=NULL,expires=NULL WHERE id=? AND rev=?",kind==='Lost'?'Cancelled':'Enquiry',now(),row.id,row.rev),guard(),record(row.id,row.rev+1,kind,detail)])
  }else{
   check(['Note','Appointment','Email','Call','Follow-up','Checklist'].includes(kind)&&(detail||due),'Enter an activity or next date');
   await batch([same,guard(),record(row.id,row.rev,kind,detail,due)])
  }
  return res({ok:true})
 }
 return {run,status,record,authorizeIssue,canDeleteConfirmed:manage&&canRemoveConfirmed(session)}
}
