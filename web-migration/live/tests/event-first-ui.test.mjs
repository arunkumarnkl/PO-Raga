import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {productSearchRows, searchWorkspaceRows} from "../public/operations-dashboard.mjs";
const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
test("Event-first navigation groups preserve each destination once",()=>{
 const nav=html.match(/<nav class="ops-side-nav".*?<\/nav>/s)[0];
 assert.deepEqual([...nav.matchAll(/class="ops-nav-heading">([^<]+)/g)].map(m=>m[1]),["Work","Delivery","Management"]);
 const keys=[...nav.matchAll(/data-ops-module="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(keys,["dashboard","overview","tasks","proposals","planning","event","purchaseGroup","menuGroup","tastingMenus","menu","staffing","kitchen","stock","resource","finance","reports","admin"]);
 assert.match(nav,/data-ops-target="open-portfolio" data-ops-module="tasks" hidden/);
 assert.match(nav,/data-ops-target="open-proposals" data-ops-module="proposals" hidden/);
});
test("Product search exposes just the item, category and searchable ID, independent of column order",()=>{
 const items=productSearchRows({headers:["unit_price","category","item","id"],rows:[[123,"Juice","Mango","72"],[999,"Juice","","73"]]});
 assert.deepEqual(items,[{name:"Mango",category:"Juice",search:"Mango Juice 72"}]);
 assert.deepEqual(searchWorkspaceRows(items,"72 mango"),items);
 assert.deepEqual(searchWorkspaceRows(items,"123"),[]);
 assert.deepEqual(productSearchRows({headers:["price"],rows:[[10]]}),[]);
});
