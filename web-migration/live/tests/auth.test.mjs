import test from "node:test";
import assert from "node:assert/strict";
import {usernameValid,passwordValid,hashPassword,verifyPassword,randomToken,cookieValue,sameOrigin,secureSecretMatch,sha256Hex} from "../auth.mjs";
import worker from "../worker.mjs";
test("Admin username and password rules reject defaults and weak passwords",()=>{
 assert.equal(usernameValid("admin.alpha"),true);
 assert.equal(usernameValid("a b"),false);
 assert.equal(usernameValid("../bad"),false);
 assert.equal(passwordValid("some long random passphrase 123","admin"),true);
 assert.equal(passwordValid("password123456789"),false);
 assert.equal(passwordValid("hello-world"),false);
 assert.equal(passwordValid("OwnerAdminLongPass999","admin"),false);
});
test("PBKDF2-SHA256 hashed passwords verify safely without plaintext persistence",async()=>{
 const raw="independent longer passphrase 12345",stored=await hashPassword(raw,100000);
 assert.match(stored,/^pbkdf2_sha256\$100000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
 assert.equal(await verifyPassword(raw,stored),true);
 assert.equal(await verifyPassword("invalid wrong password",stored),false);
 assert.equal(await verifyPassword(raw,"plaintext password"),false);
});
test("random session tokens, cookie parser, origin check and secret comparisons",async()=>{
 assert.notEqual(randomToken(),randomToken());
 assert.equal(cookieValue("other=a; ragasaan_session=abc_def; x=z","ragasaan_session"),"abc_def");
 assert.equal(sameOrigin(new Request("https://po.example.com/api/users",{method:"POST",headers:{Origin:"https://po.example.com"}})),true);
 assert.equal(sameOrigin(new Request("https://po.example.com/api/users",{method:"POST",headers:{Origin:"https://attacker.example.com"}})),false);
 assert.equal(await secureSecretMatch("correct-secret-with-thirty-two-or-more-characters","correct-secret-with-thirty-two-or-more-characters"),true);
 assert.equal(await secureSecretMatch("bad","correct-secret-with-thirty-two-or-more-characters"),false);
 assert.equal((await sha256Hex("secret")).length,64);
});
class FakeD1 {
 constructor(){this.users=[],this.setup=null,this.sessions=[],this.attempts=new Map(),this.events=[];this.roleMatrix=new Map();}
 prepare(statement){const db=this;let args=[];return {bind(...items){args=items;return this;},first(){return db.sql(statement,args,"first");},all(){return db.sql(statement,args,"all");},run(){return db.sql(statement,args,"run");}};}
 async batch(statements){const output=[];for(const s of statements)output.push(await s.run());return output;}
 async sql(q,a,op){
  if(q.startsWith("SELECT user_id FROM auth_setup"))return this.setup?{user_id:this.setup}:null;
  if(q.startsWith("CREATE TABLE IF NOT EXISTS general_managers")){this.managers??=new Set();return {success:true}}
  if(q.startsWith("DELETE FROM general_managers"))return {success:this.managers.delete(a[0])};
  if(q.startsWith("INSERT OR IGNORE INTO general_managers")){this.managers.add(a[0]);return {success:true}}
  if(q.startsWith("SELECT user_id FROM general_managers"))return this.managers?.has(a[0])?{user_id:a[0]}:null;
  if(q.startsWith("INSERT INTO auth_users")){if(this.users.some(x=>x.username.toLowerCase()===a[1].toLowerCase()))throw Error("duplicate username");this.users.push({id:a[0],username:a[1],password_hash:a[2],role:a[3],must_reset:a[4],created_at:a[5]});return {success:true};}
  if(q.startsWith("INSERT INTO auth_setup")){if(this.setup)throw Error("duplicate setup");this.setup=a[0];return {success:true};}
  if(q.startsWith("INSERT INTO auth_events")){this.events.push(a);return {success:true};}
  if(q.startsWith("SELECT permissions_json FROM po_role_policies")||q.startsWith("SELECT role FROM weekly_planning_members"))return null;
  if(q.startsWith("SELECT permissions_json FROM auth_role_permissions"))return this.roleMatrix.get(a[0])||null;
  if(q.startsWith("SELECT policy_role,permissions_json,revision FROM r22_user_policy_overrides"))return null;
  if(q.startsWith("SELECT failures,window_started FROM auth_login_attempts"))return this.attempts.get(a[0])||null;
  if(q.startsWith("INSERT INTO auth_login_attempts")){const old=this.attempts.get(a[0]);this.attempts.set(a[0],old?{failures:old.failures+1,window_started:old.window_started}:{failures:1,window_started:a[1]});return {success:true};}
  if(q.startsWith("DELETE FROM auth_login_attempts")){this.attempts.delete(a[0]);return {success:true};}
  if(q.startsWith("SELECT id,username,password_hash,role,must_reset FROM auth_users"))return this.users.find(x=>x.username.toLowerCase()===a[0].toLowerCase())||null;
  if(q.startsWith("INSERT INTO auth_sessions")){this.sessions.push({token_hash:a[0],user_id:a[1],csrf_token:a[2],expires_at:a[3],created_at:a[4]});return {success:true};}
  if(q.startsWith("SELECT s.token_hash,s.csrf_token")){const s=this.sessions.find(x=>x.token_hash===a[0]&&x.expires_at>a[1]);const u=this.users.find(x=>x.id===s?.user_id);return s&&u?{...s,id:u.id,username:u.username,role:u.role,must_reset:u.must_reset}:null;}
  if(q.startsWith("SELECT id,username,role,must_reset,created_at FROM auth_users"))return {results:this.users.map(({id,username,role,must_reset,created_at})=>({id,username,role,must_reset,created_at}))};
  if(q.startsWith("SELECT 1 FROM ops_team_access WHERE user_id=? AND team_role=\'Kitchen\'"))return null;
  if(q.startsWith("DELETE FROM ops_team_access WHERE user_id=?"))return {success:true};
  if(q.startsWith("DELETE FROM auth_sessions WHERE token_hash")){this.sessions=this.sessions.filter(x=>x.token_hash!==a[0]);return {success:true};}
  if(q.startsWith("DELETE FROM auth_sessions WHERE user_id")){this.sessions=this.sessions.filter(x=>x.user_id!==a[0]);return {success:true};}
  if(q.startsWith("SELECT password_hash FROM auth_users")){const u=this.users.find(x=>x.id===a[0]);return u?{password_hash:u.password_hash}:null;}
  if(q.startsWith("UPDATE auth_users SET password_hash=?,must_reset=0")){const u=this.users.find(x=>x.id===a[1]);u.password_hash=a[0];u.must_reset=0;return {success:true};}
  if(q.startsWith("SELECT username FROM auth_users WHERE id")){const u=this.users.find(x=>x.id===a[0]);return u?{username:u.username}:null;}
  if(q.startsWith("SELECT id FROM auth_users WHERE id")){const u=this.users.find(x=>x.id===a[0]);return u?{id:u.id}:null;}
  if(q.startsWith("UPDATE auth_users SET role")){const u=this.users.find(x=>x.id===a[1]);u.role=a[0];return {success:true};}
  if(q.startsWith("UPDATE auth_users SET password_hash=?,must_reset=1")){const u=this.users.find(x=>x.id===a[1]);u.password_hash=a[0];u.must_reset=1;return {success:true};}
  throw Error("Unexpected test SQL: "+q.slice(0,75));
 }
}
const origin="https://po-staging.example.com";
const post=(path,data,headers={})=>new Request(origin+path,{method:"POST",headers:{"Origin":origin,"Content-Type":"application/json",...headers},body:JSON.stringify(data)});
const get=(path,headers={})=>new Request(origin+path,{headers});
const read=async response=>({status:response.status,json:await response.json(),cookie:response.headers.get("Set-Cookie")});
test("bootstrap is single-use; sessions, CSRF, Admin permissions and forced password changes are enforced",async()=>{
 const DB=new FakeD1(),env={DB,ADMIN_SETUP_KEY:"a-safe-setup-secret-with-more-than-thirty-two-characters",AUTH_RATE_SECRET:"a-rate-limit-secret-with-more-than-thirty-two-characters"};
 const first=await read(await worker.fetch(get("/api/setup/status"),env));
 assert.equal(first.json.needsSetup,true);
 const credentials={username:"firstadmin",password:"first-admin-passphrase-98126"};
 const bad=await read(await worker.fetch(post("/api/setup/admin",credentials,{"X-Admin-Setup-Key":"wrong"}),env));
 assert.equal(bad.status,403);
 const configured=await read(await worker.fetch(post("/api/setup/admin",credentials,{"X-Admin-Setup-Key":env.ADMIN_SETUP_KEY}),env));
 assert.equal(configured.status,201);
 const second=await read(await worker.fetch(post("/api/setup/admin",{username:"secondadmin",password:"random passphrase 8739273"},{"X-Admin-Setup-Key":env.ADMIN_SETUP_KEY}),env));
 assert.equal(second.status,409);
 const anonymous=await read(await worker.fetch(get("/api/admin/users"),env));assert.equal(anonymous.status,401);
 const login=await read(await worker.fetch(post("/api/auth/login",credentials),env));
 assert.equal(login.status,200);assert.ok(login.cookie?.includes("HttpOnly"));assert.ok(login.cookie?.includes("SameSite=Strict"));
 const rawCookie=login.cookie.split(";")[0],headers={Cookie:rawCookie};
 const profile=await read(await worker.fetch(get("/api/auth/me",headers),env));assert.equal(profile.json.role,"Admin");assert.ok(profile.json.csrf);
 const noCsrf=await read(await worker.fetch(post("/api/admin/users",{username:"alice",password:"long temporary pass 56282"},headers),env));assert.equal(noCsrf.status,403);
 const created=await read(await worker.fetch(post("/api/admin/users",{username:"alice",role:"Bartenders",password:"long temporary pass 56282"},{...headers,"X-CSRF-Token":profile.json.csrf}),env));
 assert.equal(created.status,201);assert.equal(created.json.mustReset,true);
 const staffLogin=await read(await worker.fetch(post("/api/auth/login",{username:"alice",password:"long temporary pass 56282"}),env));assert.equal(staffLogin.status,200);
 const staffCookie=staffLogin.cookie.split(";")[0],staffHeaders={Cookie:staffCookie};
 const staffForbidden=await read(await worker.fetch(get("/api/admin/users",staffHeaders),env));assert.equal(staffForbidden.status,403);
 const staffProfile=await read(await worker.fetch(get("/api/auth/me",staffHeaders),env));assert.equal(staffProfile.json.mustReset,true);
 const change=await read(await worker.fetch(post("/api/auth/password",{currentPassword:"long temporary pass 56282",newPassword:"new long secure pass 67228"},{...staffHeaders,"X-CSRF-Token":staffProfile.json.csrf}),env));
 assert.equal(change.status,200);assert.equal(DB.sessions.some(x=>x.user_id===created.json.id),false);
 const staffRelogin=await read(await worker.fetch(post("/api/auth/login",{username:"alice",password:"new long secure pass 67228"}),env));
 assert.equal(staffRelogin.json.mustReset,false);
 const badOrigin=await read(await worker.fetch(post("/api/admin/users",{username:"mallory",password:"long temporary pass 56282"},{...headers,"Origin":"https://evil.example","X-CSRF-Token":profile.json.csrf}),env));
 assert.equal(badOrigin.status,403);
 const out=await read(await worker.fetch(post("/api/auth/logout",{},{...headers,"X-CSRF-Token":profile.json.csrf}),env));
 assert.equal(out.status,200);assert.equal((await worker.fetch(get("/api/auth/me",headers),env)).status,401);
});

test("Cloudflare-compatible password KDF rejects PBKDF2 iterations above runtime ceiling",async()=>{
 const raw="Secure test passphrase 56384719";
 const hash=await hashPassword(raw);
 assert.ok(hash.startsWith("pbkdf2_sha256$100000$"));
 assert.equal(await verifyPassword(raw,hash),true);
 assert.equal(await verifyPassword(raw,hash.replace("$100000$","$310000$")),false);
});
