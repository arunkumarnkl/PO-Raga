import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {menuMaterialBasis,makePin,resolveApproval,DRAFT_KIND} from '../menu-approval-lock.mjs';
const draft=()=>({sourceRevision:3,snapshot:{format:'ragasaan-event-v2',sessions:[{id:'dinner',name:'Dinner',serviceMode:'Buffet'}],items:[{id:'d1',name:'Paneer',sessionId:'dinner',menuCourse:'Other',allergens:['Milk'],mayContain:[],dietaryType:'vegetarian'}]},designs:{}});
test('Approved material is independent of print design and assignments',()=>{
 const a=draft(),b=draft();b.sourceRevision=4;b.designs.a4={textColor:'#ffffff'};b.snapshot.items[0].printCategory='New heading';b.snapshot.sessions[0].printHeading='Dinner menu';
 assert.equal(menuMaterialBasis(a),menuMaterialBasis(b));
 b.snapshot.items[0].allergens.push('Mustard');assert.notEqual(menuMaterialBasis(a),menuMaterialBasis(b));
});
test('Design-only newer working revision retains original approval pin; material changes require a new pin',()=>{
 const a=draft(),pin=makePin({ok:true,revision:4,sourceRevision:3,saved:a},3);
 const b=draft();b.sourceRevision=4;b.designs.a4={titleFontSize:24};
 const row={id:'unified-draft:e1',planning_event_id:'e1',status:'draft',revision:5,event_json:JSON.stringify({kind:DRAFT_KIND,draft:b})};
 const args={eventId:'e1',row,previous:{},revision:4,expectedMenuRevision:5,existingPin:pin};
 assert.equal(resolveApproval(args).pin,pin);
 b.snapshot.items[0].name='New dish';row.event_json=JSON.stringify({kind:DRAFT_KIND,draft:b});
 assert.equal(resolveApproval(args).pin.revision,5);
 assert.throws(()=>resolveApproval({...args,expectedMenuRevision:4}),/REVIEW_REQUIRED/);
});
test('Current menu printing does not depend on event approval; production capability and original overflow checks remain',()=>{
 const bridge=readFileSync(new URL('../../../scripts/menu-renderer-lab-bridge.mjs',import.meta.url),'utf8');
 assert.match(bridge,/workingPrintReady=draftProof&&envelope\?\.workingPrintReady===true/);
 assert.match(bridge,/if\(!workingPrintReady\)for\(const node/);
 assert.match(bridge,/hasMenuPrintOverflow\(root\)/);
});
