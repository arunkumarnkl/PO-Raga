import {test} from "node:test";
import assert from "node:assert/strict";
import {sendSavedPO} from "../email-routing.mjs";
import {DEFAULT_TEMPLATES,renderMail,validateTemplates} from "../mail-templates.mjs";

test("Disconnected live PO dispatch never writes a pending row or sends through Outlook",async t=>{
 const prepare=t.mock.fn(()=>{throw Error("Unexpected DB access");});
 await assert.rejects(sendSavedPO({DB:{prepare},MS_GRAPH_TENANT_ID:"tenant",MS_GRAPH_CLIENT_ID:"client",MS_GRAPH_CLIENT_SECRET:"test"},{
  order:{id:"example",revision:4},source:"Supplier",to:"orders@example.test",subject:"PO 123",body:"Still water · 3 cases",actor:"planner"
 }),/MAILBOX_CONNECTION_REQUIRED/);
 assert.equal(prepare.mock.callCount(),0);
});

test("Email templates permit safe substitutions and require exactly one inline details placeholder",()=>{
 assert.deepEqual(validateTemplates(DEFAULT_TEMPLATES),DEFAULT_TEMPLATES);
 for(const poBody of ["Hi, PO attached.","{{unknown}} {{details}}","{{details}} {{details}}","{{details}} {{invalid token}}"])
  assert.throws(()=>validateTemplates({...DEFAULT_TEMPLATES,poBody}),/INVALID_MAIL_TEMPLATE/);
 assert.throws(()=>validateTemplates({...DEFAULT_TEMPLATES,staffingSubject:"\r\nTo: unwanted@example.test"}),/INVALID_MAIL_TEMPLATE/);
 const mail=renderMail(DEFAULT_TEMPLATES,"po",{type:"CCLG",reference:"PO-1",venue:"Hall",details:"Glasses checked · {{venue}}"});
 assert.equal(mail.subject,"CCLG purchase order · PO-1 · Hall");
 assert.match(mail.body,/Glasses checked · {{venue}}/);
});
