// Read-only status projection using the same recipient snapshots as the mail sender.
// No emails are sent and no legacy booking declaration is accepted as proof of delivery.
import {staffingAgencyAllocations} from "./planning-mail.mjs";
import {financeStaffingProjection} from "./review22-staffing.mjs";
import {readOperationalExtras} from "./finance-extra-operational.mjs";
import {defaultCCLGLogistics,isWarehouseBlueRoute} from "./public/cclg-engine.mjs";
import {supplierRevision} from "./supplier-mail-revisions.mjs";
import {staffingRevision} from "./staffing-mail-revisions.mjs";
const kinds=["CCLG","Linen","Furniture","Ice"];
const status=(pending,changed,recorded)=>pending?"Check email":changed?"Resend required":recorded?"Submitted":"";
export async function planningMailStatus(db,events,data,venues,masters,{staff=true,orders=true}={}){
 const priorSup=new Map(),priorStaff=new Map(),pendingSup=new Set(),pendingStaff=new Set();
 for(let i=0;i<events.length;i+=40){
  const ids=events.slice(i,i+40).map(e=>e.id),q=ids.map(()=>"?").join(",");
  const [sup,staffing]=await Promise.all([
   orders?db.prepare("SELECT s.*,d.state FROM ops_supplier_mail_snapshots s JOIN po_mail_dispatch d ON d.dispatch_key=s.dispatch_key WHERE s.order_id IN ("+q+") ORDER BY s.rowid").bind(...ids).all():{results:[]},
   staff?db.prepare("SELECT s.*,d.state FROM ops_staffing_mail_snapshots s JOIN po_mail_dispatch d ON d.dispatch_key=s.dispatch_key WHERE s.event_id IN ("+q+") ORDER BY s.rowid").bind(...ids).all():{results:[]}
  ]);
  for(const r of sup.results||[]){const key=JSON.stringify([r.order_id,r.order_kind,r.recipient_key]);if(r.state==="pending")pendingSup.add(key);if(r.state==="submitted")priorSup.set(key,{snapshot:JSON.parse(r.snapshot_json)});}
  for(const r of staffing.results||[]){if(r.agency_id.startsWith("kitchen:"))continue;const key=JSON.stringify([r.event_id,r.agency_id]);if(r.state==="pending")pendingStaff.add(key);if(r.state==="submitted")priorStaff.set(key,{section:JSON.parse(r.section_json)});}
 }
 const result=new Map(),norm=globalThis.WeeklyMethod.norm;
 for(const e of events){
  const values={},venue=venues.find(v=>v.id===e.venueId),title=[e.date.split("-").reverse().join("/"),e.no?"Event "+e.no:"",venue?.name,e.title].filter(Boolean).join(" · ");
  for(const kind of orders?kinds:[]){
   const old=[...priorSup.keys()].filter(k=>{const [id,category]=JSON.parse(k);return id===e.id&&category===kind;});
   const pending=[...pendingSup].some(k=>{const [id,category]=JSON.parse(k);return id===e.id&&category===kind;});
   if(!old.length&&!pending)continue;
   const order=e[kind.toLowerCase()],groups=new Map();let unresolved=!!order?.routingUpdates?.length;
   for(const d of order?.deliveries||[]){
    if(!d.source||["Venue provided","Unassigned","Warehouse / Unit","Warehouse","Warehouse-ALC"].includes(d.source)||isWarehouseBlueRoute(d.source))continue;
    const matches=masters.vendors.filter(v=>norm(v.vendor_name)===norm(d.source));if(matches.length!==1){unresolved=true;continue;}
    const key=JSON.stringify([e.id,kind,String(matches[0].id)]),lines=groups.get(key)||[];
    lines.push(d.name+(d.variety?" ("+d.variety+")":"")+" · "+d.hall+" · "+(d.pack>1?d.order+" crate(s) × "+d.pack+" ("+d.qty+" required)":d.order+" "+(d.unit||"units")));groups.set(key,lines);
   }
   const changed=[...new Set([...old,...groups.keys()])].some(key=>{const lines=groups.get(key),current=lines?{reference:e.no||e.id,date:e.date,venue:venue?.name||"",event:title,logistics:defaultCCLGLogistics(e,venue||{},order?.logistics),lines:[...lines].sort()}:null;return !!supplierRevision(current,priorSup.get(key));});
   values[kind]=unresolved?"Review required":status(pending,changed,old.length>0);
  }
  if(staff){
   const old=[...priorStaff.keys()].filter(k=>JSON.parse(k)[0]===e.id),pending=[...pendingStaff].some(k=>JSON.parse(k)[0]===e.id);
   if(old.length||pending){
    const projection=financeStaffingProjection(e,null),source={...e,mailFinanceDemand:await readOperationalExtras(db,e.id),...projection.operations};
    const allocation=staffingAgencyAllocations(source,{...data,venues},venue,masters),groups=new Map([...allocation.sections].map(([id,section])=>[JSON.stringify([e.id,id]),section]));
    const blocked=allocation.warnings.some(w=>!w.endsWith(" has no assigned staffing to email."));
    const changed=[...new Set([...old,...groups.keys()])].some(k=>!!staffingRevision(groups.get(k)||null,priorStaff.get(k)));
    values.Staffing=blocked?"Review required":status(pending,changed,old.length>0);
   }
  }
  if(Object.keys(values).length)result.set(e.id,values);
 }
 return result;
}
