/* Plain-text, event-specific copy. Existing operational fields and print rules keep their own editors. */
(() => {
  'use strict';
  const limits={title:100,description:220,content:300};
  const fields=Object.keys(limits);
  const $=id=>document.getElementById(id);
  const sections=new Map();
  let overrides={}, active='', opener=null, admin=false;
  function normalise(raw){
    const out={};
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return out;
    for(const key of new Set([...sections.keys(),'builder','meals','summary-paper'])){
      const row=Object.hasOwn(raw,key)?raw[key]:null;
      if(!row||typeof row!=='object'||Array.isArray(row))continue;
      const clean={};
      for(const field of fields){
        const value=row[field];
        if(typeof value!=='string')continue;
        const normalized=value.trim().slice(0,limits[field]);
        if(normalized)clean[field]=normalized;
      }
      if(Object.keys(clean).length)out[key]=clean;
    }
    return out;
  }
  function refresh(){
    for(const [key,view] of sections){
      const custom=overrides[key]||{};
      view.title.textContent=custom.title||view.origTitle;
      view.description.textContent=custom.description||view.origDescription;
      view.description.hidden=!view.description.textContent;
      view.content.textContent=custom.content||'';
      view.content.hidden=!custom.content;
      for(const button of view.root.querySelectorAll('[data-section-edit],[data-section-content-edit]'))button.hidden=!admin;
    }
    const printEdit=document.querySelector('[data-summary-paper-edit]');
    if(printEdit)printEdit.hidden=!admin;
  }
  function open(key,button){
    if(!admin)return;
    const dialog=$('raga-section-dialog');
    if(!dialog||typeof dialog.showModal!=='function')return;
    const view=sections.get(key), paper=key==='summary-paper';
    if(!view&&!paper)return;
    active=key;opener=button;
    $('raga-section-dialog-title').textContent=paper?'Edit A4 summary text':'Edit '+view.origTitle;
    $('raga-section-dialog-help').textContent=paper
      ?'This heading and optional notes appear on the A4 preview, PDF and printed summary. Event details, dishes, times and allergen declarations use their own fields.'
      :'Changes apply to this event only. Title, description and notes here change the screen, not the printed menu.';
    const current=overrides[key]||{};
    const defaults={title:paper?'Event Menu & Allergen Summary':view.origTitle,description:view?.origDescription||'',content:''};
    for(const field of fields){
      const input=$('raga-section-'+field);
      input.value=current[field]||'';
      input.placeholder=defaults[field];
    }
    dialog.showModal();
    $('raga-section-title').focus();
  }
  function save(values){
    if(!admin||!active)return;
    const custom=normalise({[active]:values})[active];
    if(custom)overrides[active]=custom;
    else delete overrides[active];
    refresh();
    if(active==='summary-paper')window.renderSummaryPaper?.();
    $('raga-section-dialog').close();
  }
  function init(){
    for(const root of document.querySelectorAll('[data-event-section]')){
      const title=root.querySelector('[data-section-title]');
      const description=root.querySelector('[data-section-description]')||document.createElement('p');
      if(!description.parentElement){description.className='text-xs text-slate-400';root.append(description);}
      const content=document.createElement('p');
      content.className='raga-section-note';
      root.append(content);
      sections.set(root.dataset.eventSection,{root,title,description,content,origTitle:title.textContent,origDescription:description.textContent});
    }
    const dialog=$('raga-section-dialog');
    $('raga-section-form').addEventListener('submit',event=>{
      event.preventDefault();
      save(Object.fromEntries(fields.map(field=>[field,$('raga-section-'+field).value])));
    });
    $('raga-section-reset').addEventListener('click',()=>save({}));
    $('raga-section-cancel').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{active='';opener?.focus();opener=null;});
    document.addEventListener('click',event=>{
      const button=event.target.closest?.('[data-section-edit],[data-section-content-edit],[data-summary-paper-edit]');
      if(!button||!admin)return;
      if(button.hasAttribute('data-summary-paper-edit'))return open('summary-paper',button);
      if(button.hasAttribute('data-section-edit'))return open(button.closest('[data-event-section]').dataset.eventSection,button);
      const target=$(button.dataset.sectionContentEdit);
      const first=target?.matches('input,select,textarea')?target:target?.querySelector('input,select,textarea');
      const focus=first||target;
      if(!focus)return;
      if(!first)focus.tabIndex=-1;
      const group=focus.closest('details');
      if(group)group.open=true;
      focus.focus();
      focus.scrollIntoView({block:'nearest',inline:'nearest'});
    });
    refresh();
  }
  window.RagaEventSections={
    snapshot:()=>normalise(overrides),
    restore(raw){overrides=normalise(raw);refresh();},
    get(key){return {...(overrides[key]||{})};},
    setAdmin(enabled){
      admin=!!enabled;
      if(!admin&&$('raga-section-dialog')?.open)$('raga-section-dialog').close();
      refresh();
    }
  };
  document.addEventListener('DOMContentLoaded',init);
})();
