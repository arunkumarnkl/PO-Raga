import {defaults,normalizePermissions,can} from "./public/permissions.mjs";
import {applyUserRestriction} from "./review22-user-restrictions.mjs";
import {sha256Hex} from "./auth.mjs";
import {planningAccess} from "./weekly-planning.mjs";
// The same policy resolution is used for browser sessions and reminder recipients.
export async function resolveAccountPolicy(db,session,{baseOnly=false}={}){
 session.finance=session.role==="Bartenders"&&Number(session.finance)===1;
 const member=session.role==="Standard user"?await db.prepare("SELECT role FROM weekly_planning_members WHERE user_id=?").bind(session.id).first():null;
 let kitchen=false;
 if(session.role==="Bartenders"&&!session.finance){
  try{kitchen=!!(await db.prepare("SELECT 1 FROM ops_team_access WHERE user_id=? AND team_role='Kitchen'").bind(session.id).first());}
  catch(e){if(!/no such table/i.test(String(e.message)))throw e;}
 }
 session.policyRole=session.finance?"Finance":kitchen?"Kitchen":member?.role||session.role;
 let configured=null;
 if(["Admin","Finance","GM","Planner","Kitchen"].includes(session.policyRole)){
  try{configured=(await db.prepare("SELECT permissions_json FROM "+(session.policyRole==="Kitchen"?"ops_kitchen_role_policies":"po_role_policies")+" WHERE role=?").bind(session.policyRole).first())?.permissions_json;}
  catch(e){if(!/no such table/i.test(e.message))throw e;}
 }else configured=session.permissions_json;
 try{session.permissions=configured?normalizePermissions(JSON.parse(configured),session.policyRole):defaults(session.policyRole);}
 catch{session.permissions=session.role==="Admin"?defaults("Admin"):session.policyRole==="Planner"?defaults("Planner"):defaults("");}
 if(session.role==="Standard user"&&!member&&!session.planner_contact_id){
  try{session.generalManager=!!(await db.prepare("SELECT user_id FROM general_managers WHERE user_id=?").bind(session.id).first())?.user_id}
  catch(e){if(!/no such table/i.test(e.message))throw e}
  if(session.generalManager){
   const full=defaults("Admin");
   session.permissions=Object.fromEntries(Object.keys(full).map(k=>[k,["planning","batchAssign","batchAssignOverwrite","staffTiming","eventSheets","kitchenDashboard","kitchenPacking","kitchenStaffing","menuEvents","menuClients","menuMaster","recipes","recipeBook","reports","venueProfiles"].includes(k)?full[k].filter(a=>a!=="delete"):["orders","ingredients","pettyCash","financeStaffing"].includes(k)?["view"]:[]]));
  }
 }
 return baseOnly?session:applyUserRestriction(db,session);
}
export async function reminderAccount(db,userId,view){
 const row=await db.prepare("SELECT u.id,u.username,u.role,u.must_reset,p.permissions_json,a.finance,a.planner_contact_id FROM auth_users u LEFT JOIN auth_role_permissions p ON p.role=u.role LEFT JOIN auth_staff_access a ON a.user_id=u.id WHERE u.id=? AND NOT EXISTS (SELECT 1 FROM auth_user_deletions d WHERE d.user_id=u.id)").bind(userId).first();
 if(!row||row.must_reset)return null;
 const session=await resolveAccountPolicy(db,row),access=await planningAccess(db,session);
 // Reminders never implicitly extend a staff member's scope.
 if(!can(session,"planning")||!(view==="planner"&&["Planner","OPM","GM"].includes(access.role)&&session.policyRole!=="Bartenders"&&can(session,"eventSheets")||view==="finance"&&["OPM","Finance"].includes(access.role)))return null;
 if(access.role==="Planner"&&!session.planner_contact_id)return null;
 const binding=await sha256Hex(JSON.stringify([session.id,session.username,session.role,session.policyRole,access.role,session.planner_contact_id||"",Object.entries(session.permissions||{}).sort(([a],[b])=>a.localeCompare(b))]));
 return {session,access,binding};
}
