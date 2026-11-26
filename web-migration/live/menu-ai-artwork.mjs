import {logoKey,logoRefValid,logoRequest} from './menu-logo-storage.mjs';
export const AI_MODEL='@cf/black-forest-labs/flux-1-schnell';
export const USER_LIMIT=5,STAGE_LIMIT=10;
const action='menu_ai_art_attempt';
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json','cache-control':'private, no-store','x-content-type-options':'nosniff'}});
const fail=(error,status)=>reply({ok:false,error},status);
// Reuse immutable, hash-checked PNG storage in a separate private namespace.
export function artworkBucket(bucket){return bucket?{head:k=>bucket.head('menu-art/'+k),get:k=>bucket.get('menu-art/'+k),put:(k,v,o)=>bucket.put('menu-art/'+k,v,o)}:null;}
export async function checkArtworkReferences(bucket,eventId,designs){
 const b=artworkBucket(bucket);for(const d of Object.values(designs||{})){if(!d?.aiBorderRef)continue;if(!b||!logoRefValid(d.aiBorderRef)||!await b.head(logoKey(eventId,d.aiBorderRef)))return false;}return true;
}
export function artworkRequest(request,bucket,eventId,sheet,readDraft){return logoRequest(request,artworkBucket(bucket),eventId,sheet,readDraft);}
// One atomic D1 INSERT reserves an attempt even if inference subsequently fails.
// No prompt, client name or artwork is retained in the audit record.
export async function reserveArtworkAttempt(db,userId,now=Math.floor(Date.now()/1000)){
 const day=Math.floor(now/86400)*86400;
 const r=await db.prepare(`INSERT INTO auth_events(id,actor_id,action,created_at)
 SELECT ?,?,?,? WHERE (SELECT count(*) FROM auth_events WHERE action=? AND created_at>=? AND actor_id=?) < ?
 AND (SELECT count(*) FROM auth_events WHERE action=? AND created_at>=?) < ?`)
 .bind(crypto.randomUUID(),userId,action,now,action,day,userId,USER_LIMIT,action,day,STAGE_LIMIT).run();
 return r.meta?.changes===1;
}
export async function generateArtwork(request,env,db,userId,sheet,readDraft,reserve=reserveArtworkAttempt){
 if(request.method!=='POST')return fail('METHOD_NOT_ALLOWED',405);
 if(!env.MENU_DESIGN_AI?.run||env.MENU_DESIGN_AI_ENABLED!=='yes')return fail('AI_DESIGN_NOT_CONFIGURED',503);
 if(!sheet||sheet.status==='Final'||sheet.planner_approved_at||sheet.client_approved_at)return fail('PRO_MENU_APPROVAL_LOCKED',409);
 try{
  const reader=request.body?.getReader();if(!reader)return fail('INVALID_AI_REQUEST',422);let size=0;const parts=[],decoder=new TextDecoder();
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();return fail('AI_REQUEST_TOO_LARGE',413);}parts.push(decoder.decode(value,{stream:true}));}parts.push(decoder.decode());}finally{reader.releaseLock();}
  let input;try{input=JSON.parse(parts.join(''));}catch{return fail('INVALID_AI_REQUEST',422);}
  const prompt=typeof input?.prompt==='string'?input.prompt.trim():'';
  if(prompt.length<3||prompt.length>600||/[\x00-\x1f<>]/.test(prompt)||!['a4','a4-live','half-a4'].includes(input.format))return fail('INVALID_AI_REQUEST',422);
  if(input.sourceRevision!==sheet.revision||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)return fail('MENU_DRAFT_REVISION_CONFLICT',409);
  const draft=await readDraft();if(draft.revision!==input.expectedRevision||draft.stale)return fail('MENU_DRAFT_REVISION_CONFLICT',409);
  if(!await reserve(db,userId))return fail('AI_DAILY_LIMIT_REACHED',429);
  const result=await env.MENU_DESIGN_AI.run(AI_MODEL,{prompt:'Decorative square stationery border artwork only, white empty center, four detailed edges and symmetrical corners, no letters, no words, no logo, no people. Theme: '+prompt,steps:4});
  const data=result?.image;if(typeof data!=='string'||data.length>3500000||!/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(data))return fail('AI_IMAGE_UNAVAILABLE',502);
  return reply({ok:true,image:'data:image/jpeg;base64,'+data});
 }catch{return fail('AI_GENERATION_UNAVAILABLE',503);}
}
