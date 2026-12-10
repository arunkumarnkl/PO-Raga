import test from "node:test";
import assert from "node:assert/strict";
import {normalizeWhatsApp,whatsappContact,whatsappLink} from "../public/whatsapp-contact.mjs";
test("valid UK and international numbers produce a fixed HTTPS WhatsApp URL",()=>{
 assert.equal(normalizeWhatsApp("07700 900123"),"+447700900123");
 assert.equal(normalizeWhatsApp(7700900123),"+447700900123");
 assert.equal(normalizeWhatsApp("0044 7700 900123"),"+447700900123");
 assert.equal(normalizeWhatsApp("+91 98765 43210"),"+919876543210");
 assert.equal(whatsappLink("+44 7700 900123"),"https://wa.me/447700900123");
 for(const v of ["https://example.com","07700900123 ext 4","32","0","javascript:alert(1)","+0123456789"])assert.equal(normalizeWhatsApp(v),null);
});
test("explicit numbers take precedence; blank falls back only to UK mobiles",()=>{
 assert.equal(whatsappContact("+919876543210","07700900123"),"+919876543210");
 assert.equal(whatsappContact("","07700900123"),"+447700900123");
 assert.equal(whatsappContact("","02012345678"),"");
 assert.equal(whatsappContact("bad","07700900123"),"");
 assert.equal(whatsappContact("","+919876543210"),"");
 assert.equal(whatsappLink(""),"");
});
