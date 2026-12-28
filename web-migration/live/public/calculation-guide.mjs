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
 const categories=new Set(cocktail?["cocktail","cocktails","vodka","gin","whisky","whiskey","rum","tequila","martini","bubbly","pimms"]:["mocktail","mocktails"]);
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
