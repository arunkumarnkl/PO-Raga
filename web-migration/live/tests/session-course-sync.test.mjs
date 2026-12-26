import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSessionService,defaultCourseSelection,counterServiceKind} from '../public/session-service.mjs';
import {buildDesignerDraft} from '../menu-designer-draft.mjs';
import {validateRendererPreviewPackage} from '../public/menu-renderer-preview-package.mjs';
import {builderCourses,createBuilderDish} from '../public/menu-saved-draft.mjs';
const dish={id:'d1',name:'Paneer Tikka',category:'Starter',allergens:['Milk'],mayContain:[],dietaryType:'vegetarian'};
const handoff=(sessions,menus=[])=>({event:{title:'Test',sessions},source:{saved:true,status:'Draft',revision:1},menu:{menus}});
const menu=(session,course,servingType)=>({session,course,servingType,time:'19:00',dishes:['Paneer Tikka']});
const validate=snapshot=>validateRendererPreviewPackage({format:'po-raga-renderer-preview-v1',printApproval:false,sourceRevision:1,snapshot});
test('Table Service defaults and canonical course styles survive saving',()=>{
 const selection=defaultCourseSelection('Table Service');
 assert.deepEqual(selection.map(x=>x.course),['Canapé','Live Station','Starter','Main Course','Dessert']);
 assert.equal(normalizeSessionService({name:'Dinner',style:'Table Service',courseSelection:selection}).style,'Plated Service');
 assert.equal(normalizeSessionService({name:'Dinner',style:'Table Service',courseSelection:[{course:'Starter',style:'Canapé'}]}),null);
});
test('table menu exposes only selected courses and uses their Event Sheet service',()=>{
 const sessions=[{name:'Dinner',style:'Table Service',courseSelection:[{course:'Starter',style:'Buffet'},{course:'Main Course',style:'Plated Service'}]}];
 const result=buildDesignerDraft(handoff(sessions,[menu('Dinner','Starter','Plated'),menu('Dinner','Main Course','Plated')]),[dish]);
 assert.equal(result.readyForDesignerDraft,true);
 const session=result.snapshot.sessions[0];
 assert.deepEqual(builderCourses(session),['Starter','Main Course']);
 assert.equal(session.courseServices.Starter,'Buffet');
 assert.deepEqual(validate(result.snapshot).snapshot.sessions[0].selectedCourses,['Starter','Main Course']);
 assert.throws(()=>createBuilderDish([dish],'d1',session,'Dessert',[],'uid'));
 const bad=buildDesignerDraft(handoff(sessions,[menu('Dinner','Dessert','Plated')]),[dish]);
 assert.equal(bad.snapshot,null);
 assert.ok(bad.issues.some(x=>x.code==='COURSE_NOT_SELECTED_IN_EVENT_SHEET'));
});
test('Reception defaults to canapé; selected live stations remain available',()=>{
 assert.deepEqual(normalizeSessionService({name:'Reception'}),{style:'Canapé',courseSelection:[{course:'Canapé',style:'Canapé'}]});
 assert.equal(normalizeSessionService({name:'Reception',style:'Canapé',courseSelection:[{course:'Starter',style:'Plated Service'}]}),null);
 const selection=[{course:'Canapé',style:'Canapé'},{course:'Live Station',style:'Live Station'}];
 assert.equal(counterServiceKind('Canapé',selection),'live');
 const result=buildDesignerDraft(handoff([{name:'Reception',style:'Canapé',courseSelection:selection}],[menu('Reception','Canapés','Canapé'),menu('Reception','Live Station','Live Station')]),[dish]);
 assert.equal(result.readyForDesignerDraft,true);
 assert.deepEqual(result.snapshot.sessions.map(s=>s.serviceMode).sort(),['Canapé','Live Station']);
 assert.equal(validate(result.snapshot).snapshot.items.length,2);
 const bad=buildDesignerDraft(handoff([{name:'Reception',style:'Canapé'}],[menu('Reception','Starter','Plated')]),[dish]);
 assert.equal(bad.snapshot,null);
 const initial=buildDesignerDraft(handoff([{name:'Reception'},{name:'Dinner',style:'Table Service'}]),[dish]).initialSnapshot;
 assert.equal(initial.sessions[0].serviceMode,'Canapé');
 assert.deepEqual(initial.sessions[1].selectedCourses,['Canapé','Live Station','Starter','Main Course','Dessert']);
});
import {syncRecoveredCoursePlans} from '../public/menu-saved-draft.mjs';
test('stale draft adopts current table course services without losing dishes',()=>{
 const result=buildDesignerDraft(handoff([{name:'Dinner',style:'Table Service'}],[menu('Dinner','Starter','Plated')]),[dish]);
 const old={sourceRevision:2,snapshot:result.snapshot,designs:{}};
 const updated=syncRecoveredCoursePlans(old,[{name:'Dinner',style:'Plated Service',courses:[{course:'Starter',style:'Buffet'},{course:'Main Course',style:'Plated Service'}]}]);
 assert.equal(updated.snapshot.items.length,1);
 assert.equal(updated.snapshot.sessions[0].courseServices.Starter,'Buffet');
 assert.deepEqual(updated.snapshot.sessions[0].selectedCourses,['Starter','Main Course']);
 assert.throws(()=>syncRecoveredCoursePlans(old,[{name:'Dinner',style:'Plated Service',courses:[{course:'Dessert',style:'Plated Service'}]}]),/Review/);
 assert.equal(old.snapshot.sessions[0].courseServices.Starter,'Plated Service');
});
test('new Reception live station appears in the recovered draft',()=>{
 const result=buildDesignerDraft(handoff([{name:'Reception',style:'Canapé'}],[menu('Reception','Canapé','Canapé')]),[dish]);
 const updated=syncRecoveredCoursePlans({sourceRevision:2,snapshot:result.snapshot,designs:{}},[{name:'Reception',style:'Canapé',courses:[{course:'Canapé',style:'Canapé'},{course:'Live Station',style:'Live Station'}]}]);
 assert.ok(updated.snapshot.sessions.some(s=>s.serviceMode==='Live Station'));
 assert.equal(updated.snapshot.items.length,1);
});

test('Table Service preserves explicitly unticked canapé and live station',()=>{
 const selection=defaultCourseSelection('Table Service').filter(c=>!['Canapé','Live Station'].includes(c.course));
 const saved=normalizeSessionService({name:'Dinner',style:'Table Service',courseSelection:selection});
 assert.deepEqual(saved.courseSelection.map(c=>c.course),['Starter','Main Course','Dessert']);
 const result=buildDesignerDraft(handoff([{name:'Dinner',...saved}],[menu('Dinner','Starter','Plated')]),[dish]);
 assert.deepEqual(builderCourses(result.snapshot.sessions[0]),['Starter','Main Course','Dessert']);
 assert.ok(buildDesignerDraft(handoff([{name:'Dinner',...saved}],[menu('Dinner','Canapés','Canapé')]),[dish]).issues.some(x=>x.code==='COURSE_NOT_SELECTED_IN_EVENT_SHEET'));
});

import {menuCode} from "../sales-menu.mjs";
test("proposal browser course helpers include their canonical style dependency",()=>{
 const prefix=menuCode.slice(0,menuCode.indexOf("function menuSummary"));
 const needs=new Function(prefix+"return needsCourses;")();
 assert.equal(needs("Table Service"),true);
 assert.equal(needs("Buffet"),false);
});
