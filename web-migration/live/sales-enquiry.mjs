export const enquiryCode=String.raw`
function proposalPolicy(section){
 return (meta.studio?.config.policyLibrary||[]).filter(p=>p.enabled&&p.module==='Event proposals'&&p.section===section).map(p=>p.text).filter(Boolean).join("\n\n")
}
function withCancellationPolicy(terms){
 const current=(terms||"").trim(),policy=proposalPolicy('Cancellation policy');
 return !policy||current.includes(policy)?current:[current,policy].filter(Boolean).join("\n\n")
}
const importNonce=document.currentScript.nonce;
const leadColumns=['originalStatus','received','typeId','referral','first','last','telephone','mobile','email','company','line1','line2','town','county','postcode','title','approx','guestNotes','date','allergens','budget','brief','preference','venue1','venue2','venueTown','venueCounty','venuePostcode','secondFirst','secondLast','secondPhone','secondMobile','secondEmail'];
const sourceOptions=['Web lead','Phone call','Email','Social media','Referral','WhatsApp','Instagram','Facebook','Venue referral','Wedding exhibition','Walk-in','Excel / CSV','Other'];
const todayUK=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London'}).format(new Date());
function draft(){
 const c=meta.studio.config;
 return {terms:withCancellationPolicy(proposalPolicy('Contract terms')||c.terms),payment:proposalPolicy('Payment terms')||c.payment,intro:c.intro,version:meta.studio.version,client:'',title:'',type:meta.types[0],sessions:[{name:'Dinner',pax:0}],media:[],lines:[],schedule:[],lead:{received:todayUK(),status:'Enquiry',manager:meta.pipeline?'':meta.profile?.display_name||''}}
}
function readDate(v,epoch){
 if(!v)return '';
 if(/^\d{1,5}(\.\d+)?$/.test(v))return new Date(Date.UTC(epoch?1904:1899,epoch?0:11,epoch?1:30)+Math.floor(Number(v))*86400000).toISOString().slice(0,10);
 const parts=v.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/);
 if(parts)v=parts[3]+'-'+parts[2].padStart(2,'0')+'-'+parts[1].padStart(2,'0');
 if(!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v))||!new Date(v).toISOString().startsWith(v))throw Error('Check date '+v+' in the selected row');
 return v
}
function fromRow(row,epoch){
 const d=draft(),l=d.lead;
 for(const [i,k] of leadColumns.entries())l[k]=String(row[i]??'').trim();
 l.received=readDate(l.received,epoch);d.date=readDate(l.date,epoch);
 l.status=({P:'Provisional',X:'Cancelled',PROVISIONAL:'Provisional',CANCELLED:'Cancelled'})[l.originalStatus.toUpperCase()]||'Enquiry';
 l.source=/social|facebook|instagram|tiktok/i.test(l.referral)?'Social media':/web/i.test(l.referral)?'Web lead':/phone|call/i.test(l.referral)?'Phone call':/email/i.test(l.referral)?'Email':'Other';
 d.client=[l.first,l.last].filter(Boolean).join(' ')||l.company;
 d.phone=l.telephone;d.email=l.email;
 d.type=meta.types.find(t=>t===(l.typeId==='1'?'Wedding':'Other'))||meta.types[0];
 d.title=l.title||[d.client,d.type].filter(Boolean).join(' · ');
 if(l.budget)l.budget=Math.round(Number(l.budget.replace(/[£, ]/g,''))*100);
 if(l.approx)l.approx=Number(l.approx.replace(/,/g,''));
 for(const v of [l.budget,l.approx])if(v!==''&&(!Number.isSafeInteger(v)||v<0))throw Error('Check the budget and guest count in this row.');
 d.sessions[0].pax=l.approx||0;
 if(l.preference)d.venueId=meta.venues.find(v=>v.name.toLowerCase()===l.preference.toLowerCase())?.id||'';
 d.address=[l.venue1,l.venue2,l.venueTown,l.venueCounty,l.venuePostcode].filter(Boolean).join(', ');
 return d
}
function importBox(){
 const box=fold(main,'Import sales leads · Excel or CSV');
 p(box,'Use the Sale Leads template. Review and save each enquiry individually. A previous confirmation is recorded for reference only.');
 const file=el(box,'input');file.type='file';file.accept='.xlsx,.csv,.tsv';
 const result=el(box,'div');
 btn(box,'Read leads',async()=>{
  result.replaceChildren();
  if(!file.files.length)throw Error('Choose the completed template.');
  if(!globalThis.WeeklyImport)await new Promise((resolve,reject)=>{
   const script=document.createElement('script');script.nonce=importNonce;script.src='/planning-import.mjs';
   script.onload=resolve;script.onerror=()=>reject(Error('Could not load spreadsheet reader.'));document.head.append(script)
  });
  const sheets=await WeeklyImport.load(file.files[0]);
  const sheet=sheets.find(s=>s.name==='Sale Leads')||sheets[0];
  const header=sheet.rows.findIndex(row=>row[0]==='Enquiry Status'&&row[32]==='Email');
  const expected='Enquiry Status|Enquiry Date|Event Type ID|Referal Source|First Name|Last Name|Telephone|Mobile|Email|Company Name|Address Line 1|Address Line 2|Town|County|Postcode|Event Title|Guest Count|Guest Notes|Event Date|Allergen Notes|Event Approx Budget|Enquiry Desc|Venue Title|Address Line 1|Address Line 2|Town|County|Postcode|First Name|Last Name|Telephone|Mobile|Email';
  if(header<0||sheet.rows[header].slice(0,33).join('|').replace('Referral Source','Referal Source')!==expected)throw Error('Expected all 33 columns in Sale Leads order.');
  const rows=sheet.rows.map((row,i)=>[i,row]).filter(([i,row])=>i>header&&row.some(v=>String(v).trim()));
  if(!rows.length){p(result,'No completed leads found.');return}
  const choice={row:String(rows[0][0])};
  field(result,'Select enquiry',choice,'row','select',rows.map(([i,r])=>[String(i),'Row '+(i+1)+' · '+[r[4],r[5],r[9],r[15]].filter(Boolean).join(' ')]));
  btn(result,'Review enquiry',()=>edit(fromRow(sheet.rows[Number(choice.row)],sheet.date1904)))
 })
}
function leadForm(d){
 const l=d.lead??={status:'Enquiry'};
 const box=panel(main,'Enquiry · internal only');
 if(l.originalStatus)p(box,'Imported status '+l.originalStatus+' · event type ID '+l.typeId);
 const g=grid(box);
 field(g,'Booking status',l,'status','select',['Enquiry','Provisional','Cancelled']);
 field(g,'Enquiry date',l,'received','date');
 field(g,'Channel',l,'source','select',[['','Select channel'],...sourceOptions]);
 field(g,'Referral source',l,'referral');
 field(g,'Start time',l,'start','time');
 field(g,'Budget £',l,'budget','money');
 for(const [k,label] of Object.entries({approx:'Approximate guests',dayAdults:'Day adults',dayChildren:'Day children',eveningAdults:'Evening adults',eveningChildren:'Evening children'}))field(g,label,l,k,'number').min=0;
 field(g,'Caterer',l,'caterer');field(g,'Sales executive',l,'manager').readOnly=!!meta.pipeline;
 const group=(title,fields,kind)=>{
  const body=fold(box,title),g=grid(body);
  for(const [k,t] of Object.entries(fields)){
   if(k==='preference'){
    const venues=meta.venues.filter(v=>v.name&&v.enabled!==false&&v.active!==false),names=new Set();
    const choices=[['','Choose preferred venue']];
    for(const v of venues)if(!names.has(v.name)){names.add(v.name);choices.push([v.name,[v.shortCode,v.name].filter(Boolean).join(' · ')]);}
    if(l.preference&&!names.has(l.preference))choices.push([l.preference,l.preference+' · saved preference']);
    field(g,t,l,k,'select',choices);
   }else field(g,t,l,k,kind||'text');
  }
  return body
 };
 const primary=group('Primary contact & billing',{first:'First name',last:'Last name',mobile:'Mobile',company:'Company name',line1:'Address line 1',line2:'Address line 2',town:'Town',county:'County',postcode:'Postcode'});
 primary.open=true;
 btn(primary,'Use contact name in proposal',()=>{const v=[l.first,l.last].filter(Boolean).join(' ')||l.company;if(v)document.getElementById('clientName').value=d.client=v},'sub');
 group('Second contact',{secondFirst:'First name',secondLast:'Last name',secondPhone:'Telephone',secondMobile:'Mobile',secondEmail:'Email'});
 const loc=group('Venue preference & location',{preference:'Preferred venue',venue1:'Address line 1',venue2:'Address line 2',venueTown:'Town',venueCounty:'County',venuePostcode:'Postcode'});
 const preferred=loc.querySelector('select');
 const address=el(loc,'small',null,'sales-venue-address');
 const usePreferred=btn(loc,'Use preferred venue & address',()=>{
  const v=meta.venues.find(x=>x.name===l.preference&&x.enabled!==false&&x.active!==false);
  if(!v)throw Error('Choose an available venue first.');
  const select=document.getElementById('proposal-venue');if(!select)return;
  select.value=v.id;select.dispatchEvent(new Event('change',{bubbles:true}));
 },'sub');
 const showPreferred=()=>{
  const v=meta.venues.find(x=>x.name===l.preference&&x.enabled!==false&&x.active!==false);
  address.textContent=v?'Directory address · '+(v.address||'Not recorded'):'';
  usePreferred.hidden=!v;
 };
 preferred?.addEventListener('change',()=>{l.preference=preferred.value;showPreferred()});showPreferred();
 btn(loc,'Copy location to proposal',()=>document.getElementById('venueAddress').value=d.address=[l.venue1,l.venue2,l.venueTown,l.venueCounty,l.venuePostcode].filter(Boolean).join(', '),'sub');
 group('Event brief & catering notes',{brief:'Event details',guestNotes:'Guest notes',chef:'Chef notes',allergens:'Allergen notes'},'area');
}
function navigation(active,items){
 const bar=el(main,'nav',null,'screen workspaceTabs');
 bar.setAttribute('aria-label','Event proposal workspace');
 for(const [name,run] of items){
  if(!run)continue;
  const current=name===active;
  const tab=btn(bar,name,run,current?'':'sub');
  if(current){tab.setAttribute('aria-current','page');tab.disabled=true}
 }
 return bar
}
function sectionTabs(name){
 navigation(name,[['Enquiries',home],['Create proposal',meta.sales&&(()=>edit(draft()))],['Client CRM',meta.sales&&customerCRMPage],['Gallery',meta.sales&&galleryPage],['Settings',meta.admin&&settingsPage]])
}
let queue='All';
function stageOf(r){
 if(r.stage==='Confirmed')return 'Confirmed events';
 if(r.stage==='Signed')return r.approvedAt||r.deposit>0&&r.paid>=r.deposit?'Approved':'Awaiting approval';
 return r.booking==='Cancelled'?'Cancelled':'Enquiry'
}
function inQueue(r,q){return q==='All'||stageOf(r)===q||q==='Signed'&&['Signed','Releasing','Confirmed'].includes(r.stage)}
function pipeline(root,draw){
 const nav=el(root,'nav');
 function display(){
  nav.replaceChildren();
  for(const q of ['All','Enquiry','Signed','Awaiting approval','Approved','Confirmed events','Cancelled']){
   const n=meta.rows.filter(r=>inQueue(r,q)).length;
   btn(nav,q+' · '+n,()=>{queue=q;display();draw()},queue===q?'':'sub').setAttribute('aria-pressed',String(queue===q))
  }
 }
 display()
}
function companyCard(root,b){
 const card=el(root,'div',null,'brand');
 if(b.logo){const logo=el(card,'img');logo.src=b.logo;logo.alt=b.name||'Ragasaan'}
 el(card,'strong',b.name||'Ragasaan');
 p(card,[b.address,[b.phone,b.email,b.website].filter(Boolean).join(' · '),[b.registration&&'Company '+b.registration,b.vat&&'VAT '+b.vat].filter(Boolean).join(' · ')].filter(Boolean).join('\n'))
}
`;


