import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {welcomeRoute,validateWelcome,welcomeDefaults} from "../coordinator-welcome.mjs";
test("Director approval and one-use preview required before manual submission",async()=>{
 const db=new DatabaseSync(":memory:");
 db.exec("CREATE TABLE po_email_templates(singleton INTEGER,templates TEXT);CREATE TABLE sales_cases(event_id TEXT,stage TEXT,data TEXT);CREATE TABLE weekly_planning_state(singleton INTEGER,payload TEXT,revision INTEGER);CREATE TABLE po_mail_dispatch(dispatch_key TEXT,state TEXT);");
 const env={MENU_PRODUCTION_ORIGIN:"https://ragasaan-po-live.arunkumarnkl.workers.dev",DB:{prepare(sql){
  const s=db.prepare(sql);let args=[];
  return {bind(...a){args=a;return this},run:()=>({meta:s.run(...args)}),first:()=>s.get(...args),all:()=>({results:s.all(...args)})};
 }}};
 const e={id:"abc",no:24,plannerId:"p",date:"2027-03-22"};
 db.prepare("INSERT INTO weekly_planning_state VALUES(1,?,1)").run(JSON.stringify({events:[e]}));
 const sent=[],sender="gm@ragasaan.com",services={routes:()=>({gmailSender:sender}),lookup:()=>({contacts:[{id:"p",email:"staff@example.org",name:"Sample"}]}),send:(_,m)=>sent.push(m)};
 const manager={generalManager:true,id:"m"},director={policyRole:"GM",id:"d"};
 const run=(who,action,fields={})=>welcomeRoute(env,who,{...fields,action,id:e.id},{revision:1,data:{events:[e]}},{json:v=>v,fail:(error,status)=>({error,status})},services);
 const current=async()=> (await run(manager,"list")).rows[0];
 const booking=()=>db.prepare("INSERT INTO sales_cases VALUES('abc','Confirmed',?)").run(JSON.stringify({email:"client@example.org",client:"Test"}));
 booking();

 const welcome=validateWelcome({...welcomeDefaults,enabled:true,sender,manager:"Manager"});
 assert.throws(()=>validateWelcome({...welcome,body:"{{unknown}}"}));
 db.prepare("INSERT INTO po_email_templates VALUES(1,?)").run(JSON.stringify({welcome}));
 assert.equal(welcome.enabled,false);
 const initial=await current();
 assert.equal((await run(manager,"preview",initial)).status,403);
 assert.ok((await run(manager,"draft",initial)).ok);
 const draft=await current();
 assert.equal((await run(manager,"approve",draft)).status,403);
 assert.ok((await run(director,"approve",draft)).ok);
 const approved=await current();
 assert.equal((await run(director,"send",approved)).status,403);
 assert.equal((await run(manager,"send",approved)).status,409);
 const preview=await run(manager,"preview",approved);
 assert.ok(preview.token);
 const payload={...approved,token:preview.token,confirm:true};
 e.date="2027-03-25";
 assert.equal((await run(manager,"send",payload)).status,409);
 e.date="2027-03-22";
 assert.equal(sent.length,0);
 assert.ok((await run(manager,"send",payload)).ok);
 assert.equal((await run(manager,"send",payload)).status,409);
 assert.equal(sent[0].to,"client@example.org");assert.equal(sent[0].from,sender);
 assert.match(sent[0].body,/Sample/);assert.match(sent[0].body,/22 March 2027/);
 assert.equal(sent[0].dispatchKey,'welcome:["abc","p"]');
 booking();assert.equal((await current()).status,"Check confirmed client");
 db.exec("DELETE FROM sales_cases");assert.equal((await current()).status,"Check confirmed client");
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

test("Approved coordinator preview and send include the existing portal invitation, drafts do not",async()=>{
 const db=new DatabaseSync(":memory:");
 db.exec("CREATE TABLE po_email_templates(singleton INTEGER,templates TEXT);CREATE TABLE sales_cases(event_id TEXT,stage TEXT,data TEXT);CREATE TABLE weekly_planning_state(singleton INTEGER,payload TEXT,revision INTEGER);CREATE TABLE po_mail_dispatch(dispatch_key TEXT,state TEXT);");
 const env={MENU_PRODUCTION_ORIGIN:"https://ragasaan-po-live.arunkumarnkl.workers.dev",DB:{prepare(sql){
  const s=db.prepare(sql);let args=[];
  return {bind(...a){args=a;return this},run:()=>({meta:s.run(...args)}),first:()=>s.get(...args),all:()=>({results:s.all(...args)})};
 }}};
 const e={id:"abc",no:24,plannerId:"p",date:"2027-03-22"};
 db.prepare("INSERT INTO weekly_planning_state VALUES(1,?,1)").run(JSON.stringify({events:[e]}));
 const sent=[],sender="gm@ragasaan.com",services={routes:()=>({gmailSender:sender}),lookup:()=>({contacts:[{id:"p",email:"staff@example.org",name:"Sample"}]}),send:(_,m)=>sent.push(m)};
 const manager={generalManager:true,id:"m"},director={policyRole:"GM",id:"d"};
 const run=(who,action,fields={})=>welcomeRoute(env,who,{...fields,action,id:e.id},{revision:1,data:{events:[e]}},{json:v=>v,fail:(error,status)=>({error,status})},services);
 const current=async()=> (await run(manager,"list")).rows[0];
 const booking=()=>db.prepare("INSERT INTO sales_cases VALUES('abc','Confirmed',?)").run(JSON.stringify({email:"client@example.org",client:"Test"}));
 booking();
 env.AUTH_RATE_SECRET='test-key-'.repeat(5);
 const {portalProof,newPortalPin}=await import('../portal-access.mjs');
 const token='p5-'+crypto.randomUUID(),pin=await newPortalPin(env.AUTH_RATE_SECRET,'test',token);
 db.exec('ALTER TABLE sales_cases ADD COLUMN invitation TEXT;ALTER TABLE sales_cases ADD COLUMN id TEXT;ALTER TABLE sales_cases ADD COLUMN expires TEXT');
 db.prepare("UPDATE sales_cases SET id='test',invitation=?,expires='2099-01-01', data=json_set(data,'$.inviteToken',?)").run(await portalProof(env.AUTH_RATE_SECRET,'test',token,pin),token);
 const welcome=validateWelcome({...welcomeDefaults,enabled:true,sender,manager:"Manager"});
 assert.throws(()=>validateWelcome({...welcome,body:"{{unknown}}"}));
 db.prepare("INSERT INTO po_email_templates VALUES(1,?)").run(JSON.stringify({welcome}));
 assert.equal(welcome.enabled,false);
 const initial=await current();
 assert.equal((await run(manager,"preview",initial)).status,403);
 assert.ok((await run(manager,"draft",initial)).ok);
 const draft=await current();
 assert.equal((await run(manager,"approve",draft)).status,403);
 assert.ok((await run(director,"approve",draft)).ok);
 const approved=await current();
 assert.equal((await run(director,"send",approved)).status,403);
 assert.equal((await run(manager,"send",approved)).status,409);
 const preview=await run(manager,"preview",approved);
 assert.ok(preview.token);
 assert.ok(!approved.body.includes(token));
 assert.ok(preview.row.body.includes(token)&&preview.row.body.includes(pin));
 const payload={...approved,token:preview.token,confirm:true};
 e.date="2027-03-25";
 assert.equal((await run(manager,"send",payload)).status,409);
 e.date="2027-03-22";
 assert.equal(sent.length,0);
 assert.ok((await run(manager,"send",payload)).ok);
 assert.equal((await run(manager,"send",payload)).status,409);
 assert.equal(sent[0].to,"client@example.org");assert.equal(sent[0].from,sender);
 assert.match(sent[0].body,/Sample/);assert.match(sent[0].body,/22 March 2027/);
 assert.equal(sent[0].dispatchKey,'welcome:["abc","p"]');
 assert.equal(sent[0].body,preview.row.body); db.close();
});
