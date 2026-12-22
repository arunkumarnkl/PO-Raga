import test from "node:test";
import assert from "node:assert/strict";
import {zonePage,compactDispatchEventHeader,dispatchTotal} from "../public/warehouse-guidance.mjs";
import {renderYellowDispatch} from "../public/yellow-ui.mjs";
for(const count of [0,3,8,9,16,17])test("weekly zone slots "+count,()=>{
 const events=Array.from({length:count},(_,i)=>({id:"evt"+i,no:String(i+1)}));
 const seen=[];
 for(let page=0;page<Math.max(1,Math.ceil(count/8));page++){
 const g=zonePage(events,page);seen.push(...g.shown);
 assert.equal(g.shown.length+g.empty.length,8);
 assert.equal(g.nav.includes("next-page"),count>(page+1)*8);
 assert.equal(g.nav.includes("prev-page"),page>0);
 const html=renderYellowDispatch({data:{ok:true,events,rows:[{name:"Jug",id:"j",category:"Other",events:{}}]},page});
 assert.equal((html.match(/<th>/g)||[]).length,14);
 }
 assert.deepEqual(seen,events);
});

test("zone event labels use number, venue and day/month; empty slots stay empty",()=>{
 const event={id:"e1",no:"12",venue:"Addington Palace",date:"2026-12-26"};
 const grid=zonePage([event]);
 assert.equal(compactDispatchEventHeader(event),"12 · AP · 26/12");
 assert.equal(grid.empty.length,7);
 const html=renderYellowDispatch({data:{ok:true,events:[event],rows:[{id:"j",name:"Jug",category:"Other",events:{e1:{qty:0}}}]}});
 assert.match(html,/<th>12 · AP · 26\/12<\/th>/);
 assert.match(html,/<strong>0<\/strong>/);
});
test("dispatch totals preserve explicit zeros and exclude unknown quantities",()=>{
 assert.equal(dispatchTotal([null,undefined,""," ",NaN]),null);
 assert.equal(dispatchTotal([0,null]),0);
 assert.equal(dispatchTotal([null,"0",undefined]),0);
 assert.equal(dispatchTotal([0,2,"3",null]),5);
});

test("Yellow category add is permission-gated and absent from read-only tables",()=>{
 const events=[{id:"e1",no:"12",venue:"Addington Palace",date:"2026-12-26"}],rows=[{id:"j",name:"Jug",category:"Tea & coffee",events:{e1:{qty:0}}}];
 const render=canEdit=>renderYellowDispatch({data:{ok:true,canEdit,events,rows}});
 assert.match(render(true),/data-dispatch-category-add="Tea &amp; coffee"/);
 assert.doesNotMatch(render(false),/data-dispatch-category-add/);
});
