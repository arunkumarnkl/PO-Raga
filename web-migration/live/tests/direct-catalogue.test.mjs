import {test} from "node:test";
import assert from "node:assert/strict";
import {catalogueMatches,selectCatalogueChoice,createCatalogueProduct,packageVariantReview} from "../public/drinks-package-master.mjs";
import {loadWorkspaceModule} from "../public/save-notice.mjs";
const water={id:"product:54",label:"Hildon Still",category:"Water",size:"1000 ml"};
test("Search by size, code, category and accent-insensitive name",()=>{
 const wine={id:"product:356",label:"Zinfandel Rosé",category:"Wine"};
 assert.deepEqual(catalogueMatches([wine,water],"rose 356"),[wine]);
 assert.deepEqual(catalogueMatches([wine,water],"1000 hildon","Water"),[water]);
 assert.deepEqual(catalogueMatches([wine,water],"54","Wine"),[]);
});
test("Direct picks retain immutable references and preserve session defaults on replacement",()=>{
 const g={kind:"product",choices:[]};selectCatalogueChoice(g,water);
 const c=g.choices[0];assert.deepEqual(c,{ref:"product:54",label:"Hildon Still"});
 assert.throws(()=>selectCatalogueChoice(g,water,null,"Other"));
 c.defaultSessions=["Dinner"];selectCatalogueChoice(g,{...water,id:"product:55"},c,"Guest water");
 assert.deepEqual(c,{ref:"product:55",label:"Guest water",defaultSessions:["Dinner"]});
 assert.throws(()=>selectCatalogueChoice(g,water,null," guest WATER "));
 const r={kind:"recipe",choices:[]};assert.throws(()=>selectCatalogueChoice(r,water));
 selectCatalogueChoice(r,{id:"recipe:Nimbu",label:"Nimbu"});assert.equal(r.choices[0].ref,"recipe:Nimbu");
});
test("Create uses fresh master revision, generated ID and no invented availability",async()=>{
 let writes=0;const call=async(path,method,body)=>{
  if(!method)return {headers:["item"],rows:[["Still Water"]],revision:9};
  writes++;assert.equal(body.expectedRevision,9);assert.equal(body.values.available_locations,"[]");
  assert.equal(body.values.Yield,"750");return {createdProduct:{id:"99"}};
 };
 const data={name:"QA",category:"Water",size:750,unit:"ml",pack:1};
 assert.equal((await createCatalogueProduct(call,data,()=>true)).id,"product:99");
 await assert.rejects(createCatalogueProduct(call,{...data,name:"still water"},()=>true));
 await assert.rejects(createCatalogueProduct(call,data,()=>false));
 assert.equal(writes,1);
});
test("Concurrent failed module fetches share one recovery and never rerun application code",async()=>{
 let retries=0;const run=()=>loadWorkspaceModule("./sample.mjs",()=>{throw new TypeError("Failed to fetch dynamically imported module")},url=>{assert.match(url,/sample\.mjs\?recover=/);return ++retries},()=>{});
 assert.deepEqual(await Promise.all([run(),run()]),[1,1]);
 await assert.rejects(loadWorkspaceModule("./broken.mjs",()=>{throw new TypeError("renderer bug")},()=>++retries),/renderer bug/);
 assert.equal(retries,1);
});

test("Tequila variant review suggests the saved Jose Cuervo products without replacing existing mappings",()=>{
 const products=[
  {id:"product:901",label:"Jose Cuervo Gold 750ml"},
  {id:"product:902",label:"Jose Cuervo Silver 750ml"},
  {id:"product:904",label:"Sierra Tequila Gold 750ml"},
  {id:"product:905",label:"Sierra Tequila Silver 750ml"}
 ];
 const choices=[{label:"Tequila Gold",ref:""},{label:"Tequila Silver",ref:""}];
 const packages=[{name:"Gold",enabled:true,format:"Regular",groups:[{id:"shots",name:"Shots",kind:"product",choices}]}];
 const rows=packageVariantReview(packages,products);
 assert.deepEqual(rows.map(row=>row.option?.id),["product:901","product:902"]);
 assert.deepEqual(choices.map(choice=>choice.ref),["",""]);
 choices[0].ref="product:904";
 assert.deepEqual(packageVariantReview(packages,products).map(row=>row.option?.id),["product:902"]);
 assert.equal(choices[0].ref,"product:904");
});
