/* Basic is a staff view, not a role. It shares Pro's event model and print renderer. */
(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const key='raga-staff-workspace-view';
 const ids={shared:'raga-basic-shared',table:'raga-basic-table'};
 const menuFormats={
   shared:[['a4','A4 Menu'],['a4-live','Live Station A4'],['foldtags-grid','Fold Tags'],['canape-grid','Canapé Labels']],
   table:[['half-a4','Table Menu Card']]
 };
 const courses={
   shared:[['Main Course','Buffet'],['Live Station','Live Station'],['Canapé','Canapé']],
   table:[['Starter','Starter'],['Main Course','Main Course'],['Dessert','Dessert']]
 };
 let eligible=false,mode='pro',entry='shared',selected={shared:'a4',table:'half-a4'};
 function readMode(){try{return localStorage.getItem(key)==='basic'?'basic':'pro';}catch(_){return 'pro';}}
 function remember(value){try{localStorage.setItem(key,value);}catch(_){}}
 function isBasic(){return eligible&&mode==='basic';}
 function isOpen(){return isBasic()&&!!$('tab-basic')&&!$('tab-basic').classList.contains('hidden');}
 function el(tag,text,cls){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;}
 function button(label,value,attr,pressed){
   const btn=el('button',label,'raga-btn');btn.type='button';btn.dataset[attr]=value;
   if(pressed!==undefined)btn.setAttribute('aria-pressed',String(pressed));
   return btn;
 }
 function formatsFor(session,course,service){
   if(service!=='Plated Service')return null;
   if(session.id===ids.table)return courses.table.some(([id])=>id===course)?['half-a4']:null;
   if(session.id!==ids.shared)return null;
   return ['a4','foldtags-grid',...(course==='Live Station'?['a4-live']:course==='Canapé'?['canape-grid']:[])];
 }
 function basicSession(type){
   let session=eventSessions.find(s=>s.id===ids[type]);
   if(!session){
     session={id:ids[type],name:type==='shared'?'Shared Menu':'Table Menu Card',time:'',serviceMode:'Plated Service',courseServices:type==='shared'?{'Main Course':'Buffet'}:{},categoryFormats:{}};
     for(const [course] of courses[type])session.categoryFormats[course]=formatsFor(session,course,'Plated Service');
     session.formatSelection=[...new Set(Object.values(session.categoryFormats).flat())];
     eventSessions.push(session);
     updateSessionPicker();
   }
   return session;
 }
 function selectView(value,move){
   mode=eligible&&value==='basic'?'basic':'pro';
   document.body.dataset.ragaMenuMode=mode;
   const tab=$('tab-btn-basic'),settings=$('raga-mode-control'),switcher=$('raga-mode-choice');
   if(tab)tab.hidden=!isBasic();
   if(settings)settings.hidden=!eligible;
   if(switcher)switcher.value=mode;
   if(move){
     const target=mode==='basic'?'basic':'details';
     if(window.RagaWorkspaceMode?.openFromModeSwitch)window.RagaWorkspaceMode.openFromModeSwitch(target);
     else window.switchTab(target);
   }
 }
 function setStaff(role,choice){
   eligible=role==='admin'||role==='planner';
   const next=choice==='basic'||choice==='pro'?choice:readMode();
   if(eligible&&choice)remember(next);
   const wasOnBasic=$('tab-basic')&&!$('tab-basic').classList.contains('hidden');
   selectView(next,!!role&&(eligible&&next==='basic'||wasOnBasic));
   const login=$('rs-login-workspace');if(login)login.value=readMode();
 }
 function entryRows(){return eventRecords.filter(r=>r.sessionId===ids[entry]);}
 function searchText(value){return String(value).normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase();}
 function results(resetScroll=false){
   const result=$('raga-basic-results'),help=$('raga-basic-search-help'),scroll=result.scrollTop;
   const tokens=searchText($('raga-basic-search').value).trim().split(/\s+/).filter(Boolean);
   let dishes=[];
   if(!state.masterDB?.length)help.textContent='Loading Master Database…';
   else if(!tokens.length)help.textContent='Start typing, then click a dish to add it.';
   else{
     dishes=state.masterDB.filter(d=>{
       const value=searchText([d.name,d.category,d.subcategory].filter(Boolean).join(' '));
       return tokens.every(t=>value.includes(t));
     });
     help.textContent=dishes.length>30?`Showing 30 of ${dishes.length} matches. Type more to narrow the list.`:
       dishes.length?`${dishes.length} ${dishes.length===1?'match':'matches'} · Click a dish to add it.`:'No matching dishes.';
   }
   const course=$('raga-basic-course').value;
   const added=new Set(entryRows().filter(item=>item.menuCourse===course).map(item=>String(item.id)));
   result.replaceChildren(...dishes.slice(0,30).map(dish=>{
     const li=el('li'),id=String(dish.id),exists=added.has(id);
     const row=button(undefined,id,'basicAdd');
     const text=el('span',undefined,'raga-basic-match');
     const category=[dish.category,dish.subcategory].filter(Boolean).join(' · ');
     text.append(el('strong',dish.name));
     if(category)text.append(el('small',category));
     row.append(text,el('span',exists?'Added':'+ Add','raga-basic-add-label'));
     row.setAttribute('aria-label',(exists?'Already added: ':'Add ')+dish.name+(category?' · '+category:''));
     row.disabled=exists;
     li.append(row);return li;
   }));
   result.hidden=!dishes.length;
   result.scrollTop=resetScroll?0:scroll;
 }
 function output(){
   const format=selected[entry],counts=state.formatMenus||{};
   for(const b of $('raga-basic-formats').querySelectorAll('[data-basic-format]')){
     b.setAttribute('aria-pressed',String(format===b.dataset.basicFormat));
     const item=menuFormats[entry].find(([id])=>id===b.dataset.basicFormat);
     if(item)b.textContent=item[1]+' · '+(counts[item[0]]?.length||0);
   }
   const rows=counts[format]||[];
   $('raga-basic-print').disabled=$('raga-basic-pdf').disabled=!rows.length;
   const extra=rows.filter(r=>r.sessionId!==ids[entry]).length,note=$('raga-basic-extra');
   note.hidden=!extra;note.textContent=extra?extra+' '+(extra===1?'dish':'dishes')+' from other meals in this event also appear in this format. Edit those meals in Pro.':'';
 }
 function list(){
   const rows=entryRows(),container=$('raga-basic-dishes');
   container.replaceChildren(...rows.map(item=>{
     const li=el('li'),meta=el('div');
     const course=courses[entry].find(([c])=>c===item.menuCourse)?.[1]||item.menuCourse;
     meta.append(el('strong',item.name),el('small',course||'Other'));
     const remove=button('Remove',item.eventUid,'basicRemove');
     remove.setAttribute('aria-label','Remove '+item.name+' from '+(course||'this entry'));
     li.append(meta,remove);return li;
   }));
   if(!rows.length)container.append(el('li','No dishes in this entry yet.','raga-basic-empty'));
 }
 function refresh(){if(!isOpen())return;results();list();output();}
 function showFormat(id){
   if(!isOpen()||!menuFormats[entry].some(([f])=>id===f))return;
   selected[entry]=id;
   $('raga-basic-print-status').textContent='';
   setLayout(id);
   output();
 }
 function draw(){
   $('tab-basic').querySelectorAll('[data-basic-entry]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.basicEntry===entry)));
   $('raga-basic-description').textContent=entry==='table'?
     'Build this card separately with Starter, Main Course and Dessert.':
     'Enter each dish once. A4 and Fold Tags use the full list; Live Station and Canapé use their assigned dishes.';
   const input=$('raga-basic-course');
   const old=input.value;
   input.replaceChildren(...courses[entry].map(([id,label])=>new Option(label,id)));
   if(courses[entry].some(([c])=>c===old))input.value=old;
   $('raga-basic-course-label').textContent=entry==='table'?'Course':'Dish section';
   $('raga-basic-formats').replaceChildren(...menuFormats[entry].map(([id,label])=>button(label,id,'basicFormat',id===selected[entry])));
   refresh();
   showFormat(selected[entry]);
 }
 function add(uid){
   if(!isOpen())return;
   const course=$('raga-basic-course').value;
   const dish=uid&&(state.masterDB||[]).find(item=>String(item.id)===uid);
   const status=$('raga-basic-edit-status');
   if(!dish||!courses[entry].some(([id])=>id===course)){status.textContent='Select a dish and a section.';return;}
   const session=basicSession(entry);
   if(sessionMode(session)!=='Plated Service'){status.textContent='This entry’s serving style was changed in Pro. Set it back to Plated Service in Pro to add here.';return;}
   if(entryRows().some(item=>String(item.id)===uid&&item.menuCourse===course)){status.textContent='This dish is already in this section.';return;}
   const live=course==='Live Station'?ragaEnsureLiveStations(session):null;
   if(live&&!live.length){live.push({id:'live-1',name:'Live Station 1'});}
   const record={...JSON.parse(JSON.stringify(dish)),dietaryType:window.RagasaanDietary.normalize(dish.dietaryType),eventUid:eventUid(),sessionId:session.id,menuCourse:course,serviceType:'',printFormats:formatsFor(session,course,'Plated Service'),tagCopies:{}};
   if(live)record.ragaLiveStationId=live[0].id;
   eventRecords.push(record);
   if($('raga-basic-results').contains(document.activeElement))$('raga-basic-search').focus({preventScroll:true});
   onEventRecordsChanged();
   status.textContent=dish.name+' added.';
 }
 function attach(){
   $('rs-login-workspace').value=readMode();
   $('raga-mode-choice').addEventListener('change',event=>{
     if(!eligible)return;
     const next=event.currentTarget.value==='basic'?'basic':'pro';
     remember(next);selectView(next,true);
   });
   $('tab-basic').addEventListener('click',ev=>{
     const b=ev.target.closest('button');
     if(!b||!isOpen())return;
     if(b.dataset.basicEntry&&Object.hasOwn(courses,b.dataset.basicEntry)){
       entry=b.dataset.basicEntry;
       $('raga-basic-edit-status').textContent='';
       $('raga-basic-search').value='';$('raga-basic-course').value='';
       draw();return;
     }
     if(b.dataset.basicAdd){add(b.dataset.basicAdd);return;}
     if(b.dataset.basicFormat){showFormat(b.dataset.basicFormat);return;}
     if(b.dataset.basicRemove){
       const item=entryRows().find(item=>item.eventUid===b.dataset.basicRemove);if(!item)return;
       removeEventRecord(item.eventUid);$('raga-basic-edit-status').textContent=item.name+' removed.';
       $('raga-basic-search').focus();
     }
   });
   $('raga-basic-form').addEventListener('submit',ev=>ev.preventDefault());
   $('raga-basic-search').addEventListener('input',()=>results(true));
   $('raga-basic-course').addEventListener('change',()=>results());
   $('raga-basic-search').addEventListener('keydown',ev=>{
     if(ev.isComposing||!['ArrowDown','Enter'].includes(ev.key))return;
     ev.preventDefault();
     const matches=$('raga-basic-results').querySelectorAll('button');
     if(ev.key==='ArrowDown')$('raga-basic-results').querySelector('button:not(:disabled)')?.focus();
     else if(matches.length===1&&!matches[0].disabled)add(matches[0].dataset.basicAdd);
   });
   $('raga-basic-cloud').addEventListener('click',()=>{if(isOpen())$('rs-open-cloud').click();});
   function runOutput(fn){
     const id=selected[entry];
     if(!isOpen()||!(state.formatMenus[id]||[]).length)return;
     if(state.layout!==id)showFormat(id);
     return fn();
   }
   $('raga-basic-print').addEventListener('click',()=>runOutput(window.triggerPrint));
   $('raga-basic-pdf').addEventListener('click',()=>runOutput(window.downloadPDF));
 }
 window.RagaBasicMode=Object.freeze({setStaff,isBasic,isOpen,refresh,open:draw,formatsFor});
 document.addEventListener('DOMContentLoaded',attach);
})();
