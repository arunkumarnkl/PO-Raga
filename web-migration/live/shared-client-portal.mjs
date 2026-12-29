export const portalTheme=`header.portal-header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:18px 0;border-bottom:1px solid #e7dece}header.portal-header strong{letter-spacing:.22em;font-family:Georgia,serif;color:#92733d;font-size:19px}.portal-hero{padding:clamp(18px,5vw,44px);text-align:center;background:#faf7f1;border:1px solid #e7dece;border-radius:10px;margin:16px 0}.portal-hero h1{overflow-wrap:anywhere}.portal-hero p{margin:6px 0}.portal-nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:8px;margin:16px 0}.portal-nav a{display:flex;align-items:center;min-height:48px;text-decoration:none;color:#72562e;background:#fff;border:1px solid #e7dece;border-radius:8px;padding:10px;font-weight:600}.portal-panel{padding:16px;border:1px solid #e7dece;border-radius:8px;margin:12px 0;min-width:0}.portal-panel h2{margin-top:0}.portal-table-wrap{overflow-x:auto;max-width:100%}.portal-table{border-collapse:collapse;width:100%;font-size:15px;min-width:340px}.portal-table th,.portal-table td{text-align:left;padding:8px;border-bottom:1px solid #e7dece}.portal-table th{background:#f4eddf;color:#222}.portal-menu-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:12px}.portal-menu-grid section{padding:12px;border:1px solid #e7dece;border-radius:8px}.mb{margin:24px 0;border:1px solid #d6bc83;border-radius:16px;overflow-wrap:anywhere;background:#fcf9f2;scroll-margin:12px}.mb-head{padding:24px;color:#fff8e8;border-radius:15px 15px 0 0;background:repeating-radial-gradient(circle at 100% 0,transparent 0 17px,#dfbc7022 18px 19px,transparent 20px 32px),#183f3a}.mb-head small{color:#f1d096;font-weight:bold}.mb-head h2{color:white;font:clamp(28px,4vw,42px) Georgia;margin:6px 0;border:0}.mb-head p{margin:0;max-width:65ch}.mb-controls,.mb-layout,.mb-grid{display:grid;gap:14px}.mb-controls{padding:16px;grid-template-columns:repeat(4,minmax(0,1fr))}.mb-controls label{margin:0;color:#63471f;font-weight:600}.mb-controls label:last-child{grid-column:1/-1}.mb-controls select,.mb-controls input[type=search]{display:block;width:100%;max-width:none;min-width:0;padding:10px;background:white;border:1px solid #c5ad80;border-radius:8px;font:inherit;color:#193d36;margin:5px 0 0}.mb-layout{padding:0 16px 18px;grid-template-columns:minmax(0,1fr) minmax(220px,26%);align-items:start}.mb-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr));margin-bottom:14px}.mb-card,.mb-aside{background:white;border:1px solid #dfd1b5;border-radius:12px;padding:16px}.mb-card{display:flex;flex-direction:column;gap:7px;border-top:3px solid #bb8b43}.mb-card h3,.mb-aside h3{margin:0;color:#183f3a;font-size:21px}.mb-card p{font-size:14px;margin:0}.mb-card small{color:#755023}.mb-card strong{color:#30634c;font-size:14px}.mb-card button,.mb-aside a,.portal-nav a[href="#menu-builder"]{margin-top:auto;background:#183f3a;color:white;border:0;border-radius:8px;padding:11px}.mb-aside a{display:block;text-decoration:none;margin:12px 0}.mb-aside summary{cursor:pointer;font-weight:bold}.mb-aside strong{display:block;margin-top:12px}.mb-aside>div>div{padding:9px 0;border-bottom:1px solid #e4dac4}.mb-aside button{margin-left:6px}.mb-aside details{margin-top:14px}.mb :focus-visible{outline:3px solid #aa7521;outline-offset:2px}@media(max-width:760px){.mb-controls{grid-template-columns:repeat(2,minmax(0,1fr))}.mb-layout{grid-template-columns:1fr}.mb-aside{grid-row:1}.mb-aside>div{max-height:165px;overflow:auto}.mb-head{padding:18px}}`;
export const menuCollection=String.raw` const box=add($('content'),'section','','mb');box.id='menu-builder';
 const nav=!model.proposal&&document.querySelector('.portal-nav');if(nav){const link=add(nav,'a','✦ Build your menu');link.href='#menu-builder';nav.prepend(link);}
 const hero=add(box,'div','','mb-head');add(hero,'small','R A G A S A A N   /   MENU COLLECTION');add(hero,'h2','Build your menu');
 add(hero,'p','Choose dishes from the shared catalogue. Your planner will review every request and confirm allergens and availability.');
 const controls=add(box,'div','','mb-controls');
 const field=(label,tag='select')=>{const l=add(controls,'label',label);return add(l,tag,'');};
 const option=(el,v,label)=>{add(el,'option',label).value=String(v);};
 const meal=field('01   Meal'),course=field('02   Course or station'),cuisine=field('03   Cuisine'),diet=field('Dietary preference'),search=field('Find a dish','input');
 search.type='search';search.placeholder='Search by name, cuisine or section';
 model.menu.forEach((m,i)=>option(meal,i,m.name));
 option(cuisine,'','All cuisines');for(const v of new Set(model.catalogue.map(d=>d.cuisine).filter(Boolean)))option(cuisine,v,v);
 for(const [v,label] of [['','All dishes'],['vegetarian','Vegetarian'],['vegan','Vegan']])option(diet,v,label);
 const layout=add(box,'div','','mb-layout'),list=add(layout,'div',''),aside=add(layout,'aside','', 'mb-aside');
 const button=(p,title,fn)=>{const b=add(p,'button',title);b.type='button';b.onclick=fn;return b;};
 const stars=new Set(model.favourites||[]),fav=model.proposal&&button(list,'♡ Favourites',()=>{fav.only=!fav.only;fav.textContent=fav.only?'Show all dishes':'♡ Favourites';reset()});
 const summary=add(list,'p','');summary.setAttribute('aria-live','polite');
 const grid=add(list,'div','','mb-grid'),more=button(list,'Show more dishes',()=>{limit+=12;draw();});
 const tally=add(aside,'h3','');tally.setAttribute('aria-live','polite');
 const queue=add(aside,'div',''),existing=add(aside,'details','');add(existing,'summary','Request removals');
 const review=add(aside,'a','Review & request changes →');review.href='#response';
 if(model.proposal){
  review.textContent='Review choices with Sales →';review.href='#proposal-request';
  existing.hidden=true;review.onclick=e=>{e.preventDefault();document.getElementById('proposal-request').scrollIntoView()};
 }
 add(aside,'small',model.proposal?'Use Send choices to Sales below. Confirm allergies with your planner.':'Use Request changes below to send your choices for review. A dash or blank declaration does not confirm allergy safety.');
 const byId=new Map(model.catalogue.map(d=>[d.id,d])),key=d=>d.recipeId||d.id;
 let limit=12;
 const count=()=>selectionAdd.length+selectionRemove.filter(x=>x.input.checked).length;
 model.menu.forEach((m,mi)=>{if(m.dishes.length)add(existing,'strong',m.name);m.dishes.forEach((d,di)=>{
  const l=add(existing,'label',''),input=add(l,'input','');input.type='checkbox';l.append(document.createTextNode(' '+d.name+' · '+d.course));
  input.checked=(model.clientDraft?.input?.selection?.remove||[]).some(x=>x.mealIndex===mi&&x.dishIndex===di);
  selectionRemove.push({mealIndex:mi,dishIndex:di,input});input.onchange=()=>{if(count()>40)input.checked=false;draw();};
 });});
 function draw(){
  const mi=Number(meal.value),m=model.menu[mi],q=search.value.trim().toLowerCase();
  const cap=m?.rules?.find(r=>r.course===course.value)?.limit;
  const used=selectionAdd.filter(x=>x.mealIndex===mi&&x.course===course.value).length;
  if(model.proposal)model.changed(selectionAdd,mi);
  const matches=model.catalogue.filter(d=>(!fav?.only||stars.has(d.id))&&(!cuisine.value||cuisine.value===d.cuisine)&&(!diet.value||(!d.pending&&diet.value===d.dietary))&&[d.name,d.category,d.subcategory,d.cuisine].join(' ').toLowerCase().includes(q));
  tally.textContent='Your requests · '+count()+' / 40';queue.replaceChildren();grid.replaceChildren();
  if(!count())add(queue,'p','Choose a course, then add a dish.');
  const entry=(title,undo)=>{const row=add(queue,'div','');add(row,'span',title);button(row,'Undo',()=>{undo();draw();});};
  selectionAdd.forEach((x,i)=>entry('+ '+byId.get(x.dishId).name+' · '+model.menu[x.mealIndex].name+' / '+x.course,()=>selectionAdd.splice(i,1)));
  for(const x of selectionRemove.filter(x=>x.input.checked)){const mealRow=model.menu[x.mealIndex];entry('− '+mealRow.dishes[x.dishIndex].name+' · '+mealRow.name,()=>{x.input.checked=false;});}
  summary.textContent=matches.length?Math.min(limit,matches.length)+' of '+matches.length+' dishes · '+(m?.name||'Choose a meal'):'No matching dishes. Try another search or filter.';
  if(cap)summary.textContent+=' · '+used+' of '+cap+' selected for '+course.value;
  more.hidden=matches.length<=limit;
  for(const d of matches.slice(0,limit)){
   const target=m?.rules||m?.dishes.length?course.value:d.category||'Menu';
   const card=add(grid,'article','','mb-card');
   add(card,'small',[d.cuisine,d.category,d.subcategory].filter(Boolean).join('  /  '));
   add(card,'h3',d.name);
   if(d.pending)add(card,'p','Recipe and allergen details require planner review.');
   else{
    add(card,'strong',({vegan:'Vegan',vegetarian:'Vegetarian'})[d.dietary]||'Dietary status unconfirmed');
    add(card,'p','Declared: '+declarations(d.declared));if(d.may?.length)add(card,'p','May contain: '+declarations(d.may));
   }
   if(model.proposal){
    const sync=model.taste(card,d,stars);
    button(card,stars.has(d.id)?'♥ Saved':'♡ Save',()=>{if(stars.has(d.id))stars.delete(d.id);else stars.add(d.id);sync();draw()})
   }
   const selected=selectionAdd.some(x=>x.mealIndex===mi&&x.course===target&&key(byId.get(x.dishId))===key(d));
   const current=m?.dishes.some(v=>v.course===target&&v.name.trim().toLowerCase()===d.name.trim().toLowerCase());
   const b=button(card,current?'On your menu':selected?'✓ Added':cap&&used>=cap?'Course full':count()>=40?'Limit reached':'+ Add to '+target,()=>{selectionAdd.push({mealIndex:mi,course:target,dishId:d.id,dishRevision:d.revision});draw();});
   b.disabled=!m||!target||current||selected||count()>=40||!!cap&&used>=cap;
  }
 }
 function reset(){limit=12;draw();}
 function chooseMeal(){course.replaceChildren();const current=model.menu[Number(meal.value)],dishes=current?.rules||current?.dishes||[];for(const v of new Set(dishes.map(d=>d.course)))option(course,v,v);if(!dishes.length)option(course,'','From dish category');reset();}
 meal.onchange=chooseMeal;course.onchange=cuisine.onchange=diet.onchange=reset;search.oninput=reset;chooseMeal();
`;

export const journeyStyle=portalTheme+`
body.clientJourney{background:white;color:#222}
.clientJourney>header{max-width:1030px;margin:auto;background:white;color:#72562e;padding-inline:15px}
.clientJourney h1,.clientJourney h2,.clientJourney h3{color:#72562e}
.clientJourney .journeyHome{margin:12px 0 18px;border:1px solid #d8c395;border-radius:15px;background:#faf8f0;overflow:hidden;text-align:left}
.clientJourney .journeyWelcome{background:linear-gradient(115deg,#103a33,#1e5346);color:white;padding:clamp(16px,3vw,26px);display:flex;flex-wrap:wrap;align-items:center;gap:12px}
.clientJourney .journeyWelcome>div{flex:1 1 210px;overflow-wrap:anywhere}
.clientJourney .journeyWelcome strong{display:block;font:normal clamp(21px,3vw,29px) Georgia;color:white;margin:4px 0}
.clientJourney .journeyWelcome small{color:#f6dfa9;letter-spacing:.09em;text-transform:uppercase}
.clientJourney .journeyWelcome button{background:#f6e5bf;color:#133b32;margin:0}
.clientJourney .journeyHome .portal-nav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));padding:12px;gap:8px;margin:0}
.clientJourney .journeyHome .portal-nav a{display:flex;flex-direction:column;align-items:start;text-align:left;justify-content:center;border-radius:10px;min-height:72px;font:600 15px system-ui;color:#103e35;background:#fff;gap:4px;margin:0;padding:12px}
.clientJourney .journeyHome .portal-nav a small{color:#79623b;font:400 12px system-ui}
.clientJourney .journeyHome .portal-nav a:is(:focus,:hover,[aria-current]){background:#f0e8d5;border-color:#a88441}
.clientJourney .journeyHome details{background:transparent;padding:0 16px 12px;margin:0;border:0}
.clientJourney .journeyHome details a{display:inline-block;padding:10px 10px 8px 0;color:#1b523e}
.clientJourney .journeyHome summary{font-size:14px}
.clientJourney .portalEntry{max-width:450px;margin:6vh auto;padding:clamp(18px,4vw,36px);background:#fffdf7;border:1px solid #d9c899;border-radius:16px}
.clientJourney .portalEntry input[inputmode=numeric]{font-size:24px;letter-spacing:.4em;width:100%;max-width:100%;text-align:center}
.clientJourney .journeyReturn{position:fixed;z-index:20;bottom:18px;right:12px;box-shadow:0 2px 14px #113a3022}
@media(max-width:660px){.clientJourney .journeyHome .portal-nav{grid-template-columns:repeat(2,minmax(0,1fr));padding:8px}.clientJourney .journeyHome .portal-nav a{padding:10px}}
.clientJourney .mb-head h2{color:white}
.clientJourney .portal-hero{padding:24px}
.portal-nav a:hover,.portal-nav a:focus{background:#faf7f1}
.portal-nav a[aria-current]{background:#17423c;color:white}
.portal-nav a{overflow-wrap:anywhere}
.journeyFrame{display:block;width:100%;height:80vh;border:0;background:white}
.journeyTab[hidden],.journeyFrame[hidden],[hidden]{display:none!important}
.journeyTabs{display:flex;gap:8px;flex-wrap:wrap}
.journeyTabs button[aria-pressed=true]{background:#17423c;color:white}
.eventJourney{scroll-margin-top:10px}
@media(max-width:600px){.portal-nav{grid-template-columns:repeat(2,minmax(0,1fr))}.clientJourney .mb-layout{padding:8px}.clientJourney .mb-controls{padding:8px}.clientJourney .mb{margin-inline:-10px}.clientJourney .mb-grid{grid-template-columns:1fr}}
`;
export const journeyCode=String.raw`
function proposalCollection(root,c,d,meals,request,filter){
 const $=()=>root,add=el,selectionAdd=[],selectionRemove=[];
 const declarations=a=>a?.length?a.join(', '):'⚠';
 for(const v of request.food)if(meals.includes(v.session)&&c.dishes.some(x=>x.id===v.id&&x.revision===v.revision))selectionAdd.push({mealIndex:meals.indexOf(v.session),course:v.course,dishId:v.id});
 const model={proposal:true,taste:(card,dish,stars)=>tastingPanel(card,dish,request,stars),favourites:request.ratings.filter(x=>x.favourite).map(x=>x.id),catalogue:c.dishes,menu:meals.map(name=>({name,dishes:[],rules:d.menu?.plans?.find(p=>p.session===name)?.courses||['Starter','Main Course','Dessert','Canapés','Live Station','Other'].map(course=>({course}))})),
 changed(rows,index){
  filter.session=meals[index];
  request.food=rows.map(row=>{
   const dish=c.dishes.find(x=>x.id===row.dishId);
   return {session:meals[row.mealIndex],course:row.course,id:dish.id,revision:dish.revision,recipeRevision:dish.recipeRevision}
  });
 }};
 `+menuCollection+String.raw`
}
function eventJourney(hero,r,d,preview){
 const nav=el(main,'nav',null,'portal-nav screen');
 nav.setAttribute('aria-label','Your event journey');
 let sub;const slots=el(main,'div',null,'screen');
 function link(title,node,open){
  if(!node)return;
  if(!node.id)node.id='journey-'+sub.children.length;
  const a=el(sub,'a',title);a.href='#'+node.id;
  a.onclick=e=>{
   e.preventDefault();nav.querySelectorAll('a').forEach(x=>x.removeAttribute('aria-current'));
   a.setAttribute('aria-current','location');open?.();
   if(node.tagName==='DETAILS')node.open=true;
   node.scrollIntoView({block:'start'});
  };
 }
 const functions=d.functions?.length?[{name:d.firstFunction,date:d.date},...d.functions]:[{name:d.title,date:d.date}];
 const frames=new Map();
 function planning(){
  const block=panel(slots,'Event planning','eventJourney');
  if(!r.linkedPortal||preview||r.account&&(r.account.status!=='Open'||r.account.cancelled)){
   p(block,preview?'Your client will see the Event Sheet sections released for each confirmed function.':r.event?'Contact your planner for access to your Event Sheet.':'Your itinerary, menu review and seating will appear here once your booking is confirmed and your planner publishes the Event Sheet.');
   return block;
  }
  const request=document.getElementById('menu-choices');
  if(request?.openMeal)for(const plan of d.menu?.plans||[]){
   if(plan.itemsLater||!d.menu.food.some(x=>x.session===plan.session)||d.menu.drinks.some(x=>x.session===plan.session&&!x.items.length))
    btn(block,'Choose items · '+plan.session,()=>request.openMeal(plan.session),'sub')
  }
  const tabs=el(block,'div',null,'journeyTabs'),stage=el(block,'div');
  const buttons=[];
  window.reviewEventSheet=(source,review)=>{
   const found=[...frames].find(([,frame])=>frame.isConnected&&frame.contentWindow===source);
   if(!found)throw Error('Event unavailable');
   return api('eventReview',{index:found[0],review})
  };
  function select(i){
   for(const [index,frame] of frames)frame.hidden=index!==i;
   buttons.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));
   if(frames.has(i))return;
   const f=el(stage,'iframe',null,'journeyFrame');
   f.title='Event Sheet · '+functions[i].name;f.referrerPolicy='no-referrer';
   frames.set(i,f);f.src='/proposal?eventSheet';
  }
  functions.forEach((f,i)=>{
   const label=f.name+' · '+date(f.date);
   if(r.released?.includes(i))buttons.push(btn(tabs,label,()=>select(i),'sub'));
   else{const wait=el(tabs,'small',label+' · Awaiting planner release');buttons.push(wait)}
  });
  if(r.released?.length)select(r.released[0]);
  else p(block,'Your planner will release the Event Sheet here. Reopen this invitation to see updates.');
  return block;
 }
 queueMicrotask(()=>{
  if(!nav.isConnected)return;
  const section=planning();section.hidden=true;
  const titles=Array.from(main.querySelectorAll('section,details'));
  const byName=name=>titles.find(n=>n.firstElementChild?.textContent===name);
  const sign=byName('Sign this proposal'),payment=byName('Payment schedule'),choices=document.getElementById('menu-choices');
  const released=r.released?.length&&r.linkedPortal&&!preview&&(!r.account||r.account.status==='Open'&&!r.account.cancelled);
  const home=el(main,'div',null,'journeyHome screen');
  hero.before(home);
  const welcome=el(home,'div',null,'journeyWelcome'),heading=el(welcome,'div');
  el(heading,'small',d.signature?r.event?'Booking confirmed':'Proposal signed':'Your proposal');
  el(heading,'strong',d.title);el(heading,'span',[date(d.date),d.venue].filter(Boolean).join(' · '));
  home.append(nav);
  function tile(label,state,fn){
   const a=el(nav,'a',label);a.href='#';a.setAttribute('aria-label',label);
   el(a,'small',state);
   a.onclick=async e=>{
    e.preventDefault();nav.querySelectorAll('a').forEach(n=>n.removeAttribute('aria-current'));a.setAttribute('aria-current','location');
    try{await fn()}catch(err){alertUser(err)}
   };return a
  }
  function jump(n){if(!n)return;if(n.tagName==='DETAILS')n.open=true;n.scrollIntoView({block:'start'})}
  function sheet(part){
   section.hidden=false;jump(section);
   const frame=[...frames.values()].find(f=>!f.hidden);
   if(!frame||!part)return;
   const target=frame.contentDocument?.getElementById('portal-'+part);
   if(target)target.scrollIntoView({block:'start'});
   else if(frame.contentDocument?.querySelector('#portal-details'))notice.textContent='This section has not been released for this function.'
  }
  async function menu(part){
   if(released)return sheet(part);
   if(choices?.openPart)return choices.openPart(part);
   jump(document.getElementById('agreed-menu')||choices||hero)
  }
  const agreement=tile('Proposal',d.signature?'Signed · view terms':'Review & sign',()=>jump(hero));
  const plan=tile('Event Sheet',released?'View released details':r.event?'Awaiting release':'After confirmation',()=>sheet());
  tile('Food menu',released?'Event selections':'Explore dishes',()=>menu('food'));
  tile('Drink packages',released?'Event selections':'Browse packages',()=>menu('drinks'));
  tile('Food tasting',preview?'Booking preview':'Book or review',()=>preview?jump(document.getElementById('event-agenda')||hero):openTasting(input=>api('tasting',{input})));
  tile('Finance',payment?'Payments & invoices':'View charges',()=>jump(payment||main.querySelector('.chargeSummary')||hero));
  const next=btn(welcome,sign?'Review proposal':released?'Review Event Sheet':'View booking',()=>{(released?plan:agreement).click()});
  const more=el(home,'details'),summary=el(more,'summary','Timeline, documents & more');
  sub=el(more,'div');
  const back=btn(main,'↑ My event',()=>jump(home),'screen sub journeyReturn');
  const observer=new IntersectionObserver(([e])=>{back.hidden=e.isIntersecting});
  observer.observe(home);home.release=()=>observer.disconnect();
  link('Timeline',document.getElementById('event-agenda'));
  link('Event details',byName('Booking schedule')||byName('Your event')||hero);

  link('Menu & drinks',document.getElementById('agreed-menu')||document.getElementById('menu-choices'));
  link('Staff & arrangements',byName('Staff & venue arrangements'));
  link('Confirm guests',byName('Guest numbers'));
  link(d.signature?'Signed agreement':'Terms & signing',byName('Terms & cancellation'));
  link('View costs',main.querySelector('.chargeSummary'));
  link('Payments & extras',byName('Payment schedule'));
  link('My documents',byName('Final documents')||byName('Documents'));
  if(preview)link('Plan my event',section,()=>{section.hidden=false});
  if(released)section.hidden=false;
  if(sign)link('Sign proposal',sign);
  const change=document.getElementById('menu-choices');if(change&&document.getElementById('agreed-menu'))link('Request changes',change);
 });
}
`;
