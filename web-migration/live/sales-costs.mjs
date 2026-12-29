// Amounts are integer pence, inclusive of VAT. No default selling prices.
export const charges=[
 ['Menu cost','Food','Per guest','Food for the selected meal and courses.'],
 ['Drinks package','Drinks','Per guest','Drinks included in the selected package.'],
 ['Setup cost','Service','Fixed','Preparing the service area before the event.'],
 ['Transportation cost','Service','Per trip','Transport to and from the venue.'],
 ['Service staff','Service','Per staff-hour','Total staff hours for food and drinks service.'],
 ['Chef and live stations','Food','Per station','Chef service at the agreed live stations.'],
 ['Tableware and linen','Equipment','Per table','Place settings and linen for each table.'],
 ['Equipment hire','Equipment','Per unit','Hire of the listed catering equipment.'],
 ['Décor and styling','Service','Fixed','Styling and decorative arrangements.'],
 ['Venue hire','Venue','Per day','Use of the agreed event spaces.'],
 ['Waste management','Service','Fixed','Collection and disposal of event waste.'],
 ['Cleaning and breakdown','Service','Fixed','Clearing the service area after the event.'],
 ['Additional hours','Service','Per hour','Service beyond the agreed finish time.'],
 ['Custom charge','Other','Per unit','']
];
export const bases=[...new Set(charges.map(v=>v[2]))];
export function quantityFor(line,sessions){
 if(line.basis==='Fixed')return 1;
 if(line.basis==='Per guest'){const m=sessions.find(m=>m.name===line.meal);return (line.charge==='Drinks package'?m?.drinksPax:null)??m?.pax??0;}
 return line.qty;
}
export const chargeStyle=`
.costRow{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) auto;gap:10px;padding:10px 6px;border-bottom:1px solid #e4dac1;align-items:start;break-inside:avoid;overflow-wrap:anywhere}
.costRow small{display:block;font-weight:400;white-space:pre-line;line-height:1.4}
.costRow b,.costRow strong:last-child{font-variant-numeric:tabular-nums;text-align:right}
.costHead{background:#eee5cf;color:#514127;font-weight:600;font-size:13px}
.costTotal{background:#352b1b;color:white;padding:12px;display:flex;justify-content:space-between;gap:8px;break-inside:avoid}
.costTotal strong{color:inherit}
.costGroup{margin:12px 0 0;background:#f9f5ea;padding:7px;break-after:avoid}
.costAlert{color:#8c3a09;font-weight:600}
@media(max-width:590px){.costRow{grid-template-columns:1fr auto;gap:3px 8px}.costRow>:nth-child(2){grid-area:2/1/3/3;font-size:13px}.costHead{display:none}}
@media print{.costTotal{background:white;color:#222;border:2px solid #b79c5b}.chargeSummary{break-inside:auto}}
`;
export const chargeCode='const chargeOptions='+JSON.stringify(charges)+',chargeBases='+JSON.stringify(bases)+',chargeQty='+quantityFor.toString()+';'+String.raw`
function costSummary(root,d,optional=true,format=d.breakdown||"Detailed"){
 const panelRoot=panel(root,'Cost summary','chargeSummary');
 function row(title,calc,amount,detail,header=false){
  const r=el(panelRoot,'div',null,'costRow'+(header?' costHead':''));
  const name=el(r,'div');el(name,'strong',title);if(detail)el(name,'small',detail);
  el(r,'span',calc);el(r,'b',amount);
 }
 function item(l){
  const basis=l.basis==='Fixed'?'Fixed':(l.basis||'Per unit').replace('Per ','');
  const calc=l.basis==='Fixed'?'Fixed charge':l.qty+' × '+gbp(l.price)+' per '+basis+(l.meal?' · '+l.meal:'');
  row(l.title||'Untitled charge',calc,l.price?gbp(l.qty*l.price):'Included',l.description)
 }
 if(format==='Minimal'){
  const totals=new Map(d.categoryTotals||[]);
  if(!d.categoryTotals)for(const l of d.lines.filter(l=>!l.extra)){const key=l.category||'Other';totals.set(key,(totals.get(key)||0)+l.qty*l.price)}
  for(const [key,value] of totals)row(key,'',value?gbp(value):'Included');
  for(const f of d.functions||[])row(f.name,'',gbp(f.price));
 }else if(format==='Detailed'){
 row('Charge and inclusions','Calculation','Amount',null,true);
 const first=d.lines.filter(l=>!l.extra);
 const multi=d.functions?.length;
 if(multi)el(panelRoot,'h3',d.firstFunction||'First function','costGroup');
 first.forEach(item);
 if(multi)row('Function subtotal','',gbp(first.reduce((v,l)=>v+l.qty*l.price,0)));
 for(const f of d.functions||[]){
  if(!f.charges?.length){row(f.name||'Function','Fixed package',gbp(f.price),f.description);continue}
  el(panelRoot,'h3',f.name||'Function','costGroup');f.charges.forEach(item);
  row('Function subtotal','',gbp(f.price));
 }
 }
 const total=el(panelRoot,'div',null,'costTotal');
 el(total,'strong','Total including VAT');el(total,'strong',gbp(bookingTotal(d)));
 const extras=d.lines.filter(l=>l.extra);
 if(optional&&extras.length){el(panelRoot,'h3','Optional extras · excluded from total','costGroup');extras.forEach(item)}
 return panelRoot;
}
function chargeFields(root,l,meals){
 const row=grid(root);
 const kind=field(row,'Charge type',l,'charge','select',[['','Choose a charge'],...chargeOptions.map(x=>x[0])]);
 const title=field(row,'Course or item',l,'title');
 const basis=field(row,'Calculation basis',l,'basis','select',chargeBases);
 basis.value=l.basis||'Per unit';
 const meal=field(row,'Meal for guest count',l,'meal','select',[]);
 const quantity=field(row,'Quantity',l,'qty','number');quantity.min=1;
 const rate=field(row,'Unit price £ incl. VAT',l,'price','money');
 const result=el(row,'strong');
 const detail=field(root,'Inclusions or choices',l,'description','area');
 function update(){
  const sessions=meals(),guest=l.basis==='Per guest';
  meal.parentElement.hidden=!guest;
  if(guest){
   const names=sessions.map(m=>m.name).filter(Boolean);
   if(!l.meal&&names.length)l.meal=names[0];
   meal.replaceChildren(...names.map(n=>new Option(n,n)));
   if(!names.includes(l.meal))meal.add(new Option('Select meal',''));
   meal.value=names.includes(l.meal)?l.meal:'';
  }else delete l.meal;
  quantity.readOnly=guest||l.basis==='Fixed';
  l.qty=chargeQty(l,sessions);if(quantity.readOnly||document.activeElement!==quantity)quantity.value=l.qty;
  result.textContent=(l.extra?'Optional · ':'Line total · ')+gbp(l.qty*l.price);
 }
 kind.oninput=()=>{
  const selected=chargeOptions.find(x=>x[0]===kind.value);
  l.charge=kind.value;
  if(!selected)return;
  const [name,category,unit,description]=selected;
  title.value=l.title=name==='Custom charge'?'':name;
  detail.value=l.description=description;
  basis.value=l.basis=unit;l.category=category;l.qty=1;
  const categoryInput=root.querySelector('[data-charge-category]');
  if(categoryInput)categoryInput.value=category;
 };
 basis.addEventListener('input',()=>{l.qty=1});
 root.refreshCharge=update;root.dataset.chargeRow='';update();
 return title;
}
function functionCharges(card,f,price,refresh){
 const box=el(card,'div');
 function draw(){
  box.replaceChildren();price.readOnly=!!f.charges?.length;
  for(const [index,l] of (f.charges||[]).entries()){
   const wrap=el(box,'article');
   chargeFields(wrap,l,()=>[{name:f.meal,pax:f.pax}]);
   btn(wrap,'Remove charge',()=>{f.charges.splice(index,1);if(!f.charges.length)price.value=f.price=0;draw();refresh();dirty=true},'sub')
  }
 }
 btn(card,'Itemise function charges',()=>{
  f.charges??=[];
  if(!f.charges.length&&f.price)f.charges.push({title:'Base package',basis:'Fixed',qty:1,price:f.price});
  f.charges.push({qty:1,price:0});draw();refresh();dirty=true
 },'sub');
 card.updatePrice=()=>{if(f.charges?.length){
  f.price=f.charges.reduce((v,l)=>v+l.qty*l.price,0);price.value=f.price/100;
 }};
 card.dataset.functionPrice='';draw()
}
`;
