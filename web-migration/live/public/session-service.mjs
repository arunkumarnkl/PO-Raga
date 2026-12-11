// Shared contract for operational service selections. Display names and enabled
// options come from the database; supported renderer mappings remain explicit.
const modes=["Buffet","Buffet Multi","Plated Service","Thali","Bowl Food","Canapé","Live Station","Mixed","Other"];
const courses=["Starter","Main Course","Dessert","Canapé","Live Station","Single Menu"];
const courseModes=["Buffet","Plated Service","Thali","Bowl Food","Canapé","Live Station","Other"];
export function normalizeSessionService(row,prior={}){
 const style=row?.style??prior?.style??"";
 const selection=row?.courseSelection??prior?.courseSelection??[];
 if(typeof style!=="string"||style.length>60||/[\x00-\x1f<>]/.test(style)||!Array.isArray(selection)||selection.length>12)return null;
 // Older style labels remain available for review until explicitly replaced.
 const names=new Set(),clean=[];
 for(const c of selection){
  if(!c||typeof c!=="object"||Array.isArray(c)||Object.keys(c).some(k=>!["course","style"].includes(k))||!courses.includes(c.course)||!courseModes.includes(c.style)||names.has(c.course))return null;
  names.add(c.course);clean.push({course:c.course,style:c.style});
 }
 return {...(style?{style}:{}),...(clean.length?{courseSelection:clean}:{})};
}
export const requiresCourseSelection=style=>["Plated Service","Buffet Multi","Mixed","Other"].includes(style);
export const defaultCourseSelection=style=>requiresCourseSelection(style)?["Starter","Main Course","Dessert"].map(course=>({course,style:style==="Buffet Multi"?"Buffet":style==="Mixed"||style==="Other"?"Other":"Plated Service"})):[];
export function sessionServiceIssues(sessions,catalogue){
 const issues=[],allowed=new Set((catalogue||[]).map(x=>x.id));
 for(const s of sessions||[]){
  if(!s.name||Number(s.pax)<=0)continue;
  if(!s.style||!allowed.has(s.style))issues.push(s.name+": select service type");
  else if(requiresCourseSelection(s.style)&&!s.courseSelection?.length)issues.push(s.name+": select courses");
  if(!s.hall?.trim())issues.push(s.name+": select hall");
 }
 return issues;
}
export function validServiceCatalogue(rows){
 return Array.isArray(rows)&&rows.length>0&&rows.every(r=>r&&modes.includes(r.id)&&typeof r.label==="string"&&r.label.length>0&&r.label.length<=80)&&new Set(rows.map(r=>r.id)).size===rows.length;
}
export const courseNames=courses,courseServiceModes=courseModes;
