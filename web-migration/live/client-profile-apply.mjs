// Apply only explicitly selected, structured profile changes from a submitted receipt.
// Free-text requests and commercial/operational changes require their dedicated workflows.
const fields=Object.freeze({
 contactName:{label:"Client contact name",section:"contact",key:"clientContactName",max:80},
 contactPhone:{label:"Client contact phone",section:"contact",key:"clientContactPhone",max:35},
 bride:{label:"Bride name",section:"personalisation",key:"brideName",max:90},
 groom:{label:"Groom name",section:"personalisation",key:"groomName",max:90},
 welcome:{label:"Welcome message",section:"personalisation",key:"welcomeNote",max:300}
});
export function clientProfileChanges(raw,receipt,permissions){
 if(!raw||raw.proMenuApproval||receipt?.decision!=="changes"||receipt.reviewed!==true)return [];
 const proposals=receipt.proposals||{},source={...proposals.portal,...proposals.selection?.preferences};
 return Object.entries(fields).flatMap(([id,f])=>{
  if(permissions?.[f.section]!=="edit"||f.section==="contact"&&!raw.eventInfo)return [];
  const value=source[id];
  if(typeof value!=="string"||!value.trim()||value.length>f.max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))return [];
  const before=(f.section==="contact"?raw.eventInfo[f.key]:raw[f.key])||"";
  return before===value.trim()?[]:[{id,label:f.label,before,after:value.trim()}];
 });
}
export function applyClientProfileChanges(raw,receipt,permissions,selected){
 const available=clientProfileChanges(raw,receipt,permissions);
 if(!Array.isArray(selected)||!selected.length||new Set(selected).size!==selected.length||selected.some(id=>!available.some(x=>x.id===id)))throw Error("INVALID_CLIENT_PROFILE_SELECTION");
 const next=structuredClone(raw),changes=available.filter(x=>selected.includes(x.id));
 for(const change of changes){
  const f=fields[change.id];if(f.section==="contact")next.eventInfo[f.key]=change.after;else next[f.key]=change.after;
 }
 // New material revision cannot inherit client acceptance evidence.
 delete next.clientApprovalEvidence;
 return {data:next,changes};
}
