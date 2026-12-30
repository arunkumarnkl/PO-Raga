import test from 'node:test';
import assert from 'node:assert/strict';
import {hubGroups,hubGroupFor} from '../public/hub-navigation.mjs';
test('Hub groups cover core workflows without duplicate modules',()=>{
 const modules=hubGroups.flatMap(([,items])=>items);
 assert.equal(new Set(modules).size,modules.length);
 for(const m of ['planning','event','tastings','tastingMenus','purchaseGroup','staffing','finance','admin'])assert.ok(modules.includes(m));
 assert.equal(hubGroupFor({dataset:{opsModule:'tastingMenus'},classList:{contains:()=>false}}),'Menus');
 assert.equal(hubGroupFor({dataset:{opsModule:'finance'},classList:{contains:()=>false}}),'Finance');
});
