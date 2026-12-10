import test from "node:test";
import assert from "node:assert/strict";
import {communicationChannels,contactCommunication} from "../public/communication-preferences.mjs";
import {prepareManualWhatsApp,whatsappConfigured,buildWhatsAppRequest,submitWhatsAppTemplate} from "../whatsapp-business.mjs";
test("manual WhatsApp prepares copyable text and a chat link only",()=>{
 assert.deepEqual(prepareManualWhatsApp({recipient:"07700900123",subject:"PO-100",body:"Water: 12 cases"}),{link:"https://wa.me/447700900123",message:"PO-100\n\nWater: 12 cases",state:"prepared"});
 assert.throws(()=>prepareManualWhatsApp({recipient:"https://example.com",body:"Order"}),/WHATSAPP_NUMBER_REQUIRED/);
 assert.throws(()=>prepareManualWhatsApp({recipient:"07700900123",body:" "}),/WHATSAPP_MESSAGE_REQUIRED/);
});
test("automated provider submission is disabled even with credentials",async()=>{
 assert.equal(whatsappConfigured({WHATSAPP_ACCESS_TOKEN:"test-token"}),false);
 assert.throws(()=>buildWhatsAppRequest(),/WHATSAPP_MANUAL_ONLY/);
 let called=false;
 await assert.rejects(submitWhatsAppTemplate({}, {}, async()=>{called=true;}),/WHATSAPP_MANUAL_ONLY/);
 assert.equal(called,false);
});
test("existing email and contact preferences remain intact",()=>{
 assert.deepEqual(communicationChannels(),["email"]);
 assert.deepEqual(communicationChannels("Both"),["email","whatsapp"]);
 assert.equal(contactCommunication("Both","No").whatsappOptIn,false);
});
