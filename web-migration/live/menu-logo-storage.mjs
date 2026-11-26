// Private event artwork. The content-addressed objects are never overwritten or deleted
// by an event edit, so historical approved menu snapshots can retain their exact image.
export const MAX_LOGO_BYTES=250_000;
export const logoRefValid=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export function logoKey(eventId,ref){
 if(typeof eventId!=='string'||!eventId||eventId.length>160||!logoRefValid(ref))throw Error('INVALID_LOGO_REFERENCE');
 return 'event-logos/'+encodeURIComponent(eventId)+'/'+ref+'.png';
}
export function decodeLogo(data){
 if(typeof data!=='string'||data.length>22+Math.ceil(MAX_LOGO_BYTES/3)*4||!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(data))throw Error('INVALID_LOGO_IMAGE');
 const raw=atob(data.slice(22));if(raw.length<45||raw.length>MAX_LOGO_BYTES)throw Error('INVALID_LOGO_IMAGE');
 const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));const view=new DataView(bytes.buffer);
 if(![137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n)||view.getUint32(8)!==13||raw.slice(12,16)!=='IHDR'||!view.getUint32(16)||!view.getUint32(20)||view.getUint32(16)>1600||view.getUint32(20)>1600||raw.slice(-8,-4)!=='IEND')throw Error('INVALID_LOGO_IMAGE');
 return bytes;
}
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
const encode=bytes=>{let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));return 'data:image/png;base64,'+btoa(raw);};
export async function putEventLogo(bucket,eventId,image){
 const bytes=decodeLogo(image),ref=await digest(bytes),key=logoKey(eventId,ref);
 if(!await bucket.head(key))await bucket.put(key,bytes,{httpMetadata:{contentType:'image/png'},onlyIf:{etagDoesNotMatch:'*'}});
 return ref;
}
export async function getEventLogo(bucket,eventId,ref){
 const item=await bucket.get(logoKey(eventId,ref));if(!item)return null;
 if(item.size>MAX_LOGO_BYTES)throw Error('INVALID_LOGO_IMAGE');
 const bytes=new Uint8Array(await item.arrayBuffer()),image=encode(bytes);decodeLogo(image);
 if(await digest(bytes)!==ref)throw Error('LOGO_INTEGRITY_ERROR');return image;
}
export async function checkLogoReferences(bucket,eventId,designs){
 const refs=new Set(Object.values(designs||{}).map(d=>d?.coupleLogoRef).filter(v=>v!==undefined&&v!==''));
 if(!refs.size)return true;if(!bucket||refs.size>1)return false;
 for(const ref of refs){if(!logoRefValid(ref)||!await bucket.head(logoKey(eventId,ref)))return false;}return true;
}
// Route is called only after the common operations authentication/CSRF and event
// ownership checks. Read is available for exact saved revisions; no public R2 URL.
export async function logoRequest(request,bucket,eventId,sheet,readDraft){
 const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'private, no-store','x-content-type-options':'nosniff'}});
 if(!bucket)return reply({ok:false,error:'EVENT_LOGO_STORAGE_NOT_CONFIGURED'},503);
 const fail=(error,status=422)=>reply({ok:false,error},status);
 try{
  if(request.method==='GET'){
   const ref=new URL(request.url).searchParams.get('ref');if(!logoRefValid(ref))return fail('INVALID_LOGO_REFERENCE');
   const image=await getEventLogo(bucket,eventId,ref);return image?reply({ok:true,ref,image}):fail('EVENT_LOGO_NOT_FOUND',404);
  }
  if(request.method!=='POST')return fail('METHOD_NOT_ALLOWED',405);
  if(!sheet||sheet.status==='Final'||sheet.planner_approved_at||sheet.client_approved_at)return fail('PRO_MENU_APPROVAL_LOCKED',409);
  const reader=request.body?.getReader();if(!reader)return fail('INVALID_LOGO_IMAGE');let length=0;const decoder=new TextDecoder(),parts=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>340000){await reader.cancel();return fail('LOGO_TOO_LARGE',413);}parts.push(decoder.decode(value,{stream:true}));}parts.push(decoder.decode());}finally{reader.releaseLock();}
  let x;try{x=JSON.parse(parts.join(''));}catch{return fail('INVALID_LOGO_IMAGE');}
  if(!Number.isSafeInteger(x?.sourceRevision)||x.sourceRevision!==sheet.revision||!Number.isSafeInteger(x.expectedRevision)||x.expectedRevision<0)return fail('MENU_DRAFT_REVISION_CONFLICT',409);
  const draft=await readDraft();if(draft.revision!==x.expectedRevision||draft.stale)return fail('MENU_DRAFT_REVISION_CONFLICT',409);
  const ref=await putEventLogo(bucket,eventId,x.image);return reply({ok:true,ref});
 }catch(e){return fail(/^INVALID_LOGO/.test(e.message)?e.message:'EVENT_LOGO_STORAGE_ERROR',/^INVALID_LOGO/.test(e.message)?422:503);}
}
