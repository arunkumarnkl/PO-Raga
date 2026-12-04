import test from "node:test";import assert from "node:assert/strict";import {DatabaseSync} from "node:sqlite";import {readFileSync} from "node:fs";import {temporaryMenuRoute,cleanTemporaryMenu} from "../temporary-menu.mjs";
const draft={sourceRevision:1,snapshot:{format:"ragasaan-event-v2",name:"Sample",title:"Sample",date:"",venue:"",planningEventNo:"legacy",sessions:[{id:"meal",name:"Lunch",serviceMode:"Buffet"}],items:[{id:"1",name:"Rice",sessionId:"meal",menuCourse:"Other",dietaryType:"none",allergens:[],mayContain:[]}]},designs:{}};
test("Temporary menus are private, revision guarded and not linked to planning",async()=>{
 const sql=new DatabaseSync(":memory:");try{sql.exec(readFileSync(new URL("../migrations/20261204b_temporary_menu_drafts.sql",import.meta.url),"utf8"));
 const db={prepare(q){const s=sql.prepare(q);return {bind(...a){return {first:async()=>s.get(...a),all:async()=>({results:s.all(...a)}),run:async()=>({meta:{changes:Number(s.run(...a).changes)}})};}};}};
 const call=(owner,id="",input)=>temporaryMenuRoute(new Request("https://test.invalid/temp?id="+id,input?{method:"POST",body:JSON.stringify(input)}:{}),db,owner);
 const made=await (await call("a","",{expectedRevision:0,draft})).json();assert.equal(made.revision,1);
 assert.equal((await call("b",made.id)).status,404);assert.deepEqual((await (await call("b")).json()).menus,[]);
 const saved=await (await call("a",made.id)).json();assert.equal(saved.draft.snapshot.planningEventNo,"");
 assert.equal((await call("a",made.id,{expectedRevision:1,draft})).status,200);
 assert.equal((await call("a",made.id,{expectedRevision:1,draft})).status,409);
 assert.equal((await call("b",made.id,{expectedRevision:2,draft})).status,409);
 assert.throws(()=>cleanTemporaryMenu({...draft,sourceRevision:2}));
 }finally{sql.close();}
});
