import test from "node:test";
import assert from "node:assert/strict";
import {missingMealServices,planningFailure} from "../public/planning-read.mjs";
test("Staffing flags only populated meals missing service and leaves saved values unchanged",()=>{
 const event={floorBasis:[{session:"Dinner",pax:100,style:" "},{session:"Lunch",pax:120,style:"Buffet"},{session:"Breakfast",pax:0},{session:"Reception",pax:100},{session:"Canapés",pax:100}]};
 const before=structuredClone(event);
 assert.deepEqual(missingMealServices(event),["Dinner"]);
 assert.deepEqual(event,before);
 event.floorBasis[0].style="Plated";
 assert.deepEqual(missingMealServices(event),[]);
 assert.deepEqual(missingMealServices({}),[]);
});
test("CCLG mixed release errors explain recovery without retrying saves",()=>{
 assert.match(planningFailure("does not provide an export named 'confirmPODelivery'"),/reload this page.*confirmPODelivery/);
 assert.equal(planningFailure("Save not confirmed"),"Save not confirmed");
});

import {readFileSync} from 'node:fs';
test("Saved POs redraw after a delayed standalone response or failure and ignore a disposed workspace",async()=>{
 const source=readFileSync(new URL('../public/planning.mjs',import.meta.url),'utf8');
 const loader=source.slice(source.indexOf('async function loadStandalone()'),source.indexOf('function openEventOrder('));
 const run=Function('api','lifecycle','render','tab','const cfg={standaloneCCLG:true};let standaloneOrders=null,standaloneError="";'+loader+';return loadStandalone().then(()=>[standaloneOrders,standaloneError])');
 const ctl=new AbortController(),rows=[{kind:'CCLG'}];
 let count=0,finish;
 const render=()=>count++;
 const pending=run(()=>new Promise(resolve=>finish=resolve),ctl,render,'Order history');
 assert.equal(count,0);
 finish({orders:rows});
 assert.deepEqual(await pending,[rows,'']);
 assert.equal(count,1);
 assert.deepEqual(await run(async()=>{throw Error('Unavailable')},ctl,render,'Order history'),[[],'Unavailable']);
 assert.equal(count,2);
 await run(async()=>({orders:rows}),ctl,render,'Staffing');
 ctl.abort();
 await run(async()=>({orders:rows}),ctl,render,'Order history');
 assert.equal(count,2);
});
