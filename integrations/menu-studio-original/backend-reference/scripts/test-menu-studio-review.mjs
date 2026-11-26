import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const html=fs.readFileSync('index.html','utf8');
const client=fs.readFileSync('security-app.js','utf8');
const worker=fs.readFileSync('security/review-only-security-worker.js','utf8');
const pass=(label,condition)=>{assert.ok(condition,label); console.log('PASS',label)};
const section=(start,end)=>{const a=html.indexOf(start),b=html.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,'Section bounds '+start);return html.slice(a,b)};

// Parse ALL inline application scripts. No network or deployment required.
let inlineCount=0;
for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  if(/\bsrc\s*=/.test(m[1])||/\btype\s*=\s*["'](?:module|application\/json)/.test(m[1]))continue;
  if(m[2].trim()){new vm.Script(m[2],{filename:'index.html inline '+(++inlineCount)});}
}
new vm.Script(client,{filename:'security-app.js'});
const invitations=fs.readFileSync('role-invitations.js','utf8');
new vm.Script(invitations,{filename:'role-invitations.js'});
pass('Reusable role invitation link UI, no email dependency, Administrator approval',
 html.includes('id="rs-invite-activate-form"')&&html.includes('id="rs-invite-max-uses"')&&
 !html.includes('id="rs-client-invite-email"')&&!html.includes('id="rs-invite-request-code"')&&
 html.includes('./role-invitations.js')&&client.includes('RagaInvite?.entry')&&
 invitations.includes("'/invitations/register'")&&
 invitations.includes('data-invite-approve')&&invitations.includes('data-invite-revoke')&&
 !invitations.includes('RESEND_API_KEY'));

pass('Default browser viewport is login-locked before scripts execute',
  /<body\s+class="ragasaan-locked\b/.test(html));
pass('Unauthenticated staff UI stays behind the login gate',
  /function showPublic\(\)[\s\S]*?document\.body\.classList\.add\('ragasaan-locked'\)/.test(client)
  && !/function showPublic\(\)[\s\S]{0,700}document\.body\.classList\.remove\('ragasaan-locked'\)/.test(client));

pass('Word export removed without touching PDF renderer',
  !html.includes('Download Word (.docx)') && !html.includes('RagasaanWordActions') &&
  !html.includes('word-layout.js') && !client.includes("'exportFormatWord'") &&
  !client.includes("'exportClientSummaryWord'"));
new vm.Script(worker.replace('export default {','const stagedWorker = {'),{filename:'worker reference'});
pass('JavaScript syntax: '+inlineCount+' inline scripts, client and Worker reference',inlineCount>=5);

// Evaluate real serving-style and print-routing functions without a browser.
const modelCode=section('const RAGA_SESSION_MODES=','function defaultServiceTypes(session){');
const routingCode=section('function ragaAllowedFormats(session,course){','function selectedEventSession(){');
const modelCtx={
  sessionKind:session=>session.kind||'custom',
  eventRecords:[],
  eventSessions:[],
  state:{formatMenus:{},layout:'a4',event:{}},
  MENU_FORMATS:['a4','a4-live','half-a4','a8-grid','foldtags-grid','a6-grid','canape-grid'],
  ensureSessionServices:session=>session.courseServices||{},
};
vm.runInNewContext(modelCode+routingCode+ 'globalThis.rules={sessionChoices,sessionMode,availableCourses,courseDisplay,ragaEnsureStations,ragaRouteSessionItems,ragaAllowedFormats,ragaInitialFormats,effectiveItemFormats,normalizeEventFormatRecords};',modelCtx);
const rules=modelCtx.rules;
const offered=Array.from(rules.sessionChoices({id:'breakfast'}),row=>row[0]);
assert.deepEqual(offered,['Buffet','Thali','Multi Stations','Plated Service','Bowl Food','Canapé','Live Station','Other']);
pass('Every meal session offers all serving styles',true);
for(const mode of ['Buffet','Thali']){
  const session={id:'any-meal',serviceMode:mode,kind:'custom'};
  assert.deepEqual(Array.from(rules.availableCourses(session)),['Other']);
  assert.equal(rules.courseDisplay(session,'Other'),'General / Buffet Items');
  assert.deepEqual(Array.from(rules.ragaInitialFormats(session,'Other')),['a4','foldtags-grid']);
}
pass('Buffet and Thali: one General section, A4 and FoldTags defaults',true);
const stationSession={id:'lunch',serviceMode:'Regular Buffet',kind:'lunch'};
assert.equal(rules.sessionMode(stationSession),'Multi Stations');
assert.equal(rules.availableCourses(stationSession).length,6);
assert.deepEqual(Array.from(rules.ragaInitialFormats(stationSession,'station:station-1')),['a4','foldtags-grid']);
pass('Legacy Regular Buffet becomes six editable Multi Stations, each A4+FoldTags',true);
const plated={id:'dinner',serviceMode:'Plated Service',kind:'dinner',courseServices:{Starter:'Plated Service','Main Course':'Buffet',Dessert:'Thali'}};
assert.deepEqual(Array.from(rules.availableCourses(plated)),['Canapé','Live Station','Starter','Main Course','Dessert']);
assert.deepEqual(Array.from(rules.ragaInitialFormats(plated,'Canapé')),['foldtags-grid']);
assert.deepEqual(Array.from(rules.ragaAllowedFormats(plated,'Starter')),['half-a4']);
assert.deepEqual(Array.from(rules.ragaInitialFormats(plated,'Main Course')),['a4','foldtags-grid']);
assert.deepEqual(Array.from(rules.ragaInitialFormats(plated,'Live Station')),['a4-live']);
pass('Plated courses route correctly: Table Menu Card, Canapé FoldTags, buffet A4/FoldTags and Live A4',true);
modelCtx.eventSessions=[plated];
modelCtx.eventRecords=[{eventUid:'1',sessionId:'dinner',name:'Starter One',menuCourse:'Starter',printFormats:['half-a4']},{eventUid:'2',sessionId:'dinner',name:'Main Two',menuCourse:'Main Course',printFormats:['a4','foldtags-grid']}];
assert.equal(rules.ragaRouteSessionItems(plated,'Multi Stations'),true);
assert.equal(modelCtx.eventRecords.length,2);
assert.ok(modelCtx.eventRecords.every(row=>row.menuCourse.startsWith('station:')));
assert.ok(modelCtx.eventRecords.every(row=>row.printFormats.includes('a4')&&row.printFormats.includes('foldtags-grid')));
assert.equal(rules.ragaRouteSessionItems(plated,'Plated Service'),true);
assert.equal(modelCtx.eventRecords[0].menuCourse,'Starter');
assert.equal(modelCtx.eventRecords[1].menuCourse,'Main Course');
pass('Switching meal style keeps dishes, restores plated categories and resets format defaults',true);
pass('Unlimited station controls are present',html.includes("act==='add-station'")&&html.includes("act==='remove-station'")&&html.includes('function ragaAddCardStation')&&html.includes('function ragaRemoveCardStation'));
pass('A4 PDF pages separate Multi Stations',
  html.includes("stationName:station.name") && html.includes('fitPaginated(rows,subset=>makeBuffet(subset,session,stationName))'));
pass('Live Station A4 grouped and auto-paginated',html.includes('const makeLiveStation=')&&html.includes('fitPaginated(group.rows,makeLiveStation'));
pass('Tag sheets separated by station/course',html.includes("if(isMultiStationMode(session)||isCourseWise(session))")&&html.includes('tagGroups.push({session,rows,course})'));

pass('Allergen tick editors and confirmation present',html.includes('function ragaTickMarkup')&&html.includes('function ragaCardTicks')&&html.includes('data-raga-manual-check')&&html.includes('data-summary-allergen-field'));
pass('A4/Table/A6 start with 28 title, 15 dish, 12 description and all formats retain allergen 12',html.includes("titleFontSize:['a4','half-a4','a6-grid'].includes(fmt)?28:10")&&html.includes('dishNameFontSize:15')&&html.includes("descFontSize:['a4','half-a4','a6-grid'].includes(fmt)?12:10")&&html.includes('allergenFontSize:12'));
pass('Preview drag controls are positioned, not allocated layout space',html.includes('.raga-drag-handle{position:absolute!important'));
pass('Preview-only empty lines collapse',html.includes('.print-sheet .leading-tight:empty'));
pass('FoldTags use equal halves',html.includes('const topHeight=3;')&&html.includes('height:3cm;flex:0 0 50%'));
pass('Existing A8, FoldTags and Canape sheet identifier retained',html.includes('raga-tag-sheet-session')&&html.includes("const compact=fmt!=='a6-grid'"));
pass('Print Studio has final preview and page navigation',html.includes('raga-studio-page-choice')&&html.includes('window.ragaStudioChoose')&&html.includes('raga-preview-only-hidden'));
pass('Event Summary has dedicated Instant Print route',html.includes("if(document.getElementById('tab-summary')&&!document.getElementById('tab-summary').classList.contains('hidden')){printEventSummary();return;}"));

pass('JSON event backup remains available',
  html.includes('function downloadEventFile()') && html.includes('async function importEventFile(e)'));
pass('PDF and Print remain intact',
  html.includes('async function downloadPDF()') && html.includes('function triggerPrint()') &&
  html.includes('function printEventSummary()'));

pass('Cloud records sorted then limited to latest twenty in UI',client.includes('const visible=s.cloudShowArchive?sorted:sorted.slice(0,20)'));
pass('Cloud planner filter and older-record archive exist',client.includes('rs-cloud-planner-filter')&&client.includes('rs-cloud-archive-toggle'));
pass('All records retained in client state, not deleted by twenty-row display',client.includes('s.events=Array.isArray(result.events)?result.events:[];'));
pass('Feedback heading and message editable on print preview',html.includes('data-preview-text="feedbackTitle"')&&html.includes('data-preview-text="feedbackMessage"'));
pass('Feedback editable in Admin QR settings without requiring uploaded QR image',html.includes('raga-feedback-title-input')&&html.includes('raga-feedback-message-input')&&html.includes('ragaUpdateFeedbackCopy')&&html.includes('id="rs-feedback-copy-save"'));
pass('Feedback text still persists in menu design data',html.includes("'feedbackTitle','feedbackMessage'"));
pass('Feedback fields and editor have no dedicated print spacing',html.includes('id="raga-feedback-copy-editor" class="no-print'));
pass('Review-only Worker provides saved timestamps',worker.includes('createdAt:event.created_at,updatedAt:event.updated_at'));
pass('Review-only Worker orders authenticated library by latest update',worker.includes("SELECT * FROM events WHERE status!='archived' ORDER BY COALESCE(updated_at,created_at) DESC,created_at DESC LIMIT 500"));
pass('Company logo publishing automatically resizes high-resolution files',client.includes('async function ragaOptimiseCompanyLogo(file,progress)')&&client.includes("canvas.toBlob(resolve,'image/webp',quality)"));
pass('Company logo publishing checks the stored D1 logo before claiming success',client.includes("const confirmed=await fetchCompanyLogo()")&&client.includes('Company logo published and verified. It will appear for all users on refresh.'));
pass('Company logo publishing surfaces API failures beside uploader',client.includes("setStatus('Company logo not confirmed: '"));
pass('Company logo publishing remains admin-only',client.includes("if(s.user?.role!=='admin'){setStatus"));
pass('Feedback heading and message remain editable in Print/PDF',
  html.includes('raga-feedback-title-input')&&html.includes('raga-feedback-message-input')&&
  html.includes('data-preview-text="feedbackTitle"')&&html.includes('data-preview-text="feedbackMessage"'));

// Logo publisher must accept oversized PNG/JPEG/WebP via browser-only WebP optimisation.
pass('Company logo has an accessible Admin publishing status',html.includes('id="rs-company-status"')&&html.includes('aria-live="polite"'));
pass('Logo publish checks actual server save and verifies the GET response',
     client.includes("const response=await call('/admin/company-logo','PUT',{image})") &&
     client.includes("if(response?.updated!==true)") &&
     client.includes("if(confirmed!==image)"));
pass('Company logo supports auto-resizing rather than rejecting at 150 KB',
     client.includes('async function ragaOptimiseCompanyLogo(file,progress)') &&
     client.includes("canvas.toBlob(resolve,'image/webp',quality)") &&
     client.includes('compressed.size<=145000'));
const logoStart=client.indexOf('function ragaReadLogoDataUrl(blob){');
const logoEnd=client.indexOf('async function publishCompanyLogo(remove=false){',logoStart);
assert.ok(logoStart>=0&&logoEnd>logoStart,'Logo optimiser must have a bounded function body');
const readPayload='data:image/webp;base64,TU9DSw==';
class MockFileReader {
  readAsDataURL(blob){this.result=blob.mockData||readPayload;this.onload?.();}
}
class MockImage {
  naturalWidth=2400;
  naturalHeight=1200;
  set src(v){this.onload?.();}
}
let encoded=0,revoked=false;
const canvas={width:0,height:0,getContext(){return {clearRect(){},drawImage(){}};},
 toBlob(cb,mime,quality){encoded++;cb({type:mime,size:100000,mockData:readPayload});}};
const logoCtx={FileReader:MockFileReader,Image:MockImage,
 URL:{createObjectURL(){return 'blob:mock';},revokeObjectURL(){revoked=true;}},
 document:{createElement(type){assert.equal(type,'canvas');return canvas;}},
 console};
vm.runInNewContext(client.slice(logoStart,logoEnd)+'globalThis.optimise=ragaOptimiseCompanyLogo;',logoCtx);
assert.equal(await logoCtx.optimise({type:'image/png',size:600000}),readPayload);
assert.equal(encoded,1);
assert.equal(revoked,true);
pass('Oversized PNG is converted and object URL released',true);
assert.equal(await logoCtx.optimise({type:'image/png',size:100000,mockData:'data:image/png;base64,U01BTEw='}),'data:image/png;base64,U01BTEw=');
pass('Already-small logo is preserved unchanged',true);

pass('Company logo publish button click is delegated even if panel rerenders',
  client.includes("document.addEventListener('click',event=>{") &&
  client.includes("event.target.closest?.('#rs-company-publish, #rs-company-remove')") &&
  client.includes("Checking administrator session..."));
pass('Expired Admin sessions receive visible response on publish',
  client.includes("Only a signed-in Administrator can publish the shared company logo.") &&
  client.includes("status.textContent=detail"));
pass('Logo selection reports filename and size next to the button',
  client.includes("Selected '+file.name+' (") &&
  client.includes("Click Publish Company Logo to save for all users."));
// Execute the actual publisher against mocked UI/auth data, not just source text.
const publisherStart=client.indexOf('async function publishCompanyLogo(remove=false){');
const publisherEnd=client.indexOf('async function loadChoiceOptions(){',publisherStart);
assert.ok(publisherStart>=0&&publisherEnd>publisherStart,'Logo publishing function found');
const logoStatus={textContent:''}, logoPublishBtn={disabled:false}, logoRemoveBtn={disabled:false};
let apiCalls=0;
const elements={'rs-company-status':logoStatus,'rs-company-publish':logoPublishBtn,'rs-company-remove':logoRemoveBtn,'rs-company-upload':{files:[]}};
const publishContext={
  s:{user:{role:'planner'}},
  $:id=>elements[id],
  msg(){},
  confirm:()=>true,
  ragaOptimiseCompanyLogo:async()=>{throw Error('Must not optimise for a planner');},
  call:async()=>{apiCalls++;return {updated:true}},
  fetchCompanyLogo:async()=>'',
  window:{ragaClearPublishedCompanyLogo(){}},
};
vm.runInNewContext(client.slice(publisherStart,publisherEnd)+'globalThis.publish=publishCompanyLogo;',publishContext);
await publishContext.publish(false);
assert.match(logoStatus.textContent,/Only a signed-in Administrator/);
assert.equal(apiCalls,0);
publishContext.s.user.role='admin';
await publishContext.publish(false);
assert.match(logoStatus.textContent,/Please select a company logo/);
assert.equal(apiCalls,0);
pass('Actual publisher displays status for expired/insufficient permissions and missing upload',true);
// Repository audit safety checks: the browser build must exclude non-site source.
const manifest=fs.readFileSync('scripts/build-menustudio.mjs','utf8');
const productionWorkflow=fs.readFileSync('.github/workflows/verify-cloudflare-production.yml','utf8');
pass('Cloudflare is the sole production verifier; inactive Pages build removed',
  !fs.existsSync('.github/workflows/deploy-pages.yml')&&!fs.existsSync('.nojekyll')&&
  productionWorkflow.includes('scripts/check-cloudflare-live.mjs --strict --retry'));
pass('Static builds remove stale output and exclude Pages-only marker',
  manifest.includes('await rm(output, { recursive: true, force: true });')&&!manifest.includes("'.nojekyll'"));
pass('Build excludes Python and reference Worker',manifest.includes("'index.html'")&&manifest.includes("'assets/company-logo.png'")&&!manifest.includes("'app.py'")&&!manifest.includes("'security/review-only-security-worker.js'"));
pass('PO app source retained separately',fs.existsSync('app.py')&&fs.existsSync('requirements.txt'));
pass('Old contradictory root release notes removed',!fs.existsSync('DEPLOY_README.md')&&!fs.existsSync('README_DEPLOY.md')&&!fs.existsSync('READ_ME_FIRST.txt')&&!fs.existsSync('README_UPDATE.txt'));
pass('Repo audit and canonical README present',fs.existsSync('docs/REPOSITORY_AUDIT.md')&&fs.existsSync('README.md'));
pass('App UI scrollbar size and larger controls scoped to screen',html.includes('id="raga-ux-scale-2026"')&&html.includes('width:4mm !important')&&html.includes('font-size:20px !important'));

// One official colourful light app theme, with separate menu-design themes.
const securityCss=fs.readFileSync('security.css','utf8');
pass('The dark application theme selector is removed and old dark settings are ignored',
  !html.includes('id="header-app-theme"') &&
  html.includes('class="ragasaan-locked app-light h-full') &&
  html.includes("state.appTheme='light'") &&
  html.includes("applySharedLogos(); applyAppTheme('light')"));
pass('The same colourful light UI extends across staff, admin, cloud and client panels',
  securityCss.includes('SINGLE COLORFUL APPLICATION THEME') &&
  securityCss.includes('body.app-light #tab-builder') &&
  securityCss.includes('body.app-light #tab-export') &&
  securityCss.includes('body.app-light .raga-login-card') &&
  securityCss.includes('body.app-light .raga-cloud-sheet'));

// Test actual title/sentence/case logic; keep allergen database strings untouched.
const caseFunctions=section('const RAGA_CASE_OPTIONS=', 'function showStartupLogos() {');
const caseContext={state:{layout:'a4',designs:{a4:{
 dishTextCase:'title',descriptionTextCase:'sentence',allergenTextCase:'upper'
}}}};
caseContext.window=caseContext;
vm.runInNewContext(fs.readFileSync('allergen-labels.js','utf8'),caseContext);
vm.runInNewContext(caseFunctions+'globalThis.textCase={ragaFormatTypography,ragaDisplayText};',caseContext);
assert.equal(caseContext.textCase.ragaFormatTypography('MILK and egg','title'),'Milk And Egg');
assert.equal(caseContext.textCase.ragaFormatTypography('MILK and egg','upper'),'MILK AND EGG');
assert.equal(caseContext.textCase.ragaFormatTypography('MILK and egg','lower'),'milk and egg');
assert.equal(caseContext.textCase.ragaFormatTypography('MILK and egg','original'),'MILK and egg');
assert.equal(caseContext.textCase.ragaFormatTypography('milk and EGGS. may CONTAIN sesame','sentence'),
  'Milk and eggs. May contain sesame');
assert.equal(caseContext.textCase.ragaDisplayText('Milk and Eggs','allergen'),'MILK AND EGGS');
pass('Real capitalization formatter supports all five choices per print format',true);
pass('Manual item forms apply chosen casing while checkboxes retain canonical allergen values',
  html.includes("ragaDisplayText(get('manual-name'),'dish')") &&
  html.includes("ragaDisplayText(get('name')?.value.trim()||'','dish')") &&
  html.includes("value=\"'+safe(v)+'\"") &&
  html.includes("safe(ragaDisplayText(v,'allergen'))"));
pass('Allergen print/preview uses bold, dark-red #8B1E20 and separate amber may-contain',
  html.includes('class="raga-declared-allergens"') &&
  html.includes('style="color:#8B1E20;font-weight:800"') &&
  html.includes('class="raga-maycontain-allergens"') &&
  html.includes('style="color:#704600;font-weight:650"') &&
  html.includes('id="ragasaan-allergen-print-emphasis"') &&
  html.includes('print-color-adjust:exact'));
pass('A4 event summary and client preview also use bold dark-red allergen styling',
  html.includes('.summary-item-allergens{color:#8B1E20;font-weight:800}') &&
  securityCss.includes('color:#8B1E20;font-weight:800'));
pass('Allergen colour policy retained for PDF/Print',
  html.includes('class="raga-declared-allergens"') && html.includes('style="color:#8B1E20;font-weight:800"'));

// xxxxxx.docx final-update regression gates. No deployment.
const dinnerModes=['Buffet','Thali','Multi Stations','Plated Service','Bowl Food','Canapé','Live Station','Other'];
for(const mode of dinnerModes){
 const row={id:'dinner',kind:'dinner',serviceMode:mode,courseServices:{Starter:'Buffet',MainCourse:'Buffet',Dessert:'Buffet'}};
 const course=Array.from(rules.availableCourses(row))[0];
 assert.ok(Array.from(rules.ragaAllowedFormats(row,course)).includes('half-a4'));
 if(mode!=='Plated Service')assert.ok(!Array.from(rules.ragaInitialFormats(row,course)).includes('half-a4'));
}
const other={id:'lunch',kind:'lunch',serviceMode:'Buffet'};
assert.ok(!Array.from(rules.ragaAllowedFormats(other,'Other')).includes('half-a4'));
pass('Optional Dinner-only Table Menu Card for all styles, without changing non-plated defaults',true);
pass('Live Station prints independently with a fixed unnumbered heading',
 html.includes('>Live station</h3>')&&html.includes('fitPaginated(group.rows,makeLiveStation)')&&!html.includes('formatHeading(d.liveTitle,true)')&&
 html.includes('selectedLiveStationId')&&html.includes('add-live-station-choice'));
pass('PDF save is separate from native Print dialog',(()=>{
 const block=section('async function downloadPDF() {','</script>');
 return block.includes('window.html2pdf().set')&&block.includes('.save()')&&!block.includes('window.print()')&&html.includes('function triggerPrint()');
})());
pass('20/80 Final Preview with compact Print/PDF icons',
 html.includes('id="raga-final-export-layout"')&&html.includes('flex:0 0 20%')&&html.includes('flex:1 1 80%')&&html.includes('width:1cm!important;height:.5cm!important'));
pass('Tabbed Admin Settings preserve QR, Logo, Print Rules, Dietary Logos and User Profile',
 html.includes('id="ragasaan-admin"')&&['QR code','Logo','Print Rules &amp; Defaults','User Profile'].every(label=>html.includes('<h3>'+label+'</h3>'))&&
 html.includes('id="raga-admin-dietary-logos"')&&html.includes('data-admin-tab="printing"')&&html.includes('raga-admin-subgroup'));
pass('User creation validates details and reports server confirmation',
 html.includes('id="rs-new-planner-status"')&&client.includes('async function createPlanner()')&&
 client.includes('if(!created?.id)')&&client.includes('button.disabled=true'));
pass('Archived D1 events remain recoverable with Admin/owner permission checks',
 worker.includes("event.planner_user_id===who.id||event.created_by===who.id")&&
 worker.includes("UPDATE events SET status='archived'")&&
 worker.includes("UPDATE events SET status='draft'")&&
 client.includes('data-delete-cloud=')&&client.includes('data-restore-cloud='));
pass('Client link denies staff event endpoints and offers only design/approved print preview',
 client.includes("document.body.classList.add('ragasaan-locked')")&&
 worker.includes("if(path==='/public/events'||path.startsWith('/public/events/'))")&&
 worker.includes('Event Planner or Admin sign-in')&&
 client.includes('rs-client-print-controls')&&client.includes('s.clientCanPrint'));
pass('Client submission applies allowlisted design immediately, with notification and review task',
 worker.includes('client_design_immediately_applied')&&worker.includes('env.DB.batch([')&&
 worker.includes('clientDesignPendingReview=true')&&html.includes('id="rs-pending-designs"')&&
 client.includes('data-pending-review')&&client.includes('data-pending-print'));
pass('Bride/Groom image vertical control supports 0–200px',
 html.includes("compactNumber('coupleOffsetY','Vertical position (px)',0,200)"));
pass('QR heading and message saved through an Admin-only D1 endpoint',
 worker.includes("path==='/admin/feedback-copy'&&method==='PUT'")&&
 client.includes("call('/admin/feedback-copy','PUT'")&&
 html.indexOf('id="raga-feedback-copy-editor"')>html.indexOf('id="ragasaan-admin"'));
console.log('REVIEW CHECKS COMPLETE. Browser Print/PDF and D1 validation required before deployment.');

// Regression checks: production client PDF and persisted staff design themes.
pass('Client PDF uses visible normal-flow capture rather than offscreen fixed position',
  client.includes("root.style.cssText='position:relative;display:block;width:210mm") &&
  client.includes("document.body.appendChild(root);") &&
  client.includes("root.id='raga-client-pdf-export'") &&
  securityCss.includes('body.ragasaan-locked > #raga-client-pdf-export.raga-client-pdf-export') &&
  !client.includes("left:-20000px"));
pass('Staff theme selection persists compact styles and schedules preview rendering reliably',
  client.includes("window.saveThemeStyles()") &&
  client.includes("markThemeSelected($('rs-theme-gallery'),id)") &&
  client.includes("staffThemeFrame=requestAnimationFrame(") &&
  client.includes("renderContextualControls();renderPreview();"));
