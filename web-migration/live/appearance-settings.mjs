// Authenticated appearance endpoint; callers cannot select another user's record.
export const defaultAppearance=Object.freeze({mode:"system",density:"compact",accent:"#293c50"});
export const defaultPersonalAppearance=Object.freeze({mode:"inherit",density:"inherit"});
export function validateAppearance(input,global){
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const keys=global?["mode","density","accent"]:["mode","density"];
 if(Object.keys(input).length!==keys.length||!keys.every(k=>Object.hasOwn(input,k)))return null;
 if(!(global?["system","light","dark","legacy"]:["inherit","system","light","dark"]).includes(input.mode))return null;
 if(!(global?["compact","comfortable"]:["inherit","compact","comfortable"]).includes(input.density))return null;
 if(global&&!(typeof input.accent==="string"&&/^#[0-9a-f]{6}$/i.test(input.accent)))return null;
 return global?{mode:input.mode,density:input.density,accent:input.accent.toLowerCase()}:{mode:input.mode,density:input.density};
}
export async function appearanceRoute(request,db,session,{json,fault,body,csrfOkay,now}){
 if(!session?.id)return fault(401,"LOGIN_REQUIRED");
 if(session.must_reset)return fault(403,"PASSWORD_CHANGE_REQUIRED");
 const global=new URL(request.url).pathname==="/api/appearance/defaults";
 const read=async()=>({ok:true,defaults:(await db.prepare("SELECT mode,density,accent FROM ops_appearance_defaults WHERE singleton=1").first())||defaultAppearance,
 personal:(await db.prepare("SELECT mode,density FROM ops_user_appearance WHERE user_id=?").bind(session.id).first())||defaultPersonalAppearance});
 if(request.method==="GET")return json(await read());
 if(request.method!=="POST")return fault(405,"METHOD_NOT_ALLOWED");
 if(global&&session.role!=="Admin")return fault(403,"ADMIN_REQUIRED");
 if(!csrfOkay(request,session))return fault(403,"CSRF_CHECK_FAILED");
 const value=validateAppearance(await body(request),global);
 if(!value)return fault(422,"INVALID_APPEARANCE");
 const stamp=now();
 const statement=global?db.prepare("INSERT INTO ops_appearance_defaults(singleton,mode,density,accent,updated_by,updated_at) VALUES(1,?,?,?,?,?) ON CONFLICT(singleton) DO UPDATE SET mode=excluded.mode,density=excluded.density,accent=excluded.accent,updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(value.mode,value.density,value.accent,session.id,stamp):
 db.prepare("INSERT INTO ops_user_appearance(user_id,mode,density,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET mode=excluded.mode,density=excluded.density,updated_at=excluded.updated_at").bind(session.id,value.mode,value.density,stamp);
 await db.batch([statement,db.prepare("INSERT INTO auth_events(id,actor_id,action,created_at) VALUES(?,?,?,?)").bind(crypto.randomUUID(),session.id,global?"appearance_defaults_updated":"personal_appearance_updated",stamp)]);
 return json(await read());
}
