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

