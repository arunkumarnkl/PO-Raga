import test from 'node:test';
import assert from 'node:assert/strict';
import {designerReviewPanel,designerReviewMarkup} from '../public/menu-designer-review.mjs';
const ready={readyForDesignerDraft:true,printApproval:false,issues:[],source:{revision:4,status:'Draft'},snapshot:{title:'Event',date:'2026-11-25',venue:'Test',sessions:[{id:'dinner',name:'Dinner'}],items:[{sessionId:'dinner',menuCourse:'Starter',name:'Paneer <Tikka>',allergens:['Milk'],mayContain:[],dietaryType:'vegetarian'}]}};
test('panel is explicit about saved revision and no approval',()=>{assert.match(designerReviewPanel(),/review-designer-draft/);assert.match(designerReviewPanel(),/unsaved form edits/);});
test('ready draft renders matched declarations without claiming absent allergens',()=>{const s=designerReviewMarkup(ready);for(const x of ['Draft conversion ready','Milk','Vegetarian','Paneer &lt;Tikka&gt;','Not approved for printing'])assert.ok(s.includes(x));assert.ok(!s.includes('Paneer <Tikka>'));});
test('blocked draft reports unresolved mappings without rendering incomplete dish table',()=>{const s=designerReviewMarkup({...ready,readyForDesignerDraft:false,issues:[{code:'UNMATCHED_DISH',dish:'<unknown>'}],excludedSessions:[{name:'Reception',reason:'Review required'}]});assert.match(s,/Review required/);assert.match(s,/No matching master dish/);assert.match(s,/&lt;unknown&gt;/);assert.match(s,/Reception/);assert.ok(!s.includes('<table>'));});
test('missing snapshot and unexpected approval both fail closed',()=>{for(const r of [{...ready,snapshot:null},{...ready,printApproval:true}])assert.match(designerReviewMarkup(r),/Review required/);});
test('Only a missing declaration flags a dish, not a blank may-contain list',()=>{
 const item=structuredClone(ready);
 assert.doesNotMatch(designerReviewMarkup(item),/⚠/);
 item.snapshot.items[0].allergens=[];
 item.snapshot.items[0].mayContain=['Milk'];
 const out=designerReviewMarkup(item);
 assert.match(out,/⚠/);assert.match(out,/Milk/);assert.doesNotMatch(out,/No entries recorded/);
});
