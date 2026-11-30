// Individual restrictions only: no grant above current role, no administrator override.
import {FEATURES,ACTIONS,defaults} from "./public/permissions.mjs";
export function validateUserRestrictions(value){
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("INVALID_USER_RESTRICTIONS");
 const clean={};
 for(const [key,actions] of Object.entries(value)){
  if(!Object.hasOwn(FEATURES,key)||FEATURES[key].adminOnly||!Array.isArray(actions)||new Set(actions).size!==actions.length||actions.some(a=>!FEATURES[key].actions.includes(a)))throw Error("INVALID_USER_RESTRICTIONS");
  if(actions.length)clean[key]=ACTIONS.filter(a=>actions.includes(a));
 }
 return clean;
}
export function restrictUserPermissions(base,restrictions){
 const denied=validateUserRestrictions(restrictions);
 const out=Object.fromEntries(Object.keys(FEATURES).map(key=>{
  const remaining=(base[key]||[]).filter(a=>!(denied[key]||[]).includes(a));
  return [key,remaining.includes("view")?remaining:[]];
 }));
 if(!out.planning.includes("view"))for(const k of ["reports","staffTiming","batchAssign","batchAssignOverwrite"])out[k]=[];
 if(!out.planning.includes("edit"))out.batchAssign=out.batchAssign.filter(a=>a!=="edit");
 if(!out.batchAssign.includes("edit"))out.batchAssignOverwrite=[];
 if(!out.orders.includes("view"))out.word=[];
 if(!out.kitchenDashboard.includes("view")){out.kitchenPacking=[];out.kitchenStaffing=[];}
 return out;
}
export async function readUserRestriction(db,userId){
 try{return await db.prepare("SELECT policy_role,permissions_json,revision FROM r22_user_policy_overrides WHERE user_id=?").bind(userId).first();}
 catch(e){if(/no such table/i.test(String(e.message)))return null;throw e;}
}
export async function applyUserRestriction(db,session){
 if(session.role==="Admin")return session;
 const row=await readUserRestriction(db,session.id);
 if(!row)return session;
 // Role changes require explicit review. Do not silently remove a prior restriction.
 try{
  if(row.policy_role!==session.policyRole)throw Error("REVIEW_REQUIRED");
  session.permissions=restrictUserPermissions(session.permissions,JSON.parse(row.permissions_json));
 }catch{session.permissions=defaults("");}
 return session;
}
