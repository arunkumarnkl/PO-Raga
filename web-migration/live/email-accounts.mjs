import {cookieValue,randomToken,sha256Hex} from "./auth.mjs";
import {readHandoverSettings,writeHandoverSettings} from "./event-handover-email.mjs";
import {graphAccessToken,mailConfigured,normalizeEmailList,postGraphMail} from "./email-routing.mjs";

const root="/api/admin/email-config",callbackPath=root+"/google/callback",cookieName="ragasaan_google_link";
const googleSend="https://www.googleapis.com/auth/gmail.send";
const alphabet=/^[a-zA-Z0-9_-]{43}$/;
const cookiePrefix=cookieName+"=";
const googleCookie=(value,ttl)=>cookiePrefix+value+"; Path="+callbackPath+"; HttpOnly; Secure; SameSite=Lax; Max-Age="+ttl;
const text=new TextEncoder(),decode=new TextDecoder();
const base64=bytes=>{
 let binary="";
 for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(binary);
};
const b64=bytes=>base64(bytes).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const un64=value=>Uint8Array.from(atob(value.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
const unix=()=>Math.floor(Date.now()/1000);
const setup=env=>Boolean(env.GMAIL_OAUTH_CLIENT_ID&&env.GMAIL_OAUTH_CLIENT_SECRET&&String(env.GMAIL_TOKEN_KEY||"").length>=32);
const redirectUri=request=>new URL(callbackPath,request.url).href;
const config=db=>db.prepare("SELECT gmail_address,outlook_address,internal_to,gmail_refresh_sealed,revision FROM po_email_accounts WHERE singleton=1").first();
const error=(code,status=422)=>Object.assign(Error(code),{status});
function address(value,domain){
 if(typeof value!=="string")return null;
 if(!value.trim())return "";
 const normalized=normalizeEmailList(value)?.toLowerCase();
 return normalized&&!/[;,]/.test(value)&&normalized.endsWith("@"+domain)?normalized:null;
}
function publicConfig(env,record,request){
 return {ok:true,gmailAddress:record.gmail_address,outlookAddress:record.outlook_address,internalTo:record.internal_to,
  revision:record.revision,gmailSetup:setup(env),gmailConnected:setup(env)&&!!record.gmail_refresh_sealed,
  outlookSetup:mailConfigured(env),googleRedirectUri:redirectUri(request)};
}
const tokenKey=async env=>crypto.subtle.importKey("raw",await crypto.subtle.digest("SHA-256",text.encode("ragasaan gmail token v1\n"+env.GMAIL_TOKEN_KEY)),
 {name:"AES-GCM"},false,["encrypt","decrypt"]);
async function seal(env,mailbox,token){
 const iv=crypto.getRandomValues(new Uint8Array(12)),data=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:text.encode(mailbox)},await tokenKey(env),text.encode(token));
 return b64(iv)+"."+b64(new Uint8Array(data));
}
async function unseal(env,mailbox,sealed){
 try{
  const [iv,data]=sealed.split(".");
  return decode.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:un64(iv),additionalData:text.encode(mailbox)},await tokenKey(env),un64(data)));
 }catch{throw error("GMAIL_RECONNECT_REQUIRED",409);}
}
async function googleToken(env,params){
 const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",redirect:"error",body:new URLSearchParams({
  client_id:env.GMAIL_OAUTH_CLIENT_ID,client_secret:env.GMAIL_OAUTH_CLIENT_SECRET,...params
 })});
 if(!response.ok)throw error("GMAIL_RECONNECT_REQUIRED",409);
 const token=await response.json();
 if(!token.access_token)throw error("GMAIL_RECONNECT_REQUIRED",409);
 return token;
}
export async function googleMailCallback(request,env){
 const response=status=>new Response(null,{status:303,headers:{
  "Location":"/?workspace=admin&section=email&gmail="+status,"Set-Cookie":googleCookie("",0),
  "Cache-Control":"no-store, private","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY"
 }});
 const query=new URL(request.url).searchParams,state=query.get("state")||"",browser=cookieValue(request.headers.get("Cookie"),cookieName);
 if(!setup(env)||!alphabet.test(state)||!alphabet.test(browser))return response("restart");
 const auth=await env.DB.prepare(`DELETE FROM po_email_google_state
  WHERE state_hash=? AND browser_hash=? AND expires_at>?
    AND EXISTS (SELECT 1 FROM auth_sessions s JOIN auth_users u ON s.user_id=u.id
      WHERE s.token_hash=po_email_google_state.session_hash AND s.expires_at>? AND u.role='Admin' AND u.must_reset=0
       AND NOT EXISTS (SELECT 1 FROM auth_user_deletions d WHERE d.user_id=u.id))
  RETURNING verifier,config_revision,session_hash`).bind(await sha256Hex(state),await sha256Hex(browser),unix(),unix()).first();
 if(!auth)return response("restart");
 const code=query.get("code");
 if(!code||code.length>4096||query.has("error"))return response("cancelled");
 const before=await config(env.DB);
 if(!before.gmail_address||auth.config_revision!==before.revision)return response("restart");
 try{
  const token=await googleToken(env,{grant_type:"authorization_code",code,code_verifier:auth.verifier,redirect_uri:redirectUri(request)});
  if(typeof token.refresh_token!=="string"||!token.refresh_token||token.refresh_token.length>4096||
     !String(token.scope||"").split(/\s+/).includes(googleSend))return response("permission");
  const info=await fetch("https://openidconnect.googleapis.com/v1/userinfo",{redirect:"error",headers:{Authorization:"Bearer "+token.access_token}});
  if(!info.ok)return response("failed");
  const identity=await info.json();
  if(identity.email_verified!==true||address(identity.email,"gmail.com")!==before.gmail_address)return response("wrong-account");
  const sealed=await seal(env,before.gmail_address,token.refresh_token);
  const saved=await env.DB.prepare(`UPDATE po_email_accounts SET gmail_refresh_sealed=?,revision=revision+1 WHERE singleton=1 AND revision=?
   AND EXISTS (SELECT 1 FROM auth_sessions s JOIN auth_users u ON s.user_id=u.id
      WHERE s.token_hash=? AND s.expires_at>? AND u.role='Admin' AND u.must_reset=0
       AND NOT EXISTS (SELECT 1 FROM auth_user_deletions d WHERE d.user_id=u.id))`)
   .bind(sealed,before.revision,auth.session_hash,unix()).run();
  return response(saved.meta?.changes===1?"connected":"restart");
 }catch{return response("failed");}
}
export async function emailAccountRoute(request,env,session,{json,body,audit}){
 const db=env.DB,path=new URL(request.url).pathname;
 if(path===root+"/handover"){
  if(request.method==="GET")return json({ok:true,...await readHandoverSettings(db)});
  if(request.method!=="POST")throw error("METHOD_NOT_ALLOWED",405);
  let result;try{result=await writeHandoverSettings(db,await body(request),session.id);}catch(e){if(/^(INVALID_HANDOVER|INTERNAL_HANDOVER)/.test(e.message))throw error(e.message,422);throw e;}
  if(!result)throw error("REVISION_CONFLICT",409);
  return json({ok:true,...result});
 }
 const row=await config(db);
 if(!row)throw error("EMAIL_CONFIGURATION_UNAVAILABLE",503);
 if(path===root&&request.method==="GET")return json(publicConfig(env,row,request));
 if(request.method!=="POST")throw error("METHOD_NOT_ALLOWED",405);
 const input=await body(request);
 if(!Number.isInteger(input.revision)||input.revision!==row.revision)throw error("REVISION_CONFLICT",409);
 if(path===root){
  const gmail=address(input.gmailAddress,"gmail.com"),outlook=address(input.outlookAddress,"ragasaan.com"),recipient=address(input.internalTo,"ragasaan.com");
  if(gmail===null||outlook===null||recipient===null)throw error("INVALID_EMAIL_ACCOUNT");
  const saved=await db.prepare(`UPDATE po_email_accounts SET gmail_address=?,outlook_address=?,internal_to=?,
   gmail_refresh_sealed=CASE WHEN gmail_address=? THEN gmail_refresh_sealed ELSE NULL END,revision=revision+1 WHERE singleton=1 AND revision=?`)
   .bind(gmail,outlook,recipient,gmail,row.revision).run();
  if(!saved.meta?.changes)throw error("REVISION_CONFLICT",409);
  await audit(db,session.id,"mail_accounts_updated");
  return json(publicConfig(env,await config(db),request));
 }
 if(path===root+"/google/start"){
  if(!setup(env)||!row.gmail_address)throw error("GMAIL_SETUP_REQUIRED",409);
  const state=randomToken(),browser=randomToken(),verifier=randomToken(),stamp=unix();
  await db.batch([
   db.prepare("DELETE FROM po_email_google_state WHERE expires_at<=? OR session_hash=?").bind(stamp,session.token_hash),
   db.prepare("INSERT INTO po_email_google_state (state_hash,browser_hash,verifier,session_hash,config_revision,expires_at) VALUES (?,?,?,?,?,?)")
    .bind(await sha256Hex(state),await sha256Hex(browser),verifier,session.token_hash,row.revision,stamp+600)
  ]);
  const url=new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search=new URLSearchParams({
   client_id:env.GMAIL_OAUTH_CLIENT_ID,redirect_uri:redirectUri(request),response_type:"code",scope:"openid email "+googleSend,
   access_type:"offline",prompt:"consent select_account",state,login_hint:row.gmail_address,code_challenge_method:"S256",
   code_challenge:b64(new Uint8Array(await crypto.subtle.digest("SHA-256",text.encode(verifier))))
  });
  return json({ok:true,url:url.href},200,{"Set-Cookie":googleCookie(browser,600)});
 }
 if(path===root+"/google/disconnect"){
  const cleared=await db.prepare("UPDATE po_email_accounts SET gmail_refresh_sealed=NULL,revision=revision+1 WHERE singleton=1 AND revision=?")
   .bind(row.revision).run();
  if(!cleared.meta?.changes)throw error("REVISION_CONFLICT",409);
  await audit(db,session.id,"gmail_disconnected");
  // The app can no longer use the local grant even if provider revocation fails.
  if(row.gmail_refresh_sealed&&setup(env)){
   try{const token=await unseal(env,row.gmail_address,row.gmail_refresh_sealed);
    await fetch("https://oauth2.googleapis.com/revoke",{method:"POST",redirect:"error",body:new URLSearchParams({token})});
   }catch{/* Google access can also be revoked in the account's security settings. */}
  }
  return json(publicConfig(env,await config(db),request));
 }
 if(path!==root+"/test")throw error("NOT_FOUND",404);
 const to=address(row.internal_to,"ragasaan.com"),provider=input.provider;
 if(!to)throw error("INTERNAL_RECIPIENT_REQUIRED");
 if(provider!=="gmail"&&provider!=="outlook")throw error("INVALID_EMAIL_PROVIDER");
 const sender=provider==="gmail"?address(row.gmail_address,"gmail.com"):address(row.outlook_address,"ragasaan.com");
 if(!sender||provider==="gmail"&&(!setup(env)||!row.gmail_refresh_sealed)||provider==="outlook"&&!mailConfigured(env))
  throw error("MAILBOX_CONNECTION_REQUIRED",409);
 const stamp=unix();
 const locked=await db.prepare("UPDATE po_email_accounts SET last_test_at=? WHERE singleton=1 AND revision=? AND last_test_at<=?")
  .bind(stamp,row.revision,stamp-60).run();
 if(!locked.meta?.changes)throw error("MAIL_TEST_WAIT_OR_REFRESH",409);
 const subject="Ragasaan Planning email connection test",message="This internal test verifies the sender setup. No agency or supplier was contacted.";
 try{
  if(provider==="gmail"){
   const refresh_token=await unseal(env,sender,row.gmail_refresh_sealed);
   const token=await googleToken(env,{grant_type:"refresh_token",refresh_token});
   const raw=b64(text.encode(["From: "+sender,"To: "+to,"Subject: "+subject,
    "MIME-Version: 1.0","Content-Type: text/plain; charset=UTF-8","",message,""].join("\r\n")));
   const sent=await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send",{method:"POST",redirect:"error",
    headers:{Authorization:"Bearer "+token.access_token,"Content-Type":"application/json"},body:JSON.stringify({raw})});
   if(!sent.ok)throw error("GMAIL_TEST_REJECTED",409);
  }else{
   const token=await graphAccessToken(env);
   const sent=await postGraphMail(token,sender,{subject,body:{contentType:"Text",content:message},toRecipients:[{emailAddress:{address:to}}]});
   if(sent.status!==202)throw error("OUTLOOK_TEST_REJECTED_CHECK_IT_APPROVAL",409);
  }
 }catch(e){throw e.status?e:error("MAIL_TEST_STATUS_UNKNOWN_CHECK_INBOX",409);}
 await audit(db,session.id,"mail_internal_test_submitted:"+provider);
 return json({ok:true,submitted:true,sender,to});
}

async function connectedAccount(env){
 if(!env.DB||!setup(env))return null;
 const row=await config(env.DB);
 return row?.gmail_refresh_sealed&&address(row.gmail_address,"gmail.com")?row:null;
}
export async function connectedGmailSender(env){
 return (await connectedAccount(env))?.gmail_address||"";
}
function encodedSubject(subject){
 const parts=[];let chunk="";
 for(const ch of subject.replace(/[\r\n]/g," ")){
  if(text.encode(chunk+ch).length>42){parts.push(chunk);chunk="";}
  chunk+=ch;
 }
 if(chunk)parts.push(chunk);
 return parts.map(part=>"=?UTF-8?B?"+base64(text.encode(part))+"?=").join("\r\n ");
}
export async function sendConnectedGmail(env,{to,cc,replyTo,subject,body,htmlBody,attachments,expectedSender}){
 const row=await connectedAccount(env);
 if(!row)throw error("MAILBOX_CONNECTION_REQUIRED",409);
 const sender=row.gmail_address;
 if(expectedSender&&sender!==expectedSender)throw error("MAIL_RECIPIENTS_CHANGED_REFRESH",409);
 const recipients=normalizeEmailList(to),copies=cc?normalizeEmailList(cc):"",reply=replyTo?normalizeEmailList(replyTo):"";
 if(!recipients||(cc&&!copies)||(replyTo&&!reply))throw error("INVALID_MAIL_ROUTE");
 const refresh_token=await unseal(env,sender,row.gmail_refresh_sealed);
 const token=await googleToken(env,{grant_type:"refresh_token",refresh_token});
 const header=["From: "+sender,"To: "+recipients,...(copies?["Cc: "+copies]:[]),...(reply?["Reply-To: "+reply]:[]),"Subject: "+encodedSubject(subject),"MIME-Version: 1.0"];
 const lines=value=>value.match(/.{1,76}/g)?.join("\r\n")||"";
 const encode=value=>lines(base64(text.encode(value.replace(/\r?\n/g,"\r\n"))));
 let mime;
 if(htmlBody!==undefined||attachments!==undefined){
  if(typeof htmlBody!=="string"||htmlBody.length>1000000||!Array.isArray(attachments)||attachments.length!==1||
   attachments.some(a=>!((a.contentType==="application/pdf"&&/^Ragasaan-Staffing-[a-zA-Z0-9_-]+\.pdf$/.test(a.name))||(a.contentType==="application/vnd.openxmlformats-officedocument.wordprocessingml.document"&&/^Ragasaan-Venue-Prep-r[1-9][0-9]*\.docx$/.test(a.name)))||typeof a.contentBytes!=="string"||a.contentBytes.length>2000000||!/^[A-Za-z0-9+/]+={0,2}$/.test(a.contentBytes)))throw error("INVALID_MAIL_ROUTE");
  const mixed="raga-mixed-"+crypto.randomUUID(),alt="raga-alt-"+crypto.randomUUID(),attachment=attachments[0];
  mime=[...header,'Content-Type: multipart/mixed; boundary="'+mixed+'"',"","--"+mixed,'Content-Type: multipart/alternative; boundary="'+alt+'"',"",
   "--"+alt,"Content-Type: text/plain; charset=UTF-8","Content-Transfer-Encoding: base64","",encode(body),
   "--"+alt,"Content-Type: text/html; charset=UTF-8","Content-Transfer-Encoding: base64","",encode(htmlBody),"--"+alt+"--",
   "--"+mixed,'Content-Type: '+attachment.contentType+'; name="'+attachment.name+'"','Content-Disposition: attachment; filename="'+attachment.name+'"',"Content-Transfer-Encoding: base64","",lines(attachment.contentBytes),"--"+mixed+"--",""];
 }else mime=[...header,"Content-Type: text/plain; charset=UTF-8","Content-Transfer-Encoding: base64","",encode(body),""];
 const raw=b64(text.encode(mime.join("\r\n")));
 const response=await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send",{
  method:"POST",redirect:"error",headers:{Authorization:"Bearer "+token.access_token,"Content-Type":"application/json"},
  body:JSON.stringify({raw})});
 if(!response.ok)throw error("GMAIL_SEND_REJECTED_CHECK_SENT_ITEMS",409);
 return sender;
}
