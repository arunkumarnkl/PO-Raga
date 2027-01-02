import {tastingCards} from './tasting-cards.mjs';
import expressImages from './express-images.mjs';
import {uiPreferences} from './ui-preferences.mjs';
import {tableLayouts} from "./table-layouts.mjs";
import {takeaway,takeawayAccess} from './takeaway.mjs';
import {unsubscribe} from './promotions.mjs';
import {studioLibrary} from "./studio-library.mjs";
import {welcomeSettings} from "./coordinator-welcome.mjs";
import {expireEventBin} from "./event-removal.mjs";
import {tastingVisible} from './tasting-access.mjs';
import {tastingPage} from './tasting-page.mjs';
import {tastings} from './tastings.mjs';
import {can as tastingPermission} from './public/permissions.mjs';
import {runSalesReminders} from './sales-studio.mjs';
import {setTeamLogin,teamProfile} from './team-logins.mjs';
import {EVENT_TYPES as proposalTypes} from './public/event-sheet-templates.mjs';
async function proposalBrand(db){
 const profile=await db.prepare("SELECT company_name AS name,address,phone,email,website,registration_number AS registration,vat_number AS vat FROM po_company_profile WHERE singleton=1").first();
 return {...profile,logo:await loadCompanyLogo(db)};
}
import {withReferences} from './event-identity.mjs';
import {accountRoute} from './event-accounts.mjs';
import {salesRoute} from "./sales.mjs";
import {eventSheetCreationOptions,createPlanningEventFromSheet,salesVenueDirectory} from "./weekly-planning.mjs";
import {stagingEnabled,productionMenuEnabled} from "./public/menu-staging-origin.mjs";
export function proposalsAvailable(origin,env){
 return !!env.DB?.prepare&&clientCollaborationEnabled(origin,env)&&
  (stagingEnabled(origin,env)||(productionMenuEnabled(origin,env)&&!env.MENU_STAGING_DB&&!env.MENU_STAGING_ENABLED));
}
import {getManualTemplates,validateManualTemplates} from "./manual-whatsapp-status.mjs";
import {readUserRestriction,validateUserRestrictions,restrictUserPermissions} from "./review22-user-restrictions.mjs";
import {resolveAccountPolicy,reminderAccount} from "./account-policy.mjs";
import {pinRoute,validatePinSession} from "./trusted-device-pin.mjs";
import {POLICY_ROLES,defaults,normalizePermissions} from "./public/permissions.mjs";
import recipeAtlas0 from "./generated-recipe-assets-0.mjs";
import recipeAtlas1 from "./generated-recipe-assets-1.mjs";
import recipeAtlas2 from "./generated-recipe-assets-2.mjs";
import recipeAtlas3 from "./generated-recipe-assets-3.mjs";
import recipeAtlas4 from "./generated-recipe-assets-4.mjs";
const recipeAtlases=[recipeAtlas0,recipeAtlas1,recipeAtlas2,recipeAtlas3,recipeAtlas4];
import {planningAccess,planningRoute} from "./weekly-planning.mjs";
import {appearanceRoute} from "./appearance-settings.mjs";
import {operationsRoute,reminderTaskPage} from "./ops-core.mjs";
import {runTaskEmailReminders} from "./task-email-reminders.mjs";
import {adminExtraRecordsRoute} from "./admin-extra-records.mjs";
import {wineListRoute} from "./wine-list.mjs";
import {drinksPackageRoute} from "./drinks-package-api.mjs";
import {portfolioRoute} from "./portfolio-allocation.mjs";
import {PLANNING_ASSETS} from "./planning-embedded.mjs";
import {EMBEDDED_ASSETS} from "./static-embedded.mjs";
import {ROLES,usernameValid,passwordValid,sha256Hex,randomToken,hashPassword,verifyPassword,cookieValue,sameOrigin,secureSecretMatch,equalBytes} from "./auth.mjs";
import {getCatalog} from "./catalog.mjs";
import {calculationRoute,optionsRoute,loadLookupMasters} from "./po-api.mjs";
import {historyRoute} from "./po-history.mjs";
import {loadCompanyLogo,readLogoUpload} from "./company-logo.mjs";
import {adminStudioRoute} from "./admin-studio.mjs";
import {menuAdminRoute} from "./menu-admin.mjs";
import {clientReviewPage,clientReviewApi} from "./menu-client-review.mjs";
import {clientCollaborationEnabled,eventArtworkStorageEnabled} from "./public/menu-staging-origin.mjs";
import {getLiveMailSettings,normalizeEmailList} from "./email-routing.mjs";
import {getMailTemplates,validateTemplates} from "./mail-templates.mjs";
import {emailAccountRoute,googleMailCallback} from "./email-accounts.mjs";
import {ADMIN_MODULE_ASSETS} from "./email-assets-embedded.mjs";
const SESSION_SECONDS=8*60*60,WINDOW_SECONDS=15*60,MAX_FAILURES=6;
const safeHeaders={"Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Frame-Options":"DENY","Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'"};
function json(value,status=200,extra={}){return new Response(JSON.stringify(value),{status,headers:{"Content-Type":"application/json; charset=utf-8",...safeHeaders,...extra}});}
function fault(status,code){return json({ok:false,error:code},status);}
function now(){return Math.floor(Date.now()/1000);}
async function body(request,maxLength=8192){
 if(!String(request.headers.get("Content-Type")||"").toLowerCase().startsWith("application/json"))throw Object.assign(new Error("JSON_REQUIRED"),{status:415});
 const text=await request.text();if(text.length>maxLength)throw Object.assign(new Error("BODY_TOO_LARGE"),{status:413});
 let parsed;try{parsed=JSON.parse(text);}catch{throw Object.assign(new Error("INVALID_JSON"),{status:400});}
 if(!parsed||Array.isArray(parsed)||typeof parsed!=="object")throw Object.assign(new Error("INVALID_BODY"),{status:400});
 return parsed;
}
const cookie=token=>"ragasaan_session="+token+"; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age="+SESSION_SECONDS;
const expireCookie="ragasaan_session=; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=0";
const anonymous=()=>fault(401,"LOGIN_REQUIRED");
async function audit(db,actor,action){await db.prepare("INSERT INTO auth_events (id,actor_id,action,created_at) VALUES (?,?,?,?)").bind(crypto.randomUUID(),actor||null,action,now()).run();}
async function installation(db){return await db.prepare("SELECT user_id FROM auth_setup WHERE singleton=1").first();}
async function sessionFor(request,db,env){
 const token=cookieValue(request.headers.get("Cookie"),"ragasaan_session");
 if(!/^[A-Za-z0-9_-]{40,90}$/.test(token))return null;
 const hash=await sha256Hex(token);
 const session=await db.prepare("SELECT s.token_hash,s.csrf_token,s.expires_at,u.id,u.username,u.role,u.must_reset,p.permissions_json,a.finance,a.planner_contact_id FROM auth_sessions s JOIN auth_users u ON u.id=s.user_id LEFT JOIN auth_role_permissions p ON p.role=u.role LEFT JOIN auth_staff_access a ON a.user_id=u.id WHERE s.token_hash=? AND s.expires_at>? AND NOT EXISTS (SELECT 1 FROM auth_user_deletions d WHERE d.user_id=u.id)").bind(hash,now()).first();
 if(!session)return null;
 if(!token.startsWith('pin_')||token.length===43)return resolveAccountPolicy(db,session);
 const resolved=await resolveAccountPolicy(db,session);
 return await validatePinSession(db,resolved,env,token,request)?resolved:null;
}
function authorized(session,role){return !!session&&(!role||session.role===role)&&!session.must_reset;}
function csrfOkay(request,session){
 if(!session||!sameOrigin(request))return false;
 const supplied=request.headers.get("X-CSRF-Token")||"",expected=session.csrf_token||"";
 return supplied.length>20&&expected.length===supplied.length&&equalBytes(new TextEncoder().encode(supplied),new TextEncoder().encode(expected));
}
async function installAdmin(request,env){
 if(!env.ADMIN_SETUP_KEY||env.ADMIN_SETUP_KEY.length<32)return fault(503,"SETUP_SECRET_REQUIRED");
 if(await installation(env.DB))return fault(409,"ALREADY_CONFIGURED");
 const incoming=request.headers.get("X-Admin-Setup-Key")||"";
 if(!await secureSecretMatch(incoming,env.ADMIN_SETUP_KEY))return fault(403,"SETUP_KEY_INVALID");
 const info=await body(request),username=String(info.username||"").trim(),password=info.password;
 if(!usernameValid(username)||!passwordValid(password,username))return fault(422,"USE_USERNAME_3_TO_40_AND_PASSWORD_14_TO_128");
 const id=crypto.randomUUID();
 let hash;
 try { hash=await hashPassword(password); }
 catch(e){console.error("admin_bootstrap_password_hash_failed",{errorName:String(e?.name||"Error"),stage:"password_hash"});return fault(503,"PASSWORD_HASH_UNAVAILABLE");}
 const timestamp=now();
 try{
  // D1 batch is transactional: concurrent bootstrap attempts cannot both insert singleton.
  await env.DB.batch([
   env.DB.prepare("INSERT INTO auth_users (id,username,password_hash,role,must_reset,created_at) VALUES (?,?,?,?,?,?)").bind(id,username,hash,"Admin",0,timestamp),
   env.DB.prepare("INSERT INTO auth_setup (singleton,user_id,created_at) VALUES (1,?,?)").bind(id,timestamp),
   env.DB.prepare("INSERT INTO auth_events (id,actor_id,action,created_at) VALUES (?,?,?,?)").bind(crypto.randomUUID(),id,"admin_bootstrap",timestamp)
  ]);
 }catch{return fault(409,"SETUP_NOT_COMPLETED");}
 return json({ok:true,message:"ADMIN_CREATED_LOGIN_REQUIRED"},201);
}
async function rateKey(request,env,username){
 const ip=request.headers.get("CF-Connecting-IP")||"unknown";
 return sha256Hex(env.AUTH_RATE_SECRET+"|"+ip+"|"+String(username).toLowerCase());
}
async function rateStatus(db,key){
 const record=await db.prepare("SELECT failures,window_started FROM auth_login_attempts WHERE rate_key=?").bind(key).first();
 return record&&now()-Number(record.window_started)<WINDOW_SECONDS&&Number(record.failures)>=MAX_FAILURES;
}
async function failLogin(db,key){
 const ts=now();
 await db.prepare("INSERT INTO auth_login_attempts (rate_key,failures,window_started) VALUES (?,1,?) ON CONFLICT(rate_key) DO UPDATE SET failures=CASE WHEN ?-window_started>=? THEN 1 ELSE failures+1 END,window_started=CASE WHEN ?-window_started>=? THEN ? ELSE window_started END").bind(key,ts,ts,WINDOW_SECONDS,ts,WINDOW_SECONDS,ts).run();
}
async function signIn(request,env){
 if(!env.AUTH_RATE_SECRET||env.AUTH_RATE_SECRET.length<32)return fault(503,"RATE_LIMIT_SECRET_REQUIRED");
 const info=await body(request),username=String(info.username||"").trim(),password=info.password;
 if(!usernameValid(username)||typeof password!=="string"||password.length>128)return fault(401,"INVALID_CREDENTIALS");
 const key=await rateKey(request,env,username);
 if(await rateStatus(env.DB,key))return fault(429,"TOO_MANY_ATTEMPTS");
 const user=await env.DB.prepare("SELECT id,username,password_hash,role,must_reset FROM auth_users WHERE username=? COLLATE NOCASE AND NOT EXISTS (SELECT 1 FROM auth_user_deletions d WHERE d.user_id=auth_users.id)").bind(username).first();
 // Perform comparable PBKDF2 work for unknown users to reduce username enumeration.
 const dummy="pbkdf2_sha256$100000$00000000000000000000000000000000$0000000000000000000000000000000000000000000000000000000000000000";
 const valid=await verifyPassword(password,user?.password_hash||dummy);
 if(!user||!valid){await failLogin(env.DB,key);return fault(401,"INVALID_CREDENTIALS");}
 await env.DB.prepare("DELETE FROM auth_login_attempts WHERE rate_key=?").bind(key).run();
 const token=randomToken(),tokenHash=await sha256Hex(token),csrf=randomToken();
 const policy=user.role!=="Admin"?await env.DB.prepare("SELECT permissions_json FROM auth_role_permissions WHERE role=?").bind(user.role).first():null;
 let permissions=defaults(user.role);
 if(policy)try{permissions=normalizePermissions(JSON.parse(policy.permissions_json));}catch{permissions=defaults("");}
 await env.DB.prepare("INSERT INTO auth_sessions (token_hash,user_id,csrf_token,expires_at,created_at) VALUES (?,?,?,?,?)").bind(tokenHash,user.id,csrf,now()+SESSION_SECONDS,now()).run();
 return json({ok:true,username:user.username,role:user.role,mustReset:!!user.must_reset,csrf,permissions},200, {"Set-Cookie":cookie(token)});
}
async function changePassword(request,db,session){
 if(!session)return anonymous();if(!csrfOkay(request,session))return fault(403,"CSRF_CHECK_FAILED");
 const info=await body(request),old=info.currentPassword,newValue=info.newPassword;
 if(typeof old!=="string"||!passwordValid(newValue,session.username))return fault(422,"PASSWORD_POLICY_FAILED");
 const record=await db.prepare("SELECT password_hash FROM auth_users WHERE id=? AND NOT EXISTS (SELECT 1 FROM auth_user_deletions d WHERE d.user_id=auth_users.id)").bind(session.id).first();
 if(!record||!await verifyPassword(old,record.password_hash))return fault(401,"INCORRECT_CURRENT_PASSWORD");
 if(old===newValue)return fault(422,"NEW_PASSWORD_REQUIRED");
 await db.batch([
  db.prepare("UPDATE auth_users SET password_hash=?,must_reset=0 WHERE id=? AND NOT EXISTS (SELECT 1 FROM auth_user_deletions d WHERE d.user_id=auth_users.id)").bind(await hashPassword(newValue),session.id),
  db.prepare("DELETE FROM auth_sessions WHERE user_id=?").bind(session.id),
  db.prepare("INSERT INTO auth_events (id,actor_id,action,created_at) VALUES (?,?,?,?)").bind(crypto.randomUUID(),session.id,"password_changed",now())
 ]);
 return json({ok:true,message:"PASSWORD_CHANGED_LOGIN_AGAIN"},200,{"Set-Cookie":expireCookie});
}
const planningRoleValid=(role,planningRole)=>planningRole===undefined||planningRole===""||role==="Standard user"&&["GM","Planner"].includes(planningRole);
function planningAssignment(db,id,planningRole){
 if(planningRole===undefined)return [];
 return planningRole?[db.prepare("INSERT INTO weekly_planning_members(user_id,role) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET role=excluded.role").bind(id,planningRole)]:
 [db.prepare("DELETE FROM weekly_planning_members WHERE user_id=?").bind(id)];
}
async function gmAssignment(db,id,info,role){
 if(info.generalManager&&(role!=="Standard user"||info.planningRole||info.plannerContactId||info.finance||info.kitchen))throw Error("INVALID_ROLE");
 await db.prepare("CREATE TABLE IF NOT EXISTS general_managers(user_id TEXT PRIMARY KEY)").run();
 return db.prepare(info.generalManager===true?"INSERT OR IGNORE INTO general_managers VALUES(?)":"DELETE FROM general_managers WHERE user_id=?").bind(id);
}
async function accessAssignment(db,id,info,role){
 const hasFinance=Object.hasOwn(info,"finance"),hasContact=Object.hasOwn(info,"plannerContactId");
 if(!hasFinance&&!hasContact)return [];
 if(hasFinance&&typeof info.finance!=="boolean")throw Error("INVALID_ROLE");
 const finance=info.finance===true,contact=info.plannerContactId??"";
 if(finance&&(role!=="Bartenders"||contact)||typeof contact!=="string"||contact.length>64||contact&&(role!=="Standard user"||info.planningRole==="GM"))throw Error("INVALID_ROLE");
 if(contact&&!(await loadLookupMasters(db)).contacts.some(c=>String(c.id)===contact))throw Error("UNKNOWN_PLANNER_CONTACT");
 if(!finance&&!contact)return [db.prepare("DELETE FROM auth_staff_access WHERE user_id=?").bind(id)];
 return [db.prepare("INSERT INTO auth_staff_access(user_id,finance,planner_contact_id) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET finance=excluded.finance,planner_contact_id=excluded.planner_contact_id").bind(id,finance?1:0,contact)];
}
function kitchenAssignment(db,id,info,role,actor){
 if(info.kitchen!==undefined&&typeof info.kitchen!=="boolean")throw Error("INVALID_ROLE");
 if(info.kitchen===true){
  if(role!=="Bartenders"||info.finance===true||info.planningRole||info.plannerContactId)throw Error("INVALID_ROLE");
  return [db.prepare("INSERT INTO ops_team_access(user_id,team_role,granted_by) VALUES(?,'Kitchen',?) ON CONFLICT(user_id) DO UPDATE SET team_role='Kitchen',granted_by=excluded.granted_by,granted_at=unixepoch()").bind(id,actor)];
 }
 return [db.prepare("DELETE FROM ops_team_access WHERE user_id=?").bind(id)];
}
async function listUsers(db){
 await db.prepare("CREATE TABLE IF NOT EXISTS general_managers(user_id TEXT PRIMARY KEY)").run();
 const result=await db.prepare("SELECT EXISTS(SELECT 1 FROM general_managers g WHERE g.user_id=u.id) AS generalManager,u.id,u.username,u.role,u.must_reset,u.created_at,m.role AS planning_role,a.finance,a.planner_contact_id,EXISTS (SELECT 1 FROM ops_team_access k WHERE k.user_id=u.id AND k.team_role='Kitchen') AS kitchen,EXISTS (SELECT 1 FROM auth_setup s WHERE s.user_id=u.id) AS protected FROM auth_users u LEFT JOIN weekly_planning_members m ON m.user_id=u.id LEFT JOIN auth_staff_access a ON a.user_id=u.id WHERE NOT EXISTS (SELECT 1 FROM auth_user_deletions d WHERE d.user_id=u.id) ORDER BY u.username COLLATE NOCASE").all();
 const lookup=await loadLookupMasters(db);
 return json({ok:true,users:result.results||[],plannerContacts:lookup.contacts.map(({id,name})=>({id,name}))});
}
async function createUser(request,db,session){
 const info=await body(request),username=String(info.username||"").trim(),role=String(info.role||"Standard user"),password=info.password;
 if(!usernameValid(username)||!ROLES.includes(role)||!passwordValid(password,username)||!planningRoleValid(role,info.planningRole))return fault(422,"INVALID_USER_DETAILS");
 try{
  const id=crypto.randomUUID(),assignment=await accessAssignment(db,id,info,role);
  await db.batch([
   db.prepare("INSERT INTO auth_users (id,username,password_hash,role,must_reset,created_at) VALUES (?,?,?,?,?,?)").bind(id,username,await hashPassword(password),role,1,now()),
   ...planningAssignment(db,id,info.planningRole||undefined),...assignment,await gmAssignment(db,id,info,role),...kitchenAssignment(db,id,info,role,session.id),
   db.prepare("INSERT INTO auth_events (id,actor_id,action,created_at) VALUES (?,?,?,?)").bind(crypto.randomUUID(),session.id,"user_created",now())
  ]);
  return json({ok:true,id,username,role,planning_role:info.planningRole||null,mustReset:true},201);
 }catch(e){
  if(["INVALID_ROLE","UNKNOWN_PLANNER_CONTACT"].includes(e.message))return fault(422,e.message);
  if(/auth_staff_access.planner_contact_id/i.test(e.message))return fault(409,"PLANNER_CONTACT_IN_USE");
  return fault(409,"USERNAME_ALREADY_EXISTS_OR_WRITE_FAILED");
 }
}
async function updateRole(request,db,session,userId){
 const info=await body(request),role=info.role,username=typeof info.username==="string"?info.username.trim():undefined;
 if(info.username!==undefined&&!usernameValid(username))return fault(422,"INVALID_USERNAME");
 if(!ROLES.includes(role)||!planningRoleValid(role,info.planningRole))return fault(422,"INVALID_ROLE");
 if(userId===session.id)return fault(403,"CANNOT_CHANGE_OWN_ROLE");
 const user=await db.prepare("SELECT id FROM auth_users WHERE id=? AND NOT EXISTS (SELECT 1 FROM auth_user_deletions d WHERE d.user_id=auth_users.id)").bind(userId).first();
 if((role!=="Admin"||username!==undefined)&&(await installation(db))?.user_id===userId)return fault(403,"PROTECTED_ADMIN_ACCOUNT");
 if(!user)return fault(404,"USER_NOT_FOUND");
 const change=username===undefined?
  db.prepare("UPDATE auth_users SET role=? WHERE id=? AND NOT EXISTS (SELECT 1 FROM auth_user_deletions d WHERE d.user_id=auth_users.id)").bind(role,userId):
  db.prepare("UPDATE auth_users SET role=?,username=? WHERE id=? AND NOT EXISTS (SELECT 1 FROM auth_user_deletions d WHERE d.user_id=auth_users.id)").bind(role,username,userId);
 try{
  const assignment=await accessAssignment(db,userId,info,role);
  await db.batch([
   change,...planningAssignment(db,userId,info.planningRole),...assignment,await gmAssignment(db,userId,info,role),...kitchenAssignment(db,userId,info,role,session.id),
   db.prepare("DELETE FROM auth_sessions WHERE user_id=?").bind(userId),
   db.prepare("INSERT INTO auth_events (id,actor_id,action,created_at) VALUES (?,?,?,?)").bind(crypto.randomUUID(),session.id,"user_role_changed",now())
  ]);
 }catch(e){
  if(["INVALID_ROLE","UNKNOWN_PLANNER_CONTACT"].includes(e.message))return fault(422,e.message);
  if(/auth_staff_access.planner_contact_id/i.test(e.message))return fault(409,"PLANNER_CONTACT_IN_USE");
  if(/unique constraint/i.test(String(e.message)))return fault(409,"USERNAME_ALREADY_EXISTS");throw e;
 }
 return json({ok:true});
}
async function resetPassword(request,db,session,userId){
 if(userId===session.id)return fault(403,"USE_CHANGE_PASSWORD_FOR_SELF");
 const record=await db.prepare("SELECT username FROM auth_users WHERE id=? AND NOT EXISTS (SELECT 1 FROM auth_user_deletions d WHERE d.user_id=auth_users.id)").bind(userId).first();
 if(!record)return fault(404,"USER_NOT_FOUND");
 const info=await body(request);
 if(!passwordValid(info.newPassword,record.username))return fault(422,"PASSWORD_POLICY_FAILED");
 await db.batch([
  db.prepare("UPDATE auth_users SET password_hash=?,must_reset=1 WHERE id=? AND NOT EXISTS (SELECT 1 FROM auth_user_deletions d WHERE d.user_id=auth_users.id)").bind(await hashPassword(info.newPassword),userId),
  db.prepare("DELETE FROM auth_sessions WHERE user_id=?").bind(userId),
  db.prepare("INSERT INTO auth_events (id,actor_id,action,created_at) VALUES (?,?,?,?)").bind(crypto.randomUUID(),session.id,"user_password_reset",now())
 ]);
 return json({ok:true,mustReset:true});
}
async function deleteUser(db,session,userId){
 if(userId===session.id)return fault(403,"CANNOT_DELETE_SELF");
 if((await installation(db))?.user_id===userId)return fault(403,"PROTECTED_ADMIN_ACCOUNT");
 const stamp=now();
 // Scrub login details, keep foreign-key ownership, and revoke sessions together.
 // changes() refers to the preceding write in this D1 transaction.
 const results=await db.batch([
  db.prepare("UPDATE auth_users SET username='~deleted~'||id,password_hash='!',must_reset=1 WHERE id=? AND NOT EXISTS (SELECT 1 FROM auth_setup s WHERE s.user_id=auth_users.id) AND NOT EXISTS (SELECT 1 FROM auth_user_deletions d WHERE d.user_id=auth_users.id)").bind(userId),
  db.prepare("INSERT INTO auth_user_deletions (user_id,deleted_by,deleted_at) SELECT ?,?,? WHERE changes()=1").bind(userId,session.id,stamp),
  db.prepare("INSERT INTO auth_events (id,actor_id,action,created_at) SELECT ?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),session.id,"user_deleted:"+userId,stamp),
  db.prepare("DELETE FROM auth_staff_access WHERE user_id=? AND EXISTS (SELECT 1 FROM auth_user_deletions WHERE user_id=?)").bind(userId,userId),
  db.prepare("DELETE FROM auth_sessions WHERE user_id=? AND EXISTS (SELECT 1 FROM auth_user_deletions WHERE user_id=?)").bind(userId,userId)
 ]);
 if(!results[0]?.meta?.changes)return fault(404,"USER_NOT_FOUND");
 return json({ok:true});
}
const publicProfile=session=>({ok:true,generalManager:!!session.generalManager,username:session.username,role:session.role,finance:session.finance===true,policyRole:session.policyRole,mustReset:!!session.must_reset,csrf:session.csrf_token,permissions:session.permissions??defaults(session.policyRole||session.role)});
async function rolePermissions(request,db,session){
 if(request.method==="GET"){
  const rows=(await db.prepare("SELECT role,permissions_json,revision FROM auth_role_permissions").all()).results||[];
  try{rows.push(...((await db.prepare("SELECT role,permissions_json,revision FROM po_role_policies").all()).results||[]));}catch(e){if(!/no such table/i.test(e.message))throw e;}
  try{rows.push(...((await db.prepare("SELECT role,permissions_json,revision FROM ops_kitchen_role_policies").all()).results||[]));}catch(e){if(!/no such table/i.test(e.message))throw e;}
  try{rows.push(...((await db.prepare("SELECT role,permissions_json,revision FROM general_manager_role_policy").all()).results||[]));}catch(e){if(!/no such table/i.test(e.message))throw e;}
  return json({ok:true,roles:[...POLICY_ROLES,"General Manager"].map(role=>{
   const entry=rows.find(row=>row.role===role);
   if(!entry)return {role,revision:0,permissions:defaults(role)};

   try{return {role,revision:entry.revision,permissions:normalizePermissions(JSON.parse(entry.permissions_json),role)};}
   catch{return {role,revision:entry.revision,permissions:defaults(""),needsRepair:true};}
  })});
 }
 if(request.method!=="POST")return fault(405,"METHOD_NOT_ALLOWED");
 if(!csrfOkay(request,session))return fault(403,"CSRF_CHECK_FAILED");
 const info=await body(request);
 if((info.role!=="General Manager"&&!POLICY_ROLES.includes(info.role))||!Number.isSafeInteger(info.expectedRevision)||info.expectedRevision<0)return fault(422,"INVALID_PERMISSIONS");
 let permissions;try{permissions=normalizePermissions(info.permissions,info.role);}catch(e){return fault(422,e.message);}
 const args=[JSON.stringify(permissions),session.id,now(),info.role,info.expectedRevision];
 if(info.role==="General Manager")await db.prepare("CREATE TABLE IF NOT EXISTS general_manager_role_policy(role TEXT PRIMARY KEY,permissions_json TEXT NOT NULL,updated_by TEXT,updated_at INTEGER,revision INTEGER NOT NULL)").run();
 const roleTable=info.role==="General Manager"?"general_manager_role_policy":info.role==="Kitchen"?"ops_kitchen_role_policies":["Standard user","Bartenders"].includes(info.role)?"auth_role_permissions":"po_role_policies";
 const stmt=info.expectedRevision===0?
  db.prepare("INSERT OR IGNORE INTO "+roleTable+"(permissions_json,updated_by,updated_at,role,revision) VALUES (?,?,?,?,?+1)"):
  db.prepare("UPDATE "+roleTable+" SET permissions_json=?,updated_by=?,updated_at=?,revision=revision+1 WHERE role=? AND revision=?");
 const result=await db.batch([
  stmt.bind(...args),
  db.prepare("INSERT INTO auth_events (id,actor_id,action,created_at) SELECT ?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),session.id,"role_permissions_updated:"+info.role,now())
 ]);
 if(!result[0]?.meta?.changes)return fault(409,"REVISION_CONFLICT");
 return json({ok:true,role:info.role,revision:info.expectedRevision+1,permissions});
}
async function individualRestrictions(request,db,session,userId){
 if(userId===session.id)return fault(403,"CANNOT_CHANGE_OWN_ROLE");
 const target=await db.prepare("SELECT u.id,u.role,u.username,u.must_reset,p.permissions_json,a.finance,a.planner_contact_id FROM auth_users u LEFT JOIN auth_role_permissions p ON p.role=u.role LEFT JOIN auth_staff_access a ON a.user_id=u.id WHERE u.id=? AND NOT EXISTS (SELECT 1 FROM auth_user_deletions d WHERE d.user_id=u.id)").bind(userId).first();
 if(!target)return fault(404,"USER_NOT_FOUND");
 if(target.role==="Admin")return fault(403,"PROTECTED_ADMIN_ACCOUNT");
 const profile=await resolveAccountPolicy(db,target,{baseOnly:true});
 const stored=await readUserRestriction(db,userId);
 let restrictions={},reviewRequired=false;
 try{if(stored){restrictions=validateUserRestrictions(JSON.parse(stored.permissions_json));reviewRequired=stored.policy_role!==profile.policyRole;}}catch{reviewRequired=true;}
 if(request.method==="GET")return json({ok:true,policyRole:profile.policyRole,base:profile.permissions,restrictions,revision:stored?.revision||0,reviewRequired});
 if(request.method!=="POST")return fault(405,"METHOD_NOT_ALLOWED");
 if(!csrfOkay(request,session))return fault(403,"CSRF_CHECK_FAILED");
 const info=await body(request);
 if(info.policyRole!==profile.policyRole||!Number.isSafeInteger(info.expectedRevision)||info.expectedRevision<0)return fault(409,"REVISION_CONFLICT");
 try{restrictions=validateUserRestrictions(info.restrictions);restrictUserPermissions(profile.permissions,restrictions);}catch(e){return fault(422,e.message);}
 const args=[profile.policyRole,JSON.stringify(restrictions),session.id,now(),userId,info.expectedRevision];
 const stmt=info.expectedRevision===0?
  db.prepare("INSERT OR IGNORE INTO r22_user_policy_overrides(policy_role,permissions_json,updated_by,updated_at,user_id,revision) SELECT ?,?,?,?,?,?+1 WHERE EXISTS(SELECT 1 FROM auth_users WHERE id=? AND role<>'Admin')").bind(...args,userId):
  db.prepare("UPDATE r22_user_policy_overrides SET policy_role=?,permissions_json=?,updated_by=?,updated_at=?,revision=revision+1 WHERE user_id=? AND revision=? AND EXISTS(SELECT 1 FROM auth_users WHERE id=? AND role<>'Admin')").bind(...args,userId);
 const result=await db.batch([stmt,db.prepare("INSERT INTO auth_events(id,actor_id,action,created_at) SELECT ?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),session.id,"individual_restrictions_updated:"+userId,now())]);
 if(!result[0]?.meta?.changes)return fault(409,"REVISION_CONFLICT");
 return json({ok:true,policyRole:profile.policyRole,base:profile.permissions,restrictions,revision:info.expectedRevision+1,reviewRequired:false});
}
async function route(request,env){
 const u=new URL(request.url),path=u.pathname,method=request.method;
 if(!env.DB)return fault(503,"D1_NOT_CONFIGURED");
 if(!["GET","POST","PATCH","DELETE"].includes(method))return fault(405,"METHOD_NOT_ALLOWED");
 if(method!=="GET"&&!sameOrigin(request))return fault(403,"ORIGIN_CHECK_FAILED");
 if(path==="/api/setup/status"&&method==="GET")return json({ok:true,needsSetup:!(await installation(env.DB))});
 if(path==="/api/setup/admin"&&method==="POST")return installAdmin(request,env);
 if(path==="/api/auth/login"&&method==="POST")return signIn(request,env);
 if(path==="/api/admin/email-config/google/callback"&&method==="GET")return googleMailCallback(request,env);
 const session=await sessionFor(request,env.DB,env);
 if(path==="/api/ui-preferences")return uiPreferences(request,env.DB,session,{json,body,fault,csrfOkay});
 if(path==="/api/table-layouts")return tableLayouts(request,env.DB,session,{json,body,fault,csrfOkay});
 if(path==="/api/studio-library"||path==="/api/studio-library/photos")return studioLibrary(request,env,session,{json,body,fault,csrfOkay});
 if(path.startsWith("/api/auth/pin/"))return pinRoute(request,env,session,{json,fault,body,csrfOkay,rateKey,rateStatus,failLogin});
 if(path==="/api/auth/me"&&method==="GET"){
  if(!session)return anonymous();
  const access=await planningAccess(env.DB,session);
  const proposalsEnabled=proposalsAvailable(u.origin,env);
  const proposalAccess=proposalsEnabled&&!session.must_reset&&(session.role==='Admin'||!!session.generalManager||!!session.finance||access.role==="Finance"||["GM","OPM"].includes(access.role)||access.role==="Planner"&&!!session.planner_contact_id||!!await teamProfile(env.DB,session.id).catch(()=>null));
  const tastingAccess=proposalsEnabled&&!session.must_reset&&await tastingVisible(env.DB,await tastingIdentity(env.DB,session,access.role)).catch(()=>false);
  const kitchenTastings=tastingAccess&&kitchenCalendarAllowed(session)&&await tastingVisible(env.DB,{kitchen:true,manager:true}).catch(()=>false);
  const ta=proposalsEnabled&&!session.must_reset&&takeawayAccess(await tastingIdentity(env.DB,session,access.role),access.role).read;
  return json({...publicProfile(session),takeaway:ta,proposalsEnabled,proposalAccess,tastingAccess,kitchenTastings,planningOnly:access.exclusive,planningRole:access.role});
 }
 if(path==="/api/auth/logout"&&method==="POST"){
  if(!session)return anonymous();if(!csrfOkay(request,session))return fault(403,"CSRF_CHECK_FAILED");
  await env.DB.prepare("DELETE FROM auth_sessions WHERE token_hash=?").bind(session.token_hash).run();
  return json({ok:true},200,{"Set-Cookie":expireCookie});
 }
 if(path==="/api/auth/password"&&method==="POST")return changePassword(request,env.DB,session);
 const tastingBrowser=path==="/api/tastings"&&method==="GET"&&proposalsAvailable(u.origin,env)&&request.headers.get("Accept")?.includes("text/html");
 const tastingLogin=()=>new Response(null,{status:303,headers:{Location:"/?workspace=tastings"+(u.searchParams.has("key")?"&key="+encodeURIComponent(u.searchParams.get("key")):""),"Cache-Control":"no-store"}});
 if(tastingBrowser&&(!session||session.must_reset))return tastingLogin();
 if(!session){
  if(path==="/api/sales"&&method==="GET"&&proposalsAvailable(u.origin,env)&&request.headers.get("Accept")?.includes("text/html"))
   return new Response(null,{status:303,headers:{Location:"/?workspace=proposals","Cache-Control":"no-store"}});
  return anonymous();
 }
 if(session.must_reset)return fault(403,"PASSWORD_CHANGE_REQUIRED");
 if(path==="/api/tasting-menu-library"&&method==="GET")return json({ok:true,cards:await tastingCards(env.DB)});
 if(session.generalManager&&method!=="GET"&&(/^\/api\/ops\/(finance|petty-cash|staffing-actual|payroll)/.test(path)||path==="/api/planning/access"))return fault(403,"VIEW_ONLY");
 if(path==="/api/appearance"||path==="/api/appearance/defaults")return appearanceRoute(request,env.DB,session,{json,fault,body,csrfOkay,now});
 if(path==="/api/menu/admin"||path.startsWith("/api/menu/admin/"))return menuAdminRoute(request,env,session,csrfOkay);
 if((path==="/api/menu/food-catalog"||path==="/api/menu/food-collections")&&request.method==="GET")return menuAdminRoute(request,env,session,csrfOkay);
 if(path==="/api/admin/email-config"||path.startsWith("/api/admin/email-config/")){
  if(!authorized(session,"Admin"))return fault(403,"ADMIN_REQUIRED");
  if(method!=="GET"&&!csrfOkay(request,session))return fault(403,"CSRF_CHECK_FAILED");
  if(path==="/api/admin/email-config/welcome")return welcomeSettings(request,env,session,{json,body,fault});
  return emailAccountRoute(request,env,session,{json,body,audit});
 }
 if(path==='/api/tastings/kitchen'&&proposalsAvailable(u.origin,env)){
  if(!kitchenCalendarAllowed(session))return fault(403,'KITCHEN_ACCESS_REQUIRED');
  const identity={session,kitchen:true,manager:true,kitchenTab:true};
  const {role}=await planningAccess(env.DB,session);
  const own=await tastingIdentity(env.DB,session,role);
  if(!await tastingVisible(env.DB,own)||!await tastingVisible(env.DB,identity))return fault(403,'TASTING_ACCESS_REQUIRED');
  if(method==='GET')return tastingPage(true);
  if(method!=='POST'||!csrfOkay(request,session))return fault(403,'CSRF_CHECK_FAILED');
  const input=await body(request,16000);
  if(input.op!=='read')return fault(403,'KITCHEN_READ_ONLY');
  return tastings(env,identity,{op:'read'},u.origin);
 }
 if(path==='/api/tastings'&&proposalsAvailable(u.origin,env)){
  const {role}=await planningAccess(env.DB,session);
  const identity=await tastingIdentity(env.DB,session,role);
  const {manager,planner,sales}=identity;
  if(!manager&&!planner&&!sales)return tastingBrowser?tastingLogin():fault(403,'TASTING_ACCESS_REQUIRED');
  if(method==='GET')return await tastingVisible(env.DB,identity)?tastingPage(u.searchParams.has("workspace")):tastingBrowser?tastingLogin():fault(403,'TASTING_ACCESS_REQUIRED');
  if(method!=='POST'||!csrfOkay(request,session))return fault(403,'CSRF_CHECK_FAILED');
  return tastings(env,identity,await body(request,16000),u.origin);
 }
 if(path==="/api/event-accounts" &&proposalsAvailable(u.origin,env)){
  if(method!=="GET"&&(method!=="POST"||!csrfOkay(request,session)))return fault(403,"CSRF_CHECK_FAILED");
  const rights=await planningAccess(env.DB,session);
  return accountRoute(request,env,session,rights.role,!!await teamProfile(env.DB,session.id))
 }
 if(path==="/api/sales"&&proposalsAvailable(u.origin,env)){
  if(method!=="GET"&&!csrfOkay(request,session))return fault(403,"CSRF_CHECK_FAILED");
  const access=await planningAccess(env.DB,session);
  session.planningRole=access.role;
  return salesRoute(request,env,{pipeline:true,accountsEnabled:true,brand:()=>proposalBrand(env.DB),session,profileFor:teamProfile,options:async(includeArchived=false)=>{
   if(includeArchived===true)return {venues:await salesVenueDirectory(env.DB,(await loadLookupMasters(env.DB)).venues,true)};
   const options=await eventSheetCreationOptions(env.DB,session,access,true);
   const {venues}=await loadLookupMasters(env.DB);
   const choices=options.ok?options.venues:await salesVenueDirectory(env.DB,venues);
   return {canCreate:!!options.ok,eventTypes:options.eventTypes||proposalTypes,venues:choices.map(({id,name,shortCode,address,contact,wasteManagement,facilities,hire,halls,hallProfiles})=>{
    const matches=venues.filter(v=>v.id===id&&v.name===name);
    const v=matches.length===1?matches[0]:{};
    return {id,name,shortCode,wasteManagement,facilities,hire,halls,hallProfiles,address:address??v.address??"",contact:contact??[v.contactName,v.contactPhone].filter(Boolean).join(" · ")};
   })};
  },create:data=>createPlanningEventFromSheet(env.DB,session,access,data,true)});
 }
 if(path.startsWith("/api/portfolio/"))return portfolioRoute(request,env,session,csrfOkay);
 if(path==="/api/admin/extra-records"||path.startsWith("/api/admin/extra-records/"))return adminExtraRecordsRoute(request,env,session,csrfOkay);
 const access=await planningAccess(env.DB,session);
 session.planningRole=access.role;
 if(path==="/api/takeaway"&&proposalsAvailable(u.origin,env))return takeaway(request,env.DB,await tastingIdentity(env.DB,session,access.role),access.role,{json,body,csrfOkay,fault});
 if(path==="/api/wine-list")return wineListRoute(request,env,session,csrfOkay);
 if(path==="/api/drinks-packages"||path.startsWith("/api/drinks-packages/"))return drinksPackageRoute(request,env,session,csrfOkay,access);
 if(path==="/api/planning"&&method==="GET"&&proposalsAvailable(u.origin,env)){
  const result=await planningRoute(request,env,session,csrfOkay,access);
  return withReferences(result,env.DB)
 }
 if(path==="/api/planning"||path.startsWith("/api/planning/"))return planningRoute(request,env,session,csrfOkay,access);
 if(path.startsWith("/api/ops/"))return operationsRoute(request,env,session,csrfOkay,access);
 if(access.exclusive&&(method!=="GET"||!["/api/po/workspace-settings","/api/po/email-routing","/api/po/company-logo","/api/po/titles"].includes(path)))return fault(403,"ROLE_FORBIDDEN");
 if(path==="/api/po/email-routing"){
  if(method==="GET")return json({ok:true,...await getLiveMailSettings(env)});
  if(!authorized(session,"Admin"))return fault(403,"ADMIN_REQUIRED");
  if(method!=="POST")return fault(405,"METHOD_NOT_ALLOWED");
  if(!csrfOkay(request,session))return fault(403,"CSRF_CHECK_FAILED");
  const submitted=await body(request);
  const fields=["staffingFrom","staffingCc","poFrom"];
  const values=fields.map(k=>normalizeEmailList(submitted[k])?.toLowerCase());
  if(values.some(v=>!v||v.includes(",")||!v.endsWith("@ragasaan.com")))return fault(422,"INVALID_MAIL_ROUTE");
  await env.DB.prepare("INSERT INTO po_email_sender_settings(singleton,staffing_from,staffing_cc,po_from) VALUES(1,?,?,?) ON CONFLICT(singleton) DO UPDATE SET staffing_from=excluded.staffing_from,staffing_cc=excluded.staffing_cc,po_from=excluded.po_from").bind(...values).run();
  return json({ok:true,...await getLiveMailSettings(env)});
 }
 if(path==="/api/po/whatsapp-templates"){
  if(!authorized(session,"Admin"))return fault(403,"ADMIN_REQUIRED");
  if(method==="GET")return json({ok:true,templates:await getManualTemplates(env.DB)});
  if(method!=="POST")return fault(405,"METHOD_NOT_ALLOWED");
  if(!csrfOkay(request,session))return fault(403,"CSRF_CHECK_FAILED");
  let templates;try{templates=validateManualTemplates(await body(request,12000));}catch{return fault(422,"INVALID_MANUAL_TEMPLATE");}
  await env.DB.prepare("INSERT INTO manual_whatsapp_templates(singleton,templates,updated_by,updated_at) VALUES(1,?,?,?) ON CONFLICT(singleton) DO UPDATE SET templates=excluded.templates,updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(JSON.stringify(templates),session.id,new Date().toISOString()).run();
  return json({ok:true,templates});
 }
 if(path==="/api/po/email-templates"){
  if(!authorized(session,"Admin"))return fault(403,"ADMIN_REQUIRED");
  if(method==="GET")return json({ok:true,templates:await getMailTemplates(env)});
  if(method!=="POST")return fault(405,"METHOD_NOT_ALLOWED");
  if(!csrfOkay(request,session))return fault(403,"CSRF_CHECK_FAILED");
  let templates;
  const input=await body(request,24576);
  try{templates=validateTemplates(input);}catch{return fault(422,"INVALID_MAIL_TEMPLATE");}
  await env.DB.prepare("INSERT INTO po_email_templates(singleton,templates,updated_by,updated_at) VALUES(1,?,?,?) ON CONFLICT(singleton) DO UPDATE SET templates=CASE WHEN json_type(po_email_templates.templates,'$.welcome')='object' THEN json_set(excluded.templates,'$.welcome',json_extract(po_email_templates.templates,'$.welcome')) ELSE excluded.templates END,updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(JSON.stringify(templates),session.id,now()).run();
  return json({ok:true,templates});
 }
 if(path==="/api/po/workspace-settings"){
  const scopes=["workspace","planning","drinks","cclg","linen","staffing"],themes=["plum","sage","gold","grey","dark"];
  const preferences=async()=>{
   const legacy=await env.DB.prepare("SELECT navigation,theme FROM po_workspace_settings WHERE singleton=1").first();
   let rows=[];try{rows=(await env.DB.prepare("SELECT scope,theme FROM po_workspace_appearance").all()).results||[];}
   catch(e){if(!/no such table/i.test(e.message))throw e;}
   const sectionThemes=Object.fromEntries(rows.filter(r=>scopes.includes(r.scope)&&themes.includes(r.theme)).map(r=>[r.scope,r.theme]));
   let wizardDefaults=null;
   try{
    const row=await env.DB.prepare("SELECT advisory,reuse_ids FROM po_wizard_defaults WHERE singleton=1").first();
    wizardDefaults={advisory:row?.advisory!==0,reuseIds:row?JSON.parse(row.reuse_ids):["SG10","SG22","SG11","SG19","SG20"]};
   }catch(e){if(!/no such table.*po_wizard_defaults/i.test(e.message))throw e;}
   return {ok:true,...(wizardDefaults?{wizardDefaults}:{}),navigation:legacy?.navigation||"tabs",theme:sectionThemes.workspace||legacy?.theme||"sage",...(rows.some(r=>r.scope!=="workspace")?{sectionThemes:Object.fromEntries(Object.entries(sectionThemes).filter(([key])=>key!=="workspace"))}:{})};
  };
  if(method==="GET")return json(await preferences());
  if(method!=="POST")return fault(405,"METHOD_NOT_ALLOWED");
  if(!authorized(session,"Admin"))return fault(403,"ADMIN_REQUIRED");
  if(!csrfOkay(request,session))return fault(403,"CSRF_CHECK_FAILED");
  const {navigation,theme,scope="workspace",wizardDefaults}=await body(request);
  const wizardWrites=[];
  if(wizardDefaults!==undefined){
   const allowed=["SG10","SG22","SG11","C100b","SG19","SG20","SG21"];
   if(scope!=="workspace"||typeof wizardDefaults?.advisory!=="boolean"||!Array.isArray(wizardDefaults.reuseIds)||wizardDefaults.reuseIds.some(id=>!allowed.includes(id)))return fault(422,"INVALID_PO_WIZARD_DEFAULTS");
   wizardWrites.push(env.DB.prepare("INSERT INTO po_wizard_defaults(singleton,advisory,reuse_ids) VALUES (1,?,?) ON CONFLICT(singleton) DO UPDATE SET advisory=excluded.advisory,reuse_ids=excluded.reuse_ids").bind(Number(wizardDefaults.advisory),JSON.stringify([...new Set(wizardDefaults.reuseIds)])));
  }
  if(!["tabs","wizard","workbench"].includes(navigation)||!scopes.includes(scope)||!(themes.includes(theme)||scope!=="workspace"&&theme==="inherit"))return fault(422,"INVALID_WORKSPACE_SETTINGS");
  const stamp=now(),legacyTheme=["plum","sage","gold"].includes(theme)?theme:"plum";
  const appearance=theme==="inherit"?env.DB.prepare("DELETE FROM po_workspace_appearance WHERE scope=?").bind(scope):
   env.DB.prepare("INSERT INTO po_workspace_appearance(scope,theme) VALUES(?,?) ON CONFLICT(scope) DO UPDATE SET theme=excluded.theme").bind(scope,theme);
  await env.DB.batch([
   ...(scope==="workspace"?[env.DB.prepare("INSERT INTO po_workspace_settings (singleton,navigation,theme,updated_by,updated_at) VALUES (1,?,?,?,?) ON CONFLICT(singleton) DO UPDATE SET navigation=excluded.navigation,theme=excluded.theme,updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(navigation,legacyTheme,session.id,stamp)]:[]),
   ...wizardWrites,appearance,env.DB.prepare("INSERT INTO auth_events (id,actor_id,action,created_at) VALUES (?,?,?,?)").bind(crypto.randomUUID(),session.id,"po_workspace_settings_updated:"+scope,stamp)
  ]);
  return json(await preferences());
 }
 if(path==="/api/po/company-profile"){
  const fields=["companyName","address","phone","email","website","vatNumber","registrationNumber","purchasingContact","poFooter"];
  if(method==="GET"){
   const row=await env.DB.prepare("SELECT company_name,address,phone,email,website,vat_number,registration_number,purchasing_contact,po_footer FROM po_company_profile WHERE singleton=1").first();
   return json({ok:true,profile:row?{companyName:row.company_name,address:row.address,phone:row.phone,email:row.email,website:row.website,vatNumber:row.vat_number,registrationNumber:row.registration_number,purchasingContact:row.purchasing_contact,poFooter:row.po_footer}:{companyName:"",address:"",phone:"",email:"",website:"",vatNumber:"",registrationNumber:"",purchasingContact:"",poFooter:""}});
  }
  if(method!=="POST")return fault(405,"METHOD_NOT_ALLOWED");
  if(!authorized(session,"Admin"))return fault(403,"ADMIN_REQUIRED");
  if(!csrfOkay(request,session))return fault(403,"CSRF_CHECK_FAILED");
  const info=await body(request),limits={companyName:180,address:500,phone:80,email:180,website:180,vatNumber:80,registrationNumber:80,purchasingContact:180,poFooter:500};
  const profile={};for(const key of fields){const value=String(info[key]??"").trim();if(value.length>limits[key])return fault(422,"COMPANY_PROFILE_FIELD_TOO_LONG");profile[key]=value;}
  if(profile.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email))return fault(422,"INVALID_COMPANY_EMAIL");
  if(profile.website&&!/^https?:\/\//i.test(profile.website))return fault(422,"INVALID_COMPANY_WEBSITE");
  const stamp=now();
  await env.DB.batch([
   env.DB.prepare("INSERT INTO po_company_profile (singleton,company_name,address,phone,email,website,vat_number,registration_number,purchasing_contact,po_footer,updated_by,updated_at) VALUES (1,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(singleton) DO UPDATE SET company_name=excluded.company_name,address=excluded.address,phone=excluded.phone,email=excluded.email,website=excluded.website,vat_number=excluded.vat_number,registration_number=excluded.registration_number,purchasing_contact=excluded.purchasing_contact,po_footer=excluded.po_footer,updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(profile.companyName,profile.address,profile.phone,profile.email,profile.website,profile.vatNumber,profile.registrationNumber,profile.purchasingContact,profile.poFooter,session.id,stamp),
   env.DB.prepare("INSERT INTO auth_events (id,actor_id,action,created_at) VALUES (?,?,?,?)").bind(crypto.randomUUID(),session.id,"po_company_profile_updated",stamp)
  ]);
  return json({ok:true,profile});
 }
 if(path==="/api/po/company-logo"){
  if(method==="GET")return json({ok:true,logo:await loadCompanyLogo(env.DB)});
  if(method!=="POST")return fault(405,"METHOD_NOT_ALLOWED");
  if(!authorized(session,"Admin"))return fault(403,"ADMIN_REQUIRED");
  if(!csrfOkay(request,session))return fault(403,"CSRF_CHECK_FAILED");
  const logo=await readLogoUpload(request),stamp=now();
  await env.DB.batch([
   env.DB.prepare("INSERT INTO po_company_logo (singleton,data_url,updated_by,updated_at) VALUES (1,?,?,?) ON CONFLICT(singleton) DO UPDATE SET data_url=excluded.data_url,updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(logo,session.id,stamp),
   env.DB.prepare("INSERT INTO auth_events (id,actor_id,action,created_at) VALUES (?,?,?,?)").bind(crypto.randomUUID(),session.id,"po_company_logo_updated",stamp)
  ]);
  return json({ok:true,logo});
 }
 if(path.startsWith("/api/catalog/")&&method==="GET")return getCatalog(request,env,session);
 if(path==="/api/po/titles"&&method==="GET"){
  const record=await env.DB.prepare("SELECT payload FROM po_master_snapshots WHERE dataset='po_ui_titles'").first();
  return json({ok:true,titles:record?Object.fromEntries(JSON.parse(record.payload).slice(1)):{}});
 }
 if(path==="/api/po/options"&&method==="GET")return optionsRoute(env,session);
 if(path==="/api/po/calculate"&&method==="POST")return calculationRoute(request,env,session,csrfOkay);
 if((path==="/api/po/orders"||path.startsWith("/api/po/orders/"))&&["GET","POST","PATCH"].includes(method))return historyRoute(request,env,session,csrfOkay);
 // Future recipe, PO and database endpoints MUST require explicit role checks here, never static-file authorization.
 if(path.startsWith("/api/admin/studio/"))return adminStudioRoute(request,env,session,csrfOkay);
 if(!authorized(session,"Admin"))return fault(403,"ADMIN_REQUIRED");
 if(path==='/api/admin/team-logins'&&proposalsAvailable(u.origin,env)){
  if(method==='GET'){
   const links=await env.DB.prepare('SELECT contact_id,account,sales,changed_at FROM team_login_links').all();
   return json({ok:true,links:links.results});
  }
  if(method!=='POST'||!csrfOkay(request,session))return fault(403,'CSRF_CHECK_FAILED');
  return setTeamLogin(env.DB,session,await body(request));
 }
 if(path==="/api/admin/roles")return rolePermissions(request,env.DB,session);
 const restrictionMatch=/^\/api\/admin\/users\/([a-zA-Z0-9-]{16,64})\/restrictions$/.exec(path);
 if(restrictionMatch)return individualRestrictions(request,env.DB,session,restrictionMatch[1]);
 if(path==="/api/admin/users"&&method==="GET")return listUsers(env.DB);
 if(path==="/api/admin/users"&&method==="POST"){
  if(!csrfOkay(request,session))return fault(403,"CSRF_CHECK_FAILED");
  return createUser(request,env.DB,session);
 }
 const match=/^\/api\/admin\/users\/([a-zA-Z0-9-]{16,64})(?:\/(reset-password))?$/.exec(path);
 if(match&&method==="DELETE"&&!match[2]){
  if(!csrfOkay(request,session))return fault(403,"CSRF_CHECK_FAILED");
  return deleteUser(env.DB,session,match[1]);
 }
 if(match&&method==="PATCH"&&!match[2]){
  if(!csrfOkay(request,session))return fault(403,"CSRF_CHECK_FAILED");
  return updateRole(request,env.DB,session,match[1]);
 }
 if(match&&method==="POST"&&match[2]==="reset-password"){
  if(!csrfOkay(request,session))return fault(403,"CSRF_CHECK_FAILED");
  return resetPassword(request,env.DB,session,match[1]);
 }
 return fault(404,"NOT_FOUND");
}
export default {
 async scheduled(controller,env,ctx){
  ctx.waitUntil(expireEventBin(env.DB));
  if(stagingEnabled(env.MENU_STAGING_ORIGIN,env)&&env.SALES_REMINDERS==='yes')ctx.waitUntil(runSalesReminders(env));
  // Missing opt-in/domain or a staging binding keeps this inert.
  return runTaskEmailReminders(env,{resolveAccount:(userId,view)=>reminderAccount(env.DB,userId,view),getPage:(account,view,page,range)=>reminderTaskPage(env,account,view,page,range)});
 },
 async fetch(request,env){
 const url=new URL(request.url),path=url.pathname;
 const photo=/^\/tasting-photo\/(\d{1,2})$/.exec(path);
 if(photo){
  const image=expressImages[photo[1]];
  if(request.method!=='GET'||!image||!proposalsAvailable(url.origin,env))return new Response('Not found',{status:404});
  return new Response(Uint8Array.from(atob(image.split(',')[1]),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/jpeg','Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'}});
 }
 if(path.startsWith('/unsubscribe/'))return unsubscribe(request,env,path.slice(13));
 if(path.startsWith('/proposal-library/'))return new Response('Not found',{status:404});
 if(path==='/tasting'&&request.method==='GET'&&proposalsAvailable(url.origin,env))return tastingPage();
 if(path==='/tasting-return')return new Response('Return to the tasting calendar and select Check payment to verify your deposit.',{headers:{'Content-Type':'text/plain','Cache-Control':'no-store'}});
 if(path==="/proposal" &&proposalsAvailable(url.origin,env))return salesRoute(request,env,{accountsEnabled:true,brand:()=>proposalBrand(env.DB)});
 if(path==="/client-review"||path==="/api/client-review"){
  if(!clientCollaborationEnabled(url.origin,env))return new Response("Not found",{status:404,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
  if(path==="/client-review"){
   if(!["GET","HEAD"].includes(request.method))return new Response("Method not allowed",{status:405,headers:{"Cache-Control":"no-store"}});
   return clientReviewPage(request);
  }
  try{return await clientReviewApi(request,env.DB,url.origin,{tastingEnv:proposalsAvailable(url.origin,env)?env:null,artworkBucket:eventArtworkStorageEnabled(url.origin,env)?env.EVENT_LOGOS:null});}
  catch{return fault(503,"CLIENT_REVIEW_UNAVAILABLE");}
 }
 if(!path.startsWith("/api/")){
  const asset=path==="/"?"/index.html":path;
  const generated=asset.match(/^\/recipe-photos\/generated\/(drink-\d{3}\.jpg)$/);
  const image=generated&&recipeAtlases[Math.floor(Number(generated[1].slice(6,9))/25)]?.[generated[1]];
  if(image){
   const bytes=Uint8Array.from(atob(image),c=>c.charCodeAt(0));
   return new Response(bytes,{headers:{"Content-Type":"image/jpeg","Cache-Control":"public, max-age=86400","X-Content-Type-Options":"nosniff"}});
  }
  const assets=Object.hasOwn(ADMIN_MODULE_ASSETS,asset)?ADMIN_MODULE_ASSETS:Object.hasOwn(PLANNING_ASSETS,asset)?PLANNING_ASSETS:EMBEDDED_ASSETS;
  if(Object.hasOwn(assets,asset)){
   const jpeg=asset.startsWith("/recipe-photos/")&&asset.endsWith(".jpg");
   const type=jpeg?"image/jpeg":asset.endsWith(".css")?"text/css; charset=utf-8":asset.endsWith(".mjs")?"text/javascript; charset=utf-8":"text/html; charset=utf-8";
   return new Response(jpeg?Uint8Array.from(atob(assets[asset]),letter=>letter.charCodeAt(0)):assets[asset],{status:200,headers:{
    "Content-Type":type,"Cache-Control":"no-store, max-age=0","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY",
    "Referrer-Policy":"no-referrer",
    "Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
   }});
  }
  if(env.ASSETS)return env.ASSETS.fetch(request);
  return new Response("Not found",{status:404,headers:{"Cache-Control":"no-store"}});
 }
 try{return await route(request,env);}
 catch(e){
  if(e?.status)return fault(e.status,e.message);
  if(/no such (table|column):/i.test(String(e?.message||"")))return fault(503,"D1_SCHEMA_MISSING");
  // No exception internals, SQL statements or credentials leaked in public response.
  console.error("Ragasaan auth request failed",e?.name||"Error");
  return fault(500,"SERVER_ERROR");
 }
}};


async function tastingIdentity(db,session,role){
 const kitchen=session.policyRole==='Kitchen'&&tastingPermission(session,'kitchenDashboard');
 const manager=kitchen||['OPM','GM'].includes(role);
 const sales=!kitchen&&!!await teamProfile(db,session.id).catch(()=>null);
 const planner=role==='Planner'&&tastingPermission(session,'eventSheets');
 return {session,kitchen,manager,sales,planner,director:role==='GM',operations:role==='OPM',admin:role==='OPM'&&(session.policyRole||session.role)==='Admin'};
}

function kitchenCalendarAllowed(session){
 return session.role==='Admin'||session.policyRole==='Admin'||tastingPermission(session,'kitchenDashboard');
}
