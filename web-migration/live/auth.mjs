// Shared security primitives for the live Cloudflare Worker and its Node tests.
const encoder=new TextEncoder();
export const ROLES=Object.freeze(["Admin","Standard user","Bartenders"]);
const hex=arr=>Array.from(arr,x=>x.toString(16).padStart(2,"0")).join("");
const unhex=str=>new Uint8Array((str.match(/.{2}/g)||[]).map(s=>parseInt(s,16)));
export function usernameValid(s){return typeof s==="string" && /^[A-Za-z0-9._-]{3,40}$/.test(s);}
export function passwordValid(s,username=""){
 return typeof s==="string" && s.length>=14 && s.length<=128 && s.trim()===s &&
   (!username || !s.toLowerCase().includes(String(username).toLowerCase())) &&
   !/^(password|changeme|administrator|letmein)/i.test(s);
}
export function equalBytes(a,b){if(a.length!==b.length)return false;let difference=0;for(let i=0;i<a.length;i++)difference|=a[i]^b[i];return difference===0;}
export async function sha256Hex(value){const data=typeof value==="string"?encoder.encode(value):value;return hex(new Uint8Array(await crypto.subtle.digest("SHA-256",data)));}
export function randomToken(size=32){const bytes=crypto.getRandomValues(new Uint8Array(size));return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");}
// Cloudflare's production Workers PBKDF2 implementation rejects >100000 iterations per deriveBits call.
// 100000 is the runtime-compatible staging baseline; production should move to managed auth or a vetted memory-hard KDF.
export async function hashPassword(password,iterations=100000){
 const salt=crypto.getRandomValues(new Uint8Array(16)),key=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveBits"]);
 const bits=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt,iterations},key,256);
 return "pbkdf2_sha256$"+iterations+"$"+hex(salt)+"$"+hex(new Uint8Array(bits));
}
export async function verifyPassword(password,stored){
 if(typeof stored!=="string"||typeof password!=="string")return false;
 const parts=stored.split("$");if(parts.length!==4||parts[0]!=="pbkdf2_sha256")return false;
 const iterations=Number(parts[1]),saltHex=parts[2],hashHex=parts[3];
 if(!Number.isInteger(iterations)||iterations<100000||iterations>100000||!/^[0-9a-f]{32}$/i.test(saltHex)||!/^[0-9a-f]{64}$/i.test(hashHex))return false;
 const key=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveBits"]);
 const bits=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:unhex(saltHex),iterations},key,256);
 return equalBytes(new Uint8Array(bits),unhex(hashHex));
}
export function cookieValue(cookieHeader,name){
 for(const segment of String(cookieHeader||"").split(";")){
  const x=segment.trim(),pos=x.indexOf("=");if(pos>0&&x.slice(0,pos)===name)return x.slice(pos+1);
 }return "";
}
export function sameOrigin(request){
 const origin=request.headers.get("Origin");
 if(!origin)return false;
 try{return new URL(origin).origin===new URL(request.url).origin;}catch{return false;}
}
export async function secureSecretMatch(provided,expected){
 if(typeof provided!=="string"||typeof expected!=="string"||provided.length<16||expected.length<32)return false;
 const [a,b]=await Promise.all([sha256Hex(provided),sha256Hex(expected)]);
 return equalBytes(encoder.encode(a),encoder.encode(b));
}
