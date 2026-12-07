// Bound independently growing public UI groups; the deployment-size limit remains separate.
export function partitionPlanningAssets(assets){
 const core={},workspace={};
 for(const [name,source] of Object.entries(assets)){
  if(typeof source!=="string")throw Error("Invalid Planning asset "+name);
  (name==="/planning.mjs"?workspace:core)[name]=source;
 }
 const coreEncoded=JSON.stringify(core),workspaceEncoded=JSON.stringify(workspace);
 // December consolidated matrix release measured core 165363, workspace 260893.
 // Retain independent finite guards and require the deployment dry-run separately.
 const budgets={core:170000,workspace:270000,total:440000};
 const sizes={core:coreEncoded.length,workspace:workspaceEncoded.length,total:JSON.stringify(assets).length};
 for(const k of Object.keys(budgets))if(sizes[k]>budgets[k])throw Error("Public Planning assets exceed Worker embedding limit ("+k+": "+sizes[k]+" / "+budgets[k]+" encoded characters)");
 return {coreEncoded,workspaceEncoded,sizes,budgets};
}
