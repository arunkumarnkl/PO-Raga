export async function requireMasterSelection(db,items,old=[]){
 const kept=new Map(old.map(i=>[i.eventUid,i]));
 const added=new Set();
 for(const item of items){
  const prior=kept.get(item.eventUid);kept.delete(item.eventUid);
  if(!prior||prior.id!==item.id||prior.name!==item.name)added.add(item.id);
 }
 const ids=[...added];
 for(let i=0;i<ids.length;i+=80){
  const batch=ids.slice(i,i+80);
  const rows=await db.prepare("SELECT id,name FROM ms_dishes WHERE archived=0 AND id IN ("+batch.map(()=>"?").join(",")+")").bind(...batch).all();
  const active=new Map(rows.results.map(r=>[r.id,r.name]));
  if(rows.results.length!==batch.length||items.some(item=>active.has(item.id)&&active.get(item.id)!==item.name&&!old.some(prior=>prior.eventUid===item.eventUid&&prior.id===item.id&&prior.name===item.name)))throw Error("SELECT_ACTIVE_ALLERGEN_MASTER_DISH");
 }
}
