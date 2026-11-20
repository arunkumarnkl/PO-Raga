import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {sha256Hex} from "../auth.mjs";
import worker from "../worker.mjs";

const origin="https://ragasaan.example",root="/api/admin/email-config",callback=root+"/google/callback";
const gmail="personal.fixture@gmail.com",recipient="mail-test@ragasaan.com",outlook="ops-test@ragasaan.com";
const googleScope="https://www.googleapis.com/auth/gmail.send";
const sentToken="synthetic-refresh-token";
const now=()=>Math.floor(Date.now()/1000);
const sessionToken=user=>user+"-login-"+"A".repeat(43);
const csrf=user=>user+"-csrf-"+"B".repeat(43);
async function fixture(more={}){
 const sql=new DatabaseSync(":memory:");
 sql.exec("PRAGMA foreign_keys=ON");
 for(const f of fs.readdirSync(new URL("../migrations/",import.meta.url)).sort())if(f.endsWith(".sql"))
  sql.exec(fs.readFileSync(new URL("../migrations/"+f,import.meta.url),"utf8"));
 const DB={
  prepare(query){
   const stmt=sql.prepare(query);
   const build=args=>({bind(...values){return build(values);},first:async()=>stmt.get(...args)??null,
    all:async()=>({results:stmt.all(...args)}),run:async()=>({meta:{changes:Number(stmt.run(...args).changes)}})});
   return build([]);
  },
  async batch(statements){
   sql.exec("BEGIN");
   try{const out=[];for(const s of statements)out.push(await s.run());sql.exec("COMMIT");return out;}
   catch(e){sql.exec("ROLLBACK");throw e;}
  }
 };
 for(const [id,role] of [["ops","Admin"],["planner","Standard user"]]){
  sql.prepare("INSERT INTO auth_users(id,username,password_hash,role,must_reset,created_at) VALUES(?,?,?,?,0,?)").run(id,id,"fixture",role,now());
  sql.prepare("INSERT INTO auth_sessions VALUES(?,?,?,?,?)").run(await sha256Hex(sessionToken(id)),id,csrf(id),now()+3600,now());
 }
 const request=(path,{user="ops",data,headers={}}={})=>worker.fetch(new Request(origin+path,{
  method:data===undefined?"GET":"POST",headers:{
   ...(user?{Cookie:"ragasaan_session="+sessionToken(user)}:{}),
   ...(data===undefined?{}:{Origin:origin,"Content-Type":"application/json","X-CSRF-Token":csrf(user)}),...headers
  },...(data===undefined?{}:{body:JSON.stringify(data)})
 }),{DB,...more});
 return {request,sql};
}
const settings=revision=>({revision,gmailAddress:gmail,outlookAddress:outlook,internalTo:recipient});
const errorOf=async r=>(await r.json()).error;
const graph={MS_GRAPH_TENANT_ID:"tenant-demo",MS_GRAPH_CLIENT_ID:"client-demo",MS_GRAPH_CLIENT_SECRET:"secret-fixture"};
const google={GMAIL_OAUTH_CLIENT_ID:"gmail-client-fixture",GMAIL_OAUTH_CLIENT_SECRET:"gmail-secret-fixture",GMAIL_TOKEN_KEY:"fixture-only-crypto-key-of-at-least-32-characters"};
const tokenResponse=()=>Response.json({scope:"openid email "+googleScope,access_token:"fake-access",refresh_token:sentToken});

test("Email Configuration is Admin-only, rejects external test recipients and does not change live routing",async()=>{
 const {request,sql}=await fixture();
 try{
  assert.equal((await request(root,{user:""})).status,401);
  assert.equal((await request(root,{user:"planner"})).status,403);
  assert.equal(await errorOf(await request(root,{data:settings(0),headers:{"X-CSRF-Token":"wrong"}})),"CSRF_CHECK_FAILED");
  assert.equal(await errorOf(await request(root,{data:{...settings(0),internalTo:"supplier@example.test"}})),"INVALID_EMAIL_ACCOUNT");
  assert.equal(await errorOf(await request(root,{data:{...settings(0),internalTo:recipient+", supplier@example.test"}})),"INVALID_EMAIL_ACCOUNT");
  const data=await (await request(root,{data:settings(0)})).json();
  assert.deepEqual(data,{ok:true,gmailAddress:gmail,outlookAddress:outlook,internalTo:recipient,revision:1,gmailSetup:false,gmailConnected:false,
   outlookSetup:false,googleRedirectUri:origin+callback});
  assert.equal(await errorOf(await request(root,{data:settings(0)})),"REVISION_CONFLICT");
  assert.equal(await errorOf(await request(root+"/google/start",{data:{revision:1}})),"GMAIL_SETUP_REQUIRED");
  for(const provider of ["gmail","outlook"])
   assert.equal(await errorOf(await request(root+"/test",{data:{revision:1,provider}})),"MAILBOX_CONNECTION_REQUIRED");
  assert.deepEqual(await (await request("/api/po/email-routing")).json(),{
   ok:true,staffingFrom:"eventsteam4@ragasaan.com",staffingCc:"staffing@ragasaan.com",poFrom:"kumar@ragasaan.com",gmailSender:"",directMail:false
  });
 }finally{sql.close();}
});

test("Gmail verification checks browser, session, consent and account, then sends only the saved internal test",async t=>{
 const {request,sql}=await fixture(google);
 const calls=[];let identity=gmail,scopeAllowed=true;
 t.mock.method(globalThis,"fetch",async(url,opts)=>{
  calls.push({url,opts});
  if(url==="https://oauth2.googleapis.com/token"){
   if(opts.body.get("grant_type")==="authorization_code"){
    assert.equal(opts.body.get("redirect_uri"),origin+callback);
    assert.match(opts.body.get("code_verifier"),/^[A-Za-z0-9_-]{43}$/);
    return scopeAllowed?tokenResponse():Response.json({access_token:"fake-access",refresh_token:sentToken,scope:"openid email"});
   }
   assert.equal(opts.body.get("refresh_token"),sentToken);
   return Response.json({access_token:"refreshed-token"});
  }
  if(url==="https://openidconnect.googleapis.com/v1/userinfo")return Response.json({email:identity,email_verified:true});
  if(url==="https://oauth2.googleapis.com/revoke"){
   assert.equal(opts.body.get("token"),sentToken);
   return new Response(null,{status:200});
  }
  if(url==="https://gmail.googleapis.com/gmail/v1/users/me/messages/send")return Response.json({id:"message-fixture"});
  throw Error("Unexpected provider request: "+url);
 });
 try{
  assert.equal((await request(root,{data:settings(0)})).status,200);
  const start=async()=>{
   const response=await request(root+"/google/start",{data:{revision:1}});
   assert.equal(response.status,200);
   const header=response.headers.get("Set-Cookie");
   assert.match(header,/HttpOnly; Secure; SameSite=Lax/);
   const url=new URL((await response.json()).url);
   assert.equal(url.hostname,"accounts.google.com");
   assert.equal(url.searchParams.get("code_challenge_method"),"S256");
   assert.equal(url.searchParams.get("login_hint"),gmail);
   assert.equal(url.searchParams.get("scope"),"openid email "+googleScope);
   assert.equal(url.searchParams.get("access_type"),"offline");
   return {path:callback+"?state="+url.searchParams.get("state")+"&code=synthetic-code",cookie:header.split(";")[0]};
  };
  const complete=(started,cookie=started.cookie)=>request(started.path,{user:"",headers:{Cookie:cookie}});
  let begun=await start();
  let result=await complete(begun,"ragasaan_google_link="+"Z".repeat(43));
  assert.equal(result.status,303);
  assert.match(result.headers.get("Location"),/gmail=restart$/);
  assert.equal(calls.length,0,"Invalid browser binding makes no provider request");
  sql.prepare("UPDATE auth_sessions SET expires_at=? WHERE user_id='ops'").run(now()-1);
  assert.match((await complete(begun)).headers.get("Location"),/gmail=restart$/);
  assert.equal(calls.length,0,"An expired Admin session makes no provider request");
  sql.prepare("UPDATE auth_sessions SET expires_at=? WHERE user_id='ops'").run(now()+3600);
  scopeAllowed=false;
  assert.match((await complete(begun)).headers.get("Location"),/gmail=permission$/);
  begun=await start();scopeAllowed=true;identity="other@gmail.com";
  assert.match((await complete(begun)).headers.get("Location"),/gmail=wrong-account$/);
  begun=await start();identity=gmail;
  assert.match((await complete(begun)).headers.get("Location"),/gmail=connected$/);
  assert.match((await complete(begun)).headers.get("Location"),/gmail=restart$/,"OAuth state is single-use");
  const stored=sql.prepare("SELECT gmail_refresh_sealed FROM po_email_accounts WHERE singleton=1").get().gmail_refresh_sealed;
  assert.match(stored,/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  assert.ok(!stored.includes(sentToken));
  const response=await request(root);
  const configText=await response.text(),info=JSON.parse(configText);
  assert.equal(info.gmailConnected,true);
  for(const value of [sentToken,stored,google.GMAIL_TOKEN_KEY,google.GMAIL_OAUTH_CLIENT_SECRET])assert.ok(!configText.includes(value));
  assert.equal(info.revision,2);
  const sample={revision:2,provider:"gmail",to:"not-authorized@example.test",subject:"Untrusted",sender:"not-authorized@gmail.com"};
  const testResult=await request(root+"/test",{data:sample});
  assert.deepEqual(await testResult.json(),{ok:true,submitted:true,sender:gmail,to:recipient});
  assert.equal(await errorOf(await request(root+"/test",{data:sample})),"MAIL_TEST_WAIT_OR_REFRESH");
  const outgoing=calls.filter(x=>x.url.endsWith("/messages/send"));
  assert.equal(outgoing.length,1);
  const decoded=Buffer.from(JSON.parse(outgoing[0].opts.body).raw,"base64url").toString("utf8");
  assert.match(decoded,/^From: personal\.fixture@gmail\.com\r\nTo: mail-test@ragasaan\.com\r\nSubject: Ragasaan Planning email connection test/);
  assert.doesNotMatch(decoded,/not-authorized|Untrusted/);
  assert.equal((await (await request("/api/po/email-routing",{user:"planner"})).json()).gmailSender,gmail);
  const db=await request("/api/planning/cclg",{data:{title:"Example Dinner",venue:"Example Hall",date:"2026-11-28",sessions:[{name:"Dinner",pax:50}],
   cclg:{lines:{C102:{source:"Fixture Supplier",autoRoute:true}},deliveries:[{id:"C102",name:"Dinner plates",hall:"Main Hall",source:"Fixture Supplier",qty:50,order:50,pack:1}]}}});
  assert.equal(db.status,201);
  const {id}=await db.json();
  sql.prepare("INSERT INTO po_master_snapshots(dataset,payload,row_count,imported_at) VALUES('vendor_data',?,1,'2026-11-20')").run(JSON.stringify([
   ["id","vendor_name","mail_group"],[1,"Fixture Supplier","supplier@example.test"]
  ]));
  const mailPath="/api/planning/cclg/"+id+"/mail",reviewInput={kind:"cclg",action:"review",eventIds:[id]};
  const reviewed=await (await request(mailPath,{data:reviewInput})).json();
  assert.equal(reviewed.directMail,true);
  const [po]=reviewed.drafts;
  assert.equal(po.from,gmail);
  assert.equal(po.replyTo,"kumar@ragasaan.com");
  assert.match(po.body,/Dinner plates · Main Hall · 50 units/);
  const sendInput={...reviewInput,action:"send",recipientId:po.id,reviewKey:po.reviewKey};
  assert.deepEqual(await (await request(mailPath,{data:sendInput})).json(),{ok:true,submitted:true});
  assert.equal(await errorOf(await request(mailPath,{data:sendInput})),"PO_ALREADY_SUBMITTED_OR_PENDING");
  const messages=calls.filter(x=>x.url.endsWith("/messages/send"));
  assert.equal(messages.length,2);
  const raw=Buffer.from(JSON.parse(messages[1].opts.body).raw,"base64url").toString("utf8");
  assert.match(raw,/From: personal\.fixture@gmail\.com\r\nTo: supplier@example\.test\r\nReply-To: kumar@ragasaan\.com/);
  assert.doesNotMatch(raw,/attachment|multipart/i);
  const [,mimeBody]=raw.split("\r\n\r\n");
  assert.match(Buffer.from(mimeBody,"base64").toString("utf8"),/Dinner plates · Main Hall · 50 units/);
  assert.equal((await (await request(root+"/google/disconnect",{data:{revision:2}})).json()).gmailConnected,false);
  assert.equal(sql.prepare("SELECT gmail_refresh_sealed FROM po_email_accounts").get().gmail_refresh_sealed,null);
 }finally{sql.close();}
});

test("Microsoft 365 internal test uses the staged account and approved inbox, without enabling live sending",async t=>{
 const {request,sql}=await fixture(graph);const submissions=[];
 t.mock.method(globalThis,"fetch",async(url,opts)=>{
  if(url.startsWith("https://login.microsoftonline.com/")){
   assert.equal(opts.body.get("grant_type"),"client_credentials");return Response.json({access_token:"outlook-fixture"});
  }
  assert.equal(url,"https://graph.microsoft.com/v1.0/users/ops-test%40ragasaan.com/sendMail");
  submissions.push(JSON.parse(opts.body));return new Response(null,{status:202});
 });
 try{
  const settingsResponse=await (await request(root,{data:settings(0)})).json();
  assert.equal(settingsResponse.outlookSetup,true);
  const r=await (await request(root+"/test",{data:{revision:settingsResponse.revision,provider:"outlook",to:"external@example.test"}})).json();
  assert.deepEqual(r,{ok:true,submitted:true,sender:outlook,to:recipient});
  assert.deepEqual(submissions[0].message.toRecipients,[{emailAddress:{address:recipient}}]);
  assert.equal(submissions[0].message.ccRecipients,undefined);
  assert.equal(submissions.length,1);
  const live=await (await request("/api/po/email-routing")).json();
  assert.equal(live.directMail,false);
  assert.equal(live.gmailSender,"");
  assert.equal(live.poFrom,"kumar@ragasaan.com");
  assert.equal(live.staffingFrom,"eventsteam4@ragasaan.com");
 }finally{sql.close();}
});


test("Only Admins can edit live Gmail reply routing and email templates",async()=>{
 const {request,sql}=await fixture(),path="/api/po/email-templates",routing="/api/po/email-routing";
 try{
  assert.equal((await request(path,{user:""})).status,401);
  assert.equal((await request(path,{user:"planner"})).status,403);
  const {templates}=await (await request(path)).json();
  assert.equal((await request(path,{data:{...templates,poBody:"No order details"}})).status,422);
  const data={...templates,poBody:"Review requested\n\n{{details}}"};
  assert.equal((await request(path,{data,headers:{"X-CSRF-Token":"invalid"}})).status,403);
  assert.equal((await request(path,{user:"planner",data})).status,403);
  assert.equal((await request(path,{data})).status,200);
  assert.deepEqual((await (await request(path)).json()).templates,data);
  const changes={poFrom:"purchasing@ragasaan.com",staffingFrom:"eventsteam4@ragasaan.com",staffingCc:"staffing@ragasaan.com"};
  assert.equal((await request(routing,{user:"planner",data:changes})).status,403);
  assert.equal((await request(routing,{data:{...changes,poFrom:"outsider@example.test"}})).status,422);
  assert.equal((await request(routing,{data:changes})).status,200);
  assert.equal((await (await request(routing,{user:"planner"})).json()).poFrom,changes.poFrom);
 }finally{sql.close();}
});
