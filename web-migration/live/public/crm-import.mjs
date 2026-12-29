const keys=['name','email','phone','status','evidence','notes'];
const aliases=[['name','fullname','client','clientname','contactname'],['email','emailaddress','emailid'],['phone','mobile','telephone','phonenumber','contactnumber'],['status','gdpr','gdprstatus','consentstatus','emailmarketingconsent','consent'],['evidence','consentevidence','gdprevidence'],['notes','comments']];
export const isOptOut=s=>s==='Declined'||s==='Withdrawn';
export function importIssue(r){
 if(keys.some((k,i)=>typeof r?.[k]!=='string'||r[k].length>[150,254,50,12,500,2000][i]||/[\x00-\x08]/.test(r[k])))return 'Invalid or oversized field';
 if(!r.name.trim()||!/^\S+@\S+\.\S+$/.test(r.email))return 'Check name or email';
 if(!['Granted','Declined','Withdrawn','Unknown'].includes(r.status))return 'Check consent status';
 if(r.status==='Granted'&&(!r.evidence.trim()||/^(yes|true|1|unknown|n\/?a|-|none)$/i.test(r.evidence.trim())))return 'Missing grant evidence';
 return ''
}
export function reviewContacts(data,map,existing){
 const known=new Map(existing.map(r=>[r.email.trim().toLowerCase(),r])),seen=new Map();
 const rows=data.map((cells,i)=>{
  const row=Object.fromEntries(keys.map((k,j)=>[k,String(cells[map[j]]??'').trim()]));
  row.email=row.email.toLowerCase();
  const raw=row.status.toLowerCase();
  row.status=['Granted','Withdrawn','Declined','Unknown'].find(s=>s.toLowerCase()===raw)||(/^(opted out|unsubscribe|unsubscribed|withdraw)$/.test(raw)?'Withdrawn':/^(no|decline|false)$/.test(raw)?'Declined':'Unknown');
  const old=known.get(row.email),item={row,line:i+2,issue:importIssue(row)};
  if(old){
   item.issue='Existing email';
   if(isOptOut(old.status))item.issue='Protected opt-out';
   else if(isOptOut(row.status)&&old.rev){
    item.row={...row,name:old.name,phone:old.phone||'',notes:old.notes||'',rev:old.rev};
    item.issue=importIssue(item.row);item.suppress=true
   }else if(isOptOut(row.status)&&old.fromSales)item.issue=importIssue(row);
  }
  const previous=seen.get(row.email);
  if(previous){
   if(isOptOut(row.status)&&!isOptOut(previous.row.status)){previous.issue='Duplicate · opt-out takes priority';seen.set(row.email,item)}
   else item.issue='Duplicate in file'
  }else seen.set(row.email,item);
  return item
 });
 return rows
}
export function crmImport({actions,host,rows,add,btn,field,read,post,note,crm}){
 const file=field(actions,'Import contacts · CSV / Excel (.xlsx)','','file');file.accept='.csv,.xlsx';
 const panel=add(host,'div','','stBox crmReview');panel.hidden=true;
 let version=0;
 file.onchange=()=>{version++;panel.hidden=true;panel.replaceChildren()};
 btn(actions,'Download template',()=>{
  const a=add(actions,'a');a.href=URL.createObjectURL(new Blob([keys.join(',')+'\r\n'],{type:'text/csv'}));a.download='Raga-CRM.csv';a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)
 });
 btn(actions,'Import history',async()=>{
  const turn=++version,{history}=await read('crmHistory');if(turn!==version)return;
  panel.hidden=false;panel.replaceChildren();add(panel,'h3','Import history · Latest 100');
  const list=add(panel,'div','','stScroll');
  if(!history.length)add(list,'p','No imports recorded yet.');
  for(const h of history)add(list,'p',[new Date(h.at*1000).toLocaleString('en-GB'),h.actor,h.file,h.parts===h.expected?'Complete':'Partial',h.added+' added',h.suppressed+' opt-outs',h.skipped+' skipped'].join(' · '))
 });
 btn(actions,'Preview import',async()=>{
  const source=file.files[0];if(!source)throw Error('Choose a CSV or .xlsx file first.');
  const turn=++version;await import('./planning-import.mjs');
  const sheets=await globalThis.WeeklyImport.load(source);if(turn!==version)return;
  panel.hidden=false;panel.replaceChildren();
  const choice=field(panel,'Worksheet','0',sheets.map((s,i)=>[String(i),s.name]));
  const body=add(panel,'div');
  function mapSheet(){
   body.replaceChildren();const [headers,...data]=sheets[+choice.value].rows;
   if(!headers||!data.length){add(body,'p','Choose a sheet with headings and contacts.');return}
   const fields=add(body,'div','','crmMap'),options=[['-1','Not mapped'],...headers.map((v,i)=>[String(i),String(v||'Column '+(i+1))]).filter(Boolean)];
   const picks=keys.map((k,i)=>field(fields,['Full name *','Email *','Phone','GDPR · email marketing','Consent evidence','Notes'][i],String(headers.findIndex(v=>aliases[i].includes(String(v).toLowerCase().replace(/[^a-z]/g,'')))),options));
   const area=add(body,'div');
   function review(){
    area.replaceChildren();const map=picks.map(p=>+p.value),used=map.filter(i=>i>=0);
    if(map[0]<0||map[1]<0||used.length!==new Set(used).size){add(area,'p','Map name and email. Use each column only once.');return}
    const items=reviewContacts(data,map,rows),valid=items.filter(x=>!x.issue),changes=valid.filter(x=>x.suppress).length;
    add(area,'p',items.length+' rows · '+(valid.length-changes)+' new · '+changes+' existing opt-outs to apply · '+(items.length-valid.length)+' skipped');
    add(area,'p','Missing or unfamiliar statuses become Unknown. Only Granted with evidence is accepted for email marketing. Existing contacts cannot be opted in by import.');
    const view=field(area,'Review','All',['All','Skipped','Opt-outs','Granted','Unknown']),list=add(area,'div','','stScroll');
    function draw(){
     list.replaceChildren();
     const shown=items.filter(x=>view.value==='All'||(view.value==='Skipped'?x.issue:view.value==='Opt-outs'?isOptOut(x.row.status):x.row.status===view.value));
     let n=0;
     function more(){
      for(const x of shown.slice(n,n+100))add(list,'p',[x.line,x.row.name,x.row.email,x.row.status,x.issue||(x.suppress?'Apply opt-out':'New'),x.row.evidence].filter(Boolean).join(' · '));
      n+=100;if(n<shown.length){const next=btn(list,'Show more',()=>{next.remove();more()})}
     }more()
    }
    view.onchange=draw;draw();
    if(!valid.length)return;
    const grant=valid.some(x=>x.row.status==='Granted');
    const approval=grant?field(area,'I checked the consent date, source and wording for all Granted rows.','','checkbox'):null;
    btn(area,changes?'Confirm import and apply '+changes+' opt-outs':'Confirm import',async()=>{
     if(approval&&!approval.checked)throw Error('Review evidence for Granted rows before importing.');
     const job=crypto.randomUUID(),parts=Math.ceil(valid.length/40);
     let added=0,suppressed=0;
     const controls=Array.from(panel.querySelectorAll('input,select,button')).filter(n=>!n.disabled);
     controls.forEach(n=>n.disabled=true);file.disabled=true;
     try{
      for(let part=0;part<parts;part++){
       if(!host.isConnected||turn!==version)throw Error('Import interrupted. Check import history.');
       const result=await post({op:'crmImport',job,part,parts,total:items.length,file:source.name.slice(0,160),verified:!!approval?.checked,rows:valid.slice(part*40,part*40+40).map(x=>x.row)});
       added+=result.added;suppressed+=result.suppressed;note.textContent='Batch '+(part+1)+' of '+parts;
      }
      await crm();note.textContent=added+' added · '+suppressed+' opt-outs applied · '+(items.length-added-suppressed)+' skipped. Import history updated.'
     }catch(e){throw Error('Import stopped. Check history before retrying. '+e.message)}
     finally{controls.forEach(n=>n.disabled=false);file.disabled=false}
    },'lmActive')
   }
   picks.forEach(p=>p.onchange=review);review()
  }
  choice.onchange=mapSheet;mapSheet()
 })
}
