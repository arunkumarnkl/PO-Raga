import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {introductions,validateWelcome,welcomeDefaults} from "../coordinator-welcome.mjs";
test("only new, verified assignments reach the simulated mailbox",async()=>{
 const db=new DatabaseSync(":memory:");
 db.exec("CREATE TABLE po_email_templates(singleton INTEGER,templates TEXT);CREATE TABLE sales_cases(event_id TEXT,stage TEXT,data TEXT);CREATE TABLE weekly_planning_state(singleton INTEGER,payload TEXT);");
 const env={MENU_PRODUCTION_ORIGIN:"https://ragasaan-po-live.arunkumarnkl.workers.dev",DB:{prepare(sql){
  const s=db.prepare(sql);let args=[];
  return {bind(...a){args=a;return this},first:()=>s.get(...args),all:()=>({results:s.all(...args)})};
 }}};
 const e={id:"abc",no:24,plannerId:"p",date:"2027-03-22"};
 db.prepare("INSERT INTO weekly_planning_state VALUES(1,?)").run(JSON.stringify({events:[e]}));
 const sent=[],sender="gm@ragasaan.com",services={routes:()=>({gmailSender:sender}),lookup:()=>({contacts:[{id:"p",email:"staff@example.org",name:"Sample"}]}),send:(_,m)=>sent.push(m)};
 const run=(before=[],opts=services)=>introductions(env,"user",before,[e],opts);
 const booking=()=>db.prepare("INSERT INTO sales_cases VALUES('abc','Confirmed',?)").run(JSON.stringify({email:"client@example.org",client:"Test"}));
 booking();
 assert.deepEqual(await run(),[]);
 const welcome=validateWelcome({...welcomeDefaults,enabled:true,sender,manager:"Manager"});
 assert.throws(()=>validateWelcome({...welcome,body:"{{unknown}}"}));
 db.prepare("INSERT INTO po_email_templates VALUES(1,?)").run(JSON.stringify({welcome}));
 assert.deepEqual(await run([e]),[]);
 assert.equal((await run([],{...services,routes:()=>({gmailSender:"other@example.org"})}))[0].status,"Skipped");
 assert.equal(sent.length,0);
 assert.equal((await run([{...e,plannerId:"previous"}]))[0].status,"Submitted");
 assert.equal(sent[0].to,"client@example.org");assert.equal(sent[0].from,sender);
 assert.match(sent[0].body,/Sample/);assert.match(sent[0].body,/22 March 2027/);
 assert.equal(sent[0].dispatchKey,'welcome:["abc","p"]');
 booking();assert.equal((await run())[0].status,"Skipped");
 db.exec("DELETE FROM sales_cases");assert.equal((await run())[0].status,"Skipped");
 assert.equal(sent.length,1);
 db.close();
});

import {readFileSync} from "node:fs";
test("saving order and WhatsApp templates preserves the welcome configuration",()=>{
 const db=new DatabaseSync(":memory:");
 const src=readFileSync(new URL("../worker.mjs",import.meta.url),"utf8");
 for(const table of ["po_email_templates","manual_whatsapp_templates"]){
  db.exec("CREATE TABLE "+table+"(singleton INTEGER PRIMARY KEY,templates TEXT,updated_by TEXT,updated_at TEXT)");
  const sql=src.split('prepare("INSERT INTO '+table+'(')[1].split('")')[0];
  const write=db.prepare("INSERT INTO "+table+"("+sql);
  write.run(JSON.stringify(table==="po_email_templates"?{welcome:welcomeDefaults}:{}),"admin",1);
  write.run('{"changed":true}',"admin",2);
  const value=JSON.parse(db.prepare("SELECT templates FROM "+table).get().templates);
  assert.equal(value.changed,true);
  assert.deepEqual(value.welcome,table==="po_email_templates"?welcomeDefaults:undefined);
 }
 db.close();
});

test("staff see the correct guest, pack and table explanations",()=>{
 const helper=(file,name,end)=>{
  const src=readFileSync(new URL("../public/"+file,import.meta.url),"utf8");
  const start=src.indexOf("function "+name+"(");
  return Function("return "+src.slice(start,src.indexOf("function "+end+"(",start)))();
 };
 const drink=helper("admin-ui.mjs","explainDrink","describeDrink");
 const item=helper("planning.mjs","plainEquipment","compareFormula");
 assert.equal(drink("GST/180/PACK"),"1 per 180 guests, then divide by the pack size");
 assert.equal(item("Built-in · GST/5%"),"5% of guests, rounded up");
 assert.equal(item("TBL+2"),"One per table plus 2 extra");
});
