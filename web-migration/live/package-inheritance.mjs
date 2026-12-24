
// Extend selection choices, not fixed inclusions or quantities.
export function inheritPackageChoices(input,options={}){
 const packages=structuredClone(input);
 const byId=new Map(packages.map(p=>[p.id,p]));
 const active=id=>{
  const p=byId.get(id);
  return p&&p.enabled!==false?p:null;
 };
 const norm=s=>String(s||"").trim().toLowerCase();
 const categories=new Map((options.products||[])
  .map(p=>[p.id,norm(p.category)]));

 const equivalent=(a,b)=>
  norm(a.label)===norm(b.label)||
  Boolean(a.ref&&b.ref&&a.ref===b.ref);

 function append(target,choices,excluded=[]){
  if(!target||target.fixed||target.ownChoices)return;
  for(const c of choices){
   if([...target.choices,...excluded].some(x=>equivalent(x,c)))continue;
   target.choices.push({label:c.label,ref:c.ref||""});
  }
 }

 function group(p,id){
  return p.groups.find(g=>g.id===id);
 }

 function optional(p,id,name,source,excluded=[]){
  if(!source)return;
  let target=group(p,id);
  if(!target){
   target={
    id,name,kind:source.kind,fixed:false,
    limit:null,choices:[],formula:structuredClone(source.formula)
   };
   append(target,source.choices,excluded);
   if(target.choices.length)p.groups.push(target);
  }else append(target,source.choices,excluded);
 }

 const softGold=active("gold-soft");
 const silver=active("silver-soft");

 if(softGold&&silver){
  for(const g of silver.groups){
   const target=group(softGold,g.id);
   if(target&&target.kind===g.kind)
    append(target,g.choices);
  }
 }

 for(const [id,lowerIds] of [
  ["gold",[]],
  ["diamond",["gold"]],
  ["platinum",["gold","diamond"]]
 ]){
  const p=active(id);
  if(!p)continue;

  for(const soft of [silver,softGold].filter(Boolean)){
   optional(p,"fizzy-extra","Additional soft drink choices",
    group(soft,"fizzy"),group(p,"fizzy")?.choices||[]);
   optional(p,"juice","Fruit juice choices",group(soft,"juice"));
   const table=group(soft,"table-juice");
   if(table)append(group(p,"table-juice"),table.choices);
  }

  for(const lowerId of lowerIds){
   const lower=active(lowerId);
   if(!lower)continue;

   for(const g of lower.groups){
    if(g.id==="welcome")continue;

    if(id==="platinum"&&g.id==="shots"){
     for(const choice of g.choices){
      const category=categories.get(choice.ref)||"";
      if(/^tequila/i.test(choice.label)||category==="tequila")
       append(group(p,"shots-0"),[choice]);
      else if(/liqueur|appretif|aperitif/.test(category)||
       ["sambuca","kahlua","baileys"].includes(norm(choice.label)))
       append(group(p,"shots-1"),[choice]);
     }
     continue;
    }

    const target=group(p,g.id);
    if(!target||target.kind!==g.kind)continue;

    // Empty recipe groups use the complete dynamic recipe catalogue.
    if(target.kind==="recipe"&&!target.choices.length)continue;

    append(target,g.choices);
   }
  }
 }
 return packages;
}
