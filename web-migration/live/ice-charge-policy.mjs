// One finance-only ice provision charge per event. Existing Ice PO quantities
// remain the sole procurement authority; this record must never create demand.
export async function iceChargeId(eventId){
 if(typeof eventId!=="string"||!eventId)throw Error("INVALID_EVENT");
 const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode("po-raga-ice-charge-v1:"+eventId)));
 bytes[6]=(bytes[6]&15)|80;bytes[8]=(bytes[8]&63)|128;
 const hex=Array.from(bytes.slice(0,16),x=>x.toString(16).padStart(2,"0")).join("");
 return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
}
export function validateIceCharge(extra){
 if(extra.category!=="Ice"||extra.description!=="Additional ice provision"||extra.quantity!==1||extra.units!==1||!Number.isSafeInteger(extra.unitSalePence)||extra.unitSalePence<=0||extra.unitSalePence>100000000||!Number.isSafeInteger(extra.unitCostPence)||extra.unitCostPence<0||extra.unitCostPence>100000000||![0,500,2000].includes(extra.vatBasisPoints))throw Error("INVALID_ICE_CHARGE");
 return extra;
}
export function validatePlannerIceConfirmation(row,{authorised,confirmed,evidence}){
 if(!authorised)throw Error("ROLE_FORBIDDEN");
 if(row.category!=="Ice"||row.operational_key||row.operational_target||row.billing_status!=="Unbilled"||!["Draft","Sent"].includes(row.client_status))throw Error("ICE_CHARGE_REVIEW_REQUIRED");
 if(confirmed!==true||typeof evidence!=="string"||!evidence.trim()||evidence.length>500)throw Error("CLIENT_EVIDENCE_REQUIRED");
 return evidence.trim();
}
export function projectIceCharge(row){
 if(!row||row.category!=="Ice"||row.client_status!=="Accepted"||row.operational_key||row.operational_target)return null;
 validateIceCharge({category:row.category,description:row.description,quantity:row.quantity,units:row.units,unitSalePence:row.unit_sale_pence,unitCostPence:row.unit_cost_pence,vatBasisPoints:row.vat_basis_points});
 const netPence=row.unit_sale_pence,vatPence=Math.round(netPence*row.vat_basis_points/10000);
 return {label:"Ice Charges (Unlimited, including delivery)",netPence,vatPence,grossPence:netPence+vatPence};
}
export async function readClientIceCharge(db,eventId){
 const row=await db.prepare("SELECT category,description,quantity,units,unit_cost_pence,unit_sale_pence,vat_basis_points,client_status,operational_key,operational_target FROM ops_finance_extras WHERE id=? AND event_id=?").bind(await iceChargeId(eventId),eventId).first();
 return projectIceCharge(row);
}
