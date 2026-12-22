// Shared readable presentation of the existing calculation settings. Does not execute or change formula rules.
export const calculationFlows=Object.freeze({
 staffing:[["Event inputs","Guest counts, sessions, table counts and service style determine the staffing requirements."],["Service staffing","Buffet: round up guests ÷ guests per staff. Table service: round up the regular near/far weighted table ratios or premium table count × premium ratio. An explicit event ratio overrides the default."],["Reporting and briefing","Setup allowances and briefing rules determine when staff report."],["Shift optimisation","Capacity, overlaps, transport, breaks and shift limits determine staff reuse."],["Bar and closing","The existing bar matrix returns the first or second configured staff count within its guest thresholds. Beyond the second threshold it requires manual review. Closing staff and timing follow the event’s applicable closing rules."]],
 drinks:[["Event inputs","Guest count, meal, drinks package and service type determine applicable rules."],["Product rule","Choose the configured formula, individual units per guest or table, fixed quantity or guest band."],["Order quantity","Existing product and pack data determine order quantities; compare the current and proposed rules before saving."]],
 cclg:[["Event inputs","Select session, serving style, course and hall quantities."],["Item rule","Choose guest-based, table-based or fixed requirements, including a minimum where needed."],["Order quantity","The existing calculator compares the original and proposed quantity; crate rounding uses the selected pack."]],
 packages:[["Package details","Set the package type, duration and guest requirements."],["Category and eligible items","Set fixed inclusions, optional choices and selection limits. Recipe mappings determine ingredients."],["Calculation method","Use existing PO rules, recipe servings per guest or manual review as appropriate."],["Review and save","Validate mappings and compare the package configuration before applying the new master revision."]]
});
export function packageRecipeOptions(group,recipes=[]){
 const key=String(group?.id||"").toLowerCase(),name=String(group?.name||"").trim().toLowerCase();
 const mock=/mocktail/.test(key)||/mocktail/.test(name);
 const cocktail=!mock&&(/cocktail/.test(key)||/cocktail/.test(name));
 if(!mock&&!cocktail)return recipes;
 const categories=new Set(cocktail?["cocktail","cocktails","vodka","gin","whisky","whiskey","rum","tequila","martini","bubbly","pimms"]:["mocktail","mocktails","indian drink","indian drinks"]);
 return recipes.filter(r=>categories.has(String(r.category||"").trim().toLowerCase()));
}
export function mountCalculationGuide(host,kind){
 if(!host||!calculationFlows[kind])return;
 host.querySelector(":scope > .unified-calculation-guide")?.remove();
 const doc=host.ownerDocument,wrap=doc.createElement("section");wrap.className="unified-calculation-guide";
 const heading=doc.createElement("h3");heading.textContent="Calculation settings";wrap.append(heading);
 const nav=doc.createElement("nav");nav.className="unified-calculation-nav";nav.setAttribute("aria-label","Calculation settings");
 for(const [key,pane,label] of [["staffing","staffmatrix","Staffing"],["drinks","formulas","Drinks PO"],["cclg","cclgformulas","CCLG PO"],["packages","drinkpackages","Drinks Packages"]]){
  const target=doc.querySelector('[data-admin-tab="'+pane+'"]');if(!target||target.hidden)continue;
  const button=doc.createElement("button");button.type="button";button.textContent=label;button.className="secondary";button.setAttribute("aria-pressed",String(key===kind));button.addEventListener("click",()=>target.click());nav.append(button);
 }
 wrap.append(nav);
 const grid=doc.createElement("div");grid.className="unified-calculation-steps";
 for(const [i,[title,why]] of calculationFlows[kind].entries()){
  const step=doc.createElement("details");step.className="unified-calculation-step";step.open=i===0;
  const label=doc.createElement("summary");label.textContent=(i+1)+". "+title;
  const note=doc.createElement("p");note.textContent=why;step.append(label,note);grid.append(step);
 }
 wrap.append(grid);host.prepend(wrap);
}

// A scoped bulk edit remains inside the calculation toolbar. Capture the
// source revision and visible rule identities before showing Apply.
export function batchMealOperations(master,rows,meal,formula){
 if(typeof formula!=="string"||!formula.trim()||!rows.length||rows.length>50)throw Error("Enter a formula for 1–50 products.");
 return rows.map(({id,category,item})=>{
  if(!item||item.hybridMethod)throw Error("Review product overrides individually before replacing their formula.");
  const current=item.ruleIds||[];
  if(current.length>1)throw Error("Review products with multiple rules individually.");
  const code="batch-"+meal.toLowerCase()+"-"+id,values={rule_id:code,meal,group:category,package:"Any",ingredient_id:id,formula:formula.trim(),enabled:"TRUE",quantity_basis:"Individual"};
  const index=master.rows.findIndex(row=>String(row[0])===code||current.includes(String(row[0])));
  if(current.length&&index<0)throw Error("A saved formula changed. Refresh and review.");
  return index<0?{operation:"add",values}:{operation:"patch",index:index+master.rowStart,changes:{formula:values.formula,quantity_basis:"Individual"}};
 });
}
export async function openInlineMealBatch({button,rows,meal,load,current,save,status}){
 const toolbar=button.parentElement;toolbar.querySelector("[data-meal-batch]")?.remove();
 if(!rows.length||rows.length>50)return status("Filter to between 1 and 50 products to edit as a batch.",true);
 const doc=button.ownerDocument,panel=doc.createElement("div");panel.dataset.mealBatch="";panel.className="admin-form-actions";
 const note=doc.createElement("small");note.textContent=meal+" · "+rows.length+" visible products · individual items (not supplier packs). Existing quantity basis will become Individual.";
 const field=doc.createElement("input");field.placeholder="e.g. GST*0.5 or TBL*2";field.setAttribute("aria-label","Formula for visible products");
 const apply=doc.createElement("button");apply.type="button";apply.textContent="Apply "+rows.length+" rules";apply.disabled=true;
 const cancel=doc.createElement("button");cancel.type="button";cancel.textContent="Cancel";cancel.className="secondary";cancel.onclick=()=>panel.remove();
 panel.append(note,field,apply,cancel);button.after(panel);field.focus();
 try{const master=await load();if(!panel.isConnected)return;apply.disabled=false;
  apply.onclick=async()=>{
   if(!current())return status("Calculation view changed. Reopen the batch editor.",true);
   apply.disabled=true;
   try{await save(batchMealOperations(master,rows,meal,field.value),master.revision);panel.remove();}catch(e){status("Could not save batch: "+e.message,true);}finally{apply.disabled=false;}
  };
 }catch(e){panel.remove();status(e.message,true);}
}
