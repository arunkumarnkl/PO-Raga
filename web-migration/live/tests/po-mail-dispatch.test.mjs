import {test} from "node:test";
import assert from "node:assert/strict";
import {MAIL_ROUTES,sendSavedPO,sendRoutedMail} from "../email-routing.mjs";

test("Saved PO mail attaches the rendered Word data and prevents repeat submissions",async t=>{
 const rows=new Map(),requests=[];
 const env={MS_GRAPH_TENANT_ID:"example",MS_GRAPH_CLIENT_ID:"client",MS_GRAPH_CLIENT_SECRET:"fixture",DB:{
  prepare(sql){return {bind(...args){return {async run(){
   if(sql.startsWith("INSERT")){if(rows.has(args[0]))return {meta:{changes:0}};rows.set(args[0],"pending");}
   if(sql.startsWith("UPDATE"))rows.set(args[0],"submitted");
   return {meta:{changes:1}};
  }}}};}
 }};
 t.mock.method(globalThis,"fetch",async(url,options)=>{
  if(url.includes("/oauth2/"))return Response.json({access_token:"test-token"});
  requests.push({url,...JSON.parse(options.body)});
  return new Response(null,{status:202});
 });
 const input={order:{id:"sample",revision:2,venue:"Example Hall",event_date:"2026-11-20",po_number:"PO123"},source:"Supplier",vendorId:"42",sender:"Kumar@ragasaan.com",to:"supplier@example.test",filename:"PO123.docx",bytes:new Uint8Array([80,75]),actor:"planner"};
 await assert.rejects(sendSavedPO({},input),/MAILBOX_CONNECTION_REQUIRED/);
 await assert.rejects(sendSavedPO(env,{...input,sender:"other@example.test"}),/INVALID_MAIL_ROUTE/);
 await sendSavedPO(env,input);
 await assert.rejects(sendSavedPO(env,input),/PO_ALREADY_SUBMITTED_OR_PENDING/);
 assert.equal(requests.length,1);
 const {message,url}=requests[0];
 assert.match(url,/users\/kumar%40ragasaan\.com\/sendMail$/);
 assert.equal(message.ccRecipients,undefined);
 assert.equal(message.attachments[0].contentBytes,"UEs=");
 assert.equal(message.toRecipients[0].emailAddress.address,"supplier@example.test");
 assert.deepEqual([...rows.values()],["submitted"]);
 await sendRoutedMail(env,{kind:"staffing",dispatchKey:"staffing-example",to:"agency@example.test",subject:"Staffing",body:"Fixture",actor:"planner"});
 assert.match(requests[1].url,/users\/eventsteam%40ragasaan\.com\/sendMail$/);
 assert.deepEqual(requests[1].message.ccRecipients,[{emailAddress:{address:"staffing@ragasaan.com"}}]);
 assert.equal(requests[1].message.toRecipients[0].emailAddress.address,"agency@example.test");
 await sendRoutedMail(env,{kind:"staffing",dispatchKey:"staffing-updated",to:"agency@example.test",subject:"Staffing",body:"Fixture",actor:"planner"},{...MAIL_ROUTES,staffingFrom:"eventsteam4@ragasaan.com"});
 assert.match(requests[2].url,/users\/eventsteam4%40ragasaan\.com\/sendMail$/);
 assert.deepEqual(requests[2].message.ccRecipients,requests[1].message.ccRecipients);
});
