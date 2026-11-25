/* Staff meal workspace. Optional kitchen records live with their meal in event
   snapshots, never in the master database or guest-menu rendering pipeline. */
(function(root){
 'use strict';
 const dietary=Object.freeze(['Vegetarian','Vegan','Jain','Kosher','Halal','Other']);
 const clean=(value,limit)=>typeof value==='string'?value.trim().slice(0,limit):'';
 function labels(values,allowed){
   if(!Array.isArray(values))return [];
   return allowed.filter(label=>values.includes(label));
 }
 function request(value){
   if(!value||typeof value!=='object')return null;
   const dish=clean(value.dish,180);
   if(!dish)return null;
   const types=labels(value.dietary,dietary);
   const canonical=values=>root.RagaAllergens.list(Array.isArray(values)?values.slice(0,40).filter(x=>typeof x==='string').map(x=>x.slice(0,90)):[]);
   const portions=Number(value.portions);
   return {dish,...(Number.isInteger(portions)&&portions>=1&&portions<=10000?{portions}:{}),
    ...(clean(value.instructions,280)?{instructions:clean(value.instructions,280)}:{}),reference:clean(value.reference,100),dietary:types,other:types.includes('Other')?clean(value.other,120):'',allergens:canonical(value.allergens),mayContain:canonical(value.mayContain)};
 }
 function meal(value){
   const specialRequests=Array.isArray(value?.specialRequests)?value.specialRequests.slice(0,60).map(request).filter(Boolean):[];
   const chefInstructions=clean(value?.chefInstructions,280);
   return {specialRequests,chefInstructions};
 }
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function requestContent(row){
   const types=row.dietary.map(label=>label==='Other'&&row.other?'Other: '+row.other:label);
   return '<strong>'+esc(row.dish)+'</strong>'+
    (row.portions?'<div>Portions: '+esc(row.portions)+'</div>':'')+
    (row.instructions?'<div>Kitchen instructions: '+esc(row.instructions)+'</div>':'')+
    (row.reference?'<div>'+esc(row.reference)+'</div>':'')+
    (types.length?'<div>Dietary request: '+esc(types.join(', '))+'</div>':'')+
    (row.allergens.length?'<div class="summary-item-allergens">Contains: '+esc(row.allergens.join(', '))+'</div>':'')+
    (row.mayContain.length?'<div class="summary-item-may">May contain: '+esc(row.mayContain.join(', '))+'</div>':'')+
    (!row.allergens.length&&!row.mayContain.length?'<div>Allergens not declared</div>':'');
 }
 function summary(value){
   const {specialRequests,chefInstructions}=meal(value);
   return (specialRequests.length?'<div class="raga-kitchen-summary"><h3>SPL Request Menu</h3>'+specialRequests.map(row=>'<div class="raga-kitchen-summary-row">'+requestContent(row)+'</div>').join('')+'</div>':'')+
      (chefInstructions?'<p class="raga-kitchen-chef"><strong>Chef cooking instructions</strong> · '+esc(chefInstructions)+'</p>':'');
 }
 function editor(session){
   const {specialRequests,chefInstructions}=meal(session);
   return '<section class="raga-kitchen-editor" aria-label="Meal special requests and Chef notes" data-kitchen-meal="'+esc(session.id)+'">'+
     '<div class="raga-kitchen-head"><div><h4>'+esc(session.name)+' requests</h4><p>'+(specialRequests.length?specialRequests.length+(specialRequests.length===1?' request':' requests'):'No requests for this meal. You can skip it.')+'</p></div><div class="raga-meal-actions">'+
     '<button type="button" class="raga-kitchen-primary" data-kitchen-action="add">+ Add request</button>'+
     (specialRequests.length?'<button type="button" data-kitchen-action="print">Print SPL Menu (A4)</button>':'')+'</div></div>'+
     (specialRequests.length?'<ul class="raga-kitchen-list">'+specialRequests.map((row,i)=>'<li><div>'+requestContent(row)+'</div><div class="raga-meal-actions"><button type="button" aria-label="Edit '+esc(row.dish)+'" data-kitchen-action="edit" data-kitchen-index="'+i+'">Edit</button><button type="button" aria-label="Remove '+esc(row.dish)+'" data-kitchen-action="remove" data-kitchen-index="'+i+'">Remove</button></div></li>').join('')+'</ul>':'')+
     '<label class="raga-kitchen-field">Chef cooking instructions <span class="raga-kitchen-muted">(optional · Allergen Summary only)</span><textarea data-kitchen-instructions rows="2" maxlength="280" placeholder="Add an instruction for this meal">'+esc(chefInstructions)+'</textarea></label></section>';
 }
 function paper(session,event){
   const {specialRequests}=meal(session);
   if(!specialRequests.length)return '';
   const details=[session.name,session.time,event.title,event.date,event.venue].filter(Boolean).map(esc).join(' · ');
   return '<article class="raga-kitchen-paper"><header><h1>SPL Request Menu</h1><p>'+details+'</p><p>Kitchen copy · Dietary requests are not certification claims.</p></header>'+
    specialRequests.map(row=>'<section>'+requestContent(row)+'</section>').join('')+'</article>';
 }
 function openMasterRequest(session,dish,labels){
   const selected=labels.filter(label=>dietary.includes(label));
   stashDraft();
   requestMealId=session.id;
   root.switchTab('requests');
   openEditor(session,-1,masterSeed(dish,selected));
   byId('raga-kitchen-form').elements.dish.focus();
 }
 let requestMealId='';
 const byId=id=>document.getElementById(id);
 function renderRequestPreview(session){
   byId('raga-request-current-meal').textContent=session.name;
   byId('raga-request-print-preview').innerHTML=summary(session)||'<p>No special request section prints for this meal.</p>';
 }
 function refreshRequests(){
   const total=byId('raga-request-total');
   if(!total)return;
   const count=eventSessions.reduce((n,s)=>n+meal(s).specialRequests.length,0);
   total.textContent=String(count);
   total.setAttribute('aria-label',count+(count===1?' special request':' special requests'));
   total.hidden=!count;
   if(!byId('tab-requests').classList.contains('hidden'))renderRequests();
 }
 function renderRequests(){
   const tabs=byId('raga-request-meals'), host=byId('raga-request-editor');
   if(!tabs||!host)return;
   const meals=orderedMealSessions();
   const selected=meals.find(s=>s.id===requestMealId)||selectedBuilderSession()||meals[0];
   if(!selected)return;
   requestMealId=selected.id;
   tabs.replaceChildren(...meals.map(s=>{
     const info=meal(s), count=info.specialRequests.length;
     const b=document.createElement('button');
     b.type='button';b.dataset.requestMeal=s.id;b.setAttribute('aria-pressed',String(s.id===selected.id));b.textContent=s.name;
     if(count||info.chefInstructions){
       const status=document.createElement('small');
       status.textContent=count?' · '+count:' · Chef note';
       b.append(status);
     }
     return b;
   }));
   host.innerHTML=editor(selected);
   if(editState?.sessionId!==selected.id){
     stashDraft();
     const draft=drafts.get(selected.id);
     openEditor(selected,draft?.index??-1,draft?.row??null,draft?.source??'master',draft?.query??'');
   }
   renderRequestPreview(selected);
 }
 function resetRequests(){
   requestMealId='';editState=null;drafts.clear();refreshRequests();
 }
 root.RagaMealWorkspace=Object.freeze({meal,request,summary,paper,openMasterRequest,renderRequests,refreshRequests,resetRequests});
 if(typeof document==='undefined')return;

 const paletteKey='raga_workspace_palette_v1';
 function setPalette(value){
   const selected=value==='signature-gold'?'signature-gold':'sage-linen';
   document.body.dataset.workspacePalette=selected;
   try{root.localStorage.setItem(paletteKey,selected);}catch(_){}
 }
 let editState=null, matchedMaster=[];
 const drafts=new Map();
 function reloadMeal(){
   root.ragaRenderMealCards?.();
   root.ragaRefreshBatchSelection?.();
   renderSummaryPaper();
 }
 function draftFromForm(form){
   const data=new FormData(form);
   return {dish:data.get('dish'),portions:data.get('portions'),instructions:data.get('instructions'),reference:data.get('reference'),
    dietary:data.getAll('dietary'),other:data.get('other'),allergens:data.getAll('allergens'),mayContain:data.getAll('mayContain')};
 }
 function stashDraft(){
   const form=byId('raga-kitchen-form');
   if(!editState||!form?.elements.dish)return;
   drafts.set(editState.sessionId,{...editState,row:draftFromForm(form),query:byId('raga-kitchen-search')?.value||''});
 }
 function masterSeed(dish,labels){
   const api=root.RagasaanDietary;
   const classification=api.normalize(dish.dietaryType);
   const chosen=labels??[api.labels[classification],...api.normalizeExtras(dish.dietaryExtras)];
   return request({dish:dish.name,dietary:chosen,other:dish.dietaryExtraDetail,allergens:dish.allergens,mayContain:dish.mayContain});
 }
 function setRequestSource(source){
   if(!editState)return;
   editState.source=source==='manual'?'manual':'master';
   byId('raga-kitchen-master').hidden=editState.source==='manual';
   for(const button of byId('raga-kitchen-form').querySelectorAll('[data-kitchen-source]'))button.setAttribute('aria-pressed',String(button.dataset.kitchenSource===editState.source));
   if(editState.source==='master')renderMasterMatches();
 }
 function renderMasterMatches(){
   const output=byId('raga-kitchen-results'), field=byId('raga-kitchen-search');
   if(!output||!field)return;
   const query=field.value.trim().toLocaleLowerCase();
   if(query.length<2){
     matchedMaster=[];output.textContent='Type at least 2 letters to search the Master Database.';return;
   }
   matchedMaster=(state.masterDB||[]).filter(d=>String(d.name||'').toLocaleLowerCase().includes(query)).slice(0,10);
   output.innerHTML=matchedMaster.map((d,i)=>'<div class="raga-kitchen-result"><div><strong>'+esc(d.name)+'</strong><small>'+esc([d.category,d.subcategory].filter(Boolean).join(' · '))+'</small></div><button class="raga-btn" type="button" data-kitchen-master-pick="'+i+'" aria-label="Use '+esc(d.name)+'">Use dish</button></div>').join('')||'No matching master dishes. Try another search or enter it manually.';
 }
 function updateAllergenCounts(){
   const form=byId('raga-kitchen-form');
   for(const [name,id] of [['allergens','raga-contains-count'],['mayContain','raga-may-count']]){
     const count=byId(id);if(count)count.textContent=form.querySelectorAll('input[name="'+name+'"]:checked').length+' selected';
   }
 }
 function openEditor(session,index=-1,seed=null,source='master',query=''){
   const form=byId('raga-kitchen-form'), saved=meal(session).specialRequests[index];
   const blank={dish:'',reference:'',dietary:[],other:'',allergens:[],mayContain:[]};
   const row=seed||saved||blank;
   editState={sessionId:session.id,index:saved?index:-1,source};
   const ticks=(kind,values,selected)=>values.map(x=>'<label><input type="checkbox" name="'+kind+'" value="'+esc(x)+'" '+(selected.includes(x)?'checked':'')+'> '+esc(x)+'</label>').join('');
   const known=root.RagaAllergens.names;
   form.innerHTML='<div class="raga-kitchen-head"><h2 id="raga-kitchen-form-title">'+(saved?'Edit':'Add')+' SPL request · '+esc(session.name)+'</h2></div>'+
    '<div class="raga-meal-actions" role="group" aria-label="Request dish source"><button type="button" data-kitchen-source="master" aria-pressed="false">From Master Database</button><button type="button" data-kitchen-source="manual" aria-pressed="false">Enter manually</button></div>'+
    '<div id="raga-kitchen-master"><label class="raga-kitchen-field">Search master dishes<input id="raga-kitchen-search" type="search" maxlength="120" value="'+esc(query)+'" placeholder="Search by dish name…" autocomplete="off"></label><div id="raga-kitchen-results" class="raga-kitchen-muted" aria-live="polite"></div></div>'+
    '<label class="raga-kitchen-field">Dish or meal description<input name="dish" maxlength="180" value="'+esc(row.dish)+'" required></label>'+
    '<div class="raga-kitchen-fields"><label class="raga-kitchen-field">Table / guest reference (optional)<input name="reference" maxlength="100" value="'+esc(row.reference)+'"></label>'+
    '<label class="raga-kitchen-field">Portions (optional)<input name="portions" type="number" min="1" max="10000" step="1" value="'+esc(row.portions||'')+'"></label></div>'+
    '<label class="raga-kitchen-field">Kitchen instructions (optional)<input name="instructions" maxlength="280" value="'+esc(row.instructions||'')+'"></label>'+
    '<fieldset><legend>Dietary requests (optional)</legend><div class="raga-kitchen-ticks">'+ticks('dietary',dietary,row.dietary)+'</div></fieldset>'+
    '<label id="raga-kitchen-other" class="raga-kitchen-field" '+(row.dietary.includes('Other')?'':'hidden')+'>Other dietary request<input name="other" maxlength="120" value="'+esc(row.other)+'"></label>'+
    '<div class="raga-kitchen-fields"><details><summary>Contains <span id="raga-contains-count"></span></summary><fieldset><legend class="sr-only">Contains</legend><div class="raga-kitchen-ticks">'+ticks('allergens',[...known,...row.allergens.filter(x=>!known.includes(x))],row.allergens)+'</div></fieldset></details>'+
    '<details><summary>May contain <span id="raga-may-count"></span></summary><fieldset><legend class="sr-only">May contain</legend><div class="raga-kitchen-ticks">'+ticks('mayContain',[...known,...row.mayContain.filter(x=>!known.includes(x))],row.mayContain)+'</div></fieldset></details></div>'+
    '<div class="raga-meal-actions"><button type="submit">'+(saved?'Save changes':'Save request')+'</button><button type="button" data-kitchen-clear>'+(saved?'Cancel edit':'Clear form')+'</button><small class="raga-kitchen-muted">Edits apply to this request only.</small></div><p id="raga-kitchen-form-status" class="raga-kitchen-muted" role="status"></p>';
   setRequestSource(source);
   updateAllergenCounts();
 }
 function printMeal(session){
   const host=document.getElementById('raga-kitchen-print');
   const html=paper(session,state.event);
   if(!host||!html)return;
   host.innerHTML=html;
   document.body.classList.add('raga-print-kitchen');
   try{root.print();}finally{document.body.classList.remove('raga-print-kitchen');}
 }
 document.addEventListener('DOMContentLoaded',()=>{
   let saved;
   try{saved=root.localStorage.getItem(paletteKey);}catch(_){}
   setPalette(saved);
   const palette=document.getElementById('raga-workspace-palette');
   if(palette){palette.value=document.body.dataset.workspacePalette;palette.addEventListener('change',()=>setPalette(palette.value));}
   document.getElementById('raga-kitchen-form')?.addEventListener('submit',event=>{
     event.preventDefault();
     const session=eventSessions.find(x=>x.id===editState?.sessionId);if(!session)return;
     const row=request(draftFromForm(event.currentTarget));
     if(!row){alert('Enter a dish or meal description.');return;}
     const requests=meal(session).specialRequests;
     if(editState.index<0&&requests.length>=60){byId('raga-kitchen-form-status').textContent='This meal already has 60 requests. Edit or remove an existing request before adding another.';return;}
     if(editState.index<0)requests.push(row);else requests[editState.index]=row;
     session.specialRequests=requests;
     drafts.delete(session.id);
     openEditor(session);
     reloadMeal();
     byId('raga-kitchen-form-status').textContent='Request saved for '+session.name+'.';
   });
 });
 document.addEventListener('input',event=>{
   const field=event.target;
   if(field.id==='raga-kitchen-search'){renderMasterMatches();return;}
   if(!field.matches('[data-kitchen-instructions]'))return;
   const session=eventSessions.find(s=>s.id===field.closest('[data-kitchen-meal]')?.dataset.kitchenMeal);
   if(!session)return;
   session.chefInstructions=clean(field.value,280);
   renderRequestPreview(session);
   renderSummaryPaper();
   root.ragaRefreshBatchSelection?.();
   const tab=[...byId('raga-request-meals').children].find(b=>b.dataset.requestMeal===session.id);
   if(tab&&!meal(session).specialRequests.length){
      const note=tab.querySelector('small');
      if(session.chefInstructions&&!note){const status=document.createElement('small');status.textContent=' · Chef note';tab.append(status);}
      else if(!session.chefInstructions)note?.remove();
   }
   root.RagaWorkspaceMode?.mealChanged(ragaWorkspaceMeals());
 });
 document.addEventListener('change',event=>{
   const el=event.target;
   if(el.matches('#raga-kitchen-form input[name="dietary"][value="Other"]')){
     byId('raga-kitchen-other').hidden=!el.checked;
   }
   if(el.matches('#raga-kitchen-form input[name="allergens"],#raga-kitchen-form input[name="mayContain"]'))updateAllergenCounts();
 });
 document.addEventListener('click',event=>{
   const mealTab=event.target.closest('button[data-request-meal]');
   if(mealTab){
     requestMealId=mealTab.dataset.requestMeal;
     renderRequests();
     [...byId('raga-request-meals').children].find(b=>b.dataset.requestMeal===requestMealId)?.focus();
     return;
   }
   const form=byId('raga-kitchen-form');
   const sourceButton=event.target.closest('[data-kitchen-source]');
   if(sourceButton){setRequestSource(sourceButton.dataset.kitchenSource);(editState.source==='master'?byId('raga-kitchen-search'):form.elements.dish).focus();return;}
   const clearButton=event.target.closest('[data-kitchen-clear]');
   const choice=event.target.closest('[data-kitchen-master-pick]');
   if(clearButton||choice){
     const session=eventSessions.find(s=>s.id===editState?.sessionId);if(!session)return;
     if(clearButton){drafts.delete(session.id);openEditor(session);return;}
     const seed=masterSeed(matchedMaster[Number(choice.dataset.kitchenMasterPick)]||{});
     if(!seed)return;
     const {reference,portions,instructions}=draftFromForm(form);
     openEditor(session,editState.index,{...seed,reference,portions,instructions},'master',byId('raga-kitchen-search').value);
     byId('raga-kitchen-form-status').textContent='Master dish copied. Review the dietary and allergen details for this request.';
     form.elements.dish.focus();
     return;
   }
   const button=event.target.closest('button[data-kitchen-action]');
   if(!button)return;
   const session=eventSessions.find(x=>x.id===button.closest('[data-kitchen-meal]')?.dataset.kitchenMeal);if(!session)return;
   const type=button.dataset.kitchenAction,index=Number(button.dataset.kitchenIndex);
   if(type==='add'||type==='edit'){
     openEditor(session,index);
     (type==='add'?byId('raga-kitchen-search'):form.elements.dish).focus();
   }
   if(type==='print')printMeal(session);
   if(type==='remove'&&confirm('Remove this request from '+session.name+'?')){
     session.specialRequests=meal(session).specialRequests.filter((_,i)=>i!==index);
     if(editState?.sessionId===session.id){
       if(editState.index===index)openEditor(session);
       else if(editState.index>index)editState.index--;
     }
     reloadMeal();
   }
 });
 root.addEventListener('afterprint',()=>document.body.classList.remove('raga-print-kitchen'));
})(typeof window==='undefined'?globalThis:window);
