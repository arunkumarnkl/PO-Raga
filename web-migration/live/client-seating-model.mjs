import {validateSeating,validateFloorFixtures,defaultLayout} from "./public/event-seating.mjs";
const clean=(v,max)=>typeof v==="string"&&v.length<=max&&!/[\x00-\x1f]/.test(v)?v.trim():null;
const scopes=raw=>raw?.eventInfo?.sessions||[];
const hall=raw=>raw?.eventInfo?.hall||"";
export function clientSeatingProjection(raw){
 const tables=raw.seating||[],fixtures=raw.floorFixtures||[];
 if(!validateSeating(tables,scopes(raw),hall(raw))||!validateFloorFixtures(fixtures,scopes(raw),hall(raw)))return {floor:{tables:[],fixtures:[]},dietaryTables:[]};
 return {floor:{tables:tables.map((t,i)=>({id:t.id,session:t.session,hall:t.hall,number:t.number,capacity:t.capacity,layout:t.layout||defaultLayout(tables.filter(x=>x.session===t.session&&x.hall===t.hall).findIndex(x=>x.id===t.id),tables.filter(x=>x.session===t.session&&x.hall===t.hall).length)})),fixtures:fixtures.map(({session,hall,type,x,y,width,height,rotation})=>({session,hall,type,x,y,width,height,rotation}))},
 dietaryTables:tables.map(t=>({id:t.id,session:t.session,hall:t.hall,number:t.number,capacity:t.capacity,requirements:t.requirements.map(({seat,diet,allergy})=>({seat,diet,allergy}))}))};
}
export function normalizeClientDietary(input,model){
 if(input===undefined)return [];
 if(!["review","edit"].includes(model.permissions?.dietary)||!Array.isArray(input)||input.length>30)throw Error("INVALID_DIETARY_REQUEST");
 const seen=new Set();
 return input.map(r=>{
  if(!r||typeof r!=="object"||Array.isArray(r)||Object.keys(r).some(k=>!["tableId","seat","diet","allergy","notes"].includes(k)))throw Error("INVALID_DIETARY_REQUEST");
  const t=model.portal?.dietaryTables?.find(t=>t.id===r.tableId),key=JSON.stringify([r.tableId,r.seat]);
  const diet=clean(r.diet,120),allergy=clean(r.allergy,180),notes=clean(r.notes,240);
  if(!t||!Number.isInteger(r.seat)||r.seat<0||r.seat>t.capacity||seen.has(key)||[diet,allergy,notes].includes(null)||![diet,allergy,notes].some(Boolean))throw Error("INVALID_DIETARY_REQUEST");
  seen.add(key);
  return {tableId:t.id,session:t.session,hall:t.hall,number:t.number,seat:r.seat,diet,allergy,notes};
 });
}
export function applyClientDietary(raw,rows,selected){
 if(raw.proMenuApproval||!Array.isArray(rows)||!Array.isArray(selected)||!selected.length||new Set(selected).size!==selected.length||selected.some(i=>!Number.isInteger(i)||!rows[i]))throw Error("INVALID_DIETARY_SELECTION");
 const next=structuredClone(raw);
 if(!validateSeating(next.seating,scopes(raw),hall(raw)))throw Error("FLOOR_PLAN_REQUIRES_REVIEW");
 const applied=[];
 for(const i of selected){
  const r=rows[i],t=next.seating?.find(t=>t.id===r.tableId);
  if(!t||t.session!==r.session||t.hall!==r.hall||t.number!==r.number||r.seat>t.capacity)throw Error("FLOOR_PLAN_CHANGED");
  if(t.requirements.some(x=>x.seat===r.seat))throw Error("EXISTING_DIETARY_REQUIREMENT_REQUIRES_MANUAL_REVIEW");
  t.requirements.push({seat:r.seat,diet:r.diet,allergy:r.allergy,notes:r.notes});
  applied.push({tableId:t.id,seat:r.seat});
 }
 if(!validateSeating(next.seating,scopes(raw),hall(raw)))throw Error("INVALID_DIETARY_REQUEST");
 delete next.clientApprovalEvidence;
 return {data:next,applied};
}
