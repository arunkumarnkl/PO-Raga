// REVIEW-ONLY SECURITY WORKER REFERENCE — DO NOT DIRECTLY DEPLOY.
// Based on earlier approved release in Library; compare against CURRENT deployed Worker first.
// Only event-list timestamps/sort were changed; Admin security release compatibility remains unverified.
/* Ragasaan Security API v1 — Cloudflare Worker + D1.
   Deploy ONLY to ragasaan-security-api (not ragasaan-allergen-sync).
   Required D1 binding: DB; secret: BOOTSTRAP_SECRET; variable: ALLOWED_ORIGIN.
   Existing menu UI is NOT connected by deploying this Worker alone.
*/
const enc = new TextEncoder();
const MAX_JSON = 750_000;
const TOKEN_TTL_HOURS = 8;
const ITERATIONS = 100000; // Cloudflare Workers WebCrypto PBKDF2 maximum
const corsMethods = 'GET, POST, PUT, DELETE, OPTIONS';
const STYLE_FORMATS=new Set(['a4','a4-live','half-a4','a8-grid','foldtags-grid','a6-grid','canape-grid']);
const CLIENT_PRINT_FORMATS=['a4','a6-grid','a4-live','half-a4'];

const FONT_OPTIONS=new Set(['font-serif','font-cormorant','font-script','font-montserrat','font-sans']);
const BORDER_OPTIONS=new Set(['none','solid','double','dashed','dotted']);
const MOTIF_OPTIONS=new Set(['none','fine-line','corner-flourish','art-deco','botanical']);
const SAFE_STYLE_FIELDS=new Set(['aiBorderImage','titleFont','bodyFont','textColor','accentColor','bgColor','borderColor','borderStyle','borderWidth','titleFontSize','dishNameFontSize','descFontSize','allergenFontSize','borderOutsetCm','frameMotif']);
function reply(payload, status=200, headers={}) {
  return new Response(JSON.stringify(payload), {status, headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
}
function error(message,status=400){return reply({error:message},status);}
function hex(bytes){return Array.from(bytes, b=>b.toString(16).padStart(2,'0')).join('');}
function rand(){return hex(crypto.getRandomValues(new Uint8Array(32)));}
function id(){return crypto.randomUUID();}
async function sha(s){return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))));}
async function hashPassword(password,salt,iterations=ITERATIONS){
  const k=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
  return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations},k,256)));
}
function constantEq(a,b){
  const x=enc.encode(a||''),y=enc.encode(b||'');let mismatch=x.length^y.length;
  const n=Math.max(x.length,y.length);
  for(let i=0;i<n;i++)mismatch|=(x[i]||0)^(y[i]||0);
  return mismatch===0;
}
function isoAfterHours(n){return new Date(Date.now()+n*3600000).toISOString();}
function parsedJson(text,fallback={}){try{return JSON.parse(text??'');}catch{return fallback;}}
function cleanString(s,limit=160){return String(s??'').trim().slice(0,limit);}
function validEmail(s){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)&&s.length<=254;}
async function jsonBody(request){
  if(Number(request.headers.get('content-length'))>MAX_JSON)throw Error('Request too large');
  const raw=await request.text();if(raw.length>MAX_JSON)throw Error('Request too large');
  return JSON.parse(raw);
}
function requestCors(request,env){
  const origin=request.headers.get('Origin');
  const configured=String(env.ALLOWED_ORIGIN||'').trim().replace(/\/$/,'');
  if(!configured||!configured.startsWith('https://')) return {invalid:true};
  if(origin&&origin!==configured) return {forbidden:true};
  return {headers:origin?{'Access-Control-Allow-Origin':configured,'Vary':'Origin'}:{}};
}
async function audit(env,action,who=null,eventId=null,meta={}){
  // Database audit_log was created manually with actor_role, action, target_type, target_id, details_json.
  try{await env.DB.prepare(`INSERT INTO audit_log (id,event_id,actor_user_id,actor_role,action,target_type,target_id,details_json)
    VALUES (?,?,?,?,?,?,?,?)`).bind(id(),eventId,who?.id??null,who?.role||'client',action,meta.target_type||null,meta.target_id||null,JSON.stringify(meta)).run();}
  catch(e){console.error('Audit unavailable',e.message);}
}
async function actor(request,env){
  const m=(request.headers.get('Authorization')||'').match(/^Bearer\s+([a-f0-9]{64})$/i);
  if(!m)return null;
  const hashed=await sha(m[1]);
  return await env.DB.prepare(`SELECT u.id,u.email,u.display_name,u.role,u.active,s.id AS session_id
    FROM auth_sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at > ? AND u.active=1`).bind(hashed,new Date().toISOString()).first();
}
function authorized(who,roles){return who&&roles.includes(who.role);}
async function canEditEvent(env,who,eventId){
  const event=await env.DB.prepare('SELECT * FROM events WHERE id=?').bind(eventId).first();
  if(!event)return null;
  if(event.status==='archived')return null;
  if(authorized(who,['admin','planner']))return event;
  return false;
}
function publicEvent(event){
  return {id:event.id,name:event.name,eventDate:event.event_date,venue:event.venue,partyNo:event.party_no,
    plannerUserId:event.planner_user_id,createdBy:event.created_by,status:event.status,createdAt:event.created_at,updatedAt:event.updated_at,
    clientDesignUpdatedAt:parsedJson(event.event_json,{})?.clientDesignUpdatedAt||null,
    clientDesignPendingReview:parsedJson(event.event_json,{})?.clientDesignPendingReview===true,
    eventData:parsedJson(event.event_json,{})};
}
function clientEvent(event){
  const e=parsedJson(event.event_json,{});
  // A deliberately minimal, read-only snapshot. Never include app settings, credentials, users, or internal notes.
  const menu=Array.isArray(e.eventRecords)?e.eventRecords:Array.isArray(e.items)?e.items:[];
  const sessions=Array.isArray(e.sessions)?e.sessions.slice(0,25).map(x=>({
    id:cleanString(x.id,90),name:cleanString(x.name,90),time:cleanString(x.time,25),
    serviceMode:cleanString(x.serviceMode,40),
    courseServices:Object.fromEntries(Object.entries(x.courseServices||{}).slice(0,20).map(([k,v])=>[cleanString(k,70),cleanString(v,40)])),
    courseTimes:Object.fromEntries(Object.entries(x.courseTimes||{}).slice(0,20).map(([k,v])=>[cleanString(k,70),cleanString(v,25)]))
  })):[];
  const ruleFmt=(key,values,fallback)=>values.includes(e.printRules?.[key])?e.printRules[key]:fallback;
  const ruleList=(key,allowed,fallback)=>Array.isArray(e.printRules?.[key])?allowed.filter(f=>e.printRules[key].includes(f)):fallback;
  const printRules={
    dinnerPlated:ruleFmt('dinnerPlated',['a4','half-a4'],'half-a4'),
    dinnerCanape:ruleList('dinnerCanape',['canape-grid','a8-grid','a6-grid'],['canape-grid','a8-grid','a6-grid']),
    selectivePlated:ruleFmt('selectivePlated',['a4','half-a4'],'half-a4'),
    selectiveBuffet:ruleFmt('selectiveBuffet',['a4','half-a4'],'a4'),
    dinnerBuffet:ruleFmt('dinnerBuffet',['a4','half-a4'],'a4'),
    liveStation:ruleFmt('liveStation',['a4-live','a4'],'a4-live'),
    a4Companions:ruleList('a4Companions',['a8-grid','canape-grid','foldtags-grid','a6-grid'],['a8-grid','canape-grid','foldtags-grid'])
  };
  return {id:event.event_id||event.id,name:event.name,eventDate:event.event_date,venue:event.venue,partyNo:event.party_no,sessions,
    printRules,designs:limitedClientDesigns(e),
    menu:menu.slice(0,500).map(item=>{
      // Clients see the final verified dietary status, never an editable field.
      const rawDietary=String(item.dietaryOverride??'').trim()!==''?item.dietaryOverride:item.dietaryType;
      const dietaryType=['vegan','vegetarian'].includes(rawDietary)?rawDietary:'none';
      return {name:cleanString(item.name,200),desc:cleanString(item.desc,450),
       sessionId:cleanString(item.sessionId,90),menuCourse:cleanString(item.menuCourse,70),
       printFormats:Array.isArray(item.printFormats)?item.printFormats.filter(x=>STYLE_FORMATS.has(x)):[],
       allergens:Array.isArray(item.allergens)?item.allergens.map(x=>cleanString(x,60)):[],
       mayContain:Array.isArray(item.mayContain)?item.mayContain.map(x=>cleanString(x,60)):[],
       dietaryType};
    })};
}
async function allowedClientFormats(env){
  try {
    const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key='client_print_formats'").first();
    if(!row)return CLIENT_PRINT_FORMATS.slice();
    const values=parsedJson(row.value_json,[]);
    return Array.isArray(values)?CLIENT_PRINT_FORMATS.filter(f=>values.includes(f)):CLIENT_PRINT_FORMATS.slice();
  }catch(err){
    // Compatibility with existing deployments until the app_settings migration is applied.
    if(/no such table/i.test(String(err.message)))return CLIENT_PRINT_FORMATS.slice();
    throw err;
  }
}
function limitedClientDesigns(eventJson){
  const raw=eventJson&&typeof eventJson.designs==='object'?eventJson.designs:{};
  const permitted=[...SAFE_STYLE_FIELDS,'menuHeading','liveTitle','tableMenuHeading',
    'logoWidth','a4LogoWidth','halfLogoWidth','halfTitleTop','halfVenueBottom',
    'showDescription','showCoupleLogo','coupleLogoWidth','noticeTitle','noticeMessage'];
  const filtered={};
  for(const format of CLIENT_PRINT_FORMATS){
    const src=raw[format];if(!src||typeof src!=='object')continue;
    const clean={};for(const key of permitted){const v=src[key];
      if(['string','number','boolean'].includes(typeof v)&&String(v).length<=(key==='aiBorderImage'?45000:650))clean[key]=v;
    }
    filtered[format]=clean;
  }
  return filtered;
}
async function getClientLink(env,token){
  if(!/^[a-f0-9]{64}$/i.test(token||''))return null;
  return env.DB.prepare(`SELECT l.id,l.event_id,l.expires_at,l.revoked_at,e.name,e.event_date,e.venue,e.party_no,e.event_json,e.status
    FROM client_links l JOIN events e ON e.id=l.event_id
    WHERE l.token_hash=? AND l.expires_at > ? AND l.revoked_at IS NULL AND e.status!='archived'`)
    .bind(await sha(token),new Date().toISOString()).first();
}
function normaliseDesign(input){
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid design');
  const allowed=new Set(['themeId','designs','brideName','groomName','coupleTitle','welcomeMessage','coupleLogo','coupleLogoWidth']);
  for(const key of Object.keys(input))if(!allowed.has(key))throw Error('Disallowed design field');
  const out={designs:{}};
  if(input.themeId!==undefined)out.themeId=cleanString(input.themeId,60);
  if(input.designs!==undefined){
    if(!input.designs||typeof input.designs!=='object'||Array.isArray(input.designs))throw Error('Invalid format designs');
    for(const [fmt,raw] of Object.entries(input.designs)){
      if(!STYLE_FORMATS.has(fmt)||!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Disallowed format');
      const d={};
      for(const [key,value] of Object.entries(raw)){
        if(!SAFE_STYLE_FIELDS.has(key))throw Error('Disallowed design setting');
        if(key==='aiBorderImage'){
          if(value!==''&&!validBorderImage(value))throw Error('Invalid AI border image');d[key]=value;
        }else if(key==='titleFont'||key==='bodyFont'){
          if(!FONT_OPTIONS.has(value))throw Error('Invalid font');d[key]=value;
        }else if(key==='borderStyle'){
          if(!BORDER_OPTIONS.has(value))throw Error('Invalid border style');d[key]=value;
        }else if(key==='frameMotif'){
          if(!MOTIF_OPTIONS.has(value))throw Error('Invalid decoration');d[key]=value;
        }else if(key.endsWith('Color')||key==='bgColor'){
          if(typeof value!=='string'||!/^#[0-9a-fA-F]{6}$/.test(value))throw Error('Invalid colour');d[key]=value;
        }else{
          const n=Number(value);if(!Number.isFinite(n))throw Error('Invalid size');
          d[key]=key==='borderWidth'?Math.max(0,Math.min(5,n)):key==='borderOutsetCm'?Math.max(.2,Math.min(.5,n)):Math.max(10,Math.min(72,n));
        }
      }
      out.designs[fmt]=d;
    }
  }
  for(const k of ['brideName','groomName'])if(input[k]!==undefined)out[k]=cleanString(input[k],100);
  for(const k of ['coupleTitle','welcomeMessage'])if(input[k]!==undefined)out[k]=cleanString(input[k],k==='welcomeMessage'?450:220);
  if(input.coupleLogo!==undefined){
    if(input.coupleLogo!==''&&(typeof input.coupleLogo!=='string'||!/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(input.coupleLogo)||input.coupleLogo.length>350_000))throw Error('Invalid or oversized couple logo');
    out.coupleLogo=input.coupleLogo;
  }
  if(input.coupleLogoWidth!==undefined){const w=Number(input.coupleLogoWidth);if(!Number.isFinite(w))throw Error('Invalid logo width');out.coupleLogoWidth=Math.max(30,Math.min(220,w));}
  return out;
}
function applyApprovedDesign(snapshot,design){
  if(!snapshot||typeof snapshot!=='object'||Array.isArray(snapshot))throw Error('Event snapshot unavailable');
  if(!snapshot.designs||typeof snapshot.designs!=='object')snapshot.designs={};
  for(const [fmt,style] of Object.entries(design.designs||{})){
    const previous=snapshot.designs[fmt]&&typeof snapshot.designs[fmt]==='object'?snapshot.designs[fmt]:{};
    snapshot.designs[fmt]={...previous,...style};
  }
  const table=snapshot.designs['half-a4']||{};
  if(Object.prototype.hasOwnProperty.call(design,'coupleTitle'))table.clientCoupleTitle=design.coupleTitle;
  else if(design.brideName||design.groomName)table.clientCoupleTitle=[design.brideName,design.groomName].filter(Boolean).join(' & ');
  if(Object.prototype.hasOwnProperty.call(design,'welcomeMessage'))table.clientWelcomeMessage=design.welcomeMessage;
  if(design.coupleLogo){table.coupleLogoUrl=design.coupleLogo;table.showCoupleLogo=true;}
  if(design.coupleLogoWidth)table.coupleLogoWidth=design.coupleLogoWidth;
  snapshot.designs['half-a4']=table;
  if(design.themeId!==undefined)snapshot.themeId=design.themeId;
  return snapshot;
}
// AI requests are bounded per day and per owner. Cloudflare Workers FREE is required;
// no billing APIs, paid fallback, AI Gateway credits or automatic retries are used.
const BORDER_MODEL='@cf/black-forest-labs/flux-1-schnell';
function validBorderImage(value){
  return typeof value==='string' && value.length<=45000 &&
    /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(value);
}
async function borderRoute(req,env,path){
  if(req.method!=='POST')return error('Use POST',405);
  const body=await jsonBody(req);
  let owner;
  if(body.clientToken){
    const link=await getClientLink(env,body.clientToken);
    if(!link)return error('Client invitation expired or revoked',403);
    owner='client:'+link.id;
  }else{
    const who=await actor(req,env);
    if(!authorized(who,['admin','planner']))return error('Event Planner or Admin sign-in required',403);
    owner='user:'+who.id;
  }
  const action=path.slice('/borders/'.length);
  if(action==='list'){
    const rows=await env.DB.prepare('SELECT id,name,image,prompt,created_at FROM border_designs WHERE owner_key=? ORDER BY created_at DESC LIMIT 20').bind(owner).all();
    return reply({designs:rows.results||[],scope:owner.startsWith('client:')?'invitation':'user'});
  }
  if(action==='generate'){
    if(!env.AI)return error('AI binding is not configured',503);
    const prompt=cleanString(body.prompt,600);
    if(prompt.length<3)return error('Describe the border you want');
    const day=new Date().toISOString().slice(0,10);
    // One conditional INSERT serializes quota reservation, including concurrent callers.
    // Failed attempts retain their reservation because provider usage can be uncertain.
    const reservation=await env.DB.prepare(`INSERT INTO border_generation_requests(id,owner_key,day)
      SELECT ?,?,? WHERE (SELECT COUNT(*) FROM border_generation_requests WHERE day=?)<30
      AND (SELECT COUNT(*) FROM border_generation_requests WHERE day=? AND owner_key=?)<5`)
      .bind(id(),owner,day,day,day,owner).run();
    if(!reservation.meta?.changes)return error('Today’s generation limit is reached. Reuse saved designs or try after 00:00 UTC.',429);
    try{
      const result=await env.AI.run(BORDER_MODEL,{steps:4,prompt:'Print stationery border, square flat artwork, delicate narrow ornamental decoration strictly around the outermost edges, large completely blank white centre, no text, no lettering, no watermark. Requested style: '+prompt});
      if(typeof result?.image!=='string'||result.image.length>4000000||!/^[A-Za-z0-9+/=]+$/.test(result.image))return error('Image generation returned an unusable image',502);
      return reply({image:'data:image/jpeg;base64,'+result.image,prompt,model:BORDER_MODEL});
    }catch(err){
      // Never retry or switch providers on exhaustion, model failure or account restrictions.
      return error('AI generation is unavailable or the free allocation is exhausted. Saved designs remain available.',429);
    }
  }
  if(action==='save'){
    const name=cleanString(body.name,80),prompt=cleanString(body.prompt,600);
    if(!name||!validBorderImage(body.image))return error('Use a name and a compact PNG border (maximum 45,000 characters)');
    const designId=id();
    const inserted=await env.DB.prepare(`INSERT INTO border_designs(id,owner_key,name,image,prompt)
      SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM border_designs WHERE owner_key=?)<20
      AND (SELECT COUNT(*) FROM border_designs)<2000`)
      .bind(designId,owner,name,body.image,prompt,owner).run();
    if(!inserted.meta?.changes)return error('Saved-design storage limit reached. Delete an unused saved design first.',409);
    return reply({saved:true,id:designId},201);
  }
  if(action==='rename'){
    const name=cleanString(body.name,80);if(!name)return error('Design name required');
    const r=await env.DB.prepare('UPDATE border_designs SET name=? WHERE id=? AND owner_key=?').bind(name,String(body.id||''),owner).run();
    return r.meta?.changes?reply({renamed:true}):error('Design unavailable',404);
  }
  if(action==='delete'){
    // Events contain their own immutable image copy, so deleting a library entry cannot alter printed events.
    const r=await env.DB.prepare('DELETE FROM border_designs WHERE id=? AND owner_key=?').bind(String(body.id||''),owner).run();
    return r.meta?.changes?reply({deleted:true}):error('Design unavailable',404);
  }
  return error('Not found',404);
}


// --- Reusable manual-share invitation links with Admin-approved account activation ---
const SHAREABLE_INVITE_ROLES=new Set(['admin','planner','chef']);
async function availableStaffInvite(env,rawToken){
 if(!/^[a-f0-9]{64}$/i.test(String(rawToken||'')))return null;
 return env.DB.prepare('SELECT * FROM staff_invite_links WHERE token_hash=? AND revoked_at IS NULL '+
   'AND expires_at>? AND use_count<max_uses')
   .bind(await sha(rawToken),new Date().toISOString()).first();
}
async function handleShareInvitePublic(req,env,path,method){
 if(path==='/invitations/preview'&&method==='POST'){
   const body=await jsonBody(req),link=await availableStaffInvite(env,body.token);
   if(!link)return error('Invitation invalid, expired, revoked or full',410);
   return reply({role:link.role,label:link.label,expiresAt:link.expires_at,
     remaining:Math.max(0,Number(link.max_uses)-Number(link.use_count)),
     approvalRequired:true});
 }
 if(path==='/invitations/register'&&method==='POST'){
   const body=await jsonBody(req),link=await availableStaffInvite(env,body.token);
   if(!link)return error('Invitation invalid, expired, revoked or full',410);
   const email=cleanString(body.email,254).toLowerCase();
   const name=cleanString(body.name,100),password=String(body.password||'');
   if(!validEmail(email)||!name||password.length<8||password.length>256)
     return error('Name, valid email and password (8–256 characters) required',400);
   const duplicate=await env.DB.prepare('SELECT id FROM users WHERE email=?').bind(email).first();
   if(duplicate)return error('This email is already registered. Ask an Administrator for account access.',409);
   const userId=id(),regId=id(),salt=rand(),hashed=await hashPassword(password,salt);
   try{
     const rows=await env.DB.batch([
       // Role always derives from the original, server-side invitation link; cannot be chosen by visitor.
       env.DB.prepare('INSERT INTO users(id,email,display_name,role,password_hash,password_salt,password_iterations,active) '+
         'SELECT ?,?,?,role,?,?,?,0 FROM staff_invite_links WHERE id=? AND token_hash=? '+
         'AND revoked_at IS NULL AND expires_at>? AND use_count<max_uses')
         .bind(userId,email,name,hashed,salt,ITERATIONS,link.id,await sha(body.token),new Date().toISOString()),
       env.DB.prepare('INSERT INTO staff_invite_registrations(id,invite_id,user_id,email,display_name,status) '+
         "SELECT ?,?,?,?,?,'pending' FROM users WHERE id=? AND active=0")
         .bind(regId,link.id,userId,email,name,userId)
     ]);
     if(rows?.[0]?.meta?.changes!==1||rows?.[1]?.meta?.changes!==1)
       return error('Invitation is no longer available',410);
   }catch(err){
     const message=String(err?.message||'');
     if(/constraint|UNIQUE|Invitation invalid|expired|revoked|full/i.test(message))
       return error('Registration unavailable: link exhausted or email already registered',409);
     throw err;
   }
   await audit(env,'staff_invitation_registration_requested',null,null,
     {target_type:'staff_invite_registration',target_id:regId,role:link.role});
   return reply({registered:true,pendingApproval:true,role:link.role,
     message:'Registration submitted. An Administrator must approve the account before you can sign in.'},201);
 }
 return null;
}
async function handleShareInviteAdmin(req,env,path,method,who){
 if(who.role!=='admin')return error('Administrator only',403);
 if(path==='/admin/invitations'&&method==='GET'){
   const links=await env.DB.prepare('SELECT id,label,role,max_uses,use_count,expires_at,revoked_at,created_at '+
     'FROM staff_invite_links ORDER BY created_at DESC,id DESC LIMIT 100').all();
   const registrations=await env.DB.prepare('SELECT r.id,r.invite_id,r.email,r.display_name,r.status,r.created_at, '+
      'r.reviewed_at,r.user_id,l.role FROM staff_invite_registrations r JOIN staff_invite_links l ON r.invite_id=l.id '+
      'ORDER BY r.created_at DESC,r.id DESC LIMIT 250').all();
   const groups=new Map((links.results||[]).map(x=>[x.id,{
     id:x.id,label:x.label,role:x.role,maxUses:x.max_uses,useCount:x.use_count,
     expiresAt:x.expires_at,revokedAt:x.revoked_at,createdAt:x.created_at,registrations:[]}
   ]));
   for(const row of registrations.results||[]){
     if(groups.has(row.invite_id))groups.get(row.invite_id).registrations.push({
        id:row.id,email:row.email,name:row.display_name,status:row.status,
        createdAt:row.created_at,reviewedAt:row.reviewed_at,userId:row.user_id
     });
   }
   return reply({invitations:[...groups.values()]});
 }
 if(path==='/admin/invitations'&&method==='POST'){
   const body=await jsonBody(req),role=String(body.role||'').trim().toLowerCase();
   const label=cleanString(body.label||'Team Invitation',100);
   const days=Number(body.days||(role==='admin'?1:7));
   const maxUses=Number(body.maxUses||1);
   if(!SHAREABLE_INVITE_ROLES.has(role)||!label||!Number.isInteger(days)||days<1||
      days>(role==='admin'?1:7)||!Number.isInteger(maxUses)||maxUses<1||
      maxUses>(role==='admin'?5:50))
     return error('Invalid role, label, expiry or usage limit. Admin links expire within 24 hours and allow at most five registrations.',400);
   const quota=await env.DB.prepare(
     "SELECT COUNT(*) AS n FROM staff_invite_links WHERE created_by=? AND created_at>datetime('now','-1 hour')"
   ).bind(who.id).first();
   if(Number(quota?.n||0)>=10)return error('Hourly invitation creation limit reached',429);
   const token=rand(),linkId=id(),expiresAt=isoAfterHours(days*24);
   await env.DB.prepare('INSERT INTO staff_invite_links(id,token_hash,role,label,max_uses,expires_at,created_by) '+
     'VALUES(?,?,?,?,?,?,?)').bind(linkId,await sha(token),role,label,maxUses,expiresAt,who.id).run();
   await audit(env,'staff_invitation_link_created',who,null,{
     target_type:'staff_invite_link',target_id:linkId,role,maxUses
   });
   // Display URL once, never save plaintext. Distribute by copying or messaging outside the app.
   const link=String(env.ALLOWED_ORIGIN||'').replace(/\/$/,'')+'/#invite='+token;
   return reply({created:true,id:linkId,link,role,label,maxUses,expiresAt,
     approvalRequired:true},201);
 }
 let match=path.match(/^\/admin\/invitations\/([0-9a-f-]{36})\/revoke$/);
 if(match&&method==='POST'){
   const r=await env.DB.prepare('UPDATE staff_invite_links SET revoked_at=CURRENT_TIMESTAMP '+
     'WHERE id=? AND revoked_at IS NULL').bind(match[1]).run();
   await audit(env,'staff_invitation_link_revoked',who,null,{
     target_type:'staff_invite_link',target_id:match[1]});
   return reply({revoked:Number(r.meta?.changes||0)>0});
 }
 match=path.match(/^\/admin\/invitations\/registrations\/([0-9a-f-]{36})\/(approve|reject)$/);
 if(match&&method==='POST'){
   const decision=match[2],registrationId=match[1];
   const registration=await env.DB.prepare(
      'SELECT r.id,r.status,r.user_id,r.email,l.role FROM staff_invite_registrations r '+
      'JOIN staff_invite_links l ON l.id=r.invite_id WHERE r.id=?'
   ).bind(registrationId).first();
   if(!registration)return error('Registration unavailable',404);
   if(registration.status!=='pending')return error('Registration already reviewed',409);
   if(decision==='approve'){
     const account=await env.DB.prepare('SELECT role,active FROM users WHERE id=? AND deleted_at IS NULL').bind(registration.user_id).first();
     if(!account||account.active!==0||account.role!==registration.role)
       return error('Account state or role changed. Review manually.',409);
     await env.DB.batch([
       env.DB.prepare('UPDATE staff_invite_registrations SET status=?,reviewed_at=CURRENT_TIMESTAMP,reviewed_by=? '+
         "WHERE id=? AND status='pending' AND EXISTS (SELECT 1 FROM users WHERE id=staff_invite_registrations.user_id AND deleted_at IS NULL)").bind('approved',who.id,registrationId),
       env.DB.prepare('UPDATE users SET active=1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND active=0 AND role=? AND deleted_at IS NULL')
          .bind(registration.user_id,registration.role)
     ]);
   }else{
     await env.DB.prepare('UPDATE staff_invite_registrations SET status=?,reviewed_at=CURRENT_TIMESTAMP,reviewed_by=? '+
        "WHERE id=? AND status='pending'").bind('rejected',who.id,registrationId).run();
   }
   await audit(env,'staff_registration_'+decision,who,null,
     {target_type:'user',target_id:registration.user_id,role:registration.role});
   return reply({reviewed:true,status:decision==='approve'?'approved':'rejected'});
 }
 return null;
}
// --- End manual-share invitation contract ---

// Revisioned master registry. GitHub is authoritative; D1 stores a verified
// snapshot of the same content. A repeat after a partial save can sync D1
// without creating another GitHub commit or overwriting newer field values.
const REGISTRY_URL='https://api.github.com/repos/arunkumarnkl/Menustudio/contents/database/allergens.json';
const REGISTRY_EXTRA=['Jain','Kosher','Halal','Other'];
const REGISTRY_FIELD_LIMIT={category:120,subcategory:120,desc:1200,dietaryExtraDetail:120};
const REGISTRY_LISTS=new Set(['allergens','mayContain','dietaryExtras']);
const REGISTRY_FIELDS=new Set([...Object.keys(REGISTRY_FIELD_LIMIT),...REGISTRY_LISTS,'dietaryType']);
const registrySha=value=>typeof value==='string'&&/^[0-9a-f]{40}$/.test(value);
const registryObject=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const registryEqual=(a,b)=>JSON.stringify(Array.isArray(a)?[...a].sort():a)===JSON.stringify(Array.isArray(b)?[...b].sort():b);
function registryField(key,value){
  if(REGISTRY_LISTS.has(key)){
    if(!Array.isArray(value)||value.length>(key==='dietaryExtras'?4:40)||value.some(v=>typeof v!=='string'||!v.trim()||v.length>110))throw Error('Invalid '+key+' checklist');
    if(key==='dietaryExtras'){
      if(value.some(v=>!REGISTRY_EXTRA.includes(v)))throw Error('Invalid dietary label');
      return REGISTRY_EXTRA.filter(v=>value.includes(v));
    }
    return [...new Set(value.map(v=>v.trim().replace(/\bcereals\s+containing\s+gluten\b/gi,'Gluten').replace(/^gluten$/i,'Gluten')))];
  }
  if(key==='dietaryType'){
    if(!['none','vegetarian','vegan'].includes(value))throw Error('Invalid dietary classification');
    return value;
  }
  if(typeof value!=='string'||value.length>REGISTRY_FIELD_LIMIT[key])throw Error('Invalid '+key+' field');
  return value.trim();
}
function registryCurrent(row,key){
  if(key==='dietaryType')return registryField(key,String(row[key]??'none').trim().toLowerCase());
  return registryField(key,row[key]??(REGISTRY_LISTS.has(key)?[]:''));
}
function registryHeaders(env){
  return {'Authorization':'Bearer '+env.MASTER_GITHUB_TOKEN,'Accept':'application/vnd.github+json',
    'X-GitHub-Api-Version':'2022-11-28','User-Agent':'Ragasaan-Menu-Studio','Content-Type':'application/json'};
}
async function registryDigest(bytes){
  const head=enc.encode('blob '+bytes.length+'\0'),blob=new Uint8Array(head.length+bytes.length);
  blob.set(head);blob.set(bytes,head.length);
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-1',blob)));
}
async function registryReadGit(env){
  const response=await fetch(REGISTRY_URL+'?ref=main',{method:'GET',headers:registryHeaders(env)});
  if(!response.ok)throw Error('GitHub could not read the master registry');
  const body=await response.json();
  if(!registrySha(body.sha)||typeof body.content!=='string'||body.encoding!=='base64')throw Error('GitHub did not return a verified master file');
  const bytes=Uint8Array.from(atob(body.content.replace(/\s+/g,'')),c=>c.charCodeAt(0));
  if(await registryDigest(bytes)!==body.sha)throw Error('GitHub master digest does not match');
  const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes),records=JSON.parse(text);
  if(!Array.isArray(records)||!records.length||records.length>5000)throw Error('Invalid GitHub master data');
  return {sha:body.sha,bytes,text,records};
}
function registryDataPatch(records,changes){
  const map=new Map();
  for(const row of records){
    const id=String(row?.id??'');
    if(!id||map.has(id))throw Error('Master dish IDs are invalid or repeated');
    map.set(id,row);
  }
  const output=new Map(),seen=new Set();let different=false,sensitive=false;
  for(const change of changes){
    if(!registryObject(change)||typeof change.id!=='string'||!change.id||change.id.length>150||seen.has(change.id)||!registryObject(change.fields))throw Error('Invalid or duplicated dish selection');
    seen.add(change.id);
    const row=map.get(change.id);
    if(!row||row.name!==change.name)throw Error('Conflict: a selected dish was removed or renamed. Refresh and review again.');
    const next={...row},pairs=Object.entries(change.fields);
    if(!pairs.length)throw Error('A selected dish has no reviewed fields');
    for(const [key,pair] of pairs){
      if(!REGISTRY_FIELDS.has(key)||!registryObject(pair))throw Error('Unsupported registry field');
      const before=registryField(key,pair.before),after=registryField(key,pair.after);
      if(key==='category'&&!after)throw Error('Category cannot be blank');
      const value=registryCurrent(row,key);
      if(registryEqual(before,after))throw Error('An unchanged field was included in the batch');
      if(!registryEqual(value,before)&&!registryEqual(value,after))throw Error('Conflict: a reviewed value has changed. Refresh and review again.');
      if(!['category','subcategory','desc'].includes(key))sensitive=true;
      if(!registryEqual(value,after)){
        different=true;
        if(key==='dietaryExtras'&&!after.length||key==='dietaryExtraDetail'&&!after)delete next[key];
        else next[key]=after;
      }
    }
    if(pairs.some(([key])=>key==='dietaryExtras'||key==='dietaryExtraDetail')){
      const extras=registryCurrent(next,'dietaryExtras');
      if(!extras.includes('Other')&&registryCurrent(next,'dietaryExtraDetail'))throw Error('Other dietary details require the Other label');
    }
    output.set(change.id,next);
  }
  if(changes.some(change=>Object.hasOwn(change.fields,'category'))){
    const group=row=>JSON.stringify([String(row.category??'').trim().toLowerCase(),String(row.name??'').trim().toLowerCase()]);
    const merged=records.map(r=>output.get(String(r.id))||r),counts=new Map();
    for(const row of merged)counts.set(group(row),(counts.get(group(row))||0)+1);
    for(const change of changes)if(Object.hasOwn(change.fields,'category')&&group(output.get(change.id))!==group(map.get(change.id))&&counts.get(group(output.get(change.id)))>1)
      throw Error('A category move would create a duplicate dish name in the same category');
  }
  return {records:records.map(r=>output.get(String(r.id))||r),changed:[...output.values()],different,sensitive};
}
async function registryBatch(req,env,who){
  const body=await jsonBody(req);
  if(!registryObject(body)||!registrySha(body.expectedSha)||!Array.isArray(body.changes)||!body.changes.length||body.changes.length>5000)
    return error('Invalid reviewed registry batch');
  let current;
  try{current=await registryReadGit(env);}
  catch(e){console.error('Could not load GitHub master:',e.message);return error('Could not read the current GitHub master. No changes were sent.',503);}
  if(current.sha!==body.expectedSha)return error('The master registry changed since review. Refresh and review again.',409);
  let result;
  try{result=registryDataPatch(current.records,body.changes);}
  catch(e){return error(e.message,e.message.startsWith('Conflict:')?409:400);}
  if(result.sensitive&&body.verified!==true)return error('Confirm the ingredient or supplier information before publishing allergen or dietary changes.');
  const text=result.different?JSON.stringify(result.records,null,2)+'\n':current.text;
  const bytes=result.different?enc.encode(text):current.bytes;
  if(bytes.length>900000)return error('This master exceeds the verified D1 snapshot limit. No changes were sent.',413);
  const sha=await registryDigest(bytes);
  const key='master_registry_v1:'+sha;
  // Verify the existing settings table is readable before touching GitHub.
  const get=()=>env.DB.prepare('SELECT value_json FROM app_settings WHERE key=?').bind(key).first();
  try{await get();}
  catch(e){console.error('Registry D1 unavailable:',e.message);return error('D1 registry storage is unavailable. No changes were sent.',503);}
  if(result.different){
    let binary='';for(let i=0;i<bytes.length;i+=12000)binary+=String.fromCharCode(...bytes.slice(i,i+12000));
    let upload;
    try{
      upload=await fetch(REGISTRY_URL,{method:'PUT',headers:registryHeaders(env),body:JSON.stringify({
        message:'Publish reviewed Menu Studio master registry batch ('+result.changed.length+' dishes)',
        branch:'main',sha:current.sha,content:btoa(binary)})});
    }catch(_){return error('GitHub did not confirm the batch. Check the registry before retrying.',502);}
    if(upload.status===409||upload.status===422)return error('The master registry changed during publishing. Refresh and review again.',409);
    if(!upload.ok)return error('GitHub could not publish the batch. D1 was not changed.',502);
  }
  // A second read verifies the true GitHub blob, even when the first upload
  // response is ambiguous. Do not claim success from an upload response alone.
  try{
    if((await registryReadGit(env)).sha!==sha)return error('GitHub no longer matches this batch. D1 was not changed. Refresh and review again.',409);
  }catch(e){console.error('Could not verify published registry:',e.message);return error('GitHub save could not be verified. D1 was not changed. Retry to reconcile the same batch.',502);}
  try{
    await env.DB.prepare('INSERT OR IGNORE INTO app_settings(key,value_json,updated_at,updated_by) VALUES(?,?,CURRENT_TIMESTAMP,?)')
      .bind(key,text,who.id).run();
    const saved=await get();
    if(saved?.value_json!==text)throw Error('D1 read-back does not match the published registry');
  }catch(e){
    console.error('Master registry D1 sync failed:',e.message);
    return reply({error:'GitHub was verified, but D1 sync was not confirmed. Retry this same reviewed batch to finish syncing D1 without a duplicate GitHub commit.',githubVerified:true,d1Verified:false,sha},503);
  }
  await audit(env,'master_registry_batch_published',who,null,{target_type:'master_dishes',target_id:'database/allergens.json',count:result.changed.length,sha});
  return reply({githubVerified:true,d1Verified:true,sha,records:result.changed});
}

async function handle(req,env){
  if(!env.DB)return error('D1 database binding DB is missing',503);
  const url=new URL(req.url),path=url.pathname.replace(/\/$/,'')||'/';
  const method=req.method;
  if(path.startsWith('/borders/'))return borderRoute(req,env,path);
  if(path==='/'&&method==='GET')return reply({service:'Ragasaan Security API',database:'Connected',security:'Backend installed',websiteIntegration:'Not yet connected'});
  if(path==='/public/master-registry-capabilities'&&method==='GET'){
    if(!env.MASTER_GITHUB_TOKEN)return reply({contract:'registry-v1',ready:false});
    try{
      await env.DB.prepare("SELECT key FROM app_settings WHERE key='master_registry_readiness'").first();
      return reply({contract:'registry-v1',ready:true});
    }catch(_){return reply({contract:'registry-v1',ready:false});}
  }
  if(path==='/health'&&method==='GET'){
    const result=await env.DB.prepare('SELECT 1 AS ok').first();
    return reply({database:result?.ok===1?'Connected':'Error',security:'Backend installed'});
  }
  // Published QR is public because it appears on printed menus and client previews.
  // Admin changes are validated and committed through the authenticated route below.
  if(path==='/public/feedback-qr'&&method==='GET'){
    try {
      const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key='feedback_qr'").first();
      const setting=parsedJson(row?.value_json,'');
      return reply({image:typeof setting==='string'&&setting.length<220000?setting:''});
    } catch(e) {
      if(/no such table/i.test(String(e.message)))return reply({image:''});
      throw e;
    }
  }
  // Admin-managed dietary badge artwork shared across events; safe print asset fields only.
  if(path==='/public/dietary-logos'&&method==='GET'){
    const defaults={enabled:true,regularStyle:'circle',smallStyle:'outline',regularMm:7,smallMm:5,veganImage:'',vegetarianImage:''};
    try{
      const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key='dietary_logos_v1'").first();
      const saved=parsedJson(row?.value_json,{});
      return reply({settings:{...defaults,...saved}});
    }catch(err){if(/no such table/i.test(String(err.message)))return reply({settings:defaults});throw err;}
  }
  if(path==='/public/company-logo'&&method==='GET'){
    try {const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key='company_logo'").first();
      const image=parsedJson(row?.value_json,'');return reply({image:typeof image==='string'&&image.length<220000?image:''});
    }catch(e){if(/no such table/i.test(String(e.message)))return reply({image:''});throw e;}
  }
  if(path==='/bootstrap'&&method==='POST'){
    // One-time first Admin only; prevent reuse once any Admin exists.
    const body=await jsonBody(req);
    const provided=String(body.setupSecret||'');
    if(!env.BOOTSTRAP_SECRET||env.BOOTSTRAP_SECRET.length<24||!constantEq(provided,env.BOOTSTRAP_SECRET))return error('Setup not authorised',403);
    const existing=await env.DB.prepare("SELECT id FROM users WHERE role='admin' LIMIT 1").first();
    if(existing)return error('Administrator already exists; bootstrap disabled',409);
    const email=cleanString(body.email,254).toLowerCase(),name=cleanString(body.name,100),pwd=String(body.password||'');
    if(!validEmail(email)||!name||pwd.length<8||pwd.length>256)return error('Use a valid email, name and password of at least 8 characters');
    const salt=rand(),uid=id(),hash=await hashPassword(pwd,salt);
    await env.DB.prepare(`INSERT INTO users(id,email,display_name,role,password_hash,password_salt,password_iterations)
      VALUES (?,?,?,?,?,?,?)`).bind(uid,email,name,'admin',hash,salt,ITERATIONS).run();
    await audit(env,'admin_bootstrapped',{id:uid,role:'admin'},null,{target_type:'user',target_id:uid});
    return reply({created:true,role:'admin'},201);
  }
  if(path==='/login'&&method==='POST'){
    const body=await jsonBody(req),email=cleanString(body.email,254).toLowerCase(),pwd=String(body.password||'');
    if(!validEmail(email)||!pwd||pwd.length>256)return error('Invalid credentials',401);
    const user=await env.DB.prepare('SELECT * FROM users WHERE email=? AND active=1').bind(email).first();
    // Hash an invalid login too, avoiding a fast user-enumeration response.
    const salt=user?.password_salt||'f4adbb013d626dea8b5f7e784e270a50';
    const hash=await hashPassword(pwd,salt,user?.password_iterations||ITERATIONS);
    if(!user||!constantEq(hash,user.password_hash))return error('Invalid credentials',401);
    const token=rand(),sessionId=id();
    await env.DB.prepare('INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)')
      .bind(sessionId,user.id,await sha(token),isoAfterHours(TOKEN_TTL_HOURS)).run();
    return reply({token,expiresAt:isoAfterHours(TOKEN_TTL_HOURS),user:{id:user.id,email:user.email,name:user.display_name,role:user.role}});
  }
  // Public one-time staff activation; no session is created until email/password verification.
  if(path==='/invitations/preview'||path==='/invitations/register')
    return (await handleShareInvitePublic(req,env,path,method)) || error('Not found',404);
  // Client links work without an Admin/Planner login but are scoped to a single event.
  if(path==='/client/view'&&method==='POST'){
    const body=await jsonBody(req),link=await getClientLink(env,body.token);
    if(!link)return error('Client link invalid or expired',403);
    return reply({event:clientEvent(link),clientFormats:await allowedClientFormats(env),
      permissions:['design','couple-details','couple-logo','table-welcome','print-preview'],canPrint:link.status==='approved',
      expiresAt:link.expires_at});
  }
  if(path==='/client/submit'&&method==='POST'){
    const body=await jsonBody(req),link=await getClientLink(env,body.token);
    if(!link)return error('Client link invalid or expired',403);
    let design;
    try { design=normaliseDesign(body.design); }
    catch (err) { return error(err.message,400); }
    const enabled=await allowedClientFormats(env);
    if(Object.keys(design.designs).some(f=>!enabled.includes(f)))return error('Client design format not permitted',403);
    const revisionRow=await env.DB.prepare('SELECT COALESCE(MAX(revision),0) n FROM design_submissions WHERE event_id=?').bind(link.event_id).first();
    const submissionId=id(),revision=(revisionRow?.n||0)+1;
    // Commit allowlisted design changes to the event immediately, preserving all dish and allergen data.
    const updated=applyApprovedDesign(parsedJson(link.event_json,{}),design);
    updated.clientDesignUpdatedAt=new Date().toISOString();
    updated.clientDesignPendingReview=true;
    updated.clientDesignRevision=revision;
    const eventJSON=JSON.stringify(updated);
    if(eventJSON.length>500000)return error('Client design exceeds event storage limit',413);
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO design_submissions(id,event_id,client_link_id,revision,design_json,status)
        VALUES(?,?,?,?,?,'submitted')`).bind(submissionId,link.event_id,link.id,revision,JSON.stringify(design)),
      env.DB.prepare("UPDATE events SET event_json=?,status='review',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(eventJSON,link.event_id)
    ]);
    await audit(env,'client_design_immediately_applied',null,link.event_id,{target_type:'design',target_id:submissionId,revision});
    return reply({submitted:true,applied:true,pendingReview:true,id:submissionId,revision,status:'submitted'},201);
  }
  // Public cloud event routes must not bypass the client-only design scope.
  // Staff must authenticate to read or modify shared events.
  if(path==='/public/events'||path.startsWith('/public/events/'))
    return error('Event library requires Event Planner or Admin sign-in',401);
  const who=await actor(req,env);
  // GET-only rule catalogs do not contain secrets; Admin PUT stays protected.
  if(!who&&!(method==='GET'&&['/settings/choices','/settings/meal-defaults','/settings/printing-rules'].includes(path)))return error('Login required',401);
  if(path==='/settings/workspace-mode'&&['GET','PUT'].includes(method)){
    const modes=['current','wizard','board'];
    if(method==='GET'){
      if(!authorized(who,['admin','planner']))return error('Staff role required',403);
      const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key='staff_workspace_mode_v1'").first();
      const saved=parsedJson(row?.value_json,{});
      return reply({mode:modes.includes(saved?.mode)?saved.mode:'current'});
    }
    if(who.role!=='admin')return error('Administrator only',403);
    const {mode}=await jsonBody(req)||{};
    if(!modes.includes(mode))return error('Invalid workspace mode',400);
    await env.DB.prepare(`INSERT INTO app_settings(key,value_json,updated_at,updated_by)
      VALUES('staff_workspace_mode_v1',?,CURRENT_TIMESTAMP,?)
      ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP,updated_by=excluded.updated_by`)
      .bind(JSON.stringify({mode}),who.id).run();
    await audit(env,'staff_workspace_mode_updated',who,null,{target_type:'app_settings',target_id:'staff_workspace_mode_v1',mode});
    return reply({updated:true,mode});
  }
  if(path==='/settings/a4-text-fit'&&['GET','PUT'].includes(method)){
    const defaults={buffet:'largest',live:'largest',cap:150};
    const modes=['largest','shrink'];
    if(method==='GET'){
      if(!authorized(who,['admin','planner']))return error('Staff role required',403);
      const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key='staff_a4_text_fit_v1'").first();
      const saved=parsedJson(row?.value_json,{});
      return reply({settings:{
        buffet:modes.includes(saved?.buffet)?saved.buffet:defaults.buffet,
        live:modes.includes(saved?.live)?saved.live:defaults.live,
        cap:[110,120,130,140,150].includes(saved?.cap)?saved.cap:defaults.cap
      }});
    }
    if(who.role!=='admin')return error('Administrator only',403);
    const body=await jsonBody(req),v=body?.settings;
    if(!modes.includes(v?.buffet)||!modes.includes(v?.live)||![110,120,130,140,150].includes(v?.cap))
      return error('Invalid A4 text fit settings',400);
    const settings={buffet:v.buffet,live:v.live,cap:v.cap};
    await env.DB.prepare(`INSERT INTO app_settings(key,value_json,updated_at,updated_by)
      VALUES('staff_a4_text_fit_v1',?,CURRENT_TIMESTAMP,?)
      ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP,updated_by=excluded.updated_by`)
      .bind(JSON.stringify(settings),who.id).run();
    await audit(env,'staff_a4_text_fit_updated',who,null,{target_type:'app_settings',target_id:'staff_a4_text_fit_v1'});
    return reply({updated:true,settings});
  }
  if(path==='/me'&&method==='GET')return reply({id:who.id,email:who.email,name:who.display_name,role:who.role});

  if(path.startsWith('/admin/invitations')){
    const response=await handleShareInviteAdmin(req,env,path,method,who);
    if(response)return response;
  }
  if(path==='/admin/feedback-copy'&&method==='GET'){
    if(who.role!=='admin')return error('Administrator only',403);
    const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key='feedback_copy'").first();
    const data=parsedJson(row?.value_json,{});
    return reply({title:typeof data.title==='string'?data.title:'We Value Your Feedback',
      message:typeof data.message==='string'?data.message:'Thank you for celebrating with us. Please scan the QR code below to share your experience.'});
  }
  if(path==='/admin/feedback-copy'&&method==='PUT'){
    if(who.role!=='admin')return error('Administrator only',403);
    const input=await jsonBody(req);
    const title=cleanString(input.title,120),message=cleanString(input.message,700);
    if(!title||!message)return error('Feedback heading and message are required');
    await env.DB.prepare("INSERT INTO app_settings(key,value_json,updated_at,updated_by) VALUES('feedback_copy',?,CURRENT_TIMESTAMP,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP,updated_by=excluded.updated_by")
      .bind(JSON.stringify({title,message}),who.id).run();
    await audit(env,'feedback_copy_updated',who,null,{target_type:'app_settings',target_id:'feedback_copy'});
    return reply({updated:true,title,message});
  }
  if(path==='/admin/feedback-qr'&&method==='PUT'){
    if(who.role!=='admin')return error('Administrator only',403);
    const body=await jsonBody(req);
    if(typeof body.image!=='string')return error('QR image must be supplied');
    // Empty image means explicit Admin removal. Never accept arbitrary URLs/SVG/HTML.
    const image=body.image;
    if(image && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image)||image.length>210000))
      return error('Use a valid PNG/JPG/WebP QR image up to 150 KB',413);
    if(image){
      const encoded=image.split(',')[1]||'';
      const approximateBytes=Math.floor(encoded.length*3/4)-(encoded.endsWith('==')?2:encoded.endsWith('=')?1:0);
      if(approximateBytes>150000)return error('QR image exceeds 150 KB',413);
    }
    try {
      await env.DB.prepare(`INSERT INTO app_settings(key,value_json,updated_at,updated_by)
        VALUES('feedback_qr',?,CURRENT_TIMESTAMP,?)
        ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP,updated_by=excluded.updated_by`)
        .bind(JSON.stringify(image),who.id).run();
    } catch(e){
      if(/no such table/i.test(String(e.message)))return error('Create app_settings table using MIGRATION_D1.sql first',503);
      throw e;
    }
    await audit(env,image?'feedback_qr_published':'feedback_qr_removed',who,null,{target_type:'app_settings',target_id:'feedback_qr'});
    return reply({updated:true,hasQR:!!image});
  }
  if(path==='/admin/client-formats'&&method==='GET'){
    if(who.role!=='admin')return error('Administrator only',403);
    return reply({formats:await allowedClientFormats(env),available:CLIENT_PRINT_FORMATS});
  }
  if(path==='/admin/client-formats'&&method==='PUT'){
    if(who.role!=='admin')return error('Administrator only',403);
    const body=await jsonBody(req);
    if(!Array.isArray(body.formats)||body.formats.length<1||body.formats.length>4||body.formats.some(x=>!CLIENT_PRINT_FORMATS.includes(x)))return error('Select at least one permitted format');
    const selected=CLIENT_PRINT_FORMATS.filter(f=>body.formats.includes(f));
    await env.DB.prepare(`INSERT INTO app_settings(key,value_json,updated_at,updated_by)
      VALUES('client_print_formats',?,CURRENT_TIMESTAMP,?)
      ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP,updated_by=excluded.updated_by`)
      .bind(JSON.stringify(selected),who.id).run();
    await audit(env,'client_print_formats_updated',who,null,{formats:selected});
    return reply({updated:true,formats:selected});
  }
  if(path==='/logout'&&method==='POST'){
    await env.DB.prepare('UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE id=?').bind(who.session_id).run();
    return reply({loggedOut:true});
  }
  if(path==='/admin/company-logo'&&method==='PUT'){
    if(who.role!=='admin')return error('Administrator only',403);
    const body=await jsonBody(req),image=body.image;
    if(typeof image!=='string')return error('Image must be supplied');
    if(image && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image)||image.length>210000))return error('Valid PNG/JPG/WebP required',413);
    if(image){const encoded=image.split(',')[1]||'';
      const n=Math.floor(encoded.length*3/4)-(encoded.endsWith('==')?2:encoded.endsWith('=')?1:0);
      if(n>150000)return error('Logo must be 150 KB or less',413);
    }
    await env.DB.prepare(`INSERT INTO app_settings(key,value_json,updated_at,updated_by) VALUES('company_logo',?,CURRENT_TIMESTAMP,?)
      ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP,updated_by=excluded.updated_by`)
      .bind(JSON.stringify(image),who.id).run();
    await audit(env,'company_logo_updated',who,null,{target_type:'app_settings',target_id:'company_logo',removed:!image});
    return reply({updated:true,hasLogo:!!image});
  }
  if(path==='/admin/dietary-logos'&&method==='PUT'){
    if(who.role!=='admin')return error('Administrator only',403);
    const body=await jsonBody(req),settings=body.settings;
    if(!settings||typeof settings!=='object'||Array.isArray(settings))return error('Invalid dietary logo settings');
    if(typeof settings.enabled!=='boolean')return error('Invalid logo visibility');
    if(!['circle','outline'].includes(settings.regularStyle)||!['circle','outline'].includes(settings.smallStyle))
      return error('Unsupported dietary logo style');
    const regularMm=Number(settings.regularMm),smallMm=Number(settings.smallMm);
    if(!Number.isFinite(regularMm)||regularMm<6||regularMm>10||!Number.isFinite(smallMm)||smallMm<5||smallMm>8)
      return error('Invalid dietary logo print size');
    const validImage=image=>typeof image==='string'&&(!image||image.length<=76000&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(image));
    if(!validImage(settings.veganImage)||!validImage(settings.vegetarianImage))
      return error('Dietary logos must be PNG, JPEG or WebP images below 55 KB encoded',413);
    const clean={enabled:settings.enabled,regularStyle:settings.regularStyle,smallStyle:settings.smallStyle,
      regularMm,smallMm,veganImage:settings.veganImage,vegetarianImage:settings.vegetarianImage};
    await env.DB.prepare("INSERT INTO app_settings(key,value_json,updated_at,updated_by) VALUES('dietary_logos_v1',?,CURRENT_TIMESTAMP,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP,updated_by=excluded.updated_by")
      .bind(JSON.stringify(clean),who.id).run();
    await audit(env,'dietary_logos_updated',who,null,{target_type:'app_settings',target_id:'dietary_logos_v1'});
    return reply({updated:true,settings:clean});
  }
  const CHOICES={serviceModes:['Buffet','Regular Buffet','Thali','Plated Service','Buffet-Selective','Bowl Food','Canapé','Live Station','Other'],
    mealSessions:['Breakfast','Lunch','Dinner','HI Tea','Late Night Snack'],
    menuCategories:['Starter','Main Course','Dessert','Canapé','Live Station','Other'],
    printFormats:['a4','a4-live','half-a4','a8-grid','foldtags-grid','a6-grid','canape-grid']};
  if(path==='/settings/choices'&&method==='GET'){
    const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key='choice_catalog_v1'").first();
    return reply({available:CHOICES,settings:parsedJson(row?.value_json,{})});
  }
  if(path==='/settings/choices'&&method==='PUT'){
    if(who.role!=='admin')return error('Administrator only',403);
    const body=await jsonBody(req),settings=body.settings;
    if(!settings||typeof settings!=='object'||Array.isArray(settings))return error('Settings object required');
    const clean={};
    for(const [key,allowed] of Object.entries(CHOICES)){
      const part=settings[key];
      if(!part||!Array.isArray(part.enabled)||part.enabled.length<1||part.enabled.some(v=>!allowed.includes(v))||!part.enabled.includes(part.default))return error('Invalid choice settings for '+key);
      clean[key]={enabled:allowed.filter(v=>part.enabled.includes(v)),default:part.default};
    }
    await env.DB.prepare(`INSERT INTO app_settings(key,value_json,updated_at,updated_by) VALUES('choice_catalog_v1',?,CURRENT_TIMESTAMP,?)
      ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP,updated_by=excluded.updated_by`)
      .bind(JSON.stringify(clean),who.id).run();
    await audit(env,'choice_catalog_updated',who,null,{target_type:'app_settings',target_id:'choice_catalog_v1'});
    return reply({updated:true,settings:clean});
  }

  // Admin-governed per-meal defaults, persisted in the existing app_settings table.
  // This endpoint never modifies existing events.
  const MEAL_SPECS={
    breakfast:{services:['Buffet'],courses:{}},
    lunch:{services:['Buffet','Regular Buffet','Thali','Plated Service'],courses:{}},
    dinner:{services:['Plated Service','Buffet-Selective','Buffet','Thali','Bowl Food'],courses:{
      Starter:['Plated Service','Buffet'],
      'Main Course':['Plated Service','Buffet','Bowl Food'],
      Dessert:['Plated Service','Buffet']}},
    'hi-tea':{services:['Buffet'],courses:{}},
    'late-night':{services:['Other'],courses:{}}
  };
  const CATEGORY_PRINT_FORMATS={
    'Canapé':['canape-grid','a8-grid','foldtags-grid'],
    'Live Station':['a4-live'],
    Starter:['half-a4','a4','a8-grid','a6-grid','canape-grid','foldtags-grid'],
    'Main Course':['half-a4','a4','a8-grid','a6-grid','canape-grid','foldtags-grid'],
    Dessert:['half-a4','a4','a8-grid','a6-grid','canape-grid','foldtags-grid'],
    Other:['half-a4','a4','a8-grid','a6-grid','canape-grid','foldtags-grid']
  };
  const DEFAULT_MEALS={
    breakfast:{service:'Buffet',enabledServices:['Buffet'],group:'single',formats:['a4','foldtags-grid','canape-grid'],courses:{}},
    lunch:{service:'Buffet',enabledServices:['Buffet','Regular Buffet','Thali','Plated Service'],group:'single',formats:['a4'],courses:{}},
    dinner:{service:'Plated Service',enabledServices:['Plated Service','Buffet-Selective','Buffet','Thali','Bowl Food'],group:'course',formats:['half-a4'],courses:{
      Starter:{enabled:['Plated Service','Buffet'],default:'Plated Service'},
      'Main Course':{enabled:['Plated Service','Buffet','Bowl Food'],default:'Plated Service'},
      Dessert:{enabled:['Plated Service','Buffet'],default:'Plated Service'}}},
    'hi-tea':{service:'Buffet',enabledServices:['Buffet'],group:'single',formats:['a4','foldtags-grid'],courses:{}},
    'late-night':{service:'Other',enabledServices:['Other'],group:'single',formats:['a4'],courses:{}}
  };
  if(path==='/settings/meal-defaults'&&method==='GET'){
    const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key='meal_defaults_v1'").first();
    const saved=parsedJson(row?.value_json,{});
    const settings=Object.fromEntries(Object.entries(DEFAULT_MEALS).map(([kind,base])=>{
      const item=saved[kind]||{};return [kind,{...base,...item,
        enabledServices:Array.isArray(item.enabledServices)?item.enabledServices:MEAL_SPECS[kind].services.slice(),
        courses:{...base.courses,...(item.courses||{})},categoryFormats:{...(item.categoryFormats||{})}}];
    }));
    return reply({settings,available:{formats:CHOICES.printFormats,mealSpecs:MEAL_SPECS,categoryFormats:CATEGORY_PRINT_FORMATS}});
  }
  if(path==='/settings/meal-defaults'&&method==='PUT'){
    if(who.role!=='admin')return error('Administrator only',403);
    const body=await jsonBody(req);const settings=body.settings;
    if(!settings||typeof settings!=='object'||Array.isArray(settings))return error('Invalid meal defaults');
    const clean={};
    for(const [name,spec] of Object.entries(MEAL_SPECS)){
      const item=settings[name];if(!item||!spec.services.includes(item.service))return error('Invalid service for '+name);
      const services=Array.isArray(item.enabledServices)?item.enabledServices:spec.services;
      if(!services.length||services.some(v=>!spec.services.includes(v))||!services.includes(item.service))return error('Enable a valid default service for '+name);
      const group=['Plated Service','Buffet-Selective'].includes(item.service)?'course':'single';
      if(item.group!==group)return error('Invalid grouping for '+name);
      if(!Array.isArray(item.formats)||!item.formats.length||item.formats.some(f=>!CHOICES.printFormats.includes(f)))return error('Invalid print formats for '+name);
      const courses={};
      for(const [course,allowed] of Object.entries(spec.courses)){
        const configured=item.courses?.[course];
        if(!configured||!Array.isArray(configured.enabled)||!configured.enabled.length||configured.enabled.some(v=>!allowed.includes(v))||!configured.enabled.includes(configured.default))return error('Invalid '+name+' course '+course);
        courses[course]={enabled:allowed.filter(v=>configured.enabled.includes(v)),default:configured.default};
      }
      const categoryFormats={};
      for(const [category,options] of Object.entries(CATEGORY_PRINT_FORMATS)){
        const selected=item.categoryFormats?.[category];
        if(selected===undefined)continue; // Existing Admin settings remain valid.
        if(!Array.isArray(selected)||!selected.length||selected.some(v=>!options.includes(v)))return error('Invalid print defaults for '+name+' / '+category);
        categoryFormats[category]=options.filter(v=>selected.includes(v));
      }
      clean[name]={service:item.service,enabledServices:spec.services.filter(v=>services.includes(v)),group,formats:CHOICES.printFormats.filter(v=>item.formats.includes(v)),courses,categoryFormats};
    }
    await env.DB.prepare(`INSERT INTO app_settings(key,value_json,updated_at,updated_by) VALUES('meal_defaults_v1',?,CURRENT_TIMESTAMP,?)
      ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP,updated_by=excluded.updated_by`)
      .bind(JSON.stringify(clean),who.id).run();
    await audit(env,'meal_defaults_updated',who,null,{target_type:'app_settings',target_id:'meal_defaults_v1'});
    return reply({updated:true,settings:clean});
  }
  // Shared print routing preferences. Never rewrite existing event_json records.
  // Validated allowlists prevent client/browser input from inventing an output format.
  const PRINT_RULE_DEFAULTS={
    dinnerPlated:'half-a4',
    dinnerCanape:['canape-grid','a8-grid','a6-grid'],
    selectivePlated:'half-a4',
    selectiveBuffet:'a4',
    dinnerBuffet:'a4',
    liveStation:'a4-live',
    a4Companions:['a8-grid','canape-grid','foldtags-grid']
  };
  const PRINT_RULE_SPECS={
    dinnerPlated:['half-a4','a4'],
    dinnerCanape:['canape-grid','a8-grid','a6-grid'],
    selectivePlated:['half-a4','a4'],
    selectiveBuffet:['a4','half-a4'],
    dinnerBuffet:['a4','half-a4'],
    liveStation:['a4-live','a4'],
    a4Companions:['a8-grid','canape-grid','foldtags-grid','a6-grid']
  };
  if(path==='/settings/printing-rules'&&method==='GET'){
    const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key='printing_rules_v1'").first();
    const current=parsedJson(row?.value_json,{});
    return reply({settings:{...PRINT_RULE_DEFAULTS,...current},available:PRINT_RULE_SPECS});
  }
  if(path==='/settings/printing-rules'&&method==='PUT'){
    if(who.role!=='admin')return error('Administrator only',403);
    const body=await jsonBody(req),v=body.settings;
    if(!v||typeof v!=='object'||Array.isArray(v))return error('Invalid print rules');
    const clean={};
    for(const [key,allowed] of Object.entries(PRINT_RULE_SPECS)){
      const value=v[key];
      if(Array.isArray(PRINT_RULE_DEFAULTS[key])){
        if(!Array.isArray(value)||value.some(x=>!allowed.includes(x))||
          (key==='dinnerCanape'&&!value.length))return error('Invalid print rule '+key);
        clean[key]=allowed.filter(x=>value.includes(x));
      } else {
        if(typeof value!=='string'||!allowed.includes(value))return error('Invalid print rule '+key);
        clean[key]=value;
      }
    }
    await env.DB.prepare(`INSERT INTO app_settings(key,value_json,updated_at,updated_by) VALUES('printing_rules_v1',?,CURRENT_TIMESTAMP,?)
      ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP,updated_by=excluded.updated_by`)
      .bind(JSON.stringify(clean),who.id).run();
    await audit(env,'printing_rules_updated',who,null,{target_type:'app_settings',target_id:'printing_rules_v1'});
    return reply({updated:true,settings:clean});
  }
  if(path==='/master/registry'&&method==='GET'){
    if(!authorized(who,['admin','chef']))return error('Chef or Administrator role required',403);
    if(!env.MASTER_GITHUB_TOKEN)return error('Master GitHub publishing secret is not configured',503);
    try{
      const current=await registryReadGit(env);
      return reply({contract:'registry-v1',sha:current.sha,count:current.records.length});
    }catch(e){console.error('Registry source unavailable:',e.message);return error('Could not verify the current GitHub master. No changes were made.',503);}
  }
  if(path==='/master/registry/batch'&&method==='POST'){
    if(!authorized(who,['admin','chef']))return error('Chef or Administrator role required',403);
    if(!env.MASTER_GITHUB_TOKEN)return error('Master GitHub publishing secret is not configured',503);
    return await registryBatch(req,env,who);
  }
  if(path==='/master/publish'&&method==='POST'){
    // A Chef may edit only the master dish registry, never API users, secrets or event library.
    if(!authorized(who,['admin','chef']))return error('Chef or Administrator role required',403);
    if(!env.MASTER_GITHUB_TOKEN)return error('Master GitHub publishing secret is not configured',503);
    const body=await jsonBody(req);
    const raw=body.records;
    if(!Array.isArray(raw)||raw.length<1||raw.length>5000)return error('Invalid master record count');
    const shaExpected=String(body.expectedSha||'');
    if(!/^[a-f0-9]{40}$/i.test(shaExpected))return error('Verified master revision required');
    const allowed=new Set(['none','vegetarian','vegan']);
    const extraLabels=['Jain','Kosher','Halal','Other'];
    const idSet=new Set();
    const records=[];
    for(const item of raw){
      if(!item||typeof item!=='object'||Array.isArray(item))return error('Invalid master record');
      const recordId=cleanString(item.id,150),name=cleanString(item.name,240);
      if(!recordId||!name||idSet.has(recordId))return error('Master record IDs and names must be unique and nonblank');
      idSet.add(recordId);
      if(!Array.isArray(item.allergens)||!Array.isArray(item.mayContain))return error('Allergens must be arrays');
      const normalizeDietary=String(item.dietaryType??'none').toLowerCase().trim();
      if(!allowed.has(normalizeDietary))return error('Invalid dietary type for '+recordId);
      const rawExtras=item.dietaryExtras??[];
      if(!Array.isArray(rawExtras)||rawExtras.length>extraLabels.length||rawExtras.some(x=>!extraLabels.includes(x)))
       return error('Invalid additional dietary labels for '+recordId);
      const dietaryExtras=extraLabels.filter(label=>rawExtras.includes(label));
      const dietaryExtraDetail=dietaryExtras.includes('Other')?cleanString(item.dietaryExtraDetail,120):'';
      records.push({
       id:recordId,
       category:cleanString(item.category,120),subcategory:cleanString(item.subcategory,120),
       name,desc:cleanString(item.desc,1200),price:cleanString(item.price,90),
       allergens:item.allergens.slice(0,40).map(a=>cleanString(a,110)),
       mayContain:item.mayContain.slice(0,40).map(a=>cleanString(a,110)),
       dietaryType:normalizeDietary,
       ...(dietaryExtras.length?{dietaryExtras}:{}),
       ...(dietaryExtraDetail?{dietaryExtraDetail}:{})
      });
    }
    const url='https://api.github.com/repos/arunkumarnkl/Menustudio/contents/database/allergens.json';
    const headers={'Authorization':'Bearer '+env.MASTER_GITHUB_TOKEN,
      'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',
      'User-Agent':'Ragasaan-Menu-Studio','Content-Type':'application/json'};
    const gitCurrent=await fetch(url+'?ref=main',{method:'GET',headers});
    if(!gitCurrent.ok)return error('Cannot verify GitHub master revision',503);
    const current=await gitCurrent.json();
    if(current.sha!==shaExpected)return error('Master database changed. Refresh and reconcile your changes.',409);
    const bytes=enc.encode(JSON.stringify(records,null,2)+'\n');
    let rawBase64='';for(let i=0;i<bytes.length;i+=12000)
      rawBase64+=String.fromCharCode(...bytes.slice(i,i+12000));
    const upload=await fetch(url,{method:'PUT',headers,body:JSON.stringify({
       message:'Publish verified master dietary and allergen updates by Chef '+who.id,
       branch:'main',sha:shaExpected,content:btoa(rawBase64)
    })});
    if(!upload.ok){
      if(upload.status===409||upload.status===422)return error('GitHub revision conflict. Refresh and retry.',409);
      return error('GitHub master publishing failed',502);
    }
    const result=await upload.json();
    await audit(env,'master_published',who,null,{target_type:'master_dishes',
      target_id:'database/allergens.json',count:records.length,sha:result.content?.sha});
    return reply({published:true,count:records.length,sha:result.content?.sha});
  }
  // Chef accounts must never inherit planner access to D1 event records.
  if(who?.role==='chef' && (path==='/events'||path.startsWith('/events/')))
    return error('Event library reserved for Event Planners and Administrators',403);
  if(path==='/users'&&method==='GET'){
    if(who.role!=='admin')return error('Administrator only',403);
    const result=await env.DB.prepare("SELECT id,email,display_name,role,active,created_at FROM users WHERE deleted_at IS NULL ORDER BY role,display_name").all();
    return reply({users:result.results||[],capabilities:{deleteUser:true}});
  }
  const deleteUserMatch=path.match(/^\/users\/([0-9a-f-]{36})$/i);
  if(deleteUserMatch&&method==='DELETE'){
    if(who.role!=='admin')return error('Administrator only',403);
    const targetId=deleteUserMatch[1].toLowerCase();
    if(targetId===who.id)return error('You cannot delete your own account',403);
    // Retain the user ID for event and audit references, but remove the usable login.
    // Recheck the acting admin in the same transaction so concurrent removals cannot lock out all admins.
    const statements=[
      env.DB.prepare("UPDATE users SET active=0,deleted_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP,email=?,password_hash=?,password_salt=? WHERE id=? AND deleted_at IS NULL AND EXISTS (SELECT 1 FROM users AS admin WHERE admin.id=? AND admin.role='admin' AND admin.active=1 AND admin.deleted_at IS NULL)")
        .bind('deleted-'+rand()+'@accounts.invalid',rand(),rand(),targetId,who.id),
      env.DB.prepare('UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE user_id=? AND revoked_at IS NULL AND EXISTS (SELECT 1 FROM users WHERE id=? AND deleted_at IS NOT NULL)')
        .bind(targetId,targetId)
    ];
    // Invitation tables are optional on older installations.
    const invitations=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='staff_invite_registrations'").first();
    if(invitations)statements.push(env.DB.prepare("UPDATE staff_invite_registrations SET status='rejected',reviewed_at=CURRENT_TIMESTAMP,reviewed_by=? WHERE user_id=? AND status='pending' AND EXISTS (SELECT 1 FROM users WHERE id=? AND deleted_at IS NOT NULL)")
      .bind(who.id,targetId,targetId));
    const [removed]=await env.DB.batch(statements);
    if(!Number(removed?.meta?.changes))return error('Account no longer available or your Admin access changed',409);
    await audit(env,'user_deleted',who,null,{target_type:'user',target_id:targetId});
    return reply({deleted:true,sessionsRevoked:true});
  }
  let userMatch=path.match(/^\/users\/([0-9a-f-]{36})\/profile$/);
  if(userMatch&&method==='PUT'){
    if(who.role!=='admin')return error('Administrator only',403);
    const target=await env.DB.prepare('SELECT id,role FROM users WHERE id=? AND deleted_at IS NULL').bind(userMatch[1]).first();if(!target)return error('Account not found',404);
    const body=await jsonBody(req),name=cleanString(body.name,100),email=cleanString(body.email,254).toLowerCase(),role=String(body.role||'');
    if(!name||!validEmail(email)||!['admin','planner','chef'].includes(role))return error('Valid name, email and role required');
    if(target.id===who.id&&role!==target.role)return error('Cannot change your own role',403);
    const duplicate=await env.DB.prepare('SELECT id FROM users WHERE email=? AND id<>?').bind(email,target.id).first();
    if(duplicate)return error('Email already used',409);
    await env.DB.prepare('UPDATE users SET display_name=?,email=?,role=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND deleted_at IS NULL').bind(name,email,role,target.id).run();
    if(target.role!==role)await env.DB.prepare('UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE user_id=? AND revoked_at IS NULL').bind(target.id).run();
    await audit(env,'user_profile_updated',who,null,{target_type:'user',target_id:target.id});return reply({updated:true});
  }
  userMatch=path.match(/^\/users\/([0-9a-f-]{36})\/password$/);
  if(userMatch&&method==='PUT'){
    if(who.role!=='admin')return error('Administrator only',403);
    const target=await env.DB.prepare('SELECT id FROM users WHERE id=? AND deleted_at IS NULL').bind(userMatch[1]).first();if(!target)return error('Account not found',404);
    const body=await jsonBody(req),pwd=String(body.password||'');
    if(pwd.length<8||pwd.length>256)return error('Use a password of 8–256 characters');
    const salt=rand(),hash=await hashPassword(pwd,salt);
    await env.DB.prepare('UPDATE users SET password_hash=?,password_salt=?,password_iterations=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND deleted_at IS NULL')
      .bind(hash,salt,ITERATIONS,target.id).run();
    await env.DB.prepare('UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE user_id=? AND revoked_at IS NULL').bind(target.id).run();
    await audit(env,'user_password_reset',who,null,{target_type:'user',target_id:target.id});
    return reply({updated:true,sessionsRevoked:true});
  }
  userMatch=path.match(/^\/users\/([0-9a-f-]{36})\/(deactivate|reactivate)$/);
  if(userMatch&&method==='POST'){
    if(who.role!=='admin')return error('Administrator only',403);
    if(userMatch[1]===who.id)return error('Cannot deactivate or reactivate your own account',403);
    const target=await env.DB.prepare('SELECT id FROM users WHERE id=? AND deleted_at IS NULL').bind(userMatch[1]).first();if(!target)return error('Account not found',404);
    const active=userMatch[2]==='reactivate'?1:0;
    await env.DB.prepare('UPDATE users SET active=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND deleted_at IS NULL').bind(active,target.id).run();
    if(!active)await env.DB.prepare('UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE user_id=? AND revoked_at IS NULL').bind(target.id).run();
    await audit(env,active?'user_reactivated':'user_deactivated',who,null,{target_type:'user',target_id:target.id});return reply({updated:true,active:!!active});
  }
  if(path==='/users/chefs'&&method==='POST'){
    if(!authorized(who,['admin']))return error('Administrator only',403);
    const body=await jsonBody(req),email=cleanString(body.email,254).toLowerCase(),
      name=cleanString(body.name,100),password=String(body.password||'');
    if(!validEmail(email)||!name||password.length<8||password.length>256)
      return error('Valid email, name and password (8–256 characters) required');
    const duplicate=await env.DB.prepare('SELECT id FROM users WHERE email=?').bind(email).first();
    if(duplicate)return error('Email already used',409);
    const salt=rand(),uid=id();
    await env.DB.prepare("INSERT INTO users(id,email,display_name,role,password_hash,password_salt,password_iterations) VALUES(?,?,?,?,?,?,?)")
      .bind(uid,email,name,'chef',await hashPassword(password,salt),salt,ITERATIONS).run();
    await audit(env,'chef_created',who,null,{target_type:'user',target_id:uid});
    return reply({id:uid,email,name,role:'chef'},201);
  }
  if(path==='/users/planners'&&method==='POST'){
    if(!authorized(who,['admin']))return error('Administrator only',403);
    const body=await jsonBody(req),email=cleanString(body.email,254).toLowerCase(),name=cleanString(body.name,100),password=String(body.password||'');
    if(!validEmail(email)||!name||password.length<8||password.length>256)return error('Valid email, name, password (8+ chars) required');
    const salt=rand(),uid=id();
    await env.DB.prepare("INSERT INTO users(id,email,display_name,role,password_hash,password_salt,password_iterations) VALUES(?,?,?,?,?,?,?)")
      .bind(uid,email,name,'planner',await hashPassword(password,salt),salt,ITERATIONS).run();
    await audit(env,'planner_created',who,null,{target_type:'user',target_id:uid});
    return reply({id:uid,email,name,role:'planner'},201);
  }
  if(path==='/users/planners'&&method==='GET'){
    if(!authorized(who,['admin']))return error('Administrator only',403);
    const rows=await env.DB.prepare("SELECT id,email,display_name,active FROM users WHERE role='planner' AND deleted_at IS NULL ORDER BY display_name").all();
    return reply({planners:rows.results||[]});
  }
  const deactivateMatch=path.match(/^\/users\/planners\/([0-9a-f-]{36})\/deactivate$/);
  if(deactivateMatch&&method==='POST'){
    if(who.role!=='admin')return error('Administrator only',403);
    await env.DB.prepare("UPDATE users SET active=0,updated_at=CURRENT_TIMESTAMP WHERE id=? AND role='planner' AND deleted_at IS NULL").bind(deactivateMatch[1]).run();
    await env.DB.prepare("UPDATE auth_sessions SET revoked_at=CURRENT_TIMESTAMP WHERE user_id=? AND revoked_at IS NULL").bind(deactivateMatch[1]).run();
    await audit(env,'planner_deactivated',who,null,{target_type:'user',target_id:deactivateMatch[1]});
    return reply({deactivated:true});
  }
  if(path==='/events'&&method==='GET'){
    const includeArchived=url.searchParams.get('includeArchived')==='1';
    const sql=includeArchived
      ? 'SELECT * FROM events ORDER BY COALESCE(updated_at,created_at) DESC,created_at DESC LIMIT 500'
      : "SELECT * FROM events WHERE status!='archived' ORDER BY COALESCE(updated_at,created_at) DESC,created_at DESC LIMIT 500";
    const result=await env.DB.prepare(sql).all();
    return reply({events:(result.results||[]).map(publicEvent)});
  }
  if(path==='/events'&&method==='POST'){
    const body=await jsonBody(req),eventId=id(),name=cleanString(body.name,200);
    if(!name)return error('Event name required');
    let planner=who.role==='planner'?who.id:(body.plannerUserId||null);
    if(who.role==='admin'&&planner){
      const assigned=await env.DB.prepare("SELECT id FROM users WHERE id=? AND role='planner' AND active=1").bind(planner).first();
      if(!assigned)return error('Selected planner does not exist');
    }
    const data=body.eventData&&typeof body.eventData==='object'?body.eventData:{};
    if(JSON.stringify(data).length>500000)return error('Event payload too large');
    await env.DB.prepare(`INSERT INTO events(id,name,event_date,venue,party_no,planner_user_id,event_json,created_by,updated_by)
      VALUES(?,?,?,?,?,?,?,?,?)`).bind(eventId,name,cleanString(body.eventDate,40),cleanString(body.venue,200),cleanString(body.partyNo,40),planner,JSON.stringify(data),who.id,who.id).run();
    await audit(env,'event_created',who,eventId,{target_type:'event',target_id:eventId});
    return reply({id:eventId,created:true},201);
  }
  let m=path.match(/^\/events\/([0-9a-f-]{36})$/);
  if(m&&method==='GET'){
    const event=await canEditEvent(env,who,m[1]);if(!event)return error('Event unavailable',404);
    return reply({event:publicEvent(event)});
  }
  if(m&&method==='PUT'){
    const event=await canEditEvent(env,who,m[1]);if(!event)return error('Event unavailable',404);
    const body=await jsonBody(req),name=cleanString(body.name??event.name,200);
    if(!name)return error('Event name required');
    const data=body.eventData&&typeof body.eventData==='object'?body.eventData:parsedJson(event.event_json,{});
    if(JSON.stringify(data).length>500000)return error('Event payload too large');
    let planner=event.planner_user_id;
    if(who.role==='admin'&&Object.prototype.hasOwnProperty.call(body,'plannerUserId')){
      planner=body.plannerUserId||null;
      if(planner){const assigned=await env.DB.prepare("SELECT id FROM users WHERE id=? AND role='planner' AND active=1").bind(planner).first();if(!assigned)return error('Planner not found');}
    }
    // Updating event content invalidates pending client reviews and prior printing approval.
    await env.DB.prepare("UPDATE design_submissions SET status='changes_requested',review_note='Event menu changed; request an updated design' WHERE event_id=? AND status='submitted'").bind(event.id).run();
    await env.DB.prepare(`UPDATE events SET name=?,event_date=?,venue=?,party_no=?,planner_user_id=?,event_json=?,updated_by=?,status='draft',updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .bind(name,cleanString(body.eventDate??event.event_date,40),cleanString(body.venue??event.venue,200),cleanString(body.partyNo??event.party_no,40),planner,JSON.stringify(data),who.id,event.id).run();
    await audit(env,'event_updated',who,event.id,{target_type:'event',target_id:event.id});
    return reply({updated:true,status:'draft'});
  }

  m=path.match(/^\/events\/([0-9a-f-]{36})\/restore$/);
  if(m&&method==='POST'){
    const event=await env.DB.prepare('SELECT * FROM events WHERE id=?').bind(m[1]).first();
    if(!event||event.status!=='archived')return error('Deleted event unavailable',404);
    if(!(who.role==='admin'||who.role==='planner'&&(event.planner_user_id===who.id||event.created_by===who.id)))
      return error('Only Admin or the event owner may restore this record',403);
    await env.DB.prepare("UPDATE events SET status='draft',updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(who.id,event.id).run();
    await audit(env,'event_restored',who,event.id,{target_type:'event',target_id:event.id});
    return reply({restored:true,status:'draft'});
  }
  m=path.match(/^\/events\/([0-9a-f-]{36})$/);
  if(m&&method==='DELETE'){
    const event=await env.DB.prepare('SELECT * FROM events WHERE id=?').bind(m[1]).first();
    if(!event)return error('Event unavailable',404);
    if(!(who.role==='admin'||who.role==='planner'&&(event.planner_user_id===who.id||event.created_by===who.id)))
      return error('Only Admin may delete any event; a planner may delete their own event',403);
    if(event.status==='archived')return reply({deleted:true,recoverable:true,status:'archived'});
    await env.DB.prepare("UPDATE events SET status='archived',updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(who.id,event.id).run();
    await audit(env,'event_soft_deleted',who,event.id,{target_type:'event',target_id:event.id});
    return reply({deleted:true,recoverable:true,status:'archived'});
  }
  m=path.match(/^\/events\/([0-9a-f-]{36})\/client-links$/);
  if(m&&method==='POST'){
    const event=await canEditEvent(env,who,m[1]);if(!event)return error('Event unavailable',404);
    const body=await jsonBody(req),ttl=Math.min(30,Math.max(1,Number(body.days)||7));
    const token=rand(),linkId=id(),expiresAt=isoAfterHours(ttl*24);
    await env.DB.prepare('INSERT INTO client_links(id,event_id,token_hash,label,expires_at,created_by) VALUES(?,?,?,?,?,?)')
      .bind(linkId,event.id,await sha(token),cleanString(body.label,90),expiresAt,who.id).run();
    await audit(env,'client_link_created',who,event.id,{target_type:'client_link',target_id:linkId});
    // Token returned once: don't log, persist, or embed it in publicly readable GitHub files.
    return reply({id:linkId,token,expiresAt},201);
  }
  m=path.match(/^\/events\/([0-9a-f-]{36})\/client-links$/);
  if(m&&method==='GET'){
    const event=await canEditEvent(env,who,m[1]);if(!event)return error('Event unavailable',404);
    const result=await env.DB.prepare('SELECT id,label,expires_at,revoked_at,created_at FROM client_links WHERE event_id=? ORDER BY created_at DESC LIMIT 100').bind(event.id).all();
    return reply({links:result.results||[]});
  }
  m=path.match(/^\/events\/([0-9a-f-]{36})\/client-links\/([0-9a-f-]{36})\/revoke$/);
  if(m&&method==='POST'){
    const event=await canEditEvent(env,who,m[1]);if(!event)return error('Event unavailable',404);
    const result=await env.DB.prepare('UPDATE client_links SET revoked_at=CURRENT_TIMESTAMP WHERE id=? AND event_id=? AND revoked_at IS NULL').bind(m[2],event.id).run();
    await audit(env,'client_link_revoked',who,event.id,{target_type:'client_link',target_id:m[2]});
    return reply({revoked:(result.meta?.changes||0)>0});
  }
  m=path.match(/^\/events\/([0-9a-f-]{36})\/print-status$/);
  if(m&&method==='GET'){
    const event=await canEditEvent(env,who,m[1]);if(!event)return error('Event unavailable',404);
    const latest=await env.DB.prepare('SELECT id,revision,status FROM design_submissions WHERE event_id=? ORDER BY revision DESC LIMIT 1').bind(event.id).first();
    const allowed=who.role==='admin'||(event.status==='approved'&&(!latest||latest.status==='approved'));
    return reply({allowed,role:who.role,eventStatus:event.status,latestSubmission:latest?{id:latest.id,revision:latest.revision,status:latest.status}:null});
  }
  m=path.match(/^\/events\/([0-9a-f-]{36})\/approve-print$/);
  if(m&&method==='POST'){
    if(!authorized(who,['planner','admin']))return error('Event Planner or Admin required',403);
    const event=await canEditEvent(env,who,m[1]);if(!event)return error('Event unavailable',404);
    const latest=await env.DB.prepare('SELECT status FROM design_submissions WHERE event_id=? ORDER BY revision DESC LIMIT 1').bind(event.id).first();
    if(latest&&latest.status!=='approved')return error('Latest client design must be approved before printing',409);
    await env.DB.prepare("UPDATE events SET status='approved',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(event.id).run();
    await audit(env,'printing_approved',who,event.id,{target_type:'event',target_id:event.id});
    return reply({approved:true});
  }
  m=path.match(/^\/events\/([0-9a-f-]{36})\/submissions$/);
  if(m&&method==='GET'){
    const event=await canEditEvent(env,who,m[1]);if(!event)return error('Event unavailable',404);
    const result=await env.DB.prepare('SELECT id,revision,design_json,status,submitted_at,reviewed_at,review_note FROM design_submissions WHERE event_id=? ORDER BY revision DESC LIMIT 100').bind(event.id).all();
    return reply({submissions:(result.results||[]).map(x=>({...x,design:parsedJson(x.design_json),design_json:undefined}))});
  }
  m=path.match(/^\/events\/([0-9a-f-]{36})\/submissions\/([0-9a-f-]{36})\/review$/);
  if(m&&method==='POST'){
    // Event Planners, not Admin, own final print approval.
    if(who.role!=='planner')return error('Event Planner approval required',403);
    const event=await canEditEvent(env,who,m[1]);if(!event)return error('Event unavailable',404);
    const body=await jsonBody(req),status=String(body.status||'');
    if(!['approved','changes_requested','rejected'].includes(status))return error('Invalid review status');
    const sub=await env.DB.prepare('SELECT id,status,revision,design_json FROM design_submissions WHERE event_id=? AND id=?').bind(event.id,m[2]).first();
    if(!sub||sub.status!=='submitted')return error('Only submitted designs may be reviewed',409);
    const newest=await env.DB.prepare('SELECT MAX(revision) n FROM design_submissions WHERE event_id=?').bind(event.id).first();
    if(sub.revision!==newest?.n)return error('Review the latest submission only',409);
    // Validate the whole approved snapshot before any writes; commit review + event status together.
    let mergedJson=null;
    if(status==='approved'){
      const design=normaliseDesign(parsedJson(sub.design_json,{}));
      const snapshot=applyApprovedDesign(parsedJson(event.event_json,{}),design);
      snapshot.clientDesignPendingReview=false;
      mergedJson=JSON.stringify(snapshot);
      if(mergedJson.length>500000)return error('Approved design exceeds event storage limit',413);
    }
    const statements=[env.DB.prepare(`UPDATE design_submissions SET status=?,reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP,review_note=? WHERE id=?`)
      .bind(status,who.id,cleanString(body.note,700),sub.id)];
    if(status==='approved')statements.push(env.DB.prepare("UPDATE events SET event_json=?,status='approved',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(mergedJson,event.id));
    else statements.push(env.DB.prepare("UPDATE events SET status='review',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(event.id));
    await env.DB.batch(statements);
    await audit(env,'design_'+status,who,event.id,{target_type:'design',target_id:sub.id});
    return reply({reviewed:true,status});
  }
  return error('Not found',404);
}
export default {
  async fetch(request,env){
    const cors=requestCors(request,env);
    if(cors.invalid)return error('Set ALLOWED_ORIGIN to your HTTPS GitHub Pages origin',503);
    if(cors.forbidden)return error('Origin not permitted',403);
    const headers={...cors.headers,'Access-Control-Allow-Methods':corsMethods,'Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Max-Age':'600'};
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
    try{
      const result=await handle(request,env);
      const h=new Headers(result.headers);for(const [key,value]of Object.entries(headers))h.set(key,value);
      return new Response(result.body,{status:result.status,headers:h});
    }catch(e){
      console.error('Ragasaan API error:',e.message);
      const failure=e instanceof SyntaxError?error('Invalid JSON',400):/Request too large/.test(e.message)?error('Request too large',413):error('Request failed',500);
      const h=new Headers(failure.headers);for(const [key,value]of Object.entries(headers))h.set(key,value);
      return new Response(failure.body,{status:failure.status,headers:h});
    }
  }
};
