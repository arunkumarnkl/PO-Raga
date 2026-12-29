import {cookieValue,randomToken,sha256Hex,equalBytes,verifyPassword} from "./auth.mjs";
import {resolveAccountPolicy} from "./account-policy.mjs";
const DEVICE="__Host-raga_pin_device",MAX=5,TTL=30*86400,PIN_SESSION=2*3600;
const enc=new TextEncoder();
const clock=()=>Math.floor(Date.now()/1000);
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
export const pinEnabled=env=>typeof env.AUTH_PIN_SECRET==="string"&&env.AUTH_PIN_SECRET.length>=32;
export function validPin(pin){return typeof pin==="string"&&/^\d{4}$/.test(pin)&&!/^([0-9])\1{3}$/.test(pin)&&!"01234567890123456789".includes(pin)&&!"98765432109876543210".includes(pin)&&!["1212","1122","1234","2580","0852","2000"].includes(pin);}
const allowedFeatures=new Set(["takeaway","planning","reports","eventSheets","staffTiming","orders","word","recipeBook","menuEvents","kitchenDashboard","kitchenPacking","kitchenStaffing"]);
export function pinEligible(s){return !!s&&!s.must_reset&&!s.finance&&["Standard user","Planner","Bartenders","Kitchen"].includes(s.policyRole)&&["Standard user","Bartenders"].includes(s.role)&&Object.entries(s.permissions||{}).every(([key,v])=>!v?.length||allowedFeatures.has(key));}
async function identity(db,id){
 const row=await db.prepare("SELECT u.id,u.username,u.role,u.must_reset,u.password_hash,p.permissions_json,a.finance,a.planner_contact_id FROM auth_users u LEFT JOIN auth_role_permissions p ON p.role=u.role LEFT JOIN auth_staff_access a ON a.user_id=u.id WHERE u.id=? AND NOT EXISTS(SELECT 1 FROM auth_user_deletions d WHERE d.user_id=u.id)").bind(id).first();
 return row?resolveAccountPolicy(db,row):null;
}
export async function pinBinding(s){return sha256Hex(JSON.stringify([s.id,s.username,s.role,s.policyRole,s.finance,s.planner_contact_id||"",Object.entries(s.permissions||{}).sort(([a],[b])=>a.localeCompare(b))]));}
async function verifier(secret,salt,device,id,pin){
 const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",key,enc.encode(JSON.stringify([salt,device,id,pin])))),n=>n.toString(16).padStart(2,"0")).join("");
}
const deviceToken=request=>cookieValue(request.headers.get("Cookie"),DEVICE);
const deviceCookie=token=>DEVICE+"="+token+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+TTL;
const sessionCookie=token=>"ragasaan_session="+token+"; Path=/api; Secure; HttpOnly; SameSite=Strict; Max-Age="+PIN_SESSION;
const hashDevice=async request=>{const t=deviceToken(request);return tokenPattern.test(t)?sha256Hex(t):null;};
const record=(db,device,id)=>db.prepare("SELECT d.*,a.disabled,a.failures AS account_failures,a.generation FROM auth_pin_devices d JOIN auth_pin_accounts a ON a.user_id=d.user_id WHERE d.token_hash=? AND d.user_id=? AND d.expires_at>?").bind(device,id,clock()).first();
async function eligibleRecord(db,r){if(!r||r.disabled||r.failures>=MAX||r.account_failures>=MAX)return null;const s=await identity(db,r.user_id);return pinEligible(s)&&await pinBinding(s)===r.binding?s:null;}
export async function validatePinSession(db,session,env,token,request){
 // Legacy password tokens are exactly 43 characters; PIN tokens have a distinct prefix and length.
 if(!token.startsWith('pin_')||token.length===43)return true;
 if(!/^pin_[A-Za-z0-9_-]{43}$/.test(token))return false;
 if(!pinEnabled(env))return false;
 const marker=await db.prepare("SELECT * FROM auth_pin_sessions WHERE token_hash=?").bind(session.token_hash).first();
 if(!marker||!request||await hashDevice(request)!==marker.device_hash)return false;
 if(!pinEnabled(env)||!pinEligible(session)||await pinBinding(session)!==marker.binding)return false;
 const r=await record(db,marker.device_hash,marker.user_id);
 return !!r&&!r.disabled&&r.failures<MAX&&r.account_failures<MAX&&r.generation===marker.generation&&r.binding===marker.binding&&r.user_id===session.id;
}
export async function pinRoute(request,env,session,h){
 const {json,fault,body,csrfOkay,rateKey,rateStatus,failLogin}=h,db=env.DB,path=new URL(request.url).pathname,method=request.method;
 if(!pinEnabled(env))return path.endsWith("/options")?json({ok:true,available:false,accounts:[]}):fault(503,"PIN_NOT_ENABLED");
 try{
  // Gate until the additive migration exists. Password authentication stays available.
  await db.prepare("SELECT 1 FROM auth_pin_accounts LIMIT 1").first();
 }catch(e){if(/no such table/i.test(String(e.message)))return path.endsWith("/options")?json({ok:true,available:false,accounts:[]}):fault(503,"PIN_NOT_ENABLED");throw e;}
 const device=await hashDevice(request);
 if(path.endsWith("/options")&&method==="GET"){
  const accounts=[];
  if(device){
   const rows=(await db.prepare("SELECT d.*,a.disabled,a.failures AS account_failures,a.generation FROM auth_pin_devices d JOIN auth_pin_accounts a ON a.user_id=d.user_id WHERE d.token_hash=? AND d.expires_at>? ORDER BY d.last_used DESC LIMIT 30").bind(device,clock()).all()).results||[];
   for(const r of rows){const s=await eligibleRecord(db,r);if(s)accounts.push({id:s.id,label:s.username});}
  }
  const policy=pinEligible(session)?await db.prepare("SELECT disabled FROM auth_pin_accounts WHERE user_id=?").bind(session.id).first():null;
  return json({ok:true,available:true,accounts,canEnroll:pinEligible(session)&&!policy?.disabled});
 }
 if(path.endsWith("/login")&&method==="POST"){
  if(!device)return fault(401,"PIN_LOGIN_FAILED");
  const {id,pin}=await body(request);
  if(typeof id!=="string"||id.length>100||typeof pin!=="string"||!/^\d{4}$/.test(pin))return fault(401,"PIN_LOGIN_FAILED");
  const r=await record(db,device,id),s=await eligibleRecord(db,r);if(!s)return fault(401,"PIN_LOGIN_FAILED");
  // Reserve attempts atomically before comparing. No IP-based bypass or parallel guesses beyond the account cap.
  const reserved=await db.batch([
   db.prepare("UPDATE auth_pin_accounts SET failures=failures+1 WHERE user_id=? AND generation=? AND disabled=0 AND failures<5 AND EXISTS(SELECT 1 FROM auth_pin_devices WHERE token_hash=? AND user_id=? AND expires_at>? AND failures<5 AND binding=?)").bind(id,r.generation,device,id,clock(),r.binding),
   db.prepare("UPDATE auth_pin_devices SET failures=failures+1 WHERE token_hash=? AND user_id=? AND changes()=1").bind(device,id),
   db.prepare("SELECT failures FROM auth_pin_accounts WHERE user_id=?").bind(id),
   db.prepare("SELECT failures FROM auth_pin_devices WHERE token_hash=? AND user_id=?").bind(device,id)
  ]);
  if(!reserved[0]?.meta?.changes||!reserved[1]?.meta?.changes)return fault(401,"PIN_LOGIN_FAILED");
  const actual=await verifier(env.AUTH_PIN_SECRET,r.salt,device,id,pin);
  if(!equalBytes(enc.encode(actual),enc.encode(r.verifier)))return fault(401,"PIN_LOGIN_FAILED");
  const fresh=await identity(db,id);if(!pinEligible(fresh)||await pinBinding(fresh)!==r.binding)return fault(401,"PIN_LOGIN_FAILED");
  const token="pin_"+randomToken(),hash=await sha256Hex(token),csrf=randomToken(),stamp=clock();
  const result=await db.batch([
   db.prepare("INSERT INTO auth_sessions(token_hash,user_id,csrf_token,expires_at,created_at) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM auth_pin_accounts a JOIN auth_pin_devices d ON d.user_id=a.user_id WHERE a.user_id=? AND a.generation=? AND a.disabled=0 AND d.token_hash=? AND d.binding=? AND d.verifier=? AND d.expires_at>?)").bind(hash,id,csrf,stamp+PIN_SESSION,stamp,id,r.generation,device,r.binding,r.verifier,stamp),
   db.prepare("INSERT INTO auth_pin_sessions(token_hash,device_hash,user_id,binding,generation) SELECT ?,?,?,?,? WHERE changes()=1").bind(hash,device,id,r.binding,r.generation),
   db.prepare("UPDATE auth_pin_accounts SET failures=0 WHERE user_id=? AND generation=? AND failures=? AND EXISTS(SELECT 1 FROM auth_pin_sessions WHERE token_hash=?)").bind(id,r.generation,reserved[2].results?.[0]?.failures??-1,hash),
   db.prepare("UPDATE auth_pin_devices SET failures=0,last_used=? WHERE token_hash=? AND user_id=? AND verifier=? AND failures=? AND EXISTS(SELECT 1 FROM auth_pin_sessions WHERE token_hash=?)").bind(stamp,device,id,r.verifier,reserved[3].results?.[0]?.failures??-1,hash)
  ]);
  if(!result[0]?.meta?.changes||!result[1]?.meta?.changes)return fault(401,"PIN_LOGIN_FAILED");
  return json({ok:true,username:fresh.username,role:fresh.role,policyRole:fresh.policyRole,mustReset:false,csrf,permissions:fresh.permissions},200,{"Set-Cookie":sessionCookie(token)});
 }
 if(!session)return fault(401,"LOGIN_REQUIRED");
 if(method!=="POST"||!csrfOkay(request,session))return fault(403,"CSRF_CHECK_FAILED");
 if(path.endsWith("/enroll")){
  if(!pinEligible(session))return fault(403,"PIN_NOT_ALLOWED");
  if(!env.AUTH_RATE_SECRET||env.AUTH_RATE_SECRET.length<32)return fault(503,"PIN_NOT_ENABLED");
  const {password,pin}=await body(request);
  if(!validPin(pin))return fault(422,"PIN_WEAK");
  if(typeof password!=="string"||password.length>128)return fault(401,"INVALID_CREDENTIALS");
  const key=await rateKey(request,env,session.username);
  if(await rateStatus(db,key))return fault(429,"TOO_MANY_ATTEMPTS");
  const s=await identity(db,session.id);
  if(!pinEligible(s)||!await verifyPassword(password,s.password_hash)){await failLogin(db,key);return fault(401,"INVALID_CREDENTIALS");}
  const current=await db.prepare("SELECT disabled FROM auth_pin_accounts WHERE user_id=?").bind(s.id).first();
  if(current?.disabled)return fault(403,"PIN_NOT_ALLOWED");
  const token=device?deviceToken(request):randomToken(),hash=await sha256Hex(token),salt=randomToken(16),binding=await pinBinding(s),stamp=clock();
  const digest=await verifier(env.AUTH_PIN_SECRET,salt,hash,s.id,pin);
  // Existing strong reauthentication unlocks the account and rotates the generation,
  // invalidating previously issued PIN sessions. Existing trusted devices keep their own PIN.
  const generation=randomToken();
  const result=await db.batch([
   db.prepare("INSERT INTO auth_pin_accounts(user_id,failures,disabled,generation) SELECT ?,0,0,? WHERE EXISTS(SELECT 1 FROM auth_users WHERE id=? AND password_hash=? AND must_reset=0 AND role=?) ON CONFLICT(user_id) DO UPDATE SET failures=0,generation=excluded.generation WHERE disabled=0").bind(s.id,generation,s.id,s.password_hash,s.role),
   db.prepare("INSERT INTO auth_pin_devices(token_hash,user_id,salt,verifier,binding,expires_at,last_used,failures) SELECT ?,?,?,?,?,?,?,0 WHERE changes()=1 ON CONFLICT(token_hash,user_id) DO UPDATE SET salt=excluded.salt,verifier=excluded.verifier,binding=excluded.binding,expires_at=excluded.expires_at,last_used=excluded.last_used,failures=0").bind(hash,s.id,salt,digest,binding,stamp+TTL,stamp)
  ]);
  if(!result[1]?.meta?.changes)return fault(403,"PIN_NOT_ALLOWED");
  return json({ok:true},200,{"Set-Cookie":deviceCookie(token)});
 }
 if(path.endsWith("/remove-device")){
  if(device)await db.prepare("DELETE FROM auth_pin_devices WHERE token_hash=? AND user_id=?").bind(device,session.id).run();
  return json({ok:true});
 }
 if(path.endsWith("/admin-disable")){
  if(session.role!=="Admin")return fault(403,"ADMIN_REQUIRED");
  const {id,disabled}=await body(request);
  if(typeof id!=="string"||typeof disabled!=="boolean")return fault(422,"INVALID_INPUT");
  if(!await identity(db,id))return fault(404,"USER_NOT_FOUND");
  await db.batch([db.prepare("INSERT INTO auth_pin_accounts(user_id,failures,disabled,generation) VALUES(?,0,?,?) ON CONFLICT(user_id) DO UPDATE SET disabled=excluded.disabled,failures=0,generation=excluded.generation").bind(id,disabled?1:0,randomToken()),db.prepare("DELETE FROM auth_pin_devices WHERE user_id=?").bind(id)]);
  return json({ok:true});
 }
 return fault(404,"NOT_FOUND");
}
