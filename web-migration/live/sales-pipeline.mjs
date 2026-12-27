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
 const record=(id,rev,kind,detail='',due='')=>sql("INSERT INTO sales_journal(lead,rev,actor,kind,detail,stamp,due) VALUES(?,?,?,?,?,?,?)",id,rev,actor,kind,detail,now(),due);
 const guard=()=>sql("SELECT CASE WHEN changes()=1 THEN 1 ELSE json('conflict') END");
 async function batch(q){try{await db.batch(q)}catch{check(false,'Record changed. Refresh and try again.',409)}}
 async function run(x){
  if(x.action==='pipeline'){
   if(!manage&&!sales&&!planner&&!manager)return res({legacy:true});
   const rows=await all(`SELECT s.id,s.rowid number,s.rev,s.stage,s.updated,s.owner,s.event_id,
    json_extract(data,'$.client') client,json_extract(data,'$.email') email,coalesce(nullif(json_extract(data,'$.phone'),''),json_extract(data,'$.lead.mobile')) phone,
    json_extract(data,'$.title') title,json_extract(data,'$.date') date,coalesce(nullif(json_extract(data,'$.venue'),''),json_extract(data,'$.lead.venue1')) venue,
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
    FROM sales_cases s WHERE ?=1 OR owner=? OR (stage='Confirmed' AND (?=1 OR event_id IN(SELECT value FROM json_each(?)))) ORDER BY updated DESC`,+manage,sales?actor:'~none',+!!manager,JSON.stringify([...assigned]));
   const staff=assign?(await team()).map(({id,name})=>({id,name})):[];
   return res({rows,staff,actor,assign,manage,admin,sales,finance:!!finance})
  }
  if(x.action==='allocate'){
   check(assign,'Only Directors and General Managers can assign leads',403);
   const target=(await team()).find(m=>m.id===x.owner);
   check(target&&Array.isArray(x.rows)&&x.rows.length>0&&x.rows.length<=20,'Select an active executive and up to 20 enquiries');
   const ops=[],at=now(),due=new Date(Date.parse(at)+86400000).toISOString();
   for(const r of x.rows){
    check(typeof r.id==='string'&&Number.isInteger(r.rev),'Check the selected enquiries');
    ops.push(sql(`UPDATE sales_cases SET owner=?,rev=rev+1,updated=?,data=json_set(data,'$.profile',json(?),'$.lead.manager',?),stage='Enquiry',invitation=NULL,expires=NULL WHERE id=? AND rev=? AND owner<>? AND stage IN ('Enquiry','Draft','Shared','Viewed','Changes requested') AND json_extract(data,'$.signature') IS NULL AND coalesce(json_extract(data,'$.lead.status'),'')<>'Cancelled'`,target.id,at,JSON.stringify(target.person),target.name,r.id,r.rev,target.id),guard(),record(r.id,r.rev+1,'Assigned',target.name,due))
   }
   await batch(ops);return res({ok:true})
  }
  const row=await sql('SELECT * FROM sales_cases WHERE id=?',x.id||'').first();
  check(row&&canRead(row),'Access denied',403);
  const d=JSON.parse(row.data);
  if(x.action==='timeline'){
   const entries=await all('SELECT j.kind,j.detail,j.stamp,j.due,j.rev,u.username FROM sales_journal j LEFT JOIN auth_users u ON u.id=j.actor WHERE lead=? ORDER BY seq DESC LIMIT 150',row.id);
   const versions=await all(`SELECT rev,stamp,action,json_extract(document,'$.title') title,json_extract(document,'$.venue') venue,json_extract(document,'$.date') date,
    (SELECT coalesce(sum(json_extract(value,'$.price')*json_extract(value,'$.qty')),0) FROM json_each(document,'$.lines') WHERE NOT coalesce(json_extract(value,'$.extra'),0))+(SELECT coalesce(sum(json_extract(value,'$.price')),0) FROM json_each(document,'$.functions')) amount,
    (SELECT group_concat(json_extract(value,'$.name'),', ') FROM json_each(document,'$.menu.food')) menu FROM sales_records WHERE case_id=? AND action IN ('create','save','share','sign') ORDER BY rev DESC LIMIT 50`,row.id);
   let consent='Unknown';
   if(d.email&&await sql("SELECT 1 FROM sqlite_master WHERE name='studio_records'").first())consent=(await sql("SELECT json_extract(data,'$.status') status FROM studio_records WHERE kind='crm' AND id=?",d.email.toLowerCase()).first())?.status||consent;
   return res({entries,versions,consent,preferences:d.lead?.preference||'',brief:d.lead?.brief||'',tasting:d.milestones?.tasting||'',signed:!!d.signature})
  }
  check(row.rev===x.rev,'Refresh the record before making changes',409);
  check(manage||sales&&row.owner===actor,'Sales access required',403);
  const detail=String(x.detail||'').trim(),kind=x.kind,due=x.due||'';
  check(detail.length<=1600&&(!due||typeof due==='string'&&/^\d{4}-\d\d-\d\d$/.test(due)&&Number.isFinite(Date.parse(due))),'Check note and follow-up date');
  const same=sql('UPDATE sales_cases SET updated=updated WHERE id=? AND rev=?',row.id,row.rev);
  if(['Requested','Approved','Returned'].includes(kind)){
   check(row.owner&&['Draft','Enquiry'].includes(row.stage),'Assign the enquiry and save a draft first');
   const state=await status(row.id,row.rev);
   if(kind==='Requested'){check(['Draft','Returned'].includes(state),'Already submitted');ready(d)}
   else check(manage&&state==='Requested'&&(kind!=='Returned'||detail),'Manager review and a reason for a return are required',403);
   await batch([same,guard(),sql("INSERT INTO sales_journal(lead,rev,actor,kind,detail,stamp,due) SELECT ?,?,?,?,?,?,'' WHERE coalesce((SELECT kind FROM sales_journal WHERE lead=? AND rev=? AND kind IN ('Requested','Approved','Returned') ORDER BY seq DESC LIMIT 1),'Draft')=?",row.id,row.rev,actor,kind,detail,now(),row.id,row.rev,state),guard()])
  }else if(kind==='Lost'||kind==='Reopened'){
   check(!d.signature&&row.stage!=='Confirmed'&&(kind!=='Lost'||detail),'Enter a reason for the lost enquiry');
   await batch([sql("UPDATE sales_cases SET data=json_set(data,'$.lead.status',?),stage='Enquiry',updated=?,rev=rev+1,invitation=NULL,expires=NULL WHERE id=? AND rev=?",kind==='Lost'?'Cancelled':'Enquiry',now(),row.id,row.rev),guard(),record(row.id,row.rev+1,kind,detail)])
  }else{
   check(['Note','Appointment','Email','Call','Follow-up','Checklist'].includes(kind)&&(detail||due),'Enter an activity or next date');
   await batch([same,guard(),record(row.id,row.rev,kind,detail,due)])
  }
  return res({ok:true})
 }
 return {run,status,record}
}
