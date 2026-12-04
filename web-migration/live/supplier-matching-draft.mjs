const reply=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
const fail=(error,status=422)=>reply({ok:false,error},status);
export function cleanMatchingDraft(input){
 if(!input||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0||!Array.isArray(input.rows)||input.rows.length>1001)throw Error("INVALID_MATCHING_DRAFT");
 const rows=input.rows.map(row=>{
  if(!Array.isArray(row)||row.length>64)throw Error("INVALID_MATCHING_DRAFT");
  return row.map(v=>{
   if(v==null)return "";
   if(!["string","number","boolean"].includes(typeof v)||typeof v==="number"&&!Number.isFinite(v))throw Error("INVALID_MATCHING_DRAFT");
   const s=String(v);if(s.length>500||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s))throw Error("INVALID_MATCHING_DRAFT");return s;
  });
 });
 const payload=JSON.stringify(rows);if(payload.length>500000)throw Error("MATCHING_DRAFT_TOO_LARGE");
 return {expectedRevision:input.expectedRevision,payload};
}
export async function supplierMatchingDraftRoute(request,db,actor){
 if(!["GET","POST"].includes(request.method))return fail("METHOD_NOT_ALLOWED",405);
 if(!actor)return fail("ROLE_FORBIDDEN",403);
 if(request.method==="GET"){
  const row=await db.prepare("SELECT revision,payload,updated_at FROM ops_supplier_matching_drafts WHERE actor_id=?").bind(actor).first();
  return reply({ok:true,revision:row?.revision||0,rows:row?JSON.parse(row.payload):[],updatedAt:row?.updated_at||null});
 }
 let input;try{input=cleanMatchingDraft(await request.json());}catch(e){return fail(e.message==="MATCHING_DRAFT_TOO_LARGE"?e.message:"INVALID_MATCHING_DRAFT");}
 const {expectedRevision,payload}=input;
 const statement=expectedRevision===0?db.prepare("INSERT OR IGNORE INTO ops_supplier_matching_drafts(actor_id,revision,payload) VALUES(?,1,?)").bind(actor,payload):
 db.prepare("UPDATE ops_supplier_matching_drafts SET payload=?,revision=revision+1,updated_at=unixepoch() WHERE actor_id=? AND revision=?").bind(payload,actor,expectedRevision);
 const result=await statement.run();if(!result.meta?.changes)return fail("MATCHING_DRAFT_REVISION_CONFLICT",409);
 return reply({ok:true,revision:expectedRevision+1});
}
