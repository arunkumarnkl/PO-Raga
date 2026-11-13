// D1 master projections for the PO UI. Do not treat legacy "32"/0 placeholders
// as actual phone numbers, venue addresses or on-the-day contacts.
import {records} from "./po-engine.mjs";
const invalid=new Set(["","0","0.0","32","32.0","null","none","n/a","na","unknown","-","??"]);
export function masterText(value,max=250){
 const s=String(value??"").trim();
 return invalid.has(s.toLowerCase())?"":s.slice(0,max);
}
export function contactPhone(value){
 const s=masterText(value,45).replace(/\.0+$/,"");
 if(/^7\d{9}$/.test(s))return "0"+s; // Legacy Excel numeric UK mobile lost its initial 0
 return s;
}
export function venueOptions(matrix){
 return records(matrix).filter(x=>masterText(x.name)).map(x=>({
  id:String(x.id),name:masterText(x.name,150),
  address:masterText(x.address,350),
  contactName:masterText(x.contact_name,120),
  contactPhone:contactPhone(x.contact_phone)||contactPhone(x.tel)
 })).sort((a,b)=>a.name.localeCompare(b.name,"en",{sensitivity:"base"}));
}
export function contactOptions(matrix){
 return records(matrix).filter(x=>masterText(x.name)).map(x=>({
  id:String(x.id),name:masterText(x.name,120),
  phone:contactPhone(x.phone),
  email:masterText(x.email,150)
 })).sort((a,b)=>a.name.localeCompare(b.name,"en",{sensitivity:"base"}));
}
export function masterSelection(venue,contacts,chosenName,chosenPhone){
 const venueName=masterText(venue?.contactName,130),name=masterText(chosenName,130)||venueName,phone=contactPhone(chosenPhone);
 const normalize=v=>String(v||"").trim().replace(/\s+/g," ").toLowerCase();
 const contact=name&&contacts.find(x=>normalize(x.name)===normalize(name));
 return {name,phone:phone||contact?.phone||(!name||normalize(name)===normalize(venueName)?contactPhone(venue?.contactPhone):"")};
}
