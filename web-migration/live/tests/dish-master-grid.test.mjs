import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dishGridGroups} from "../public/food-recipe-ui.mjs";
const text=p=>readFileSync(new URL(p,import.meta.url),"utf8");
test("Dish Master groups by category and sorts subcategories and names without modifying canonical records",()=>{
 const rows=[{id:"2",category:"Mains",subcategory:"Chicken",name:"Tikka"},{id:"1",category:"Starters",name:"Samosa"},{id:"4",category:"Mains",subcategory:"Chicken",name:"Korma"},{id:"3",category:"Mains",subcategory:"Vegetable",name:"Dal"},{id:"5",name:"Other"}];
 const groups=dishGridGroups(rows);
 assert.deepEqual(groups.map(g=>g.category),["Mains","Starters","Uncategorised"]);
 assert.deepEqual(groups[0].items.map(d=>d.id),["4","2","3"]);
 assert.equal(dishGridGroups(rows,"Starters")[0].items[0].id,"1");
 assert.equal(rows[0].id,"2");
});
test("Both master grids use revision checked edits and archive, with server-authorised write capabilities",()=>{
 const food=text("../public/food-recipe-ui.mjs"),admin=text("../public/admin-menu-ui.mjs"),api=text("../menu-admin.mjs");
 assert.match(food,/return renderDishGrid\(list,/);
 assert.match(admin,/renderDishGrid\(dishes,/);
 for(const ui of [food,admin]){
  assert.match(ui,/"PATCH",\{expectedRevision:d\.revision,dish\}/);
  assert.match(ui,/"DELETE",\{expectedRevision:d\.revision\}/);
 }
 assert.match(food,/const dish=\{\.\.\.d\}/);
 assert.match(admin,/offset<=10000/);
 assert.match(api,/ORDER BY category,name,id LIMIT/);
 assert.match(api,/dishAccess:\{canAdd:env\.MENU_STUDIO_WRITE_ENABLED!=="false"&&!denied\(session,"menuMaster","add"\),canEdit:env\.MENU_STUDIO_WRITE_ENABLED!=="false"&&!denied\(session,"menuMaster","edit"\),canDelete:env\.MENU_STUDIO_WRITE_ENABLED!=="false"&&!denied\(session,"menuMaster","delete"\)/);
 assert.match(api,/SET archived=1,revision=revision\+1/);
});
