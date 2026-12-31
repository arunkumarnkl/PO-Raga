import {venueGrid,approvalProfile,salesDate} from './v7.mjs';
const salesSections=[
 {name:'Dashboard',pages:['Sales dashboard','Follow-ups']},
 {name:'Leads',pages:['Enquiries','My leads','Lost & cancelled','Client CRM']},
 {name:'Proposals',pages:['Proposals','Confirmed events']},
 {name:'Bookings',pages:['Food tastings','Event bookings']},
 {name:'Settings',pages:['Venue pricing','Package cards','Policy settings','Website integration']}
];
const pages=salesSections.flatMap(s=>s.pages);
const sectionFor=page=>salesSections.find(s=>s.pages.includes(page));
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
 document.addEventListener("raga-hub-sales",event=>{
  const p=profile();
  if(p?.proposalAccess&&!p.mustReset&&["Enquiries","Proposals","Client CRM"].includes(event.detail))
   void go(event.detail);
 });
 const anchor=document.querySelector('.ops-side-nav [data-ops-module="proposals"]');
 if(!anchor)return;
 const nav=anchor.closest('nav'),group=add(nav,'div','','ops-nav-group salesGroup');anchor.closest('.ops-nav-group').after(group);
 const heading=button(group,'Sales & CRM  ▾',()=>{group.classList.toggle('folded');heading.textContent=group.classList.contains('folded')?'Sales & CRM  ▸':'Sales & CRM  ▾'},'salesHeading');
 group.append(anchor);anchor.lastChild.textContent='Dashboard';
 const primaryLinks=new Map([['Dashboard',anchor]]),links=new Map(),sideSubs=add(group,'div','','salesSideSubs');
 for(const section of salesSections.slice(1)){
  const b=button(group,section.name,()=>{void go(section.pages.find(n=>allowed(n))||section.pages[0])},'salesChild salesPrimary');
  group.insertBefore(b,sideSubs);primaryLinks.set(section.name,b)
 }
 const oldTasting=nav.querySelector('[data-ops-module=tastings]');
 if(oldTasting){oldTasting.classList.add('salesLegacyTasting');group.append(oldTasting)}
 let sidePage='Sales dashboard',capabilities=null,sideSignature='';
 const allowed=(name,p=profile())=>{
  if(!p||p.mustReset)return false;
  if(name==='Food tastings')return !!p.tastingAccess;
  if(!p.proposalAccess)return false;
  if(['Policy settings','Website integration'].includes(name))return p.role==='Admin';
  if(['Venue pricing','Package cards'].includes(name))return capabilities?!!capabilities.sales:true;
  return true
 };
 function drawSide(){
  const p=profile(),current=sectionFor(sidePage)||salesSections[0];
  for(const section of salesSections){
   const b=primaryLinks.get(section.name);
   if(b!==anchor)b.hidden=!section.pages.some(n=>allowed(n,p));
   b.classList.toggle('selectedSales',current===section)
  }
  const visible=current.pages.filter(n=>allowed(n,p)),signature=JSON.stringify([sidePage,visible]);
  if(signature===sideSignature)return;
  sideSignature=signature;sideSubs.replaceChildren();links.clear();
  for(const name of visible){
   const b=button(sideSubs,name,()=>{void go(name)},'salesChild');
   b.classList.toggle('selectedSales',name===sidePage);links.set(name,b)
  }
 }
 const icons=key=>nav.querySelector('[data-ops-module="'+key+'"]');
 const work=icons('dashboard').parentElement;work.querySelector('span').textContent='Workspace';
 const area=(label,keys)=>{const g=add(nav,'div','','ops-nav-group');add(g,'span',label,'ops-nav-heading');for(const k of keys)if(icons(k))g.append(icons(k));return g};
 group.after(area('Events',['overview','planning','event']));
 icons('menu').parentElement.querySelector('span').textContent='Operations';
 const resources=area('Resources',['resource']),finance=area('Finance',['finance','reports']),admin=icons('admin').parentElement;
 admin.querySelector('span').textContent='Administration';admin.before(resources,finance);
 const library=async tab=>(await import('./library-ui.mjs')).openLibrary(call,false,tab);
 const websiteLink={hidden:true},policyLink={hidden:true};
 const images=button(resources,'Image Library',()=>library('media'),'salesChild'),templates=button(admin,'Email templates',()=>library('mail'),'salesChild');
 function sync(){
  const p=profile(),access=p?.proposalAccess&&!p.mustReset;
  group.hidden=!access&&!p?.tastingAccess;heading.hidden=!access;
  drawSide();
  websiteLink.hidden=policyLink.hidden=images.hidden=templates.hidden=p?.role!=='Admin'||p.mustReset;
  if(!images.hidden)resources.hidden=admin.hidden=false
 }
 new MutationObserver(sync).observe(anchor,{attributes:true,attributeFilter:['hidden']});sync();
 let generation=0,view='List',q='',filter='',month=new Date(),frame,last='';
 const api=(action,args)=>call('/api/sales','POST',{action,...args});
 const dirty=()=>{try{return !!root.querySelector('[data-web-dirty]')|| frame?.isConnected&&frame.contentWindow.ragaDirty?.()}catch{return false}};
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
  sidePage=page;show(page);sync();group.classList.remove('folded');heading.textContent='Sales & CRM  ▾';

  root.replaceChildren();frame=null;root.classList.toggle('shEmbedded',!!opts.path);
  const top=add(root,'div','','shTop'),tabs=add(root,'div','','shTabs');
  add(top,'h2',page);
  sidePage=page;drawSide();
  const current=sectionFor(page)||salesSections[0];
  const mainTabs=add(tabs,'div','','shPrimaryTabs'),subTabs=add(tabs,'div','','shSecondaryTabs');
  mainTabs.setAttribute('aria-label','Sales sections');subTabs.setAttribute('aria-label','Section pages');
  for(const section of salesSections){
   const options=section.pages.filter(n=>allowed(n,p));if(!options.length)continue;
   button(mainTabs,section.name,()=>{void go(options[0])},section===current?'active':'').setAttribute('aria-pressed',String(section===current))
  }
  for(const k of current.pages.filter(n=>allowed(n,p)))button(subTabs,k,()=>{void go(k)},page===k?'active':'').setAttribute('aria-current',page===k?'page':'false');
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
   if(data.legacy){
    if(data.calendar){
     const out=add(root,'div','','shMain');
     const draw=()=>{out.replaceChildren();const change=i=>{month=new Date(month.getFullYear(),month.getMonth()+i,1);draw()};
     button(out,'‹',()=>change(-1));add(out,'b',month.toLocaleDateString('en-GB',{month:'long',year:'numeric'})+(page==='Follow-ups'?' · Follow-up dates':' · Event dates'));button(out,'›',()=>change(1));
     const grid=add(out,'div','','shCalendar'),year=month.getFullYear(),m=month.getMonth();
     for(const day of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])add(grid,'b',day);
     for(let n=0;n<(new Date(year,m,1).getDay()+6)%7;n++)add(grid,'div');
     for(let n=1;n<=new Date(year,m+1,0).getDate();n++){const day=add(grid,'div',n),key=new Date(Date.UTC(year,m,n)).toISOString().slice(0,10);for(const r of data.calendar)if((page==='Follow-ups'?due(r):r.date)?.startsWith(key))salesDate(button(day,r.client,()=>go(page,{path:'/api/sales'})),r,stage,due)}
    };
     button(top,'Finance calendar',()=>{if(!canLeave())return;frame?.remove();draw()});
    }
    return embed('/api/sales')
   }
   const {rows,staff,actor,assign,manage,admin,sales,canDeleteConfirmed}=data;
   capabilities={sales};drawSide();
   for(const b of tabs.querySelectorAll('button'))if(['Package cards','Venue pricing'].includes(b.textContent))b.hidden=!sales;
   if(page==='Policy settings'){
    if(!admin)throw Error('Admin only');
    return await policyPanel({panel:add(root,'section','','webPanel'),api,go})
   }
   if(page==='Website integration'||page==='Package cards'){
    if(!sales||page==='Website integration'&&!admin)throw Error('Access denied');
    const panel=add(root,'section','','webPanel');
    return await webPanel({panel,api,admin,profile,go,page,startLead:card=>go('Enquiries',{card})})
   }

   if(page==='Venue pricing'&&!sales){add(root,'p','Sales access required');return}
   const refresh=()=>go(page),active=rows.filter(open),mine=rows.filter(r=>r.owner===actor),lost=rows.filter(r=>stage(r)==='Lost'),won=rows.filter(r=>stage(r)==='Confirmed');
   const dueCount=rows.filter(late).length,unassigned=rows.filter(r=>stage(r)==='Unassigned'),requests=rows.filter(r=>stage(r)==='Review');
   const matches=(a,b)=>a.id!==b.id&&((mail(a)&&mail(a)===mail(b))||(tel(a)&&tel(a)===tel(b)));
   const workspace=(r,edit=false)=>go('Proposals',{path:'/api/sales?case='+encodeURIComponent(r.id)+(edit?'&edit=1':'')});
   if(page==='My leads'&&mine.some(r=>r.allocated&&!r.contacted&&open(r)))add(top,'span',mine.filter(r=>r.allocated&&!r.contacted&&open(r)).length+' assignments awaiting contact','shWarn');
   if(sales)button(top,'＋ New enquiry',()=>capture(),'active');
   if(sales)button(top,'Import leads',()=>go('Enquiries',{path:'/api/sales?import=1'}));
   if(page==='Proposals'||['Confirmed events','Event bookings'].includes(page)){
    button(top,'All proposal tools',()=>go(page,{path:'/api/sales'}));
    if(sales)button(top,'Gallery',()=>go(page,{path:'/api/sales?gallery=1'}))
   }
   if(admin&&page==='Client CRM')button(top,'Manage contacts · Import / Export',()=>library('crm'));
   if((manage||sales)&&['Enquiries','My leads','Proposals','Confirmed events','Event bookings'].includes(page))button(top,'Deleted items',async()=>{
    const d=drawer('Deleted enquiries & proposals'),result=await api('deletedSales');
    add(d,'p','Restoring an unsigned proposal returns it to Draft. Confirmed bookings restore their linked events when recovery copies are available. Previous invitation links stay disabled.');
    if(!result.rows.length)add(d,'p','No deleted records.');
    for(const r of result.rows){
     const line=add(d,'div','','shTop');add(line,'span',[ref(r),r.client,r.title,date(r.updated)].filter(Boolean).join(' · '));
     button(line,'Restore',async()=>{if(!confirm('Restore '+ref(r)+'?'))return;await api('restoreSale',{id:r.id,rev:r.rev,confirm:true});await refresh()})
    }
   });
   button(top,'Refresh',refresh);
   const board=add(root,'div','','shBody');
   function drawer(title){
    board.querySelector('.shDrawer')?.remove();const d=add(board,'div','','shDrawer');const bar=add(d,'div','','shTop');
    add(bar,'h3',title);button(bar,'Close ×',()=>d.remove());d.scrollTop=0;return d
   }
   if(opts.card)await capture(opts.card);
   async function capture(card){
    const d=drawer('New enquiry'),f=add(d,'form'),g=add(f,'div','','shFields');
    add(f,'p','Required · client name, source and either phone or email.');f.append(g);
    const client=field(g,'Client name *'),phone=field(g,'Telephone','tel'),email=field(g,'Email','email'),source=field(g,'Source *',[['','Choose source'],'Web lead','Phone call','Email','WhatsApp','Instagram','Facebook','Referral','Venue referral','Wedding exhibition','Walk-in','Other']);
    source.required=true;if(card)source.value='Web lead';
    const food=field(g,'Food package',[['','No preference']]),drinks=field(g,'Drinks package',[['','No preference']]);
    const opt=field(f,'Client actively opted in to Ragasaan Ltd offers by email','checkbox');
    const evidence=field(f,'Consent evidence · date, source and exact wording');
    evidence.parentElement.hidden=true;
    opt.onchange=()=>{evidence.parentElement.hidden=!opt.checked;evidence.required=opt.checked};
    add(f,'small','Optional. Verify recorded evidence in CRM before sending promotions.');
    api('webCards',{choices:true}).then(({choices})=>{
     for(const c of choices)(c.kind==='Food'?food:drinks).add(new Option(c.name,c.id,false,c.id===card?.id))
    }).catch(()=>add(f,'p','Package choices unavailable. Reopen to retry.'));

    const optional=add(f,'details');optional.open=true;add(optional,'summary','Optional · event and estimate');
    const row=add(optional,'div','','shFields'),when=field(row,'Event date','date'),venue=field(row,'Preferred venue',[['','To agree']]),pax=field(row,'Guests','number'),type=field(row,'Event type',[['','To agree']]),estimate=add(optional,'p','Choose a venue and guest count to see a price.'),brief=field(optional,'Client request','area');
    const init=await api('list');for(const v of init.venues)venue.add(new Option([v.shortCode,v.name].filter(Boolean).join(" · "),v.id));for(const t of init.types)type.add(new Option(t,t));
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
      await api('save',{interest:[food.value,drinks.value].filter(Boolean),optIn:opt.checked,evidence:evidence.value,data:{title:[client.value,type.value].filter(Boolean).join(' · '),client:client.value,email:email.value,phone:phone.value,type:type.value,date:when.value,venueId:venue.value,terms:config.terms,payment:config.payment,intro:config.intro,version:init.studio.version,lead:{first:client.value,status:'Enquiry',received:new Date().toISOString().slice(0,10),source:source.value,venue1:init.venues.find(x=>String(x.id)===venue.value)?.name||'',brief:brief.value,approx:Number(pax.value)},sessions:[{name:'Dinner',pax:Number(pax.value)}],media:[],lines:[],schedule:[]}});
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
    if(r.stage==='Confirmed'&&canDeleteConfirmed){
     button(d,'Delete confirmed booking',async()=>{
      if(!confirm('Move '+ref(r)+' and any linked events still in Planning to the Recycle Bin? Missing Planning links will be recorded and existing records kept. Finance, signed documents and issued orders remain on file. Client links will be disabled. Sent orders are not cancelled.'))return;
      await api('deleteSale',{id:r.id,rev:r.rev,confirm:true});await refresh()
     })
    }
    if(!r.event_id&&['Enquiry','Draft','Shared','Viewed','Changes requested'].includes(r.stage)&&(manage||sales&&r.owner===actor&&['Enquiry','Draft'].includes(r.stage))){
     button(d,r.stage==='Enquiry'?'Delete enquiry':'Delete proposal',async()=>{
      if(!confirm('Move '+ref(r)+' · '+r.client+' and its sales history to Deleted items? This disables shared links. You can restore the record.'))return;
      await api('deleteSale',{id:r.id,rev:r.rev,confirm:true});await refresh()
     })
    }
    if(sales&&r.owner&&open(r)&&r.stage!=='Signed')button(d,'Edit proposal',()=>workspace(r,true));
    if(assign&&open(r)&&r.stage!=='Signed')button(d,'Assign',()=>alloc([r]));
    if(p.tastingAccess)button(d,'Tasting',()=>go('Food tastings',{key:'s:'+r.id}));
    const journal=async(kind,detail='',next='')=>{await api('journal',{id:r.id,rev:r.rev,kind,detail,due:next});await refresh()};
    const t=await api('timeline',{id:r.id});
    if(assign)button(d,'Discount approvals',()=>approvalProfile(drawer('Booking settings'),api,{booking:r.id},r.client,r.amount||0));
    if(t.pricing?.route)add(d,'p','Suggested review · '+(t.pricing.route.step==='Director'?'':t.pricing.route.step+' → ')+'Director sign-off');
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
    const bar=add(main,'div','','shTools'),venues=field(bar,'Venue profile',[['','Choose a venue'],...init.venues.map(v=>[v.id,[v.shortCode,v.name].filter(Boolean).join(" · ")])],opts.venueId||''),guests=field(bar,'Guests','number',200),panel=add(main,'div','','pricingLayout');
    if(init.canManageRates)button(bar,'All venues',async()=>{
     const {priceBook,allVenues}=await import('./pricing-library.mjs');
     await priceBook({edit:true,bulk:allVenues},'',api,choose)
    },'lmActive');
    guests.min=1;guests.step=1;
    const choose=async()=>{
     panel.replaceChildren();const venueId=venues.value;
     if(!venueId){add(panel,'p','Select a venue to see its current rates and capacity.');return}
     const r=await api('rates',{venueId});if(venues.value!==venueId)return;
     const v=init.venues.find(x=>String(x.id)===venueId),a=add(panel,'div','','pricingBands'),side=add(panel,'div');
     add(a,'small','SALES RATE LIBRARY   /   '+(r.rev?'REVISION '+r.rev:'NOT SET'));
     add(a,'h3',[v.shortCode,r.venue].filter(Boolean).join(' · '));add(a,'p',[v.address,r.capacity&&'Capacity '+r.capacity,r.mode==='guest'?'Per guest':r.mode==='fixed'?'Fixed package':''].filter(Boolean).join('   ·   '));
     if(r.edit)button(a,'Pricing Library',async()=>{
      const {priceBook}=await import('./pricing-library.mjs');
      priceBook(r,venueId,api,choose)
     },'lmActive');
     if(r.edit)button(a,r.rev?'Edit prices & capacity':'Set prices & capacity',()=>rates(venueId,choose));
     if(!r.capacity){add(a,'p','A Director or General Manager can set sales prices for this venue.');return}
     const list=add(a,'div','','bandList'),bands=[];
     for(const [i,amount] of r.bands.entries()){
      const low=i*100+1,high=Math.min(i*100+100,r.capacity);
      const b=button(list,'',()=>{guests.value=high;drawPrice()},'bandRow');
      add(b,'span',low+' – '+high);const graph=add(b,'progress');graph.max=Math.max(...r.bands);graph.value=amount;graph.setAttribute('aria-label','Rate for up to '+high+' guests');
      add(b,'b',cash(amount));bands.push(b)
     }
     add(a,'small','GBP including VAT · Select a band to test its upper limit.');
     const offer=field(side,'Proposed package total · optional (£)','number');offer.min='0.01';offer.step='0.01';
     const summary=add(side,'div'),preview=add(side,'div','','clientPrice');
     function drawPrice(){
      const count=+guests.value,i=Math.ceil(count/100)-1;
      bands.forEach((b,j)=>b.classList.toggle('bandChosen',i===j&&count<=r.capacity));
      summary.replaceChildren();preview.replaceChildren();
      if(!Number.isInteger(count)||count<1||count>r.capacity){add(preview,'p','Enter 1 to '+r.capacity+' guests.');return}
      const base=r.bands[i]*(r.mode==='guest'?count:1),price=offer.value?Math.round(Number(offer.value)*100):base;
      if(!offer.checkValidity()||!price){add(preview,'p','Check the proposed amount.');return}
      add(summary,'p',(r.mode==='guest'?count+' × '+cash(r.bands[i]):'Fixed total')+'   ·   '+cash(base));
      if(price<base)add(summary,'p','Director approval required · '+cash(base-price)+' reduction','shWarn');
      add(preview,'small','CLIENT PREVIEW   /   DRAFT');add(preview,'h3',v.name);add(preview,'p',count+' guests');add(preview,'strong',cash(price));add(preview,'small','INCLUDING VAT');
      if(price<base)add(preview,'p','Saving '+cash(base-price)+' · subject to approval');
     }
     offer.oninput=guests.oninput=drawPrice;drawPrice();
     const related=rows.filter(x=>x.venue===r.venue&&x.owner&&open(x)&&x.stage!=='Signed');
     add(side,'h4','Apply in a saved proposal');
     if(!related.length)add(side,'p','No editable proposals at this venue.');
     for(const row of related)button(side,ref(row)+' · '+row.client,()=>workspace(row,true));
    };
    venues.onchange=()=>choose().catch(e=>alert(e.message));
    if(init.canManageRates){
     venues.closest('label').hidden=true;
     const area=document.createElement('div');bar.after(area);
     await venueGrid(area,api,async v=>{venues.value=v.venueId;await choose();panel.scrollIntoView({block:'nearest'})},v=>approvalProfile(drawer('Venue settings'),api,{venueId:v.venueId},v.venue))
    }
    await choose();return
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
   const gdpr=admin&&page==='Client CRM'?field(tools,'GDPR · email marketing',['All statuses','Unknown','Granted','Declined','Withdrawn']):null;
   if(gdpr)gdpr.onchange=()=>draw();
   const channel=page==='Enquiries'?field(tools,'Source',['All sources','Web lead','Other sources']):null;
   if(channel)channel.onchange=()=>draw();
   const modes=add(tools,'div'),out=add(main,'div','','shOut'),selected=new Set();
   const batch=assign?button(tools,'Assign selected',()=>{if(!selected.size)throw Error('Select up to 20 open enquiries.');alloc([...selected])}):null;
   function draw(){
    out.replaceChildren();modes.replaceChildren();selected.clear();if(batch)batch.textContent='Assign selected';
    for(const mode of ['List','Kanban','Calendar'])button(modes,mode,()=>{view=mode;draw()},view===mode?'active':'');
    let result=page==='My leads'?mine:page==='Lost & cancelled'?lost:page==='Follow-ups'?active.filter(due):['Confirmed events','Event bookings'].includes(page)?won:page==='Proposals'?rows.filter(r=>r.owner&&stage(r)!=='Lost'):rows;
    if(gdpr&&gdpr.value!=='All statuses')result=result.filter(r=>(r.gdpr||'Unknown')===gdpr.value);
    if(channel&&channel.value!=='All sources')result=result.filter(r=>(channel.value==='Web lead')===/^(web lead|website)$/i.test(r.source||''));
    result=result.filter(r=>(!filter||filter==='All'||(filter==='Open'?open(r):filter==='Overdue'?late(r):stage(r)===filter))&&[ref(r),r.title,r.venue,r.client,r.phone,r.email,r.date,r.rep,r.source,r.interest].join(' ').toLowerCase().includes(q.toLowerCase()));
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
     for(let n=1;n<=new Date(year,m+1,0).getDate();n++){const day=add(grid,'div',n),key=new Date(Date.UTC(year,m,n)).toISOString().slice(0,10);for(const r of result)if((page==='Follow-ups'?due(r):r.date)?.startsWith(key))salesDate(button(day,r.client,()=>details(r)),r,stage,due)}
    }else{
     const table=add(out,'table'),head=add(add(table,'thead'),'tr'),body=add(table,'tbody');
     for(const k of ['Ref','Client / enquiry','Event date','Venue','PAX','Sales','Stage',page==='Lost & cancelled'?'Reason':'Follow-up','Value'])add(head,'th',k);
     for(const r of result){
      const tr=add(body,'tr'),cell=add(tr,'td');
      if(assign&&open(r)&&r.stage!=='Signed'){const tick=add(cell,'input');tick.type='checkbox';tick.setAttribute('aria-label','Select '+r.client);tick.onchange=()=>{if(tick.checked)selected.add(r);else selected.delete(r);batch.textContent='Assign selected · '+selected.size}}
      button(cell,ref(r),()=>details(r),'plain');
      const name=add(tr,'td');button(name,r.client,()=>details(r),'plain');add(name,'small',[r.source,r.received&&date(r.received),r.interest,gdpr&&(r.gdpr||'Unknown')].filter(Boolean).join(' · '));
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

export async function webPanel({panel,api,admin,profile,go,page,startLead}){
 const bar=add(panel,'div','','shTop');
 const banner=add(bar,'strong','Website offline · internal preview only');
 const change=()=>panel.dataset.webDirty='yes';
 const reload=()=>{delete panel.dataset.webDirty;return go(page)};
 if(page==='Website integration'){
  const {config,rev,history,storageReady}=await api('webSettings');
  banner.textContent=config.active?'Website access active · verified '+new Date(config.verifiedAt).toLocaleString('en-GB'):config.saved?'Credentials saved · disconnected':'Website offline · no credentials saved';
  const box=add(panel,'div','','webPaper');
  add(box,'h3','Website credentials');
  const g=add(box,'div','','shFields');
  const url=field(g,'Website address',['https://ragasaan.com','https://www.ragasaan.com'],config.url),platform=field(g,'Platform',[['Unknown','Choose platform'],'WordPress',['Custom','Custom API'],['Other','Other · setup pending']],config.platform);
  url.setAttribute('aria-label','Website address');platform.setAttribute('aria-label','Platform');
  url.disabled=platform.disabled=!!config.saved;
  const login=field(g,'WordPress username'),password=field(g,'Application password','password'),token=field(g,'Website API token','password');
  login.autocomplete='off';login.spellcheck=false;
  for(const n of [password,token]){n.autocomplete='new-password';n.spellcheck=false;n.maxLength=2048}
  const help=add(box,'p'),status=add(box,'p');status.setAttribute('role','status');
  const actions=add(box,'div','','shTop');
  const save=async mode=>{
   const wp=platform.value==='WordPress',secret=wp?password:token;
   if(mode==='disconnect'&&!confirm('Remove saved credentials from Raga and disconnect? Revoke the credential on the website separately.'))return;
   if(mode==='settings'&&(login.value||secret.value))throw Error('Use Save credentials or Save & activate to store these details.');
   if(mode==='activate'&&!confirm('Verify access to '+url.value+' and activate this connection? Enquiry import and menu publishing will stay off.'))return;
   const input={mode,rev,url:url.value,platform:platform.value,prices:prices.checked};
   if(['save','activate','test'].includes(mode)){
    if(!secret.value&&!config.saved)throw Error('Enter the application password or API token first.');
    input.login=wp?login.value.trim():'';input.secret=secret.value
   }
   status.textContent=mode==='test'||mode==='activate'?'Checking website access…':'Saving…';
   const lock=[...box.querySelectorAll('button,input,select')].filter(n=>!n.disabled);
   for(const n of lock)n.disabled=true;
   try{
    const result=await api('webConfigure',input);
    if(!panel.isConnected)return;
    if(mode==='test'){status.textContent=result.verified?'Access verified. Nothing saved or activated.':'Access could not be verified.';return}
    login.value=password.value=token.value='';await reload()
   }catch(e){status.textContent=e.message}
   finally{for(const n of lock)n.disabled=false}
  };
  const offline=button(actions,'Save credentials',()=>save('save'));
  const test=button(actions,'Test connection',()=>save('test'));
  const activate=button(actions,'Save & activate',()=>save('activate'),'active');
  if(config.saved)button(actions,'Disconnect & remove credentials',()=>save('disconnect'));
  function display(){
   const wp=platform.value==='WordPress',custom=platform.value==='Custom';
   login.disabled=password.disabled=login.parentElement.hidden=password.parentElement.hidden=!wp;token.disabled=token.parentElement.hidden=!custom;
   for(const n of [offline,test,activate])n.disabled=!(wp||custom)||!storageReady;
   help.textContent=wp?'In WordPress, open Users → Profile → Application Passwords. Create one for Raga. Never enter your normal sign-in password.':custom?'Use a dedicated bearer token. Your developer must support GET /api/raga/connection and return JSON with authenticated set to true for valid access.':'Choose WordPress or Custom API to enter credentials. Ask your developer which platform the website uses.';
   if(!storageReady)help.textContent+=' Secure storage is unavailable on this deployment.';
   if(config.saved)help.textContent+=' Leave credential fields blank to reuse saved access. Disconnect first to change platform or address.'
  }
  platform.onchange=()=>{login.value=password.value=token.value='';display()};display();
  box.oninput=()=>{change();status.textContent=''};
  add(box,'small','Save credentials stores access offline. Test checks access only. Save & activate verifies access before enabling the connection.');
  add(box,'h3','Menu preview and website sync');
  const prices=field(box,'Show optional prices in preview','checkbox');prices.checked=config.prices;
  button(box,'Save settings',()=>save('settings'));
  button(box,'Preview package cards',()=>go('Package cards'));
  add(box,'p','Enquiry import, menu publishing and automatic sync are off. They require separate website setup.');
  add(box,'h3','Recent changes');
  if(!history.length)add(box,'p','No changes yet.');
  for(const h of history)add(box,'p',new Date(h.stamp).toLocaleString('en-GB')+' · '+h.editor+' · '+h.label);
  return
 }
 banner.textContent='Sales preview · website publishing off';
 const guide=add(panel,'div','','webPaper');
 add(guide,'h3','What are package cards?');
 add(guide,'p','Create reusable, branded previews of food and drinks packages for Sales. Choose an existing package or dishes, add a photo and description, then approve the card internally. Approved cards can start an enquiry.');
 add(guide,'p','Cards do not change the source package or publish to the website. Website credentials are managed separately under Administration → Website integration.');
 const state=await api('webCards');
 const filter=field(bar,'Show',['All','Food','Drinks']);
 if(admin){
  button(bar,'New food card',()=>edit({kind:'Food'}),'active');
  button(bar,'New drinks card',()=>edit({kind:'Drinks'}),'active');
 }
 const gallery=add(panel,'div','','webGallery');filter.onchange=draw;draw();
 function draw(){
  gallery.replaceChildren();
  for(const c of state.cards.filter(c=>filter.value==='All'||filter.value===c.kind)){
   const wrap=add(gallery,'div','','webWrap'),tools=add(wrap,'div','','shTop');
   add(tools,'b',c.stale?'Source changed · review needed':c.state+' · Offline');
   if(admin){
    button(tools,'Edit',()=>edit(c));
    button(tools,'Archive',async()=>{if(confirm('Archive this website card? The master package will remain available.')){await api('webArchive',{key:c.id,rev:c.rev});await reload()}})
   }
   if(c.stale)continue;
   const article=add(wrap,'article','','webPaper');
   add(article,'small','R A G A S A A N   /   '+c.kind.toUpperCase());
   add(article,'h3',c.name);
   if(c.photo){
    const img=add(article,'img');img.alt=c.name;
    fetch('/api/sales',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':profile().csrf},body:JSON.stringify({action:'media',media:c.photo})}).then(async r=>{
     if(!r.ok||!/^image\/(jpeg|png|webp)$/.test(r.headers.get('Content-Type')))throw Error();
     const bytes=new FileReader();bytes.onload=()=>img.src=bytes.result;bytes.readAsDataURL(await r.blob())
    }).catch(()=>img.replaceWith('Photo unavailable'))
   }
   add(article,'p',c.description);
   if(state.prices&&c.price!=null)add(article,'b','£'+(c.price/100).toFixed(2)+' per guest');
   if(c.minimum)add(article,'p','Minimum '+c.minimum+' guests');
   for(const s of c.sections){
    add(article,'h4',s.title+(s.limit?' · choose up to '+s.limit:''));
    for(const i of s.items)add(article,'p',i)
   }
   add(article,'small','Please discuss allergies and dietary requirements with our team before ordering.');
   if(c.state==='Approved')button(wrap,'Enquire now',()=>startLead(c),'active');
   button(wrap,'Print / Save PDF',()=>{
    const copy=article.cloneNode(true);copy.id='webPrint';document.body.append(copy);
    try{window.print()}finally{copy.remove()}
   })
  }
  if(!gallery.children.length)add(gallery,'p','No cards in this view. Create a food or drinks card to begin.')
 }
 async function edit(c){
  const [cat,init]=await Promise.all([api('catalogue'),api('list')]);
  if(!panel.isConnected)return;
  bar.hidden=gallery.hidden=true;
  const box=add(panel,'div','','webPaper'),g=add(box,'div','','shFields');
  const food=c.kind==='Food',sources=food?cat.bundles:cat.packages;
  const source=field(g,food?'Food package':'Drink package',[[ '',food?'Build from dishes':'Choose package'],...sources.map(s=>[s.id,s.name])],c.source);
  source.setAttribute('aria-label',food?'Food package':'Drink package');
  const name=field(g,'Card title','text',c.name),description=field(g,'Description','area',c.description);
  const photo=field(g,'Gallery photo',[['','No photo'],...init.gallery.filter(i=>i.kind==='image'&&!i.archived).map(i=>[i.id,i.description])],c.photo);
  const minimum=field(g,'Minimum guests','number',String(c.minimum||0)),order=field(g,'Display order','number',String(c.order||0)),price=field(g,'Optional £ per guest','number',c.price==null?'':(c.price/100).toFixed(2));
  price.step='0.01';box.oninput=change;
  let items=[...c.food||[]],paint=()=>{};
  if(food){
   const find=field(g,'Search dishes','search'),pick=field(g,'Dish',[]),course=field(g,'Course','text','Starter'),out=add(box,'div');
   find.oninput=()=>{pick.replaceChildren();for(const d of cat.dishes.filter(d=>d.name.toLowerCase().includes(find.value.toLowerCase())).slice(0,120))pick.add(new Option(d.name,d.id))};find.oninput();
   paint=()=>{out.replaceChildren();for(const item of items)button(out,item.course+' · '+(cat.dishes.find(d=>String(d.id)===item.id)?.name||'Unavailable')+' ×',()=>{items=items.filter(i=>i!==item);change();paint()})};
   button(g,'Add dish',()=>{if(!pick.value||!course.value.trim()||items.some(i=>i.id===pick.value))throw Error('Choose a course and a new dish');items.push({id:pick.value,course:course.value.trim()});change();paint()});paint()
  }
  source.onchange=()=>{
   const s=sources.find(s=>s.id===source.value);
   if(!s)return;
   if(!name.value)name.value=s.name;
   if(food){items=(s.menu?.food||[]).map(i=>({id:String(i.id),course:i.course}));paint()}
   else if(s.minGuests)minimum.value=s.minGuests
  };
  add(box,'p','Approval makes this card available to Sales only. Saving a draft removes it from Sales choices.');
  for(const status of ['Draft','Approved'])button(box,status==='Draft'?'Save draft':'Approve internally',async()=>{
   if(!price.checkValidity())throw Error('Use a price with up to two decimal places.');
   await api('webSave',{key:c.id,rev:c.rev||0,kind:c.kind,source:source.value,name:name.value,description:description.value,minimum:+minimum.value,order:+order.value,price:price.value===''?null:Math.round(+price.value*100),photo:photo.value,food:items,state:status});
   await reload()
  },status==='Approved'?'active':'');
  button(box,'Cancel',()=>go(page))
 }
}


async function policyPanel({panel,api,go}){
 const {version,policies,sections}=await api('policySettings');
 if(!panel.isConnected)return;
 const rows=structuredClone(policies),list=add(panel,'div');
 add(panel,'p','Manage client-facing policy text and choose where it appears. Existing saved or signed proposals retain their terms.');
 add(panel,'p','The supplied cancellation bands leave exactly 240 days unspecified. Review that boundary before using the policy for a cancellation.');
 const actions=add(panel,'div','','shTop');
 const mark=()=>{panel.dataset.webDirty='yes'};
 function draw(){
  list.replaceChildren();
  for(const row of rows){
   const card=add(list,'section','','webPaper'),g=add(card,'div','','shFields');
   add(card,'small',row.module+' → '+row.section);
   const title=field(g,'Policy name','text',row.title);title.oninput=()=>{row.title=title.value;mark()};
   const builtin=['proposal-contract','proposal-cancellation','proposal-payment','beer-keg-terms'].includes(row.id);
   const dest=field(g,'Module / section',sections.map(([m,s])=>[m+'|'+s,m+' → '+s]),row.module+'|'+row.section);
   dest.disabled=builtin;dest.onchange=()=>{[row.module,row.section]=dest.value.split('|');mark()};
   const text=field(card,'Policy text','area',row.text);text.maxLength=row.id==='proposal-contract'?18000:row.id==='proposal-payment'?5000:12000;text.oninput=()=>{row.text=text.value;mark()};
   const enabled=field(card,'Enabled','checkbox');enabled.checked=row.enabled;
   enabled.disabled=['proposal-contract','proposal-payment'].includes(row.id);
   enabled.onchange=()=>{row.enabled=enabled.checked;mark()};
   if(!builtin)button(card,'Remove policy',()=>{if(confirm('Remove this policy?')){rows.splice(rows.indexOf(row),1);mark();draw()}});
  }
 }
 button(actions,'Add policy',()=>{
  const [module,section]=sections[0];
  rows.push({id:crypto.randomUUID(),module,section,title:'New policy',text:'',enabled:true});mark();draw()
 });
 const status=add(panel,'p');status.setAttribute('role','status');
 button(actions,'Save policies',async()=>{
  try{await api('savePolicies',{version,policies:rows});delete panel.dataset.webDirty;await go('Policy settings')}
  catch(e){status.textContent=e.message;throw e}
 },'active');
 draw()
}
