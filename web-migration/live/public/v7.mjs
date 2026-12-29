// Shared compact controls. Drafts are local until a revision-checked save succeeds.
function node(parent,tag,text='',cls=''){
 const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;parent.append(n);return n
}
function control(p,label,value,choices){
 const e=node(p,choices?'select':'input');e.setAttribute('aria-label',label);
 if(choices)for(const c of choices){const [key,title]=Array.isArray(c)?c:[c,c==='Planner'?'Co-Ordinator':c];e.add(new Option(title||'Not set',key))}
 e.value=value??'';return e
}
function act(p,title,run){
 const b=node(p,'button',title);b.type='button';b.onclick=async()=>{b.disabled=true;try{await run()}catch(e){alert(e.message)}finally{b.disabled=false}};return b
}
function num(p,label,v,integer=false){
 const e=control(p,label,v);e.type='number';e.min=0;e.step=integer?1:0.01;if(integer)e.max=10000;return e
}
function tick(p,label){const e=control(p,label,'');e.type='checkbox';return e}
export function teamGrid({wrap,head,body,m,cols,labels,roles,modes,save}){
 const toolbar=document.createElement('div');toolbar.className='v7tools';wrap.before(toolbar);wrap.classList.add('v7grid');
 const pending=new Map(),visible=new Map(),types={team_role:['',...roles],team_status:['Active','Inactive'],communication_mode:modes};
 const master=document.createElement('th');head.prepend(master);const all=tick(master,'Select visible people'),count=node(toolbar,'strong');
 const field=control(toolbar,'Batch field','team_role',[['team_role','Role'],['team_status','Status'],['communication_mode','Contact via']]);
 const slot=node(toolbar,'span');let value;
 field.onchange=()=>{slot.replaceChildren();value=control(slot,'New value',types[field.value][0],types[field.value])};field.onchange();
 const selected=()=>[...visible.values()].filter(r=>r.check.checked);
 function update(){count.textContent=selected().length+' selected · '+pending.size+' edited';all.checked=visible.size>0&&selected().length===visible.size;all.indeterminate=!!selected().length&&!all.checked}
 all.onchange=()=>{for(const r of visible.values())r.check.checked=all.checked;update()};
 act(toolbar,'Apply to selected',()=>{if(!selected().length)throw Error('Select people first.');for(const r of selected()){const c=r.inputs.get(field.value);c.value=value.value;c.oninput()}});
 act(toolbar,'Save changes',async()=>{
  if(!pending.size)throw Error('No changes to save.');
  if(pending.size>50)throw Error('Save up to 50 changes at a time.');
  if(!confirm('Save '+pending.size+' team records? Login permissions are managed separately.'))return;
  const ops=[...pending].map(([index,changes])=>({index:index+m.rowStart,operation:'patch',changes:{...changes}}));
  toolbar.inert=wrap.inert=true;try{await save(ops);pending.clear()}finally{toolbar.inert=wrap.inert=false}
 }).className='primary';
 act(toolbar,'Undo edits',()=>{if(pending.size&&!confirm('Discard all pending team edits?'))return;pending.clear();for(const r of visible.values())for(const c of r.inputs.values()){c.value=c.dataset.original;c.oninput()}update()});
 return {reset(){visible.clear();update()},row(tr,row,i,edit){
  const first=document.createElement('td');tr.prepend(first);const check=tick(first,'Select '+row[m.headers.indexOf('name')]),inputs=new Map();visible.set(i,{check,inputs});check.onchange=update;
  cols.forEach((k,j)=>{
   if(!['name','phone','whatsapp','email','team_role','team_status','communication_mode'].includes(k))return;
   const td=tr.cells[j+1],raw=row[m.headers.indexOf(k)]??'',before=String(raw||({team_status:'Active',communication_mode:'Email'}[k]||''));
   const link=k==='whatsapp'?td.querySelector('a'):null;td.replaceChildren();
   const e=control(td,labels[k],pending.get(i)?.[k]??before,types[k]);inputs.set(k,e);e.dataset.original=before;
   if(link){link.textContent='↗';link.title='Open WhatsApp';td.append(link)}
   e.oninput=()=>{const draft=pending.get(i)||{};if(e.value!==before)draft[k]=e.value;else delete draft[k];if(Object.keys(draft).length)pending.set(i,draft);else pending.delete(i);td.classList.toggle('v7dirty',e.value!==before);update()};
   e.onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();tr.nextElementSibling?.nextElementSibling?.cells[j+1]?.querySelector('input,select')?.focus()}};
   td.classList.toggle('v7dirty',e.value!==before)
  });
  edit.textContent='More';edit.title='Additional fields, consent and removal';update()
 }}
}
const cash=x=>(x/100).toLocaleString('en-GB',{style:'currency',currency:'GBP'});
export async function approvalProfile(root,api,target,title,initial=0){
 const form=node(root,'div','','v7box');node(form,'h3','Discount approvals · '+title);
 const p=await api('reviewPolicy',target),fields=node(form,'div','','v7fields');
 const box=k=>node(fields,'label',k);
 const mode=control(box('Review workflow'),'Review workflow',p.mode||(target.booking?'inherit':'direct'),[...(target.booking?[['inherit','Venue default']]:[]),['direct','Director directly'],['staged','Staged review']]);
 const low=num(box('Sales review up to %'),'Sales threshold',(p.low??300)/100),high=num(box('GM review up to %'),'GM threshold',(p.high??800)/100);
 const quote=num(box('Last issued total £'),'Issued total',initial/100),discount=num(box('Requested discount %'),'Discount',6),down=control(box('Package change'),'Package change','same',[['same','Unchanged'],['down','Downgrade']]);
 const message=node(form,'p','','v7notice');
 const draw=()=>{
  const a=+low.value,b=+high.value,d=+discount.value,base=Math.round(+quote.value*100),save=Math.round(base*d/100);
  low.disabled=high.disabled=mode.value!=='staged';
  const valid=low.value!==''&&high.value!==''&&a>=0&&a<=b&&b<=100&&low.checkValidity()&&high.checkValidity();
  const step=down.value==='down'?'':mode.value==='inherit'?'Venue default → ':mode.value!=='staged'||d>b?'':d<=a?'Sales review → ':'GM review → ';
  message.textContent=!valid?'Check approval thresholds.':d<0||d>100||base<0?'Check the proposed values.':cash(base-save)+' · Saving '+cash(save)+' · '+(d||down.value==='down'?step+'Director approval required':'No reduction');
  return valid
 };
 form.oninput=draw;draw();
 node(form,'small','Review routing is advisory. Only the Director can approve a discount or downgrade. Simulator values do not change the quote.');
 act(form,'Save approval profile',async()=>{if(!draw())throw Error('Check the limits.');const r=await api('saveReviewPolicy',{...target,rev:p.rev,mode:mode.value,low:Math.round(+low.value*100),high:Math.round(+high.value*100)});p.rev=r.rev;message.textContent='Approval profile saved.'}).className='primary'
}
export async function venueGrid(root,api,open,settings){
 const host=node(root,'section','','v7box'),loaded=await api('allVenueRates',{}),data=loaded.venues.filter(v=>!v.archived);
 const title=node(host,'h3','Pricing library · '+data.length+' venues');
 const bar=node(host,'div','','v7tools'),search=control(bar,'Filter venues','');search.placeholder='Search name or code';
 const count=node(bar,'strong'),drafts=data.map(v=>({...structuredClone(v),capacity:v.capacity??v.sittingCapacity??'',library:structuredClone(v.library||[]),bands:[...(v.bands||[])],mode:v.mode||'guest'}));
 const picked=new Set(),dirty=new Set();
 const wrap=node(host,'div','','v7grid'),table=node(wrap,'table'),info=node(host,'p','','v7notice');
 const shown=()=>drafts.filter(v=>(v.code+' '+v.venue).toLowerCase().includes(search.value.toLowerCase()));
 const keys=['standingCapacity','sittingCapacity','capacity'],labels=['Standing','Seated','Price limit'];
 const field=control(bar,'Batch field','capacity',keys.map((k,i)=>[k,labels[i]])),amount=num(bar,'Batch capacity','',true);amount.placeholder='Capacity';
 function change(v){dirty.add(v);count.textContent=picked.size+' selected · '+dirty.size+' edited'}
 function setCap(v,k,n){v[k]=n;if(k==='sittingCapacity'&&(!v.rev||!v.capacity))v.capacity=n;change(v)}
 act(bar,'Apply to selected',()=>{if(!picked.size||!amount.checkValidity()||+amount.value<1)throw Error('Select venues and enter a capacity.');for(const v of picked)setCap(v,field.value,+amount.value);draw()});
 const source=control(bar,'Copy from','',[['','Copy rates from…'],...data.filter(v=>v.rev).map(v=>[v.venueId,v.venue])]);
 act(bar,'Copy to selected',()=>{
  const from=data.find(v=>v.venueId===source.value);
  if(!from||!picked.size)throw Error('Choose a source and destinations.');
  if(!confirm('Replace draft rates and library items for selected destinations? Each venue keeps its capacities.'))return;
  for(const v of picked)if(v.venueId!==from.venueId){Object.assign(v,{mode:from.mode,library:structuredClone(from.library||[]),bands:[...from.bands],bandInputs:structuredClone(from.bandInputs||[]),reserve:structuredClone(from.reserve||{})});change(v)}draw()
 });
 let group='bands';
 const tab=control(bar,'Pricing columns',group,[['bands','Guest bands'],['items','Packages, meals, rooms & add-ons'],['cost','Internal costs']]);tab.onchange=()=>{group=tab.value;draw()};
 const categories=['Package','Meal','Room','Add-on'];
 const itemKey=x=>[x.group,x.name.toLowerCase(),x.unit].join('|');
 const items=[...new Map(data.flatMap(v=>v.library||[]).map(x=>[itemKey(x),x])).values()].sort((a,b)=>a.group-b.group||a.name.localeCompare(b.name));
 function draw(){
  table.replaceChildren();const h=table.createTHead().insertRow(),body=table.createTBody(),all=tick(node(h,'th'),'Select visible venues');
  const rows=shown();all.checked=!!rows.length&&rows.every(v=>picked.has(v));all.onchange=()=>{rows.forEach(v=>all.checked?picked.add(v):picked.delete(v));draw()};
  count.textContent=picked.size+' selected · '+dirty.size+' edited';
  const bands=Math.max(4,...drafts.map(v=>Math.ceil(Math.min(10000,+v.capacity||0)/100)));
  for(const s of ['Venue',...labels,'Method',...(group==='bands'?Array.from({length:bands},(_,i)=>(i+1)*100+' · £'):items.map(x=>categories[x.group]+' · '+x.name+' / '+x.unit))])node(h,'th',s);
  info.textContent=group==='bands'?'Enter GBP including VAT. Grey bands stay inactive beyond the price limit. Physical capacities are saved to Venue Profiles.':'Edit each saved item in place. Use Pricing Library under the venue to create new items. Values in GBP as configured, including the existing VAT basis.';
  for(const v of rows){
   const tr=body.insertRow(),box=tick(tr.insertCell(),'Select '+v.venue);box.checked=picked.has(v);box.onchange=()=>{box.checked?picked.add(v):picked.delete(v);count.textContent=picked.size+' selected · '+dirty.size+' edited'};
   const name=tr.insertCell();act(name,(v.code||v.venueId)+' · '+v.venue,()=>open(v));act(name,'Approvals',()=>settings(v));
   if(dirty.has(v))name.className='v7dirty';
   keys.forEach((k,i)=>{const e=num(tr.insertCell(),labels[i]+' · '+v.venue,v[k]??'',true);e.onchange=()=>{if(!e.checkValidity()||e.value!==''&&+e.value<1){e.value=v[k]??'';return}setCap(v,k,e.value===''?null:+e.value);draw()}});
   const method=control(tr.insertCell(),'Method · '+v.venue,v.mode,[['guest','Per guest'],['fixed','Fixed']]);method.onchange=()=>{v.mode=method.value;change(v)};
   if(group==='bands')for(let i=0;i<bands;i++){
    const saved=v.reserve?.[i],price=v.bands[i]??(saved?saved.price+(saved.inc?0:Math.round(saved.price*saved.tax/10000)):null);
    const e=num(tr.insertCell(),v.venue+' · '+(i+1)*100,price==null?'':price/100);
    e.disabled=i*100>=+v.capacity;e.oninput=()=>{v.bands[i]=Math.round(+e.value*100);change(v)};
   }else for(const x of items){
    const t=tr.insertCell(),a=v.library.find(z=>itemKey(z)===itemKey(x));
    if(!a){t.textContent='—';continue}
    const k=group==='cost'?'cost':'price',e=num(t,v.venue+' · '+x.name,a[k]/100);e.oninput=()=>{a[k]=e.value===''?null:Math.round(+e.value*100);change(v)}
   }
  }
 }
 search.oninput=draw;
 act(bar,'Save changes',async()=>{
  if(!dirty.size)throw Error('Make a change before saving.');
  const changes=[...dirty].map(v=>{
   const old=data.find(x=>x.venueId===v.venueId),n=Math.ceil(v.capacity/100),bands=[],bandInputs=[];
   const caps=(v.standingCapacity??null)!==(old.standingCapacity??null)||(v.sittingCapacity??null)!==(old.sittingCapacity??null);
   const capacityOnly=!old.rev&&!v.bands.some(Boolean)&&!v.library.length&&caps;
   if(!capacityOnly&&(!n||n>100))throw Error(v.venue+' · Enter the pricing limit.');
   for(let i=0;i<n&&!capacityOnly;i++){
    const a=v.bandInputs?.[i]||v.reserve?.[i],before=a?a.price+(a.inc?0:Math.round(a.price*a.tax/10000)):null,price=v.bands[i]??before;
    if(!price)throw Error(v.venue+' · Enter the price for up to '+Math.min(v.capacity,(i+1)*100)+' guests.');
    bands.push(price);bandInputs.push(price===before?a:{price,inc:true,tax:a?.tax??2000})
   }
   return {venueId:v.venueId,venue:v.venue,rev:v.rev,status:'Ready',mode:v.mode,capacity:v.capacity,bands,bandInputs,library:v.library,...(caps?{capacities:{standingCapacity:v.standingCapacity??null,sittingCapacity:v.sittingCapacity??null},wasStanding:old.standingCapacity??null,wasSitting:old.sittingCapacity??null,capacityOnly}:{})}
  });
  if(changes.length+2*changes.filter(c=>c.capacities).length>100)throw Error('Save fewer capacity updates together. Each capacity update includes two additional checks.');
  if(!confirm('Publish changes to '+changes.length+' venues?\n'+changes.map(x=>x.venue).join(', ')))return;
  wrap.inert=bar.inert=true;
  try{await api('saveVenueRates',{changes});host.replaceChildren();node(host,'p','Saved. Refreshing rates…');await venueGrid(host.parentElement,api,open,settings);host.remove();await open(changes[0])}finally{wrap.inert=bar.inert=false}
 }).className='primary';draw()
}
export function bookingFields(x,field,select,fields){
 return '<h3>02 · Package & service</h3>'+fields(field("bookingPackage","Menu package",x.bookingPackage||"","text",'maxlength="100" list="v7packages" placeholder="Choose or enter package"')+select("roomBilling","Room hire",[["Included","Included"],["Charge separately","Charge separately"]],x.roomBilling||"Included")+field('bookingRoom','Room rate',x.bookingRoom||'','text','list="v7rooms" maxlength="100" placeholder="Select a venue room"'))+'<datalist id="v7rooms"></datalist>'+'<datalist id="v7packages"><option>Punjabi menu</option><option>Gujarati menu</option><option>Bespoke</option></datalist><small>Choose drinks by session. Select individual items later in Bar, the client portal or the order.</small>'
}
export function sessionFields(s,select,E,field){
 const options=a=>a.map(k=>[k,k||'Choose service']);
 return field('sessionTime','Start',s.sessionTime||'','time')+select('sessionStyle','Service',options(s.courseSelection?.length?[s.style||'']:[...new Set(['','Buffet','Plated Service','Thali','Bowl Food','Live Station','Canapé',s.style||''])]),s.style||'')+select('sessionPack','Drinks package',options(E.PACKAGES),s.pack||'No drinks')
}
export function mealDraft(x,name,read,i){
 const prev=x.sessions.find(s=>s.name.toLowerCase()===String(name).toLowerCase()),style=read('sessionStyle',i);
 if(prev?.courseSelection?.length&&style!==(prev.style||''))throw Error('Edit existing courses in the Event Sheet.');
 const time=read('sessionTime',i),{name:oldName,hall,pax,pack,sessionTime,children,drinksPax,...extra}=prev||{};
 return {pack:read('sessionPack',i)||'No drinks',...(time?{sessionTime:time}:{}),...(style===(prev?.style||'')?extra:{style})}
}
export function bookingReview(form,x,api,rights){
 form.classList.add("v7booking");form.closest('dialog')?.classList.add('v7open');
 const submit=form.querySelector('button[type=submit].primary'),actions=submit.closest('.actions');
 const amount=node(actions,'strong','','v7amount');actions.prepend(amount);
 let rate,venue,review=false;
 const reset=()=>{review=false;form.querySelector('.v7review')?.remove();if(!x.no)submit.textContent='Review event'};
 const calc=()=>{
  const peak=Math.max(0,...Array.from(form.querySelectorAll('[name=sessionPax]'),e=>+e.value||0));
  amount.textContent=peak+' peak guests';
  const room=form.elements.bookingRoom,extra=form.elements.roomBilling.value==='Charge separately';
  if(room)room.closest('label').hidden=!extra;
  if(peak&&rate?.capacity){
   if(peak>rate.capacity){amount.textContent+=' · Above pricing limit';return}
   const a=extra&&rate.library?.find(v=>v.group===2&&v.name===room?.value&&['fixed','room'].includes(v.unit));
   const estimate=rate.bands[Math.ceil(peak/100)-1]*(rate.mode==='guest'?peak:1)+(a?a.price+(a.inc?0:Math.round(a.price*a.tax/10000)):0);
   amount.textContent+=' · '+cash(estimate)+(a?' venue + 1 room':' venue')+' incl. VAT'+(extra&&!a?' · Room unpriced':'')+' · Estimate only'
  }
 };
 const getRate=async()=>{
  const id=form.elements.venue.value;if(id===venue)return;if(venue!==undefined&&form.elements.bookingRoom)form.elements.bookingRoom.value='';venue=id;rate=null;form.querySelector('#v7rooms')?.replaceChildren();form.querySelector('#v7packages').replaceChildren(new Option('Bespoke','Bespoke'));calc();
  if(!id||id==='__new_venue__'||!rights.intro)return;
  try{const r=await api('/api/sales',{action:'rates',venueId:id});if(venue!==id||!form.isConnected)return;rate=r;
   for(const a of r.library||[])if(a.group===2)form.querySelector('#v7rooms')?.append(new Option(a.name,a.name));else if(a.group===0)form.querySelector('#v7packages').append(new Option(a.name,a.name));
   calc()
  }catch{}
 };
 form.oninput=()=>{reset();calc()};form.addEventListener('change',getRate);
 form.addEventListener('click',e=>{if(e.target.closest('[data-op=remove-entry],[data-op=add-session]')){reset();queueMicrotask(calc)}});
 if(!x.no){
  reset();form.addEventListener('submit',e=>{
   if(review)return;e.preventDefault();e.stopImmediatePropagation();
   const v=form.elements.venue,summary=node(form,'div','','v7notice v7review');
   actions.before(summary);summary.textContent=[form.elements.date.value,v.selectedOptions[0]?.textContent,form.elements.title.value,form.elements.bookingPackage.value,form.elements.roomBilling.value,form.elements.roomBilling.value==='Charge separately'?form.elements.bookingRoom?.value:'',amount.textContent,...Array.from(form.querySelectorAll('[name=sessionName]'),(n,i)=>n.value+' '+form.querySelectorAll('[name=sessionTime]')[i].value+' · '+form.querySelectorAll('[name=sessionStyle]')[i].value+' · '+form.querySelectorAll('[name=sessionPax]')[i].value+' guests · '+form.querySelectorAll('[name=sessionPack]')[i].value)].filter(Boolean).join(' / ');
   review=true;submit.textContent='Confirm & save';summary.scrollIntoView({block:'nearest'})
  },true)
 }
 calc();getRate()
}
export function calendarBadges(e,progress,role,status,html){
 const p=progress?.planningReadiness,values=(p?.sections||progress?.sections||[]).filter(s=>s.state!=='na').map(s=>s.state==='complete'||s.status==='Complete'?100:s.percent??0);
 const pc=p?.progressPercent??p?.percent??(values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length):null);
 const badge=(name,value,tone)=>'<span class="v7chip" data-tone="'+tone+'">'+html(name+' '+value)+'</span>';
 const tone=n=>n===100?'ok':n>=70?'info':n>0?'warn':'bad';
 let result=badge('Sheet',pc==null?'—':pc+'%',pc==null?'neutral':tone(pc));
 for(const [name,v] of [['PO',status.po],['Staff',status.staff]])if(v)result+=badge(name,v,/ready|confirmed|issued|printed|assigned/i.test(v)&&!/not assigned/i.test(v)?'ok':/overdue|missing/i.test(v)?'bad':'warn');
 if(role==='Planner'||role==='OPM')for(const [id,label] of [['food','Menu'],['drinks','Bar']]){
  const m=progress?.sections?.find(x=>x.id===id),a=p?.sections?.find(x=>x.id===id);
  if(!a&&!m)continue;
  const v=a?.state==='na'?null:a?.state==='complete'?100:a?.progressPercent??a?.percent??(m?.status==='Complete'?100:null);
  result+=badge(label,v==null?m?.status||'—':v+'%',v==null?'warn':tone(v))
 }
 return '<span class="v7badges">'+result+'</span>'
}
export function salesDate(b,r,stage,due){
 b.classList.add('v7date');const label=stage(r),date=due(r),today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London'}).format(new Date());
 const chip=(t,c)=>node(b,'span',t,'v7chip').dataset.tone=c;
 chip(label==='New'||label==='Unassigned'?'Enquiry':label,label==='Confirmed'?'ok':'info');
 if(r.payment)chip(r.payment,r.payment==='Paid'?'ok':'warn');
 if(date&&date.slice(0,10)<=today&&label!=='Lost')chip('Task due','bad')
}
