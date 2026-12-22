import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source=readFileSync(new URL("../public/planning.mjs",import.meta.url),"utf8");
const refresh=source.slice(source.indexOf("async function refreshPlanning("),source.indexOf("changes?.addEventListener"));
function fixture(api,hidden=false){
 const screen={textContent:"Purchase Orders"},drawer={open:false};
 const run=new Function("api","screen","drawer","document",`
 const state={selected:"week"}, lifecycle=new AbortController(),workspaceMode=false;
 let refreshId=0,refreshNeeded=false,refreshing=false,busy=false,revision=1;
 const $=id=>({screen,drawer}[id]),load=data=>screen.textContent=data.title,renderSelected=async()=>{};
 ${refresh}
 return refreshPlanning;`)(api,screen,drawer,{hidden});
 return {screen,drawer,run};
}
test("A failed module switch cannot leave an actionable PO table under a Reports heading",async()=>{
 const f=fixture(async()=>{throw Error("HTTP 503")});
 await assert.rejects(f.run("week",true),/503/);
 assert.match(f.screen.textContent,/Unable to open this view.*503/);
 assert.doesNotMatch(f.screen.textContent,/Purchase Orders/);
});
test("A late background response cannot overwrite a newer explicit navigation",async()=>{
 let resolve,reads=0;
 const slow=new Promise(done=>resolve=done);
 const f=fixture(()=>++reads===1?slow:{title:"Staffing"});
 const prior=f.run();
 await f.run("week",true);
 resolve({title:"Purchase Orders"});await prior;
 assert.equal(f.screen.textContent,"Staffing");
});
test("Hidden background reads wait, user navigation proceeds and open editors stay protected",async()=>{
 let calls=0;
 const f=fixture(()=>{calls++;return {title:"Reports"}},true);
 await f.run();assert.equal(calls,0);
 f.drawer.open=true;await f.run("week",true);assert.equal(calls,0);
 f.drawer.open=false;await f.run("week",true);
 assert.equal(f.screen.textContent,"Reports");
});
