// This self-contained function also runs in the nonce-protected tasting calendar.
export function eventSearch(select,events){
 const clean=v=>String(v??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const join=(...values)=>[...new Set(values.filter(Boolean))].join(' · ');
 const formatter=new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"});

 const rows=select?[]:events.map(e=>{
  const [y,m,d]=String(e.date||'').slice(0,10).split('-');
  const date=d?[d,m,y].join('/'):'';
  const stamp=Date.parse([y,m,d].join('-')+'T12:00Z');
  const uk=Number.isFinite(stamp)?formatter.format(stamp):'';
  const names=[e.brideName,e.groomName].filter(Boolean).join(' & ');
  const title=join(e.reference||e.bookingCode||e.no,e.number,date,e.venue);
  const detail=join(names,e.title,e.exception?'Director approved':'');
  const ref=clean(join(e.reference,e.no,e.bookingCode,e.number,e.importRef,e.shortCode));
  const hay=clean(join(title,detail,ref,e.eventType,e.client,e.planner,e.optionLabel,uk,date.replaceAll('/',''),d&&[+d,+m,y].join('/'),e.date));
  return {key:e.key??e.id,line:join(e.reference||e.bookingCode||e.no||e.number,date,e.venue,names||e.title||e.client,e.exception?"Director approved":""),title,detail,ref,exact:[e.reference,e.no,e.bookingCode,e.number,e.importRef,e.shortCode].filter(Boolean).map(clean),hay,compact:join(e.reference,e.no,e.bookingCode,e.number,e.importRef,e.shortCode,e.brideName,e.groomName,e.venue).split(' · ').map(v=>clean(v).replaceAll(' ','')).join(' ')};
 });
 const find=term=>{
  const query=clean(term),words=clean(String(term).replace(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/g,(_,day,month,year)=>day.padStart(2,'0')+month.padStart(2,'0')+year)).split(' ');
  const hits=rows.filter(r=>words.every(w=>r.hay.includes(w)||r.compact.includes(w)));
  if(query)hits.sort((a,b)=>Number(b.exact.includes(query))-Number(a.exact.includes(query)));
  return hits
 };
 if(!select)return find;
 const make=(tag,cls)=>{const n=document.createElement(tag);n.className=cls;return n};
 const box=make('div','eventSearch'),q=make('input','eventQuery'),results=make('div','eventResults'),status=make('small','eventCount');
 const parent=select.closest('label')||select;
 parent.before(box);box.append(parent,status,results);
 select.before(q);select.hidden=true;
 const id='event-list-'+(eventSearch.serial=(eventSearch.serial||0)+1);
 results.id=id;results.role='listbox';status.role='status';
 q.type='search';q.autocomplete='off';q.role='combobox';
 q.placeholder='Ref, venue, date, bride or groom';
 q.setAttribute('aria-label',select.getAttribute('aria-label')||'Search events by reference, venue, date, bride or groom');
 q.setAttribute('aria-autocomplete','list');q.setAttribute('aria-controls',id);
 let focus=-1,records,index;
 const valid=o=>o&&!o.matches(':disabled')&&!o.hidden&&!o.closest('optgroup[hidden]');
 function sync(){
  const o=select.selectedOptions[0];
  q.disabled=select.matches(':disabled');
  const e=o&&records.get(o.value);
  q.value=e?eventSearch(null,[e])('')[0].line||o.textContent:o?.textContent||'';
  q.title=q.value;q.scrollLeft=0;
 }
 function close(){
  results.hidden=true;status.textContent='';results.replaceChildren();
  q.setAttribute('aria-expanded','false');q.removeAttribute('aria-activedescendant');sync();
 }
 box.refreshEvents=source=>{
  records=new Map(source.map(e=>[String(e.key??e.id),e]));index=null;close();
 };
 box.refreshEvents(events);
 function render(){
  if(q.disabled)return;
  if(results.hidden&&q.value===q.title)q.value='';
  if(!index){
   const choices=[];
   for(const o of select.options){
    if(!valid(o))continue;
    const e=records.get(o.value);
    choices.push({...e,key:o.value,optionLabel:o.textContent,...(!e?{title:o.textContent}:{})});
   }
   index=eventSearch(null,choices);
  }
  const hits=index(q.value);
  q.setAttribute('aria-expanded','true');q.removeAttribute('aria-activedescendant');
  focus=-1;results.hidden=false;results.replaceChildren();
  status.textContent=hits.length>30?'First 30 of '+hits.length+' · refine your search':hits.length?'':'No matches · try another name, date or reference';
  for(const r of hits.slice(0,30)){
   const b=make('button','eventChoice');
   b.type='button';b.tabIndex=-1;b.role='option';b.id=id+'-'+results.children.length;
   b.textContent=b.title=r.line;b.setAttribute('aria-selected',String(select.value===r.key));
   b.onmousedown=e=>e.preventDefault();
   b.onclick=()=>{
    if(select.matches(':disabled')||!Array.from(select.options).some(o=>o.value===r.key&&valid(o)))return close();
    select.value=r.key;close();
    select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}));
    sync();
   };
   results.append(b);
  }
 }
 q.addEventListener('change',e=>e.stopPropagation());
 q.oninput=e=>{e.stopPropagation();render()};q.onfocus=render;q.onclick=()=>{if(results.hidden)render()};
 q.onkeydown=e=>{
  if(e.key==='Escape'&&!results.hidden){e.preventDefault();e.stopPropagation();close();return}
  if(!['ArrowUp','ArrowDown','Enter'].includes(e.key))return;
  e.preventDefault();if(results.hidden){render();if(e.key==='Enter')return}
  const buttons=results.children;if(!buttons.length)return;
  if(e.key==='Enter'){buttons[Math.max(focus,0)].click();return}
  focus=focus<0?(e.key==='ArrowUp'?buttons.length-1:0):(focus+(e.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length;
  for(const b of buttons)b.classList.toggle('picked',b===buttons[focus]);
  q.setAttribute('aria-activedescendant',buttons[focus].id);
  buttons[focus].scrollIntoView({block:'nearest',inline:'nearest'});
 };
 box.onfocusout=e=>{if(!box.contains(e.relatedTarget))close()};
 select.addEventListener('change',close);
 select.form?.addEventListener('reset',()=>queueMicrotask(close));
 new MutationObserver(()=>{index=null;close()}).observe(select,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','hidden','selected','value']});
}

export function mountEventSelector(select,events){
 if(!select?.options||select.multiple)return;
 const existing=select.closest('.eventSearch');
 if(existing)existing.refreshEvents(events);
 else eventSearch(select,events);
}
