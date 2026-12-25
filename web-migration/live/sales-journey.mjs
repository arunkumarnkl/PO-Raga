export const journeyPlusStyle=`
.agenda{display:grid;gap:0;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));padding:10px 0}
.agenda article{border:0;border-left:2px solid #c9a765;border-radius:0;padding:12px 17px;margin:6px;background:#f9f7f0;position:relative;min-width:0;break-inside:avoid}
.agenda article:before{position:absolute;content:"";width:9px;height:9px;border-radius:100%;background:#a27a34;top:17px;left:-6px}
.agenda article.done{border-color:#136459;background:#eff7f4}
.agenda article.done:before{background:#136459}
.agenda article.late{border-color:#a33e26}
.agenda strong,.agenda small{display:block;overflow-wrap:anywhere}
.agenda strong{margin:5px 0;font:500 19px Georgia,serif;color:#154540}
.releaseNotice{border:1px solid #d7c091;border-radius:15px;padding:14px;background:#fffaf0;margin:14px auto}
.releaseNotice p{margin:6px 0}
.tastingPhoto img{aspect-ratio:4/3;object-fit:cover;width:100%;height:auto;border-radius:9px}
.tastingPhoto figure{margin:0}
.tastingPhoto figcaption{font-size:12px}
.tasteRating select{font-size:15px;color:#71500f}
@media print{.privateEstimate,.releaseNotice,.approvalInbox{display:none!important}.agenda{display:block}}
`;
export const staffJourney=String.raw`
function approvals(){
 if(!meta.director)return;
 const rows=meta.inbox||[],box=fold(main,'Director approval inbox · '+rows.length);
 box.classList.add('approvalInbox');box.open=!!rows.length;
 if(!rows.length)p(box,'No amendments awaiting approval.');
 const filter=field(box,'Search pending amendments',{},'term','search'),out=el(box,'div');
 function draw(){
  out.replaceChildren();
  for(const row of rows.filter(r=>(r.title+' '+r.description+' '+r.date).toLowerCase().includes(filter.value.toLowerCase()))){
   const item=el(out,'article');el(item,'small',date(row.date)+' · R'+row.proposalRev+' · Submitted '+date(row.submitted));
   el(item,'h3',row.title);p(item,row.description);
   el(item,'strong','Proposal '+gbp(row.agreed)+' + '+gbp(row.amount)+' → '+gbp(row.agreed+row.amount));
   p(item,'Including VAT · excludes separate account entries');
   btn(item,'Review amendment',async()=>{
    await openCase(row.id);
    const card=document.getElementById('change-'+row.proposalRev);
    if(card)card.scrollIntoView({block:'center'});else alertUser('This amendment has changed. Refresh the inbox.')
   })
  }
 }
 filter.addEventListener('input',draw);draw();
}
function privateEstimate(root,d,editMode=false,extra=0){
 if(!meta.costing)return ()=>{};
 const box=fold(root,'Staff only · Package profitability');box.classList.add('privateEstimate');
 const v=d.staffBudget??={},out=el(box,'div');
 if(editMode){
  p(box,'Use costs excluding VAT. Count each meal separately for a multi-function booking. Use the effective VAT rate for this estimate.');
  for(const [k,title] of [['variable','Cost per meal guest £'],['fixed','Fixed costs £'],['vat','Effective VAT %']]){
   const input=field(box,title,v,k,'money');if(v[k]==null)input.value='';
   if(k==='vat')input.max=100;
   input.addEventListener('input',()=>{if(!input.value)delete v[k];draw()})
  }
 }
 function draw(){
  const gross=bookingTotal(d)+extra,seats=mealRows(d).reduce((n,m)=>n+(Number(m.pax)||0),0);
  out.replaceChildren();el(out,'small',seats+' meal covers · '+gbp(gross)+' including VAT');
  if(!['variable','fixed','vat'].every(k=>Number.isInteger(v[k])&&v[k]>=0)||v.vat>10000||!gross||!(v.fixed+v.variable*seats)){
   p(out,'Margin unavailable until revenue, VAT and costs are entered.');return
  }
  const net=Math.round(gross*10000/(10000+v.vat)),cost=v.fixed+v.variable*seats,profit=net-cost;
  el(out,'h3',gbp(profit)+' estimated profit · '+(100*profit/net).toFixed(1)+'% margin');
  p(out,'Net sales '+gbp(net)+' · Cost '+gbp(cost)+' · '+gbp(v.variable)+' per cover');
  p(out,'Working estimate only. Check Event Accounts for recorded costs and tax rates.')
 }
 draw();
 if(id)btn(box,'Compare with Event Accounts',async b=>{
  const response=await fetch('/api/event-accounts',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify({action:'open',key:'s:'+id})});
  const a=(await response.json()).account?.totals;
  if(!response.ok||!a||a.projected==null)throw Error('Account totals unavailable for this booking.');
  b.remove();el(box,'h3','Event Accounts');
  p(box,'Recorded cost projection '+gbp(a.projected)+' · '+(a.forecast==null?'Forecast pending cost and VAT review':'Forecast profit '+gbp(a.forecast))+' · '+(a.profit==null?'Actual profit pending':'Actual profit '+gbp(a.profit)))
 },'sub');
 return draw
}
`;
export const journeyPlus=String.raw`
function dateFields(box,v){
 const g=grid(box);
 for(const [k,t] of [['tasting','Menu tasting'],['menu','Menu decision deadline'],['final','Final confirmation deadline']])field(g,t,v,k,'date');
}
let alertTimer;
function eventAgenda(hero,d,r,portal,preview,act){
 const box=panel(main,'Your event timeline');box.id='event-agenda';hero.after(box);
 const dates=d.milestones||{},items=[],today=todayUK();
 function add(day,title,note,done=false,deadline=false){items.push({day,title,note,done,deadline})}
 if(d.signature)add(d.signature.at.slice(0,10),'Contract signed','Revision '+d.signature.revision,true);
 if(dates.tasting)add(dates.tasting,'Menu tasting','Rate dishes in Menu & drinks');
 if(dates.menu)add(dates.menu,'Menu decision','Send choices for planner review',false,true);
 if(dates.final)add(dates.final,'Final confirmation',r.event?'Booking in Planning · check final details':'Confirm final details with your planner',false,true);
 let due=0;
 const plan=[...d.schedule,...r.supplements.filter(x=>x.due&&x.amount>0)].sort((a,b)=>a.due.localeCompare(b.due));
 for(const m of plan){
  due+=m.amount;
  add(m.due,m.name,gbp(m.amount)+(r.paid>=due?' · Paid':' · Scheduled'),r.paid>=due,true)
 }
 add(d.date,d.firstFunction||d.title,d.venue);
 for(const f of d.functions||[])add(f.date,f.name,f.venue);
 const rail=el(box,'div',null,'agenda');
 for(const v of items.sort((a,b)=>(a.day||'9999').localeCompare(b.day||'9999'))){
  const late=v.day&&v.day<today&&!v.done&&v.deadline;
  const n=el(rail,'article',null,v.done?'done':late?'late':'');
  el(n,'small',(v.done?'✓ ':late?'Date passed · ':'')+date(v.day));el(n,'strong',v.title);el(n,'span',v.note)
 }
 if(!portal&&(r.canReview||r.write)){
  const form=fold(box,'Edit timeline dates'),v={...dates};dateFields(form,v);
  btn(form,'Update client timeline',()=>act('milestones',{milestones:v}))
 }
 if(!portal||preview)return;
 const notice=el(main,'aside',null,'releaseNotice screen');box.before(notice);
 notice.setAttribute('aria-live','polite');
 const cache='seen-releases:'+id;
 let seen=[];
 try{seen=JSON.parse(localStorage.getItem(cache)||'[]')}catch{}
 let last='',initial=true;
 function paint(rows){
  const key=rows.map(x=>x.key).join(',');
  if(key===last&&!initial)return;
  last=key;notice.replaceChildren();notice.hidden=!rows.length;
  const unread=rows.filter(v=>!seen.includes(v.key)),list=fold(notice,'Portal updates · '+unread.length+' new');
  list.open=!!unread.length;
  for(const item of [...rows].reverse())p(list,(seen.includes(item.key)?'':'● ')+item.text+(item.at?' · '+date(item.at):''));
  if(unread.length)btn(list,'Mark as read',()=>{
   seen=rows.map(v=>v.key);
   try{localStorage.setItem(cache,JSON.stringify(seen))}catch{}
   last='';paint(rows)
  },'sub');
  if(!initial&&unread.length)btn(notice,'Refresh to review latest release',()=>{if(confirm('Refresh now? Submit any unsent requests first.'))return openCase(id)});
  initial=false
 }
 paint(r.bulletins||[]);
 let busy=false;
 alertTimer=setInterval(async()=>{
  if(document.hidden||busy||!notice.isConnected)return;
  busy=true;
  try{const v=await api('updates');if(notice.isConnected)paint(v.bulletins)}
  catch{clearInterval(alertTimer);notice.hidden=false;p(notice,'Updates paused. Reopen your invitation to check for changes.')}
  finally{busy=false}
 },60000)
}
function tastingPanel(card,dish,request,stars){
 const prior=request.ratings.find(v=>v.id===dish.id);
 const photo=currentFilms.find(m=>m.kind==='image'&&m.description?.trim().toLowerCase()===dish.name.trim().toLowerCase());
 if(photo)media(el(card,'div',null,'tastingPhoto'),photo.id,dish.name,photo);
 const row=el(card,'div',null,'tasteRating'),value={score:String(prior?.score||0)};
 const score=field(row,'Tasting rating · '+dish.name,value,'score','select',[['0','Not tasted'],...[1,2,3,4,5].map(n=>[String(n),'★'.repeat(n)+' '+n+'/5'])]);
 function sync(){
  const next=request.ratings.filter(v=>v.id!==dish.id);
  const favourite=stars.has(dish.id);
  if(favourite||score.value!=='0')next.push({id:dish.id,revision:dish.revision,recipeRevision:dish.recipeRevision,score:Number(score.value),favourite});
  request.ratings=next
 }
 score.onchange=sync;
 return sync
}
`;
