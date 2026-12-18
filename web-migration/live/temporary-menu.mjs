import {requireMasterSelection} from "./menu-master-selection.mjs";
import {normalizeSavedDraft} from "./public/menu-saved-draft.mjs";
const reply=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store"}});
const fail=(error,status=422)=>reply({ok:false,error},status);
export function cleanTemporaryMenu(input){
 const draft=normalizeSavedDraft(input);
 if(draft.sourceRevision!==1||draft.snapshot.items.length>500||draft.snapshot.sessions.length>20)throw Error("INVALID_TEMPORARY_MENU");
 draft.snapshot.planningEventNo="";
 draft.snapshot.name=draft.snapshot.title.trim()||draft.snapshot.name.trim()||"Temporary menu";
 for(const d of Object.values(draft.designs)){delete d.coupleLogoRef;delete d.aiBorderRef;}
 const payload=JSON.stringify(draft);if(payload.length>750000)throw Error("TEMPORARY_MENU_TOO_LARGE");
 return {draft,payload,title:draft.snapshot.name};
}
export async function temporaryMenuRoute(request,db,owner){
 if(!owner)return fail("ROLE_FORBIDDEN",403);
 const id=new URL(request.url).searchParams.get("id")||"";
 if(id&&!/^[a-f0-9-]{36}$/.test(id))return fail("INVALID_TEMPORARY_MENU");
 if(request.method==="GET"){
  if(!id){const rows=(await db.prepare("SELECT id,title,revision,updated_at FROM ops_temporary_menu_drafts WHERE owner_id=? ORDER BY updated_at DESC,id LIMIT 200").bind(owner).all()).results||[];return reply({ok:true,menus:rows});}
  const row=await db.prepare("SELECT revision,payload FROM ops_temporary_menu_drafts WHERE id=? AND owner_id=?").bind(id,owner).first();
  return row?reply({ok:true,id,revision:row.revision,draft:JSON.parse(row.payload)}):fail("TEMPORARY_MENU_NOT_FOUND",404);
 }
 if(request.method!=="POST")return fail("METHOD_NOT_ALLOWED",405);
 let input;try{input=await request.json();}catch{return fail("INVALID_TEMPORARY_MENU");}
 if(!Number.isSafeInteger(input?.expectedRevision)||input.expectedRevision<0||(!id&&input.expectedRevision!==0)||(id&&input.expectedRevision<1))return fail("INVALID_TEMPORARY_MENU_REVISION");
 let cleaned;try{cleaned=cleanTemporaryMenu(input.draft);}catch(e){return fail(e.message);}
 const prior=id?await db.prepare("SELECT payload FROM ops_temporary_menu_drafts WHERE id=? AND owner_id=? AND revision=?").bind(id,owner,input.expectedRevision).first():null;
 if(id&&!prior)return fail("TEMPORARY_MENU_REVISION_CONFLICT",409);
 try{await requireMasterSelection(db,cleaned.draft.snapshot.items,prior?JSON.parse(prior.payload).snapshot.items:[]);}
 catch{return fail("SELECT_ACTIVE_ALLERGEN_MASTER_DISH",409);}
 const key=id||crypto.randomUUID();
 const result=id?await db.prepare("UPDATE ops_temporary_menu_drafts SET title=?,payload=?,revision=revision+1,updated_at=unixepoch() WHERE id=? AND owner_id=? AND revision=?").bind(cleaned.title,cleaned.payload,key,owner,input.expectedRevision).run():await db.prepare("INSERT INTO ops_temporary_menu_drafts(id,owner_id,title,revision,payload) VALUES(?,?,?,1,?)").bind(key,owner,cleaned.title,cleaned.payload).run();
 if(result.meta?.changes!==1)return fail("TEMPORARY_MENU_REVISION_CONFLICT",409);
 return reply({ok:true,id:key,revision:input.expectedRevision+1,sourceRevision:1});
}
