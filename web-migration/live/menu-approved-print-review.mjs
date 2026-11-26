import {lockedSummary} from './menu-approval-lock.mjs';
import {allowedDraftFormats} from './public/menu-renderer-preview-package.mjs';
const labels={'a4':'A4 Buffet Menu','a4-live':'Live Station A4','half-a4':'Table Menu Card','a8-grid':'A8 Tags','foldtags-grid':'Fold Tags','a6-grid':'A6 Tags','canape-grid':'Canapé Labels'};
const tags=new Set(['a8-grid','foldtags-grid','a6-grid','canape-grid']);
export function printReviewManifest(draft){
 const s=draft.snapshot,meals=new Map(s.sessions.map(m=>[m.id,m]));
 const formats=Object.entries(labels).map(([id,name])=>({id,name,dishes:0,tagCopies:tags.has(id)?0:null}));
 const unassigned=[];
 for(const d of s.items){
  const meal=meals.get(d.sessionId);if(!meal)throw Error('INVALID_PRINT_MEAL');
  const f=d.draftPrintFormats;
  if(!Array.isArray(f)||!f.length){unassigned.push({meal:meal.name,course:d.menuCourse,dish:d.name,reason:Array.isArray(f)?'No formats selected':'No explicit saved formats'});continue;}
  for(const id of f){
   const fmt=formats.find(x=>x.id===id);
   if(!fmt||!allowedDraftFormats(meal,d.menuCourse).includes(id))throw Error('INVALID_PRINT_FORMAT');
   fmt.dishes++;if(tags.has(id)){const n=d.draftTagCopies?.[id]??1;if(!Number.isInteger(n)||n<1||n>4)throw Error('INVALID_PRINT_COPIES');fmt.tagCopies+=n;}
  }
 }
 return {formats,unassigned,complete:unassigned.length===0,count:s.items.length};
}
// Reuse the verified immutable snapshot, NOT the current master or editable draft.
export function approvedPrintReview(sheet,model){
 const result=lockedSummary(JSON.parse(sheet.payload),sheet);
 if(!result?.locked||result.approvalStatus!=='Final'||result.revision!==model.revision||result.sourceRevision!==model.sourceRevision)throw Error('APPROVED_MENU_REVISION_REQUIRED');
 const draft=structuredClone(result.saved);
 const manifest=printReviewManifest(draft);
 // Never fall back to all eligible dishes in a final review. Missing selections
 // are shown as missing; they are not silently turned into service labels.
 for(const item of draft.snapshot.items)if(!Array.isArray(item.draftPrintFormats))item.draftPrintFormats=[];
 return {ok:true,sheetRevision:result.sourceRevision,menuRevision:result.revision,printReviewOnly:true,savedDraft:draft,manifest};
}
