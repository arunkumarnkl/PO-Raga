const changed=()=>{throw Object.assign(Error("MIXER_AMENDMENT_PO_REVIEW_REQUIRED"),{status:409});};

// Recalculation must preserve the operator's explicit purchasing inputs.
export function checkReviewedInputs(before,after){
 for(const field of ["manualItems","componentOverrides","sourceOverrides","quantityOverrides","sourceAllocation","mealColumnOverrides","mealOverrides"]){
  const value=before[field];
  if(value&&Object.keys(value).length&&JSON.stringify(value)!==JSON.stringify(after[field]))changed();
 }
}

// D1 executes a batch transactionally. A rejected release rolls back the proposal.
// The final statement must also require the exact accepted proposal in SQL.
export async function commitReviewedMixerRelease(db,proposal,release){
 if(!proposal){
  if(!(await release.run()).meta?.changes)changed();
  return;
 }
 const results=await db.batch([proposal,release]);
 if(results.length!==2||results.some(r=>!r.meta?.changes))changed();
}
