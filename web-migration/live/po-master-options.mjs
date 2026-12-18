// D1 master projections for the PO UI. Do not treat legacy "32"/0 placeholders
// as actual phone numbers, venue addresses or on-the-day contacts.
import {venueProfile} from "./venue-profile.mjs";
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
export const venueContactField=k=>/^(address_?\d+|postcode|town|city|county|country|contact(?:_name|_phone|\d+_(?:name|phone|mobile|email))?|tel|phone|telephone|mobile|email|website)$/i.test(k);
export function venueDirectoryOverlay(v,p){
 if(!p)return v;
 const c=p.contactDetails||{};
 return {...v,...(typeof p.name==="string"&&p.name.trim()?{originalName:v.name,name:p.name,previousNames:p.previousNames||[]}:{}),...(Object.hasOwn(p,"address")?{address:p.address}:{}),
 ...(Object.hasOwn(c,"contact_name")?{contactName:masterText(c.contact_name,120)}:{}),
 ...(Object.hasOwn(c,"contact_phone")||Object.hasOwn(c,"tel")?{contactPhone:contactPhone(c.contact_phone)||contactPhone(c.tel)}:{})};
}
export function venueOptions(matrix){
 return records(matrix).filter(x=>masterText(x.name)).map(x=>({
  id:String(x.id),name:masterText(x.name,150),
  address:masterText(x.address,350),
  contactName:masterText(x.contact_name,120),
  contactPhone:contactPhone(x.contact_phone)||contactPhone(x.tel),hireType:venueProfile(x).hireType
 })).sort((a,b)=>a.name.localeCompare(b.name,"en",{sensitivity:"base"}));
}
export function contactOptions(matrix){
 return records(matrix).filter(x=>masterText(x.name)).map(x=>({
  id:String(x.id),name:masterText(x.name,120),
  phone:contactPhone(x.phone),
  email:masterText(x.email,150)
 })).sort((a,b)=>a.name.localeCompare(b.name,"en",{sensitivity:"base"}));
}
// An event contact is chosen explicitly from the contact master, not inherited from the venue.
export function masterSelection(contacts,chosenName,chosenPhone,chosenId){
 const phone=contactPhone(chosenPhone);
 const normalize=v=>String(v||"").trim().replace(/\s+/g," ").toLowerCase();
 const linked=chosenId&&contacts.find(x=>String(x.id)===String(chosenId));
 const name=linked?.name||masterText(chosenName,130);
 const matches=name?contacts.filter(x=>normalize(x.name)===normalize(name)):[];
 const contact=linked||(matches.length===1?matches[0]:null);
 return {name,phone:linked?(linked.phone||phone):phone||contact?.phone||""};
}
