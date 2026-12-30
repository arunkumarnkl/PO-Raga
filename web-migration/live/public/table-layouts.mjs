// Self-contained for the nonce-protected staff pages as well as the main shell.
export function installTableLayouts(){
 const trigger=document.getElementById('raga-density');
 if(!trigger)return;
 window.ragaLayoutCleanup?.();
 const make=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
 const button=(name,fn)=>{const b=make('button',name);b.type='button';b.onclick=fn;return b};
 const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0).toString(36)};
 const original=new WeakMap(),models=new WeakMap(),saved=new Map(),draft=new Map(),observed=new Set(),controller=new AbortController();
 const listener={capture:true,signal:controller.signal};
 const menu=button('Columns',()=>open());menu.id='raga-columns';trigger.after(menu);
 const dialog=make('dialog');dialog.className='rg-layout';document.body.append(dialog);
 let token='',ready=false,focused='',timer=0,drag=null;
 const endpoint='/api/table-layouts';
 const eligible=t=>!t.closest('.print-page,.ops-print-page,.print-table,.po-document,.po-word-preview,#print-area,.taPrint,.luxMenu:not(.stLib),[data-seating-editor],.rg-layout,[role=presentation]')&&!t.parentElement.closest('table');
 function model(t){
  if(!eligible(t)||!t.tHead||t.tHead.rows.length!==1)return;
  const heads=Array.from(t.tHead.rows[0].cells);
  if(heads.length<2||heads.length>160||heads.some(h=>h.colSpan!==1||h.rowSpan!==1))return;
  const titles=heads.map(h=>(h.getAttribute('aria-label')||h.textContent||h.title||'').trim().replace(/\s+/g,' ').slice(0,90));
  if(!titles.some(Boolean))return;
  const context=t.closest('section[id],dialog[id],[data-doc-section],.panel[id]'),area=context?.id||context?.dataset.docSection||'';
  const scope=location.pathname+'|'+area+'|'+(t.id||t.classList[0]||'');
  const grid='g'+hash(scope)+'x'+hash(JSON.stringify(titles));
  const prior=models.get(t);
  if(prior?.grid===grid&&prior.heads.every((h,i)=>h===heads[i]))return prior;
  const columns=heads.map((h,i)=>{
   const label=titles[i]||'Column '+(i+1),id='c'+hash(i+'|'+label);
   return {label,id,locked:i===0||!titles[i]||/^(action|actions|edit|remove|select|tools|event ref|event no|item name)$/i.test(label)||!!h.querySelector('input,button,select')}
  });
  const m={grid,t,heads,columns,title:(t.caption?.textContent||t.getAttribute('aria-label')||titles.filter(Boolean).slice(0,4).join(' · ')).slice(0,92)};
  models.set(t,m);return m
 }
 function state(m){return draft.get(m.grid)??saved.get(m.grid)?.columns??[]}
 function settings(m){return m.columns.map(c=>{const old=state(m).find(v=>v.id===c.id);return {id:c.id,hide:!c.locked&&!!old?.hide,width:old?.width||0}})}
 function size(n,v){
  if(!n)return;
  if(v&&!original.has(n))original.set(n,['width','min-width','max-width'].map(k=>[k,n.style.getPropertyValue(k),n.style.getPropertyPriority(k)]));
  if(v){for(const k of ['width','min-width','max-width'])n.style.setProperty(k,v+'px','important')}
  else if(original.has(n)){for(const [k,x,p] of original.get(n))n.style.setProperty(k,x,p);original.delete(n)}
 }
 function apply(m){
  const {t,heads}=m,values=settings(m),cols=t.querySelectorAll(':scope>colgroup>col'),active=values.some(v=>v.hide||v.width);
  t.classList.add('rg-custom');
  if(!active&&!t.classList.contains('rg-changed'))return;
  t.classList.toggle('rg-changed',active);
  const rows=Array.from(t.rows);
  for(const row of rows){
   let i=0;
   for(const cell of row.cells){
    const end=i+cell.colSpan;
    const hide=end<=values.length&&values.slice(i,end).every(v=>v.hide);
    cell.classList.toggle('rg-off',hide);
    if(cell.colSpan===1&&values[i])size(cell,hide?0:values[i].width);
    i=end
   }
  }
  if(cols.length===heads.length)cols.forEach((col,i)=>{col.classList.toggle('rg-off',values[i].hide);size(col,values[i].width)});
  size(t,0);
  if(active&&t.offsetWidth){
   let total=0;
   heads.forEach((h,i)=>{if(!values[i].hide&&h.offsetWidth)total+=values[i].width||h.offsetWidth});
   if(total&&values.some(v=>v.width))size(t,total);
  }
 }
 function mark(m,values){
  draft.set(m.grid,values);focused=m.grid;menu.textContent='Columns •';apply(m)
 }
 function visible(){return [...observed].flatMap(r=>Array.from(r.querySelectorAll('table')).filter(t=>t.getClientRects().length).map(model).filter(Boolean))}
 function open(selected){
  const all=visible(),list=Array.from(new Map(all.map(m=>[m.grid,m])).values());
  const m=selected||list.find(a=>a.grid===focused)||list[0];
  dialog.replaceChildren();
  const close=button('Close',()=>dialog.close());close.className='rg-close';dialog.append(close,make('h3','My table layout'));
  if(!dialog.open)dialog.showModal();
  if(!ready||!m){dialog.append(make('p',!ready?'Sign in or refresh to load saved layouts.':'Open a table with a single header row to customise its columns.'));return}
  const picker=make('select');picker.setAttribute('aria-label','Choose table');
  list.forEach((a,i)=>picker.add(new Option(a.title+(draft.has(a.grid)?' •':''),i,false,a.grid===m.grid)));
  picker.onchange=()=>open(list[+picker.value]);
  const note=make('p',draft.has(m.grid)?'Unsaved changes':'Only your account is affected.');note.role='status';
  const fields=make('div');fields.className='rg-list';
  const values=settings(m),update=()=>{mark(m,values);note.textContent='Unsaved changes'};
  const save=button('Save my layout',async()=>{
   save.disabled=true;
   try{
    const revision=saved.get(m.grid)?.revision||'',columns=values.some(v=>v.width||v.hide)?values:[];
    if(columns.length||revision){
     const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':token},body:JSON.stringify({grid:m.grid,revision,columns})});
     if(!r.ok)throw Error(r.status===409?'Layout changed elsewhere. Reload before saving.':'Save failed. Check your session and retry.');
     const result=await r.json();saved.set(m.grid,{columns,revision:result.revision})
    }
    draft.delete(m.grid);menu.textContent=draft.size?'Columns •':'Columns';note.textContent='Saved to your account';visible().filter(a=>a.grid===m.grid).forEach(apply)
   }catch(e){note.textContent=e.message}finally{save.disabled=false}
  });
  for(const [i,c] of m.columns.entries()){
   const row=make('div'),check=make('input'),width=make('input'),name=make('label',c.label),v=values[i];
   check.type='checkbox';check.checked=!v.hide;check.disabled=c.locked;name.prepend(check);
   width.type='number';width.min=48;width.max=800;width.placeholder='Auto';width.value=v.width||'';width.disabled=v.hide;width.setAttribute('aria-label',c.label+' width in pixels');
   check.onchange=()=>{v.hide=!check.checked;width.disabled=v.hide;update()};
   width.onchange=()=>{v.width=width.value?Math.max(48,Math.min(800,Math.round(+width.value))):0;width.value=v.width||'';update()};
   row.append(name,width);fields.append(row)
  }
  const reset=button('Defaults',()=>{mark(m,[]);open(m)}),show=button('Show all',()=>{values.forEach(v=>v.hide=false);update();open(m)});
  const undo=button('Undo',()=>{draft.delete(m.grid);menu.textContent=draft.size?'Columns •':'Columns';apply(m);open(m)});
  const resetAll=button('Reset all table layouts',async()=>{
   if(!token||!confirm('Reset all saved table layouts for your account?'))return;
   resetAll.disabled=true;
   try{
    for(const [grid,layout] of [...saved]){
     const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':token},body:JSON.stringify({grid,revision:layout.revision,columns:[]})});
     if(!r.ok)throw Error('Some layouts could not be reset. Reload before retrying.');
     saved.delete(grid);draft.delete(grid);
    }
    draft.clear();menu.textContent='Columns';visible().forEach(apply);note.textContent='All table layouts reset.';
   }catch(e){note.textContent=e.message}finally{resetAll.disabled=false}
  });
  save.className='rg-save';
  dialog.append(picker,make('p','Tick to show · Width in pixels · Drag header edges to resize'),fields,show,reset,undo,note,save,resetAll)
 }
 function edge(e){
  const h=e.composedPath().find(n=>n.tagName==='TH');
  if(!h||!h.closest('thead')||e.target.closest?.('input,select,button,a'))return;
  const t=h.closest('table'),m=t&&models.get(t),i=m?.heads.indexOf(h);
  if(!m||i<0||h.getBoundingClientRect().right-e.clientX>10)return;
  return {m,i,h}
 }
 const watch=new MutationObserver(changes=>{
  for(const change of changes){
   if(dialog.contains(change.target)||change.target===menu)continue;
   const t=change.target.closest?.('table');
   if(t)pending.add(t);
   for(const n of change.addedNodes)if(n.nodeType===1){
    if(n.tagName==='TABLE')pending.add(n);
    for(const t of n.querySelectorAll('table'))pending.add(t);
   }
  }
  if(!timer)timer=requestAnimationFrame(scan)
 });
 const pending=new Set();
 function scan(){
  timer=0;
  for(const root of [document,document.getElementById('planning-host')?.shadowRoot]){
   if(!root||observed.has(root))continue;
   observed.add(root);watch.observe(root,{childList:true,subtree:true});
   root.querySelectorAll('table').forEach(t=>pending.add(t));
  }
  for(const t of pending)if(t.isConnected){const m=model(t);if(m)apply(m)}
  pending.clear()
 }
 document.addEventListener('pointerdown',e=>{
  if(e.button!==0||!ready)return;
  const a=edge(e);if(!a)return;
  e.preventDefault();e.stopPropagation();a.h.setPointerCapture(e.pointerId);
  drag={...a,x:e.clientX,w:a.h.offsetWidth,pointer:e.pointerId,values:settings(a.m)};
 },listener);
 document.addEventListener('pointermove',e=>{
  if(!drag||drag.pointer!==e.pointerId)return;
  const {m,i,w,x,values}=drag;
  values[i].width=Math.min(800,Math.max(48,w+e.clientX-x));
  values[i].width=Math.round(values[i].width);
  mark(m,values)
 },listener);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,()=>drag=null,listener);
 document.addEventListener('click',e=>{if(edge(e)){e.preventDefault();e.stopPropagation()}},listener);
 document.addEventListener('contextmenu',e=>{
  const h=e.composedPath().find(n=>n.tagName==='TH'),m=h&&models.get(h.closest('table'));
  if(m){e.preventDefault();open(m)}
 },listener);
 window.ragaLayoutCleanup=()=>{
  controller.abort();watch.disconnect();cancelAnimationFrame(timer);menu.remove();dialog.remove();
  for(const root of observed)for(const t of root.querySelectorAll('.rg-custom')){
   draft.clear();saved.clear();if(models.has(t))apply(models.get(t));t.classList.remove('rg-custom')
  }
 };
 fetch(endpoint,{cache:'no-store',signal:controller.signal}).then(r=>r.ok?r.json():null).then(data=>{
  if(!data?.csrf||!data.layouts||controller.signal.aborted)return;
  token=data.csrf;data.layouts.forEach(v=>saved.set(v.grid,v));ready=true;scan()
 }).catch(()=>{});
}
