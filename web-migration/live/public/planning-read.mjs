// One short-lived group per mounted workspace. Never share across writes or users.
export function planningReads(profile,delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 let current;
 async function read(request,account){
  for(let attempt=0;;attempt++){
   const response=await request();
   if(![502,503,504].includes(response.status))return response;
   const hint=response.headers.get("Retry-After")?.trim();
   const wait=!hint?(400+Math.random()*400)*2**attempt:/^\d+$/.test(hint)?Number(hint)*1000:Date.parse(hint)-Date.now();
   if(attempt===2||!Number.isFinite(wait)||wait>3000){
    const ray=response.headers.get("cf-ray")||"";
    response.body?.cancel().catch(()=>{});
    throw Error("Planning temporarily unavailable (HTTP "+response.status+")"+(/^[a-zA-Z0-9-]{1,80}$/.test(ray)?" · Ref "+ray:"")+". Please reload shortly.");
   }
   response.body?.cancel().catch(()=>{});
   await delay(Math.max(attempt?1000:350,wait));
   if(profile?.()!==account)throw new DOMException("Cancelled","AbortError");
  }
 }
 return (path,request)=>{
  if(!request){current=undefined;return;}
  const account=profile?.();
  if(path!=="/api/planning")return read(request,account);
  if(current&&current.account===account)return current.task.then(r=>r.clone());
  const item={account,task:read(request,account)};
  current=item;
  return item.task.finally(()=>{if(current===item)current=undefined;});
 };
}

export function missingMealServices(event){
 return (event.floorBasis||[]).filter(row=>row.pax>0&&!String(row.style||"").trim()&&!/^(reception|canap[eé]s)$/i.test(row.session)).map(row=>row.session);
}
export function planningFailure(message){
 return /does not provide an export|dynamically imported module/i.test(message)?"Save other open work, then reload this page to load matching modules. "+message:message;
}
