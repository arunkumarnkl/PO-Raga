import {priceStudio,studioLine} from './pricing-studio.mjs'
export function pricingWindow(d,r,api,apply,css,calculate,line){
 const host=document.createElement('dialog');
 const wrap=document.createElement('div');host.append(wrap);
 const shadow=wrap.attachShadow({mode:'open'}),style=document.createElement('style');
 style.nonce=document.querySelector('script[nonce]').nonce;style.textContent=css;shadow.append(style);
 document.body.append(host);host.className='pricingModal';host.onclose=()=>host.remove();
 const node=(tag,parent,text,cls)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;parent.append(n);return n};
 const div=(parent,cls,text)=>node('div',parent,text,cls),button=(par,label,fn,cls)=>{const b=node('button',par,label,cls);b.type='button';b.onclick=fn;return b};
 const input=(par,val,fn,type='text',label='')=>{const n=node('input',par);n.type=type;n.value=val;n.setAttribute('aria-label',label);if(type==='number'){n.min=0;n.step='.01'}n.oninput=()=>fn(n.value);return n};
 const select=(par,options,current,fn)=>{const n=node('select',par);for(const s of options)n.add(new Option(s,s));n.value=current;n.onchange=()=>fn(n.value);return n};
 const money=n=>(n/100).toLocaleString('en-GB',{style:'currency',currency:'GBP'}),pence=x=>Math.round(100*Number(x));
 const labels=['Packages','Meals','Rooms','Add-ons'],units=['guest','fixed','room','item','hour','counter','trip','session'],clone=x=>structuredClone(x);
 const venueId=String(d.venueId),peak=Math.max(1,...d.sessions.map(a=>a.pax||0)),capacity=r.capacity||10000;
 const make=(group,name,unit='guest',price=0)=>({group,name,unit,price,info:'',inc:true,tax:2000,included:false,linked:unit==='guest',qty:1});
 let q=d.studio?.venueId===venueId?clone(d.studio):{venueId,guests:peak,items:[],discount:0,percent:false},tab=0,library=clone(r.library||[]),drag,query='';
 const other=d.lines.filter(a=>!a.extra&&!(a.category==='Venue'&&a.title?.startsWith('Venue package · '))).reduce((n,a)=>n+a.qty*a.price,0)+(d.functions||[]).reduce((n,f)=>n+f.price,0);
 const band=()=>r.bands?.[Math.ceil(q.guests/100)-1]||0;
 const standard=()=>make(0,'Venue rate',r.mode==='fixed'?'fixed':'guest',band());
 const shell=div(shadow,'shell'),head=node('header',shell);
 node('strong',head,'RAGASAAN');node('span',head,'Sales & CRM　 /　 Proposals　 /　 Pricing Studio');
 button(head,'Close ×',()=>host.close());
 const main=node('main',shell),bar=div(main,'spread top');
 node('h1',bar,'Pricing Studio');node('span',bar,[d.title,d.date].filter(Boolean).join(' · '));
 const layout=div(main,'layout'),left=node('aside',layout),middle=node('section',layout),right=node('article',layout);
 node('h2',left,'Pricing library');node('small',left,'Drag into the quote or click + to add.');
 const tabs=node('nav',left),search=input(left,'',s=>{query=s;cards()},'search','Search library');search.placeholder='Search library';search.className='full';
 const stack=div(left),info=div(left,'note','Set each rate before applying. Included items add no charge. The venue band is VAT inclusive.');
 button(left,'＋ Custom charge',()=>edit(make(tab,'','item'),-1),'full');
 if(r.edit)button(left,'Manage venue library',()=>manage(),'full');
 node('small',left,'Edit a charge by clicking its name. Mark an included service to remove its separate charge.');
 const banner=div(middle,'venue');banner.innerHTML='<div class="cap">01　 /　 Venue & attendance</div><svg viewBox="0 0 340 130" fill="none" stroke="currentColor"><defs><g id=w><path d="M0 0h15v21H0zM7.5 0v21M0 10h15M-2 23h19"/></g><g id=wing><path d="M0 120V55h115v65M0 82h115M-3 51h118L90 32H17zM14 35V20h9v12M0 112h115"/><use href="#w" x="12" y="58"/><use href="#w" x="46" y="58"/><use href="#w" x="81" y="58"/><use href="#w" x="12" y="87"/><use href="#w" x="46" y="87"/><use href="#w" x="81" y="87"/></g></defs><use href="#wing" x="5"/><use href="#wing" transform="translate(335) scale(-1 1)"/><path d="M102 51L170 9l68 42zM113 46l57-32 56 32zM105 55h130M110 58v57h8V58zm24 0v57h8V58zm64 0v57h8V58zm24 0v57h8V58zM154 115V85a16 16 0 0 1 32 0v30zM170 69v46M106 116h128l9 9H96zM0 121h340M170 9V0"/><circle cx="170" cy="34" r="8"/></svg>';
 node('h2',banner,r.venue);node('small',banner,r.capacity?'Capacity '+capacity+' guests':'No published band · bespoke pricing');
 const slider=div(middle,'pad slider'),step=div(slider,'flex');
 const count=n=>{q.guests=Math.max(1,Math.min(capacity,Math.round(n)||1));for(const a of q.items){if(a.linked)a.qty=q.guests;else if(a.unit==='guest')a.qty=Math.min(a.qty,q.guests);if(a.name==='Venue rate'&&a.auto)a.price=band()}draw()};
 button(step,'−',()=>count(q.guests-1),'plus');const guest=input(step,q.guests,()=>{},'number','Guest count');guest.onchange=()=>count(+guest.value);guest.step=1;
 button(step,'+',()=>count(q.guests+1),'plus');
 const track=div(slider,'grow'),range=input(track,1,x=>count(+x),'range','Guest slider');range.min=1;range.max=capacity;
 range.onwheel=e=>{if(shadow.activeElement===range){e.preventDefault();count(q.guests-Math.sign(e.deltaY)*(e.shiftKey?10:1))}};
 const ticks=div(track,'spread');for(const num of new Set([1,...(r.bands||[]).map((_,i)=>Math.min((i+1)*100,capacity)),capacity]))if(capacity<=900||num===1||num===capacity||num%1000===0)node('span',ticks,num);
 const bandBox=div(slider,'band'),headers=div(middle,'row head');for(const l of ['Item / session','Qty','Rate £','VAT','Net',''])div(headers,'',l);
 const rows=div(middle);div(middle,'drop','＋  Drop a package, session, room or add-on here');
 middle.ondragover=e=>{if(drag){e.preventDefault();middle.classList.add('over')}};
 middle.ondrop=e=>{e.preventDefault();middle.classList.remove('over');if(drag)drag(e);drag=null};
 function draggable(n,fn){n.draggable=true;n.ondragstart=e=>{drag=fn;e.dataTransfer.setData('text/plain','Ragasaan pricing')};n.ondragend=()=>{drag=null;middle.classList.remove('over')}}
 node('h2',right,'Live quotation');const total=div(right,'total');div(total,'cap','Total including VAT');const gross=div(total,'money'),per=node('small',total);
 const sums=div(right),discount=div(right,'spread sum rule');
 const method=select(discount,['Discount £','Discount %'],q.percent?'Discount %':'Discount £',s=>{q.percent=s.includes('%');q.discount=0;amount.value=0;update()});
 const amount=input(discount,q.discount/100,v=>{q.discount=pence(v);update()},'number','Discount');
 const breakdown=div(right),review=div(right,'note'),actions=div(right);
 const target=[...(d.requests||[])].reverse().find(x=>x.offer);
 if(target){div(actions,'note','Client suggested '+money(target.offer)+' including VAT · '+target.text);button(actions,'Model client offer',()=>{const full=calculate({...q,discount:0});const wanted=target.offer-other;if(wanted<=0||wanted>full.total)return alert('Adjust charges to match this budget first.');q.percent=false;method.selectedIndex=0;q.discount=Math.round(full.net*(1-wanted/full.total));amount.value=q.discount/100;update()},'full')}
 const pair=(par,a,b)=>{const row=div(par,'spread sum');node('span',row,a);node('b',row,b)};
 const payment=node('details',actions);node('summary',payment,'Payment schedule');
 const plan=select(payment,['Keep current schedule','Recalculate from proposal defaults','Custom deposit'],d.schedule.length?'Keep current schedule':'Recalculate from proposal defaults',()=>update());
 const deposit=input(payment,25,()=>update(),'number','Deposit percentage');node('small',payment,'Deposit % · balance due by event date');
 const paymentPreview=div(payment);
 const internal=div(actions);
 button(actions,'Compare packages',compare,'full');
 button(actions,'Apply & preview',()=>commit(true),'full primary');
 button(actions,'Apply to proposal',()=>commit(false),'full');
 node('small',actions,'Apply to the editor, then save the proposal. No message is sent.');
 function add(item){
  if(q.items.some(a=>a.name===item.name&&a.group===item.group))return edit(q.items.find(a=>a.name===item.name&&a.group===item.group),q.items.findIndex(a=>a.name===item.name&&a.group===item.group));
  if(!item.group)q.items=q.items.filter(a=>a.group);
  const {cost,...publicItem}=item;
  q.items.push({...publicItem,qty:item.unit==='guest'?(item.group===1?Math.min(q.guests,d.sessions.find(m=>m.name===item.name)?.pax||q.guests):q.guests):1,linked:item.unit==='guest'&&!(item.group===1&&d.sessions.some(m=>m.name===item.name&&m.pax&&m.pax!==q.guests)),included:false,auto:item.name==='Venue rate'});draw()
 }
 function choices(){return [...(r.capacity?[standard()]:[]),...library,...d.sessions.filter(a=>a.name).map(a=>({...make(1,a.name),qty:a.pax||q.guests})),make(2,'Venue hire','fixed'),make(2,'Ceremony hall','session'),make(2,'Bridal suite','room'),make(3,'Bar package'),make(3,'Live station','counter'),make(3,'Additional staff','hour'),make(3,'Transport','trip')].filter((a,i,arr)=>arr.findIndex(b=>b.name===a.name&&b.group===a.group)===i)}
 function cards(){
  tabs.replaceChildren();stack.replaceChildren();
  labels.forEach((s,i)=>button(tabs,s,()=>{tab=i;query=search.value='';cards()},'tab '+(tab===i?'on':'')));
  for(const a of choices().filter(a=>a.group===tab&&a.name.toLowerCase().includes(query.toLowerCase()))){
   const n=div(stack,'card');node('span',n,'⠿','grip');const body=div(n,'grow');node('b',body,a.name);node('small',body,(a.price?money(a.price):'Set price')+' / '+a.unit);if(a.info)node('small',body,a.info);
   button(n,'+',()=>add(a),'plus');draggable(n,()=>add(a))
  }
  if(!stack.children.length)node('small',stack,'No entries. Add a custom charge below.')
 }
 const popup=title=>{const p=node('dialog',shell);const top=div(p,'spread');node('h2',top,title);button(top,'×',()=>p.close());p.onclose=()=>p.remove();p.showModal();return p};
 function edit(a,i,master=false){
  const t=clone(a),p=popup(master?'Library rate':'Edit charge'),box=div(p,'two');
  const field=label=>node('label',box,label);
  input(field('Name'),t.name,v=>t.name=v.trim());select(field('Charge by'),units,t.unit,v=>t.unit=v);
  input(field('Selling price £'),t.price/100,v=>t.price=pence(v),'number');input(field('VAT %'),t.tax/100,v=>t.tax=pence(v),'number');
  select(field('Price basis'),['Including VAT','Excluding VAT'],t.inc?'Including VAT':'Excluding VAT',v=>t.inc=v.startsWith('Including'));
  input(field('Inclusions / service style'),t.info,v=>t.info=v.trim());
  if(master)input(field('Internal cost £ excl. VAT'),(t.cost||0)/100,v=>t.cost=pence(v),'number');
  else{
   const included=input(field('Included at no charge '),'',()=>{},'checkbox');included.checked=t.included;
   included.onchange=()=>t.included=included.checked;
   const linked=input(field('Use event guest count '),'',()=>{},'checkbox');linked.checked=t.linked;linked.onchange=()=>t.linked=linked.checked
  }
  button(p,master?'Save venue rate':'Update charge',async()=>{
   if(!t.name||t.name.length>90||t.info.length>150||t.tax<0||t.tax>10000||t.price<0)return alert('Check the name, price, VAT and details.');
   t.linked=t.unit==='guest'&&!!t.linked;t.qty=t.unit==='fixed'?1:t.linked?q.guests:t.qty||1;t.auto=false;
   if(master){
    if(t.name==='Venue rate')return alert('Use Venue Pricing for the band rate.');
    const updated=clone(library);updated[i<0?updated.length:i]={...t,cost:t.cost||0};
    if(!await store(updated))return
   }else{if(i<0&&!t.group)q.items=q.items.filter(a=>a.group);q.items[i<0?q.items.length:i]=t}
   p.close();draw()
  },'primary')
 }
 async function store(updated){
  if(!r.capacity)return alert('Set venue capacity and bands in Venue Pricing first.');
  try{await api('saveStudioLibrary',{venueId,rev:r.rev,library:updated});library=updated;r.rev++;cards();return true}catch(e){alert(e.message);return false}
 }
 function manage(){const p=popup('Venue pricing library');for(const [i,a] of library.entries()){
  const row=div(p,'spread sum');node('span',row,a.name+' · '+money(a.price));button(row,'Edit',()=>{p.close();edit(a,i,true)});button(row,'Remove',async()=>{if(confirm('Remove this rate for future quotes?')&&await store(library.filter((_,j)=>i!==j)))p.close()})
 }labels.forEach((l,i)=>button(p,'+ '+l,()=>{p.close();edit(make(i,'',i>1?'item':'guest'),-1,true)}))}
 function compare(){
  const p=popup('Compare at '+q.guests+' guests');node('small',p,'Includes existing charges and discounts. Check package inclusions before applying.');
  for(const a of choices().filter(a=>!a.group)){
   const b={...a,qty:a.unit==='guest'?q.guests:1,included:false};let value;
   try{value=money(other+calculate({...q,items:[b,...q.items.filter(a=>a.group)]}).total)}catch{value='Check discount'}
   button(p,a.name+' · '+value,()=>{p.close();add(a)},'full')
  }
 }
 const cells=new Map();
 function draw(){
  cards();cells.clear();rows.replaceChildren();guest.value=range.value=q.guests;bandBox.textContent=r.capacity?money(band())+(r.mode==='guest'?' / guest':' fixed'):'Bespoke';
  labels.forEach((label,k)=>{
   const strip=div(rows,'group',label);button(strip,'＋ Add',()=>{tab=k;query=search.value='';cards()});
   q.items.forEach((a,i)=>{
    if(a.group!==k)return;
    const row=div(rows,'row');row.dataset.idx=i;
    draggable(row,e=>{const n=e.target.closest('[data-idx]');if(n&&q.items[n.dataset.idx].group===k){q.items.splice(+n.dataset.idx,0,q.items.splice(i,1)[0]);draw()}});
    const name=div(row);button(name,a.name,()=>edit(a,i),'name');node('small',name,a.unit+(a.linked?' · linked':'')+(a.info?' · '+a.info:''));
    const qty=input(row,a.qty,v=>{a.qty=Number(v);a.linked=false;update()},'number',a.name+' quantity');qty.disabled=a.unit==='fixed';qty.step=1;qty.min=1;qty.onchange=draw;
    const price=input(row,a.price/100,x=>{a.price=pence(x);a.auto=false;update()},'number',a.name+' price');price.disabled=a.included;
    const opts=[...new Set([a.tax,2000,500,0])].flatMap(n=>[n/100+'% inc',n/100+'% ex']);
    select(row,opts,a.tax/100+(a.inc?'% inc':'% ex'),v=>{a.tax=pence(parseFloat(v));a.inc=v.endsWith('inc');update()});
    cells.set(i,node('span',row));button(row,'×',()=>{q.items.splice(i,1);draw()})
   })
  });update()
 }
 function update(){
  sums.replaceChildren();breakdown.replaceChildren();internal.replaceChildren();paymentPreview.replaceChildren();
  try{
   const x=calculate(q),all=x.total+other;
   gross.textContent=money(all);per.textContent=money(Math.round(all/q.guests))+' per guest · '+q.guests+' guests';
   cells.forEach((c,i)=>c.textContent=q.items[i].included?'Included':money(x.parts[i]));
   x.sums.forEach((n,i)=>pair(sums,labels[i],money(n)));pair(sums,'Net subtotal',money(x.net));
   pair(breakdown,'Net discount',money(x.off));pair(breakdown,'Package VAT',money(x.vat));if(other)pair(breakdown,'Other charges incl. VAT',money(other));pair(breakdown,'Grand total',money(all));
   review.textContent='Custom terms and reductions go to the Director for review. Check included services before saving.';
   if(plan.selectedIndex===2)pair(paymentPreview,'Deposit',money(Math.round(all*Number(deposit.value)/100)));
   if(r.edit){let cost=0,missing=0;for(const a of q.items.filter(a=>!a.included)){const b=library.find(b=>b.name===a.name&&b.group===a.group&&b.unit===a.unit);if(!b)missing++;else cost+=b.cost*a.qty}
    if(missing)node('small',internal,missing+' missing library costs · margin unavailable');else{pair(internal,'Estimated package profit',money(x.net-x.off-cost));if(x.net>x.off)pair(internal,'Margin',((x.net-x.off-cost)*100/(x.net-x.off)).toFixed(1)+'%')}}
  }catch(e){gross.textContent='—';per.textContent='';review.textContent=q.items.length?e.message:'Add your first package or charge.'}
 }
 function commit(preview){
  try{
   const l=line(q,r.venue,calculate);if(!l.price||l.description.length>4000||q.guests>capacity)throw Error('Check price, capacity and description length.');
   if(plan.selectedIndex===2&&!(+deposit.value>0&&+deposit.value<100))throw Error('Enter a deposit between 0 and 100%.');
   if(!confirm('Replace the venue package and update matching meal counts? Other charges will stay in the proposal.'))return;
   if(apply(q,l,plan.selectedIndex,+deposit.value,preview)!==false)host.close()
  }catch(e){alert(e.message)}
 }
 for(const a of q.items)if(a.name==='Venue rate'&&a.price===band())a.auto=true;
 if(!q.items.length&&band())add(standard());
 draw();host.showModal()
}
// studio source
export const pricingSource='const startPricing='+pricingWindow.toString()+',studioMath='+priceStudio.toString()+',studioCharge='+studioLine.toString()+',pricingCSS='+JSON.stringify("*{box-sizing:border-box}.shell{margin:0;background:#f6f5f0;color:#193d35;font:14px Arial,sans-serif;--green:#064a3e;--gold:#98691e;--line:#e5e3da}header,.flex,.spread,nav,.card,.group,.row,.tools{display:flex;align-items:center;gap:10px}.spread,header{justify-content:space-between}header{background:#053f35;color:white;padding:0 2.2vw;height:62px;border-bottom:2px solid #c4a15c}header strong{font:21px Georgia;letter-spacing:5px;color:#f8d99b;margin-right:16px}header .flex{gap:18px}header select{background:#19574c;color:white;border-color:#537870}main{max-width:1760px;margin:auto;padding:20px 2.2vw}h1,h2,h3,p{margin:0}h1,h2,h3,.money{font:normal 34px Georgia,serif}h2{font-size:23px}h3{font-size:19px}small,.muted{color:#61756e;font-size:12px;line-height:1.6}.cap,.group{font:bold 11px Arial;letter-spacing:1.35px;text-transform:uppercase;color:var(--gold)}button,input,select{font:inherit;color:inherit;background:white;border:1px solid #dadfd9;border-radius:7px;padding:9px 11px;min-width:0}button,select{cursor:pointer}button{font-weight:bold;font-size:13px}button:hover,.card:hover{border-color:#b68b39;background:#fdf8ea;color:#664915}button:disabled{opacity:.5;cursor:default}button.primary{background:var(--green);color:white;border-color:var(--green)}button.primary:hover{background:#11695a}.tag{background:#f4e8cc;color:#875917;padding:5px 10px;border-radius:18px;font-size:12px}.layout{display:grid;grid-template-columns: minmax(254px,21fr) minmax(590px,53fr) minmax(292px,26fr);gap:18px;align-items:start;margin-top:18px}section,aside,article,dialog{border:1px solid var(--line);border-radius:14px;background:white;box-shadow:0 3px 12px #2e382309;overflow:hidden}aside,article{padding:18px}aside{position:sticky;top:10px}.tab{padding:8px 5px;flex:1;border:0;background:transparent;font-size:12px;white-space:nowrap}.on{background:#fff;color:var(--green);box-shadow:0 1px 4px #173e3522}nav{background:#f2f3ef;padding:4px;border-radius:9px;gap:2px;margin:15px 0}.full{width:100%}.card{border:1px solid var(--line);border-radius:10px;padding:10px 8px;margin:9px 0;cursor:grab;gap:8px}.card img{height:48px;width:48px;border-radius:8px;object-fit:cover}.grow{flex:1}.card b{font-size:13px}.card small{display:block;font-size:11px}.grip{color:#92a39c;letter-spacing:-2px;font-size:19px;cursor:grab}.plus{border-radius:50%;padding:0;width:26px;height:26px;color:var(--green);font-size:18px;background:#f3f7f4}.venue,.total{background:linear-gradient(115deg,#073b33,#106050);color:white;padding:20px 22px;position:relative;overflow:hidden}.venue .cap,.total .cap{color:#edcf95}.venue h2{font-size:29px;margin:6px 0}.venue small,.total small{color:#d9eae4}.venue svg{position:absolute;bottom:0;right:0;width:49%;color:#e3c585;opacity:.7;pointer-events:none}.venue button{color:white;background:#ffffff13;border-color:#ffffff60;padding:5px 8px;font-size:11px}.pad{padding:15px 20px}.slider{display:flex;align-items:center;gap:20px}.slider input[type=number]{width:66px;text-align:center;font:24px Georgia;padding:4px}.slider input[type=range]{width:100%;accent-color:#086551;padding:0;cursor:ew-resize;margin:5px 0}.slider .spread{font-size:11px;color:#697c75}.band{color:var(--gold);font-size:12px;background:#fbf6ea;padding:9px;border-radius:7px;text-align:center}.band b{font-size:17px;display:block}input::-webkit-inner-spin-button{appearance:none}.row{display:grid;grid-template-columns:minmax(142px,1fr) 61px 80px 87px 92px 22px;padding:8px 16px;gap:8px;border-bottom:1px solid #efeee9;font-size:13px}.row input,.row select{width:100%;padding:7px 5px;text-align:center;font-size:12px}.row b{overflow-wrap:anywhere}.row button,.link{border:0;background:transparent;padding:3px;color:#54746a}.row>span{text-align:right;font-weight:bold}.row small{display:block;font-size:11px}.row .name{text-align:left;color:#173f35;padding:0;font-size:13px}.group,.head{padding:9px 16px;background:#f6f6f1;justify-content:space-between}.group{background:#eff5f1;color:#356458;letter-spacing:1px}.group button{border:0;background:transparent;padding:0;color:inherit;font-size:12px}.head{text-align:center;font-size:11px;color:#64776f}.drop{border:1px dashed #baa16d;border-radius:9px;text-align:center;color:#896421;background:#fffbf2;margin:13px;padding:12px;font-size:12px}.over{outline:3px solid #cca149}.total{border-radius:10px;margin:15px 0;padding:20px}.total:after{content:'';position:absolute;inset:5px;border:1px solid #dab87380;border-radius:7px;pointer-events:none}.money{font-size:36px;margin:8px 0}.sum{padding:8px 0;font-size:13px}.sum input{width:86px;text-align:right;padding:6px}.rule{border-top:1px solid var(--line);margin-top:7px;padding-top:13px}.note{background:#f6f4ed;padding:12px;border-radius:8px;font-size:12px;line-height:1.6;margin:12px 0}.warn{background:#fff0db;color:#92491e}article button.full,aside button.full{margin-top:8px;padding:11px}dialog{width:min(680px,95vw);max-height:90vh;overflow:auto;color:inherit;padding:24px}dialog::backdrop{background:#052d296e;}dialog h2{margin-bottom:12px}label{display:block;font-size:13px;margin:10px 0}label input:not([type=checkbox]),label select{display:block;margin-top:6px;width:100%}.two{display:grid;grid-template-columns:1fr 1fr;gap:0 15px}dialog p{line-height:1.65;margin:10px 0}.tools{flex-wrap:wrap}#toast{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#053f35;color:white;border-radius:10px;padding:14px;z-index:8}#toast:empty{display:none}summary{cursor:pointer;padding:10px 0;font-weight:bold;font-size:13px}details{margin-top:10px}input:focus,select:focus{outline:2px solid #c69f55} @media(max-width:1250px){.layout{gap:10px}main{padding:14px}aside,article{padding:12px}.tools{gap:4px}}@media(max-width:1180px){.layout{grid-template-columns:1fr 300px}aside{grid-column:1/-1;position:static}#cards{display:flex;overflow:auto}.card{min-width:240px;margin:4px}nav{max-width:500px}aside .full{width:auto}header .trail{display:none}}@media(max-width:950px){.layout{display:block}section,aside,article{margin-bottom:14px}.top,header{flex-wrap:wrap;height:auto;padding:12px;gap:10px}.row{grid-template-columns:1fr 55px 68px 77px 78px 20px;padding:9px 6px;gap:4px}.slider{gap:6px}.venue svg{opacity:.3}.pad{padding:12px}.tools{flex-wrap:wrap}}@media(max-width:560px){.row{grid-template-columns:1fr 1fr 1fr 1fr 22px}.row>div{grid-column:1/-1}.head{display:none}.slider{flex-wrap:wrap}.slider .grow{min-width:130px}.band{width:100%}.venue h2{font-size:23px}.total .money{font-size:30px}header strong{font-size:16px}}\n.shell{min-height:96vh} .row small{overflow-wrap:anywhere} .row .name{text-align:left} .slider .flex{gap:3px} dialog button{margin:4px} input[type=checkbox]{width:auto} .band{max-width:125px} .venue h2{max-width:60%} .venue svg{width:40%} .layout{padding-bottom:45px} .note{overflow-wrap:anywhere}")+';'
