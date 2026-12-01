// Explicit allowlist for the premium client portal. No raw Event Sheet data,
// internal instructions, supplier contacts, staffing, costs or other guest names.
export function portalEventDetails(raw){
 const info=raw?.eventInfo||{},str=(v,n=120)=>typeof v==="string"?v.slice(0,n):"";
 const time=v=>typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?v:"";
 const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=100000?v:null;
 return {clientContact:{name:str(info.clientContactName,80),phone:str(info.clientContactPhone,35)},
  personalisation:{bride:str(raw.brideName,90),groom:str(raw.groomName,90),welcome:str(raw.welcomeNote,300)},
  itinerary:(Array.isArray(raw.itinerary)?raw.itinerary:[]).slice(0,100).map(x=>({activity:str(x.activity),session:str(x.session,48),hall:str(x.hall,65),start:time(x.start),end:time(x.end),endDay:x.endDay===1?1:0})),
  hallSetup:(Array.isArray(raw.hallSetup)?raw.hallSetup:[]).slice(0,100).map(x=>({session:str(x.session,48),hall:str(x.hall,65),tables:count(x.tables),layout:str(x.layout),seating:str(x.seating)}))};
}
export function normalizePortalRequests(input,model){
 if(input===undefined)return null;
 if(!model.portal||!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).some(k=>!["contactName","contactPhone","itinerary","hallSetup","floorPlan","dietary","personalisation","extras"].includes(k)))throw Error("INVALID_PORTAL_REQUEST");
 const result={};
 for(const [key,max] of Object.entries({contactName:80,contactPhone:35,itinerary:400,hallSetup:400,floorPlan:400,dietary:400,personalisation:400,extras:400})){
  if(input[key]===undefined)continue;
  if(typeof input[key]!=="string"||input[key].length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(input[key]))throw Error("INVALID_PORTAL_REQUEST");
  const value=input[key].trim();if(value)result[key]=value;
 }
 return Object.keys(result).length?result:null;
}
export const portalRequestLabels={contactName:"Client contact name",contactPhone:"Client phone",itinerary:"Itinerary",hallSetup:"Hall setup",floorPlan:"Floor plan",dietary:"Dietary requirements",personalisation:"Menu personalisation",extras:"Additional charges"};
