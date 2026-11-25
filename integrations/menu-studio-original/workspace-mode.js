/* Staff navigation only. All three modes reuse the existing editor and event snapshot. */
(() => {
  'use strict';
  const names={current:'Current workspace',wizard:'Step-by-step wizard',board:'Meal Board'};
  const steps=[
    ['details','Event details'],['builder','Meals & dishes'],['requests','Special Requests (optional)'],['design','Styling & Graphics'],
    ['summary','Review summary'],['export','Print & export']
  ];
  const $=id=>document.getElementById(id);
  const query=s=>document.querySelector(s);
  const make=(tag,content,cls)=>{
    const n=document.createElement(tag);
    if(content!==undefined)n.textContent=content;
    if(cls)n.className=cls;
    return n;
  };
  let mode='current',step=0,filter='all',tab='details',staff=false,approved='',skipped='';
  let requestedStep=null,replaying=false;
  const effective=()=>staff?mode:'current';
  const fieldNames={title:'Event title',date:'Event date',venue:'Venue'};
  const fieldIds={title:'cfg-couple',date:'cfg-date',venue:'cfg-venue'};
  const placeholders={title:'Charlotte & Alexander',date:'2027-09-18',venue:'The Grand Orangery, Cotswolds'};
  function fields(){return Object.fromEntries(Object.entries(fieldIds).map(([k,id])=>[k,$(id)?.value.trim()||'']));}
  function detailKey(meals,values){return JSON.stringify([values,meals.filter(m=>m.inUse).map(m=>[m.id,m.time,m.service])]);}
  function rows(){return typeof ragaWorkspaceMeals==='function'?ragaWorkspaceMeals():[];}
  function issues(meals=rows()){
    const values=fields(), key=detailKey(meals,values);
    const list=[];
    for(const k of Object.keys(fieldIds)){
      if(!values[k])list.push([fieldNames[k]+' is missing.',fieldIds[k]]);
      else if(values[k]===placeholders[k]&&approved!==key)list.push([fieldNames[k]+' still has the sample value.',fieldIds[k]]);
    }
    for(const m of meals){
      if(!m.inUse)continue;
      if(!m.time)list.push([m.name+' needs a meal time.','meal-time',m.id]);
      if(!m.service)list.push([m.name+' needs a serving style.','meal-service',m.id]);
    }
    if(!list.length&&key!==approved)list.push(['Event details and meal settings have not been confirmed.','rs-confirm-event-details']);
    return list;
  }
  function drawHeader(){
    const container=$('raga-workspace-wizard');if(!container)return;
    container.hidden=window.RagaBasicMode?.isBasic()||effective()!=='wizard'||!steps.some(([key])=>key===tab);
    for(const id of ['rs-confirm-event-details','rs-confirm-builder-details'])$(id).hidden=!staff;
    for(const b of container.querySelectorAll('[data-workspace-step]')){
      if(Number(b.dataset.workspaceStep)===step)b.setAttribute('aria-current','step');
      else b.removeAttribute('aria-current');
    }
    $('raga-wizard-back').disabled=step===0;
    $('raga-wizard-next').hidden=step===steps.length-1;
    $('raga-wizard-next').textContent=step<steps.length-1?'Next · '+steps[step+1][1]+' ›':'';
  }
  function mealIssue(m){return !m.time?'Missing time':!m.service?'Check serving style':'';}
  function drawBoard(meals=rows()){
    const root=$('raga-meal-board');if(!root)return;
    root.hidden=effective()!=='board';
    if(root.hidden)return;
    const warningCount=meals.filter(m=>mealIssue(m)).length;
    $('raga-meal-board-empty').hidden=filter!=='attention'||warningCount>0;
    const list=$('raga-meal-board-list');
    $('raga-meal-board-attention').textContent='Needs attention · '+warningCount;
    for(const b of root.querySelectorAll('[data-board-filter]'))b.setAttribute('aria-pressed',String(b.dataset.boardFilter===filter));
    list.replaceChildren(...meals.filter(m=>filter==='all'||mealIssue(m)).map(m=>{
      const issue=mealIssue(m),b=make('button',undefined,'raga-board-card');
      b.type='button';b.dataset.boardMeal=m.id;b.setAttribute('aria-pressed',String(m.active));
      b.setAttribute('aria-controls','raga-meal-cards');
      const top=make('span',undefined,'raga-board-title');
      top.append(make('strong',m.name),make('span',m.time||'Time not set'));
      b.append(top,make('span',(m.style||'Serving style not set')+' · '+m.count+(m.count===1?' dish':' dishes')),
        make('span',issue?'! '+issue:'✓ Details set',issue?'raga-board-note needs':'raga-board-note'));
      return b;
    }));
  }
  function goTo(n){
    if(!Number.isInteger(n)||!steps[n])return;
    requestedStep=n;
    try{window.switchTab(steps[n][0]);}finally{requestedStep=null;}
  }
  function syncConfirmation(){
    approved=detailKey(rows(),fields());
    skipped='';
    const pending=issues();
    updateConfirmationLabel();
    if(pending.length){
      if(!ask(pending,null))window.alert(pending.map(([s])=>s).join('\n'));
    }
  }
  function ask(pending,proceed){
    const dialog=$('raga-workspace-review');
    if(!dialog||typeof dialog.showModal!=='function')return false;
    $('raga-workspace-issues').replaceChildren(...pending.map(([s])=>make('li',s)));
    $('raga-workspace-continue').hidden=!proceed;
    const review=$('raga-workspace-review-fields');
    review.onclick=()=>{
      dialog.close();
      const [,field,meal]=pending[0];
      replaying=true;
      try{
        if(effective()==='wizard')goTo(meal?1:0);
        else window.switchTab(meal?'builder':'details');
      }finally{replaying=false;}
      if(meal){filter='all';selectBuilderSession(meal);query('[data-raga-action="'+field+'"]')?.focus();}
      else $(field)?.focus();
    };
    $('raga-workspace-continue').onclick=()=>{skipped=JSON.stringify([detailKey(rows(),fields()),pending]);dialog.close();proceed?.();};
    if(!dialog.open)dialog.showModal();
    return true;
  }
  function install(){
    const original=window.switchTab;
    window.switchTab=function(name){
      const next=requestedStep??steps.findIndex(([key])=>key===name);
      const proceed=()=>{
        const result=original.apply(this,arguments);
        if($('tab-'+name)&&!$('tab-'+name).classList.contains('hidden')){
          tab=name;
          if(next>=0)step=next;
          drawHeader();
        }
        return result;
      };
      const leaving=(tab==='details'&&name!=='details')||(['builder','requests'].includes(tab)&&!['builder','requests','details'].includes(name));
      if(staff&&leaving&&!replaying){
        const pending=issues();
        if(pending.length&&skipped!==JSON.stringify([detailKey(rows(),fields()),pending])&&ask(pending,proceed))return;
      }
      return proceed();
    };
    for(const b of $('raga-workspace-wizard').querySelectorAll('[data-workspace-step]'))
      b.addEventListener('click',()=>goTo(Number(b.dataset.workspaceStep)));
    $('raga-wizard-back').addEventListener('click',()=>goTo(step-1));
    $('raga-wizard-next').addEventListener('click',()=>goTo(step+1));
    for(const id of ['rs-confirm-event-details','rs-confirm-builder-details'])$(id).addEventListener('click',syncConfirmation);
    $('raga-meal-board').addEventListener('click',ev=>{
      const b=ev.target.closest('button');
      if(!b)return;
      if(b.hasAttribute('data-board-filter')){
        filter=b.dataset.boardFilter;
        const meals=rows(),next=meals.find(mealIssue);
        if(filter==='attention'&&next&&!meals.some(m=>m.active&&mealIssue(m)))selectBuilderSession(next.id);
        else drawBoard(meals);
      }
      if(b.hasAttribute('data-board-meal')){
        const id=b.dataset.boardMeal;
        selectBuilderSession(id);
        [...$('raga-meal-board-list').children].find(el=>el.dataset.boardMeal===id)?.focus();
      }
    });
    for(const id of [...Object.values(fieldIds),'builder-venue-select']){
      for(const evt of ['input','change'])$(id)?.addEventListener(evt,updateConfirmationLabel);
    }
    drawHeader();drawBoard();updateConfirmationLabel();
  }
  function updateConfirmationLabel(){
    const label=issues().length?'✓ Confirm details':'✓ Details confirmed';
    for(const id of ['rs-confirm-event-details','rs-confirm-builder-details'])$(id).textContent=label;
  }
  window.RagaWorkspaceMode={
    names,
    apply(value,authorised){
      const next=Object.hasOwn(names,value)?value:'current';
      const changed=next!==mode||Boolean(authorised)!==staff;
      mode=next;staff=Boolean(authorised);if(!changed)return;
      document.body.dataset.staffWorkspace=effective();
      if(!staff){approved='';skipped='';}
      step=Math.max(0,steps.findIndex(([key])=>key===tab));
      filter='all';drawHeader();drawBoard();updateConfirmationLabel();
    },
    openFromModeSwitch(name){replaying=true;try{window.switchTab(name);}finally{replaying=false;drawHeader();}},
    eventChanged(){approved='';skipped='';filter='all';drawBoard();updateConfirmationLabel();},
    mealChanged(meals){drawBoard(meals);updateConfirmationLabel();}
  };
  document.addEventListener('DOMContentLoaded',install);
})();
