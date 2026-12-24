export async function mountKitchenRequirements({host,eventId,call,active,readOnly=false,zoneFilter='',onSaved=null}){
 const d=host.ownerDocument,el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const status=el('p','Loading item requirements…');status.setAttribute('role','status');host.replaceChildren(status);
 const path='/api/ops/kitchen-requirements/'+encodeURIComponent(eventId);
 let data;try{data=await call(path);}catch(e){if(active())status.textContent=e.message;return;}
 if(!active())return;
 let rows=structuredClone(data.rows||[]),dirty=false,busy=false;
 const editable=data.editable&&!readOnly;
 const linkedPanel=el('div');linkedPanel.className='ops-work-grid';host.append(linkedPanel);
 const linkedStatus=el('p');linkedStatus.setAttribute('role','status');host.append(linkedStatus);
 const renderLinked=()=>{if(zoneFilter)return;
  linkedPanel.replaceChildren();const items=(data.linked||[]).filter(x=>!zoneFilter||x.zone===zoneFilter);
  if(!items.length){linkedStatus.textContent='No linked Drinks / CCLG warehouse-unit or Yellow Zone quantities for this event.';return;}
  linkedStatus.textContent='Linked Drinks / CCLG PO and Yellow Zone quantities · read-only. Additional requirements below are separate.';
  const t=el('table'),head=el('thead'),hr=el('tr'),body=el('tbody');
  for(const label of ['Zone','Item','Unit','PO qty','Hall allocation','Source'])hr.append(el('th',label));head.append(hr);t.append(head,body);
  for(const row of items){const tr=el('tr');tr.append(el('td',row.zone),el('td',row.name),el('td',row.unit+(row.pack>1?' × '+row.pack:'')),el('td',String(row.qty)),el('td',(row.halls||[]).map(h=>h.hall+': '+h.qty).join(' · ')||'All / unallocated'),el('td',row.source+(row.review?' · Review required':'')));body.append(tr);}linkedPanel.append(t);
 };
 renderLinked();
 let refreshing=false;
 const refreshLinked=async()=>{if(!active()||refreshing)return;refreshing=true;try{const latest=await call(path+'?linked=1');if(!active()||latest.eventId!==eventId)return;data.linked=latest.linked||[];renderLinked();}catch(e){if(active())linkedStatus.textContent='Linked PO refresh failed: '+e.message+' — last loaded quantities shown.';}finally{refreshing=false;}};
 const timer=setInterval(()=>{if(!active()){clearInterval(timer);return;}if(d.visibilityState!=='hidden')void refreshLinked();},30000);
 const refresh=el('button','↻');refresh.type='button';refresh.className='ops-floor-icon';refresh.title='Refresh linked PO items';refresh.setAttribute('aria-label','Refresh linked PO items');refresh.onclick=()=>void refreshLinked();if(!zoneFilter)host.append(refresh);
 const list=el('div');list.className='ops-kitchen-inline-scroll';host.append(list);let entryRow=null,entryHeaders=null;
 const actions=el('div');actions.className='ops-work-actions';host.append(actions);
 const render=()=>{
  if(zoneFilter){
   list.replaceChildren();
   for(const [index,row] of rows.entries()){
    if(row.zone!==zoneFilter)continue;
    const line=el('div');line.className='ops-work-actions';
    line.append(el('strong',row.name),el('span',row.unit));
    if(row.session||row.hall)line.append(el('small',[row.session,row.hall].filter(Boolean).join(' · ')));
    if(editable){
     const n=el('input');n.type='number';n.min='1';n.max='1000000';n.value=String(row.qty);n.setAttribute('aria-label',row.name+' additional quantity');
     n.oninput=()=>{row.qty=Number(n.value);dirty=true;save.disabled=busy;};
     const remove=el('button','×');remove.type='button';remove.setAttribute('aria-label','Remove '+row.name);remove.onclick=()=>{rows.splice(index,1);dirty=true;render();};
     line.append(n,remove);
    }else line.append(el('span',String(row.qty)));
    list.append(line);
   }
   if(entryRow)list.append(entryRow);
   if(editable)save.disabled=busy||!dirty;
   return;
  }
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
  if(zoneFilter){zone.value=zoneFilter;zone.disabled=true;}
  const itemCell=el('td');fields.append(itemCell);const search=field('Find item',el('input'),itemCell);search.type='search';search.placeholder='Search catalogue';
  const item=field('Item',el('select'),itemCell);
  const customName=field('Custom item name',el('input'),itemCell);customName.maxLength=160;customName.placeholder='Custom item';
  const unitCell=el('td');fields.append(unitCell);const unitDisplay=el('span','—');unitCell.append(unitDisplay);
  const customUnit=field('Custom unit',el('input'),unitCell);customUnit.maxLength=32;customUnit.value='Each';
  const qty=field('Additional quantity',el('input'));qty.type='number';qty.min='1';qty.max='1000000';qty.step='1';qty.value='1';
  const meal=field('Meal (optional)',el('select'));fill(meal,[['','All meals'],...data.sessions.map(x=>[x.name,x.name])]);
  const hall=field('Hall (optional)',el('select'));
  if(zoneFilter){meal.parentElement.hidden=true;hall.parentElement.hidden=true;}
  const refreshHall=()=>fill(hall,[['','All halls'],...[...new Set([data.hall,...data.sessions.filter(x=>!meal.value||x.name===meal.value).map(x=>x.hall)].filter(Boolean))].map(h=>[h,h])]);meal.onchange=refreshHall;refreshHall();
  let categoryScope='',permanent,permanentCategory;
  const items=()=>{const q=search.value.trim().toLowerCase();fill(item,[['','Choose item'],['custom','+ Custom item'],...data.catalogue.filter(x=>x.zone===zone.value&&(!categoryScope||x.category===categoryScope)&&(!q||[x.name,x.category].join(' ').toLowerCase().includes(q))).map(x=>[x.id,x.name+' · '+x.unit])]);toggle();};
  const toggle=()=>{const custom=item.value==='custom';if(permanent)permanent.hidden=!custom;customName.parentElement.hidden=customUnit.parentElement.hidden=!custom;unitDisplay.hidden=custom;unitDisplay.textContent=data.catalogue.find(x=>x.id===item.value&&x.zone===zone.value)?.unit||'—';};
  zone.onchange=items;search.oninput=()=>{categoryScope='';items();};item.onchange=toggle;items();
  const add=el('button','+');add.type='button';add.className='ops-floor-icon';add.title='Add item';add.setAttribute('aria-label','Add item');const addCell=el('td');addCell.append(add);fields.append(addCell);
  add.onclick=()=>{try{if(busy||!item.value)throw Error('Select an item');const master=data.catalogue.find(x=>x.zone===zone.value&&x.id===item.value),name=master?.name||customName.value.trim(),unit=master?.unit||customUnit.value.trim(),n=Number(qty.value);if(!name||!unit||!Number.isSafeInteger(n)||n<1||n>1000000)throw Error('Enter item and positive whole quantity');const row={...(zoneFilter&&!master?{eventOnly:true}:{}),zone:zone.value,itemId:master?.id||'',name,unit,qty:n,session:meal.value,hall:hall.value};if(rows.some(r=>r.zone===row.zone&&(r.itemId||r.name.toLowerCase())===(row.itemId||row.name.toLowerCase())&&r.session===row.session&&r.hall===row.hall))throw Error('Already listed — edit quantity in the table');const matching=(data.linked||[]).filter(x=>x.zone===row.zone&&(x.id===row.itemId||x.name.trim().toLowerCase()===row.name.trim().toLowerCase()));if(matching.length&&!d.defaultView.confirm('This item is already on a linked PO ('+matching.map(x=>x.qty+' '+x.unit).join(', ')+'). Add only a genuinely additional requirement?'))return;rows.push(row);dirty=true;customName.value='';qty.value='1';render();status.textContent='Unsaved requirements';}catch(e){status.textContent=e.message;}};
  if(zoneFilter){
   const line=el('div');line.className='ops-work-actions';
   line.append(...itemCell.children,...unitCell.children,qty,add);entryRow=line;
   add.textContent='+ Add to event';add.className='secondary';
   if(data.canCreatePermanent){
    permanent=el('span');permanent.hidden=true;
    const category=el('select'),create=el('button','Save permanently');
    permanentCategory=category;category.setAttribute('aria-label','Permanent item category');
    const categories=zoneFilter==='YELLOW'?['Warehouse CCLG & service equipment','Tea, coffee & creams','Canapé & Service Accessories','Glassware']:['Unit List',...new Set(data.catalogue.filter(i=>i.zone==='BLUE'&&i.category!=='Unit List').map(i=>i.category))];
    fill(category,categories.map(v=>[v,v]));create.type='button';
    create.onclick=async()=>{
     const name=customName.value.trim(),unit=customUnit.value.trim();
     if(!name||name.length>150||!unit||/\bgarnish(?:es)?\b/i.test(name)){status.textContent='Enter a valid packing item and unit.';return;}
     if(data.catalogue.some(i=>i.zone===zoneFilter&&i.name.trim().toLowerCase()===name.toLowerCase())){status.textContent='Already listed. Select the existing item.';return;}
     if(busy||dirty){status.textContent='Save event changes first.';return;}
     busy=true;list.inert=true;
     try{
      const payload={name,unit,category:category.value};
      const result=zoneFilter==='BLUE'?await call('/api/admin/extra-records','POST',{...payload,scope:'Permanent',recordType:'Blue Zone',destination:'blue-packing'}):await call('/api/ops/yellow/item','POST',payload);
      if(!active())return;
      const id=result.itemId||result.id;
      data.catalogue.push({...payload,id,zone:zoneFilter});search.value='';items();item.value=id;toggle();
      status.textContent='Catalogue item saved. Add a quantity only if needed for this event.';
     }catch(e){if(active())status.textContent=e.message;}finally{busy=false;list.inert=false;}
    };
    permanent.append(category,create);line.append(permanent);
   }
   host.selectDispatchCategory=label=>{
    // One existing editor moves between category rows; never duplicate its unsaved state.
    // Preserve partially entered choices; otherwise narrow the catalogue to this category.
    if(!item.value&&!customName.value.trim()){
     categoryScope=data.catalogue.some(x=>x.zone===zoneFilter&&x.category===label)?label:'';
     search.value='';items();
     if(permanentCategory&&[...permanentCategory.options].some(o=>o.value===label))permanentCategory.value=label;
    }
    search.focus();
   };
   if(host.dataset.dispatchCategory)host.selectDispatchCategory(host.dataset.dispatchCategory);
  }
  actions.append(save);
  save.onclick=async()=>{if(!active()||busy||!dirty)return;busy=true;save.disabled=true;if(zoneFilter&&rows.some(r=>r.zone===zoneFilter&&(!Number.isSafeInteger(r.qty)||r.qty<1||r.qty>1000000))){busy=false;save.disabled=false;status.textContent='Enter positive whole quantities.';return;}fields.inert=list.inert=true;status.textContent='Saving requirements…';try{const r=await call(path,'POST',{expectedRevision:data.revision,rows});if(!active())return;data.revision=r.revision;rows=structuredClone(r.rows);dirty=false;if(typeof BroadcastChannel==='function'){const c=new BroadcastChannel('ragasaan-workspace-updates');c.postMessage('warehouse-requirements-saved');c.close();}status.textContent='Saved · Warehouse review required. Existing PO quantities unchanged.';if(zoneFilter&&onSaved){try{await onSaved();}catch{if(active())status.textContent='Saved. Refresh to reload packing quantities.';}}else void refreshLinked();}catch(e){if(active())status.textContent='Save failed: '+e.message;}finally{busy=false;if(active()){fields.inert=list.inert=false;render();}}};
 }
 if(editable&&!zoneFilter){const section=host.closest('section'),heading=section?.querySelector(':scope > h3');if(heading){const help=el('details');help.className='ops-heading-help';const trigger=el('summary','?');trigger.setAttribute('aria-label','Kitchen requirements guidance');const content=el('div','Add catalogue or custom items. Saved items assigned to Blue or Yellow Zone appear in the weekly packing totals. Unassigned items require review.');content.className='ops-heading-help-body';help.append(trigger,content);heading.append(help);}}status.textContent=readOnly?'Additional Kitchen requests · review separately from issued PO and packing quantities.':editable?'':'Saved requirements · read-only.';
 render();
}


// Office entry uses the existing revisioned requirements record, not a second
// store. The catalogue supplies the zone and unit; historical meal allocations
// remain intact even though the compact editor does not expose a meal column.
export async function mountOfficeRequirements({host,eventId,call,active,readOnly=false}){
 const d=host.ownerDocument,el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const path='/api/ops/kitchen-requirements/'+encodeURIComponent(eventId);
 const status=el('p','Loading additional requirements…');status.className='ops-work-note';status.setAttribute('role','status');host.replaceChildren(status);
 let data,rows=[],dirty=false,busy=false;
 const notify=()=>{if(typeof BroadcastChannel==="function"){const c=new BroadcastChannel("ragasaan-workspace-updates");c.postMessage("warehouse-requirements-saved");c.close();}};
 host.saveRequirementsIfDirty=async()=>{if(!data)throw Error('Additional requirements have not loaded. Refresh before saving.');};
 try{data=await call(path);}catch(e){if(active())status.textContent=e.message;return;}
 if(!active())return;
 rows=structuredClone(data.rows||[]);const editable=data.editable&&!readOnly;
 const grid=el('div');grid.className='ops-office-items';host.append(grid);
 const table=el('table'),head=el('thead'),header=el('tr'),body=el('tbody');table.className='ops-office-items-table';for(const label of ['Item','Unit','Qty','Hall',...(editable?['']:[])])header.append(el('th',label));head.append(header);table.append(head,body);grid.append(table);
 const cell=(tr,node)=>{const td=el('td');if(typeof node==='string')td.textContent=node;else td.append(node);tr.append(td);return td;};
 const selectHall=(value,session='')=>{const select=el('select');select.setAttribute('aria-label','Hall');const halls=[...new Set([data.hall,...(data.sessions||[]).filter(s=>!session||s.name===session).map(s=>s.hall)].filter(Boolean))];for(const h of ['',...halls,...(value&&!halls.includes(value)?[value]:[])]){const o=el('option',h||'All halls');o.value=h;select.append(o);}select.value=value||'';return select;};
 const qtyInput=value=>{const n=el('input');n.type='number';n.min='1';n.max='1000000';n.step='1';n.value=String(value);n.setAttribute('aria-label','Quantity');return n;};
 const mark=()=>{dirty=true;status.textContent='Unsaved additional requirements · use Sync & Save.';};
 const norm=v=>String(v||'').trim().toLowerCase().replace(/\s+/g,' ');
 // ID first, then exact name for older PO records with different stock IDs.
 // Never add these linked quantities to the editable additional amount.
 const linkedFor=item=>(data.linked||[]).filter(x=>(x.id&&x.id===(item.id||item.itemId))||norm(x.name)===norm(item.name));
 const linkedText=item=>linkedFor(item).map(x=>x.source+': '+x.qty+' '+x.unit).join(' · ');
 const decorate=(node,item)=>{const text=linkedText(item);if(text){const linked=el('small',text);linked.className='ops-work-note';node.append(linked);}};
 let entry=null,selection=null,search=null,unit=null,quantity=null,hall=null,suggestions=null;
 const render=()=>{body.replaceChildren();for(const row of rows){const tr=el('tr'),name=el('div',row.name);if(row.zone==='REVIEW'||!row.itemId){const warning=el('small',row.zone==='REVIEW'?'Choose preparation zone':'Custom · '+row.zone+' Zone');warning.className='ops-office-review';name.append(warning);}if(row.session){const prior=el('small','Existing allocation: '+row.session);prior.className='ops-work-note';name.append(prior);}decorate(name,row);
   if(editable&&!row.itemId){
    const zone=el('select');zone.setAttribute('aria-label',row.name+' preparation zone');
    for(const z of ['REVIEW','BLUE','YELLOW']){const o=el('option',z==='REVIEW'?'Unassigned':z+' Zone');o.value=z;zone.append(o);}
    zone.value=row.zone;zone.onchange=()=>{row.zone=zone.value;mark();render();};name.append(zone);
   }
   cell(tr,name);cell(tr,row.unit);
  if(editable){const qty=qtyInput(row.qty),h=selectHall(row.hall,row.session);qty.oninput=()=>{row.qty=Number(qty.value);mark();};h.onchange=()=>{row.hall=h.value;mark();};cell(tr,qty);cell(tr,h);const remove=el('button','×');remove.type='button';remove.setAttribute('aria-label','Remove '+row.name);remove.title='Remove item';remove.onclick=()=>{if(!d.defaultView.confirm('Remove '+row.name+' from additional requirements?'))return;rows=rows.filter(r=>r!==row);mark();render();};cell(tr,remove);}else{cell(tr,String(row.qty));cell(tr,row.hall||'All halls');}body.append(tr);}
  if(entry)body.append(entry);else if(!rows.length){const tr=el('tr'),td=cell(tr,'No additional requirements.');td.colSpan=4;body.append(tr);}
 };
 if(editable){
  entry=el('tr');entry.className='ops-office-entry';const picker=el('div');picker.className='ops-office-combobox';search=el('input');search.type='search';search.placeholder='Search / add item…';search.setAttribute('aria-label','Search item catalogue');search.setAttribute('autocomplete','off');suggestions=el('div');suggestions.className='ops-office-suggestions';suggestions.hidden=true;picker.append(search,suggestions);cell(entry,picker);
  unit=el('input');unit.setAttribute('aria-label','Unit');unit.maxLength=32;unit.readOnly=true;unit.placeholder='Auto';cell(entry,unit);quantity=qtyInput(1);cell(entry,quantity);const halls=[...new Set([data.hall,...(data.sessions||[]).map(s=>s.hall)].filter(Boolean))];hall=selectHall(halls.length===1?halls[0]:'');cell(entry,hall);
  const hide=()=>{suggestions.hidden=true;search.setAttribute('aria-expanded','false');};
  const pick=item=>{selection=item;search.value=item.name;unit.value=item.unit||'';unit.readOnly=!!item.id;hide();quantity.focus();};
  const find=()=>{selection=null;unit.value='';unit.readOnly=true;const q=search.value.trim().toLowerCase();suggestions.replaceChildren();for(const item of (data.catalogue||[]).filter(x=>!q||[x.name,x.category,x.unit].join(' ').toLowerCase().includes(q)).slice(0,30)){const option=el('button',item.name+' · '+item.unit+' · '+(item.zone==='YELLOW'?'Yellow Zone':'Blue Zone / Drinks'));option.type='button';decorate(option,item);option.onclick=()=>pick(item);suggestions.append(option);}if(q&&!(data.catalogue||[]).some(x=>x.name.trim().toLowerCase()===q)){for(const z of ['BLUE','YELLOW','REVIEW']){
    const option=el('button','+ '+search.value.trim()+' · '+(z==='REVIEW'?'Unassigned':z+' Zone'));
    option.type='button';option.onclick=()=>pick({id:'',name:search.value.trim(),zone:z,unit:'Each'});suggestions.append(option);
   }}suggestions.hidden=!suggestions.childElementCount;search.setAttribute('aria-expanded',String(!suggestions.hidden));};
  search.onfocus=()=>{if(!selection)find();};search.oninput=find;picker.addEventListener('focusout',e=>{if(!picker.contains(e.relatedTarget))hide();});search.onkeydown=e=>{if(e.key==='Escape'){hide();e.preventDefault();}if(e.key==='ArrowDown'&&!suggestions.hidden){suggestions.querySelector('button')?.focus();e.preventDefault();}if(e.key==='Enter'){suggestions.querySelector('button')?.click();e.preventDefault();}};
  const add=el('button','+');add.type='button';add.title='Add additional item';add.setAttribute('aria-label',add.title);cell(entry,add);
  add.onclick=()=>{try{if(busy||!selection)throw Error('Choose an item from the search results.');const qty=Number(quantity.value),name=selection.name.trim(),u=unit.value.trim();if(!name||!u||!Number.isSafeInteger(qty)||qty<1||qty>1000000)throw Error('Enter a valid unit and whole positive quantity.');if(name.length>160)throw Error('Item name is too long.');const row={zone:selection.zone,itemId:selection.id||'',name,unit:u,qty,session:'',hall:hall.value};const duplicate=rows.find(r=>r.zone===row.zone&&(r.itemId||r.name.toLowerCase())===(row.itemId||row.name.toLowerCase())&&r.session===row.session&&r.hall===row.hall);if(duplicate)throw Error('Already listed — edit its quantity.');const linked=linkedFor(row);if(linked.length&&!d.defaultView.confirm('Existing allocation: '+linkedText(row)+'. Add only the additional requirement?'))return;rows.push(row);selection=null;search.value='';unit.value='';unit.readOnly=true;quantity.value='1';hide();mark();render();}catch(e){status.textContent=e.message;}};
 }
 host.saveRequirementsIfDirty=async()=>{
  if(!active())throw Error('Additional requirements editor is unavailable.');
  if(!editable||!dirty)return true;if(busy)throw Error('Additional requirements are being saved.');
  if(rows.some(r=>!Number.isSafeInteger(r.qty)||r.qty<1||r.qty>1000000))throw Error('Check additional item quantities before saving.');
  busy=true;grid.inert=true;
  try{const saved=await call(path,'POST',{expectedRevision:data.revision,rows});if(!active())throw Error('Event changed during requirements save. Reopen the event.');data.revision=saved.revision;rows=structuredClone(saved.rows);dirty=false;notify();status.textContent='Requirements saved · Warehouse review required.';render();return true;}
  catch(e){if(active())status.textContent='Requirements not saved: '+e.message;throw e;}
  finally{busy=false;grid.inert=false;}
 };
 status.textContent=editable?'Search the shared product catalogue. Existing Drinks / CCLG PO and Yellow Zone quantities are shown; enter additional quantities only.':'Saved additional requirements · read-only.';
 render();
}
