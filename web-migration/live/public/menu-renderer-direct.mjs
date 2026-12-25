import {menuOriginAllowed,validStagingOrigin,STAGING_ORIGIN,PRODUCTION_ORIGIN} from './menu-staging-origin.mjs';
// Origin- and window-scoped, one-time local draft handoff.
export const MAIN='http://127.0.0.1:8787', RENDERER='http://127.0.0.1:8791', PROTOCOL='po-raga-preview-handoff-v1';
export const validNonce=n=>typeof n==='string'&&/^[a-f0-9]{32}$/.test(n);
export function match(e,origin,peer,nonce,type){return !!peer&&e.origin===origin&&e.source===peer&&validNonce(nonce)&&e.data?.protocol===PROTOCOL&&e.data.nonce===nonce&&e.data.type===type;}
export function previewURL(nonce){if(!validNonce(nonce))throw Error('Invalid preview nonce');return RENDERER+'/#handoff='+nonce;}
export async function openLocalRenderer(load,w=window,save=null){
 if(w.location.origin!==MAIN)throw Error('Direct preview is available only on the local PO-Raga development server.');
 const nonce=Array.from(w.crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
 const popup=w.open(previewURL(nonce),'_blank');
 if(!popup)throw Error('Allow pop-ups for this local site and try again.');
 let listener,timer;
 const cleanup=()=>{w.removeEventListener('message',listener);w.clearTimeout(timer);};
 const wait=(type,ms,message)=>new Promise((resolve,reject)=>{
  listener=e=>{
   if(match(e,RENDERER,popup,nonce,type))resolve();
   else if(match(e,RENDERER,popup,nonce,'error'))reject(Error(String(e.data.message||'Renderer failed').slice(0,300)));
  };
  w.addEventListener('message',listener);timer=w.setTimeout(()=>reject(Error(message)),ms);
 });
 try{
  const [draft]=await Promise.all([Promise.resolve().then(load),wait('ready',15000,'Start the local renderer on port 8791, then try again.')]);
  cleanup();
  const ack=wait('rendered',90000,'Renderer did not confirm loading. Check its window.');
  popup.postMessage({protocol:PROTOCOL,nonce,type:'draft',draft},RENDERER);
  await ack;
 }finally{cleanup();}
 // Keep only a scoped, authenticated relay while the intended popup is open.
 if(typeof save==='function'){
  let busy=false;
  const relay=async e=>{
   if(!match(e,RENDERER,popup,nonce,'save')||busy)return;
   busy=true;
   try{
    const result=await save(e.data.draft,e.data.expectedRevision);
    popup.postMessage({protocol:PROTOCOL,nonce,type:'saved',result},RENDERER);
   }catch(error){popup.postMessage({protocol:PROTOCOL,nonce,type:'save-error',message:String(error.message||error).slice(0,300)},RENDERER);}
   finally{busy=false;}
  };
  w.addEventListener('message',relay);
  const interval=w.setInterval(()=>{if(popup.closed){w.removeEventListener('message',relay);w.clearInterval(interval);}},1000);
 }
}

// Same development Worker, isolated opaque-origin iframe. The parent alone owns
// the authenticated API relay. No bearer token, cookie or CSRF value is sent.
export const INTEGRATED_PATH='/__menu-local/';
export function integratedURL(nonce){if(!validNonce(nonce))throw Error('Invalid preview nonce');return INTEGRATED_PATH+'#handoff='+nonce;}
export function integratedMatch(event,peer,nonce,type){return match(event,'null',peer,nonce,type);}
// Proofs are staging-only, never final service output. No client can turn on
// this capability with a query parameter on the live or local origin.
export function stagingProofAllowed(origin,reviewOnly,configured=STAGING_ORIGIN){return reviewOnly===true&&validStagingOrigin(configured)&&origin===configured;}
export function productionPrintAllowed(origin,reviewOnly){return reviewOnly===true&&origin===PRODUCTION_ORIGIN;}
export function proofFormatEntry(review,format){
 if(review?.printReviewOnly!==true||review?.manifest?.complete!==true||!Number.isSafeInteger(review.sheetRevision)||review.sheetRevision<1||!Number.isSafeInteger(review.menuRevision)||review.menuRevision<1||!['a4','a4-live','half-a4','a8-grid','foldtags-grid','a6-grid','canape-grid'].includes(format))return null;
 const rows=review.manifest.formats;if(!Array.isArray(rows)||rows.filter(r=>r.id===format).length!==1)return null;
 const r=rows.find(r=>r.id===format),tag=['a8-grid','foldtags-grid','a6-grid','canape-grid'].includes(format);
 if(!Number.isSafeInteger(r.dishes)||r.dishes<1||r.dishes>5000)return null;
 if(tag?(!Number.isSafeInteger(r.tagCopies)||r.tagCopies<r.dishes||r.tagCopies>4*r.dishes):r.tagCopies!==null)return null;
 return {id:format,dishes:r.dishes,tagCopies:r.tagCopies};
}
export function sameProofReview(initial,fresh,format){return !!proofFormatEntry(initial,format)&&!!proofFormatEntry(fresh,format)&&JSON.stringify(initial)===JSON.stringify(fresh);}

// Only presentation tokens cross the isolated editor boundary.
export function menuEditorPalette(w){
 const css=w.getComputedStyle(w.document.body),out={};
 for(const key of ['bg','surface','soft','text','muted','border','action','action-text','input','input-text','input-border','header']){
  const value=css.getPropertyValue('--ui-'+key).trim();
  if(/^#[0-9a-f]{3,8}$/i.test(value)||/^rgba?\([0-9.,%\s]+\)$/.test(value))out[key]=value;
 }
 return out;
}
export async function openIntegratedRenderer(load,w=window,save=null,options={}){
 if(!menuOriginAllowed(w.location.origin))throw Error('Integrated draft editor is available only on the local or explicitly prepared staging server.');
 if((options.printReviewOnly===true||options.summaryOnly===true)&&save!==null)throw Error('Print review cannot save changes.');
 if(options.workspaceMode==='print'&&save!==null)throw Error('Print workspace cannot save changes.');
 if(options.summaryOnly===true&&(!options.mount?.isConnected||options.printStudio||options.printReviewOnly))throw Error('Event summary must be mounted read only.');
 if(options.mount&&!options.mount.isConnected)throw Error('Menu view changed; reopen the selected menu.');
 const d=w.document,nonce=Array.from(w.crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
 const mount=options.mount&&options.mount.isConnected?options.mount:null;
 if(mount?.firstElementChild)throw Error('Close the existing editor before opening another.');
 const inlinePrint=options.inlinePrint===true&&!!mount&&save===null&&(options.workspaceMode==='print'||options.printReviewOnly===true);
 const combined=!!mount&&options.workspaceMode==="combined"&&options.printStudio===true;
 const fullscreen=!combined&&!inlinePrint&&(options.printStudio===true||!mount);
 const dialog=d.createElement(fullscreen?'dialog':'div');dialog.className=fullscreen?'ops-menu-integrated-dialog ops-menu-full-view':'ops-menu-inline-frame';if(fullscreen)dialog.setAttribute('aria-label','Menu Studio full view');
 const bar=d.createElement('div');bar.className='ops-menu-integrated-bar';
 const title=d.createElement('strong');title.textContent=options.printStudio===true?(options.printReviewOnly===true?'Menu Studio · Approved print':'Menu Studio · Design & Print'):options.menuBuildOnly===true?'Menu Entry':options.printReviewOnly===true?'Approved menu review':'Menu Entry';
 const close=d.createElement('button');close.type='button';close.textContent=options.returnLabel==='Return to Menu Studio'?'Return to Menu Studio':'Return to Event Sheet';
 if(mount){close.dataset.opsCloseEditor='';close.textContent=options.temporaryMenu===true?'Back to saved Basic menus':options.printStudio===true?'Back to menu selection':'Back to saved summary';}
 const frame=d.createElement('iframe');frame.title='Isolated Menu Studio draft editor';frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='no-referrer';
 if(combined){dialog.style.cssText="display:block;width:100%;min-width:0";frame.style.cssText="display:block;width:100%;height:100%;box-sizing:border-box;border:1px solid #d6c295;border-radius:10px";}
 const productionPrint=productionPrintAllowed(w.location.origin,options.printReviewOnly===true);
 const proof=options.summaryOnly!==true&&(productionPrint||stagingProofAllowed(w.location.origin,options.printReviewOnly===true));
 const draftProof=options.workspaceMode!=='style'&&options.printStudio===true&&options.printReviewOnly!==true&&options.summaryOnly!==true&&(productionPrintAllowed(w.location.origin,true)||stagingProofAllowed(w.location.origin,true));
 if(proof||draftProof)frame.setAttribute('sandbox','allow-scripts allow-modals');
 let initialReview=null;
 bar.append(title,close);dialog.append(bar,frame);if(options.menuBuildOnly===true){dialog.classList.add('ops-menu-live-editor');title.hidden=true;close.textContent='← Saved summary';}if(options.summaryOnly===true){dialog.classList.add('ops-original-event-summary');bar.hidden=true;frame.title='Original Event Menu & Allergen Summary';frame.style.height='850px';}
 let sizeObserver;
 const fitStudio=()=>{
  if(!combined||!dialog.isConnected||!dialog.clientWidth)return;
  const h=Math.max(280,Math.floor(w.innerHeight-dialog.getBoundingClientRect().top-8));
  if(dialog.style.height!==h+'px')dialog.style.height=h+'px';
 };
 if(combined){
  bar.style.display='none';frame.style.display='block';
  w.addEventListener('resize',fitStudio);
  if(w.ResizeObserver){sizeObserver=new w.ResizeObserver(fitStudio);sizeObserver.observe(d.body);if(mount.previousElementSibling)sizeObserver.observe(mount.previousElementSibling);}
 }
 let peer,stage='ready',busy=false,disposed=false,timer,resolveReady,rejectReady,observer,dirty=false,live=false;
 const loaded=new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject;});
 const send=(type,payload={})=>{if(!disposed)peer.postMessage({protocol:PROTOCOL,nonce,type,...payload},'*');};
 const beforeUnload=e=>{if(busy||dirty){e.preventDefault();e.returnValue='';}};
 const cleanup=()=>{if(disposed)return;disposed=true;sizeObserver?.disconnect();w.removeEventListener('resize',fitStudio);w.removeEventListener('beforeunload',beforeUnload);w.clearTimeout(timer);w.removeEventListener('message',receive);observer?.disconnect();dialog.remove();};
 const receive=async e=>{
  if(disposed||!peer||!dialog.isConnected||(mount&&mount.closest('#ops-event-workspace,#ops-basic-menu-workspace,#menu-workspace')?.hidden))return;
  if(stage==='ready'&&integratedMatch(e,peer,nonce,'ready')){
   stage='loading';try{const draft=await load();if(!disposed){if(proof)initialReview=structuredClone(draft);stage='rendering';send('draft',{draft:options.summaryOnly===true?{...draft,summaryOnly:true}:options.printStudio===true?{...draft,printStudio:true,draftProof,workspaceMode:options.workspaceMode||''}:options.menuBuildOnly===true?{...draft,menuBuildOnly:true,editorPalette:menuEditorPalette(w)}:draft});}}catch(error){rejectReady(error);}return;
  }
  if(options.menuBuildOnly===true&&['rendering','active'].includes(stage)&&integratedMatch(e,peer,nonce,'menu-editor-size')){const n=Number(e.data.height);if(Number.isFinite(n)&&n>=200&&n<=12000)frame.style.height=Math.ceil(n)+'px';return;}
  if(options.summaryOnly===true&&['rendering','active'].includes(stage)&&integratedMatch(e,peer,nonce,'summary-size')){const n=Number(e.data.height);if(Number.isFinite(n)&&n>=200&&n<=12000)frame.style.height=Math.ceil(n)+'px';return;}
  if(stage==='rendering'&&integratedMatch(e,peer,nonce,'rendered')){stage='active';w.clearTimeout(timer);resolveReady();return;}
  if(stage==='active'&&options.menuBuildOnly===true&&integratedMatch(e,peer,nonce,'draft-state')){live=e.data.live===true;dirty=e.data.dirty===true;return;}
  if(stage==='active'&&options.menuBuildOnly===true&&typeof options.onTimingPreview==='function'&&integratedMatch(e,peer,nonce,'timing-preview')){
   const x=e.data.snapshot;
   if(x&&Array.isArray(x.sessions)&&x.sessions.length<=30&&Array.isArray(x.items)&&x.items.length<=3000&&x.sessions.every(m=>m&&typeof m.name==='string'&&m.name.length<=100&&typeof m.id==='string'&&m.id.length<=160))options.onTimingPreview(x);
   return;
  }
  if(stage!=='active'&&integratedMatch(e,peer,nonce,'error')){rejectReady(Error(String(e.data.message||'Renderer failed').slice(0,300)));return;}
  if(proof&&stage==='active'&&!busy&&integratedMatch(e,peer,nonce,'proof-check')){
   const format=e.data.format;busy=true;close.disabled=true;
   try{if(productionPrint&&initialReview?.productionPrintReady!==true)throw Error('Production printing is disabled.');if(!proofFormatEntry(initialReview,format))throw Error('Complete saved print assignments are required.');const fresh=await load();if(!sameProofReview(initialReview,fresh,format))throw Error('Approved snapshot changed; reopen Print Studio.');send('proof-checked',{format});}
   catch(error){send('proof-error',{message:String(error.message||error).slice(0,300)});}
   finally{busy=false;close.disabled=false;}return;
  }
  if(stage==='active'&&!busy&&options.printStudio===true&&options.printReviewOnly!==true&&typeof options.generateArtwork==='function'&&integratedMatch(e,peer,nonce,'ai-generate')){
   busy=true;close.disabled=true;try{const image=await options.generateArtwork(e.data.prompt,e.data.format,e.data.expectedRevision);send('ai-generated',{image,format:e.data.format});}
   catch(error){send('ai-error',{message:String(error.message||error).slice(0,300)});}finally{busy=false;close.disabled=false;}return;
  }
  if(stage!=='active'||busy||typeof save!=='function'||!integratedMatch(e,peer,nonce,'save'))return;
  busy=true;close.disabled=true;
  try{const result=await save(e.data.draft,e.data.expectedRevision,options.menuBuildOnly===true&&options.mealInstructionEditing===true?e.data.mealInstructionChanges:undefined);send('saved',{result});}
  catch(error){send('save-error',{message:String(error.message||error).slice(0,300)});}
  finally{busy=false;close.disabled=false;}
 };
 const closeEditor=()=>{if(busy)return;if(stage==='active'&&(!live||dirty)&&options.printReviewOnly!==true&&options.workspaceMode!=='print'&&!w.confirm(options.standalone===true?'Close this standalone preview? Preview styling changes will be lost.':'Close Menu Studio? Any changes not saved to the linked draft will be lost.'))return;if(stage!=='active')rejectReady(Error('Menu Studio opening cancelled'));if(fullscreen)dialog.close();cleanup();};
 close.addEventListener('click',closeEditor);dialog.addEventListener('cancel',e=>{e.preventDefault();closeEditor();});dialog.addEventListener('close',cleanup,{once:true});
 w.addEventListener('message',receive);w.addEventListener('beforeunload',beforeUnload);timer=w.setTimeout(()=>rejectReady(Error('Integrated renderer did not load. Restart the local application and retry.')),90000);
 try{frame.src=proof?integratedURL(nonce).replace('#',productionPrint?'?production-print=1#':'?staging-proof=1#'):draftProof?integratedURL(nonce).replace('#','?draft-proof=1#'):integratedURL(nonce);(mount||d.body).append(dialog);fitStudio();peer=frame.contentWindow;if(fullscreen)dialog.showModal();if(mount&&w.MutationObserver){observer=new w.MutationObserver(()=>{if(!dialog.isConnected||mount.closest('#ops-event-workspace,#ops-basic-menu-workspace,#menu-workspace')?.hidden){if(stage!=='active')rejectReady(Error('Menu Studio opening cancelled'));cleanup();}});observer.observe(d.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});}await loaded;}
 catch(error){cleanup();throw error;}
}
