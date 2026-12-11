import {mountRichNote,validRichNote} from "./rich-instructions.mjs";
// Arrangement templates are reusable labels, never copied guest or event notes.
export const ARRANGEMENT_LAYOUTS=["single","pair","rows"];
const clean=(v,max)=>typeof v==="string"&&v.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v)?v.trim():null;
const isObject=v=>!!v&&typeof v==="object"&&!Array.isArray(v);
const validId=v=>typeof v==="string"&&/^[a-zA-Z0-9-]{1,64}$/.test(v);
export function validateArrangements(input,{templates=false}={}){
 if(!Array.isArray(input)||input.length>30)return null;
 const seen=new Set(),out=[];
 for(const x of input){
  if(!isObject(x)||!validId(x.id)||seen.has(x.id)||!clean(x.title,100)||!ARRANGEMENT_LAYOUTS.includes(x.layout)||!Array.isArray(x.fields))return null;
  const allowed=templates?["id","title","layout","fields","defaultEnabled"]:["id","title","layout","fields","hidden","templateId"];
  if(Object.keys(x).some(k=>!allowed.includes(k)))return null;
  if(templates?typeof x.defaultEnabled!=="boolean":typeof x.hidden!=="boolean")return null;
  if(!templates&&x.templateId!==undefined&&!validId(x.templateId))return null;
  if(x.fields.length<1||x.fields.length>12||x.layout==="single"&&x.fields.length!==1||x.layout==="pair"&&x.fields.length!==2)return null;
  const fields=[];
  for(const f of x.fields){
   if(!isObject(f)||Object.keys(f).some(k=>!(templates?["label"]:["label","note","rich"]).includes(k)))return null;
   const label=clean(f.label,100);if(label===null)return null;
   if(templates)fields.push({label});
   else{const note=typeof f.note==="string"&&clean(f.note,4000)!==null?f.note:null;if(note===null)return null;if(f.rich!==undefined&&(!validRichNote(f.rich)||f.rich&&f.rich.text!==f.note))return null;fields.push({label,note,...(f.rich&&f.rich.text===note?{rich:f.rich}:{})});}
  }
  seen.add(x.id);out.push({id:x.id,title:clean(x.title,100),layout:x.layout,fields,...(templates?{defaultEnabled:x.defaultEnabled}:{hidden:x.hidden,...(x.templateId?{templateId:x.templateId}:{})})});
 }
 return out;
}
export function fromArrangementTemplate(t,id=t.id){
 return {id,title:t.title,layout:t.layout,templateId:t.id,hidden:false,fields:t.fields.map(f=>({label:f.label,note:""}))};
}
export function arrangementDefaults(templates){return (templates||[]).filter(t=>t.defaultEnabled).map(t=>fromArrangementTemplate(t));}
export function arrangementPrintRows(rows){
 return (Array.isArray(rows)?rows:[]).filter(x=>!x.hidden).map(x=>({title:x.title,fields:(x.fields||[]).filter(f=>String(f.note||"").trim())})).filter(x=>x.fields.length);
}
const labels={single:"Full-width note",pair:"Two columns",rows:"Boxed rows"};
function mountEditor(host,initial,{templates=[],master=false,editable=true,onSave}={}){
 const doc=host.ownerDocument,el=(tag,value)=>{const n=doc.createElement(tag);if(value!==undefined)n.textContent=value;return n;};
 let rows=structuredClone(initial||[]),showHidden=false,busy=false;
 const id=()=>doc.defaultView.crypto.randomUUID();
 const action=(label,title,fn)=>{const b=el("button",label);b.type="button";b.title=title;b.setAttribute("aria-label",title);b.onclick=fn;b.disabled=!editable;return b;};
 const input=(value,change,max=100)=>{const n=el("input");n.value=value;n.maxLength=max;n.disabled=!editable;n.oninput=()=>change(n.value);return n;};
 const status=el("p");status.setAttribute("role","status");status.className="ops-work-note";
 const list=el("div");list.className="ops-arrangement-list";const tools=el("div");tools.className="ops-work-actions";host.replaceChildren(list,tools,status);
 const mark=()=>{status.textContent=master?"Unsaved template changes.":"Unsaved arrangements · use Sync & Save.";};
 host.readArrangements=()=>structuredClone(rows);
 const render=()=>{
  list.replaceChildren();
  for(const [i,x] of rows.entries()){
   if(!master&&x.hidden&&!showHidden)continue;
   const section=el("section");section.className="ops-arrangement-card";section.dataset.arrangementLayout=x.layout;
   const head=el("div");head.className="ops-arrangement-head";
   const title=el("strong",x.title);head.append(title);
   if(editable){
    head.append(action("✎","Rename "+x.title,()=>{const name=doc.defaultView.prompt("Section title",x.title);if(name?.trim()&&name.trim().length<=100){x.title=name.trim();mark();render();}}));
    head.append(action("↑","Move up",()=>{if(i>0){[rows[i-1],rows[i]]=[rows[i],rows[i-1]];mark();render();}}),action("↓","Move down",()=>{if(i<rows.length-1){[rows[i+1],rows[i]]=[rows[i],rows[i+1]];mark();render();}}));
    if(!master)head.append(action(x.hidden?"◉":"⊘",x.hidden?"Restore section":"Hide section",()=>{x.hidden=!x.hidden;mark();render();}));
    head.append(action("×","Delete "+x.title,()=>{if(!doc.defaultView.confirm("Remove "+x.title+"?"))return;rows.splice(i,1);mark();render();}));
   }
   section.append(head);if(!master&&x.hidden){section.append(el("small","Hidden · excluded from print"));list.append(section);continue;}
   const body=el("div");body.className="ops-arrangement-fields";section.append(body);
   if(master){const toggle=el("input");toggle.type="checkbox";toggle.checked=x.defaultEnabled;toggle.onchange=()=>{x.defaultEnabled=toggle.checked;mark();};const l=el("label","Include by default ");l.prepend(toggle);section.insertBefore(l,body);}
   for(const [j,f] of x.fields.entries()){
    const wrap=el("div");wrap.className="ops-arrangement-field";
    if(master||x.layout!=="single"){
     const label=editable?input(f.label,v=>{f.label=v;mark();}):el("strong",f.label);label.setAttribute("aria-label","Field label");wrap.append(label);
    }
    if(!master){const note=el("textarea");note.rows=1;note.maxLength=4000;note.value=f.note;note.disabled=!editable;note.setAttribute("aria-label",x.title+(f.label?" · "+f.label:""));note.oninput=()=>{f.note=note.value;if(note.richNote)f.rich=note.richNote;else delete f.rich;mark();};wrap.append(note);mountRichNote(note,f.rich||null);}
    if(editable&&x.layout==="rows"&&x.fields.length>1)wrap.append(action("×","Remove instruction row",()=>{if(!master&&f.note&&!doc.defaultView.confirm("Remove this instruction?"))return;x.fields.splice(j,1);mark();render();}));
    body.append(wrap);
   }
   if(editable&&x.layout==="rows"&&x.fields.length<12)section.append(action("+","Add instruction row",()=>{x.fields.push(master?{label:""}:{label:"",note:""});mark();render();}));
   list.append(section);
  }
  if(!list.children.length)list.append(el("p","No visible arrangements."));
 };
 if(editable){
  const chooser=el("select");chooser.setAttribute("aria-label","Arrangement template");
  const opt=(value,label)=>{const n=el("option",label);n.value=value;chooser.append(n);};opt("","Custom section");if(!master)for(const t of templates)opt(t.id,t.title);
  const layout=el("select");layout.setAttribute("aria-label","Section layout");for(const v of ARRANGEMENT_LAYOUTS){const n=el("option",labels[v]);n.value=v;layout.append(n);}chooser.onchange=()=>{layout.disabled=!!chooser.value;};
  const add=action("+ Add section","Add section",()=>{if(rows.length>=30){status.textContent="Maximum 30 sections.";return;}const template=templates.find(t=>t.id===chooser.value);if(template){rows.push(fromArrangementTemplate(template,id()));}else{const title=doc.defaultView.prompt("Section title");if(!title?.trim()||title.trim().length>100)return;const type=layout.value,fields=Array.from({length:type==="pair"?2:1},(_,i)=>({label:type==="pair"?(i?"Right":"Left"):"",...(master?{}:{note:""})}));rows.push({id:id(),title:title.trim(),layout:type,fields,...(master?{defaultEnabled:true}:{hidden:false})});}mark();render();});
  if(!master)tools.append(chooser);tools.append(layout,add);
  if(!master){const check=el("input");check.type="checkbox";check.onchange=()=>{showHidden=check.checked;render();};const label=el("label","Show hidden");label.prepend(check);tools.append(label);}
  if(master){const save=action("Sync & Save","Save arrangement templates",async()=>{if(busy)return;const clean=validateArrangements(rows,{templates:true});if(!clean){status.textContent="Check all template titles and labels.";return;}busy=true;save.disabled=true;try{await onSave(clean);status.textContent="Templates saved. Existing events are unchanged.";}catch(e){status.textContent=e.message;}finally{busy=false;save.disabled=false;}});tools.append(save);}
 }
 render();
}
export function mountArrangementEditor(host,rows,templates,editable){mountEditor(host,rows,{templates,editable});}
export async function mountArrangementMaster({host,call,active}){
 host.textContent="Loading arrangement templates…";
 try{let result=await call("/api/ops/arrangement-templates");if(!active())return;mountEditor(host,result.templates,{master:true,onSave:async templates=>{if(!active())throw Error("Settings view changed.");result=await call("/api/ops/arrangement-templates","POST",{revision:result.revision,templates});}});}catch(e){if(active())host.textContent=e.message;}
}
