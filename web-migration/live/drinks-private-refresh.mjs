import {normalizePackageRequest} from "./public/drinks-package-master.mjs";

// Only uncommitted, unshared drafts without private offers or price overrides
// can be revalidated here. All commercial and PO guards also run in the write.
export function refreshUncommittedDrinksDraft(draft,{masterRevision,packages,sessions,requests}){
 const allowed=new Set(["selection","customRecipes","priceOverrides","masterRevision","shareWithClient","showPrices","status","classificationPending"]);
 const reject=()=>{throw Error("DRINKS_PRIVATE_REFRESH_REVIEW_REQUIRED");};
 if(!draft||draft.status!=="Draft"||draft.shareWithClient!==false||draft.showPrices===true||
    Object.keys(draft).some(k=>!allowed.has(k))||
    (draft.customRecipes!==undefined&&(!Array.isArray(draft.customRecipes)||draft.customRecipes.length))||
    (draft.priceOverrides!==undefined&&(!Array.isArray(draft.priceOverrides)||draft.priceOverrides.length))||
    (draft.selection?.special||[]).length)reject();
 let selection;
 try{selection=normalizePackageRequest(draft.selection,packages,sessions,requests);}catch{reject();}
 return {...draft,selection,masterRevision,shareWithClient:false,showPrices:false,classificationPending:true,status:"Draft"};
}
