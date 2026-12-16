import {supplierRevision} from "./supplier-mail-revisions.mjs";
import {warehouseSource,namedVendorId} from "./warehouse-items.mjs";

// Only an unambiguous source/vendor pair can be issued automatically.
// All uncertain or offline communication remains a review blocker.
export function mixerSupplierReissuePlan({activeSources,defaults,vendors,history,pending,buildCurrent,offline=false,legacy=false}){
 const active=new Set(activeSources.filter(s=>!warehouseSource(s))),tasks=[],blockers=[];
 if(offline)blockers.push("Previously recorded manual supplier messages require separate reconciliation.");
 if(legacy)blockers.push("Earlier supplier email has no verified allocation snapshot; reconcile it before reissue.");
 if(pending.size)blockers.push("Previous supplier email status is unresolved. Check Sent Items before proceeding.");
 const routes=new Map();
 for(const [key,prior] of history){
  if(!prior.snapshot)continue;
  const [source,vendorId]=JSON.parse(key);
  if(warehouseSource(source))continue;
  if(!routes.has(source))routes.set(source,new Set());
  routes.get(source).add(String(vendorId));
 }
 for(const source of active){
  const ids=routes.get(source)||new Set(),id=namedVendorId(source)||defaults[source]||"";
  if(!id||ids.size>1||ids.size===1&&!ids.has(String(id))){blockers.push(source+" · supplier mapping requires review.");continue;}
  routes.set(source,new Set([String(id)]));
 }
 const counts=new Map();
 for(const ids of routes.values())for(const id of ids)counts.set(id,(counts.get(id)||0)+1);
 for(const [source,ids] of routes){
  if(ids.size!==1){blockers.push(source+" · multiple earlier suppliers.");continue;}
  const vendorId=[...ids][0],key=JSON.stringify([source,vendorId]),prior=history.get(key);
  const vendor=vendors.find(v=>String(v.id)===vendorId);
  if(!vendor?.mailGroup||prior?.to&&prior.to!==vendor.mailGroup||counts.get(vendorId)>1){blockers.push(source+" · supplier recipient or combined route requires review.");continue;}
  if(pending.has(key))continue;
  const current=active.has(source)?buildCurrent(source,vendorId,prior):null;
  if(active.has(source)&&!current?.lines?.length){blockers.push(source+" · revised supplier allocation is incomplete.");continue;}
  const diff=supplierRevision(current,prior);
  if(diff)tasks.push({key,source,vendorId,vendor:vendor.name,to:vendor.mailGroup,priorKey:prior?.dispatchKey||"",...diff});
 }
 return {tasks:tasks.sort((a,b)=>a.key.localeCompare(b.key)),blockers:[...new Set(blockers)].sort()};
}
export async function mixerReissueHeld(db,record){
 const requestId=JSON.parse(record.plan_json||"{}").mixerReissuePending;
 if(!requestId)return false;
 return !await db.prepare("SELECT 1 AS ok FROM ops_mixer_reissue_completion WHERE request_id=? AND order_id=? AND order_revision<=?").bind(requestId,record.id,record.revision).first();
}
