// Private URL plus a per-invitation PIN. No clear PIN is stored in the booking or email templates.
const mac=async(key,parts)=>{
 if(!key||key.length<32)throw Error('Portal key unavailable');
 const enc=new TextEncoder();
 const k=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return new Uint8Array(await crypto.subtle.sign('HMAC',k,enc.encode(JSON.stringify(parts))))
};
export async function newPortalPin(key,id,token){
 const bytes=await mac(key,['raga-portal-code-v1',id,token]);
 return String((new DataView(bytes.buffer).getUint32(0)&0x7fffffff)%100000).padStart(5,'0')
}
export async function portalProof(key,id,token,code){
 const data=await mac(key,['raga-event-portal-v1',id,token,code]);
 return 'p5.'+Array.from(data,x=>x.toString(16).padStart(2,'0')).join('')
}
export function portalInstructions(url,pin){
 return ['Your private Ragasaan event portal',url,'Access code: '+pin,'Open the link and enter the five-digit code. Use the same link to review and sign your proposal, book a tasting, choose food and drinks, and check your payment schedule. Your Event Sheet will appear when your coordinator releases it.','Please keep this message private. Anyone with the link and code can access your booking.'].join('\n')
}
export async function invitationText(env,row,origin){
 if(!row?.invitation?.startsWith('p5.')||!(Date.parse(row.expires)>Date.now()))return '';
 const {inviteToken}=JSON.parse(row.data);
 if(!/^p5-[a-f0-9-]{36}$/.test(inviteToken)||!/^[-\w]+$/.test(row.id))return '';
 const pin=await newPortalPin(env.AUTH_RATE_SECRET,row.id,inviteToken);
 if(await portalProof(env.AUTH_RATE_SECRET,row.id,inviteToken,pin)!==row.invitation)return '';
 return portalInstructions(origin+'/proposal#'+row.id+'/'+inviteToken,pin)
}
export async function allowPortal(sql,row,key,token,code){
 if(!row?.invitation?.startsWith('p5.')||!token||JSON.parse(row.data).inviteToken!==token||!/^\d{5}$/.test(code))return false;
 const digest=await portalProof(key,row.id,token,code);
 // One atomic check across all actions for this booking, including simultaneous attempts.
 await sql('CREATE TABLE IF NOT EXISTS portal_attempts(booking TEXT PRIMARY KEY,invitation TEXT,until INTEGER,failures INTEGER)').run();
 const now=Date.now(),until=now+15*60*1000;
 if(row.invitation===digest){
  const lock=await sql('SELECT 1 locked FROM portal_attempts WHERE booking=? AND invitation=? AND until>? AND failures>=5',row.id,row.invitation,now).first();
  return !lock
 }
 await sql(`INSERT INTO portal_attempts SELECT ?,?,?,1 WHERE EXISTS(SELECT 1 FROM sales_cases WHERE id=? AND invitation=?)
 ON CONFLICT(booking) DO UPDATE SET
 failures=CASE WHEN invitation<>excluded.invitation OR until<=? THEN 1 ELSE min(5,failures+1) END,
 until=CASE WHEN invitation<>excluded.invitation OR until<=? THEN excluded.until ELSE until END,invitation=excluded.invitation`,
 row.id,row.invitation,until,row.id,row.invitation,now,now).run();
 return false
}
