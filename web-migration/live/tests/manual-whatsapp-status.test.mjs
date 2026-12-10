import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {readManualStatus,recordManualStatus,getManualTemplates,validateManualTemplates,manualDocumentReview,warehouseWhatsAppText} from "../manual-whatsapp-status.mjs";
import {renderManualTemplate} from "../public/whatsapp-contact.mjs";
const migration=readFileSync(new URL("../migrations/20261210_manual_whatsapp_status.sql",import.meta.url),"utf8");
function fixture(){
 const sql=new DatabaseSync(":memory:");sql.exec(migration);sql.exec(migration);
 const db={prepare(query){const statement=sql.prepare(query);let args=[];return {bind(...values){args=values;return this;},first:async()=>statement.get(...args)||null,run:async()=>statement.run(...args)};}};
 return {sql,db};
}
test("manual communication only advances on explicit user action and retains original actor",async()=>{
 const {sql,db}=fixture();
 try{
  const route={kind:"drinks",id:"10",eventIds:["event-1"],whatsapp:"+447700900123",reviewKey:"a".repeat(64)};
  assert.deepEqual(await readManualStatus(db,route.reviewKey),{state:"Not sent"});
  await assert.rejects(recordManualStatus(db,route,"actor","manual-acknowledged"),/NOT_SENT/);
  const first=await recordManualStatus(db,route,"actor","manual-sent","2026-12-10T10:00:00.000Z");
  assert.equal(first.state,"Sent");assert.equal(first.sentBy,"actor");
  assert.deepEqual(await recordManualStatus(db,route,"other","manual-sent"),first);
  const ack=await recordManualStatus(db,route,"other","manual-acknowledged","2026-12-10T11:00:00.000Z");
  assert.equal(ack.state,"Acknowledged");assert.equal(ack.acknowledgedBy,"other");
  assert.equal((await readManualStatus(db,"b".repeat(64))).state,"Not sent");
  assert.deepEqual(await recordManualStatus(db,route,"third","manual-acknowledged"),ack);
 }finally{sql.close();}
});
test("manual template settings are independent, preserve message verbatim, and reject missing placeholders",async()=>{
 const {sql,db}=fixture();
 try{
  assert.deepEqual(await getManualTemplates(db),{po:"{{message}}",staffing:"{{message}}"});
  const templates=validateManualTemplates({po:"Hi! {{message}}",staffing:"{{message}} Thanks"});
  assert.equal(renderManualTemplate(templates.po,"Order: $&"),"Hi! Order: $&");
  assert.throws(()=>validateManualTemplates({po:"No order",staffing:"{{message}}"}),/INVALID_MANUAL_TEMPLATE/);
  assert.throws(()=>validateManualTemplates({po:"{{message}}{{message}}",staffing:"{{message}}"}),/INVALID_MANUAL_TEMPLATE/);
  sql.prepare("INSERT INTO manual_whatsapp_templates VALUES(1,?,?,?)").run(JSON.stringify(templates),"actor","2026-12-10");
  assert.deepEqual(await getManualTemplates(db),templates);
 }finally{sql.close();}
});

test("document sharing binds the explicitly confirmed recipient and fingerprint",async()=>{
 const {sql,db}=fixture();
 try{
  const base={kind:"event-sheet-client",eventId:"event-1",revision:"doc-fingerprint",message:"Approved event sheet, please confirm receipt.",number:"07700900123"};
  const reviewed=await manualDocumentReview(db,{...base,action:"manual-review"},"actor");
  assert.equal(reviewed.whatsapp,"+447700900123");assert.equal(reviewed.manualStatus.state,"Not sent");
  await assert.rejects(manualDocumentReview(db,{...base,number:"07700900124",action:"manual-sent",reviewKey:reviewed.reviewKey},"actor"),/CHANGED_REFRESH/);
  await assert.rejects(manualDocumentReview(db,{...base,revision:"new-revision",action:"manual-sent",reviewKey:reviewed.reviewKey},"actor"),/CHANGED_REFRESH/);
  const sent=await manualDocumentReview(db,{...base,action:"manual-sent",reviewKey:reviewed.reviewKey},"actor");
  assert.equal(sent.manualStatus.state,"Sent");
  assert.equal((await manualDocumentReview(db,{...base,action:"manual-review"},"actor")).manualStatus.state,"Sent");
 }finally{sql.close();}
});
test("warehouse text preserves only the selected event and distinct Yellow sources",()=>{
 const event={id:"e1",no:"RAG-100",date:"2026-12-19",venue:"Example Hall"};
 const rows=[{name:"Bowl",source:"Kitchen",unit:"each",events:{e1:{qty:2},e2:{qty:99}}},{name:"Bowl",source:"Saved PO",unit:"each",events:{e1:{qty:3}}},{name:"Other event",unit:"each",events:{e2:{qty:100}}}];
 const text=warehouseWhatsAppText("YELLOW",event,rows);
 assert.ok(text.includes("Bowl (Kitchen) — 2 each"));assert.ok(text.includes("Bowl (Saved PO) — 3 each"));
 assert.ok(!text.includes("Other event"));assert.ok(!text.includes("99"));
 assert.throws(()=>warehouseWhatsAppText("BLUE",event,[]),/NO_DISPATCH_ITEMS/);
});
