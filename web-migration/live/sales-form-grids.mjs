export const salesFormGridStyle="\n@media screen{\n .sales-grid-trigger[hidden],.sales-field-guide-slot[hidden]{display:none!important}\n .sales-grid-trigger{width:auto!important;margin:0 0 0 8px!important;padding:4px 9px!important;min-height:28px!important;font:600 12px system-ui!important;background:#fff4d7!important;color:#15433a!important;border:1px solid #b99d60!important;border-radius:6px}\n main .sales-form-grid[data-sales-ready]{display:flex!important;flex-wrap:wrap;align-items:flex-end;gap:6px!important;min-width:0;max-width:100%;padding:2px 0}\n main .sales-form-grid[data-sales-ready] > label[data-sales-label]:not([data-input-kind=checkbox]){position:relative;box-sizing:border-box;flex:0 1 var(--sales-field-width,140px);width:var(--sales-field-width,140px);min-width:48px!important;max-width:100%;margin:0!important;font:500 12px/1.2 system-ui!important;letter-spacing:0!important;overflow:visible}\n main .sales-form-grid[data-sales-ready] > label[data-sales-label] > :is(input:not([type=checkbox]),select,textarea){box-sizing:border-box!important;width:100%!important;max-width:100%!important;min-width:0!important;margin:3px 0 0!important;padding:3px 6px!important;font:13px/1.2 system-ui!important;height:30px!important;min-height:0!important}\n main .sales-form-grid[data-sales-ready] > label[data-input-kind=area] > textarea{height:64px!important;resize:vertical}\n main .sales-form-grid.sales-single-row{flex-wrap:nowrap!important;overflow-x:auto;align-items:flex-end;scrollbar-width:thin;padding-bottom:6px!important}\n main .sales-form-grid.sales-single-row > label[data-sales-label]:not([data-input-kind=checkbox]){flex:0 0 var(--sales-field-width,140px);max-width:none}\n .sales-session-row{padding:8px!important;margin:6px 0!important}\n .sales-session-row .mealActions{margin-top:5px}\n .sales-field-resize{position:absolute;right:-3px;bottom:1px;width:8px;height:23px;cursor:col-resize;touch-action:none;z-index:1;opacity:0}\n .sales-field-resize:after{content:'';position:absolute;right:2px;top:5px;height:13px;border-right:2px solid #b99851}\n label:hover > .sales-field-resize,.sales-field-resize:focus{opacity:1}\n .sales-grid-dialog{width:min(410px,96vw);max-height:90dvh;overflow:auto;padding:14px;border:1px solid #b69a5b;border-radius:9px;color:#17463b;background:#fffdf6;font:14px/1.3 system-ui}\n .sales-grid-dialog::backdrop{background:#092d2880}\n .sales-grid-dialog h3{margin:4px 0 10px;font:21px Georgia}\n .sales-grid-dialog select,.sales-grid-dialog input{box-sizing:border-box;min-width:0;padding:4px;font:13px system-ui;height:30px}\n .sales-grid-settings{display:grid;gap:5px;margin:8px 0}\n .sales-grid-settings label{display:grid;grid-template-columns:minmax(0,1fr) 100px;gap:8px;align-items:center;margin:0;font:13px system-ui}\n .sales-grid-dialog button{padding:5px 9px;font:600 12px system-ui;margin:2px;min-height:28px}\n .sales-grid-close{float:right}\n .sales-venue-address{display:block;margin:5px 0;font:12px/1.4 system-ui;color:#594a2f;white-space:pre-line}\n @media(pointer:coarse){main .sales-form-grid[data-sales-ready] > label[data-sales-label] > :is(input:not([type=checkbox]),select,textarea){font-size:16px!important;height:36px!important}.sales-field-resize{opacity:.65;width:12px}.sales-grid-dialog input,.sales-grid-dialog select{height:38px}}\n}\n@media print{.sales-grid-trigger,.sales-grid-dialog,.sales-field-resize{display:none!important}}\n";
export function installSalesFormGrids(){
 const main=document.querySelector('main'),header=document.querySelector('body>header');if(!main||!header)return;
 const make=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n};
 const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0).toString(36)};
 const button=(text,fn)=>{const b=make('button',text);b.type='button';b.onclick=fn;return b};
 const trigger=button('Form layout',()=>open());trigger.className='sales-grid-trigger';header.append(trigger);
 const dialog=make('dialog');dialog.className='sales-grid-dialog';document.body.append(dialog);
 const saved=new Map(),draft=new Map(),models=new Map(),controller=new AbortController();let token='',ready=false,frame=0,drag=null,selected='';
 const scopeOf=g=>{
  if(g.dataset.salesGridScope)return g.dataset.salesGridScope;
  const parts=[];
  for(let n=g.parentElement;n&&n!==main;n=n.parentElement){
   if(n.matches('section,details,article')){
    const h=[...n.children].find(x=>/^(H[234]|SUMMARY)$/.test(x.tagName));
    if(h)parts.unshift(h.textContent.trim().slice(0,90));
   }
  }
  return parts.join(' / ')||'General fields';
 };
 const defaults=(kind,label)=>{
  if(kind==='number'||kind==='money')return 86;
  if(kind==='date'||kind==='datetime-local')return 126;
  if(kind==='time')return 100;
  if(kind==='area')return 260;
  if(kind==='select')return 155;
  return Math.min(220,Math.max(125,label.length*7+20));
 };
 function scan(){
  frame=0;models.clear();
  for(const g of main.querySelectorAll('.sales-form-grid')){
   const labels=[...g.children].filter(n=>n.matches('label[data-sales-label]')&&!['checkbox','radio'].includes(n.dataset.inputKind));
   if(!labels.length)continue;
   const title=scopeOf(g),key='gsf'+hash(title)+hash('layout|'+title),seen=new Map();
   const fields=labels.map(l=>{
    const name=l.dataset.salesLabel,idx=seen.get(name)||0;seen.set(name,idx+1);
    const id='c'+hash(name+'|'+idx),kind=l.dataset.inputKind;
    let handle=l.querySelector(':scope > .sales-field-resize');
    if(!handle){
     handle=make('span');handle.className='sales-field-resize';handle.setAttribute('aria-hidden','true');l.append(handle);
     handle.addEventListener('pointerdown',e=>{
      if(e.button!==0||!ready)return;
      e.preventDefault();e.stopPropagation();handle.setPointerCapture(e.pointerId);
      drag={key,id,x:e.clientX,width:l.getBoundingClientRect().width,pointer:e.pointerId};
     });
     handle.addEventListener('pointermove',e=>{
      if(!drag||e.pointerId!==drag.pointer)return;
      const state=working(drag.key);state.widths[drag.id]=Math.round(Math.max(48,Math.min(800,drag.width+e.clientX-drag.x)));
      applyKey(drag.key);indicator();
     });
     for(const event of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(event,()=>drag=null);
    }
    return {l,name,id,kind,base:defaults(kind,name)};
   });
   const model={g,key,title,fields,session:g.classList.contains('sales-session-fields')};
   if(!models.has(key))models.set(key,[]);models.get(key).push(model);apply(model);
  }
  trigger.hidden=!models.size;
 }
 function state(key){
  if(draft.has(key))return draft.get(key);
  const cols=saved.get(key)?.columns||[],widths={};
  for(const c of cols)if(!['cgridcolumns','cgridmode'].includes(c.id)&&c.width)widths[c.id]=c.width;
  const m=cols.find(c=>c.id==='cgridmode')?.width;
  return {widths,columns:Math.max(0,(cols.find(c=>c.id==='cgridcolumns')?.width||48)-48),mode:m?m-48:0};
 }
 function working(key){if(!draft.has(key))draft.set(key,state(key));const s=draft.get(key);delete s.reset;return s}
 function apply(m){
  const s=state(m.key),single=s.mode===1||s.mode===0&&m.session;
  m.g.dataset.salesReady='yes';m.g.classList.toggle('sales-single-row',single);
  m.g.style.setProperty('--sales-columns',String(s.columns||1));
  for(const f of m.fields){
   const width=s.widths[f.id],basis=width?width+'px':s.columns?'calc((100% - '+(s.columns-1)*6+'px) / '+s.columns+')':f.base+'px';
   f.l.style.setProperty('--sales-field-width',basis);
  }
 }
 function applyKey(key){for(const m of models.get(key)||[])apply(m)}
 function indicator(){trigger.textContent=draft.size?'Form layout •':'Form layout'}
 function open(key=selected){
  scan();selected=models.has(key)?key:models.keys().next().value||'';
  dialog.replaceChildren();
  const close=button('Close',()=>dialog.close());close.className='sales-grid-close';
  dialog.append(close,make('h3','Adjust form grid'));
  if(!dialog.open)dialog.showModal();
  if(!selected){dialog.append(make('p','Open an enquiry or proposal form first.'));return}
  const select=make('select');select.setAttribute('aria-label','Form section');
  for(const [k,ms] of models){const o=new Option(ms[0].title,k,false,k===selected);select.add(o)}
  select.onchange=()=>open(select.value);dialog.append(select);
  const m=models.get(selected)[0],s=state(selected),body=make('div');body.className='sales-grid-settings';dialog.append(body);
  const row=(name,control)=>{const l=make('label',name);l.append(control);body.append(l);return control};
  const mode=make('select');for(const [v,t] of [[0,'Automatic'],[1,'Single row'],[2,'Wrap rows']])mode.add(new Option(t,v,false,s.mode===v));
  row('Row layout',mode);mode.onchange=()=>{working(selected).mode=+mode.value;applyKey(selected);indicator()};
  const cols=make('select');cols.add(new Option('Automatic','0'));for(let i=1;i<=8;i++)cols.add(new Option(String(i),String(i)));cols.value=String(s.columns);
  row('Fields per row',cols);cols.onchange=()=>{working(selected).columns=+cols.value;applyKey(selected);indicator()};
  for(const f of m.fields){
   const n=make('input');n.type='number';n.min='48';n.max='800';n.step='1';n.placeholder='Auto';n.value=s.widths[f.id]||'';
   row(f.name+' · width (px)',n);
   n.onchange=()=>{if(!n.reportValidity())return;const w=working(selected).widths;if(n.value)w[f.id]=Math.round(+n.value);else delete w[f.id];applyKey(selected);indicator()};
  }
  const status=make('p',ready?'Drag a field’s right edge to resize. Save to keep your layout.':'Layouts can be saved after sign-in.');status.setAttribute('role','status');
  const reset=button('Reset section',()=>{draft.set(selected,{widths:{},columns:0,mode:0,reset:true});applyKey(selected);indicator();open(selected)});
  const save=button('Save my layouts',async()=>{
   if(!ready){status.textContent='Sign in to save layouts.';return}
   save.disabled=true;
   try{
    for(const [k,s] of [...draft]){
     const model=models.get(k)?.[0];if(!model)continue;
     const columns=s.reset?[]:[...model.fields.filter(f=>s.widths[f.id]).map(f=>({id:f.id,width:s.widths[f.id],hide:false})),
      {id:'cgridcolumns',width:48+s.columns,hide:false},{id:'cgridmode',width:48+s.mode,hide:false}];
     if(s.reset&&!saved.get(k)?.revision){draft.delete(k);continue}
     const r=await fetch('/api/table-layouts',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':token},body:JSON.stringify({grid:k,columns,revision:saved.get(k)?.revision||''})});
     if(!r.ok)throw Error(r.status===409?'Layout changed elsewhere. Reload before saving.':'Could not save layout.');
     const result=await r.json();saved.set(k,{columns,revision:result.revision});draft.delete(k);
    }
    indicator();status.textContent='Saved to your account.';
   }catch(e){status.textContent=e.message}finally{save.disabled=false}
  });
  body.append(reset,save);dialog.append(status);
 }
 const observer=new MutationObserver(()=>{if(!frame)frame=requestAnimationFrame(scan)});
 observer.observe(main,{childList:true,subtree:true});scan();
 fetch('/api/table-layouts',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{
  if(!data?.csrf||!Array.isArray(data.layouts))return;
  token=data.csrf;for(const l of data.layouts)if(l.grid.startsWith('gsf'))saved.set(l.grid,l);ready=true;scan();
 }).catch(()=>{});
}
