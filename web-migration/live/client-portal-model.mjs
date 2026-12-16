import {projectClientSeating} from "./client-seating.mjs";
// Explicit allowlist for the premium client portal. No raw Event Sheet data,
// internal instructions, supplier contacts, staffing, costs or other guest names.
export function portalEventDetails(raw){
 const info=raw?.eventInfo||{},str=(v,n=120)=>typeof v==="string"?v.slice(0,n):"";
 const time=v=>typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?v:"";
 const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=100000?v:null;
 return {...projectClientSeating(raw),clientContact:{name:str(info.clientContactName,80),phone:str(info.clientContactPhone,35)},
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
  if(!portalCanRequest(model,PORTAL_REQUEST_SECTIONS[key]))throw Error("PORTAL_SECTION_FORBIDDEN");
  if(typeof input[key]!=="string"||input[key].length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(input[key]))throw Error("INVALID_PORTAL_REQUEST");
  const value=input[key].trim();if(value)result[key]=value;
 }
 return Object.keys(result).length?result:null;
}
export const portalRequestLabels={contactName:"Client contact name",contactPhone:"Client phone",itinerary:"Itinerary",hallSetup:"Hall setup",floorPlan:"Floor plan",dietary:"Dietary requirements",personalisation:"Menu personalisation",extras:"Additional charges"};

export const PORTAL_PERMISSIONS=Object.freeze({eventDetails:"view",contact:"edit",guests:"review",itinerary:"review",food:"edit",drinks:"edit",hallSetup:"review",floorPlan:"review",dietary:"edit",personalisation:"edit",extras:"review"});
export const PORTAL_REQUEST_SECTIONS=Object.freeze({contactName:"contact",contactPhone:"contact",itinerary:"itinerary",hallSetup:"hallSetup",floorPlan:"floorPlan",dietary:"dietary",personalisation:"personalisation",extras:"extras"});
export function normalizePortalPermissions(input){
 if(input===undefined)return {...PORTAL_PERMISSIONS};
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).some(k=>!Object.hasOwn(PORTAL_PERMISSIONS,k)))throw Error("INVALID_PORTAL_PERMISSIONS");
 const permissions={...PORTAL_PERMISSIONS,...input};
 for(const [key,value] of Object.entries(permissions)){
  // Overrides can restrict existing access, never grant a more powerful mode.
  const modes=["hidden","view","review","edit"];
  if(!modes.includes(value)||modes.indexOf(value)>modes.indexOf(PORTAL_PERMISSIONS[key]))throw Error("INVALID_PORTAL_PERMISSIONS");
 }
 // Event identity is required to identify the invitation.
 if(permissions.eventDetails!=="view")throw Error("INVALID_PORTAL_PERMISSIONS");
 return permissions;
}
export function portalCanRequest(model,key){
 return !model.permissions||["review","edit"].includes(model.permissions[key]);
}
export function projectPortalPermissions(model,permissions){
 const p=normalizePortalPermissions(permissions),result={...model,permissions:p};
 if(result.portal){
  result.portal={...result.portal};
  if(p.contact==="hidden")delete result.portal.clientContact;
  if(p.personalisation==="hidden")delete result.portal.personalisation;
  if(p.itinerary==="hidden")delete result.portal.itinerary;
  if(p.hallSetup==="hidden")delete result.portal.hallSetup;
  if(p.floorPlan==="hidden")delete result.portal.floorPlan;
  if(p.dietary==="hidden")delete result.portal.dietaryTables;
 }
 if(p.guests==="hidden")result.event={...result.event,sessions:result.event.sessions.map(s=>({...s,guests:null,hall:p.hallSetup==="hidden"?"":s.hall}))};
 else if(p.hallSetup==="hidden")result.event={...result.event,sessions:result.event.sessions.map(s=>({...s,hall:""}))};
 if(p.food==="hidden")result.menu=[];
 if(!portalCanRequest(result,"food"))delete result.catalogue;
 if(p.drinks==="hidden")delete result.drinks;
 if(p.extras==="hidden")delete result.iceCharge;
 return result;
}

 // Settings are event-scoped, separate from the material Event Sheet revision.
 export function eventPortalSettings(event){
  const stored=event?.clientPortalSettings;
  if(stored===undefined)return {revision:0,permissions:normalizePortalPermissions()};
  if(!stored||!Number.isSafeInteger(stored.revision)||stored.revision<1)throw Error("INVALID_PORTAL_SETTINGS");
  return {revision:stored.revision,permissions:normalizePortalPermissions(stored.permissions),...(stored.branding?{branding:normalizePortalBranding(stored.branding)}:{})};
 }
 export function updateEventPortalSettings(event,expectedRevision,input){
  const current=eventPortalSettings(event);
  if(expectedRevision!==current.revision)throw Error("PORTAL_SETTINGS_CONFLICT");
  const permissions=normalizePortalPermissions(input);
  if(JSON.stringify(permissions)===JSON.stringify(current.permissions))return {event,settings:current,changed:false};
  const settings={...current,revision:current.revision+1,permissions};
  return {event:{...event,clientPortalSettings:settings},settings,changed:true};
 }

export function normalizePortalBranding(input={}){
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).some(k=>!["welcome","coverRef","showCompanyLogo"].includes(k)))throw Error("INVALID_PORTAL_BRANDING");
 const {welcome="",coverRef="",showCompanyLogo=true}=input;
 if(typeof welcome!=="string"||welcome.length>300||/[\x00-\x1f]/.test(welcome)||typeof coverRef!=="string"||coverRef!==""&&!/^[a-f0-9]{64}$/.test(coverRef)||typeof showCompanyLogo!=="boolean")throw Error("INVALID_PORTAL_BRANDING");
 return {welcome:welcome.trim(),coverRef,showCompanyLogo};
}
export function updateEventPortalBranding(event,expectedRevision,input){
 const current=eventPortalSettings(event);
 if(expectedRevision!==current.revision)throw Error("PORTAL_SETTINGS_CONFLICT");
 const branding=normalizePortalBranding(input);
 if(JSON.stringify(branding)===JSON.stringify(normalizePortalBranding(current.branding)))return {event,settings:current,changed:false};
 const settings={...current,revision:current.revision+1,branding};
 return {event:{...event,clientPortalSettings:settings},settings,changed:true};
}

 // Explicit client confirmations of the released projection, not departmental
 // handover approvals. The server derives this list; hidden sections cannot
 // be approved and the acceptance cannot omit a released section.
export function portalAcceptanceSections(model){
 if(!model?.portal)return [];
 const p=normalizePortalPermissions(model.permissions),v=model.portal;
 const sections=[["eventDetails","Event details"]];
 if(p.contact!=="hidden"&&v.clientContact)sections.push(["contact","Client contact"]);
 if(p.guests!=="hidden")sections.push(["guests","Meal sessions and guest counts"]);
 if(p.itinerary!=="hidden"&&v.itinerary)sections.push(["itinerary","Itinerary"]);
 if(p.hallSetup!=="hidden"&&v.hallSetup)sections.push(["hallSetup","Hall setup"]);
 if(p.floorPlan!=="hidden"&&v.floorPlan)sections.push(["floorPlan","Floor plan"]);
 if(p.dietary!=="hidden"&&v.dietaryTables)sections.push(["dietary","Dietary requirements"]);
 if(p.personalisation!=="hidden"&&v.personalisation)sections.push(["personalisation","Menu personalisation"]);
 if(p.food!=="hidden")sections.push(["food","Food menu"]);
 if(p.drinks!=="hidden"&&model.drinks)sections.push(["drinks","Drinks packages and displayed charges"]);
 if(p.drinks!=="hidden"&&model.drinks?.serviceQuote)sections.push(["alcoholService","Alcohol service sessions and drink selections"]);
 if(p.extras!=="hidden"&&model.iceCharge)sections.push(["extras","Ice charges"]);
 return sections.map(([key,label])=>({key,label}));
}
export function normalizePortalAcceptance(input,model){
 const required=portalAcceptanceSections(model).map(s=>s.key);
 if(!required.length||!Array.isArray(input)||input.length!==required.length||new Set(input).size!==required.length||input.some(k=>typeof k!=="string"||!required.includes(k)))throw Error("CLIENT_SECTION_REVIEW_REQUIRED");
 return required;
}

 // Reuse only a still-active full portal for a changed material revision.
 // Keep old drafts and responses on the predecessor; do not carry them forward.
export function revisedPortalInvitation(previous,release,oldExpiry,newExpiry,now=Date.now()){
 if(previous?.sharePortal!==true||previous.revisionReview||release?.sharePortal!==true||!/^[a-f0-9]{64}$/.test(previous.accessCodeHash||""))throw Error("INVALID_PORTAL_REPUBLISH");
 if(previous.sheetRevision===release.sheetRevision&&previous.menuRevision===release.menuRevision)throw Error("PORTAL_REVISION_UNCHANGED");
 if(!["sheetRevision","menuRevision"].every(k=>Number.isSafeInteger(previous[k])&&previous[k]>0&&Number.isSafeInteger(release[k])&&release[k]>=previous[k]))throw Error("CLIENT_REVIEW_STALE");
 const end=Math.min(Date.parse(oldExpiry),Date.parse(newExpiry));
 if(!Number.isFinite(end)||end<=now)throw Error("CLIENT_REVIEW_STALE");
 return {label:{...release,accessCodeHash:previous.accessCodeHash},expiresAt:new Date(end).toISOString()};
}

 // Partial review is a mutable progress record, never a final approval.
 // It belongs to the exact invitation; a republish creates a fresh record.
export function portalSectionProgress(input,model,previous,expectedRevision,now=new Date().toISOString()){
 const required=portalAcceptanceSections(model).map(s=>s.key),revision=previous?.revision??0;
 if(!required.length||!Number.isSafeInteger(revision)||revision<0||expectedRevision!==revision||revision>=Number.MAX_SAFE_INTEGER)throw Error("CLIENT_SECTION_REVIEW_CONFLICT");
 if(!Array.isArray(input)||input.length>required.length||new Set(input).size!==input.length||input.some(k=>typeof k!=="string"||!required.includes(k)))throw Error("CLIENT_SECTION_REVIEW_REQUIRED");
 return {revision:revision+1,sections:required.filter(k=>input.includes(k)),savedAt:now};
}
