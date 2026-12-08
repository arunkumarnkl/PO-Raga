export async function mountKitchenRequirements({host,eventId,call,active,readOnly=false,zoneFilter=''}){
 const d=host.ownerDocument,el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const status=el('p','Loading item requirements…');status.setAttribute('role','status');host.replaceChildren(status);
 const path='/api/ops/kitchen-requirements/'+encodeURIComponent(eventId);
 let data;try{data=await call(path);}catch(e){if(active())status.textContent=e.message;return;}
 if(!active())return;
 let rows=structuredClone(data.rows||[]),dirty=false,busy=false;
 const editable=data.editable&&!readOnly;
 const linkedPanel=el('div');linkedPanel.className='ops-work-grid';host.append(linkedPanel);
 const linkedStatus=el('p');linkedStatus.setAttribute('role','status');host.append(linkedStatus);
 const renderLinked=()=>{
  linkedPanel.replaceChildren();const items=(data.linked||[]).filter(x=>!zoneFilter||x.zone===zoneFilter);
  if(!items.length){linkedStatus.textContent='No saved Drinks / CCLG warehouse-unit items for this event.';return;}
  linkedStatus.textContent='Linked PO quantities · read-only. Additional quantities below are separate.';
  const t=el('table'),head=el('thead'),hr=el('tr'),body=el('tbody');
  for(const label of ['Zone','Item','Unit','PO qty','Hall allocation','Source'])hr.append(el('th',label));head.append(hr);t.append(head,body);
  for(const row of items){const tr=el('tr');tr.append(el('td',row.zone),el('td',row.name),el('td',row.unit+(row.pack>1?' × '+row.pack:'')),el('td',String(row.qty)),el('td',(row.halls||[]).map(h=>h.hall+': '+h.qty).join(' · ')||'All / unallocated'),el('td',row.source+(row.review?' · Review required':'')));body.append(tr);}linkedPanel.append(t);
 };
 renderLinked();
 let refreshing=false;
 const refreshLinked=async()=>{if(!active()||refreshing)return;refreshing=true;try{const latest=await call(path+'?linked=1');if(!active()||latest.eventId!==eventId)return;data.linked=latest.linked||[];renderLinked();}catch(e){if(active())linkedStatus.textContent='Linked PO refresh failed: '+e.message+' — last loaded quantities shown.';}finally{refreshing=false;}};
 const timer=setInterval(()=>{if(!active()){clearInterval(timer);return;}if(d.visibilityState!=='hidden')void refreshLinked();},30000);
 const refresh=el('button','↻');refresh.type='button';refresh.className='ops-floor-icon';refresh.title='Refresh linked PO items';refresh.setAttribute('aria-label','Refresh linked PO items');refresh.onclick=()=>void refreshLinked();host.append(refresh);
 const list=el('div');list.className='ops-kitchen-inline-scroll';host.append(list);let entryRow=null,entryHeaders=null;
 const actions=el('div');actions.className='ops-work-actions';host.append(actions);
 const render=()=>{
  list.replaceChildren();const t=el('table'),head=el('thead'),hr=el('tr'),body=el('tbody');
  t.className='ops-kitchen-inline-table';for(const name of ['Zone','Item','Unit','Quantity','Meal','Hall',...(editable?['Action']:[])])hr.append(el('th',name));head.append(hr);t.append(head,body);
  for(const [i,row] of rows.entries()){if(zoneFilter&&row.zone!==zoneFilter)continue;const tr=el('tr');tr.append(el('td',row.zone),el('td',row.name+(row.itemId?'':' · Custom')),el('td',row.unit));
   const qty=el('td');if(editable){const n=el('input');n.type='number';n.min='1';n.max='1000000';n.step='1';n.value=String(row.qty);n.setAttribute('aria-label',row.name+' quantity');n.oninput=()=>{row.qty=Number(n.value);dirty=true;save.disabled=busy;};qty.append(n);}else qty.textContent=String(row.qty);tr.append(qty);if(editable){const sessionCell=el('td'),hallCell=el('td'),session=el('select'),hall=el('select');session.setAttribute('aria-label',row.name+' meal');hall.setAttribute('aria-label',row.name+' hall');const options=(select,values,current)=>{select.replaceChildren();for(const [v,l] of values){const o=el('option',l);o.value=v;select.append(o);}select.value=current||'';};options(session,[['','All meals'],...data.sessions.map(x=>[x.name,x.name])],row.session);const hallOptions=()=>options(hall,[['','All halls'],...[...new Set([data.hall,...data.sessions.filter(x=>!row.session||x.name===row.session).map(x=>x.hall)].filter(Boolean))].map(h=>[h,h])],row.hall);hallOptions();session.onchange=()=>{row.session=session.value;row.hall='';hallOptions();dirty=true;save.disabled=busy;};hall.onchange=()=>{row.hall=hall.value;dirty=true;save.disabled=busy;};sessionCell.append(session);hallCell.append(hall);tr.append(sessionCell,hallCell);}else tr.append(el('td',row.session||'All'),el('td',row.hall||'All'));
   if(editable){const cell=el('td'),remove=el('button','×');remove.type='button';remove.className='ops-floor-icon';remove.title='Remove '+row.name;remove.setAttribute('aria-label',remove.title);remove.onclick=()=>{rows.splice(i,1);dirty=true;render();};cell.append(remove);tr.append(cell);}body.append(tr);}
  if(!body.children.length){const tr=el('tr'),td=el('td','No additional requirements.');td.colSpan=editable?7:6;tr.append(td);body.append(tr);}
  if(entryRow)body.append(entryRow);list.append(t);if(editable)save.disabled=busy||!dirty;
 };
 const save=el('button','Save requirements');save.type='button';
 if(editable){
  const fields=el('tr');fields.className='ops-kitchen-entry-row';entryRow=fields;const field=(name,n,cell)=>{const c=cell||el('td'),l=el('label');n.setAttribute('aria-label',name);l.append(n);c.append(l);if(!cell)fields.append(c);return n;};
  const fill=(s,items)=>{const old=s.value;s.replaceChildren();for(const [id,name] of items){const opt=el('option',name);opt.value=id;s.append(opt);}if(items.some(x=>x[0]===old))s.value=old;};
  const zone=field('Zone',el('select'));fill(zone,[['BLUE','Blue Zone'],['YELLOW','Yellow Zone']]);
  const itemCell=el('td');fields.append(itemCell);const search=field('Find item',el('input'),itemCell);search.type='search';search.placeholder='Search catalogue';
  const item=field('Item',el('select'),itemCell);
  const customName=field('Custom item name',el('input'),itemCell);customName.maxLength=160;customName.placeholder='Custom item';
  const unitCell=el('td');fields.append(unitCell);const unitDisplay=el('span','—');unitCell.append(unitDisplay);
  const customUnit=field('Custom unit',el('input'),unitCell);customUnit.maxLength=32;customUnit.value='Each';
  const qty=field('Additional quantity',el('input'));qty.type='number';qty.min='1';qty.max='1000000';qty.step='1';qty.value='1';
  const meal=field('Meal (optional)',el('select'));fill(meal,[['','All meals'],...data.sessions.map(x=>[x.name,x.name])]);
  const hall=field('Hall (optional)',el('select'));
  const refreshHall=()=>fill(hall,[['','All halls'],...[...new Set([data.hall,...data.sessions.filter(x=>!meal.value||x.name===meal.value).map(x=>x.hall)].filter(Boolean))].map(h=>[h,h])]);meal.onchange=refreshHall;refreshHall();
  const items=()=>{const q=search.value.trim().toLowerCase();fill(item,[['','Choose item'],['custom','+ Custom item'],...data.catalogue.filter(x=>x.zone===zone.value&&(!q||[x.name,x.category].join(' ').toLowerCase().includes(q))).map(x=>[x.id,x.name+' · '+x.unit])]);toggle();};
  const toggle=()=>{const custom=item.value==='custom';customName.parentElement.hidden=customUnit.parentElement.hidden=!custom;unitDisplay.hidden=custom;unitDisplay.textContent=data.catalogue.find(x=>x.id===item.value&&x.zone===zone.value)?.unit||'—';};
  zone.onchange=items;search.oninput=items;item.onchange=toggle;items();
  const add=el('button','+');add.type='button';add.className='ops-floor-icon';add.title='Add item';add.setAttribute('aria-label','Add item');const addCell=el('td');addCell.append(add);fields.append(addCell);
  add.onclick=()=>{try{if(busy||!item.value)throw Error('Select an item');const master=data.catalogue.find(x=>x.zone===zone.value&&x.id===item.value),name=master?.name||customName.value.trim(),unit=master?.unit||customUnit.value.trim(),n=Number(qty.value);if(!name||!unit||!Number.isSafeInteger(n)||n<1||n>1000000)throw Error('Enter item and positive whole quantity');const row={zone:zone.value,itemId:master?.id||'',name,unit,qty:n,session:meal.value,hall:hall.value};if(rows.some(r=>r.zone===row.zone&&(r.itemId||r.name.toLowerCase())===(row.itemId||row.name.toLowerCase())&&r.session===row.session&&r.hall===row.hall))throw Error('Already listed — edit quantity in the table');const matching=(data.linked||[]).filter(x=>x.zone===row.zone&&(x.id===row.itemId||x.name.trim().toLowerCase()===row.name.trim().toLowerCase()));if(matching.length&&!d.defaultView.confirm('This item is already on a linked PO ('+matching.map(x=>x.qty+' '+x.unit).join(', ')+'). Add only a genuinely additional requirement?'))return;rows.push(row);dirty=true;customName.value='';qty.value='1';render();status.textContent='Unsaved requirements';}catch(e){status.textContent=e.message;}};
  actions.append(save);
  save.onclick=async()=>{if(!active()||busy||!dirty)return;busy=true;save.disabled=true;fields.inert=list.inert=true;status.textContent='Saving requirements…';try{const r=await call(path,'POST',{expectedRevision:data.revision,rows});if(!active())return;data.revision=r.revision;rows=structuredClone(r.rows);dirty=false;status.textContent='Saved · Warehouse review required. Existing PO quantities unchanged.';void refreshLinked();}catch(e){if(active())status.textContent='Save failed: '+e.message;}finally{busy=false;if(active()){fields.inert=list.inert=false;render();}}};
 }
 if(editable){const section=host.closest('section'),heading=section?.querySelector(':scope > h3');if(heading){const help=el('details');help.className='ops-heading-help';const trigger=el('summary','?');trigger.setAttribute('aria-label','Kitchen requirements guidance');const content=el('div','Add catalogue or custom items. Saved requests are visible to Warehouse for review; not automatically included in packing totals.');content.className='ops-heading-help-body';help.append(trigger,content);heading.append(help);}}status.textContent=readOnly?'Additional Kitchen requests · review separately from issued PO and packing quantities.':editable?'':'Saved requirements · read-only.';
 render();
}
