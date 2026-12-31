import {labels,merge} from './sales-studio.mjs';
export const studioStyle=`
.ribbon{display:flex;gap:12px;overflow:auto;scroll-snap-type:x mandatory;padding:8px 0}
.ribbon>figure,.ribbon>article{flex:0 0 min(80%,280px);scroll-snap-align:start;margin:0;background:#f9f3e6;border:1px solid #b99852;border-radius:9px;padding:12px}
.ribbon :is(video,img){height:180px;object-fit:contain}
.social{display:flex;flex-wrap:wrap;gap:10px;padding:14px;justify-content:center}
a{color:#15535a}.social a{border-radius:40px;border:1px solid #aa8035;padding:8px 15px;text-decoration:none}
.dark a{background:#143d43;color:white}.simple a{border:none;text-decoration:underline}
dialog{width:min(850px,96vw);max-height:94dvh;border:1px solid #b99852;border-radius:10px;padding:20px;color:#153d43}
dialog img{max-height:75vh}.ribbon img{cursor:zoom-in;object-fit:cover}
.workspaceTabs{display:flex;flex-wrap:wrap;gap:6px;padding:8px 0;margin-bottom:14px;border-bottom:1px solid #ba954a}
.workspaceTabs button{margin:0}.workspaceTabs [aria-current]{opacity:1;cursor:default}
.previewNote{padding:12px 16px;background:#fff7de;border-left:4px solid #b68c37}
.toolbar{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.toolbar>label{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.toolbar select{width:auto;max-width:100%}
.toolbar details{padding:8px 14px;margin:0}
.toolbar details[open]{flex-basis:100%}
@media(max-width:600px){.toolbar{font-size:13px}.toolbar button,.toolbar details{padding:7px}.toolbar label{font-size:12px}.toolbar select{font-size:14px}}
dialog::backdrop{background:#153d43aa}
progress{width:100%;accent-color:#18615a}section.warn{border:2px solid #b07422}
@media print{body.document>*:not(dialog){display:none!important}body.document dialog{position:static;width:100%;padding:0;overflow:visible;max-height:none;border:none}dialog{break-inside:auto}}
`;
export const studioCode='const labels='+JSON.stringify(labels)+';const mergeTemplate='+merge.toString()+';'+String.raw`
let design={},language='',tracked=new Set();
function track(kind){
 if(client&&design.features?.activity&&!tracked.has(kind)){tracked.add(kind);api('activity',{kind}).catch(()=>tracked.delete(kind))}
}
function link(root,name,url){
 if(!url||!/^https:\/\//i.test(url))return;
 const a=el(root,'a',name);a.href=url;a.rel='noopener noreferrer';a.target='_blank';return a
}
function footer(root,c){
 const row=el(root,'div',null,'social screen '+(c.theme==='Simple text'?'simple':c.theme==='Dark teal'?'dark':''));
 for(const [k,v] of Object.entries(c.social))link(row,k+' ↗',v);
 if(!row.children.length)row.remove()
}
function settingsPage(){
 clear();main.oninput=null;sectionTabs('Settings');const {config:c,version}=structuredClone(meta.studio);
 el(main,'small','ADMIN   /   SETTINGS   /   VERSION '+version);
 el(main,'h1','Proposal settings');
 p(main,'Defaults apply to new drafts. Existing terms and instalments stay with each proposal. Reminder rules and appearance apply to current invitations.');
 templateDesigner(c);
 const company=fold(main,'Company profile · About Ragasaan');company.open=true;
 p(company,'Logo and contact details come from Master Settings.');
 companyCard(company,meta.brand);
 field(company,'About Ragasaan & welcome · default for new proposals',c,'intro','area').rows=5;
 const terms=fold(main,'Contract & payment templates');terms.open=true;
 field(terms,'Ragasaan terms & conditions',c,'terms','area').rows=8;
 field(terms,'Payment terms',c,'payment','area');
 field(terms,'Approved payment link · optional, non-Stripe HTTPS',c,'paymentLink','url');
 el(terms,'small','Leave blank until approved. A saved link appears after signing on proposals saved with this setting.');
 field(terms,'Invitation validity in days (1–365)',c,'validDays','number');
 const plan=fold(main,'Instalment defaults'),rows=el(plan,'div');
 function redraw(){
  rows.replaceChildren();
  c.plan.forEach((v,i)=>{const g=grid(rows);field(g,'Milestone',v,'name');field(g,'Percentage',v,'percent','number').step='0.01';
   field(g,'Days before event',v,'days','number');field(g,'Due on draft creation instead',v,'booking','checkbox');
   btn(g,'Remove',()=>{c.plan.splice(i,1);redraw()},'sub')})
 }
 redraw();btn(plan,'Add instalment',()=>{c.plan.push({name:'',percent:0,days:0,booking:false});redraw()});
 const mail=fold(main,'Automated reminder emails');
 p(mail,meta.mailReady?'Scheduled sending configured. Check mailbox and trigger before enabling.':'Automatic reminders are disabled.');
 field(mail,'Enable reminder emails',c,'enabled','checkbox');field(mail,'Escalate overdue and final notices to Sales',c,'escalate','checkbox');
 field(mail,'Earliest hour · UK time (0–23)',c,'hour','number');
 p(mail,'Use comma-separated days. 0 means the deadline itself. Completed actions and expired invitations are skipped. Failed attempts are flagged to Sales.');
 for(const [i,r] of c.rules.entries()){
  const f=fold(mail,r.name);field(f,'Enabled',r,'on','checkbox');
  field(f,i===0?'Days after sharing':i===2?'Days overdue':'Days before deadline',r,'days');
  if(i>=3)field(f,'Deadline · days before event',r,'lead','number');
  field(f,'Subject',r,'subject');field(f,'Message',r,'body','area');
  el(f,'small','{client} {event} {date} {amount} {planner} {link}');
  const out=el(f,'article');
  const preview=()=>{out.replaceChildren();const vars={client:'Anaya',event:'Wedding',date:'2027-06-10',amount:'£500.00',planner:'Maya',link:'[Private link]'};
   el(out,'strong',mergeTemplate(r.subject,vars));p(out,mergeTemplate(r.body,vars))};
  f.oninput=preview;preview()
 }
 const appearance=fold(main,'Gallery, appointments & client features'),g=grid(appearance);
 const names=['Gallery ribbon','Suggest company and venue media automatically','Progress tracker','Event countdown','Package comparison','Appointment booking','Document centre','Engagement history','Language selector','Social links'];
 ['gallery','autoGallery','progress','countdown','comparison','appointments','documents','activity','languages','social'].forEach((k,i)=>field(g,names[i],c.features,k,'checkbox'));
 field(appearance,'Appointment booking URL · HTTPS',c,'booking','url');
 p(appearance,'Manage private photos, clips and captions in the Sales gallery. Choose a personal welcome clip in each proposal.');
 const socials=fold(main,'Social media links & footer design');
 field(socials,'Style',c,'theme','select',['Gold outline','Dark teal','Simple text']);const sg=grid(socials);
 for(const k of Object.keys(c.social))field(sg,k,c.social,k,'url');
 const preview=el(socials,'div');socials.oninput=()=>{preview.replaceChildren();footer(preview,c)};socials.oninput();
 const languages=fold(main,'Languages · client navigation and actions'),list=el(languages,'div');
 p(languages,'Blank labels use English. Contract text, messages and catalogue content stay in their original language.');
 function show(){
  list.replaceChildren();c.translations.forEach((t,i)=>{
   const row=fold(list,t.name||'New language');field(row,'Language name',t,'name');field(row,'Language code',t,'code');
   const g=grid(row);labels.forEach((label,j)=>field(g,label,t.words,j));btn(row,'Remove language',()=>{c.translations.splice(i,1);show()},'sub')
  })
 }
 show();btn(languages,'Add language',()=>{c.translations.push({name:'',code:'',words:labels.map(()=>'')});show();list.lastChild.open=true});
 const bar=el(main,'div',null,'actions');btn(bar,'Save settings',async()=>{await api('settings',{version,config:c});await home();alertUser('Settings saved · v'+(version+1))});btn(bar,'Cancel',home,'sub')
}
function reminderControls(root,d){
 const box=fold(root,'Event reminder overrides');
 field(box,'Pause all reminders',d,'pause','checkbox');d.muted??=[];d.deadlines??={};
 for(const [i,r] of meta.studio.config.rules.entries()){
  const n=field(box,'Skip '+r.name,{skip:d.muted.includes(i)},'skip','checkbox');
  n.onchange=()=>d.muted=n.checked?[...d.muted,i]:d.muted.filter(v=>v!==i);
  if(i>=3)field(box,r.name+' deadline · blank uses company rule',d.deadlines,i,'date')
 }
 return box
}
function documentPage(title,render){
 const box=el(document.body,'dialog');box.onclose=()=>box.remove();document.body.classList.add('document');
 box.addEventListener('close',()=>document.body.classList.remove('document'));
 btn(box,'Back to proposal',()=>box.close(),'sub');btn(box,'Print / save PDF',()=>print());
 el(box,'h1',title);render(box);box.showModal()
}
async function showSignedCopy(){
  const {snapshot:s,bookingCode}=await api('contract');
  documentPage('Ragasaan · Signed proposal',a=>{
   el(a,'small','Event ref '+(bookingCode||id.slice(0,8).toUpperCase())+' · R'+s.signature.revision+' · '+s.signature.at);
   el(a,'h2',s.title);p(a,[s.client,s.email,date(s.date),s.venue,s.hall,s.address,s.venueContact].filter(Boolean).join(' · '));p(a,s.intro);
   functionSummary(a,s,bookingCode);menuSummary(a,s);if(s.facilitySummary)hospitality(a,s);
   for(const m of currentFilms.filter(m=>m.kind==='youtube'&&[s.welcome,...s.media,...s.lines.map(l=>l.media)].includes(m.id)))filmCard(a,m,false,true);
   for(const v of s.sessions)p(a,[v.time,v.name,v.hall,v.pax+' guests'].filter(Boolean).join(' · '));
   costSummary(a,s);
   for(const v of s.schedule)p(a,v.name+' · '+date(v.due)+' · '+gbp(v.amount));
   p(a,s.payment);el(a,'h2','Terms & conditions');p(a,s.terms);if(s.privacy)privacy(a,s);
   for(const v of s.guestCounts||[])p(a,'Submitted for review · '+v.name+' · '+v.pax+' guests');
   if(s.guests)p(a,'Guest count submitted for review · '+s.guests);
   for(const q of s.requests||[])p(a,[q.text,...q.choices,...(q.selections||[]).map(v=>[v.session,v.name,...(v.items||[])].join(' · ')),q.reply?.message].filter(Boolean).join('\n'));
   p(a,s.signature.agreement);p(a,s.signature.name+' · '+s.signature.email);el(a,'small',s.signature.documentHash)
  })
}
function documents(root,d,r,total){
 const terms=()=>{track('Terms');documentPage('Ragasaan · Terms & conditions',a=>{
  el(a,'small',d.title+' · Event ref '+(r.bookingCode||id.slice(0,8).toUpperCase())+' · Settings v'+(d.version||0)+' · Proposal R'+(d.signature?.revision||r.rev));
  p(a,d.terms);privacy(a,d);el(a,'h2','Payment terms');p(a,d.payment);
  for(const v of d.schedule)p(a,v.name+' · '+date(v.due)+' · '+gbp(v.amount));
  if(d.signature)p(a,d.signature.name+' · '+d.signature.at+' · '+d.signature.agreement)
 })};
 btn(root,'Terms & conditions',terms,'sub');
 if(!design.features.documents)return;
 const centre=fold(root,'Documents');centre.ontoggle=()=>{if(centre.open)track('Documents')};
 btn(centre,'Terms & conditions',terms,'sub');if(!d.signature)btn(centre,'Print draft',()=>print(),'sub');
 else btn(centre,'Signed proposal',showSignedCopy,'sub');
 btn(centre,'Pro forma invoice',()=>documentPage('Ragasaan · Pro forma invoice',a=>{
  p(a,d.title+' · '+d.client+' · Event ref '+(r.bookingCode||id.slice(0,8).toUpperCase())+' · R'+r.rev);
  functionSummary(a,d,r.bookingCode);
  costSummary(a,d,false);
  for(const v of r.supplements)p(a,v.name+' · '+gbp(v.amount));
  p(a,'Total incl. VAT '+gbp(total)+' · Outstanding '+gbp(total-r.paid));p(a,liveProposal?'Not a VAT invoice':'Staging preview · Not a VAT invoice')
 }),'sub');
 r.receipts.forEach((v,i)=>btn(centre,'Receipt '+(i+1)+' · '+gbp(v.amount),()=>documentPage(v.amount<0?'Ragasaan · Refund receipt':liveProposal?'Ragasaan · Payment receipt':'Ragasaan · Receipt preview',a=>{
  p(a,d.title+' · '+d.client+' · Event ref '+(r.bookingCode||id.slice(0,8).toUpperCase()));p(a,date(v.stamp)+' · '+v.method+' · '+gbp(v.amount));if(!liveProposal)p(a,'Staging only')
 }),'sub'))
}
function dashboard(hero,d,r){
 const f=design.features;
 if(f.countdown){
  const days=(Date.parse(d.date)-Date.parse(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London'}).format(new Date())))/86400000;
  if(days>=0){el(hero,'strong',String(days)+' ');el(hero,'span','Days to go')}
 }
 if(f.progress){
  const tasks=['Signature','Payments','Food menu','Drinks package','Guest numbers'],done=[r.done[0],r.paid>0&&r.paid>=d.schedule.reduce((a,v)=>a+v.amount,0)+r.supplements.reduce((a,v)=>a+v.amount,0),...r.done.slice(3)];
  const bar=el(hero,'progress');bar.max=5;bar.value=done.filter(Boolean).length;bar.ariaLabel='Progress';
  const g=el(hero,'div',null,'progressTasks');tasks.forEach((name,i)=>{const a=el(g,'div');el(a,'strong',done[i]?'✓ ':'○ ');el(a,'span',name)})
 }
 if(f.appointments&&design.booking){const a=link(el(hero,'div',null,'screen'),'Book an appointment',design.booking);if(a)a.onclick=()=>track('Appointment')}
}
function translate(root){
 const t=design.translations?.find(v=>v.code===language);
 for(const n of root.querySelectorAll('h2,button,summary,label,span,a')){
  for(const child of n.childNodes)if(child.nodeType===3){
   const i=labels.indexOf(child.original||child.data);if(i<0)continue;
   child.original=labels[i];child.data=t?.words[i]||labels[i]
  }
 }
}
function languages(root,preview=false){
 if(!(client||preview)||!design.translations.length)return;
 const picker=field(root,'Language · navigation', {language},'language','select',[['','English'],...design.translations.map(t=>[t.code,t.name])]);
 picker.onchange=()=>{language=picker.value;translate(main)};
 queueMicrotask(()=>translate(main))
}
`;
