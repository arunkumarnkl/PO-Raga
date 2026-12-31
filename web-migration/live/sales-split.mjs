export const splitStyle=`
.ragaInside.savedLayout>header{padding:4px 9px!important;gap:6px!important;min-height:0!important;align-items:center;flex-wrap:wrap}
.ragaInside.savedLayout>header strong{font-size:19px!important;line-height:1.15}
.ragaInside.savedLayout>header :is(button,select){font-size:12px!important;min-height:26px!important;padding:3px 7px!important;margin:0!important;width:auto!important}
.ragaInside.savedLayout>header .sales-preview-toggle:last-child{margin-left:auto!important}

body.savedLayout .reviewRail{padding:8px!important;min-width:0}
body.savedLayout .reviewRail h1{font:600 19px/1.25 Georgia,serif!important;margin:0 0 5px!important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
body.savedLayout .reviewRail .sectionTitles{display:flex!important;flex-wrap:wrap;gap:3px!important;margin:0 0 4px;padding:0}
body.savedLayout .reviewRail :is(.sectionTitles,.workspaceTabs) button{width:auto!important;min-height:26px!important;font:600 12px/1.2 system-ui!important;padding:4px 7px!important;margin:0!important}
body.savedLayout .reviewActions{margin:3px 0;padding:3px 0;border-bottom:1px solid #c8b98d}
body.savedLayout .reviewActions summary{cursor:pointer;font:600 12px system-ui;color:#164638;padding:3px 0}
body.savedLayout .reviewActions .workspaceTabs{position:static!important;display:flex!important;flex-wrap:wrap;gap:3px!important;padding:3px 0!important;margin:0!important;width:auto!important}

.splitProposal main [data-proposal-hidden],.splitProposal main [hidden]{display:none!important}
.proposalSteps{position:sticky;top:-10px;z-index:3;background:#f5f2ea;color:#203b32;padding:7px 0}
.proposalModeBar,.proposalModes,.proposalStepFooter,.proposalMenuTools{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.proposalModeBar{justify-content:space-between}.proposalSteps .sectionTitles{grid-template-columns:repeat(2,minmax(0,1fr));margin-top:4px}
.proposalSteps .sectionTitles button.active,.proposalModes button[aria-pressed=true]{background:#064c40!important;color:#fff!important;border-color:#064c40!important}
.proposalSteps button,.proposalStepFooter button{min-height:32px;font-size:12px!important;padding:5px!important}
.proposalSteps.guided .sectionTitles{grid-template-columns:1fr}.proposalSteps.guided .sectionTitles button:not(.active){display:none}
.ragaInside.splitProposal .editJump{position:sticky}
@media(min-width:820px){body.ragaInside.splitProposal:not(.inputsOnly){grid-template-columns:minmax(0,var(--sales-pane-width,30%)) minmax(0,1fr)}}
.proposalStepInfo,.proposalStepFooter{color:#203b32;background:#fffcf4}.proposalSteps [hidden],.proposalStepFooter[hidden]{display:none!important}
@media(min-width:1100px){body.inputsOnly .proposalSteps .sectionTitles{grid-template-columns:repeat(5,minmax(0,1fr))}}

.ragaInside.savedLayout>header{display:flex!important;align-items:center;gap:6px;flex-wrap:wrap}
.sales-pane-resize{display:none}
.sales-grid-dialog input[type=range]{display:block;width:100%}
@media screen and (min-width:820px){
 .sales-pane-resize{position:fixed;left:calc(var(--sales-pane-width,30%) - 4px);top:15%;bottom:0;width:8px;z-index:5;cursor:col-resize;touch-action:none;display:block}
 .sales-pane-resize:hover,.sales-pane-resize:focus{background:#b9985180}
 body.inputsOnly .sales-pane-resize{display:none}
 body.savedLayout.inputsOnly>.reviewRail{grid-column:1/-1}
 body.savedLayout.inputsOnly>main{display:none}
}
@media screen and (max-width:819px){body.savedLayout.inputsOnly>main{display:none}}
@media print{.sales-pane-resize,.sales-grid-dialog{display:none!important}}

body.splitProposal.inputsOnly{grid-template-columns:minmax(0,1fr)!important}
body.splitProposal.inputsOnly>main{grid-column:1/-1!important}
body.splitProposal.inputsOnly .livePane,body.splitProposal.inputsOnly .liveSwitch{display:none!important}
.sales-preview-toggle{width:auto!important;white-space:nowrap;font:600 12px system-ui!important;padding:5px 9px!important;margin:0 0 0 auto!important;background:#fff4d7!important;color:#15433a!important;border:1px solid #b99d60!important;border-radius:6px}
@media print{.sales-preview-toggle{display:none!important}}

body.splitProposal{height:100dvh;display:grid;grid-template-columns:minmax(0,var(--sales-pane-width,30%)) minmax(0,1fr);grid-template-rows:auto auto minmax(0,1fr);overflow:hidden}
.splitProposal>header,.splitProposal>#notice{grid-column:1/-1;max-width:none;width:100%;padding:7px 16px}
.splitProposal>header{display:flex;align-items:center;gap:6px;font-size:14px}
.splitProposal>header strong{font-size:23px}
.splitProposal>#notice{grid-row:2}
.splitProposal>main{grid-row:3;margin:0;max-width:none;min-width:0;overflow:auto;padding:10px;scroll-padding:8px 0 136px;overscroll-behavior:contain}
.splitProposal main :is(section,details,article){padding:10px;margin:8px 0;min-width:0}
.splitProposal main .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr));gap:6px}
.splitProposal main h1{font-size:24px}.splitProposal main h2{font-size:19px}.splitProposal main h3{font-size:17px}
.splitProposal main :is(button,select,input,textarea){font-size:14px;padding:7px;min-width:0}
.splitProposal main button{margin:2px;max-width:100%}
.splitProposal main label,.splitProposal main small{font-size:13px;letter-spacing:0}
.splitProposal main .actions{position:sticky;bottom:-10px;margin:0 -10px;padding:8px;border-top:1px solid #ba954a;z-index:2}
.splitProposal main .actions strong{display:block;font-size:13px;margin-bottom:3px}
.splitProposal main .line{flex-wrap:wrap}
.splitProposal main .costRow{grid-template-columns:1fr auto;gap:3px}
.splitProposal main .costRow>:nth-child(2){grid-area:2/1/3/3;font-size:13px}
.splitProposal main .costHead{display:none}
.splitProposal main .courseRules label{grid-template-columns:auto 1fr 64px}
.splitProposal main .courseRules label select{grid-column:2}
.splitProposal main .courseRules label span{grid-column:2/4}
.splitProposal main .workspaceTabs{gap:3px}
.editJump{position:sticky;top:-10px;z-index:2;background:#f5f2ea;padding:4px 0;border-bottom:1px solid #deceaa}
.editJump label{display:flex;align-items:center;gap:6px;white-space:nowrap}
.splitProposal>main{scroll-padding-top:64px}
.livePane{grid-area:3/2;min-width:0;display:flex;flex-direction:column;background:white;border-left:1px solid #ba954a}
.livePane iframe{flex:1;width:100%;min-height:0;border:none}
.liveTop{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:8px 14px;border-bottom:1px solid #deceaa;background:#fffcf6;color:#153d43}
.liveTop label{margin:0 0 0 auto;display:flex;align-items:center;gap:6px}
.liveTop select{font-size:14px;padding:5px;width:auto}
.liveSwitch{display:none;margin-left:auto}
@media(max-width:819px){
 .desktopPreview{display:none!important}
 body.splitProposal{grid-template-columns:minmax(0,1fr)}
 .liveSwitch{display:flex;gap:4px}.liveSwitch button{padding:6px;margin:0;font-size:13px;min-height:34px}
 .livePane{grid-area:3/1;border:none}
 .splitProposal:not(.showLive) .livePane,.showLive>main{display:none}
 .splitProposal>header{flex-wrap:wrap;font-size:12px;padding:5px}.splitProposal>header strong{font-size:18px}
 .liveTop{padding:6px;font-size:14px}.liveTop label{margin:0}
}
 .mealActions,.sectionTitles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
.mealActions button,.sectionTitles button{font-size:13px;padding:7px 3px;line-height:1.25;margin:0;overflow-wrap:anywhere}
.sectionTitles button{border-color:#bfaa76;color:#154349;background:#fffcf5;font-weight:600}
.sectionTitles button:hover,.sectionTitles button:focus{background:#e8d6ad}
.editJump{display:grid;gap:4px}
.editJump label{margin:0;white-space:normal}
.editJump select{min-width:0;flex:1}
.splitProposal>main{scroll-padding-top:128px;grid-column:1}
.splitProposal .sessionBuilder,.reviewRail .sessionBuilder{border-top:2px solid #be9e5d;padding-top:8px}
.sessionBuilder [hidden]{display:none!important}
.sessionBuilder .scroll .line{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:5px}
.sessionBuilder .grid{grid-template-columns:minmax(0,1fr)}
.progressTasks{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:0 auto}
.progressTasks>div{flex:1 1 120px;max-width:210px;background:#fffdf8;color:#154349;border:1px solid #dfd3b8;border-radius:8px;padding:8px 4px;font-size:14px;text-align:center}
.hero :is(h1,h2,h3,small),.reviewRail h1{overflow-wrap:anywhere}
.hero progress{max-width:100%;margin:16px auto}
main nav.portal-nav a{justify-content:center;text-align:center}
@media screen and (min-width:820px){
 body:not(.clientJourney,.splitProposal,.savedLayout):has(main>.workspaceTabs):not(:has(.previewNote))>main{margin:0 0 0 214px;max-width:none;padding:24px}
 body:not(.clientJourney,.splitProposal,.savedLayout):not(:has(.previewNote)) main>.workspaceTabs{position:fixed;inset:0 auto 0 0;width:214px;z-index:4;background:#123e40;border-right:2px solid #c9a66b;padding:24px 14px;overflow:auto;display:flex;flex-direction:column;flex-wrap:nowrap;margin:0}
 body:not(.clientJourney,.splitProposal,.savedLayout):not(:has(.previewNote)) main>.workspaceTabs:before{content:'ragasaan';font:32px Georgia;color:#e9d7b4;margin-bottom:20px}
 body:not(.clientJourney,.splitProposal,.savedLayout):has(main>.workspaceTabs):not(:has(.previewNote))>header{margin-left:214px;padding-left:24px}
 body:not(.clientJourney,.splitProposal,.savedLayout):has(main>.workspaceTabs):not(:has(.previewNote))>header strong{display:none}
 .workspaceTabs button{text-align:left;overflow-wrap:anywhere}
 .splitProposal main>.workspaceTabs,.reviewRail .workspaceTabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
 .workspaceTabs button[aria-current]{background:#e9d7b4;color:#163c3c}
 .reviewRail .sectionTitles,.splitProposal .sectionTitles{grid-template-columns:repeat(2,minmax(0,1fr))}
 .splitProposal>main{scroll-padding-top:174px}
}
.reviewRail{min-width:0;padding:10px;overflow-wrap:anywhere}
.reviewRail .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,130px),1fr))}
.reviewRail :is(article,details,section){padding:10px}
.reviewRail :is(button,input,select,textarea){font-size:14px;padding:7px;min-width:0}
.reviewRail :is(h1,h2,h3){font:normal 22px Georgia,serif;color:#174e4c}
.reviewRail .toolbar{flex-wrap:wrap}
.reviewRail .salesPortal{background:#fffdf6;border:1px solid #cdb57d;border-top:3px solid #17605b;margin:10px 0}
.salesPortal p{margin:5px 0;font-size:13px}
.salesPortal h2{margin:0 0 6px}
.salesPortal input{width:100%}
.reviewRail .privateEstimate{font-size:14px}
@media screen and (min-width:820px){
 body.savedLayout{display:grid;grid-template-columns:minmax(0,var(--sales-pane-width,30%)) minmax(0,1fr);grid-template-rows:auto auto minmax(0,1fr);height:100dvh;overflow:hidden}
 .savedLayout>header,.savedLayout>#notice{grid-column:1/-1;width:100%;max-width:none;padding:8px 16px}
 .savedLayout>#notice{grid-row:2}
 .savedLayout>main{grid-area:3/2;min-width:0;width:100%;max-width:none;margin:0;overflow:auto;background:#fffcf7;scroll-padding:14px}
 .reviewRail{grid-area:3/1;overflow:auto;border-right:1px solid #b99e63;scroll-padding:10px}
 .reviewRail>.sectionTitles{position:sticky;top:-10px;z-index:2;background:#f5f2ea;padding:8px 0}
 .savedLayout main>.toolbar{background:white}
}
@media(max-height:620px){.editJump,.splitProposal main .actions{position:static}}
@media print{body.splitProposal{display:block;height:auto;overflow:visible}.livePane,.liveSwitch{display:none}}
`;
export const splitCode=String.raw`
function proposalGridControls(){
 const body=document.body,header=document.querySelector('body>header');
 const key='raga.sales.proposalPaneWidth';
 const clamp=n=>Math.max(22,Math.min(65,Number(n)||30));
 let width=30;try{width=clamp(localStorage.getItem(key))}catch{}
 const apply=n=>{width=clamp(n);body.style.setProperty('--sales-pane-width',width+'%')};
 const save=()=>{try{localStorage.setItem(key,String(width))}catch{}};
 apply(width);
 const button=btn(header,'Adjust grid',()=>dialog.showModal(),'sub');button.classList.add('sales-preview-toggle');
 const dialog=el(body,'dialog',null,'sales-grid-dialog');el(dialog,'h3','Proposal grid');
 const label=el(dialog,'label','Editor width '),value=el(label,'output',width+'%');
 const range=el(label,'input');range.type='range';range.min='22';range.max='65';range.value=String(width);
 range.oninput=()=>{apply(range.value);value.textContent=width+'%'};
 const sync=()=>{range.value=String(width);value.textContent=width+'%'};
 btn(dialog,'Reset',()=>{apply(30);sync()},'sub');
 btn(dialog,'Save layout',()=>{save();dialog.close()});
 btn(dialog,'Form layout',()=>{dialog.close();document.querySelector('.sales-grid-trigger')?.click()},'sub');
 btn(dialog,'Close',()=>{let n=30;try{n=clamp(localStorage.getItem(key))}catch{}apply(n);sync();dialog.close()},'sub');
 dialog.addEventListener('cancel',()=>{let n=30;try{n=clamp(localStorage.getItem(key))}catch{}apply(n);sync()});
 button.onclick=()=>{sync();dialog.showModal()};
 const handle=el(body,'div',null,'sales-pane-resize');handle.tabIndex=0;handle.setAttribute('role','separator');handle.setAttribute('aria-label','Resize proposal columns');handle.setAttribute('aria-orientation','vertical');
 const updateAria=()=>handle.setAttribute('aria-valuenow',String(width));updateAria();
 handle.onpointerdown=e=>{e.preventDefault();handle.setPointerCapture(e.pointerId)};
 handle.onpointermove=e=>{if(!handle.hasPointerCapture(e.pointerId))return;apply((e.clientX/body.clientWidth)*100);sync();updateAria()};
 handle.onpointerup=()=>{save()};handle.onpointercancel=()=>{save()};
 handle.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();apply(width+(e.key==='ArrowRight'?2:-2));sync();updateAria();save()};
 return ()=>{button.remove();dialog.remove();handle.remove();body.style.removeProperty('--sales-pane-width')};
}
let closeSplit=()=>{};
function reviewLayout(r){
 const body=document.body,rail=el(body,'aside',null,'screen reviewRail');
 body.classList.add('savedLayout');main.before(rail);
 const removeGrid=proposalGridControls();
 const toggle=btn(document.querySelector('body>header'),'Hide live proposal',()=>setReviewPreview(body.classList.contains('inputsOnly')),'sub');
 toggle.classList.add('sales-preview-toggle');
 function setReviewPreview(visible){
  body.classList.toggle('inputsOnly',!visible);
  toggle.textContent=visible?'Hide live proposal':'Show live proposal';toggle.setAttribute('aria-pressed',String(visible));
  try{sessionStorage.setItem('raga.sales.livePreview',visible?'show':'hide')}catch{}
 }
 let visible=true;try{visible=sessionStorage.getItem('raga.sales.livePreview')!=='hide'}catch{}setReviewPreview(visible);
 const controls=main.querySelector('.toolbar');
 const amend=main.querySelector('.reviewAmend');
 const d=r.data;
 const title=el(rail,'h1',d.title);title.title=d.title;
 const links=el(rail,'nav',null,'sectionTitles');links.setAttribute('aria-label','Proposal sections');
 const jump=(name,selector)=>btn(links,name,()=>{setReviewPreview(true);main.querySelector(selector)?.scrollIntoView({block:'start'})},'sub');
 jump('Overview','.hero');jump('Timeline','#event-agenda');jump('Charges','.chargeSummary');
 const go=async part=>{
  if(r.write&&!d.signature)return edit(structuredClone({...d,staffBudget:r.staffBudget}),false,{part});
  if(amend){amend.open=true;return amend.buildMeal(part)}
  const menu=main.querySelector('#agreed-menu');
  if(menu)menu.scrollIntoView({block:'start'});
  alertUser(d.signature?'Only the assigned planner or Operations can submit a change. Complete any pending amendment first.':'Open with an assigned Sales login to edit this meal.')
 };
 for(const [label,part] of [['Food menu','food'],['Drinks','drinks'],['Packages','library']])btn(links,label,()=>go(part),'sub reviewMenu');
 const actionsMenu=el(rail,'details',null,'reviewActions');
 el(actionsMenu,'summary','Proposal actions');
 const tabs=main.querySelector('.workspaceTabs');
 if(tabs)actionsMenu.append(tabs);
 rail.append(...[main.querySelector('#salesPortal'),controls].filter(Boolean));
 for(const node of main.querySelectorAll(':scope>details.screen'))rail.append(node);
 const actions=document.getElementById('staffActions');if(actions)rail.append(actions);
 closeSplit=()=>{rail.remove();toggle.remove();removeGrid();body.classList.remove('savedLayout','inputsOnly');closeSplit=()=>{}};
}
function splitEditor(snapshot,builder,options){
 const body=document.body;body.classList.add('splitProposal');
 const switches=el(document.querySelector('body>header'),'div',null,'liveSwitch');
 const groups=[...main.children],names=['Enquiry','Menu & packages','Pricing','Review','Booking'];
 const shortcuts=el(main,'div',null,'editJump proposalSteps');
 main.querySelector('.workspaceTabs')?.after(shortcuts);
 const modeBar=el(shortcuts,'div',null,'proposalModeBar');
 const modeLabel=el(modeBar,'small','Editor layout');
 const modes=el(modeBar,'div',null,'proposalModes');
 const nav=el(shortcuts,'nav',null,'sectionTitles');nav.setAttribute('aria-label','Proposal sections');
 const menuTools=el(shortcuts,'div',null,'proposalMenuTools');
 for(const [title,part] of [['Menu','food'],['Drinks','drinks'],['Packages','library']])btn(menuTools,title,()=>builder.open(null,part),'sub');
 const reviewCard=el(main,'section',null,'proposalStepInfo');
 el(reviewCard,'h2','Review proposal');
 el(reviewCard,'p','Check the client preview and required fields before sharing.');
 const reviewStatus=el(reviewCard,'small');
 btn(reviewCard,'Open client preview',()=>options.preview(),'sub');
 const bookingCard=el(main,'section',null,'proposalStepInfo');
 el(bookingCard,'h2','Booking & sharing');
 el(bookingCard,'p','Save and review the proposal to manage sharing, signing and booking confirmation.');
 btn(bookingCard,'Save & review',()=>options.review());
 const footer=el(main,'div',null,'proposalStepFooter');
 const back=btn(footer,'Back',()=>go(index-1,true),'sub'),nextButton=btn(footer,'Next',()=>go(index+1,true));
 const classify=node=>{
  const title=node.querySelector(':scope > h2,:scope > summary')?.textContent||'';
  if(/Food menu & drinks packages/.test(title))return 1;
  if(/Proposal charges|Event package & optional extras|Staff & venue arrangements|Payment schedule/.test(title))return 2;
  if(/Terms & conditions/.test(title))return 3;
  if(/Event details|Enquiry|Meal sessions|Multi-day booking|Additional functions|Timeline · tasting/.test(title))return 0;
  return null
 };
 let lastGroup=0;
 const sections=[];
 for(const node of groups){
  if(node.matches('h1,.workspaceTabs,.sales-field-guide-slot,.actions,datalist'))continue;
  const direct=node.dataset.proposalGroup!==undefined?Number(node.dataset.proposalGroup):classify(node);
  if(direct!==null)lastGroup=direct;
  else if(node.matches('section,details')){
   const title=node.querySelector(':scope > h2,:scope > summary')?.textContent||'';
   if(/estimate|reminder/i.test(title))lastGroup=3;
   else if(title)lastGroup=0;
  }
  sections.push([node,lastGroup]);
 }
 let index=0,guided=false;
 try{guided=sessionStorage.getItem('raga.sales.editorMode')==='guided'}catch{}
 const buttons=names.map((name,i)=>btn(nav,(i+1)+' · '+name,()=>go(i,true),'sub'));
 const workspaceMode=btn(modes,'Workspace',()=>setMode(false),'sub');
 const guidedMode=btn(modes,'Guided steps',()=>setMode(true),'sub');
 function go(i,scroll=false){
  index=Math.max(0,Math.min(names.length-1,i));
  for(const [node,group] of sections)node.toggleAttribute('data-proposal-hidden',group!==index);
  reviewCard.hidden=index!==3;bookingCard.hidden=index!==4;menuTools.hidden=index!==1;
  buttons.forEach((n,j)=>{n.classList.toggle('active',j===index);if(j===index)n.setAttribute('aria-current','step');else n.removeAttribute('aria-current')});
  back.hidden=!guided||index===0;nextButton.hidden=!guided||index===names.length-1;footer.hidden=!guided;
  if(index===3)reviewStatus.textContent=options.issues()+' required fields to check';
  if(scroll)main.scrollTo({top:0,behavior:'smooth'});
 }
 function setMode(value){
  guided=value;shortcuts.classList.toggle('guided',guided);
  workspaceMode.setAttribute('aria-pressed',String(!guided));guidedMode.setAttribute('aria-pressed',String(guided));
  try{sessionStorage.setItem('raga.sales.editorMode',guided?'guided':'workspace')}catch{}
  go(index)
 }
 const reveal=e=>{let n=e.target;while(n&&n.parentElement!==main)n=n.parentElement;const found=sections.find(([node])=>node===n);if(found)go(found[1])};
 main.addEventListener('raga-proposal-reveal',reveal);
 setMode(guided);
 const removeGrid=proposalGridControls();
 const toggle=btn(document.querySelector('body>header'),'Hide live proposal',()=>setPreview(body.classList.contains('inputsOnly'),true),'sub');
 toggle.classList.add('sales-preview-toggle');
 const pane=el(body,'aside',null,'livePane'),top=el(pane,'div',null,'liveTop');
 el(top,'strong','Live client preview');
 const status=el(top,'small','Loading…');
 const view={part:'Overview'};
 const picker=field(top,'Show',view,'part','select',['Overview','Menu & drinks','Arrangements','Cost summary','Payments','Terms & signing']);
 const frame=el(pane,'iframe');frame.title='Live client preview';
 let timer,ready=false,last='',next='',cache=new Map();
 const mobile=matchMedia('(max-width:819px)');
 function show(active){
  body.classList.toggle('showLive',active);left.className=active?'sub':'';right.className=active?'':'sub';
  left.setAttribute('aria-pressed',String(!active));right.setAttribute('aria-pressed',String(active));
  if(active)paint();
 }
 const left=btn(switches,'Edit',()=>show(false)),right=btn(switches,'Preview',()=>{setPreview(true,false);show(true)},'sub');
 function setPreview(visible,focus){
  body.classList.toggle('inputsOnly',!visible);
  toggle.textContent=visible?'Hide live proposal':'Show live proposal';
  toggle.setAttribute('aria-pressed',String(visible));
  if(!visible)show(false);
  else if(focus&&mobile.matches)show(true);
  try{sessionStorage.setItem('raga.sales.livePreview',visible?'show':'hide')}catch{}
  if(visible)paint();
 }
 const jump=()=>{
  if(!ready)return;
  const doc=frame.contentDocument,sections=[...doc.querySelectorAll('main>section')];
  const name={'Arrangements':'Staff & venue arrangements','Payments':'Payment schedule','Terms & signing':'Terms & cancellation'}[view.part];
  const target=view.part==='Cost summary'?doc.querySelector('.chargeSummary'):view.part==='Menu & drinks'?doc.getElementById('agreed-menu')||doc.getElementById('menu-choices'):name?sections.find(x=>x.firstElementChild?.textContent===name):doc.body;
  if(target)frame.contentWindow.scrollTo(0,target.getBoundingClientRect().top+frame.contentWindow.scrollY-10);
 };
 picker.onchange=jump;
 async function mediaRead(action,data){
  if(action==='catalogue')return api(action);
  if(action!=='media')throw Error('Read-only preview');
  if(!cache.has(data.media))cache.set(data.media,api(action,{media:data.media}).catch(e=>{cache.delete(data.media);throw e}));
  return cache.get(data.media)
 }
 function paint(){
  if(!ready||!frame.isConnected||body.classList.contains('inputsOnly')||mobile.matches&&!body.classList.contains('showLive'))return;
  try{
   const r=snapshot(),key=JSON.stringify(r.data);
   if(key!==last){
    const y=frame.contentWindow.scrollY;
    frame.contentWindow.showDraft(r,mediaRead,rev);
    last=key;
    if(!next)frame.contentWindow.scrollTo(0,y);
   }
   if(next){picker.value=view.part=next;jump()}
   next='';status.textContent='Draft · read only';
  }catch{status.textContent='Check the draft fields'}
 }
 function schedule(e){
  const title=e?.target?.closest('section')?.querySelector('h2')?.textContent||'';
  if(e?.type==='previewMeal'||e?.target?.closest('.sessionBuilder'))next='Menu & drinks';
  else if(e?.type==='input'||e?.type==='change'){
   next=e.target.closest('[data-venue-plan]')?'Arrangements':title==='Food menu & drinks packages'?'Menu & drinks':/charges|Event package|Additional functions/.test(title)?'Cost summary':title==='Payment schedule'?'Payments':title==='Event details'?'Overview':'';
  }
  clearTimeout(timer);timer=setTimeout(paint,220)
 }
 frame.onload=()=>{ready=typeof frame.contentWindow.showDraft==='function';if(ready)paint();else status.textContent='Refresh to reload the preview'};
 frame.src='/api/sales?draftPreview';
 for(const type of ['input','change','click','previewMeal'])main.addEventListener(type,schedule);
 mobile.addEventListener('change',paint);
 let showPreview=true;try{showPreview=sessionStorage.getItem('raga.sales.livePreview')!=='hide'}catch{}
 setPreview(showPreview,false);
 closeSplit=()=>{
  clearTimeout(timer);mobile.removeEventListener('change',paint);cache.clear();
  for(const type of ['input','change','click','previewMeal'])main.removeEventListener(type,schedule);
  main.removeEventListener('raga-proposal-reveal',reveal);for(const [node] of sections)node.removeAttribute('data-proposal-hidden');shortcuts.remove();reviewCard.remove();bookingCard.remove();footer.remove();
  pane.remove();switches.remove();toggle.remove();removeGrid();body.classList.remove('splitProposal','showLive','inputsOnly');closeSplit=()=>{};
 };
}
`;
