import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {menuDishFacts} from '../public/lux-menu.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('Dish facts retain dietary and separate declared and possible allergens',()=>{
 const facts=menuDishFacts({dietaryType:'vegan',allergens:['Soy'],mayContain:['Milk'],ingredients:[{name:'Rice'}]});
 assert.deepEqual(facts,{dietary:'Vegan',allergens:['Soy'],mayContain:['Milk'],ingredients:['Rice'],description:''});
 assert.equal(menuDishFacts({dietaryType:'not_specified'}).dietary,'Not specified');
});
test('Menu navigation and design disclosure retain permission and save paths',()=>{
 const app=read('../public/app.mjs'),ops=read('../public/operations-workspaces.mjs'),bridge=read('../../../scripts/menu-renderer-lab-bridge.mjs');
 for(const name of ['Event Menus','Menu Library','Recipes','Drinks Packages','Print Studio'])assert.ok(app.includes(name));
 assert.match(app,/task==="print"\)return !\$\("open-menu-studio"\)\.hidden/);
 assert.match(ops,/event-workspace-task:print/);
 assert.match(bridge,/Advanced design settings/);
 assert.match(bridge,/advanced\.append\(label,styleControls\)/);
});
