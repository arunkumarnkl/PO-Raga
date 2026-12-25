export const splitStyle=`
body.splitProposal{height:100dvh;display:grid;grid-template-columns:minmax(0,3fr) minmax(0,7fr);grid-template-rows:auto auto minmax(0,1fr);overflow:hidden}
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
@media(max-width:1000px){
 body.splitProposal{grid-template-columns:minmax(0,1fr)}
 .liveSwitch{display:flex;gap:4px}.liveSwitch button{padding:6px;margin:0;font-size:13px;min-height:34px}
 .livePane{grid-area:3/1;border:none}
 .splitProposal:not(.showLive) .livePane,.showLive>main{display:none}
 .splitProposal>header{flex-wrap:wrap;font-size:12px;padding:5px}.splitProposal>header strong{font-size:18px}
 .liveTop{padding:6px;font-size:14px}.liveTop label{margin:0}
}
@media print{body.splitProposal{display:block;height:auto;overflow:visible}.livePane,.liveSwitch{display:none}}
`;
export const splitCode=String.raw`
let closeSplit=()=>{};
function splitEditor(snapshot){
 const body=document.body;body.classList.add('splitProposal');
 const switches=el(document.querySelector('body>header'),'div',null,'liveSwitch');
 const shortcuts=el(main,'div',null,'editJump');
 const jumpTo=field(shortcuts,'Go to',{},'index','select',[['','Select an input section']]);
 main.querySelector('.workspaceTabs').after(shortcuts);
 const groups=[...main.children].filter(x=>x.tagName==='SECTION'&&x.querySelector('h2'));
 groups.forEach((section,i)=>jumpTo.add(new Option(section.querySelector('h2').textContent,String(i))));
 jumpTo.onchange=()=>{if(jumpTo.value!=='')groups[Number(jumpTo.value)].scrollIntoView({block:'start'});jumpTo.value=''};
 const pane=el(body,'aside',null,'livePane'),top=el(pane,'div',null,'liveTop');
 el(top,'strong','Live client preview');
 const status=el(top,'small','Loading…');
 const view={part:'Overview'};
 const picker=field(top,'Show',view,'part','select',['Overview','Menu & drinks','Arrangements','Cost summary','Payments','Terms & signing']);
 const frame=el(pane,'iframe');frame.title='Live client preview';
 let timer,ready=false,last='',next='',cache=new Map();
 const mobile=matchMedia('(max-width:1000px)');
 function show(active){
  body.classList.toggle('showLive',active);left.className=active?'sub':'';right.className=active?'':'sub';
  left.setAttribute('aria-pressed',String(!active));right.setAttribute('aria-pressed',String(active));
  if(active)paint();
 }
 const left=btn(switches,'Edit',()=>show(false)),right=btn(switches,'Preview',()=>show(true),'sub');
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
  if(!ready||!frame.isConnected||mobile.matches&&!body.classList.contains('showLive'))return;
  try{
   const r=snapshot(),key=JSON.stringify(r.data);
   if(key!==last){
    const y=frame.contentWindow.scrollY;
    frame.contentWindow.showDraft(r,mediaRead,rev);
    last=key;
    if(next){picker.value=view.part=next;jump()}
    else frame.contentWindow.scrollTo(0,y);
   }
   next='';status.textContent='Draft · read only';
  }catch{status.textContent='Check the draft fields'}
 }
 function schedule(e){
  const title=e?.target?.closest('section')?.querySelector('h2')?.textContent||'';
  if(e?.type==='input'||e?.type==='change'){
   next=e.target.closest('[data-venue-plan]')?'Arrangements':title==='Food menu & drinks packages'?'Menu & drinks':/charges|Event package|Additional functions/.test(title)?'Cost summary':title==='Payment schedule'?'Payments':title==='Event details'?'Overview':'';
  }
  clearTimeout(timer);timer=setTimeout(paint,220)
 }
 frame.onload=()=>{ready=typeof frame.contentWindow.showDraft==='function';if(ready)paint();else status.textContent='Refresh to reload the preview'};
 frame.src='/api/sales?draftPreview';
 for(const type of ['input','change','click'])main.addEventListener(type,schedule);
 mobile.addEventListener('change',paint);
 closeSplit=()=>{
  clearTimeout(timer);mobile.removeEventListener('change',paint);cache.clear();
  for(const type of ['input','change','click'])main.removeEventListener(type,schedule);
  pane.remove();switches.remove();body.classList.remove('splitProposal','showLive');closeSplit=()=>{};
 };
}
`;
