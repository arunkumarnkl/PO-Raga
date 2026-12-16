import {calculateDrinksCharge} from "./drinks-package-commercial.mjs";
import {isMixerGroup,normalizeMixerUpgrades} from "./public/drinks-package-master.mjs";
import {categoryLabel} from "./po-engine.mjs";

// Server-side read-only preview. A mixer quote is separate from the contracted
// package and wine service; no commercial or PO record is written by this function.
export function previewMixerUpgrade({selection,packages,sessions,products,format,vatBasis,vatBasisPoints}){
 if(!["Regular","Canned","Glass Btl"].includes(format))throw Error("INVALID_MIXER_FORMAT");
 if(!["inclusive","exclusive"].includes(vatBasis)||![0,500,2000].includes(vatBasisPoints))throw Error("INVALID_DRINKS_VAT");
 const p=packages.find(x=>x.id===selection?.alcohol?.packageId&&x.type==="alcohol"&&x.enabled!==false);
 if(!p)throw Error("ALCOHOL_PACKAGE_REQUIRED");
 const covered=sessions.filter(s=>["Reception","Dinner"].includes(s.name));
 if(!covered.length||covered.some(s=>!Number.isSafeInteger(s.pax)||s.pax<0||s.pax>100000))throw Error("INVALID_MIXER_UPGRADE_PAX");
 const pax=Math.max(...covered.map(s=>s.pax));
 if(!pax)throw Error("INVALID_MIXER_UPGRADE_PAX");
 const base={packageId:p.id,format,sessions:covered.map(s=>({name:s.name,pax:s.pax})),pax,vatBasis,vatBasisPoints};
 if(format==="Regular")return {...base,priceBasis:null,incrementPence:0,netPence:0,vatPence:0,grossPence:0,replacements:[],approvalRequired:false,previewOnly:true};
 const upgrade=(normalizeMixerUpgrades(p.mixerUpgrades,p.groups)||[]).find(u=>u.format===format);
 if(!upgrade)throw Error("MIXER_FORMAT_NOT_CONFIGURED");
 const regular=p.groups.filter(g=>g.kind==="product"&&isMixerGroup(g)).flatMap(g=>g.choices.map(c=>({groupId:g.id,label:c.label,ref:c.ref})));
 const regularRefs=new Set(regular.map(c=>c.ref));
 const product=ref=>products.find(x=>x.id===ref&&categoryLabel(x)==="Mixers");
 if(regularRefs.size!==regular.length||regular.some(c=>!product(c.ref)))throw Error("REGULAR_MIXER_MAPPING_REVIEW_REQUIRED");
 const replacements=upgrade.mappings.map(m=>{
  const old=regular.find(c=>c.groupId===m.groupId&&c.label===m.label),next=product(m.ref);
  if(!old||!next||regularRefs.has(m.ref))throw Error("INVALID_MIXER_FORMAT_PRODUCT_REFERENCE");
  return {groupId:m.groupId,label:m.label,regularRef:old.ref,regularName:product(old.ref).label,premiumRef:m.ref,premiumName:next.label};
 });
 const billableUnits=upgrade.priceBasis==="fixed"?1:pax;
 const {package:line}=calculateDrinksCharge({classification:"add-on",pax:billableUnits,ratePence:upgrade.incrementPence,vatBasis,vatBasisPoints});
 return {...base,priceBasis:upgrade.priceBasis,incrementPence:upgrade.incrementPence,billableUnits,netPence:line.netPence,vatPence:line.vatPence,grossPence:line.grossPence,replacements,approvalRequired:true,previewOnly:true};
}

export async function readMixerUpgradeDraft(db,eventId){
 const row=await db.prepare("SELECT event_id,revision,status,payload FROM ops_mixer_upgrade_draft WHERE event_id=?").bind(eventId).first();
 return row?{revision:row.revision,status:row.status,...JSON.parse(row.payload)}:null;
}

// Every write is compare-and-swap against the exact server-generated quotation,
// package draft, master and planning revisions. No client-supplied monetary values.
export async function writeMixerUpgradeDraft({db,eventId,actor,action,input,quote,draft,masterRevision,planningRevision}){
 if(!["mixer-upgrade-save","mixer-upgrade-accept","mixer-upgrade-cancel"].includes(action)||typeof actor!=="string"||!actor.trim())throw Error("INVALID_MIXER_UPGRADE_ACTION");
 const old=await readMixerUpgradeDraft(db,eventId);
 if(!Number.isSafeInteger(input.mixerRevision)||input.mixerRevision!==(old?.revision||0))throw Error("MIXER_UPGRADE_REVISION_CONFLICT");
 const guard="EXISTS(SELECT 1 FROM weekly_planning_state WHERE singleton=1 AND revision=?) AND EXISTS(SELECT 1 FROM ops_drinks_package_requests WHERE event_id=? AND revision=? AND payload=?) AND COALESCE((SELECT revision FROM ops_drinks_package_master WHERE singleton=1),0)=? AND NOT EXISTS(SELECT 1 FROM ops_event_sheet WHERE event_id=? AND (status<>'Draft' OR planner_approved_at IS NOT NULL OR client_approved_at IS NOT NULL))";
 const args=[planningRevision,eventId,draft.revision,draft.payload,masterRevision,eventId];
 let result;
 if(action==="mixer-upgrade-save"){
  if(!quote?.approvalRequired||quote.grossPence<=0||JSON.stringify(input.quote)!==JSON.stringify(quote)||input.planningRevision!==planningRevision)throw Error("MIXER_UPGRADE_QUOTE_CHANGED");
  const payload=JSON.stringify({quote,masterRevision,draftRevision:draft.revision});
  result=await db.prepare("INSERT INTO ops_mixer_upgrade_draft(event_id,finance_extra_id,revision,status,payload,evidence,updated_by) SELECT ?,?,1,'Draft',?,'',? WHERE "+guard+" ON CONFLICT(event_id) DO UPDATE SET payload=excluded.payload,status='Draft',evidence='',revision=ops_mixer_upgrade_draft.revision+1,updated_by=excluded.updated_by,updated_at=unixepoch() WHERE ops_mixer_upgrade_draft.revision=?").bind(eventId,crypto.randomUUID(),payload,actor,...args,input.mixerRevision).run();
 }else{
  if(!old||old.status==="Cancelled")throw Error("MIXER_UPGRADE_DRAFT_REQUIRED");
  const accept=action==="mixer-upgrade-accept";
  if(accept&&(old.status!=="Draft"||old.masterRevision!==masterRevision||old.draftRevision!==draft.revision||JSON.stringify(old.quote)!==JSON.stringify(quote)||input.confirm!==true))throw Error("MIXER_UPGRADE_QUOTE_CHANGED");
  const evidence=typeof input.evidence==="string"?input.evidence.trim():"";
  if(!evidence||evidence.length>450||/[\x00-\x1f]/.test(evidence))throw Error("MIXER_UPGRADE_EVIDENCE_REQUIRED");
  result=await db.prepare("UPDATE ops_mixer_upgrade_draft SET status=?,evidence=?,revision=revision+1,updated_by=?,updated_at=unixepoch() WHERE event_id=? AND revision=? AND "+guard).bind(accept?"Client accepted":"Cancelled",evidence,actor,eventId,input.mixerRevision,...args).run();
 }
 if(!result.meta?.changes)throw Error("MIXER_UPGRADE_REVISION_CONFLICT");
 return readMixerUpgradeDraft(db,eventId);
}

 // An accepted quotation can be activated only against the exact saved package
 // draft and a fresh server recomputation, never a browser-supplied price.
 export function approvedMixerSnapshot({saved,quote,draftRevision,masterRevision,plannerAuthorised,hasLinkedOrder=false}){
  if(!saved||saved.status==="Cancelled")return null;
  if(!plannerAuthorised)throw Error("PLANNER_MIXER_APPROVAL_REQUIRED");
  if(saved.status!=="Client accepted"||saved.draftRevision!==draftRevision||saved.masterRevision!==masterRevision||JSON.stringify(saved.quote)!==JSON.stringify(quote)||!quote?.approvalRequired||!(quote.grossPence>0))throw Error("MIXER_UPGRADE_ACCEPTANCE_OR_REVISION_REQUIRED");
  if(hasLinkedOrder)throw Error("MIXER_PO_AMENDMENT_REQUIRED");
  return {revision:saved.revision,masterRevision,draftRevision,quote};
 }
 export function validateActivatedMixerSnapshot(snapshot,sessions){
  const q=snapshot?.quote;
  if(!q||!Number.isSafeInteger(snapshot.revision)||snapshot.revision<1||!q.approvalRequired||!Array.isArray(q.sessions))throw Error("MIXER_ACTIVATION_REVIEW_REQUIRED");
  const evening=sessions.filter(s=>["Reception","Dinner"].includes(s.name)).map(s=>({name:s.name,pax:s.pax})).sort((a,b)=>a.name.localeCompare(b.name));
  const accepted=[...q.sessions].sort((a,b)=>a.name.localeCompare(b.name));
  if(JSON.stringify(evening)!==JSON.stringify(accepted))throw Error("MIXER_ACTIVATED_PAX_CHANGED");
  return q;
 }

 // Public quote contains only agreed service and monetary terms. The revision
 // stays stable across acceptance (which itself advances the saved draft).
export function clientMixerQuote(saved,quote,draftRevision,masterRevision){
 if(!saved||saved.status==="Cancelled")return null;
 if(!["Draft","Client accepted"].includes(saved.status)||saved.draftRevision!==draftRevision||saved.masterRevision!==masterRevision||JSON.stringify(saved.quote)!==JSON.stringify(quote)||!quote.approvalRequired||quote.grossPence<=0)throw Error("MIXER_UPGRADE_QUOTE_CHANGED");
 const revision=saved.status==="Client accepted"?saved.revision-1:saved.revision;
 if(!Number.isSafeInteger(revision)||revision<1)throw Error("MIXER_UPGRADE_QUOTE_CHANGED");
 const {format,sessions,pax,priceBasis,billableUnits,incrementPence,vatBasis,vatBasisPoints,netPence,vatPence,grossPence}=quote;
 return {revision,draftRevision,masterRevision,format,sessions,pax,priceBasis,billableUnits,incrementPence,vatBasis,vatBasisPoints,netPence,vatPence,grossPence};
}
export function mixerReceiptEvidence(model,decision,proposals,sections){
 const q=model.drinks?.mixerQuote;
 if(!q||decision!=="accept"||proposals.drinks||proposals.guestCounts.length)return null;
 if(!model.portal||!sections?.includes("drinks"))throw Error("CLIENT_SECTION_REVIEW_REQUIRED");
 return {revision:q.revision,draftRevision:q.draftRevision,masterRevision:q.masterRevision,grossPence:q.grossPence,format:q.format};
}
