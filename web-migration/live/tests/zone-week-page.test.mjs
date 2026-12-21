import test from "node:test";
import assert from "node:assert/strict";
import {zonePage} from "../public/warehouse-guidance.mjs";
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