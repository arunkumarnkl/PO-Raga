// Presentation only. Preferences are isolated by signed-in account and workspace.
export const DOCUMENT_VIEWS=Object.freeze(["slide","overview","full"]);
export const DOCUMENT_VIEW_LABELS=Object.freeze({slide:"Slide",overview:"Overview",full:"Full document"});
export function defaultDocumentView(width){return Number(width)<=1024?"slide":"overview";}
export function documentViewKey(account,scope){
 const id=String(account?.id||account?.username||"").trim().toLowerCase();
 return id&&["event","po"].includes(scope)?"raga.document-view.v1."+encodeURIComponent(id)+"."+scope:null;
}
export function readDocumentView(account,scope,width=globalThis.innerWidth,storage){
 const key=documentViewKey(account,scope);
 try{const v=key&&(storage??globalThis.localStorage).getItem(key);if(DOCUMENT_VIEWS.includes(v))return v;}catch{}
 return defaultDocumentView(width);
}
export function writeDocumentView(account,scope,view,storage){
 const key=documentViewKey(account,scope);
 if(!key||!DOCUMENT_VIEWS.includes(view))return false;
 try{(storage??globalThis.localStorage).setItem(key,view);return true;}catch{return false;}
}
export function sectionProgress(section,readiness){
 if(readiness?.state==="na")return {percent:null,state:"na",label:"Not applicable"};
 if(!section&&!readiness)return {percent:null,state:"unknown",label:"Not assessed"};
 const units=section?.units||[];
 const complete=readiness?readiness.state==="complete":section?.status==="Complete";
 const percent=complete?100:readiness?Math.max(0,Math.min(99,Number(readiness.percent)||0)):units.length?Math.round(100*units.filter(u=>u.status==="Complete").length/units.length):0;
 const state=complete?"complete":section?.status==="Needs review"?"review":readiness?.state==="progress"||percent>0||section?.contentPresent?"progress":"empty";
 return {percent,state,label:state==="complete"?"Complete":state==="review"?"Needs review":state==="progress"?"In progress":"Not started"};
}
export function combinedProgress(entries){
 const applicable=entries.filter(p=>p.percent!==null);
 if(!applicable.length)return entries.length&&entries.every(p=>p.state==="na")?{percent:null,state:"na",label:"Not applicable"}:{percent:null,state:"unknown",label:"Not assessed"};
 const percent=Math.floor(applicable.reduce((a,p)=>a+p.percent,0)/applicable.length);
 const state=applicable.some(p=>p.state==="review")?"review":percent===100?"complete":applicable.some(p=>p.state==="progress"||p.percent>0)?"progress":"empty";
 return {percent,state,label:state==="complete"?"Complete":state==="review"?"Needs review":state==="progress"?"In progress":"Not started"};
}
export function poProgress(status){
 if(status==="Not required")return {percent:null,state:"na",label:status};
 const complete=["Ready","Final","Issued","Sent","Completed","Saved"].includes(status);
 return {percent:complete?100:status==="Draft"?50:0,state:complete?"complete":["Needs review","Deleted","Needs reprint"].includes(status)?"review":status==="Not created"?"empty":"progress",label:status};
}
export function attachHorizontalSwipe(node,callback){
 let start=null;
 node.addEventListener("touchstart",e=>{const target=e.target;if(e.touches.length!==1||target.closest("input,select,textarea,button,a,table,dialog,[contenteditable],canvas,.ops-table-scroll,.grid")){start=null;return;}let p=target;while(p&&p!==node){if(p.scrollWidth>p.clientWidth+8){start=null;return;}p=p.parentElement;}start=[e.touches[0].clientX,e.touches[0].clientY];},{passive:true});
 node.addEventListener("touchcancel",()=>{start=null;},{passive:true});
 node.addEventListener("touchend",e=>{if(!start||e.changedTouches.length!==1)return;const x=e.changedTouches[0].clientX-start[0],y=e.changedTouches[0].clientY-start[1];start=null;if(Math.abs(x)>75&&Math.abs(x)>Math.abs(y)*1.7)callback(x<0?1:-1);},{passive:true});
}
