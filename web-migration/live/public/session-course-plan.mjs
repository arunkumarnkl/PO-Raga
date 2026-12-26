// Shared Event Sheet and Menu Studio course contract.
export const TABLE_COURSES=["Starter","Main Course","Dessert"];
export const DEFAULT_TABLE_COURSES=["Canapé","Live Station",...TABLE_COURSES];
export const canonicalServiceStyle=style=>/^(table service|plated)$/i.test(String(style||"").trim())?"Plated Service":String(style||"").trim();
export const isReception=name=>String(name||"").trim().toLowerCase()==="reception";
export function coursePlan(name,style,selection=[]){
 const mode=canonicalServiceStyle(style)||(isReception(name)?"Canapé":"");
 const selected=Array.isArray(selection)?selection:[];
 if(isReception(name)){
  const allowed=selected.filter(c=>["Canapé","Live Station"].includes(c?.course));
  const fallback=mode==="Live Station"?"Live Station":"Canapé";
  return {style:mode,courses:allowed.length?allowed.map(c=>({course:c.course,style:c.course})):[{course:fallback,style:fallback}]};
 }
 if(mode==="Plated Service"){
  const courses=selected.length?selected:DEFAULT_TABLE_COURSES.map(course=>({
   course,style:["Canapé","Live Station"].includes(course)?course:mode
  }));
  return {style:mode,courses};
 }
 return {style:mode,courses:selected};
}
