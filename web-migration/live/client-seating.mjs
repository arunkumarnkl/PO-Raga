import {defaultLayout,validateSeating,validateFloorFixtures} from "./public/event-seating.mjs";
const shape=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
const text=(v,max)=>typeof v==="string"&&v.length<=max&&!/[\x00-\x1f]/.test(v);
const req=r=>({seat:r.seat,diet:r.diet,allergy:r.allergy});
export function projectClientSeating(raw){
 const info=raw.eventInfo||{},sessions=info.sessions||[],hall=info.hall||"";
 const tables=raw.seating||[],fixtures=raw.floorFixtures||[];
 if(!validateSeating(tables,sessions,hall)||!validateFloorFixtures(fixtures,sessions,hall))return {floorPlan:{tables:[],fixtures:[]},dietaryTables:[]};
 const identity=t=>({id:t.id,session:t.session,hall:t.hall,number:t.number,capacity:t.capacity});
 return {floorPlan:{tables:tables.map(t=>({...identity(t),layout:t.layout||null})),fixtures:fixtures.map(f=>({session:f.session,hall:f.hall,type:f.type,x:f.x,y:f.y,width:f.width,height:f.height,rotation:f.rotation}))},dietaryTables:tables.map(t=>({...identity(t),requirements:t.requirements.map(req)}))};
}
export function normalizeClientDietary(input,model){
 if(input===undefined)return [];
 if(!model.portal||!["review","edit"].includes(model.permissions?.dietary)||!Array.isArray(model.portal.dietaryTables)||!Array.isArray(input)||input.length>40)throw Error("INVALID_DIETARY_REQUEST");
 const keys=new Set();
 return input.map(x=>{
  if(!shape(x,["tableId","seat","diet","allergy"])||!text(x.tableId,64)||!text(x.diet,120)||!text(x.allergy,180)||!Number.isInteger(x.seat)||(!x.diet.trim()&&!x.allergy.trim()))throw Error("INVALID_DIETARY_REQUEST");
  const table=model.portal.dietaryTables.find(t=>t.id===x.tableId),key=JSON.stringify([x.tableId,x.seat]);
  if(!table||x.seat<0||x.seat>table.capacity||keys.has(key))throw Error("INVALID_DIETARY_REQUEST");
  keys.add(key);
  const before=table.requirements.find(r=>r.seat===x.seat)||null,after={seat:x.seat,diet:x.diet.trim(),allergy:x.allergy.trim()};
  if(before&&before.diet===after.diet&&before.allergy===after.allergy)throw Error("UNCHANGED_DIETARY_REQUEST");
  return {tableId:table.id,number:table.number,session:table.session,hall:table.hall,capacity:table.capacity,before,after};
 });
}
export function applyClientDietary(raw,evidence,permissions,event){
 if(raw.proMenuApproval||evidence?.decision!=="changes"||evidence.reviewed!==true||permissions.dietary!=="edit")throw Error("CLIENT_REVIEW_STALE");
 const changes=evidence.proposals?.dietaryChanges;
 if(!Array.isArray(changes)||!changes.length||changes.length>40)throw Error("INVALID_DIETARY_REQUEST");
 const projected=projectClientSeating(raw),canonical=normalizeClientDietary(changes.map(c=>({tableId:c.tableId,...c.after})),{portal:projected,permissions});
 if(JSON.stringify(canonical)!==JSON.stringify(changes))throw Error("DIETARY_REQUIREMENTS_CHANGED");
 const data=structuredClone(raw);
 for(const change of canonical){
  const t=data.seating.find(t=>t.id===change.tableId),index=t.requirements.findIndex(r=>r.seat===change.after.seat);
  if(index<0)t.requirements.push({...change.after,notes:""});
  else t.requirements[index]={...t.requirements[index],...change.after};
 }
 if(!validateSeating(data.seating,event.sessions,event.hall))throw Error("SEATING_REQUIRES_REVIEW");
 delete data.clientApprovalEvidence;
 return {data,changes:canonical};
}
export function dietaryRequestSummary(changes=[]){
 return changes.map(c=>[c.session,c.hall,"Table "+c.number,c.after.seat?"Seat "+c.after.seat:"Whole table",c.before?"Change requirement":"Add requirement",c.after.diet,c.after.allergy?"Allergy: "+c.after.allergy:""].filter(Boolean).join(" · "));
}
