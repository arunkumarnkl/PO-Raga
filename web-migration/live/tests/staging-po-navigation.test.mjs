import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../public/operations-workspaces.mjs",import.meta.url),"utf8");
test("Event Sheet PO shortcuts are permission-scoped and route to the existing event action",()=>{
 const start=source.indexOf("const canonical=v=>",source.indexOf("function installProMenuTab("));
 const end=source.indexOf("\n  if(form){",start);
 assert.ok(start>0&&end>start&&source.indexOf("const allocationTypes=",end)>end,"Both form rendering blocks must share the shortcut helper");
 const code=source.slice(start,end);
 const build=Function("canEventTask","event","esc",code+"\nreturn poLink;");
 const esc=x=>String(x).replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;");
 const event=()=>({id:"e"});
 const link=build(()=>true,event,esc);
 for(const [type,task] of [["Drinks","drinks-po"],["CCLG","cclg"],["Linen","linen"],["Furniture","furniture"],["Ice","ice"]]){
  assert.match(link(type,"Ready"),new RegExp('data-ops-action="event-workspace-task:'+task+'"'));
 }
 assert.equal(link("Bar staff","Ready"),"Ready");
 assert.equal(build(()=>false,event,esc)("Drinks","Ready"),"Ready");
 assert.doesNotMatch(link("Ice","<img>"),/<img>/);
 assert.match(source,/allocationRows\.map\(x=>[^\n]*poLink\(x\.type,x\.type\)/);
 assert.match(source,/poRows\.map\(x=>[^\n]*poLink\(x\.type,x\.status/);
});
test("Drinks PO supplier panels receive a consistent group tone and visual spacing",()=>{
 const source=readFileSync(new URL("../public/po-ui.mjs",import.meta.url),"utf8");
 const css=readFileSync(new URL("../public/operations-theme.css",import.meta.url),"utf8");
 assert.match(source,/panel\.dataset\.poTone=String\(groupNames\.indexOf\(group\)%6\)/);
 assert.match(css,/\.po-supplier-group\[data-po-tone\]\{\s*margin-bottom:12px/);
 for(let i=0;i<6;i++)assert.match(css,new RegExp('data-po-tone="'+i+'"'));
});
