import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareRendererDraft,normalizeSavedDraft} from '../public/menu-saved-draft.mjs';
import {buildDesignerDraft} from '../menu-designer-draft.mjs';
import {makeRendererPreviewPackage} from '../public/menu-renderer-preview-package.mjs';
const masters=['Idly','Idli','Achari Mirch Banarsi','Shakkarkandi Chaat'].map((name,i)=>({id:'dish-'+i,name,category:'Test',allergens:i===3?['Milk','Gluten']:[],mayContain:i===1?['Sulphites']:[],dietaryType:'vegetarian'}));
const row=(course,servingType,dishes,time)=>({session:'Dinner',course,servingType,dishes,time});
const active=()=>makeRendererPreviewPackage(buildDesignerDraft({event:{id:'ev1',no:'1',title:'Test',date:'2026-11-25',venue:'Venue',sessions:[{name:'Dinner',pax:200,style:'Buffet'}]},menu:{menus:[row('Canapés','Buffet',['Idly','Idli','Achari Mirch Banarsi'],'18:00'),row('Single Menu','Buffet',['Shakkarkandi Chaat'],'19:00')]},source:{saved:true,revision:10}},masters));
const design={'a8-grid':{borderColor:'#10aa20',dishNameFontSize:19}};
test('Actual mixed-section handoff saves despite renderer-owned course defaults and retains styling',()=>{
 const p=active(),s=structuredClone(p.snapshot);assert.equal(s.sessions.length,2);assert.equal(s.items.length,4);
 for(const meal of s.sessions)meal.courseServices={'Canapé':'Canapé','Live Station':'Live Station',Starter:'Buffet','Main Course':'Buffet',Dessert:'Other',Other:'Buffet'};
 s.sessions[0].time='18:15';s.items[0].name='Edited Idly';
 const d=prepareRendererDraft(p,s,design);assert.equal(d.snapshot.sessions[0].time,'18:15');assert.deepEqual(d.snapshot.sessions.map(x=>x.courseServices),p.snapshot.sessions.map(x=>x.courseServices));assert.equal(d.snapshot.items[0].name,'Edited Idly');assert.deepEqual(d.snapshot.items[1].mayContain,['Sulphites']);assert.equal(d.designs['a8-grid'].dishNameFontSize,19);assert.deepEqual(normalizeSavedDraft(d),d);assert.equal(p.snapshot.sessions[0].time,'18:00');
});
test('Plated course service overrides are preserved and course timing remains editable',()=>{
 const p=active();p.snapshot.sessions[0].serviceMode='Plated Service';p.snapshot.sessions[0].courseServices={Starter:'Plated Service','Main Course':'Buffet'};
 const s=structuredClone(p.snapshot);s.sessions[0].courseServices={Starter:'Thali','Main Course':'Other'};s.sessions[0].courseTimes={Starter:'18:30'};
 const d=prepareRendererDraft(p,s,design);assert.deepEqual(d.snapshot.sessions[0].courseServices,{Starter:'Plated Service','Main Course':'Buffet'});assert.equal(d.snapshot.sessions[0].courseTimes.Starter,'18:30');
});
test('Changed, missing or duplicate meal identities and changed serving mode are rejected',()=>{
 const p=active();for(const mutate of [s=>s.sessions.pop(),s=>s.sessions[0].id='unknown',s=>s.sessions[1].id=s.sessions[0].id,s=>s.sessions[0].serviceMode='Thali']){const s=structuredClone(p.snapshot);mutate(s);assert.throws(()=>prepareRendererDraft(p,s,design),/Meal sections changed|Meal serving mode changed/);}
});
test('Invalid dish declarations, times and unsupported style are not accepted as valid data',()=>{
 const p=active(),s=structuredClone(p.snapshot);delete s.items[0].allergens;assert.throws(()=>prepareRendererDraft(p,s,design),/allergen declaration/);const s2=structuredClone(p.snapshot);s2.sessions[0].time='25:00';assert.throws(()=>prepareRendererDraft(p,s2,design),/meal time/);assert.deepEqual(prepareRendererDraft(p,p.snapshot,{'a8-grid':{borderColor:'url(x)',dishNameFontSize:19}}).designs,{'a8-grid':{dishNameFontSize:19}});
});
