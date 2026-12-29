import {mealRows,estimate} from './sales-updates.mjs';
export const experienceStyle=`
main{--accent:#114843;--gold:#ae8748}
main[data-palette=Champagne],.atelier[data-palette=Champagne]{--accent:#77522b}
main[data-palette=Ink],.atelier[data-palette=Ink]{--accent:#24344a}
.atelier,.journeySteps{display:grid;gap:12px;padding:20px;border:1px solid #d8c29a;border-radius:14px;background:#fffdf6}
.atelier strong,.journeySteps strong{color:var(--accent);font:600 1.35rem Georgia,serif}
.journeySteps{grid-template-columns:repeat(auto-fit,minmax(min(165px,100%),1fr));margin:18px 0}
.journeySteps div{border-top:2px solid var(--gold);padding:10px 2px}
.journeySteps span{display:block;font-size:.85rem}
.clientJourney main .portal-hero,.atelier .miniCover{background:linear-gradient(128deg,var(--accent),#102e31);color:#fffdfa;padding:clamp(15px,4vw,44px);border-radius:18px;overflow:hidden}
.clientJourney main .portal-hero :is(h1,h2,h3,small),.atelier .miniCover strong{color:inherit}
.clientJourney main .portal-hero h1{font:normal clamp(2.1rem,5vw,4.1rem)/1.06 Georgia,serif;letter-spacing:-.035em}
.monogram{display:grid;place-items:center;width:62px;height:62px;color:#f6da9e;border:1px solid currentColor;border-radius:50%;font:italic 24px Georgia,serif;margin-bottom:18px}
@media screen{
body.clientJourney{background:#faf8f2;color:#203831}
.clientJourney main section:not(.portal-hero){border-radius:16px;box-shadow:0 5px 24px #14342608}
.clientJourney main h2{font-family:Georgia,serif;color:var(--accent)}
.clientJourney main button:not(.sub){background:var(--accent);color:white}
.clientJourney .portal-nav a{border-radius:24px}
.clientJourney main .mb-head h2{color:#fff}
.clientJourney main .portal-hero :is(article,section){color:#263b35;background:#fff}
.clientJourney main .portal-hero :is(article,section) :is(h2,h3,small){color:#23504b}
}
@page{size:A4;margin:14mm 14mm 18mm;@bottom-right{content:"RAGASAAN    /    " counter(page) "   ·   " counter(pages);font:8pt sans-serif;color:#77522b}}
@media print{
body:not(.document) main[data-draft=true]:before{content:"DRAFT";position:fixed;inset:40% auto auto 20%;transform:rotate(-30deg);font:80pt Georgia;color:#906c371a}
body.clientJourney main .portal-hero{background:white;color:#173d3a;border:1pt solid #bca06b;padding:6mm}
body main[data-photos=false] .proposalPhotos,body main[data-photos=false] .cover,.monogram,.journeySteps{display:none!important}
body main,body.document dialog,body main section,body main .reference-menu-column{height:auto!important;max-height:none!important;overflow:visible!important;break-inside:auto!important;box-shadow:none!important;overflow-wrap:anywhere}
body main :is(h1,h2,h3,h4,h5),dialog :is(h1,h2,h3){break-after:avoid}
body :is(.line,.reference-menu-dish,.costTotal,.costRow){break-inside:avoid}
body main .proposalMeals,body.document dialog .proposalMeals{display:block}
body.document dialog{position:static!important;width:100%!important;padding:0!important}
}
`;
export const experienceCode=mealRows.toString()+';'+estimate.toString()+';'+String.raw`
const layoutDefault=()=>({palette:'Teal',heading:'Your celebration, thoughtfully planned',inclusions:'',printPhotos:true,cover:'Cover photo',order:['Gallery','Schedule','Menu','Services']});
function templateDesigner(c){
 const box=fold(main,'Proposal template designer'),v=c.layout??=layoutDefault(),g=grid(box);
 field(g,'Colour palette',v,'palette','select',['Teal','Champagne','Ink']);
 field(g,'Preferred hero photograph',v,'cover','select',['Cover photo','Venue']);
 field(box,'Opening line',v,'heading').maxLength=120;
 field(box,'Standard inclusions',v,'inclusions','area').maxLength=1600;
 field(box,'Include photography in print',v,'printPhotos','checkbox');
 const preview=el(box,'div',null,'atelier');
 function paint(){
  preview.replaceChildren();preview.dataset.palette=v.palette;
  const h=el(preview,'div',null,'miniCover');el(h,'small','R A G A S A A N');el(h,'h2',v.heading);p(h,v.cover+' · '+(v.printPhotos?'Print & online':'Online'));
  p(preview,v.inclusions);
  v.order.forEach((name,i)=>{
   const row=el(preview,'div',null,'line');el(row,'strong','0'+(i+1)+'   '+name);
   const actions=el(row,'div');
   for(const n of [-1,1])if(v.order[i+n])btn(actions,n<0?'Move up':'Move down',()=>{v.order.splice(i,1);v.order.splice(i+n,0,name);paint()},'sub')
  })
 }
 box.addEventListener('input',paint);paint();
 p(box,'Use the company profile for your introduction and Gallery for event photographs. Terms, prices and signature always remain available.');
}
function experience(d,r,hero,sections,controls){
 const v=d.layout||design.layout||layoutDefault();
 main.dataset.palette=v.palette;main.dataset.photos=v.printPhotos;main.dataset.draft=['Draft','Unsaved draft','Enquiry'].includes(r.stage);
 const initials=(d.client||'R').split(/\s+/).filter(x=>/\p{L}/u.test(x)).slice(0,2).map(x=>x[0]).join('').toUpperCase();
 const crest=el(hero,'div',initials,'monogram');hero.querySelector('h1').before(crest);
 if(v.heading)hero.querySelector('h1').before(el(hero,'p',v.heading));
 if(v.inclusions)p(hero,v.inclusions);
 const mark=el(main,'div');sections.Schedule[0].before(mark);
 for(const name of v.order)for(const node of sections[name])if(node)mark.before(node);
 mark.remove();
 const steps=el(main,'aside',null,'journeySteps screen');hero.after(steps);
 const tasks=[['Proposal',d.signature?'Signed':r.stage],['Menu',d.menu?.plans?.length?d.menu.plans.filter(x=>d.menu.food.some(i=>i.session===x.session)).length+' / '+d.menu.plans.length+' meals started':'Awaiting selection'],['Planning',r.event?'Confirmed':'Awaiting confirmation'],['Changes',(d.requests||[]).filter(x=>!x.reply||['offered','reviewed'].includes(x.quote?.status)).length+' pending']];
 for(const [name,state] of tasks){const block=el(steps,'div');el(block,'strong',name);el(block,'span',state)}
 btn(controls,'Compact quotation',()=>documentPage('Event quotation',a=>{
  companyCard(a,r.brand);p(a,'Event ref '+(r.bookingCode||id.slice(0,8).toUpperCase()));p(a,d.title+' · '+d.client+' · '+date(d.date)+' · R'+r.rev+' · '+r.stage);
  functionSummary(a,d,r.bookingCode);costSummary(a,d);
  for(const x of r.supplements)p(a,x.name+' · '+gbp(x.amount));
  el(a,'h2','Total incl. VAT · '+gbp(bookingTotal(d)+r.supplements.reduce((n,x)=>n+x.amount,0)));
  for(const x of d.schedule)p(a,x.name+' · '+date(x.due)+' · '+gbp(x.amount));p(a,d.payment)
 }),'sub');
}
function resourceLinks(root,r){
 if(!r?.event)return;
 const bar=fold(root,'Planning & print tools');
 function open(parent,label,workspace,event=''){
  const link=el(parent,'a',label);link.href='/?'+new URLSearchParams({workspace,planningEvent:event});link.target='_blank';link.rel='noopener';el(parent,'span','   ·   ');
 }
 if(r?.event)for(const [i,key] of (r.data.planningIds||[r.event]).entries()){
  const row=el(bar,'div');el(row,'h3',i?r.data.functions[i-1].name:r.data.firstFunction||r.data.title);
  for(const [k,t] of [['menu','Menu Builder'],['packages','Drink selection'],['print','Menu Studio']])open(row,t,k,key)
 }
}
function bundleEditor(box,d,c,filter,match){
 const root=fold(box,'Package library · create or apply'),values={price:0,items:true};
 root.open=true;
 const list=el(root,'div');
 field(root,'Include preselected dishes and drinks',values,'items','checkbox');
 if(meta.admin){field(root,'New package name',values,'name');
 field(root,'Package per guest £ incl. VAT',values,'price','money')}
 function extract(menu,from,to,items){
  return Object.fromEntries(['plans','food','drinks'].map(k=>[k,(menu[k]||[]).filter(v=>v.session===from&&(k==='plans'||items||k==='drinks')).map(v=>({...structuredClone(v),session:to,...(k==='drinks'&&!items?{items:[],groups:[]}:{} )}))]))
 }
 async function save(data){
  const result=await api('bundle',data);c.bundles=result.bundles;
  if(meta.studio){meta.studio.version=result.version;meta.studio.config.bundles=result.bundles}
  paint()
 }
 if(meta.admin)btn(root,'Save meal as draft package',()=>save({name:values.name,price:values.price,menu:extract(d.menu,filter.session,'Meal',values.items)}),'sub');
 function paint(){
  list.replaceChildren();
  if(!c.bundles?.length)p(list,'No packages saved yet. Build a meal using Food menu and Drinks.');
  for(const b of c.bundles||[]){
   const card=fold(list,b.name+' · '+gbp(b.price)+' per guest'+(b.published?'':' · Draft'));
   menuSummary(card,b);
   if(!b.published){if(meta.admin)btn(card,'Publish package',()=>save({publish:b.id}),'sub');continue}
   btn(card,'Apply to selected meal',()=>{
    if(!confirm('Replace menu and drinks for '+filter.session+'? Review package charges before continuing.'))return;
    const patch=extract(b.menu,'Meal',filter.session,values.items);
    patch.plans[0].packageName=b.name;
    if(!values.items)patch.plans[0].itemsLater=true;
    for(const k in patch)d.menu[k]=[...(d.menu[k]||[]).filter(v=>v.session!==filter.session),...patch[k]];
    match(b)
   })
  }
 }
 paint()
}
function setLater(menu,session,later){
 const plan=menu.plans?.find(p=>p.session===session);
 if(!plan)return;
 if(!later){delete plan.itemsLater;return}
 plan.itemsLater=true;
 menu.food=menu.food.filter(v=>v.session!==session);
 for(const drink of menu.drinks)if(drink.session===session){drink.groups=[];drink.items=[]}
}
function applyPackageChoices(d,v){
 for(const c of v.packageChoices||[]){
  if(c.plan){
   d.menu.plans=[...(d.menu.plans||[]).filter(x=>x.session!==c.session),structuredClone(c.plan)];
   d.menu.drinks=[...d.menu.drinks.filter(x=>x.session!==c.session),...structuredClone(c.drinks)];
  }
  setLater(d.menu,c.session,true);
 }
 for(const i of v.selections||[])if(!i.items||i.items.length)setLater(d.menu,i.session,false)
}
function useServices(d,services){
 for(const v of services||[]){
  d.menu.plans??=[];
  const prior=d.menu.plans.find(x=>x.session===v.session);
  const courses=structuredClone(menuConfig.defaults[v.style]||[{course:['Canapé','Live Station'].includes(v.style)?v.style:'Single Menu',style:v.style}]);
  for(const c of courses)c.limit=prior?.courses.find(x=>x.course===c.course)?.limit;
  d.menu.plans=d.menu.plans.filter(x=>x.session!==v.session).concat({...v,courses});
 }
}
function reviewUpdate(root,d,r,act){
 const box=fold(root,'Planner review · amend booking'),draft=structuredClone(d);
 draft.menu??={food:[],drinks:[],plans:[]};
 const rows=mealRows(d),offer={amount:0,due:d.date},g=grid(box);
 rows.forEach((v,i)=>{const n=field(g,v.name+' · guests',v,'pax','number');n.min=1;n.max=100000;if(d.guestCounts?.[i])n.value=v.pax=d.guestCounts[i].pax});
 const results=el(box,'div'),picker=el(box,'div'),summary=el(box,'strong');
 function refresh(){
  results.replaceChildren();menuSummary(results,draft);
  summary.textContent='Guest price difference at agreed rates · '+gbp(Math.max(0,estimate(d,rows)))+' · Check package and staff charges separately.';
 }
 box.classList.add('reviewAmend');
 function setup(){
  refresh();picker.replaceChildren();const editor=choices(picker,draft,draft.menu,true,refresh,null);
  box.buildMeal=(part,row)=>editor.open(row,part);box.focusRow=eventId=>{const i=d.planningIds?.indexOf(eventId);return i>0?draft.functions[i-1]:draft.sessions[0]}
 }
 for(const v of d.requests||[])if(v.ratings?.length){
  const feedback=fold(box,'Tasting · '+date(v.at));
  for(const item of v.ratings)p(feedback,(item.favourite?'♥ ':'')+item.name+' · '+(item.score?'★'.repeat(item.score):'Favourite'));
  p(feedback,'Only requested course selections are applied. Review the ratings before submitting any change.')
 }
 for(const v of d.requests||[])if(v.afterSignature&&(v.selections?.length||v.services?.length||v.packageChoices?.length))btn(box,'Apply selections · '+date(v.at),()=>{
  useServices(draft,v.services);applyPackageChoices(draft,v);
  for(const item of v.selections){
   const k=item.items?'drinks':'food',match=x=>item.session===x.session&&(item.items?item.type===x.type:item.course===x.course);
   draft.menu[k]=draft.menu[k].filter(x=>!match(x)).concat(v.selections.filter(x=>!!x.items===!!item.items&&match(x)));
  }setup()
 },'sub');
 const setups=[];
 for(const [index,line] of d.lines.entries()){
  const link=line.menuSetup;if(!link||link.confirmed)continue;
  const pending=panel(box,link.session+' · '+link.kind);
  const opt={index};setups.push(opt);
  const selected=field(pending,'Include in this amendment',opt,'include','checkbox');
  const fields=grid(pending);fields.hidden=true;
  selected.onchange=()=>{fields.hidden=!selected.checked};
  p(pending,'Review pricing below. Existing included charges must not be added twice.');
  if(link.kind==='Late Night Snack'){
   const guests=field(fields,'Late Night Snack guests',opt,'pax','number');guests.min=1;
   const service=field(fields,'Late Night Snack service',opt,'style','select',[['','Choose service']]);
   selected.addEventListener('change',async()=>{
    if(!selected.checked||service.options.length>1)return;
    try{const c=await api('catalogue');for(const v of c.services)service.add(new Option(v.label,v.id))}catch(e){alertUser(e)}
   });
  }
  const count=field(fields,'Maximum dishes per course',opt,'limit','number');count.min=1;count.max=100;
 }
 setup();g.oninput=refresh;
 field(box,'Scope, package changes and any add-ons',offer,'description','area');
 field(box,'Additional charge including VAT (£) · zero if included',offer,'amount','money');
 field(box,'Payment due',offer,'due','date');
 btn(box,'Submit for Director approval',()=>act('reviewChange',{...offer,rows,menu:draft.menu,setups:setups.filter(x=>x.include)}));
}
function resumeChoices(submit,request,d,counts,inputs,total){
 const key='choices:'+id+':'+rev,summary=el(submit,'p'),note=el(submit,'small');
 let saved;
 try{saved=JSON.parse(sessionStorage.getItem(key))}catch{}
 function price(){
  const extras=request.choices.reduce((n,i)=>n+d.lines[i].qty*d.lines[i].price,0);
  const labour=request.staff.map(v=>estimateStaff([d,...d.functions||[]][v.index],v.role,v.qty));
  const rows=mealRows(d);counts.forEach((v,i)=>rows[i].pax=v.pax);
  const change=Math.max(0,estimate(d,rows));
  summary.textContent='Estimated total · '+gbp(total+extras+change+labour.reduce((n,v)=>n+(v||0),0))+' incl. VAT. '+(labour.includes(null)?'Unpriced staff excluded. ':'')+'Menu and service changes require review. Lower attendance does not reduce your agreed price.';
 }
 function save(){
  if(!submit.isConnected)return;
  price();
  try{sessionStorage.setItem(key,JSON.stringify({food:request.food,drinks:request.drinks,ratings:request.ratings,counts}));note.textContent='Menu and attendance drafts saved in this tab · comments and add-ons excluded.'}catch{}
 }
 price();
 if(saved?.counts?.length===counts.length){
  const resume=btn(submit,'Resume menu and attendance draft',()=>{
   if(document.getElementById('menu-builder'))throw Error('Reload and resume before opening the menu.');
   for(const k of ['food','drinks','ratings'])request[k]=saved[k]||[];
   saved.counts.forEach((m,i)=>{const n=inputs[i].input;n.value=m.pax;n.dispatchEvent(new Event('input',{bubbles:true}))});
   resume.remove();save();
   const load=[...main.querySelectorAll('button')].find(b=>b.textContent==='Load available choices');
   if(load){load.closest('details').open=true;load.click()}
  },'sub');
  btn(submit,'Discard saved draft',n=>{sessionStorage.removeItem(key);resume.remove();n.remove();note.textContent='Saved draft discarded.'},'sub')
 }
 main.oninput=main.onchange=e=>{if(e.target.closest('#menu-choices,#proposal-request,.serviceCards,details,article'))queueMicrotask(save)};
 main.onclick=e=>{if(e.target.closest('#menu-choices button'))setTimeout(save,0)}
}
`;
