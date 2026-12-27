// Routine save feedback. No database writes or approval logic in this module.
let lastAction=null,lastRoot=null,audio=null,lastTone=0;
const timers=new WeakMap(),notices=new WeakMap();
const isSaveButton=n=>n?.matches?.('button,input[type="submit"]')&&/\bsave\b|\bapply\b|\bupdate\b|\bcreate\b/i.test(n.textContent||n.value||"");
const remember=e=>{
 const path=e.composedPath?.()||[];
 const button=path.find(isSaveButton);
 const form=path.find(n=>n?.tagName==="FORM");
 if(button||form){lastAction=button||form.querySelector('button[type="submit"]');lastRoot=(lastAction||form).getRootNode();}
 try{const C=globalThis.AudioContext||globalThis.webkitAudioContext;if(C){audio??=new C();if(audio.state==="suspended")void audio.resume().catch(()=>{});}}catch{}
};
if(typeof document!=="undefined"){document.addEventListener("pointerdown",remember,true);document.addEventListener("keydown",remember,true);}
export function routineSaveMessage(message){
 const s=String(message||"").trim();
 if(!s||/\||\b(?:but|failed|failure|error|unable|unsaved|not saved|not updated|not approved|could not|cannot|retry|review|warning|must|please|awaiting|incomplete|conflict|remain unsaved|before|sign in|signed out)\b/i.test(s))return false;
 return /^(?:saved|deleted|restored|imported|sent)(?:[.! ]|$)/i.test(s)||/\b(?:saved|updated|created|added|restored|deleted|imported|sent)\b[.!]?(?:\s*(?:·\s*(?:revision|D1 revision)\b[^|]*|for\s+[^|]+|to\s+live\s+D1[^|]*|\.\s*GitHub JSON publishes automatically\.?))?$/i.test(s)||/\bsaved\b.*\b(?:D1 revision|GitHub JSON publishes automatically)\b/i.test(s);
}
export function saveTone(){
 try{if(!audio||audio.state!=="running"||Date.now()-lastTone<180)return;lastTone=Date.now();const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type="sine";o.frequency.value=740;g.gain.setValueAtTime(.045,t);g.gain.exponentialRampToValueAtTime(.001,t+.12);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+.13);}catch{}
}
const visible=n=>n?.isConnected&&n.getClientRects?.().length>0&&!n.closest?.("[hidden]");
export function saveNotice(status,{state="Saved",anchor=null,auto=false}={}){
 if(!status||typeof document==="undefined")return;
 const root=status.getRootNode(),scope=status.closest?.("form,section,dialog")||root;
 let button=visible(anchor)?anchor:!auto&&root===lastRoot&&visible(lastAction)?lastAction:null;
 if(!button)button=[...(scope.querySelectorAll?.("button,input[type=submit]")||[])].find(n=>isSaveButton(n)&&visible(n));
 let note=status;
 if(button){note=button.parentElement.querySelector(":scope > .raga-save-notice");if(!note){note=document.createElement("span");note.className="raga-save-notice";button.after(note);}if(note!==status)status.textContent="";}
 notices.set(status,note);
 const old=timers.get(note);if(old)clearTimeout(old);
 note.setAttribute("role","status");note.setAttribute("aria-live","polite");
 note.hidden=false;note.textContent=state==="Saved"?"✓ Saved":state;
 if(note!==status)note.style.cssText="display:inline-block;vertical-align:middle;white-space:nowrap;margin:0 4px;padding:2px 6px;border-radius:4px;background:#e7f4e9;color:#195d2b;font:600 12px/1.4 system-ui,sans-serif";
 if(state==="Saved"){saveTone();timers.set(note,setTimeout(()=>{if(note.textContent==="✓ Saved"){note.textContent="";if(note!==status)note.remove();}},2000));}
}

let errorDialog=null,errorQueue=[],currentError="";
export function errorMessage(message){
 return /\b(?:failed|failure|error|unable|cannot|could not|not saved|invalid|conflict|denied|not allowed|required)\b/i.test(String(message||""));
}
export function errorPopup(message,status=null){
 const detail=String(message?.message||message||"Unable to complete the action.").trim();
 if(!detail||typeof document==="undefined")return;
 if(status){const note=notices.get(status);if(note){clearTimeout(timers.get(note));note.textContent="";if(note!==status)note.remove();notices.delete(status);}status.textContent="";}
 if((errorDialog?.open&&currentError===detail)||errorQueue.some(x=>x.detail===detail))return;
 errorQueue.push({detail,status});
 if(errorDialog?.open)return;
 showNextError();
}
function showNextError(){
 if(!errorQueue.length)return;
 if(!errorDialog){
  errorDialog=document.createElement("dialog");
  errorDialog.setAttribute("aria-labelledby","raga-error-title");
  errorDialog.style.cssText="box-sizing:border-box;width:min(440px,92vw);max-height:80vh;overflow:auto;background:#fff;color:#172033;border:1px solid #b83c3c;border-radius:9px;padding:18px;box-shadow:0 12px 48px #0004;font:14px/1.5 system-ui,sans-serif";
  const title=document.createElement("h2");title.id="raga-error-title";title.textContent="Unable to complete action";title.style.cssText="color:#a02626;font-size:17px;margin:0 0 10px";
  const body=document.createElement("p");body.dataset.errorDetail="";body.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 16px";body.style.setProperty("color","#172033","important");body.style.setProperty("opacity","1","important");
  const close=document.createElement("button");close.type="button";close.textContent="OK";close.style.cssText="display:block;margin-left:auto;background:#a02626;color:white;border:1px solid #852020;border-radius:4px;padding:6px 18px;cursor:pointer";
  close.onclick=()=>errorDialog.close();errorDialog.append(title,body,close);document.body.append(errorDialog);
  errorDialog.addEventListener("close",()=>{currentError="";showNextError();});
 }
 const entry=errorQueue.shift(),body=errorDialog.querySelector("[data-error-detail]");
 currentError=entry.detail;body.correctionSource=entry.status;body.textContent=currentError;
 errorDialog.showModal();
}

// Callers supply an exact, current field, never a guessed selector from an
// error string. Reveal only ancestor details; workspace navigation stays with
// the permission-checked owning module.
export const correctionError=(message,field)=>Object.assign(Error(message),{correctionField:field});
export function focusCorrectionField(field,message,status=null){
 if(!field?.isConnected||field.disabled||typeof document==="undefined")return false;
 for(let parent=field.parentElement;parent;parent=parent.parentElement)if(parent.tagName==="DETAILS")parent.open=true;
 if(!visible(field)||field.closest("[data-event-inactive]"))return false;
 if(status){status.textContent=String(message||"Review this field.");status.hidden=false;status.setAttribute("role","status");}
 field.classList.add("raga-correction-target");
 if(field.matches("input,select,textarea"))field.setAttribute("aria-invalid","true");
 field.scrollIntoView({block:"center",behavior:"auto"});field.focus({preventScroll:true});
 const clear=()=>{field.classList.remove("raga-correction-target");field.removeAttribute("aria-invalid");field.removeEventListener("input",clear);field.removeEventListener("change",clear);};
 field.addEventListener("input",clear,{once:true});field.addEventListener("change",clear,{once:true});
 return true;
}

// A failed dynamic import may stay rejected for the lifetime of the document.
// Retry only fetching a known local module. Never replay its mount or a user action.
const pendingModules=new Map();
export function loadWorkspaceModule(path,first,retry=url=>import(url),pause=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 if(!/^\.\/[a-z0-9-]+\.mjs$/.test(path))throw Error("Invalid workspace module");
 if(pendingModules.has(path))return pendingModules.get(path);
 const task=Promise.resolve().then(first).catch(async error=>{
  if(!(error instanceof TypeError)||!/failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed/i.test(error.message))throw error;
  await pause(650+Math.random()*450);
  return retry(path+"?recover="+Date.now());
 });
 pendingModules.set(path,task);
 task.catch(()=>pendingModules.delete(path));
 return task;
}

// Self-contained so the separately served Sales page can use the same controls.
export function installFieldGuide(){
 const guides=new WeakMap(),marks=new WeakMap();
 let active=null;
 const button=(text,run)=>{
  const b=document.createElement("button");b.type="button";b.textContent=text;b.onclick=run;return b;
 };
 function guide(slot,scope=slot.closest("form")||slot.parentElement){
  if(guides.has(slot))return guides.get(slot);
  let items=[],current=null,index=0,marked=[];
  const dock=document.createElement("div"),label=document.createElement("span");
  dock.className="raga-field-guide";dock.hidden=true;label.setAttribute("aria-live","polite");
  const close=()=>{dock.hidden=true;if(active===api)active=null;};
  const key=x=>x.key??x.field;
  function describe(){
   const i=items.findIndex(x=>key(x)===current);
   label.textContent=(i<0?items.length+" remaining":(i+1)+" / "+items.length+" · "+items[i].message);
  }
  function go(step=1){
   if(!items.length)return;
   const i=items.findIndex(x=>key(x)===current);
   const pos=i<0?index+(step<0?-1:0):i+step;
   index=(pos+items.length)%items.length;
   const item=items[index];current=key(item);
   if(active!==api)active?.close();
   active=api;
   const n=item.reveal?.()||item.field;
   if(!n?.isConnected)return close();
   const section=n.closest("[data-doc-section]");
   if(section?.hasAttribute("data-event-inactive")){
    const k=section.dataset.docSection;
    const tab=({information:"details",sessions:"details",food:"menu"})[k]||k;
    n.closest("#ops-event-workspace")?.querySelector('[data-ops-pro-tab="'+tab+'"]')?.click();
   }
   for(let p=n.parentElement;p;p=p.parentElement)if(p.tagName==="DETAILS")p.open=true;
   const row=n.closest('tr[data-timing-hidden="yes"]');
   if(row){row.closest("table").classList.add("show-hidden-itinerary");const toggle=scope.querySelector("[data-show-hidden-itinerary]");if(toggle)toggle.checked=true;}
   if(!dock.isConnected)scope.append(dock);
   dock.hidden=false;describe();
   requestAnimationFrame(()=>{if(active===api&&n.isConnected){n.focus({preventScroll:true});n.scrollIntoView({block:"center",inline:"center"});n.animate?.([{outline:"4px solid #b54708"},{outline:"3px solid #d09b38"}],{duration:2800});}});
  }
  dock.append(label,button("‹ Previous",()=>go(-1)),button("Next ›",()=>go()),button("×",close));
  dock.lastChild.setAttribute("aria-label","Close field navigation");
  const launch=button("",()=>{current=null;index=0;go();});launch.className="raga-field-start";
  const choices=document.createElement("details"),summary=document.createElement("summary");
  summary.textContent="Choose a field";
  choices.append(summary);slot.replaceChildren(launch,choices);
  const api={go,close,update(next){
   for(const n of marked){
    const m=marks.get(n);if(m?.owner!==api)continue;
    for(const [k,v] of Object.entries(m.attrs))if(v===null)n.removeAttribute(k);else n.setAttribute(k,v);
    n.removeAttribute("data-raga-missing");marks.delete(n);
   }
   marked=[];
   items=next.filter(x=>x.reveal||x.field?.isConnected&&!x.field.matches(":disabled,[readonly],input[type=hidden]"));
   for(const {field:n,message} of items){
    if(!n||marks.has(n))continue;
    const attrs={};for(const k of ["aria-invalid","aria-description","title"])attrs[k]=n.getAttribute(k);
    marks.set(n,{owner:api,attrs});marked.push(n);
    n.dataset.ragaMissing="";n.setAttribute("aria-invalid","true");n.setAttribute("aria-description",message);n.title=message;
   }
   slot.hidden=!items.length;
   launch.textContent=items.length===1?items[0].message+" ›":items.length+" to review ›";
   choices.hidden=items.length<2;
   choices.replaceChildren(summary,...items.map(({field,message},i)=>{
    const name=field?.getAttribute("aria-label")||field?.labels?.[0]?.innerText?.trim()||"";
    return button((i+1)+". "+(name?name+" · ":"")+message,()=>{current=null;index=i;go(0);});
   }));
   if(!items.length){current=null;index=0;close();}
   else if(active===api){const i=items.findIndex(x=>key(x)===current);if(i>=0)index=i;describe();}
   return items.length;
  }};
  guides.set(slot,api);return api;
 }
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!e.defaultPrevented)active?.close();});
 const reachable=n=>!n.closest("[hidden]")||!!n.closest('[role=tabpanel][hidden][aria-labelledby],[data-event-inactive][data-doc-section]');
 const forms=new WeakMap();
 document.addEventListener("invalid",e=>{
  const form=e.target.form;if(!form||!e.target.willValidate||!reachable(e.target))return;
  let entry=forms.get(form);
  if(!entry){
   const slot=document.createElement("div");form.prepend(slot);
   const nav=guide(slot,form);
   const refresh=()=>nav.update([...form.elements].filter(n=>n.willValidate&&!n.validity.valid&&reachable(n)).map(field=>({
    field,message:field.validationMessage,
    reveal:()=>{{
     const page=field.closest("[role=tabpanel]");
     if(page?.hidden)document.getElementById(page.getAttribute("aria-labelledby"))?.click();
    }return field;}
   })));
   entry={refresh,nav};forms.set(form,entry);
   form.addEventListener("input",refresh);form.addEventListener("change",refresh);
  }
  if(!entry.queued){
   entry.queued=true;queueMicrotask(()=>{entry.queued=false;if(entry.refresh())entry.nav.go(0);});
  }
  e.preventDefault();
 },true);
 // Native segmented date/time controls consume Tab internally. Redirect only
 // after focus actually leaves the control, preserving those intermediate stops.
 const editable='input:not([type=hidden],[type=button],[type=submit],[type=reset]),select,textarea,[contenteditable=true]';
 let pending=null;
 document.addEventListener("keydown",event=>{
  pending=null;
  const from=event.composedPath?.()[0]||event.target;
  if(event.key!=="Tab"||event.ctrlKey||event.metaKey||event.altKey||event.defaultPrevented||!from.matches?.(editable))return;
  const area=from.closest('dialog,form,[role=dialog],main,[id$="-workspace"]');
  if(!area||from.closest('[role=grid], [role=listbox]'))return;
  const controls=[...area.querySelectorAll(editable)].filter(n=>!n.matches(':disabled,[readonly],[tabindex="-1"]')&&
   !n.closest('[inert],[hidden],[data-event-inactive],[aria-hidden=true]')&&n.getClientRects().length&&getComputedStyle(n).visibility==="visible");
  // Treat a radio group as a single keyboard stop.
  const groups=new Map();
  for(const n of controls)if(n.type==="radio"&&n.name&&(n.checked||!groups.has(n.name)))groups.set(n.name,n);
  const fields=controls.filter(n=>n.type!=="radio"||!n.name||groups.get(n.name)===n)
   .map(n=>({n,rect:n.getBoundingClientRect()})).sort((a,b)=>a.rect.top-b.rect.top);
  const rows=[];
  for(const f of fields){
   const last=rows.at(-1);
   if(!last||f.rect.top>=last.bottom-3)rows.push({bottom:f.rect.bottom,items:[f]});
   else{last.items.push(f);last.bottom=Math.min(last.bottom,f.rect.bottom);}
  }
  const ordered=rows.flatMap(r=>r.items.sort((a,b)=>a.rect.left-b.rect.left).map(f=>f.n));
  const i=ordered.indexOf(from);
  if(i<0)return;
  let next=ordered[i+(event.shiftKey?-1:1)];
  if(!next){
   // A CSS-reordered first/last field may sit in the middle of DOM order.
   // Exit the field group instead of looping back through its inputs.
   const stops=[...area.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex],[contenteditable=true]')]
    .filter(n=>n.tabIndex>=0&&!n.matches(':disabled')&&n.getClientRects().length&&getComputedStyle(n).visibility==="visible");
   if(event.shiftKey)stops.reverse();
   const last=stops.findLastIndex(n=>ordered.includes(n));
   if(last<0||stops[last]===from)return;
   next=stops[last+1];
   if(!next)return;
  }
  const move=()=>{if(next.isConnected&&next.getClientRects().length&&!next.disabled)next.focus();};
  if(["time","date","datetime-local","month","week"].includes(from.type)){
   pending={from,move};setTimeout(()=>{pending=null;},0);
  }else{event.preventDefault();move();}
 });
 document.addEventListener("focusin",e=>{
  if(!pending||e.composedPath?.()[0]===pending.from)return;
  const {move}=pending;pending=null;move();
 },true);
 // Keep warning destinations within the current record, dialog or form.
 const warningSelector='[role=alert],.notice.warning,.ops-warning,.ops-timing-warning,.ops-blue-warning,.ops-dispatch-compact-alert,.po-row-warning-text,.po-planning-warning,#po-issues,.rbError,[data-warning-for],[data-warning-section],.warning,.error,[data-state=error],[data-error-detail]';
 const controls='input:not([type=hidden],[type=submit],[type=button]),select,textarea,[contenteditable=true]';
 // The live meal shortcut opens the itinerary. Wait for its section switch
 // before locating the meal row, never the bar row for the same session.
 document.addEventListener('click',e=>{
  const shortcut=e.target.closest?.('.live-service-times button[title="Open itinerary"]');
  const form=shortcut?.closest('form[data-ops-form="event"]');
  if(!form)return;
  const meal=shortcut.querySelector('small')?.textContent.replace(/\s+start\s*↗?\s*$/i,'').trim().toLowerCase();
  if(!meal)return;
  requestAnimationFrame(()=>{
   if(!form.isConnected)return;
   const row=[...form.querySelectorAll('[data-itinerary-row][data-required-timing="meal"]')].find(r=>r.querySelector('[name="itinSession"]')?.value.trim().toLowerCase()===meal);
   const field=row?.querySelector('[name="itinStart"]');
   if(field&&!field.disabled)reveal(field);
  });
 },true);
 const available=n=>!n.matches(':disabled')&&!n.closest('[inert]')&&reachable(n);
 function targets(note){
  const source=note.hasAttribute('data-error-detail')?note.correctionSource:note;
  if(!source?.isConnected)return [];
  const scope=source.closest('dialog, [role=dialog],form,[id$="-workspace"],main')||document;
  const local=source.closest('tr,[data-doc-section],.ops-work-panel,.panel,fieldset');
  const fields=[...scope.querySelectorAll(controls)].filter(available);
  if(source.dataset.warningFor)return fields.filter(n=>n.id===source.dataset.warningFor);
  if(source.dataset.warningSection)return [...scope.querySelectorAll('[data-doc-section]')].filter(n=>n.dataset.docSection===source.dataset.warningSection);
  const refs=fields.filter(n=>source.id&&["aria-errormessage","aria-describedby"].some(a=>n.getAttribute(a)?.split(/\s+/).includes(source.id)));
  if(refs.length)return refs;
  if(source.matches('.po-row-warning-text'))return [local?.querySelector('[data-po-cell$="|Order Qty"]:enabled:not([readonly])')||local].filter(Boolean);
  if(source.matches('#po-issues,#po-live-status')){
   const rows=[...document.querySelectorAll('#po-output .po-row-warning')];
   if(rows.length)return rows.map(r=>r.querySelector('[data-po-cell$="|Order Qty"]:enabled:not([readonly])')||r);
  }
  if(source.matches('.rbError')){
   const main=scope.querySelector('.rbMain');
   if(main){
    const msg=note.firstChild?.textContent||"";
    const row=msg.match(/^(?:Check )?(Item|Band) (\d+)\b/i);
    if(row){
     const tr=main.querySelectorAll("tbody")[Number(row[1].toLowerCase()==="item")]?.rows[+row[2]-1];
     if(tr){
      const col=/cost/i.test(msg)?6:/price/i.test(msg)?3:/VAT/i.test(msg)?5:/name|cover/i.test(msg)?1:-1;
      return [tr.cells[col]?.querySelector(controls)||tr];
     }
    }
    return [main.querySelector(':invalid')||main];
   }
  }
  const region=local||source.closest('form,dialog,[role=dialog],[id$="-workspace"]');
  if(source.matches('.ops-warning')&&source.textContent.includes("Final Client + Co-Ordinator Event Sheet approval"))return [];
  const invalid=fields.filter(n=>region?.contains(n)&&n.matches('[aria-invalid=true],:invalid,[data-raga-missing]'));
  if(invalid.length)return invalid;
  if(local&&local.querySelector('table,input,select,textarea,details'))return [local];
  const section=source.closest('section,form,dialog,[role=dialog]');
  if(section){
   const table=section.querySelector('table');
   if(table&&!table.contains(source))return [table];
   if(section.querySelector(controls))return [section];
  }
  return [];
 }
 function reveal(n){
  if(!n?.isConnected)return;
  const panel=n.closest('[role=tabpanel][hidden]');
  if(panel)document.getElementById(panel.getAttribute("aria-labelledby"))?.click();
  const section=n.closest('[data-event-inactive][data-doc-section]');
  if(section){
   const k=section.dataset.docSection,tab=({information:"details",sessions:"details",food:"menu"})[k]||k;
   const root=n.closest('#ops-event-workspace')||n.closest('form');
   [...root?.querySelectorAll("[data-ops-pro-tab]")||[]].find(t=>t.dataset.opsProTab===tab&&!t.disabled)?.click();
  }
  for(let p=n;p;p=p.parentElement)if(p.tagName==="DETAILS")p.open=true;
  requestAnimationFrame(()=>{
   if(!n.isConnected||!n.getClientRects().length)return;
   if(!n.matches(controls)&&!n.hasAttribute('tabindex')){
    n.tabIndex=-1;n.addEventListener('blur',()=>n.removeAttribute('tabindex'),{once:true});
   }
   n.focus({preventScroll:true});n.scrollIntoView({block:"center",inline:"nearest"});
   n.animate?.([{outline:"4px solid #b54708"},{outline:"3px solid #d09b38"}],{duration:2800});
  });
 }
 function link(note){
  if(!note.matches(warningSelector)||note.closest("button,a,summary,label,option,script,style,thead,.raga-field-guide")||note.querySelector("button,a,form,input,textarea,select")||!note.textContent.trim())return;
  const fields=targets(note);
  if(!fields.length)return;
  let cursor=0;
  const label=fields.length>1?"Review fields":fields[0].matches(controls)?"Review field":fields[0].matches('tr')?"Review row":"Review section";
  const b=button(label+' ›',()=>{
   const current=targets(note);
   if(!current.length){b.remove();return;}
   const previous=b.lastWarningTarget;
   cursor=previous&&current.includes(previous)?current.indexOf(previous)+1:0;
   const n=current[cursor%current.length];b.lastWarningTarget=n;
   if(current.length>1)b.textContent="Next · "+(cursor%current.length+1)+" / "+current.length+" ›";
   cursor++;
   const dialog=note.closest('dialog');
   if(dialog?.open&&note.hasAttribute('data-error-detail')&&!dialog.contains(n))dialog.close();
   reveal(n);
  });
  b.className="raga-warning-link";b.style.cssText="margin:3px 6px;padding:4px 9px;border:1px solid #b59b59;border-radius:6px;background:#fffaf0;color:#104d44;font-weight:600;cursor:pointer";
  note.append(b);
 }
 if(typeof MutationObserver!=="undefined"&&document.documentElement){
  const scan=n=>{if(n.nodeType!==1)return;link(n);n.querySelectorAll(warningSelector).forEach(link);};
  scan(document.documentElement);
  new MutationObserver(records=>{
   for(const r of records){
    if(r.target.nodeType===1)link(r.target);
    r.addedNodes.forEach(scan);
   }
  }).observe(document.documentElement,{childList:true,subtree:true});
 }
 return guide;
}
export const fieldGuide=typeof document==="undefined"?null:installFieldGuide();

// Shared by the Drinks workspace and the four Planning PO drawers.
export function poClock(session,calc={}){
 const key=session.name.toLowerCase().replace(/\s+/g,"");
 const start=session.start||session.time||calc[key+"Start"];
 const end=session.end||calc[key+"End"]||calc[key+"Finish"]||(key==="reception"&&calc.dinnerStart);
 const minutes=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):null;
 const a=minutes(start),b=minutes(end);
 return [a,b!==null&&a!==null&&b<a?b+1440:b];
}
export function orderedPOMeals(sessions,calc){
 // Retain the planning sequence when only some service times are known.
 const result=sessions.slice();
 if(result.every(s=>poClock(s,calc)[0]!==null))result.sort((a,b)=>poClock(a,calc)[0]-poClock(b,calc)[0]);
 return result;
}
export function poProgress(button,state){
 if(!button)return;
 const text={todo:"Not started",check:"Review",missing:"Missing details",done:"Complete"}[state];
 button.dataset.progress=state;
 button.title=button.textContent.trim()+" · "+text;
 button.setAttribute("aria-label",button.title);
}

export const poDefaults={advisory:true,reuseIds:["SG10","SG22","SG11","SG19","SG20"]};
export function applyPODefaults(value,navigation){
 poDefaults.navigation=navigation;
 poDefaults.advisory=value?.advisory!==false;
 poDefaults.reuseIds=Array.isArray(value?.reuseIds)?value.reuseIds:["SG10","SG22","SG11","SG19","SG20"];
}

export function mealConfirmation(button,done,hasItems){
 const label=done?"Meal reviewed":hasItems?"Confirm meal":"Nothing required";
 button.textContent=done?"✓✓":hasItems?"✓":"∅";
 button.title=label;
 button.setAttribute("aria-label",label);
 button.setAttribute("aria-pressed",String(done));
 button.dataset.poConfirm="true";
}

// Keep priority order and never combine unrelated alerts with no event ID.
export function eventAlertGroups(rows){
 const groups=new Map();
 for(const row of rows){
  const id=String(row.eventId??'').trim()||Symbol();
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(row);
 }
 return [...groups.values()];
}
