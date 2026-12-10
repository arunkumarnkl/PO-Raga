import test from "node:test";
import assert from "node:assert/strict";
import {normalizeWhatsApp,whatsappContact,whatsappLink,manualPOText} from "../public/whatsapp-contact.mjs";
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

test("manual PO text retains saved quantities, units, hall allocation and delivery information",()=>{
 const message=manualPOText({poNumber:"PO-100",venue:"Example Hall",locations:["Reception","Dinner"],items:[{item:"Water",unit:"cases",locationQuantities:[2,3]}]},{supplier:"Example Supplier",eventDate:"2026-12-19",deliveryDate:"2026-12-19",deliveryTime:"10:00",deliveryAddress:"Example address",deliveryContact:"Event team"});
 assert.ok(message.includes("PO: PO-100"));
 assert.ok(message.includes("Supplier: Example Supplier"));
 assert.ok(message.includes("Water — Reception: 2 cases · Dinner: 3 cases"));
 assert.ok(message.includes("Delivery time: 10:00"));
 assert.ok(message.includes("Please confirm receipt and availability."));
});
