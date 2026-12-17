// Restricted rich-text notes: plain text remains the interoperable source.
// Only this grammar is accepted by the server and rendered in saved documents.
const tags=new Set(["b","strong","i","em","u","s","strike","div","p","br","ul","ol","li","h1","h2","h3","span"]);
const fonts=["Arial","Calibri","Georgia","Times New Roman","Verdana","Tahoma","Courier New"];
const controls=/[\x00-\x08\x0b\x0c\x0e-\x1f]/;
const escape=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const styleRules={
 "font-family":v=>fonts.includes(v),
 "font-size":v=>/^(?:10|11|12|13|14|16|18|20|24|28)px$/.test(v),
 color:v=>/^#[0-9a-f]{6}$/.test(v),
 "background-color":v=>/^#[0-9a-f]{6}$/.test(v),
 "font-weight":v=>/^(bold|normal|700|400)$/.test(v),
 "font-style":v=>/^(italic|normal)$/.test(v),
 "text-decoration":v=>/^(underline|line-through|underline line-through|none)$/.test(v),
 "text-align":v=>/^(left|center|right|justify)$/.test(v)
};
function safeStyle(style){
 if(!style)return false;const seen=new Set();
 for(const part of style.split(";")){const match=/^([a-z-]+):([^;]+)$/.exec(part);if(!match||seen.has(match[1])||!Object.hasOwn(styleRules,match[1])||!styleRules[match[1]](match[2]))return false;seen.add(match[1]);}
 return true;
}
export function validRichHtml(html){
 if(typeof html!=="string"||html.length>24000||controls.test(html))return false;
 const stack=[];let end=0;
 for(const token of html.matchAll(/<[^<>]*>/g)){
  if(/[<>]/.test(html.slice(end,token.index)))return false;end=token.index+token[0].length;
  const m=/^<(\/?)([a-z0-9]+)(?: style="([^"]+)")?>$/.exec(token[0]);
  if(!m||!tags.has(m[2]))return false;
  if(m[1]){if(m[3]||stack.pop()!==m[2])return false;}
  else{if(m[3]&&!safeStyle(m[3]))return false;if(m[2]==="br"){if(m[3])return false;}else{stack.push(m[2]);if(stack.length>30)return false;}}
 }
 return !stack.length&&!/[<>]/.test(html.slice(end));
}
export function validRichNote(note,max=4000){
 return note===null||!!note&&typeof note==="object"&&!Array.isArray(note)&&Object.keys(note).length===2&&typeof note.text==="string"&&note.text.length<=max&&!controls.test(note.text)&&validRichHtml(note.html);
}
export function renderRichNote(text,note){
 return note&&validRichNote(note)&&note.text===text?note.html:escape(text).replace(/\r?\n/g,"<br>");
}
const color=v=>{v=String(v||"").trim().toLowerCase();if(/^#[0-9a-f]{6}$/.test(v))return v;const m=/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(v);return m&&m.slice(1).every(x=>Number(x)<=255)?"#"+m.slice(1).map(x=>Number(x).toString(16).padStart(2,"0")).join(""):"";};
const sizes=[10,11,12,13,14,16,18,20,24,28],legacySizes=[10,12,14,16,18,24,28];
function cleanNode(node,depth=0){
 if(depth>30)return "";
 if(node.nodeType===3)return escape(node.nodeValue);
 if(node.nodeType!==1)return "";
 let tag=node.tagName.toLowerCase();
 if(["script","style","iframe","object","embed","svg","math","img","link","meta","video","audio","input","button","textarea","select","template"].includes(tag))return "";
 const children=()=>[...node.childNodes].map(n=>cleanNode(n,depth+1)).join("");
 if(tag==="br")return "<br>";
 if(tag==="font")tag="span";
 if(!tags.has(tag))return children();
 const props={};
 for(const name of Object.keys(styleRules)){
  let v=node.style?.getPropertyValue(name)?.trim()||"";
  if(name==="font-family"){v=(v||node.getAttribute("face")||"").split(",")[0].trim().replace(/^['"]|['"]$/g,"");}
  if(name==="font-size"){const old=Number(node.getAttribute("size"));if(!v&&old>=1&&old<=7)v=legacySizes[old-1]+"px";const m=/^(\d+(?:\.\d+)?)(px|pt)$/.exec(v);if(m){const n=Number(m[1])*(m[2]==="pt"?4/3:1);v=sizes.reduce((a,b)=>Math.abs(b-n)<Math.abs(a-n)?b:a)+"px";}}
  if(name==="color")v=color(v||node.getAttribute("color"));
  if(name==="background-color")v=color(v);
  if(name==="text-align")v=(v||node.getAttribute("align")||"").toLowerCase();
  if(name==="text-decoration")v=v||node.style?.textDecorationLine||"";
  if(styleRules[name](v))props[name]=v;
 }
 const style=Object.entries(props).map(([k,v])=>k+":"+v).join(";");
 return "<"+tag+(style?' style="'+style+'"':"")+">"+children()+"</"+tag+">";
}
export function mountRichNote(textarea,initial=null){
 if(!textarea||textarea.richEditor)return;
 const doc=textarea.ownerDocument,win=doc.defaultView;
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const wrapper=el("div"),toolbar=el("div"),editor=el("div"),status=el("small");
 wrapper.className="ops-rich-note";toolbar.className="ops-rich-toolbar";toolbar.setAttribute("role","toolbar");toolbar.setAttribute("aria-label","Instruction formatting");
 editor.className="ops-rich-editor";editor.contentEditable=String(!textarea.disabled&&!textarea.readOnly);editor.setAttribute("role","textbox");editor.setAttribute("aria-multiline","true");editor.setAttribute("aria-label",textarea.getAttribute("aria-label")||textarea.name||"Instructions");editor.spellcheck=true;
 status.className="ops-rich-status";status.setAttribute("role","status");status.hidden=true;
 textarea.richNote=initial&&validRichNote(initial)&&initial.text===textarea.value?initial:null;
 editor.innerHTML=renderRichNote(textarea.value,textarea.richNote);
 textarea.before(wrapper);wrapper.append(toolbar,editor,status,textarea);textarea.hidden=true;textarea.richEditor=editor;
 let savedRange=null,dirty=false,lastHtml=editor.innerHTML,lastText=textarea.value,lastRich=textarea.richNote;
 const remember=()=>{const sel=doc.getSelection();if(sel?.rangeCount&&editor.contains(sel.anchorNode)&&editor.contains(sel.focusNode))savedRange=sel.getRangeAt(0).cloneRange();};
 const sync=()=>{
  if(textarea.disabled||textarea.readOnly)return;
  const html=[...editor.childNodes].map(n=>cleanNode(n)).join(""),text=(editor.innerText??editor.textContent??"").replace(/\r\n/g,"\n").replace(/\u00a0/g," ");
  const max=textarea.maxLength>0?textarea.maxLength:4000;
  if(text.length>max||!validRichHtml(html)){editor.innerHTML=lastHtml;textarea.value=lastText;textarea.richNote=lastRich;savedRange=null;status.hidden=false;status.textContent="Instruction exceeds the supported size. Shorten the note.";return;}
  status.hidden=true;textarea.value=text;textarea.richNote=text.trim()?{text,html}:null;lastHtml=editor.innerHTML;lastText=text;lastRich=textarea.richNote;dirty=true;
  textarea.dispatchEvent(new win.Event("input",{bubbles:true}));
 };
 // Synchronize fields after another editor has successfully saved them.
 // Unlike a user reset this must not emit or mark a second unsaved change.
 textarea.applySavedRichNote=(text,note=null)=>{textarea.value=text;textarea.richNote=note&&validRichNote(note)&&note.text===text?note:null;editor.innerHTML=renderRichNote(text,textarea.richNote);lastHtml=editor.innerHTML;lastText=text;lastRich=textarea.richNote;savedRange=null;dirty=false;status.hidden=true;};
 textarea.resetRichNote=()=>{editor.textContent=textarea.value;textarea.richNote=null;lastHtml=editor.innerHTML;lastText=textarea.value;lastRich=null;savedRange=null;dirty=true;};
 const command=(cmd,value=null)=>{
  if(textarea.disabled||textarea.readOnly)return;
  editor.focus();const sel=doc.getSelection();if(savedRange&&editor.contains(savedRange.commonAncestorContainer)){sel.removeAllRanges();sel.addRange(savedRange);}
  try{doc.execCommand("styleWithCSS",false,true);doc.execCommand(cmd,false,value);remember();sync();}catch(e){status.hidden=false;status.textContent="This browser does not support that formatting command.";}
 };
 const button=(label,title,cmd,value)=>{const b=el("button",label);b.type="button";b.title=title;b.setAttribute("aria-label",title);b.addEventListener("mousedown",e=>{remember();e.preventDefault();});b.onclick=()=>command(cmd,value);toolbar.append(b);};
 const select=(label,options,cmd)=>{const n=el("select");n.setAttribute("aria-label",label);const placeholder=el("option",label);placeholder.value="";n.append(placeholder);for(const [v,t] of options){const o=el("option",t);o.value=v;n.append(o);}n.addEventListener("pointerdown",remember);n.onchange=e=>{e.stopPropagation();if(n.value)command(cmd,n.value);n.value="";};toolbar.append(n);};
 select("Style",[["p","Body"],["h1","Heading"],["h2","Subheading"],["h3","Small heading"]],"formatBlock");
 select("Font",fonts.map(v=>[v,v]),"fontName");
 select("Size",legacySizes.map((v,i)=>[String(i+1),String(v)]),"fontSize");
 for(const [l,t,c,v] of [["B","Bold","bold"],["I","Italic","italic"],["U","Underline","underline"],["S","Strikethrough","strikeThrough"],["•","Bullet list","insertUnorderedList"],["1.","Numbered list","insertOrderedList"],["≡","Align left","justifyLeft"],["≡","Align centre","justifyCenter"],["≡","Align right","justifyRight"],["↶","Undo","undo"],["↷","Redo","redo"],["Tx","Clear formatting","removeFormat"]])button(l,t,c,v);
 for(const [title,cmd,initialColor] of [["Text colour","foreColor","#222222"],["Highlight","hiliteColor","#fff099"]]){const n=el("input");n.type="color";n.value=initialColor;n.title=title;n.setAttribute("aria-label",title);n.addEventListener("pointerdown",remember);n.addEventListener("change",e=>{e.stopPropagation();command(cmd,n.value);});toolbar.append(n);}
 toolbar.addEventListener("input",e=>e.stopPropagation());toolbar.addEventListener("change",e=>e.stopPropagation());
 editor.addEventListener("keyup",remember);editor.addEventListener("mouseup",remember);editor.addEventListener("input",sync);
 editor.addEventListener("paste",e=>{e.preventDefault();const html=e.clipboardData?.getData("text/html"),plain=e.clipboardData?.getData("text/plain")||"";if(html){const template=el("template");template.innerHTML=html;const safe=[...template.content.childNodes].map(n=>cleanNode(n)).join("");if(validRichHtml(safe)&&safe){doc.execCommand("insertHTML",false,safe);sync();return;}}doc.execCommand("insertText",false,plain);sync();});
 editor.addEventListener("drop",e=>e.preventDefault());
 wrapper.addEventListener("focusout",e=>{if(!wrapper.contains(e.relatedTarget)&&dirty){dirty=false;textarea.dispatchEvent(new win.Event("change",{bubbles:true}));}});
 if(textarea.disabled||textarea.readOnly){toolbar.hidden=true;editor.contentEditable="false";}
}
