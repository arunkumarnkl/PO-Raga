import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeSavedDraft,prepareRendererDraft,changeDraftMeal,createBuilderDish,bulkMenuItems} from '../public/menu-saved-draft.mjs';
import {menuMaterialBasis,canonicalMenus} from '../menu-approval-lock.mjs';
import {eventMenuSummary} from '../public/menu-event-summary.mjs';

const dish={id:'dish-1',name:'Dosa',category:'Main',subcategory:'',desc:'',dietaryType:'vegetarian',allergens:['Milk'],mayContain:[]};
function fixture(mode='Live Station'){
 return normalizeSavedDraft({sourceRevision:1,snapshot:{format:'ragasaan-event-v2',sessions:[{id:'dinner',name:'Dinner',serviceMode:mode,time:'19:00'}],items:[{...dish,sessionId:'dinner',menuCourse:'Live Station'}]},designs:{}});
}
function command(draft,type,id,name){return changeDraftMeal(draft,draft.snapshot,{}, {type,mealId:'dinner',id,name});}
function withStations(mode){
 const initial=fixture(mode);
 const draft=command(initial,'add-live-station','live-two','Chaat');
 const item=createBuilderDish([dish],dish.id,draft.snapshot.sessions[0],'Live Station',draft.snapshot.items,'second-dish','live-two');
 draft.snapshot.items.push(item);return {initial,draft:normalizeSavedDraft(draft)};
}
test('legacy station drafts remain readable and retain their original shape',()=>{
 const d=fixture();assert.equal(d.snapshot.sessions[0].liveStations,undefined);
 assert.equal(d.snapshot.items[0].ragaLiveStationId,undefined);
 assert.deepEqual(normalizeSavedDraft(d),d);
});
for(const mode of ['Live Station','Plated Service'])test(mode+' supports independent named stations and existing dishes survive the first add',()=>{
 const {draft}=withStations(mode);
 assert.deepEqual(draft.snapshot.sessions[0].liveStations,[{id:'live-1',name:'Live Station 1'},{id:'live-two',name:'Chaat'}]);
 assert.deepEqual(draft.snapshot.items.map(i=>i.ragaLiveStationId),['live-1','live-two']);
 assert.deepEqual(prepareRendererDraft(draft,draft.snapshot,{}),draft);
 assert.throws(()=>createBuilderDish([dish],dish.id,draft.snapshot.sessions[0],'Live Station',draft.snapshot.items,'duplicate','live-two'),/already selected/);
 assert.throws(()=>command(draft,'remove-live-station','live-two'),/station dishes first/);
 assert.throws(()=>command(draft,'add-live-station','live-three','CHAAT'),/duplicate/);
 assert.throws(()=>bulkMenuItems(draft.snapshot.items,[draft.snapshot.items[0].eventUid],draft.snapshot.sessions[0],'Live Station',undefined,'live-two'),/Duplicate dish/);
 const renamed=command(draft,'edit-live-station','live-two','Street food');
 assert.equal(renamed.snapshot.sessions[0].liveStations[1].name,'Street food');
 assert.equal(renamed.snapshot.items[1].ragaLiveStationId,'live-two');
});
test('station name and assignment survive approval, summary and print snapshot validation',()=>{
 const {initial,draft}=withStations();
 assert.notEqual(menuMaterialBasis(initial),menuMaterialBasis(draft));
 const renamed=command(draft,'edit-live-station','live-two','Street food');
 assert.notEqual(menuMaterialBasis(draft),menuMaterialBasis(renamed));
 assert.deepEqual(canonicalMenus({draft}).map(m=>m.course),['Live Station 1','Chaat']);
 const m=eventMenuSummary({ok:true,sourceRevision:1,revision:1,saved:draft},1);
 assert.equal(m.meals[0].dishes[1].course,'Chaat');
 assert.deepEqual(m.meals[0].dishes[1].declared,['Milk']);
 const invalid=structuredClone(draft);invalid.snapshot.items[1].ragaLiveStationId='unknown';
 assert.throws(()=>normalizeSavedDraft(invalid),/Unknown Live Station/);
});
test('Event Sheet keeps the hidden itinerary session link and removes its reconciliation display',()=>{
 const code=readFileSync(new URL('../public/operations-workspaces.mjs',import.meta.url),'utf8');
 assert.match(code,/type="hidden" name="itinSession"/);
 assert.match(code,/session:value\(tr,"itinSession"\)/);
 assert.doesNotMatch(code,/drinksReconciliationMarkup\(/);
 assert.match(code,/installCompactEventHelp\(root\)/);
 const bridge=readFileSync(new URL('../../../scripts/menu-renderer-lab-bridge.mjs',import.meta.url),'utf8');
 assert.match(bridge,/\+ Add Live Station/);
});
