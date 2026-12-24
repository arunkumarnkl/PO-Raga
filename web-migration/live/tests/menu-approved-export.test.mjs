import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSavedDraft} from '../public/menu-saved-draft.mjs';
import {makePin,PIN} from '../menu-approval-lock.mjs';
import {approvedSummaryLinks,eventMenuSummaryMarkup} from '../public/menu-event-summary.mjs';
import {approvedExportModel,approvedSummaryHtml,approvedSummaryDocx,menuExportResponse} from '../menu-approved-export.mjs';
const draft=normalizeSavedDraft({sourceRevision:3,snapshot:{format:'ragasaan-event-v2',title:'Wedding & reception',date:'2026-11-26',venue:'Test Venue',planningEventNo:'E-123',sessions:[{id:'dinner',name:'Dinner',serviceMode:'Plated Service',courseTimes:{Starter:'18:30'}}],items:[{id:'d1',name:'Paneer <script>',sessionId:'dinner',menuCourse:'Starter',allergens:['Milk & Soya'],mayContain:[],dietaryType:'vegetarian'},{id:'d2',name:'Rice',sessionId:'dinner',menuCourse:'Main Course',allergens:[],mayContain:['Sesame'],dietaryType:'vegan'}]},designs:{}});
const pin=makePin({ok:true,revision:4,sourceRevision:3,saved:draft},3);
const sheet={revision:5,status:'Final',planner_approved_at:1,client_approved_at:2,payload:JSON.stringify({[PIN]:pin})};
const m=approvedExportModel(sheet,'5','4');
const origin='http://127.0.0.1:8787';
const result={ok:true,locked:true,approvalStatus:'Final',sourceRevision:5,revision:4,saved:{...draft,sourceRevision:5}};
const request=(fmt='html',query='sheetRevision=5&menuRevision=4',host=origin)=>new Request(host+'/api/ops/menu-summary-export/e1/'+fmt+'?'+query);
function db(row=sheet){return {prepare(q){assert.match(q,/FROM ops_event_sheet WHERE event_id=\?/);return {bind(id){assert.equal(id,'e1');return {async first(){return row}}}}}};}
const call=(req=request(),row=sheet,role='Planner',allowed=true,kitchen=false)=>menuExportResponse(req,db(row),{id:'actor'},{role},kitchen,'e1',new URL(req.url).pathname.split('/').at(-1),async()=>allowed?{event:{id:'e1'}}:null);
test('Export requires both approvals, exact sheet and menu revision, and a pinned snapshot',()=>{
 for(const [row,rev,menu] of [[{...sheet,client_approved_at:null},'5','4'],[{...sheet,status:'Draft'},'5','4'],[sheet,'4','4'],[sheet,'5','3'],[{...sheet,payload:'{}'},'5','4']])assert.throws(()=>approvedExportModel(row,rev,menu),/REQUIRED/);
 assert.equal(m.eventNo,'E-123');assert.equal(m.count,2);assert.equal(m.approvedSourceRevision,3);
});
test('A4 printable summary escapes user data, retains all dishes, separate declarations and review guidance',()=>{const h=approvedSummaryHtml(m);assert.match(h,/columns:2/);assert.match(h,/size:A4 portrait/);assert.match(h,/Paneer &lt;script&gt;/);assert.doesNotMatch(h,/<script>/);assert.match(h,/Milk &amp; Soya/);assert.match(h,/May contain: Sesame/);assert.match(h,/No entries recorded — verify/);assert.doesNotMatch(h,/Empty declarations are not confirmation/);assert.match(h,/Menu revision 4/);assert.match(h,/Rice/);assert.doesNotMatch(h,/overflow:hidden/);});
test('Word document contains valid ZIP signatures, OPC parts and identical dish declarations',()=>{const bytes=approvedSummaryDocx(m),v=new DataView(bytes.buffer);assert.equal(v.getUint32(0,true),0x04034b50);assert.equal(v.getUint32(bytes.length-22,true),0x06054b50);const all=new TextDecoder().decode(bytes);for(const phrase of ['[Content_Types].xml','_rels/.rels','word/document.xml','Paneer &lt;script&gt;','Milk &amp; Soya','May contain: Sesame','No entries recorded — verify','Menu revision 4','Rice','w:num="2"'])assert.ok(all.includes(phrase),phrase);});
test('Export links visible only on final local revision and safe event identity',()=>{const h=eventMenuSummaryMarkup(result,5,'e1',origin);assert.match(h,/menu-summary-export\/e1\/html\?sheetRevision=5&amp;menuRevision=4/);assert.match(h,/menu-summary-export\/e1\/docx/);assert.equal(approvedSummaryLinks({...result,approvalStatus:'Under approval'},5,'e1',origin),'');assert.equal(approvedSummaryLinks(result,5,'e1','https://example.com'),'');assert.equal(approvedSummaryLinks(result,5,'e1/other',origin),'');assert.equal(approvedSummaryLinks(result,6,'e1',origin),'');});
test('Route is local, read-only, event-assignment scoped, blocks stale and unapproved exports',async()=>{assert.equal((await call(request('html','sheetRevision=5&menuRevision=4','https://example.com'))).status,403);assert.equal((await call(request(),sheet,'Planner',false)).status,404);assert.equal((await call(request(),sheet,'Finance')).status,403);assert.equal((await call(request(),{...sheet,status:'Draft'})).status,409);assert.equal((await call(request('html','sheetRevision=5&menuRevision=3'))).status,409);assert.equal((await call(new Request(request().url,{method:'POST'}))).status,403);});
test('Assigned editor and authorised Kitchen receive only approved exports with private cache policy',async()=>{const h=await call();assert.equal(h.status,200);assert.equal(h.headers.get('Cache-Control'),'private, no-store');assert.match(h.headers.get('Content-Security-Policy'),/default-src 'none'/);assert.match(await h.text(),/E-123/);const doc=await call(request('docx'),sheet,'',true,true);assert.equal(doc.status,200);assert.match(doc.headers.get('Content-Disposition'),/Menu-Allergen-Summary-e1-r4\.docx/);assert.match(doc.headers.get('Content-Type'),/wordprocessingml/);assert.equal(new DataView(await doc.arrayBuffer()).getUint32(0,true),0x04034b50);assert.equal((await call(request(),{...sheet,status:'Draft'},'',true,true)).status,409);});


test('Approved PDF and Word group serving styles and keep MC only where recorded',()=>{
 const h=approvedSummaryHtml(m),word=new TextDecoder().decode(approvedSummaryDocx(m));
 assert.match(h,/<h3 class="course"><span>Starter · Plated Service · 18:30<\/span><\/h3>/);
 assert.doesNotMatch(h,/<small>[^<]*Plated Service/);
 assert.match(h,/class="allergen-line"><span class="declared" title="Declared allergens">Milk &amp; Soya<\/span><\/div>/);
 assert.match(h,/MC: Sesame/);
 assert.doesNotMatch(h,/MC: No entries recorded/);
 assert.match(word,/Starter · Plated Service · 18:30/);
 assert.match(word,/MC: Sesame/);
 assert.doesNotMatch(word,/MC: No entries recorded/);
 for(const output of [h,word])assert.match(output,/Blank MC or a dash means no entries recorded/);
});

test('Current print and Word keep actual allergens, flag unknown declarations and use a dash for an empty meal MC list',()=>{
 const current={...m,current:true};
 const empty={...current,meals:current.meals.map(meal=>({...meal,may:[],dishes:meal.dishes.map(d=>({...d,may:[]}))}))};
 const outputs=model=>[approvedSummaryHtml(model),new TextDecoder().decode(approvedSummaryDocx(model))];
 for(const output of outputs(empty)){
  assert.match(output,/May contain: -/);
  assert.doesNotMatch(output,/May contain: No entries recorded|Empty declarations are not confirmation/);
  assert.match(output,/Blank MC or a dash means no entries recorded/);
  assert.match(output,/Current menu — not a handover approval/);
  assert.match(output,/No entries recorded — verify/);
 }
 for(const output of outputs(current)){
  assert.match(output,/May contain: Sesame/);
  assert.match(output,/MC: Sesame/);
  assert.match(output,/Milk &amp; Soya/);
 }
});
test('Current summaries distinguish meal, course and dish headings in both formats',()=>{
 const current={...m,current:true};
 const html=approvedSummaryHtml(current),word=new TextDecoder().decode(approvedSummaryDocx(current));
 assert.match(html,/<h3 class="course"><span>Starter/);
 assert.match(html,/\.columns article h3\{font-size:13px/);
 assert.match(word,/<w:pBdr>/);
 assert.match(word,/<w:jc w:val="center"\/>/);
 assert.match(word,/w:fill="E9DEC4"/);
});

test('Approved handover retains approval identity and uses the same empty MC convention in HTML and Word',()=>{
 const approved={...m,meals:m.meals.map(meal=>({...meal,may:[],dishes:meal.dishes.map(d=>({...d,may:[]}))}))};
 for(const output of [approvedSummaryHtml(approved),new TextDecoder().decode(approvedSummaryDocx(approved))]){
 assert.match(output,/approved handover/);assert.match(output,/May contain: -/);assert.match(output,/Reviewed source revision 3/);assert.doesNotMatch(output,/Empty declarations are not confirmation|Current menu — not a handover approval/);
 }
});
