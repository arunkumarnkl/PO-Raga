// Client-visible booking details. Never copy internal venue notes or personnel records.
export const roles=[
 ['Wine waiter','Serves wine at the table and coordinates pours with the meal.'],
 ['Hostess','Welcomes guests and helps them find their seats.'],
 ['Butler','Provides dedicated service for the hosts or a VIP table.'],
 ['Bar staff','Prepares and serves the agreed drinks selection.'],
 ['Event supervisor','Coordinates service timings and the front-of-house team.']
];
export const privacyText='Ragasaan uses your contact details, event choices, signature and payment records to prepare your proposal, deliver the booking and meet legal obligations. Relevant details may be shared with the venue and suppliers delivering your event. Please share only necessary guest information and contact your planner privately about allergies or health needs. For data access, corrections, deletion requests or privacy concerns, contact your sales executive. See our privacy policy for retention, sharing and your rights. You may also complain to the ICO.';
export function arrangements(venue,hall){
 const profile=venue?.hallProfiles?.find(h=>h.name.trim().toLowerCase()===(hall||'').trim().toLowerCase());
 const map=new Map();
 for(const text of venue?.facilities||[]){
  if(typeof text!=='string')continue;
  const [name,value]=text.split(' · ');map.set(name.toLowerCase(),value);
 }
 for(const [name,x] of Object.entries(profile?.facilities||{})){
  if(x.status&&x.status!=='Unknown')map.set(name.toLowerCase(),x.status+(x.amount?' × '+x.amount:''));
 }
 function status(names,fallback){
  for(const key of names){
   const value=map.get(key);
   const match=/^(Provided|Not provided|Limited)( × [0-9]+)?$/.exec(value||'');
   if(match)return ({Provided:'Venue provides','Not provided':'Venue does not provide',Limited:'Limited availability'})[match[1]]+(match[2]||'');
  }
  return fallback||'To be confirmed';
 }
 const hire=profile?.hire||venue?.hire||'';
 const cclg=['Crockery','Cutlery','Linen','Glassware'].map(name=>{
  const key=name.toLowerCase();
  const fallback=hire==='Dry Hire'?'Venue does not provide':hire==='Only Linen'?(name==='Linen'?'Venue provides':'Venue does not provide'):undefined;
  return [name,status([key,'cclg'],fallback)];
 });
 return {hire,cclg,transport:status(['transportation','transport','guest transport','transportation arrangement']),waste:status(['waste management','waste disposal','waste collection','waste'])};
}
export function staffCharge(f,role,qty){
 const offer=f.staffRates?.find(v=>v.role===role);
 return offer?.rate&&offer.hours?Math.round(offer.rate*offer.hours*qty):null;
}
export function snapshotHospitality(d,x,opts,check,str){
 d.privacy=privacyText;
 for(const [i,f] of [d,...d.functions||[]].entries()){
  const raw=i?x.functions[i-1]:x,v=opts.venues.find(v=>v.id===f.venueId);
  const included=!!v&&!!f.venueId&&raw.hireVenueId===f.venueId;
  const lines=i?f.charges||[]:d.lines;
  check(included||!lines.some(l=>!l.extra&&(l.charge==='Venue hire'||/^venue hire$/i.test(l.title))),'Confirm venue hire for '+(f.venue||'the selected venue')+' or make the hire charge optional.');
  f.staffRates=roles.map(([role])=>{
   const r=Array.isArray(raw.staffRates)&&raw.staffRates.find(item=>item?.role===role);
   const rate=r?.rate??0,hours=r?.hours??0;
   check(Number.isSafeInteger(rate)&&rate>=0&&rate<=1000000&&typeof hours==='number'&&Number.isInteger(hours*4)&&hours>=0&&hours<=24,'Check '+role+' rate and hours (quarter-hour increments)');
   check(!!rate===!!hours,'Enter both rate and hours for '+role+' or leave both blank for a quote.');
   return {role,rate,hours};
  }).filter(x=>x.rate);
  f.hireVenueId=included?f.venueId:'';
  f.facilitySummary=arrangements(v,f.hall);
  for(const key of ['transportPlan','wastePlan','equipmentPlan','staffPlan','insurance','liability'])f[key]=str(raw[key],500);
 }
}
export function operationalNotes(f){
 if(!f.facilitySummary)return '';
 const a=f.facilitySummary;
 return ['Venue hire · '+(f.hireVenueId?'Included':'Not included'), 'Staff · '+(f.staffPlan||'To be confirmed'),
 'Transport · '+(f.transportPlan||a.transport),'Waste · '+(f.wastePlan||a.waste),
 'CCLG · '+a.cclg.map(([k,v])=>k+' — '+v).join(', '),f.equipmentPlan].filter(Boolean).join('\n');
}
export const hospitalityStyle=`
.welcomeFilm{margin:0 auto 16px;overflow:hidden;border-radius:12px;background:#123b36;color:white}
.welcomeFilm figure{margin:0}.welcomeFilm video,.welcomeFilm iframe,.welcomeFilm .filmStage{width:100%;max-height:62vh;aspect-ratio:16/9;object-fit:contain;background:#102d2b}
.welcomeFilm figcaption,.welcomeFilm a{color:white;padding:8px 14px}
.serviceCards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(195px,100%),1fr));gap:10px;margin-block:12px}
.serviceCards article{padding:14px;margin:0;display:flex;flex-direction:column}
.serviceCards label{margin-top:auto}.serviceCards p{font-size:14px}
.serviceCards h3{font-size:19px}.arrange p{font-size:14px;margin:3px 0 12px}
.arrange h3{margin-top:15px}.arrange .line{border-bottom:1px solid #eee1c9}
.depositNote{padding:15px;background:#f8f2e3;border-left:3px solid #ae8633;margin-bottom:14px}
@media print{.welcomeFilm video,.welcomeFilm .filmStage{display:none}.serviceCards article,.depositNote,.arrange .line{break-inside:avoid}.arrange{break-inside:auto}}
`;
export const hospitalityCode='const estimateStaff='+staffCharge.toString()+',hospitalityRoles='+JSON.stringify(roles)+',defaultPrivacy='+JSON.stringify(privacyText)+',venueDefaults='+arrangements.toString()+';'+String.raw`
function editArrangements(parent,f,title){
 const box=fold(parent,title),summary=el(box,'div');
 const included=field(box,'Venue hire confirmed and included by Ragasaan',{},'include','checkbox');
 included.oninput=()=>{f.hireVenueId=included.checked?f.venueId:''};
 function update(){
  const venue=meta.venues.find(v=>v.id===f.venueId);
  if(!venue||f.hireVenueId!==venue.id)f.hireVenueId='';
  included.disabled=!venue;included.checked=!!f.hireVenueId;
  const a=f.facilitySummary=venueDefaults(venue,f.hall);
  summary.replaceChildren();el(summary,'strong',venue?.name||'Select a venue');
  el(summary,'small',[a.hire,...a.cclg.map(([k,v])=>k+' · '+v),'Transport · '+a.transport,'Waste · '+a.waste].filter(Boolean).join(' / '));
 }
 box.refreshVenue=update;box.dataset.venuePlan='';update();
 const pricing=fold(box,'Chargeable additional staff');
 el(pricing,'small','Enter selling rates including VAT and hours per person. Leave both blank for a quotation.');
 f.staffRates= hospitalityRoles.map(([role])=>{
  const v=f.staffRates?.find(x=>x.role===role)||{role};
  const row=grid(pricing);
  field(row,role+' £ per hour',v,'rate','money');
  const h=field(row,role+' hours',v,'hours','number');h.min=0;h.max=24;h.step='0.25';
  return v;
 });
 el(box,'small','Confirm only for this venue. Add a Venue hire charge only if priced separately.');
 for(const [key,label] of [['staffPlan','Included team and staff profiles'],['transportPlan','Transportation arrangements'],['wastePlan','Waste management'],['equipmentPlan','CCLG arrangements'],['insurance','Insurance provided by Ragasaan · verified scope and limits'],['liability','Ragasaan responsibilities and liability · agreed terms']]){
  const input=field(box,label,f,key,'area');input.maxLength=500;input.rows=2;
 }
}
function privacy(root,d){
 el(root,'h3','Data protection · UK GDPR');
 p(root,d.privacy||defaultPrivacy);
 link(root,'Ragasaan privacy policy ↗','https://ragasaan.com/ragamama-ragasaan-privacy-policy/');
}
function hospitality(root,d,request=null){
 const block=panel(root,'Staff & venue arrangements','arrange');
 for(const [i,f] of [d,...d.functions||[]].entries()){
  if(!f.facilitySummary)continue;
  const a=f.facilitySummary;
  el(block,'h3',[i?f.name:d.firstFunction,f.venue,f.hall,a.hire].filter(Boolean).join(' · '));
  function row(k,v){el(block,'strong',k);p(block,v)}
  row('Venue hire',f.hireVenueId?'Included through Ragasaan. See the cost summary for any separately itemised hire.':'Not included in this package.');
  row('Included staff',f.staffPlan||'Staffing will be confirmed with your planner.');
  el(block,'strong','Additional staff · chargeable');
  if(!request)for(const v of f.staffRates||[])p(block,v.role+' · '+gbp(v.rate)+' per hour × '+v.hours+' hours per person including VAT');
  if(request){
   p(block,'Choose the number of extra staff for this function. Your agreed total stays unchanged until a quote is accepted.');
   const cards=el(block,'div',null,'serviceCards screen');
   for(const [role,description] of hospitalityRoles){
    const card=el(cards,'article');el(card,'h3',role);p(card,description);
    const v=f.staffRates?.find(x=>x.role===role);
    el(card,'strong',v?.rate&&v.hours?gbp(v.rate)+' / hour × '+v.hours+' h incl. VAT':'Quote required');
    const output=el(card,'small');
    const qty=field(card,'Extra '+role.toLowerCase()+' count',{},'qty','number');
    qty.min=0;qty.max=100;qty.placeholder='0';
    qty.addEventListener('input',()=>{
     const amount=estimateStaff(f,role,Number(qty.value));
     output.textContent=qty.value&&qty.validity.valid&&Number(qty.value)>0?(amount?'Estimated extra · '+gbp(amount):'Quote required'):'';
     request.staff=request.staff.filter(x=>x.index!==i||x.role!==role);if(Number(qty.value)!==0)request.staff.push({role,index:i,qty:Number(qty.value)})});
   }
  }
  if(request){
   const total=el(block,'strong',null,'screen');
   block.addEventListener('input',()=>{
    const selected=request.staff.filter(x=>x.index===i),amounts=selected.map(x=>estimateStaff(f,x.role,x.qty));
    total.textContent=!selected.length?'':amounts.includes(null)?'Quote required for selected staff':'Estimated additional staff · '+gbp(amounts.reduce((a,b)=>a+b,0))+' incl. VAT';
   });
  }
  row('Transportation',f.transportPlan||a.transport);
  row('Waste management',f.wastePlan||a.waste);
  el(block,'strong','Crockery, cutlery, linen & glassware (CCLG)');
  for(const [name,state] of a.cclg){const line=el(block,'div',null,'line');el(line,'span',name);el(line,'span',state)}
  p(block,f.equipmentPlan||'Your planner will confirm any additional hire required.');
  if(request){
   const fields=grid(block);fields.classList.add('screen');
   for(const part of ['Transportation','Waste management','CCLG']){
    const n=field(fields,part+' request',{},'value','select',[['','As proposed'],'Please arrange and quote','Client to arrange','Please check with venue']);
    n.onchange=()=>{request.arrangements=request.arrangements.filter(x=>x.index!==i||x.part!==part);if(n.value)request.arrangements.push({index:i,part,value:n.value})};
   }
  }
  row('Insurance provided by Ragasaan',f.insurance||'Please ask your planner for confirmation of cover and any exclusions.');
  row('Ragasaan responsibilities and liability',f.liability||'See the agreed event terms and conditions below.');
 }
 return block;
}
function howToPay(root,d,paid,total,allow){
 const deposit=d.schedule[0];
 if(deposit){
  const banner=el(root,'div',null,'depositNote');
  el(banner,'strong','Booking deposit · '+gbp(deposit.amount));
  p(banner,'Due '+date(deposit.due)+' · '+(paid>=deposit.amount?'Received':gbp(Math.max(0,deposit.amount-paid))+' remaining'));
 }
 if(allow&&d.paymentLink&&d.signature&&paid<total&&!draftFrame)link(root,'Open approved payment link ↗',d.paymentLink);
}
`;
