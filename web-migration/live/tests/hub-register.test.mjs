import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {cleanHubRecord,hubRoute,hubAccess} from "../hub-register.mjs";
import {defaults} from "../public/permissions.mjs";

function database(){
 const sql=new DatabaseSync(":memory:");
 sql.exec(readFileSync(new URL("../migrations/20261229_hub_register.sql",import.meta.url),"utf8"));
 sql.exec("CREATE TABLE weekly_planning_state(singleton INTEGER PRIMARY KEY,payload TEXT)");
 sql.prepare("INSERT INTO weekly_planning_state VALUES(1,?)").run(JSON.stringify({events:[{id:"event-a",no:"1",title:"A",ownerAccountId:"planner-a"},{id:"event-b",no:"2",title:"B",ownerAccountId:"planner-b"}]}));
 const statement=(query,values=[])=>({
  bind(...args){return statement(query,args);},
  async first(){return sql.prepare(query).get(...values)||null;},
  async all(){return {results:sql.prepare(query).all(...values)};},
  async run(){const r=sql.prepare(query).run(...values);return {meta:{changes:Number(r.changes)}};},
  execute(){const r=sql.prepare(query).run(...values);return {meta:{changes:Number(r.changes)}};}
 });
 return {prepare:statement,async batch(stmts){sql.exec("BEGIN");try{const r=stmts.map(s=>s.execute());sql.exec("COMMIT");return r;}catch(e){sql.exec("ROLLBACK");throw e;}}};
}
const record={clientName:"Client",title:"Wedding",email:"",phone:"",notes:"First\nSecond",eventId:"",date:"2027-06-20",status:"Enquiry",consent:"Not recorded",consentSource:"",amountPence:0};
const planner=id=>({id,role:"Standard user",policyRole:"Planner",permissions:defaults("Planner")});
const access={role:"Planner"};
const request=(method,path,body)=>new Request("https://example.test/api/hub/records"+path,{method,...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
const run=async(db,user,method,path,body,csrf=true,scope=access)=>{
 const response=await hubRoute(request(method,path,body),{DB:db},user,()=>csrf,scope);
 return [response.status,await response.json()];
};
test("validates dates, consent, money and multiline notes",()=>{
 assert.ok(cleanHubRecord(record));
 for(const patch of [{date:"2027-02-31"},{amountPence:-1},{amountPence:1.5},{consent:"Granted"},{email:"invalid"}])assert.equal(cleanHubRecord({...record,...patch}),null);
});
test("enforces ownership, event scope, CSRF and revision checks",async()=>{
 const db=database(),a=planner("planner-a"),b=planner("planner-b");
 assert.ok(hubAccess(a,access));
 assert.equal((await run(db,a,"POST","",{record},false))[0],403);
 assert.equal((await run(db,a,"POST","",{record:{...record,eventId:"event-b"}}))[0],403);
 const [status,created]=await run(db,a,"POST","",{record:{...record,eventId:"event-a"}});
 assert.equal(status,201);
 const [,other]=await run(db,b,"GET","");assert.equal(other.records.length,0);assert.equal(other.events.length,1);
 assert.equal((await run(db,b,"PATCH","/"+created.id,{record,revision:1}))[0],404);
 assert.equal((await run(db,a,"PATCH","/"+created.id,{record,revision:1}))[0],200);
 assert.equal((await run(db,a,"PATCH","/"+created.id,{record,revision:1}))[0],409);
 assert.equal((await run(db,{...a,must_reset:1},"GET",""))[0],403);
 assert.equal((await run(db,a,"GET","",null,true,{role:"Finance"}))[0],403);
});
