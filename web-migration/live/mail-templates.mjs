export const DEFAULT_TEMPLATES=Object.freeze({
 staffingSubject:"Ragasaan staffing plan · {{recipient}} · {{date}}",
 staffingBody:"Hi,\n\nPlease review and confirm staffing for the following events.\n\n{{details}}\n\nRegards,\nRagasaan Events Team",
 poSubject:"{{type}} purchase order · {{reference}} · {{venue}}",
 poBody:"Hi,\n\nPlease process the following purchase order.\n\n{{details}}\n\nRegards,\nRagasaan Events Team"
});
const allowed={staffing:new Set(["recipient","date","details"]),po:new Set(["type","reference","venue","date","recipient","details"])};
export function validateTemplates(input){
 const result={};
 for(const kind of Object.keys(allowed)){
  for(const field of ["Subject","Body"]){
   const key=kind+field,value=input?.[key];
   if(typeof value!=="string"||!value.trim()||value.length>(field==="Subject"?180:5000)||
    (field==="Subject"?/[\x00-\x1f\x7f]/:/[\x00-\x08\x0b-\x1f\x7f]/).test(value))throw Error("INVALID_MAIL_TEMPLATE");
   const names=[...value.matchAll(/\{\{(\w+)\}\}/g)].map(m=>m[1]);
   if(names.some(n=>!allowed[kind].has(n)||(field==="Subject"&&n==="details"))||
    value.replace(/\{\{\w+\}\}/g,"").match(/\{\{|\}\}/)||
    field==="Body"&&names.filter(n=>n==="details").length!==1)throw Error("INVALID_MAIL_TEMPLATE");
   result[key]=value.trim();
  }
 }
 return result;
}
export async function getMailTemplates(env){
 if(!env.DB)return DEFAULT_TEMPLATES;
 try{
  const row=await env.DB.prepare("SELECT templates FROM po_email_templates WHERE singleton=1").first();
  return row?validateTemplates(JSON.parse(row.templates)):DEFAULT_TEMPLATES;
 }catch(e){if(/no such table: po_email_templates/i.test(e.message))return DEFAULT_TEMPLATES;throw e;}
}
export function renderMail(templates,kind,values){
 const render=value=>value.replace(/\{\{(\w+)\}\}/g,(_,key)=>String(Object.hasOwn(values,key)?values[key]??"":""));
 return {subject:render(templates[kind+"Subject"]).replace(/[\r\n]+/g," ").slice(0,240),
  body:render(templates[kind+"Body"])};
}
