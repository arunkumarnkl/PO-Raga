import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaults,normalizePermissions} from '../public/permissions.mjs';
import {calendarBadges,mealDraft} from '../public/v7.mjs';
test('General Manager can reduce but cannot grant account administration',()=>{
 const role='General Manager',base=defaults(role);
 assert.deepEqual(base.accounts,[]);
 assert.ok(base.planning.includes('edit'));
 assert.throws(()=>normalizePermissions({...base,accounts:['edit']},role));
 assert.throws(()=>normalizePermissions({...base,planning:[]},role),/VIEW_PERMISSION_REQUIRED/)
 assert.deepEqual(normalizePermissions({...base,reports:[]},role).reports,[])
});
test('Event session start and drinks selection stay independent of item choices',()=>{
 const x={sessions:[{name:'Dinner',style:'Buffet',courseSelection:[{}]}]};
 const m=mealDraft(x,'Dinner',k=>({sessionTime:'18:30',sessionStyle:'Buffet',sessionPack:'No drinks'})[k],0);
 assert.deepEqual(m,{sessionTime:'18:30',courseSelection:[{}],style:'Buffet',pack:'No drinks'});
 assert.throws(()=>mealDraft(x,'Dinner',()=>'',0))
});
test('Readiness distinguishes unscored from incomplete sessions',()=>{
 const render=p=>calendarBadges({},p,'Planner',{po:'Issued',staff:'To plan'},String);
 assert.match(render(null),/Sheet —/);
 assert.match(render({planningReadiness:{percent:0,sections:[{id:'food',percent:70}]}}),/Menu 70%/);
 assert.match(render({planningReadiness:{percent:100}}),/Sheet 100%/)
})
