const pages=['Sales dashboard','Enquiries','My leads','Proposals','Venue pricing','Follow-ups','Food tastings','Client CRM','Lost & cancelled'];
const stages=['Unassigned','New','Contacted','Draft','Review','Approved','Shared','Signed','Confirmed','Lost'];
const stage=r=>r.booking==='Cancelled'?'Lost':r.stage==='Confirmed'?'Confirmed':!r.owner?'Unassigned':r.stage==='Signed'?'Signed':['Shared','Viewed'].includes(r.stage)?'Shared':r.approval==='Requested'?'Review':r.approval==='Approved'?'Approved':r.stage==='Enquiry'?r.contacted?'Contacted':'New':'Draft';
const cash=v=>(v/100).toLocaleString('en-GB',{style:'currency',currency:'GBP',maximumFractionDigits:2});
const date=v=>v?new Date(v).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'2-digit',timeZone:'Europe/London'}):'To agree';
const ref=r=>'ENQ-'+String(r.number).padStart(5,'0');
const mail=r=>r.email?.trim().toLowerCase(),tel=r=>r.phone?.replace(/\D/g,'').replace(/^44/,'0');
const due=r=>r.due??r.follow;
const open=r=>!['Confirmed','Lost'].includes(stage(r));
const late=r=>open(r)&&due(r)&&Date.parse(due(r))<Date.now();
function add(root,tag,label='',cls=''){const n=document.createElement(tag);n.textContent=label??'';n.className=cls;root.append(n);return n}
function button(root,title,fn,cls=''){const n=add(root,'button',title,cls);n.type='button';n.onclick=async()=>{n.disabled=true;try{await fn(n)}catch(e){alert(e.message)}finally{n.disabled=false}};return n}
function field(root,label,type='text',value=''){
 const l=add(root,'label',label),sel=Array.isArray(type),n=add(l,sel?'select':type==='area'?'textarea':'input');
 if(sel)for(const v of type)n.add(Array.isArray(v)?new Option(v[1],v[0]):new Option(v,v));
 else if(type!=='area')n.type=type;
 if(value)n.value=value;return n
}
export function installSales({call,profile,show,root}){
 const anchor=document.querySelector('.ops-side-nav [data-ops-module="proposals"]');
 if(!anchor)return;
 const nav=anchor.closest('nav'),group=add(nav,'div','','ops-nav-group salesGroup');anchor.closest('.ops-nav-group').after(group);
 const heading=button(group,'Sales & CRM  ▾',()=>{group.classList.toggle('folded');heading.textContent=group.classList.contains('folded')?'Sales & CRM  ▸':'Sales & CRM  ▾'},'salesHeading');
 group.append(anchor);anchor.lastChild.textContent='Sales dashboard';
 const links=new Map([[pages[0],anchor]]);
 for(const name of pages.slice(1)){
  if(name==='Food tastings'){const t=nav.querySelector('[data-ops-module=tastings]');if(t){group.append(t);links.set(name,t)}continue}
  const b=button(group,name,()=>go(name),'salesChild');b.hidden=true;links.set(name,b)
 }
 const icons=key=>nav.querySelector('[data-ops-module="'+key+'"]');
 const work=icons('dashboard').parentElement;work.querySelector('span').textContent='Workspace';
 const area=(label,keys)=>{const g=add(nav,'div','','ops-nav-group');add(g,'span',label,'ops-nav-heading');for(const k of keys)if(icons(k))g.append(icons(k));return g};
 group.after(area('Events',['overview','planning','event']));
 icons('menu').parentElement.querySelector('span').textContent='Operations';
 const resources=area('Resources',['resource']),finance=area('Finance',['finance','reports']),admin=icons('admin').parentElement;
 admin.querySelector('span').textContent='Administration';admin.before(resources,finance);
 const library=async tab=>(await import('./library-ui.mjs')).openLibrary(call,false,tab);
 const images=button(resources,'Image Library',()=>library('media'),'salesChild'),templates=button(admin,'Email templates',()=>library('mail'),'salesChild');
 function sync(){
  const p=profile(),access=p?.proposalAccess&&!p.mustReset;
  group.hidden=!access&&!p?.tastingAccess;heading.hidden=!access;
  for(const [k,v] of links)if(v.classList.contains('salesChild'))v.hidden=!access;
  images.hidden=templates.hidden=p?.role!=='Admin'||p.mustReset;
  if(!images.hidden)resources.hidden=admin.hidden=false
 }
 new MutationObserver(sync).observe(anchor,{attributes:true,attributeFilter:['hidden']});sync();
 let generation=0,view='List',q='',filter='',month=new Date(),frame,last='';
 const api=(action,args)=>call('/api/sales','POST',{action,...args});
 const dirty=()=>{try{return frame?.isConnected&&frame.contentWindow.ragaDirty?.()}catch{return false}};
 const canLeave=()=>!dirty()||confirm('Discard unsaved proposal changes?');
 window.addEventListener('message',e=>{if(e.origin===location.origin&&frame?.isConnected&&e.source===frame.contentWindow&&pages.includes(e.data?.ragaSales))go(e.data.ragaSales,{key:e.data.key})});
 document.addEventListener('click',e=>{
  const a=e.target.closest?.('a[href]');if(!a||a.origin!==location.origin||!['/api/sales','/api/tastings'].includes(a.pathname)||a.search.includes('draftPreview'))return;
  e.preventDefault();go(a.pathname.endsWith('tastings')?'Food tastings':'Proposals',{path:a.pathname+a.search+a.hash})
 });
 document.addEventListener('click',event=>{
  if(!root.hidden&&event.target.closest?.('#ops-sidebar button:not(.salesChild):not(.salesHeading):not([data-ops-module="proposals"]):not([data-ops-module="tastings"])')&&!canLeave()){event.preventDefault();event.stopImmediatePropagation()}
 },true);
 const clear=()=>{generation++;frame=null;root.replaceChildren();q='';filter='';last='';for(const b of links.values())b.classList.remove('selectedSales')};
 async function go(page=pages[0],opts={}){
  if(!canLeave())return;
  const p=profile();if(!p||!(page==='Food tastings'?p.tastingAccess:p.proposalAccess))return;
  const turn=++generation;
  if(page!==last){q='';filter='';last=page}
  show(page);sync();group.classList.remove('folded');heading.textContent='Sales & CRM  ▾';
  for(const [k,b] of links)b.classList.toggle('selectedSales',page===k);
  root.replaceChildren();frame=null;
  const top=add(root,'div','','shTop'),tabs=add(root,'div','','shTabs');
  add(top,'h2',page);
  for(const k of pages)if(k==='Food tastings'?p.tastingAccess:p.proposalAccess)button(tabs,k,()=>go(k),page===k?'active':'');
  const embed=path=>{
   const u=new URL(path,location.origin);if(u.origin!==location.origin||!['/api/sales','/api/tastings'].includes(u.pathname))return;
   u.searchParams.set('workspace','1');frame=add(root,'iframe');frame.title='RagaApp · '+page;frame.src=u.href;
   button(top,'← Back to list',()=>go(page==='Food tastings'?'Enquiries':page))
  };
  if(opts.path)return embed(opts.path);
  if(page==='Food tastings')return embed('/api/tastings'+(opts.key?'?key='+encodeURIComponent(opts.key):''));
  const wait=add(root,'p','Loading sales records…');
  try{
   const data=await api('pipeline');if(turn!==generation)return;wait.remove();
   if(data.legacy)return embed('/api/sales');
   const {rows,staff,actor,assign,manage,admin,sales}=data;
   if(links.get('Venue pricing'))links.get('Venue pricing').hidden=!sales;
   if(!sales)for(const b of tabs.children)if(b.textContent==='Venue pricing')b.hidden=true;
   if(page==='Venue pricing'&&!sales){add(root,'p','Sales access required');return}
   const refresh=()=>go(page),active=rows.filter(open),mine=rows.filter(r=>r.owner===actor),lost=rows.filter(r=>stage(r)==='Lost'),won=rows.filter(r=>stage(r)==='Confirmed');
   const dueCount=rows.filter(late).length,unassigned=rows.filter(r=>stage(r)==='Unassigned'),requests=rows.filter(r=>stage(r)==='Review');
   const matches=(a,b)=>a.id!==b.id&&((mail(a)&&mail(a)===mail(b))||(tel(a)&&tel(a)===tel(b)));
   const workspace=(r,edit=false)=>go('Proposals',{path:'/api/sales?case='+encodeURIComponent(r.id)+(edit?'&edit=1':'')});
   if(page==='My leads'&&mine.some(r=>r.allocated&&!r.contacted&&open(r)))add(top,'span',mine.filter(r=>r.allocated&&!r.contacted&&open(r)).length+' assignments awaiting contact','shWarn');
   if(sales)button(top,'＋ New enquiry',()=>capture(),'active');
   if(sales)button(top,'Import leads',()=>go('Enquiries',{path:'/api/sales?import=1'}));
   if(page==='Proposals'){
    button(top,'All proposal tools',()=>go(page,{path:'/api/sales'}));
    if(sales)button(top,'Gallery',()=>go(page,{path:'/api/sales?gallery=1'}))
   }
   if(admin&&page==='Client CRM')button(top,'Manage contacts · Import / Export',()=>library('crm'));
   button(top,'Refresh',refresh);
   const board=add(root,'div','','shBody');
   function drawer(title){
    board.querySelector('.shDrawer')?.remove();const d=add(board,'div','','shDrawer');const bar=add(d,'div','','shTop');
    add(bar,'h3',title);button(bar,'Close ×',()=>d.remove());d.scrollTop=0;return d
   }
   async function capture(){
    const d=drawer('New enquiry'),f=add(d,'form'),g=add(f,'div','','shFields');
    add(f,'p','Required · client name, source and either phone or email.');f.append(g);
    const client=field(g,'Client name *'),phone=field(g,'Telephone','tel'),email=field(g,'Email','email'),source=field(g,'Source *',[['','Choose source'],'Web lead','Phone call','Email','WhatsApp','Instagram','Facebook','Referral','Venue referral','Wedding exhibition','Walk-in','Other']);
    source.required=true;
    const optional=add(f,'details');optional.open=true;add(optional,'summary','Optional · event and estimate');
    const row=add(optional,'div','','shFields'),when=field(row,'Event date','date'),venue=field(row,'Preferred venue',[['','To agree']]),pax=field(row,'Guests','number'),type=field(row,'Event type',[['','To agree']]),estimate=add(optional,'p','Choose a venue and guest count to see a price.'),brief=field(optional,'Client request','area');
    const init=await api('list');for(const v of init.venues)venue.add(new Option(v.name,v.id));for(const t of init.types)type.add(new Option(t,t));
    let rates;
    function quote(){const guests=+pax.value;
     estimate.textContent=!rates?.capacity?'No saved rate':guests>rates.capacity?'Over capacity · maximum '+rates.capacity:guests>0&&Number.isInteger(guests)?cash(rates.bands[Math.ceil(guests/100)-1]*(rates.mode==='guest'?guests:1))+' incl. VAT · '+(rates.mode==='guest'?'Per guest':'Fixed package'):'Enter guest count'
    }
    venue.onchange=async()=>{const venueId=venue.value;rates=null;quote();if(venueId)try{const r=await api('rates',{venueId});if(venueId===venue.value){rates=r;quote()}}catch(e){estimate.textContent=e.message}};pax.oninput=quote;
    client.required=true;pax.min=0;pax.max=100000;
    const warn=add(f,'p','','shWarn');
    f.oninput=()=>{const hit=rows.filter(r=>matches(r,{email:email.value,phone:phone.value}));warn.textContent=hit.length?'Possible matches · '+hit.map(ref).join(', '):''};
    add(f,'p','This enquiry goes to the Director or General Manager for assignment.');
    const save=add(f,'button','Save enquiry','active');
    f.onsubmit=async e=>{e.preventDefault();if(!phone.value.trim()&&!email.value.trim()){warn.textContent='Enter a phone number or email.';return}
     if(warn.textContent.startsWith('Possible')&&!confirm('Create a separate enquiry for this client?'))return;
     save.disabled=true;try{
      const config=init.studio.config;
      await api('save',{data:{title:[client.value,type.value].filter(Boolean).join(' · '),client:client.value,email:email.value,phone:phone.value,type:type.value,date:when.value,venueId:venue.value,terms:config.terms,payment:config.payment,intro:config.intro,version:init.studio.version,lead:{first:client.value,status:'Enquiry',received:new Date().toISOString().slice(0,10),source:source.value,venue1:venue.value?venue.selectedOptions[0].text:'',brief:brief.value,approx:Number(pax.value)},sessions:[{name:'Dinner',pax:Number(pax.value)}],media:[],lines:[],schedule:[]}});
      await go('Enquiries');add(root.querySelector('.shTop'),'span','Saved · Awaiting assignment')
     }catch(e){warn.textContent=e.message}finally{save.disabled=false}
    };client.focus()
   }
   const alloc=(items)=>{
    const d=drawer('Assign sales executive');add(d,'p',items.map(r=>ref(r)+' · '+r.client).join(' / '));
    const owner=field(d,'Sales executive · open enquiries',[['','Select executive'],...staff.map(m=>[m.id,m.name+' · '+active.filter(r=>r.owner===m.id).length+' open'])]);
    add(d,'p','First follow-up due in 24 hours. Reassignment closes any current invitation and requires fresh approval.');
    const notify=field(d,'Open staff email draft after assignment','checkbox');
    if(!staff.length)add(d,'p','Enable Sales for an active login in Ragasaan Team.');
    button(d,'Confirm assignment',async()=>{if(!owner.value)throw Error('Select an executive.');const target=staff.find(m=>m.id===owner.value);await api('allocate',{rows:items.map(({id,rev})=>({id,rev})),owner:owner.value});if(notify.checked&&target?.email)location.href='mailto:'+encodeURIComponent(target.email)+'?subject=New%20sales%20assignment&body='+encodeURIComponent('You have '+items.length+' new sales assignment(s). Please open My leads and follow up within 24 hours. '+location.origin+'/?workspace=proposals');await refresh()},'active')
   };
   async function details(r){
    const d=drawer(r.client);add(d,'p',ref(r)+' · '+r.title+' · '+stage(r));add(d,'p',[r.email,r.phone,r.rep||'Unassigned'].filter(Boolean).join(' · '));
    button(d,'Open proposal',()=>workspace(r),'active');
    if(sales&&r.owner&&open(r)&&r.stage!=='Signed')button(d,'Edit proposal',()=>workspace(r,true));
    if(assign&&open(r)&&r.stage!=='Signed')button(d,'Assign',()=>alloc([r]));
    if(p.tastingAccess)button(d,'Tasting',()=>go('Food tastings',{key:'s:'+r.id}));
    const journal=async(kind,detail='',next='')=>{await api('journal',{id:r.id,rev:r.rev,kind,detail,due:next});await refresh()};
    const t=await api('timeline',{id:r.id});
    if(t.pricing?.reasons?.length){
     add(d,'h4','Director review required');for(const message of t.pricing.reasons)add(d,'p',message,'shWarn');
     if(t.pricing.reason)add(d,'p',t.pricing.reason);
     if(t.pricing.previous!=null)add(d,'p','Last issued '+cash(t.pricing.previous)+' → '+cash(r.amount))
    }
    if(stage(r)==='Review'&&manage){
     add(d,'h4','Revision '+r.rev+' · '+cash(r.amount));
     if(!t.pricing?.blocked&&(!t.pricing?.reasons?.length||t.director))button(d,'Approve revision',()=>{if(confirm('Approve this saved revision for client issue?'))return journal('Approved')},'active');
     button(d,'Return for changes',()=>{const reason=prompt('What needs changing?');if(reason)return journal('Returned',reason)})
    }else if(sales&&r.owner&&['New','Contacted','Draft'].includes(stage(r)))button(d,'Request approval',()=>journal('Requested'));
    add(d,'h4','Client profile');add(d,'p',[r.venue,date(r.date),r.pax||r.approx?String(r.pax||r.approx)+' guests':'',t.brief,t.preferences].filter(Boolean).join(' · '));
    add(d,'p','Email marketing consent · '+t.consent+'   /   Portal opens · '+r.views);
    const related=rows.filter(x=>matches(r,x));
    if(related.length){add(d,'h4','Matching email or phone · verify client');for(const x of related)button(d,ref(x)+' · '+x.title,()=>details(x))}
    if(sales){
     add(d,'h4','Record activity');const g=add(d,'div','','shFields'),kind=field(g,'Activity',['Call','Email','Appointment','Follow-up','Note']),next=field(g,'Next follow-up','date'),note=field(d,'Internal note','area');
     button(d,'Log activity',()=>journal(kind.value,note.value,next.value));
     if(!t.signed&&open(r))button(d,'Mark lost',()=>{const reason=prompt('Reason for loss');if(reason&&confirm('Close the invitation and mark this enquiry lost?'))return journal('Lost',reason)});
     if(stage(r)==='Lost')button(d,'Reopen',()=>journal('Reopened'));
     if(r.stage==='Confirmed'){
      add(d,'h4','Operations handover');const checks=['Client details verified','Menu & timings checked','Payments checked','Co-Ordinator assigned'].map(label=>{const n=field(d,label,'checkbox');n.checked=r.checklist?.split('|').includes(label)||false;return [n,label]});
      button(d,'Save handover',()=>journal('Checklist',checks.filter(([n])=>n.checked).map(x=>x[1]).join('|')||'Pending'));
      button(d,'Open Event Sheet',()=>location.assign('/?workspace=event-sheet&planningEvent='+encodeURIComponent(r.event_id)))
     }
    }
    add(d,'h4','Versions · price and menu');for(const v of t.versions)add(d,'p',['R'+v.rev,date(v.stamp),v.action,cash(v.amount),v.menu].filter(Boolean).join(' · '));
    add(d,'h4','Activity history');for(const e of t.entries)add(d,'p',[date(e.stamp),e.username,e.kind,e.detail,e.due&&'Next '+date(e.due)].filter(Boolean).join(' · '));
   }
   const main=add(board,'div','','shMain');
      if(page==='Venue pricing'&&sales){
    const init=await api('list');if(turn!==generation)return;
    const shell=add(main,'div','','vp'),bar=add(shell,'div','','vpBar'),venues=field(bar,'Venue profile',[['','Choose a venue'],...init.venues.map(v=>[String(v.id),v.name])],opts.venueId||''),panel=add(shell,'div','','vpLayout');
    const choose=async()=>{
     panel.replaceChildren();const venueId=venues.value;
     if(!venueId){add(panel,'p','Select a venue to view its rates.');return}
     const r=await api('rates',{venueId});if(venues.value!==venueId)return;
     const v=init.venues.find(x=>String(x.id)===venueId),left=add(panel,'div','','vpLeft'),side=add(panel,'div','','vpRight');
     const title=add(left,'div','','vpHeading'),meta=add(title,'div');
     add(meta,'small','VENUE RATE LIBRARY   /   '+(r.rev?'REVISION '+r.rev:'NOT SET'));
     add(meta,'h3',r.venue);
     add(meta,'p',[v.address,r.capacity&&'Capacity '+r.capacity+' guests'].filter(Boolean).join('   ·   '));
     if(r.edit)button(title,r.rev?'Edit rates':'Set rates',()=>rates(venueId,choose));
     if(!r.capacity){add(left,'p','A Director or General Manager can set sales prices for this venue.');return}
     const isGuest=r.mode==='guest',box=add(left,'div','','vpAdjust'),row=add(box,'div','','vpFlex'),stepper=add(row,'div','','vpStepper');
     const minus=button(stepper,'−',()=>setCount(+slider.value-1)),guests=field(stepper,'Guests','number',Math.min(200,r.capacity)),plus=button(stepper,'+',()=>setCount(+slider.value+1));
     guests.min=1;guests.max=r.capacity;guests.step=1;
     minus.setAttribute('aria-label','Remove one guest');plus.setAttribute('aria-label','Add one guest');
     const unit=add(row,'div','','vpUnit'),amount=add(unit,'strong');add(unit,'small',isGuest?'PER GUEST':'PER GUEST · EQUIVALENT');
     const track=add(box,'div','','vpTrack'),fill=add(track,'progress'),slider=add(track,'input');
     slider.type='range';slider.min=1;slider.max=r.capacity;slider.step=1;slider.value=guests.value;slider.setAttribute('aria-label','Adjust guest count');
     fill.max=Math.max(1,r.capacity-1);fill.setAttribute('aria-hidden','true');
     const ticks=add(box,'div','','vpTicks');
     const stops=Math.min(5,Math.ceil(r.capacity/100));
     for(let i=0;i<=stops;i++){const n=i?Math.round(i*r.capacity/stops):1;button(ticks,n,()=>setCount(n))}
     add(box,'p','Drag the handle, type a number or focus the slider and scroll.','vpHint');
     const sub=add(left,'div','','vpHeading');add(sub,'h4','Price bands');add(sub,'span',isGuest?'Per guest · VAT included':'Fixed package · VAT included');
     const choices=add(left,'div','','vpBands'),bands=[];
     for(const [i,rate] of r.bands.entries()){
      const lo=i*100+1,hi=Math.min(i*100+100,r.capacity);
      const b=button(choices,'',()=>setCount(hi));add(b,'small',lo+' – '+hi);add(b,'b',cash(rate));bands.push(b);
      b.setAttribute('aria-label',lo+' to '+hi+' guests, '+cash(rate)+'. Set '+hi+' guests')
     }
     const next=add(left,'p','','vpNext');
     const ticket=add(side,'div','','vpTicket');
     add(ticket,'small','PACKAGE ESTIMATE');add(ticket,'h3',v.name);
     const countLabel=add(ticket,'p');add(ticket,'div','◆','vpGem');
     const total=add(ticket,'strong');total.setAttribute('aria-live','polite');add(ticket,'small','INCLUDING VAT');
     const formula=add(ticket,'p','','vpFormula');
     const offer=field(side,'Proposed package total · optional (£)','number');offer.min='0.01';offer.step='0.01';
     const message=add(side,'p','','vpNote');
     let current=-1;
     function setCount(n){slider.value=String(Math.max(1,Math.min(n,r.capacity)));guests.value=slider.value;drawPrice()}
     function drawPrice(){
      const n=+guests.value,ok=Number.isInteger(n)&&n>=1&&n<=r.capacity,i=ok?Math.floor((n-1)/100):-1;
      if(current!==i){current=i;bands.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));const b=bands[i];if(b)choices.scrollLeft=b.offsetLeft-(choices.clientWidth-b.offsetWidth)/2}
      amount.textContent=total.textContent='—';countLabel.textContent=formula.textContent=next.textContent=message.textContent='';
      if(!ok){next.textContent='Enter a whole number from 1 to '+r.capacity+'.';return}
      slider.value=n;fill.value=n-1;countLabel.textContent=n+' guests';
      const rate=r.bands[i],base=rate*(isGuest?n:1),price=offer.value?Math.round(+offer.value*100):base;
      amount.textContent=cash(base/n);
      const high=Math.min(100*(i+1),r.capacity);
      next.textContent=i+1<bands.length?'Next band starts at '+(high+1)+' guests  ·  '+cash(r.bands[i+1])+(isGuest?' per guest':' fixed'):'Final price band  ·  '+(r.capacity-n)+' places remaining';
      slider.setAttribute('aria-valuetext',n+' guests, '+cash(base/n)+' per guest');
      if(!offer.checkValidity()||!price){message.textContent='Check the proposed total.';return}
      total.textContent=cash(price);formula.textContent=offer.value?'Proposed · '+cash(price/n)+' per guest':isGuest?n+' × '+cash(rate)+' per guest':'Fixed rate · up to '+high+' guests';
      message.textContent=price<base?'Director approval required for a '+cash(base-price)+' reduction.':offer.value?'Standard package · '+cash(base):'Changes here only update this estimate.';
     }
     slider.oninput=()=>setCount(+slider.value);guests.oninput=offer.oninput=drawPrice;
     slider.addEventListener('wheel',e=>{if(document.activeElement!==slider||!e.deltaY||e.ctrlKey)return;e.preventDefault();setCount(+slider.value-Math.sign(e.deltaY)*(e.shiftKey?10:1))},{passive:false});
     drawPrice();
     const related=rows.filter(x=>x.venue===r.venue&&x.owner&&open(x)&&x.stage!=='Signed');
     add(side,'h4','Open a proposal');
     if(!related.length)add(side,'p','No editable proposals at this venue.');
     for(const row of related)button(side,ref(row)+' · '+row.client,()=>workspace(row,true));
    };
    venues.onchange=()=>choose().catch(e=>alert(e.message));await choose();return
   }
   if(page==='Sales dashboard'||page==='Enquiries'){
    const metrics=add(main,'div','','shMetrics');
    for(const [name,count,to,f] of [['Open leads',active.length,'Enquiries','Open'],['Unassigned',unassigned.length,'Enquiries','Unassigned'],['Overdue',dueCount,'Follow-ups','Overdue'],['Awaiting approval',requests.length,'Proposals','Review'],['Confirmed',won.length,'Enquiries','Confirmed']]){
     const b=button(metrics,'',()=>{last=to;q='';filter=f;return go(to)});add(b,'small',name);add(b,'strong',count)
    }
   }
   if(page==='Sales dashboard'){
    const g=add(main,'div','','shSummary');
    const a=add(g,'div'),b=add(g,'div');add(a,'small','OPEN PROPOSAL VALUE');add(a,'h3',cash(active.reduce((s,r)=>s+r.amount,0)));
    add(a,'p','Closed leads · '+won.length+' won / '+lost.length+' lost   ·   '+(won.length+lost.length?Math.round(won.length*100/(won.length+lost.length))+'% conversion':'No closed leads'));
    add(b,'small','SALES WORKLOAD');const reps=[...new Set(active.map(r=>r.rep||'Unassigned'))];for(const rep of reps.slice(0,6)){const list=active.filter(r=>(r.rep||'Unassigned')===rep);add(b,'p',rep+'   ·   '+list.length+' open   ·   '+list.filter(late).length+' overdue')}
    add(main,'h3','Priority enquiries')
   }
   const tools=add(main,'div','','shTools'),search=field(tools,'Search clients, venues or references','search',q),sel=field(tools,'Stage',['All','Open','Overdue',...stages],filter||'All');
   const modes=add(tools,'div'),out=add(main,'div','','shOut'),selected=new Set();
   const batch=assign?button(tools,'Assign selected',()=>{if(!selected.size)throw Error('Select up to 20 open enquiries.');alloc([...selected])}):null;
   function draw(){
    out.replaceChildren();modes.replaceChildren();selected.clear();if(batch)batch.textContent='Assign selected';
    for(const mode of ['List','Kanban','Calendar'])button(modes,mode,()=>{view=mode;draw()},view===mode?'active':'');
    let result=page==='My leads'?mine:page==='Lost & cancelled'?lost:page==='Follow-ups'?active.filter(due):page==='Proposals'?rows.filter(r=>r.owner&&stage(r)!=='Lost'):rows;
    result=result.filter(r=>(!filter||filter==='All'||(filter==='Open'?open(r):filter==='Overdue'?late(r):stage(r)===filter))&&[ref(r),r.title,r.venue,r.client,r.phone,r.email,r.date,r.rep,r.source].join(' ').toLowerCase().includes(q.toLowerCase()));
    if(page==='Follow-ups')result.sort((a,b)=>due(a).localeCompare(due(b)));
    if(page==='Sales dashboard')result.sort((a,b)=>Number(late(b))-Number(late(a))||Number(!b.owner)-Number(!a.owner));
    if(page==='Client CRM'){const seen=new Set();result=result.filter(r=>{const k=mail(r)||tel(r)||r.id;if(seen.has(k))return false;seen.add(k);return true})}
    if(view==='Kanban'){
     const grid=add(out,'div','','shBoard');for(const s of stages){const group=result.filter(r=>stage(r)===s);if(!group.length)continue;const column=add(grid,'div');add(column,'h4',s+' · '+group.length);for(const r of group)button(column,[r.client,r.venue,date(r.date),cash(r.amount)].join('\n'),()=>details(r))}
    }else if(view==='Calendar'){
     const change=i=>{month=new Date(month.getFullYear(),month.getMonth()+i,1);draw()};
     button(out,'‹',()=>change(-1));add(out,'b',month.toLocaleDateString('en-GB',{month:'long',year:'numeric'})+(page==='Follow-ups'?' · Follow-up dates':' · Event dates'));button(out,'›',()=>change(1));
     const grid=add(out,'div','','shCalendar'),year=month.getFullYear(),m=month.getMonth();
     for(const day of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])add(grid,'b',day);
     for(let n=0;n<(new Date(year,m,1).getDay()+6)%7;n++)add(grid,'div');
     for(let n=1;n<=new Date(year,m+1,0).getDate();n++){const day=add(grid,'div',n),key=new Date(Date.UTC(year,m,n)).toISOString().slice(0,10);for(const r of result)if((page==='Follow-ups'?due(r):r.date)?.startsWith(key))button(day,r.client,()=>details(r))}
    }else{
     const table=add(out,'table'),head=add(add(table,'thead'),'tr'),body=add(table,'tbody');
     for(const k of ['Ref','Client / enquiry','Event date','Venue','PAX','Sales','Stage',page==='Lost & cancelled'?'Reason':'Follow-up','Value'])add(head,'th',k);
     for(const r of result){
      const tr=add(body,'tr'),cell=add(tr,'td');
      if(assign&&open(r)&&r.stage!=='Signed'){const tick=add(cell,'input');tick.type='checkbox';tick.setAttribute('aria-label','Select '+r.client);tick.onchange=()=>{if(tick.checked)selected.add(r);else selected.delete(r);batch.textContent='Assign selected · '+selected.size}}
      button(cell,ref(r),()=>details(r),'plain');
      const name=add(tr,'td');button(name,r.client,()=>details(r),'plain');add(name,'small',[r.source,r.received&&date(r.received)].filter(Boolean).join(' · '));
      add(tr,'td',date(r.date));add(tr,'td',r.venue||'To agree');add(tr,'td',r.pax||r.approx||'—');add(tr,'td',r.rep||'—');
      button(add(tr,'td'),stage(r),()=>!r.owner&&assign&&open(r)?alloc([r]):details(r),'pill s'+stages.indexOf(stage(r)));
      add(tr,'td',page==='Lost & cancelled'?r.loss||'—':due(r)?date(due(r)):'—',late(r)?'shWarn':'');add(tr,'td',cash(r.amount))
     }
    }
    if(!result.length)add(out,'p','No matching records. Try another stage or search term.')
   }
   search.oninput=()=>{q=search.value;draw()};sel.onchange=()=>{filter=sel.value;draw()};draw()
  }catch(e){wait.textContent=e.message;if(!wait.isConnected)root.append(wait)}
 }
 async function rates(venueId,after){
  try{
   const r=await api('rates',{venueId:String(venueId)});
   const d=add(document.body,'dialog','','luxMenu stLib');d.onclose=()=>d.remove();
   const h=add(d,'header');add(h,'strong','VENUE PROFILE   /   SALES RATES');button(h,'Close ×',()=>d.close());
   const area=add(d,'div','','stPage');add(area,'h2',r.venue);add(area,'p','Prices in GBP including VAT. Each range includes its upper limit. Existing quotes keep their saved amount.');
   const g=add(area,'div','','stGrid'),capacity=field(g,'Maximum guests','number',r.capacity||''),mode=field(g,'Pricing method',[['guest','Price per guest'],['fixed','Fixed package total']],r.mode||'guest');
   capacity.disabled=mode.disabled=!r.edit;capacity.min=1;capacity.max=10000;
   const table=add(area,'div','','stGrid');let inputs=[];
   const cache={[r.mode||'guest']:r.bands?.map(n=>(n/100).toFixed(2))||[]};let last=mode.value;
   function draw(){
    if(inputs.length)cache[last]=inputs.map(n=>n.value);last=mode.value;
    table.replaceChildren();inputs=[];
    const max=Number(capacity.value);if(!Number.isInteger(max)||max<1||max>10000)return;
    for(let i=0;i<max;i+=100){const n=field(table,(i+1)+' – '+Math.min(max,i+100)+' guests · '+(last==='guest'?'£ per guest':'£ fixed'),'number',cache[last]?.[i/100]||'');n.step='.01';n.min='.01';n.disabled=!r.edit;inputs.push(n)}
   }
   capacity.oninput=mode.onchange=draw;draw();
   if(r.edit)button(area,'Save rates',async()=>{
    if(!inputs.length||inputs.some(i=>!i.value||!i.checkValidity()))throw Error('Complete the capacity and all prices to two decimal places.');
    await api('saveRates',{venueId:String(venueId),rev:r.rev,capacity:Number(capacity.value),mode:mode.value,bands:inputs.map(n=>Math.round(Number(n.value)*100))});d.close();if(after)await after()
   },'lmActive');else add(area,'p',r.capacity?'View only':'Sales rates have not been set.');
   d.showModal()
  }catch(e){alert(e.message)}
 }
 return {go,clear,sync,canLeave,rates}
}
