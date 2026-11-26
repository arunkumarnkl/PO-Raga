/* Combined print/PDF packets. No D1 writes or changes to individual print layouts. */
(()=>{'use strict';
const prefs=Object.create(null);
const maxQty=fmt=>fmt==='half-a4'?500:4;
const bound=(fmt,value)=>Math.max(1,Math.min(maxQty(fmt),Math.floor(Number(value)||1)));
function pref(fmt){
 if(!prefs[fmt])prefs[fmt]={checked:true,qty:1};
 return prefs[fmt];
}
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hasSummary=()=>eventRecords.some(x=>String(x.name||'').trim())||eventSessions.some(s=>{
 const kitchen=window.RagaMealWorkspace?.meal(s);return !!(kitchen?.specialRequests.length||kitchen?.chefInstructions);
});
const rows=fmt=>(state.formatMenus?.[fmt]||[]).filter(x=>String(x?.name||'').trim());
function itemQty(item,fmt){
 const explicit=Number(item?.tagCopies?.[fmt]);
 return Number.isFinite(explicit)&&explicit>=1?bound(fmt,explicit):pref(fmt).qty;
}
function formatRow(fmt,available,title){
 const setting=pref(fmt),checked=setting.checked&&available,tag=TAG_FORMATS.includes(fmt);
 const name=esc(title||MENU_NAMES[fmt]||fmt);
 let html='<div class="raga-batch-format-row" style="border-bottom:1px solid #47776e;padding:5px 0;display:grid;gap:4px">';
 html+='<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">';
 html+='<label style="display:flex;gap:6px;align-items:center;color:#e5fff4;font-size:12px"><input type="checkbox" data-batch-format="'+esc(fmt)+'" '+(checked?'checked ':'')+(available?'':'disabled ')+'>'+name+'</label>';
 html+='<label style="display:flex;gap:6px;align-items:center;color:#e5fff4;font-size:12px">'+(tag?'Default per dish':'Copies')+' <input type="number" data-batch-quantity="'+esc(fmt)+'" min="1" max="'+maxQty(fmt)+'" step="1" value="'+setting.qty+'" '+(!checked?'disabled ':'')+'aria-label="'+name+' quantity" style="color:#172033;background:white;border-radius:5px;padding:4px 6px;width:65px;font-weight:700"></label></div>';
 if(checked&&tag){
  html+='<details class="raga-batch-item-detail" style="margin-left:17px;font-size:11px;color:#d4fff4"><summary style="cursor:pointer">Per-dish label quantities (1–4, overrides default)</summary><div style="display:grid;gap:4px;padding:6px 0">';
  for(const item of rows(fmt)){
   html+='<label style="display:flex;align-items:center;justify-content:space-between;gap:8px"><span>'+esc(item.name)+'</span><input type="number" min="1" max="4" step="1" data-batch-item="'+esc(item.eventUid)+'" data-batch-item-format="'+esc(fmt)+'" value="'+itemQty(item,fmt)+'" aria-label="'+esc(item.name)+' '+name+' copies" style="background:white;color:#172033;border-radius:4px;width:63px;padding:4px"></label>';
  }
  html+='</div></details>';
 }
 return html+'</div>';
}
function refresh(){
 const standard=document.getElementById('raga-batch-standard-list');
 const cards=document.getElementById('raga-batch-card-list');
 if(!standard||!cards||!state?.formatMenus)return;
 const normal=MENU_FORMATS.filter(fmt=>fmt!=='half-a4');
 standard.innerHTML=normal.map(fmt=>formatRow(fmt,rows(fmt).length>0)).join('')+
  formatRow('event-summary',hasSummary(),'Event Allergen & Dietary Summary');
 cards.innerHTML=formatRow('half-a4',rows('half-a4').length>0);
 const enabled=normal.filter(fmt=>pref(fmt).checked&&rows(fmt).length).length+
   Number(pref('event-summary').checked&&hasSummary());
 const message=document.getElementById('raga-all-print-count');
 if(message)message.textContent=enabled+' standard selections; '+(pref('half-a4').checked&&rows('half-a4').length?'Table Cards selected':'no Table Cards selected')+'. Jobs use separate printer trays.';
}
window.ragaRefreshBatchSelection=refresh;
document.addEventListener('change',event=>{
 const target=event.target,fmt=target?.dataset?.batchFormat||target?.dataset?.batchQuantity;
 if(fmt){
  if(target.hasAttribute('data-batch-format'))pref(fmt).checked=target.checked;
  else pref(fmt).qty=bound(fmt,target.value);
  refresh();return;
 }
 const uid=target?.dataset?.batchItem,itemFmt=target?.dataset?.batchItemFormat;
 if(uid&&TAG_FORMATS.includes(itemFmt)){
  const item=eventRecords.find(x=>String(x.eventUid)===uid);
  if(!item)return;
  item.tagCopies=item.tagCopies||{};
  item.tagCopies[itemFmt]=bound(itemFmt,target.value);
  target.value=String(item.tagCopies[itemFmt]);
  saveStyle(); // Stored in the event snapshot on the next explicit Cloud Save.
 }
});
const assigned=job=>{
 normalizeEventFormatRecords();
 return MENU_FORMATS.filter(fmt=>(job==='cards'?fmt==='half-a4':fmt!=='half-a4')&&
  pref(fmt).checked&&rows(fmt).length>0);
};
let printing=false;
function makeRoot(pdf=false){
 document.getElementById('raga-batch-print-root')?.remove();
 const root=document.createElement('div');root.id='raga-batch-print-root';
 root.className=pdf?'ragasaan-pdf-only':'';
 if(pdf)root.style.cssText='position:relative;left:auto;top:auto;z-index:0;pointer-events:none;width:210mm;max-width:210mm;background:white;margin:0;padding:0;display:block';
 document.body.append(root);return root;
}
function build(root,job='standard'){
 if(!['standard','cards'].includes(job))throw Error('Choose the Standard or Card Stock print job.');
 const formats=assigned(job);
 const includeSummary=job==='standard'&&pref('event-summary').checked&&hasSummary();
 if(!formats.length&&!includeSummary)throw Error('Nothing selected. Tick at least one available print format.');
 const original={layout:state.layout,design:state.design,items:state.event.items,menus:{}};
 for(const fmt of formats)original.menus[fmt]=state.formatMenus[fmt];
 let count=0;
 try{
  for(const fmt of formats){
   const tag=TAG_FORMATS.includes(fmt),quantity=pref(fmt).qty;
   state.layout=fmt;state.design=state.designs[fmt];state.event.items=state.formatMenus[fmt];
   const holder=document.createElement('div');holder.style.cssText='width:210mm;display:block';root.append(holder);
   let tagTextSizes=null;
   if(tag){
    // A batch can repeat and repack labels. Each copy keeps the text-size
    // choice of the original sheet, not the choice for its new page number.
    if(pageTextSizes.size){
     renderPreview(holder);
     tagTextSizes=new Map();
     for(const sheet of holder.querySelectorAll('[data-page-text-size]:not([data-page-text-size="100"])')){
      for(const label of sheet.querySelectorAll('[data-label-dish-uid]')){
       tagTextSizes.set(label.dataset.labelDishUid,Number(sheet.dataset.pageTextSize));
      }
     }
    }
    state.formatMenus[fmt]=original.menus[fmt].flatMap(item=>Array.from({length:itemQty(item,fmt)},()=>item));
    state.event.items=state.formatMenus[fmt];
   }
   renderPreview(holder,tagTextSizes);
   const pages=[...holder.querySelectorAll(':scope > .print-sheet')];
   if(!pages.length)throw Error('Could not render '+(MENU_NAMES[fmt]||fmt));
   for(let copy=0;copy<(tag?1:quantity);copy++){
    for(const page of pages){
     const sheet=page.cloneNode(true);
     sheet.classList.remove('raga-preview-only-hidden');
     sheet.dataset.packetFormat=fmt;sheet.dataset.packetCopy=String(copy+1);
     root.insertBefore(sheet,holder);count++;
    }
   }
   holder.remove();
   if(tag)state.formatMenus[fmt]=original.menus[fmt];
  }
  if(includeSummary){
   renderSummaryPaper();
   if(window.ragasaanSummaryFits===false)throw Error('Event Allergen Summary is too long for a readable A4 page. Shorten dish text.');
   for(let copy=0;copy<pref('event-summary').qty;copy++){
    for(const page of document.querySelectorAll('#summary-print-root .summary-a4-page')){
     const sheet=page.cloneNode(true);sheet.classList.add('print-sheet');
     sheet.dataset.packetFormat='event-summary';
     root.append(sheet);count++;
    }
   }
  }
  if(hasMenuPrintOverflow(root))throw Error('Text exceeds the minimum readable size. Shorten the highlighted item to prevent clipping.');
  if(!count)throw Error('No printable A4 pages generated.');
  window.__lastPrintPacket={job,pages:count,formats:[...formats],summary:!!includeSummary};
  return window.__lastPrintPacket;
 }finally{
  for(const [fmt,items] of Object.entries(original.menus))state.formatMenus[fmt]=items;
  state.layout=original.layout;state.design=original.design;state.event.items=original.items;
  renderPreview();
 }
}
function prepare(root,pdf=false){
 const pages=[...root.querySelectorAll(':scope > .print-sheet')];
 for(const page of pages){
  page.classList.remove('raga-preview-only-hidden');
  page.querySelectorAll('.no-print,[contenteditable]').forEach(node=>{
   if(node.classList.contains('no-print'))node.remove();
   else node.removeAttribute('contenteditable');
  });
  if(pdf)page.style.cssText+=';width:210mm!important;min-height:296mm!important;height:296mm!important;box-sizing:border-box;transform:none!important;margin:0!important;break-inside:avoid';
 }
 return pages;
}
window.ragaBuildPrintPacket=build;
window.printAllFormats=function(job='standard'){
 if(printing)return false;let root;
 const status=document.getElementById('raga-pdf-status');
 try{
  root=makeRoot();const result=build(root,job);prepare(root);
  if(status)status.textContent=result.pages+' A4 sheets prepared for the '+(job==='cards'?'card stock':'standard')+' tray.';
  printing=true;document.body.classList.add('print-all-formats');
  requestAnimationFrame(()=>requestAnimationFrame(()=>window.print()));
  return true;
 }catch(error){
  root?.remove();document.body.classList.remove('print-all-formats');
  if(status)status.textContent=error.message||String(error);else alert(error.message||String(error));
  return false;
 }
};
window.addEventListener('afterprint',()=>{
 if(!printing)return;printing=false;
 document.body.classList.remove('print-all-formats');
 document.getElementById('raga-batch-print-root')?.remove();
});
window.downloadAllPDF=async function(job='standard'){
 const status=document.getElementById('raga-pdf-status');
 if(typeof window.html2pdf!=='function'){
  if(status)status.textContent='PDF converter unavailable. Check your connection and reload.';return false;
 }
 if(status)status.textContent='Preparing '+job+' PDF…';
 let root;
 try{
  root=makeRoot(true);
  const result=build(root,job);
  const sheets=prepare(root,true);
  window.__lastPdfExportMetrics={sheets:sheets.length,formats:result.formats,combined:true,job};
  const filename=(String(state.event.title||'Ragasaan_Menu').replace(/[^a-z0-9_-]+/gi,'_')||'Ragasaan_Menu')+
   (job==='cards'?'_Table_Cards.pdf':'_Standard_Print_Pack.pdf');
  await window.html2pdf().set({
   margin:0,filename,image:{type:'jpeg',quality:.98},
   html2canvas:{scale:2,useCORS:true,backgroundColor:'#ffffff',scrollX:0,scrollY:0},
   jsPDF:{unit:'mm',format:'a4',orientation:'portrait'},pagebreak:{mode:[]}
  }).from(root).save();
  if(status)status.textContent='Saved '+result.pages+' A4 sheets in one '+job+' PDF.';
  return true;
 }catch(error){
  if(status)status.textContent='Combined PDF failed: '+(error.message||String(error));else alert(error.message||String(error));
  return false;
 }finally{root?.remove();}
};
refresh();
})();