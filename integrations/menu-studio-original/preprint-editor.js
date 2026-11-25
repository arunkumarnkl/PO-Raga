/* Ragasaan Menu Studio: staff pre-print dish information editor.
 * Screen-only overlay; never changes physical menu/label geometry.
 * Changes are event-local until an authenticated staff member saves the event to D1.
 */
(function(){
  'use strict';
  const names=window.RagaAllergens.names;
  let selectedUid='';
  let popup=null;
  function records(){
    return typeof eventRecords!=='undefined' && Array.isArray(eventRecords) ? eventRecords.filter(x=>x&&x.name&&x.eventUid) : [];
  }
  function create(tag,props,txt){
    const el=document.createElement(tag);
    for(const [key,value] of Object.entries(props||{})){
      if(key==='className')el.className=value;
      else if(key==='value')el.value=value;
      else el.setAttribute(key,value);
    }
    if(txt!==undefined)el.textContent=txt;
    return el;
  }
  function addRow(parent,label,input){
    const row=create('label',{className:'raga-preprint-field'});
    row.append(create('span',{},label),input);
    parent.appendChild(row);
    return input;
  }
  function checkSet(parent,caption,field,values){
    const group=create('fieldset',{className:'raga-preprint-ticks','data-raga-preprint-field':field});
    group.appendChild(create('legend',{},caption));
    const grid=create('div',{className:'raga-preprint-grid'});
    values=window.RagaAllergens.list(values);
    const opts=[...new Set([...names,...values])];
    for(const value of opts){
      const label=create('label');
      const box=create('input',{type:'checkbox',value});
      box.checked=Array.isArray(values)&&values.includes(value);
      label.append(box,document.createTextNode(' '+value));
      grid.appendChild(label);
    }
    group.append(grid);parent.appendChild(group);
  }
  function draw(){
    const items=records();
    if(!selectedUid||!items.some(x=>x.eventUid===selectedUid))selectedUid=items[0]?.eventUid||'';
    const select=popup.querySelector('#raga-preprint-dish');
    select.replaceChildren();
    for(const item of items){
      const sess=typeof eventSessions!=='undefined' ? eventSessions.find(s=>s.id===item.sessionId)?.name||'Menu' : 'Menu';
      const opt=new Option(sess+' · '+item.name,item.eventUid);select.appendChild(opt);
    }
    select.value=selectedUid;
    const target=popup.querySelector('#raga-preprint-fields');target.replaceChildren();
    const item=items.find(x=>x.eventUid===selectedUid);
    if(!item)return;
    const dietary=create('select',{id:'raga-preprint-dietary','aria-label':'Dietary classification'});
    const opts=[['','Inherit master / event default'],['none','Not specified'],['vegetarian','Vegetarian (V)'],['vegan','Vegan (VG)']];
    for(const [value,label] of opts)dietary.add(new Option(label,value));
    dietary.value=item.dietaryOverride===undefined?'':item.dietaryOverride;
    if(!opts.some(([v])=>v===dietary.value))dietary.value='';
    addRow(target,'Dietary classification',dietary);
    const inherited=window.RagasaanDietary?.resolve?.(Object.assign({},item,{dietaryOverride:''}),typeof state==='undefined'?[]:state.masterDB)||item.dietaryType||'none';
    target.appendChild(create('p',{className:'raga-preprint-note'},'Inherited classification: '+(window.RagasaanDietary?.labels?.[inherited]||'Not specified')));
    checkSet(target,'Declared allergens','allergens',item.allergens||[]);
    checkSet(target,'May contain (cross-contact)','mayContain',item.mayContain||[]);
  }
  function save(){
    const item=records().find(x=>x.eventUid===selectedUid);if(!item)return;
    const value=popup.querySelector('#raga-preprint-dietary').value;
    item.dietaryOverride=value===''?'':window.RagasaanDietary.normalize(value);
    for(const field of ['allergens','mayContain']){
      const group=popup.querySelector('[data-raga-preprint-field="'+field+'"]');
      item[field]=[...group.querySelectorAll('input:checked')].map(x=>x.value);
    }
    if(typeof onEventRecordsChanged==='function')onEventRecordsChanged();
    popup.close();
    const status=document.getElementById('raga-pdf-status');
    if(status)status.textContent='Dish information updated for this event. Save the event to Cloud Library to persist these changes in D1.';
  }
  function show(){
    if(document.body.classList.contains('ragasaan-locked'))return;
    if(!records().length){alert('Add at least one menu item before editing allergens or dietary classification.');return;}
    if(!popup)return;
    draw();
    popup.showModal();
  }
  function initialize(){
    if(document.getElementById('raga-preprint-dialog'))return;
    const style=create('style',{id:'raga-preprint-style'});
    style.textContent='.raga-preprint-dialog{border:1px solid #b8a0e4;border-radius:14px;background:#fff;color:#18233b;padding:18px;width:min(95vw,670px);max-height:88vh;overflow:auto;box-shadow:0 12px 80px #0008}.raga-preprint-dialog::backdrop{background:#111827bb}.raga-preprint-dialog h2{font-size:19px;font-weight:800;margin:0 0 8px}.raga-preprint-field{display:grid;gap:5px;margin:10px 0;font-size:13px;font-weight:700}.raga-preprint-field select{width:100%;padding:9px;border:1px solid #b7bdca;border-radius:7px;color:#192439;background:#fff}.raga-preprint-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.raga-preprint-grid label{font-size:12px;display:flex;gap:7px;align-items:center;min-width:0}.raga-preprint-ticks{border:1px solid #cbd5e1;border-radius:8px;padding:10px;margin:12px 0}.raga-preprint-ticks legend{padding:0 5px;font-weight:750}.raga-preprint-note{font-size:11px;color:#64748b;margin:5px 0}.raga-preprint-actions{display:flex;gap:9px;justify-content:end;margin-top:12px}.raga-preprint-actions button,.raga-preprint-open{border:1px solid #9c74d8;border-radius:7px;padding:6px 10px;font-weight:750;font-size:12px}.raga-preprint-actions .raga-preprint-save{background:#5f2497;color:white}@media print{#raga-preprint-dialog,.raga-preprint-open{display:none!important}}';
    document.head.appendChild(style);
    popup=create('dialog',{id:'raga-preprint-dialog',className:'raga-preprint-dialog','aria-label':'Edit dish allergens and dietary classification'});
    popup.append(create('h2',{},'Edit Dish Information'));
    popup.append(create('p',{className:'raga-preprint-note'},'Event-only allergen and dietary edits. The Master Dish Database is not changed.'));
    const select=create('select',{id:'raga-preprint-dish','aria-label':'Select menu item'});
    addRow(popup,'Menu item',select);
    const fields=create('div',{id:'raga-preprint-fields'});popup.appendChild(fields);
    const actions=create('div',{className:'raga-preprint-actions'});
    const cancel=create('button',{type:'button'},'Cancel');cancel.onclick=()=>popup.close();
    const saveBtn=create('button',{type:'button',className:'raga-preprint-save'},'Update Event Dish');saveBtn.onclick=save;
    actions.append(cancel,saveBtn);
    popup.append(actions);
    select.addEventListener('change',()=>{selectedUid=select.value;draw();});
    document.body.appendChild(popup);
    const panel=document.getElementById('raga-print-studio-preview-controls');
    if(panel){
      const button=create('button',{type:'button',className:'raga-preprint-open no-print','aria-label':'Edit event dish dietary classification and allergens before printing'},'✎ Edit Dish Allergens / V-VG');
      button.onclick=show;panel.insertBefore(button,panel.lastElementChild);
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initialize);
  else initialize();
})();
