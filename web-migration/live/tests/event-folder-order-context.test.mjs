import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

const source=readFileSync(new URL("../public/planning.mjs",import.meta.url),"utf8");
const action=source.slice(source.indexOf("async openEventAction("),source.indexOf("async show(section)",source.indexOf("async openEventAction(")));
function setup(view="folder"){
 const target={id:"1",date:"2026-12-30"};
 const ctx={
  tab:"Plan",eventView:view,folderSearch:"other",folderYear:"2025",folderMonth:"04",
  close(){},refreshPlanning(){ctx.selected="3";},event:id=>id===target.id?target:null,
  chooseFolder(e){ctx.selected=e.id;},render(){ctx.visible=ctx.selected;},
  canEditEvent:()=>true,canCCLG:()=>true,
  openEventOrder(e,kind){ctx.opened=[e.id,kind,ctx.visible];}
 };
 ctx.open=runInNewContext("({"+action+"}).openEventAction",ctx);
 return ctx;
}
test("Event Sheet orders keep the originating folder selected through refresh",async()=>{
 for(const kind of ["Furniture","Linen","Ice","CCLG"]){
  const ctx=setup();
  await ctx.open("1",kind.toLowerCase());
  assert.deepEqual(ctx.opened,["1",kind,"1"]);
  assert.deepEqual([ctx.selected,ctx.folderSearch,ctx.folderYear,ctx.folderMonth],["1","","2026","12"]);
 }
});
test("Missing events never open orders and weekly actions preserve folder filters",async()=>{
 const ctx=setup("planning");
 await assert.rejects(ctx.open("missing","furniture"),/no longer accessible/);
 assert.equal(ctx.opened,undefined);
 await ctx.open("1","furniture");
 assert.equal(ctx.folderSearch,"other");
 assert.equal(ctx.visible,undefined);
});
