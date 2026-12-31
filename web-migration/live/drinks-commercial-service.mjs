import {alcoholLogisticsQuote,alcoholLogisticsInput} from "./public/alcohol-staff-logistics.mjs";
import {calculateDrinksCharge,authorizeDrinksDiscountChange} from "./drinks-package-commercial.mjs";

// Internal service only. Routes must establish event ownership, selection scope, PAX,
// master/override rates, upgrade baseline, and receipt authenticity before calling.
const uuid=()=>crypto.randomUUID();
const invalid=()=>{throw Error("INVALID_DRINKS_COMMERCIAL_INPUT")};
const roleEdit=role=>["Planner","OPM","Finance"].includes(role);
const cleanText=(v,max)=>{if(typeof v!=="string"||!v.trim()||v.length>max||/[\x00-\x1f]/.test(v))invalid();return v.trim()};
const cleanDiscount=d=>d==null?null:{kind:d.kind,value:d.value};
export function buildCommercialPayload(terms,labels,financeIds,reason){
 const services=terms.services?alcoholLogisticsQuote(terms.services.settings,alcoholLogisticsInput(terms.services),terms.services.sessions.map(({name,pax})=>({name,pax})),terms.vatBasisPoints):null;
 const normalized={...(services?{services}:{}),pax:terms.pax,ratePence:terms.ratePence,classification:terms.classification,vatBasis:terms.vatBasis,vatBasisPoints:terms.vatBasisPoints,upgradeBaselinePence:terms.upgradeBaselinePence??0,discount:cleanDiscount(terms.discount),wine:terms.wine==null?null:{classification:terms.wine.classification,ratePence:terms.wine.ratePence,...(terms.wine.pax!=null?{pax:terms.wine.pax}:{}),discount:cleanDiscount(terms.wine.discount)}};
 if(![0,500,2000].includes(normalized.vatBasisPoints))invalid();
 const amounts=calculateDrinksCharge(normalized);
 if(services){
  amounts.services=services;
  if(services.mode==="event-wide"){
   // One Finance extra/receivable with the existing stable package identity.
   // The service breakdown is explanatory; do not add it twice.
   if(normalized.classification!=="add-on"||normalized.discount||normalized.wine||normalized.ratePence!==0||normalized.vatBasis!=="inclusive")invalid();
   amounts.package={classification:"add-on",pax:1,ratePence:services.grossPence,subtotalPence:services.grossPence,discountPence:0,netPence:services.netPence,vatPence:services.vatPence,grossPence:services.grossPence};
   for(const k of ["netPence","vatPence","grossPence"])amounts[k]=services[k];
  }else for(const k of ["netPence","vatPence","grossPence"])amounts[k]+=services[k];
 }
 return {projectionVersion:1,terms:normalized,labels:{package:cleanText(labels.package,180),wine:cleanText(labels.wine,180)},financeIds,amounts,reason:reason||""};
}
export async function readCommercialScope(db,eventId,type,slot){
 return await db.prepare("SELECT * FROM ops_drinks_commercial WHERE event_id=? AND scope_type=? AND scope_slot=?").bind(eventId,type,slot).first();
}
export async function saveCommercialScope(db,{eventId,type,slot,packageId,terms,labels,expectedRevision,actor,reason=""}){
 if(!roleEdit(actor?.role)||!actor.id)throw Error("ROLE_FORBIDDEN");
 if(!["alcohol","soft"].includes(type)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)invalid();
 eventId=cleanText(eventId,64);slot=type==="alcohol"?"shared":cleanText(slot,120);packageId=cleanText(packageId,120);
 const old=await readCommercialScope(db,eventId,type,slot);
 if((old?.revision||0)!==expectedRevision)throw Error("REVISION_CONFLICT");
 const previous=old?JSON.parse(old.payload):null;
 if(old&&previous.projectionVersion!==1)throw Error("LEGACY_COMMERCIAL_REVIEW_REQUIRED");
 // A price-affecting amendment to an approved package retains original acceptance history.
 // Explicit planner approval remains necessary for an initially provisional package.
 const status=old?.status==="Confirmed"?"Confirmed":"Provisional";
 if(old?.status==="Cancelled")throw Error("DRINKS_CANCELLED_SCOPE_REVIEW_REQUIRED");
 if(status==="Confirmed")reason=cleanText(reason,500);
 else if(reason)reason=cleanText(reason,500);
 authorizeDrinksDiscountChange(actor.role,previous?.terms,terms);
 const payload=buildCommercialPayload(terms,labels,previous?.financeIds||{package:uuid(),wine:uuid()},reason);
 if(old&&actor.role==="Finance"&&(packageId!==old.package_id||JSON.stringify({...previous.terms,discount:null,wine:previous.terms.wine?{...previous.terms.wine,discount:null}:null})!==JSON.stringify({...payload.terms,discount:null,wine:payload.terms.wine?{...payload.terms.wine,discount:null}:null})))throw Error("FINANCE_DISCOUNT_ONLY");
 if(!old&&actor.role==="Finance")throw Error("FINANCE_DISCOUNT_ONLY");
 const id=old?.id||uuid();
 const result=await db.prepare("INSERT INTO ops_drinks_commercial(id,event_id,scope_type,scope_slot,package_id,classification,status,payload,revision,updated_by) VALUES(?,?,?,?,?,?,?,?,1,?) ON CONFLICT(event_id,scope_type,scope_slot) DO UPDATE SET package_id=excluded.package_id,classification=excluded.classification,status=excluded.status,payload=excluded.payload,revision=ops_drinks_commercial.revision+1,updated_by=excluded.updated_by,updated_at=unixepoch() WHERE ops_drinks_commercial.revision=?")
 .bind(id,eventId,type,slot,packageId,terms.classification,status,JSON.stringify(payload),actor.id,expectedRevision).run();
 if(!result.meta?.changes)throw Error("REVISION_CONFLICT");
 return {id,revision:expectedRevision+1,status,amounts:payload.amounts};
}
// Evidence must be supplied by the authenticated portal adapter or verified by the planner.
// An exact revision is retained even if the package is amended later.
export async function recordCommercialAcceptance(db,{id,expectedRevision,evidenceRef,actor}){
 if(!["Planner","OPM","Client"].includes(actor?.role)||!actor.id)throw Error("ROLE_FORBIDDEN");
 evidenceRef=cleanText(evidenceRef,500);
 const result=await db.prepare("INSERT INTO ops_drinks_commercial_acceptance(commercial_id,accepted_revision,evidence_ref,recorded_by) SELECT id,revision,?,? FROM ops_drinks_commercial WHERE id=? AND revision=? AND status='Provisional' ON CONFLICT(commercial_id,accepted_revision) DO NOTHING").bind(evidenceRef,actor.id,id,expectedRevision).run();
 if(!result.meta?.changes)throw Error("DRINKS_ACCEPTANCE_STALE_OR_ALREADY_RECORDED");
}
export async function confirmCommercialScope(db,{id,expectedRevision,actor}){
 if(actor?.role!=="Planner"||!actor.id)throw Error("PLANNER_APPROVAL_REQUIRED");
 const result=await db.prepare("UPDATE ops_drinks_commercial SET status='Confirmed',revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE id=? AND revision=? AND status='Provisional' AND EXISTS(SELECT 1 FROM ops_drinks_commercial_acceptance a WHERE a.commercial_id=ops_drinks_commercial.id AND a.accepted_revision=ops_drinks_commercial.revision)").bind(actor.id,id,expectedRevision).run();
 if(!result.meta?.changes)throw Error("DRINKS_ACCEPTANCE_OR_REVISION_REQUIRED");
 return {id,revision:expectedRevision+1,status:"Confirmed"};
}
