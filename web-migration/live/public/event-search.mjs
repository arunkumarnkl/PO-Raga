// This self-contained function also runs in the nonce-protected tasting calendar.
export function eventSearch(select,events){
 const clean=v=>String(v??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const join=(...values)=>[...new Set(values.filter(Boolean))].join(' · ');
 const formatter=new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"});
 const dynamic=typeof events==="function";
 const rows=dynamic?[]:events.map(e=>{
  const [y,m,d]=String(e.date||'').slice(0,10).split('-');
  const date=d?[d,m,y].join('/'):'';
  const stamp=Date.parse([y,m,d].join('-')+'T12:00Z');
  const uk=Number.isFinite(stamp)?formatter.format(stamp):'';
  const names=[e.brideName,e.groomName].filter(Boolean).join(' & ');
  const title=join(e.reference||e.bookingCode||e.no,e.number,date,e.venue);
  const detail=join(names,e.title,e.exception?'Director approved':'');
  const ref=clean(join(e.reference,e.no,e.bookingCode,e.number,e.importRef,e.shortCode));
  const hay=clean(join(title,detail,ref,e.eventType,e.client,e.planner,e.optionLabel,uk,date.replaceAll('/',''),d&&[+d,+m,y].join('/'),e.date));
  return {key:e.key||e.id,title,detail,ref,exact:[e.reference,e.no,e.bookingCode,e.number,e.importRef,e.shortCode].filter(Boolean).map(clean),hay,compact:join(e.reference,e.no,e.bookingCode,e.number,e.importRef,e.shortCode,e.brideName,e.groomName,e.venue).split(' · ').map(v=>clean(v).replaceAll(' ','')).join(' ')};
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
 parent.before(box);box.append(q,status,results,parent);
 q.type='search';q.autocomplete='off';q.placeholder='Ref, venue, date, bride or groom';
 q.setAttribute('aria-label','Search events by reference, venue, date, bride or groom');
 status.role='status';results.hidden=true;
 const labels=new Map(rows.map(r=>[r.key,join(r.title,r.detail)]));
 if(!dynamic)for(const opt of select.options)if(labels.has(opt.value))opt.textContent=labels.get(opt.value);
 const close=()=>{results.hidden=true;status.textContent='';q.value='';results.replaceChildren()};
 let focus=-1;
 function render(){
  const hits=dynamic?events()(q.value):find(q.value);
  focus=-1;results.hidden=false;results.replaceChildren();
  status.textContent=hits.length?(hits.length>30?'First 30 of '+hits.length+' · refine your search':hits.length+' match'+(hits.length===1?'':'es')):'No matches · try another name, date or reference';
  for(const r of hits.slice(0,30)){
   const b=make('button','eventChoice'),sub=make('small','');
   b.type='button';b.textContent=r.title||r.detail;sub.textContent=r.title?r.detail:'';b.append(sub);
   b.onmousedown=e=>e.preventDefault();
   b.onclick=()=>{if(dynamic&&!events.valid(r.key))return close();close();select.value=r.key;select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}));select.focus({preventScroll:true})};
   results.append(b);
  }
 }
 q.addEventListener('change',e=>e.stopPropagation());
 q.oninput=e=>{e.stopPropagation();render()};q.onfocus=render;q.onclick=render;
 q.onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();close();return}
  if(!['ArrowUp','ArrowDown','Enter'].includes(e.key))return;
  e.preventDefault();if(results.hidden)render();
  const buttons=results.children;if(!buttons.length)return;
  if(e.key==='Enter'){buttons[Math.max(focus,0)].click();return}
  focus=focus<0?(e.key==='ArrowUp'?buttons.length-1:0):(focus+(e.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length;
  for(const b of buttons)b.classList.toggle('picked',b===buttons[focus]);
  buttons[focus].scrollIntoView({block:'nearest'});
 };
 box.onfocusout=e=>{if(e.relatedTarget&&!box.contains(e.relatedTarget))close()};
 select.addEventListener('focus',close);
}

/** Keep the original select and its handlers as the sole source of valid choices. */
export function mountEventSelector(select,events){
 if(!select?.options||select.multiple)return;
 const existing=select.closest('.eventSearch');
 if(existing){existing.refreshEvents?.(events);return}
 const eligible=o=>!o.matches(':disabled')&&!o.hidden&&!o.closest('optgroup[hidden]');
 let index;
 const refresh=source=>{
  const records=new Map(source.map(e=>[String(e.id),e]));
  const allowed=[];
  for(const o of select.options){
   const e=records.get(o.value);
   if(!e||!o.value||!eligible(o))continue;
   allowed.push({...e,key:o.value,reference:e.bookingCode||e.no||o.textContent,number:e.no,optionLabel:o.textContent});
  }
  let find;index=()=>find??=eventSearch(null,allowed);
  const box=select.closest('.eventSearch');
  const input=box.querySelector('.eventQuery');
  input.hidden=input.disabled=!allowed.length||select.matches(':disabled');
 };
 const current=()=>index();
 current.valid=key=>!select.matches(':disabled')&&Array.from(select.options).some(o=>o.value===key&&eligible(o));
 eventSearch(select,current);
 const box=select.closest('.eventSearch');
 box.refreshEvents=refresh;
 refresh(events);
}
