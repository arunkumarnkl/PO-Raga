import test from "node:test";import assert from "node:assert/strict";
import {communicationChannels,contactCommunication} from "../public/communication-preferences.mjs";
import {buildWhatsAppRequest,submitWhatsAppTemplate} from "../whatsapp-business.mjs";
const env={WHATSAPP_ACCESS_TOKEN:"test-token",WHATSAPP_PHONE_NUMBER_ID:"123456789",WHATSAPP_GRAPH_VERSION:"v27.0",WHATSAPP_TEMPLATE_MAP:JSON.stringify({drinks:{name:"po_notification",language:"en_GB",bodyParameters:2}})};
const input={kind:"drinks",recipient:{mode:"Both",whatsappOptIn:true,whatsapp:"+447700900123"},parameters:["PO-100","2026-12-10"]};
test("legacy contacts default to email; hybrid requires explicit consent and configured template",()=>{
 assert.deepEqual(communicationChannels(),["email"]);assert.deepEqual(communicationChannels("Both"),["email","whatsapp"]);
 assert.equal(contactCommunication("Both","No").whatsappOptIn,false);
 assert.throws(()=>buildWhatsAppRequest(env,{...input,recipient:{...input.recipient,whatsappOptIn:false}}),/PERMISSION_REQUIRED/);
 assert.throws(()=>buildWhatsAppRequest({},input),/CONNECTION_REQUIRED/);
 assert.throws(()=>buildWhatsAppRequest(env,{...input,parameters:["one"]}),/TEMPLATE_REVIEW_REQUIRED/);
 assert.equal(buildWhatsAppRequest(env,input).to,"447700900123");
});
test("mock provider submission is not marked delivered; no retry on ambiguous outcome",async()=>{
 const sent=await submitWhatsAppTemplate(env,input,async(url,req)=>{assert.equal(url,"https://graph.facebook.com/v27.0/123456789/messages");assert.equal(req.redirect,"error");assert.equal(JSON.parse(req.body).type,"template");return new Response(JSON.stringify({messages:[{id:"wamid.mock"}]}));});
 assert.deepEqual(sent,{state:"submitted",messageId:"wamid.mock"});
 await assert.rejects(submitWhatsAppTemplate(env,input,async()=>{throw Error("network");}),/SUBMISSION_UNCERTAIN/);
});
