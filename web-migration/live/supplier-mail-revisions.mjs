// Supplier-scoped immutable snapshots. Never infer that a draft was sent.
export function supplierRevision(current,previous){
 if(!current&&!previous?.snapshot)return null;
 if(current&&previous?.snapshot&&JSON.stringify(current)===JSON.stringify(previous.snapshot))return null;
 if(!current)return {type:"Cancellation",removed:previous.snapshot.lines,next:null};
 const removed=(previous?.snapshot?.lines||[]).filter(line=>!current.lines.includes(line));
 return {type:previous?.snapshot?"Revised":previous?"Reinstated":"New",removed,next:current};
}
export async function supplierMailHistory(db,orderId,kind){
 const r=await db.prepare("SELECT s.*,d.state FROM ops_supplier_mail_snapshots s JOIN po_mail_dispatch d ON d.dispatch_key=s.dispatch_key WHERE s.order_id=? AND s.order_kind=? ORDER BY s.rowid").bind(orderId,kind).all();
 const history=new Map(),pending=new Set();
 for(const x of r.results||[]){
  if(x.state==="pending")pending.add(x.recipient_key);
  if(x.state==="submitted")history.set(x.recipient_key,{key:x.recipient_key,to:x.recipient,snapshot:JSON.parse(x.snapshot_json),dispatchKey:x.dispatch_key});
 }
 return {history,pending};
}
export async function stageSupplierMailSnapshot(db,dispatchKey,x){
 if(!x)return;
 await db.prepare("INSERT OR IGNORE INTO ops_supplier_mail_snapshots(dispatch_key,order_id,order_kind,recipient_key,recipient,snapshot_json) VALUES(?,?,?,?,?,?)").bind(dispatchKey,x.orderId,x.kind,x.key,x.to,JSON.stringify(x.next)).run();
}
